import { defaultDocument, solveAll, solveProject } from "../assets/js/engine.js";
import { analyzeFloats, compileProject } from "../assets/js/compiler.js";

const doc = defaultDocument({ title: "Fixture Raglan" });
const solved = solveProject(doc);
const compiled = compileProject(doc, solved);
const sizes = solveAll(doc).map((item) => ({
  code: item.sizeCode,
  chest: item.finished.chest,
  bodySts: (item.panels.front?.hemSts || 0) + (item.panels.back?.hemSts || 0),
  sleeveSts: item.panels.sleeveL?.hemSts || 0,
  meters: item.yardage.buffered,
  seamOk: item.seams.every((seam) => seam.ok),
}));
const active = {
  sizeCode: solved.sizeCode,
  finished: solved.finished,
  body: solved.body,
  easeCm: solved.easeCm,
  gauge: solved.gauge,
  warnings: solved.warnings,
  yardage: solved.yardage,
  easeReport: solved.easeReport,
  board: solved.board,
  seams: solved.seams,
  panels: Object.fromEntries(Object.entries(solved.panels).map(([key, panel]) => [key, {
    name: panel.name,
    colour: panel.colour,
    polygon: panel.polygon,
    place: panel.place,
    widthCm: panel.widthCm,
    heightCm: panel.heightCm,
  }])),
};
process.stdout.write(JSON.stringify({ document: doc, active, sizes, instructions: compiled, floats: analyzeFloats(doc, solved) }));
