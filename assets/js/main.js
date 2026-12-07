import {
  CONSTRUCTIONS,
  EASE_PRESETS,
  SIZE_CATALOG,
  SIZE_CODES,
  YARN_WEIGHTS,
  DEFAULT_HIGHLIGHT,
  defaultDocument,
  solveAll,
  solveProject,
} from "./engine.js";
import { analyzeFloats, compileProject } from "./compiler.js";
import { mountCad } from "./cad.js";
import { mountEditor } from "./editor.js";
import { mountPreview } from "./preview.js";
import { ensureClassicLibrary } from "./motifs.js";
import { copyRepeatsToSize } from "./repeats.js";
import { applyBind, inspectorHtml } from "./inspector.js";

const HISTORY_LIMIT = 20;

const app = document.getElementById("app");
const state = {
  id: null,
  doc: null,
  solved: null,
  compiled: null,
  selection: null,
  workspace: "layout",
  canvasMode: "schematic",
  easeOverlay: false,
  tool: "paint",
  brush: "k",
  colourIndex: 1,
  history: [],
  future: [],
  save: "saved",
  notes: false,
  preview: false,
};
let cad = null;
let editor = null;
let preview = null;
let saveTimer = 0;
let gesture = false;
let shell = false;
let keysBound = false;

const names = Object.fromEntries(CONSTRUCTIONS.map((item) => [item.id, item.name]));

boot();

function boot() {
  const savedTheme = localStorage.getItem("knitforge-theme");
  document.documentElement.dataset.theme = savedTheme || "light";
  applyHighlight(DEFAULT_HIGHLIGHT);
  if (app.dataset.installed !== "1") {
    app.innerHTML = `<main class="install-card"><p class="eyebrow">Self-hosted studio</p><h1>Install KnitForge CAD</h1><p>The pattern library needs a SQLite file on this machine before the first jumper can be drafted.</p><p><a class="cta" href="install.php">Create the studio database</a></p></main>`;
    return;
  }
  window.addEventListener("hashchange", route);
  route();
}

function route() {
  const match = location.hash.match(/^#\/project\/(\d+)/);
  if (match) openProject(Number(match[1]));
  else showLibrary();
}

async function showLibrary() {
  shell = false;
  state.preview = false;
  preview?.destroy();
  preview = null;
  cad?.destroy();
  editor?.destroy();
  cad = null;
  editor = null;
  let projects = [];
  let error = "";
  try {
    const response = await fetch("api/projects.php");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load projects");
    projects = data.projects || [];
  } catch (exception) {
    error = exception.message;
  }
  app.innerHTML = `
    <div class="library">
      <header class="mast">
        <div>
          <p class="eyebrow">Parametric knitwear</p>
          <h1>KnitForge CAD</h1>
          <p class="lede">Draft a jumper, solve the seams, chart the stitches, and publish a technical pattern. The studio stays on this server.</p>
        </div>
        <button class="cta" type="button" data-act="new">New jumper</button>
      </header>
      ${error ? `<p class="banner bad">${escapeHtml(error)}</p>` : ""}
      <div class="cards">
        ${projects.length ? projects.map(card).join("") : `<article class="empty-card"><h2>No patterns yet</h2><p>Start with a raglan, a set-in sleeve, or a circular yoke. The solver grades every size you tick.</p></article>`}
      </div>
    </div>`;
  app.onclick = (event) => {
    const act = event.target.closest("[data-act]")?.dataset.act;
    const id = event.target.closest("[data-open]")?.dataset.open;
    if (act === "new") openWizard();
    if (act === "delete") removeProject(event.target.closest("[data-act]").dataset.id);
    if (id) location.hash = `#/project/${id}`;
  };
}

function card(project) {
  return `<article class="project-card">
    <button class="open" type="button" data-open="${project.id}">
      <p class="eyebrow">${escapeHtml(names[project.construction] || project.construction)}</p>
      <h2>${escapeHtml(project.title)}</h2>
      <p>${escapeHtml(project.direction === "top_down" ? "Top-down" : "Bottom-up")} · ${escapeHtml(project.method)} · ${escapeHtml((project.sizes || []).join(" "))}</p>
      <p class="when">${escapeHtml(when(project.updated_at))}</p>
    </button>
    <button class="text-btn danger" type="button" data-act="delete" data-id="${project.id}">Delete</button>
  </article>`;
}

function openWizard() {
  const draft = defaultDocument({ title: "New jumper" });
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.innerHTML = `<form class="wizard">
    <p class="eyebrow">New pattern</p>
    <h2>Project setup</h2>
    <label>Title<input name="title" value="New jumper" required></label>
    <div class="split">
      ${choice("Construction", "construction", CONSTRUCTIONS.map((item) => [item.id, item.name]), draft.construction)}
      ${choice("Direction", "direction", [["bottom_up", "Bottom-up"], ["top_down", "Top-down"]], draft.direction)}
      ${choice("Method", "method", [["seamed", "Seamed panels"], ["seamless", "In the round"]], draft.method)}
      ${choice("Closure", "closure", [["pullover", "Pullover"], ["cardigan", "Cardigan"]], draft.closure)}
    </div>
    <h3>Gauge per 10 cm, after blocking</h3>
    <div class="split">
      <label>Stitches<input name="stitches" type="number" min="8" max="40" step="0.5" value="22"></label>
      <label>Rows<input name="rows" type="number" min="8" max="60" step="0.5" value="30"></label>
      <label>Growth %<input name="growth" type="number" min="-15" max="20" step="0.5" value="0"></label>
      ${choice("Ease", "ease", EASE_PRESETS.map((item) => [item.id, item.name]), "classic")}
    </div>
    <h3>Main yarn</h3>
    <div class="split">
      <label>Name<input name="yarn" value="Forge Heather"></label>
      <label>Brand<input name="brand" value="KnitForge"></label>
      ${choice("Weight", "weight", YARN_WEIGHTS.map((item) => [item.id, item.name]), "dk")}
      <label>Fibre<input name="fiber" value="100% wool"></label>
      <label>Metres / skein<input name="meters" type="number" min="20" value="230"></label>
      <label>Colour<input name="hex" type="color" value="#2c3a52"></label>
    </div>
    <h3>Sizes</h3>
    <div class="sizes">${SIZE_CODES.map((code) => `<label class="check"><input type="checkbox" name="size" value="${code}" ${["S", "M", "L"].includes(code) ? "checked" : ""}> ${code}</label>`).join("")}</div>
    <div class="wizard-actions"><button type="button" class="text-btn" data-close>Cancel</button><button class="cta" type="submit">Draft the jumper</button></div>
  </form>`;
  app.appendChild(modal);
  modal.addEventListener("click", (event) => { if (event.target === modal || event.target.closest("[data-close]")) modal.remove(); });
  modal.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    const sizes = data.getAll("size");
    if (!sizes.length) return;
    const doc = defaultDocument({
      title: String(data.get("title") || "New jumper"),
      construction: String(data.get("construction")),
      direction: String(data.get("direction")),
      method: String(data.get("method")),
      closure: String(data.get("closure")),
      easePreset: String(data.get("ease")),
      sizes,
      activeSize: sizes.includes("M") ? "M" : sizes[0],
      gauge: { stitches: Number(data.get("stitches")), rows: Number(data.get("rows")), growthPct: Number(data.get("growth")) },
      yarns: [{
        id: "y1",
        name: String(data.get("yarn")),
        brand: String(data.get("brand")),
        weight: String(data.get("weight")),
        fiber: String(data.get("fiber")),
        metersPerSkein: Number(data.get("meters")),
        hex: String(data.get("hex")),
        texture: "heather",
      }, {
        id: "y2",
        name: "Contrast",
        brand: String(data.get("brand")),
        weight: String(data.get("weight")),
        fiber: String(data.get("fiber")),
        metersPerSkein: Number(data.get("meters")),
        hex: "#c56a3a",
        texture: "solid",
      }],
    });
    const response = await fetch("api/projects.php", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(doc) });
    const payload = await response.json();
    if (!response.ok) {
      alert(payload.error || "Could not create the project");
      return;
    }
    location.hash = `#/project/${payload.id}`;
  });
}

function choice(label, name, options, value) {
  return `<label>${label}<select name="${name}">${options.map(([id, text]) => `<option value="${escapeHtml(id)}" ${id === value ? "selected" : ""}>${escapeHtml(text)}</option>`).join("")}</select></label>`;
}

async function openProject(id) {
  const response = await fetch(`api/project.php?id=${id}`);
  const payload = await response.json();
  if (!response.ok) {
    showLibrary();
    return;
  }
  state.id = id;
  state.doc = payload.document;
  if (!state.doc.charts || Array.isArray(state.doc.charts)) state.doc.charts = {};
  ensureClassicLibrary(state.doc);
  if (!Array.isArray(state.doc.library)) state.doc.library = [];
  state.doc.library.forEach((item) => {
    if (!item || !item.cells || Array.isArray(item.cells)) item.cells = {};
  });
  if (!state.doc.settings.highlight) state.doc.settings.highlight = DEFAULT_HIGHLIGHT;
  state.history = [];
  state.future = [];
  state.selection = null;
  state.workspace = "layout";
  ensureShell();
  recompute();
  mountLayout(true);
  updateChrome();
  renderRail();
  if (state.preview) preview?.refresh();
}

function ensureShell() {
  if (shell) return;
  shell = true;
  app.innerHTML = `
    <div class="studio">
      <header class="topbar" id="topbar"></header>
      <div class="sizebar" id="sizebar"></div>
      <div class="workspace">
        <div class="stage-column">
          <div id="stage" class="stage"></div>
          <div id="preview" class="preview-dock" hidden></div>
        </div>
        <aside id="rail" class="rail"></aside>
      </div>
      <section id="notes" class="notes" hidden></section>
      <footer id="status" class="statusbar"></footer>
    </div>`;
  app.onclick = onClick;
  const rail = document.getElementById("rail");
  rail.addEventListener("input", onRail);
  rail.addEventListener("change", onRail);
  if (!keysBound) {
    keysBound = true;
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerup", () => { gesture = false; });
  }
}

function mountLayout(fit) {
  editor?.destroy();
  editor = null;
  cad?.destroy();
  const stage = document.getElementById("stage");
  cad = mountCad(stage, {
    onSelect(key) {
      state.selection = key;
      updateChrome();
      renderRail();
      cad.render(cadModel());
    },
    onOpen(key, mode) {
      state.selection = key;
      setWorkspace(mode);
    },
    onMirror(key) { mirrorPanel(key); },
  });
  cad.render(cadModel());
  if (fit) requestAnimationFrame(() => cad.fit());
}

function setWorkspace(name) {
  state.workspace = name;
  if (name === "cable" && !["cross", "rope", "ground", "travel", "place", "select"].includes(state.tool)) {
    state.tool = "cross";
  }
  if (name === "layout") {
    mountLayout(true);
    renderRail();
  } else {
    cad?.destroy();
    cad = null;
    const stage = document.getElementById("stage");
    const rail = document.getElementById("rail");
    editor = mountEditor(stage, rail, {
      get: () => ({
        doc: state.doc,
        solved: state.solved,
        panelKey: state.selection,
        mode: name,
        brush: state.brush,
        colourIndex: state.colourIndex,
        tool: state.tool,
      }),
      solved: () => state.solved,
      beginChange() {
        if (gesture) return;
        pushUndo();
        gesture = true;
      },
      commit: touch,
      setBrush(code) { state.brush = code; },
      setColour(index) { state.colourIndex = index; },
      setTool(tool) { state.tool = tool; },
    });
  }
  updateChrome();
}

function cadModel() {
  return {
    doc: state.doc,
    solved: state.solved,
    selection: state.selection,
    canvasMode: state.canvasMode,
    easeOverlay: state.easeOverlay,
    units: state.doc.units,
  };
}

function recompute() {
  applyHighlight(state.doc.settings?.highlight);
  state.solved = solveProject(state.doc);
  state.compiled = compileProject(state.doc, state.solved);
  if (state.notes) renderNotes();
}

function touch() {
  recompute();
  updateStatus();
  scheduleSave();
}

function refreshStage() {
  if (state.workspace === "layout" && cad) cad.render(cadModel());
  else editor?.refresh();
  if (state.preview) preview?.refresh();
}

function renderRail() {
  if (state.workspace !== "layout") return;
  const rail = document.getElementById("rail");
  if (!rail) return;
  const active = document.activeElement;
  const bind = active?.dataset?.bind;
  const tag = active?.tagName;
  rail.innerHTML = inspectorHtml(state.doc, state.solved, state.selection);
  if (bind) {
    const next = [...rail.querySelectorAll(`[data-bind="${CSS.escape(bind)}"]`)].find((el) => el.tagName === tag);
    if (next) {
      next.focus();
      const pos = next.value?.length ?? 0;
      try { next.setSelectionRange(pos, pos); } catch { /* range inputs */ }
    }
  }
}

function onRail(event) {
  const input = event.target;
  if (!input.dataset?.bind) return;
  if (!gesture) {
    pushUndo();
    gesture = true;
  }
  applyBind(state.doc, input.dataset.bind, input.type === "checkbox" ? input.value : input.value, input.checked);
  const twin = [...input.parentElement.querySelectorAll(`[data-bind="${input.dataset.bind}"]`)].find((el) => el !== input);
  if (twin && event.type === "input") twin.value = input.value;
  recompute();
  refreshStage();
  updateStatus();
  scheduleSave();
  const head = document.querySelector(".rail-head p");
  if (head && state.selection && state.solved.panels[state.selection]) {
    const panel = state.solved.panels[state.selection];
    head.textContent = `${panel.hemSts} cast-on sts · ${panel.rows} rows · ${panel.widthCm} × ${panel.heightCm} cm`;
  }
  if (event.type === "change" || input.tagName === "SELECT" || input.type === "checkbox") {
    renderRail();
    if (input.dataset.bind.startsWith("measure") && cad) cad.fit();
  }
}

function updateChrome() {
  const doc = state.doc;
  const top = document.getElementById("topbar");
  const sizes = document.getElementById("sizebar");
  if (!top || !doc) return;
  top.innerHTML = `
    <a class="brand" href="#/">KnitForge <span>CAD</span></a>
    <input id="project-title" value="${escapeHtml(doc.title)}" aria-label="Project title">
    <span class="badge">${escapeHtml(names[doc.construction] || doc.construction)}</span>
    <span class="badge">${doc.direction === "top_down" ? "Top-down" : "Bottom-up"}</span>
    <span class="badge">${doc.method === "seamless" ? "Seamless" : "Seamed"}</span>
    <div class="spacer"></div>
    <button class="icon-btn" type="button" data-act="undo" title="Undo (Ctrl+Z)">Undo</button>
    <button class="icon-btn" type="button" data-act="redo" title="Redo (Ctrl+Shift+Z)">Redo</button>
    <button class="icon-btn" type="button" data-act="save">Save</button>
    <button class="icon-btn" type="button" data-act="notes">${state.notes ? "Hide instructions" : "Instructions"}</button>
    <button class="cta" type="button" data-act="export">Export pattern (PDF)</button>`;
  const title = top.querySelector("#project-title");
  title.addEventListener("input", () => {
    state.doc.title = title.value;
    scheduleSave();
    updateStatus("Editing title…");
  });
  sizes.innerHTML = `
    ${doc.sizes.map((size) => `<button type="button" class="size-tab ${size.code === doc.activeSize ? "on" : ""}" data-act="size" data-size="${escapeHtml(size.code)}">${escapeHtml(size.code)}</button>`).join("")}
    <button type="button" class="size-tab add" data-act="add-size">+ Add size</button>
    <button type="button" class="text-btn" data-act="compare">Compare all sizes</button>
    <div class="spacer"></div>
    ${state.workspace === "layout" ? `<div class="seg">
      ${["schematic", "symbols", "loops"].map((mode) => `<button type="button" data-act="mode" data-mode="${mode}" class="${state.canvasMode === mode ? "on" : ""}">${mode}</button>`).join("")}
    </div>
    <button type="button" class="icon-btn ${state.easeOverlay ? "on" : ""}" data-act="ease">Ease</button>
    <button type="button" class="icon-btn" data-act="fit">Fit</button>` : `<button type="button" class="text-btn" data-act="back">← Back to garment layout</button>`}
    <button type="button" class="icon-btn" data-act="units">${doc.units}</button>
    <button type="button" class="icon-btn ${state.preview ? "on" : ""}" data-act="preview">3D preview</button>
    <button type="button" class="icon-btn" data-act="theme">${document.documentElement.dataset.theme === "light" ? "Dark" : "Light"}</button>`;
  applyHighlight(state.doc.settings?.highlight);
  updateStatus();
}

function updateStatus(extra) {
  const bar = document.getElementById("status");
  if (!bar || !state.solved) return;
  const bad = state.solved.seams.filter((seam) => !seam.ok).length;
  const issues = state.compiled?.issues.length || 0;
  const floats = state.doc ? analyzeFloats(state.doc, state.solved).length : 0;
  bar.innerHTML = `<span>${escapeHtml(state.save === "saving" ? "Saving…" : state.save === "saved" ? "Saved" : "Unsaved")}</span><span>${bad ? `${bad} seams to review` : "Seams matched"}</span><span>${issues ? `${issues} stitch balance flags` : "Stitch counts balanced"}</span><span>${floats ? `${floats} long floats` : "No long floats"}</span><span>${extra || `${state.solved.yardage.buffered} m buffered yarn`}</span>`;
}

function onClick(event) {
  const button = event.target.closest("[data-act]");
  if (!button || !state.doc) return;
  const act = button.dataset.act;
  if (act === "undo") undo();
  if (act === "redo") redo();
  if (act === "save") save(true);
  if (act === "export") exportPdf();
  if (act === "notes") {
    state.notes = !state.notes;
    renderNotes();
    updateChrome();
  }
  if (act === "size") {
    state.doc.activeSize = button.dataset.size;
    state.selection = null;
    recompute();
    updateChrome();
    renderRail();
    refreshStage();
  }
  if (act === "add-size") openSizeMenu(button);
  if (act === "compare") openCompare();
  if (act === "mode") {
    state.canvasMode = button.dataset.mode;
    updateChrome();
    refreshStage();
  }
  if (act === "ease") {
    state.easeOverlay = !state.easeOverlay;
    updateChrome();
    refreshStage();
  }
  if (act === "fit") cad?.fit();
  if (act === "units") {
    state.doc.units = state.doc.units === "cm" ? "in" : "cm";
    updateChrome();
    renderRail();
    refreshStage();
  }
  if (act === "preview") togglePreview();
  if (act === "theme") {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("knitforge-theme", next);
    updateChrome();
    refreshStage();
  }
  if (act === "back") {
    state.workspace = "layout";
    mountLayout(true);
    updateChrome();
    renderRail();
  }
  if (act === "add-yarn") {
    pushUndo();
    state.doc.yarns.push({
      id: `y${Date.now()}`,
      name: `Colour ${state.doc.yarns.length + 1}`,
      brand: "",
      weight: state.doc.yarns[0]?.weight || "dk",
      fiber: state.doc.yarns[0]?.fiber || "",
      metersPerSkein: state.doc.yarns[0]?.metersPerSkein || 200,
      hex: "#8f9a78",
      texture: "solid",
    });
    recompute();
    renderRail();
    scheduleSave();
  }
}

function onKey(event) {
  if (!state.doc || isTyping(event.target)) return;
  const meta = event.metaKey || event.ctrlKey;
  if (meta && event.key.toLowerCase() === "z") {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
  } else if (meta && event.key.toLowerCase() === "y") {
    event.preventDefault();
    redo();
  } else if (meta && event.key.toLowerCase() === "s") {
    event.preventDefault();
    save(true);
  } else if (meta && event.key === "0") {
    event.preventDefault();
    cad?.fit();
  } else if (state.workspace !== "layout" && editor?.handleKey(event)) {
    event.preventDefault();
  }
}

function snapshotEntry() {
  return JSON.stringify({
    doc: state.doc,
    view: preview?.captureView?.() || null,
  });
}

function readEntry(raw) {
  const data = JSON.parse(raw);
  if (data && data.doc && Array.isArray(data.doc.sizes)) return data;
  return { doc: data, view: null };
}

function pushUndo() {
  state.history.push(snapshotEntry());
  if (state.history.length > HISTORY_LIMIT) state.history.shift();
  state.future = [];
}

function undo() {
  if (!state.history.length) return;
  const current = snapshotEntry();
  const entry = readEntry(state.history.pop());
  state.future.push(current);
  if (state.future.length > HISTORY_LIMIT) state.future.shift();
  state.doc = entry.doc;
  afterHistory(entry.view);
}

function redo() {
  if (!state.future.length) return;
  const current = snapshotEntry();
  const entry = readEntry(state.future.pop());
  state.history.push(current);
  if (state.history.length > HISTORY_LIMIT) state.history.shift();
  state.doc = entry.doc;
  afterHistory(entry.view);
}

function afterHistory(view) {
  preview?.cancelMotion?.();
  recompute();
  updateChrome();
  if (view) preview?.restoreView?.(view);
  preview?.syncFromDocument?.();
  if (state.workspace === "layout") {
    renderRail();
    refreshStage();
  } else editor?.refresh();
  scheduleSave();
}

function mirrorPanel(key) {
  const mates = { sleeveL: "sleeveR", sleeveR: "sleeveL", frontL: "frontR", frontR: "frontL", saddleL: "saddleR", saddleR: "saddleL", front: "back", back: "front" };
  const mate = mates[key];
  if (!mate || !state.solved.panels[mate]) return;
  pushUndo();
  const sourceKey = `${state.solved.sizeCode}::${key}`;
  const source = state.doc.charts[sourceKey] || { stitches: {}, colours: {} };
  const cols = state.solved.panels[key].grid.cols;
  const flip = (map = {}) => {
    const next = {};
    Object.entries(map).forEach(([id, value]) => {
      const [row, col] = id.split(",").map(Number);
      next[`${row},${cols - 1 - col}`] = value;
    });
    return next;
  };
  state.doc.charts[`${state.solved.sizeCode}::${mate}`] = {
    stitches: flip(source.stitches),
    colours: flip(source.colours),
    mask: source.mask ? source.mask.map((spans) => spans.map(([a, b]) => [cols - 1 - b, cols - 1 - a])) : undefined,
  };
  touch();
  refreshStage();
}

function openSizeMenu(anchor) {
  const missing = SIZE_CODES.filter((code) => !state.doc.sizes.some((size) => size.code === code));
  if (!missing.length) return;
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.innerHTML = missing.map((code) => `<button type="button" data-size="${code}">${code} · chest ${SIZE_CATALOG[code].chest} cm</button>`).join("");
  const rect = anchor.getBoundingClientRect();
  menu.style.left = `${rect.left}px`;
  menu.style.top = `${rect.bottom + 6}px`;
  document.body.appendChild(menu);
  const close = () => menu.remove();
  menu.addEventListener("click", (event) => {
    const code = event.target.dataset.size;
    if (!code) return;
    pushUndo();
    const from = state.doc.activeSize;
    state.doc.sizes.push({ code, measurements: { ...SIZE_CATALOG[code] }, cadence: null });
    state.doc.sizes.sort((a, b) => SIZE_CODES.indexOf(a.code) - SIZE_CODES.indexOf(b.code));
    copyRepeatsToSize(state.doc, from, code);
    state.doc.activeSize = code;
    recompute();
    updateChrome();
    renderRail();
    refreshStage();
    scheduleSave();
    close();
  });
  setTimeout(() => document.addEventListener("click", close, { once: true }), 0);
}

function openCompare() {
  const rows = solveAll(state.doc);
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.innerHTML = `<div class="sheet"><div class="sheet-head"><h2>All sizes</h2><button type="button" class="text-btn" data-close>Close</button></div>
    <table><thead><tr><th>Size</th><th>Chest</th><th>Body sts</th><th>Sleeve sts</th><th>Yarn m</th><th>Seams</th></tr></thead>
    <tbody>${rows.map((solved) => `<tr><td>${escapeHtml(solved.sizeCode)}</td><td>${solved.finished.chest}</td><td>${bodySts(solved)}</td><td>${solved.panels.sleeveL?.hemSts ?? ""}</td><td>${solved.yardage.buffered}</td><td>${solved.seams.every((seam) => seam.ok) ? "Matched" : "Review"}</td></tr>`).join("")}</tbody></table></div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (event) => { if (event.target === modal || event.target.closest("[data-close]")) modal.remove(); });
}

function renderNotes() {
  const notes = document.getElementById("notes");
  if (!notes) return;
  notes.hidden = !state.notes;
  if (!state.notes || !state.compiled) return;
  notes.innerHTML = `<div class="notes-grid">${state.compiled.panels.map((panel) => `<article><h3>${escapeHtml(panel.name)}</h3>${panel.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}${panel.issues.map((issue) => `<p class="bad">${escapeHtml(issue.message)}</p>`).join("")}</article>`).join("")}<article><h3>Legend</h3>${state.compiled.legend.map((item) => `<p><b>${escapeHtml(item.abbr)}</b> ${escapeHtml(item.name)}</p>`).join("") || "<p>Knit and purl.</p>"}</article></div>`;
}

function scheduleSave() {
  state.save = "unsaved";
  updateStatus();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => save(false), 700);
}

async function save(manual) {
  if (!state.id || !state.doc) return;
  state.save = "saving";
  updateStatus();
  const response = await fetch(`api/project.php?id=${state.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state.doc),
  });
  state.save = response.ok ? "saved" : "unsaved";
  updateStatus(manual && !response.ok ? "Save failed" : "");
}

async function exportPdf() {
  updateStatus("Building PDF…");
  const sizes = solveAll(state.doc).map((solved) => ({
    code: solved.sizeCode,
    chest: solved.finished.chest,
    bodySts: bodySts(solved),
    sleeveSts: solved.panels.sleeveL?.hemSts || 0,
    meters: solved.yardage.buffered,
    seamOk: solved.seams.every((seam) => seam.ok),
  }));
  const active = {
    sizeCode: state.solved.sizeCode,
    finished: state.solved.finished,
    body: state.solved.body,
    easeCm: state.solved.easeCm,
    gauge: state.solved.gauge,
    warnings: state.solved.warnings,
    yardage: state.solved.yardage,
    easeReport: state.solved.easeReport,
    board: state.solved.board,
    seams: state.solved.seams,
    panels: Object.fromEntries(Object.entries(state.solved.panels).map(([key, panel]) => [key, {
      name: panel.name,
      colour: panel.colour,
      polygon: panel.polygon,
      place: panel.place,
      widthCm: panel.widthCm,
      heightCm: panel.heightCm,
      hemSts: panel.hemSts,
      rows: panel.rows,
      schematic: panel.schematic || null,
    }])),
  };
  const response = await fetch("api/export.php", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      document: state.doc,
      active,
      sizes,
      instructions: state.compiled,
      floats: analyzeFloats(state.doc, state.solved),
    }),
  });
  if (!response.ok) {
    updateStatus("PDF export failed");
    return;
  }
  const blob = await response.blob();
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${state.doc.title.replace(/[^\w.-]+/g, "-") || "knitforge"}.pdf`;
  link.click();
  URL.revokeObjectURL(link.href);
  updateStatus("PDF downloaded");
}

async function removeProject(id) {
  if (!confirm("Delete this pattern from the studio?")) return;
  await fetch(`api/project.php?id=${id}`, { method: "DELETE" });
  showLibrary();
}

function togglePreview() {
  state.preview = !state.preview;
  const dock = document.getElementById("preview");
  if (!dock) return;
  dock.hidden = !state.preview;
  if (state.preview) {
    preview?.destroy();
    preview = mountPreview(dock, {
      get: () => ({ doc: state.doc, solved: state.solved }),
      touch() { scheduleSave(); },
      history() { pushUndo(); },
    });
  } else {
    preview?.destroy();
    preview = null;
  }
  updateChrome();
}

function applyHighlight(hex) {
  const colour = /^#[0-9a-fA-F]{6}$/.test(hex || "") ? hex : DEFAULT_HIGHLIGHT;
  const root = document.documentElement;
  root.style.setProperty("--accent", colour);
  root.style.setProperty("--copper", colour);
  root.style.setProperty("--accent-soft", mixHex(colour, "#ffffff", 0.84));
  root.style.setProperty("--accent-hover", mixHex(colour, "#000000", 0.16));
  const ink = luminance(colour) > 0.62 ? "#1a1a1a" : "#ffffff";
  root.style.setProperty("--accent-ink", ink);
  root.style.setProperty("--copper-ink", ink);
}

function mixHex(a, b, t) {
  const pa = rgb(a);
  const pb = rgb(b);
  const ch = (i) => Math.round(pa[i] + (pb[i] - pa[i]) * t).toString(16).padStart(2, "0");
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance(hex) {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function bodySts(solved) {
  if (solved.panels.yoke && !solved.panels.front && !solved.panels.back) return solved.panels.yoke.hemSts || 0;
  const front = solved.panels.front?.hemSts || ((solved.panels.frontL?.hemSts || 0) + (solved.panels.frontR?.hemSts || 0));
  return front + (solved.panels.back?.hemSts || 0);
}

function when(iso) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Adelaide", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

function isTyping(target) {
  const tag = target?.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
