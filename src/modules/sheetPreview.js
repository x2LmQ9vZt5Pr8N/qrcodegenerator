/**
 * Interactive Full-Sheet Print Preview & Navigation Component
 * Provides smooth canvas zooming, panning, sheet navigation, sticker inspection tooltip, and crop marks.
 */
import { renderFullSheetCanvas } from './exporter.js';

export class SheetPreview {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.options = options;
    this.layout = null;
    this.labelImage = null;
    this.labelStyle = { mode: 'white', bgColor: '#ffffff' };
    this.stickerSize = { width: 100, height: 75 };
    this.qrConfig = {};
    this.barcodeConfig = {};
    
    this.currentSheetIndex = 0;
    this.zoomLevel = 1.0; // 1.0 = Fit to container
    this.panX = 0;
    this.panY = 0;
    this.isPanning = false;
    this.panStartX = 0;
    this.panStartY = 0;

    this.showCropMarks = true;
    this.showGridGuides = true;
    this.showJobHeader = false;

    this.onSelectSticker = options.onSelectSticker || (() => {});
    this.onSheetChange = options.onSheetChange || (() => {});

    this.initDOM();
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="sheet-preview-container">
        <!-- Top Toolbar -->
        <div class="sheet-toolbar">
          <div class="sheet-nav-controls">
            <button type="button" class="btn-tool" id="btnPrevSheet" title="Previous Sheet">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"></polyline></svg>
            </button>
            <div class="sheet-indicator" id="sheetIndicator">
              <span class="sheet-cur" id="lblCurrentSheet">Sheet 1</span>
              <span class="sheet-sep">of</span>
              <span class="sheet-tot" id="lblTotalSheets">1</span>
            </div>
            <button type="button" class="btn-tool" id="btnNextSheet" title="Next Sheet">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
          </div>

          <div class="sheet-status-pills" id="sheetStatusPills">
            <span class="badge-pill badge-primary" id="badgeSheetDim">305 × 457 mm Sheet</span>
            <span class="badge-pill badge-accent" id="badgeGridInfo">3 cols × 5 rows</span>
            <span class="badge-pill badge-success" id="badgePerSheet">15 / Sheet</span>
            <span class="badge-pill badge-info" id="badgeOrientation">Normal</span>
          </div>

          <div class="sheet-zoom-controls">
            <button type="button" class="btn-tool" id="btnZoomOut" title="Zoom Out">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
            </button>
            <span class="zoom-value" id="lblZoomLevel">Fit</span>
            <button type="button" class="btn-tool" id="btnZoomIn" title="Zoom In">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line><line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line></svg>
            </button>
            <button type="button" class="btn-tool" id="btnZoomFit" title="Fit to Screen">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path></svg>
            </button>
            <button type="button" class="btn-tool" id="btnZoom100" title="100% Actual Scale">100%</button>
          </div>
        </div>

        <!-- Viewport Workspace -->
        <div class="sheet-viewport" id="sheetViewport">
          <div class="sheet-canvas-wrapper" id="sheetCanvasWrapper">
            <canvas id="mainSheetCanvas" class="sheet-render-canvas"></canvas>
            <div class="sheet-interactive-overlay" id="interactiveOverlay"></div>
          </div>
          <div class="sheet-loading-overlay" id="sheetLoadingOverlay">
            <div class="spinner-ring"></div>
            <span class="loading-text">Rendering Full Sheet Preview...</span>
          </div>
        </div>

        <!-- Sheet Thumbnails Carousel Bar -->
        <div class="sheet-thumbs-bar" id="sheetThumbsBar"></div>

        <!-- Sticker Hover Tooltip -->
        <div class="sticker-hover-tooltip" id="stickerTooltip" style="display: none;"></div>
      </div>
    `;

    this.viewportEl = this.container.querySelector('#sheetViewport');
    this.wrapperEl = this.container.querySelector('#sheetCanvasWrapper');
    this.canvasEl = this.container.querySelector('#mainSheetCanvas');
    this.overlayEl = this.container.querySelector('#interactiveOverlay');
    this.loadingEl = this.container.querySelector('#sheetLoadingOverlay');
    this.tooltipEl = this.container.querySelector('#stickerTooltip');
    this.thumbsBarEl = this.container.querySelector('#sheetThumbsBar');

    this.lblCurrentSheet = this.container.querySelector('#lblCurrentSheet');
    this.lblTotalSheets = this.container.querySelector('#lblTotalSheets');
    this.lblZoomLevel = this.container.querySelector('#lblZoomLevel');

    this.badgeSheetDim = this.container.querySelector('#badgeSheetDim');
    this.badgeGridInfo = this.container.querySelector('#badgeGridInfo');
    this.badgePerSheet = this.container.querySelector('#badgePerSheet');
    this.badgeOrientation = this.container.querySelector('#badgeOrientation');

    this.bindEvents();
  }

  bindEvents() {
    // Navigation
    this.container.querySelector('#btnPrevSheet').addEventListener('click', () => this.prevSheet());
    this.container.querySelector('#btnNextSheet').addEventListener('click', () => this.nextSheet());

    // Zoom
    this.container.querySelector('#btnZoomIn').addEventListener('click', () => this.zoom(1.25));
    this.container.querySelector('#btnZoomOut').addEventListener('click', () => this.zoom(0.8));
    this.container.querySelector('#btnZoomFit').addEventListener('click', () => this.fitToScreen());
    this.container.querySelector('#btnZoom100').addEventListener('click', () => this.setZoom(1.0));

    // Mouse Wheel Zoom
    this.viewportEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.85;
      this.zoom(factor);
    }, { passive: false });

    // Pan & Drag Viewport
    this.viewportEl.addEventListener('mousedown', (e) => {
      if (e.target.closest('.interactive-sticker-cell')) return; // Allow sticker click
      this.isPanning = true;
      this.panStartX = e.clientX - this.panX;
      this.panStartY = e.clientY - this.panY;
      this.viewportEl.classList.add('is-panning');
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isPanning) return;
      this.panX = e.clientX - this.panStartX;
      this.panY = e.clientY - this.panStartY;
      this.applyTransform();
    });

    window.addEventListener('mouseup', () => {
      if (this.isPanning) {
        this.isPanning = false;
        this.viewportEl.classList.remove('is-panning');
      }
    });

    // Resize window
    window.addEventListener('resize', () => {
      if (this.zoomLevel === 'fit') {
        this.fitToScreen();
      }
    });
  }

  setData({ layout, labelImage, labelStyle, stickerSize, qrConfig, barcodeConfig }) {
    this.layout = layout;
    this.labelImage = labelImage;
    if (labelStyle) this.labelStyle = labelStyle;
    this.stickerSize = stickerSize;
    this.qrConfig = qrConfig;
    if (barcodeConfig) this.barcodeConfig = barcodeConfig;

    if (this.currentSheetIndex >= (layout?.sheets?.length || 1)) {
      this.currentSheetIndex = 0;
    }

    this.render();
  }

  updateStickerConfigs(qrConfig, barcodeConfig, labelStyle) {
    if (qrConfig) this.qrConfig = qrConfig;
    if (barcodeConfig) this.barcodeConfig = barcodeConfig;
    if (labelStyle) this.labelStyle = labelStyle;
    this.render();
  }

  setSheetIndex(index) {
    if (!this.layout || !this.layout.sheets[index]) return;
    this.currentSheetIndex = index;
    this.render();
    this.onSheetChange(this.currentSheetIndex);
  }

  prevSheet() {
    if (this.currentSheetIndex > 0) {
      this.setSheetIndex(this.currentSheetIndex - 1);
    }
  }

  nextSheet() {
    if (this.layout && this.currentSheetIndex < this.layout.sheets.length - 1) {
      this.setSheetIndex(this.currentSheetIndex + 1);
    }
  }

  zoom(factor) {
    let current = typeof this.zoomLevel === 'number' ? this.zoomLevel : 1.0;
    let nextZoom = Math.max(0.2, Math.min(4.0, current * factor));
    this.setZoom(nextZoom);
  }

  setZoom(val) {
    this.zoomLevel = val;
    this.lblZoomLevel.textContent = `${Math.round(val * 100)}%`;
    this.applyTransform();
  }

  fitToScreen() {
    if (!this.layout) return;
    const viewW = this.viewportEl.clientWidth - 40;
    const viewH = this.viewportEl.clientHeight - 40;
    if (viewW <= 0 || viewH <= 0) return;

    // Display aspect ratio of 304.8 x 457.2 mm sheet
    const sheetW = this.layout.sheetWidth;
    const sheetH = this.layout.sheetHeight;
    const baseScale = 60 / 25.4; // Virtual pixels per mm

    const scaleW = viewW / (sheetW * baseScale);
    const scaleH = viewH / (sheetH * baseScale);
    const fitScale = Math.min(scaleW, scaleH);

    this.panX = 0;
    this.panY = 0;
    this.zoomLevel = 'fit';
    this.lblZoomLevel.textContent = 'Fit';

    this.wrapperEl.style.transform = `translate(0px, 0px) scale(${fitScale.toFixed(3)})`;
  }

  applyTransform() {
    const scale = typeof this.zoomLevel === 'number' ? this.zoomLevel : 1.0;
    this.wrapperEl.style.transform = `translate(${this.panX}px, ${this.panY}px) scale(${scale})`;
  }

  async render() {
    if (!this.layout || !this.layout.sheets.length) return;

    const totalSheets = this.layout.sheets.length;
    const currentSheet = this.layout.sheets[this.currentSheetIndex] || this.layout.sheets[0];

    // Update Header Text & Badges
    this.lblCurrentSheet.textContent = `Sheet ${currentSheet.sheetNumber}`;
    this.lblTotalSheets.textContent = `${totalSheets}`;

    this.badgeSheetDim.textContent = `${this.layout.sheetWidth.toFixed(1)} × ${this.layout.sheetHeight.toFixed(1)} mm Sheet`;
    this.badgeGridInfo.textContent = `${this.layout.columns} cols × ${this.layout.rows} rows`;
    this.badgePerSheet.textContent = `${currentSheet.stickerCount} Stickers on Sheet`;
    this.badgeOrientation.textContent = this.layout.isRotated ? 'Rotated 90°' : 'Normal Orientation';

    // Show loading spinner
    this.loadingEl.style.display = 'flex';

    try {
      // Render sheet at 150 DPI for snappy, smooth UI preview
      const previewDpi = 150;
      const sheetCanvas = await renderFullSheetCanvas({
        layout: this.layout,
        sheetIndex: this.currentSheetIndex,
        labelImage: this.labelImage,
        labelStyle: this.labelStyle,
        stickerSize: this.stickerSize,
        qrConfig: this.qrConfig,
        barcodeConfig: this.barcodeConfig,
        dpi: previewDpi,
        showCropMarks: this.showCropMarks,
        showJobHeader: this.showJobHeader
      });

      // Update Main Canvas
      this.canvasEl.width = sheetCanvas.width;
      this.canvasEl.height = sheetCanvas.height;
      const ctx = this.canvasEl.getContext('2d');
      ctx.drawImage(sheetCanvas, 0, 0);

      // Match wrapper dimensions in virtual mm (scale base: 60 / 25.4 px per mm)
      const baseScale = 60 / 25.4;
      this.wrapperEl.style.width = `${this.layout.sheetWidth * baseScale}px`;
      this.wrapperEl.style.height = `${this.layout.sheetHeight * baseScale}px`;

      // Build Interactive Overlay with clickable sticker cells
      this.buildInteractiveOverlay(currentSheet, baseScale);

      // Build Sheet Thumbnails
      this.buildThumbnails();

      if (this.zoomLevel === 'fit' || !this.hasFittedOnce) {
        this.fitToScreen();
        this.hasFittedOnce = true;
      }
    } catch (err) {
      console.error('Sheet Preview Render Error:', err);
    } finally {
      this.loadingEl.style.display = 'none';
    }
  }

  buildInteractiveOverlay(sheetData, baseScale) {
    this.overlayEl.innerHTML = '';

    sheetData.stickers.forEach((sticker) => {
      const cell = document.createElement('div');
      cell.className = 'interactive-sticker-cell';
      const x = sticker.xMm !== undefined ? sticker.xMm : sticker.xInch * 25.4;
      const y = sticker.yMm !== undefined ? sticker.yMm : sticker.yInch * 25.4;
      const w = sticker.widthMm !== undefined ? sticker.widthMm : sticker.widthInch * 25.4;
      const h = sticker.heightMm !== undefined ? sticker.heightMm : sticker.heightInch * 25.4;

      cell.style.left = `${x * baseScale}px`;
      cell.style.top = `${y * baseScale}px`;
      cell.style.width = `${w * baseScale}px`;
      cell.style.height = `${h * baseScale}px`;

      // Badge on sticker
      cell.innerHTML = `
        <div class="sticker-index-tag">#${sticker.globalIndex + 1}</div>
        <div class="sticker-code-tag">${sticker.code}</div>
      `;

      // Hover Tooltip
      cell.addEventListener('mouseenter', (e) => {
        this.showTooltip(e, sticker);
      });

      cell.addEventListener('mousemove', (e) => {
        this.moveTooltip(e);
      });

      cell.addEventListener('mouseleave', () => {
        this.hideTooltip();
      });

      // Click to inspect sticker
      cell.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSelectSticker(sticker);
      });

      this.overlayEl.appendChild(cell);
    });
  }

  showTooltip(e, sticker) {
    const x = sticker.xMm !== undefined ? sticker.xMm : sticker.xInch * 25.4;
    const y = sticker.yMm !== undefined ? sticker.yMm : sticker.yInch * 25.4;
    const w = sticker.widthMm !== undefined ? sticker.widthMm : sticker.widthInch * 25.4;
    const h = sticker.heightMm !== undefined ? sticker.heightMm : sticker.heightInch * 25.4;

    this.tooltipEl.innerHTML = `
      <div class="tooltip-header">
        <span class="tooltip-badge">Sticker #${sticker.globalIndex + 1}</span>
        <span class="tooltip-code">${sticker.code}</span>
      </div>
      <div class="tooltip-meta">
        <div><strong>Sheet:</strong> ${sticker.sheetIndex + 1} / ${this.layout.sheetsRequired}</div>
        <div><strong>Grid Position:</strong> Row ${sticker.row + 1}, Col ${sticker.col + 1}</div>
        <div><strong>Coordinates:</strong> X: ${x.toFixed(1)} mm, Y: ${y.toFixed(1)} mm</div>
        <div><strong>Dimensions:</strong> ${w.toFixed(1)} × ${h.toFixed(1)} mm ${sticker.isRotated ? '(Rotated 90°)' : ''}</div>
      </div>
      <div class="tooltip-hint">Click sticker to inspect high-resolution preview</div>
    `;
    this.tooltipEl.style.display = 'block';
    this.moveTooltip(e);
  }

  moveTooltip(e) {
    const x = e.clientX + 16;
    const y = e.clientY + 16;
    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${y}px`;
  }

  hideTooltip() {
    this.tooltipEl.style.display = 'none';
  }

  buildThumbnails() {
    if (!this.layout) return;
    this.thumbsBarEl.innerHTML = '';

    this.layout.sheets.forEach((sh, idx) => {
      const thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.className = `sheet-thumb-card ${idx === this.currentSheetIndex ? 'active' : ''}`;
      thumb.innerHTML = `
        <div class="thumb-paper">
          <div class="thumb-mini-grid">
            ${Array.from({ length: Math.min(12, sh.stickerCount) }).map(() => '<div class="mini-box"></div>').join('')}
          </div>
        </div>
        <div class="thumb-label">Sheet ${sh.sheetNumber} (${sh.stickerCount})</div>
      `;

      thumb.addEventListener('click', () => {
        this.setSheetIndex(idx);
      });

      this.thumbsBarEl.appendChild(thumb);
    });
  }
}
