import { chartKey } from "./engine.js";
import { analyzeFloats, effectiveMask, suggestPalettes, symbolAt } from "./compiler.js";
import { STITCHES, STITCH_GROUPS, SHORTCUTS } from "./stitches.js";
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
          <button type="button" data-sym="h">Mirror H</button>
          <button type="button" data-sym="v">Mirror V</button>
        </div>
        <h3>Palettes</h3>
        ${suggestions.map((palette) => `<button type="button" class="palette-row" data-palette="${palette.hexes.join(",")}">${palette.hexes.map((hex) => `<i style="background:${hex}"></i>`).join("")}<span>${palette.name}</span></button>`).join("")}
        <h3>Floats</h3>
        <ul class="float-list">${floats.length ? floats.slice(0, 12).map((f) => `<li>${escapeHtml(f.panelName)} row ${f.row}: ${escapeHtml(f.colourName)} floats ${f.gap} sts</li>`).join("") : "<li>No long floats in this view.</li>"}</ul>
        ${repeatHtml("colours")}`;
      paintRepeatCanvas();
      return;
    }
    rail.innerHTML = `
      <div class="rail-head"><h2>Stitch palette</h2><p>K knit · P purl · O yarn over · I increase · D decrease · T turn · C cable</p></div>
      <div class="tool-row">
        <button type="button" data-tool="paint" class="${tool() === "paint" ? "on" : ""}">Paint</button>
        <button type="button" data-tool="fill" class="${tool() === "fill" ? "on" : ""}">Fill</button>
        <button type="button" data-tool="select" class="${tool() === "select" ? "on" : ""}">Select</button>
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
      ${repeatHtml("stitches")}`;
    paintRepeatCanvas();
  }

  function repeatKind() {
    return state().mode === "colour" ? "colours" : "stitches";
  }

  function repeatOf(kind, create) {
    const bucket = chart();
    bucket.repeats = bucket.repeats || {};
    if (!bucket.repeats[kind] && create) {
      bucket.repeats[kind] = { cols: 4, rows: 4, scaleX: 1, scaleY: 1, offsetCol: 0, offsetRow: 0, cells: {} };
    }
    return bucket.repeats[kind] || null;
  }

  function repeatHtml(kind) {
    const rep = repeatOf(kind, false);
    if (!rep) {
      return `<h3>Design repeat</h3><p class="hint">A repeat tile is painted once and fills this panel. Hand-painted cells stay as overrides.</p><button type="button" data-act="repeat-on">Create repeat</button>`;
    }
    return `<h3>Design repeat</h3>
      <div class="repeat-fields">
        <label>Wide<input data-repeat="cols" type="number" min="1" max="80" step="1" value="${rep.cols}"></label>
        <label>High<input data-repeat="rows" type="number" min="1" max="80" step="1" value="${rep.rows}"></label>
        <label>Offset sts<input data-repeat="offsetCol" type="number" min="-240" max="240" step="1" value="${rep.offsetCol || 0}"></label>
        <label>Offset rows<input data-repeat="offsetRow" type="number" min="-240" max="240" step="1" value="${rep.offsetRow || 0}"></label>
        <label>Scale wide<input data-repeat="scaleX" type="number" min="1" max="24" step="1" value="${rep.scaleX || 1}"></label>
        <label>Scale high<input data-repeat="scaleY" type="number" min="1" max="24" step="1" value="${rep.scaleY || 1}"></label>
      </div>
      <canvas class="repeat-canvas" width="280" height="160"></canvas>
      <p class="hint">Paint the tile. It repeats across the chart at the offset and scale above.</p>
      <button type="button" data-act="clear-overrides">Clear hand edits</button>
      <button type="button" data-act="repeat-off">Remove repeat</button>`;
  }

  function paintRepeatCanvas() {
    const canvas = rail.querySelector(".repeat-canvas");
    const rep = repeatOf(repeatKind(), false);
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
    const rep = repeatOf(repeatKind(), false);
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

  function applyAt(row, col, shift) {
    const { mode, brush, colourIndex } = state();
    if (row < 0 || col < 0 || row >= mask().length) return;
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
    if (painting === "draw" && tool() === "paint") {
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
    const { mode, brush, colourIndex } = state();
    hit.rep.cells[`${hit.row},${hit.col}`] = mode === "colour" ? colourIndex : brush;
    api.commit();
    paintRepeatCanvas();
    draw();
  }, listen);
  rail.addEventListener("pointermove", (event) => {
    if (!repeatPainting || !event.target.classList.contains("repeat-canvas")) return;
    const hit = repeatCell(event);
    if (!hit) return;
    const { mode, brush, colourIndex } = state();
    hit.rep.cells[`${hit.row},${hit.col}`] = mode === "colour" ? colourIndex : brush;
    api.commit();
    paintRepeatCanvas();
    draw();
  }, listen);
  window.addEventListener("pointerup", () => { repeatPainting = false; }, listen);
  rail.addEventListener("change", (event) => {
    const field = event.target.dataset?.repeat;
    if (!field) return;
    api.beginChange();
    const rep = repeatOf(repeatKind(), true);
    const limits = { cols: [1, 80], rows: [1, 80], scaleX: [1, 24], scaleY: [1, 24], offsetCol: [-240, 240], offsetRow: [-240, 240] };
    const [lo, hi] = limits[field];
    rep[field] = Math.max(lo, Math.min(hi, Math.round(Number(event.target.value) || 0)));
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
    if (act === "repeat-on") repeatOf(repeatKind(), true);
    if (act === "repeat-off") {
      const bucket = chart();
      if (bucket.repeats) delete bucket.repeats[repeatKind()];
    }
    if (act === "clear-overrides") {
      const bucket = chart();
      if (repeatKind() === "colours") bucket.colours = {};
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
