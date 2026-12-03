/**
 * Curated 4×6 print layout definitions for 2, 3, 4, 5, and 6 photos.
 *
 * Each layout uses exact grid-track weights (`cols`, `rows`) and integer
 * grid-span cells (`c`, `r`, `cs`, `rs`) in landscape (6" × 4") orientation.
 * When switched to portrait (4" × 6"), `getOrientedLayout` transposes tracks
 * and cells so physical photo proportions stay balanced automatically.
 */

export const LAYOUTS_BY_COUNT = {
  2: [
    {
      id: '2-split',
      name: 'Side by Side',
      subtitle: 'Two 3×4″ prints',
      cols: [1, 1],
      rows: [1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 0, cs: 1, rs: 1 },
      ],
    },
    {
      id: '2-stack',
      name: 'Stacked Pair',
      subtitle: 'Two wide bands',
      cols: [1],
      rows: [1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 0, r: 1, cs: 1, rs: 1 },
      ],
    },
    {
      id: '2-feature',
      name: 'Feature 65/35',
      subtitle: 'Hero + accent',
      cols: [13, 7],
      rows: [1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 0, cs: 1, rs: 1 },
      ],
    },
  ],

  3: [
    {
      id: '3-hero-left',
      name: 'Hero + Pair',
      subtitle: 'Left hero, 2 right',
      cols: [11, 9],
      rows: [1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 2 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
      ],
    },
    {
      id: '3-cols',
      name: '3 Columns',
      subtitle: 'Three 2×4″ strips',
      cols: [1, 1, 1],
      rows: [1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 2, r: 0, cs: 1, rs: 1 },
      ],
    },
    {
      id: '3-hero-top',
      name: 'Wide Top + 2',
      subtitle: 'Panorama + duo',
      cols: [1, 1],
      rows: [11, 9],
      cells: [
        { c: 0, r: 0, cs: 2, rs: 1 },
        { c: 0, r: 1, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
      ],
    },
    {
      id: '3-rows',
      name: '3 Film Strips',
      subtitle: 'Horizontal stack',
      cols: [1],
      rows: [1, 1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 0, r: 1, cs: 1, rs: 1 },
        { c: 0, r: 2, cs: 1, rs: 1 },
      ],
    },
  ],

  4: [
    {
      id: '4-grid',
      name: 'Classic 2×2',
      subtitle: 'Four 3×2″ wallet prints',
      cols: [1, 1],
      rows: [1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 0, r: 1, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
      ],
    },
    {
      id: '4-hero-left',
      name: 'Feature + 3',
      subtitle: 'Hero left, 3 side',
      cols: [3, 2],
      rows: [1, 1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 3 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
        { c: 1, r: 2, cs: 1, rs: 1 },
      ],
    },
    {
      id: '4-hero-top',
      name: 'Banner + 3',
      subtitle: 'Wide top, 3 base',
      cols: [1, 1, 1],
      rows: [11, 9],
      cells: [
        { c: 0, r: 0, cs: 3, rs: 1 },
        { c: 0, r: 1, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
        { c: 2, r: 1, cs: 1, rs: 1 },
      ],
    },
    {
      id: '4-strips',
      name: '4 Booth Strip',
      subtitle: 'Four vertical tiles',
      cols: [1, 1, 1, 1],
      rows: [1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 2, r: 0, cs: 1, rs: 1 },
        { c: 3, r: 0, cs: 1, rs: 1 },
      ],
    },
  ],

  5: [
    {
      id: '5-2-3',
      name: 'Gallery 2 + 3',
      subtitle: '2 top, 3 bottom',
      cols: [1, 1, 1, 1, 1, 1],
      rows: [11, 9],
      cells: [
        { c: 0, r: 0, cs: 3, rs: 1 },
        { c: 3, r: 0, cs: 3, rs: 1 },
        { c: 0, r: 1, cs: 2, rs: 1 },
        { c: 2, r: 1, cs: 2, rs: 1 },
        { c: 4, r: 1, cs: 2, rs: 1 },
      ],
    },
    {
      id: '5-center',
      name: 'Center Focus',
      subtitle: 'Hero center + 4',
      cols: [5, 8, 5],
      rows: [1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 0, r: 1, cs: 1, rs: 1 },
        { c: 1, r: 0, cs: 1, rs: 2 },
        { c: 2, r: 0, cs: 1, rs: 1 },
        { c: 2, r: 1, cs: 1, rs: 1 },
      ],
    },
    {
      id: '5-hero-quad',
      name: 'Hero + Quad',
      subtitle: 'Left feature + 2×2',
      cols: [9, 6, 6],
      rows: [1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 2 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 2, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
        { c: 2, r: 1, cs: 1, rs: 1 },
      ],
    },
    {
      id: '5-3-2',
      name: 'Gallery 3 + 2',
      subtitle: '3 top, 2 bottom',
      cols: [1, 1, 1, 1, 1, 1],
      rows: [9, 11],
      cells: [
        { c: 0, r: 0, cs: 2, rs: 1 },
        { c: 2, r: 0, cs: 2, rs: 1 },
        { c: 4, r: 0, cs: 2, rs: 1 },
        { c: 0, r: 1, cs: 3, rs: 1 },
        { c: 3, r: 1, cs: 3, rs: 1 },
      ],
    },
  ],

  6: [
    {
      id: '6-3x2',
      name: 'Classic 3×2',
      subtitle: 'Six 2×2″ square prints',
      cols: [1, 1, 1],
      rows: [1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 2, r: 0, cs: 1, rs: 1 },
        { c: 0, r: 1, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
        { c: 2, r: 1, cs: 1, rs: 1 },
      ],
    },
    {
      id: '6-2x3',
      name: 'Grid 2×3',
      subtitle: 'Two columns × three',
      cols: [1, 1],
      rows: [1, 1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 0, r: 1, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
        { c: 0, r: 2, cs: 1, rs: 1 },
        { c: 1, r: 2, cs: 1, rs: 1 },
      ],
    },
    {
      id: '6-mosaic',
      name: 'Mosaic 1 + 5',
      subtitle: 'Large hero + 5 tiles',
      cols: [1, 1, 1],
      rows: [1, 1, 1],
      cells: [
        { c: 0, r: 0, cs: 2, rs: 2 },
        { c: 2, r: 0, cs: 1, rs: 1 },
        { c: 2, r: 1, cs: 1, rs: 1 },
        { c: 0, r: 2, cs: 1, rs: 1 },
        { c: 1, r: 2, cs: 1, rs: 1 },
        { c: 2, r: 2, cs: 1, rs: 1 },
      ],
    },
    {
      id: '6-twin-hero',
      name: 'Bookends',
      subtitle: '2 tall + 4 center',
      cols: [1, 1, 1, 1],
      rows: [1, 1],
      cells: [
        { c: 0, r: 0, cs: 1, rs: 2 },
        { c: 1, r: 0, cs: 1, rs: 1 },
        { c: 1, r: 1, cs: 1, rs: 1 },
        { c: 2, r: 0, cs: 1, rs: 1 },
        { c: 2, r: 1, cs: 1, rs: 1 },
        { c: 3, r: 0, cs: 1, rs: 2 },
      ],
    },
  ],
};

/**
 * Returns the layout adjusted for orientation (`landscape` = 6×4", `portrait` = 4×6").
 * Transposing cols/rows in portrait preserves each cell's natural proportions.
 */
export function getOrientedLayout(layout, orientation) {
  if (orientation !== 'portrait') {
    return layout;
  }
  return {
    ...layout,
    cols: layout.rows,
    rows: layout.cols,
    cells: layout.cells.map((cell) => ({
      c: cell.r,
      r: cell.c,
      cs: cell.rs,
      rs: cell.cs,
    })),
  };
}

/**
 * Generates an inline SVG preview thumbnail for a layout button.
 */
export function createLayoutThumbnailSVG(layout, orientation) {
  const oriented = getOrientedLayout(layout, orientation);
  const vw = orientation === 'portrait' ? 32 : 48;
  const vh = orientation === 'portrait' ? 48 : 32;
  const pad = 3;
  const gap = 2.2;
  const innerW = vw - pad * 2;
  const innerH = vh - pad * 2;

  const colSum = oriented.cols.reduce((a, b) => a + b, 0);
  const rowSum = oriented.rows.reduce((a, b) => a + b, 0);
  const availW = innerW - (oriented.cols.length - 1) * gap;
  const availH = innerH - (oriented.rows.length - 1) * gap;

  const colX = [];
  const colW = [];
  let cx = pad;
  for (let i = 0; i < oriented.cols.length; i++) {
    const w = availW * (oriented.cols[i] / colSum);
    colX.push(cx);
    colW.push(w);
    cx += w + gap;
  }

  const rowY = [];
  const rowH = [];
  let ry = pad;
  for (let j = 0; j < oriented.rows.length; j++) {
    const h = availH * (oriented.rows[j] / rowSum);
    rowY.push(ry);
    rowH.push(h);
    ry += h + gap;
  }

  const rects = oriented.cells
    .map((cell) => {
      const x = colX[cell.c];
      const y = rowY[cell.r];
      let w = (cell.cs - 1) * gap;
      for (let i = 0; i < cell.cs; i++) w += colW[cell.c + i];
      let h = (cell.rs - 1) * gap;
      for (let j = 0; j < cell.rs; j++) h += rowH[cell.r + j];
      return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="1.4" />`;
    })
    .join('');

  return `<svg viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}" aria-hidden="true">${rects}</svg>`;
}
