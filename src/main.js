/**
 * Main Application Controller
 * Coordinates Layout Optimizer, QR Engine, Placement Editor, Sheet Preview, and Exporter.
 */
import confetti from 'canvas-confetti';
import { optimizeLayout } from './modules/optimizer.js';
import { renderCompositeSticker, validateBarcodeValue, formatCodeTemplate } from './modules/qrEngine.js';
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
  lockAspectRatio: false,
  imageAspectRatio: 4 / 3,
  labelMode: 'white', // 'white' | 'upload' | 'sample'
  labelImage: null,
  uploadedImage: null,
  uploadedAspectRatio: null,
  selectedTemplateId: null,
  codeMode: 'qr', // 'qr' | 'barcode' (strictly one at a time)
  labelStyle: {
    mode: 'white',
    bgColor: '#ffffff',
    showBorder: false,
    borderColor: '#0f172a',
    borderWidthMm: 0.3,
    cornerRadiusMm: 0,
    showTitle: false,
    titleText: 'PRODUCT LABEL',
    subtitleText: '',
    titleColor: '#0f172a',
    titleFontPt: 11,
    titleAlign: 'center',
    titleYPosMm: 4
  },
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

  const ratio = (state.labelMode !== 'white' && state.imageAspectRatio)
    ? state.imageAspectRatio
    : (state.stickerWidth / state.stickerHeight);
  const ratioStr = ratio >= 1 ? `${ratio.toFixed(2)} : 1` : `1 : ${(1 / ratio).toFixed(2)}`;

  if (state.lockAspectRatio) {
    iconEl.textContent = '🔒';
    textEl.textContent = `Aspect Ratio: Locked (${ratioStr})`;
    btnEl.textContent = 'Locked';
    btnEl.classList.remove('unlocked');
  } else {
    iconEl.textContent = '🔓';
    textEl.textContent = state.labelMode === 'white'
      ? `Aspect Ratio: Free White Label (${ratioStr})`
      : `Aspect Ratio: Unlocked (${ratioStr})`;
    btnEl.textContent = 'Unlock';
    btnEl.classList.add('unlocked');
  }
}

/**
 * Shared render parameters bundle used across SheetPreview, Inspector, Print, PDF, and ZIP exports.
 */
function getStickerRenderParams() {
  return {
    labelImage: state.labelStyle.mode === 'white' ? null : state.labelImage,
    labelStyle: { ...state.labelStyle },
    stickerSize: {
      width: state.stickerWidth,
      height: state.stickerHeight,
      widthMm: state.stickerWidth,
      heightMm: state.stickerHeight
    },
    qrConfig: qrEditor.getQrConfig(),
    barcodeConfig: qrEditor.getBarcodeConfig()
  };
}

// Initialize Application
async function initApp() {
  state.lockAspectRatio = false;
  updateAspectRatioUI();

  // 1. Initialize QR / Barcode Placement Editor (White Label + single active code mode)
  const qrContainer = document.getElementById('qrPlacementEditorContainer');
  qrEditor = new QrPlacementEditor(qrContainer, {
    stickerWidth: state.stickerWidth,
    stickerHeight: state.stickerHeight,
    labelImageSrc: null,
    labelStyle: state.labelStyle,
    sampleCode: state.startingCode,
    qrConfig: {
      enabled: true,
      xMm: 68,
      yMm: 22,
      sizeMm: 25,
      backgroundMode: 'transparent',
      transparentBg: true,
      colorLight: '#00000000',
      colorDark: '#000000',
      margin: 0,
      showSerial: true,
      backgroundBox: false,
      textFormat: '{code}',
      payloadFormat: '{code}'
    },
    barcodeConfig: {
      enabled: false,
      format: 'CODE128',
      xMm: 24,
      yMm: 27,
      widthMm: 52,
      heightMm: 20,
      rotationDeg: 0,
      colorDark: '#000000',
      backgroundMode: 'transparent',
      displayValue: true,
      textFormat: '{code}',
      payloadFormat: '{code}',
      fontSizePt: 9,
      quietMargin: 4
    },
    onChange: () => {
      syncEditorInputs();
      recalculateLayout(false);
    }
  });

  // 2. Initialize Sheet Preview
  const previewContainer = document.getElementById('sheetPreviewMount');
  sheetPreview = new SheetPreview(previewContainer, {
    onSelectSticker: (sticker) => openStickerInspector(sticker)
  });

  // 3. Render Sample Presets Grid
  renderSamplePresets();

  // 4. Bind All Input Controls & Listeners
  bindControls();
  syncEditorInputs();
  updateBarcodeValidation();

  // 5. Run Initial Optimization
  recalculateLayout(true);
}

/**
 * Switches Step 1 Label Source Mode ('white' | 'upload' | 'sample')
 */
function setLabelMode(mode) {
  state.labelMode = mode;

  document.querySelectorAll('.btn-label-mode').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-label-mode') === mode);
  });

  document.getElementById('panelWhiteLabel')?.classList.toggle('collapsed', mode !== 'white');
  document.getElementById('panelUploadDesign')?.classList.toggle('collapsed', mode !== 'upload');
  document.getElementById('panelSampleDesign')?.classList.toggle('collapsed', mode !== 'sample');

  if (mode === 'white') {
    state.labelStyle.mode = 'white';
    state.lockAspectRatio = false;
    qrEditor.setLabelImage(null);
    qrEditor.setLabelStyle(state.labelStyle);
    updateAspectRatioUI();
    recalculateLayout(false);
  } else if (mode === 'upload') {
    if (state.uploadedImage) {
      state.labelStyle.mode = 'image';
      state.labelImage = state.uploadedImage;
      if (state.uploadedAspectRatio) {
        state.imageAspectRatio = state.uploadedAspectRatio;
        state.lockAspectRatio = true;
      }
      qrEditor.setLabelStyle(state.labelStyle);
      qrEditor.setLabelImage(state.labelImage);
    } else {
      // Until user uploads a file, keep white preview clean
      state.labelStyle.mode = 'white';
      qrEditor.setLabelStyle(state.labelStyle);
      qrEditor.setLabelImage(null);
    }
    updateAspectRatioUI();
    recalculateLayout(false);
  } else if (mode === 'sample') {
    state.labelStyle.mode = 'image';
    qrEditor.setLabelStyle(state.labelStyle);
    const tmpl = SAMPLE_TEMPLATES.find((t) => t.id === state.selectedTemplateId) || SAMPLE_TEMPLATES[0];
    selectSampleTemplate(tmpl);
  }
}

/**
 * Switches active code type ('qr' | 'barcode') — strictly one active at a time.
 */
function setCodeMode(mode) {
  const nextMode = mode === 'barcode' ? 'barcode' : 'qr';
  state.codeMode = nextMode;

  document.querySelectorAll('.btn-code-mode').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-codemode') === nextMode);
  });

  const isBarcode = nextMode === 'barcode';
  qrEditor.setQrConfig({ enabled: !isBarcode });
  qrEditor.setBarcodeConfig({ enabled: isBarcode });
  qrEditor.setActiveElement(nextMode);

  document.getElementById('panelQrSettings')?.classList.toggle('collapsed', isBarcode);
  document.getElementById('panelBarcodeSettings')?.classList.toggle('collapsed', !isBarcode);

  updateBarcodeValidation();
  recalculateLayout(false);
}

/**
 * Validates current Barcode format against sample sequential code
 */
function updateBarcodeValidation() {
  const noticeEl = document.getElementById('barcodeValidationNotice');
  if (!noticeEl) return;
  const bcCfg = qrEditor.getBarcodeConfig();
  if (!bcCfg.enabled) {
    noticeEl.style.display = 'none';
    return;
  }
  const payload = formatCodeTemplate(bcCfg.payloadFormat, state.startingCode);
  const res = validateBarcodeValue(bcCfg.format, payload);
  if (res.valid) {
    noticeEl.style.display = 'none';
  } else {
    noticeEl.style.display = 'block';
    noticeEl.textContent = `⚠ "${payload}" is not valid for ${bcCfg.format} (${res.reason}). Switch to CODE128 or adjust Starting Code.`;
  }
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
  state.labelMode = 'sample';
  state.labelStyle.mode = 'image';
  state.selectedTemplateId = tmpl.id;
  document.querySelectorAll('.btn-preset-pill').forEach((b, idx) => {
    b.classList.toggle('active', SAMPLE_TEMPLATES[idx]?.id === tmpl.id);
  });
  state.labelImage = tmpl.generate(tmpl.defaultWidth * 300, tmpl.defaultHeight * 300);
  state.stickerWidth = tmpl.defaultWidth;
  state.stickerHeight = tmpl.defaultHeight;
  state.imageAspectRatio = tmpl.defaultWidth / tmpl.defaultHeight;
  state.lockAspectRatio = true;

  document.getElementById('inpStickerWidth').value = tmpl.defaultWidth;
  document.getElementById('inpStickerHeight').value = tmpl.defaultHeight;

  updateAspectRatioUI();
  updateSizeChipSelection(tmpl.defaultWidth, tmpl.defaultHeight);

  qrEditor.setLabelStyle(state.labelStyle);
  qrEditor.setStickerDimensions(tmpl.defaultWidth, tmpl.defaultHeight);
  qrEditor.setLabelImage(state.labelImage);
  if (tmpl.suggestedQr) {
    const curBgMode = qrEditor.qrConfig.backgroundMode || 'transparent';
    const isTrans = curBgMode === 'transparent';
    qrEditor.setQrConfig({
      ...tmpl.suggestedQr,
      enabled: state.codeMode !== 'barcode',
      backgroundMode: curBgMode,
      transparentBg: isTrans,
      backgroundBox: curBgMode === 'white_box',
      colorLight: isTrans ? '#00000000' : '#ffffff',
      colorDark: qrEditor.qrConfig.colorDark || '#000000',
      margin: isTrans ? 0 : 1
    });
    syncEditorInputs();
  }

  recalculateLayout(true);
}

/**
 * Binds UI inputs, buttons, drag & drop, and modals
 */
function bindControls() {
  // Step 1: Label Source Mode Tabs
  document.querySelectorAll('.btn-label-mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      setLabelMode(btn.getAttribute('data-label-mode'));
    });
  });

  // White Label Customization Controls
  const updateWhiteStyle = (patch) => {
    state.labelStyle = { ...state.labelStyle, ...patch };
    qrEditor.setLabelStyle(state.labelStyle);
    sheetPreview.updateStickerConfigs(qrEditor.getQrConfig(), qrEditor.getBarcodeConfig(), state.labelStyle);
  };

  const inpWhiteBgColor = document.getElementById('inpWhiteBgColor');
  if (inpWhiteBgColor) {
    inpWhiteBgColor.addEventListener('input', (e) => {
      const lbl = document.getElementById('lblWhiteBgHex');
      if (lbl) lbl.textContent = e.target.value.toUpperCase();
      updateWhiteStyle({ bgColor: e.target.value });
    });
  }

  const inpWhiteCornerRadius = document.getElementById('inpWhiteCornerRadius');
  if (inpWhiteCornerRadius) {
    inpWhiteCornerRadius.addEventListener('input', (e) => {
      updateWhiteStyle({ cornerRadiusMm: Math.max(0, parseFloat(e.target.value) || 0) });
    });
  }

  const selWhiteBorder = document.getElementById('selWhiteBorder');
  if (selWhiteBorder) {
    selWhiteBorder.addEventListener('change', (e) => {
      const val = e.target.value;
      updateWhiteStyle({
        showBorder: val !== 'none',
        borderWidthMm: val !== 'none' ? parseFloat(val) : 0.3
      });
    });
  }

  const inpWhiteBorderColor = document.getElementById('inpWhiteBorderColor');
  if (inpWhiteBorderColor) {
    inpWhiteBorderColor.addEventListener('input', (e) => {
      const lbl = document.getElementById('lblWhiteBorderHex');
      if (lbl) lbl.textContent = e.target.value.toUpperCase();
      updateWhiteStyle({ borderColor: e.target.value });
    });
  }

  const chkWhiteTitle = document.getElementById('chkWhiteTitle');
  if (chkWhiteTitle) {
    chkWhiteTitle.addEventListener('change', (e) => {
      document.getElementById('whiteTitleFields')?.classList.toggle('collapsed', !e.target.checked);
      updateWhiteStyle({ showTitle: e.target.checked });
    });
  }

  const bindWhiteTextField = (id, prop, isNum = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      updateWhiteStyle({ [prop]: isNum ? (parseFloat(e.target.value) || 0) : e.target.value });
    });
  };
  bindWhiteTextField('inpWhiteTitleText', 'titleText');
  bindWhiteTextField('inpWhiteSubtitleText', 'subtitleText');
  bindWhiteTextField('inpWhiteTitleFontPt', 'titleFontPt', true);
  bindWhiteTextField('inpWhiteTitleY', 'titleYPosMm', true);

  document.getElementById('selWhiteTitleAlign')?.addEventListener('change', (e) => {
    updateWhiteStyle({ titleAlign: e.target.value });
  });
  document.getElementById('inpWhiteTitleColor')?.addEventListener('input', (e) => {
    const lbl = document.getElementById('lblWhiteTitleHex');
    if (lbl) lbl.textContent = e.target.value.toUpperCase();
    updateWhiteStyle({ titleColor: e.target.value });
  });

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
      syncEditorInputs();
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
      syncEditorInputs();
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
      syncEditorInputs();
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
    updateBarcodeValidation();
    recalculateLayout(false);
  });

  // Step 3: Code Type Switcher (QR Code OR Barcode — one at a time)
  document.querySelectorAll('.btn-code-mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      setCodeMode(btn.getAttribute('data-codemode'));
    });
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
      if (sheetPreview) sheetPreview.updateStickerConfigs(qrEditor.getQrConfig(), qrEditor.getBarcodeConfig(), state.labelStyle);
    });
  }

  const inpQrY = document.getElementById('inpQrY');
  if (inpQrY) {
    inpQrY.addEventListener('input', (e) => {
      const val = Math.round((parseFloat(e.target.value) || 0) * 100) / 100;
      qrEditor.setQrConfig({ yMm: val, yInch: val / 25.4 });
      if (sheetPreview) sheetPreview.updateStickerConfigs(qrEditor.getQrConfig(), qrEditor.getBarcodeConfig(), state.labelStyle);
    });
  }

  document.getElementById('inpQrPayloadFormat')?.addEventListener('input', (e) => {
    qrEditor.setQrConfig({ payloadFormat: e.target.value });
    recalculateLayout(false);
  });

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

  // Barcode Studio Controls
  const setBarcodeBgMode = (mode) => {
    document.querySelectorAll('.btn-bc-bg-mode').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });
    qrEditor.setBarcodeConfig({ backgroundMode: mode });
    recalculateLayout(false);
  };

  document.querySelectorAll('.btn-bc-bg-mode').forEach((btn) => {
    btn.addEventListener('click', () => setBarcodeBgMode(btn.getAttribute('data-mode')));
  });

  const setBarcodeColor = (color) => {
    document.querySelectorAll('.btn-bc-color-swatch').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-color') === color);
    });
    const inpCustom = document.getElementById('inpCustomBarcodeColor');
    if (inpCustom && color !== '#ffffff') inpCustom.value = color;
    qrEditor.setBarcodeConfig({ colorDark: color });
    recalculateLayout(false);
  };

  document.querySelectorAll('.btn-bc-color-swatch').forEach((btn) => {
    btn.addEventListener('click', () => setBarcodeColor(btn.getAttribute('data-color')));
  });
  document.getElementById('inpCustomBarcodeColor')?.addEventListener('input', (e) => {
    setBarcodeColor(e.target.value);
  });

  document.getElementById('selBarcodeFormat')?.addEventListener('change', (e) => {
    qrEditor.setBarcodeConfig({ format: e.target.value });
    updateBarcodeValidation();
    recalculateLayout(false);
  });

  document.getElementById('selBarcodeRotation')?.addEventListener('change', (e) => {
    const newDeg = parseInt(e.target.value, 10) || 0;
    const cur = qrEditor.getBarcodeConfig();
    if (cur.rotationDeg !== newDeg) {
      qrEditor.setBarcodeConfig({
        rotationDeg: newDeg,
        widthMm: cur.heightMm,
        heightMm: cur.widthMm
      });
      syncEditorInputs();
      recalculateLayout(false);
    }
  });

  const bindBarcodeNumeric = (id, prop, minVal, precision = 10, refreshOnlyPreview = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      const raw = parseFloat(e.target.value);
      const val = Math.round((isNaN(raw) ? minVal : Math.max(minVal, raw)) * precision) / precision;
      qrEditor.setBarcodeConfig({ [prop]: val });
      if (refreshOnlyPreview && sheetPreview) {
        sheetPreview.updateStickerConfigs(qrEditor.getQrConfig(), qrEditor.getBarcodeConfig(), state.labelStyle);
      } else {
        recalculateLayout(false);
      }
    });
  };
  bindBarcodeNumeric('inpBarcodeWidth', 'widthMm', 12, 10);
  bindBarcodeNumeric('inpBarcodeHeight', 'heightMm', 6, 10);
  bindBarcodeNumeric('inpBarcodeX', 'xMm', 0, 100, true);
  bindBarcodeNumeric('inpBarcodeY', 'yMm', 0, 100, true);
  bindBarcodeNumeric('inpBarcodeFontSize', 'fontSizePt', 5, 1);
  bindBarcodeNumeric('inpBarcodeMargin', 'quietMargin', 0, 1);

  document.getElementById('inpBarcodePayloadFormat')?.addEventListener('input', (e) => {
    qrEditor.setBarcodeConfig({ payloadFormat: e.target.value });
    updateBarcodeValidation();
    recalculateLayout(false);
  });

  document.getElementById('inpBarcodeTextFormat')?.addEventListener('input', (e) => {
    qrEditor.setBarcodeConfig({ textFormat: e.target.value });
    recalculateLayout(false);
  });

  document.getElementById('selBarcodeShowText')?.addEventListener('change', (e) => {
    qrEditor.setBarcodeConfig({ displayValue: e.target.value === 'true' });
    recalculateLayout(false);
  });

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

function syncEditorInputs() {
  const cfg = qrEditor.getQrConfig();
  const bcCfg = qrEditor.getBarcodeConfig();

  const setIfIdle = (id, value) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) {
      el.value = value;
    }
  };

  setIfIdle('inpQrSize', cfg.sizeMm !== undefined ? cfg.sizeMm : Math.round((cfg.sizeInch || 1) * 25.4));
  setIfIdle('inpQrX', (cfg.xMm || 0).toFixed(2));
  setIfIdle('inpQrY', (cfg.yMm || 0).toFixed(2));

  setIfIdle('inpBarcodeWidth', bcCfg.widthMm ?? 52);
  setIfIdle('inpBarcodeHeight', bcCfg.heightMm ?? 20);
  setIfIdle('inpBarcodeX', (bcCfg.xMm || 0).toFixed(2));
  setIfIdle('inpBarcodeY', (bcCfg.yMm || 0).toFixed(2));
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
    state.labelMode = 'upload';
    state.labelStyle.mode = 'image';
    state.uploadedImage = e.target.result;
    state.labelImage = e.target.result;
    state.selectedTemplateId = null;

    document.querySelectorAll('.btn-label-mode').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-label-mode') === 'upload');
    });
    document.getElementById('panelWhiteLabel')?.classList.add('collapsed');
    document.getElementById('panelUploadDesign')?.classList.remove('collapsed');
    document.getElementById('panelSampleDesign')?.classList.add('collapsed');
    document.querySelectorAll('.btn-preset-pill').forEach(b => b.classList.remove('active'));

    // Check natural aspect ratio of uploaded image - STRICT ASPECT RATIO PRESERVATION
    const img = new Image();
    img.onload = () => {
      const naturalW = img.naturalWidth || img.width;
      const naturalH = img.naturalHeight || img.height;

      if (naturalW > 0 && naturalH > 0) {
        const exactAspectRatio = naturalW / naturalH;
        state.uploadedAspectRatio = exactAspectRatio;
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

      qrEditor.setLabelStyle(state.labelStyle);
      qrEditor.setStickerDimensions(state.stickerWidth, state.stickerHeight);
      qrEditor.setLabelImage(state.labelImage);
      syncEditorInputs();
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
    ...getStickerRenderParams()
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

  const renderParams = getStickerRenderParams();
  const qrPayload = formatCodeTemplate(renderParams.qrConfig.payloadFormat, sticker.code);
  const bcPayload = formatCodeTemplate(renderParams.barcodeConfig.payloadFormat, sticker.code);

  inspMetaText.innerHTML = `
    ${renderParams.qrConfig.enabled !== false ? `<div><strong>Sequential QR Payload:</strong> <span style="color: var(--accent-amber); font-family: var(--font-mono); font-weight: bold;">${qrPayload}</span></div>` : ''}
    ${renderParams.barcodeConfig.enabled ? `<div><strong>Sequential Barcode (${renderParams.barcodeConfig.format}):</strong> <span style="color: #38bdf8; font-family: var(--font-mono); font-weight: bold;">${bcPayload}</span></div>` : ''}
    <div><strong>Physical Dimensions:</strong> ${w.toFixed(1)} × ${h.toFixed(1)} mm (Scale: 100% / 300 DPI)</div>
    <div><strong>Sheet Location:</strong> Sheet ${sticker.sheetIndex + 1}, Row ${sticker.row + 1}, Column ${sticker.col + 1}</div>
    <div><strong>Physical Coordinates on Sheet:</strong> X = ${x.toFixed(1)} mm, Y = ${y.toFixed(1)} mm</div>
  `;

  // Render high-res sticker to inspector canvas
  const canvas = await renderCompositeSticker({
    ...renderParams,
    code: sticker.code,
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
    ...getStickerRenderParams(),
    code: s.code,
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
      ...getStickerRenderParams(),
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
      ...getStickerRenderParams(),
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
      ...getStickerRenderParams(),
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
      ...getStickerRenderParams()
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
      ...getStickerRenderParams(),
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
          ...getStickerRenderParams(),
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
        ...getStickerRenderParams(),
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
