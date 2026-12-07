/**
 * Loads a precomputed Anny body. Vertices are centimetres, Y up, +Z in front.
 * The same face list and region mask are shared by every age and gender.
 */

let manifestPromise = null;
const cache = new Map();

async function manifest() {
  if (!manifestPromise) {
    manifestPromise = fetch("assets/bodies/manifest.json").then((response) => {
      if (!response.ok) throw new Error("Anny body manifest missing");
      return response.json();
    });
  }
  return manifestPromise;
}

async function buffer(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url);
  return response.arrayBuffer();
}

function normalsOf(pos, faces) {
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i] * 3;
    const b = faces[i + 1] * 3;
    const c = faces[i + 2] * 3;
    const abx = pos[b] - pos[a];
    const aby = pos[b + 1] - pos[a + 1];
    const abz = pos[b + 2] - pos[a + 2];
    const acx = pos[c] - pos[a];
    const acy = pos[c + 1] - pos[a + 1];
    const acz = pos[c + 2] - pos[a + 2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    nor[a] += nx; nor[a + 1] += ny; nor[a + 2] += nz;
    nor[b] += nx; nor[b + 1] += ny; nor[b + 2] += nz;
    nor[c] += nx; nor[c + 1] += ny; nor[c + 2] += nz;
  }
  for (let i = 0; i < nor.length; i += 3) {
    const len = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    nor[i] /= len;
    nor[i + 1] /= len;
    nor[i + 2] /= len;
  }
  return nor;
}

export async function loadAnnyBody(form, sizeCode) {
  const key = `${form}/${sizeCode}`;
  if (cache.has(key)) return cache.get(key);
  const pending = (async () => {
    const index = await manifest();
    const info = index.bodies[key] || index.bodies[`unisex/${sizeCode}`];
    if (!info) return null;
    if (!index.loaded) {
      const faceFile = index.faces;
      const regionFile = index.regions;
      index.faces = new Uint16Array(await buffer(`assets/bodies/${faceFile}`));
      index.regions = new Uint8Array(await buffer(`assets/bodies/${regionFile}`));
      index.loaded = true;
    }
    const pos = new Float32Array(await buffer(`assets/bodies/${info.file}`));
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 1; i < pos.length; i += 3) {
      minY = Math.min(minY, pos[i]);
      maxY = Math.max(maxY, pos[i]);
    }
    return {
      pos,
      faces: index.faces,
      regions: index.regions,
      landmarks: info.landmarks,
      stature: info.stature,
      chest: info.chest,
      height: maxY - minY,
    };
  })();
  cache.set(key, pending);
  try {
    return await pending;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

export function annyGeom(body) {
  const count = body.pos.length / 3;
  const pos = Float32Array.from(body.pos);
  const tan = new Float32Array(pos.length);
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) tan[i * 3] = 1;
  return {
    pos,
    nor: normalsOf(pos, body.faces),
    tan,
    uv,
    idx: body.faces,
  };
}
