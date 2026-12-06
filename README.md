# KnitForge CAD

Self-hosted jumper pattern studio. Draft a sweater, grade it across sizes, chart stitches and colourwork, and export a multi-page PDF. Production runs on Apache and PHP 8.2+ with SQLite. No Node.js build is required.

## Install

```bash
php install.php
```

Or open `install.php` in a browser. That creates `data/knitforge.sqlite`.

Point Apache's document root at this directory (PHP module or PHP-FPM). For a local check:

```bash
php -S 127.0.0.1:8080
```

Then open the printed URL.

## Studio

- New jumper walks through construction, direction, seamless or seamed, pullover or cardigan, gauge, yarn, and sizes.
- Constructions: raglan, circular yoke, set-in sleeve, drop shoulder, modified drop, saddle shoulder, and hybrid / contiguous.
- The constraint solver recalculates mating panels when a measurement changes. Raglan edges share a row count. Set-in sleeve caps are matched to the armscye length. Drop shoulders shorten the knitted sleeve by the body overhang.
- Size tabs grade XS–5XL. Ease presets run from negative ease to oversized.
- The drafting board pans and zooms. Schematic, stitch-symbol, and knitted-loop views share the same panels. The ease overlay compares body and garment at the bust, waist, upper arm, wrist, and neck.
- Stitch editor: paint, marquee, flood fill, horizontal and vertical mirror, tile brush, and row or column insert and delete. Shortcuts follow the palette (K, P, O, Shift+O, I, D, T, C).
- Colourwork designer: stranded or intarsia, palette suggestions, and floats longer than five stitches.
- Written instructions update with the chart, including repeats and wrong-side flips for flat knitting.
- Export Pattern (PDF) uses the bundled FPDF library in `lib/fpdf/`.

Measurements are stored in centimetres. The `in` control only changes how they are displayed.

## Checks

```bash
node bin/selfcheck.mjs
php bin/selfcheck.php
```

`node` is only used for the math self-check. The running studio does not need it.
