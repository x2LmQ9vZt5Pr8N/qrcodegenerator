/**
 * QR Code, 1D Barcode & Composite Sticker Rendering Engine
 * Handles QR & Barcode generation, white-label background rendering, transparent/card backgrounds,
 * custom text overlays, and high-resolution sticker compositing at 300 DPI.
 */
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { PRINT_DPI } from './optimizer.js';

// In-memory cache for generated QR codes to avoid re-generating identical QR data
const qrCache = new Map();

/**
 * Formats a code template string by replacing `{code}` with the sequential code.
 */
export function formatCodeTemplate(template, code) {
  if (!template) return code;
  return template.includes('{code}') ? template.replace(/\{code\}/g, code) : template;
}

/**
 * Checks whether a payload is valid for the selected JsBarcode format.
 */
export function validateBarcodeValue(format, payload) {
  if (!payload || !String(payload).trim()) {
    return { valid: false, reason: 'Barcode value is empty' };
  }
  let valid = true;
  const probe = document.createElement('canvas');
  try {
    JsBarcode(probe, String(payload), {
      format: format || 'CODE128',
      width: 1,
      height: 10,
      displayValue: false,
      margin: 0,
      valid: (ok) => { valid = ok; }
    });
  } catch (err) {
    return { valid: false, reason: err.message || 'Invalid barcode input' };
  }
  if (!valid) {
    return { valid: false, reason: `Invalid format for ${format || 'CODE128'}` };
  }
  return { valid: true, reason: '' };
}

/**
 * Normalizes color values for the QRCode library.
 * The 'qrcode' library requires an 8-character hex for transparency: '#00000000'.
 */
function normalizeQrColor(color, defaultColor = '#000000') {
  if (!color || color === 'transparent' || color === 'none') {
    return '#00000000';
  }
  return color;
}

/**
 * Generates a high-resolution QR code data URL using the qrcode library.
 * Supports 100% transparent backgrounds where the light modules have alpha 0.
 */
export async function generateQRCodeDataUrl(text, options = {}) {
  const {
    errorCorrectionLevel = 'M',
    colorDark = '#000000',
    colorLight = '#00000000',
    margin = 1,
    width = 600
  } = options;

  const normDark = normalizeQrColor(colorDark, '#000000');
  const normLight = normalizeQrColor(colorLight, '#00000000');

  const cacheKey = `${text}_${errorCorrectionLevel}_${normDark}_${normLight}_${margin}_${width}`;
  if (qrCache.has(cacheKey)) {
    return qrCache.get(cacheKey);
  }

  try {
    const dataUrl = await QRCode.toDataURL(text, {
      errorCorrectionLevel,
      margin,
      width,
      color: {
        dark: normDark,
        light: normLight
      }
    });
    qrCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch (err) {
    console.error('QR Generation failed:', err);
    throw err;
  }
}

/**
 * Loads an image from a URL or data URL and returns a Promise resolving to HTMLImageElement.
 */
export function loadImage(src) {
  return new Promise((resolve, reject) => {
    if (!src) {
      reject(new Error('Image source is empty'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error('Failed to load image: ' + err));
    img.src = src;
  });
}

/**
 * Shared helper: draws an opaque white card or solid white box behind a code element.
 */
function drawCodeBackgroundBox(ctx, x, y, w, h, config, pxPerMm, dpi, extraHeightPx = 0) {
  const mode = config.backgroundMode || (config.transparentBg ? 'transparent' : 'solid_white');
  if (mode === 'transparent' || config.transparentBg === true) return false;

  if (mode === 'white_box' || config.backgroundBox === true) {
    const padding = Math.round((config.bgPaddingMm ? config.bgPaddingMm * pxPerMm : 1.5 * pxPerMm));
    const borderRadius = Math.round((config.bgRadiusMm ? config.bgRadiusMm * pxPerMm : 1.2 * pxPerMm));
    ctx.save();
    ctx.fillStyle = config.boxBgColor || '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.15)';
    ctx.shadowBlur = Math.round(4 * (dpi / 72));
    drawRoundedRect(ctx, x - padding, y - padding, w + padding * 2, h + padding * 2 + extraHeightPx, borderRadius);
    ctx.fill();
    ctx.restore();
    return true;
  }

  if (mode === 'solid_white') {
    ctx.save();
    ctx.fillStyle = config.boxBgColor || '#ffffff';
    ctx.fillRect(x, y, w, h + extraHeightPx);
    ctx.restore();
    return true;
  }

  return false;
}

/**
 * Renders the White Background label base (solid fill, optional border, optional title/subtitle text).
 */
function renderWhiteLabelBase(ctx, baseWidthPx, baseHeightPx, labelStyle, pxPerMm, dpi) {
  const bg = (labelStyle && labelStyle.bgColor) || '#ffffff';
  const radiusPx = labelStyle && labelStyle.cornerRadiusMm ? Math.round(labelStyle.cornerRadiusMm * pxPerMm) : 0;

  ctx.save();
  if (radiusPx > 0) {
    drawRoundedRect(ctx, 0, 0, baseWidthPx, baseHeightPx, radiusPx);
    ctx.clip();
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, baseWidthPx, baseHeightPx);
  ctx.restore();

  if (labelStyle && labelStyle.showBorder) {
    const strokeW = Math.max(1, Math.round((labelStyle.borderWidthMm || 0.4) * pxPerMm));
    const inset = strokeW / 2;
    ctx.save();
    ctx.strokeStyle = labelStyle.borderColor || '#0f172a';
    ctx.lineWidth = strokeW;
    if (radiusPx > 0) {
      drawRoundedRect(ctx, inset, inset, baseWidthPx - strokeW, baseHeightPx - strokeW, Math.max(0, radiusPx - inset));
      ctx.stroke();
    } else {
      ctx.strokeRect(inset, inset, baseWidthPx - strokeW, baseHeightPx - strokeW);
    }
    ctx.restore();
  }

  if (labelStyle && labelStyle.showTitle && (labelStyle.titleText || labelStyle.subtitleText)) {
    ctx.save();
    const align = labelStyle.titleAlign || 'center';
    const padX = Math.round(4 * pxPerMm);
    let textX = baseWidthPx / 2;
    if (align === 'left') textX = padX;
    else if (align === 'right') textX = baseWidthPx - padX;

    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.fillStyle = labelStyle.titleColor || '#0f172a';

    const titlePt = labelStyle.titleFontPt || 11;
    const titlePx = Math.max(8, Math.round(titlePt * (dpi / 72)));
    const yStartPx = Math.round((labelStyle.titleYPosMm !== undefined ? labelStyle.titleYPosMm : 4) * pxPerMm);

    if (labelStyle.titleText) {
      ctx.font = `700 ${titlePx}px "Plus Jakarta Sans", Arial, sans-serif`;
      ctx.fillText(labelStyle.titleText, textX, yStartPx, baseWidthPx - padX * 2);
    }

    if (labelStyle.subtitleText) {
      const subPx = Math.max(7, Math.round(titlePx * 0.68));
      const subY = yStartPx + (labelStyle.titleText ? Math.round(titlePx * 1.25) : 0);
      ctx.font = `500 ${subPx}px "Plus Jakarta Sans", Arial, sans-serif`;
      ctx.globalAlpha = 0.78;
      ctx.fillText(labelStyle.subtitleText, textX, subY, baseWidthPx - padX * 2);
    }
    ctx.restore();
  }
}

/**
 * Generates a crisp 1D barcode onto an off-screen canvas sized proportionally to targetW x targetH.
 */
function generateBarcodeCanvas(payload, displayText, barcodeConfig, targetW, targetH, dpi) {
  const format = barcodeConfig.format || 'CODE128';
  const lineColor = barcodeConfig.colorDark || '#000000';
  const displayValue = barcodeConfig.displayValue !== false;
  const quietMargin = barcodeConfig.quietMargin !== undefined ? Number(barcodeConfig.quietMargin) : 4;

  // Probe module width at unit=1, margin=0 to compute exact integer module scaling
  const probeCanvas = document.createElement('canvas');
  let valid = true;
  try {
    JsBarcode(probeCanvas, String(payload), {
      format,
      width: 1,
      height: 20,
      displayValue: false,
      margin: 0,
      valid: (ok) => { valid = ok; }
    });
  } catch {
    valid = false;
  }

  if (!valid || probeCanvas.width <= 0) {
    const errCanvas = document.createElement('canvas');
    errCanvas.width = Math.max(80, targetW);
    errCanvas.height = Math.max(30, targetH);
    const ectx = errCanvas.getContext('2d');
    ectx.strokeStyle = '#ef4444';
    ectx.lineWidth = Math.max(2, Math.round(dpi / 72));
    ectx.setLineDash([6, 4]);
    ectx.strokeRect(2, 2, errCanvas.width - 4, errCanvas.height - 4);
    ectx.fillStyle = '#ef4444';
    ectx.font = `bold ${Math.max(10, Math.round(targetH * 0.24))}px monospace`;
    ectx.textAlign = 'center';
    ectx.textBaseline = 'middle';
    ectx.fillText(`INVALID ${format}`, errCanvas.width / 2, errCanvas.height / 2);
    return errCanvas;
  }

  const moduleCount = probeCanvas.width;
  const effectiveMargin = Math.max(0, Math.round(quietMargin));
  // Render at high integer bar unit so bars are crisp when scaled to targetW
  const barUnit = Math.max(2, Math.round(targetW / Math.max(1, moduleCount + effectiveMargin * 2)));
  const expectedRawW = (moduleCount * barUnit) + (effectiveMargin * 2);
  const scaleFactor = expectedRawW / Math.max(1, targetW);
  const rawTotalH = Math.max(20, Math.round(targetH * scaleFactor));

  const desiredFontPx = Math.round(((barcodeConfig.fontSizePt || 9) * (dpi / 72)) * scaleFactor);
  const clampedFontPx = displayValue ? Math.max(10, Math.min(Math.round(rawTotalH * 0.35), desiredFontPx)) : 0;
  const textMargin = displayValue ? Math.max(2, Math.round(clampedFontPx * 0.22)) : 0;
  const vertPad = 2;
  const barHeight = Math.max(10, rawTotalH - clampedFontPx - textMargin - vertPad * 2);

  const outCanvas = document.createElement('canvas');
  JsBarcode(outCanvas, String(payload), {
    format,
    width: barUnit,
    height: barHeight,
    displayValue,
    text: displayText,
    fontSize: clampedFontPx || 12,
    textMargin,
    font: barcodeConfig.fontFamily || 'monospace',
    fontOptions: 'bold',
    lineColor,
    background: '', // Transparent; background box drawn uniformly via drawCodeBackgroundBox
    margin: 0,
    marginLeft: effectiveMargin,
    marginRight: effectiveMargin,
    marginTop: vertPad,
    marginBottom: vertPad
  });

  return outCanvas;
}

/**
 * Renders a single composite sticker (White Label or Artwork + QR Code + 1D Barcode + Serial Text)
 * onto an off-screen canvas at specified DPI (default 300 for print quality).
 *
 * @param {Object} params
 * @param {HTMLImageElement|string|null} params.labelImage - Base label artwork (when not in white mode)
 * @param {Object} [params.labelStyle] - White label background/border/title configuration
 * @param {string} params.code - Unique sequential code content / serial string
 * @param {Object} params.stickerSize - { width, height, widthMm, heightMm } in millimeters
 * @param {Object} [params.qrConfig] - QR code placement and styling config
 * @param {Object} [params.barcodeConfig] - 1D barcode placement and styling config
 * @param {boolean} [params.isRotated] - Whether the sticker should be rotated 90 deg clockwise
 * @param {number} [params.dpi] - Target render resolution (e.g., 300 for print, 150 for preview)
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function renderCompositeSticker(params) {
  const {
    labelImage,
    labelStyle,
    code,
    stickerSize,
    qrConfig,
    barcodeConfig,
    isRotated = false,
    dpi = PRINT_DPI
  } = params;

  // Base sticker physical size in millimeters (unrotated)
  const baseWidthMm = stickerSize.widthMm ?? (stickerSize.width || 100);
  const baseHeightMm = stickerSize.heightMm ?? (stickerSize.height || 75);

  const pxPerMm = dpi / 25.4;
  const baseWidthPx = Math.round(baseWidthMm * pxPerMm);
  const baseHeightPx = Math.round(baseHeightMm * pxPerMm);

  const targetWidthPx = isRotated ? baseHeightPx : baseWidthPx;
  const targetHeightPx = isRotated ? baseWidthPx : baseHeightPx;

  const canvas = document.createElement('canvas');
  canvas.width = targetWidthPx;
  canvas.height = targetHeightPx;
  const ctx = canvas.getContext('2d', { alpha: true });

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (isRotated) {
    ctx.save();
    ctx.translate(targetWidthPx / 2, targetHeightPx / 2);
    ctx.rotate((90 * Math.PI) / 180);
    ctx.translate(-baseWidthPx / 2, -baseHeightPx / 2);
  }

  // 1. Draw Base Label Background (White Customizable Label OR Artwork Image)
  const isWhiteMode = labelStyle && labelStyle.mode === 'white';
  let imgElement = null;
  if (!isWhiteMode && labelImage) {
    imgElement = typeof labelImage === 'string' ? await loadImage(labelImage) : labelImage;
  }

  if (isWhiteMode || !imgElement) {
    renderWhiteLabelBase(ctx, baseWidthPx, baseHeightPx, labelStyle || { mode: 'white', bgColor: '#ffffff' }, pxPerMm, dpi);
  } else {
    const naturalW = imgElement.naturalWidth || imgElement.width || baseWidthPx;
    const naturalH = imgElement.naturalHeight || imgElement.height || baseHeightPx;
    const imgAspect = naturalW / naturalH;
    const targetAspect = baseWidthPx / baseHeightPx;

    let drawW = baseWidthPx;
    let drawH = baseHeightPx;
    let drawX = 0;
    let drawY = 0;

    if (Math.abs(imgAspect - targetAspect) > 0.001) {
      if (imgAspect > targetAspect) {
        drawW = baseWidthPx;
        drawH = baseWidthPx / imgAspect;
        drawY = (baseHeightPx - drawH) / 2;
      } else {
        drawH = baseHeightPx;
        drawW = baseHeightPx * imgAspect;
        drawX = (baseWidthPx - drawW) / 2;
      }
    }

    ctx.drawImage(imgElement, drawX, drawY, drawW, drawH);
  }

  // 2. Generate and Draw QR Code (if enabled)
  if (qrConfig && qrConfig.enabled !== false) {
    const isTransparent = qrConfig.backgroundMode === 'transparent' ||
                          qrConfig.transparentBg === true ||
                          qrConfig.colorLight === 'transparent' ||
                          qrConfig.colorLight === '#00000000' ||
                          (qrConfig.backgroundBox === false && (!qrConfig.colorLight || qrConfig.colorLight === '#00000000'));

    const darkColor = qrConfig.colorDark || '#000000';
    const lightColor = isTransparent ? '#00000000' : (qrConfig.colorLight || '#ffffff');

    const qrSizeMm = qrConfig.sizeMm ?? (qrConfig.sizeInch ? qrConfig.sizeInch * 25.4 : 25);
    const clampedQrSizeMm = Math.min(qrSizeMm, Math.min(baseWidthMm, baseHeightMm));
    const qrSizePx = Math.round(clampedQrSizeMm * pxPerMm);

    const qrXMm = qrConfig.xMm !== undefined ? qrConfig.xMm : (qrConfig.xInch !== undefined ? qrConfig.xInch * 25.4 : 0);
    const qrYMm = qrConfig.yMm !== undefined ? qrConfig.yMm : (qrConfig.yInch !== undefined ? qrConfig.yInch * 25.4 : 0);
    const qrX = Math.round(qrXMm * pxPerMm);
    const qrY = Math.round(qrYMm * pxPerMm);

    const qrPayload = formatCodeTemplate(qrConfig.payloadFormat, code);
    const qrDataUrl = await generateQRCodeDataUrl(qrPayload, {
      errorCorrectionLevel: qrConfig.errorCorrection || 'M',
      colorDark: darkColor,
      colorLight: lightColor,
      margin: qrConfig.margin !== undefined ? qrConfig.margin : (isTransparent ? 0 : 1),
      width: qrSizePx
    });

    const qrImg = await loadImage(qrDataUrl);

    if (!isTransparent && (qrConfig.backgroundBox === true || qrConfig.backgroundMode === 'white_box')) {
      const textExtraHeight = (qrConfig.showSerial && qrConfig.serialPosition === 'bottom') ? Math.round(5 * pxPerMm) : 0;
      drawCodeBackgroundBox(ctx, qrX, qrY, qrSizePx, qrSizePx, qrConfig, pxPerMm, dpi, textExtraHeight);
    }

    ctx.drawImage(qrImg, qrX, qrY, qrSizePx, qrSizePx);

    // Optional Serial Number / Label Text for QR
    if (qrConfig.showSerial) {
      ctx.save();
      const fontSizePt = qrConfig.fontSizePt || 8;
      const fontPx = Math.round(fontSizePt * (dpi / 72));
      ctx.font = `${qrConfig.fontWeight || 'bold'} ${fontPx}px ${qrConfig.fontFamily || 'monospace'}`;
      ctx.fillStyle = qrConfig.textColor || darkColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const serialText = formatCodeTemplate(qrConfig.textFormat, code);

      let textX = qrX + (qrSizePx / 2);
      let textY = qrY + qrSizePx + (fontPx * 0.75);

      if (qrConfig.serialPosition === 'top') {
        textY = qrY - (fontPx * 0.75);
      } else if (qrConfig.serialPosition === 'center-bottom-sticker') {
        textX = baseWidthPx / 2;
        textY = baseHeightPx - (fontPx * 1.5);
      }

      if (qrConfig.textBgColor && qrConfig.textBgColor !== 'transparent') {
        const textMetrics = ctx.measureText(serialText);
        const tagPadH = Math.round(4 * (dpi / 72));
        const tagPadV = Math.round(2 * (dpi / 72));
        ctx.fillStyle = qrConfig.textBgColor;
        drawRoundedRect(
          ctx,
          textX - (textMetrics.width / 2) - tagPadH,
          textY - (fontPx / 2) - tagPadV,
          textMetrics.width + (tagPadH * 2),
          fontPx + (tagPadV * 2),
          Math.round(2 * (dpi / 72))
        );
        ctx.fill();
        ctx.fillStyle = qrConfig.textColor || darkColor;
      } else if (isTransparent) {
        ctx.shadowColor = darkColor.toLowerCase() === '#ffffff' ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.85)';
        ctx.shadowBlur = Math.round(3 * (dpi / 72));
      }

      ctx.fillText(serialText, textX, textY);
      ctx.restore();
    }
  }

  // 3. Generate and Draw 1D Barcode (if enabled)
  if (barcodeConfig && barcodeConfig.enabled) {
    const bcWidthMm = Math.min(barcodeConfig.widthMm || 45, baseWidthMm);
    const bcHeightMm = Math.min(barcodeConfig.heightMm || 18, baseHeightMm);
    const bcWidthPx = Math.max(10, Math.round(bcWidthMm * pxPerMm));
    const bcHeightPx = Math.max(10, Math.round(bcHeightMm * pxPerMm));

    const bcX = Math.round((barcodeConfig.xMm || 0) * pxPerMm);
    const bcY = Math.round((barcodeConfig.yMm || 0) * pxPerMm);

    const bcPayload = formatCodeTemplate(barcodeConfig.payloadFormat, code);
    const bcDisplayText = formatCodeTemplate(barcodeConfig.textFormat, code);
    const isVert = barcodeConfig.rotationDeg === 90;

    drawCodeBackgroundBox(ctx, bcX, bcY, bcWidthPx, bcHeightPx, barcodeConfig, pxPerMm, dpi, 0);

    const targetBarW = isVert ? bcHeightPx : bcWidthPx;
    const targetBarH = isVert ? bcWidthPx : bcHeightPx;
    const bcCanvas = generateBarcodeCanvas(bcPayload, bcDisplayText, barcodeConfig, targetBarW, targetBarH, dpi);

    ctx.save();
    // Crisp edges for scanner-grade barcode bars
    ctx.imageSmoothingEnabled = false;
    if (isVert) {
      ctx.translate(bcX + bcWidthPx / 2, bcY + bcHeightPx / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(bcCanvas, -bcHeightPx / 2, -bcWidthPx / 2, bcHeightPx, bcWidthPx);
    } else {
      ctx.drawImage(bcCanvas, bcX, bcY, bcWidthPx, bcHeightPx);
    }
    ctx.restore();
  }

  if (isRotated) {
    ctx.restore();
  }

  return canvas;
}

/**
 * Helper to draw rounded rectangle
 */
function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
