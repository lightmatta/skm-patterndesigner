import { colourAt, effectiveMask, symbolAt } from "./compiler.js";
import { STITCHES, drawCableSpan, drawStitch } from "./stitches.js";

export function paintTexture(doc, panel, sizeCode, mode, cellOverride) {
  const mask = effectiveMask(doc, panel, sizeCode);
  const cols = Math.max(panel.grid.cols, 1);
  const rows = mask.length;
  const cell = cellOverride || (mode === "symbols" ? 14 : 10);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, cols * cell);
  canvas.height = Math.max(1, rows * cell);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const yarns = doc.yarns || [];
  for (let row = 0; row < rows; row++) {
    const spans = mask[row] || [];
    spans.forEach(([a, b]) => {
      for (let col = a; col <= b; col++) {
        const y = (rows - 1 - row) * cell;
        const x = col * cell;
        const colourIndex = colourAt(doc, sizeCode, panel.key, row, col);
        const yarn = yarns[colourIndex] || yarns[0] || { hex: "#d8d2c6", texture: "solid" };
        const symbol = symbolAt(doc, panel, sizeCode, row, col, mask);
        if (mode === "garment") {
          drawGarmentStitch(ctx, x, y, cell, cell, symbol, yarn, row, col);
        } else if (mode === "loops") {
          drawLoop(ctx, x, y, cell, symbol, yarn, row, col);
        } else {
          ctx.fillStyle = "#f6f1e7";
          ctx.fillRect(x, y, cell, cell);
          ctx.strokeStyle = "rgba(40,32,24,0.18)";
          ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
          drawStitch(ctx, symbolAt(doc, panel, sizeCode, row, col, mask), x, y, cell, "#1c1a16");
        }
      }
    });
  }
  return canvas;
}

function stitchByte(symbol) {
  if (!symbol || symbol === "ns") return 8;
  if (symbol === "cont" || symbol.startsWith("C") || symbol.startsWith("T")) return 210;
  if (symbol.startsWith("p")) return 120;
  if (symbol === "k" || symbol === "ktbl") return 48;
  return 78;
}

export function paintChartPair(doc, panel, sizeCode) {
  const mask = effectiveMask(doc, panel, sizeCode);
  const rows = mask.length || 1;
  const sequences = mask.map((spans) => {
    const cells = [];
    (spans || []).forEach(([a, b]) => {
      for (let c = a; c <= b; c++) cells.push(c);
    });
    return cells;
  });
  const maxCount = Math.max(1, ...sequences.map((cells) => cells.length));
  const cell = Math.max(4, Math.min(8, Math.floor(1024 / Math.max(maxCount, rows))));
  const color = document.createElement("canvas");
  const symbolCanvas = document.createElement("canvas");
  color.width = symbolCanvas.width = Math.max(2, maxCount * cell);
  color.height = symbolCanvas.height = Math.max(2, rows * cell);
  const ctx = color.getContext("2d");
  const sctx = symbolCanvas.getContext("2d");
  const yarns = doc.yarns || [];
  const ground = liftColour(yarns[0]?.hex || "#c8c8c8");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, color.width, color.height);
  sctx.fillStyle = "#300000";
  sctx.fillRect(0, 0, symbolCanvas.width, symbolCanvas.height);
  for (let row = 0; row < rows; row++) {
    const cells = sequences[row];
    if (!cells.length) continue;
    const y = (rows - 1 - row) * cell;
    const w = color.width / cells.length;
    cells.forEach((col, index) => {
      const symbol = symbolAt(doc, panel, sizeCode, row, col, mask);
      const yarn = yarns[colourAt(doc, sizeCode, panel.key, row, col)] || yarns[0] || { hex: ground, texture: "solid" };
      drawGarmentStitch(ctx, index * w, y, w, cell, symbol, yarn, row, col);
      const byte = stitchByte(symbol).toString(16).padStart(2, "0");
      sctx.fillStyle = `#${byte}0000`;
      sctx.fillRect(index * w, y, w + 0.5, cell + 0.5);
    });
  }
  return { color, symbol: symbolCanvas };
}

export function paintGarmentTexture(doc, panel, sizeCode) {
  const mask = effectiveMask(doc, panel, sizeCode);
  const rows = mask.length || 1;
  const sequences = mask.map((spans) => {
    const cells = [];
    (spans || []).forEach(([a, b]) => {
      for (let c = a; c <= b; c++) cells.push(c);
    });
    return cells;
  });
  const maxCount = Math.max(1, ...sequences.map((cells) => cells.length));
  const cell = Math.max(4, Math.min(8, Math.floor(1024 / Math.max(maxCount, rows))));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, maxCount * cell);
  canvas.height = Math.max(2, rows * cell);
  const ctx = canvas.getContext("2d");
  const yarns = doc.yarns || [];
  const ground = liftColour(yarns[0]?.hex || "#c8c8c8");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let row = 0; row < rows; row++) {
    const cells = sequences[row];
    if (!cells.length) continue;
    const y = (rows - 1 - row) * cell;
    const w = canvas.width / cells.length;
    cells.forEach((col, index) => {
      const yarn = yarns[colourAt(doc, sizeCode, panel.key, row, col)] || yarns[0] || { hex: ground, texture: "solid" };
      drawGarmentStitch(ctx, index * w, y, w, cell, symbolAt(doc, panel, sizeCode, row, col, mask), yarn, row, col);
    });
  }
  return canvas;
}

export function drawEditor(ctx, view) {
  const { doc, panel, sizeCode, cell, panX, panY, zoom, mode, selection, yarns, width, height } = view;
  const mask = effectiveMask(doc, panel, sizeCode);
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#e7e2d6";
  const rows = mask.length;
  const cols = Math.max(panel.grid.cols, 1);
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(panX, panY);
  ctx.scale(zoom, zoom);
  const gutter = 42;
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim() || "#14171c";
  ctx.fillRect(gutter, 0, cols * cell + 8, rows * cell + 8);
  for (let row = 0; row < rows; row++) {
    const visual = rows - 1 - row;
    const y = visual * cell;
    const spans = mask[row] || [];
    const count = spans.reduce((n, [a, b]) => n + (b - a + 1), 0);
    ctx.fillStyle = "#8d8678";
    ctx.font = `${Math.max(9, cell * 0.42)}px ui-monospace, monospace`;
    ctx.textAlign = "right";
    ctx.fillText(String(count), gutter - 6, y + cell * 0.72);
    spans.forEach(([a, b]) => {
      for (let col = a; col <= b; col++) {
        const x = gutter + col * cell;
        const key = `${row},${col}`;
        const symbol = symbolAt(doc, panel, sizeCode, row, col, mask);
        const yarn = yarns[(colourAt(doc, sizeCode, panel.key, row, col))] || yarns[0];
        if (mode === "colour") {
          ctx.fillStyle = yarn?.hex || "#c8c2b6";
          ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
          if (symbol !== "k") drawSymbol(ctx, symbol, x, y, cell, "rgba(20,16,12,0.75)");
        } else if (mode === "loops") {
          drawLoop(ctx, x, y, cell, symbol, yarn || { hex: "#ddd", texture: "solid" }, row, col);
        } else {
          ctx.fillStyle = symbol === "ns" ? "rgba(120,110,96,0.18)" : "rgba(255,252,246,0.04)";
          ctx.fillRect(x, y, cell, cell);
          ctx.strokeStyle = "rgba(120,110,96,0.28)";
          ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
          drawSymbol(ctx, symbol, x, y, cell, ink);
        }
        if (selection?.has(key)) {
          ctx.strokeStyle = "#e08a45";
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
          ctx.lineWidth = 1;
        }
      }
    });
    const net = rowNet(doc, panel, sizeCode, row, mask);
    if (net !== 0) {
      ctx.fillStyle = "#e15b4a";
      ctx.beginPath();
      ctx.arc(gutter + cols * cell + 12, y + cell * 0.5, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (panel.divisions && Number.isFinite(panel.bodyRows)) {
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#3d6b8c";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    const y0 = 0;
    const y1 = (rows - panel.bodyRows) * cell;
    panel.divisions.filter((division) => division.kind === "sleeve").forEach((division) => {
      [division.start, division.end + 1].forEach((col) => {
        const x = gutter + col * cell;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
        ctx.stroke();
      });
    });
    ctx.lineWidth = 1;
  }
  ctx.restore();
  return { gutter, rows, cols, mask };
}

function rowNet(doc, panel, sizeCode, row, mask) {
  const spans = mask[row] || [];
  let net = 0;
  spans.forEach(([a, b]) => {
    for (let c = a; c <= b; c++) {
      const code = symbolAt(doc, panel, sizeCode, row, c, mask);
      if (code === "cont" || code === "ns") continue;
      net += (code && { yo: 1, "yo-p": 1, m1R: 1, m1L: 1, kfb: 1, pfb: 1, LLI: 1, RLI: 1, co: 1, k2tog: -1, ssk: -1, p2tog: -1, ssp: -1, s2kp2: -2, bo: -1 }[code]) || 0;
    }
  });
  return net;
}

function drawSymbol(ctx, symbol, x, y, cell, color) {
  const span = STITCHES[symbol]?.span || 1;
  if (span > 1) drawCableSpan(ctx, x, y, cell * span, cell, symbol, color);
  else drawStitch(ctx, symbol, x, y, cell, color);
}

function drawGarmentStitch(ctx, x, y, w, h, symbol, yarn, row, col) {
  const base = liftColour(yarn?.hex || "#bdbdbd");
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w + 0.5, h + 0.5);
  ctx.strokeStyle = shade(base, -42);
  ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.18);
  const cx = x + w * 0.5;
  if (symbol === "p" || symbol === "ptbl") {
    ctx.beginPath();
    ctx.arc(cx, y + h * 0.62, Math.max(0.8, Math.min(w, h) * 0.22), Math.PI, 0);
    ctx.stroke();
  } else if (symbol !== "ns") {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.22, y + h * 0.22);
    ctx.lineTo(cx, y + h * 0.78);
    ctx.lineTo(x + w * 0.78, y + h * 0.22);
    ctx.stroke();
  }
  if (yarn?.texture === "heather" || yarn?.texture === "melange") {
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(x + (col % 3) * w * 0.2, y + (row % 3) * h * 0.2, Math.max(1, w * 0.16), Math.max(1, h * 0.16));
  }
}

function liftColour(hex) {
  const raw = (hex || "#888888").replace("#", "");
  const n = parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  if (!Number.isFinite(n)) return "#bdbdbd";
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lin = ch.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  if (lum >= 0.18) return hex;
  return shade(hex, 72);
}

function drawLoop(ctx, x, y, s, symbol, yarn, row, col) {
  const colour = tintYarn(yarn, row, col);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, s, s);
  ctx.strokeStyle = shade(colour, -18);
  ctx.lineWidth = Math.max(1, s * (yarn.texture === "bulky" ? 0.16 : 0.1));
  if (symbol === "p" || symbol === "ptbl") {
    ctx.beginPath();
    ctx.arc(x + s * 0.5, y + s * 0.58, s * 0.22, Math.PI, 0);
    ctx.stroke();
  } else if (symbol !== "ns") {
    ctx.beginPath();
    ctx.moveTo(x + s * 0.22, y + s * 0.22);
    ctx.lineTo(x + s * 0.5, y + s * 0.78);
    ctx.lineTo(x + s * 0.78, y + s * 0.22);
    ctx.stroke();
  }
  if (yarn.texture === "heather" || yarn.texture === "melange") {
    ctx.fillStyle = yarn.texture === "melange" ? "rgba(255,255,255,0.18)" : "rgba(80,80,80,0.16)";
    const n = (row * 17 + col * 13) % 5;
    ctx.fillRect(x + (n / 5) * s, y + ((n * 3) % 5) / 5 * s, s * 0.18, s * 0.18);
  }
}

function tintYarn(yarn, row, col) {
  if (yarn.texture === "variegated") {
    const shift = ((col * 11 + row) % 40) - 20;
    return shade(yarn.hex || "#888", shift);
  }
  return yarn.hex || "#c8c2b6";
}

function shade(hex, amount) {
  const raw = (hex || "#888888").replace("#", "");
  const n = parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  if (!Number.isFinite(n)) return "#888888";
  const ch = (shift) => Math.max(0, Math.min(255, shift + amount)).toString(16).padStart(2, "0");
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

export { shade };
