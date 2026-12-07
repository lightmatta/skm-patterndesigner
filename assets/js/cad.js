import { paintTexture } from "./sim.js";

const PPM = 8;

export function mountCad(stage, hooks) {
  stage.innerHTML = `
    <div class="cad-wrap">
      <canvas class="ruler ruler-x"></canvas>
      <canvas class="ruler ruler-y"></canvas>
      <div class="cad-viewport">
        <svg class="cad-svg" xmlns="http://www.w3.org/2000/svg"></svg>
        <canvas class="cad-sim"></canvas>
      </div>
      <div class="cad-actions"></div>
      <div class="cad-hud"></div>
    </div>`;
  const viewport = stage.querySelector(".cad-viewport");
  const svg = stage.querySelector(".cad-svg");
  const sim = stage.querySelector(".cad-sim");
  const rulerX = stage.querySelector(".ruler-x");
  const rulerY = stage.querySelector(".ruler-y");
  const actions = stage.querySelector(".cad-actions");
  const hud = stage.querySelector(".cad-hud");
  const view = { panX: 28, panY: 28, zoom: 1 };
  let space = false;
  let dragging = null;
  let latest = null;
  const abort = new AbortController();
  const listen = { signal: abort.signal };

  function worldSize() {
    const rect = viewport.getBoundingClientRect();
    svg.setAttribute("width", String(rect.width));
    svg.setAttribute("height", String(rect.height));
    const dpr = window.devicePixelRatio || 1;
    [rulerX, rulerY, sim].forEach((canvas) => {
      const w = canvas.classList.contains("ruler-y") ? 28 : canvas.classList.contains("ruler-x") ? rect.width : rect.width;
      const h = canvas.classList.contains("ruler-x") ? 22 : canvas.classList.contains("ruler-y") ? rect.height : rect.height;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    });
    return rect;
  }

  function render(model) {
    latest = model;
    const rect = worldSize();
    const solved = model.solved;
    const board = solved.board;
    const showFabric = model.canvasMode === "loops" || model.canvasMode === "symbols";
    svg.innerHTML = "";
    const ns = "http://www.w3.org/2000/svg";
    const world = document.createElementNS(ns, "g");
    world.setAttribute("transform", `translate(${view.panX} ${view.panY}) scale(${view.zoom})`);
    const grid = document.createElementNS(ns, "g");
    const step = model.units === "in" ? 2.54 : 5;
    const maxX = board.width * PPM;
    const maxY = board.height * PPM;
    for (let cm = 0; cm <= board.width; cm += step) {
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", String(cm * PPM));
      line.setAttribute("x2", String(cm * PPM));
      line.setAttribute("y1", "0");
      line.setAttribute("y2", String(maxY));
      line.setAttribute("class", "grid-line");
      grid.appendChild(line);
    }
    for (let cm = 0; cm <= board.height; cm += step) {
      const y = (board.height - cm) * PPM;
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", "0");
      line.setAttribute("x2", String(maxX));
      line.setAttribute("y1", String(y));
      line.setAttribute("y2", String(y));
      line.setAttribute("class", "grid-line");
      grid.appendChild(line);
    }
    world.appendChild(grid);

    solved.seams.forEach((seam) => {
      if (!Number.isFinite(seam.ax)) return;
      const x1 = seam.ax * PPM;
      const y1 = (board.height - seam.ay) * PPM;
      const x2 = seam.bx * PPM;
      const y2 = (board.height - seam.by) * PPM;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", `M ${x1} ${y1} Q ${mx} ${my - 18} ${x2} ${y2}`);
      path.setAttribute("class", seam.ok ? "seam ok" : "seam bad");
      world.appendChild(path);
      const label = document.createElementNS(ns, "text");
      label.setAttribute("x", String(mx));
      label.setAttribute("y", String(my - 22));
      label.setAttribute("class", "seam-label");
      label.textContent = `${seam.stitchesA} sts · ${round(seam.lengthA)} cm`;
      world.appendChild(label);
    });

    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#3d6b8c";
    Object.values(solved.panels).forEach((panel) => {
      if (!panel.place || !panel.polygon) return;
      const selected = model.selection === panel.key ? " selected" : "";
      if (panel.schematic?.type === "in-round") {
        drawRoundPiece(world, ns, panel, board, selected, showFabric, accent);
      } else {
        const points = panel.polygon.map((p) => {
          const x = (panel.place.x + p.x) * PPM;
          const y = (board.height - (panel.place.y + p.y)) * PPM;
          return `${x},${y}`;
        }).join(" ");
        const poly = document.createElementNS(ns, "polygon");
        poly.setAttribute("points", points);
        poly.setAttribute("class", "piece" + selected);
        poly.setAttribute("data-key", panel.key);
        poly.setAttribute("fill", panel.colour);
        poly.setAttribute("fill-opacity", showFabric ? "0.18" : "0.92");
        world.appendChild(poly);
      }
      drawJoinLine(world, ns, panel, board, accent);
      const title = document.createElementNS(ns, "text");
      const cx = (panel.place.x + panel.widthCm / 2) * PPM;
      const cy = (board.height - (panel.place.y + panel.heightCm / 2)) * PPM;
      title.setAttribute("x", String(cx));
      title.setAttribute("y", String(cy));
      title.setAttribute("class", "piece-label");
      title.textContent = `${panel.name}  ${panel.hemSts} sts`;
      world.appendChild(title);
    });

    if (model.easeOverlay) {
      const host = solved.panels.front || solved.panels.frontL || solved.panels.back || solved.panels.yoke;
      if (host?.place) drawEase(world, ns, host, solved, board);
    }
    svg.appendChild(world);
    drawFabric(sim, rect, solved, model, showFabric);
    drawRulers(model.units);
    placeActions(model);
    hud.textContent = `${model.canvasMode} · ${Math.round(view.zoom * 100)}% · grid ${model.units === "in" ? "2 in" : "5 cm"}`;
  }

  function boardPoint(panel, x, y, board) {
    return {
      x: (panel.place.x + x) * PPM,
      y: (board.height - (panel.place.y + y)) * PPM,
    };
  }

  function drawRoundPiece(world, ns, panel, board, selected, showFabric, accent) {
    const spec = panel.schematic;
    const ring = (radius, dir) => {
      const pts = [];
      const steps = 72;
      for (let i = 0; i <= steps; i++) {
        const angle = dir * (i / steps) * Math.PI * 2;
        const p = boardPoint(panel, spec.cx + Math.cos(angle) * radius, spec.cy + Math.sin(angle) * radius, board);
        pts.push(`${p.x} ${p.y}`);
      }
      return pts.join(" L ");
    };
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", `M ${ring(spec.outerR, 1)} Z M ${ring(spec.innerR, -1)} Z`);
    path.setAttribute("fill-rule", "evenodd");
    path.setAttribute("class", "piece" + selected);
    path.setAttribute("data-key", panel.key);
    path.setAttribute("fill", panel.colour || "#ececec");
    path.setAttribute("fill-opacity", showFabric ? "0.18" : "0.96");
    world.appendChild(path);
    const hole = document.createElementNS(ns, "circle");
    const c = boardPoint(panel, spec.cx, spec.cy, board);
    hole.setAttribute("cx", String(c.x));
    hole.setAttribute("cy", String(c.y));
    hole.setAttribute("r", String(spec.innerR * PPM));
    hole.setAttribute("class", "neck-hole");
    world.appendChild(hole);
    const body = spec.body;
    if (body) {
      const origin = boardPoint(panel, body.x, body.y + body.h, board);
      const rect = document.createElementNS(ns, "rect");
      rect.setAttribute("x", String(origin.x));
      rect.setAttribute("y", String(origin.y));
      rect.setAttribute("width", String(body.w * PPM));
      rect.setAttribute("height", String(body.h * PPM));
      rect.setAttribute("class", "piece" + selected);
      rect.setAttribute("data-key", panel.key);
      rect.setAttribute("fill", "#d7d7d7");
      rect.setAttribute("fill-opacity", showFabric ? "0.18" : "0.96");
      world.appendChild(rect);
    }
    (spec.arcs || []).forEach((arc) => {
      const steps = 28;
      let d = "";
      for (let i = 0; i <= steps; i++) {
        const angle = arc.a0 + ((arc.a1 - arc.a0) * i) / steps;
        const p = boardPoint(panel, spec.cx + Math.cos(angle) * spec.outerR, spec.cy + Math.sin(angle) * spec.outerR, board);
        d += `${i === 0 ? "M" : "L"} ${p.x} ${p.y} `;
      }
      const line = document.createElementNS(ns, "path");
      line.setAttribute("d", d);
      line.setAttribute("class", "join-line");
      line.setAttribute("stroke", accent);
      world.appendChild(line);
      [arc.a0, arc.a1].forEach((angle, index) => {
        const p = boardPoint(panel, spec.cx + Math.cos(angle) * spec.outerR, spec.cy + Math.sin(angle) * spec.outerR, board);
        const dot = document.createElementNS(ns, "circle");
        dot.setAttribute("cx", String(p.x));
        dot.setAttribute("cy", String(p.y));
        dot.setAttribute("r", "4.5");
        dot.setAttribute("class", index === 0 ? "join-start" : "join-end");
        dot.setAttribute("fill", index === 0 ? accent : "#ffffff");
        dot.setAttribute("stroke", accent);
        world.appendChild(dot);
      });
      const mid = (arc.a0 + arc.a1) / 2;
      const labelAt = boardPoint(panel, spec.cx + Math.cos(mid) * (spec.outerR + 1.4), spec.cy + Math.sin(mid) * (spec.outerR + 1.4), board);
      const label = document.createElementNS(ns, "text");
      label.setAttribute("x", String(labelAt.x));
      label.setAttribute("y", String(labelAt.y));
      label.setAttribute("class", "seam-label");
      label.textContent = `${arc.label} · ${arc.sts} sts`;
      world.appendChild(label);
    });
  }

  function drawJoinLine(world, ns, panel, board, accent) {
    const start = panel.edges?.find((edge) => edge.id === "joinStart");
    const end = panel.edges?.find((edge) => edge.id === "joinEnd");
    if (!start || !end) return;
    const a = boardPoint(panel, start.x, start.y, board);
    const b = boardPoint(panel, end.x, end.y, board);
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", String(a.x));
    line.setAttribute("y1", String(a.y));
    line.setAttribute("x2", String(b.x));
    line.setAttribute("y2", String(b.y));
    line.setAttribute("class", "join-line");
    line.setAttribute("stroke", accent);
    world.appendChild(line);
    [[a, "join-start", accent], [b, "join-end", "#ffffff"]].forEach(([point, cls, fill]) => {
      const dot = document.createElementNS(ns, "circle");
      dot.setAttribute("cx", String(point.x));
      dot.setAttribute("cy", String(point.y));
      dot.setAttribute("r", "4.5");
      dot.setAttribute("class", cls);
      dot.setAttribute("fill", fill);
      dot.setAttribute("stroke", accent);
      world.appendChild(dot);
    });
  }

  function drawEase(world, ns, host, solved, board) {
    const body = solved.body;
    const cx = (host.place.x + host.widthCm / 2) * PPM;
    const hem = (board.height - host.place.y) * PPM;
    const top = (board.height - (host.place.y + host.heightCm)) * PPM;
    const half = (body.chest / 4) * PPM;
    const waist = (body.waist / 4) * PPM;
    const shoulder = (body.shoulder / 4) * PPM;
    const path = document.createElementNS(ns, "path");
    const mid = (hem + top) / 2;
    path.setAttribute("d", `M ${cx - half} ${hem} L ${cx - waist} ${mid} L ${cx - shoulder} ${top + 20} L ${cx + shoulder} ${top + 20} L ${cx + waist} ${mid} L ${cx + half} ${hem} Z`);
    path.setAttribute("class", "ease-body");
    world.appendChild(path);
  }

  function drawFabric(canvas, rect, solved, model, show) {
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    svg.style.opacity = show ? "0.2" : "1";
    if (!show) return;
    const key = model.selection || solved.panelOrder.find((name) => name === "front" || name === "frontL") || solved.panelOrder[0];
    const panel = solved.panels[key];
    if (!panel) return;
    const mode = model.canvasMode === "loops" ? "loops" : "symbols";
    const cols = Math.max(8, panel.grid?.cols || 40);
    const cell = Math.max(6, Math.min(12, Math.floor((rect.width - 36) / cols)));
    const texture = paintTexture(model.doc, panel, solved.sizeCode, mode, cell);
    const scale = Math.min(1, (rect.width - 36) / texture.width);
    ctx.drawImage(texture, 18, 22, texture.width * scale, texture.height * scale);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#e7e2d6";
    ctx.font = "13px sans-serif";
    ctx.fillText(`${panel.name} · ${mode === "loops" ? "knitted loops" : "stitch symbols"}`, 18, 14);
  }

  function drawRulers(units) {
    const rect = viewport.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const xctx = rulerX.getContext("2d");
    xctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    xctx.clearRect(0, 0, rect.width, 22);
    xctx.fillStyle = "#8d8678";
    xctx.font = "10px ui-monospace, monospace";
    const yctx = rulerY.getContext("2d");
    yctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    yctx.clearRect(0, 0, 28, rect.height);
    yctx.fillStyle = "#8d8678";
    yctx.font = "10px ui-monospace, monospace";
    const cmPerPx = 1 / (view.zoom * PPM);
    const start = Math.floor(((0 - view.panX) * cmPerPx) / 5) * 5;
    const end = ((rect.width - view.panX) * cmPerPx) + 5;
    for (let cm = start; cm < end; cm += 5) {
      const px = view.panX + cm * PPM * view.zoom;
      if (px < 0 || px > rect.width) continue;
      xctx.fillText(units === "in" ? (cm / 2.54).toFixed(0) : String(cm), px + 2, 14);
    }
    const topCm = (0 - view.panY) * cmPerPx;
    for (let cm = Math.floor(topCm / 5) * 5; cm < topCm + rect.height * cmPerPx; cm += 5) {
      const px = view.panY + cm * PPM * view.zoom;
      if (px < 0 || px > rect.height) continue;
      yctx.save();
      yctx.translate(16, px);
      yctx.rotate(-Math.PI / 2);
      yctx.fillText(units === "in" ? (cm / 2.54).toFixed(0) : String(cm), 0, 0);
      yctx.restore();
    }
  }

  function placeActions(model) {
    actions.innerHTML = "";
    actions.hidden = true;
    if (!model.selection || !latest) return;
    const node = svg.querySelector(`[data-key="${model.selection}"]`);
    if (!node) return;
    const box = node.getBoundingClientRect();
    const host = stage.getBoundingClientRect();
    actions.hidden = false;
    const left = Math.max(8, Math.min(box.left - host.left, host.width - 280));
    actions.style.left = `${left}px`;
    actions.style.top = `${Math.max(28, Math.min(box.top - host.top - 36, host.height - 48))}px`;
    actions.innerHTML = `
      <button type="button" data-act="stitch">Open stitch editor</button>
      <button type="button" data-act="cable">Open cable designer</button>
      <button type="button" data-act="colour">Open colourwork</button>
      <button type="button" data-act="mirror">Duplicate / mirror</button>`;
  }

  function fit() {
    if (!latest) return;
    const rect = viewport.getBoundingClientRect();
    const board = latest.solved.board;
    view.zoom = Math.max(0.08, Math.min(2.4, (rect.width - 48) / (board.width * PPM), (rect.height - 36) / (board.height * PPM)));
    view.panX = 36;
    view.panY = 28;
    render(latest);
  }

  viewport.addEventListener("wheel", (event) => {
    event.preventDefault();
    const rect = viewport.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    const beforeX = (mx - view.panX) / view.zoom;
    const beforeY = (my - view.panY) / view.zoom;
    view.zoom = Math.max(0.2, Math.min(4, view.zoom * (event.deltaY < 0 ? 1.08 : 0.92)));
    view.panX = mx - beforeX * view.zoom;
    view.panY = my - beforeY * view.zoom;
    if (latest) render(latest);
  }, { ...listen, passive: false });

  viewport.addEventListener("pointerdown", (event) => {
    const piece = event.target.closest?.("[data-key]");
    if (event.button === 1 || space) {
      dragging = { x: event.clientX, y: event.clientY, panX: view.panX, panY: view.panY };
      return;
    }
    if (piece && event.button === 0) {
      hooks.onSelect(piece.getAttribute("data-key"));
      return;
    }
    if (event.button === 0 && !piece) hooks.onSelect(null);
  }, listen);
  window.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    view.panX = dragging.panX + event.clientX - dragging.x;
    view.panY = dragging.panY + event.clientY - dragging.y;
    if (latest) render(latest);
  }, listen);
  window.addEventListener("pointerup", () => { dragging = null; }, listen);
  window.addEventListener("keydown", (event) => {
    if (event.code === "Space" && !isTyping(event)) {
      space = true;
      event.preventDefault();
    }
  }, listen);
  window.addEventListener("keyup", (event) => {
    if (event.code === "Space") space = false;
  }, listen);
  svg.addEventListener("dblclick", (event) => {
    const piece = event.target.closest?.("[data-key]");
    if (piece) hooks.onOpen(piece.getAttribute("data-key"), "stitch");
  }, listen);
  actions.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || !latest?.selection) return;
    if (button.dataset.act === "stitch") hooks.onOpen(latest.selection, "stitch");
    if (button.dataset.act === "cable") hooks.onOpen(latest.selection, "cable");
    if (button.dataset.act === "colour") hooks.onOpen(latest.selection, "colour");
    if (button.dataset.act === "mirror") hooks.onMirror(latest.selection);
  }, listen);
  window.addEventListener("resize", () => { if (latest) render(latest); }, listen);

  return {
    render,
    fit,
    destroy() { abort.abort(); },
  };
}

function round(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}

function isTyping(event) {
  const tag = event.target?.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}
