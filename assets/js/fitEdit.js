/**
 * Live fit editing. Seam handles slide the cloth over the body, or stay
 * lifted off it until Relax seats them again. Snap joins two seams or two
 * handles from different panels. Bake stores the controls used for the preview.
 */

import { sampleRadius } from "./panelDrape.js";

const BODY_SEAMS = [
  { seam: "sideL", label: "Left side", gu: 0.5, along: "v", steps: [0, 0.2, 0.4, 0.6, 0.8, 1] },
  { seam: "sideR", label: "Right side", gu: 0, along: "v", steps: [0, 0.2, 0.4, 0.6, 0.8, 1] },
  { seam: "hem", label: "Hem", gv: 0, along: "u", steps: [0.25, 0.75] },
  { seam: "neck", label: "Neckline", gv: 1, along: "u", steps: [0.25, 0.75] },
];

function sleeveSeams(side) {
  return [
    { seam: "under", label: `${side} underarm`, gu: 0, along: "v", steps: [0, 0.34, 0.67, 1] },
    { seam: "cap", label: `${side} sleeve cap`, gv: 0, along: "u", steps: [0.25, 0.5, 0.75] },
    { seam: "cuff", label: `${side} cuff`, gv: 1, along: "u", steps: [0.25, 0.5, 0.75] },
  ];
}

export function createFit(parts) {
  const layout = { body: BODY_SEAMS, sleeveL: sleeveSeams("Left"), sleeveR: sleeveSeams("Right") };
  const handles = [];
  parts.forEach((part) => {
    const seams = layout[part.id];
    if (!seams || !part.cols || !part.rows) return;
    seams.forEach((spec) => {
      spec.steps.forEach((step, index) => {
        handles.push({
          id: `${part.id}:${spec.seam}:${index}`,
          part: part.id,
          seam: spec.seam,
          label: spec.label,
          gu: spec.along === "v" ? spec.gu : step,
          gv: spec.along === "v" ? step : spec.gv,
          offset: [0, 0, 0],
          lifted: false,
        });
      });
    });
  });
  return { handles, links: [], translation: [0, 0, 0], bake: null };
}

export function ensureFit(doc, sizeCode, parts) {
  if (!doc.fits || Array.isArray(doc.fits)) doc.fits = {};
  const current = doc.fits[sizeCode];
  if (current && Array.isArray(current.handles) && current.handles.length) {
    current.links = Array.isArray(current.links) ? current.links : [];
    if (!Array.isArray(current.translation) || current.translation.length !== 3) current.translation = [0, 0, 0];
    return current;
  }
  const fit = createFit(parts);
  doc.fits[sizeCode] = fit;
  return fit;
}

export function cloneControls(fit) {
  return JSON.parse(JSON.stringify({
    handles: fit.handles,
    links: fit.links,
    translation: fit.translation || [0, 0, 0],
  }));
}

export function constrainDelta(delta, axis) {
  if (axis === "x") return [delta[0], 0, 0];
  if (axis === "y") return [0, delta[1], 0];
  if (axis === "z") return [0, 0, delta[2]];
  if (axis === "yz") return [0, delta[1], delta[2]];
  if (axis === "xz") return [delta[0], 0, delta[2]];
  if (axis === "xy") return [delta[0], delta[1], 0];
  return delta.slice();
}

export function translateModel(fit, delta, axis) {
  if (!Array.isArray(fit.translation)) fit.translation = [0, 0, 0];
  const move = constrainDelta(delta, axis);
  fit.translation = [
    fit.translation[0] + move[0],
    fit.translation[1] + move[1],
    fit.translation[2] + move[2],
  ];
  return fit.translation;
}

export function resetFit(fit) {
  fit.handles.forEach((handle) => {
    handle.offset = [0, 0, 0];
    handle.lifted = false;
  });
  fit.links = [];
  fit.translation = [0, 0, 0];
  fit.bake = null;
  return fit;
}

export function restPoint(part, handle) {
  const u = Math.round(handle.gu * (part.cols - 1));
  const v = Math.round(handle.gv * (part.rows - 1));
  const i = (v * part.cols + u) * 3;
  const pos = part.rest;
  return [pos[i], pos[i + 1], pos[i + 2]];
}

function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function mul(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function closestPath(path, point) {
  let best = null;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const ab = sub(b, a);
    const len2 = dot(ab, ab) || 1;
    let t = dot(sub(point, a), ab) / len2;
    t = Math.max(0, Math.min(1, t));
    const p = add(a, mul(ab, t));
    const dist = Math.hypot(point[0] - p[0], point[1] - p[1], point[2] - p[2]);
    if (!best || dist < best.dist) {
      const span = Math.hypot(ab[0], ab[1], ab[2]) || 1;
      best = { p, d: [ab[0] / span, ab[1] / span, ab[2] / span], t: (i + t) / (path.length - 1), dist };
    }
  }
  return best || { p: point, d: [0, -1, 0], t: 0, dist: 0 };
}

export function slideTorso(surface, point) {
  const angle = Math.atan2(point[0], point[2]);
  let skin = sampleRadius(surface.field, point[1], angle);
  if (!(skin > 1)) skin = sampleRadius(surface.field, point[1], angle + 0.45);
  if (!(skin > 1)) return point.slice();
  skin += surface.ease;
  const radius = Math.max(Math.hypot(point[0], point[2]), skin);
  return [Math.sin(angle) * radius, point[1], Math.cos(angle) * radius];
}

function clearOfArm(arm, ease, point) {
  const hit = closestPath(arm.path, point);
  const radial = sub(point, hit.p);
  const along = dot(radial, hit.d);
  const perp = sub(radial, mul(hit.d, along));
  const len = Math.hypot(perp[0], perp[1], perp[2]);
  const skin = lerp(arm.topRadius, arm.cuffRadius, hit.t) + ease * 0.4;
  if (len >= skin) return point.slice();
  const dir = len < 1e-4 ? [1, 0, 0] : [perp[0] / len, perp[1] / len, perp[2] / len];
  return add(point, mul(dir, skin - len));
}

export function slideArm(arm, ease, point) {
  return clearOfArm(arm, ease, point);
}

export function slidePoint(surface, handle, point) {
  if (handle.part === "body") return slideTorso(surface, point);
  const arm = surface.arms.find((item) => item.id === handle.part);
  return arm ? clearOfArm(arm, surface.ease, point) : point.slice();
}

function seatJoined(surface, point, partA, partB) {
  let next = slideTorso(surface, point);
  for (const part of [partA, partB]) {
    if (part === "body") continue;
    const arm = surface.arms.find((item) => item.id === part);
    if (arm) next = clearOfArm(arm, surface.ease, next);
  }
  return slideTorso(surface, next);
}

function handleById(fit, id) {
  return fit.handles.find((handle) => handle.id === id);
}

function seamHandles(fit, part, seam) {
  return fit.handles
    .filter((handle) => handle.part === part && handle.seam === seam)
    .sort((a, b) => (a.gu + a.gv) - (b.gu + b.gv));
}

export function settleLinks(fit, parts, surface, seat) {
  const partOf = (id) => parts.find((part) => part.id === id);
  fit.links.forEach((link) => {
    if (link.type === "point") {
      const a = handleById(fit, link.a);
      const b = handleById(fit, link.b);
      if (!a || !b) return;
      const pa = add(restPoint(partOf(a.part), a), a.offset);
      const pb = add(restPoint(partOf(b.part), b), b.offset);
      let mid = mul(add(pa, pb), 0.5);
      if (seat || (!a.lifted && !b.lifted)) mid = seatJoined(surface, mid, a.part, b.part);
      a.offset = sub(mid, restPoint(partOf(a.part), a));
      b.offset = sub(mid, restPoint(partOf(b.part), b));
      return;
    }
    alignSeam(fit, parts, surface, link, seat);
  });
}

function worldOf(parts, handle) {
  const part = parts.find((item) => item.id === handle.part);
  return add(restPoint(part, handle), handle.offset);
}

function translatePart(fit, partId, delta) {
  fit.handles.forEach((handle) => {
    if (handle.part === partId) handle.offset = add(handle.offset, delta);
  });
}

function closestAnchors(parts, groupA, groupB) {
  let best = null;
  groupA.forEach((a) => {
    const pa = worldOf(parts, a);
    groupB.forEach((b) => {
      const pb = worldOf(parts, b);
      const dist = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
      if (!best || dist < best.dist) best = { a: a.id, b: b.id, dist };
    });
  });
  return best;
}

function alignSeam(fit, parts, surface, link) {
  const [partA, seamA] = link.a.split(":");
  const [partB, seamB] = link.b.split(":");
  const groupA = seamHandles(fit, partA, seamA);
  const groupB = seamHandles(fit, partB, seamB);
  if (groupA.length < 2 || groupB.length < 2) return;
  if (!link.anchorA || !link.anchorB) {
    const found = closestAnchors(parts, groupA, groupB);
    if (!found) return;
    link.anchorA = found.a;
    link.anchorB = found.b;
  }
  const anchorA = handleById(fit, link.anchorA);
  const anchorB = handleById(fit, link.anchorB);
  if (!anchorA || !anchorB) return;
  const pa = worldOf(parts, anchorA);
  const pb = worldOf(parts, anchorB);
  let gap = sub(pb, pa);
  if (partA === "body" || partB === "body") gap = [gap[0], 0, gap[2]];
  const span = Math.hypot(gap[0], gap[1], gap[2]);
  if (span > 10) gap = mul(gap, 10 / span);
  if (partA !== "body" && partB !== "body") {
    translatePart(fit, partA, mul(gap, 0.5));
    translatePart(fit, partB, mul(gap, -0.5));
    return;
  }
  const sleevePart = partA === "body" ? partB : partA;
  const sleeveGap = partA === "body" ? mul(gap, -0.5) : mul(gap, 0.5);
  translatePart(fit, sleevePart, sleeveGap);
  const bodyPart = partA === "body" ? partA : partB;
  const bodySeam = partA === "body" ? seamA : seamB;
  const bodyGap = mul(sleeveGap, -1);
  fit.handles.forEach((handle) => {
    if (handle.part === bodyPart && handle.seam === bodySeam) handle.offset = add(handle.offset, bodyGap);
  });
  void surface;
}

export function dragHandles(fit, parts, surface, selectedIds, delta, axis) {
  const selected = new Set(selectedIds);
  const seams = new Set(fit.handles.filter((handle) => selected.has(handle.id)).map((handle) => `${handle.part}:${handle.seam}`));
  fit.handles.forEach((handle) => {
    const key = `${handle.part}:${handle.seam}`;
    let scale = selected.has(handle.id) ? 1 : 0;
    if (!scale && seams.has(key)) {
      fit.handles.forEach((other) => {
        if (!selected.has(other.id) || other.part !== handle.part || other.seam !== handle.seam) return;
        const dt = Math.hypot(other.gu - handle.gu, other.gv - handle.gv);
        scale = Math.max(scale, Math.exp(-(dt * dt) / (0.55 * 0.55)));
      });
    }
    if (scale < 0.05) return;
    const part = parts.find((item) => item.id === handle.part);
    if (!part) return;
    const rest = restPoint(part, handle);
    const move = constrainDelta(delta, axis);
    let next = add(add(rest, handle.offset), mul(move, scale));
    if (!handle.lifted && !axis) next = slidePoint(surface, handle, next);
    handle.offset = sub(next, rest);
  });
  settleLinks(fit, parts, surface, false);
}

function skinGrid(pos, cols, rows) {
  const nor = new Float32Array(pos.length);
  const id = (u, v) => v * cols + u;
  for (let v = 0; v < rows - 1; v++) {
    for (let u = 0; u < cols - 1; u++) {
      const corners = [id(u, v), id(u + 1, v), id(u, v + 1), id(u + 1, v + 1)];
      const tri = [[corners[0], corners[2], corners[1]], [corners[1], corners[2], corners[3]]];
      tri.forEach(([i, j, k]) => {
        const ab = [pos[j * 3] - pos[i * 3], pos[j * 3 + 1] - pos[i * 3 + 1], pos[j * 3 + 2] - pos[i * 3 + 2]];
        const ac = [pos[k * 3] - pos[i * 3], pos[k * 3 + 1] - pos[i * 3 + 1], pos[k * 3 + 2] - pos[i * 3 + 2]];
        const n = [
          ab[1] * ac[2] - ab[2] * ac[1],
          ab[2] * ac[0] - ab[0] * ac[2],
          ab[0] * ac[1] - ab[1] * ac[0],
        ];
        [i, j, k].forEach((p) => {
          nor[p * 3] += n[0];
          nor[p * 3 + 1] += n[1];
          nor[p * 3 + 2] += n[2];
        });
      });
    }
  }
  for (let i = 0; i < nor.length; i += 3) {
    const len = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= len;
    nor[i + 1] /= len;
    nor[i + 2] /= len;
  }
  const tan = new Float32Array(pos.length);
  for (let v = 0; v < rows; v++) {
    for (let u = 0; u < cols; u++) {
      const i = id(u, v) * 3;
      const next = id(Math.min(cols - 1, u + 1), v) * 3;
      const dx = pos[next] - pos[i];
      const dy = pos[next + 1] - pos[i + 1];
      const dz = pos[next + 2] - pos[i + 2];
      const len = Math.hypot(dx, dy, dz) || 1;
      tan[i] = dx / len;
      tan[i + 1] = dy / len;
      tan[i + 2] = dz / len;
    }
  }
  return { nor, tan };
}

export function applyFit(parts, handles, surface, translation = [0, 0, 0]) {
  const posed = [];
  parts.forEach((part) => {
    const count = part.cols * part.rows;
    const pos = new Float32Array(count * 3);
    const local = handles.filter((handle) => handle.part === part.id);
    let mx = 0;
    let my = 0;
    let mz = 0;
    local.forEach((handle) => {
      mx += handle.offset[0];
      my += handle.offset[1];
      mz += handle.offset[2];
    });
    const share = local.length || 1;
    mx /= share;
    my /= share;
    mz /= share;
    for (let v = 0; v < part.rows; v++) {
      const gv = v / (part.rows - 1);
      for (let u = 0; u < part.cols; u++) {
        const gu = u / (part.cols - 1);
        let ox = 0;
        let oy = 0;
        let oz = 0;
        let weight = 0;
        let lift = 0;
        local.forEach((handle) => {
          const dist = Math.hypot(gu - handle.gu, gv - handle.gv);
          const w = 1 / (dist * dist + 0.0025);
          if (w < 4) return;
          ox += (handle.offset[0] - mx) * w;
          oy += (handle.offset[1] - my) * w;
          oz += (handle.offset[2] - mz) * w;
          lift += (handle.lifted ? 1 : 0) * w;
          weight += w;
        });
        const i = (v * part.cols + u) * 3;
        const moved = Math.hypot(mx + (weight ? ox / weight : 0), my + (weight ? oy / weight : 0), mz + (weight ? oz / weight : 0));
        let point = [
          part.rest[i] + mx + (weight ? ox / weight : 0),
          part.rest[i + 1] + my + (weight ? oy / weight : 0),
          part.rest[i + 2] + mz + (weight ? oz / weight : 0),
        ];
        const lifted = weight ? lift / weight > 0.45 : false;
        if (!lifted && moved > 0.2) point = slidePoint(surface, { part: part.id }, point);
        pos[i] = point[0];
        pos[i + 1] = point[1];
        pos[i + 2] = point[2];
      }
    }
    local.forEach((handle) => {
      const u = Math.round(handle.gu * (part.cols - 1));
      const v = Math.round(handle.gv * (part.rows - 1));
      const i = (v * part.cols + u) * 3;
      const rest = [part.rest[i], part.rest[i + 1], part.rest[i + 2]];
      let point = add(rest, handle.offset);
      if (!handle.lifted && Math.hypot(...handle.offset) > 0.2) point = slidePoint(surface, handle, point);
      pos[i] = point[0];
      pos[i + 1] = point[1];
      pos[i + 2] = point[2];
    });
    for (let v = 0; v < part.rows; v++) {
      const a = (v * part.cols) * 3;
      const b = (v * part.cols + part.cols - 1) * 3;
      pos[b] = pos[a];
      pos[b + 1] = pos[a + 1];
      pos[b + 2] = pos[a + 2];
    }
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] += translation[0] || 0;
      pos[i + 1] += translation[1] || 0;
      pos[i + 2] += translation[2] || 0;
    }
    const skinned = skinGrid(pos, part.cols, part.rows);
    posed.push({ id: part.id, pos, nor: skinned.nor, tan: skinned.tan });
  });
  return posed;
}

export function rowGirth(pos, cols, row) {
  let sum = 0;
  for (let u = 0; u < cols - 1; u++) {
    const a = (row * cols + u) * 3;
    const b = (row * cols + u + 1) * 3;
    sum += Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
  }
  return sum;
}

export function columnLength(pos, cols, rows, col) {
  let sum = 0;
  for (let v = 0; v < rows - 1; v++) {
    const a = (v * cols + col) * 3;
    const b = ((v + 1) * cols + col) * 3;
    sum += Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
  }
  return sum;
}

function measures(parts, posed) {
  const out = {};
  parts.forEach((part) => {
    const mesh = posed.find((item) => item.id === part.id);
    if (!mesh) return;
    const mid = part.id === "body" ? Math.round((part.rows - 1) * 0.62) : 2;
    const col = Math.round((part.cols - 1) * (part.id === "body" ? 0.25 : 0.5));
    out[part.id] = {
      length: columnLength(mesh.pos, part.cols, part.rows, col),
      girth: rowGirth(mesh.pos, part.cols, Math.min(part.rows - 1, mid)),
    };
  });
  return out;
}

export function restTargets(parts, surface) {
  const posed = applyFit(parts, [], surface);
  const base = measures(parts, posed);
  const chart = surface.targets || {};
  const out = {};
  Object.entries(base).forEach(([id, value]) => {
    const length = id === "body" ? chart.bodyLength : chart.sleeveLength;
    const girth = id === "body" ? chart.chest : chart.upperArm;
    out[id] = {
      length: Math.max(value.length, length || 0),
      girth: Math.max(value.girth, girth || 0),
    };
  });
  return out;
}

export function relaxStep(fit, parts, surface) {
  fit.links = fit.links.filter((link) => link.type !== "point");
  let moved = 0;
  fit.handles.forEach((handle) => {
    const before = handle.offset.slice();
    const part = parts.find((item) => item.id === handle.part);
    if (!part) return;
    const rest = restPoint(part, handle);
    handle.offset = handle.offset.map((value) => value * 0.55);
    handle.lifted = false;
    let point = add(rest, handle.offset);
    const cleared = handle.part === "body" ? slideTorso(surface, point) : slidePoint(surface, handle, point);
    const gap = Math.hypot(cleared[0] - point[0], cleared[1] - point[1], cleared[2] - point[2]);
    if (gap > 0.25 && Math.hypot(point[0], point[2]) < Math.hypot(cleared[0], cleared[2])) point = cleared;
    handle.offset = sub(point, rest);
    moved = Math.max(moved, Math.hypot(handle.offset[0] - before[0], handle.offset[1] - before[1], handle.offset[2] - before[2]));
  });
  settleLinks(fit, parts, surface, true);
  return moved;
}

export function snapPoints(fit, parts, surface, idA, idB) {
  const a = handleById(fit, idA);
  const b = handleById(fit, idB);
  if (!a || !b || a.part === b.part) return false;
  fit.links = fit.links.filter((link) => !(link.type === "point" && (link.a === idA || link.b === idA || link.a === idB || link.b === idB)));
  fit.links.push({ type: "point", a: idA, b: idB });
  settleLinks(fit, parts, surface, false);
  return true;
}

export function snapSeams(fit, parts, surface, seamA, seamB) {
  if (!seamA || !seamB || seamA === seamB) return false;
  const partA = seamA.split(":")[0];
  const partB = seamB.split(":")[0];
  if (partA === partB) return false;
  fit.links = fit.links.filter((link) => !(link.type === "seam" && (link.a === seamA || link.b === seamA || link.a === seamB || link.b === seamB)));
  const link = { type: "seam", a: seamA, b: seamB };
  const nameA = seamA.split(":")[1];
  const nameB = seamB.split(":")[1];
  const pair = closestAnchors(parts, seamHandles(fit, partA, nameA), seamHandles(fit, partB, nameB));
  if (!pair) return false;
  link.anchorA = pair.a;
  link.anchorB = pair.b;
  fit.links.push(link);
  alignSeam(fit, parts, surface, link);
  return true;
}

export function setLifted(fit, ids, lifted) {
  const chosen = new Set(ids);
  fit.handles.forEach((handle) => {
    if (chosen.has(handle.id)) handle.lifted = lifted;
  });
}

export function bakeFit(fit) {
  fit.bake = cloneControls(fit);
  return fit;
}

export function controlsForPreview(fit, editing) {
  if (!fit) return null;
  if (editing) return fit;
  return fit.bake;
}
