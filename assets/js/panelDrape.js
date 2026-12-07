/**
 * Places the jumper panels around an Anny body, projects each vertex onto
 * the body plus ease, then welds the seam edges so the panels become one shell.
 */

function necklineOf(id) {
  if (id === "v") return { front: 8, all: 0.4 };
  if (id === "scoop") return { front: 4.2, all: 1.1 };
  if (id === "boat") return { front: 0.4, all: 0.3 };
  if (id === "collar") return { front: 1.6, all: 0.6 };
  return { front: 1.8, all: 0.5 };
}

function gridOf(cmAround, cmTall, gauge) {
  const stitch = gauge?.stitchCm || 0.45;
  const row = gauge?.rowCm || 0.33;
  return [Math.max(10, cmAround / stitch), Math.max(10, cmTall / row)];
}

function torsoField(body, y0, y1) {
  const yBins = 32;
  const aBins = 48;
  const rad = new Float32Array(yBins * aBins);
  const pos = body.pos;
  const region = body.regions;
  const span = Math.max(1, y1 - y0);
  for (let i = 0; i < region.length; i++) {
    if (region[i] !== 0) continue;
    const x = pos[i * 3];
    const y = pos[i * 3 + 1];
    const z = pos[i * 3 + 2];
    if (y < y0 - 3 || y > y1 + 3) continue;
    let ai = Math.floor(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * aBins);
    ai = Math.max(0, Math.min(aBins - 1, ai));
    let yi = Math.floor(((y - y0) / span) * (yBins - 1));
    yi = Math.max(0, Math.min(yBins - 1, yi));
    const k = yi * aBins + ai;
    rad[k] = Math.max(rad[k], Math.hypot(x, z));
  }
  const rowMax = new Float32Array(yBins);
  for (let y = 0; y < yBins; y++) {
    for (let a = 0; a < aBins; a++) rowMax[y] = Math.max(rowMax[y], rad[y * aBins + a]);
  }
  for (let y = 0; y < yBins; y++) {
    const ref = Math.max(rowMax[y], rowMax[Math.max(0, y - 1)] || 0, rowMax[Math.min(yBins - 1, y + 1)] || 0);
    if (ref < 1) continue;
    for (let a = 0; a < aBins; a++) {
      const k = y * aBins + a;
      if (rad[k] > 0 && rad[k] < ref * 0.72) rad[k] = 0;
    }
  }
  for (let pass = 0; pass < 24; pass++) {
    const next = rad.slice();
    for (let y = 0; y < yBins; y++) {
      for (let a = 0; a < aBins; a++) {
        const k = y * aBins + a;
        if (rad[k] > 0) continue;
        let best = 0;
        for (const [dy, da] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const yy = y + dy;
          if (yy < 0 || yy >= yBins) continue;
          best = Math.max(best, rad[yy * aBins + ((a + da + aBins) % aBins)]);
        }
        if (best) next[k] = best;
      }
    }
    rad.set(next);
  }
  for (let pass = 0; pass < 3; pass++) {
    const next = rad.slice();
    for (let y = 0; y < yBins; y++) {
      for (let a = 0; a < aBins; a++) {
        const left = rad[y * aBins + ((a - 1 + aBins) % aBins)];
        const mid = rad[y * aBins + a];
        const right = rad[y * aBins + ((a + 1) % aBins)];
        next[y * aBins + a] = left && right ? mid * 0.5 + (left + right) * 0.25 : mid;
      }
    }
    rad.set(next);
  }
  return { rad, y0, y1, yBins, aBins };
}

export function sampleRadius(field, y, angle) {
  const { rad, y0, y1, yBins, aBins } = field;
  const fy = Math.max(0, Math.min(yBins - 1.001, ((y - y0) / Math.max(1, y1 - y0)) * (yBins - 1)));
  let fa = ((angle + Math.PI) / (Math.PI * 2)) * aBins;
  fa = ((fa % aBins) + aBins) % aBins;
  const yA = Math.floor(fy);
  const aA = Math.floor(fa);
  const ty = fy - yA;
  const ta = fa - aA;
  const at = (yy, aa) => rad[yy * aBins + (aa % aBins)];
  const a = at(yA, aA) * (1 - ta) + at(yA, aA + 1) * ta;
  const b = at(Math.min(yBins - 1, yA + 1), aA) * (1 - ta) + at(Math.min(yBins - 1, yA + 1), aA + 1) * ta;
  return a * (1 - ty) + b * ty;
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

function pointOn(path, distance) {
  let left = distance;
  for (let i = 0; i < path.length - 1; i++) {
    const step = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1], path[i + 1][2] - path[i][2]);
    if (left <= step || i === path.length - 2) {
      const t = step ? Math.min(1, left / step) : 0;
      return {
        p: [
          lerp(path[i][0], path[i + 1][0], t),
          lerp(path[i][1], path[i + 1][1], t),
          lerp(path[i][2], path[i + 1][2], t),
        ],
        d: normalize([
          path[i + 1][0] - path[i][0],
          path[i + 1][1] - path[i][1],
          path[i + 1][2] - path[i][2],
        ]),
      };
    }
    left -= step;
  }
  return { p: path[path.length - 1], d: [0, -1, 0] };
}

function pathLength(path) {
  let n = 0;
  for (let i = 0; i < path.length - 1; i++) {
    n += Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1], path[i + 1][2] - path[i][2]);
  }
  return n;
}

function scalePath(path, length) {
  const current = pathLength(path) || 1;
  const shoulder = path[0];
  return path.map((point) => [
    shoulder[0] + (point[0] - shoulder[0]) * (length / current),
    shoulder[1] + (point[1] - shoulder[1]) * (length / current),
    shoulder[2] + (point[2] - shoulder[2]) * (length / current),
  ]);
}

function armRadius(body, point, axis, side, fallback) {
  const pos = body.pos;
  const region = body.regions;
  let best = 0;
  let n = 0;
  for (let i = 0; i < region.length; i++) {
    if (region[i] !== side) continue;
    const dx = pos[i * 3] - point[0];
    const dy = pos[i * 3 + 1] - point[1];
    const dz = pos[i * 3 + 2] - point[2];
    const along = dx * axis[0] + dy * axis[1] + dz * axis[2];
    if (Math.abs(along) > 4) continue;
    const radial = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
    if (radial < 0.4 || radial > 16) continue;
    if (radial > best) best = radial;
    n += 1;
  }
  return n > 8 ? best : fallback;
}

function finishMesh(pos, uv, cols, rows) {
  const nor = new Array(pos.length).fill(0);
  const idx = [];
  const id = (u, v) => v * cols + u;
  for (let v = 0; v < rows - 1; v++) {
    for (let u = 0; u < cols - 1; u++) {
      const a = id(u, v);
      const b = id(u + 1, v);
      const c = id(u, v + 1);
      const d = id(u + 1, v + 1);
      idx.push(a, c, b, b, c, d);
      for (const [i, j, k] of [[a, c, b], [b, c, d]]) {
        const ab = [pos[j * 3] - pos[i * 3], pos[j * 3 + 1] - pos[i * 3 + 1], pos[j * 3 + 2] - pos[i * 3 + 2]];
        const ac = [pos[k * 3] - pos[i * 3], pos[k * 3 + 1] - pos[i * 3 + 1], pos[k * 3 + 2] - pos[i * 3 + 2]];
        const n = cross(ab, ac);
        for (const p of [i, j, k]) {
          nor[p * 3] += n[0];
          nor[p * 3 + 1] += n[1];
          nor[p * 3 + 2] += n[2];
        }
      }
    }
  }
  for (let i = 0; i < nor.length; i += 3) {
    const len = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= len;
    nor[i + 1] /= len;
    nor[i + 2] /= len;
  }
  const tan = new Array(pos.length).fill(0);
  for (let v = 0; v < rows; v++) {
    for (let u = 0; u < cols; u++) {
      const i = id(u, v) * 3;
      const next = id(Math.min(cols - 1, u + 1), v) * 3;
      const t = normalize([pos[next] - pos[i], pos[next + 1] - pos[i + 1], pos[next + 2] - pos[i + 2]]);
      tan[i] = t[0];
      tan[i + 1] = t[1];
      tan[i + 2] = t[2];
    }
  }
  return { pos, nor, tan, uv, idx };
}

function collarRadius(body) {
  const y = body.landmarks?.neck?.[1];
  if (y == null) return 6;
  const pos = body.pos;
  const region = body.regions;
  const samples = [];
  for (let i = 0; i < region.length; i++) {
    if (region[i] !== 0) continue;
    if (Math.abs(pos[i * 3 + 1] - y) > 2) continue;
    samples.push(Math.hypot(pos[i * 3], pos[i * 3 + 2]));
  }
  samples.sort((a, b) => a - b);
  return samples.length ? samples[Math.floor(samples.length * 0.35)] : 6;
}

function projectTorso(body, hem, shoulderY, ease, neck, cardigan, field) {
  const neckR = collarRadius(body);
  const cols = 49;
  const rows = 36;
  const pos = [];
  const uv = [];
  for (let v = 0; v < rows; v++) {
    const tv = v / (rows - 1);
    for (let u = 0; u < cols; u++) {
      const tu = u / (cols - 1);
      const angle = (tu * 2 - 0.5) * Math.PI;
      const front = Math.max(0, 1 - Math.abs(tu - 0.25) / 0.25);
      const drop = neck.all + neck.front * front;
      const y = hem + (shoulderY - drop - hem) * tv;
      let radius = sampleRadius(field, y, angle);
      if (!(radius > 2)) radius = sampleRadius(field, y, angle + 0.35);
      if (!(radius > 2)) radius = neckR + 4;
      const collar = Math.max(0, (tv - 0.84) / 0.16);
      radius = radius * (1 - collar) + neckR * collar;
      radius += ease * (1 - collar * 0.45);
      if (cardigan && Math.abs(tu - 0.25) < 0.02) radius -= 0.55;
      pos.push(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
      uv.push(tu, tv);
    }
  }
  const side = (u, v) => (v * cols + u) * 3;
  for (let v = 0; v < rows; v++) {
    const a = side(0, v);
    const b = side(cols - 1, v);
    for (let k = 0; k < 3; k++) {
      const mid = (pos[a + k] + pos[b + k]) / 2;
      pos[a + k] = mid;
      pos[b + k] = mid;
    }
  }
  return finishMesh(pos, uv, cols, rows);
}

function projectSleeve(body, path, side, ease, topRadius, cuffRadius) {
  const cols = 22;
  const rows = 28;
  const length = pathLength(path);
  const pos = [];
  const uv = [];
  let prevSide = null;
  for (let v = 0; v < rows; v++) {
    const tv = v / (rows - 1);
    const station = pointOn(path, tv * length);
    let sideV = normalize(cross(station.d, [0, 0, 1]));
    if (Math.hypot(...sideV) < 0.2) sideV = normalize(cross(station.d, [1, 0, 0]));
    if (prevSide && sideV[0] * prevSide[0] + sideV[1] * prevSide[1] + sideV[2] * prevSide[2] < 0) sideV = mul(sideV, -1);
    prevSide = sideV;
    const bin = normalize(cross(sideV, station.d));
    const target = lerp(topRadius, cuffRadius, tv);
    let measured = armRadius(body, station.p, station.d, side, target);
    if (!(measured > target * 0.55 && measured < target * 1.35)) measured = target;
    const flare = tv < 0.12 ? 1 + 0.1 * (1 - tv / 0.12) : 1;
    const radius = Math.max(1.2, measured + ease * 0.4) * flare;
    for (let u = 0; u < cols; u++) {
      const tu = u / (cols - 1);
      const ang = tu * Math.PI * 2;
      const offset = add(mul(sideV, Math.cos(ang) * radius), mul(bin, Math.sin(ang) * radius));
      const p = add(station.p, offset);
      pos.push(p[0], p[1], p[2]);
      uv.push(tu, 1 - tv);
    }
  }
  const weld = (u, v) => (v * cols + u) * 3;
  for (let v = 0; v < rows; v++) {
    const a = weld(0, v);
    const b = weld(cols - 1, v);
    for (let k = 0; k < 3; k++) {
      const mid = (pos[a + k] + pos[b + k]) / 2;
      pos[a + k] = mid;
      pos[b + k] = mid;
    }
  }
  return finishMesh(pos, uv, cols, rows);
}

export function drapeGarment(body, doc, solved) {
  const fin = solved.finished || {};
  const ease = Math.max(0.7, (Number(solved.easeCm) || 0) / (2 * Math.PI) + 0.55);
  const marks = body.landmarks;
  const shoulderY = marks.neck ? marks.neck[1] - 0.6 : (marks.shoulderL[1] + marks.shoulderR[1]) / 2;
  const length = fin.bodyLength || Math.max(18, shoulderY * 0.42);
  const hem = shoulderY - length;
  const neck = necklineOf(doc.settings?.neckline);
  const field = torsoField(body, hem, shoulderY + 4);
  const torso = projectTorso(body, hem, shoulderY, ease, neck, doc.closure === "cardigan", field);
  const sleeveLength = fin.sleeveLength || length * 0.9;
  const upperArm = Math.max(2.2, (fin.upperArm || 28) / (2 * Math.PI));
  const wrist = Math.max(1.4, (fin.wrist || 16) / (2 * Math.PI));
  const sleeves = [-1, 1].map((side) => {
    const shoulder = side < 0 ? marks.shoulderR : marks.shoulderL;
    const elbow = side < 0 ? marks.elbowR : marks.elbowL;
    const wristPoint = side < 0 ? marks.wristR : marks.wristL;
    const path = scalePath([shoulder, elbow, wristPoint], sleeveLength);
    const region = side < 0 ? 2 : 1;
    const geom = projectSleeve(body, path, region, ease, upperArm, wrist);
    const id = side < 0 ? "sleeveR" : "sleeveL";
    const length = pathLength(path);
    const bodyRadii = [];
    for (let i = 0; i < 8; i++) {
      const station = pointOn(path, (i / 7) * length);
      const fallback = lerp(upperArm, wrist, i / 7);
      let measured = armRadius(body, station.p, station.d, region, fallback);
      if (!(measured > 0.6)) measured = fallback;
      bodyRadii.push(measured);
    }
    return { id, path, geom, bodyRadii };
  });
  const raglan = doc.construction === "raglan" || doc.construction === "hybrid" ? 1 : 0;
  const yoke = doc.construction === "circular_yoke" ? 1 : 0;
  const chest = fin.chest || body.chest || 90;
  const sleevePart = (entry) => ({
    id: entry.id,
    role: "sleeve",
    cols: 22,
    rows: 28,
    geom: entry.geom,
    grid: gridOf((fin.upperArm || 28) * 1.15, sleeveLength, solved.gauge),
    seam: 1,
    raglan: 0,
    yoke: 0,
    underV: 0,
    shoulderV: 1,
    yokeV: 1,
  });
  return {
    metrics: {
      height: body.height || body.stature || shoulderY,
      chestRx: (body.chest || chest) / (2 * Math.PI),
      ease,
    },
    surface: {
      ease,
      field,
      arms: sleeves.map((entry) => ({
        id: entry.id,
        path: entry.path,
        topRadius: upperArm,
        cuffRadius: wrist,
        bodyRadii: entry.bodyRadii,
      })),
      targets: {
        bodyLength: length,
        chest: fin.chest || chest,
        sleeveLength,
        upperArm: fin.upperArm || 28,
      },
    },
    parts: [
      {
        id: "body",
        role: "body",
        cols: 49,
        rows: 36,
        geom: torso,
        grid: gridOf(chest, length, solved.gauge),
        seam: doc.method === "seamless" ? 0.35 : 1,
        raglan,
        yoke,
        underV: Math.max(0.2, 1 - (fin.armhole || 18) / Math.max(10, length)),
        shoulderV: 0.98,
        yokeV: Math.max(0.55, 1 - (fin.yokeDepth || fin.armhole || 18) / Math.max(10, length)),
      },
      sleevePart(sleeves[0]),
      sleevePart(sleeves[1]),
    ],
  };
}
