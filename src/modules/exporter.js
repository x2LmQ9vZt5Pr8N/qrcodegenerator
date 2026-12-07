/**
 * Export & Packaging Engine
 * Handles PDF export, Sheet PNG rendering, Individual Sticker PNG rendering,
 * and comprehensive ZIP archiving with manifest.csv and print instructions.
 */
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { generatePrintReadyPdf } from './pdfGenerator.js';
import { renderCompositeSticker, formatCodeTemplate } from './qrEngine.js';
import { PRINT_DPI } from './optimizer.js';

/**
 * Helper to render an entire full sheet to a single high-resolution HTMLCanvasElement.
 */
export async function renderFullSheetCanvas(params) {
  const {
    layout,
    sheetIndex = 0,
    labelImage,
    labelStyle,
    stickerSize,
    qrConfig,
    barcodeConfig,
    dpi = PRINT_DPI,
    showCropMarks = true,
    showJobHeader = false
  } = params;

  const sheetData = layout.sheets[sheetIndex];
  if (!sheetData) {
    throw new Error(`Sheet index ${sheetIndex} out of bounds`);
  }

  const pxPerMm = dpi / 25.4;
  const sheetWidthPx = Math.round(layout.sheetWidth * pxPerMm);
  const sheetHeightPx = Math.round(layout.sheetHeight * pxPerMm);

  const canvas = document.createElement('canvas');
  canvas.width = sheetWidthPx;
  canvas.height = sheetHeightPx;
  const ctx = canvas.getContext('2d');

  // Background: clean white sheet (Header & Footer completely clean for cutting plotter)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetWidthPx, sheetHeightPx);

  // Render each sticker onto sheet canvas
  for (const stickerItem of sheetData.stickers) {
    const stickerCanvas = await renderCompositeSticker({
      labelImage,
      labelStyle,
      code: stickerItem.code,
      stickerSize,
      qrConfig,
      barcodeConfig,
      isRotated: stickerItem.isRotated,
      dpi
    });

    const x = stickerItem.xMm !== undefined ? stickerItem.xMm : stickerItem.xInch * 25.4;
    const y = stickerItem.yMm !== undefined ? stickerItem.yMm : stickerItem.yInch * 25.4;
    const w = stickerItem.widthMm !== undefined ? stickerItem.widthMm : stickerItem.widthInch * 25.4;
    const h = stickerItem.heightMm !== undefined ? stickerItem.heightMm : stickerItem.heightInch * 25.4;

    const xPx = Math.round(x * pxPerMm);
    const yPx = Math.round(y * pxPerMm);
    const wPx = Math.round(w * pxPerMm);
    const hPx = Math.round(h * pxPerMm);

    ctx.drawImage(stickerCanvas, xPx, yPx, wPx, hPx);
  }

  // Draw crop marks for all grid positions to ensure 100% identical cut files for plotter
  if (showCropMarks) {
    const allPositions = layout.templatePositions || sheetData.stickers;
    for (const pos of allPositions) {
      const x = pos.xMm !== undefined ? pos.xMm : pos.xInch * 25.4;
      const y = pos.yMm !== undefined ? pos.yMm : pos.yInch * 25.4;
      const w = pos.widthMm !== undefined ? pos.widthMm : pos.widthInch * 25.4;
      const h = pos.heightMm !== undefined ? pos.heightMm : pos.heightInch * 25.4;

      const xPx = Math.round(x * pxPerMm);
      const yPx = Math.round(y * pxPerMm);
      const wPx = Math.round(w * pxPerMm);
      const hPx = Math.round(h * pxPerMm);
      drawCanvasCropMarks(ctx, xPx, yPx, wPx, hPx, dpi);
    }
  }

  return canvas;
}

/**
 * Draws crop marks on 2D canvas context
 */
function drawCanvasCropMarks(ctx, x, y, w, h, dpi) {
  const markLen = Math.round(12 * (dpi / 72));
  const offset = Math.round(4 * (dpi / 72));

  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = Math.max(1, Math.round(0.75 * (dpi / 72)));

  // Top-left
  ctx.beginPath();
  ctx.moveTo(x - offset - markLen, y); ctx.lineTo(x - offset, y);
  ctx.moveTo(x, y - offset - markLen); ctx.lineTo(x, y - offset);
  // Top-right
  ctx.moveTo(x + w + offset, y); ctx.lineTo(x + w + offset + markLen, y);
  ctx.moveTo(x + w, y - offset - markLen); ctx.lineTo(x + w, y - offset);
  // Bottom-left
  ctx.moveTo(x - offset - markLen, y + h); ctx.lineTo(x - offset, y + h);
  ctx.moveTo(x, y + h + offset); ctx.lineTo(x, y + h + offset + markLen);
  // Bottom-right
  ctx.moveTo(x + w + offset, y + h); ctx.lineTo(x + w + offset + markLen, y + h);
  ctx.moveTo(x + w, y + h + offset); ctx.lineTo(x + w, y + h + offset + markLen);
  ctx.stroke();
  ctx.restore();
}

/**
 * Generates CSV manifest string for the batch.
 */
export function generateManifestCsv(layout, qrConfig = null, barcodeConfig = null) {
  const headers = [
    'Index',
    'Serial_Code',
    'QR_Payload',
    'Barcode_Payload',
    'Sheet_Number',
    'Index_On_Sheet',
    'Grid_Row',
    'Grid_Col',
    'Position_X_mm',
    'Position_Y_mm',
    'Width_mm',
    'Height_mm',
    'Is_Rotated'
  ];

  const rows = [headers.join(',')];

  for (const sheet of layout.sheets) {
    for (const s of sheet.stickers) {
      const x = s.xMm !== undefined ? s.xMm : s.xInch * 25.4;
      const y = s.yMm !== undefined ? s.yMm : s.yInch * 25.4;
      const w = s.widthMm !== undefined ? s.widthMm : s.widthInch * 25.4;
      const h = s.heightMm !== undefined ? s.heightMm : s.heightInch * 25.4;
      const qrPayload = (!qrConfig || qrConfig.enabled !== false)
        ? formatCodeTemplate(qrConfig?.payloadFormat, s.code)
        : '';
      const bcPayload = (barcodeConfig && barcodeConfig.enabled)
        ? formatCodeTemplate(barcodeConfig.payloadFormat, s.code)
        : '';

      rows.push([
        s.globalIndex + 1,
        `"${s.code}"`,
        `"${qrPayload}"`,
        `"${bcPayload}"`,
        sheet.sheetNumber,
        s.indexOnSheet + 1,
        s.row + 1,
        s.col + 1,
        x.toFixed(2),
        y.toFixed(2),
        w.toFixed(2),
        h.toFixed(2),
        s.isRotated ? 'YES' : 'NO'
      ].join(','));
    }
  }

  return rows.join('\n');
}

/**
 * Generates operator README print instructions.
 */
export function generatePrintInstructions(layout) {
  const ptW = Math.round(layout.sheetWidth * (72 / 25.4));
  const ptH = Math.round(layout.sheetHeight * (72 / 25.4));

  return `========================================================================
PRINT SHOP PRODUCTION GUIDE - PRINT SHEET AUTO-ARRANGEMENT
========================================================================

JOB SUMMARY:
- Sheet Dimensions: ${layout.sheetWidth.toFixed(1)} mm x ${layout.sheetHeight.toFixed(1)} mm (${ptW} x ${ptH} pt)
- Sticker Dimensions: ${layout.stickerWidth.toFixed(1)} mm x ${layout.stickerHeight.toFixed(1)} mm
- Orientation on Sheet: ${layout.isRotated ? 'Rotated 90 Degrees' : 'Standard / Normal'}
- Grid Layout: ${layout.columns} Columns x ${layout.rows} Rows
- Stickers per Sheet: ${layout.stickersPerSheet}
- Total Stickers in Batch: ${layout.totalRequired}
- Total Sheets Generated: ${layout.sheetsRequired}
- Last Sheet Sticker Count: ${layout.lastSheetStickers}
- Starting Serial Code: ${layout.startingCode}

CRITICAL PRINT SETTINGS:
1. Paper Size: Set printer paper to exact ${layout.sheetWidth.toFixed(1)} x ${layout.sheetHeight.toFixed(1)} mm (or 12 x 18 inches / Arch B).
2. Scale: ALWAYS select "100%" or "Actual Size" in the print dialog.
3. DO NOT select "Fit to Printable Area", "Scale to Fit", or "Shrink Oversized Pages".
4. Color Quality: Set to High Quality / Vector / 300+ DPI.
5. Crop Marks: Corner cut ticks are embedded around each sticker for vinyl cutters or guillotine trimmers.

PACKAGE CONTENTS:
- PrintReady_Stickers.pdf : Vector/High-Res Master Print PDF
- Sheets/ : High-Resolution (300 DPI) PNG renders of every sheet
- Individual_Stickers/ : High-Resolution composite PNGs of each sequential sticker
- manifest.csv : Complete audit trail & serial code data manifest (in mm)

Generated by Print Sheet Auto-Arrangement & Optimization Engine.
========================================================================
`;
}

/**
 * Downloads the Print-Ready CMYK PDF
 */
export async function downloadPdf(params, filename = 'PrintReady_12x18_CMYK_Stickers.pdf') {
  const doc = await generatePrintReadyPdf(params);
  const blob = doc.output('blob');
  saveAs(blob, filename);
}

/**
 * Downloads a single sheet as high-res PNG
 */
export async function downloadSingleSheetPng(params, sheetIndex = 0, filename) {
  const canvas = await renderFullSheetCanvas({ ...params, sheetIndex });
  const fname = filename || `Sheet_${String(sheetIndex + 1).padStart(2, '0')}_12x18.png`;
  
  canvas.toBlob((blob) => {
    if (blob) {
      saveAs(blob, fname);
    }
  }, 'image/png');
}

/**
 * Generates and downloads a ZIP package containing all PNG sheets
 */
export async function downloadAllPngSheetsZip(params, onProgress = () => {}) {
  const zip = new JSZip();
  const totalSheets = params.layout.sheets.length;

  for (let i = 0; i < totalSheets; i++) {
    onProgress({
      current: i + 1,
      total: totalSheets,
      percent: Math.round(((i + 1) / totalSheets) * 100),
      status: `Rendering PNG Sheet ${i + 1} of ${totalSheets}...`
    });

    const canvas = await renderFullSheetCanvas({ ...params, sheetIndex: i });
    const dataUrl = canvas.toDataURL('image/png');
    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
    const sheetNum = String(i + 1).padStart(2, '0');
    zip.file(`Sheet_${sheetNum}_${params.layout.sheetWidth}x${params.layout.sheetHeight}.png`, base64Data, { base64: true });
  }

  onProgress({ current: totalSheets, total: totalSheets, percent: 100, status: 'Compressing ZIP package...' });
  const content = await zip.generateAsync({ type: 'blob' });
  saveAs(content, `PNG_Sheets_${params.layout.startingCode}_${totalSheets}Sheets.zip`);
}

/**
 * Generates and downloads a ZIP package containing all individual composite stickers
 */
export async function downloadIndividualStickersZip(params, onProgress = () => {}) {
  const zip = new JSZip();
  const stickers = [];
  params.layout.sheets.forEach(sh => stickers.push(...sh.stickers));
  const total = stickers.length;

  for (let i = 0; i < total; i++) {
    const s = stickers[i];
    if (i % 10 === 0 || i === total - 1) {
      onProgress({
        current: i + 1,
        total,
        percent: Math.round(((i + 1) / total) * 100),
        status: `Generating Sticker ${i + 1} of ${total} (${s.code})...`
      });
    }

    const canvas = await renderCompositeSticker({
      labelImage: params.labelImage,
      labelStyle: params.labelStyle,
      code: s.code,
      stickerSize: params.stickerSize,
      qrConfig: params.qrConfig,
      barcodeConfig: params.barcodeConfig,
      isRotated: false, // Individual stickers saved unrotated in upright orientation
      dpi: PRINT_DPI
    });

    const dataUrl = canvas.toDataURL('image/png');
    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
    const num = String(i + 1).padStart(4, '0');
    zip.file(`Sticker_${num}_${s.code.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`, base64Data, { base64: true });
  }

  onProgress({ current: total, total, percent: 100, status: 'Creating ZIP...' });
  const content = await zip.generateAsync({ type: 'blob' });
  saveAs(content, `Individual_Stickers_${params.layout.startingCode}_${total}pcs.zip`);
}

/**
 * Complete Master ZIP Package Download
 */
export async function downloadCompletePackageZip(params, onProgress = () => {}) {
  const zip = new JSZip();
  const totalSheets = params.layout.sheets.length;
  const stickers = [];
  params.layout.sheets.forEach(sh => stickers.push(...sh.stickers));
  const totalStickers = stickers.length;

  // 1. Generate Print-Ready PDF
  onProgress({ percent: 10, status: 'Generating Master Print-Ready PDF...' });
  const doc = await generatePrintReadyPdf(params);
  const pdfBlob = doc.output('blob');
  zip.file('PrintReady_12x18_Layout.pdf', pdfBlob);

  // 2. Add Manifest CSV
  onProgress({ percent: 25, status: 'Generating CSV Manifest & Print Instructions...' });
  const manifestCsv = generateManifestCsv(params.layout, params.qrConfig, params.barcodeConfig);
  zip.file('manifest.csv', manifestCsv);

  const instructions = generatePrintInstructions(params.layout);
  zip.file('README_PRINT_INSTRUCTIONS.txt', instructions);

  // 3. Add Sheets Folder
  const sheetsFolder = zip.folder('Sheets');
  for (let i = 0; i < totalSheets; i++) {
    onProgress({
      percent: 25 + Math.round((i / totalSheets) * 35),
      status: `Rendering PNG Sheet ${i + 1} of ${totalSheets}...`
    });
    const canvas = await renderFullSheetCanvas({ ...params, sheetIndex: i });
    const dataUrl = canvas.toDataURL('image/png');
    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
    const sheetNum = String(i + 1).padStart(2, '0');
    sheetsFolder.file(`Sheet_${sheetNum}.png`, base64Data, { base64: true });
  }

  // 4. Add Individual Stickers Folder
  const stickersFolder = zip.folder('Individual_Stickers');
  for (let i = 0; i < totalStickers; i++) {
    if (i % 15 === 0 || i === totalStickers - 1) {
      onProgress({
        percent: 60 + Math.round((i / totalStickers) * 35),
        status: `Packaging Sticker ${i + 1} of ${totalStickers}...`
      });
    }
    const s = stickers[i];
    const canvas = await renderCompositeSticker({
      labelImage: params.labelImage,
      labelStyle: params.labelStyle,
      code: s.code,
      stickerSize: params.stickerSize,
      qrConfig: params.qrConfig,
      barcodeConfig: params.barcodeConfig,
      isRotated: false,
      dpi: PRINT_DPI
    });
    const dataUrl = canvas.toDataURL('image/png');
    const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
    const num = String(i + 1).padStart(4, '0');
    stickersFolder.file(`Sticker_${num}_${s.code.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`, base64Data, { base64: true });
  }

  onProgress({ percent: 98, status: 'Compressing Master ZIP bundle...' });
  const content = await zip.generateAsync({ type: 'blob' });
  saveAs(content, `StickerPrintJob_${params.layout.startingCode}_${params.layout.totalRequired}Stickers.zip`);
  onProgress({ percent: 100, status: 'Download Ready!' });
}
