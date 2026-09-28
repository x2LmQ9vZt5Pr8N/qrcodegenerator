/**
 * QR Code & Composite Sticker Rendering Engine
 * Handles QR generation, transparent background support, text overlay, and high-resolution sticker compositing at 300 DPI.
 */
import QRCode from 'qrcode';
import { PRINT_DPI } from './optimizer.js';

// In-memory cache for generated QR codes to avoid re-generating identical QR data
const qrCache = new Map();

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
 * Renders a single composite sticker (Label Image + QR Code + Serial Text)
 * onto an off-screen canvas at specified DPI (default 300 for print quality).
 *
 * @param {Object} params
 * @param {HTMLImageElement|string} params.labelImage - Base label artwork
 * @param {string} params.code - Unique sequential QR code content / serial string
 * @param {Object} params.stickerSize - { width: number (inch), height: number (inch) }
 * @param {Object} params.qrConfig - QR code placement and styling config
 * @param {boolean} params.isRotated - Whether the sticker should be rotated 90 deg clockwise
 * @param {number} params.dpi - Target render resolution (e.g., 300 for print, 150 for preview)
 * @returns {HTMLCanvasElement}
 */
export async function renderCompositeSticker(params) {
  const {
    labelImage,
    code,
    stickerSize,
    qrConfig,
    isRotated = false,
    dpi = PRINT_DPI
  } = params;

  // Base sticker physical size in millimeters (unrotated)
  const baseWidthMm = stickerSize.widthMm ?? (stickerSize.width ? (stickerSize.width > 20 ? stickerSize.width : stickerSize.width * 25.4) : 100);
  const baseHeightMm = stickerSize.heightMm ?? (stickerSize.height ? (stickerSize.height > 20 ? stickerSize.height : stickerSize.height * 25.4) : 75);

  const pxPerMm = dpi / 25.4;
  // Render canvas pixel size
  const baseWidthPx = Math.round(baseWidthMm * pxPerMm);
  const baseHeightPx = Math.round(baseHeightMm * pxPerMm);

  // If rotated on sheet, the output canvas dimensions flip
  const targetWidthPx = isRotated ? baseHeightPx : baseWidthPx;
  const targetHeightPx = isRotated ? baseWidthPx : baseHeightPx;

  const canvas = document.createElement('canvas');
  canvas.width = targetWidthPx;
  canvas.height = targetHeightPx;
  const ctx = canvas.getContext('2d', { alpha: true });

  // Enable high-quality image smoothing
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Apply rotation transformation if needed
  if (isRotated) {
    ctx.save();
    ctx.translate(targetWidthPx / 2, targetHeightPx / 2);
    ctx.rotate((90 * Math.PI) / 180);
    ctx.translate(-baseWidthPx / 2, -baseHeightPx / 2);
  }

  // 1. Draw Base Label Artwork (Strict Aspect Ratio Preservation - NEVER STRETCH OR DISTORT)
  let imgElement = labelImage;
  if (typeof labelImage === 'string') {
    imgElement = await loadImage(labelImage);
  }

  if (imgElement) {
    const naturalW = imgElement.naturalWidth || imgElement.width || baseWidthPx;
    const naturalH = imgElement.naturalHeight || imgElement.height || baseHeightPx;
    const imgAspect = naturalW / naturalH;
    const targetAspect = baseWidthPx / baseHeightPx;

    let drawW = baseWidthPx;
    let drawH = baseHeightPx;
    let drawX = 0;
    let drawY = 0;

    // If there is any difference between image aspect ratio and target dimensions,
    // preserve the exact image aspect ratio by fitting proportionally
    if (Math.abs(imgAspect - targetAspect) > 0.001) {
      if (imgAspect > targetAspect) {
        // Image is wider than target area -> fit width, letterbox vertically
        drawW = baseWidthPx;
        drawH = baseWidthPx / imgAspect;
        drawY = (baseHeightPx - drawH) / 2;
      } else {
        // Image is taller than target area -> fit height, letterbox horizontally
        drawH = baseHeightPx;
        drawW = baseHeightPx * imgAspect;
        drawX = (baseWidthPx - drawW) / 2;
      }
    }

    ctx.drawImage(imgElement, drawX, drawY, drawW, drawH);
  } else {
    // Fallback placeholder pattern if no image uploaded
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, baseWidthPx, baseHeightPx);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(1, Math.round(2 * (dpi / 72)));
    ctx.strokeRect(10, 10, baseWidthPx - 20, baseHeightPx - 20);

    ctx.fillStyle = '#64748b';
    ctx.font = `${Math.round(14 * (dpi / 72))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Label Image Area', baseWidthPx / 2, baseHeightPx / 2);
  }

  // 2. Generate and Draw QR Code
  if (qrConfig && qrConfig.enabled !== false) {
    // Determine whether transparent background is selected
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

    // Position relative to unrotated base sticker
    const qrXMm = qrConfig.xMm !== undefined ? qrConfig.xMm : (qrConfig.xInch !== undefined ? qrConfig.xInch * 25.4 : 0);
    const qrYMm = qrConfig.yMm !== undefined ? qrConfig.yMm : (qrConfig.yInch !== undefined ? qrConfig.yInch * 25.4 : 0);
    let qrX = Math.round(qrXMm * pxPerMm);
    let qrY = Math.round(qrYMm * pxPerMm);

    // QR Data URL with transparent or opaque light modules
    const qrDataUrl = await generateQRCodeDataUrl(code, {
      errorCorrectionLevel: qrConfig.errorCorrection || 'M',
      colorDark: darkColor,
      colorLight: lightColor,
      margin: qrConfig.margin !== undefined ? qrConfig.margin : (isTransparent ? 0 : 1),
      width: qrSizePx
    });

    const qrImg = await loadImage(qrDataUrl);

    // Optional QR Background Card/Box (ONLY drawn if NOT in transparent mode)
    const drawBackgroundCard = !isTransparent && (qrConfig.backgroundBox === true || qrConfig.backgroundMode === 'white_box');
    if (drawBackgroundCard) {
      const padding = Math.round((qrConfig.bgPaddingMm ? qrConfig.bgPaddingMm * pxPerMm : 0.05 * dpi));
      const borderRadius = Math.round((qrConfig.bgRadiusMm ? qrConfig.bgRadiusMm * pxPerMm : 0.04 * dpi));
      const textExtraHeight = (qrConfig.showSerial && qrConfig.serialPosition === 'bottom')
        ? Math.round(5 * pxPerMm)
        : 0;

      ctx.save();
      ctx.fillStyle = qrConfig.boxBgColor || '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.15)';
      ctx.shadowBlur = Math.round(4 * (dpi / 72));

      // Draw rounded rect background
      const bx = qrX - padding;
      const by = qrY - padding;
      const bw = qrSizePx + (padding * 2);
      const bh = qrSizePx + (padding * 2) + textExtraHeight;

      drawRoundedRect(ctx, bx, by, bw, bh, borderRadius);
      ctx.fill();
      ctx.restore();
    }

    // Draw QR Code (Artwork shows through completely if background is transparent!)
    ctx.drawImage(qrImg, qrX, qrY, qrSizePx, qrSizePx);

    // 3. Optional Serial Number / Label Text
    if (qrConfig.showSerial) {
      ctx.save();
      const fontSizePt = qrConfig.fontSizePt || 8;
      const fontPx = Math.round((fontSizePt * (dpi / 72)));
      ctx.font = `${qrConfig.fontWeight || 'bold'} ${fontPx}px ${qrConfig.fontFamily || 'monospace'}`;
      ctx.fillStyle = qrConfig.textColor || darkColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const serialText = qrConfig.textFormat
        ? qrConfig.textFormat.replace('{code}', code)
        : code;

      let textX = qrX + (qrSizePx / 2);
      let textY = qrY + qrSizePx + (fontPx * 0.75);

      if (qrConfig.serialPosition === 'top') {
        textY = qrY - (fontPx * 0.75);
      } else if (qrConfig.serialPosition === 'center-bottom-sticker') {
        textX = baseWidthPx / 2;
        textY = baseHeightPx - (fontPx * 1.5);
      }

      // Text background tag or shadow for contrast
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
        // Add subtle shadow for legibility over textured artwork
        ctx.shadowColor = darkColor.toLowerCase() === '#ffffff' ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.85)';
        ctx.shadowBlur = Math.round(3 * (dpi / 72));
      }

      ctx.fillText(serialText, textX, textY);
      ctx.restore();
    }
  }

  // Restore rotation context
  if (isRotated) {
    ctx.restore();
  }

  return canvas;
}

/**
 * Helper to draw rounded rectangle
 */
function drawRoundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
