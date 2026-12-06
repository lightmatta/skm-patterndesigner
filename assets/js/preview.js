import { paintGarmentTexture } from "./sim.js";

/**
 * Orbit preview of the solved garment. Left drag rotates, the wheel zooms,
 * and the middle button pans. The texture is the live stitch and colour chart.
 */
export function mountPreview(dock, api) {
  dock.innerHTML = `<canvas class="preview-canvas"></canvas><div class="preview-hud"></div>`;
  const canvas = dock.querySelector("canvas");
  const hud = dock.querySelector(".preview-hud");
  const gl = canvas.getContext("webgl", { antialias: true, alpha: false });
  const camera = { yaw: 0.7, pitch: 0.35, distance: 90, panX: 0, panY: 8 };
  let dragging = null;
  let buffers = null;
  const abort = new AbortController();
  const listen = { signal: abort.signal };

  if (!gl) {
    hud.textContent = "This browser cannot start the 3D preview.";
    return { refresh() {}, destroy() { abort.abort(); dock.innerHTML = ""; } };
  }

  const program = link(gl, VERT, FRAG);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    hud.textContent = "The 3D preview could not start.";
    return { refresh() {}, destroy() { abort.abort(); dock.innerHTML = ""; } };
  }
  const locs = {
    pos: gl.getAttribLocation(program, "aPos"),
    nor: gl.getAttribLocation(program, "aNor"),
    uv: gl.getAttribLocation(program, "aUv"),
    mvp: gl.getUniformLocation(program, "uMvp"),
    tex: gl.getUniformLocation(program, "uTex"),
    light: gl.getUniformLocation(program, "uLight"),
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

  function refresh() {
    const { doc, solved } = api.get();
    if (!solved) return;
    resize();
    dropMesh(gl, buffers?.body);
    dropMesh(gl, buffers?.sleeve);
    buffers = {
      body: meshFrom(gl, bodyGeometry(solved), bodyTexture(doc, solved)),
      sleeve: meshFrom(gl, sleeveGeometry(solved), sleeveTexture(doc, solved)),
    };
    const span = Math.max(solved.finished.bodyLength, solved.finished.sleeveLength, 40);
    if (!camera.fitted) {
      camera.distance = span * 1.35;
      camera.panY = solved.finished.bodyLength * 0.42;
      camera.fitted = true;
    }
    hud.innerHTML = `<span class="preview-note">Drag to rotate · scroll to zoom · middle mouse to pan</span>${doc.sizes.map((size) => `<button type="button" class="size-tab ${size.code === doc.activeSize ? "on" : ""}" data-act="size" data-size="${escapeHtml(size.code)}">${escapeHtml(size.code)}</button>`).join("")}`;
    draw();
  }

  function draw() {
    if (!buffers) return;
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0.97, 0.97, 0.97, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const aspect = canvas.width / Math.max(1, canvas.height);
    const view = look(camera);
    const proj = perspective(0.9, aspect, 1, 800);
    const mvp = multiply(proj, view);
    gl.useProgram(program);
    gl.uniformMatrix4fv(locs.mvp, false, mvp);
    gl.uniform3f(locs.light, 0.35, 0.85, 0.45);
    paintMesh(gl, locs, buffers.body);
    paintMesh(gl, locs, buffers.sleeve);
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    dragging = { button: event.button, x: event.clientX, y: event.clientY, ...camera };
    canvas.setPointerCapture(event.pointerId);
  }, listen);
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const dx = event.clientX - dragging.x;
    const dy = event.clientY - dragging.y;
    if (dragging.button === 1) {
      camera.panX = dragging.panX + dx * 0.08;
      camera.panY = dragging.panY - dy * 0.08;
    } else {
      camera.yaw = dragging.yaw + dx * 0.01;
      camera.pitch = Math.max(-1.2, Math.min(1.2, dragging.pitch + dy * 0.01));
    }
    draw();
  }, listen);
  canvas.addEventListener("pointerup", () => { dragging = null; }, listen);
  canvas.addEventListener("auxclick", (event) => { if (event.button === 1) event.preventDefault(); }, listen);
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    camera.distance = Math.max(18, Math.min(280, camera.distance * (event.deltaY < 0 ? 0.92 : 1.08)));
    draw();
  }, { passive: false, signal: abort.signal });
  window.addEventListener("resize", () => { resize(); draw(); }, listen);

  refresh();
  requestAnimationFrame(() => { resize(); draw(); });
  return {
    refresh,
    destroy() {
      abort.abort();
      dropMesh(gl, buffers?.body);
      dropMesh(gl, buffers?.sleeve);
      dock.innerHTML = "";
    },
  };
}

function bodyGeometry(solved) {
  const fin = solved.finished;
  const yoke = Math.max(4, fin.yokeDepth || fin.armhole || fin.bodyLength * 0.28);
  const chestR = Math.max(4, fin.chest / (2 * Math.PI));
  const neckR = Math.max(2, Math.min(chestR * 0.72, fin.neck / (2 * Math.PI)));
  const body = Math.max(8, fin.bodyLength - yoke);
  const lower = cylinder(chestR, chestR, 0, body, 28, { start: true });
  const upper = cylinder(chestR, neckR * 0.72, body, fin.bodyLength, 28, {});
  return merge(lower, upper);
}

function sleeveGeometry(solved) {
  const fin = solved.finished;
  const length = Math.max(8, Math.min(fin.sleeveLength * 0.58, fin.bodyLength * 0.7));
  const shoulderR = Math.max(2.2, fin.upperArm / (2 * Math.PI));
  const cuffR = Math.max(1.4, Math.min(shoulderR * 0.62, fin.wrist / (2 * Math.PI)));
  const local = cylinder(cuffR, shoulderR, 0, length, 18, { start: true });
  const yoke = Math.max(4, fin.yokeDepth || fin.armhole || 12);
  const chestR = Math.max(4, fin.chest / (2 * Math.PI));
  const neckR = Math.max(2, Math.min(chestR * 0.72, fin.neck / (2 * Math.PI)));
  const left = placeSleeve(local, -1, chestR, neckR, fin.bodyLength, yoke, length);
  const right = placeSleeve(local, 1, chestR, neckR, fin.bodyLength, yoke, length);
  return merge(left, right);
}

function placeSleeve(geom, side, chestR, neckR, bodyLength, yoke, length) {
  const dir = normalize([side * 0.72, -0.66, 0.12]);
  let xAxis = normalize(cross(dir, [0, 0, 1]));
  if (Math.hypot(xAxis[0], xAxis[1], xAxis[2]) < 0.001) xAxis = [1, 0, 0];
  const zAxis = cross(xAxis, dir);
  const attach = bodyLength - yoke * 0.55;
  const taper = Math.max(0, Math.min(1, (attach - (bodyLength - yoke)) / yoke));
  const radius = chestR + (neckR - chestR) * taper;
  const origin = [side * radius * 0.92, attach, 0];
  const pos = [];
  const nor = [];
  for (let i = 0; i < geom.pos.length; i += 3) {
    const px = geom.pos[i];
    const py = geom.pos[i + 1];
    const pz = geom.pos[i + 2];
    const along = length - py;
    const nx = geom.nor[i];
    const ny = geom.nor[i + 1];
    const nz = geom.nor[i + 2];
    pos.push(
      origin[0] + xAxis[0] * px + dir[0] * along + zAxis[0] * pz,
      origin[1] + xAxis[1] * px + dir[1] * along + zAxis[1] * pz,
      origin[2] + xAxis[2] * px + dir[2] * along + zAxis[2] * pz,
    );
    nor.push(
      xAxis[0] * nx - dir[0] * ny + zAxis[0] * nz,
      xAxis[1] * nx - dir[1] * ny + zAxis[1] * nz,
      xAxis[2] * nx - dir[2] * ny + zAxis[2] * nz,
    );
  }
  return { pos, nor, uv: geom.uv.slice(), idx: geom.idx.slice() };
}

function cylinder(r0, r1, y0, y1, segments, caps = {}) {
  const rings = 10;
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const y = y0 + (y1 - y0) * t;
    const radius = r0 + (r1 - r0) * t;
    for (let s = 0; s <= segments; s++) {
      const a = (s / segments) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      pos.push(x, y, z);
      const n = normalize([Math.cos(a), (r0 - r1) / Math.max(1, y1 - y0), Math.sin(a)]);
      nor.push(n[0], n[1], n[2]);
      uv.push(s / segments, t);
    }
  }
  const stride = segments + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const i = r * stride + s;
      idx.push(i, i + 1, i + stride, i + 1, i + stride + 1, i + stride);
    }
  }
  if (caps.start) addCap(pos, nor, uv, idx, y0, r0, segments, true);
  if (caps.end) addCap(pos, nor, uv, idx, y1, r1, segments, false);
  return { pos, nor, uv, idx };
}

function addCap(pos, nor, uv, idx, y, radius, segments, down) {
  const base = pos.length / 3;
  pos.push(0, y, 0);
  nor.push(0, down ? -1 : 1, 0);
  uv.push(0.5, down ? 0 : 1);
  for (let s = 0; s <= segments; s++) {
    const angle = (s / segments) * Math.PI * 2;
    pos.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    nor.push(0, down ? -1 : 1, 0);
    uv.push(s / segments, down ? 0.02 : 0.98);
  }
  for (let s = 0; s < segments; s++) {
    if (down) idx.push(base, base + 2 + s, base + 1 + s);
    else idx.push(base, base + 1 + s, base + 2 + s);
  }
}

function merge(a, b) {
  const shift = a.pos.length / 3;
  return {
    pos: a.pos.concat(b.pos),
    nor: a.nor.concat(b.nor),
    uv: a.uv.concat(b.uv),
    idx: a.idx.concat(b.idx.map((i) => i + shift)),
  };
}

function bodyTexture(doc, solved) {
  if (solved.panels.yoke && !solved.panels.front && !solved.panels.back) {
    return paintGarmentTexture(doc, solved.panels.yoke, solved.sizeCode);
  }
  const parts = ["frontL", "front", "frontR", "back"].map((key) => solved.panels[key]).filter(Boolean);
  return composite(doc, solved, parts);
}

function sleeveTexture(doc, solved) {
  const panel = solved.panels.sleeveL || solved.panels.sleeveR;
  if (!panel) return paintSolid();
  return paintGarmentTexture(doc, panel, solved.sizeCode);
}

function composite(doc, solved, panels) {
  const textures = panels.map((panel) => paintGarmentTexture(doc, panel, solved.sizeCode));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, textures.reduce((n, item) => n + item.width, 0));
  canvas.height = Math.max(2, ...textures.map((item) => item.height));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e6e6e6";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let x = 0;
  textures.forEach((texture) => {
    ctx.drawImage(texture, x, canvas.height - texture.height);
    x += texture.width;
  });
  return canvas;
}

function paintSolid() {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 4;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#d0d0d0";
  ctx.fillRect(0, 0, 4, 4);
  return canvas;
}

function meshFrom(gl, geom, image) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return {
    texture,
    count: geom.idx.length,
    pos: buffer(gl, new Float32Array(geom.pos)),
    nor: buffer(gl, new Float32Array(geom.nor)),
    uv: buffer(gl, new Float32Array(geom.uv)),
    idx: indexBuffer(gl, new Uint16Array(geom.idx)),
  };
}

function paintMesh(gl, locs, mesh) {
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
  gl.enableVertexAttribArray(locs.pos);
  gl.vertexAttribPointer(locs.pos, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.nor);
  gl.enableVertexAttribArray(locs.nor);
  gl.vertexAttribPointer(locs.nor, 3, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv);
  gl.enableVertexAttribArray(locs.uv);
  gl.vertexAttribPointer(locs.uv, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, mesh.texture);
  gl.uniform1i(locs.tex, 0);
  gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_SHORT, 0);
}

function dropMesh(gl, mesh) {
  if (!mesh) return;
  gl.deleteTexture(mesh.texture);
  gl.deleteBuffer(mesh.pos);
  gl.deleteBuffer(mesh.nor);
  gl.deleteBuffer(mesh.uv);
  gl.deleteBuffer(mesh.idx);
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

function look(camera) {
  const cp = Math.cos(camera.pitch);
  const eye = [
    camera.panX + Math.sin(camera.yaw) * cp * camera.distance,
    camera.panY + Math.sin(camera.pitch) * camera.distance,
    Math.cos(camera.yaw) * cp * camera.distance,
  ];
  const target = [camera.panX, camera.panY, 0];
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

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

const VERT = `
attribute vec3 aPos;
attribute vec3 aNor;
attribute vec2 aUv;
uniform mat4 uMvp;
varying vec3 vNor;
varying vec2 vUv;
void main() {
  vNor = aNor;
  vUv = aUv;
  gl_Position = uMvp * vec4(aPos, 1.0);
}`;

const FRAG = `
precision mediump float;
varying vec3 vNor;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec3 uLight;
void main() {
  vec3 n = normalize(vNor);
  float ndot = max(0.0, dot(n, normalize(uLight)));
  float shade = 0.78 + 0.32 * ndot;
  vec4 tex = texture2D(uTex, vUv);
  gl_FragColor = vec4(tex.rgb * shade, 1.0);
}`;
