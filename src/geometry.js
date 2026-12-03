/**
 * Shared exact coordinate geometry for 4×6 print sheet preview and high-DPI export.
 *
 * All spacing parameters (`margin`, `gap`, `radius`) are stored in 300-DPI base
 * pixels (where 4 inches = 1200 px, 6 inches = 1800 px) and scaled linearly to
 * whatever target resolution (screen preview, 300 DPI, or 600 DPI) is rendered.
 */

import { getOrientedLayout } from './layouts.js';

export const BASE_SHORT_PX = 1200; // 4 inches @ 300 DPI
export const BASE_LONG_PX = 1800; // 6 inches @ 300 DPI

/**
 * Returns the exact pixel dimensions of a 4×6 print sheet at a given DPI.
 */
export function getSheetPixelSize(orientation, dpi = 300) {
  const shortPx = 4 * dpi;
  const longPx = 6 * dpi;
  return orientation === 'portrait'
    ? { width: shortPx, height: longPx }
    : { width: longPx, height: shortPx };
}

/**
 * Computes exact pixel rectangles for every slot in a layout at `(sheetW, sheetH)`.
 * Outer margin is exact on all 4 edges, inner gap is exact between every adjacent pair,
 * and equal-weighted tracks always resolve to identical widths/heights.
 */
export function computeSlotRects({
  layout,
  orientation,
  sheetW,
  sheetH,
  marginBasePx,
  gapBasePx,
}) {
  const oriented = getOrientedLayout(layout, orientation);
  const scale = Math.min(sheetW, sheetH) / BASE_SHORT_PX;
  const margin = marginBasePx * scale;
  const gap = gapBasePx * scale;

  const innerW = Math.max(1, sheetW - margin * 2);
  const innerH = Math.max(1, sheetH - margin * 2);

  const colSum = oriented.cols.reduce((a, b) => a + b, 0);
  const rowSum = oriented.rows.reduce((a, b) => a + b, 0);

  const availW = Math.max(1, innerW - (oriented.cols.length - 1) * gap);
  const availH = Math.max(1, innerH - (oriented.rows.length - 1) * gap);

  const colX = [];
  const colW = [];
  let cx = margin;
  for (let i = 0; i < oriented.cols.length; i++) {
    const w = availW * (oriented.cols[i] / colSum);
    colX.push(cx);
    colW.push(w);
    cx += w + gap;
  }

  const rowY = [];
  const rowH = [];
  let ry = margin;
  for (let j = 0; j < oriented.rows.length; j++) {
    const h = availH * (oriented.rows[j] / rowSum);
    rowY.push(ry);
    rowH.push(h);
    ry += h + gap;
  }

  return oriented.cells.map((cell, index) => {
    const x = colX[cell.c];
    const y = rowY[cell.r];
    let w = (cell.cs - 1) * gap;
    for (let i = 0; i < cell.cs; i++) w += colW[cell.c + i];
    let h = (cell.rs - 1) * gap;
    for (let j = 0; j < cell.rs; j++) h += rowH[cell.r + j];
    return { index, x, y, w, h };
  });
}

/**
 * Computes effective natural dimensions after 90°/270° rotation.
 */
export function getEffectiveImageSize(imgWidth, imgHeight, rotation = 0) {
  const rot = ((rotation % 360) + 360) % 360;
  if (rot === 90 || rot === 270) {
    return { effW: imgHeight, effH: imgWidth };
  }
  return { effW: imgWidth, effH: imgHeight };
}

/**
 * Computes the exact image draw geometry inside a slot and the allowed pan bounds.
 *
 * `panX` and `panY` are stored in normalized slot units (`offsetPx / slotW`, `offsetPx / slotH`),
 * guaranteeing 100% identical crop framing between preview and 300/600 DPI export.
 */
export function computeImageTransform({
  slotW,
  slotH,
  imgWidth,
  imgHeight,
  zoom = 1,
  panX = 0,
  panY = 0,
  rotation = 0,
  fitMode = 'cover',
}) {
  const { effW, effH } = getEffectiveImageSize(imgWidth, imgHeight, rotation);
  const coverScale = Math.max(slotW / effW, slotH / effH);
  const containScale = Math.min(slotW / effW, slotH / effH);
  const baseScale = fitMode === 'contain' ? containScale : coverScale;
  const renderScale = baseScale * zoom;

  const drawEffW = effW * renderScale;
  const drawEffH = effH * renderScale;

  // In cover mode, clamp tightly so no empty edge sliver ever appears.
  // In contain mode, allow sliding freely within the cell (or panning overflow when zoomed).
  const maxPanPxX =
    fitMode === 'contain'
      ? Math.abs(drawEffW - slotW) / 2
      : Math.max(0, (drawEffW - slotW) / 2);
  const maxPanPxY =
    fitMode === 'contain'
      ? Math.abs(drawEffH - slotH) / 2
      : Math.max(0, (drawEffH - slotH) / 2);

  const maxPanX = slotW > 0 ? maxPanPxX / slotW : 0;
  const maxPanY = slotH > 0 ? maxPanPxY / slotH : 0;

  const clampedPanX = clamp(panX, -maxPanX, maxPanX);
  const clampedPanY = clamp(panY, -maxPanY, maxPanY);

  return {
    renderScale,
    baseScale,
    drawW: imgWidth * renderScale,
    drawH: imgHeight * renderScale,
    drawEffW,
    drawEffH,
    offsetX: clampedPanX * slotW,
    offsetY: clampedPanY * slotH,
    clampedPanX,
    clampedPanY,
    maxPanX,
    maxPanY,
  };
}

/**
 * Computes new normalized pan coordinates when zooming around a specific
 * normalized point `(cursorNormX, cursorNormY)` relative to slot center.
 */
export function computeZoomAtPoint({
  oldZoom,
  newZoom,
  panX,
  panY,
  cursorNormX,
  cursorNormY,
  slotW,
  slotH,
  imgWidth,
  imgHeight,
  rotation,
  fitMode,
}) {
  const clampedZoom = clamp(newZoom, 1, 4);
  const ratio = clampedZoom / Math.max(0.01, oldZoom);
  const rawPanX = cursorNormX - (cursorNormX - panX) * ratio;
  const rawPanY = cursorNormY - (cursorNormY - panY) * ratio;

  const { clampedPanX, clampedPanY } = computeImageTransform({
    slotW,
    slotH,
    imgWidth,
    imgHeight,
    zoom: clampedZoom,
    panX: rawPanX,
    panY: rawPanY,
    rotation,
    fitMode,
  });

  return { zoom: clampedZoom, panX: clampedPanX, panY: clampedPanY };
}

/**
 * Computes the effective print DPI of an image in a given slot at the target print DPI.
 */
export function computeEffectivePrintDPI({
  slotRectAtPrintDPI,
  imgWidth,
  imgHeight,
  zoom,
  rotation,
  fitMode,
  printDPI = 300,
}) {
  const { renderScale } = computeImageTransform({
    slotW: slotRectAtPrintDPI.w,
    slotH: slotRectAtPrintDPI.h,
    imgWidth,
    imgHeight,
    zoom,
    rotation,
    fitMode,
  });
  if (renderScale <= 0) return 0;
  return Math.round(printDPI / renderScale);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
