# SheetLab 4×6 — Printable Photo Combiner & Crop Studio

A fast, browser-based studio web app for combining **2, 3, 4, 5, or 6 photos** onto a standard **4×6 inch** printable photo sheet at exact **300 DPI** (`1800 × 1200 px`) or **600 DPI** (`3600 × 2400 px`) print lab resolution.

Everything runs locally in your browser — your photos are never uploaded to a server.

## Features

- **2, 3, 4, 5, or 6 Photo Layouts**: 19 curated print arrangements (including classic 2×2 wallet prints, 3×2 six-square prints, side-by-side 3×4″ pairs, gallery 2+3, and editorial hero layouts).
- **Free Pan, Zoom & Crop**:
  - Drag directly inside any frame to position your crop (with a rule-of-thirds overlay while dragging).
  - Scroll wheel (centered on cursor), two-finger touch pinch, or zoom slider (`100%`–`400%`).
  - Arrow-key fine nudging (`Shift + Arrow` for larger steps), rotate 90°, flip horizontally, Fill vs. Fit All mode, and instant slot swapping.
- **Exact 4×6 Print Controls**:
  - Landscape (`6″ × 4″`) and Portrait (`4″ × 6″`) orientation toggle with physical inch rulers.
  - Outer margin, inner photo spacing, corner roundness, borderless preset, and paper tone swatches.
  - Optional **Trim / Cut Guides** (hairline crop marks for scissors or paper trimmers).
  - Live **effective print DPI indicator** per photo slot.
- **Print-Ready Export**:
  - Download high-resolution **JPEG (95%)** for photo kiosks (CVS, Walgreens, Walmart, Shutterfly) or lossless **PNG** at **300 DPI** or **600 DPI**.
  - Direct browser **Print** sized cleanly via `@page` to `6in × 4in` / `4in × 6in`.

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

## Project Structure

- [`index.html`](index.html) — Semantic studio shell
- [`src/style.css`](src/style.css) — Warm analog print studio design system & responsive styles
- [`src/layouts.js`](src/layouts.js) — Grid-track layout templates for 2–6 photos & SVG thumbnail generator
- [`src/geometry.js`](src/geometry.js) — Shared coordinate geometry for WYSIWYG preview ↔ high-DPI export
- [`src/renderer.js`](src/renderer.js) — Unified Canvas 2D renderer, trim guides, and JPEG/PNG Blob exporter
- [`src/main.js`](src/main.js) — Interactive pan/zoom/pinch/swap/drag-drop controller
- [`public/samples/`](public/samples/) — Bundled studio demo photographs
