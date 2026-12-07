import { CONSTRUCTIONS, EASE_PRESETS, NECKLINES, YARN_TEXTURES, YARN_WEIGHTS, fromDisplay, toDisplay } from "./engine.js";

const MEASURES = [
  ["chest", "Chest", 30, 190],
  ["waist", "Waist", 28, 180],
  ["bodyLength", "Body length", 18, 95],
  ["sleeveLength", "Sleeve length", 12, 85],
  ["armhole", "Armhole / raglan depth", 6, 42],
  ["yokeDepth", "Yoke depth", 6, 42],
  ["upperArm", "Upper arm", 10, 64],
  ["wrist", "Wrist / cuff", 8, 34],
  ["neck", "Neck", 18, 58],
  ["shoulder", "Cross-shoulder", 14, 64],
];

export function inspectorHtml(doc, solved, selection) {
  const panel = selection ? solved.panels[selection] : null;
  const seams = panel ? solved.seams.filter((seam) => seam.aKey === panel.key || seam.bKey === panel.key) : [];
  return `
    <div class="rail-head">
      <h2>${panel ? escapeHtml(panel.name) : "Project"}</h2>
      <p>${panel ? `${panel.hemSts} cast-on sts · ${panel.rows} rows · ${panel.widthCm} × ${panel.heightCm} cm` : "Gauge, yarn, ease, and the settings shared by every size."}</p>
    </div>
    ${panel ? panelFields(doc, solved, panel, seams) : projectFields(doc, solved)}
  `;
}

function sizeMeasurements(doc) {
  return doc.sizes.find((item) => item.code === doc.activeSize)?.measurements || {};
}

function projectFields(doc, solved) {
  return `
    ${select("Construction", "construction", CONSTRUCTIONS.map((item) => [item.id, item.name]), doc.construction)}
    ${select("Direction", "direction", [["bottom_up", "Bottom-up"], ["top_down", "Top-down"]], doc.direction)}
    ${select("Method", "method", [["seamed", "Seamed"], ["seamless", "Seamless"]], doc.method)}
    ${select("Closure", "closure", [["pullover", "Pullover"], ["cardigan", "Cardigan"]], doc.closure)}
    ${select("Neckline", "neckline", NECKLINES.map((item) => [item.id, item.name]), doc.settings.neckline)}
    <h3>This size · ${escapeHtml(doc.activeSize)}</h3>
    ${measureField(doc, "chest")}
    ${measureField(doc, "bodyLength")}
    ${measureField(doc, "sleeveLength")}
    ${select("Ease", "easePreset", EASE_PRESETS.map((item) => [item.id, `${item.name} (${item.cm > 0 ? "+" : ""}${item.cm} cm)`]), doc.easePreset)}
    ${numField("Custom ease", "customEase", doc.customEaseCm, doc.units, -12, 36, 0.5)}
    <h3>Gauge per 10 cm</h3>
    ${plainNumber("Stitches", "gauge:stitches", doc.gauge.stitches, 8, 40, 0.5)}
    ${plainNumber("Rows", "gauge:rows", doc.gauge.rows, 8, 60, 0.5)}
    ${plainNumber("Blocking growth %", "gauge:growthPct", doc.gauge.growthPct, -15, 20, 0.5)}
    <h3>Shared finishing</h3>
    ${cmField("Ribbing", "setting:ribbingCm", doc.settings.ribbingCm, doc.units, 0, 18)}
    ${cmField("Neck rib", "setting:neckRibbingCm", doc.settings.neckRibbingCm, doc.units, 0.5, 12)}
    ${plainNumber("Raglan line sts", "setting:raglanLineSts", doc.settings.raglanLineSts, 1, 8, 1)}
    ${plainNumber("Yoke tiers", "setting:yokeTiers", doc.settings.yokeTiers, 3, 12, 1)}
    ${cmField("Saddle width", "setting:saddleWidthCm", doc.settings.saddleWidthCm, doc.units, 2, 16)}
    ${cmField("Shoulder drop", "setting:shoulderDropCm", doc.settings.shoulderDropCm, doc.units, 0, 14)}
    <label class="colour-field"><span>Highlight</span><input type="color" data-bind="setting:highlight" value="${safeHex(doc.settings.highlight || "#3d6b8c")}"></label>
    <label class="check"><input type="checkbox" data-bind="setting:waistShaping" ${doc.settings.waistShaping ? "checked" : ""}> Waist shaping</label>
    <h3>Yarn</h3>
    ${doc.yarns.map((yarn, index) => yarnFields(yarn, index)).join("")}
    <button type="button" class="text-btn" data-act="add-yarn">Add a colour</button>
    <h3>Ease check · ${escapeHtml(solved.sizeCode)}</h3>
    <ul class="ease-list">${solved.easeReport.map((point) => `<li class="${point.status}"><b>${escapeHtml(point.label)}</b><span>${point.easeCm} cm</span></li>`).join("")}</ul>
    <p class="readout">Buffered yarn ${solved.yardage.buffered} m · ${solved.yardage.skeins} skeins · ${solved.yardage.stitches} sts</p>
  `;
}

function panelFields(doc, solved, panel, seams) {
  const size = doc.sizes.find((item) => item.code === doc.activeSize);
  const show = new Set(["chest", "bodyLength", "sleeveLength", "upperArm", "wrist", "neck", "shoulder"]);
  if (["raglan", "hybrid", "set_in", "saddle"].includes(doc.construction)) show.add("armhole");
  if (doc.construction === "circular_yoke") show.add("yokeDepth");
  if (doc.construction === "modified_drop") show.add("armhole");
  return `
    <p class="kicker">Edits recalculate every mating panel for size ${escapeHtml(doc.activeSize)}.</p>
    ${MEASURES.filter(([key]) => show.has(key)).map(([key, label, min, max]) => cmField(label, `measure:${key}`, size.measurements[key], doc.units, min, max)).join("")}
    <h3>Shaping cadence</h3>
    <label class="check"><input type="checkbox" data-bind="cadenceMode" ${size.cadence?.mode === "manual" ? "checked" : ""}> Set the decrease schedule by hand</label>
    ${size.cadence?.mode === "manual" ? `${plainNumber("Every n rows", "cadence:every", size.cadence.every, 1, 12, 1)}${plainNumber("Times", "cadence:times", size.cadence.times, 1, 160, 1)}` : ""}
    <ul class="shaping">${(panel.shaping || []).map((item) => `<li>${escapeHtml(doc.direction === "top_down" ? item.textTopDown : item.textBottomUp)}</li>`).join("")}</ul>
    <h3>Mating edges</h3>
    <ul class="seam-list">${seams.map((seam) => `<li class="${seam.ok ? "ok" : "bad"}"><b>${escapeHtml(seam.label)}</b><span>${seam.stitchesA} / ${seam.stitchesB} sts · ${seam.lengthA} / ${seam.lengthB} cm</span><small>${escapeHtml(seam.note)}</small></li>`).join("") || "<li>No linked edge on this panel.</li>"}</ul>
  `;
}

function yarnFields(yarn, index) {
  return `
    <div class="yarn-card">
      <input data-bind="yarn:${index}:name" value="${escapeHtml(yarn.name)}" aria-label="Yarn name">
      <input data-bind="yarn:${index}:brand" value="${escapeHtml(yarn.brand || "")}" placeholder="Brand" aria-label="Brand">
      ${select("Weight", `yarn:${index}:weight`, YARN_WEIGHTS.map((item) => [item.id, item.name]), yarn.weight, true)}
      <input data-bind="yarn:${index}:fiber" value="${escapeHtml(yarn.fiber || "")}" placeholder="Fibre" aria-label="Fibre">
      ${plainNumber("Metres / skein", `yarn:${index}:metersPerSkein`, yarn.metersPerSkein, 20, 1000, 1)}
      <label class="colour-field"><span>Colour</span><input type="color" data-bind="yarn:${index}:hex" value="${safeHex(yarn.hex)}"></label>
      ${select("Texture", `yarn:${index}:texture`, YARN_TEXTURES.map((item) => [item.id, item.name]), yarn.texture, true)}
    </div>`;
}

function measureField(doc, key) {
  const spec = MEASURES.find((row) => row[0] === key);
  return cmField(spec[1], `measure:${key}`, sizeMeasurements(doc)[key], doc.units, spec[2], spec[3]);
}

function cmField(label, bind, cm, units, min, max) {
  const value = cm === null || cm === undefined || cm === "" ? "" : toDisplay(Number(cm), units);
  const unit = units === "in" ? "in" : "cm";
  const lo = toDisplay(min, units);
  const hi = toDisplay(max, units);
  return `<label class="field"><span>${label}</span><input type="range" min="${lo}" max="${hi}" step="0.1" value="${value}" data-bind="${bind}"><input type="number" min="${lo}" max="${hi}" step="0.1" value="${value}" data-bind="${bind}"><em>${unit}</em></label>`;
}

function numField(label, bind, cm, units, min, max, step) {
  const value = cm === null || cm === undefined || cm === "" ? "" : toDisplay(Number(cm), units);
  return `<label class="field"><span>${label}</span><input type="number" min="${min}" max="${max}" step="${step}" value="${value}" data-bind="${bind}" placeholder="preset"><em>${units}</em></label>`;
}

function plainNumber(label, bind, value, min, max, step) {
  return `<label class="field"><span>${label}</span><input type="number" min="${min}" max="${max}" step="${step}" value="${value ?? ""}" data-bind="${bind}"></label>`;
}

function select(label, bind, options, value, compact = false) {
  return `<label class="field ${compact ? "compact" : ""}"><span>${label}</span><select data-bind="${bind}">${options.map(([id, name]) => `<option value="${escapeHtml(id)}" ${id === value ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}</select></label>`;
}

export function applyBind(doc, bind, raw, checked) {
  const size = doc.sizes.find((item) => item.code === doc.activeSize);
  const [kind, a, b] = bind.split(":");
  if (kind === "construction") doc.construction = raw;
  if (kind === "direction") doc.direction = raw;
  if (kind === "method") doc.method = raw;
  if (kind === "closure") doc.closure = raw;
  if (kind === "neckline") doc.settings.neckline = raw;
  if (kind === "easePreset") {
    doc.easePreset = raw;
    doc.customEaseCm = null;
  }
  if (kind === "customEase") doc.customEaseCm = raw === "" ? null : fromDisplay(raw, doc.units);
  if (kind === "measure" && size) size.measurements[a] = fromDisplay(raw, doc.units);
  if (kind === "gauge") doc.gauge[a] = Number(raw);
  if (kind === "setting") {
    if (a === "waistShaping") doc.settings.waistShaping = !!checked;
    else if (["raglanLineSts", "yokeTiers", "hybridTransitionRows"].includes(a)) doc.settings[a] = Number(raw);
    else if (["ribbingCm", "neckRibbingCm", "saddleWidthCm", "shoulderDropCm"].includes(a)) doc.settings[a] = fromDisplay(raw, doc.units);
    else doc.settings[a] = raw;
  }
  if (kind === "cadenceMode" && size) {
    size.cadence = checked ? { mode: "manual", every: size.cadence?.every || 2, times: size.cadence?.times || 16 } : null;
  }
  if (kind === "cadence" && size) {
    size.cadence = { mode: "manual", every: size.cadence?.every || 2, times: size.cadence?.times || 16, [a]: Number(raw) };
    size.cadence[a] = Number(raw);
  }
  if (kind === "yarn") {
    const yarn = doc.yarns[Number(a)];
    if (!yarn) return;
    if (b === "metersPerSkein") yarn[b] = Number(raw);
    else yarn[b] = raw;
  }
}

function safeHex(hex) {
  return /^#[0-9a-fA-F]{6}$/.test(hex || "") ? hex : "#888888";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}
