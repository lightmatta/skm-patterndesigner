/**
 * Dress form lofted from the baked size chart.
 * Cross-sections are ellipses at the hip, waist, chest, shoulder, and neck.
 * Arms hang about 27 degrees down from the shoulder, with a bend at the elbow.
 */

import { resolveBody } from "./sizeCharts.js";

const SEGMENTS = 36;

function radiusOf(cm) {
  return Math.max(0.8, Number(cm) / (2 * Math.PI));
}

function normalize(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function mul(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function factors(spec) {
  if (spec.age === "child") return { depth: 0.9, bust: 0.22, belly: 0.9 };
  if (spec.age === "teen") {
    return { depth: 0.84, bust: spec.form === "female" ? 1.05 : 0.4, belly: 0.28 };
  }
  if (spec.form === "female") return { depth: 0.88, bust: 3.4, belly: 0.2 };
  if (spec.form === "male") return { depth: 0.84, bust: 0.42, belly: 0.1 };
  return { depth: 0.82, bust: 0.75, belly: 0.28 };
}

export function bodyProfile(spec) {
  const f = factors(spec);
  const hipR = radiusOf(spec.hip);
  const waistR = radiusOf(spec.waist);
  const chestR = radiusOf(spec.chest);
  const neckR = radiusOf(spec.neck);
  const shoulderR = Math.max(chestR * 0.9, spec.shoulder / 2);
  const len = spec.torso;
  const waistY = len * (spec.age === "child" ? 0.48 : 0.4);
  const bustY = len * (spec.age === "child" ? 0.64 : 0.67);
  const underY = Math.min(len - 2, Math.max(waistY + 3, len - spec.armhole));
  const shoulderY = len;
  const keys = [
    { y: 0, rx: hipR * 0.98, rz: hipR * f.depth, bulge: f.belly * 0.25 },
    { y: len * 0.1, rx: hipR, rz: hipR * f.depth, bulge: f.belly * 0.4 },
    { y: waistY, rx: waistR, rz: waistR * f.depth, bulge: f.belly },
    { y: (waistY + bustY) / 2, rx: (waistR + chestR) / 2, rz: chestR * f.depth, bulge: (f.belly + f.bust) / 2 },
    { y: bustY, rx: chestR * 1.01, rz: chestR * f.depth, bulge: f.bust },
    { y: underY, rx: chestR * 1.03, rz: chestR * f.depth * 0.9, bulge: f.bust * 0.3 },
    { y: (underY + shoulderY) / 2, rx: lerp(chestR, shoulderR, 0.72), rz: chestR * 0.58, bulge: f.bust * 0.08 },
    { y: shoulderY, rx: shoulderR, rz: Math.max(neckR * 1.2, chestR * 0.46), bulge: 0 },
  ];
  return { f, hipR, waistR, chestR, neckR, shoulderR, len, underY, shoulderY, waistY, bustY, keys };
}

function expand(keys) {
  const out = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const steps = 3;
    for (let s = 0; s < steps; s++) {
      const t = (1 - Math.cos((s / steps) * Math.PI)) / 2;
      const a = keys[i];
      const b = keys[i + 1];
      out.push({
        y: lerp(a.y, b.y, t),
        rx: lerp(a.rx, b.rx, t),
        rz: lerp(a.rz, b.rz, t),
        bulge: lerp(a.bulge, b.bulge, t),
      });
    }
  }
  out.push(keys[keys.length - 1]);
  return out;
}

function ringCenter(ring) {
  let x = 0;
  let y = 0;
  let z = 0;
  const count = Math.max(1, ring.length - 1);
  for (let s = 0; s < count; s++) {
    x += ring[s].x;
    y += ring[s].y;
    z += ring[s].z;
  }
  return [x / count, y / count, z / count];
}

function meshFromRings(rings, flipV = false) {
  const rows = rings.length;
  const cols = rings[0].length;
  const pos = [];
  const nor = [];
  const tan = [];
  const uv = [];
  const idx = [];
  const centers = rings.map(ringCenter);
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < cols; s++) {
      const p = rings[r][s];
      const pr = rings[Math.min(rows - 1, r + 1)][s];
      const pl = rings[Math.max(0, r - 1)][s];
      const ps = rings[r][Math.min(cols - 1, s + 1)];
      const up = [pr.x - pl.x, pr.y - pl.y, pr.z - pl.z];
      const around = [ps.x - p.x, ps.y - p.y, ps.z - p.z];
      let n = cross(up, around);
      const radial = [p.x - centers[r][0], p.y - centers[r][1], p.z - centers[r][2]];
      if (n[0] * radial[0] + n[1] * radial[1] + n[2] * radial[2] < 0) n = [-n[0], -n[1], -n[2]];
      n = normalize(n);
      const t = normalize(around);
      pos.push(p.x, p.y, p.z);
      nor.push(...n);
      tan.push(...t);
      uv.push(p.u, flipV ? 1 - p.v : p.v);
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let s = 0; s < cols - 1; s++) {
      const i = r * cols + s;
      idx.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
    }
  }
  return { pos, nor, tan, uv, idx, rows, cols };
}

function relax(geom, amount) {
  const { rows, cols } = geom;
  const src = geom.pos;
  const next = src.slice();
  for (let r = 1; r < rows - 1; r++) {
    for (let s = 0; s < cols - 1; s++) {
      const i = (r * cols + s) * 3;
      const left = (r * cols + (s === 0 ? cols - 2 : s - 1)) * 3;
      const right = (r * cols + s + 1) * 3;
      const up = ((r + 1) * cols + s) * 3;
      const down = ((r - 1) * cols + s) * 3;
      for (let k = 0; k < 3; k++) {
        const avg = (src[left + k] + src[right + k] + src[up + k] + src[down + k]) / 4;
        next[i + k] = src[i + k] * (1 - amount) + avg * amount;
      }
    }
  }
  for (let r = 0; r < rows; r++) {
    const a = r * cols * 3;
    const b = (r * cols + cols - 1) * 3;
    next[b] = next[a];
    next[b + 1] = next[a + 1];
    next[b + 2] = next[a + 2];
  }
  geom.pos = next;
  rewriteNormals(geom);
}

function rewriteNormals(geom) {
  const { rows, cols } = geom;
  const p = geom.pos;
  const centers = [];
  for (let r = 0; r < rows; r++) {
    let x = 0;
    let y = 0;
    let z = 0;
    const count = Math.max(1, cols - 1);
    for (let s = 0; s < count; s++) {
      const i = (r * cols + s) * 3;
      x += p[i];
      y += p[i + 1];
      z += p[i + 2];
    }
    centers.push([x / count, y / count, z / count]);
  }
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < cols; s++) {
      const i = (r * cols + s) * 3;
      const ir = (Math.min(rows - 1, r + 1) * cols + s) * 3;
      const il = (Math.max(0, r - 1) * cols + s) * 3;
      const is = (r * cols + Math.min(cols - 1, s + 1)) * 3;
      const up = [p[ir] - p[il], p[ir + 1] - p[il + 1], p[ir + 2] - p[il + 2]];
      const around = [p[is] - p[i], p[is + 1] - p[i + 1], p[is + 2] - p[i + 2]];
      let n = cross(up, around);
      const radial = [p[i] - centers[r][0], p[i + 1] - centers[r][1], p[i + 2] - centers[r][2]];
      if (n[0] * radial[0] + n[1] * radial[1] + n[2] * radial[2] < 0) n = [-n[0], -n[1], -n[2]];
      n = normalize(n);
      const t = normalize(around);
      geom.nor[i] = n[0];
      geom.nor[i + 1] = n[1];
      geom.nor[i + 2] = n[2];
      geom.tan[i] = t[0];
      geom.tan[i + 1] = t[1];
      geom.tan[i + 2] = t[2];
    }
  }
}

function pullGroove(geom, depth, where) {
  const { rows, cols } = geom;
  for (let r = 0; r < rows; r++) {
    for (let s = 0; s < cols; s++) {
      const u = s / (cols - 1);
      const v = geom.uv[(r * cols + s) * 2 + 1];
      const w = where(u, v);
      if (w <= 0) continue;
      const i = (r * cols + s) * 3;
      geom.pos[i] -= geom.nor[i] * depth * w;
      geom.pos[i + 1] -= geom.nor[i + 1] * depth * w;
      geom.pos[i + 2] -= geom.nor[i + 2] * depth * w;
    }
  }
}

export function mergeGeom(a, b) {
  if (!b) return a;
  const shift = a.pos.length / 3;
  return {
    pos: a.pos.concat(b.pos),
    nor: a.nor.concat(b.nor),
    tan: a.tan.concat(b.tan),
    uv: a.uv.concat(b.uv),
    idx: a.idx.concat(b.idx.map((i) => i + shift)),
    rows: a.rows,
    cols: a.cols,
  };
}

export function loftTorso(spec, options = {}) {
  const profile = bodyProfile(spec);
  const ease = options.easeRadius || 0;
  const keys = profile.keys.map((station, index) => {
    const rib = index === 0 ? Math.min(0.7, Math.max(0.25, ease * 0.5 + 0.25)) : 0;
    return {
      ...station,
      rx: Math.max(1, station.rx + ease - rib),
      rz: Math.max(0.8, station.rz + ease - rib),
    };
  });
  if (options.includeNeck !== false) {
    keys.push(
      { y: profile.shoulderY + profile.neckR * 0.45, rx: profile.neckR * 1.08 + ease * 0.3, rz: profile.neckR * 0.96, bulge: 0 },
      { y: profile.shoulderY + profile.neckR * 1.35, rx: profile.neckR * 0.92, rz: profile.neckR * 0.84, bulge: 0 },
    );
  }
  if (options.neckOpening) {
    const pad = Math.max(0.35, ease * 0.45);
    const scale = options.neckScale || 1;
    keys.push({
      y: profile.shoulderY + 0.55,
      rx: profile.neckR * scale + pad,
      rz: profile.neckR * 0.9 * scale + pad,
      bulge: 0,
    });
  }
  const stations = expand(keys);
  const y0 = stations[0].y;
  const y1 = stations[stations.length - 1].y || 1;
  const neck = options.neckline || { front: 0, all: 0 };
  const rings = stations.map((station) => {
    const ring = [];
    const v = (station.y - y0) / Math.max(0.001, y1 - y0);
    for (let s = 0; s <= SEGMENTS; s++) {
      const a = (s / SEGMENTS) * Math.PI * 2;
      const front = Math.max(0, Math.sin(a));
      let y = station.y;
      if (station.y > profile.underY) {
        const t = (station.y - profile.underY) / Math.max(0.001, profile.shoulderY + 0.55 - profile.underY);
        y -= neck.front * front * t + neck.all * t;
      }
      ring.push({
        x: Math.cos(a) * station.rx,
        y,
        z: Math.sin(a) * station.rz + station.bulge * front * front,
        u: s / SEGMENTS,
        v,
      });
    }
    return ring;
  });
  const geom = meshFromRings(rings, false);
  relax(geom, options.relax ?? 0.08);
  if (options.seams) {
    pullGroove(geom, options.seams.depth ?? 0.16, (u, v) => {
      const side = Math.min(u, Math.abs(u - 0.5), 1 - u);
      let w = side < 0.02 ? (1 - side / 0.02) * (options.seams.sides ?? 1) : 0;
      if (options.seams.front && Math.abs(u - 0.25) < 0.015) w = Math.max(w, 1.4);
      const shoulderV = (profile.shoulderY - y0) / Math.max(0.001, y1 - y0);
      if (Math.abs(v - shoulderV) < 0.012) w = Math.max(w, 0.65);
      return w;
    });
  }
  const metrics = {
    height: profile.shoulderY + profile.neckR * 1.35,
    waistRx: profile.waistR,
    chestRx: profile.chestR + ease,
    bustZ: profile.chestR * profile.f.depth + profile.f.bust,
    shoulderRx: profile.shoulderR,
    underV: (profile.underY - y0) / Math.max(0.001, y1 - y0),
    shoulderV: (profile.shoulderY - y0) / Math.max(0.001, y1 - y0),
    yokeV: (profile.shoulderY - spec.armhole - y0) / Math.max(0.001, y1 - y0),
  };
  return { geom, metrics, profile };
}

function armDirection(side, extra) {
  const drop = 0.62 + extra;
  const fwd = 0.3;
  return normalize([
    side * Math.cos(drop) * Math.cos(fwd),
    -Math.sin(drop),
    Math.cos(drop) * Math.sin(fwd),
  ]);
}

export function loftArms(spec, options = {}) {
  const profile = options.profile || bodyProfile(spec);
  const construction = options.construction || "raglan";
  const length = Math.max(8, options.length || spec.sleeve);
  const rTop = options.rTop || radiusOf(spec.upperArm);
  const rCuff = options.rCuff || radiusOf(spec.wrist);
  const flare = options.flare ?? 0.2;
  const segments = 18;
  const steps = 16;
  let inset = 0.76;
  let dropCm = spec.armhole * 0.2;
  if (construction === "drop_shoulder") {
    inset = 1.05;
    dropCm = spec.armhole * 0.05;
  } else if (construction === "modified_drop") {
    inset = 0.92;
  } else if (construction === "raglan" || construction === "hybrid") {
    inset = 0.62;
    dropCm = spec.armhole * 0.05;
  }
  const geoms = [-1, 1].map((side) => {
    const origin = [
      side * profile.shoulderR * inset,
      profile.shoulderY - dropCm,
      profile.chestR * 0.04,
    ];
    const upper = armDirection(side, 0);
    const lower = armDirection(side, 0.52);
    const upperLen = length * 0.46;
    const foreLen = length * 0.54;
    const elbow = add(origin, mul(upper, upperLen));
    const rings = [];
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const p = t <= 0.46
        ? add(origin, mul(upper, (t / 0.46) * upperLen))
        : add(elbow, mul(lower, ((t - 0.46) / 0.54) * foreLen));
      const d = t < 0.5 ? upper : lower;
      let sideV = normalize(cross(d, [0, 0, 1]));
      if (Math.hypot(sideV[0], sideV[1], sideV[2]) < 0.2) sideV = normalize(cross(d, [1, 0, 0]));
      let bin = normalize(cross(sideV, d));
      if (bin[1] < 0) {
        bin = mul(bin, -1);
        sideV = mul(sideV, -1);
      }
      let radius = lerp(rTop, rCuff, t);
      if (t < 0.16) radius *= 1 + flare * (1 - t / 0.16);
      const ring = [];
      for (let s = 0; s <= segments; s++) {
        const a = (s / segments) * Math.PI * 2 - Math.PI / 2;
        const indent = Math.sin(a) < -0.78 ? 0.1 : 0;
        const rr = Math.max(0.55, radius - indent);
        const ox = Math.cos(a) * rr;
        const oy = Math.sin(a) * rr;
        ring.push({
          x: p[0] + sideV[0] * ox + bin[0] * oy,
          y: p[1] + sideV[1] * ox + bin[1] * oy,
          z: p[2] + sideV[2] * ox + bin[2] * oy,
          u: side < 0 ? s / segments : 1 - s / segments,
          v: t,
        });
      }
      rings.push(ring);
    }
    return meshFromRings(rings, true);
  });
  return mergeGeom(geoms[0], geoms[1]);
}

export function buildMannequin(solved, form = "unisex") {
  const spec = resolveBody(solved, form);
  const torso = loftTorso(spec, { includeNeck: true, relax: 0.06 });
  const arms = loftArms(spec, {
    profile: torso.profile,
    construction: solved.construction,
    length: spec.sleeve * 0.92,
    flare: 0.12,
  });
  return { geom: mergeGeom(torso.geom, arms), metrics: torso.metrics, spec, profile: torso.profile };
}
