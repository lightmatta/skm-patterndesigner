/**
 * Anthropometric tables for the dress form.
 * Unisex rows follow the pattern size block. Adult female and male rows
 * keep that size's height and chest and change the waist, hip, shoulder, and neck.
 * Measurements are centimetres.
 */

import { SIZE_CATALOG } from "./engine.js";

export const BODY_FORMS = [
  { id: "unisex", name: "Unisex" },
  { id: "female", name: "Female" },
  { id: "male", name: "Male" },
];

export function ageBand(sizeCode) {
  if (String(sizeCode).includes("m")) return "child";
  if (String(sizeCode).endsWith("y")) return parseInt(sizeCode, 10) <= 12 ? "child" : "teen";
  return "adult";
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function unisexRow(code) {
  const m = SIZE_CATALOG[code];
  const age = ageBand(code);
  const hip = age === "child" ? m.waist * 1.04 : age === "teen" ? m.waist * 1.06 : m.chest * 0.98;
  return {
    chest: m.chest,
    waist: m.waist,
    hip: round1(hip),
    shoulder: m.shoulder,
    armhole: m.armhole,
    sleeve: m.sleeveLength,
    upperArm: m.upperArm,
    wrist: m.wrist,
    torso: m.bodyLength,
    neck: m.neck,
  };
}

function gendered(code, form) {
  const base = unisexRow(code);
  const age = ageBand(code);
  if (form === "unisex") return base;
  if (age !== "adult") {
    const shoulder = form === "female" ? 0.98 : 1.02;
    const waist = form === "female" ? 0.98 : 1.01;
    return {
      ...base,
      waist: round1(base.waist * waist),
      hip: round1(base.hip * (form === "female" ? 1.02 : 0.99)),
      shoulder: round1(base.shoulder * shoulder),
    };
  }
  if (form === "female") {
    return {
      ...base,
      waist: round1(base.waist * 0.9),
      hip: round1(base.chest * 1.06),
      shoulder: round1(base.shoulder * 0.94),
      neck: round1(base.neck * 0.96),
      upperArm: round1(base.upperArm * 0.94),
    };
  }
  return {
    ...base,
    waist: round1(base.waist * 1.04),
    hip: round1(base.chest * 0.94),
    shoulder: round1(base.shoulder * 1.08),
    neck: round1(base.neck * 1.08),
    upperArm: round1(base.upperArm * 1.06),
  };
}

function rowsFor(form, band) {
  return Object.fromEntries(
    Object.keys(SIZE_CATALOG)
      .filter((code) => (band ? ageBand(code) === band : true))
      .map((code) => [code, gendered(code, form)]),
  );
}

/** Baked rows: children, teens, and adult female and male blocks. */
export const SIZE_CHARTS = {
  child: rowsFor("unisex", "child"),
  teen: rowsFor("unisex", "teen"),
  female: rowsFor("female", "adult"),
  male: rowsFor("male", "adult"),
  unisex: rowsFor("unisex"),
};

export function chartRow(sizeCode, form = "unisex") {
  if (form === "female" && SIZE_CHARTS.female[sizeCode]) return SIZE_CHARTS.female[sizeCode];
  if (form === "male" && SIZE_CHARTS.male[sizeCode]) return SIZE_CHARTS.male[sizeCode];
  if (form !== "unisex") return gendered(sizeCode, form);
  return SIZE_CHARTS.unisex[sizeCode] || gendered(sizeCode, "unisex");
}

/**
 * Measurements for the form being previewed. Custom body measurements on the
 * size scale the baked row, so an edited chest still changes the mannequin.
 */
export function resolveBody(solved, form = "unisex") {
  const code = solved.sizeCode;
  const body = solved.body || {};
  const row = chartRow(code, form);
  const uni = chartRow(code, "unisex");
  const use = (key, fallback) => {
    const measured = Number(body[key === "torso" ? "bodyLength" : key === "sleeve" ? "sleeveLength" : key]);
    const base = Number(uni[key]) || measured || fallback;
    const target = Number(row[key]) || base;
    if (!Number.isFinite(measured) || !base) return target;
    return measured * (target / base);
  };
  return {
    age: ageBand(code),
    form,
    chest: use("chest", 90),
    waist: use("waist", 76),
    hip: use("hip", 94),
    shoulder: use("shoulder", 38),
    armhole: use("armhole", 20),
    sleeve: use("sleeve", 56),
    upperArm: use("upperArm", 30),
    wrist: use("wrist", 16),
    torso: use("torso", 60),
    neck: use("neck", 36),
  };
}
