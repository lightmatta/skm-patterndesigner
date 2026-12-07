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
- In the round, the garment is one yoke piece plus two sleeves. The yoke is a full circle with the neck cut out, and the body continues from that circle. Each sleeve is the round laid flat, and the join is marked on both edges.
- Size tabs grade from 0–3 months through 14 years, then XS–5XL. Ease presets run from negative ease to oversized. Measurement limits cover that whole range.
- 3D preview uses an Anny body for the active size, from infant to adult and for a female, male, or unisex shape. The jumper panels are placed around that body and projected onto it so the side seams meet and the fabric follows the body, with the pattern ease. Edit fit adds handles on the seams: drag one to slide the cloth over the figure, lift a point or a whole seam off the body, snap two seams or two handles from different panels together, then Relax to seat the cloth so it floats at the ease distance without cutting the body. Relax also checks an even surface grid on the panels and locks those points once they sit at the ease distance and stay evenly spaced. The grid density is a slider in edit fit. In that mode the view origin is the middle of the garment. The middle mouse orbits that centre, Ctrl and the middle mouse pan so up, down, left, and right follow the drag, and Ctrl and the left mouse orbit the garment at the height of the cursor. Shift and the middle mouse pan with left and right reversed. The Orbit panel can reverse pan and orbit on each axis, and it can hide the vertices on the far side of the view. Those choices are saved as the browser default. Relax drops the surface points and draws them inward at their own height until the cloth sits at the ease distance around the figure. Left and right arrows step to the next point on the seam; up and down arrows step through each seam. A point’s immediate neighbours draw in light blue. Drag the top edge of the preview to resize it. With the panels half transparent, seam points and edges stay visible and can be moved from the far side of the cloth. Drag a box to select points; the arrows sit at their centre. A selected seam turns green. Ctrl+X makes the panels half transparent, and Ctrl+W lays a wireframe over the view. The blue arrow moves the opposite way along its axis. Reset returns that size to the original drape and camera. Bake fit keeps that shape for the preview, and Edit fit opens the same handles again later. Drag orbits the camera around the garment centre (drag up looks from below), scroll zooms, and the middle mouse button pans. Close in, a knit stitch uses the V from the stockinette swatch. Adding a size copies stitch, colour, and cable repeats from the size you were editing.
- Stitch, colourwork, and cable editors share a repeat library. Gansey stitch patterns, Norwegian colourwork, and Aran cables are already in the library. A motif is painted once, then placed on the garment. A placement can repeat all over, only left to right, or only top to bottom, and several placements can sit on the same panel.
- The cable designer draws a cross (2, 3, 4, 6, or 8 stitches, front or back), a rope that repeats that cross down a column, a knit or purl ground, and a travelling twist. Flip lean swaps front and back on the selection.
- Undo keeps 20 steps, including the 3D view. Ctrl+Z undoes and Ctrl+Shift+Z redoes.
- The studio opens in the light theme: a white ground, grey pieces, and a highlight colour from the project settings.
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
