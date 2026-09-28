/**
 * Visual Interactive QR Placement Editor (Millimeter-First)
 * Allows drag-and-drop / click positioning of QR code and serial text on the label artwork in millimeters.
 */

export class QrPlacementEditor {
  constructor(containerEl, options = {}) {
    this.container = containerEl;
    this.options = options;
    
    // Physical dimensions in millimeters
    this.stickerWidthMm = options.stickerWidth || (options.stickerWidthInch ? options.stickerWidthInch * 25.4 : 100);
    this.stickerHeightMm = options.stickerHeight || (options.stickerHeightInch ? options.stickerHeightInch * 25.4 : 75);
    this.stickerWidthInch = this.stickerWidthMm / 25.4;
    this.stickerHeightInch = this.stickerHeightMm / 25.4;

    this.labelImageSrc = options.labelImageSrc || null;
    
    // QR Configuration state in millimeters
    const rawQr = options.qrConfig || {};
    const sizeMm = rawQr.sizeMm ?? (rawQr.sizeInch ? rawQr.sizeInch * 25.4 : 25);
    const xMm = rawQr.xMm ?? (rawQr.xInch ? rawQr.xInch * 25.4 : 65);
    const yMm = rawQr.yMm ?? (rawQr.yInch ? rawQr.yInch * 25.4 : 40);

    this.qrConfig = {
      enabled: true,
      sizeMm,
      xMm,
      yMm,
      sizeInch: sizeMm / 25.4,
      xInch: xMm / 25.4,
      yInch: yMm / 25.4,
      errorCorrection: rawQr.errorCorrection ?? 'M',
      colorDark: rawQr.colorDark ?? '#000000',
      colorLight: rawQr.colorLight ?? '#ffffff',
      margin: rawQr.margin ?? 1,
      backgroundMode: rawQr.backgroundMode ?? 'transparent',
      transparentBg: rawQr.transparentBg ?? true,
      backgroundBox: rawQr.backgroundBox ?? false,
      boxBgColor: rawQr.boxBgColor ?? '#ffffff',
      bgPaddingMm: rawQr.bgPaddingMm ?? 1.5,
      bgRadiusMm: rawQr.bgRadiusMm ?? 1.2,
      showSerial: rawQr.showSerial ?? true,
      serialPosition: rawQr.serialPosition ?? 'bottom', // 'bottom', 'top', 'center-bottom-sticker'
      textFormat: rawQr.textFormat ?? '{code}',
      fontSizePt: rawQr.fontSizePt ?? 9,
      textColor: rawQr.textColor ?? '#000000',
      textBgColor: rawQr.textBgColor ?? 'transparent',
      fontWeight: 'bold',
      fontFamily: 'monospace'
    };

    this.sampleCode = options.sampleCode || 'A00001';
    this.onChange = options.onChange || (() => {});

    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragInitialQrXMm = 0;
    this.dragInitialQrYMm = 0;

    this.initDOM();
  }

  initDOM() {
    this.container.innerHTML = `
      <div class="qr-editor-wrapper">
        <div class="qr-canvas-stage-wrapper">
          <div class="qr-canvas-stage" id="qrStage">
            <img id="qrLabelBackdrop" class="qr-label-backdrop" src="" alt="Label Backdrop" />
            <div class="qr-box-handle" id="qrHandle" tabindex="0" role="button" aria-label="QR Code position. Click to select, then use Arrow Keys to adjust 0.01 mm.">
              <div class="qr-box-content" id="qrBoxContent">
                <div class="qr-code-icon-placeholder">
                  <svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="3" width="7" height="7"></rect>
                    <rect x="14" y="3" width="7" height="7"></rect>
                    <rect x="3" y="14" width="7" height="7"></rect>
                    <path d="M14 14h.01M17 14h3M14 17h3M17 20h3M14 20h.01"></path>
                  </svg>
                </div>
                <div class="qr-box-label" id="qrHandleLabel">QR CODE</div>
                <div class="qr-box-serial" id="qrHandleSerial">${this.sampleCode}</div>
              </div>
              <div class="qr-resize-grip" id="qrResizeGrip" title="Drag to Resize"></div>
            </div>
          </div>
          <div class="qr-dimension-tag" id="qrDimTag">${Math.round(this.stickerWidthMm)} × ${Math.round(this.stickerHeightMm)} mm</div>
        </div>

        <div class="qr-nudge-bar" id="qrNudgeBar">
          <div class="nudge-hint-group">
            <span class="keyboard-icon">⌨</span>
            <span class="nudge-hint-text" id="qrNudgeStatus">Click QR to select • <strong>Arrow Keys (↑ ↓ ← →)</strong>: 0.01 mm • Shift: 0.10 mm</span>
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
          <button type="button" class="btn-snap" data-pos="tl" title="Top-Left">↖ Top-Left</button>
          <button type="button" class="btn-snap" data-pos="tr" title="Top-Right">↗ Top-Right</button>
          <button type="button" class="btn-snap" data-pos="c" title="Center">✥ Center</button>
          <button type="button" class="btn-snap" data-pos="bl" title="Bottom-Left">↙ Bottom-Left</button>
          <button type="button" class="btn-snap" data-pos="br" title="Bottom-Right">↘ Bottom-Right</button>
        </div>
      </div>
    `;

    this.stageEl = this.container.querySelector('#qrStage');
    this.backdropEl = this.container.querySelector('#qrLabelBackdrop');
    this.handleEl = this.container.querySelector('#qrHandle');
    this.resizeGripEl = this.container.querySelector('#qrResizeGrip');
    this.serialLabelEl = this.container.querySelector('#qrHandleSerial');
    this.dimTagEl = this.container.querySelector('#qrDimTag');
    this.nudgeStatusEl = this.container.querySelector('#qrNudgeStatus');

    this.isSelected = false;

    this.bindEvents();
    this.update();
  }

  setStickerDimensions(width, height) {
    this.stickerWidthMm = Math.max(10, parseFloat(width) || 100);
    this.stickerHeightMm = Math.max(10, parseFloat(height) || 75);
    this.stickerWidthInch = this.stickerWidthMm / 25.4;
    this.stickerHeightInch = this.stickerHeightMm / 25.4;
    this.clampQrPosition();
    this.update();
  }

  setLabelImage(src) {
    this.labelImageSrc = src;
    if (this.backdropEl && src) {
      this.backdropEl.src = src;
      this.backdropEl.style.display = 'block';
    }
  }

  setQrConfig(newConfig) {
    if (newConfig.sizeMm !== undefined) {
      newConfig.sizeInch = newConfig.sizeMm / 25.4;
    } else if (newConfig.sizeInch !== undefined) {
      newConfig.sizeMm = newConfig.sizeInch * 25.4;
    }
    if (newConfig.xMm !== undefined) {
      newConfig.xInch = newConfig.xMm / 25.4;
    } else if (newConfig.xInch !== undefined) {
      newConfig.xMm = newConfig.xInch * 25.4;
    }
    if (newConfig.yMm !== undefined) {
      newConfig.yInch = newConfig.yMm / 25.4;
    } else if (newConfig.yInch !== undefined) {
      newConfig.yMm = newConfig.yInch * 25.4;
    }

    this.qrConfig = { ...this.qrConfig, ...newConfig };
    this.clampQrPosition();
    this.update();
    if (this.nudgeStatusEl && this.isSelected) {
      this.nudgeStatusEl.innerHTML = `<strong>Active:</strong> X: ${this.qrConfig.xMm.toFixed(2)} mm • Y: ${this.qrConfig.yMm.toFixed(2)} mm (Arrow keys: 0.01 mm • Shift: 0.10 mm)`;
    }
  }

  getQrConfig() {
    return { ...this.qrConfig };
  }

  clampQrPosition() {
    const minSize = 8; // 8 mm minimum QR
    const maxSize = Math.min(this.stickerWidthMm, this.stickerHeightMm);
    this.qrConfig.sizeMm = Math.max(minSize, Math.min(maxSize, this.qrConfig.sizeMm || 25));

    const maxX = Math.max(0, this.stickerWidthMm - this.qrConfig.sizeMm);
    const maxY = Math.max(0, this.stickerHeightMm - this.qrConfig.sizeMm);

    this.qrConfig.xMm = Math.max(0, Math.min(maxX, this.qrConfig.xMm || 0));
    this.qrConfig.yMm = Math.max(0, Math.min(maxY, this.qrConfig.yMm || 0));

    // Maintain clean 0.01 mm precision
    this.qrConfig.xMm = Math.round(this.qrConfig.xMm * 100) / 100;
    this.qrConfig.yMm = Math.round(this.qrConfig.yMm * 100) / 100;

    this.qrConfig.sizeInch = this.qrConfig.sizeMm / 25.4;
    this.qrConfig.xInch = this.qrConfig.xMm / 25.4;
    this.qrConfig.yInch = this.qrConfig.yMm / 25.4;
  }

  snapTo(position) {
    const s = this.qrConfig.sizeMm;
    const margin = 3; // 3 mm safe margin

    switch (position) {
      case 'tl':
        this.qrConfig.xMm = margin;
        this.qrConfig.yMm = margin;
        break;
      case 'tr':
        this.qrConfig.xMm = this.stickerWidthMm - s - margin;
        this.qrConfig.yMm = margin;
        break;
      case 'bl':
        this.qrConfig.xMm = margin;
        this.qrConfig.yMm = this.stickerHeightMm - s - margin;
        break;
      case 'br':
        this.qrConfig.xMm = this.stickerWidthMm - s - margin;
        this.qrConfig.yMm = this.stickerHeightMm - s - margin;
        break;
      case 'c':
        this.qrConfig.xMm = (this.stickerWidthMm - s) / 2;
        this.qrConfig.yMm = (this.stickerHeightMm - s) / 2;
        break;
    }

    this.clampQrPosition();
    this.update();
    this.onChange(this.qrConfig);

    if (this.nudgeStatusEl) {
      this.nudgeStatusEl.innerHTML = `<strong>Active:</strong> X: ${this.qrConfig.xMm.toFixed(2)} mm • Y: ${this.qrConfig.yMm.toFixed(2)} mm (Arrow keys: 0.01 mm • Shift: 0.10 mm)`;
    }
  }

  nudge(stepX, stepY, isShift = false, isCtrl = false) {
    // 0.01 mm precision from arrow key, 0.10 mm with Shift (10x), 1.0 mm with Ctrl
    let stepMm = 0.01;
    if (isCtrl) {
      stepMm = 1.0;
    } else if (isShift) {
      stepMm = 0.10;
    }

    const newX = Math.round((this.qrConfig.xMm + (stepX * stepMm)) * 100) / 100;
    const newY = Math.round((this.qrConfig.yMm + (stepY * stepMm)) * 100) / 100;

    this.qrConfig.xMm = newX;
    this.qrConfig.yMm = newY;

    this.clampQrPosition();
    this.update();
    this.onChange(this.qrConfig);

    if (this.nudgeStatusEl) {
      this.nudgeStatusEl.innerHTML = `<strong>Active:</strong> X: ${this.qrConfig.xMm.toFixed(2)} mm • Y: ${this.qrConfig.yMm.toFixed(2)} mm (Arrow keys: 0.01 mm • Shift: 0.10 mm)`;
    }
  }

  bindEvents() {
    // Selection and Focus handling
    this.handleEl.addEventListener('focus', () => {
      this.isSelected = true;
      this.handleEl.classList.add('is-focused');
      if (this.nudgeStatusEl) {
        this.nudgeStatusEl.innerHTML = `<strong>Active:</strong> X: ${this.qrConfig.xMm.toFixed(2)} mm • Y: ${this.qrConfig.yMm.toFixed(2)} mm (Arrow keys: 0.01 mm • Shift: 0.10 mm)`;
      }
    });

    this.handleEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.isSelected = true;
      this.handleEl.focus();
      this.handleEl.classList.add('is-focused');
      if (this.nudgeStatusEl) {
        this.nudgeStatusEl.innerHTML = `<strong>Active:</strong> X: ${this.qrConfig.xMm.toFixed(2)} mm • Y: ${this.qrConfig.yMm.toFixed(2)} mm (Arrow keys: 0.01 mm • Shift: 0.10 mm)`;
      }
    });

    // Deselect if clicked outside
    document.addEventListener('click', (e) => {
      if (!this.container.contains(e.target)) {
        this.isSelected = false;
        this.handleEl.classList.remove('is-focused');
        if (this.nudgeStatusEl) {
          this.nudgeStatusEl.innerHTML = `Click QR to select • <strong>Arrow Keys (↑ ↓ ← →)</strong>: 0.01 mm • Shift: 0.10 mm`;
        }
      }
    });

    // Keyboard Arrow Key Nudge Listener: 0.01 mm adjustment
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
    this.container.querySelectorAll('.btn-nudge').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.isSelected = true;
        this.handleEl.focus();
        this.handleEl.classList.add('is-focused');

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
        const pos = e.currentTarget.getAttribute('data-pos');
        this.snapTo(pos);
      });
    });

    // Stage Click to place QR
    this.stageEl.addEventListener('click', (e) => {
      if (e.target.closest('#qrHandle') || e.target.closest('#qrResizeGrip')) return;
      this.isSelected = true;
      this.handleEl.focus();
      this.handleEl.classList.add('is-focused');
      const rect = this.stageEl.getBoundingClientRect();
      const clickXPx = e.clientX - rect.left;
      const clickYPx = e.clientY - rect.top;

      const xRatio = clickXPx / rect.width;
      const yRatio = clickYPx / rect.height;

      const s = this.qrConfig.sizeMm;
      this.qrConfig.xMm = Math.round(((xRatio * this.stickerWidthMm) - (s / 2)) * 100) / 100;
      this.qrConfig.yMm = Math.round(((yRatio * this.stickerHeightMm) - (s / 2)) * 100) / 100;

      this.clampQrPosition();
      this.update();
      this.onChange(this.qrConfig);
      if (this.nudgeStatusEl) {
        this.nudgeStatusEl.innerHTML = `<strong>Active:</strong> X: ${this.qrConfig.xMm.toFixed(2)} mm • Y: ${this.qrConfig.yMm.toFixed(2)} mm (Arrow keys: 0.01 mm • Shift: 0.10 mm)`;
      }
    });

    // Drag Handle on QR Box
    const startDrag = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.isDragging = true;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      this.dragStartX = clientX;
      this.dragStartY = clientY;
      this.dragInitialQrXMm = this.qrConfig.xMm;
      this.dragInitialQrYMm = this.qrConfig.yMm;

      document.addEventListener('mousemove', onDrag);
      document.addEventListener('mouseup', endDrag);
      document.addEventListener('touchmove', onDrag, { passive: false });
      document.addEventListener('touchend', endDrag);
    };

    const onDrag = (e) => {
      if (!this.isDragging) return;
      if (e.cancelable) e.preventDefault();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;

      const rect = this.stageEl.getBoundingClientRect();
      const deltaXPx = clientX - this.dragStartX;
      const deltaYPx = clientY - this.dragStartY;

      const deltaXMm = (deltaXPx / rect.width) * this.stickerWidthMm;
      const deltaYMm = (deltaYPx / rect.height) * this.stickerHeightMm;

      this.qrConfig.xMm = Math.round((this.dragInitialQrXMm + deltaXMm) * 100) / 100;
      this.qrConfig.yMm = Math.round((this.dragInitialQrYMm + deltaYMm) * 100) / 100;

      this.clampQrPosition();
      this.update();
      this.onChange(this.qrConfig);
      if (this.nudgeStatusEl) {
        this.nudgeStatusEl.innerHTML = `<strong>Active:</strong> X: ${this.qrConfig.xMm.toFixed(2)} mm • Y: ${this.qrConfig.yMm.toFixed(2)} mm (Arrow keys: 0.01 mm • Shift: 0.10 mm)`;
      }
    };

    const endDrag = () => {
      this.isDragging = false;
      document.removeEventListener('mousemove', onDrag);
      document.removeEventListener('mouseup', endDrag);
      document.removeEventListener('touchmove', onDrag);
      document.removeEventListener('touchend', endDrag);
    };

    this.handleEl.addEventListener('mousedown', startDrag);
    this.handleEl.addEventListener('touchstart', startDrag, { passive: false });

    // Resize Grip Drag in mm
    let isResizing = false;
    let resizeStartSMm = 25;
    let resizeStartX = 0;

    const startResize = (e) => {
      e.preventDefault();
      e.stopPropagation();
      isResizing = true;
      resizeStartX = e.touches ? e.touches[0].clientX : e.clientX;
      resizeStartSMm = this.qrConfig.sizeMm;

      document.addEventListener('mousemove', onResize);
      document.addEventListener('mouseup', endResize);
      document.addEventListener('touchmove', onResize, { passive: false });
      document.addEventListener('touchend', endResize);
    };

    const onResize = (e) => {
      if (!isResizing) return;
      if (e.cancelable) e.preventDefault();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const deltaXPx = clientX - resizeStartX;
      const rect = this.stageEl.getBoundingClientRect();
      const deltaXMm = (deltaXPx / rect.width) * this.stickerWidthMm;

      const newSize = Math.max(8, Math.min(
        Math.min(this.stickerWidthMm, this.stickerHeightMm),
        resizeStartSMm + deltaXMm
      ));

      this.qrConfig.sizeMm = parseFloat(newSize.toFixed(1));
      this.clampQrPosition();
      this.update();
      this.onChange(this.qrConfig);
    };

    const endResize = () => {
      isResizing = false;
      document.removeEventListener('mousemove', onResize);
      document.removeEventListener('mouseup', endResize);
      document.removeEventListener('touchmove', onResize);
      document.removeEventListener('touchend', endResize);
    };

    this.resizeGripEl.addEventListener('mousedown', startResize);
    this.resizeGripEl.addEventListener('touchstart', startResize, { passive: false });
  }

  update() {
    if (!this.stageEl) return;

    // Set aspect ratio of stage according to sticker width / height
    const aspectRatio = this.stickerWidthMm / this.stickerHeightMm;
    this.stageEl.style.aspectRatio = `${aspectRatio}`;

    // Dimensions text in mm
    if (this.dimTagEl) {
      this.dimTagEl.textContent = `${Math.round(this.stickerWidthMm)} × ${Math.round(this.stickerHeightMm)} mm (Sticker)`;
    }

    // Position QR handle box as percentage of stage
    const leftPct = (this.qrConfig.xMm / this.stickerWidthMm) * 100;
    const topPct = (this.qrConfig.yMm / this.stickerHeightMm) * 100;
    const widthPct = (this.qrConfig.sizeMm / this.stickerWidthMm) * 100;
    const heightPct = (this.qrConfig.sizeMm / this.stickerHeightMm) * 100;

    this.handleEl.style.left = `${leftPct}%`;
    this.handleEl.style.top = `${topPct}%`;
    this.handleEl.style.width = `${widthPct}%`;
    this.handleEl.style.height = `${heightPct}%`;

    // Update visual style of handle based on background mode:
    const isTransparent = this.qrConfig.backgroundMode === 'transparent' || 
                          this.qrConfig.transparentBg === true || 
                          this.qrConfig.colorLight === 'transparent' || 
                          this.qrConfig.colorLight === '#00000000';

    if (isTransparent) {
      this.handleEl.style.background = 'rgba(255, 255, 255, 0.18)';
      this.handleEl.style.backdropFilter = 'blur(1px)';
      this.handleEl.style.border = '2px dashed var(--primary)';
      this.handleEl.classList.add('is-transparent-qr');
    } else {
      this.handleEl.style.background = this.qrConfig.boxBgColor || 'rgba(255, 255, 255, 0.95)';
      this.handleEl.style.backdropFilter = 'none';
      this.handleEl.style.border = '2px solid var(--primary)';
      this.handleEl.classList.remove('is-transparent-qr');
    }

    if (this.serialLabelEl) {
      this.serialLabelEl.style.display = this.qrConfig.showSerial ? 'block' : 'none';
      this.serialLabelEl.textContent = this.sampleCode;
      this.serialLabelEl.style.color = isTransparent ? '#38bdf8' : (this.qrConfig.colorDark || '#000000');
    }
  }
}
