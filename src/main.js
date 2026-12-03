import './style.css';
import {
  LAYOUTS_BY_COUNT,
  createLayoutThumbnailSVG,
} from './layouts.js';
import {
  clamp,
  computeEffectivePrintDPI,
  computeImageTransform,
  computeSlotRects,
  computeZoomAtPoint,
  getSheetPixelSize,
} from './geometry.js';
import { exportSheetToBlob, renderSheet } from './renderer.js';
import { SAMPLE_PHOTOS } from './samples.js';

// ============================================================================
// Application State
// ============================================================================

function createEmptySlot() {
  return {
    photoId: null,
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    flipH: false,
    fitMode: 'cover', // 'cover' | 'contain'
  };
}

const state = {
  photoCount: 4,
  layoutId: '4-grid',
  orientation: 'landscape', // 'landscape' (6×4") | 'portrait' (4×6")
  margin: 36, // base 300-DPI px (36px = 0.12")
  gap: 24, // base 300-DPI px (24px = 0.08")
  radius: 0, // base 300-DPI px
  bgColor: '#ffffff',
  cutGuides: false,
  dpi: 300,
  format: 'image/jpeg',

  // Master pool of 6 slots so switching 6 -> 3 -> 6 preserves photos & crops
  slotPool: Array.from({ length: 6 }, () => createEmptySlot()),
  selectedSlotIndex: null,
  swapSourceIndex: null,

  // Library of uploaded / loaded photos
  photos: [], // [{ id, name, url, width, height, image, objectUrl? }]
  photosById: new Map(),
};

let displayW = 660;
let displayH = 440;
let currentSlotRects = [];
let pendingUploadSlotIndex = null;
let renderRafId = null;
let toastTimer = null;
let nextPhotoSeq = 1;

// ============================================================================
// DOM References
// ============================================================================

const els = {
  specReadout: document.getElementById('sheet-spec-readout'),
  filledBadge: document.getElementById('filled-count-badge'),
  activeLayoutName: document.getElementById('active-layout-name'),
  countPicker: document.getElementById('photo-count-picker'),
  layoutPicker: document.getElementById('layout-picker'),
  orientLandscape: document.getElementById('orient-landscape'),
  orientPortrait: document.getElementById('orient-portrait'),

  sliderMargin: document.getElementById('slider-margin'),
  valMargin: document.getElementById('val-margin'),
  sliderGap: document.getElementById('slider-gap'),
  valGap: document.getElementById('val-gap'),
  sliderRadius: document.getElementById('slider-radius'),
  valRadius: document.getElementById('val-radius'),
  btnBorderless: document.getElementById('btn-borderless'),

  bgSwatches: document.getElementById('bg-swatches'),
  inputBgColor: document.getElementById('input-bg-color'),
  toggleCutGuides: document.getElementById('toggle-cut-guides'),
  selectDpi: document.getElementById('select-dpi'),
  selectFormat: document.getElementById('select-format'),

  stageViewport: document.getElementById('stage-viewport'),
  paperSheet: document.getElementById('paper-sheet'),
  sheetCanvas: document.getElementById('sheet-canvas'),
  slotOverlay: document.getElementById('slot-overlay'),
  stageTip: document.getElementById('stage-tip'),

  rulerWidthLabel: document.getElementById('ruler-width-label'),
  rulerHeightLabel: document.getElementById('ruler-height-label'),
  rulerTopEnd: document.getElementById('ruler-top-end'),
  rulerLeftEnd: document.getElementById('ruler-left-end'),

  swapBanner: document.getElementById('swap-banner'),
  swapBannerText: document.getElementById('swap-banner-text'),
  btnCancelSwap: document.getElementById('btn-cancel-swap'),

  inspectorEmpty: document.getElementById('inspector-empty'),
  inspectorActive: document.getElementById('inspector-active'),
  inspSlotLabel: document.getElementById('insp-slot-label'),
  inspSlotDims: document.getElementById('insp-slot-dims'),
  inspDpiPill: document.getElementById('insp-dpi-pill'),
  sliderZoom: document.getElementById('slider-zoom'),
  valZoom: document.getElementById('val-zoom'),
  btnZoomOut: document.getElementById('btn-zoom-out'),
  btnZoomIn: document.getElementById('btn-zoom-in'),
  btnFitMode: document.getElementById('btn-fit-mode'),
  fitModeLabel: document.getElementById('fit-mode-label'),
  btnRotate: document.getElementById('btn-rotate'),
  btnFlip: document.getElementById('btn-flip'),
  btnResetCrop: document.getElementById('btn-reset-crop'),
  btnSwapSlot: document.getElementById('btn-swap-slot'),
  btnReplaceSlot: document.getElementById('btn-replace-slot'),
  btnRemoveSlot: document.getElementById('btn-remove-slot'),

  trayStrip: document.getElementById('tray-strip'),
  trayUploadTile: document.getElementById('tray-upload-tile'),

  btnAddPhotos: document.getElementById('btn-add-photos'),
  btnLoadDemo: document.getElementById('btn-load-demo'),
  btnClearAll: document.getElementById('btn-clear-all'),
  btnPrint: document.getElementById('btn-print'),
  btnDownload: document.getElementById('btn-download'),

  globalDropzone: document.getElementById('global-dropzone'),
  toast: document.getElementById('toast'),
  fileInputMulti: document.getElementById('file-input-multi'),
  fileInputSingle: document.getElementById('file-input-single'),
};

// ============================================================================
// Helpers
// ============================================================================

function getActiveLayout() {
  const list = LAYOUTS_BY_COUNT[state.photoCount];
  return list.find((l) => l.id === state.layoutId) || list[0];
}

function getActiveSlots() {
  return state.slotPool.slice(0, state.photoCount);
}

function getRenderState() {
  return {
    layout: getActiveLayout(),
    orientation: state.orientation,
    margin: state.margin,
    gap: state.gap,
    radius: state.radius,
    bgColor: state.bgColor,
    cutGuides: state.cutGuides,
    slots: getActiveSlots(),
    photosById: state.photosById,
  };
}

function showToast(message, duration = 2600) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, duration);
}

function formatInches(basePx300) {
  const inches = basePx300 / 300;
  if (inches === 0) return '0″';
  return `${inches.toFixed(2)}″`;
}

// ============================================================================
// Image Loading
// ============================================================================

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load image: ${src}`));
    img.src = src;
  });
}

async function addPhotoFromFile(file) {
  if (!file.type.startsWith('image/')) return null;
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const photo = {
      id: `photo-${nextPhotoSeq++}`,
      name: file.name,
      url: objectUrl,
      objectUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
      image: img,
    };
    state.photos.push(photo);
    state.photosById.set(photo.id, photo);
    return photo;
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    console.error(err);
    return null;
  }
}

async function handleUploadedFiles(fileList, targetSlotIndex = null) {
  const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
  if (!files.length) {
    showToast('Please select valid image files (JPEG, PNG, or WebP).');
    return;
  }

  const loaded = [];
  for (const file of files) {
    const photo = await addPhotoFromFile(file);
    if (photo) loaded.push(photo);
  }
  if (!loaded.length) return;

  if (targetSlotIndex !== null) {
    // Place starting at targetSlotIndex, overflowing into subsequent slots if multiple dropped
    let idx = targetSlotIndex;
    for (const photo of loaded) {
      if (idx >= state.photoCount) break;
      assignPhotoToSlot(idx, photo.id);
      idx++;
    }
    state.selectedSlotIndex = targetSlotIndex;
  } else {
    // Auto-fill empty slots first, then overwrite from slot 0 if already full
    let placedCount = 0;
    let firstPlacedIdx = null;
    for (const photo of loaded) {
      let emptyIdx = -1;
      for (let i = 0; i < state.photoCount; i++) {
        if (!state.slotPool[i].photoId) {
          emptyIdx = i;
          break;
        }
      }
      if (emptyIdx !== -1) {
        assignPhotoToSlot(emptyIdx, photo.id);
        if (firstPlacedIdx === null) firstPlacedIdx = emptyIdx;
        placedCount++;
      } else if (placedCount < state.photoCount) {
        // Fill remaining slots sequentially if user uploads a fresh batch
        assignPhotoToSlot(placedCount, photo.id);
        if (firstPlacedIdx === null) firstPlacedIdx = placedCount;
        placedCount++;
      }
    }
    if (firstPlacedIdx !== null) {
      state.selectedSlotIndex = firstPlacedIdx;
    }
  }

  updateTrayUI();
  rebuildSlotOverlay();
  scheduleRender();
  updateInspectorUI();
  updateHeaderAndBadges();

  showToast(
    loaded.length === 1
      ? `Added "${loaded[0].name}" — drag to frame your crop`
      : `Added ${loaded.length} photos to your 4×6 sheet`
  );
}

function assignPhotoToSlot(slotIndex, photoId) {
  state.slotPool[slotIndex] = {
    photoId,
    zoom: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    flipH: false,
    fitMode: 'cover',
  };
}

async function loadDemoPhotos() {
  els.btnLoadDemo.disabled = true;
  try {
    const loadedIds = [];
    for (const sample of SAMPLE_PHOTOS) {
      if (state.photosById.has(sample.id)) {
        loadedIds.push(sample.id);
        continue;
      }
      const img = await loadImageElement(sample.url);
      const photo = {
        id: sample.id,
        name: sample.name,
        url: sample.url,
        width: img.naturalWidth,
        height: img.naturalHeight,
        image: img,
      };
      state.photos.push(photo);
      state.photosById.set(photo.id, photo);
      loadedIds.push(photo.id);
    }

    // Populate all 6 master slots with the demo set so switching 2..6 immediately works
    for (let i = 0; i < 6; i++) {
      assignPhotoToSlot(i, loadedIds[i % loadedIds.length]);
    }
    state.selectedSlotIndex = 0;

    updateTrayUI();
    rebuildSlotOverlay();
    scheduleRender();
    updateInspectorUI();
    updateHeaderAndBadges();
    showToast('Loaded 6 studio demo photos — drag any frame to adjust its crop');
  } catch (err) {
    console.error(err);
    showToast('Could not load demo photos.');
  } finally {
    els.btnLoadDemo.disabled = false;
  }
}

// ============================================================================
// Canvas Sizing & Rendering
// ============================================================================

function updateStageDimensions() {
  const vpRect = els.stageViewport.getBoundingClientRect();
  const maxW = Math.max(240, vpRect.width - 88);
  const maxH = Math.max(200, vpRect.height - 86);
  const aspect = state.orientation === 'portrait' ? 4 / 6 : 6 / 4;

  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }

  displayW = Math.round(w);
  displayH = Math.round(h);

  els.paperSheet.style.width = `${displayW}px`;
  els.paperSheet.style.height = `${displayH}px`;

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  els.sheetCanvas.width = Math.round(displayW * dpr);
  els.sheetCanvas.height = Math.round(displayH * dpr);

  renderNow();
  syncSlotOverlayGeometry();
}

function scheduleRender() {
  if (renderRafId !== null) return;
  renderRafId = requestAnimationFrame(() => {
    renderRafId = null;
    renderNow();
  });
}

function renderNow() {
  const ctx = els.sheetCanvas.getContext('2d');
  const dpr = els.sheetCanvas.width / Math.max(1, displayW);
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  currentSlotRects = renderSheet(ctx, getRenderState(), {
    sheetW: displayW,
    sheetH: displayH,
    isExport: false,
  });
  ctx.restore();
}

// ============================================================================
// Interactive Slot Overlay (Pan, Pinch-Zoom, Wheel-Zoom, Drag-Drop, Swap)
// ============================================================================

function getSlotPhysicalInches(slotIndex) {
  const { width, height } = getSheetPixelSize(state.orientation, 300);
  const printRects = computeSlotRects({
    layout: getActiveLayout(),
    orientation: state.orientation,
    sheetW: width,
    sheetH: height,
    marginBasePx: state.margin,
    gapBasePx: state.gap,
  });
  const r = printRects[slotIndex];
  if (!r) return { inW: 0, inH: 0, printRect: null };
  return {
    inW: r.w / 300,
    inH: r.h / 300,
    printRect: r,
  };
}

function rebuildSlotOverlay() {
  els.slotOverlay.innerHTML = '';
  const slots = getActiveSlots();

  // Compute current rects if not yet rendered
  currentSlotRects = computeSlotRects({
    layout: getActiveLayout(),
    orientation: state.orientation,
    sheetW: displayW,
    sheetH: displayH,
    marginBasePx: state.margin,
    gapBasePx: state.gap,
  });

  const scale = Math.min(displayW, displayH) / 1200;
  const cornerRadiusPx = state.radius * scale;

  slots.forEach((slotState, idx) => {
    const rect = currentSlotRects[idx];
    if (!rect) return;

    const cell = document.createElement('div');
    cell.className = 'slot-cell';
    cell.dataset.index = String(idx);
    cell.id = `slot-cell-${idx}`;
    cell.tabIndex = 0;

    const hasPhoto = Boolean(slotState.photoId && state.photosById.has(slotState.photoId));
    const { inW, inH } = getSlotPhysicalInches(idx);
    const dimsText = `${inW.toFixed(1)}″ × ${inH.toFixed(1)}″`;

    cell.style.left = `${rect.x}px`;
    cell.style.top = `${rect.y}px`;
    cell.style.width = `${rect.w}px`;
    cell.style.height = `${rect.h}px`;
    cell.style.borderRadius = `${cornerRadiusPx}px`;

    if (hasPhoto) {
      cell.classList.add('is-filled');
      cell.setAttribute('aria-label', `Photo slot ${idx + 1}, ${dimsText}. Drag to reposition, scroll to zoom.`);
      if (state.selectedSlotIndex === idx) {
        cell.classList.add('is-selected');
      }
      if (state.swapSourceIndex !== null && state.swapSourceIndex !== idx) {
        cell.classList.add('is-swap-target');
      }

      const thirds = document.createElement('div');
      thirds.className = 'thirds-grid';
      cell.appendChild(thirds);

      const badge = document.createElement('span');
      badge.className = 'slot-badge';
      badge.textContent = `#${idx + 1} · ${dimsText}`;
      cell.appendChild(badge);
    } else {
      cell.classList.add('is-empty');
      cell.setAttribute('aria-label', `Empty slot ${idx + 1}, ${dimsText}. Click or drop a photo to add.`);
      cell.innerHTML = `
        <span class="slot-empty-icon" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </span>
        <span class="slot-empty-label">Add Photo ${idx + 1}</span>
        <span class="slot-empty-dims">${dimsText}</span>
      `;
    }

    attachSlotInteractionHandlers(cell, idx);
    els.slotOverlay.appendChild(cell);
  });
}

function syncSlotOverlayGeometry() {
  const cells = els.slotOverlay.querySelectorAll('.slot-cell');
  if (cells.length !== state.photoCount) {
    rebuildSlotOverlay();
    return;
  }

  const scale = Math.min(displayW, displayH) / 1200;
  const cornerRadiusPx = state.radius * scale;

  cells.forEach((cell, idx) => {
    const rect = currentSlotRects[idx];
    if (!rect) return;
    cell.style.left = `${rect.x}px`;
    cell.style.top = `${rect.y}px`;
    cell.style.width = `${rect.w}px`;
    cell.style.height = `${rect.h}px`;
    cell.style.borderRadius = `${cornerRadiusPx}px`;

    const { inW, inH } = getSlotPhysicalInches(idx);
    const dimsText = `${inW.toFixed(1)}″ × ${inH.toFixed(1)}″`;
    const badge = cell.querySelector('.slot-badge');
    if (badge) badge.textContent = `#${idx + 1} · ${dimsText}`;
    const emptyDims = cell.querySelector('.slot-empty-dims');
    if (emptyDims) emptyDims.textContent = dimsText;
  });
}

function attachSlotInteractionHandlers(cell, slotIndex) {
  const activePointers = new Map();
  let dragStart = null;
  let pinchStart = null;

  cell.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Handle active swap mode
    if (state.swapSourceIndex !== null) {
      e.preventDefault();
      if (state.swapSourceIndex !== slotIndex) {
        performSlotSwap(state.swapSourceIndex, slotIndex);
      } else {
        cancelSwapMode();
      }
      return;
    }

    const slotState = state.slotPool[slotIndex];
    const photo = slotState.photoId ? state.photosById.get(slotState.photoId) : null;

    if (!photo) {
      // Empty slot -> open file picker for this slot
      pendingUploadSlotIndex = slotIndex;
      els.fileInputSingle.value = '';
      els.fileInputSingle.click();
      return;
    }

    e.preventDefault();
    selectSlot(slotIndex);

    cell.setPointerCapture(e.pointerId);
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      dragStart = {
        x: e.clientX,
        y: e.clientY,
        panX: slotState.panX,
        panY: slotState.panY,
      };
      pinchStart = null;
      cell.classList.add('is-panning');
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStart = {
        dist: Math.max(10, dist),
        zoom: slotState.zoom,
        panX: slotState.panX,
        panY: slotState.panY,
      };
      dragStart = null;
      cell.classList.add('is-panning');
    }
  });

  cell.addEventListener('pointermove', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const slotState = state.slotPool[slotIndex];
    const photo = slotState.photoId ? state.photosById.get(slotState.photoId) : null;
    const rect = currentSlotRects[slotIndex];
    if (!photo || !rect) return;

    if (activePointers.size === 2 && pinchStart) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = clamp(pinchStart.zoom * (dist / pinchStart.dist), 1, 4);
      const tf = computeImageTransform({
        slotW: rect.w,
        slotH: rect.h,
        imgWidth: photo.width,
        imgHeight: photo.height,
        zoom: nextZoom,
        panX: slotState.panX,
        panY: slotState.panY,
        rotation: slotState.rotation,
        fitMode: slotState.fitMode,
      });
      slotState.zoom = nextZoom;
      slotState.panX = tf.clampedPanX;
      slotState.panY = tf.clampedPanY;
      scheduleRender();
      updateInspectorUI();
      return;
    }

    if (activePointers.size === 1 && dragStart) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      const rawPanX = dragStart.panX + dx / Math.max(1, rect.w);
      const rawPanY = dragStart.panY + dy / Math.max(1, rect.h);

      const tf = computeImageTransform({
        slotW: rect.w,
        slotH: rect.h,
        imgWidth: photo.width,
        imgHeight: photo.height,
        zoom: slotState.zoom,
        panX: rawPanX,
        panY: rawPanY,
        rotation: slotState.rotation,
        fitMode: slotState.fitMode,
      });

      slotState.panX = tf.clampedPanX;
      slotState.panY = tf.clampedPanY;
      scheduleRender();
    }
  });

  const endPointer = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    if (cell.hasPointerCapture(e.pointerId)) {
      cell.releasePointerCapture(e.pointerId);
    }
    if (activePointers.size === 0) {
      dragStart = null;
      pinchStart = null;
      cell.classList.remove('is-panning');
    }
  };

  cell.addEventListener('pointerup', endPointer);
  cell.addEventListener('pointercancel', endPointer);

  // Double-click resets crop to centered 100%
  cell.addEventListener('dblclick', (e) => {
    const slotState = state.slotPool[slotIndex];
    if (!slotState.photoId) return;
    e.preventDefault();
    slotState.zoom = 1;
    slotState.panX = 0;
    slotState.panY = 0;
    scheduleRender();
    updateInspectorUI();
    showToast('Reset photo crop to center');
  });

  // Wheel / trackpad pinch zoom centered on cursor
  cell.addEventListener(
    'wheel',
    (e) => {
      const slotState = state.slotPool[slotIndex];
      const photo = slotState.photoId ? state.photosById.get(slotState.photoId) : null;
      const rect = currentSlotRects[slotIndex];
      if (!photo || !rect) return;

      e.preventDefault();
      selectSlot(slotIndex);

      const cellBounds = cell.getBoundingClientRect();
      const cursorNormX = (e.clientX - cellBounds.left) / Math.max(1, cellBounds.width) - 0.5;
      const cursorNormY = (e.clientY - cellBounds.top) / Math.max(1, cellBounds.height) - 0.5;

      const zoomFactor = Math.exp(-e.deltaY * 0.0022);
      const next = computeZoomAtPoint({
        oldZoom: slotState.zoom,
        newZoom: slotState.zoom * zoomFactor,
        panX: slotState.panX,
        panY: slotState.panY,
        cursorNormX,
        cursorNormY,
        slotW: rect.w,
        slotH: rect.h,
        imgWidth: photo.width,
        imgHeight: photo.height,
        rotation: slotState.rotation,
        fitMode: slotState.fitMode,
      });

      slotState.zoom = next.zoom;
      slotState.panX = next.panX;
      slotState.panY = next.panY;
      scheduleRender();
      updateInspectorUI();
    },
    { passive: false }
  );

  // Per-slot drag-and-drop (from OS files OR from Photo Library tray)
  cell.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
    cell.classList.add('is-drag-over');
  });

  cell.addEventListener('dragleave', () => {
    cell.classList.remove('is-drag-over');
  });

  cell.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    cell.classList.remove('is-drag-over');
    els.globalDropzone.hidden = true;

    const trayPhotoId = e.dataTransfer?.getData('application/x-sheetlab-photo');
    if (trayPhotoId && state.photosById.has(trayPhotoId)) {
      assignPhotoToSlot(slotIndex, trayPhotoId);
      state.selectedSlotIndex = slotIndex;
      rebuildSlotOverlay();
      scheduleRender();
      updateInspectorUI();
      updateTrayUI();
      updateHeaderAndBadges();
      return;
    }

    if (e.dataTransfer?.files?.length) {
      handleUploadedFiles(e.dataTransfer.files, slotIndex);
    }
  });
}

function selectSlot(slotIndex) {
  if (state.selectedSlotIndex === slotIndex) return;
  state.selectedSlotIndex = slotIndex;
  const cells = els.slotOverlay.querySelectorAll('.slot-cell');
  cells.forEach((cell, idx) => {
    cell.classList.toggle('is-selected', idx === slotIndex);
  });
  updateInspectorUI();
}

function startSwapMode(sourceIndex) {
  state.swapSourceIndex = sourceIndex;
  els.swapBannerText.textContent = `Swapping Photo #${sourceIndex + 1} — click any other frame`;
  els.swapBanner.hidden = false;
  rebuildSlotOverlay();
}

function cancelSwapMode() {
  state.swapSourceIndex = null;
  els.swapBanner.hidden = true;
  rebuildSlotOverlay();
}

function performSlotSwap(indexA, indexB) {
  const temp = state.slotPool[indexA];
  state.slotPool[indexA] = state.slotPool[indexB];
  state.slotPool[indexB] = temp;

  // Re-clamp pan inside swapped slot geometries
  reclampAllSlots();
  state.selectedSlotIndex = indexB;
  cancelSwapMode();
  scheduleRender();
  updateInspectorUI();
  updateTrayUI();
  showToast(`Swapped Slot #${indexA + 1} and Slot #${indexB + 1}`);
}

function reclampAllSlots() {
  const rects = computeSlotRects({
    layout: getActiveLayout(),
    orientation: state.orientation,
    sheetW: displayW,
    sheetH: displayH,
    marginBasePx: state.margin,
    gapBasePx: state.gap,
  });

  for (let i = 0; i < state.photoCount; i++) {
    const slotState = state.slotPool[i];
    const photo = slotState.photoId ? state.photosById.get(slotState.photoId) : null;
    const rect = rects[i];
    if (!photo || !rect) continue;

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
    slotState.panX = tf.clampedPanX;
    slotState.panY = tf.clampedPanY;
  }
}

// ============================================================================
// UI Synchronization
// ============================================================================

function renderLayoutPicker() {
  const layouts = LAYOUTS_BY_COUNT[state.photoCount];
  els.layoutPicker.innerHTML = '';

  layouts.forEach((layout) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'layout-card';
    btn.id = `layout-btn-${layout.id}`;
    btn.setAttribute('role', 'radio');
    const isActive = layout.id === state.layoutId;
    btn.setAttribute('aria-checked', String(isActive));
    if (isActive) btn.classList.add('is-active');

    btn.innerHTML = `
      ${createLayoutThumbnailSVG(layout, state.orientation)}
      <span class="layout-card-name">${layout.name}</span>
      <span class="layout-card-sub">${layout.subtitle}</span>
    `;

    btn.addEventListener('click', () => {
      state.layoutId = layout.id;
      renderLayoutPicker();
      reclampAllSlots();
      rebuildSlotOverlay();
      scheduleRender();
      updateInspectorUI();
      updateHeaderAndBadges();
    });

    els.layoutPicker.appendChild(btn);
  });
}

function updateHeaderAndBadges() {
  const { width, height } = getSheetPixelSize(state.orientation, state.dpi);
  const phys = state.orientation === 'portrait' ? '4.0″ × 6.0″' : '6.0″ × 4.0″';
  els.specReadout.textContent = `${phys} · ${width} × ${height} px · ${state.dpi} DPI`;

  const filled = getActiveSlots().filter((s) => Boolean(s.photoId)).length;
  els.filledBadge.textContent = `${filled} / ${state.photoCount} filled`;
  els.activeLayoutName.textContent = getActiveLayout().name;

  // Rulers
  if (state.orientation === 'portrait') {
    els.rulerWidthLabel.textContent = '4.0 in';
    els.rulerTopEnd.textContent = '4″';
    els.rulerHeightLabel.textContent = '6.0 in';
    els.rulerLeftEnd.textContent = '6″';
  } else {
    els.rulerWidthLabel.textContent = '6.0 in';
    els.rulerTopEnd.textContent = '6″';
    els.rulerHeightLabel.textContent = '4.0 in';
    els.rulerLeftEnd.textContent = '4″';
  }

  // DPI option labels reflect current orientation
  const size300 = getSheetPixelSize(state.orientation, 300);
  const size600 = getSheetPixelSize(state.orientation, 600);
  els.selectDpi.options[0].textContent = `300 DPI · Lab Standard (${size300.width}×${size300.height})`;
  els.selectDpi.options[1].textContent = `600 DPI · Ultra Fine (${size600.width}×${size600.height})`;

  // Stage tip
  els.stageTip.textContent =
    filled === 0
      ? 'Drop photos anywhere or click a frame · Try “Demo Set” to test instantly'
      : 'Drag inside any photo to frame your crop · Scroll to zoom · Arrow keys nudge finely';
}

function updateInspectorUI() {
  const idx = state.selectedSlotIndex;
  if (idx === null || idx >= state.photoCount) {
    els.inspectorEmpty.hidden = false;
    els.inspectorActive.hidden = true;
    return;
  }

  const slotState = state.slotPool[idx];
  const photo = slotState.photoId ? state.photosById.get(slotState.photoId) : null;
  if (!photo) {
    els.inspectorEmpty.hidden = false;
    els.inspectorActive.hidden = true;
    return;
  }

  els.inspectorEmpty.hidden = true;
  els.inspectorActive.hidden = false;

  const { inW, inH, printRect } = getSlotPhysicalInches(idx);
  els.inspSlotLabel.textContent = `Slot #${idx + 1}`;
  els.inspSlotDims.textContent = `${inW.toFixed(1)}″ × ${inH.toFixed(1)}″`;

  // Zoom
  els.sliderZoom.value = String(slotState.zoom);
  els.valZoom.textContent = `${Math.round(slotState.zoom * 100)}%`;

  // Fit mode button
  const isContain = slotState.fitMode === 'contain';
  els.fitModeLabel.textContent = isContain ? 'Fit All' : 'Fill';
  els.btnFitMode.classList.toggle('is-active', isContain);

  // Flip indicator
  els.btnFlip.classList.toggle('is-active', slotState.flipH);

  // Effective print DPI badge
  if (printRect) {
    const effDpi = computeEffectivePrintDPI({
      slotRectAtPrintDPI: printRect,
      imgWidth: photo.width,
      imgHeight: photo.height,
      zoom: slotState.zoom,
      rotation: slotState.rotation,
      fitMode: slotState.fitMode,
      printDPI: 300,
    });
    els.inspDpiPill.classList.remove('is-warn', 'is-low');
    if (effDpi >= 240) {
      els.inspDpiPill.textContent = `${Math.min(effDpi, 600)}+ DPI Sharp`;
    } else if (effDpi >= 150) {
      els.inspDpiPill.classList.add('is-warn');
      els.inspDpiPill.textContent = `${effDpi} DPI Good`;
    } else {
      els.inspDpiPill.classList.add('is-low');
      els.inspDpiPill.textContent = `${effDpi} DPI Low`;
    }
  }
}

function updateTrayUI() {
  // Remove previous thumbnails (keep the upload tile first)
  els.trayStrip.querySelectorAll('.tray-thumb').forEach((n) => n.remove());

  // Map photoId -> first slot index where it appears
  const usageMap = new Map();
  getActiveSlots().forEach((s, idx) => {
    if (s.photoId && !usageMap.has(s.photoId)) {
      usageMap.set(s.photoId, idx + 1);
    }
  });

  state.photos.forEach((photo) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tray-thumb';
    btn.draggable = true;
    btn.title = `${photo.name} (${photo.width}×${photo.height}) — Click or drag onto a slot`;

    const img = document.createElement('img');
    img.src = photo.url;
    img.alt = photo.name;
    btn.appendChild(img);

    const usedSlotNum = usageMap.get(photo.id);
    if (usedSlotNum) {
      const badge = document.createElement('span');
      badge.className = 'tray-thumb-used';
      badge.textContent = String(usedSlotNum);
      btn.appendChild(badge);
    }

    btn.addEventListener('dragstart', (e) => {
      e.dataTransfer?.setData('application/x-sheetlab-photo', photo.id);
    });

    btn.addEventListener('click', () => {
      // Place into selected slot if chosen, otherwise first empty slot, otherwise slot 0
      let targetIdx = state.selectedSlotIndex;
      if (targetIdx === null || targetIdx >= state.photoCount) {
        const emptyIdx = getActiveSlots().findIndex((s) => !s.photoId);
        targetIdx = emptyIdx !== -1 ? emptyIdx : 0;
      }
      assignPhotoToSlot(targetIdx, photo.id);
      state.selectedSlotIndex = targetIdx;
      rebuildSlotOverlay();
      scheduleRender();
      updateInspectorUI();
      updateTrayUI();
      updateHeaderAndBadges();
    });

    els.trayStrip.appendChild(btn);
  });
}

// ============================================================================
// Download & Direct Print
// ============================================================================

async function handleDownload() {
  const filled = getActiveSlots().filter((s) => Boolean(s.photoId)).length;
  if (filled === 0) {
    showToast('Add at least one photo before downloading your 4×6 sheet.');
    return;
  }

  els.btnDownload.disabled = true;
  try {
    const { blob, width, height } = await exportSheetToBlob(getRenderState(), {
      dpi: state.dpi,
      mimeType: state.format,
      quality: 0.95,
    });
    const ext = state.format === 'image/png' ? 'png' : 'jpg';
    const orientTag = state.orientation === 'portrait' ? '4x6' : '6x4';
    const filename = `sheetlab-${orientTag}-${state.photoCount}photos-${state.dpi}dpi.${ext}`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    showToast(`Downloaded ${filename} (${width}×${height} px)`);
  } catch (err) {
    console.error(err);
    showToast('Export failed. Please try again.');
  } finally {
    els.btnDownload.disabled = false;
  }
}

async function handlePrint() {
  const filled = getActiveSlots().filter((s) => Boolean(s.photoId)).length;
  if (filled === 0) {
    showToast('Add at least one photo before printing.');
    return;
  }

  try {
    const { blob } = await exportSheetToBlob(getRenderState(), {
      dpi: 300,
      mimeType: 'image/jpeg',
      quality: 0.95,
    });
    const url = URL.createObjectURL(blob);

    // Inject matching @page physical size (6in 4in vs 4in 6in)
    let pageStyle = document.getElementById('dynamic-print-page-style');
    if (!pageStyle) {
      pageStyle = document.createElement('style');
      pageStyle.id = 'dynamic-print-page-style';
      document.head.appendChild(pageStyle);
    }
    pageStyle.textContent =
      state.orientation === 'portrait'
        ? '@page { size: 4in 6in; margin: 0; }'
        : '@page { size: 6in 4in; margin: 0; }';

    let printImg = document.getElementById('print-only-sheet');
    if (!printImg) {
      printImg = document.createElement('img');
      printImg.id = 'print-only-sheet';
      printImg.className = 'print-only-sheet';
      document.body.appendChild(printImg);
    }

    printImg.onload = () => {
      window.print();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    };
    printImg.src = url;
  } catch (err) {
    console.error(err);
    showToast('Could not prepare print sheet.');
  }
}

// ============================================================================
// Event Wiring
// ============================================================================

function bindEvents() {
  // Photo count selector (2, 3, 4, 5, 6)
  els.countPicker.addEventListener('click', (e) => {
    const btn = e.target.closest('.count-btn');
    if (!btn) return;
    const count = Number(btn.dataset.count);
    if (count === state.photoCount) return;

    state.photoCount = count;
    state.layoutId = LAYOUTS_BY_COUNT[count][0].id;
    if (state.selectedSlotIndex !== null && state.selectedSlotIndex >= count) {
      state.selectedSlotIndex = count - 1;
    }
    cancelSwapMode();

    els.countPicker.querySelectorAll('.count-btn').forEach((b) => {
      const active = Number(b.dataset.count) === count;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-checked', String(active));
    });

    renderLayoutPicker();
    reclampAllSlots();
    rebuildSlotOverlay();
    scheduleRender();
    updateInspectorUI();
    updateTrayUI();
    updateHeaderAndBadges();
  });

  // Orientation toggle
  const setOrientation = (orient) => {
    if (state.orientation === orient) return;
    state.orientation = orient;
    els.orientLandscape.classList.toggle('is-active', orient === 'landscape');
    els.orientLandscape.setAttribute('aria-checked', String(orient === 'landscape'));
    els.orientPortrait.classList.toggle('is-active', orient === 'portrait');
    els.orientPortrait.setAttribute('aria-checked', String(orient === 'portrait'));

    renderLayoutPicker();
    updateStageDimensions();
    reclampAllSlots();
    rebuildSlotOverlay();
    scheduleRender();
    updateInspectorUI();
    updateHeaderAndBadges();
  };

  els.orientLandscape.addEventListener('click', () => setOrientation('landscape'));
  els.orientPortrait.addEventListener('click', () => setOrientation('portrait'));

  // Sliders (Margin, Gap, Radius)
  els.sliderMargin.addEventListener('input', () => {
    state.margin = Number(els.sliderMargin.value);
    els.valMargin.textContent = formatInches(state.margin);
    reclampAllSlots();
    scheduleRender();
    syncSlotOverlayGeometry();
    updateInspectorUI();
  });

  els.sliderGap.addEventListener('input', () => {
    state.gap = Number(els.sliderGap.value);
    els.valGap.textContent = formatInches(state.gap);
    reclampAllSlots();
    scheduleRender();
    syncSlotOverlayGeometry();
    updateInspectorUI();
  });

  els.sliderRadius.addEventListener('input', () => {
    state.radius = Number(els.sliderRadius.value);
    els.valRadius.textContent = `${state.radius} px`;
    scheduleRender();
    syncSlotOverlayGeometry();
  });

  els.btnBorderless.addEventListener('click', () => {
    state.margin = 0;
    state.gap = 0;
    state.radius = 0;
    els.sliderMargin.value = '0';
    els.sliderGap.value = '0';
    els.sliderRadius.value = '0';
    els.valMargin.textContent = formatInches(0);
    els.valGap.textContent = formatInches(0);
    els.valRadius.textContent = '0 px';
    reclampAllSlots();
    scheduleRender();
    syncSlotOverlayGeometry();
    updateInspectorUI();
    showToast('Switched to edge-to-edge borderless layout');
  });

  // Background color swatches
  els.bgSwatches.addEventListener('click', (e) => {
    const swatch = e.target.closest('.swatch[data-color]');
    if (!swatch) return;
    state.bgColor = swatch.dataset.color;
    els.inputBgColor.value = state.bgColor;
    els.bgSwatches.querySelectorAll('.swatch').forEach((s) => s.classList.remove('is-active'));
    swatch.classList.add('is-active');
    scheduleRender();
  });

  els.inputBgColor.addEventListener('input', () => {
    state.bgColor = els.inputBgColor.value;
    els.bgSwatches.querySelectorAll('.swatch').forEach((s) => s.classList.remove('is-active'));
    els.inputBgColor.closest('.swatch').classList.add('is-active');
    scheduleRender();
  });

  // Cut Guides toggle
  els.toggleCutGuides.addEventListener('change', () => {
    state.cutGuides = els.toggleCutGuides.checked;
    scheduleRender();
  });

  // Export settings
  els.selectDpi.addEventListener('change', () => {
    state.dpi = Number(els.selectDpi.value);
    updateHeaderAndBadges();
  });

  els.selectFormat.addEventListener('change', () => {
    state.format = els.selectFormat.value;
  });

  // Topbar actions
  els.btnAddPhotos.addEventListener('click', () => {
    els.fileInputMulti.value = '';
    els.fileInputMulti.click();
  });

  els.trayUploadTile.addEventListener('click', () => {
    els.fileInputMulti.value = '';
    els.fileInputMulti.click();
  });

  els.fileInputMulti.addEventListener('change', (e) => {
    if (e.target.files?.length) {
      handleUploadedFiles(e.target.files, null);
    }
  });

  els.fileInputSingle.addEventListener('change', (e) => {
    if (e.target.files?.length) {
      handleUploadedFiles(e.target.files, pendingUploadSlotIndex);
    }
    pendingUploadSlotIndex = null;
  });

  els.btnLoadDemo.addEventListener('click', loadDemoPhotos);

  els.btnClearAll.addEventListener('click', () => {
    for (let i = 0; i < 6; i++) {
      state.slotPool[i] = createEmptySlot();
    }
    state.selectedSlotIndex = null;
    cancelSwapMode();
    rebuildSlotOverlay();
    scheduleRender();
    updateInspectorUI();
    updateTrayUI();
    updateHeaderAndBadges();
    showToast('Cleared all frames on sheet');
  });

  els.btnDownload.addEventListener('click', handleDownload);
  els.btnPrint.addEventListener('click', handlePrint);
  els.btnCancelSwap.addEventListener('click', cancelSwapMode);

  // Crop Inspector controls
  const applyZoom = (nextZoom) => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    const slotState = state.slotPool[idx];
    const photo = slotState.photoId ? state.photosById.get(slotState.photoId) : null;
    const rect = currentSlotRects[idx];
    if (!photo || !rect) return;

    const res = computeZoomAtPoint({
      oldZoom: slotState.zoom,
      newZoom: nextZoom,
      panX: slotState.panX,
      panY: slotState.panY,
      cursorNormX: 0,
      cursorNormY: 0,
      slotW: rect.w,
      slotH: rect.h,
      imgWidth: photo.width,
      imgHeight: photo.height,
      rotation: slotState.rotation,
      fitMode: slotState.fitMode,
    });
    slotState.zoom = res.zoom;
    slotState.panX = res.panX;
    slotState.panY = res.panY;
    scheduleRender();
    updateInspectorUI();
  };

  els.sliderZoom.addEventListener('input', () => applyZoom(Number(els.sliderZoom.value)));
  els.btnZoomOut.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    applyZoom(state.slotPool[idx].zoom - 0.15);
  });
  els.btnZoomIn.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    applyZoom(state.slotPool[idx].zoom + 0.15);
  });

  els.btnFitMode.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    const slotState = state.slotPool[idx];
    slotState.fitMode = slotState.fitMode === 'cover' ? 'contain' : 'cover';
    slotState.zoom = 1;
    slotState.panX = 0;
    slotState.panY = 0;
    scheduleRender();
    updateInspectorUI();
  });

  els.btnRotate.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    const slotState = state.slotPool[idx];
    slotState.rotation = (slotState.rotation + 90) % 360;
    reclampAllSlots();
    scheduleRender();
    updateInspectorUI();
  });

  els.btnFlip.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    const slotState = state.slotPool[idx];
    slotState.flipH = !slotState.flipH;
    scheduleRender();
    updateInspectorUI();
  });

  els.btnResetCrop.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    const slotState = state.slotPool[idx];
    slotState.zoom = 1;
    slotState.panX = 0;
    slotState.panY = 0;
    slotState.rotation = 0;
    slotState.flipH = false;
    slotState.fitMode = 'cover';
    scheduleRender();
    updateInspectorUI();
  });

  els.btnSwapSlot.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    startSwapMode(idx);
  });

  els.btnReplaceSlot.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    pendingUploadSlotIndex = idx;
    els.fileInputSingle.value = '';
    els.fileInputSingle.click();
  });

  els.btnRemoveSlot.addEventListener('click', () => {
    const idx = state.selectedSlotIndex;
    if (idx === null) return;
    state.slotPool[idx] = createEmptySlot();
    state.selectedSlotIndex = null;
    rebuildSlotOverlay();
    scheduleRender();
    updateInspectorUI();
    updateTrayUI();
    updateHeaderAndBadges();
  });

  // Click backdrop to deselect
  els.stageViewport.addEventListener('pointerdown', (e) => {
    if (e.target === els.stageViewport) {
      if (state.swapSourceIndex !== null) {
        cancelSwapMode();
      } else {
        selectSlot(null);
      }
    }
  });

  // Keyboard precision nudging & shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;

    if (e.key === 'Escape' && state.swapSourceIndex !== null) {
      cancelSwapMode();
      return;
    }

    const idx = state.selectedSlotIndex;
    if (idx === null || idx >= state.photoCount) return;
    const slotState = state.slotPool[idx];
    const photo = slotState.photoId ? state.photosById.get(slotState.photoId) : null;
    const rect = currentSlotRects[idx];
    if (!photo || !rect) return;

    const step = e.shiftKey ? 0.05 : 0.012;
    let handled = true;

    if (e.key === 'ArrowLeft') slotState.panX -= step;
    else if (e.key === 'ArrowRight') slotState.panX += step;
    else if (e.key === 'ArrowUp') slotState.panY -= step;
    else if (e.key === 'ArrowDown') slotState.panY += step;
    else if (e.key === '+' || e.key === '=') {
      applyZoom(slotState.zoom + 0.12);
      return;
    } else if (e.key === '-' || e.key === '_') {
      applyZoom(slotState.zoom - 0.12);
      return;
    } else if (e.key.toLowerCase() === 'r') {
      slotState.rotation = (slotState.rotation + 90) % 360;
    } else if (e.key === '0') {
      slotState.zoom = 1;
      slotState.panX = 0;
      slotState.panY = 0;
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      els.btnRemoveSlot.click();
      return;
    } else {
      handled = false;
    }

    if (handled) {
      e.preventDefault();
      reclampAllSlots();
      scheduleRender();
      updateInspectorUI();
    }
  });

  // Global drag-and-drop file upload
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragDepth++;
    els.globalDropzone.hidden = false;
  });

  window.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
  });

  window.addEventListener('dragleave', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) {
      els.globalDropzone.hidden = true;
    }
  });

  window.addEventListener('drop', (e) => {
    if (!e.dataTransfer?.files?.length) return;
    e.preventDefault();
    dragDepth = 0;
    els.globalDropzone.hidden = true;
    handleUploadedFiles(e.dataTransfer.files, null);
  });

  // Responsive canvas sizing via ResizeObserver
  const ro = new ResizeObserver(() => {
    updateStageDimensions();
  });
  ro.observe(els.stageViewport);
}

// ============================================================================
// Bootstrap
// ============================================================================

function init() {
  els.valMargin.textContent = formatInches(state.margin);
  els.valGap.textContent = formatInches(state.gap);
  els.valRadius.textContent = `${state.radius} px`;

  renderLayoutPicker();
  bindEvents();
  updateStageDimensions();
  rebuildSlotOverlay();
  updateHeaderAndBadges();
  updateInspectorUI();
}

init();
