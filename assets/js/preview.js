import { BODY_FORMS } from "./sizeCharts.js";
import { buildPreviewModel, garmentTextures } from "./GarmentDrapeEngine.js";
import { loadAnnyBody } from "./annyBody.js";
import { buildYarnAtlas } from "./yarnAtlas.js";
import {
  applyFit,
  assessSurface,
  bakeFit,
  commitSurface,
  controlsForPreview,
  dragHandles,
  ensureFit,
  relaxStep,
  resetFit,
  restPoint,
  restTargets,
  setLifted,
  slidePoint,
  snapPoints,
  snapSeams,
  translateModel,
} from "./fitEdit.js";

/**
 * Orbit preview. The dress form is lofted from the size chart, and the
 * knitted shell sits over it by the pattern ease. The camera orbits the
 * middle of the garment. Zooming in samples a yarn-fibre atlas and its normal map.
 */
export function mountPreview(dock, api) {
  dock.innerHTML = `<div class="preview-resize" title="Drag to resize the preview"></div><canvas class="preview-canvas"></canvas><div class="preview-marquee"></div><div class="preview-hud"></div><div class="preview-orbit" hidden></div><div class="preview-fit"></div>`;
  const resizeHandle = dock.querySelector(".preview-resize");
  const canvas = dock.querySelector("canvas");
  const marqueeEl = dock.querySelector(".preview-marquee");
  const hud = dock.querySelector(".preview-hud");
  const orbitPanel = dock.querySelector(".preview-orbit");
  const fitBar = dock.querySelector(".preview-fit");
  const nav = loadViewDefaults();
  let orbitOpen = false;
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
  const camera = { yaw: 0.55, pitch: 0.22, distance: 120, fov: 0.72, panX: 0, panY: 0, panZ: 0, pivot: [0, 0, 0], fitted: false, key: "" };
  let dragging = null;
  let buffers = null;
  let session = null;
  let editing = false;
  let selection = [];
  let modelSelected = false;
  let axisLock = null;
  let garmentGhost = false;
  let wireframe = false;
  let relaxFrame = 0;
  let lastMvp = null;
  let preserveView = false;
  const abort = new AbortController();
  const listen = { signal: abort.signal };

  if (!gl) {
    hud.textContent = "This browser cannot start the 3D preview.";
    return { refresh() {}, destroy() { abort.abort(); dock.innerHTML = ""; } };
  }

  const yarnTile = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 ? 1024 : 512;
  let yarnTex = null;
  let normalTex = null;
  function installYarn(knitImage) {
    try {
      const atlas = buildYarnAtlas(yarnTile, knitImage);
      if (yarnTex) gl.deleteTexture(yarnTex);
      if (normalTex) gl.deleteTexture(normalTex);
      yarnTex = textureOf(gl, atlas.albedo, false, false);
      normalTex = textureOf(gl, atlas.normal, false, false);
    } catch (error) {
      console.error(error);
    }
  }
  installYarn(null);

  const program = link(gl, VERT, FRAG);
  const markerProgram = link(gl, MARKER_VERT, MARKER_FRAG);
  const markerLocs = {
    pos: gl.getAttribLocation(markerProgram, "aPos"),
    mvp: gl.getUniformLocation(markerProgram, "uMvp"),
    color: gl.getUniformLocation(markerProgram, "uColor"),
  };
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || "The 3D preview could not start.";
    hud.textContent = log;
    return { refresh() {}, destroy() { abort.abort(); dock.innerHTML = ""; } };
  }
  const locs = {
    pos: gl.getAttribLocation(program, "aPos"),
    nor: gl.getAttribLocation(program, "aNor"),
    tan: gl.getAttribLocation(program, "aTan"),
    uv: gl.getAttribLocation(program, "aUv"),
    mvp: gl.getUniformLocation(program, "uMvp"),
    tex: gl.getUniformLocation(program, "uTex"),
    symbol: gl.getUniformLocation(program, "uSymbol"),
    light: gl.getUniformLocation(program, "uLight"),
    fill: gl.getUniformLocation(program, "uFill"),
    textured: gl.getUniformLocation(program, "uTextured"),
    bump: gl.getUniformLocation(program, "uBump"),
    yarn: gl.getUniformLocation(program, "uYarn"),
    normal: gl.getUniformLocation(program, "uNormal"),
    color: gl.getUniformLocation(program, "uColor"),
    alpha: gl.getUniformLocation(program, "uAlpha"),
    grid: gl.getUniformLocation(program, "uGrid"),
    seam: gl.getUniformLocation(program, "uSeam"),
    raglan: gl.getUniformLocation(program, "uRaglan"),
    yoke: gl.getUniformLocation(program, "uYoke"),
    underV: gl.getUniformLocation(program, "uUnderV"),
    shoulderV: gl.getUniformLocation(program, "uShoulderV"),
    yokeV: gl.getUniformLocation(program, "uYokeV"),
  };

  function resize() {
    const rect = dock.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(2, Math.floor(rect.width * dpr));
    canvas.height = Math.max(2, Math.floor((rect.height || 240) * dpr));
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function settings() {
    const { doc } = api.get();
    doc.settings = doc.settings || {};
    return doc.settings;
  }

  let request = 0;
  async function refresh() {
    const ticket = ++request;
    const { doc, solved } = api.get();
    if (!solved) return;
    resize();
    const form = doc.settings?.bodyForm || "unisex";
    const key = `${form}|${doc.construction}|${doc.method}|${solved.easeCm}|${doc.settings?.neckline}`;
    if (camera.key !== key) {
      camera.key = key;
    }
    let annyBody = null;
    try {
      annyBody = await loadAnnyBody(form, solved.sizeCode);
    } catch (error) {
      console.error(error);
    }
    if (ticket !== request) return;
    release(gl, buffers);
    const model = buildPreviewModel(doc, solved, annyBody);
    const textures = garmentTextures(doc, solved);
    const geoms = [model.mannequin.geom, ...model.garment.parts.map((part) => part.geom)];
    const rest = new Map();
    model.garment.parts.forEach((part) => {
      if (part.cols && part.rows) rest.set(part.id, Float32Array.from(part.geom.pos));
    });
    const center = centerGeoms(geoms);
    buffers = {
      body: meshFrom(gl, model.mannequin.geom, null, null, 0, 0),
      garment: model.garment.parts.map((part) => {
        const maps = part.role === "sleeve" ? textures.sleeve : textures.body;
        return {
          mesh: meshFrom(gl, part.geom, maps?.color, maps?.symbol, part.cols, part.rows),
          part,
        };
      }),
      height: model.mannequin.metrics.height,
    };
    session = null;
    if (model.surface) {
      session = {
        surface: model.surface,
        center,
        parts: model.garment.parts.filter((part) => part.cols && part.rows).map((part) => ({
          id: part.id,
          cols: part.cols,
          rows: part.rows,
          rest: rest.get(part.id),
          idx: part.geom.idx,
        })),
      };
      let sx = 0;
      let sy = 0;
      let sz = 0;
      let samples = 0;
      session.parts.forEach((part) => {
        const rest = part.rest;
        for (let i = 0; i < rest.length; i += 3) {
          sx += rest[i];
          sy += rest[i + 1];
          sz += rest[i + 2];
          samples += 1;
        }
      });
      session.mid = samples ? [sx / samples, sy / samples, sz / samples] : center.slice();
      session.targets = restTargets(session.parts, session.surface);
      const { doc: live, solved: liveSolved } = api.get();
      if (editing) ensureFit(live, liveSolved.sizeCode, session.parts);
      const controls = controlsForPreview(liveFit(), editing);
      if (controls) syncGarment(controls.handles, controls.translation);
      else if (editing) syncGarment([], [0, 0, 0]);
    }
    selection = selection.filter((id) => liveFit()?.handles?.some((handle) => handle.id === id));
    const keepView = preserveView ? captureView() : null;
    preserveView = false;
    if (camera.source !== model.source) {
      camera.distance = model.source === "anny" ? 340 : 118;
      camera.source = model.source;
      camera.fitted = true;
    }
    const middle = garmentCenter();
    if (keepView) {
      applyView(keepView);
      camera.anchored = true;
    } else if (camera.size !== solved.sizeCode || !camera.anchored) {
      camera.panX = 0;
      camera.panY = 0;
      camera.panZ = 0;
      camera.pivot = middle.slice();
      camera.anchored = true;
    }
    camera.size = solved.sizeCode;
    camera.home = {
      yaw: 0.55,
      pitch: 0.22,
      distance: camera.distance,
      fov: 0.72,
      panX: 0,
      panY: 0,
      panZ: 0,
      pivot: middle.slice(),
    };
    paintHud(doc);
    paintFit();
    draw();
  }

  function liveFit() {
    const { doc, solved } = api.get();
    if (!solved || !doc.fits || Array.isArray(doc.fits)) return null;
    return doc.fits[solved.sizeCode] || null;
  }

  function syncGarment(handles, translation = [0, 0, 0]) {
    if (!session || !buffers) return;
    const fit = liveFit();
    const posed = applyFit(session.parts, handles, session.surface, translation, { cloth: fit?.cloth });
    session.probes = assessSurface(session.parts, posed, session.surface, nav.density);
    posed.forEach((mesh) => {
      const item = buffers.garment.find((entry) => entry.part.id === mesh.id);
      if (!item) return;
      const pos = new Float32Array(mesh.pos.length);
      for (let i = 0; i < pos.length; i += 3) {
        pos[i] = mesh.pos[i] - session.center[0];
        pos[i + 1] = mesh.pos[i + 1] - session.center[1];
        pos[i + 2] = mesh.pos[i + 2] - session.center[2];
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, item.mesh.pos);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, pos);
      gl.bindBuffer(gl.ARRAY_BUFFER, item.mesh.nor);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.nor);
      gl.bindBuffer(gl.ARRAY_BUFFER, item.mesh.tan);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.tan);
    });
  }

  function handlePoint(handle) {
    const part = session.parts.find((item) => item.id === handle.part);
    const rest = restPoint(part, handle);
    const shift = garmentShift();
    return [
      rest[0] + handle.offset[0] + shift[0] - session.center[0],
      rest[1] + handle.offset[1] + shift[1] - session.center[1],
      rest[2] + handle.offset[2] + shift[2] - session.center[2],
    ];
  }

  function garmentShift() {
    const fit = liveFit();
    const controls = editing ? fit : controlsForPreview(fit, false);
    const translation = controls?.translation || [0, 0, 0];
    return translation;
  }

  function garmentCenter() {
    if (!session?.mid || !session.center) return [0, 0, 0];
    const shift = garmentShift();
    return [
      session.mid[0] + (shift[0] || 0) - session.center[0],
      session.mid[1] + (shift[1] || 0) - session.center[1],
      session.mid[2] + (shift[2] || 0) - session.center[2],
    ];
  }

  function objectCenter() {
    return garmentCenter();
  }

  function farPoint(point) {
    if (!nav.hideFar) return false;
    const basis = cameraBasis(camera);
    const center = garmentCenter();
    const towardCamera = (point[0] - center[0]) * basis.back[0]
      + (point[1] - center[1]) * basis.back[1]
      + (point[2] - center[2]) * basis.back[2];
    return towardCamera < -1.2;
  }

  function captureView() {
    return {
      yaw: camera.yaw,
      pitch: camera.pitch,
      distance: camera.distance,
      fov: camera.fov,
      panX: camera.panX,
      panY: camera.panY,
      panZ: camera.panZ || 0,
      pivot: (camera.pivot || garmentCenter()).slice(),
      selection: selection.slice(),
      modelSelected,
    };
  }

  function applyView(view) {
    if (!view) return;
    camera.yaw = view.yaw ?? camera.yaw;
    camera.pitch = view.pitch ?? camera.pitch;
    camera.distance = view.distance ?? camera.distance;
    camera.fov = view.fov ?? camera.fov;
    camera.panX = view.panX || 0;
    camera.panY = view.panY || 0;
    camera.panZ = view.panZ || 0;
    if (Array.isArray(view.pivot) && view.pivot.length === 3) camera.pivot = view.pivot.slice();
    if (Array.isArray(view.selection)) selection = view.selection.slice();
    modelSelected = Boolean(view.modelSelected);
  }

  function restoreView(view) {
    preserveView = true;
    applyView(view);
    paintFit();
    draw();
  }

  function syncFromDocument() {
    relaxFrame += 1;
    if (!session) return;
    const { doc, solved } = api.get();
    if (!solved) return;
    if (editing) ensureFit(doc, solved.sizeCode, session.parts);
    const controls = controlsForPreview(liveFit(), editing);
    syncGarment(controls ? controls.handles : [], controls ? controls.translation : [0, 0, 0]);
    selection = selection.filter((id) => liveFit()?.handles?.some((handle) => handle.id === id));
    paintFit();
    draw();
  }

  function cancelMotion() {
    relaxFrame += 1;
    dragging = null;
  }

  function paintHud(doc) {
    const form = doc.settings?.bodyForm || "unisex";
    const visible = doc.settings?.bodyVisible !== false;
    const tone = doc.settings?.bodyTone || "#d7d0c4";
    const opacity = doc.settings?.bodyOpacity ?? 1;
    const navigate = editing
      ? "View origin is the garment centre · Ctrl+middle pans with the cursor · Ctrl+left orbits at the cursor height · Shift+middle pans, left-right reversed · arrows step seams · Ctrl+X ghost · Ctrl+W wire"
      : "Drag to rotate · scroll to zoom · middle mouse to pan · Ctrl+X ghost · Ctrl+W wire";
    hud.innerHTML = `<span class="preview-note">${navigate}</span>
      ${doc.sizes.map((size) => `<button type="button" class="size-tab ${size.code === doc.activeSize ? "on" : ""}" data-act="size" data-size="${escapeHtml(size.code)}">${escapeHtml(size.code)}</button>`).join("")}
      <label class="preview-note">Form
        <select data-preview="form">${BODY_FORMS.map((item) => `<option value="${item.id}" ${item.id === form ? "selected" : ""}>${item.name}</option>`).join("")}</select>
      </label>
      <button type="button" class="size-tab ${visible ? "on" : ""}" data-preview="body">${visible ? "Hide body form" : "Show body form"}</button>
      <label class="preview-note">Opacity <input data-preview="opacity" type="range" min="0.15" max="1" step="0.05" value="${opacity}"></label>
      <label class="preview-note">Tone <input data-preview="tone" type="color" value="${tone}"></label>
      <button type="button" class="size-tab ${orbitOpen ? "on" : ""}" data-preview="orbit">Orbit</button>`;
    paintOrbit();
  }

  function paintOrbit() {
    if (!orbitPanel) return;
    orbitPanel.hidden = !orbitOpen;
    if (!orbitOpen) return;
    orbitPanel.innerHTML = `<strong>View</strong>
      <label><input data-view="panX" type="checkbox" ${nav.panX ? "checked" : ""}> Reverse pan left / right</label>
      <label><input data-view="panY" type="checkbox" ${nav.panY ? "checked" : ""}> Reverse pan up / down</label>
      <label><input data-view="orbitX" type="checkbox" ${nav.orbitX ? "checked" : ""}> Reverse orbit left / right</label>
      <label><input data-view="orbitY" type="checkbox" ${nav.orbitY ? "checked" : ""}> Reverse orbit up / down</label>
      <label><input data-view="hideFar" type="checkbox" ${nav.hideFar ? "checked" : ""}> Hide far side vertices</label>
      <p class="preview-orbit-note">Saved on this browser. Shift still flips pan left / right once more.</p>`;
  }

  function panFlags(shift) {
    return {
      reverseX: Boolean(nav.panX) !== Boolean(shift),
      reverseY: !nav.panY,
    };
  }

  function orbitScale() {
    return {
      x: nav.orbitX ? -1 : 1,
      y: nav.orbitY ? -1 : 1,
    };
  }

  function saveNav() {
    localStorage.setItem(VIEW_KEY, JSON.stringify({
      panX: nav.panX,
      panY: nav.panY,
      orbitX: nav.orbitX,
      orbitY: nav.orbitY,
      hideFar: nav.hideFar,
      density: nav.density,
    }));
  }

  function paintFit() {
    if (!fitBar) return;
    if (!session) {
      fitBar.innerHTML = "";
      return;
    }
    const fit = liveFit();
    const controls = editing ? fit : null;
    const selected = new Set(selection);
    const seams = [];
    controls?.handles?.forEach((handle) => {
      if (!selected.has(handle.id)) return;
      const key = `${handle.part}:${handle.seam}`;
      if (!seams.includes(key)) seams.push(key);
    });
    const twoSeams = seams.length === 2 && seams[0].split(":")[0] !== seams[1].split(":")[0];
    const chosen = controls?.handles?.filter((handle) => selected.has(handle.id)) || [];
    const twoPoints = chosen.length === 2 && chosen[0].part !== chosen[1].part;
    const lifted = chosen.length > 0 && chosen.every((handle) => handle.lifted);
    const baked = Boolean(fit?.bake);
    const axisNote = axisLock ? ` ${axisLock.toUpperCase()} axis` : "";
    const surfaceSet = Boolean(fit?.surface?.set) && fit.surface.density === nav.density;
    const probe = session?.probes;
    const surfaceDetail = probe ? ` ${probe.worstEase.toFixed(1)} cm off the ease, ${probe.spacingFaults} uneven gaps.` : "";
    const surfaceNote = editing ? (surfaceSet ? " Surface grid set." : ` Surface grid not set.${surfaceDetail}`) : "";
    fitBar.innerHTML = `<button type="button" class="size-tab ${editing ? "on" : ""}" data-fit="edit">${editing ? "Close edit" : "Edit fit"}</button>
      <button type="button" class="size-tab" data-fit="lift" ${editing && chosen.length ? "" : "disabled"}>${lifted ? "Drop" : "Lift"}</button>
      <button type="button" class="size-tab" data-fit="snap-seams" ${editing && twoSeams ? "" : "disabled"}>Snap seams</button>
      <button type="button" class="size-tab" data-fit="snap-points" ${editing && twoPoints ? "" : "disabled"}>Snap points</button>
      <button type="button" class="size-tab" data-fit="relax" ${editing ? "" : "disabled"}>Relax</button>
      <button type="button" class="size-tab" data-fit="bake" ${editing ? "" : "disabled"}>Bake fit</button>
      <button type="button" class="size-tab" data-fit="reset" ${editing ? "" : "disabled"}>Reset</button>
      <button type="button" class="size-tab ${nav.hideFar ? "on" : ""}" data-fit="far">${nav.hideFar ? "Far side hidden" : "Hide far side"}</button>
      <label class="preview-note">Grid <input data-surface="density" type="range" min="3" max="12" step="1" value="${nav.density}" ${editing ? "" : "disabled"}> ${nav.density}</label>
      <span class="preview-note">${editing ? `Drag a box around points. A selected seam turns green. Neighbours turn light blue. Left and right step along the seam; up and down step through seams.${axisNote}${garmentGhost ? " Ghost on." : ""}${wireframe ? " Wireframe on." : ""}${surfaceNote}` : baked ? "Baked fit for this size" : "Automatic drape"}</span>`;
  }

  function draw() {
    if (!buffers) return;
    const { doc } = api.get();
    const visible = doc.settings?.bodyVisible !== false;
    const tone = hexRgb(doc.settings?.bodyTone || "#d7d0c4");
    const opacity = Number(doc.settings?.bodyOpacity ?? 1);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0.965, 0.965, 0.965, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const aspect = canvas.width / Math.max(1, canvas.height);
    const mvp = multiply(perspective(camera.fov || 0.72, aspect, 0.2, 900), look(camera));
    gl.useProgram(program);
    gl.uniformMatrix4fv(locs.mvp, false, mvp);
    gl.uniform3f(locs.light, 0.32, 0.86, 0.42);
    gl.uniform3f(locs.fill, -0.55, 0.25, -0.35);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, yarnTex);
    gl.uniform1i(locs.yarn, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, normalTex);
    gl.uniform1i(locs.normal, 3);
    if (wireframe) {
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1, 1);
    }
    if (visible) {
      gl.uniform1f(locs.textured, 0);
      gl.uniform1f(locs.bump, 0);
      gl.uniform1f(locs.alpha, opacity);
      gl.uniform3f(locs.color, tone[0], tone[1], tone[2]);
      gl.uniform1f(locs.seam, 0);
      paintMesh(gl, locs, buffers.body);
    }
    gl.uniform1f(locs.textured, 1);
    gl.uniform1f(locs.bump, 8.0);
    gl.uniform1f(locs.alpha, garmentGhost ? 0.5 : 1);
    buffers.garment.forEach(({ mesh, part }) => {
      gl.uniform2f(locs.grid, part.grid[0], part.grid[1]);
      gl.uniform1f(locs.seam, part.seam);
      gl.uniform1f(locs.raglan, part.raglan);
      gl.uniform1f(locs.yoke, part.yoke);
      gl.uniform1f(locs.underV, part.underV);
      gl.uniform1f(locs.shoulderV, part.shoulderV);
      gl.uniform1f(locs.yokeV, part.yokeV);
      paintMesh(gl, locs, mesh);
    });
    if (wireframe) {
      gl.disable(gl.POLYGON_OFFSET_FILL);
      if (visible) paintWire(gl, markerProgram, markerLocs, mvp, buffers.body);
      buffers.garment.forEach(({ mesh }) => paintWire(gl, markerProgram, markerLocs, mvp, mesh));
    }
    lastMvp = mvp;
    if (editing && session) drawMarkers(mvp);
  }

  function pickEdit(event) {
    if (!editing || !session || !lastMvp) return null;
    const fit = liveFit();
    if (!fit) return null;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let best = null;
    fit.handles.forEach((handle) => {
      const point = handlePoint(handle);
      if (farPoint(point)) return;
      const screen = projectPoint(canvas, point, lastMvp);
      const dist = Math.hypot(screen.x - x, screen.y - y);
      if (dist < 16 && (!best || dist < best.dist)) best = { dist, ids: [handle.id] };
    });
    if (best) return best;
    const seams = new Map();
    fit.handles.forEach((handle) => {
      const key = `${handle.part}:${handle.seam}`;
      if (!seams.has(key)) seams.set(key, []);
      seams.get(key).push(handle);
    });
    seams.forEach((group) => {
      const ordered = group.slice().sort((a, b) => a.gu + a.gv - (b.gu + b.gv));
      for (let i = 0; i < ordered.length - 1; i++) {
        const aPoint = handlePoint(ordered[i]);
        const bPoint = handlePoint(ordered[i + 1]);
        if (farPoint(aPoint) && farPoint(bPoint)) continue;
        const a = projectPoint(canvas, aPoint, lastMvp);
        const b = projectPoint(canvas, bPoint, lastMvp);
        const dist = segmentDistance(x, y, a, b);
        if (dist < 12 && (!best || dist < best.dist)) best = { dist, ids: ordered.map((handle) => handle.id) };
      }
    });
    return best;
  }

  function drawMarkers(mvp) {
    const fit = liveFit();
    if (!fit || !gl.getProgramParameter(markerProgram, gl.LINK_STATUS)) return;
    gl.useProgram(markerProgram);
    gl.uniformMatrix4fv(markerLocs.mvp, false, mvp);
    if (garmentGhost) gl.disable(gl.DEPTH_TEST);
    const selected = new Set(selection);
    const seams = new Map();
    fit.handles.forEach((handle) => {
      const key = `${handle.part}:${handle.seam}`;
      if (!seams.has(key)) seams.set(key, []);
      seams.get(key).push(handle);
    });
    const neighbors = new Set();
    seams.forEach((group) => {
      group.sort((a, b) => a.gu + a.gv - (b.gu + b.gv));
      group.forEach((handle, index) => {
        if (!selected.has(handle.id)) return;
        [index - 1, index + 1].forEach((slot) => {
          const other = group[slot];
          if (other && !selected.has(other.id)) neighbors.add(other.id);
        });
      });
    });
    const seamBlue = [0.22, 0.4, 0.78, 0.95];
    const lightBlue = [0.64, 0.86, 0.98, 1];
    const seamGreen = [0.16, 0.74, 0.32, 1];
    seams.forEach((group) => {
      const seamOn = group.length > 0 && group.every((handle) => selected.has(handle.id));
      for (let index = 0; index < group.length - 1; index++) {
        const a = group[index];
        const b = group[index + 1];
        if (farPoint(handlePoint(a)) && farPoint(handlePoint(b))) continue;
        const linked = (selected.has(a.id) && neighbors.has(b.id)) || (selected.has(b.id) && neighbors.has(a.id));
        const color = seamOn ? seamGreen : linked ? lightBlue : seamBlue;
        paintMarker(gl, markerLocs, [...handlePoint(a), ...handlePoint(b)], gl.LINES, color);
      }
    });
    fit.handles.forEach((handle) => {
      if (farPoint(handlePoint(handle))) return;
      const on = selected.has(handle.id);
      const seamOn = fit.handles.filter((item) => item.part === handle.part && item.seam === handle.seam).every((item) => selected.has(item.id));
      const color = seamOn ? seamGreen : neighbors.has(handle.id) ? lightBlue : handle.lifted ? (on ? [0.9, 0.28, 0.16, 1] : [0.86, 0.52, 0.16, 1]) : (on ? [0.95, 0.48, 0.18, 1] : [0.24, 0.45, 0.86, 1]);
      const worldPerPx = 2 * Math.tan((camera.fov || 0.72) / 2) * camera.distance / Math.max(1, canvas.clientHeight);
      paintMarker(gl, markerLocs, gem(handlePoint(handle), Math.max(1.4, worldPerPx * 7)), gl.TRIANGLES, color);
    });
    gl.disable(gl.DEPTH_TEST);
      const origin = gizmoOrigin();
      const length = axisLength();
      WORLD_AXES.forEach((axis) => {
        const active = axisLock === axis.id;
        const color = active ? [1, 0.86, 0.2, 1] : axis.color;
        const arrow = arrowMesh(origin, axis.dir, length);
        paintMarker(gl, markerLocs, arrow.line, gl.LINES, color);
        paintMarker(gl, markerLocs, arrow.tris, gl.TRIANGLES, color);
      });
    if (editing && session.probes?.nodes) {
      const worldPerPx = 2 * Math.tan((camera.fov || 0.72) / 2) * camera.distance / Math.max(1, canvas.clientHeight);
      const dot = Math.max(1.05, worldPerPx * 4.6);
      const settled = Boolean(fit.surface?.set) && fit.surface.density === nav.density;
      session.probes.nodes.forEach((node) => {
        const point = [
          node.point[0] - session.center[0],
          node.point[1] - session.center[1],
          node.point[2] - session.center[2],
        ];
        if (farPoint(point)) return;
        paintMarker(gl, markerLocs, gem(point, dot), gl.TRIANGLES, settled ? [0.05, 0.78, 0.62, 1] : [0.95, 0.38, 0.1, 1]);
      });
    }
    gl.enable(gl.DEPTH_TEST);
  }

  function gizmoOrigin() {
    if (modelSelected || !selection.length) return objectCenter();
    const fit = liveFit();
    const chosen = fit?.handles?.filter((handle) => selection.includes(handle.id)) || [];
    if (!chosen.length) return objectCenter();
    const sum = [0, 0, 0];
    chosen.forEach((handle) => {
      const point = handlePoint(handle);
      sum[0] += point[0];
      sum[1] += point[1];
      sum[2] += point[2];
    });
    return sum.map((value) => value / chosen.length);
  }

  function axisLength() {
    const worldPerPx = 2 * Math.tan((camera.fov || 0.72) / 2) * camera.distance / Math.max(1, canvas.clientHeight);
    return Math.max(8, worldPerPx * 78);
  }

  function pickAxis(event) {
    if (!lastMvp) return null;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const origin = gizmoOrigin();
    const length = axisLength();
    let best = null;
    WORLD_AXES.forEach((axis) => {
      const tip = [
        origin[0] + axis.dir[0] * length,
        origin[1] + axis.dir[1] * length,
        origin[2] + axis.dir[2] * length,
      ];
      const dist = segmentDistance(x, y, projectPoint(canvas, origin, lastMvp), projectPoint(canvas, tip, lastMvp));
      if (dist < 14 && (!best || dist < best.dist)) best = { dist, axis: axis.id };
    });
    return best ? best.axis : null;
  }

  function pointerRay(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const basis = cameraBasis(camera);
    const forward = [-basis.back[0], -basis.back[1], -basis.back[2]];
    const ndcX = (x / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = 1 - (y / Math.max(1, rect.height)) * 2;
    const halfH = Math.tan((camera.fov || 0.72) / 2);
    const halfW = halfH * (rect.width / Math.max(1, rect.height));
    return {
      origin: basis.eye,
      dir: normalize([
        forward[0] + basis.right[0] * ndcX * halfW + basis.up[0] * ndcY * halfH,
        forward[1] + basis.right[1] * ndcX * halfW + basis.up[1] * ndcY * halfH,
        forward[2] + basis.right[2] * ndcX * halfW + basis.up[2] * ndcY * halfH,
      ]),
    };
  }

  function pickGarment(event) {
    if (!session) return false;
    const fit = liveFit();
    const posed = applyFit(session.parts, fit?.handles || [], session.surface, fit?.translation || [0, 0, 0], { cloth: fit?.cloth });
    const { origin, dir } = pointerRay(event);
    let best = Infinity;
    session.parts.forEach((part) => {
      const mesh = posed.find((item) => item.id === part.id);
      if (!mesh || !part.idx) return;
      for (let index = 0; index < part.idx.length; index += 3) {
        const tri = [part.idx[index], part.idx[index + 1], part.idx[index + 2]].map((vertex) => [
          mesh.pos[vertex * 3] - session.center[0],
          mesh.pos[vertex * 3 + 1] - session.center[1],
          mesh.pos[vertex * 3 + 2] - session.center[2],
        ]);
        const hit = rayTriangle(origin, dir, tri[0], tri[1], tri[2]);
        if (hit != null && hit < best) best = hit;
      }
    });
    return best < Infinity;
  }

  hud.addEventListener("click", (event) => {
    const control = event.target.closest("[data-preview]");
    if (!control) return;
    if (control.dataset.preview === "orbit") {
      event.stopPropagation();
      orbitOpen = !orbitOpen;
      paintHud(api.get().doc);
      return;
    }
    if (control.dataset.preview !== "body") return;
    event.stopPropagation();
    const current = settings();
    current.bodyVisible = current.bodyVisible === false;
    draw();
    paintHud(api.get().doc);
    api.touch?.();
  }, listen);
  orbitPanel.addEventListener("change", (event) => {
    const key = event.target.dataset.view;
    if (!key) return;
    event.stopPropagation();
    nav[key] = event.target.checked;
    saveNav();
  }, listen);
  orbitPanel.addEventListener("pointerdown", (event) => event.stopPropagation(), listen);
  fitBar.addEventListener("input", (event) => {
    if (event.target.dataset.surface !== "density") return;
    nav.density = Math.max(3, Math.min(12, Math.round(Number(event.target.value) || 6)));
    const label = event.target.parentElement;
    if (label) label.lastChild.textContent = ` ${nav.density}`;
    const fit = liveFit();
    if (fit?.surface) fit.surface.set = false;
    const controls = controlsForPreview(fit, editing);
    if (controls && session) syncGarment(controls.handles, controls.translation);
    draw();
  }, listen);
  fitBar.addEventListener("change", (event) => {
    if (event.target.dataset.surface !== "density") return;
    saveNav();
    api.touch?.();
    paintFit();
  }, listen);
  hud.addEventListener("change", (event) => {
    const kind = event.target.dataset.preview;
    if (!kind) return;
    const current = settings();
    if (kind === "form") current.bodyForm = event.target.value;
    if (kind === "tone") current.bodyTone = event.target.value;
    if (kind === "opacity") current.bodyOpacity = Number(event.target.value);
    if (kind === "form") refresh();
    else draw();
    api.touch?.();
  }, listen);
  hud.addEventListener("input", (event) => {
    if (event.target.dataset.preview !== "opacity" && event.target.dataset.preview !== "tone") return;
    const current = settings();
    if (event.target.dataset.preview === "opacity") current.bodyOpacity = Number(event.target.value);
    if (event.target.dataset.preview === "tone") current.bodyTone = event.target.value;
    draw();
  }, listen);

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function showMarquee(x0, y0, x1, y1) {
    marqueeEl.style.display = "block";
    marqueeEl.style.left = `${Math.min(x0, x1)}px`;
    marqueeEl.style.top = `${Math.min(y0, y1)}px`;
    marqueeEl.style.width = `${Math.abs(x1 - x0)}px`;
    marqueeEl.style.height = `${Math.abs(y1 - y0)}px`;
  }

  function hideMarquee() {
    marqueeEl.style.display = "none";
  }

  function selectInRect(x0, y0, x1, y1, add) {
    const fit = liveFit();
    if (!fit || !lastMvp) return;
    const left = Math.min(x0, x1);
    const right = Math.max(x0, x1);
    const top = Math.min(y0, y1);
    const bottom = Math.max(y0, y1);
    const ids = [];
    fit.handles.forEach((handle) => {
      const point = handlePoint(handle);
      if (farPoint(point)) return;
      const screen = projectPoint(canvas, point, lastMvp);
      if (screen.x >= left && screen.x <= right && screen.y >= top && screen.y <= bottom) ids.push(handle.id);
    });
    if (add) {
      const idsNow = new Set(selection);
      ids.forEach((id) => idsNow.add(id));
      selection = [...idsNow];
    } else selection = ids;
    modelSelected = false;
  }

  function seamKeys(fit) {
    const keys = [];
    fit.handles.forEach((handle) => {
      const key = `${handle.part}:${handle.seam}`;
      if (!keys.includes(key)) keys.push(key);
    });
    return keys;
  }

  function seamGroup(fit, key) {
    const split = key.indexOf(":");
    const part = key.slice(0, split);
    const seam = key.slice(split + 1);
    return fit.handles
      .filter((handle) => handle.part === part && handle.seam === seam)
      .sort((a, b) => a.gu + a.gv - (b.gu + b.gv));
  }

  function stepSelection(key) {
    const fit = liveFit();
    if (!fit?.handles?.length) return;
    const seams = seamKeys(fit);
    modelSelected = false;
    if (key === "arrowup" || key === "arrowdown") {
      const step = key === "arrowdown" ? 1 : -1;
      let index = 0;
      if (selection.length) {
        const current = fit.handles.find((handle) => handle.id === selection[0]);
        if (current) index = Math.max(0, seams.indexOf(`${current.part}:${current.seam}`));
        index = (index + step + seams.length) % seams.length;
      } else index = key === "arrowdown" ? 0 : seams.length - 1;
      selection = seamGroup(fit, seams[index]).map((handle) => handle.id);
      return;
    }
    if (!selection.length) {
      const group = seamGroup(fit, seams[0]);
      selection = [key === "arrowright" ? group[0].id : group[group.length - 1].id];
      return;
    }
    const current = fit.handles.find((handle) => handle.id === selection[selection.length - 1]);
    if (!current) return;
    const group = seamGroup(fit, `${current.part}:${current.seam}`);
    if (selection.length > 1) {
      selection = [key === "arrowright" ? group[0].id : group[group.length - 1].id];
      return;
    }
    let index = group.findIndex((handle) => handle.id === current.id);
    index = (index + (key === "arrowright" ? 1 : -1) + group.length) % group.length;
    selection = [group[index].id];
  }

  function cursorHeightPivot(event) {
    const center = objectCenter();
    const basis = cameraBasis(camera);
    const forward = [-basis.back[0], -basis.back[1], -basis.back[2]];
    const ray = pointerRay(event);
    const denom = forward[0] * ray.dir[0] + forward[1] * ray.dir[1] + forward[2] * ray.dir[2];
    let y = center[1];
    if (Math.abs(denom) > 1e-5) {
      const t = (
        forward[0] * (center[0] - ray.origin[0])
        + forward[1] * (center[1] - ray.origin[1])
        + forward[2] * (center[2] - ray.origin[2])
      ) / denom;
      if (t > 0) y = ray.origin[1] + ray.dir[1] * t;
    }
    return [center[0], y, center[2]];
  }

  let resizing = null;
  resizeHandle.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
    resizing = { y: event.clientY, height: dock.getBoundingClientRect().height };
    resizeHandle.classList.add("dragging");
    resizeHandle.setPointerCapture(event.pointerId);
  }, listen);
  resizeHandle.addEventListener("pointermove", (event) => {
    if (!resizing) return;
    const parent = dock.parentElement.getBoundingClientRect();
    const next = resizing.height + (resizing.y - event.clientY);
    const height = Math.max(140, Math.min(Math.max(180, parent.height - 80), next));
    dock.style.height = `${height}px`;
    dock.style.flex = "0 0 auto";
    resize();
    draw();
  }, listen);
  resizeHandle.addEventListener("pointerup", () => {
    resizing = null;
    resizeHandle.classList.remove("dragging");
  }, listen);
  resizeHandle.addEventListener("pointercancel", () => {
    resizing = null;
    resizeHandle.classList.remove("dragging");
  }, listen);

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    if (editing && event.button === 1) {
      if (event.shiftKey) {
        const flags = panFlags(true);
        dragging = { kind: "pan", x: event.clientX, y: event.clientY, panX: camera.panX, panY: camera.panY, panZ: camera.panZ || 0, reverseX: flags.reverseX, reverseY: flags.reverseY };
      } else if (event.ctrlKey) {
        const flags = panFlags(false);
        dragging = { kind: "pan", x: event.clientX, y: event.clientY, panX: camera.panX, panY: camera.panY, panZ: camera.panZ || 0, reverseX: flags.reverseX, reverseY: flags.reverseY };
      } else {
        dragging = { kind: "orbit", x: event.clientX, y: event.clientY, yaw: camera.yaw, pitch: camera.pitch };
      }
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (editing && event.button === 0 && event.ctrlKey) {
      const pivot = cursorHeightPivot(event);
      camera.pivot = pivot;
      camera.panX = 0;
      camera.panY = 0;
      camera.panZ = 0;
      dragging = { kind: "orbit", x: event.clientX, y: event.clientY, yaw: camera.yaw, pitch: camera.pitch };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (editing && event.button === 0) {
      const axis = pickAxis(event);
      if (axis) {
        if (!selection.length) modelSelected = true;
        dragging = {
          kind: selection.length ? "fit" : "model",
          moved: false,
          x: event.clientX,
          y: event.clientY,
          ids: selection.slice(),
          axis,
          anchor: gizmoOrigin(),
        };
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      const hit = pickEdit(event);
      if (hit) {
        modelSelected = false;
        if (event.shiftKey) {
          const ids = new Set(selection);
          hit.ids.forEach((id) => { if (ids.has(id)) ids.delete(id); else ids.add(id); });
          selection = [...ids];
        } else if (!hit.ids.every((id) => selection.includes(id)) || selection.length !== hit.ids.length) {
          selection = hit.ids;
        }
        dragging = { kind: "fit", moved: false, x: event.clientX, y: event.clientY, ids: selection.slice(), axis: null, anchor: gizmoOrigin() };
        paintFit();
        draw();
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      const point = canvasPoint(event);
      dragging = { kind: "marquee", x: event.clientX, y: event.clientY, cx: point.x, cy: point.y, ex: point.x, ey: point.y, garment: pickGarment(event), active: false, add: event.shiftKey };
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button === 0) camera.pivot = objectCenter();
    const viewPan = panFlags(false);
    dragging = { kind: "view", button: event.button, x: event.clientX, y: event.clientY, yaw: camera.yaw, pitch: camera.pitch, panX: camera.panX, panY: camera.panY, panZ: camera.panZ || 0, reverseX: viewPan.reverseX, reverseY: viewPan.reverseY };
    canvas.setPointerCapture(event.pointerId);
  }, listen);
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragging.x;
    const dy = event.clientY - dragging.y;
    if (dragging.kind === "marquee") {
      const point = canvasPoint(event);
      dragging.ex = point.x;
      dragging.ey = point.y;
      if (!dragging.active && Math.hypot(point.x - dragging.cx, point.y - dragging.cy) > 4) dragging.active = true;
      if (dragging.active) showMarquee(dragging.cx, dragging.cy, point.x, point.y);
      return;
    }
    if (!dragging.moved && (dragging.kind === "orbit" || dragging.kind === "pan" || dragging.kind === "view") && Math.hypot(dx, dy) > 1) {
      dragging.moved = true;
      api.history?.();
    }
    if (dragging.kind === "fit" || dragging.kind === "model") {
      dragging.x = event.clientX;
      dragging.y = event.clientY;
      if (!dragging.moved) {
        dragging.moved = true;
        api.history?.();
      }
      const fit = liveFit();
      const axis = dragging.axis || axisLock;
      if (fit && (dx || dy)) {
        let delta = worldDelta(camera, canvas, dx, dy, dragging.anchor || objectCenter());
        if (axis === "z") delta = [delta[0], delta[1], -delta[2]];
        if (dragging.kind === "model") {
          const before = garmentCenter();
          translateModel(fit, delta, axis);
          const after = garmentCenter();
          camera.pivot = [
            (camera.pivot?.[0] || 0) + after[0] - before[0],
            (camera.pivot?.[1] || 0) + after[1] - before[1],
            (camera.pivot?.[2] || 0) + after[2] - before[2],
          ];
        } else dragHandles(fit, session.parts, session.surface, dragging.ids, delta, axis);
        syncGarment(fit.handles, fit.translation);
      }
    } else if (dragging.kind === "pan") {
      const basis = cameraBasis(camera);
      const scale = 2 * Math.tan((camera.fov || 0.72) / 2) * camera.distance / Math.max(1, canvas.clientHeight);
      const horizontal = (dragging.reverseX ? 1 : -1) * dx * scale;
      const vertical = (dragging.reverseY ? 1 : -1) * dy * scale;
      camera.panX = dragging.panX + basis.right[0] * horizontal + basis.up[0] * vertical;
      camera.panY = dragging.panY + basis.right[1] * horizontal + basis.up[1] * vertical;
      camera.panZ = (dragging.panZ || 0) + basis.right[2] * horizontal + basis.up[2] * vertical;
    } else if (dragging.kind === "view" && dragging.button === 1) {
      const basis = cameraBasis(camera);
      const scale = 2 * Math.tan((camera.fov || 0.72) / 2) * camera.distance / Math.max(1, canvas.clientHeight);
      const horizontal = (dragging.reverseX ? 1 : -1) * dx * scale;
      const vertical = (dragging.reverseY ? 1 : -1) * dy * scale;
      camera.panX = dragging.panX + basis.right[0] * horizontal + basis.up[0] * vertical;
      camera.panY = dragging.panY + basis.right[1] * horizontal + basis.up[1] * vertical;
      camera.panZ = (dragging.panZ || 0) + basis.right[2] * horizontal + basis.up[2] * vertical;
    } else {
      const turn = orbitScale();
      camera.yaw = dragging.yaw + dx * 0.01 * turn.x;
      camera.pitch = Math.max(-1.2, Math.min(1.2, dragging.pitch - dy * 0.01 * turn.y));
    }
    draw();
  }, listen);
  canvas.addEventListener("pointerup", (event) => {
    if (dragging?.kind === "marquee") {
      hideMarquee();
      if (dragging.active) selectInRect(dragging.cx, dragging.cy, dragging.ex, dragging.ey, dragging.add || event.shiftKey);
      else if (dragging.garment) {
        selection = [];
        modelSelected = true;
      } else {
        selection = [];
        modelSelected = false;
      }
      paintFit();
      draw();
    } else if (dragging?.kind === "fit" || dragging?.kind === "model") api.touch?.();
    axisLock = null;
    dragging = null;
    if (editing) paintFit();
  }, listen);
  window.addEventListener("keydown", (event) => {
    if (event.target?.closest?.("input, textarea, select")) return;
    const key = event.key.toLowerCase();
    if (editing && !dragging && !event.ctrlKey && !event.metaKey && !event.altKey && key.startsWith("arrow")) {
      event.preventDefault();
      event.stopPropagation();
      stepSelection(key);
      paintFit();
      draw();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === "x" || key === "w") && !event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      if (key === "x") garmentGhost = !garmentGhost;
      if (key === "w") wireframe = !wireframe;
      paintFit();
      draw();
      return;
    }
    if (!editing || !dragging || event.repeat || event.ctrlKey || event.metaKey) return;
    if (key !== "x" && key !== "y" && key !== "z") return;
    event.preventDefault();
    const next = event.shiftKey ? { x: "yz", y: "xz", z: "xy" }[key] : key;
    axisLock = axisLock === next ? null : next;
    paintFit();
  }, { capture: true, signal: abort.signal });
  fitBar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-fit]");
    if (!button || button.disabled || !session) return;
    event.stopPropagation();
    const { doc, solved } = api.get();
    const action = button.dataset.fit;
    if (action === "edit") {
      relaxFrame += 1;
      editing = !editing;
      selection = [];
      modelSelected = false;
      axisLock = null;
      if (editing) ensureFit(doc, solved.sizeCode, session.parts);
      const controls = controlsForPreview(liveFit(), editing);
      syncGarment(controls ? controls.handles : [], controls ? controls.translation : [0, 0, 0]);
      paintHud(doc);
      paintFit();
      draw();
      return;
    }
    if (action === "far") {
      nav.hideFar = !nav.hideFar;
      saveNav();
      paintOrbit();
      paintFit();
      draw();
      return;
    }
    const fit = ensureFit(doc, solved.sizeCode, session.parts);
    if (action === "lift") {
      api.history?.();
      const chosen = fit.handles.filter((handle) => selection.includes(handle.id));
      const lift = chosen.some((handle) => !handle.lifted);
      if (lift) setLifted(fit, selection, true);
      else {
        chosen.forEach((handle) => {
          const part = session.parts.find((item) => item.id === handle.part);
          const rest = restPoint(part, handle);
          const seated = slidePoint(session.surface, handle, [
            rest[0] + handle.offset[0], rest[1] + handle.offset[1], rest[2] + handle.offset[2],
          ]);
          handle.offset = [seated[0] - rest[0], seated[1] - rest[1], seated[2] - rest[2]];
          handle.lifted = false;
        });
      }
    }
    if (action === "snap-points" && selection.length === 2) {
      api.history?.();
      snapPoints(fit, session.parts, session.surface, selection[0], selection[1]);
    }
    if (action === "snap-seams") {
      const seams = [...new Set(fit.handles.filter((handle) => selection.includes(handle.id)).map((handle) => `${handle.part}:${handle.seam}`))];
      if (seams.length === 2) {
        api.history?.();
        snapSeams(fit, session.parts, session.surface, seams[0], seams[1]);
      }
    }
    if (action === "relax") {
      api.history?.();
      const token = ++relaxFrame;
      let passes = 0;
      const step = () => {
        if (token !== relaxFrame) return;
        const moved = relaxStep(fit, session.parts, session.surface, nav.density);
        syncGarment(fit.handles, fit.translation);
        draw();
        passes += 1;
        const probes = session.probes;
        const clear = Boolean(probes?.ok);
        if ((moved > 0.18 || !clear) && passes < 8) requestAnimationFrame(step);
        else {
          fit.handles.forEach((handle) => { handle.lifted = false; });
          commitSurface(fit, session.parts, session.surface, nav.density);
          syncGarment(fit.handles, fit.translation);
          draw();
          paintFit();
          api.touch?.();
        }
      };
      step();
      return;
    }
    if (action === "reset") {
      relaxFrame += 1;
      api.history?.();
      resetFit(fit);
      selection = [];
      modelSelected = false;
      axisLock = null;
      camera.yaw = camera.home?.yaw ?? 0.55;
      camera.pitch = camera.home?.pitch ?? 0.22;
      camera.distance = camera.home?.distance ?? camera.distance;
      camera.fov = camera.home?.fov ?? 0.72;
      camera.panX = 0;
      camera.panY = 0;
      camera.panZ = 0;
      camera.pivot = garmentCenter();
      if (camera.home) camera.home.pivot = camera.pivot.slice();
      syncGarment([], [0, 0, 0]);
      paintHud(doc);
      paintFit();
      draw();
      api.touch?.();
      return;
    }
    if (action === "bake") {
      api.history?.();
      bakeFit(fit);
      api.touch?.();
    }
    syncGarment(fit.handles, fit.translation);
    paintFit();
    draw();
    api.touch?.();
  }, listen);
  canvas.addEventListener("auxclick", (event) => { if (event.button === 1) event.preventDefault(); }, listen);
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const zoomIn = event.deltaY < 0;
    camera.fov = Math.max(0.005, Math.min(0.95, (camera.fov || 0.72) * (zoomIn ? 0.78 : 1.28)));
    draw();
  }, { passive: false, signal: abort.signal });
  window.addEventListener("resize", () => { resize(); draw(); }, listen);

  const knitV = new Image();
  knitV.onload = () => {
    if (abort.signal.aborted) return;
    installYarn(knitV);
    draw();
  };
  knitV.src = "assets/img/knit-v.png";

  refresh();
  requestAnimationFrame(() => { resize(); draw(); });
  return {
    refresh,
    syncFromDocument,
    captureView,
    restoreView,
    cancelMotion,
    destroy() {
      abort.abort();
      release(gl, buffers);
      if (yarnTex) gl.deleteTexture(yarnTex);
      if (normalTex) gl.deleteTexture(normalTex);
      dock.innerHTML = "";
    },
  };
}

function meshFrom(gl, geom, colorImage, symbolImage, cols, rows) {
  const wire = cols > 1 && rows > 1 ? gridWire(cols, rows) : longWire(geom.idx, geom.pos, 2.2);
  return {
    texture: textureOf(gl, colorImage || solidCanvas(), false),
    symbol: textureOf(gl, symbolImage || solidCanvas("#303030"), true),
    count: geom.idx.length,
    pos: buffer(gl, new Float32Array(geom.pos)),
    nor: buffer(gl, new Float32Array(geom.nor)),
    tan: buffer(gl, new Float32Array(geom.tan)),
    uv: buffer(gl, new Float32Array(geom.uv)),
    idx: indexBuffer(gl, new Uint16Array(geom.idx)),
    wire: wire ? indexBuffer(gl, wire) : null,
    wireCount: wire ? wire.length : 0,
  };
}

function gridWire(cols, rows) {
  const edges = [];
  const id = (u, v) => v * cols + u;
  for (let v = 0; v < rows; v++) {
    for (let u = 0; u < cols - 1; u++) edges.push(id(u, v), id(u + 1, v));
  }
  for (let u = 0; u < cols; u++) {
    for (let v = 0; v < rows - 1; v++) edges.push(id(u, v), id(u, v + 1));
  }
  return new Uint16Array(edges);
}

function longWire(idx, pos, minLength) {
  const edges = [];
  const seen = new Set();
  for (let i = 0; i < idx.length; i += 3) {
    const tri = [idx[i], idx[i + 1], idx[i + 2]];
    for (let edge = 0; edge < 3; edge++) {
      const a = tri[edge];
      const b = tri[(edge + 1) % 3];
      if (a > 65535 || b > 65535) return null;
      const key = a < b ? a * 65536 + b : b * 65536 + a;
      if (seen.has(key)) continue;
      seen.add(key);
      const len = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
      if (len < minLength) continue;
      edges.push(a, b);
    }
  }
  return edges.length ? new Uint16Array(edges) : null;
}

function paintWire(gl, program, locs, mvp, mesh) {
  if (!mesh?.wire || !mesh.wireCount) return;
  gl.useProgram(program);
  gl.uniformMatrix4fv(locs.mvp, false, mvp);
  gl.uniform4f(locs.color, 1, 0.82, 0.15, 0.9);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
  gl.enableVertexAttribArray(locs.pos);
  gl.vertexAttribPointer(locs.pos, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.wire);
  gl.drawElements(gl.LINES, mesh.wireCount, gl.UNSIGNED_SHORT, 0);
}

function solidCanvas(fill = "#d7d0c4") {
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 2;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 2, 2);
  return canvas;
}

function textureOf(gl, image, nearest, mipmap = false) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (mipmap) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
  } else {
    const filter = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  }
  return texture;
}

function centerGeoms(geoms) {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  geoms.forEach((geom) => {
    for (let i = 0; i < geom.pos.length; i += 3) {
      minX = Math.min(minX, geom.pos[i]);
      maxX = Math.max(maxX, geom.pos[i]);
      minY = Math.min(minY, geom.pos[i + 1]);
      maxY = Math.max(maxY, geom.pos[i + 1]);
      minZ = Math.min(minZ, geom.pos[i + 2]);
      maxZ = Math.max(maxZ, geom.pos[i + 2]);
    }
  });
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const cz = (minZ + maxZ) / 2;
  geoms.forEach((geom) => {
    for (let i = 0; i < geom.pos.length; i += 3) {
      geom.pos[i] -= cx;
      geom.pos[i + 1] -= cy;
      geom.pos[i + 2] -= cz;
    }
  });
  return [cx, cy, cz];
}

function paintMesh(gl, locs, mesh) {
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
  gl.enableVertexAttribArray(locs.pos);
  gl.vertexAttribPointer(locs.pos, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nor);
  gl.enableVertexAttribArray(locs.nor);
  gl.vertexAttribPointer(locs.nor, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.tan);
  gl.enableVertexAttribArray(locs.tan);
  gl.vertexAttribPointer(locs.tan, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv);
  gl.enableVertexAttribArray(locs.uv);
  gl.vertexAttribPointer(locs.uv, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, mesh.texture);
  gl.uniform1i(locs.tex, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, mesh.symbol);
  gl.uniform1i(locs.symbol, 1);
  gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
}

function release(gl, buffers) {
  if (!buffers) return;
  dropMesh(gl, buffers.body);
  buffers.garment?.forEach((item) => dropMesh(gl, item.mesh));
}

function dropMesh(gl, mesh) {
  if (!mesh) return;
  if (mesh.texture) gl.deleteTexture(mesh.texture);
  if (mesh.symbol) gl.deleteTexture(mesh.symbol);
  gl.deleteBuffer(mesh.pos);
  gl.deleteBuffer(mesh.nor);
  gl.deleteBuffer(mesh.tan);
  gl.deleteBuffer(mesh.uv);
  gl.deleteBuffer(mesh.idx);
  if (mesh.wire) gl.deleteBuffer(mesh.wire);
}

function buffer(gl, data) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buf;
}

function indexBuffer(gl, data) {
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return buf;
}

function link(gl, vs, fs) {
  const program = gl.createProgram();
  const a = shader(gl, gl.VERTEX_SHADER, vs);
  const b = shader(gl, gl.FRAGMENT_SHADER, fs);
  gl.attachShader(program, a);
  gl.attachShader(program, b);
  gl.linkProgram(program);
  return program;
}

function shader(gl, type, source) {
  const item = gl.createShader(type);
  gl.shaderSource(item, source);
  gl.compileShader(item);
  return item;
}

function perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2);
  const nf = 1 / (near - far);
  return [
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ];
}

function viewTarget(camera) {
  const pivot = camera.pivot || [0, 0, 0];
  return [pivot[0] + (camera.panX || 0), pivot[1] + (camera.panY || 0), pivot[2] + (camera.panZ || 0)];
}

function look(camera) {
  const cp = Math.cos(camera.pitch);
  const target = viewTarget(camera);
  const eye = [
    target[0] + Math.sin(camera.yaw) * cp * camera.distance,
    target[1] + Math.sin(camera.pitch) * camera.distance,
    target[2] + Math.cos(camera.yaw) * cp * camera.distance,
  ];
  const z = normalize([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const x = normalize(cross([0, 1, 0], z));
  const y = cross(z, x);
  return [
    x[0], x[1], x[2], 0,
    y[0], y[1], y[2], 0,
    z[0], z[1], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
    -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
    -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]),
    1,
  ];
}

function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function hexRgb(hex) {
  const raw = String(hex || "#d7d0c4").replace("#", "");
  const n = parseInt(raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw, 16);
  if (!Number.isFinite(n)) return [0.84, 0.82, 0.77];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function cameraBasis(camera) {
  const cp = Math.cos(camera.pitch);
  const target = viewTarget(camera);
  const eye = [
    target[0] + Math.sin(camera.yaw) * cp * camera.distance,
    target[1] + Math.sin(camera.pitch) * camera.distance,
    target[2] + Math.cos(camera.yaw) * cp * camera.distance,
  ];
  const back = normalize([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const right = normalize(cross([0, 1, 0], back));
  const up = cross(back, right);
  return { eye, right, up, back };
}

function worldDelta(camera, canvas, dx, dy, point) {
  const basis = cameraBasis(camera);
  const dist = Math.hypot(basis.eye[0] - point[0], basis.eye[1] - point[1], basis.eye[2] - point[2]) || camera.distance;
  const scale = 2 * Math.tan((camera.fov || 0.72) / 2) * dist / Math.max(1, canvas.clientHeight);
  return [
    basis.right[0] * dx * scale - basis.up[0] * dy * scale,
    basis.right[1] * dx * scale - basis.up[1] * dy * scale,
    basis.right[2] * dx * scale - basis.up[2] * dy * scale,
  ];
}

function projectPoint(canvas, point, mvp) {
  const x = mvp[0] * point[0] + mvp[4] * point[1] + mvp[8] * point[2] + mvp[12];
  const y = mvp[1] * point[0] + mvp[5] * point[1] + mvp[9] * point[2] + mvp[13];
  const w = mvp[3] * point[0] + mvp[7] * point[1] + mvp[11] * point[2] + mvp[15];
  const rect = canvas.getBoundingClientRect();
  return {
    x: (x / w * 0.5 + 0.5) * rect.width,
    y: (-y / w * 0.5 + 0.5) * rect.height,
  };
}

function segmentDistance(x, y, a, b) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len = abx * abx + aby * aby || 1;
  let t = ((x - a.x) * abx + (y - a.y) * aby) / len;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (a.x + abx * t), y - (a.y + aby * t));
}

function paintMarker(gl, locs, positions, mode, color) {
  const data = positions instanceof Float32Array ? positions : new Float32Array(positions);
  if (data.length < 6) return;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
  gl.enableVertexAttribArray(locs.pos);
  gl.vertexAttribPointer(locs.pos, 3, gl.FLOAT, false, 0, 0);
  gl.uniform4f(locs.color, color[0], color[1], color[2], color[3]);
  gl.drawArrays(mode, 0, data.length / 3);
  gl.deleteBuffer(buf);
}

const WORLD_AXES = [
  { id: "x", dir: [1, 0, 0], color: [0.86, 0.22, 0.18, 1] },
  { id: "y", dir: [0, 1, 0], color: [0.22, 0.68, 0.28, 1] },
  { id: "z", dir: [0, 0, 1], color: [0.2, 0.42, 0.86, 1] },
];

function arrowMesh(origin, dir, length) {
  const tip = [origin[0] + dir[0] * length, origin[1] + dir[1] * length, origin[2] + dir[2] * length];
  const side = Math.abs(dir[1]) > 0.5 ? [1, 0, 0] : [0, 1, 0];
  const u = normalize(cross(dir, side));
  const v = cross(dir, u);
  const base = [origin[0] + dir[0] * length * 0.72, origin[1] + dir[1] * length * 0.72, origin[2] + dir[2] * length * 0.72];
  const radius = length * 0.09;
  const ring = [];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    ring.push([
      base[0] + (u[0] * Math.cos(angle) + v[0] * Math.sin(angle)) * radius,
      base[1] + (u[1] * Math.cos(angle) + v[1] * Math.sin(angle)) * radius,
      base[2] + (u[2] * Math.cos(angle) + v[2] * Math.sin(angle)) * radius,
    ]);
  }
  const tris = [];
  for (let i = 0; i < ring.length; i++) {
    const next = ring[(i + 1) % ring.length];
    tris.push(...tip, ...ring[i], ...next);
  }
  return { line: [...origin, ...tip], tris };
}

function rayTriangle(origin, dir, a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const p = cross(dir, ac);
  const det = ab[0] * p[0] + ab[1] * p[1] + ab[2] * p[2];
  if (Math.abs(det) < 1e-6) return null;
  const tv = [origin[0] - a[0], origin[1] - a[1], origin[2] - a[2]];
  const u = (tv[0] * p[0] + tv[1] * p[1] + tv[2] * p[2]) / det;
  if (u < 0 || u > 1) return null;
  const q = cross(tv, ab);
  const v = (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]) / det;
  if (v < 0 || u + v > 1) return null;
  const t = (ac[0] * q[0] + ac[1] * q[1] + ac[2] * q[2]) / det;
  return t > 0 ? t : null;
}

function gem(center, radius) {
  const [x, y, z] = center;
  const v = [
    [x, y + radius, z],
    [x, y - radius, z],
    [x + radius, y, z],
    [x - radius, y, z],
    [x, y, z + radius],
    [x, y, z - radius],
  ];
  const faces = [[0, 2, 4], [0, 4, 3], [0, 3, 5], [0, 5, 2], [1, 4, 2], [1, 3, 4], [1, 5, 3], [1, 2, 5]];
  const out = [];
  faces.forEach((face) => face.forEach((index) => out.push(...v[index])));
  return out;
}

const VIEW_KEY = "knitforge-view";

function loadViewDefaults() {
  const base = { panX: false, panY: false, orbitX: false, orbitY: false, hideFar: false, density: 6 };
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) || "{}");
    return {
      panX: Boolean(saved.panX),
      panY: Boolean(saved.panY),
      orbitX: Boolean(saved.orbitX),
      orbitY: Boolean(saved.orbitY),
      hideFar: Boolean(saved.hideFar),
      density: Math.max(3, Math.min(12, Math.round(Number(saved.density) || base.density))),
    };
  } catch {
    return base;
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

const MARKER_VERT = `
attribute vec3 aPos;
uniform mat4 uMvp;
void main() {
  gl_Position = uMvp * vec4(aPos, 1.0);
}`;

const MARKER_FRAG = `
precision mediump float;
uniform vec4 uColor;
void main() {
  gl_FragColor = uColor;
}`;

const VERT = `
attribute vec3 aPos;
attribute vec3 aNor;
attribute vec3 aTan;
attribute vec2 aUv;
uniform mat4 uMvp;
varying vec3 vNor;
varying vec3 vTan;
varying vec2 vUv;
void main() {
  vNor = aNor;
  vTan = aTan;
  vUv = aUv;
  gl_Position = uMvp * vec4(aPos, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec3 vNor;
varying vec3 vTan;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uSymbol;
uniform sampler2D uYarn;
uniform sampler2D uNormal;
uniform vec3 uLight;
uniform vec3 uFill;
uniform vec3 uColor;
uniform float uTextured;
uniform float uBump;
uniform float uAlpha;
uniform vec2 uGrid;
uniform float uSeam;
uniform float uRaglan;
uniform float uYoke;
uniform float uUnderV;
uniform float uShoulderV;
uniform float uYokeV;

float lineDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

void main() {
  vec3 n = normalize(vNor);
  vec3 rgb = uColor;
  if (uTextured > 0.5) {
    vec2 g = vec2(vUv.x * uGrid.x, vUv.y * uGrid.y);
    vec2 f = fract(g);
    vec2 cell = (floor(g) + 0.5) / max(uGrid, vec2(1.0));
    vec2 dyeUv = (floor(g) + vec2(0.15, 0.15)) / max(uGrid, vec2(1.0));
    float id = texture2D(uSymbol, cell).r;
    float row = 0.0;
    if (id > 0.7) row = 2.0;
    else if (id > 0.38) row = 1.0;
    vec2 auv = vec2(f.x, (row + f.y) * 0.25);
    if (uBump > 0.0) {
      vec3 t = normalize(vTan);
      vec3 bitan = normalize(cross(n, t));
      vec3 nTex = texture2D(uNormal, auv).rgb * 2.0 - 1.0;
      n = normalize(t * nTex.x + bitan * nTex.y + n * nTex.z);
    }
    vec3 fiber = texture2D(uYarn, auv).rgb;
    rgb = texture2D(uTex, dyeUv).rgb * (0.42 + fiber * 1.15);
    float su = fract(vUv.x);
    float side = min(su, min(1.0 - su, abs(su - 0.5)));
    float seam = smoothstep(0.018, 0.0, side) * uSeam;
    float shoulder = smoothstep(0.014, 0.0, abs(vUv.y - uShoulderV));
    float yoke = uYoke * smoothstep(0.012, 0.0, abs(vUv.y - uYokeV));
    vec2 neckL = vec2(0.18, 0.97);
    vec2 neckR = vec2(0.32, 0.97);
    vec2 pitL = vec2(0.02, uUnderV);
    vec2 pitR = vec2(0.48, uUnderV);
    float rag = min(lineDist(vUv, pitL, neckL), lineDist(vUv, pitR, neckR));
    rag = min(rag, min(lineDist(vUv, vec2(0.52, uUnderV), vec2(0.68, 0.97)), lineDist(vUv, vec2(0.98, uUnderV), vec2(0.82, 0.97))));
    float raglan = uRaglan * smoothstep(0.02, 0.0, rag);
    float groove = clamp(max(max(seam, shoulder * 0.85), max(yoke, raglan)), 0.0, 1.0);
    rgb *= mix(1.0, 0.62, groove);
    float spec = pow(max(0.0, dot(n, normalize(uLight))), 20.0);
    rgb += spec * 0.22;
  }
  float key = max(0.0, dot(n, normalize(uLight)));
  float fill = max(0.0, dot(n, normalize(uFill)));
  float hemi = n.y * 0.5 + 0.5;
  float shade = 0.58 + 0.36 * key + 0.12 * fill + 0.06 * hemi;
  gl_FragColor = vec4(rgb * shade, uAlpha);
}`;
