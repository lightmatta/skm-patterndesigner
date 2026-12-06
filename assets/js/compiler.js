import { chartKey } from "./engine.js";
import { STITCHES, deltaOf, flipForWS } from "./stitches.js";

export function effectiveMask(doc, panel, sizeCode) {
  const custom = doc.charts?.[chartKey(sizeCode, panel.key)]?.mask;
  if (Array.isArray(custom) && custom.length) return custom;
  return panel.grid.mask;
}

function spansOf(maskRow) {
  return maskRow || [];
}

function isActive(maskRow, col) {
  return spansOf(maskRow).some(([a, b]) => col >= a && col <= b);
}

export function rowCells(panel, row, mask = null) {
  const maskRow = (mask || panel.grid.mask)[row] || [];
  const cells = [];
  maskRow.forEach(([a, b]) => {
    for (let c = a; c <= b; c++) cells.push(c);
  });
  return cells;
}

function defaultSymbol(panel, row, col) {
  if (row < (panel.ribRows || 0)) {
    const rib = panel.ribPattern === "k2, p2" ? 4 : 2;
    const pos = col % rib;
    if (rib === 4) return pos < 2 ? "k" : "p";
    return pos === 0 ? "k" : "p";
  }
  return "k";
}

export function sampleRepeat(rep, row, col) {
  if (!rep || !(rep.cols > 0) || !(rep.rows > 0)) return null;
  const scaleX = Math.max(1, Math.round(Number(rep.scaleX) || 1));
  const scaleY = Math.max(1, Math.round(Number(rep.scaleY) || 1));
  const periodX = rep.cols * scaleX;
  const periodY = rep.rows * scaleY;
  const c = mod(col - Math.round(Number(rep.offsetCol) || 0), periodX);
  const r = mod(row - Math.round(Number(rep.offsetRow) || 0), periodY);
  const value = rep.cells?.[`${Math.floor(r / scaleY)},${Math.floor(c / scaleX)}`];
  if (value === undefined || value === null || value === "") return null;
  return value;
}

export function motifCell(motif, placement, row, col) {
  if (!motif || !(motif.cols > 0) || !(motif.rows > 0) || !placement) return null;
  const scaleX = Math.max(1, Math.round(Number(placement.scaleX) || 1));
  const scaleY = Math.max(1, Math.round(Number(placement.scaleY) || 1));
  const spanX = motif.cols * scaleX;
  const spanY = motif.rows * scaleY;
  const originCol = Math.round(Number(placement.originCol) || 0);
  const originRow = Math.round(Number(placement.originRow) || 0);
  const axis = placement.axis || "both";
  let localC;
  let localR;
  if (axis === "x") {
    const dr = row - originRow;
    if (dr < 0 || dr >= spanY) return null;
    localR = dr;
    localC = mod(col - originCol, spanX);
  } else if (axis === "y") {
    const dc = col - originCol;
    if (dc < 0 || dc >= spanX) return null;
    localC = dc;
    localR = mod(row - originRow, spanY);
  } else {
    localC = mod(col - originCol, spanX);
    localR = mod(row - originRow, spanY);
  }
  const value = motif.cells?.[`${Math.floor(localR / scaleY)},${Math.floor(localC / scaleX)}`];
  if (value === undefined || value === null || value === "") return null;
  return value;
}

function placementsFor(doc, chart, kind) {
  const library = Array.isArray(doc.library) ? doc.library : [];
  const buckets = kind === "colours"
    ? [chart?.motifs?.colours]
    : [chart?.motifs?.stitches, chart?.motifs?.cables];
  const list = buckets.flatMap((items) => items || []);
  return list
    .map((placement) => ({ placement, motif: library.find((item) => item.id === placement.motifId) }))
    .filter((item) => item.motif && (kind === "colours" ? item.motif.kind === "colours" : item.motif.kind !== "colours"))
    .sort((a, b) => (a.placement.at || 0) - (b.placement.at || 0));
}

export function placedValue(doc, chart, kind, row, col) {
  const placed = placementsFor(doc, chart || {}, kind);
  if (placed.length) {
    for (let i = placed.length - 1; i >= 0; i--) {
      const value = motifCell(placed[i].motif, placed[i].placement, row, col);
      if (value !== null) return value;
    }
    return null;
  }
  return sampleRepeat(chart?.repeats?.[kind], row, col);
}

function mod(n, m) {
  return ((n % m) + m) % m;
}

export function symbolAt(doc, panel, sizeCode, row, col, mask = null) {
  const grid = mask || effectiveMask(doc, panel, sizeCode);
  const chart = doc.charts?.[chartKey(sizeCode, panel.key)];
  const painted = chart?.stitches?.[`${row},${col}`];
  if (painted) return painted;
  if (!isActive(grid[row], col)) return "ns";
  const tiled = placedValue(doc, chart, "stitches", row, col);
  if (tiled) return tiled;
  return defaultSymbol(panel, row, col);
}

export function colourAt(doc, sizeCode, panelKey, row, col) {
  const chart = doc.charts?.[chartKey(sizeCode, panelKey)];
  const painted = chart?.colours?.[`${row},${col}`];
  if (painted !== undefined && painted !== null && painted !== "") return Number(painted);
  const tiled = placedValue(doc, chart, "colours", row, col);
  if (tiled !== null) return Number(tiled);
  return 0;
}

export function compileProject(doc, solved) {
  const used = new Set();
  const panels = solved.panelOrder.map((key) => compilePanel(doc, solved.panels[key], solved.sizeCode, used)).filter(Boolean);
  const legend = [...used]
    .filter((code) => STITCHES[code] && !STITCHES[code].skip)
    .map((code) => ({ code, name: STITCHES[code].name, abbr: STITCHES[code].abbr }));
  return {
    panels,
    legend,
    issues: panels.flatMap((panel) => panel.issues.map((issue) => ({ panel: panel.name, ...issue }))),
  };
}

function compilePanel(doc, panel, sizeCode, used) {
  if (!panel) return null;
  const topDown = doc.direction === "top_down";
  const round = !!panel.round;
  const mask = effectiveMask(doc, panel, sizeCode);
  const rows = [];
  for (let r = 0; r < mask.length; r++) {
    const cols = rowCells(panel, r, mask);
    const symbols = cols.map((col) => symbolAt(doc, panel, sizeCode, r, col, mask));
    symbols.forEach((code) => used.add(code));
    const net = symbols.reduce((n, code) => n + (code === "cont" || code === "ns" ? 0 : deltaOf(code)), 0);
    rows.push({ gridRow: r, symbols, count: cols.length, net });
  }
  const issues = [];
  rows.forEach((row) => {
    if (row.net !== 0) {
      issues.push({
        row: row.gridRow + 1,
        net: row.net,
        message: `Row ${row.gridRow + 1} changes the count by ${row.net > 0 ? "+" : ""}${row.net}. Pair yarn overs with decreases, or the row will not match the silhouette.`,
      });
    }
  });
  const knitOrder = topDown ? [...rows].reverse() : rows;
  const lines = [];
  const castOn = topDown ? panel.holdSts || panel.topSts : panel.castOnSts || panel.hemSts;
  lines.push(round
    ? `Cast on ${castOn} sts and join to work in the round, being careful not to twist.`
    : `Cast on ${castOn} sts.`);
  const shaping = panel.shaping || [];
  const ordered = topDown ? [...shaping].reverse() : shaping;
  if (!topDown && panel.ribRows > 0) {
    lines.push(`Work ${panel.ribRows} rows in ${panel.ribPattern} rib.`);
    used.add("k");
    used.add("p");
  }
  ordered.forEach((item) => {
    const text = topDown ? item.textTopDown : item.textBottomUp;
    if (text) lines.push(item.label ? `${item.label}: ${text}` : text);
  });
  if (topDown && panel.ribRows > 0) lines.push(`Work ${panel.ribRows} rows in ${panel.ribPattern} rib.`);
  const neck = panel.neckNote;
  if (neck) lines.push(topDown ? neck.textTopDown : neck.textBottomUp);
  lines.push(topDown
    ? `Hem is complete at ${panel.hemSts} sts.`
    : `Place the remaining ${panel.holdSts} sts on hold.`);

  const custom = hasCustom(doc, sizeCode, panel.key);
  if (custom) {
    lines.push("Charted rows are written in full. Every other row stays in stockinette, or in rib inside the ribbing, and the silhouette supplies the shaping.");
    knitOrder.forEach((row, index) => {
      const interesting = row.symbols.some((code) => code !== "k" && code !== "p" && code !== "ns" && code !== "cont");
      if (!interesting) return;
      const side = round ? "RS" : index % 2 === 0 ? "RS" : "WS";
      let tokens = row.symbols.filter((code) => code !== "ns");
      if (!round && side === "WS") tokens = tokens.reverse().map(flipForWS);
      tokens.forEach((code) => used.add(code));
      lines.push(`Row ${index + 1} (${side}): ${speakRow(tokens)} (${row.count} sts).`);
    });
  }
  return { key: panel.key, name: panel.name, lines, issues, count: panel.maxSts, rows: panel.rows };
}

function hasCustom(doc, sizeCode, panelKey) {
  const chart = doc.charts?.[chartKey(sizeCode, panelKey)];
  if (chart?.stitches && Object.keys(chart.stitches).length) return true;
  if (chart?.motifs?.stitches?.length || chart?.motifs?.cables?.length) return true;
  const cells = chart?.repeats?.stitches?.cells;
  return !!(cells && Object.keys(cells).length);
}

export function speakRow(tokens) {
  const visible = tokens.filter((code) => code !== "cont" && code !== "ns");
  if (!visible.length) return "—";
  const repeat = findRepeat(visible);
  if (repeat) {
    const body = collapse(repeat.chunk);
    const lead = collapse(visible.slice(0, repeat.start));
    const tail = collapse(visible.slice(repeat.start + repeat.chunk.length * repeat.reps));
    const parts = [];
    if (lead) parts.push(lead);
    parts.push(`* ${body}; rep from * ${repeat.reps} times`);
    if (tail) parts.push(tail);
    return parts.join(", ");
  }
  return collapse(visible);
}

function collapse(tokens) {
  if (!tokens.length) return "";
  const runs = [];
  tokens.forEach((code) => {
    const abbr = STITCHES[code]?.abbr || code;
    const last = runs[runs.length - 1];
    if (last && last.abbr === abbr) last.n += 1;
    else runs.push({ abbr, n: 1 });
  });
  return runs.map((run) => (run.n > 1 ? `${run.abbr}${run.n}` : run.abbr)).join(", ");
}

export function findRepeat(tokens) {
  const n = tokens.length;
  let best = null;
  for (let start = 0; start <= 3 && start < n; start++) {
    const rest = n - start;
    for (let size = 1; size <= Math.floor(rest / 2); size++) {
      let reps = 1;
      while (start + (reps + 1) * size <= n) {
        let same = true;
        for (let k = 0; k < size; k++) {
          if (tokens[start + k] !== tokens[start + reps * size + k]) {
            same = false;
            break;
          }
        }
        if (!same) break;
        reps += 1;
      }
      const cover = reps * size;
      if (reps >= 2 && cover >= rest * 0.6) {
        if (!best || size < best.chunk.length) best = { start, chunk: tokens.slice(start, start + size), reps };
        break;
      }
    }
    if (best) break;
  }
  return best;
}

export function analyzeFloats(doc, solved) {
  if ((doc.settings.colourMode || "stranded") !== "stranded") return [];
  const found = [];
  solved.panelOrder.forEach((key) => {
    const panel = solved.panels[key];
    const chart = doc.charts?.[chartKey(solved.sizeCode, key)];
    const hasPaint = chart?.colours && Object.keys(chart.colours).length;
    const hasRepeat = chart?.repeats?.colours?.cells && Object.keys(chart.repeats.colours.cells).length;
    const hasMotif = (chart?.motifs?.colours || []).length > 0;
    if (!hasPaint && !hasRepeat && !hasMotif) return;
    effectiveMask(doc, panel, solved.sizeCode).forEach((spans, row) => {
      const seq = [];
      spans.forEach(([a, b]) => {
        for (let c = a; c <= b; c++) seq.push(colourAt(doc, solved.sizeCode, key, row, c));
      });
      const present = new Set(seq);
      present.forEach((colour) => {
        let gap = 0;
        let gapStart = 0;
        let seen = false;
        for (let i = 0; i < seq.length; i++) {
          if (seq[i] === colour) {
            if (seen && gap > 5) {
              found.push({
                panel: key,
                panelName: panel.name,
                row: row + 1,
                gap,
                at: gapStart + 1,
                colourIndex: colour,
                colourName: doc.yarns[colour]?.name || `Colour ${colour + 1}`,
              });
            }
            seen = true;
            gap = 0;
          } else if (seen) {
            if (gap === 0) gapStart = i;
            gap += 1;
          }
        }
      });
    });
  });
  return found.slice(0, 80);
}

export function suggestPalettes(hex) {
  const hsl = hexToHsl(hex || "#2c3a52");
  const pack = (name, shifts) => ({
    name,
    hexes: shifts.map((shift) => hslToHex((hsl.h + shift + 360) % 360, hsl.s, hsl.l)),
  });
  return [
    pack("Analogous", [0, 28, -28]),
    pack("Complementary", [0, 180, 28]),
    pack("Triad", [0, 120, 240]),
    pack("Split complement", [0, 150, 210]),
  ];
}

function hexToHsl(hex) {
  const raw = hex.replace("#", "");
  const n = parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  const to = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function chartSnapshot(doc, panel, sizeCode, limit = 48) {
  const rows = [];
  const total = panel.grid.rows;
  const start = Math.max(0, total - limit);
  for (let r = start; r < total; r++) {
    const cols = rowCells(panel, r);
    rows.push({
      n: r + 1,
      cells: cols.slice(0, 64).map((col) => STITCHES[symbolAt(doc, panel, sizeCode, r, col)]?.abbr || "k"),
    });
  }
  return { truncated: total > limit, rows };
}
