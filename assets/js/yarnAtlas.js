/**
 * High-resolution yarn tiles for the 3D preview.
 * Each stitch cell samples one 1024² tile, so a close zoom shows plies and fibres.
 * The atlas is 1024×4096: knit, purl, cable, and a spare knit row.
 * The knit row is the V from the stockinette swatch when that image is loaded.
 */

const ROWS = 4;

function dress(points) {
  return points.map((point, index) => {
    const prev = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    return { x: point.x, y: point.y, px: -ty, py: tx };
  });
}

function stroke(ctx, points) {
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
}

function sample(count, fn) {
  const points = [];
  for (let i = 0; i <= count; i++) points.push(fn(i / count));
  return points;
}

function paintRound(ctx, points, radius, light) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let step = 8; step >= 1; step--) {
    const shade = Math.round(light * (0.28 + 0.72 * (1 - step / 9)));
    ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    ctx.lineWidth = radius * 2 * (step / 8);
    stroke(ctx, points);
  }
}

function pliesOf(points, radius, count, turns) {
  const path = dress(points);
  const strands = [];
  for (let ply = 0; ply < count; ply++) {
    strands.push(path.map((point, index) => {
      const t = index / Math.max(1, path.length - 1);
      const ang = t * Math.PI * 2 * turns + (ply / count) * Math.PI * 2;
      const orbit = radius * 0.58;
      return {
        x: point.x + point.px * Math.cos(ang) * orbit,
        y: point.y + point.py * Math.cos(ang) * orbit,
      };
    }));
  }
  return strands;
}

function paintFibres(ctx, points, radius) {
  const path = dress(points);
  ctx.lineCap = "round";
  for (let fiber = 0; fiber < 6; fiber++) {
    ctx.beginPath();
    path.forEach((point, index) => {
      const t = index / Math.max(1, path.length - 1);
      const side = (fiber / 5 - 0.5) * radius * 0.85;
      const x = point.x + point.px * side + Math.sin(t * 18 + fiber) * radius * 0.04;
      const y = point.y + point.py * side + Math.cos(t * 18 + fiber) * radius * 0.04;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = fiber % 2 ? "rgba(255,252,246,0.45)" : "rgba(36,30,26,0.28)";
    ctx.lineWidth = Math.max(1, radius * 0.045);
    ctx.stroke();
  }
  ctx.lineWidth = Math.max(1, radius * 0.035);
  for (let i = 0; i < path.length; i += 3) {
    const point = path[i];
    const side = i % 2 === 0 ? 1 : -1;
    const len = radius * (1.8 + (i % 5) * 0.35);
    ctx.strokeStyle = i % 3 === 0 ? "rgba(255,250,242,0.95)" : "rgba(20,16,14,0.7)";
    ctx.beginPath();
    ctx.moveTo(point.x + point.px * side * radius * 0.55, point.y + point.py * side * radius * 0.55);
    ctx.lineTo(
      point.x + point.px * side * len + Math.sin(i * 0.7) * radius * 0.5,
      point.y + point.py * side * len * 0.35 + Math.cos(i * 0.9) * radius * 0.55,
    );
    ctx.stroke();
  }
}

function paintYarn(albedo, height, points, radius) {
  const strands = pliesOf(points, radius, 2, 2.2);
  albedo.lineCap = "round";
  albedo.lineJoin = "round";
  albedo.strokeStyle = "rgba(12,10,8,0.35)";
  albedo.lineWidth = radius * 2.05;
  albedo.beginPath();
  points.forEach((point, index) => {
    const x = point.x + radius * 0.08;
    const y = point.y + radius * 0.16;
    if (index === 0) albedo.moveTo(x, y);
    else albedo.lineTo(x, y);
  });
  albedo.stroke();
  strands.forEach((strand) => {
    paintRound(height, strand, radius * 0.4, 255);
    paintRound(albedo, strand, radius * 0.4, 242);
    paintFibres(albedo, strand, radius * 0.4);
  });
}

function knitPaths(size) {
  const loop = sample(48, (t) => {
    if (t < 0.28) {
      const u = t / 0.28;
      return { x: size * 0.3, y: size * (1 - u * 0.62) };
    }
    if (t < 0.72) {
      const u = (t - 0.28) / 0.44;
      const a = Math.PI * (1 - u);
      return { x: size * (0.5 + Math.cos(a) * 0.2), y: size * (0.38 - Math.sin(Math.PI * u) * 0.3) };
    }
    const u = (t - 0.72) / 0.28;
    return { x: size * 0.7, y: size * (0.38 + u * 0.62) };
  });
  const below = sample(28, (t) => ({
    x: size * (0.08 + t * 0.84),
    y: size * (0.78 + Math.sin(t * Math.PI) * 0.08),
  }));
  return [below, loop];
}

function purlPaths(size) {
  const behind = sample(16, (t) => ({
    x: size * 0.5,
    y: size * (0.12 + t * 0.76),
  }));
  const bump = sample(28, (t) => ({
    x: size * (0.1 + t * 0.8),
    y: size * (0.46 + Math.sin(t * Math.PI) * 0.1),
  }));
  return [behind, bump];
}

function cablePaths(size) {
  const over = sample(30, (t) => ({
    x: size * (0.16 + t * 0.68),
    y: size * (0.84 - t * 0.68),
  }));
  const under = sample(30, (t) => ({
    x: size * (0.84 - t * 0.68),
    y: size * (0.84 - t * 0.68),
  }));
  const underBack = under.slice(0, 16);
  const underFront = under.slice(14);
  return [underBack, over, underFront];
}

function paintKnitImage(albedo, height, tile, row, image) {
  const y = row * tile;
  albedo.save();
  height.save();
  albedo.translate(0, y);
  height.translate(0, y);
  albedo.imageSmoothingEnabled = true;
  height.imageSmoothingEnabled = true;
  albedo.imageSmoothingQuality = "high";
  height.imageSmoothingQuality = "high";
  albedo.drawImage(image, 0, 0, tile, tile);
  height.drawImage(image, 0, 0, tile, tile);
  albedo.restore();
  height.restore();
}

function paintTile(albedo, height, tile, row, paths, radius) {
  const y = row * tile;
  albedo.save();
  height.save();
  albedo.translate(0, y);
  height.translate(0, y);
  albedo.fillStyle = "#c8c3bc";
  albedo.fillRect(0, 0, tile, tile);
  height.fillStyle = "#000";
  height.fillRect(0, 0, tile, tile);
  paths.forEach((path) => paintYarn(albedo, height, path, radius));
  albedo.restore();
  height.restore();
}

function normalsFrom(height) {
  const width = height.width;
  const tall = height.height;
  const src = height.getContext("2d").getImageData(0, 0, width, tall).data;
  const out = new Uint8ClampedArray(width * tall * 4);
  const at = (x, y) => src[(y * width + x) * 4] / 255;
  const strength = 7;
  for (let y = 0; y < tall; y++) {
    const up = y > 0 ? y - 1 : 0;
    const down = y < tall - 1 ? y + 1 : tall - 1;
    for (let x = 0; x < width; x++) {
      const left = x > 0 ? x - 1 : 0;
      const right = x < width - 1 ? x + 1 : width - 1;
      let nx = (at(left, y) - at(right, y)) * strength;
      let ny = (at(x, down) - at(x, up)) * strength;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const index = (y * width + x) * 4;
      out[index] = (nx / len * 0.5 + 0.5) * 255;
      out[index + 1] = (ny / len * 0.5 + 0.5) * 255;
      out[index + 2] = (nz / len * 0.5 + 0.5) * 255;
      out[index + 3] = 255;
    }
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = tall;
  canvas.getContext("2d").putImageData(new ImageData(out, width, tall), 0, 0);
  return canvas;
}

let cached = null;

export function buildYarnAtlas(tile = 1024, knitImage = null) {
  const size = tile === 512 || tile === 256 ? tile : 1024;
  const stamp = knitImage && knitImage.width ? `${knitImage.width}x${knitImage.height}` : "";
  if (cached && cached.tile === size && cached.stamp === stamp) return cached;
  const albedo = document.createElement("canvas");
  const height = document.createElement("canvas");
  albedo.width = height.width = size;
  albedo.height = height.height = size * ROWS;
  const actx = albedo.getContext("2d");
  const hctx = height.getContext("2d");
  if (stamp) {
    paintKnitImage(actx, hctx, size, 0, knitImage);
    paintKnitImage(actx, hctx, size, 3, knitImage);
  } else {
    paintTile(actx, hctx, size, 0, knitPaths(size), size * 0.155);
    paintTile(actx, hctx, size, 3, knitPaths(size), size * 0.155);
  }
  paintTile(actx, hctx, size, 1, purlPaths(size), size * 0.16);
  paintTile(actx, hctx, size, 2, cablePaths(size), size * 0.13);
  cached = { tile: size, stamp, albedo, normal: normalsFrom(height) };
  return cached;
}
