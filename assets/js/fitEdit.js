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
  fit.surface = null;
  fit.cloth = null;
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

function torsoSkin(surface, y, angle) {
  let skin = 0;
  for (let step = -1; step <= 1; step++) {
    const radius = sampleRadius(surface.field, y, angle + step * 0.18);
    if (radius > skin) skin = radius;
  }
  if (!(skin > 1)) return 0;
  return skin + (surface.ease || 0);
}

function armBodyRadius(arm, t) {
  const radii = arm.bodyRadii;
  if (radii && radii.length) {
    const span = Math.max(0, Math.min(0.999, t)) * (radii.length - 1);
    const index = Math.floor(span);
    const next = Math.min(radii.length - 1, index + 1);
    const mix = span - index;
    return radii[index] * (1 - mix) + radii[next] * mix;
  }
  return lerp(arm.topRadius, arm.cuffRadius, t);
}

export function slideTorso(surface, point) {
  const angle = Math.atan2(point[0], point[2]);
  const skin = torsoSkin(surface, point[1], angle);
  if (!(skin > 1)) return point.slice();
  const radius = Math.max(Math.hypot(point[0], point[2]), skin);
  return [Math.sin(angle) * radius, point[1], Math.cos(angle) * radius];
}

function clearOfArm(arm, ease, point) {
  const hit = closestPath(arm.path, point);
  const radial = sub(point, hit.p);
  const along = dot(radial, hit.d);
  const perp = sub(radial, mul(hit.d, along));
  const len = Math.hypot(perp[0], perp[1], perp[2]);
  const skin = armBodyRadius(arm, hit.t) + ease;
  if (len >= skin - 0.05) return point.slice();
  const dir = len < 1e-4 ? [1, 0, 0] : [perp[0] / len, perp[1] / len, perp[2] / len];
  return add(add(hit.p, mul(hit.d, along)), mul(dir, skin));
}

function armsFor(surface, partId) {
  const arms = surface.arms || [];
  if (partId === "body") return arms;
  return arms.filter((arm) => arm.id === partId);
}

export function pushOutside(surface, partId, point) {
  let next = point.slice();
  const ease = surface.ease || 0;
  for (let pass = 0; pass < 4; pass++) {
    const before = next;
    if (partId === "body") next = slideTorso(surface, next);
    armsFor(surface, partId).forEach((arm) => {
      const hit = closestPath(arm.path, next);
      if (partId === "body" && hit.t < 0.14) return;
      next = clearOfArm(arm, ease, next);
    });
    if (partId === "body") next = slideTorso(surface, next);
    if (gapOf(next, before) < 0.04) break;
  }
  return next;
}

function torsoGap(surface, point) {
  const skin = torsoSkin(surface, point[1], Math.atan2(point[0], point[2]));
  if (!(skin > 1)) return 0;
  return Math.max(0, skin - Math.hypot(point[0], point[2]));
}

function sleeveTorsoShift(samples, surface, arm) {
  if (!arm) return 0;
  let shift = [0, 0, 0];
  let depth = 0;
  samples.forEach((point) => {
    const hit = closestPath(arm.path, point);
    if (hit.t < 0.22) return;
    const gap = torsoGap(surface, point);
    if (gap <= depth) return;
    const out = slideTorso(surface, point);
    shift = [out[0] - point[0], 0, out[2] - point[2]];
    depth = gap;
  });
  if (depth < 0.35) return 0;
  samples.forEach((point, index) => {
    samples[index] = [point[0] + shift[0], point[1], point[2] + shift[2]];
  });
  return depth;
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

function gapOf(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function fixEdges(part, samples, surface) {
  const { cols, rows } = part;
  const id = (u, v) => v * cols + u;
  let moved = 0;
  const consider = (a, b) => {
    const mid = [
      (samples[a][0] + samples[b][0]) * 0.5,
      (samples[a][1] + samples[b][1]) * 0.5,
      (samples[a][2] + samples[b][2]) * 0.5,
    ];
    const out = pushOutside(surface, part.id, mid);
    const shift = [out[0] - mid[0], out[1] - mid[1], out[2] - mid[2]];
    const gap = Math.hypot(shift[0], shift[1], shift[2]);
    if (gap < 0.12) return;
    const scale = 0.65;
    samples[a] = add(samples[a], mul(shift, scale));
    samples[b] = add(samples[b], mul(shift, scale));
    moved += gap;
  };
  for (let v = 0; v < rows; v++) {
    for (let u = 0; u < cols; u++) {
      if (u + 1 < cols) consider(id(u, v), id(u + 1, v));
      if (v + 1 < rows) consider(id(u, v), id(u, v + 1));
    }
  }
  return moved;
}

function enforceClearance(part, pos, surface, tx, ty, tz) {
  const count = part.cols * part.rows;
  const samples = new Array(count);
  for (let vertex = 0; vertex < count; vertex++) {
    const i = vertex * 3;
    samples[vertex] = [pos[i] + tx, pos[i + 1] + ty, pos[i + 2] + tz];
  }
  for (let pass = 0; pass < 3; pass++) {
    let moved = 0;
    for (let vertex = 0; vertex < count; vertex++) {
      const next = pushOutside(surface, part.id, samples[vertex]);
      const gap = gapOf(next, samples[vertex]);
      if (gap > 0.02) {
        samples[vertex] = next;
        moved += gap;
      }
    }
    if (part.id !== "body") {
      const arm = (surface.arms || []).find((item) => item.id === part.id);
      const nudged = sleeveTorsoShift(samples, surface, arm);
      if (nudged > 0) {
        moved += nudged;
        for (let vertex = 0; vertex < count; vertex++) samples[vertex] = pushOutside(surface, part.id, samples[vertex]);
      }
    }
    if (pass < 2) moved += fixEdges(part, samples, surface);
    if (moved < 0.35) break;
  }
  for (let vertex = 0; vertex < count; vertex++) {
    const i = vertex * 3;
    pos[i] = samples[vertex][0];
    pos[i + 1] = samples[vertex][1];
    pos[i + 2] = samples[vertex][2];
  }
}

function weldSeam(part, pos) {
  for (let v = 0; v < part.rows; v++) {
    const a = v * part.cols * 3;
    const b = (v * part.cols + part.cols - 1) * 3;
    pos[b] = pos[a];
    pos[b + 1] = pos[a + 1];
    pos[b + 2] = pos[a + 2];
  }
}

export function applyFit(parts, handles, surface, translation = [0, 0, 0], options = {}) {
  const clear = options.clear !== false;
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
    const cloth = options.cloth?.[part.id];
    if (cloth) {
      for (let i = 0; i < pos.length; i++) pos[i] += cloth[i] || 0;
    }
    weldSeam(part, pos);
    const tx = translation[0] || 0;
    const ty = translation[1] || 0;
    const tz = translation[2] || 0;
    if (clear) enforceClearance(part, pos, surface, tx, ty, tz);
    else {
      for (let i = 0; i < pos.length; i += 3) {
        pos[i] += tx;
        pos[i + 1] += ty;
        pos[i + 2] += tz;
      }
    }
    weldSeam(part, pos);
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

const relaxMemory = new WeakMap();

function memoryOf(fit) {
  let memory = relaxMemory.get(fit);
  if (!memory) {
    memory = new Map();
    relaxMemory.set(fit, memory);
  }
  return memory;
}

function recordOf(memory, id) {
  let record = memory.get(id);
  if (!record) {
    record = { frozen: [false, false, false], blocked: new Set() };
    memory.set(id, record);
  }
  return record;
}

function offsetDelta(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function directionKey(push) {
  const len = Math.hypot(push[0], push[1], push[2]) || 1;
  return [0, 1, 2].map((axis) => Math.round((push[axis] / len) * 2)).join(",");
}

function surfaceDensity(value) {
  const density = Math.round(Number(value) || 6);
  return Math.max(3, Math.min(12, density));
}

export function surfaceNodes(parts, density) {
  const across = surfaceDensity(density);
  const nodes = [];
  parts.forEach((part) => {
    if (!part.cols || !part.rows) return;
    const down = Math.max(3, Math.round(across * part.rows / part.cols));
    for (let j = 0; j < down; j++) {
      for (let i = 0; i < across; i++) {
        const gu = i / (across - 1);
        if (gu > 0.985) continue;
        const gv = j / (down - 1);
        nodes.push({ id: `${part.id}:${i}:${j}`, part: part.id, gu, gv, i, j });
      }
    }
  });
  return nodes;
}

function sampleMesh(part, pos, gu, gv) {
  const u = gu * (part.cols - 1);
  const v = gv * (part.rows - 1);
  const u0 = Math.max(0, Math.min(part.cols - 1, Math.floor(u)));
  const v0 = Math.max(0, Math.min(part.rows - 1, Math.floor(v)));
  const u1 = Math.min(part.cols - 1, u0 + 1);
  const v1 = Math.min(part.rows - 1, v0 + 1);
  const tu = u - u0;
  const tv = v - v0;
  const at = (uu, vv) => {
    const index = (vv * part.cols + uu) * 3;
    return [pos[index] || 0, pos[index + 1] || 0, pos[index + 2] || 0];
  };
  const a = at(u0, v0);
  const b = at(u1, v0);
  const c = at(u0, v1);
  const d = at(u1, v1);
  return [0, 1, 2].map((axis) => {
    const top = a[axis] * (1 - tu) + b[axis] * tu;
    const bottom = c[axis] * (1 - tu) + d[axis] * tu;
    return top * (1 - tv) + bottom * tv;
  });
}

function torsoShell(surface, point) {
  const angle = Math.atan2(point[0], point[2]);
  let skin = sampleRadius(surface.field, point[1], angle);
  if (!(skin > 1)) skin = sampleRadius(surface.field, point[1], angle + 0.35);
  if (!(skin > 1)) return null;
  skin += surface.ease || 0;
  return [Math.sin(angle) * Math.max(skin, 0.2), point[1], Math.cos(angle) * skin];
}

function armShell(arm, ease, point) {
  const hit = closestPath(arm.path, point);
  const radial = sub(point, hit.p);
  const along = dot(radial, hit.d);
  const perp = sub(radial, mul(hit.d, along));
  const len = Math.hypot(perp[0], perp[1], perp[2]);
  const skin = armBodyRadius(arm, hit.t) + ease;
  const dir = len < 1e-4 ? [1, 0, 0] : [perp[0] / len, perp[1] / len, perp[2] / len];
  return add(add(hit.p, mul(hit.d, along)), mul(dir, skin));
}

function radialOutside(surface, partId, point, shell) {
  if (!shell) return false;
  if (partId !== "body") {
    const arm = (surface.arms || []).find((item) => item.id === partId);
    if (!arm) return false;
    const hit = closestPath(arm.path, point);
    const radial = sub(point, hit.p);
    const along = dot(radial, hit.d);
    const perp = sub(radial, mul(hit.d, along));
    const len = Math.hypot(perp[0], perp[1], perp[2]);
    return len > armBodyRadius(arm, hit.t) + (surface.ease || 0) + 0.08;
  }
  return Math.hypot(point[0], point[2]) > Math.hypot(shell[0], shell[2]) + 0.08;
}

function inwardAtHeight(surface, partId, point) {
  if (partId !== "body") {
    const arm = (surface.arms || []).find((item) => item.id === partId);
    if (arm) {
      const hit = closestPath(arm.path, point);
      const radial = sub(point, hit.p);
      const along = dot(radial, hit.d);
      const perp = sub(radial, mul(hit.d, along));
      const len = Math.hypot(perp[0], perp[1], perp[2]) || 1;
      return [-perp[0] / len, -perp[1] / len, -perp[2] / len];
    }
  }
  const span = Math.hypot(point[0], point[2]) || 1;
  return [-point[0] / span, 0, -point[2] / span];
}

function settleEase(surface, partId, point) {
  const shell = easeShell(surface, partId, point);
  if (gapOf(point, shell) <= easeTolerance(surface)) return point.slice();
  if (!radialOutside(surface, partId, point, shell)) {
    return [
      point[0] + (shell[0] - point[0]) * 0.45,
      point[1] + (shell[1] - point[1]) * 0.45,
      point[2] + (shell[2] - point[2]) * 0.45,
    ];
  }
  const inward = inwardAtHeight(surface, partId, point);
  const gap = gapOf(point, shell);
  const pull = Math.min(gap * 0.42, 1.6);
  const drop = Math.min(0.55, gap * 0.22);
  const next = [
    point[0] + inward[0] * pull,
    point[1] + inward[1] * pull - drop,
    point[2] + inward[2] * pull,
  ];
  const landed = easeShell(surface, partId, next);
  if (!radialOutside(surface, partId, next, landed)) return landed;
  return next;
}

function easeShell(surface, partId, point) {
  const ease = surface.ease || 0;
  if (partId !== "body") {
    const arm = (surface.arms || []).find((item) => item.id === partId);
    return arm ? armShell(arm, ease, point) : point.slice();
  }
  const options = [];
  const torso = torsoShell(surface, point);
  if (torso) options.push(torso);
  (surface.arms || []).forEach((arm) => options.push(armShell(arm, ease, point)));
  if (!options.length) return point.slice();
  options.sort((a, b) => gapOf(a, point) - gapOf(b, point));
  return options[0];
}

function easeTolerance(surface) {
  return Math.max(1.5, (surface.ease || 1) * 0.8);
}

function nodeLimit(surface, node) {
  const tolerance = easeTolerance(surface);
  return node.part === "body" && node.gv > 0.86 ? tolerance * 1.6 : tolerance;
}

function placeSurface(parts, posed, surface, density) {
  const nodes = surfaceNodes(parts, density);
  return nodes.map((node) => {
    const part = parts.find((item) => item.id === node.part);
    const mesh = posed.find((item) => item.id === node.part);
    if (!part || !mesh) return { ...node, point: [0, 0, 0], easeGap: 0, restPoint: [0, 0, 0] };
    const point = sampleMesh(part, mesh.pos, node.gu, node.gv);
    const rest = sampleMesh(part, part.rest, node.gu, node.gv);
    return { ...node, point, restPoint: rest, easeGap: gapOf(point, easeShell(surface, node.part, point)) };
  });
}

const easeBaseline = new WeakMap();

function baselineNodes(parts, surface, density) {
  const key = surfaceDensity(density);
  let bag = easeBaseline.get(surface);
  if (!bag) {
    bag = new Map();
    easeBaseline.set(surface, bag);
  }
  if (bag.has(key)) return bag.get(key);
  const posed = applyFit(parts, [], surface);
  const nodes = placeSurface(parts, posed, surface, key);
  bag.set(key, nodes);
  return nodes;
}

function surfaceEdges(nodes, baseline) {
  const byId = new Map(baseline.map((node) => [node.id, node]));
  const edges = [];
  nodes.forEach((node) => {
    [[1, 0], [0, 1]].forEach(([di, dj]) => {
      const next = nodes.find((item) => item.part === node.part && item.i === node.i + di && item.j === node.j + dj);
      const base = byId.get(node.id);
      const nextBase = next && byId.get(next.id);
      if (!next || !base || !nextBase) return;
      const rest = gapOf(base.point, nextBase.point);
      if (rest < 0.4) return;
      const live = gapOf(node.point, next.point);
      edges.push({ id: `${node.id}>${next.id}`, a: node, b: next, rest, live, ratio: live / rest });
    });
  });
  return edges;
}

function countedEdges(edges) {
  const byPart = new Map();
  edges.forEach((edge) => {
    if (!byPart.has(edge.a.part)) byPart.set(edge.a.part, []);
    byPart.get(edge.a.part).push(edge.rest);
  });
  const floor = new Map();
  byPart.forEach((lengths, part) => {
    const sorted = lengths.slice().sort((a, b) => a - b);
    floor.set(part, (sorted[Math.floor(sorted.length / 2)] || 1) * 0.55);
  });
  return edges.filter((edge) => edge.rest >= (floor.get(edge.a.part) || 0));
}

function spacingFault(nodes, baseline) {
  let worst = 0;
  let faults = 0;
  let low = Infinity;
  let high = 0;
  countedEdges(surfaceEdges(nodes, baseline)).forEach((edge) => {
    const fault = Math.abs(Math.log(Math.max(edge.ratio, 0.05)));
    if (fault > worst) worst = fault;
    if (edge.ratio < low) low = edge.ratio;
    if (edge.ratio > high) high = edge.ratio;
    if (edge.ratio < 0.72 || edge.ratio > 1.5) faults += 1;
  });
  return { worst, faults, low: Number.isFinite(low) ? low : 1, high };
}

export function assessSurface(parts, posed, surface, density) {
  const nodes = placeSurface(parts, posed, surface, surfaceDensity(density));
  const tolerance = easeTolerance(surface);
  const baseline = baselineNodes(parts, surface, density);
  let worstEase = 0;
  nodes.forEach((node) => {
    if (node.easeGap > worstEase) worstEase = node.easeGap;
  });
  const spacing = spacingFault(nodes, baseline);
  const easeOk = nodes.every((node) => node.easeGap <= nodeLimit(surface, node));
  return {
    density: surfaceDensity(density),
    tolerance,
    nodes,
    worstEase,
    spacingFaults: spacing.faults,
    spacingLow: spacing.low,
    spacingHigh: spacing.high,
    ok: easeOk && spacing.faults === 0 && nodes.length > 0,
  };
}

function clothArray(fit, part) {
  fit.cloth = fit.cloth || {};
  const count = part.cols * part.rows * 3;
  if (!fit.cloth[part.id] || fit.cloth[part.id].length !== count) fit.cloth[part.id] = new Array(count).fill(0);
  return fit.cloth[part.id];
}

function splatCloth(fit, parts, node, push) {
  const part = parts.find((item) => item.id === node.part);
  if (!part) return 0;
  const cloth = clothArray(fit, part);
  const u = node.gu * (part.cols - 1);
  const v = node.gv * (part.rows - 1);
  let u0 = Math.floor(u);
  let v0 = Math.floor(v);
  if (u0 >= part.cols - 1) u0 = part.cols - 2;
  if (v0 >= part.rows - 1) v0 = part.rows - 2;
  u0 = Math.max(0, u0);
  v0 = Math.max(0, v0);
  [[u0, v0], [u0 + 1, v0], [u0, v0 + 1], [u0 + 1, v0 + 1]].forEach(([uu, vv]) => {
    const index = (vv * part.cols + uu) * 3;
    cloth[index] += push[0];
    cloth[index + 1] += push[1];
    cloth[index + 2] += push[2];
  });
  return Math.hypot(push[0], push[1], push[2]);
}

function snapshotCloth(fit) {
  if (!fit.cloth) return null;
  return Object.fromEntries(Object.entries(fit.cloth).map(([id, values]) => [id, values.slice()]));
}

function restoreCloth(fit, snapshot) {
  fit.cloth = snapshot ? Object.fromEntries(Object.entries(snapshot).map(([id, values]) => [id, values.slice()])) : null;
}

function posedSurface(fit, parts, surface, translation, density) {
  const posed = applyFit(parts, fit.handles, surface, translation, { cloth: fit.cloth });
  return placeSurface(parts, posed, surface, density);
}

function faultCount(edges) {
  return countedEdges(edges).filter((edge) => edge.ratio < 0.72 || edge.ratio > 1.5).length;
}

function correctSurface(fit, parts, surface, density) {
  const translation = fit.translation || [0, 0, 0];
  const baseline = baselineNodes(parts, surface, density);
  let moved = 0;
  for (let wave = 0; wave < 4; wave++) {
    const placed = posedSurface(fit, parts, surface, translation, density);
    if (!placed.length) break;
    const edges = surfaceEdges(placed, baseline);
    const beforeEase = Math.max(...placed.map((node) => node.easeGap));
    const beforeFaults = faultCount(edges);
    const easeOk = placed.every((node) => node.easeGap <= nodeLimit(surface, node));
    if (easeOk && beforeFaults === 0) break;
    const index = new Map(placed.map((node, slot) => [node.id, slot]));
    const pts = placed.map((node) => node.point.slice());
    for (let iter = 0; iter < 16; iter++) {
      placed.forEach((node, slot) => {
        const shell = easeShell(surface, node.part, pts[slot]);
        if (gapOf(pts[slot], shell) <= nodeLimit(surface, node)) return;
        pts[slot] = settleEase(surface, node.part, pts[slot]);
      });
      countedEdges(edges).forEach((edge) => {
        const ia = index.get(edge.a.id);
        const ib = index.get(edge.b.id);
        const a = pts[ia];
        const b = pts[ib];
        const delta = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const live = Math.hypot(delta[0], delta[1], delta[2]) || 1;
        const scale = (live - edge.rest) / live * 0.55;
        for (let axis = 0; axis < 3; axis++) {
          a[axis] += delta[axis] * scale * 0.5;
          b[axis] -= delta[axis] * scale * 0.5;
        }
      });
    }
    const snapshot = snapshotCloth(fit);
    let step = 0;
    placed.forEach((node, slot) => {
      const push = [pts[slot][0] - node.point[0], pts[slot][1] - node.point[1], pts[slot][2] - node.point[2]];
      const len = Math.hypot(push[0], push[1], push[2]);
      if (len < 0.08) return;
      step = Math.max(step, splatCloth(fit, parts, node, [push[0] * 0.65, push[1] * 0.65, push[2] * 0.65]));
    });
    const after = posedSurface(fit, parts, surface, translation, density);
    const afterEase = Math.max(...after.map((node) => node.easeGap));
    const afterFaults = faultCount(surfaceEdges(after, baseline));
    const afterOk = after.every((node) => node.easeGap <= nodeLimit(surface, node)) && afterFaults === 0;
    const improved = afterOk || afterEase < beforeEase - 0.05 || (afterFaults < beforeFaults && afterEase <= beforeEase + 0.35);
    if (!improved || (!afterOk && step < 0.04)) {
      restoreCloth(fit, snapshot);
      break;
    }
    moved = Math.max(moved, Math.max(step, beforeEase - afterEase));
    if (after.every((node) => node.easeGap <= nodeLimit(surface, node)) && afterFaults === 0) break;
  }
  return moved;
}

export function commitSurface(fit, parts, surface, density) {
  const posed = applyFit(parts, fit.handles, surface, fit.translation || [0, 0, 0], { cloth: fit.cloth });
  const report = assessSurface(parts, posed, surface, density);
  fit.surface = {
    density: report.density,
    set: report.ok,
    tolerance: Math.round(report.tolerance * 100) / 100,
    nodes: report.nodes.map((node) => ({
      id: node.id,
      part: node.part,
      gu: Math.round(node.gu * 1000) / 1000,
      gv: Math.round(node.gv * 1000) / 1000,
      point: node.point.map((value) => Math.round(value * 100) / 100),
    })),
  };
  return report;
}

function penetration(parts, posed, surface) {
  let total = 0;
  let worst = 0;
  parts.forEach((part) => {
    const mesh = posed.find((item) => item.id === part.id);
    if (!mesh) return;
    const count = part.cols * part.rows;
    for (let vertex = 0; vertex < count; vertex++) {
      const i = vertex * 3;
      const point = [mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]];
      const out = pushOutside(surface, part.id, point);
      const gap = gapOf(out, point);
      if (gap > 0.12) {
        total += gap;
        if (gap > worst) worst = gap;
      }
    }
  });
  return { total, worst };
}

function spreadClearance(fit, parts, surface, memory) {
  const translation = fit.translation || [0, 0, 0];
  const posed = applyFit(parts, fit.handles, surface, translation, { clear: false, cloth: fit.cloth });
  const before = penetration(parts, posed, surface);
  if (before.worst < 0.2) return 0;
  const acc = new Map();
  parts.forEach((part) => {
    const mesh = posed.find((item) => item.id === part.id);
    if (!mesh) return;
    const local = fit.handles.filter((handle) => handle.part === part.id);
    for (let v = 0; v < part.rows; v++) {
      for (let u = 0; u < part.cols; u++) {
        const i = (v * part.cols + u) * 3;
        const point = [mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]];
        const out = pushOutside(surface, part.id, point);
        const push = [out[0] - point[0], out[1] - point[1], out[2] - point[2]];
        const gap = Math.hypot(push[0], push[1], push[2]);
        if (gap < 0.18) continue;
        const gu = u / (part.cols - 1);
        const gv = v / (part.rows - 1);
        local.forEach((handle) => {
          const dist = Math.hypot(gu - handle.gu, gv - handle.gv);
          const weight = Math.exp(-(dist * dist) / (0.16 * 0.16));
          if (weight < 0.08) return;
          const bin = acc.get(handle.id) || [0, 0, 0, 0];
          bin[0] += push[0] * weight;
          bin[1] += push[1] * weight;
          bin[2] += push[2] * weight;
          bin[3] += weight;
          acc.set(handle.id, bin);
        });
      }
    }
  });
  const snapshot = fit.handles.map((handle) => handle.offset.slice());
  const applied = [];
  let moved = 0;
  fit.handles.forEach((handle) => {
    const bin = acc.get(handle.id);
    if (!bin || bin[3] < 0.08) return;
    const push = [bin[0] / bin[3], bin[1] / bin[3], bin[2] / bin[3]];
    const key = directionKey(push);
    const record = recordOf(memory, handle.id);
    if (record.frozen.every(Boolean) || record.blocked.has(key)) return;
    const scale = 0.5;
    handle.offset = [
      handle.offset[0] + push[0] * scale,
      handle.offset[1] + push[1] * scale,
      handle.offset[2] + push[2] * scale,
    ];
    applied.push({ id: handle.id, key });
    moved = Math.max(moved, Math.hypot(push[0], push[1], push[2]) * scale);
  });
  if (!applied.length) return 0;
  const after = penetration(parts, applyFit(parts, fit.handles, surface, translation, { clear: false, cloth: fit.cloth }), surface);
  if (after.total > before.total * 0.92 && after.worst > before.worst - 0.05) {
    fit.handles.forEach((handle, index) => {
      handle.offset = snapshot[index];
    });
    applied.forEach((item) => recordOf(memory, item.id).blocked.add(item.key));
    return 0;
  }
  applied.forEach((item) => {
    const record = recordOf(memory, item.id);
    const handle = fit.handles.find((entry) => entry.id === item.id);
    const prior = snapshot[fit.handles.indexOf(handle)];
    if (!handle || !prior) return;
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(handle.offset[axis] - prior[axis]) > 0.12) record.frozen[axis] = true;
    }
  });
  return moved;
}

export function relaxStep(fit, parts, surface, extra) {
  fit.links = fit.links.filter((link) => link.type !== "point");
  const memory = memoryOf(fit);
  let moved = 0;
  fit.handles.forEach((handle) => {
    const before = handle.offset.slice();
    const part = parts.find((item) => item.id === handle.part);
    if (!part) return;
    const rest = restPoint(part, handle);
    const record = recordOf(memory, handle.id);
    const eased = [0, 1, 2].map((axis) => (record.frozen[axis] ? before[axis] : before[axis] * 0.55));
    handle.lifted = false;
    const easedPoint = add(rest, eased);
    const outside = pushOutside(surface, handle.part, easedPoint);
    const buried = gapOf(easedPoint, outside);
    if (buried > 0.2) {
      const held = record.frozen.every(Boolean);
      if (held && buried < 1.25) handle.offset = before.slice();
      else {
        record.frozen = [true, true, true];
        handle.offset = sub(outside, rest);
      }
    } else handle.offset = eased;
    moved = Math.max(moved, offsetDelta(handle.offset, before));
  });
  settleLinks(fit, parts, surface, true);
  fit.handles.forEach((handle) => {
    const part = parts.find((item) => item.id === handle.part);
    if (!part) return;
    const record = recordOf(memory, handle.id);
    if (record.frozen.every(Boolean)) return;
    const rest = restPoint(part, handle);
    const point = add(rest, handle.offset);
    const out = pushOutside(surface, handle.part, point);
    const gap = gapOf(out, point);
    if (gap <= 0.2) return;
    const before = handle.offset.slice();
    handle.offset = sub(out, rest);
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(handle.offset[axis] - before[axis]) > 0.12) record.frozen[axis] = true;
    }
    moved = Math.max(moved, gap);
  });
  moved = Math.max(moved, spreadClearance(fit, parts, surface, memory));
  const density = typeof extra === "number" ? extra : fit.surface?.density;
  moved = Math.max(moved, correctSurface(fit, parts, surface, density || 6));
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
