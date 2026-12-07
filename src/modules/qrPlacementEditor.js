/**
 * Visual Interactive QR & Barcode Placement Editor (Millimeter-First)
 * Supports simultaneous drag-and-drop, corner resizing, 0.01 mm arrow-key nudging,
 * and snap alignment for both QR Code and 1D Barcode on either White Labels or Uploaded Designs.
 */
import { formatCodeTemplate } from './qrEngine.js';

export class QrPlacementEditor {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.options = options;

    this.stickerWidthMm = options.stickerWidth || 100;
    this.stickerHeightMm = options.stickerHeight || 75;
    this.labelImageSrc = options.labelImageSrc || null;

    this.labelStyle = {
      mode: 'white',
      bgColor: '#ffffff',
      showBorder: false,
      borderColor: '#0f172a',
      borderWidthMm: 0.4,
      cornerRadiusMm: 0,
      showTitle: false,
      titleText: 'PRODUCT LABEL',
      subtitleText: '',
      titleColor: '#0f172a',
      titleFontPt: 11,
      titleAlign: 'center',
      titleYPosMm: 4,
      ...(options.labelStyle || {})
    };

    const rawQr = options.qrConfig || {};
    const sizeMm = rawQr.sizeMm ?? 25;
    const xMm = rawQr.xMm ?? 68;
    const yMm = rawQr.yMm ?? 22;

    this.qrConfig = {
      enabled: rawQr.enabled ?? true,
      sizeMm,
      xMm,
      yMm,
      sizeInch: sizeMm / 25.4,
      xInch: xMm / 25.4,
      yInch: yMm / 25.4,
      errorCorrection: rawQr.errorCorrection ?? 'M',
      colorDark: rawQr.colorDark ?? '#000000',
      colorLight: rawQr.colorLight ?? '#00000000',
      margin: rawQr.margin ?? 0,
      backgroundMode: rawQr.backgroundMode ?? 'transparent',
      transparentBg: rawQr.transparentBg ?? true,
      backgroundBox: rawQr.backgroundBox ?? false,
      boxBgColor: rawQr.boxBgColor ?? '#ffffff',
      bgPaddingMm: rawQr.bgPaddingMm ?? 1.5,
      bgRadiusMm: rawQr.bgRadiusMm ?? 1.2,
      showSerial: rawQr.showSerial ?? true,
      serialPosition: rawQr.serialPosition ?? 'bottom',
      textFormat: rawQr.textFormat ?? '{code}',
      payloadFormat: rawQr.payloadFormat ?? '{code}',
      fontSizePt: rawQr.fontSizePt ?? 9,
      textColor: rawQr.textColor ?? '#000000',
      textBgColor: rawQr.textBgColor ?? 'transparent',
      fontWeight: 'bold',
      fontFamily: 'monospace'
    };

    const rawBc = options.barcodeConfig || {};
    this.barcodeConfig = {
      enabled: rawBc.enabled ?? true,
      format: rawBc.format ?? 'CODE128',
      xMm: rawBc.xMm ?? 8,
      yMm: rawBc.yMm ?? 46,
      widthMm: rawBc.widthMm ?? 52,
      heightMm: rawBc.heightMm ?? 20,
      rotationDeg: rawBc.rotationDeg ?? 0,
      colorDark: rawBc.colorDark ?? '#000000',
      backgroundMode: rawBc.backgroundMode ?? 'transparent',
      boxBgColor: rawBc.boxBgColor ?? '#ffffff',
      bgPaddingMm: rawBc.bgPaddingMm ?? 1.5,
      bgRadiusMm: rawBc.bgRadiusMm ?? 1.2,
      displayValue: rawBc.displayValue ?? true,
      textFormat: rawBc.textFormat ?? '{code}',
      payloadFormat: rawBc.payloadFormat ?? '{code}',
      fontSizePt: rawBc.fontSizePt ?? 9,
      quietMargin: rawBc.quietMargin ?? 4
    };

    this.sampleCode = options.sampleCode || 'A00001';
    this.onChange = options.onChange || (() => {});
    this.onActiveElementChange = options.onActiveElementChange || (() => {});

    this.activeElement = this.qrConfig.enabled ? 'qr' : 'barcode';
    this.isSelected = false;

    this.initDOM();
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="qr-editor-wrapper">
        <div class="qr-canvas-stage-wrapper">
          <div class="qr-canvas-stage" id="qrStage">
            <img id="qrLabelBackdrop" class="qr-label-backdrop" src="" alt="Label Backdrop" />
            <div class="white-label-title-preview" id="whiteTitlePreview" style="display:none;">
              <div class="wl-title-line" id="wlTitleLine"></div>
              <div class="wl-subtitle-line" id="wlSubtitleLine"></div>
            </div>

            <!-- QR Handle -->
            <div class="qr-box-handle" id="qrHandle" tabindex="0" role="button" aria-label="QR Code position">
              <div class="qr-box-content">
                <div class="qr-code-icon-placeholder">
                  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="3" width="7" height="7"></rect>
                    <rect x="14" y="3" width="7" height="7"></rect>
                    <rect x="3" y="14" width="7" height="7"></rect>
                    <path d="M14 14h.01M17 14h3M14 17h3M17 20h3M14 20h.01"></path>
                  </svg>
                </div>
                <div class="qr-box-label">QR</div>
                <div class="qr-box-serial" id="qrHandleSerial">${this.sampleCode}</div>
              </div>
              <div class="qr-resize-grip" id="qrResizeGrip" title="Drag to Resize QR"></div>
            </div>

            <!-- Barcode Handle -->
            <div class="qr-box-handle barcode-box-handle" id="barcodeHandle" tabindex="0" role="button" aria-label="Barcode position">
              <div class="qr-box-content barcode-box-content">
                <div class="barcode-bars-preview" aria-hidden="true"></div>
                <div class="qr-box-label barcode-box-label" id="barcodeHandleLabel">BARCODE</div>
                <div class="qr-box-serial barcode-box-serial" id="barcodeHandleSerial">${this.sampleCode}</div>
              </div>
              <div class="qr-resize-grip barcode-resize-grip" id="barcodeResizeGrip" title="Drag to Resize Barcode Width & Height"></div>
            </div>
          </div>
          <div class="qr-dimension-tag" id="qrDimTag">${Math.round(this.stickerWidthMm)} × ${Math.round(this.stickerHeightMm)} mm</div>
        </div>

        <div class="qr-nudge-bar" id="qrNudgeBar">
          <div class="nudge-hint-group">
            <span class="keyboard-icon">⌨</span>
            <span class="nudge-hint-text" id="qrNudgeStatus">Click QR or Barcode • <strong>Arrow Keys</strong>: 0.01 mm • Shift: 0.10 mm</span>
          </div>
          <div class="nudge-buttons-group">
            <button type="button" class="btn-nudge" data-dir="left" title="Nudge Left 0.01 mm (or ← key)">◀</button>
            <button type="button" class="btn-nudge" data-dir="up" title="Nudge Up 0.01 mm (or ↑ key)">▲</button>
            <button type="button" class="btn-nudge" data-dir="down" title="Nudge Down 0.01 mm (or ↓ key)">▼</button>
            <button type="button" class="btn-nudge" data-dir="right" title="Nudge Right 0.01 mm (or → key)">▶</button>
          </div>
        </div>

        <div class="qr-quick-align-bar">
          <span class="align-title">Snap Align:</span>
          <button type="button" class="btn-snap" data-pos="tl" title="Top-Left">↖ TL</button>
          <button type="button" class="btn-snap" data-pos="tc" title="Top-Center">⬆ TC</button>
          <button type="button" class="btn-snap" data-pos="tr" title="Top-Right">↗ TR</button>
          <button type="button" class="btn-snap" data-pos="c" title="Center">✥ Center</button>
          <button type="button" class="btn-snap" data-pos="bl" title="Bottom-Left">↙ BL</button>
          <button type="button" class="btn-snap" data-pos="bc" title="Bottom-Center">⬇ BC</button>
          <button type="button" class="btn-snap" data-pos="br" title="Bottom-Right">↘ BR</button>
        </div>
      </div>
    `;

    this.stageEl = this.container.querySelector('#qrStage');
    this.backdropEl = this.container.querySelector('#qrLabelBackdrop');
    this.whiteTitleEl = this.container.querySelector('#whiteTitlePreview');
    this.wlTitleLineEl = this.container.querySelector('#wlTitleLine');
    this.wlSubtitleLineEl = this.container.querySelector('#wlSubtitleLine');

    this.qrHandleEl = this.container.querySelector('#qrHandle');
    this.qrResizeGripEl = this.container.querySelector('#qrResizeGrip');
    this.qrSerialEl = this.container.querySelector('#qrHandleSerial');

    this.barcodeHandleEl = this.container.querySelector('#barcodeHandle');
    this.barcodeResizeGripEl = this.container.querySelector('#barcodeResizeGrip');
    this.barcodeLabelEl = this.container.querySelector('#barcodeHandleLabel');
    this.barcodeSerialEl = this.container.querySelector('#barcodeHandleSerial');

    this.dimTagEl = this.container.querySelector('#qrDimTag');
    this.nudgeStatusEl = this.container.querySelector('#qrNudgeStatus');

    this.bindEvents();
    this.update();
  }

  setSampleCode(code) {
    this.sampleCode = code || 'A00001';
    this.update();
  }

  setStickerDimensions(width, height) {
    this.stickerWidthMm = Math.max(10, parseFloat(width) || 100);
    this.stickerHeightMm = Math.max(10, parseFloat(height) || 75);
    this.clampPosition('qr');
    this.clampPosition('barcode');
    this.update();
  }

  setLabelImage(src) {
    this.labelImageSrc = src;
    this.update();
  }

  setLabelStyle(newStyle) {
    this.labelStyle = { ...this.labelStyle, ...newStyle };
    this.update();
  }

  setQrConfig(newConfig) {
    if (newConfig.sizeMm !== undefined) newConfig.sizeInch = newConfig.sizeMm / 25.4;
    if (newConfig.xMm !== undefined) newConfig.xInch = newConfig.xMm / 25.4;
    if (newConfig.yMm !== undefined) newConfig.yInch = newConfig.yMm / 25.4;

    this.qrConfig = { ...this.qrConfig, ...newConfig };
    this.clampPosition('qr');
    this.ensureValidActiveElement();
    this.update();
    this.refreshNudgeStatus();
  }

  setBarcodeConfig(newConfig) {
    this.barcodeConfig = { ...this.barcodeConfig, ...newConfig };
    this.clampPosition('barcode');
    this.ensureValidActiveElement();
    this.update();
    this.refreshNudgeStatus();
  }

  getQrConfig() {
    return { ...this.qrConfig };
  }

  getBarcodeConfig() {
    return { ...this.barcodeConfig };
  }

  getLabelStyle() {
    return { ...this.labelStyle };
  }

  getActiveElement() {
    return this.activeElement;
  }

  setActiveElement(kind, focusHandle = false) {
    if (kind === 'qr' && this.qrConfig.enabled === false) return;
    if (kind === 'barcode' && !this.barcodeConfig.enabled) return;

    this.activeElement = kind;
    this.isSelected = true;
    this.updateActivePills();
    if (focusHandle) {
      const targetEl = kind === 'qr' ? this.qrHandleEl : this.barcodeHandleEl;
      if (targetEl) targetEl.focus();
    }
    this.refreshNudgeStatus();
    this.onActiveElementChange(kind);
  }

  ensureValidActiveElement() {
    const qrOn = this.qrConfig.enabled !== false;
    const bcOn = Boolean(this.barcodeConfig.enabled);
    if (this.activeElement === 'qr' && !qrOn && bcOn) {
      this.activeElement = 'barcode';
    } else if (this.activeElement === 'barcode' && !bcOn && qrOn) {
      this.activeElement = 'qr';
    }
  }

  /**
   * Returns mutable coordinates/dimensions descriptor for the given element kind.
   */
  getElementGeom(kind) {
    if (kind === 'barcode') {
      return {
        x: this.barcodeConfig.xMm,
        y: this.barcodeConfig.yMm,
        w: this.barcodeConfig.widthMm,
        h: this.barcodeConfig.heightMm,
        apply: (x, y, w, h) => {
          this.barcodeConfig.xMm = x;
          this.barcodeConfig.yMm = y;
          if (w !== undefined) this.barcodeConfig.widthMm = w;
          if (h !== undefined) this.barcodeConfig.heightMm = h;
        }
      };
    }
    return {
      x: this.qrConfig.xMm,
      y: this.qrConfig.yMm,
      w: this.qrConfig.sizeMm,
      h: this.qrConfig.sizeMm,
      apply: (x, y, w) => {
        this.qrConfig.xMm = x;
        this.qrConfig.yMm = y;
        if (w !== undefined) this.qrConfig.sizeMm = w;
        this.qrConfig.sizeInch = this.qrConfig.sizeMm / 25.4;
        this.qrConfig.xInch = this.qrConfig.xMm / 25.4;
        this.qrConfig.yInch = this.qrConfig.yMm / 25.4;
      }
    };
  }

  clampPosition(kind = this.activeElement) {
    if (kind === 'barcode') {
      const w = Math.max(12, Math.min(this.stickerWidthMm, this.barcodeConfig.widthMm || 45));
      const h = Math.max(6, Math.min(this.stickerHeightMm, this.barcodeConfig.heightMm || 18));
      const maxX = Math.max(0, this.stickerWidthMm - w);
      const maxY = Math.max(0, this.stickerHeightMm - h);

      this.barcodeConfig.widthMm = Math.round(w * 10) / 10;
      this.barcodeConfig.heightMm = Math.round(h * 10) / 10;
      this.barcodeConfig.xMm = Math.round(Math.max(0, Math.min(maxX, this.barcodeConfig.xMm || 0)) * 100) / 100;
      this.barcodeConfig.yMm = Math.round(Math.max(0, Math.min(maxY, this.barcodeConfig.yMm || 0)) * 100) / 100;
      return;
    }

    const minSize = 8;
    const maxSize = Math.min(this.stickerWidthMm, this.stickerHeightMm);
    const size = Math.max(minSize, Math.min(maxSize, this.qrConfig.sizeMm || 25));
    const maxX = Math.max(0, this.stickerWidthMm - size);
    const maxY = Math.max(0, this.stickerHeightMm - size);

    this.qrConfig.sizeMm = Math.round(size * 10) / 10;
    this.qrConfig.xMm = Math.round(Math.max(0, Math.min(maxX, this.qrConfig.xMm || 0)) * 100) / 100;
    this.qrConfig.yMm = Math.round(Math.max(0, Math.min(maxY, this.qrConfig.yMm || 0)) * 100) / 100;
    this.qrConfig.sizeInch = this.qrConfig.sizeMm / 25.4;
    this.qrConfig.xInch = this.qrConfig.xMm / 25.4;
    this.qrConfig.yInch = this.qrConfig.yMm / 25.4;
  }

  snapTo(position) {
    const geom = this.getElementGeom(this.activeElement);
    const margin = 3;
    let x = geom.x;
    let y = geom.y;

    switch (position) {
      case 'tl': x = margin; y = margin; break;
      case 'tc': x = (this.stickerWidthMm - geom.w) / 2; y = margin; break;
      case 'tr': x = this.stickerWidthMm - geom.w - margin; y = margin; break;
      case 'bl': x = margin; y = this.stickerHeightMm - geom.h - margin; break;
      case 'bc': x = (this.stickerWidthMm - geom.w) / 2; y = this.stickerHeightMm - geom.h - margin; break;
      case 'br': x = this.stickerWidthMm - geom.w - margin; y = this.stickerHeightMm - geom.h - margin; break;
      case 'c':  x = (this.stickerWidthMm - geom.w) / 2; y = (this.stickerHeightMm - geom.h) / 2; break;
    }

    geom.apply(x, y);
    this.clampPosition(this.activeElement);
    this.update();
    this.refreshNudgeStatus();
    this.emitChange();
  }

  nudge(stepX, stepY, isShift = false, isCtrl = false) {
    let stepMm = 0.01;
    if (isCtrl) stepMm = 1.0;
    else if (isShift) stepMm = 0.10;

    const geom = this.getElementGeom(this.activeElement);
    const newX = Math.round((geom.x + stepX * stepMm) * 100) / 100;
    const newY = Math.round((geom.y + stepY * stepMm) * 100) / 100;

    geom.apply(newX, newY);
    this.clampPosition(this.activeElement);
    this.update();
    this.refreshNudgeStatus();
    this.emitChange();
  }

  emitChange() {
    this.onChange({ qrConfig: this.qrConfig, barcodeConfig: this.barcodeConfig });
  }

  refreshNudgeStatus() {
    if (!this.nudgeStatusEl) return;
    if (!this.isSelected) {
      this.nudgeStatusEl.innerHTML = 'Click QR or Barcode • <strong>Arrow Keys</strong>: 0.01 mm • Shift: 0.10 mm';
      return;
    }
    const label = this.activeElement === 'barcode' ? 'Barcode' : 'QR';
    const geom = this.getElementGeom(this.activeElement);
    this.nudgeStatusEl.innerHTML = `<strong>${label}:</strong> X: ${geom.x.toFixed(2)} mm • Y: ${geom.y.toFixed(2)} mm (Arrows: 0.01 mm • Shift: 0.10 mm)`;
  }

  updateActivePills() {
    this.qrHandleEl.classList.toggle('is-focused', this.isSelected && this.activeElement === 'qr');
    this.barcodeHandleEl.classList.toggle('is-focused', this.isSelected && this.activeElement === 'barcode');
  }

  bindElementHandle(handleEl, resizeGripEl, kind) {
    handleEl.addEventListener('focus', () => {
      this.activeElement = kind;
      this.isSelected = true;
      this.updateActivePills();
      this.refreshNudgeStatus();
      this.onActiveElementChange(kind);
    });

    handleEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setActiveElement(kind, true);
    });

    // Drag to move
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let initialXMm = 0;
    let initialYMm = 0;

    const startDrag = (e) => {
      if (e.target === resizeGripEl) return;
      e.preventDefault();
      e.stopPropagation();
      this.setActiveElement(kind, true);
      dragging = true;
      startX = e.touches ? e.touches[0].clientX : e.clientX;
      startY = e.touches ? e.touches[0].clientY : e.clientY;
      const geom = this.getElementGeom(kind);
      initialXMm = geom.x;
      initialYMm = geom.y;

      document.addEventListener('mousemove', onDrag);
      document.addEventListener('mouseup', endDrag);
      document.addEventListener('touchmove', onDrag, { passive: false });
      document.addEventListener('touchend', endDrag);
    };

    const onDrag = (e) => {
      if (!dragging) return;
      if (e.cancelable) e.preventDefault();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const rect = this.stageEl.getBoundingClientRect();

      const deltaXMm = ((clientX - startX) / rect.width) * this.stickerWidthMm;
      const deltaYMm = ((clientY - startY) / rect.height) * this.stickerHeightMm;

      const geom = this.getElementGeom(kind);
      geom.apply(
        Math.round((initialXMm + deltaXMm) * 100) / 100,
        Math.round((initialYMm + deltaYMm) * 100) / 100
      );
      this.clampPosition(kind);
      this.update();
      this.refreshNudgeStatus();
      this.emitChange();
    };

    const endDrag = () => {
      dragging = false;
      document.removeEventListener('mousemove', onDrag);
      document.removeEventListener('mouseup', endDrag);
      document.removeEventListener('touchmove', onDrag);
      document.removeEventListener('touchend', endDrag);
    };

    handleEl.addEventListener('mousedown', startDrag);
    handleEl.addEventListener('touchstart', startDrag, { passive: false });

    // Resize grip
    let resizing = false;
    let resStartX = 0;
    let resStartY = 0;
    let initW = 25;
    let initH = 25;

    const startResize = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.setActiveElement(kind, true);
      resizing = true;
      resStartX = e.touches ? e.touches[0].clientX : e.clientX;
      resStartY = e.touches ? e.touches[0].clientY : e.clientY;
      const geom = this.getElementGeom(kind);
      initW = geom.w;
      initH = geom.h;

      document.addEventListener('mousemove', onResize);
      document.addEventListener('mouseup', endResize);
      document.addEventListener('touchmove', onResize, { passive: false });
      document.addEventListener('touchend', endResize);
    };

    const onResize = (e) => {
      if (!resizing) return;
      if (e.cancelable) e.preventDefault();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const rect = this.stageEl.getBoundingClientRect();

      const deltaXMm = ((clientX - resStartX) / rect.width) * this.stickerWidthMm;
      const deltaYMm = ((clientY - resStartY) / rect.height) * this.stickerHeightMm;

      const geom = this.getElementGeom(kind);
      if (kind === 'barcode') {
        geom.apply(
          geom.x,
          geom.y,
          parseFloat(Math.max(12, Math.min(this.stickerWidthMm, initW + deltaXMm)).toFixed(1)),
          parseFloat(Math.max(6, Math.min(this.stickerHeightMm, initH + deltaYMm)).toFixed(1))
        );
      } else {
        const maxSize = Math.min(this.stickerWidthMm, this.stickerHeightMm);
        const newSize = parseFloat(Math.max(8, Math.min(maxSize, initW + deltaXMm)).toFixed(1));
        geom.apply(geom.x, geom.y, newSize);
      }

      this.clampPosition(kind);
      this.update();
      this.emitChange();
    };

    const endResize = () => {
      resizing = false;
      document.removeEventListener('mousemove', onResize);
      document.removeEventListener('mouseup', endResize);
      document.removeEventListener('touchmove', onResize);
      document.removeEventListener('touchend', endResize);
    };

    resizeGripEl.addEventListener('mousedown', startResize);
    resizeGripEl.addEventListener('touchstart', startResize, { passive: false });
  }

  bindEvents() {
    this.bindElementHandle(this.qrHandleEl, this.qrResizeGripEl, 'qr');
    this.bindElementHandle(this.barcodeHandleEl, this.barcodeResizeGripEl, 'barcode');

    // Deselect when clicking outside the editor
    document.addEventListener('click', (e) => {
      if (!this.container.contains(e.target)) {
        this.isSelected = false;
        this.updateActivePills();
        this.refreshNudgeStatus();
      }
    });

    // Keyboard Arrow Key Nudge: 0.01 mm adjustment on active element
    window.addEventListener('keydown', (e) => {
      if (!this.isSelected) return;
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT' || activeEl.tagName === 'TEXTAREA')) {
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const isShift = e.shiftKey;
        const isCtrl = e.ctrlKey || e.metaKey;
        if (e.key === 'ArrowLeft') this.nudge(-1, 0, isShift, isCtrl);
        else if (e.key === 'ArrowRight') this.nudge(1, 0, isShift, isCtrl);
        else if (e.key === 'ArrowUp') this.nudge(0, -1, isShift, isCtrl);
        else if (e.key === 'ArrowDown') this.nudge(0, 1, isShift, isCtrl);
      }
    });

    // On-screen Nudge Buttons
    this.container.querySelectorAll('.btn-nudge').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.setActiveElement(this.activeElement, true);
        const dir = btn.getAttribute('data-dir');
        const isShift = e.shiftKey;
        const isCtrl = e.ctrlKey || e.metaKey;
        if (dir === 'left') this.nudge(-1, 0, isShift, isCtrl);
        else if (dir === 'right') this.nudge(1, 0, isShift, isCtrl);
        else if (dir === 'up') this.nudge(0, -1, isShift, isCtrl);
        else if (dir === 'down') this.nudge(0, 1, isShift, isCtrl);
      });
    });

    // Snap buttons
    this.container.querySelectorAll('.btn-snap').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.snapTo(e.currentTarget.getAttribute('data-pos'));
      });
    });

    // Stage Click to move active element
    this.stageEl.addEventListener('click', (e) => {
      if (e.target.closest('.qr-box-handle')) return;
      this.setActiveElement(this.activeElement, true);

      const rect = this.stageEl.getBoundingClientRect();
      const xRatio = (e.clientX - rect.left) / rect.width;
      const yRatio = (e.clientY - rect.top) / rect.height;

      const geom = this.getElementGeom(this.activeElement);
      geom.apply(
        Math.round(((xRatio * this.stickerWidthMm) - (geom.w / 2)) * 100) / 100,
        Math.round(((yRatio * this.stickerHeightMm) - (geom.h / 2)) * 100) / 100
      );
      this.clampPosition(this.activeElement);
      this.update();
      this.refreshNudgeStatus();
      this.emitChange();
    });
  }

  styleHandleBox(el, cfg) {
    const isTransparent = cfg.backgroundMode === 'transparent' || cfg.transparentBg === true || cfg.colorLight === '#00000000';
    if (isTransparent) {
      el.style.background = 'rgba(255, 255, 255, 0.18)';
      el.style.backdropFilter = 'blur(1px)';
      el.style.border = '2px dashed var(--primary)';
      el.classList.add('is-transparent-qr');
    } else {
      el.style.background = cfg.boxBgColor || 'rgba(255, 255, 255, 0.95)';
      el.style.backdropFilter = 'none';
      el.style.border = '2px solid var(--primary)';
      el.classList.remove('is-transparent-qr');
    }
    return isTransparent;
  }

  update() {
    if (!this.stageEl) return;

    const aspectRatio = this.stickerWidthMm / this.stickerHeightMm;
    this.stageEl.style.aspectRatio = `${aspectRatio}`;

    if (this.dimTagEl) {
      this.dimTagEl.textContent = `${this.stickerWidthMm} × ${this.stickerHeightMm} mm`;
    }

    // Update Stage Background (White Label Mode vs Artwork Mode)
    const isWhiteMode = this.labelStyle.mode === 'white';
    if (isWhiteMode || !this.labelImageSrc) {
      this.backdropEl.style.display = 'none';
      this.stageEl.style.background = this.labelStyle.bgColor || '#ffffff';
      this.stageEl.style.border = this.labelStyle.showBorder
        ? `2px solid ${this.labelStyle.borderColor || '#0f172a'}`
        : 'none';
      this.stageEl.style.borderRadius = `${Math.min(18, (this.labelStyle.cornerRadiusMm || 0) * 2)}px`;

      if (this.labelStyle.showTitle && (this.labelStyle.titleText || this.labelStyle.subtitleText)) {
        this.whiteTitleEl.style.display = 'block';
        this.whiteTitleEl.style.top = `${((this.labelStyle.titleYPosMm || 4) / this.stickerHeightMm) * 100}%`;
        this.whiteTitleEl.style.textAlign = this.labelStyle.titleAlign || 'center';
        this.whiteTitleEl.style.color = this.labelStyle.titleColor || '#0f172a';
        this.wlTitleLineEl.textContent = this.labelStyle.titleText || '';
        this.wlSubtitleLineEl.textContent = this.labelStyle.subtitleText || '';
      } else {
        this.whiteTitleEl.style.display = 'none';
      }
    } else {
      this.backdropEl.src = this.labelImageSrc;
      this.backdropEl.style.display = 'block';
      this.stageEl.style.background = '#ffffff';
      this.stageEl.style.border = 'none';
      this.stageEl.style.borderRadius = '8px';
      this.whiteTitleEl.style.display = 'none';
    }

    // Update QR Handle
    const qrOn = this.qrConfig.enabled !== false;
    this.qrHandleEl.style.display = qrOn ? 'flex' : 'none';
    if (qrOn) {
      this.qrHandleEl.style.left = `${(this.qrConfig.xMm / this.stickerWidthMm) * 100}%`;
      this.qrHandleEl.style.top = `${(this.qrConfig.yMm / this.stickerHeightMm) * 100}%`;
      this.qrHandleEl.style.width = `${(this.qrConfig.sizeMm / this.stickerWidthMm) * 100}%`;
      this.qrHandleEl.style.height = `${(this.qrConfig.sizeMm / this.stickerHeightMm) * 100}%`;
      const isTrans = this.styleHandleBox(this.qrHandleEl, this.qrConfig);
      if (this.qrSerialEl) {
        this.qrSerialEl.style.display = this.qrConfig.showSerial ? 'block' : 'none';
        this.qrSerialEl.textContent = formatCodeTemplate(this.qrConfig.textFormat, this.sampleCode);
        this.qrSerialEl.style.color = isTrans ? '#38bdf8' : (this.qrConfig.colorDark || '#000000');
      }
    }

    // Update Barcode Handle
    const bcOn = Boolean(this.barcodeConfig.enabled);
    this.barcodeHandleEl.style.display = bcOn ? 'flex' : 'none';
    if (bcOn) {
      this.barcodeHandleEl.style.left = `${(this.barcodeConfig.xMm / this.stickerWidthMm) * 100}%`;
      this.barcodeHandleEl.style.top = `${(this.barcodeConfig.yMm / this.stickerHeightMm) * 100}%`;
      this.barcodeHandleEl.style.width = `${(this.barcodeConfig.widthMm / this.stickerWidthMm) * 100}%`;
      this.barcodeHandleEl.style.height = `${(this.barcodeConfig.heightMm / this.stickerHeightMm) * 100}%`;
      const isTrans = this.styleHandleBox(this.barcodeHandleEl, this.barcodeConfig);
      this.barcodeHandleEl.classList.toggle('is-vertical', this.barcodeConfig.rotationDeg === 90);
      if (this.barcodeLabelEl) {
        this.barcodeLabelEl.textContent = this.barcodeConfig.format || 'CODE128';
      }
      if (this.barcodeSerialEl) {
        this.barcodeSerialEl.style.display = this.barcodeConfig.displayValue !== false ? 'block' : 'none';
        this.barcodeSerialEl.textContent = formatCodeTemplate(this.barcodeConfig.textFormat, this.sampleCode);
        this.barcodeSerialEl.style.color = isTrans ? '#fbbf24' : (this.barcodeConfig.colorDark || '#000000');
      }
    }

    this.updateActivePills();
  }
}
