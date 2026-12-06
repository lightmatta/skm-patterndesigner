import { chartKey } from "./engine.js";
import { effectiveMask, symbolAt } from "./compiler.js";
import { drawStitch } from "./stitches.js";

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
        if (mode === "loops") {
          drawLoop(ctx, x, y, cell, symbolAt(doc, panel, sizeCode, row, col, mask), yarn, row, col);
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
          if (symbol !== "k") drawStitch(ctx, symbol, x, y, cell, "rgba(20,16,12,0.75)");
        } else if (mode === "loops") {
          drawLoop(ctx, x, y, cell, symbol, yarn || { hex: "#ddd", texture: "solid" }, row, col);
        } else {
          ctx.fillStyle = symbol === "ns" ? "rgba(120,110,96,0.18)" : "rgba(255,252,246,0.04)";
          ctx.fillRect(x, y, cell, cell);
          ctx.strokeStyle = "rgba(120,110,96,0.28)";
          ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
          drawStitch(ctx, symbol, x, y, cell, ink);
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

function colourAt(doc, sizeCode, panelKey, row, col) {
  const colours = doc.charts?.[chartKey(sizeCode, panelKey)]?.colours || {};
  return colours[`${row},${col}`] ?? 0;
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
