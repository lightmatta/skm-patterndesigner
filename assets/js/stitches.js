/** Craft Yarn Council chart symbols used by the editor, compiler, and legend. */

export const STITCHES = {
  k: { name: "Knit", abbr: "k", delta: 0, cat: "basic", ws: "p" },
  p: { name: "Purl", abbr: "p", delta: 0, cat: "basic", ws: "k" },
  yo: { name: "Yarn over, knitwise", abbr: "yo", delta: 1, cat: "increase", ws: "yo-p" },
  "yo-p": { name: "Yarn over, purlwise", abbr: "yo-p", delta: 1, cat: "increase", ws: "yo" },
  sl1wyif: { name: "Slip 1 with yarn in front", abbr: "sl1 wyif", delta: 0, cat: "basic", ws: "sl1wyib" },
  sl1wyib: { name: "Slip 1 with yarn in back", abbr: "sl1 wyib", delta: 0, cat: "basic", ws: "sl1wyif" },
  m1R: { name: "Make 1 right", abbr: "m1R", delta: 1, cat: "increase", ws: "m1L" },
  m1L: { name: "Make 1 left", abbr: "m1L", delta: 1, cat: "increase", ws: "m1R" },
  kfb: { name: "Knit front and back", abbr: "kfb", delta: 1, cat: "increase", ws: "pfb" },
  pfb: { name: "Purl front and back", abbr: "pfb", delta: 1, cat: "increase", ws: "kfb" },
  LLI: { name: "Left lifted increase", abbr: "LLI", delta: 1, cat: "increase", ws: "RLI" },
  RLI: { name: "Right lifted increase", abbr: "RLI", delta: 1, cat: "increase", ws: "LLI" },
  k2tog: { name: "Knit 2 together", abbr: "k2tog", delta: -1, cat: "decrease", ws: "p2tog" },
  ssk: { name: "Slip, slip, knit", abbr: "ssk", delta: -1, cat: "decrease", ws: "ssp" },
  p2tog: { name: "Purl 2 together", abbr: "p2tog", delta: -1, cat: "decrease", ws: "k2tog" },
  ssp: { name: "Slip, slip, purl", abbr: "ssp", delta: -1, cat: "decrease", ws: "ssk" },
  s2kp2: { name: "Centred double decrease", abbr: "s2kp2", delta: -2, cat: "decrease", ws: "s2kp2" },
  C2F: { name: "Cable 2 front", abbr: "C2F", delta: 0, cat: "cable", span: 2, ws: "C2F" },
  C2B: { name: "Cable 2 back", abbr: "C2B", delta: 0, cat: "cable", span: 2, ws: "C2B" },
  C4F: { name: "Cable 4 front", abbr: "C4F", delta: 0, cat: "cable", span: 4, ws: "C4F" },
  C4B: { name: "Cable 4 back", abbr: "C4B", delta: 0, cat: "cable", span: 4, ws: "C4B" },
  C6F: { name: "Cable 6 front", abbr: "C6F", delta: 0, cat: "cable", span: 6, ws: "C6F" },
  C6B: { name: "Cable 6 back", abbr: "C6B", delta: 0, cat: "cable", span: 6, ws: "C6B" },
  C8F: { name: "Cable 8 front", abbr: "C8F", delta: 0, cat: "cable", span: 8, ws: "C8F" },
  C8B: { name: "Cable 8 back", abbr: "C8B", delta: 0, cat: "cable", span: 8, ws: "C8B" },
  T3F: { name: "Twist 3 front", abbr: "T3F", delta: 0, cat: "cable", span: 3, ws: "T3F" },
  T3B: { name: "Twist 3 back", abbr: "T3B", delta: 0, cat: "cable", span: 3, ws: "T3B" },
  ktbl: { name: "Knit through back loop", abbr: "ktbl", delta: 0, cat: "twist", ws: "ptbl" },
  ptbl: { name: "Purl through back loop", abbr: "ptbl", delta: 0, cat: "twist", ws: "ktbl" },
  gsr: { name: "German short row", abbr: "GSR", delta: 0, cat: "short", ws: "gsr" },
  wt: { name: "Wrap and turn", abbr: "W&T", delta: 0, cat: "short", ws: "wt" },
  bo: { name: "Bind off", abbr: "BO", delta: -1, cat: "edge", ws: "bo" },
  co: { name: "Cast on", abbr: "CO", delta: 1, cat: "edge", ws: "co" },
  ns: { name: "No stitch", abbr: "·", delta: 0, cat: "edge", skip: true, ws: "ns" },
  cont: { name: "Cable continue", abbr: "", delta: 0, cat: "cable", skip: true, ws: "cont" },
};

export const STITCH_GROUPS = [
  { id: "basic", name: "Basic", codes: ["k", "p", "sl1wyif", "sl1wyib", "ktbl", "ptbl"] },
  { id: "increase", name: "Increases", codes: ["yo", "yo-p", "m1L", "m1R", "kfb", "pfb", "LLI", "RLI", "co"] },
  { id: "decrease", name: "Decreases", codes: ["k2tog", "ssk", "p2tog", "ssp", "s2kp2", "bo"] },
  { id: "cable", name: "Cables", codes: ["C2F", "C2B", "C4F", "C4B", "C6F", "C6B", "C8F", "C8B", "T3F", "T3B"] },
  { id: "short", name: "Short rows", codes: ["gsr", "wt"] },
  { id: "edge", name: "Mask", codes: ["ns"] },
];

export const SHORTCUTS = {
  k: "k",
  p: "p",
  o: "yo",
  O: "yo-p",
  i: "m1L",
  I: "m1R",
  d: "k2tog",
  D: "ssk",
  t: "gsr",
  T: "wt",
  c: "C4B",
  C: "C4F",
};

export function deltaOf(code) {
  return STITCHES[code]?.delta || 0;
}

export function flipForWS(code) {
  return STITCHES[code]?.ws || code;
}

export function cableCode(width, front) {
  const table = { 2: ["C2B", "C2F"], 3: ["T3B", "T3F"], 4: ["C4B", "C4F"], 6: ["C6B", "C6F"], 8: ["C8B", "C8F"] };
  const pair = table[width] || table[4];
  return front ? pair[1] : pair[0];
}

export const CABLE_FLIP = {
  C2F: "C2B", C2B: "C2F", C4F: "C4B", C4B: "C4F", C6F: "C6B", C6B: "C6F", C8F: "C8B", C8B: "C8F", T3F: "T3B", T3B: "T3F",
};

export function drawCableSpan(ctx, x, y, w, h, code, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color || "#1c1a16";
  ctx.fillStyle = color || "#1c1a16";
  ctx.lineWidth = Math.max(1.25, Math.min(w, h) * 0.08);
  ctx.lineCap = "round";
  const back = String(code).endsWith("B");
  ctx.beginPath();
  ctx.moveTo(w * 0.16, h * 0.84);
  ctx.bezierCurveTo(w * 0.16, h * 0.42, w * 0.84, h * 0.58, w * 0.84, h * 0.16);
  ctx.moveTo(w * 0.84, h * 0.84);
  ctx.bezierCurveTo(w * 0.84, h * 0.48, w * 0.16, h * 0.52, w * 0.16, h * 0.16);
  ctx.stroke();
  if (back) {
    ctx.beginPath();
    ctx.arc(w * 0.84, h * 0.16, Math.max(1.5, h * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawStitch(ctx, code, x, y, s, color) {
  const stitch = STITCHES[code] || STITCHES.k;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color || "#1c1a16";
  ctx.fillStyle = color || "#1c1a16";
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const inset = s * 0.18;
  if (code === "ns") {
    ctx.globalAlpha = 0.25;
    ctx.fillRect(0, 0, s, s);
  } else if (code === "p" || code === "ptbl") {
    ctx.beginPath();
    ctx.moveTo(inset, s * 0.5);
    ctx.lineTo(s - inset, s * 0.5);
    ctx.stroke();
    if (code === "ptbl") tick(ctx, s);
  } else if (code === "k" || code === "ktbl") {
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(s * 0.5, inset);
    ctx.lineTo(s * 0.5, s - inset);
    ctx.stroke();
    if (code === "ktbl") tick(ctx, s);
  } else if (code === "yo" || code === "yo-p") {
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    if (code === "yo-p") {
      ctx.beginPath();
      ctx.moveTo(inset, s * 0.72);
      ctx.lineTo(s - inset, s * 0.72);
      ctx.stroke();
    }
  } else if (code === "k2tog" || code === "p2tog") {
    slash(ctx, s, true);
  } else if (code === "ssk" || code === "ssp") {
    slash(ctx, s, false);
  } else if (code === "s2kp2") {
    slash(ctx, s, false);
    slash(ctx, s, true);
  } else if (code === "m1L" || code === "m1R" || code === "LLI" || code === "RLI" || code === "kfb" || code === "pfb") {
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.78);
    ctx.lineTo(s * 0.5, s * 0.28);
    ctx.moveTo(s * 0.32, s * 0.42);
    ctx.lineTo(s * 0.5, s * 0.28);
    ctx.lineTo(s * 0.68, s * 0.42);
    ctx.stroke();
  } else if (String(code).startsWith("C") || String(code).startsWith("T")) {
    cable(ctx, s, code.endsWith("B"));
  } else if (code === "gsr" || code === "wt") {
    ctx.beginPath();
    ctx.arc(s * 0.62, s * 0.48, s * 0.18, Math.PI * 0.2, Math.PI * 1.4);
    ctx.stroke();
  } else if (code === "bo" || code === "co") {
    ctx.beginPath();
    ctx.moveTo(inset, s * 0.5);
    ctx.lineTo(s - inset, s * 0.5);
    ctx.moveTo(s * 0.5, inset);
    ctx.lineTo(s * 0.5, s - inset);
    ctx.stroke();
  } else if (code === "sl1wyif" || code === "sl1wyib") {
    ctx.beginPath();
    ctx.moveTo(s * 0.35, inset);
    ctx.lineTo(s * 0.35, s - inset);
    ctx.moveTo(s * 0.35, s * 0.3);
    ctx.lineTo(s * 0.62, s * 0.45);
    ctx.stroke();
  } else if (code !== "cont") {
    ctx.fillText(stitch.abbr.slice(0, 1), s * 0.28, s * 0.68);
  }
  ctx.restore();
}

function slash(ctx, s, right) {
  ctx.beginPath();
  if (right) {
    ctx.moveTo(s * 0.28, s * 0.22);
    ctx.lineTo(s * 0.72, s * 0.78);
  } else {
    ctx.moveTo(s * 0.72, s * 0.22);
    ctx.lineTo(s * 0.28, s * 0.78);
  }
  ctx.stroke();
}

function tick(ctx, s) {
  ctx.beginPath();
  ctx.moveTo(s * 0.62, s * 0.22);
  ctx.lineTo(s * 0.78, s * 0.34);
  ctx.stroke();
}

function cable(ctx, s, back) {
  ctx.beginPath();
  ctx.moveTo(s * 0.28, s * 0.8);
  ctx.bezierCurveTo(s * 0.28, s * 0.4, s * 0.72, s * 0.6, s * 0.72, s * 0.2);
  ctx.moveTo(s * 0.72, s * 0.8);
  ctx.bezierCurveTo(s * 0.72, s * 0.45, s * 0.28, s * 0.55, s * 0.28, s * 0.2);
  ctx.stroke();
  if (back) {
    ctx.beginPath();
    ctx.arc(s * 0.72, s * 0.2, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
}
