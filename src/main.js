/**
 * Main Application Controller
 * Coordinates Layout Optimizer, QR Engine, Placement Editor, Sheet Preview, and Exporter.
 */
import confetti from 'canvas-confetti';
import { optimizeLayout } from './modules/optimizer.js';
import { renderCompositeSticker } from './modules/qrEngine.js';
import { SAMPLE_TEMPLATES } from './modules/sampleTemplates.js';
import { QrPlacementEditor } from './modules/qrPlacementEditor.js';
import { SheetPreview } from './modules/sheetPreview.js';
import {
  downloadPdf,
  downloadSingleSheetPng,
  downloadAllPngSheetsZip,
  downloadIndividualStickersZip,
  downloadCompletePackageZip,
  renderFullSheetCanvas
} from './modules/exporter.js';
import { generatePrintReadyPdf } from './modules/pdfGenerator.js';

// Application State
const state = {
  sheetWidth: 304.8,
  sheetHeight: 457.2,
  stickerWidth: 100,
  stickerHeight: 75,
  horizontalGap: 0,
  verticalGap: 0,
  marginTop: 0,
  marginBottom: 0,
  marginLeft: 0,
  marginRight: 0,
  startingCode: 'A00001',
  totalRequired: 100,
  identicalSheets: true, // Cutting plotter mode: each page is identical
  orientationMode: 'auto',
  showCropMarks: true,
  lockAspectRatio: true,
  imageAspectRatio: 4 / 3, // Default aspect ratio of template
  labelImage: null, // HTMLImageElement or dataURL
  selectedTemplateId: 'craft_beer',
  layoutResult: null,
  activeInspectorSticker: null
};

// Print Modal Settings
const printSettings = {
  scope: 'all', // 'all' or 'current'
  method: 'browser' // 'browser' or 'pdf'
};

// DOM Elements cache
let qrEditor;
let sheetPreview;

// Modal Elements
const progressModal = document.getElementById('exportProgressModal');
const progressFill = document.getElementById('exportProgressFill');
const progressStatusText = document.getElementById('exportStatusText');
const progressTitle = document.getElementById('exportModalTitle');

const inspectorModal = document.getElementById('stickerInspectorModal');
const inspCanvas = document.getElementById('inspCanvas');
const inspMetaText = document.getElementById('inspMetaText');
const btnDownloadSingleInsp = document.getElementById('btnDownloadSingleInspSticker');

/**
 * Updates UI badge for fixed aspect ratio
 */
function updateAspectRatioUI() {
  const textEl = document.getElementById('aspectRatioText');
  const iconEl = document.getElementById('aspectLockIcon');
  const btnEl = document.getElementById('btnToggleAspectLock');

  if (!textEl || !btnEl) return;

  const ratio = state.imageAspectRatio || (state.stickerWidth / state.stickerHeight);
  const ratioStr = ratio >= 1 ? `${ratio.toFixed(2)} : 1` : `1 : ${(1 / ratio).toFixed(2)}`;

  if (state.lockAspectRatio) {
    iconEl.textContent = '🔒';
    textEl.textContent = `Aspect Ratio: Fixed to Design (${ratioStr})`;
    btnEl.textContent = 'Locked';
    btnEl.classList.remove('unlocked');
  } else {
    iconEl.textContent = '🔓';
    textEl.textContent = `Aspect Ratio: Unlocked (${ratioStr})`;
    btnEl.textContent = 'Unlock';
    btnEl.classList.add('unlocked');
  }
}

// Initialize Application
async function initApp() {
  // 1. Initialize Sample Template as default artwork
  const defaultTemplate = SAMPLE_TEMPLATES[0];
  state.labelImage = defaultTemplate.generate(1200, 900);
  state.stickerWidth = defaultTemplate.defaultWidth;
  state.stickerHeight = defaultTemplate.defaultHeight;
  state.imageAspectRatio = defaultTemplate.defaultWidth / defaultTemplate.defaultHeight;
  state.lockAspectRatio = true;
  updateAspectRatioUI();

  // 2. Initialize QR Placement Editor with Transparent Background by default
  const qrContainer = document.getElementById('qrPlacementEditorContainer');
  qrEditor = new QrPlacementEditor(qrContainer, {
    stickerWidth: state.stickerWidth,
    stickerHeight: state.stickerHeight,
    labelImageSrc: state.labelImage,
    sampleCode: state.startingCode,
    qrConfig: {
      ...defaultTemplate.suggestedQr,
      backgroundMode: 'transparent',
      transparentBg: true,
      colorLight: '#00000000',
      colorDark: '#000000',
      margin: 0,
      showSerial: true,
      backgroundBox: false,
      textFormat: '{code}'
    },
    onChange: () => {
      syncQrInputsFromEditor();
      recalculateLayout(false);
    }
  });

  // 3. Initialize Sheet Preview
  const previewContainer = document.getElementById('sheetPreviewMount');
  sheetPreview = new SheetPreview(previewContainer, {
    onSelectSticker: (sticker) => openStickerInspector(sticker)
  });

  // 4. Render Sample Presets Grid
  renderSamplePresets();

  // 5. Bind All Input Controls & Listeners
  bindControls();
  syncQrInputsFromEditor();

  // 6. Run Initial Optimization
  recalculateLayout(true);
}

/**
 * Renders sample preset pills in Step 1
 */
function renderSamplePresets() {
  const grid = document.getElementById('samplePresetsGrid');
  grid.innerHTML = '';

  SAMPLE_TEMPLATES.forEach((tmpl) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn-preset-pill ${tmpl.id === state.selectedTemplateId ? 'active' : ''}`;
    btn.textContent = tmpl.name;
    btn.title = `${tmpl.name} (${tmpl.category})`;

    btn.addEventListener('click', () => {
      document.querySelectorAll('.btn-preset-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectSampleTemplate(tmpl);
    });

    grid.appendChild(btn);
  });
}

/**
 * Selects a pre-built sample label template
 */
function selectSampleTemplate(tmpl) {
  state.selectedTemplateId = tmpl.id;
  state.labelImage = tmpl.generate(tmpl.defaultWidth * 300, tmpl.defaultHeight * 300);
  state.stickerWidth = tmpl.defaultWidth;
  state.stickerHeight = tmpl.defaultHeight;
  state.imageAspectRatio = tmpl.defaultWidth / tmpl.defaultHeight;
  state.lockAspectRatio = true;

  document.getElementById('inpStickerWidth').value = tmpl.defaultWidth;
  document.getElementById('inpStickerHeight').value = tmpl.defaultHeight;

  updateAspectRatioUI();
  updateSizeChipSelection(tmpl.defaultWidth, tmpl.defaultHeight);

  // Update QR editor while preserving user's chosen background mode
  qrEditor.setStickerDimensions(tmpl.defaultWidth, tmpl.defaultHeight);
  qrEditor.setLabelImage(state.labelImage);
  if (tmpl.suggestedQr) {
    const curBgMode = qrEditor.qrConfig.backgroundMode || 'transparent';
    const isTrans = curBgMode === 'transparent';
    qrEditor.setQrConfig({
      ...tmpl.suggestedQr,
      backgroundMode: curBgMode,
      transparentBg: isTrans,
      backgroundBox: curBgMode === 'white_box',
      colorLight: isTrans ? '#00000000' : '#ffffff',
      colorDark: qrEditor.qrConfig.colorDark || '#000000',
      margin: isTrans ? 0 : 1
    });
    syncQrInputsFromEditor();
  }

  recalculateLayout(true);
}

/**
 * Binds UI inputs, buttons, drag & drop, and modals
 */
function bindControls() {
  // File Upload Dropzone
  const dropzone = document.getElementById('dropzoneEl');
  const fileInput = document.getElementById('fileInput');

  dropzone.addEventListener('click', () => fileInput.click());

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleImageUpload(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleImageUpload(e.target.files[0]);
    }
  });

  // Size Preset Chips with Aspect Ratio Protection
  document.querySelectorAll('.btn-size-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const w = parseFloat(btn.getAttribute('data-w'));
      let h = parseFloat(btn.getAttribute('data-h'));

      // If aspect ratio is locked to the uploaded image, preserve exact aspect ratio!
      if (state.lockAspectRatio && state.imageAspectRatio > 0) {
        h = parseFloat((w / state.imageAspectRatio).toFixed(1));
      }

      state.stickerWidth = w;
      state.stickerHeight = h;
      document.getElementById('inpStickerWidth').value = w;
      document.getElementById('inpStickerHeight').value = h;
      updateSizeChipSelection(w, h);
      qrEditor.setStickerDimensions(w, h);
      recalculateLayout(true);
    });
  });

  // Aspect Ratio Lock Toggle Button
  const btnToggleAspect = document.getElementById('btnToggleAspectLock');
  if (btnToggleAspect) {
    btnToggleAspect.addEventListener('click', () => {
      state.lockAspectRatio = !state.lockAspectRatio;
      updateAspectRatioUI();
    });
  }

  // Dimension Inputs with Proportional Aspect Ratio Calculation
  const inpStickerW = document.getElementById('inpStickerWidth');
  const inpStickerH = document.getElementById('inpStickerHeight');

  inpStickerW.addEventListener('input', () => {
    const w = parseFloat(inpStickerW.value);
    if (w > 0) {
      state.stickerWidth = w;
      if (state.lockAspectRatio && state.imageAspectRatio > 0) {
        const h = parseFloat((w / state.imageAspectRatio).toFixed(1));
        state.stickerHeight = h;
        inpStickerH.value = h;
      }
      qrEditor.setStickerDimensions(state.stickerWidth, state.stickerHeight);
      updateSizeChipSelection(state.stickerWidth, state.stickerHeight);
      recalculateLayout(false);
    }
  });

  inpStickerH.addEventListener('input', () => {
    const h = parseFloat(inpStickerH.value);
    if (h > 0) {
      state.stickerHeight = h;
      if (state.lockAspectRatio && state.imageAspectRatio > 0) {
        const w = parseFloat((h * state.imageAspectRatio).toFixed(1));
        state.stickerWidth = w;
        inpStickerW.value = w;
      }
      qrEditor.setStickerDimensions(state.stickerWidth, state.stickerHeight);
      updateSizeChipSelection(state.stickerWidth, state.stickerHeight);
      recalculateLayout(false);
    }
  });

  // Sheet Dimensions and Spacing
  const bindNumericInput = (id, prop, isFloat = true) => {
    const el = document.getElementById(id);
    el.addEventListener('input', () => {
      const val = isFloat ? parseFloat(el.value) || 0 : parseInt(el.value, 10) || 1;
      state[prop] = val;
      recalculateLayout(false);
    });
  };

  bindNumericInput('inpSheetWidth', 'sheetWidth');
  bindNumericInput('inpSheetHeight', 'sheetHeight');
  bindNumericInput('inpGapH', 'horizontalGap');
  bindNumericInput('inpGapV', 'verticalGap');
  bindNumericInput('inpMarginTop', 'marginTop');
  bindNumericInput('inpMarginBottom', 'marginBottom');
  bindNumericInput('inpMarginLeft', 'marginLeft');
  bindNumericInput('inpMarginRight', 'marginRight');
  bindNumericInput('inpTotalStickers', 'totalRequired', false);

  // Cutting Plotter Identical Sheets Mode
  const selIdenticalSheets = document.getElementById('selIdenticalSheets');
  if (selIdenticalSheets) {
    selIdenticalSheets.addEventListener('change', (e) => {
      state.identicalSheets = e.target.value === 'true';
      recalculateLayout(true);
    });
  }

  // Starting Code
  const inpStartingCode = document.getElementById('inpStartingCode');
  inpStartingCode.addEventListener('input', () => {
    state.startingCode = inpStartingCode.value.trim() || 'A00001';
    qrEditor.setSampleCode(state.startingCode);
    recalculateLayout(false);
  });

  // Orientation Mode
  const selOrientation = document.getElementById('selOrientationMode');
  selOrientation.addEventListener('change', () => {
    state.orientationMode = selOrientation.value;
    recalculateLayout(true);
  });

  // Crop Marks
  const inpCropMarks = document.getElementById('inpCropMarks');
  inpCropMarks.addEventListener('change', () => {
    state.showCropMarks = inpCropMarks.value === 'true';
    sheetPreview.showCropMarks = state.showCropMarks;
    sheetPreview.render();
  });

  // QR Background Mode Buttons & Dropdown
  const setQrBackgroundMode = (mode) => {
    document.querySelectorAll('.btn-qr-bg-mode').forEach(b => {
      if (b.getAttribute('data-mode') === mode) {
        b.classList.add('active');
      } else {
        b.classList.remove('active');
      }
    });

    const selDropdown = document.getElementById('selQrBgModeDropdown');
    if (selDropdown) selDropdown.value = mode;

    const isTransparent = mode === 'transparent';
    const isWhiteBox = mode === 'white_box';

    qrEditor.setQrConfig({
      backgroundMode: mode,
      transparentBg: isTransparent,
      backgroundBox: isWhiteBox,
      colorLight: isTransparent ? '#00000000' : '#ffffff',
      margin: isTransparent ? 0 : 1
    });

    recalculateLayout(false);
  };

  document.querySelectorAll('.btn-qr-bg-mode').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      setQrBackgroundMode(mode);
    });
  });

  const selQrBgModeDropdown = document.getElementById('selQrBgModeDropdown');
  if (selQrBgModeDropdown) {
    selQrBgModeDropdown.addEventListener('change', (e) => {
      setQrBackgroundMode(e.target.value);
    });
  }

  // QR Foreground Color Swatches
  const setQrColor = (color) => {
    document.querySelectorAll('.btn-color-swatch').forEach(b => {
      if (b.getAttribute('data-color') === color) {
        b.classList.add('active');
      } else {
        b.classList.remove('active');
      }
    });

    const inpColor = document.getElementById('inpCustomQrColor');
    if (inpColor && color !== '#ffffff') {
      inpColor.value = color;
    }

    qrEditor.setQrConfig({
      colorDark: color,
      textColor: color
    });

    recalculateLayout(false);
  };

  document.querySelectorAll('.btn-color-swatch').forEach(btn => {
    btn.addEventListener('click', () => {
      const color = btn.getAttribute('data-color');
      setQrColor(color);
    });
  });

  const inpCustomQrColor = document.getElementById('inpCustomQrColor');
  if (inpCustomQrColor) {
    inpCustomQrColor.addEventListener('input', (e) => {
      setQrColor(e.target.value);
    });
  }

  // QR Size and Error Correction
  document.getElementById('inpQrSize').addEventListener('input', (e) => {
    const sz = parseFloat(e.target.value) || 25;
    qrEditor.setQrConfig({ sizeMm: sz, sizeInch: sz / 25.4 });
    recalculateLayout(false);
  });

  // QR Position X and Y (0.01 mm precision)
  const inpQrX = document.getElementById('inpQrX');
  if (inpQrX) {
    inpQrX.addEventListener('input', (e) => {
      const val = Math.round((parseFloat(e.target.value) || 0) * 100) / 100;
      qrEditor.setQrConfig({ xMm: val, xInch: val / 25.4 });
      if (sheetPreview) sheetPreview.updateQrConfig(qrEditor.getQrConfig());
    });
  }

  const inpQrY = document.getElementById('inpQrY');
  if (inpQrY) {
    inpQrY.addEventListener('input', (e) => {
      const val = Math.round((parseFloat(e.target.value) || 0) * 100) / 100;
      qrEditor.setQrConfig({ yMm: val, yInch: val / 25.4 });
      if (sheetPreview) sheetPreview.updateQrConfig(qrEditor.getQrConfig());
    });
  }

  document.getElementById('selErrorCorrection').addEventListener('change', (e) => {
    qrEditor.setQrConfig({ errorCorrection: e.target.value });
    recalculateLayout(false);
  });

  // Quiet Zone Margin
  const inpQrMargin = document.getElementById('inpQrMargin');
  if (inpQrMargin) {
    inpQrMargin.addEventListener('change', (e) => {
      qrEditor.setQrConfig({ margin: parseInt(e.target.value, 10) || 0 });
      recalculateLayout(false);
    });
  }

  document.getElementById('inpSerialFormat').addEventListener('input', (e) => {
    qrEditor.setQrConfig({ textFormat: e.target.value });
    recalculateLayout(false);
  });

  document.getElementById('selSerialPos').addEventListener('change', (e) => {
    qrEditor.setQrConfig({ serialPosition: e.target.value });
    recalculateLayout(false);
  });

  document.getElementById('inpShowSerial').addEventListener('change', (e) => {
    qrEditor.setQrConfig({ showSerial: e.target.value === 'true' });
    recalculateLayout(false);
  });

  const inpTextContrast = document.getElementById('inpTextContrast');
  if (inpTextContrast) {
    inpTextContrast.addEventListener('change', (e) => {
      const mode = e.target.value;
      if (mode === 'tag') {
        qrEditor.setQrConfig({ textBgColor: 'rgba(15, 23, 42, 0.85)', textColor: '#ffffff' });
      } else {
        qrEditor.setQrConfig({ textBgColor: 'transparent', textColor: qrEditor.qrConfig.colorDark || '#000000' });
      }
      recalculateLayout(false);
    });
  }

  // Accordion Toggles
  bindAccordion('btnToggleQrOptions', 'qrOptionsContent', 'qrAccordionArrow');
  bindAccordion('btnToggleMarginOptions', 'marginOptionsContent', 'marginAccordionArrow');

  // Master Optimize & Generate Trigger
  document.getElementById('btnMasterOptimize').addEventListener('click', () => {
    recalculateLayout(true);
    triggerCelebration();
  });

  // Print Modal Controls & Triggers
  document.getElementById('btnDirectPrint').addEventListener('click', openPrintModal);
  
  const btnExportPrintModal = document.getElementById('btnExportPrintModal');
  if (btnExportPrintModal) {
    btnExportPrintModal.addEventListener('click', openPrintModal);
  }

  const printOptionsModal = document.getElementById('printOptionsModal');
  const btnClosePrintModal = document.getElementById('btnClosePrintModal');
  const btnCancelPrintModal = document.getElementById('btnCancelPrintModal');
  const btnExecutePrint = document.getElementById('btnExecutePrint');

  if (btnClosePrintModal) {
    btnClosePrintModal.addEventListener('click', () => printOptionsModal.classList.remove('active'));
  }
  if (btnCancelPrintModal) {
    btnCancelPrintModal.addEventListener('click', () => printOptionsModal.classList.remove('active'));
  }
  if (printOptionsModal) {
    printOptionsModal.addEventListener('click', (e) => {
      if (e.target === printOptionsModal) printOptionsModal.classList.remove('active');
    });
  }
  if (btnExecutePrint) {
    btnExecutePrint.addEventListener('click', executePrint);
  }

  // Print Scope selector pills
  const pillScopeAll = document.getElementById('pillScopeAll');
  const pillScopeCurrent = document.getElementById('pillScopeCurrent');
  if (pillScopeAll && pillScopeCurrent) {
    pillScopeAll.addEventListener('click', () => {
      printSettings.scope = 'all';
      pillScopeAll.classList.add('active');
      pillScopeCurrent.classList.remove('active');
      pillScopeAll.querySelector('input').checked = true;
      updatePrintModalUI();
    });
    pillScopeCurrent.addEventListener('click', () => {
      printSettings.scope = 'current';
      pillScopeCurrent.classList.add('active');
      pillScopeAll.classList.remove('active');
      pillScopeCurrent.querySelector('input').checked = true;
      updatePrintModalUI();
    });
  }

  // Print Method selector cards
  const cardMethodBrowser = document.getElementById('cardMethodBrowser');
  const cardMethodPdf = document.getElementById('cardMethodPdf');
  if (cardMethodBrowser && cardMethodPdf) {
    cardMethodBrowser.addEventListener('click', () => {
      printSettings.method = 'browser';
      cardMethodBrowser.classList.add('active');
      cardMethodPdf.classList.remove('active');
      updatePrintModalUI();
    });
    cardMethodPdf.addEventListener('click', () => {
      printSettings.method = 'pdf';
      cardMethodPdf.classList.add('active');
      cardMethodBrowser.classList.remove('active');
      updatePrintModalUI();
    });
  }

  // Native beforeprint / afterprint safeguards
  window.addEventListener('beforeprint', () => {
    const printContainer = document.getElementById('printContainer');
    if (printContainer && printContainer.children.length === 0 && state.layoutResult) {
      // If user triggered Ctrl+P directly without modal:
      const previewCanvas = document.getElementById('mainSheetCanvas');
      if (previewCanvas && previewCanvas.width > 0) {
        const pageDiv = document.createElement('div');
        pageDiv.className = 'print-sheet-page';
        const img = document.createElement('img');
        img.src = previewCanvas.toDataURL('image/png');
        pageDiv.appendChild(img);
        printContainer.appendChild(pageDiv);
      }
    }
  });

  window.addEventListener('afterprint', () => {
    const printContainer = document.getElementById('printContainer');
    if (printContainer) {
      printContainer.innerHTML = '';
    }
  });

  // Export Buttons
  document.getElementById('btnExportPdf').addEventListener('click', handleExportPdf);
  document.getElementById('btnExportCurrentPng').addEventListener('click', handleExportCurrentPng);
  document.getElementById('btnExportAllPngs').addEventListener('click', handleExportAllPngs);
  document.getElementById('btnExportIndividualStickers').addEventListener('click', handleExportIndividualStickers);
  document.getElementById('btnExportMasterZip').addEventListener('click', handleExportMasterZip);

  // Inspector Modal Close
  document.getElementById('btnCloseInspModal').addEventListener('click', () => {
    inspectorModal.classList.remove('active');
  });
  inspectorModal.addEventListener('click', (e) => {
    if (e.target === inspectorModal) inspectorModal.classList.remove('active');
  });

  btnDownloadSingleInsp.addEventListener('click', downloadActiveInspectorSticker);
}

function bindAccordion(btnId, contentId, arrowId) {
  const btn = document.getElementById(btnId);
  const content = document.getElementById(contentId);
  const arrow = document.getElementById(arrowId);

  btn.addEventListener('click', () => {
    const isCollapsed = content.classList.toggle('collapsed');
    arrow.textContent = isCollapsed ? '▸' : '▾';
  });
}

function updateSizeChipSelection(w, h) {
  document.querySelectorAll('.btn-size-chip').forEach(btn => {
    const bw = parseFloat(btn.getAttribute('data-w'));
    const bh = parseFloat(btn.getAttribute('data-h'));
    if (Math.abs(bw - w) < 0.01 && Math.abs(bh - h) < 0.01) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });
}

function syncQrInputsFromEditor() {
  const cfg = qrEditor.getQrConfig();
  const inpQrSize = document.getElementById('inpQrSize');
  if (inpQrSize && document.activeElement !== inpQrSize) {
    inpQrSize.value = cfg.sizeMm !== undefined ? cfg.sizeMm : Math.round((cfg.sizeInch || 1) * 25.4);
  }
  const inpQrX = document.getElementById('inpQrX');
  if (inpQrX && document.activeElement !== inpQrX) {
    inpQrX.value = (cfg.xMm || 0).toFixed(2);
  }
  const inpQrY = document.getElementById('inpQrY');
  if (inpQrY && document.activeElement !== inpQrY) {
    inpQrY.value = (cfg.yMm || 0).toFixed(2);
  }
}

/**
 * Handles custom image upload from computer
 */
function handleImageUpload(file) {
  if (!file.type.startsWith('image/')) {
    alert('Please upload a valid image file (PNG, JPG, WebP, SVG).');
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    state.labelImage = e.target.result;
    state.selectedTemplateId = null;
    document.querySelectorAll('.btn-preset-pill').forEach(b => b.classList.remove('active'));

    // Check natural aspect ratio of uploaded image - STRICT ASPECT RATIO PRESERVATION
    const img = new Image();
    img.onload = () => {
      const naturalW = img.naturalWidth || img.width;
      const naturalH = img.naturalHeight || img.height;

      if (naturalW > 0 && naturalH > 0) {
        const exactAspectRatio = naturalW / naturalH;
        state.imageAspectRatio = exactAspectRatio;
        state.lockAspectRatio = true; // Always lock aspect ratio to uploaded design

        // Adapt sticker height while keeping current width to maintain exact aspect ratio
        const currentWidth = parseFloat(document.getElementById('inpStickerWidth').value) || 100;
        const newHeight = parseFloat((currentWidth / exactAspectRatio).toFixed(1));

        state.stickerWidth = currentWidth;
        state.stickerHeight = newHeight;

        document.getElementById('inpStickerWidth').value = currentWidth;
        document.getElementById('inpStickerHeight').value = newHeight;

        updateAspectRatioUI();
        updateSizeChipSelection(currentWidth, newHeight);
      }

      qrEditor.setStickerDimensions(state.stickerWidth, state.stickerHeight);
      qrEditor.setLabelImage(state.labelImage);
      recalculateLayout(true);
    };
    img.src = state.labelImage;
  };
  reader.readAsDataURL(file);
}

/**
 * Main Layout Recalculation and HUD updater
 */
function recalculateLayout(showConfettiOnOptimalChange = false) {
  const qrConfig = qrEditor.getQrConfig();

  const layout = optimizeLayout({
    sheetWidth: state.sheetWidth,
    sheetHeight: state.sheetHeight,
    stickerWidth: state.stickerWidth,
    stickerHeight: state.stickerHeight,
    horizontalGap: state.horizontalGap,
    verticalGap: state.verticalGap,
    marginTop: state.marginTop,
    marginBottom: state.marginBottom,
    marginLeft: state.marginLeft,
    marginRight: state.marginRight,
    totalRequired: state.totalRequired,
    identicalSheets: state.identicalSheets,
    orientationMode: state.orientationMode,
    startingCode: state.startingCode
  });

  state.layoutResult = layout;

  // Update HUD Metrics (Requirements 21, 22, 28)
  document.getElementById('hudSheetSize').textContent = `${layout.sheetWidth.toFixed(1)} × ${layout.sheetHeight.toFixed(1)} mm`;
  document.getElementById('hudStickerSize').textContent = `${layout.stickerWidth.toFixed(1)} × ${layout.stickerHeight.toFixed(1)} mm`;
  document.getElementById('hudLayoutGrid').textContent = `${layout.columns} cols × ${layout.rows} rows`;
  document.getElementById('hudPerSheet').textContent = `${layout.stickersPerSheet} stickers`;
  
  if (state.identicalSheets) {
    document.getElementById('hudTotalReq').textContent = `${layout.sheetsRequired * layout.stickersPerSheet} stickers (Full)`;
    document.getElementById('hudSheetsReq').textContent = `${layout.sheetsRequired} sheets (All Identical)`;
    document.getElementById('hudLastSheet').textContent = `${layout.stickersPerSheet} stickers (Identical Page)`;
  } else {
    document.getElementById('hudTotalReq').textContent = `${layout.totalRequired} stickers`;
    document.getElementById('hudSheetsReq').textContent = `${layout.sheetsRequired} sheet${layout.sheetsRequired > 1 ? 's' : ''}`;
    const emptySlots = (layout.stickersPerSheet - layout.lastSheetStickers);
    document.getElementById('hudLastSheet').textContent = `${layout.lastSheetStickers} sticker${layout.lastSheetStickers > 1 ? 's' : ''} ${emptySlots > 0 ? `(${emptySlots} empty slot${emptySlots > 1 ? 's' : ''})` : '(Full Sheet)'}`;
  }

  const effPct = layout.efficiencyPercent.toFixed(1);
  document.getElementById('hudEffPct').textContent = `${effPct}%`;
  document.getElementById('hudEffBarFill').style.width = `${effPct}%`;
  
  const unusedCm = (layout.unusedSpaceSqMm / 100).toFixed(1);
  document.getElementById('hudUnusedSq').textContent = `${unusedCm} cm²`;

  const hudOptimalBadge = document.getElementById('hudOptimalBadge');
  if (layout.isRotated) {
    hudOptimalBadge.textContent = 'ROTATED 90° OPTIMAL';
    hudOptimalBadge.className = 'badge-pill badge-accent';
  } else {
    hudOptimalBadge.textContent = 'NORMAL OPTIMAL';
    hudOptimalBadge.className = 'badge-pill badge-primary';
  }

  // Update Sheet Preview
  sheetPreview.showCropMarks = state.showCropMarks;
  sheetPreview.setData({
    layout,
    labelImage: state.labelImage,
    stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
    qrConfig
  });
}

/**
 * Sticker Inspector Modal Popup
 */
async function openStickerInspector(sticker) {
  state.activeInspectorSticker = sticker;
  inspectorModal.classList.add('active');

  document.getElementById('inspModalTitle').textContent = `Sticker #${sticker.globalIndex + 1} — ${sticker.code}`;
  
  const x = sticker.xMm !== undefined ? sticker.xMm : sticker.xInch * 25.4;
  const y = sticker.yMm !== undefined ? sticker.yMm : sticker.yInch * 25.4;
  const w = sticker.widthMm !== undefined ? sticker.widthMm : sticker.widthInch * 25.4;
  const h = sticker.heightMm !== undefined ? sticker.heightMm : sticker.heightInch * 25.4;

  inspMetaText.innerHTML = `
    <div><strong>Sequential QR Payload:</strong> <span style="color: var(--accent-amber); font-family: var(--font-mono); font-weight: bold;">${sticker.code}</span></div>
    <div><strong>Physical Dimensions:</strong> ${w.toFixed(1)} × ${h.toFixed(1)} mm (Scale: 100% / 300 DPI)</div>
    <div><strong>Sheet Location:</strong> Sheet ${sticker.sheetIndex + 1}, Row ${sticker.row + 1}, Column ${sticker.col + 1}</div>
    <div><strong>Physical Coordinates on Sheet:</strong> X = ${x.toFixed(1)} mm, Y = ${y.toFixed(1)} mm</div>
  `;

  // Render high-res sticker to inspector canvas
  const canvas = await renderCompositeSticker({
    labelImage: state.labelImage,
    code: sticker.code,
    stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
    qrConfig: qrEditor.getQrConfig(),
    isRotated: false,
    dpi: 300
  });

  inspCanvas.width = canvas.width;
  inspCanvas.height = canvas.height;
  const ctx = inspCanvas.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
}

async function downloadActiveInspectorSticker() {
  if (!state.activeInspectorSticker) return;
  const s = state.activeInspectorSticker;
  const canvas = await renderCompositeSticker({
    labelImage: state.labelImage,
    code: s.code,
    stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
    qrConfig: qrEditor.getQrConfig(),
    isRotated: false,
    dpi: 300
  });

  canvas.toBlob((blob) => {
    if (blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `Sticker_${s.globalIndex + 1}_${s.code.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
      a.click();
    }
  });
}

/**
 * Export Actions
 */
async function handleExportPdf() {
  showProgress('Generating Print-Ready CMYK PDF (305 × 457 mm)...');
  try {
    const filename = `PrintReady_305x457mm_CMYK_${state.startingCode}_${state.totalRequired}Stickers.pdf`;
    await downloadPdf({
      layout: state.layoutResult,
      labelImage: state.labelImage,
      stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
      qrConfig: qrEditor.getQrConfig(),
      options: {
        showCropMarks: state.showCropMarks,
        showJobHeader: false,
        showRegistrationMarks: false,
        showCmykColorBar: false,
        cmykEmulation: true,
        dpi: 300
      },
      onProgress: updateProgress
    }, filename);
    triggerCelebration();
  } catch (err) {
    alert('PDF Export Error: ' + err.message);
  } finally {
    hideProgress();
  }
}

async function handleExportCurrentPng() {
  try {
    const curIdx = sheetPreview.currentSheetIndex || 0;
    await downloadSingleSheetPng({
      layout: state.layoutResult,
      labelImage: state.labelImage,
      stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
      qrConfig: qrEditor.getQrConfig(),
      dpi: 300,
      showCropMarks: state.showCropMarks,
      showJobHeader: false
    }, curIdx);
  } catch (err) {
    alert('Sheet PNG Export Error: ' + err.message);
  }
}

async function handleExportAllPngs() {
  showProgress('Packaging All PNG Sheets...');
  try {
    await downloadAllPngSheetsZip({
      layout: state.layoutResult,
      labelImage: state.labelImage,
      stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
      qrConfig: qrEditor.getQrConfig(),
      dpi: 300,
      showCropMarks: state.showCropMarks,
      showJobHeader: false
    }, updateProgress);
    triggerCelebration();
  } catch (err) {
    alert('ZIP Export Error: ' + err.message);
  } finally {
    hideProgress();
  }
}

async function handleExportIndividualStickers() {
  showProgress('Generating Individual Stickers...');
  try {
    await downloadIndividualStickersZip({
      layout: state.layoutResult,
      labelImage: state.labelImage,
      stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
      qrConfig: qrEditor.getQrConfig()
    }, updateProgress);
    triggerCelebration();
  } catch (err) {
    alert('ZIP Export Error: ' + err.message);
  } finally {
    hideProgress();
  }
}

async function handleExportMasterZip() {
  showProgress('Assembling Master ZIP Bundle...');
  try {
    await downloadCompletePackageZip({
      layout: state.layoutResult,
      labelImage: state.labelImage,
      stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
      qrConfig: qrEditor.getQrConfig(),
      options: {
        showCropMarks: state.showCropMarks,
        showJobHeader: false,
        showRegistrationMarks: false,
        showCmykColorBar: false,
        dpi: 300
      }
    }, updateProgress);
    triggerCelebration();
  } catch (err) {
    alert('Master ZIP Export Error: ' + err.message);
  } finally {
    hideProgress();
  }
}

/**
 * Print Flow Handlers
 */
function openPrintModal() {
  if (!state.layoutResult) {
    recalculateLayout(false);
  }

  const modal = document.getElementById('printOptionsModal');
  const lblScopeAll = document.getElementById('lblPrintScopeAllInfo');
  const lblScopeCurrent = document.getElementById('lblPrintScopeCurrentInfo');

  const curIdx = sheetPreview ? (sheetPreview.currentSheetIndex || 0) : 0;
  const currentSheetData = state.layoutResult.sheets[curIdx];

  if (lblScopeAll) {
    lblScopeAll.textContent = `${state.layoutResult.sheetsRequired} Sheet${state.layoutResult.sheetsRequired > 1 ? 's' : ''} (${state.layoutResult.totalRequired} stickers)`;
  }
  if (lblScopeCurrent) {
    lblScopeCurrent.textContent = `Sheet ${curIdx + 1} (${currentSheetData ? currentSheetData.stickerCount : 0} stickers)`;
  }

  updatePrintModalUI();
  modal.classList.add('active');
}

function updatePrintModalUI() {
  const lblBtnText = document.getElementById('lblExecutePrintText');
  if (!lblBtnText || !state.layoutResult) return;

  const curIdx = sheetPreview ? (sheetPreview.currentSheetIndex || 0) : 0;
  const sheetCount = printSettings.scope === 'all' ? state.layoutResult.sheetsRequired : 1;
  const stickerCount = printSettings.scope === 'all' 
    ? state.layoutResult.totalRequired 
    : (state.layoutResult.sheets[curIdx]?.stickerCount || 0);

  if (printSettings.method === 'browser') {
    lblBtnText.textContent = `Print ${sheetCount} Sheet${sheetCount > 1 ? 's' : ''} Now (${stickerCount} stickers)`;
  } else {
    lblBtnText.textContent = `Generate & Print Vector PDF (${sheetCount} Sheet${sheetCount > 1 ? 's' : ''})`;
  }
}

async function executePrint() {
  const modal = document.getElementById('printOptionsModal');
  if (modal) modal.classList.remove('active');

  const curIdx = sheetPreview ? (sheetPreview.currentSheetIndex || 0) : 0;
  const sheetsToRender = printSettings.scope === 'all'
    ? state.layoutResult.sheets.map((_, i) => i)
    : [curIdx];

  if (printSettings.method === 'browser') {
    showProgress('Rendering 305 × 457 mm Print Sheets...');
    const printContainer = document.getElementById('printContainer');
    printContainer.innerHTML = '';

    try {
      for (let idx = 0; idx < sheetsToRender.length; idx++) {
        const sIndex = sheetsToRender[idx];
        updateProgress({
          percent: Math.round(((idx) / sheetsToRender.length) * 100),
          status: `Rendering Sheet ${sIndex + 1} of ${sheetsToRender.length} at 300 DPI...`
        });

        // Render sheet canvas at 300 DPI for high print fidelity
        const sheetCanvas = await renderFullSheetCanvas({
          layout: state.layoutResult,
          sheetIndex: sIndex,
          labelImage: state.labelImage,
          stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
          qrConfig: qrEditor.getQrConfig(),
          dpi: 300,
          showCropMarks: state.showCropMarks,
          showJobHeader: false
        });

        const pageDiv = document.createElement('div');
        pageDiv.className = 'print-sheet-page';
        const img = document.createElement('img');
        img.src = sheetCanvas.toDataURL('image/png');
        pageDiv.appendChild(img);
        printContainer.appendChild(pageDiv);
      }

      hideProgress();
      // Allow slight pause for browser to render images into DOM
      setTimeout(() => {
        window.print();
      }, 150);
    } catch (err) {
      hideProgress();
      alert('Print Preparation Error: ' + err.message);
    }
  } else {
    // Print via PDF with jsPDF autoPrint
    showProgress('Generating Print-Ready 305 × 457 mm PDF with Auto-Print...');
    try {
      let pdfLayout = state.layoutResult;
      if (printSettings.scope === 'current') {
        pdfLayout = {
          ...state.layoutResult,
          sheets: [state.layoutResult.sheets[curIdx]],
          sheetsRequired: 1,
          totalRequired: state.layoutResult.sheets[curIdx]?.stickerCount || 0
        };
      }

      const doc = await generatePrintReadyPdf({
        layout: pdfLayout,
        labelImage: state.labelImage,
        stickerSize: { width: state.stickerWidth, height: state.stickerHeight },
        qrConfig: qrEditor.getQrConfig(),
        options: {
          showCropMarks: state.showCropMarks,
          showJobHeader: false,
          showRegistrationMarks: false,
          showCmykColorBar: false,
          cmykEmulation: true,
          dpi: 300
        },
        onProgress: updateProgress
      });

      doc.autoPrint();
      const pdfBlobUrl = doc.output('bloburl');
      window.open(pdfBlobUrl, '_blank');
      triggerCelebration();
    } catch (err) {
      alert('PDF Print Error: ' + err.message);
    } finally {
      hideProgress();
    }
  }
}

function showProgress(title) {
  progressTitle.textContent = title;
  progressFill.style.width = '0%';
  progressStatusText.textContent = 'Initializing high-resolution renderer...';
  progressModal.classList.add('active');
}

function updateProgress({ percent, status }) {
  if (percent !== undefined) progressFill.style.width = `${percent}%`;
  if (status) progressStatusText.textContent = status;
}

function hideProgress() {
  progressModal.classList.remove('active');
}

function triggerCelebration() {
  confetti({
    particleCount: 80,
    spread: 70,
    origin: { y: 0.6 }
  });
}

// Start app on DOM load
window.addEventListener('DOMContentLoaded', initApp);
