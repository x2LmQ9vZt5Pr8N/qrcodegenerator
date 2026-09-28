/**
 * Layout & Arrangement Optimization Engine (Millimeter-First)
 * Calculates optimal sticker arrangement for 305 × 457 mm (12" × 18") sheets (or custom sizes in mm)
 * Handles Normal vs Rotated sticker orientations, margins, gaps, and multi-sheet distribution.
 */

// Conversion constants
export const MM_TO_PT = 72 / 25.4; // 2.83464567 PDF points per millimeter
export const INCH_TO_PT = 72; // Standard PDF points per inch
export const INCH_TO_MM = 25.4;
export const MM_TO_INCH = 1 / 25.4;
export const PRINT_DPI = 300; // Standard print resolution

/**
 * Parses a starting code to extract prefix, numeric counter, padding length, and suffix.
 * Example: 'A00001' -> prefix: 'A', number: 1, padding: 5, suffix: ''
 * Example: 'BATCH-2026-0050-X' -> prefix: 'BATCH-2026-', number: 50, padding: 4, suffix: '-X'
 */
export function parseStartingCode(codeString) {
  if (!codeString || typeof codeString !== 'string') {
    return { prefix: 'A', number: 1, padding: 5, suffix: '' };
  }

  const match = codeString.match(/^(.*?)(\d+)(.*?)$/);
  if (match) {
    const prefix = match[1];
    const numStr = match[2];
    const suffix = match[3];
    const number = parseInt(numStr, 10);
    const padding = numStr.length;
    return { prefix, number, padding, suffix };
  }

  return { prefix: codeString + '-', number: 1, padding: 5, suffix: '' };
}

/**
 * Formats a sequential code given parsed info and index offset.
 */
export function formatSequentialCode(parsedCode, index) {
  const currentNum = parsedCode.number + index;
  const paddedNum = String(currentNum).padStart(parsedCode.padding, '0');
  return `${parsedCode.prefix}${paddedNum}${parsedCode.suffix}`;
}

/**
 * Calculates single-sheet layout metrics for a given orientation in millimeters.
 */
function evaluateOrientation({
  sheetWidth,
  sheetHeight,
  stickerWidth,
  stickerHeight,
  horizontalGap = 0,
  verticalGap = 0,
  marginTop = 0,
  marginBottom = 0,
  marginLeft = 0,
  marginRight = 0,
  isRotated = false
}) {
  const printableWidth = Math.max(0, sheetWidth - (marginLeft + marginRight));
  const printableHeight = Math.max(0, sheetHeight - (marginTop + marginBottom));

  // Determine effective sticker dimensions on the sheet
  const effW = isRotated ? stickerHeight : stickerWidth;
  const effH = isRotated ? stickerWidth : stickerHeight;

  if (effW <= 0 || effH <= 0 || printableWidth < effW || printableHeight < effH) {
    return {
      isRotated,
      columns: 0,
      rows: 0,
      stickersPerSheet: 0,
      usedArea: 0,
      unusedSpace: sheetWidth * sheetHeight,
      efficiencyPercent: 0,
      effStickerWidth: effW,
      effStickerHeight: effH,
      positions: []
    };
  }

  // Calculate maximum columns and rows in millimeters
  const columns = Math.floor((printableWidth + horizontalGap) / (effW + horizontalGap));
  const rows = Math.floor((printableHeight + verticalGap) / (effH + verticalGap));

  const stickersPerSheet = Math.max(0, columns * rows);
  const totalSheetArea = sheetWidth * sheetHeight;
  const stickerArea = stickerWidth * stickerHeight;
  const usedArea = stickersPerSheet * stickerArea;
  const unusedSpace = Math.max(0, totalSheetArea - usedArea);
  const efficiencyPercent = totalSheetArea > 0 ? (usedArea / totalSheetArea) * 100 : 0;

  // Calculate actual grid bounding box to allow auto-centering
  const gridWidth = columns > 0 ? (columns * effW) + ((columns - 1) * horizontalGap) : 0;
  const gridHeight = rows > 0 ? (rows * effH) + ((rows - 1) * verticalGap) : 0;

  // Auto-center remaining printable margin space
  const extraMarginX = Math.max(0, (printableWidth - gridWidth) / 2);
  const extraMarginY = Math.max(0, (printableHeight - gridHeight) / 2);

  const startX = marginLeft + extraMarginX;
  const startY = marginTop + extraMarginY;

  // Calculate coordinate positions for 1 sheet (in mm, points, and inches)
  const positions = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const xMm = startX + c * (effW + horizontalGap);
      const yMm = startY + r * (effH + verticalGap);
      const xInch = xMm / INCH_TO_MM;
      const yInch = yMm / INCH_TO_MM;
      const wInch = effW / INCH_TO_MM;
      const hInch = effH / INCH_TO_MM;

      positions.push({
        row: r,
        col: c,
        // Primary Millimeter coordinates
        xMm: Math.round(xMm * 100) / 100,
        yMm: Math.round(yMm * 100) / 100,
        widthMm: Math.round(effW * 100) / 100,
        heightMm: Math.round(effH * 100) / 100,
        // PDF point units
        xPt: xMm * MM_TO_PT,
        yPt: yMm * MM_TO_PT,
        widthPt: effW * MM_TO_PT,
        heightPt: effH * MM_TO_PT,
        // Compatibility inches
        xInch,
        yInch,
        widthInch: wInch,
        heightInch: hInch,
        isRotated
      });
    }
  }

  return {
    isRotated,
    columns,
    rows,
    stickersPerSheet,
    usedArea,
    unusedSpace,
    efficiencyPercent,
    effStickerWidth: effW,
    effStickerHeight: effH,
    gridWidth,
    gridHeight,
    startX,
    startY,
    positions
  };
}

/**
 * Main Layout Optimization Function
 * Tests Normal vs Rotated orientations and automatically selects the optimal one.
 * All dimension parameters default to standard millimeter measurements (305 × 457 mm = 12×18").
 */
export function optimizeLayout(params) {
  const {
    sheetWidth = 304.8, // 12 inches = 304.8 mm
    sheetHeight = 457.2, // 18 inches = 457.2 mm
    stickerWidth = 100, // 100 mm (approx 4")
    stickerHeight = 75, // 75 mm (approx 3")
    horizontalGap = 0,
    verticalGap = 0,
    marginTop = 0,
    marginBottom = 0,
    marginLeft = 0,
    marginRight = 0,
    totalRequired = 100,
    orientationMode = 'auto', // 'auto', 'normal', 'rotated'
    startingCode = 'A00001',
    identicalSheets = true // Each page must be identical for cutting plotters
  } = params;

  // Evaluate Normal Layout
  const normalResult = evaluateOrientation({
    sheetWidth,
    sheetHeight,
    stickerWidth,
    stickerHeight,
    horizontalGap,
    verticalGap,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    isRotated: false
  });

  // Evaluate Rotated Layout (90 degree sticker rotation)
  const rotatedResult = evaluateOrientation({
    sheetWidth,
    sheetHeight,
    stickerWidth,
    stickerHeight,
    horizontalGap,
    verticalGap,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    isRotated: true
  });

  // Automatic Decision Engine:
  // 1. Maximizes stickers per sheet.
  // 2. If equal, chooses the one with higher area efficiency.
  // 3. If still equal, prefers normal orientation.
  let selected;
  if (orientationMode === 'normal') {
    selected = normalResult;
  } else if (orientationMode === 'rotated') {
    selected = rotatedResult;
  } else {
    // Auto Mode
    if (rotatedResult.stickersPerSheet > normalResult.stickersPerSheet) {
      selected = rotatedResult;
    } else if (normalResult.stickersPerSheet > rotatedResult.stickersPerSheet) {
      selected = normalResult;
    } else {
      if (rotatedResult.efficiencyPercent > normalResult.efficiencyPercent) {
        selected = rotatedResult;
      } else {
        selected = normalResult;
      }
    }
  }

  const stickersPerSheet = selected.stickersPerSheet;
  const numStickers = Math.max(1, parseInt(totalRequired, 10) || 1);

  let sheetsRequired = 0;
  let lastSheetStickers = 0;

  if (stickersPerSheet > 0) {
    sheetsRequired = Math.ceil(numStickers / stickersPerSheet);
    const remainder = numStickers % stickersPerSheet;
    lastSheetStickers = remainder === 0 ? stickersPerSheet : remainder;
  }

  // Parse starting code for sequential numbering
  const parsedCode = parseStartingCode(startingCode);

  // Generate multi-sheet metadata with sequential sticker assignments
  const sheets = [];
  let stickerCounter = 0;

  for (let s = 0; s < sheetsRequired; s++) {
    const isLast = s === sheetsRequired - 1;
    // When identicalSheets is enabled (cutting plotter mode), every single sheet has the exact identical full grid
    const countOnThisSheet = identicalSheets ? stickersPerSheet : (isLast ? lastSheetStickers : stickersPerSheet);
    const sheetStickers = [];

    for (let i = 0; i < countOnThisSheet; i++) {
      const pos = selected.positions[i];
      const code = formatSequentialCode(parsedCode, stickerCounter);
      sheetStickers.push({
        globalIndex: stickerCounter,
        sheetIndex: s,
        indexOnSheet: i,
        code,
        ...pos
      });
      stickerCounter++;
    }

    sheets.push({
      sheetNumber: s + 1,
      totalSheets: sheetsRequired,
      stickerCount: countOnThisSheet,
      stickers: sheetStickers
    });
  }

  return {
    sheetWidth,
    sheetHeight,
    stickerWidth,
    stickerHeight,
    horizontalGap,
    verticalGap,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    totalRequired: numStickers,
    identicalSheets,
    startingCode,
    parsedCode,

    // Decision results
    isRotated: selected.isRotated,
    columns: selected.columns,
    rows: selected.rows,
    stickersPerSheet,
    sheetsRequired,
    lastSheetStickers,
    unusedSpaceSqMm: selected.unusedSpace,
    unusedSpaceSqCm: selected.unusedSpace / 100,
    unusedSpaceSqInch: selected.unusedSpace / (INCH_TO_MM * INCH_TO_MM),
    efficiencyPercent: selected.efficiencyPercent,

    // Comparison data for UI inspection
    normalComparison: {
      columns: normalResult.columns,
      rows: normalResult.rows,
      stickersPerSheet: normalResult.stickersPerSheet,
      efficiencyPercent: normalResult.efficiencyPercent
    },
    rotatedComparison: {
      columns: rotatedResult.columns,
      rows: rotatedResult.rows,
      stickersPerSheet: rotatedResult.stickersPerSheet,
      efficiencyPercent: rotatedResult.efficiencyPercent
    },

    // Sheet layout details
    gridWidth: selected.gridWidth,
    gridHeight: selected.gridHeight,
    startX: selected.startX,
    startY: selected.startY,
    templatePositions: selected.positions,
    sheets
  };
}
