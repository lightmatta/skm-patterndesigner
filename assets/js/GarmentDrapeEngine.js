/**
 * Knitted shell offset from the dress form by the pattern ease.
 * Front and back charts share the torso, sleeves follow the arm bones,
 * and seam grooves mark side, shoulder, underarm, raglan, and yoke joins.
 */

import { paintChartPair } from "./sim.js";
import { loftArms, loftTorso, buildMannequin } from "./MannequinBuilder.js";
import { resolveBody } from "./sizeCharts.js";
import { annyGeom } from "./annyBody.js";
import { drapeGarment } from "./panelDrape.js";

function necklineOf(id) {
  if (id === "v") return { front: 8, all: 0.15, scale: 1 };
  if (id === "scoop") return { front: 4.2, all: 0.9, scale: 1.08 };
  if (id === "boat") return { front: 0.3, all: 0.15, scale: 1.45 };
  if (id === "collar") return { front: 1.4, all: 0.45, scale: 1.05 };
  return { front: 1.7, all: 0.4, scale: 1 };
}

function gridOf(cmAround, cmTall, gauge) {
  const stitch = gauge?.stitchCm || 0.45;
  const row = gauge?.rowCm || 0.33;
  return [Math.max(10, cmAround / stitch), Math.max(10, cmTall / row)];
}

export function buildGarmentGeometry(doc, solved, form = "unisex") {
  const spec = resolveBody(solved, form);
  const ease = Number(solved.easeCm) || 0;
  const easeRadius = Math.max(0.45, ease / (2 * Math.PI) + 0.9);
  const neck = necklineOf(doc.settings?.neckline);
  const torso = loftTorso(spec, {
    easeRadius,
    includeNeck: false,
    neckOpening: true,
    neckScale: neck.scale,
    neckline: neck,
    relax: 0.1,
    seams: {
      depth: 0.18,
      sides: doc.method === "seamless" ? 0.25 : 1,
      front: doc.closure === "cardigan",
    },
  });
  const fin = solved.finished || {};
  const sleeves = loftArms(spec, {
    profile: torso.profile,
    construction: doc.construction || solved.construction,
    length: fin.sleeveLength || spec.sleeve,
    rTop: Math.max((spec.upperArm / (2 * Math.PI)) + 0.35, (fin.upperArm || spec.upperArm) / (2 * Math.PI)),
    rCuff: Math.max((spec.wrist / (2 * Math.PI)) + 0.2, (fin.wrist || spec.wrist) / (2 * Math.PI)),
    flare: doc.construction === "raglan" || doc.construction === "hybrid" ? 0.85 : doc.construction === "drop_shoulder" ? 0.25 : 0.55,
  });
  const raglan = doc.construction === "raglan" || doc.construction === "hybrid" ? 1 : 0;
  const yoke = doc.construction === "circular_yoke" ? 1 : 0;
  return {
    metrics: { ...torso.metrics, easeRadius },
    parts: [
      {
        role: "body",
        geom: torso.geom,
        grid: gridOf(fin.chest || spec.chest, fin.bodyLength || spec.torso, solved.gauge),
        seam: doc.method === "seamless" ? 0.35 : 1,
        raglan,
        yoke,
        underV: torso.metrics.underV,
        shoulderV: torso.metrics.shoulderV,
        yokeV: torso.metrics.yokeV,
      },
      {
        role: "sleeve",
        geom: sleeves,
        grid: gridOf((fin.upperArm || spec.upperArm) * 1.15, fin.sleeveLength || spec.sleeve, solved.gauge),
        seam: 1,
        raglan: 0,
        yoke: 0,
        underV: 0,
        shoulderV: 1,
        yokeV: 1,
      },
    ],
  };
}

function blankPair(width, height, ground = "#d5d5d5") {
  const color = document.createElement("canvas");
  const symbol = document.createElement("canvas");
  color.width = symbol.width = Math.max(2, width);
  color.height = symbol.height = Math.max(2, height);
  const ctx = color.getContext("2d");
  const sctx = symbol.getContext("2d");
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, color.width, color.height);
  sctx.fillStyle = "#300000";
  sctx.fillRect(0, 0, symbol.width, symbol.height);
  return { color, symbol, ctx, sctx };
}

function rowOf(pairs) {
  const usable = pairs.filter(Boolean);
  const height = Math.max(...usable.map((pair) => pair.color.height), 2);
  const width = usable.reduce((sum, pair) => sum + pair.color.width, 0);
  const sheet = blankPair(width, height);
  let x = 0;
  usable.forEach((pair) => {
    sheet.ctx.drawImage(pair.color, x, height - pair.color.height);
    sheet.sctx.drawImage(pair.symbol, x, height - pair.symbol.height);
    x += pair.color.width;
  });
  return sheet;
}

function sideBySide(front, back) {
  const half = Math.max(front.color.width, back.color.width, 2);
  const height = Math.max(front.color.height, back.color.height, 2);
  const sheet = blankPair(half * 2, height);
  sheet.ctx.drawImage(front.color, 0, height - front.color.height, half, front.color.height);
  sheet.sctx.drawImage(front.symbol, 0, height - front.symbol.height, half, front.symbol.height);
  sheet.ctx.drawImage(back.color, half, height - back.color.height, half, back.color.height);
  sheet.sctx.drawImage(back.symbol, half, height - back.symbol.height, half, back.symbol.height);
  return sheet;
}

export function garmentTextures(doc, solved) {
  const size = solved.sizeCode;
  const panels = solved.panels || {};
  let body;
  if (panels.yoke && !panels.front && !panels.back) {
    body = paintChartPair(doc, panels.yoke, size);
  } else {
    const front = [panels.frontL, panels.front, panels.frontR].filter(Boolean).map((panel) => paintChartPair(doc, panel, size));
    const back = [panels.back].filter(Boolean).map((panel) => paintChartPair(doc, panel, size));
    if (front.length && back.length) body = sideBySide(rowOf(front), rowOf(back));
    else body = rowOf(front.length ? front : back);
  }
  const sleevePanel = panels.sleeveL || panels.sleeveR;
  const sleeve = sleevePanel ? paintChartPair(doc, sleevePanel, size) : body;
  return { body, sleeve };
}

export function buildPreviewModel(doc, solved, annyBody = null) {
  const form = doc.settings?.bodyForm || "unisex";
  if (annyBody) {
    const garment = drapeGarment(annyBody, doc, solved);
    return {
      form,
      source: "anny",
      mannequin: { geom: annyGeom(annyBody), metrics: { height: annyBody.height || annyBody.stature } },
      garment,
      surface: garment.surface,
    };
  }
  const mannequin = buildMannequin(solved, form);
  const garment = buildGarmentGeometry(doc, solved, form);
  return { form, source: "loft", mannequin, garment };
}
