import { chartKey } from "./engine.js";
import { analyzeFloats, effectiveMask, suggestPalettes, symbolAt } from "./compiler.js";
import { CABLE_FLIP, STITCHES, STITCH_GROUPS, SHORTCUTS, cableCode } from "./stitches.js";
import { ensureClassicLibrary } from "./motifs.js";
import { drawEditor } from "./sim.js";

export function mountEditor(stage, rail, api) {
  const abort = new AbortController();
  const listen = { signal: abort.signal };
  stage.innerHTML = `<div class="editor"><canvas class="grid-canvas"></canvas></div>`;
  const canvas = stage.querySelector("canvas");
  const view = { panX: 16, panY: 16, zoom: 1, cell: 18 };
  const selection = new Set();
  let painting = false;
  let marquee = null;
  let tile = null;
  let symmetry = "none";
  let cable = { width: 4, front: true, ground: "k", every: 4, travel: "left" };
  let motifId = null;
  let placeAxis = "both";
  let placeScaleX = 1;
  let placeScaleY = 1;

  function state() {
    return api.get();
  }

  function chart() {
    const { doc, solved, panelKey } = state();
    const key = chartKey(solved.sizeCode, panelKey);
    doc.charts[key] = doc.charts[key] || { stitches: {}, colours: {} };
    return doc.charts[key];
  }

  function mask() {
    const { doc, solved, panelKey } = state();
    return effectiveMask(doc, solved.panels[panelKey], solved.sizeCode);
  }

  function paintCell(row, col, value, kind) {
    const { doc, solved, panelKey } = state();
    const grid = mask();
    const spans = grid[row] || [];
    const inside = spans.some(([a, b]) => col >= a && col <= b);
    if (!inside && value !== "ns" && kind === "stitches") {
      // Reveal a no-stitch cell by expanding the custom mask.
      const custom = ensureMask();
      const rowSpans = custom[row] || [];
      custom[row] = mergeSpan(rowSpans, col, col);
    }
    const bucket = chart();
    const map = kind === "colours" ? (bucket.colours = bucket.colours || {}) : (bucket.stitches = bucket.stitches || {});
    const span = STITCHES[value]?.span || 1;
    if (kind === "stitches" && span > 1) {
      for (let i = 0; i < span; i++) {
        const active = (mask()[row] || []).some(([a, b]) => col + i >= a && col + i <= b);
        if (!active) return false;
      }
      map[`${row},${col}`] = value;
      for (let i = 1; i < span; i++) map[`${row},${col + i}`] = "cont";
    } else {
      map[`${row},${col}`] = value;
    }
    if (symmetry === "h" || symmetry === "hv") {
      const mirror = mirrorCol(col);
      if (mirror !== col) map[`${row},${mirror}`] = value;
    }
    if (symmetry === "v" || symmetry === "hv") {
      const mirrorRow = grid.length - 1 - row;
      map[`${mirrorRow},${col}`] = value;
    }
    return true;
  }

  function mirrorCol(col) {
    const { solved, panelKey } = state();
    const cols = solved.panels[panelKey].grid.cols;
    return cols - 1 - col;
  }

  function ensureMask() {
    const bucket = chart();
    if (!bucket.mask) {
      const { doc, solved, panelKey } = state();
      bucket.mask = structuredClone(solved.panels[panelKey].grid.mask);
    }
    return bucket.mask;
  }

  function renderRail() {
    const { doc, mode, brush, colourIndex } = state();
    const scroll = rail.scrollTop;
    migrateLegacy();
    if (mode === "cable") {
      rail.innerHTML = `
        <div class="rail-head"><h2>Cable designer</h2><p>Cross a cable, run a rope, or place a repeat from the library.</p></div>
        <div class="tool-row">
          <button type="button" data-tool="cross" class="${tool() === "cross" ? "on" : ""}">Cross</button>
          <button type="button" data-tool="rope" class="${tool() === "rope" ? "on" : ""}">Rope</button>
          <button type="button" data-tool="ground" class="${tool() === "ground" ? "on" : ""}">Ground</button>
          <button type="button" data-tool="travel" class="${tool() === "travel" ? "on" : ""}">Travel</button>
          <button type="button" data-tool="place" class="${tool() === "place" ? "on" : ""}">Place repeat</button>
          <button type="button" data-act="mirror-cables">Flip lean</button>
        </div>
        <div class="seg">${[2, 3, 4, 6, 8].map((width) => `<button type="button" data-cable-width="${width}" class="${cable.width === width ? "on" : ""}">${width} st</button>`).join("")}</div>
        <div class="seg">
          <button type="button" data-cable-front="1" class="${cable.front ? "on" : ""}">Front</button>
          <button type="button" data-cable-front="0" class="${!cable.front ? "on" : ""}">Back</button>
        </div>
        <div class="seg">
          <button type="button" data-cable-ground="k" class="${cable.ground === "k" ? "on" : ""}">Knit ground</button>
          <button type="button" data-cable-ground="p" class="${cable.ground === "p" ? "on" : ""}">Purl ground</button>
          <button type="button" data-cable-travel="left" class="${cable.travel === "left" ? "on" : ""}">Travel left</button>
          <button type="button" data-cable-travel="right" class="${cable.travel === "right" ? "on" : ""}">Travel right</button>
        </div>
        <label class="field"><span>Cross every n rows</span><input data-cable-every type="number" min="1" max="24" step="1" value="${cable.every}"></label>
        <p class="hint">${escapeHtml(STITCHES[cableCode(cable.width, cable.front)].name)}. Rope places that cross every ${cable.every} rows down the column. Travel uses a 3-stitch twist.</p>
        ${libraryHtml()}`;
      paintRepeatCanvas();
      rail.scrollTop = scroll;
      return;
    }
    if (mode === "colour") {
      const floats = analyzeFloats(doc, api.solved());
      const suggestions = suggestPalettes(doc.yarns[0]?.hex || "#2c3a52");
      rail.innerHTML = `
        <div class="rail-head"><h2>Colourwork</h2><p>${doc.settings.colourMode === "intarsia" ? "Intarsia blocks" : "Stranded floats over 5 stitches are flagged."}</p></div>
        <div class="seg">
          <button type="button" data-set="colourMode" data-value="stranded" class="${doc.settings.colourMode !== "intarsia" ? "on" : ""}">Stranded</button>
          <button type="button" data-set="colourMode" data-value="intarsia" class="${doc.settings.colourMode === "intarsia" ? "on" : ""}">Intarsia</button>
        </div>
        <div class="yarn-stack">
          ${doc.yarns.map((yarn, index) => `<button type="button" class="yarn-chip ${colourIndex === index ? "on" : ""}" data-colour="${index}"><i style="background:${safeHex(yarn.hex)}"></i>${escapeHtml(yarn.name)}</button>`).join("")}
        </div>
        <div class="tool-row">
          <button type="button" data-tool="paint" class="${tool() === "paint" ? "on" : ""}">Paint</button>
          <button type="button" data-tool="fill" class="${tool() === "fill" ? "on" : ""}">Fill</button>
          <button type="button" data-tool="select" class="${tool() === "select" ? "on" : ""}">Select</button>
          <button type="button" data-tool="place" class="${tool() === "place" ? "on" : ""}">Place repeat</button>
          <button type="button" data-sym="h">Mirror H</button>
          <button type="button" data-sym="v">Mirror V</button>
        </div>
        <h3>Palettes</h3>
        ${suggestions.map((palette) => `<button type="button" class="palette-row" data-palette="${palette.hexes.join(",")}">${palette.hexes.map((hex) => `<i style="background:${hex}"></i>`).join("")}<span>${palette.name}</span></button>`).join("")}
        <h3>Floats</h3>
        <ul class="float-list">${floats.length ? floats.slice(0, 12).map((f) => `<li>${escapeHtml(f.panelName)} row ${f.row}: ${escapeHtml(f.colourName)} floats ${f.gap} sts</li>`).join("") : "<li>No long floats in this view.</li>"}</ul>
        ${libraryHtml()}`;
      paintRepeatCanvas();
      rail.scrollTop = scroll;
      return;
    }
    rail.innerHTML = `
      <div class="rail-head"><h2>Stitch palette</h2><p>K knit · P purl · O yarn over · I increase · D decrease · T turn · C cable</p></div>
      <div class="tool-row">
        <button type="button" data-tool="paint" class="${tool() === "paint" ? "on" : ""}">Paint</button>
        <button type="button" data-tool="fill" class="${tool() === "fill" ? "on" : ""}">Fill</button>
        <button type="button" data-tool="select" class="${tool() === "select" ? "on" : ""}">Select</button>
        <button type="button" data-tool="place" class="${tool() === "place" ? "on" : ""}">Place repeat</button>
        <button type="button" data-sym="h">Mirror H</button>
        <button type="button" data-sym="v">Mirror V</button>
        <button type="button" data-act="tile">Tile</button>
        <button type="button" data-act="insert-row">+ Row</button>
        <button type="button" data-act="delete-row">− Row</button>
        <button type="button" data-act="insert-col">+ Col</button>
        <button type="button" data-act="delete-col">− Col</button>
      </div>
      ${STITCH_GROUPS.map((group) => `<section><h3>${group.name}</h3><div class="stitch-grid">${group.codes.map((code) => `<button type="button" class="stitch-btn ${brush === code ? "on" : ""}" data-stitch="${code}"><b>${escapeHtml(STITCHES[code].abbr)}</b><span>${escapeHtml(STITCHES[code].name)}</span></button>`).join("")}</div></section>`).join("")}
      <p class="hint">${symmetry === "none" ? "Symmetry is off." : `Mirroring ${symmetry}.`} ${tile ? "Tile brush is armed." : "Select stitches and press Tile to copy a one-off stamp."}</p>
      ${libraryHtml()}`;
    paintRepeatCanvas();
    rail.scrollTop = scroll;
  }

  function libraryKind() {
    const mode = state().mode;
    if (mode === "colour") return "colours";
    if (mode === "cable") return "cables";
    return "stitches";
  }

  function placementKey() {
    return libraryKind() === "colours" ? "colours" : libraryKind() === "cables" ? "cables" : "stitches";
  }

  function library() {
    return ensureClassicLibrary(state().doc);
  }

  function motifs() {
    const kind = libraryKind();
    return library().filter((item) => item.kind === kind);
  }

  function selectedMotif() {
    return motifs().find((item) => item.id === motifId) || null;
  }

  function placements() {
    const bucket = chart();
    const key = placementKey();
    return bucket.motifs?.[key] || [];
  }

  function migrateLegacy() {
    const bucket = chart();
    ["stitches", "colours"].forEach((kind) => {
      const legacy = bucket.repeats?.[kind];
      if (!legacy?.cols || !legacy?.rows) return;
      const id = `legacy-${kind}-${state().solved.sizeCode}-${state().panelKey}`;
      if (!library().some((item) => item.id === id)) {
        library().push({
          id,
          name: kind === "colours" ? "Colour repeat" : "Stitch repeat",
          kind,
          cols: legacy.cols,
          rows: legacy.rows,
          cells: { ...(legacy.cells || {}) },
        });
      }
      bucket.motifs = bucket.motifs || {};
      bucket.motifs[kind] = bucket.motifs[kind] || [];
      if (!bucket.motifs[kind].some((item) => item.motifId === id)) {
        bucket.motifs[kind].push({
          id: `place-${id}`,
          motifId: id,
          axis: "both",
          originCol: legacy.offsetCol || 0,
          originRow: legacy.offsetRow || 0,
          scaleX: legacy.scaleX || 1,
          scaleY: legacy.scaleY || 1,
          at: 1,
        });
      }
      delete bucket.repeats[kind];
    });
  }

  function libraryHtml() {
    const list = motifs();
    const classic = list.filter((item) => item.classic);
    const own = list.filter((item) => !item.classic);
    if (!list.some((item) => item.id === motifId)) motifId = classic[0]?.id || own[0]?.id || null;
    const motif = list.find((item) => item.id === motifId) || null;
    const axisName = { both: "All over", x: "Left to right", y: "Top to bottom" };
    const placed = placements().map((item) => {
      const source = library().find((motifItem) => motifItem.id === item.motifId);
      return { ...item, name: source?.name || "Repeat" };
    });
    const motifButton = (item) => `<li><button type="button" data-motif="${item.id}" class="${item.id === motifId ? "on" : ""}">${escapeHtml(item.group ? `${item.group} · ` : "")}${escapeHtml(item.name)} · ${item.cols}×${item.rows}</button></li>`;
    return `<h3>Repeat library</h3>
      <p class="hint">Choose a classic motif or paint your own, then place it on the garment. Each placement has its own direction.</p>
      <h3>Classic motifs</h3>
      <ul class="motif-list">${classic.length ? classic.map(motifButton).join("") : "<li>None for this editor.</li>"}</ul>
      <button type="button" data-act="new-motif">New repeat</button>
      <h3>Your repeats</h3>
      <ul class="motif-list">${own.length ? own.map(motifButton).join("") : "<li>No repeats of your own yet.</li>"}</ul>
      ${motif ? `<label class="field"><span>Name</span><input data-motif-name value="${escapeHtml(motif.name)}"></label>
        <div class="repeat-fields">
          <label>Wide<input data-motif-field="cols" type="number" min="1" max="48" step="1" value="${motif.cols}"></label>
          <label>High<input data-motif-field="rows" type="number" min="1" max="48" step="1" value="${motif.rows}"></label>
          <label>Scale wide<input data-place-scale="x" type="number" min="1" max="12" step="1" value="${placeScaleX}"></label>
          <label>Scale high<input data-place-scale="y" type="number" min="1" max="12" step="1" value="${placeScaleY}"></label>
        </div>
        <canvas class="repeat-canvas" width="280" height="140"></canvas>
        <p class="hint">Paint this tile with the current ${libraryKind() === "colours" ? "colour" : "stitch"}. Choose how the next placement repeats.</p>
        <div class="seg">
          ${[["both", "All over"], ["x", "Left to right"], ["y", "Top to bottom"]].map(([id, label]) => `<button type="button" data-axis="${id}" class="${placeAxis === id ? "on" : ""}">${label}</button>`).join("")}
        </div>` : ""}
      <h3>On this panel</h3>
      <ul class="motif-list">${placed.length ? placed.map((item) => `<li class="placed"><span>${escapeHtml(item.name)} · ${axisName[item.axis] || "All over"}</span><select data-placement-axis="${item.id}">${[["both", "All over"], ["x", "Left to right"], ["y", "Top to bottom"]].map(([id, label]) => `<option value="${id}" ${item.axis === id ? "selected" : ""}>${label}</option>`).join("")}</select><button type="button" data-remove-place="${item.id}">Remove</button></li>`).join("") : "<li>Nothing placed yet. Choose Place repeat, then click the chart.</li>"}</ul>
      <button type="button" data-act="clear-overrides">Clear hand edits</button>`;
  }

  function paintRepeatCanvas() {
    const canvas = rail.querySelector(".repeat-canvas");
    const rep = selectedMotif();
    if (!canvas || !rep) return;
    const box = canvas.getBoundingClientRect();
    canvas.width = Math.max(40, Math.floor(box.width || 280));
    canvas.height = Math.max(40, Math.floor(box.height || 160));
    const ctx = canvas.getContext("2d");
    const { doc, mode, brush, colourIndex } = state();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cell = Math.min(canvas.width / rep.cols, canvas.height / rep.rows);
    ctx.fillStyle = "#f7f7f7";
    ctx.fillRect(0, 0, rep.cols * cell, rep.rows * cell);
    for (let row = 0; row < rep.rows; row++) {
      for (let col = 0; col < rep.cols; col++) {
        const value = rep.cells[`${row},${col}`];
        const x = col * cell;
        const y = (rep.rows - 1 - row) * cell;
        ctx.strokeStyle = "#d0d0d0";
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
        if (value === undefined || value === "") continue;
        if (mode === "colour") {
          ctx.fillStyle = doc.yarns[Number(value)]?.hex || "#cccccc";
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
        } else {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
          ctx.fillStyle = "#1a1a1a";
          ctx.font = `${Math.max(9, cell * 0.42)}px ui-monospace, monospace`;
          ctx.textAlign = "center";
          ctx.fillText(String(value), x + cell / 2, y + cell * 0.68);
        }
      }
    }
    if (mode !== "colour" && brush) {
      /* brush name is shown by the palette selection */
    }
    void colourIndex;
  }

  function repeatCell(event) {
    const canvas = event.target;
    const rep = selectedMotif();
    if (!rep) return null;
    const rect = canvas.getBoundingClientRect();
    const cell = Math.min(rect.width / rep.cols, rect.height / rep.rows);
    const col = Math.floor((event.clientX - rect.left) / cell);
    const row = rep.rows - 1 - Math.floor((event.clientY - rect.top) / cell);
    if (row < 0 || col < 0 || row >= rep.rows || col >= rep.cols) return null;
    return { row, col, rep };
  }

  function tool() {
    return state().tool || "paint";
  }

  function draw() {
    const { doc, solved, panelKey, mode, brush, colourIndex } = state();
    const panel = solved.panels[panelKey];
    if (!panel) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawEditor(ctx, {
      doc, panel, sizeCode: solved.sizeCode, cell: view.cell, panX: view.panX, panY: view.panY, zoom: view.zoom,
      mode: mode === "colour" ? "colour" : (doc.viewPref === "loops" ? "loops" : "symbols"),
      selection, yarns: doc.yarns, width: rect.width, height: rect.height,
    });
    if (marquee) {
      ctx.strokeStyle = "#e08a45";
      ctx.strokeRect(marquee.x, marquee.y, marquee.w, marquee.h);
    }
    rail.querySelectorAll(".stitch-btn").forEach((button) => button.classList.toggle("on", button.dataset.stitch === brush));
    rail.querySelectorAll(".yarn-chip").forEach((button) => button.classList.toggle("on", Number(button.dataset.colour) === colourIndex));
  }

  function cellFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left - view.panX) / view.zoom;
    const y = (event.clientY - rect.top - view.panY) / view.zoom;
    const col = Math.floor((x - 42) / view.cell);
    const visual = Math.floor(y / view.cell);
    const rows = mask().length;
    const row = rows - 1 - visual;
    return { row, col };
  }

  function motifBrush() {
    const { mode, brush, colourIndex } = state();
    if (mode === "colour") return colourIndex;
    if (mode === "cable" && tool() === "ground") return cable.ground;
    if (mode === "cable") return cableCode(cable.width, cable.front);
    return brush;
  }

  function paintMotifCell(rep, row, col) {
    if (!rep.cells || Array.isArray(rep.cells)) rep.cells = {};
    const value = motifBrush();
    if (state().mode === "colour" || !STITCHES[value]?.span) {
      rep.cells[`${row},${col}`] = value;
      return;
    }
    const span = STITCHES[value].span || 1;
    rep.cells[`${row},${col}`] = value;
    for (let i = 1; i < span && col + i < rep.cols; i++) rep.cells[`${row},${col + i}`] = "cont";
  }

  function placeMotif(row, col) {
    const motif = selectedMotif();
    if (!motif) return;
    const bucket = chart();
    const key = placementKey();
    bucket.motifs = bucket.motifs || {};
    bucket.motifs[key] = bucket.motifs[key] || [];
    bucket.motifs[key].push({
      id: `p${Date.now().toString(36)}${bucket.motifs[key].length}`,
      motifId: motif.id,
      axis: placeAxis,
      originCol: col,
      originRow: row,
      scaleX: placeScaleX,
      scaleY: placeScaleY,
      at: Date.now(),
    });
  }

  function paintCross(row, col) {
    paintCell(row, col, cableCode(cable.width, cable.front), "stitches");
  }

  function paintRope(row, col) {
    const code = cableCode(cable.width, cable.front);
    const span = STITCHES[code].span || cable.width;
    const rows = mask().length;
    for (let r = 0; r < rows; r++) {
      const onCross = Math.abs(r - row) % Math.max(1, cable.every) === 0;
      if (onCross) paintCell(r, col, code, "stitches");
      else {
        for (let i = 0; i < span; i++) paintCell(r, col + i, cable.ground, "stitches");
      }
    }
  }

  function paintTravel(row, col) {
    const code = cable.travel === "left" ? "T3F" : "T3B";
    paintCell(row, Math.max(0, cable.travel === "left" ? col - 1 : col), code, "stitches");
  }

  function applyAt(row, col, shift) {
    const { mode, brush, colourIndex } = state();
    if (row < 0 || col < 0 || row >= mask().length) return;
    if (tool() === "place") {
      placeMotif(row, col);
      return;
    }
    if (mode === "cable" && tool() === "cross") {
      paintCross(row, col);
      return;
    }
    if (mode === "cable" && tool() === "rope") {
      paintRope(row, col);
      return;
    }
    if (mode === "cable" && tool() === "ground") {
      paintCell(row, col, cable.ground, "stitches");
      return;
    }
    if (mode === "cable" && tool() === "travel") {
      paintTravel(row, col);
      return;
    }
    if (tool() === "fill") {
      flood(row, col);
      return;
    }
    if (tool() === "select" || shift) {
      const key = `${row},${col}`;
      if (selection.has(key)) selection.delete(key);
      else selection.add(key);
      return;
    }
    if (tile && mode !== "colour") {
      stamp(row, col);
      return;
    }
    if (mode === "colour") paintCell(row, col, colourIndex, "colours");
    else paintCell(row, col, brush, "stitches");
  }

  function flood(row, col) {
    const { mode, brush, colourIndex, doc, solved, panelKey } = state();
    const grid = mask();
    const target = mode === "colour"
      ? (doc.charts[chartKey(solved.sizeCode, panelKey)]?.colours?.[`${row},${col}`] ?? 0)
      : symbolAt(doc, solved.panels[panelKey], solved.sizeCode, row, col, grid);
    const next = mode === "colour" ? colourIndex : brush;
    if (target === next) return;
    const queue = [[row, col]];
    const seen = new Set();
    while (queue.length) {
      const [r, c] = queue.pop();
      const key = `${r},${c}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const spans = grid[r] || [];
      if (!spans.some(([a, b]) => c >= a && c <= b)) continue;
      const current = mode === "colour"
        ? (chart().colours?.[key] ?? 0)
        : symbolAt(doc, solved.panels[panelKey], solved.sizeCode, r, c, grid);
      if (current !== target) continue;
      if (mode === "colour") paintCell(r, c, colourIndex, "colours");
      else paintCell(r, c, brush, "stitches");
      queue.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
    }
  }

  function stamp(row, col) {
    tile.cells.forEach((cell) => paintCell(row + cell.dr, col + cell.dc, cell.value, "stitches"));
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button === 1 || event.altKey) {
      painting = "pan";
      canvas.setPointerCapture(event.pointerId);
      canvas.dataset.sx = String(event.clientX);
      canvas.dataset.sy = String(event.clientY);
      canvas.dataset.px = String(view.panX);
      canvas.dataset.py = String(view.panY);
      return;
    }
    api.beginChange();
    const pos = cellFromEvent(event);
    if (event.shiftKey) {
      marquee = { row: pos.row, col: pos.col, x: event.offsetX, y: event.offsetY, w: 0, h: 0, ox: event.offsetX, oy: event.offsetY };
      painting = "marquee";
      return;
    }
    painting = "draw";
    applyAt(pos.row, pos.col, event.metaKey || event.ctrlKey);
    api.commit();
    if (tool() === "place") renderRail();
    draw();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (painting === "pan") {
      view.panX = Number(canvas.dataset.px) + event.clientX - Number(canvas.dataset.sx);
      view.panY = Number(canvas.dataset.py) + event.clientY - Number(canvas.dataset.sy);
      draw();
      return;
    }
    if (painting === "marquee" && marquee) {
      marquee.w = event.offsetX - marquee.ox;
      marquee.h = event.offsetY - marquee.oy;
      draw();
      return;
    }
    if (painting === "draw" && (tool() === "paint" || tool() === "ground")) {
      const pos = cellFromEvent(event);
      applyAt(pos.row, pos.col, false);
      api.commit();
      draw();
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (painting === "marquee" && marquee) {
      const a = cellFromEvent({ clientX: event.clientX - marquee.w, clientY: event.clientY - marquee.h, offsetX: marquee.ox, offsetY: marquee.oy });
      const b = cellFromEvent(event);
      const r0 = Math.min(a.row, b.row);
      const r1 = Math.max(a.row, b.row);
      const c0 = Math.min(a.col, b.col);
      const c1 = Math.max(a.col, b.col);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) selection.add(`${r},${c}`);
      }
    }
    painting = false;
    marquee = null;
    draw();
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    view.zoom = Math.max(0.4, Math.min(3, view.zoom * (event.deltaY < 0 ? 1.06 : 0.94)));
    draw();
  }, { passive: false, signal: abort.signal });

  let repeatPainting = false;
  rail.addEventListener("pointerdown", (event) => {
    if (!event.target.classList.contains("repeat-canvas")) return;
    event.stopPropagation();
    repeatPainting = true;
    api.beginChange();
    const hit = repeatCell(event);
    if (!hit) return;
    paintMotifCell(hit.rep, hit.row, hit.col);
    api.commit();
    paintRepeatCanvas();
    draw();
  }, listen);
  rail.addEventListener("pointermove", (event) => {
    if (!repeatPainting || !event.target.classList.contains("repeat-canvas")) return;
    const hit = repeatCell(event);
    if (!hit) return;
    paintMotifCell(hit.rep, hit.row, hit.col);
    api.commit();
    paintRepeatCanvas();
    draw();
  }, listen);
  window.addEventListener("pointerup", () => { repeatPainting = false; }, listen);
  rail.addEventListener("change", (event) => {
    const motifField = event.target.dataset?.motifField;
    const placeScale = event.target.dataset?.placeScale;
    const placementAxis = event.target.dataset?.placementAxis;
    const every = event.target.dataset && "cableEvery" in event.target.dataset;
    if (!motifField && !placeScale && !placementAxis && !every && event.target.dataset?.motifName === undefined) return;
    if (every) {
      cable.every = Math.max(1, Math.min(24, Math.round(Number(event.target.value) || 1)));
      renderRail();
      return;
    }
    if (placeScale) {
      const value = Math.max(1, Math.min(12, Math.round(Number(event.target.value) || 1)));
      if (placeScale === "x") placeScaleX = value;
      else placeScaleY = value;
      return;
    }
    api.beginChange();
    if (event.target.dataset?.motifName !== undefined) {
      const motif = selectedMotif();
      if (motif) motif.name = event.target.value.slice(0, 40) || "Repeat";
    }
    if (motifField) {
      const motif = selectedMotif();
      if (motif) motif[motifField] = Math.max(1, Math.min(48, Math.round(Number(event.target.value) || 1)));
    }
    if (placementAxis) {
      const found = placements().find((item) => item.id === placementAxis);
      if (found) found.axis = event.target.value;
    }
    api.commit();
    renderRail();
    draw();
  }, listen);

  rail.addEventListener("click", (event) => {
    const stitch = event.target.closest("[data-stitch]");
    const colour = event.target.closest("[data-colour]");
    const toolBtn = event.target.closest("[data-tool]");
    const set = event.target.closest("[data-set]");
    const sym = event.target.closest("[data-sym]");
    const act = event.target.closest("[data-act]");
    const palette = event.target.closest("[data-palette]");
    const motifBtn = event.target.closest("[data-motif]");
    const axisBtn = event.target.closest("[data-axis]");
    const widthBtn = event.target.closest("[data-cable-width]");
    const frontBtn = event.target.closest("[data-cable-front]");
    const groundBtn = event.target.closest("[data-cable-ground]");
    const travelBtn = event.target.closest("[data-cable-travel]");
    const removePlace = event.target.closest("[data-remove-place]");
    if (motifBtn) {
      motifId = motifBtn.dataset.motif;
      api.setTool("place");
    }
    if (axisBtn) placeAxis = axisBtn.dataset.axis;
    if (widthBtn) cable.width = Number(widthBtn.dataset.cableWidth);
    if (frontBtn) cable.front = frontBtn.dataset.cableFront === "1";
    if (groundBtn) cable.ground = groundBtn.dataset.cableGround;
    if (travelBtn) cable.travel = travelBtn.dataset.cableTravel;
    if (removePlace) {
      api.beginChange();
      const key = placementKey();
      chart().motifs[key] = (chart().motifs[key] || []).filter((item) => item.id !== removePlace.dataset.removePlace);
      api.commit();
    }
    if (stitch) {
      api.setBrush(stitch.dataset.stitch);
      if (selection.size) {
        api.beginChange();
        selection.forEach((key) => {
          const [row, col] = key.split(",").map(Number);
          paintCell(row, col, stitch.dataset.stitch, "stitches");
        });
        api.commit();
      }
      draw();
    }
    if (colour) api.setColour(Number(colour.dataset.colour));
    if (toolBtn) api.setTool(toolBtn.dataset.tool);
    if (set) {
      api.beginChange();
      api.get().doc.settings.colourMode = set.dataset.value;
      api.commit();
    }
    if (sym) symmetry = symmetry === sym.dataset.sym ? "none" : symmetry === "none" ? sym.dataset.sym : "hv";
    if (palette) {
      api.beginChange();
      palette.dataset.palette.split(",").forEach((hex, index) => {
        if (api.get().doc.yarns[index]) api.get().doc.yarns[index].hex = hex;
      });
      api.commit();
    }
    if (act) structural(act.dataset.act);
    renderRail();
    draw();
  }, listen);

  function structural(act) {
    api.beginChange();
    const bucket = chart();
    const grid = ensureMask();
    const focus = selection.values().next().value;
    const [row, col] = focus ? focus.split(",").map(Number) : [Math.floor(grid.length / 2), 2];
    if (act === "insert-row") {
      grid.splice(row, 0, structuredClone(grid[Math.max(0, row)] || [[0, 3]]));
      bucket.stitches = shiftMap(bucket.stitches, (r) => r >= row, 1, 0);
      bucket.colours = shiftMap(bucket.colours, (r) => r >= row, 1, 0);
    }
    if (act === "delete-row" && grid.length > 2) {
      grid.splice(row, 1);
      bucket.stitches = dropMap(shiftMap(bucket.stitches, (r) => r > row, -1, 0), (r) => r === row);
      bucket.colours = dropMap(shiftMap(bucket.colours, (r) => r > row, -1, 0), (r) => r === row);
    }
    if (act === "insert-col") {
      grid.forEach((spans) => spans.forEach((span) => {
        if (span[0] >= col) span[0] += 1;
        if (span[1] >= col - 1) span[1] += 1;
      }));
      bucket.stitches = shiftMap(bucket.stitches, (r, c) => c >= col, 0, 1);
      bucket.colours = shiftMap(bucket.colours, (r, c) => c >= col, 0, 1);
    }
    if (act === "delete-col") {
      grid.forEach((spans) => {
        spans.forEach((span) => {
          if (span[0] > col) span[0] -= 1;
          if (span[1] >= col) span[1] -= 1;
        });
      });
      bucket.stitches = shiftMap(bucket.stitches, (r, c) => c > col, 0, -1);
      bucket.colours = shiftMap(bucket.colours, (r, c) => c > col, 0, -1);
    }
    if (act === "new-motif") {
      const kind = libraryKind();
      const code = cableCode(cable.width, cable.front);
      const span = STITCHES[code]?.span || 1;
      const motif = {
        id: `m${Date.now().toString(36)}${library().length}`,
        name: kind === "cables" ? "Cable repeat" : kind === "colours" ? "Colour repeat" : "Stitch repeat",
        kind,
        cols: kind === "cables" ? Math.max(span, cable.width) : 4,
        rows: kind === "cables" ? Math.max(2, cable.every) : 4,
        cells: {},
      };
      if (kind === "cables") {
        motif.cells["0,0"] = code;
        for (let i = 1; i < span && i < motif.cols; i++) motif.cells[`0,${i}`] = "cont";
        for (let row = 1; row < motif.rows; row++) {
          for (let col = 0; col < motif.cols; col++) motif.cells[`${row},${col}`] = cable.ground;
        }
      }
      library().push(motif);
      motifId = motif.id;
      api.setTool("place");
    }
    if (act === "mirror-cables") {
      const keys = selection.size ? [...selection] : Object.keys(bucket.stitches || {});
      keys.forEach((key) => {
        const value = bucket.stitches?.[key];
        if (CABLE_FLIP[value]) bucket.stitches[key] = CABLE_FLIP[value];
      });
      const motif = selectedMotif();
      if (motif && !selection.size) {
        Object.keys(motif.cells).forEach((key) => {
          if (CABLE_FLIP[motif.cells[key]]) motif.cells[key] = CABLE_FLIP[motif.cells[key]];
        });
        cable.front = !cable.front;
      }
    }
    if (act === "clear-overrides") {
      if (placementKey() === "colours") bucket.colours = {};
      else bucket.stitches = {};
    }
    if (act === "tile" && selection.size) {
      const cells = [...selection].map((key) => key.split(",").map(Number));
      const r0 = Math.min(...cells.map((c) => c[0]));
      const c0 = Math.min(...cells.map((c) => c[1]));
      const { doc, solved, panelKey } = state();
      tile = {
        cells: cells.map(([r, c]) => ({
          dr: r - r0,
          dc: c - c0,
          value: symbolAt(doc, solved.panels[panelKey], solved.sizeCode, r, c, mask()),
        })),
      };
    }
    api.commit();
  }

  function handleKey(event) {
    const code = SHORTCUTS[event.key];
    if (!code || state().mode === "colour") return false;
    api.setBrush(code);
    if (selection.size) {
      api.beginChange();
      selection.forEach((key) => {
        const [row, col] = key.split(",").map(Number);
        paintCell(row, col, code, "stitches");
      });
      api.commit();
    }
    renderRail();
    draw();
    return true;
  }

  function fitGrid() {
    const { solved, panelKey } = state();
    const panel = solved.panels[panelKey];
    if (!panel) return;
    const rect = canvas.getBoundingClientRect();
    const cols = Math.max(1, panel.grid.cols);
    const rows = Math.max(1, mask().length);
    view.cell = Math.max(7, Math.min(20, Math.floor(Math.min((rect.width - 70) / cols, (rect.height - 28) / rows))));
    view.zoom = 1;
    view.panX = 8;
    view.panY = 8;
  }
  renderRail();
  requestAnimationFrame(() => { fitGrid(); draw(); });
  return {
    refresh() { fitGrid(); renderRail(); draw(); },
    handleKey,
    destroy() { abort.abort(); stage.innerHTML = ""; rail.innerHTML = ""; },
  };
}

function shiftMap(map = {}, pred, dr, dc) {
  const next = {};
  Object.entries(map).forEach(([key, value]) => {
    let [r, c] = key.split(",").map(Number);
    if (pred(r, c)) { r += dr; c += dc; }
    next[`${r},${c}`] = value;
  });
  return next;
}

function dropMap(map, pred) {
  const next = {};
  Object.entries(map).forEach(([key, value]) => {
    const [r, c] = key.split(",").map(Number);
    if (!pred(r, c)) next[key] = value;
  });
  return next;
}

function mergeSpan(spans, a, b) {
  const all = spans.concat([[a, b]]).sort((p, q) => p[0] - q[0]);
  const out = [];
  all.forEach((span) => {
    const last = out[out.length - 1];
    if (!last || span[0] > last[1] + 1) out.push([...span]);
    else last[1] = Math.max(last[1], span[1]);
  });
  return out;
}

function safeHex(hex) {
  return /^#[0-9a-fA-F]{3,8}$/.test(hex || "") ? hex : "#888888";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
