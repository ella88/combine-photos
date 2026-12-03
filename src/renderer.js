/**
 * Unified Canvas 2D renderer for both live HiDPI preview and high-res 4×6 print export.
 */

import {
  BASE_SHORT_PX,
  computeImageTransform,
  computeSlotRects,
  getSheetPixelSize,
} from './geometry.js';

/**
 * Draws a rounded rectangle path onto a CanvasRenderingContext2D.
 */
function traceRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0.1) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Picks a high-contrast hairline stroke color for trim/cut guides against paper tone.
 */
function getCutGuideColor(bgHex) {
  const hex = bgHex.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16) || 255;
  const g = parseInt(hex.slice(2, 4), 16) || 255;
  const b = parseInt(hex.slice(4, 6), 16) || 255;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45 ? 'rgba(255, 255, 255, 0.42)' : 'rgba(40, 36, 32, 0.34)';
}

/**
 * Renders the complete 4×6 photo sheet into `ctx` at dimensions `(sheetW, sheetH)`.
 */
export function renderSheet(ctx, state, { sheetW, sheetH, isExport = false }) {
  const {
    layout,
    orientation,
    margin,
    gap,
    radius,
    bgColor,
    cutGuides,
    slots,
    photosById,
  } = state;

  const scale = Math.min(sheetW, sheetH) / BASE_SHORT_PX;
  const cornerRadius = radius * scale;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Paper surface fill
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, sheetW, sheetH);

  // 2. Compute exact slot rectangles
  const rects = computeSlotRects({
    layout,
    orientation,
    sheetW,
    sheetH,
    marginBasePx: margin,
    gapBasePx: gap,
  });

  // 3. Render each photo inside its clipped slot
  for (let i = 0; i < rects.length; i++) {
    const rect = rects[i];
    const slotState = slots[i];
    const photo = slotState?.photoId ? photosById.get(slotState.photoId) : null;

    ctx.save();
    traceRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, cornerRadius);
    ctx.clip();

    if (photo && photo.image) {
      // Subtle paper backing behind contained photos
      if (slotState.fitMode === 'contain') {
        ctx.fillStyle = bgColor;
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      }

      const tf = computeImageTransform({
        slotW: rect.w,
        slotH: rect.h,
        imgWidth: photo.width,
        imgHeight: photo.height,
        zoom: slotState.zoom,
        panX: slotState.panX,
        panY: slotState.panY,
        rotation: slotState.rotation,
        fitMode: slotState.fitMode,
      });

      const cx = rect.x + rect.w / 2 + tf.offsetX;
      const cy = rect.y + rect.h / 2 + tf.offsetY;

      ctx.translate(cx, cy);
      if (slotState.rotation) {
        ctx.rotate((slotState.rotation * Math.PI) / 180);
      }
      if (slotState.flipH) {
        ctx.scale(-1, 1);
      }

      ctx.drawImage(
        photo.image,
        -tf.drawW / 2,
        -tf.drawH / 2,
        tf.drawW,
        tf.drawH
      );
    } else if (!isExport) {
      // Empty slot subtle architectural tone in preview only (stays clean paper on export)
      ctx.fillStyle = 'rgba(130, 120, 108, 0.09)';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    }

    ctx.restore();
  }

  // 4. Optional hairline trim/cut guides along outer edges and inner gutter midlines
  if (cutGuides) {
    renderCutGuides(ctx, rects, {
      sheetW,
      sheetH,
      scale,
      bgColor,
      marginPx: margin * scale,
      gapPx: gap * scale,
    });
  }

  ctx.restore();
  return rects;
}

/**
 * Draws subtle print-shop crop/cut lines along gutter midlines and outer edge ticks.
 */
function renderCutGuides(ctx, rects, { sheetW, sheetH, scale, bgColor, marginPx, gapPx }) {
  const xLines = new Set();
  const yLines = new Set();
  const eps = 1.5;

  // Collect unique internal cut midlines between adjacent slots
  for (let i = 0; i < rects.length; i++) {
    const a = rects[i];
    for (let j = i + 1; j < rects.length; j++) {
      const b = rects[j];
      // Vertical divider between horizontally adjacent slots
      if (Math.abs((a.x + a.w + gapPx) - b.x) < eps) {
        xLines.add(Math.round((a.x + a.w + b.x) / 2));
      } else if (Math.abs((b.x + b.w + gapPx) - a.x) < eps) {
        xLines.add(Math.round((b.x + b.w + a.x) / 2));
      }
      // Horizontal divider between vertically adjacent slots
      if (Math.abs((a.y + a.h + gapPx) - b.y) < eps) {
        yLines.add(Math.round((a.y + a.h + b.y) / 2));
      } else if (Math.abs((b.y + b.h + gapPx) - a.y) < eps) {
        yLines.add(Math.round((b.y + b.h + a.y) / 2));
      }
    }
  }

  // Also include outer margin trim ticks when outer margin is visible
  const tickLen = Math.max(8 * scale, Math.min(22 * scale, marginPx * 0.72));

  ctx.save();
  ctx.strokeStyle = getCutGuideColor(bgColor);
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.setLineDash([7 * scale, 6 * scale]);

  for (const x of xLines) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, sheetH);
    ctx.stroke();
  }

  for (const y of yLines) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(sheetW, y);
    ctx.stroke();
  }

  // Solid subtle corner crop ticks on outer margins if margin >= 12 base px
  if (marginPx >= 10 * scale) {
    ctx.setLineDash([]);
    const left = marginPx;
    const right = sheetW - marginPx;
    const top = marginPx;
    const bottom = sheetH - marginPx;

    const ticks = [
      // Top-left
      [left, 0, left, tickLen],
      [0, top, tickLen, top],
      // Top-right
      [right, 0, right, tickLen],
      [sheetW, top, sheetW - tickLen, top],
      // Bottom-left
      [left, sheetH, left, sheetH - tickLen],
      [0, bottom, tickLen, bottom],
      // Bottom-right
      [right, sheetH, right, sheetH - tickLen],
      [sheetW, bottom, sheetW - tickLen, bottom],
    ];

    for (const [x1, y1, x2, y2] of ticks) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Generates a high-resolution print-ready Blob (JPEG or PNG) at exact 4×6 DPI dimensions.
 */
export function exportSheetToBlob(state, { dpi = 300, mimeType = 'image/jpeg', quality = 0.95 }) {
  const { width, height } = getSheetPixelSize(state.orientation, dpi);
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');

  renderSheet(ctx, state, { sheetW: width, sheetH: height, isExport: true });

  return new Promise((resolve, reject) => {
    offscreen.toBlob(
      (blob) => {
        if (blob) resolve({ blob, width, height });
        else reject(new Error('Failed to encode print image.'));
      },
      mimeType,
      mimeType === 'image/jpeg' ? quality : undefined
    );
  });
}
