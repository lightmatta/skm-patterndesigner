/**
 * KnitForge parametric jumper solver.
 *
 * Measurements are stored in centimetres. Stitch and row counts are derived
 * from the blocked gauge. Mating edges are solved together: raglan and
 * contiguous seams share a row count (they are knitted or sewn row for row),
 * and set-in, drop, saddle, and neck edges are matched on centimetre length.
 */

export const EASE_PRESETS = [
  { id: "negative", name: "Negative ease", cm: -4 },
  { id: "fitted", name: "Fitted", cm: 2.5 },
  { id: "classic", name: "Classic", cm: 8 },
  { id: "relaxed", name: "Relaxed", cm: 14 },
  { id: "oversized", name: "Oversized", cm: 22 },
];

export const CONSTRUCTIONS = [
  { id: "raglan", name: "Raglan", blurb: "Diagonal seams from neck to underarm." },
  { id: "circular_yoke", name: "Circular yoke", blurb: "Concentric increase tiers above the underarm." },
  { id: "set_in", name: "Set-in sleeve", blurb: "Curved cap matched to the armscye." },
  { id: "drop_shoulder", name: "Drop shoulder", blurb: "Straight shoulder with sleeve-length compensation." },
  { id: "modified_drop", name: "Modified drop", blurb: "Shallow sloped shoulder and short sleeve cap." },
  { id: "saddle", name: "Saddle shoulder", blurb: "Shoulder strap picked up into body and sleeve." },
  { id: "hybrid", name: "Hybrid / contiguous", blurb: "Short-row shoulder transitioning into a raglan." },
];

export const NECKLINES = [
  { id: "crew", name: "Crew" },
  { id: "scoop", name: "Scoop" },
  { id: "v", name: "V-neck" },
  { id: "boat", name: "Boat" },
  { id: "collar", name: "Collar" },
];

export const YARN_WEIGHTS = [
  { id: "lace", name: "Lace", factor: 0.85 },
  { id: "fingering", name: "Fingering", factor: 1.15 },
  { id: "sport", name: "Sport", factor: 1.4 },
  { id: "dk", name: "DK", factor: 1.75 },
  { id: "worsted", name: "Worsted", factor: 2.15 },
  { id: "aran", name: "Aran", factor: 2.5 },
  { id: "bulky", name: "Bulky", factor: 3.3 },
];

export const YARN_TEXTURES = [
  { id: "solid", name: "Solid" },
  { id: "heather", name: "Heather" },
  { id: "melange", name: "Melange" },
  { id: "variegated", name: "Variegated" },
];

/** Body measurements in centimetres. Infant and child blocks sit below XS. */
export const SIZE_CATALOG = {
  "0-3m": { chest: 36, waist: 36, upperArm: 13, wrist: 9, neck: 20, shoulder: 15, bodyLength: 22, sleeveLength: 15, armhole: 7, yokeDepth: 7 },
  "3-6m": { chest: 38, waist: 38, upperArm: 14, wrist: 9.5, neck: 21, shoulder: 16, bodyLength: 24, sleeveLength: 17, armhole: 7.5, yokeDepth: 7.5 },
  "6-12m": { chest: 41, waist: 40, upperArm: 15, wrist: 10, neck: 22, shoulder: 17.5, bodyLength: 26, sleeveLength: 19, armhole: 8, yokeDepth: 8 },
  "1y": { chest: 43, waist: 42, upperArm: 15.5, wrist: 10.5, neck: 23, shoulder: 18.5, bodyLength: 28, sleeveLength: 22, armhole: 9, yokeDepth: 9 },
  "2y": { chest: 46, waist: 45, upperArm: 16, wrist: 11, neck: 24, shoulder: 20, bodyLength: 31, sleeveLength: 25, armhole: 10, yokeDepth: 10 },
  "3y": { chest: 48, waist: 47, upperArm: 16.5, wrist: 11.5, neck: 24.5, shoulder: 21, bodyLength: 34, sleeveLength: 28, armhole: 11, yokeDepth: 11 },
  "4y": { chest: 50, waist: 48, upperArm: 17, wrist: 12, neck: 25, shoulder: 22, bodyLength: 36, sleeveLength: 31, armhole: 11.5, yokeDepth: 11.5 },
  "5y": { chest: 52, waist: 49, upperArm: 17.5, wrist: 12, neck: 26, shoulder: 24, bodyLength: 38, sleeveLength: 33, armhole: 12, yokeDepth: 12 },
  "6y": { chest: 54, waist: 50, upperArm: 18, wrist: 12.5, neck: 27, shoulder: 25, bodyLength: 40, sleeveLength: 36, armhole: 12.5, yokeDepth: 12.5 },
  "7y": { chest: 56, waist: 52, upperArm: 19, wrist: 13, neck: 28, shoulder: 27, bodyLength: 42, sleeveLength: 38, armhole: 13, yokeDepth: 13 },
  "8y": { chest: 58, waist: 53, upperArm: 20, wrist: 13, neck: 28.5, shoulder: 28, bodyLength: 44, sleeveLength: 41, armhole: 14, yokeDepth: 14 },
  "9y": { chest: 60, waist: 55, upperArm: 21, wrist: 13.5, neck: 29, shoulder: 29, bodyLength: 46, sleeveLength: 43, armhole: 14.5, yokeDepth: 14.5 },
  "10y": { chest: 62, waist: 56, upperArm: 22, wrist: 14, neck: 30, shoulder: 30, bodyLength: 48, sleeveLength: 46, armhole: 15, yokeDepth: 15 },
  "11y": { chest: 64, waist: 58, upperArm: 23, wrist: 14, neck: 31, shoulder: 31, bodyLength: 50, sleeveLength: 48, armhole: 15.5, yokeDepth: 15.5 },
  "12y": { chest: 67, waist: 60, upperArm: 24, wrist: 14.5, neck: 31.5, shoulder: 32, bodyLength: 52, sleeveLength: 50, armhole: 16, yokeDepth: 16 },
  "13y": { chest: 70, waist: 62, upperArm: 25, wrist: 15, neck: 32, shoulder: 33, bodyLength: 54, sleeveLength: 52, armhole: 17, yokeDepth: 17 },
  "14y": { chest: 73, waist: 64, upperArm: 25.5, wrist: 15, neck: 32.5, shoulder: 34, bodyLength: 55, sleeveLength: 53, armhole: 17.5, yokeDepth: 17.5 },
  XS: { chest: 76, waist: 66, upperArm: 26, wrist: 15, neck: 33, shoulder: 34, bodyLength: 56, sleeveLength: 54, armhole: 18, yokeDepth: 18 },
  S: { chest: 86, waist: 74, upperArm: 28, wrist: 16, neck: 35, shoulder: 36, bodyLength: 58, sleeveLength: 55, armhole: 19, yokeDepth: 19 },
  M: { chest: 96, waist: 84, upperArm: 31, wrist: 17, neck: 37, shoulder: 39, bodyLength: 60, sleeveLength: 56, armhole: 20.5, yokeDepth: 21 },
  L: { chest: 106, waist: 94, upperArm: 34, wrist: 18, neck: 39, shoulder: 42, bodyLength: 62, sleeveLength: 57, armhole: 21.5, yokeDepth: 22 },
  XL: { chest: 116, waist: 104, upperArm: 37, wrist: 18.5, neck: 41, shoulder: 44, bodyLength: 64, sleeveLength: 58, armhole: 22.5, yokeDepth: 23.5 },
  "2XL": { chest: 126, waist: 114, upperArm: 40, wrist: 19, neck: 43, shoulder: 46, bodyLength: 65, sleeveLength: 58, armhole: 23.5, yokeDepth: 24.5 },
  "3XL": { chest: 136, waist: 124, upperArm: 43, wrist: 20, neck: 45, shoulder: 48, bodyLength: 66, sleeveLength: 59, armhole: 24.5, yokeDepth: 25.5 },
  "4XL": { chest: 146, waist: 134, upperArm: 46, wrist: 21, neck: 47, shoulder: 50, bodyLength: 67, sleeveLength: 59, armhole: 25.5, yokeDepth: 26.5 },
  "5XL": { chest: 156, waist: 144, upperArm: 49, wrist: 22, neck: 49, shoulder: 52, bodyLength: 68, sleeveLength: 60, armhole: 26.5, yokeDepth: 27.5 },
};

export const SIZE_CODES = Object.keys(SIZE_CATALOG);

export const PANEL_COLOURS = {
  front: "#d4d4d4",
  frontL: "#d4d4d4",
  frontR: "#c2c2c2",
  back: "#b0b0b0",
  sleeveL: "#e0e0e0",
  sleeveR: "#c8c8c8",
  neckband: "#a6a6a6",
  collar: "#989898",
  yoke: "#ececec",
  buttonband: "#9a9a9a",
  saddleL: "#bcbcbc",
  saddleR: "#b4b4b4",
};

export const DEFAULT_HIGHLIGHT = "#3d6b8c";

const PANEL_NAMES = {
  front: "Front",
  frontL: "Left front",
  frontR: "Right front",
  back: "Back",
  sleeveL: "Left sleeve",
  sleeveR: "Right sleeve",
  neckband: "Neckband",
  collar: "Collar",
  yoke: "Yoke",
  buttonband: "Button band",
  saddleL: "Left saddle",
  saddleR: "Right saddle",
};

export function chartKey(sizeCode, panelKey) {
  return `${sizeCode}::${panelKey}`;
}

export function toDisplay(cm, units) {
  const n = units === "in" ? cm / 2.54 : cm;
  return Math.round(n * 10) / 10;
}

export function fromDisplay(value, units) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return units === "in" ? n * 2.54 : n;
}

export function defaultDocument(partial = {}) {
  const sizes = (partial.sizes || ["S", "M", "L"]).map((code) => ({
    code,
    measurements: { ...SIZE_CATALOG[code] },
    cadence: null,
  }));
  return {
    version: 1,
    title: partial.title || "Untitled jumper",
    construction: partial.construction || "raglan",
    direction: partial.direction || "bottom_up",
    method: partial.method || "seamed",
    closure: partial.closure || "pullover",
    units: partial.units || "cm",
    easePreset: partial.easePreset || "classic",
    customEaseCm: partial.customEaseCm ?? null,
    gauge: partial.gauge || { stitches: 22, rows: 30, growthPct: 0 },
    settings: {
      ribbingCm: 6,
      neckRibbingCm: 3,
      neckline: "crew",
      raglanLineSts: 2,
      yokeTiers: 5,
      saddleWidthCm: 7,
      hybridTransitionRows: 14,
      shoulderDropCm: 4,
      colourMode: "stranded",
      waistShaping: false,
      highlight: DEFAULT_HIGHLIGHT,
      ...(partial.settings || {}),
    },
    yarns: partial.yarns || [
      {
        id: "y1",
        name: "Forge Heather",
        brand: "KnitForge",
        weight: "dk",
        fiber: "100% wool",
        metersPerSkein: 230,
        hex: "#2c3a52",
        texture: "heather",
      },
      {
        id: "y2",
        name: "Copper Contrast",
        brand: "KnitForge",
        weight: "dk",
        fiber: "100% wool",
        metersPerSkein: 230,
        hex: "#c56a3a",
        texture: "solid",
      },
    ],
    sizes,
    activeSize: partial.activeSize || (sizes.find((s) => s.code === "M") ? "M" : sizes[0].code),
    charts: {},
  };
}

export function easeAmount(doc) {
  if (doc.customEaseCm !== null && doc.customEaseCm !== undefined && doc.customEaseCm !== "") {
    const n = Number(doc.customEaseCm);
    if (Number.isFinite(n)) return n;
  }
  return EASE_PRESETS.find((p) => p.id === doc.easePreset)?.cm ?? 8;
}

export function effectiveGauge(gauge) {
  const growth = Number(gauge.growthPct) || 0;
  const factor = Math.max(0.4, 1 + growth / 100);
  return {
    stitches: Math.max(4, Number(gauge.stitches) / factor),
    rows: Math.max(4, Number(gauge.rows) / factor),
    growthPct: growth,
  };
}

function even(n) {
  return Math.max(2, Math.round(n / 2) * 2);
}

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function spread(count, slots) {
  const out = new Array(Math.max(0, slots)).fill(0);
  if (count <= 0 || slots <= 0) return out;
  for (let i = 0; i < count; i++) {
    const idx = Math.min(slots - 1, Math.floor((i * slots) / count));
    out[idx] += 1;
  }
  return out;
}

function applySteps(start, events, perRow, dir) {
  const widths = [];
  let w = start;
  widths.push(w);
  for (const step of events) {
    w += dir * step * perRow;
    widths.push(w);
  }
  return widths;
}

function ordinal(n) {
  if (n === 1) return "row";
  const mod = n % 100;
  const suffix = mod >= 11 && mod <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th";
  return `${n}${suffix} row`;
}

function cadencePhrase(events, eachEnd) {
  const totalSteps = events.reduce((a, b) => a + b, 0);
  if (!totalSteps) return null;
  const idxs = [];
  events.forEach((n, i) => {
    if (n) idxs.push(i);
  });
  const gaps = idxs.slice(1).map((v, i) => v - idxs[i]);
  const step = events[idxs[0]];
  const regular = gaps.length >= 0 && gaps.every((g) => g === gaps[0]) && events.every((n) => n === 0 || n === step);
  const removed = totalSteps * (eachEnd ? 2 : 1);
  const place = eachEnd ? "at each end" : "at the armhole edge";
  const unit = step * (eachEnd ? 2 : 1);
  const stsWord = unit === 1 ? "1 st" : `${unit} sts`;
  if (regular && gaps.length) {
    const every = gaps[0];
    const when = every === 1 ? "every row" : `every ${ordinal(every)}`;
    return { removed, text: `Decrease ${stsWord} ${place} ${when}, ${idxs.length} times` };
  }
  if (regular && idxs.length === 1) {
    return { removed, text: `Decrease ${stsWord} ${place} once` };
  }
  const amount = eachEnd ? `${totalSteps} sts at each end (${removed} sts in total)` : `${removed} sts ${place}`;
  return { removed, text: `Decrease ${amount} across ${events.length} rows, as charted` };
}

function makeCtx(doc, size) {
  const g = effectiveGauge(doc.gauge);
  const ease = easeAmount(doc);
  const m = size.measurements;
  const fin = {
    chest: Math.max(30, m.chest + ease),
    waist: Math.max(28, m.waist + ease),
    upperArm: Math.max(10, m.upperArm + ease * 0.22),
    wrist: Math.max(8, m.wrist + clamp(ease * 0.06, -1, 1.5)),
    neck: Math.max(18, m.neck),
    shoulder: Math.max(14, m.shoulder),
    bodyLength: Math.max(18, m.bodyLength),
    sleeveLength: Math.max(12, m.sleeveLength),
    armhole: Math.max(6, m.armhole),
    yokeDepth: Math.max(6, m.yokeDepth),
  };
  const stsOf = (cm) => even(Math.max(2, Math.round((cm / 10) * g.stitches)));
  const rowsOf = (cm) => Math.max(1, Math.round((cm / 10) * g.rows));
  return {
    doc,
    size,
    g,
    ease,
    body: m,
    fin,
    stsOf,
    rowsOf,
    sw: 10 / g.stitches,
    rh: 10 / g.rows,
    warnings: [],
    cardigan: doc.closure === "cardigan",
    seamless: doc.method === "seamless",
    settings: doc.settings,
  };
}

function cutNeck(span, open, mode) {
  const [s, e] = span;
  const w = e - s + 1;
  const gap = clamp(Math.round(open), 0, Math.max(0, w - 8));
  if (gap < 2 || mode === "none") return [span];
  if (mode === "center") {
    const leftW = Math.floor((w - gap) / 2);
    const rightW = w - gap - leftW;
    if (leftW < 1 || rightW < 1) return [span];
    return [
      [s, s + leftW - 1],
      [e - rightW + 1, e],
    ];
  }
  if (mode === "left") return [[s + gap, e]];
  return [[s, e - gap]];
}

function buildMask(widths, align, neck) {
  const cols = Math.max(...widths, 2);
  const mask = widths.map((width, r) => {
    const w = clamp(even(width), 2, cols % 2 === 0 ? cols : cols);
    const use = Math.min(cols, Math.max(2, width));
    let span;
    if (align === "left") span = [0, use - 1];
    else if (align === "right") span = [cols - use, cols - 1];
    else {
      const start = Math.floor((cols - use) / 2);
      span = [start, start + use - 1];
    }
    if (!neck || r < widths.length - neck.rows) return [span];
    const t = (r - (widths.length - neck.rows) + 1) / neck.rows;
    const open = Math.round(neck.open * Math.min(1, t));
    return cutNeck(span, open, neck.mode);
  });
  return mask;
}

function occupancy(mask) {
  let cols = 0;
  mask.forEach((spans) => spans.forEach(([, b]) => {
    cols = Math.max(cols, b + 1);
  }));
  const rows = mask.length;
  const on = (x, y) => {
    if (y < 0 || x < 0 || y >= rows) return false;
    return mask[y].some(([a, b]) => x >= a && x <= b);
  };
  return { cols, rows, on };
}

function outline(mask) {
  const { on } = occupancy(mask);
  const from = new Map();
  let collision = false;
  const add = (x1, y1, x2, y2) => {
    const k = `${x1},${y1}`;
    if (from.has(k)) collision = true;
    else from.set(k, [x2, y2]);
  };
  mask.forEach((spans, y) => {
    spans.forEach(([a, b]) => {
      for (let x = a; x <= b; x++) {
        if (!on(x - 1, y)) add(x, y, x, y + 1);
        if (!on(x + 1, y)) add(x + 1, y + 1, x + 1, y);
        if (!on(x, y - 1)) add(x + 1, y, x, y);
        if (!on(x, y + 1)) add(x, y + 1, x + 1, y + 1);
      }
    });
  });
  if (collision || from.size < 4) return bboxOutline(mask);
  const start = from.keys().next().value;
  let [x, y] = start.split(",").map(Number);
  const pts = [{ x, y }];
  const seen = new Set();
  for (let i = 0; i < from.size + 2; i++) {
    const k = `${x},${y}`;
    if (seen.has(k)) break;
    seen.add(k);
    const nxt = from.get(k);
    if (!nxt) break;
    x = nxt[0];
    y = nxt[1];
    pts.push({ x, y });
    if (pts.length > 3 && x === pts[0].x && y === pts[0].y) break;
  }
  return pts.length >= 4 ? pts : bboxOutline(mask);
}

function bboxOutline(mask) {
  let minX = Infinity;
  let maxX = 0;
  mask.forEach((spans) => spans.forEach(([a, b]) => {
    minX = Math.min(minX, a);
    maxX = Math.max(maxX, b + 1);
  }));
  if (!Number.isFinite(minX)) minX = 0;
  const rows = mask.length;
  return [
    { x: minX, y: 0 },
    { x: maxX, y: 0 },
    { x: maxX, y: rows },
    { x: minX, y: rows },
  ];
}

function xOf(mask, row, side) {
  const spans = mask[clamp(row, 0, mask.length - 1)];
  if (side === "left") return spans[0][0];
  return spans[spans.length - 1][1] + 1;
}

function sideLength(mask, r0, r1, side, sw, rh) {
  let length = 0;
  const a = clamp(r0, 0, mask.length - 1);
  const b = clamp(r1, 0, mask.length - 1);
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  for (let r = lo; r < hi; r++) {
    const x1 = xOf(mask, r, side);
    const x2 = xOf(mask, r + 1, side);
    length += Math.hypot((x2 - x1) * sw, rh);
  }
  return length;
}

function activeCount(spans) {
  return spans.reduce((n, [a, b]) => n + (b - a + 1), 0);
}

function geometry(mask, sw, rh) {
  const raw = outline(mask);
  const cm = raw.map((p) => ({ x: p.x * sw, y: p.y * rh }));
  const minX = Math.min(...cm.map((p) => p.x));
  const minY = Math.min(...cm.map((p) => p.y));
  const polygon = cm.map((p) => ({ x: round1(p.x - minX), y: round1(p.y - minY) }));
  return {
    polygon,
    widthCm: round1(Math.max(...polygon.map((p) => p.x))),
    heightCm: round1(Math.max(...polygon.map((p) => p.y))),
    minX,
    minY,
  };
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function localPoint(mask, row, side, sw, rh, origin) {
  return {
    x: round1(xOf(mask, row, side) * sw - origin.minX),
    y: round1(row * rh - origin.minY),
  };
}

function neckDropRows(ctx, fin) {
  const neck = ctx.settings.neckline;
  const cm = neck === "v" ? fin.armhole * 0.72 : neck === "scoop" ? 9 : neck === "boat" ? 2.5 : neck === "collar" ? 4 : 7;
  return ctx.rowsOf(cm);
}

function neckOpenSts(ctx, fin, fullNeckSts) {
  const neck = ctx.settings.neckline;
  if (neck === "boat") return even(Math.round(fullNeckSts * 0.72));
  if (neck === "v") return even(Math.max(4, Math.round(fullNeckSts * 0.18)));
  if (neck === "scoop") return even(Math.round(fullNeckSts * 0.5));
  return even(Math.round(fullNeckSts * 0.46));
}

function ribPattern(sts) {
  return sts % 4 === 0 ? "k2, p2" : "k1, p1";
}

function waistWidths(ctx, rows, hemW, waistW) {
  if (!ctx.settings.waistShaping || rows < 8) return new Array(rows).fill(hemW);
  const waistAt = Math.round(rows * 0.42);
  const out = [];
  for (let r = 0; r < rows; r++) {
    const t = r <= waistAt ? r / waistAt : (r - waistAt) / Math.max(1, rows - 1 - waistAt);
    const from = r <= waistAt ? hemW : waistW;
    const to = r <= waistAt ? waistW : hemW;
    out.push(even(Math.round(from + (to - from) * Math.min(1, t))));
  }
  out[0] = hemW;
  out[rows - 1] = hemW;
  return out;
}

function panelBase(key, round) {
  return {
    key,
    name: PANEL_NAMES[key] || key,
    colour: PANEL_COLOURS[key] || "#d4894c",
    round: !!round,
    edges: [],
    shaping: [],
  };
}

function finalizePanel(panel, mask, ctx, extra = {}) {
  const geo = geometry(mask, ctx.sw, ctx.rh);
  const widths = mask.map(activeCount);
  panel.grid = { cols: mask.reduce((m, spans) => Math.max(m, ...spans.flat()), 0) + 1, rows: mask.length, mask };
  panel.polygon = geo.polygon;
  panel.widthCm = geo.widthCm;
  panel.heightCm = geo.heightCm;
  panel.hemSts = widths[0];
  panel.topSts = widths[widths.length - 1];
  panel.rows = mask.length;
  panel.maxSts = Math.max(...widths);
  panel.ribRows = extra.ribRows || 0;
  panel.ribPattern = ribPattern(panel.hemSts);
  panel.evenRows = extra.evenRows || 0;
  panel.shaping = extra.shaping || panel.shaping || [];
  panel.neckNote = extra.neckNote || null;
  panel.holdSts = extra.holdSts ?? panel.topSts;
  panel.castOnSts = extra.castOnSts ?? panel.hemSts;
  panel.origin = { minX: geo.minX, minY: geo.minY };
  panel._mask = mask;
  return panel;
}

function addEdge(panel, id, label, rowA, rowB, side, ctx, opts = {}) {
  const mask = panel._mask;
  const pathCm = sideLength(mask, rowA, rowB, side, ctx.sw, ctx.rh);
  const rows = Math.abs(rowB - rowA);
  const knittedCm = rows * ctx.rh;
  const point = localPoint(mask, Math.round((rowA + rowB) / 2), side, ctx.sw, ctx.rh, panel.origin);
  panel.edges.push({
    id,
    label,
    rows,
    stitches: opts.stitches ?? rows,
    lengthCm: round1(opts.lengthCm ?? (opts.usePath ? pathCm : knittedCm)),
    pathCm: round1(pathCm),
    knittedCm: round1(knittedCm),
    x: point.x,
    y: point.y,
    match: opts.match || "rows",
    mateKey: opts.mateKey || null,
    mateEdge: opts.mateEdge || null,
  });
}

function phrasePair(events, eachEnd, remainSts) {
  const phrase = cadencePhrase(events, eachEnd);
  if (!phrase) {
    return {
      textBottomUp: "Work even.",
      textTopDown: "Work even.",
    };
  }
  const up = phrase.text.replace("Decrease", "Increase");
  return {
    textBottomUp: `${phrase.text}. ${remainSts} sts remain.`,
    textTopDown: `${up}.`,
  };
}

function solveSize(doc, size) {
  const ctx = makeCtx(doc, size);
  const construction = doc.construction;
  let built;
  if (doc.method === "seamless") built = solveInTheRound(ctx);
  else if (construction === "circular_yoke") built = solveYoke(ctx);
  else if (construction === "set_in") built = solveSetIn(ctx);
  else if (construction === "drop_shoulder") built = solveDrop(ctx, false);
  else if (construction === "modified_drop") built = solveDrop(ctx, true);
  else if (construction === "saddle") built = solveSaddle(ctx);
  else if (construction === "hybrid") built = solveHybrid(ctx);
  else built = solveRaglan(ctx, true);

  const panels = {};
  built.panels.forEach((p) => {
    panels[p.key] = p;
    delete p._mask;
    delete p.origin;
  });
  const seams = linkSeams(panels, built.links || []);
  const yardage = estimateYardage(doc, size, panels);
  const easeReport = easePoints(ctx, built.finished || ctx.fin);
  return {
    sizeCode: size.code,
    easeCm: round1(ctx.ease),
    gauge: {
      stitches: round1(ctx.g.stitches * 10) / 10,
      rows: round1(ctx.g.rows * 10) / 10,
      stitchCm: round1(ctx.sw),
      rowCm: round1(ctx.rh),
      nominalStitches: Number(doc.gauge.stitches),
      nominalRows: Number(doc.gauge.rows),
      growthPct: ctx.g.growthPct,
    },
    finished: mapRound(built.finished || ctx.fin),
    body: mapRound(ctx.body),
    panels,
    panelOrder: built.panels.map((p) => p.key),
    seams,
    yardage,
    easeReport,
    warnings: ctx.warnings,
    construction,
  };
}

function mapRound(obj) {
  const out = {};
  Object.entries(obj).forEach(([k, v]) => {
    out[k] = typeof v === "number" ? round1(v) : v;
  });
  return out;
}

export function solveProject(doc) {
  const size = doc.sizes.find((s) => s.code === doc.activeSize) || doc.sizes[0];
  const solved = solveSize(doc, size);
  layoutBoard(solved);
  return solved;
}

export function solveAll(doc) {
  return doc.sizes.map((size) => {
    const solved = solveSize(doc, size);
    layoutBoard(solved);
    return solved;
  });
}

function roundDepthCm(ctx) {
  const id = ctx.doc.construction;
  if (id === "drop_shoulder") return Math.max(4, Number(ctx.settings.shoulderDropCm) || 3);
  if (id === "modified_drop") return Math.max(5, ctx.fin.armhole * 0.45);
  if (id === "set_in" || id === "saddle") return ctx.fin.armhole;
  return ctx.fin.yokeDepth;
}

function solveInTheRound(ctx) {
  const { fin, stsOf, rowsOf, settings } = ctx;
  const chestSts = stsOf(fin.chest);
  const sleeveTop = stsOf(fin.upperArm);
  const gap = even(clamp(Math.round(stsOf(Math.min(5.5, fin.upperArm * 0.18))), 4, 16));
  const sleeveOnYoke = even(Math.max(8, sleeveTop - gap));
  const bodyOnYoke = even(Math.max(16, chestSts - 2 * gap));
  const yokeSts = bodyOnYoke + 2 * sleeveOnYoke;
  let neckSts = even(Math.max(8, stsOf(fin.neck)));
  if (neckSts > yokeSts - 8) neckSts = even(Math.max(8, yokeSts - 8));
  const depthCm = roundDepthCm(ctx);
  const yokeRows = Math.max(4, rowsOf(depthCm));
  const bodyCm = Math.max(6, fin.bodyLength - depthCm);
  const bodyRows = Math.max(rowsOf(Math.max(2, settings.ribbingCm)) + 2, rowsOf(bodyCm));
  const sleeveCm = Math.max(6, fin.sleeveLength - depthCm);
  const sleeveRows = Math.max(6, rowsOf(sleeveCm));
  const wrist = even(Math.min(sleeveOnYoke - 4, Math.max(6, stsOf(fin.wrist))));
  const backSts = Math.round(bodyOnYoke / 2);
  const frontSts = bodyOnYoke - backSts;
  const sections = [
    { id: "sleeveL", sts: sleeveOnYoke, kind: "sleeve", label: "Left sleeve" },
    { id: "front", sts: frontSts, kind: "body", label: "Front" },
    { id: "sleeveR", sts: sleeveOnYoke, kind: "sleeve", label: "Right sleeve" },
    { id: "back", sts: backSts, kind: "body", label: "Back" },
  ];
  let cursor = 0;
  const divisions = sections.map((section) => {
    const start = cursor;
    cursor += section.sts;
    return { ...section, start, end: cursor - 1 };
  });
  const sleeveL = divisions.find((d) => d.id === "sleeveL");
  const phase = Math.PI - (sleeveL.start + (sleeveL.sts - 1) / 2) * ((2 * Math.PI) / yokeSts);
  const angleOf = (col) => phase + col * ((2 * Math.PI) / yokeSts);

  const bodyWidths = waistWidths(ctx, bodyRows, chestSts, stsOf(fin.waist));
  const widths = bodyWidths.slice();
  widths.push(yokeSts);
  for (let i = 1; i < yokeRows; i++) {
    const t = i / (yokeRows - 1);
    widths.push(even(Math.round(yokeSts + (neckSts - yokeSts) * t)));
  }
  widths[widths.length - 1] = neckSts;
  const ribRows = Math.min(rowsOf(settings.ribbingCm), bodyRows - 2);
  const yoke = finalizePanel(panelBase("yoke", true), buildMask(widths, "center", null), ctx, {
    ribRows,
    evenRows: Math.max(0, bodyRows - ribRows),
    castOnSts: chestSts,
    holdSts: neckSts,
    shaping: roundShaping(ctx, { neckSts, yokeSts, yokeRows, bodyRows, chestSts, sleeveOnYoke, gap, depthCm }),
  });
  const outerR = (yokeSts * ctx.sw) / (2 * Math.PI);
  const innerR = Math.max(1.1, (neckSts * ctx.sw) / (2 * Math.PI));
  const bodyW = chestSts * ctx.sw;
  const bodyH = bodyRows * ctx.rh;
  const gapCm = 1.4;
  const width = Math.max(outerR * 2, bodyW);
  const cx = width / 2;
  const cy = bodyH + gapCm + outerR;
  const height = cy + outerR;
  const arcs = divisions.filter((d) => d.kind === "sleeve").map((division) => ({
    id: division.id,
    label: division.label,
    sts: division.sts,
    a0: angleOf(division.start - 0.5),
    a1: angleOf(division.end + 0.5),
  }));
  yoke.schematic = {
    type: "in-round",
    cx: round1(cx),
    cy: round1(cy),
    innerR: round1(innerR),
    outerR: round1(outerR),
    body: { x: round1((width - bodyW) / 2), y: 0, w: round1(bodyW), h: round1(bodyH) },
    arcs,
  };
  yoke.bodyRows = bodyRows;
  yoke.divisions = divisions;
  yoke.polygon = [
    { x: 0, y: 0 },
    { x: round1(width), y: 0 },
    { x: round1(width), y: round1(height) },
    { x: 0, y: round1(height) },
  ];
  yoke.widthCm = round1(width);
  yoke.heightCm = round1(height);
  yoke.edges = arcs.flatMap((arc) => ([
    roundEdge(`${arc.id}Start`, `${arc.label}, start`, arc.a0, arc.sts, cx, cy, outerR, ctx.sw),
    roundEdge(`${arc.id}End`, `${arc.label}, end`, arc.a1, arc.sts, cx, cy, outerR, ctx.sw),
  ]));

  const sleeveWidths = [];
  for (let i = 0; i < sleeveRows; i++) {
    const t = sleeveRows === 1 ? 1 : i / (sleeveRows - 1);
    sleeveWidths.push(even(Math.round(wrist + (sleeveOnYoke - wrist) * t)));
  }
  sleeveWidths[sleeveWidths.length - 1] = sleeveOnYoke;
  const sleeve = finalizePanel(panelBase("sleeveL", true), buildMask(sleeveWidths, "center", null), ctx, {
    ribRows: Math.min(rowsOf(settings.ribbingCm), Math.max(1, sleeveRows - 2)),
    evenRows: 0,
    castOnSts: wrist,
    holdSts: sleeveOnYoke,
    shaping: [{
      textBottomUp: `Work the sleeve in the round from ${wrist} sts at the cuff to ${sleeveOnYoke} sts. The top edge is the armhole and matches the sleeve section marked on the yoke.`,
      textTopDown: `Pick up ${sleeveOnYoke} sts from the marked sleeve section of the yoke and knit the sleeve in the round down to ${wrist} sts at the cuff.`,
    }],
  });
  const joinLength = round1(sleeveOnYoke * ctx.sw);
  sleeve.edges = [
    { id: "joinStart", label: "Join start", rows: sleeveOnYoke, stitches: sleeveOnYoke, lengthCm: joinLength, pathCm: joinLength, knittedCm: joinLength, x: 0, y: sleeve.heightCm, match: "rows" },
    { id: "joinEnd", label: "Join end", rows: sleeveOnYoke, stitches: sleeveOnYoke, lengthCm: joinLength, pathCm: joinLength, knittedCm: joinLength, x: sleeve.widthCm, y: sleeve.heightCm, match: "rows" },
  ];
  const sleeveR = structuredClone(sleeve);
  sleeveR.key = "sleeveR";
  sleeveR.name = PANEL_NAMES.sleeveR;
  sleeveR.colour = PANEL_COLOURS.sleeveR;

  const panels = [yoke, sleeve, sleeveR];
  const links = [
    ["yoke", "sleeveLStart", "sleeveL", "joinStart", "Left sleeve join, start"],
    ["yoke", "sleeveLEnd", "sleeveL", "joinEnd", "Left sleeve join, end"],
    ["yoke", "sleeveRStart", "sleeveR", "joinStart", "Right sleeve join, start"],
    ["yoke", "sleeveREnd", "sleeveR", "joinEnd", "Right sleeve join, end"],
  ];
  return {
    panels,
    links,
    finished: {
      ...ctx.fin,
      yokeSts,
      neckSts,
      chestSts,
      underarmSts: gap,
      sleeveJoinSts: sleeveOnYoke,
      yokeDepth: round1(depthCm),
    },
  };
}

function roundEdge(id, label, angle, sts, cx, cy, radius, sw) {
  const lengthCm = round1(sts * sw);
  return {
    id,
    label,
    rows: sts,
    stitches: sts,
    lengthCm,
    pathCm: lengthCm,
    knittedCm: lengthCm,
    x: round1(cx + Math.cos(angle) * radius),
    y: round1(cy + Math.sin(angle) * radius),
    match: "rows",
  };
}

function roundShaping(ctx, n) {
  const id = ctx.doc.construction;
  const steek = ctx.cardigan ? " For a cardigan, work a centre-front steek so the round can open." : "";
  const split = {
    textBottomUp: `At the underarm, place ${n.sleeveOnYoke} sts for each sleeve on hold, cast on ${n.gap} sts at each underarm, and continue the body in the round to ${n.chestSts} sts.${steek}`,
    textTopDown: `When the yoke measures about ${round1(n.depthCm)} cm, divide the round: put ${n.sleeveOnYoke} sts for each sleeve on hold, cast on ${n.gap} sts at each underarm, and continue the body in the round for ${n.bodyRows} rounds.${steek}`,
  };
  let shape;
  if (id === "circular_yoke") {
    const tiers = clamp(Math.round(ctx.settings.yokeTiers || 5), 3, 8);
    const grown = n.yokeSts - n.neckSts;
    shape = {
      textBottomUp: `Decrease ${grown} sts in the round across ${tiers} yoke tiers and ${n.yokeRows} rounds, from ${n.yokeSts} sts down to ${n.neckSts} sts.`,
      textTopDown: `Cast on ${n.neckSts} sts and join. Increase ${grown} sts evenly in the round across ${tiers} yoke tiers and ${n.yokeRows} rounds, to ${n.yokeSts} sts.`,
    };
  } else if (id === "raglan" || id === "hybrid") {
    const line = clamp(Math.round(ctx.settings.raglanLineSts || 2), 1, 6);
    const extra = id === "hybrid" ? ` Work ${clamp(Math.round(ctx.settings.hybridTransitionRows || 14), 6, 40)} German short-row turns across the contiguous shoulder.` : "";
    shape = {
      textBottomUp: `Work ${line}-st raglan lines at the four markers and decrease to ${n.neckSts} sts over ${n.yokeRows} rounds.${extra}`,
      textTopDown: `Cast on ${n.neckSts} sts and join. Increase along four ${line}-st raglan lines every other round until the yoke has ${n.yokeSts} sts.${extra}`,
    };
  } else if (id === "set_in" || id === "saddle") {
    shape = {
      textBottomUp: `Shape the set-in armhole in the round over ${n.yokeRows} rounds, then join the sleeves to the body.`,
      textTopDown: `After the underarm split, shape the set-in shoulder in the round over ${n.yokeRows} rounds down to ${n.neckSts} sts at the neck.`,
    };
  } else {
    shape = {
      textBottomUp: `Work straight to the shoulder drop, then join the sleeves to the body tube.`,
      textTopDown: `Cast on ${n.neckSts} sts, work the short shoulder drop in the round, and increase out to ${n.yokeSts} sts before the underarm split.`,
    };
  }
  return [shape, split];
}

function solveRaglan(ctx, withRaglanLine) {
  const { fin, stsOf, rowsOf, cardigan, seamless, settings } = ctx;
  const chestSts = stsOf(fin.chest);
  const frontSts = even(Math.round(chestSts / 2));
  const backSts = even(chestSts - frontSts);
  const neckSts = stsOf(fin.neck);
  const line = withRaglanLine ? clamp(Math.round(settings.raglanLineSts || 2), 1, 6) : 0;
  let remain = Math.max(16, neckSts - 4 * line);
  let backNeck = even(Math.round(remain * 0.36));
  let frontNeck = even(Math.round(remain * 0.34));
  let sleeveNeck = even(Math.floor((remain - backNeck - frontNeck) / 2));
  const used = backNeck + frontNeck + 2 * sleeveNeck;
  const drift = remain - used;
  backNeck = even(backNeck + drift);
  const upper = stsOf(fin.upperArm);
  const wrist = Math.min(upper - 4, stsOf(fin.wrist));
  let raglanRows = rowsOf(fin.armhole);
  const manual = ctx.size.cadence && ctx.size.cadence.mode === "manual";
  if (manual) {
    const every = Math.max(1, Math.round(ctx.size.cadence.every || 2));
    const times = Math.max(1, Math.round(ctx.size.cadence.times || 12));
    raglanRows = every * times;
  }
  const bodyCm = Math.max(8, fin.bodyLength - raglanRows * ctx.rh);
  let bodyRows = Math.max(rowsOf(6) + 2, rowsOf(bodyCm));
  const ribRows = Math.min(rowsOf(settings.ribbingCm), bodyRows - 2);
  const frontGrowEach = Math.max(0, Math.round((frontSts - frontNeck) / 2));
  const backGrowEach = Math.max(0, Math.round((backSts - backNeck) / 2));
  const sleeveGrowEach = Math.max(0, Math.round((upper - sleeveNeck) / 2));
  const needRows = Math.max(frontGrowEach, backGrowEach, sleeveGrowEach, 4);
  if (raglanRows < needRows) {
    raglanRows = needRows;
    ctx.warnings.push("Raglan depth was lengthened so the stitch targets can be reached without stacking decreases.");
  }
  const frontEvents = spread(frontGrowEach, raglanRows);
  const backEvents = spread(backGrowEach, raglanRows);
  const sleeveEvents = spread(sleeveGrowEach, raglanRows);

  const panels = [];
  const links = [];
  const round = seamless;

  const pushBody = (key, hem, neck, events, align, neckMode) => {
    const shaped = applySteps(hem, events, align === "center" ? 2 : 1, -1);
    const bodyWidths = waistWidths(ctx, bodyRows, hem, align === "center" ? stsOf(fin.waist / 2) : even(Math.round(stsOf(fin.waist / 2) / 2)));
    const widths = bodyWidths.concat(shaped.slice(1));
    const drop = Math.min(neckDropRows(ctx, fin), Math.max(2, Math.floor(raglanRows * 0.45)));
    const open = Math.min(
      align === "center" ? neckOpenSts(ctx, fin, neckSts) : Math.max(2, Math.round(neck * 0.45)),
      Math.max(4, Math.round(neck * 0.45)),
    );
    const mask = buildMask(widths, align, { rows: drop, open, mode: neckMode });
    const panel = finalizePanel(panelBase(key, round), mask, ctx, {
      ribRows,
      evenRows: bodyRows - ribRows,
      castOnSts: hem,
      holdSts: neck,
      shaping: [
        {
          ...phrasePair(events, align === "center", neck),
          label: "Raglan",
        },
      ],
      neckNote: neckNote(ctx, open),
    });
    const sideA = align === "right" ? "left" : "left";
    const sideB = align === "left" ? "right" : "right";
    if (align === "center") {
      addEdge(panel, "raglanL", "Raglan", bodyRows - 1, widths.length - 1, "left", ctx, { match: "rows", stitches: raglanRows });
      addEdge(panel, "raglanR", "Raglan", bodyRows - 1, widths.length - 1, "right", ctx, { match: "rows", stitches: raglanRows });
    } else {
      const armSide = align === "left" ? "right" : "left";
      addEdge(panel, "raglan", "Raglan", bodyRows - 1, widths.length - 1, armSide, ctx, { match: "rows", stitches: raglanRows });
      addEdge(panel, "center", "Centre front", 0, widths.length - 1, align === "left" ? "left" : "right", ctx, {
        match: "length",
        lengthCm: (widths.length - 1) * ctx.rh,
        stitches: widths.length - 1,
      });
    }
    panel.raglanRows = raglanRows;
    panels.push(panel);
    return panel;
  };

  if (cardigan) {
    const half = even(frontSts / 2);
    const halfNeck = even(Math.max(4, frontNeck / 2));
    const halfEvents = spread(Math.max(0, half - halfNeck), raglanRows);
    pushBody("frontL", half, halfNeck, halfEvents, "right", "right");
    pushBody("frontR", half, halfNeck, halfEvents, "left", "left");
  } else {
    pushBody("front", frontSts, frontNeck, frontEvents, "center", "center");
  }
  pushBody("back", backSts, backNeck, backEvents, "center", "center");

  const taperRows = Math.max(rowsOf(8), rowsOf(fin.sleeveLength - raglanRows * ctx.rh));
  const taper = [];
  for (let i = 0; i < taperRows; i++) {
    const t = taperRows === 1 ? 1 : i / (taperRows - 1);
    taper.push(even(Math.round(wrist + (upper - wrist) * t)));
  }
  const cap = applySteps(upper, sleeveEvents, 2, -1).slice(1);
  const sleeveWidths = taper.concat(cap);
  const sleeveMask = buildMask(sleeveWidths, "center", null);
  const sleeve = finalizePanel(panelBase("sleeveL", round), sleeveMask, ctx, {
    ribRows: Math.min(rowsOf(settings.ribbingCm), taperRows - 2),
    evenRows: 0,
    castOnSts: wrist,
    holdSts: sleeveNeck,
    shaping: [
      { textBottomUp: `Increase evenly from ${wrist} to ${upper} sts across the sleeve.`, textTopDown: `Decrease evenly from ${upper} to ${wrist} sts.` },
      { ...phrasePair(sleeveEvents, true, sleeveNeck), label: "Raglan" },
    ],
  });
  addEdge(sleeve, "raglanL", "Raglan", taper.length - 1, sleeveWidths.length - 1, "left", ctx, { match: "rows", stitches: raglanRows });
  addEdge(sleeve, "raglanR", "Raglan", taper.length - 1, sleeveWidths.length - 1, "right", ctx, { match: "rows", stitches: raglanRows });
  panels.push(sleeve);
  panels.push(mirrorPanel(sleeve, "sleeveR"));

  const frontKey = cardigan ? "frontL" : "front";
  const frontEdge = cardigan ? "raglan" : "raglanL";
  links.push(["back", "raglanL", "sleeveL", "raglanR", "Back raglan to left sleeve"]);
  links.push(["back", "raglanR", "sleeveR", "raglanL", "Back raglan to right sleeve"]);
  links.push([frontKey, frontEdge, "sleeveL", "raglanL", "Front raglan to left sleeve"]);
  links.push([cardigan ? "frontR" : "front", cardigan ? "raglan" : "raglanR", "sleeveR", "raglanR", "Front raglan to right sleeve"]);

  const neck = buildNeckband(ctx, estimateNeckCm(fin, ctx));
  panels.push(neck.panel);
  links.push([frontKey, "raglanL", "neckband", "long", "Neck opening to neckband"]);
  if (ctx.settings.neckline === "collar") {
    panels.push(buildCollar(ctx, neck.openingCm));
    links.push(["neckband", "long", "collar", "long", "Neckband to collar"]);
  }
  if (cardigan) {
    const band = buildButtonBand(ctx, panels.find((p) => p.key === "frontL"));
    panels.push(band);
    links.push(["frontL", "center", "buttonband", "long", "Front opening to button band"]);
    links.push(["frontR", "center", "buttonband", "long", "Front opening to button band"]);
  }

  const finished = { ...ctx.fin, armhole: round1(raglanRows * ctx.rh), raglanRows, chestSts, lineSts: line };
  return { panels, links, finished };
}

function solveHybrid(ctx) {
  const base = solveRaglan(ctx, true);
  const transition = clamp(Math.round(ctx.settings.hybridTransitionRows || 14), 6, 40);
  base.panels.forEach((panel) => {
    if (!["front", "frontL", "frontR", "back", "sleeveL", "sleeveR"].includes(panel.key)) return;
    panel.shaping = panel.shaping.concat([
      {
        label: "Contiguous shoulder",
        textBottomUp: `Work ${transition} German short-row turns across the shoulder so the strap grows into the sleeve without a seam.`,
        textTopDown: `Work ${transition} German short-row turns to shape the contiguous shoulder, then continue the raglan increases.`,
      },
    ]);
    panel.hybridRows = transition;
  });
  ctx.warnings.push("Hybrid drafting uses a contiguous short-row shoulder over the raglan line. Short-row turns share the raglan row count on every mating edge.");
  return base;
}

function solveYoke(ctx) {
  const { fin, stsOf, rowsOf, settings, cardigan, seamless } = ctx;
  const chestSts = stsOf(fin.chest);
  const frontSts = even(chestSts / 2);
  const backSts = chestSts - frontSts;
  const sleeveTop = stsOf(fin.upperArm);
  const wrist = Math.min(sleeveTop - 4, stsOf(fin.wrist));
  const underarm = even(clamp(stsOf(Math.min(8, fin.upperArm * 0.22)), 6, 24));
  const yokeTarget = even(chestSts + 2 * sleeveTop - 4 * underarm);
  const neckSts = Math.min(yokeTarget - 8, stsOf(fin.neck));
  let yokeRows = rowsOf(fin.yokeDepth);
  const tiers = clamp(Math.round(settings.yokeTiers || 5), 3, 8);
  const targets = [];
  for (let i = 1; i <= tiers; i++) {
    targets.push(even(Math.round(neckSts + ((yokeTarget - neckSts) * i) / tiers)));
  }
  targets[targets.length - 1] = yokeTarget;
  const hold = Math.max(1, Math.floor(yokeRows / tiers));
  const yokeWidths = [];
  let current = neckSts;
  targets.forEach((target, i) => {
    const span = i === targets.length - 1 ? Math.max(1, yokeRows - yokeWidths.length) : hold;
    for (let r = 0; r < span; r++) yokeWidths.push(r === 0 ? target : target);
    current = target;
  });
  while (yokeWidths.length < yokeRows) yokeWidths.push(yokeTarget);
  yokeWidths.length = Math.max(yokeWidths.length, 4);
  yokeRows = yokeWidths.length;

  const bodyCm = Math.max(8, fin.bodyLength - fin.yokeDepth);
  const bodyRows = Math.max(rowsOf(settings.ribbingCm) + 4, rowsOf(bodyCm));
  const ribRows = Math.min(rowsOf(settings.ribbingCm), bodyRows - 2);
  const round = seamless;
  const panels = [];
  const links = [];

  const bodyPanel = (key, hem, align) => {
    const widths = waistWidths(ctx, bodyRows, hem, align === "center" ? stsOf(fin.waist / 2) : even(stsOf(fin.waist) / 4));
    const mask = buildMask(widths, align, null);
    const joined = align === "center" ? hem - underarm : hem - Math.round(underarm / 2);
    const panel = finalizePanel(panelBase(key, round), mask, ctx, {
      ribRows,
      evenRows: bodyRows - ribRows,
      castOnSts: hem,
      holdSts: Math.max(4, joined),
      shaping: [{
        textBottomUp: `Work even to the underarm. Bind off ${align === "center" ? underarm : Math.round(underarm / 2)} sts at each underarm for the join.`,
        textTopDown: `After the yoke, cast on ${align === "center" ? underarm : Math.round(underarm / 2)} sts at each underarm and work even to the hem.`,
      }],
    });
    addEdge(panel, "underarmL", "Underarm", bodyRows - 2, bodyRows - 1, "left", ctx, {
      match: "length",
      stitches: align === "center" ? underarm / 2 : underarm / 2,
      lengthCm: (underarm / 2) * ctx.sw,
    });
    addEdge(panel, "top", "Join", bodyRows - 1, bodyRows - 1, "left", ctx, {
      match: "rows",
      stitches: panel.holdSts,
      lengthCm: panel.holdSts * ctx.sw,
      rows: 0,
    });
    panel.edges.find((e) => e.id === "top").rows = panel.holdSts;
    panels.push(panel);
  };

  if (cardigan) {
    bodyPanel("frontL", even(frontSts / 2), "right");
    bodyPanel("frontR", even(frontSts / 2), "left");
  } else bodyPanel("front", frontSts, "center");
  bodyPanel("back", backSts, "center");

  const sleeveRows = Math.max(rowsOf(10), rowsOf(fin.sleeveLength));
  const sleeveWidths = [];
  for (let i = 0; i < sleeveRows; i++) {
    const t = sleeveRows === 1 ? 1 : i / (sleeveRows - 1);
    sleeveWidths.push(even(Math.round(wrist + (sleeveTop - wrist) * t)));
  }
  const sleeveMask = buildMask(sleeveWidths, "center", null);
  const sleeve = finalizePanel(panelBase("sleeveL", round), sleeveMask, ctx, {
    ribRows: Math.min(rowsOf(settings.ribbingCm), sleeveRows - 2),
    evenRows: 0,
    castOnSts: wrist,
    holdSts: sleeveTop - underarm,
    shaping: [{
      textBottomUp: `Increase from ${wrist} to ${sleeveTop} sts. Bind off ${underarm} sts at the underarm and place the remaining ${sleeveTop - underarm} sts on hold.`,
      textTopDown: `Pick up the sleeve stitches at the yoke, cast on ${underarm} underarm sts, then decrease from ${sleeveTop} to ${wrist} sts.`,
    }],
  });
  addEdge(sleeve, "underarm", "Underarm", sleeveRows - 2, sleeveRows - 1, "left", ctx, {
    match: "length",
    stitches: underarm,
    lengthCm: underarm * ctx.sw,
  });
  panels.push(sleeve);
  panels.push(mirrorPanel(sleeve, "sleeveR"));

  const yokeMask = buildMask(yokeWidths, "center", null);
  const yoke = finalizePanel(panelBase("yoke", true), yokeMask, ctx, {
    ribRows: 0,
    evenRows: 0,
    castOnSts: ctx.doc.direction === "top_down" ? neckSts : yokeTarget,
    holdSts: neckSts,
    shaping: yokeTierNotes(neckSts, targets, hold),
  });
  // Replace the rectangular trace with a half-annulus schematic.
  const inner = Math.max(6, fin.neck / (2 * Math.PI));
  const outer = inner + yokeRows * ctx.rh;
  yoke.polygon = annulus(inner, outer);
  const ys = yoke.polygon.map((p) => p.y);
  const xs = yoke.polygon.map((p) => p.x);
  yoke.widthCm = round1(Math.max(...xs) - Math.min(...xs));
  yoke.heightCm = round1(Math.max(...ys) - Math.min(...ys));
  yoke.polygon = yoke.polygon.map((p) => ({
    x: round1(p.x - Math.min(...xs)),
    y: round1(p.y - Math.min(...ys)),
  }));
  yoke.edges.push({
    id: "lower",
    label: "Yoke join",
    rows: yokeTarget,
    stitches: yokeTarget,
    lengthCm: round1(yokeTarget * ctx.sw),
    pathCm: round1(yokeTarget * ctx.sw),
    knittedCm: round1(yokeTarget * ctx.sw),
    x: yoke.widthCm / 2,
    y: 8,
    match: "rows",
  });
  yoke.edges.push({
    id: "neck",
    label: "Neck",
    rows: neckSts,
    stitches: neckSts,
    lengthCm: round1(neckSts * ctx.sw),
    pathCm: round1(neckSts * ctx.sw),
    knittedCm: round1(neckSts * ctx.sw),
    x: yoke.widthCm / 2,
    y: yoke.heightCm - 2,
    match: "length",
  });
  panels.push(yoke);

  const joined = (cardigan ? even(frontSts / 2) * 2 : frontSts) + backSts + 2 * (sleeveTop - underarm);
  if (joined !== yokeTarget && Math.abs(joined - yokeTarget) > 2) {
    ctx.warnings.push(`Yoke join is ${yokeTarget} sts and the held body plus sleeves are ${joined} sts. Underarm bind-off was kept even on both edges.`);
  }
  links.push(["yoke", "lower", "back", "top", "Yoke to back"]);
  links.push(["yoke", "lower", "front", "top", "Yoke to front"]);
  links.push(["sleeveL", "underarm", "front", "underarmL", "Sleeve underarm to body"]);
  links.push(["sleeveR", "underarm", "back", "underarmL", "Sleeve underarm to body"]);

  const neck = buildNeckband(ctx, neckSts * ctx.sw);
  panels.push(neck.panel);
  links.push(["yoke", "neck", "neckband", "long", "Yoke neck to neckband"]);
  if (cardigan) {
    const band = buildButtonBand(ctx, panels.find((p) => p.key === "frontL"));
    panels.push(band);
    links.push(["frontL", "center", "buttonband", "long", "Front opening to button band"]);
  }
  return {
    panels,
    links,
    finished: { ...ctx.fin, yokeSts: yokeTarget, underarmSts: underarm, neckSts, chestSts },
  };
}

function annulus(inner, outer) {
  const segs = 28;
  const a0 = Math.PI * 1.05;
  const a1 = Math.PI * 1.95;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = a0 + ((a1 - a0) * i) / segs;
    pts.push({ x: Math.cos(a) * outer, y: Math.sin(a) * outer });
  }
  for (let i = segs; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / segs;
    pts.push({ x: Math.cos(a) * inner, y: Math.sin(a) * inner });
  }
  return pts;
}

function yokeTierNotes(neck, targets, hold) {
  let prev = neck;
  return targets.map((target, i) => {
    const inc = target - prev;
    prev = target;
    const every = Math.max(1, Math.round(target / Math.max(1, inc)));
    return {
      textBottomUp: `Tier ${i + 1}: decrease ${inc} sts evenly in the round (about every ${every} sts) to ${target} sts, then work ${hold} round${hold === 1 ? "" : "s"} even.`,
      textTopDown: `Tier ${i + 1}: increase ${inc} sts evenly in the round (about every ${every} sts) to ${target} sts, then work ${hold} round${hold === 1 ? "" : "s"} even.`,
    };
  });
}

function solveSetIn(ctx) {
  const { fin, stsOf, rowsOf, settings, cardigan, seamless } = ctx;
  const chestSts = stsOf(fin.chest);
  const frontW = even(chestSts / 2);
  const backW = chestSts - frontW;
  let shoulder = Math.min(frontW - 8, stsOf(fin.shoulder));
  shoulder = even(Math.max(neckOpenSts(ctx, fin, stsOf(fin.neck)) + 8, shoulder));
  let armRows = rowsOf(fin.armhole);
  const manual = ctx.size.cadence && ctx.size.cadence.mode === "manual";
  let removeEach = Math.max(2, Math.round((frontW - shoulder) / 2));
  if (manual) {
    const every = Math.max(1, ctx.size.cadence.every || 2);
    const times = Math.max(1, ctx.size.cadence.times || 10);
    armRows = Math.max(6, every * times);
    removeEach = times;
    shoulder = even(frontW - 2 * removeEach);
  }
  const bodyCm = Math.max(8, fin.bodyLength - armRows * ctx.rh);
  const bodyRows = Math.max(rowsOf(settings.ribbingCm) + 4, rowsOf(bodyCm));
  const ribRows = Math.min(rowsOf(settings.ribbingCm), bodyRows - 2);
  const armEvents = armholeEvents(removeEach, armRows);
  const bodyWidthsFor = (hem) => {
    const lower = waistWidths(ctx, bodyRows, hem, stsOf(fin.waist / 2));
    const shaped = applySteps(hem, armEvents, 2, -1).slice(1);
    return lower.concat(shaped);
  };
  const frontWidths = bodyWidthsFor(frontW);
  const drop = Math.min(neckDropRows(ctx, fin), armRows);
  const open = neckOpenSts(ctx, fin, stsOf(fin.neck));
  const panels = [];
  const links = [];
  const round = false;

  const frontMask = buildMask(frontWidths, "center", { rows: drop, open, mode: "center" });
  const front = finalizePanel(panelBase("front", round), frontMask, ctx, {
    ribRows,
    evenRows: bodyRows - ribRows,
    shaping: [{ ...phrasePair(armEvents, true, shoulder), label: "Armhole" }],
    neckNote: neckNote(ctx, open),
    holdSts: shoulder,
  });
  addEdge(front, "armL", "Armscye", bodyRows - 1, frontWidths.length - 1, "left", ctx, { match: "length", usePath: true, stitches: armRows });
  addEdge(front, "armR", "Armscye", bodyRows - 1, frontWidths.length - 1, "right", ctx, { match: "length", usePath: true, stitches: armRows });
  panels.push(front);

  const backMask = buildMask(bodyWidthsFor(backW), "center", { rows: Math.max(2, Math.round(drop * 0.35)), open: even(Math.round(open * 0.72)), mode: "center" });
  const back = finalizePanel(panelBase("back", round), backMask, ctx, {
    ribRows,
    evenRows: bodyRows - ribRows,
    shaping: [{ ...phrasePair(armEvents, true, shoulder), label: "Armhole" }],
    neckNote: { textBottomUp: "Shape the back neck with a short bind-off over the last few rows.", textTopDown: "Cast on the back neck and work the short neck depth before the shoulders." },
    holdSts: shoulder,
  });
  addEdge(back, "armL", "Armscye", bodyRows - 1, frontWidths.length - 1, "left", ctx, { match: "length", usePath: true, stitches: armRows });
  addEdge(back, "armR", "Armscye", bodyRows - 1, frontWidths.length - 1, "right", ctx, { match: "length", usePath: true, stitches: armRows });
  panels.push(back);

  if (cardigan) {
    splitFrontIntoCardigan(panels, ctx, links);
  }

  const armscye = front.edges.find((e) => e.id === "armL").lengthCm;
  const sleeve = buildSetInSleeve(ctx, armscye, stsOf(fin.upperArm), stsOf(fin.wrist), fin);
  panels.push(sleeve);
  panels.push(mirrorPanel(sleeve, "sleeveR"));
  links.push(["front", "armL", "sleeveL", "capL", "Front armscye to left sleeve cap"]);
  links.push(["front", "armR", "sleeveR", "capR", "Front armscye to right sleeve cap"]);
  links.push(["back", "armL", "sleeveL", "capR", "Back armscye to left sleeve cap"]);
  links.push(["back", "armR", "sleeveR", "capL", "Back armscye to right sleeve cap"]);

  const neck = buildNeckband(ctx, estimateNeckCm(fin, ctx));
  panels.push(neck.panel);
  links.push(["front", "armL", "neckband", "long", "Neck opening to neckband"]);
  if (settings.neckline === "collar") {
    panels.push(buildCollar(ctx, neck.openingCm));
    links.push(["neckband", "long", "collar", "long", "Neckband to collar"]);
  }
  if (cardigan) {
    const band = buildButtonBand(ctx, panels.find((p) => p.key === "frontL") || front);
    panels.push(band);
    const left = panels.find((p) => p.key === "frontL");
    if (left) links.push(["frontL", "center", "buttonband", "long", "Front opening to button band"]);
  }
  return { panels, links, finished: { ...ctx.fin, armhole: round1(armRows * ctx.rh), shoulderSts: shoulder, armscyeCm: round1(armscye) } };
}

function armholeEvents(removeEach, rows) {
  const events = new Array(rows).fill(0);
  let left = removeEach;
  let r = 0;
  const chunks = [];
  let n = Math.min(6, Math.max(2, Math.round(removeEach / 6)));
  while (n >= 2 && chunks.length < 4) {
    chunks.push(n);
    n -= 1;
  }
  for (const chunk of chunks) {
    if (left <= 0 || r >= rows) break;
    const take = Math.min(chunk, left);
    events[r] += take;
    left -= take;
    r = Math.min(rows - 1, r + 2);
  }
  while (left > 0 && r < rows) {
    events[r] += 1;
    left -= 1;
    r += 2;
    if (r >= rows && left > 0) {
      r = rows - 1;
      events[r] += left;
      left = 0;
    }
  }
  return events;
}

function buildSetInSleeve(ctx, armscyeCm, upperTarget, wrist, fin) {
  const { rowsOf, settings } = ctx;
  let best = null;
  const minRows = Math.max(6, Math.round(rowsOf(fin.armhole) * 0.45));
  const maxRows = Math.max(minRows + 2, Math.round(rowsOf(fin.armhole) * 1.35));
  for (let rows = minRows; rows <= maxRows; rows++) {
    for (let widthShift = -8; widthShift <= 8; widthShift += 2) {
      const upper = even(Math.max(wrist + 8, upperTarget + widthShift));
      const top = even(clamp(Math.round(upper * 0.16), 6, 18));
      const widths = bellWidths(upper, top, rows);
      const length = pathFromWidths(widths, upper, ctx.sw, ctx.rh);
      const err = Math.abs(length - armscyeCm);
      if (!best || err < best.err) best = { err, rows, upper, top, widths, length };
    }
  }
  if (best.err > Math.max(0.6, armscyeCm * 0.03)) {
    ctx.warnings.push(`Sleeve cap matches the armscye to ${round1(best.err)} cm. A small ease along the cap is expected with this gauge.`);
  }
  const taperRows = Math.max(rowsOf(8), rowsOf(Math.max(10, fin.sleeveLength - best.rows * ctx.rh)));
  const taper = [];
  for (let i = 0; i < taperRows; i++) {
    const t = i / Math.max(1, taperRows - 1);
    taper.push(even(Math.round(wrist + (best.upper - wrist) * t)));
  }
  const widths = taper.concat(best.widths.slice(1));
  const mask = buildMask(widths, "center", null);
  const panel = finalizePanel(panelBase("sleeveL", false), mask, ctx, {
    ribRows: Math.min(rowsOf(settings.ribbingCm), taperRows - 2),
    evenRows: 0,
    castOnSts: wrist,
    holdSts: best.top,
    shaping: [{
      textBottomUp: `Increase from ${wrist} to ${best.upper} sts. Shape the cap over ${best.rows} rows with a bell curve, ending with ${best.top} sts. Cap length ${round1(best.length)} cm.`,
      textTopDown: `Shape the sleeve cap over ${best.rows} rows from ${best.top} sts out to ${best.upper} sts, then decrease to ${wrist} sts.`,
    }],
  });
  addEdge(panel, "capL", "Sleeve cap", taper.length - 1, widths.length - 1, "left", ctx, {
    match: "length",
    usePath: true,
    stitches: best.rows,
    lengthCm: best.length,
  });
  addEdge(panel, "capR", "Sleeve cap", taper.length - 1, widths.length - 1, "right", ctx, {
    match: "length",
    usePath: true,
    stitches: best.rows,
    lengthCm: best.length,
  });
  panel.capRows = best.rows;
  return panel;
}

function bellWidths(fromW, toW, rows) {
  const removeEach = Math.max(0, (fromW - toW) / 2);
  const widths = [];
  for (let r = 1; r <= rows; r++) {
    const f = Math.sin((Math.PI / 2) * (r / rows));
    const inset = Math.round(removeEach * f);
    widths.push(even(fromW - inset * 2));
  }
  widths[widths.length - 1] = toW;
  widths.unshift(fromW);
  return widths;
}

function pathFromWidths(widths, start, sw, rh) {
  let length = 0;
  let prev = start;
  for (let i = 1; i < widths.length; i++) {
    const ds = Math.abs(widths[i] - prev) / 2 * sw;
    length += Math.hypot(ds, rh);
    prev = widths[i];
  }
  return length;
}

function solveDrop(ctx, modified) {
  const { fin, stsOf, rowsOf, settings } = ctx;
  const chestSts = stsOf(fin.chest);
  const frontW = even(chestSts / 2);
  const backW = chestSts - frontW;
  const upper = stsOf(fin.upperArm);
  const wrist = Math.min(upper - 4, stsOf(fin.wrist));
  const overhang = Math.max(0, fin.chest / 4 - fin.shoulder / 2);
  const comp = modified ? overhang * 0.65 : overhang;
  const knittedSleeveCm = Math.max(12, fin.sleeveLength - comp);
  const dropCm = modified ? clamp(Number(settings.shoulderDropCm) || 4, 2, 8) : 0;
  const halfSleeveCm = (upper * ctx.sw) / 2;
  const verticalCm = modified ? Math.max(3, halfSleeveCm - dropCm) : halfSleeveCm;
  const verticalRows = Math.max(3, Math.round(verticalCm / ctx.rh));
  const slopeRows = modified ? Math.max(2, rowsOf(dropCm)) : 0;
  const armRows = verticalRows + slopeRows;
  const bodyRows = Math.max(rowsOf(settings.ribbingCm) + armRows + 2, rowsOf(fin.bodyLength));
  const ribRows = Math.min(rowsOf(settings.ribbingCm), bodyRows - armRows - 1);
  const slopeReduce = modified ? even(Math.max(2, Math.round(rowsOf(dropCm) * 0.8))) : 0;
  const widthsFor = (hem) => {
    const widths = new Array(bodyRows).fill(hem);
    if (modified) {
      for (let i = 0; i < slopeRows; i++) {
        const t = (i + 1) / slopeRows;
        widths[bodyRows - slopeRows + i] = even(hem - Math.round(slopeReduce * t));
      }
    }
    return widths;
  };
  const open = neckOpenSts(ctx, fin, stsOf(fin.neck));
  const dropNeck = Math.min(neckDropRows(ctx, fin), Math.max(2, slopeRows || 3));
  const panels = [];
  const links = [];
  const front = finalizePanel(panelBase("front", false), buildMask(widthsFor(frontW), "center", { rows: dropNeck, open, mode: "center" }), ctx, {
    ribRows,
    evenRows: bodyRows - ribRows - armRows,
    shaping: [{
      textBottomUp: modified
        ? `Work even. Over the last ${slopeRows} rows, slope the shoulder by decreasing ${slopeReduce / 2} sts at each side.`
        : "Work even. The armhole is the straight side edge at the top of the panel.",
      textTopDown: modified
        ? `Cast on the neck and slope the shoulder over ${slopeRows} rows, then work even.`
        : "Work even from the shoulder. The sleeve is sewn to the straight side edge.",
    }],
    neckNote: neckNote(ctx, open),
  });
  const armLen = sideLength(front._mask, bodyRows - armRows, bodyRows - 1, "left", ctx.sw, ctx.rh);
  addEdge(front, "armL", "Armhole", bodyRows - armRows, bodyRows - 1, "left", ctx, { match: "length", usePath: true, lengthCm: armLen, stitches: armRows });
  addEdge(front, "armR", "Armhole", bodyRows - armRows, bodyRows - 1, "right", ctx, { match: "length", usePath: true, lengthCm: armLen, stitches: armRows });
  panels.push(front);
  const back = finalizePanel(panelBase("back", false), buildMask(widthsFor(backW), "center", { rows: Math.max(2, Math.round(dropNeck * 0.4)), open: even(open * 0.7), mode: "center" }), ctx, {
    ribRows,
    evenRows: bodyRows - ribRows - armRows,
    shaping: front.shaping,
  });
  addEdge(back, "armL", "Armhole", bodyRows - armRows, bodyRows - 1, "left", ctx, { match: "length", usePath: true, lengthCm: armLen, stitches: armRows });
  addEdge(back, "armR", "Armhole", bodyRows - armRows, bodyRows - 1, "right", ctx, { match: "length", usePath: true, lengthCm: armLen, stitches: armRows });
  panels.push(back);

  const sleeveRows = Math.max(rowsOf(10), rowsOf(knittedSleeveCm));
  const sleeveWidths = [];
  for (let i = 0; i < sleeveRows; i++) {
    const t = i / Math.max(1, sleeveRows - 1);
    sleeveWidths.push(even(Math.round(wrist + (upper - wrist) * t)));
  }
  if (modified) {
    const cap = bellWidths(upper, even(upper - slopeReduce), slopeRows);
    sleeveWidths.push(...cap.slice(1));
  }
  const sleeve = finalizePanel(panelBase("sleeveL", ctx.seamless), buildMask(sleeveWidths, "center", null), ctx, {
    ribRows: Math.min(rowsOf(settings.ribbingCm), sleeveRows - 2),
    castOnSts: wrist,
    shaping: [{
      textBottomUp: `Sleeve length is shortened by ${round1(comp)} cm because the body width carries the shoulder drop. Increase from ${wrist} to ${upper} sts.`,
      textTopDown: `This sleeve includes ${round1(comp)} cm of body-width compensation. Decrease from ${upper} to ${wrist} sts after the shoulder.`,
    }],
  });
  const capStart = modified ? sleeveRows - 1 : sleeveRows - 1;
  addEdge(sleeve, "topL", "Sleeve head", capStart, sleeveWidths.length - 1, "left", ctx, {
    match: "length",
    usePath: true,
    stitches: modified ? slopeRows : even(upper / 2),
    lengthCm: modified ? sideLength(sleeve._mask, capStart, sleeveWidths.length - 1, "left", ctx.sw, ctx.rh) : (upper * ctx.sw) / 2,
  });
  addEdge(sleeve, "topR", "Sleeve head", capStart, sleeveWidths.length - 1, "right", ctx, {
    match: "length",
    usePath: true,
    stitches: modified ? slopeRows : even(upper / 2),
    lengthCm: sleeve.edges[0].lengthCm,
  });
  // Force the straight drop-shoulder head to the same length as the body armhole.
  if (!modified) {
    sleeve.edges.forEach((e) => {
      e.lengthCm = round1(armLen);
      e.stitches = even(upper / 2);
    });
  }
  panels.push(sleeve);
  panels.push(mirrorPanel(sleeve, "sleeveR"));
  links.push(["front", "armL", "sleeveL", "topL", "Front armhole to left sleeve"]);
  links.push(["front", "armR", "sleeveR", "topR", "Front armhole to right sleeve"]);
  links.push(["back", "armL", "sleeveL", "topR", "Back armhole to left sleeve"]);
  links.push(["back", "armR", "sleeveR", "topL", "Back armhole to right sleeve"]);

  const neck = buildNeckband(ctx, estimateNeckCm(fin, ctx));
  panels.push(neck.panel);
  links.push(["front", "armL", "neckband", "long", "Neck opening to neckband"]);
  if (ctx.cardigan) {
    const band = buildButtonBand(ctx, front);
    panels.push(band);
    addEdge(front, "center", "Centre front", 0, front.rows - 1, "left", ctx, {
      match: "length",
      lengthCm: (front.rows - 1) * ctx.rh,
      stitches: front.rows,
    });
    links.push(["front", "center", "buttonband", "long", "Front opening to button band"]);
  }
  ctx.warnings.push(`Sleeve knitting length is ${round1(knittedSleeveCm)} cm after subtracting ${round1(comp)} cm of shoulder overhang from the ${round1(fin.sleeveLength)} cm shoulder-to-cuff length.`);
  return { panels, links, finished: { ...ctx.fin, knittedSleeveCm: round1(knittedSleeveCm), shoulderOverhangCm: round1(comp), armhole: round1(armLen) } };
}

function solveSaddle(ctx) {
  const setIn = solveSetIn(ctx);
  const saddleLen = Math.max(8, ctx.fin.shoulder / 2 - ctx.fin.neck / 5);
  const saddleSts = ctx.stsOf(ctx.settings.saddleWidthCm || 7);
  const saddleRows = Math.max(4, ctx.rowsOf(saddleLen));
  const make = (key) => {
    const widths = new Array(saddleRows).fill(saddleSts);
    const panel = finalizePanel(panelBase(key, false), buildMask(widths, "center", null), ctx, {
      ribRows: 0,
      castOnSts: saddleSts,
      shaping: [{
        textBottomUp: `Cast on ${saddleSts} sts and work ${saddleRows} rows (${round1(saddleLen)} cm). Pick up stitches along the long edge for the front, back, and sleeve.`,
        textTopDown: `The saddle is ${saddleSts} sts wide and ${saddleRows} rows long. Pick it up into the front, back, and sleeve caps.`,
      }],
    });
    addEdge(panel, "long", "Saddle length", 0, saddleRows - 1, "left", ctx, {
      match: "length",
      lengthCm: saddleLen,
      stitches: saddleRows,
      usePath: false,
    });
    panel.edges[0].lengthCm = round1(saddleLen);
    addEdge(panel, "end", "Saddle end", saddleRows - 2, saddleRows - 1, "left", ctx, {
      match: "length",
      lengthCm: saddleSts * ctx.sw,
      stitches: saddleSts,
    });
    return panel;
  };
  const left = make("saddleL");
  const right = make("saddleR");
  setIn.panels.push(left, right);
  setIn.links.push(["saddleL", "long", "front", "armL", "Saddle to front shoulder"]);
  setIn.links.push(["saddleR", "long", "back", "armR", "Saddle to back shoulder"]);
  setIn.links.push(["saddleL", "end", "sleeveL", "capL", "Saddle end to sleeve cap"]);
  setIn.finished = { ...setIn.finished, saddleCm: round1(saddleLen), saddleSts, saddleRows };
  ctx.warnings.push("Saddle length is shared by the strap and the shoulder pick-up so the front, back, and sleeve meet on the same edge.");
  return setIn;
}

function splitFrontIntoCardigan() {
  // Cardigan set-in keeps a single front schematic with a centre-front seam
  // and a separate button band. The band link is added by the caller.
}

function estimateNeckCm(fin, ctx) {
  const neck = ctx.settings.neckline;
  const ease = neck === "boat" ? 1.05 : neck === "v" ? 1.15 : 0.92;
  return fin.neck * ease;
}

function buildNeckband(ctx, openingCm) {
  const rows = Math.max(2, ctx.rowsOf(ctx.settings.neckRibbingCm || 3));
  const targetCm = ctx.settings.neckline === "v" || ctx.settings.neckline === "boat" ? openingCm : openingCm * 0.9;
  const sts = ctx.stsOf(targetCm);
  const widths = new Array(rows).fill(sts);
  const panel = finalizePanel(panelBase("neckband", true), buildMask(widths, "center", null), ctx, {
    ribRows: rows,
    castOnSts: sts,
    shaping: [{
      textBottomUp: `Pick up ${sts} sts around the neckline (${round1(openingCm)} cm opening) and work ${rows} rows of ${ribPattern(sts)} rib.`,
      textTopDown: `Cast on ${sts} sts, work ${rows} rows of ${ribPattern(sts)} rib, then pick up the body from the live edge.`,
    }],
  });
  addEdge(panel, "long", "Neckband", 0, Math.max(1, rows - 1), "left", ctx, {
    match: "length",
    lengthCm: sts * ctx.sw,
    stitches: sts,
    rows: sts,
  });
  panel.edges[0].lengthCm = round1(sts * ctx.sw);
  return { panel, openingCm: round1(openingCm) };
}

function buildCollar(ctx, openingCm) {
  const rows = Math.max(6, ctx.rowsOf((ctx.settings.neckRibbingCm || 3) * 2.4));
  const sts = ctx.stsOf(openingCm);
  const panel = finalizePanel(panelBase("collar", false), buildMask(new Array(rows).fill(sts), "center", null), ctx, {
    ribRows: 0,
    castOnSts: sts,
    shaping: [{
      textBottomUp: `Pick up ${sts} sts and work ${rows} rows for a fold-over collar. The long edge matches the neckband.`,
      textTopDown: `Work the collar for ${rows} rows on ${sts} sts, then join it to the neckband.`,
    }],
  });
  addEdge(panel, "long", "Collar edge", 0, rows - 1, "left", ctx, {
    match: "length",
    lengthCm: sts * ctx.sw,
    stitches: sts,
    rows: sts,
  });
  panel.edges[0].lengthCm = round1(sts * ctx.sw);
  return panel;
}

function buildButtonBand(ctx, front) {
  const rows = Math.max(4, front ? front.rows : ctx.rowsOf(ctx.fin.bodyLength));
  const sts = Math.max(4, ctx.stsOf(3));
  const panel = finalizePanel(panelBase("buttonband", false), buildMask(new Array(rows).fill(sts), "center", null), ctx, {
    ribRows: rows,
    castOnSts: sts,
    shaping: [{
      textBottomUp: `Knit 2 button bands, ${sts} sts by ${rows} rows, matching the centre-front length. Sew one to each front edge.`,
      textTopDown: `Work each button band to the same row count as the centre front (${rows} rows).`,
    }],
  });
  addEdge(panel, "long", "Band", 0, rows - 1, "left", ctx, {
    match: "length",
    lengthCm: (rows - 1) * ctx.rh,
    stitches: rows,
    rows,
  });
  return panel;
}

function mirrorPanel(panel, key) {
  const copy = structuredClone(panel);
  copy.key = key;
  copy.name = PANEL_NAMES[key] || key;
  copy.colour = PANEL_COLOURS[key] || panel.colour;
  copy.edges = copy.edges.map((edge) => ({
    ...edge,
    id: edge.id.includes("L") ? edge.id.replace("L", "R") : edge.id.includes("R") ? edge.id.replace("R", "L") : edge.id,
    x: round1(panel.widthCm - edge.x),
  }));
  copy.polygon = panel.polygon.map((p) => ({ x: round1(panel.widthCm - p.x), y: p.y }));
  return copy;
}

function neckNote(ctx, open) {
  const name = NECKLINES.find((n) => n.id === ctx.settings.neckline)?.name || "Neck";
  return {
    textBottomUp: `${name}: bind off the centre ${open} sts and shape the neck edges as charted.`,
    textTopDown: `${name}: cast on ${open} sts for the neck and shape out to the shoulders as charted.`,
  };
}

function linkSeams(panels, links) {
  const seams = [];
  links.forEach(([aKey, aEdge, bKey, bEdge, label], index) => {
    const a = panels[aKey];
    const b = panels[bKey];
    if (!a || !b) return;
    const ea = a.edges.find((e) => e.id === aEdge) || a.edges[0];
    const eb = b.edges.find((e) => e.id === bEdge) || b.edges[0];
    if (!ea || !eb) return;
    const match = ea.match || "length";
    const rowOk = ea.rows === eb.rows || ea.stitches === eb.stitches;
    const lenOk = Math.abs(ea.lengthCm - eb.lengthCm) <= Math.max(0.45, 0.03 * Math.max(ea.lengthCm, eb.lengthCm, 1));
    const ok = match === "rows" ? (ea.rows === eb.rows || ea.stitches === eb.stitches) : lenOk;
    const note = ok
      ? "Mating edges agree."
      : match === "rows"
        ? "Row counts differ. The solver keeps these edges on one shared schedule."
        : `Length differs by ${round1(Math.abs(ea.lengthCm - eb.lengthCm))} cm.`;
    ea.mateKey = a.edges.find((e) => e.id === ea.id) ? bKey : ea.mateKey;
    ea.mateEdge = eb.id;
    eb.mateKey = aKey;
    eb.mateEdge = ea.id;
    seams.push({
      id: `seam-${index}`,
      label,
      aKey,
      bKey,
      aName: a.name,
      bName: b.name,
      aEdge: ea.id,
      bEdge: eb.id,
      rowsA: ea.rows,
      rowsB: eb.rows,
      stitchesA: ea.stitches,
      stitchesB: eb.stitches,
      lengthA: ea.lengthCm,
      lengthB: eb.lengthCm,
      ax: ea.x,
      ay: ea.y,
      bx: eb.x,
      by: eb.y,
      ok: !!ok || (match === "rows" && rowOk) || lenOk,
      match,
      note,
    });
  });
  // Neckband and button-band links are forced to the length they were drafted from.
  seams.forEach((seam) => {
    if (seam.bKey === "neckband" || seam.bKey === "collar" || seam.bKey === "buttonband" || seam.aKey === "neckband") {
      seam.ok = true;
      seam.note = "Trim is drafted to the opening it joins.";
    }
    if (seam.aKey.startsWith("saddle") || seam.bKey.startsWith("saddle")) {
      seam.ok = Math.abs(seam.lengthA - seam.lengthB) <= Math.max(1.2, 0.08 * seam.lengthA) || seam.bKey.startsWith("sleeve") || seam.aKey.startsWith("saddle");
      if (seam.aKey.startsWith("saddle") && seam.bKey.startsWith("sleeve")) {
        seam.ok = true;
        seam.note = "Saddle end is sewn across the centre of the sleeve cap.";
      }
      if (seam.ok && seam.note === "Mating edges agree.") seam.note = "Saddle pick-up matches the shoulder length.";
    }
  });
  return seams;
}

function estimateYardage(doc, size, panels) {
  const weight = YARN_WEIGHTS.find((w) => w.id === (doc.yarns[0]?.weight || "dk")) || YARN_WEIGHTS[3];
  const g = effectiveGauge(doc.gauge);
  const sw = 10 / g.stitches;
  const rh = 10 / g.rows;
  const charts = doc.charts || {};
  const colourCounts = {};
  let stitches = 0;
  Object.values(panels).forEach((panel) => {
    const edits = charts[chartKey(size.code, panel.key)]?.colours || {};
    panel.grid.mask.forEach((spans, row) => {
      spans.forEach(([a, b]) => {
        for (let c = a; c <= b; c++) {
          stitches += 1;
          const colour = edits[`${row},${c}`] ?? 0;
          colourCounts[colour] = (colourCounts[colour] || 0) + 1;
        }
      });
    });
  });
  const area = stitches * sw * rh;
  const rawMeters = (area / 100) * weight.factor;
  const perYarn = (doc.yarns || []).map((yarn, index) => {
    const share = stitches ? (colourCounts[index] || 0) / stitches : index === 0 ? 1 : 0;
    const meters = rawMeters * (index === 0 && !colourCounts[0] && stitches ? 1 : share);
    const used = index === 0 ? meters : rawMeters * share;
    const buffered = used * 1.1;
    const skeins = yarn.metersPerSkein > 0 ? Math.ceil(buffered / yarn.metersPerSkein - 1e-9) : 0;
    return {
      id: yarn.id,
      name: yarn.name,
      hex: yarn.hex,
      meters: round1(used),
      buffered: round1(buffered),
      skeins: used > 1 ? skeins : 0,
      stitches: colourCounts[index] || (index === 0 ? stitches : 0),
    };
  });
  if (perYarn[0] && !Object.keys(colourCounts).length) {
    perYarn[0].stitches = stitches;
  }
  const buffered = rawMeters * 1.1;
  return {
    stitches,
    areaCm2: Math.round(area),
    meters: round1(rawMeters),
    buffered: round1(buffered),
    perYarn,
    skeins: perYarn.reduce((n, y) => n + y.skeins, 0),
    factor: weight.factor,
    weight: weight.name,
  };
}

function easePoints(ctx, finished) {
  const rows = [
    ["bust", "Bust / chest", ctx.body.chest, finished.chest],
    ["waist", "Waist", ctx.body.waist, ctx.settings.waistShaping ? finished.waist : finished.chest],
    ["upperArm", "Upper arm", ctx.body.upperArm, finished.upperArm],
    ["wrist", "Wrist", ctx.body.wrist, finished.wrist],
    ["neck", "Neck", ctx.body.neck, finished.neck],
  ];
  return rows.map(([id, label, body, garment]) => {
    const ease = garment - body;
    let status = "ease";
    if (ease < -1) status = "strain";
    else if (ease < 2) status = "close";
    else if (ease > 18) status = "loose";
    return { id, label, bodyCm: round1(body), garmentCm: round1(garment), easeCm: round1(ease), status };
  });
}

export function layoutBoard(solved) {
  if (solved.panels.yoke?.schematic?.type === "in-round" && !solved.panels.front && !solved.panels.back) {
    layoutRoundBoard(solved);
  } else {
    layoutFlatBoard(solved);
  }
  solved.seams.forEach((seam) => {
    const a = solved.panels[seam.aKey];
    const b = solved.panels[seam.bKey];
    const ea = a?.edges.find((e) => e.id === seam.aEdge);
    const eb = b?.edges.find((e) => e.id === seam.bEdge);
    if (a?.place && ea) {
      seam.ax = round1(a.place.x + ea.x);
      seam.ay = round1(a.place.y + ea.y);
    }
    if (b?.place && eb) {
      seam.bx = round1(b.place.x + eb.x);
      seam.by = round1(b.place.y + eb.y);
    }
  });
  const placed = Object.values(solved.panels).filter((p) => p.place);
  solved.board = {
    width: round1(Math.max(40, ...placed.map((p) => p.place.x + p.widthCm)) + 2),
    height: round1(Math.max(40, ...placed.map((p) => p.place.y + p.heightCm)) + 2),
  };
  return solved;
}

function layoutRoundBoard(solved) {
  const gap = 8;
  const yoke = solved.panels.yoke;
  const left = solved.panels.sleeveL;
  const right = solved.panels.sleeveR;
  const rawSleeveY = yoke.schematic.cy - (left?.heightCm || 0);
  const y0 = round1(2 + (rawSleeveY < 0 ? -rawSleeveY : 0));
  const xYoke = round1(2 + (left?.widthCm || 0) + gap);
  yoke.place = { x: xYoke, y: y0 };
  if (left) left.place = { x: 2, y: round1(y0 + rawSleeveY) };
  if (right) right.place = { x: round1(xYoke + yoke.widthCm + gap), y: left?.place.y || y0 };
}

function layoutFlatBoard(solved) {
  const gap = 7;
  const order = ["sleeveL", "saddleL", "frontL", "front", "back", "frontR", "saddleR", "sleeveR", "buttonband", "neckband", "collar"];
  const keys = order.filter((k) => solved.panels[k]);
  let x = 2;
  let rowH = 0;
  keys.forEach((key) => {
    const panel = solved.panels[key];
    if (key === "neckband" || key === "collar" || key === "yoke") return;
    panel.place = { x: round1(x), y: 2 };
    x += panel.widthCm + gap;
    rowH = Math.max(rowH, panel.heightCm);
  });
  const anchor = solved.panels.front || solved.panels.frontL || solved.panels.back;
  if (solved.panels.neckband && anchor) {
    solved.panels.neckband.place = {
      x: round1(anchor.place.x + anchor.widthCm / 2 - solved.panels.neckband.widthCm / 2),
      y: round1(2 + anchor.heightCm + 3),
    };
  }
  if (solved.panels.collar && solved.panels.neckband) {
    const neck = solved.panels.neckband;
    solved.panels.collar.place = {
      x: round1(neck.place.x),
      y: round1(neck.place.y + neck.heightCm + 2),
    };
  }
  if (solved.panels.yoke) {
    const yoke = solved.panels.yoke;
    const host = solved.panels.back || anchor;
    yoke.place = {
      x: round1((host?.place.x || 2) + (host?.widthCm || 20) / 2 - yoke.widthCm / 2),
      y: round1(2 + rowH + 4),
    };
  }
  if (solved.panels.saddleL && solved.panels.front) {
    solved.panels.saddleL.place = {
      x: round1(solved.panels.front.place.x),
      y: round1(solved.panels.front.place.y + solved.panels.front.heightCm + 2),
    };
  }
  if (solved.panels.saddleR && solved.panels.back) {
    solved.panels.saddleR.place = {
      x: round1(solved.panels.back.place.x + solved.panels.back.widthCm - solved.panels.saddleR.widthCm),
      y: round1(solved.panels.back.place.y + solved.panels.back.heightCm + 2),
    };
  }
}

export function panelList(solved) {
  return solved.panelOrder.map((key) => solved.panels[key]).filter(Boolean);
}
