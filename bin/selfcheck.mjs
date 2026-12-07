import {
  CONSTRUCTIONS,
  SIZE_CODES,
  defaultDocument,
  solveProject,
  solveAll,
} from "../assets/js/engine.js";
import { compileProject, analyzeFloats, colourAt, findRepeat, speakRow, symbolAt } from "../assets/js/compiler.js";
import { CLASSIC_MOTIFS } from "../assets/js/motifs.js";
import { SIZE_CHARTS } from "../assets/js/sizeCharts.js";
import { buildMannequin } from "../assets/js/MannequinBuilder.js";
import { buildGarmentGeometry } from "../assets/js/GarmentDrapeEngine.js";
import { drapeGarment } from "../assets/js/panelDrape.js";
import { applyFit, assessSurface, bakeFit, columnLength, commitSurface, createFit, dragHandles, relaxStep, resetFit, restPoint, restTargets, rowGirth, snapPoints, snapSeams, surfaceNodes, translateModel } from "../assets/js/fitEdit.js";
import { readFileSync } from "node:fs";
import { copyRepeatsToSize } from "../assets/js/repeats.js";

const failures = [];
function check(cond, message) {
  if (!cond) failures.push(message);
}

const constructions = CONSTRUCTIONS.map((c) => c.id);
const sizes = ["XS", "M", "5XL"];

for (const construction of constructions) {
  for (const size of sizes) {
    for (const closure of ["pullover", "cardigan"]) {
      for (const direction of ["bottom_up", "top_down"]) {
        const doc = defaultDocument({
          title: "Check",
          construction,
          direction,
          method: construction === "circular_yoke" ? "seamless" : "seamed",
          closure,
          sizes: [size],
          activeSize: size,
        });
        let solved;
        try {
          solved = solveProject(doc);
        } catch (error) {
          failures.push(`${construction}/${size}/${closure}/${direction} threw ${error.message}`);
          continue;
        }
        if (doc.method === "seamless") {
          const keys = Object.keys(solved.panels);
          check(keys.length <= 3 && solved.panels.yoke && solved.panels.sleeveL && solved.panels.sleeveR, `${construction} round panels ${keys.join(",")}`);
          check(!solved.panels.front && !solved.panels.back && !solved.panels.neckband, `${construction} round has extra panels`);
          check(solved.panels.yoke.schematic?.innerR > 0 && solved.panels.yoke.schematic.outerR > solved.panels.yoke.schematic.innerR, `${construction} neck hole`);
          const join = solved.panels.yoke.divisions.find((d) => d.id === "sleeveL");
          check(join && join.sts === solved.panels.sleeveL.topSts, `${construction} sleeve stitch match ${join?.sts} vs ${solved.panels.sleeveL.topSts}`);
          check(solved.seams.filter((s) => /sleeve join/i.test(s.label)).every((s) => s.ok), `${construction} sleeve joins`);
        } else {
          check(solved.panels.back && (solved.panels.front || solved.panels.frontL), `${construction} missing body`);
          check(solved.panels.sleeveL && solved.panels.sleeveR, `${construction} missing sleeves`);
        }
        check(solved.yardage.buffered > solved.yardage.meters, `${construction} yardage buffer`);
        check(Math.abs(solved.yardage.buffered - solved.yardage.meters * 1.1) < 0.2, `${construction} buffer is 10%`);
        check(solved.board.width > 10 && solved.board.height > 10, `${construction} board`);
        Object.values(solved.panels).forEach((panel) => {
          check(panel.polygon.length >= 4, `${panel.key} polygon`);
          check(panel.grid.rows > 0 && panel.grid.mask.length === panel.grid.rows, `${panel.key} mask`);
          panel.grid.mask.forEach((spans, row) => {
            const count = spans.reduce((n, [a, b]) => n + (b - a + 1), 0);
            check(count >= 2, `${construction} ${panel.key} row ${row} empty`);
          });
        });
        const compiled = compileProject(doc, solved);
        check(compiled.panels.every((p) => p.lines[0].toLowerCase().includes("cast on")), `${construction} cast on`);
        if (direction === "top_down") {
          const front = compiled.panels.find((p) => p.key === "front" || p.key === "frontL" || p.key === "yoke");
          check(front && front.lines.some((line) => /increase|cast on|yoke|short-row|neck/i.test(line)), `${construction} top-down wording`);
        }
      }
    }
  }
}

const raglan = defaultDocument({ construction: "raglan", sizes: ["M"], activeSize: "M" });
const raglanSolved = solveProject(raglan);
const raglanSeams = raglanSolved.seams.filter((s) => /raglan/i.test(s.label));
check(raglanSeams.length >= 4, "raglan seam count");
raglanSeams.forEach((seam) => {
  check(seam.ok, `raglan seam not ok: ${seam.label} ${seam.rowsA}/${seam.rowsB} ${seam.note}`);
  check(seam.rowsA === seam.rowsB, `raglan rows ${seam.label}`);
});

const setIn = solveProject(defaultDocument({ construction: "set_in", sizes: ["M"], activeSize: "M" }));
const cap = setIn.seams.filter((s) => /armscye/i.test(s.label));
check(cap.length >= 2, "set-in seams");
cap.forEach((seam) => {
  const err = Math.abs(seam.lengthA - seam.lengthB);
  check(err <= Math.max(0.7, 0.04 * seam.lengthA), `set-in length ${seam.label} Δ${err.toFixed(2)} (${seam.lengthA} vs ${seam.lengthB})`);
});

const drop = solveProject(defaultDocument({ construction: "drop_shoulder", sizes: ["L"], activeSize: "L" }));
check(drop.finished.knittedSleeveCm < drop.finished.sleeveLength, "drop compensation shortens sleeve");
check(drop.finished.shoulderOverhangCm > 0, "drop overhang");

const yoke = solveProject(defaultDocument({ construction: "circular_yoke", method: "seamless", direction: "top_down", sizes: ["M"], activeSize: "M" }));
check(yoke.panels.yoke, "yoke panel");
check(Object.keys(yoke.panels).length === 3, `top-down round panel count ${Object.keys(yoke.panels).join(",")}`);
check(yoke.finished.yokeSts > yoke.finished.neckSts, "yoke grows toward the underarm");
check(yoke.panels.yoke.schematic.type === "in-round", "yoke is a full circle");

const baby = solveProject(defaultDocument({ construction: "raglan", method: "seamless", direction: "top_down", sizes: ["0-3m"], activeSize: "0-3m" }));
check(baby.finished.chest < 55, `infant chest ${baby.finished.chest}`);
check(baby.panels.yoke.hemSts < 120, `infant body sts ${baby.panels.yoke.hemSts}`);

for (const construction of constructions) {
  const round = solveProject(defaultDocument({ construction, method: "seamless", direction: "top_down", sizes: ["2y", "14y"], activeSize: "14y" }));
  check(round.panels.sleeveL.topSts === round.finished.sleeveJoinSts, `${construction} child sleeve join`);
  check(round.finished.chest > baby.finished.chest, `${construction} child larger than infant`);
}

const negative = defaultDocument({ easePreset: "negative", sizes: ["M"], activeSize: "M" });
const neg = solveProject(negative);
check(neg.finished.chest < neg.body.chest, "negative ease");

const grown = defaultDocument({ gauge: { stitches: 22, rows: 30, growthPct: 10 }, sizes: ["M"], activeSize: "M" });
const plain = defaultDocument({ gauge: { stitches: 22, rows: 30, growthPct: 0 }, sizes: ["M"], activeSize: "M" });
check(solveProject(grown).panels.back.hemSts < solveProject(plain).panels.back.hemSts, "blocking growth reduces stitch count");

const all = solveAll(defaultDocument({ sizes: SIZE_CODES, activeSize: "M" }));
check(all.length === SIZE_CODES.length, "all sizes");
const chests = all.map((s) => s.finished.chest);
check(chests.every((c, i) => i === 0 || c > chests[i - 1]), "sizes grade upward");

const motif = defaultDocument({ sizes: ["M"], activeSize: "M" });
motif.charts["M::front"] = {
  stitches: {},
  colours: {},
  repeats: {
    stitches: { cols: 2, rows: 1, scaleX: 2, scaleY: 1, offsetCol: 1, offsetRow: 0, cells: { "0,0": "p", "0,1": "k" } },
    colours: { cols: 2, rows: 2, scaleX: 1, scaleY: 1, offsetCol: 0, offsetRow: 0, cells: { "0,0": 1, "0,1": 0, "1,0": 0, "1,1": 1 } },
  },
};
const motifSolved = solveProject(motif);
check(symbolAt(motif, motifSolved.panels.front, "M", 3, 1) === "p", "repeat offset maps the first motif stitch");
check(symbolAt(motif, motifSolved.panels.front, "M", 3, 2) === "p", "scale wide repeats the motif cell");
check(symbolAt(motif, motifSolved.panels.front, "M", 3, 3) === "k", "scale wide advances to the next motif cell");
check(colourAt(motif, "M", "front", 0, 0) === 1 && colourAt(motif, "M", "front", 0, 2) === 1, "colour repeat tiles");
motif.charts["M::front"].stitches["3,1"] = "yo";
check(symbolAt(motif, motifSolved.panels.front, "M", 3, 1) === "yo", "hand edit overrides the repeat");

const banded = defaultDocument({ sizes: ["M"], activeSize: "M", settings: { ribbingCm: 0 } });
banded.library = [
  { id: "a", name: "Moss", kind: "stitches", cols: 2, rows: 1, cells: { "0,0": "p", "0,1": "k" } },
  { id: "b", name: "Reverse", kind: "stitches", cols: 2, rows: 1, cells: { "0,0": "k", "0,1": "p" } },
  { id: "c", name: "Twist", kind: "cables", cols: 2, rows: 1, cells: { "0,0": "C2F", "0,1": "cont" } },
  { id: "d", name: "Column", kind: "stitches", cols: 1, rows: 2, cells: { "0,0": "p", "1,0": "k" } },
];
banded.charts["M::front"] = {
  stitches: {},
  colours: {},
  motifs: {
    stitches: [
      { id: "p1", motifId: "a", axis: "x", originCol: 0, originRow: 4, scaleX: 1, scaleY: 1, at: 1 },
      { id: "p2", motifId: "b", axis: "x", originCol: 0, originRow: 8, scaleX: 1, scaleY: 1, at: 2 },
      { id: "p4", motifId: "d", axis: "y", originCol: 6, originRow: 0, scaleX: 1, scaleY: 1, at: 4 },
    ],
    cables: [
      { id: "p3", motifId: "c", axis: "x", originCol: 1, originRow: 12, scaleX: 1, scaleY: 1, at: 3 },
    ],
  },
};
const bandedSolved = solveProject(banded);
const bandPanel = bandedSolved.panels.front;
check(symbolAt(banded, bandPanel, "M", 4, 0) === "p" && symbolAt(banded, bandPanel, "M", 4, 2) === "p", "left-to-right repeat tiles across its row");
check(symbolAt(banded, bandPanel, "M", 5, 0) === "k", "left-to-right repeat stays on its rows");
check(symbolAt(banded, bandPanel, "M", 8, 1) === "p" && symbolAt(banded, bandPanel, "M", 9, 1) === "k", "a second left-to-right repeat is independent");
check(symbolAt(banded, bandPanel, "M", 12, 1) === "C2F" && symbolAt(banded, bandPanel, "M", 12, 2) === "cont", "cable repeat paints on its band");
check(symbolAt(banded, bandPanel, "M", 13, 1) === "k", "cable left-to-right band does not fill the rows below");
check(symbolAt(banded, bandPanel, "M", 1, 6) === "k" && symbolAt(banded, bandPanel, "M", 2, 6) === "p", "top-to-bottom repeat tiles down its column");
check(symbolAt(banded, bandPanel, "M", 2, 7) === "k", "top-to-bottom repeat stays in its columns");
const allover = defaultDocument({ sizes: ["M"], activeSize: "M", settings: { ribbingCm: 0 } });
allover.library = [{ id: "all", name: "All over", kind: "stitches", cols: 2, rows: 2, cells: { "0,0": "p", "0,1": "k", "1,0": "k", "1,1": "p" } }];
allover.charts["M::front"] = {
  stitches: {},
  colours: {},
  motifs: { stitches: [{ id: "pa", motifId: "all", axis: "both", originCol: 0, originRow: 0, scaleX: 1, scaleY: 1, at: 1 }] },
};
const alloverSolved = solveProject(allover);
check(symbolAt(allover, alloverSolved.panels.front, "M", 5, 3) === "p", "all-over repeat tiles both ways");

const repeat = findRepeat(["k", "k", "p", "p", "k", "k", "p", "p", "k", "k", "p", "p"]);
check(repeat && repeat.chunk.join() === "k,k,p,p" && repeat.reps === 3, "repeat finder");
check(speakRow(["k", "k", "p", "p", "k", "k", "p", "p"]).includes("* k2, p2"), `speak ${speakRow(["k", "k", "p", "p", "k", "k", "p", "p"])}`);

const painted = defaultDocument({ construction: "raglan", sizes: ["M"], activeSize: "M" });
painted.charts["M::front"] = { stitches: { "10,4": "yo" }, colours: {} };
const compiled = compileProject(painted, solveProject(painted));
const frontIssues = compiled.panels.find((p) => p.key === "front").issues;
check(frontIssues.some((issue) => issue.net === 1), "unbalanced yarn over is flagged");

const colourDoc = defaultDocument({ sizes: ["M"], activeSize: "M" });
const colourSolved = solveProject(colourDoc);
const mask = colourSolved.panels.front.grid.mask[20];
const colours = {};
const a = mask[0][0];
for (let i = 0; i < 14; i++) colours[`20,${a + i}`] = i < 3 || i > 11 ? 1 : 0;
colourDoc.charts["M::front"] = { colours, stitches: {} };
const floats = analyzeFloats(colourDoc, colourSolved);
check(floats.some((f) => f.gap > 5), "long float flagged");
colourDoc.settings.colourMode = "intarsia";
check(analyzeFloats(colourDoc, colourSolved).length === 0, "intarsia ignores floats");

const balanced = compileProject(defaultDocument({ sizes: ["M"], activeSize: "M" }), raglanSolved);
check(balanced.issues.length === 0, `default chart balance ${balanced.issues.map((i) => i.message).slice(0, 3).join(" | ")}`);
const frontCounts = raglanSolved.panels.front.grid.mask.map((spans) => spans.reduce((n, [a, b]) => n + (b - a + 1), 0));
check(Math.min(...frontCounts) >= 8, `front collapsed to ${Math.min(...frontCounts)} sts`);
const shaping = raglanSolved.panels.front.shaping[0].textBottomUp;
const paired = shaping.match(/Decrease (\d+) sts at each end \((\d+) sts in total\)/);
if (paired) check(Number(paired[1]) * 2 === Number(paired[2]), `decrease wording ${shaping}`);
check(frontCounts[0] - (paired ? Number(paired[2]) : 0) > 0, `decrease exceeds cast-on: ${shaping}`);

check(CLASSIC_MOTIFS.length >= 24, `classic motifs ${CLASSIC_MOTIFS.length}`);
check(CLASSIC_MOTIFS.filter((item) => item.kind === "cables").length >= 8, "aran cable motifs");
check(CLASSIC_MOTIFS.filter((item) => item.kind === "colours").length >= 8, "norwegian colour motifs");
check(CLASSIC_MOTIFS.filter((item) => item.kind === "stitches").length >= 8, "gansey stitch motifs");
check(CLASSIC_MOTIFS.every((item) => item.cols > 0 && item.rows > 0 && Object.keys(item.cells).length > 0), "classic motifs have cells");
check(SIZE_CHARTS.child["6y"] && SIZE_CHARTS.teen["14y"] && SIZE_CHARTS.female.M && SIZE_CHARTS.male.M, "size chart blocks");
check(SIZE_CHARTS.female.M.waist < SIZE_CHARTS.male.M.waist, "adult female waist is narrower than male");
check(SIZE_CHARTS.female.M.hip > SIZE_CHARTS.male.M.hip, "adult female hip is wider than male");

function meshHeight(geom) {
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 1; i < geom.pos.length; i += 3) {
    minY = Math.min(minY, geom.pos[i]);
    maxY = Math.max(maxY, geom.pos[i]);
  }
  return maxY - minY;
}
const childDoc = defaultDocument({ sizes: ["2y"], activeSize: "2y" });
const adultDoc = defaultDocument({ sizes: ["M"], activeSize: "M" });
const childSolved = solveProject(childDoc);
const adultSolved = solveProject(adultDoc);
const childForm = buildMannequin(childSolved, "unisex");
const woman = buildMannequin(adultSolved, "female");
const man = buildMannequin(adultSolved, "male");
check(meshHeight(childForm.geom) < meshHeight(woman.geom), "child dress form is shorter than adult");
check(woman.metrics.waistRx < man.metrics.waistRx, "female waist is narrower in the form");
check(woman.metrics.bustZ > man.metrics.bustZ, "female bust projects more than male");
check(man.metrics.shoulderRx > woman.metrics.shoulderRx, "male shoulders are broader");
const draped = buildGarmentGeometry(adultDoc, adultSolved, "female");
check(draped.metrics.chestRx > woman.metrics.chestRx, "garment sits outside the dress form");
check(draped.parts.length === 2 && draped.parts[0].geom.idx.length > 100, "draped body and sleeves");
const maxIndex = Math.max(...draped.parts[0].geom.idx, ...woman.geom.idx);
check(maxIndex < 65535 && maxIndex < woman.geom.pos.length / 3, "preview meshes fit a 16-bit index");

const bodies = JSON.parse(readFileSync(new URL("../assets/bodies/manifest.json", import.meta.url)));
check(bodies.bodies["unisex/2y"].stature < bodies.bodies["unisex/M"].stature, "Anny child is shorter than the adult");
check(Math.abs(bodies.bodies["female/M"].chest - 96) < 12, `Anny female M chest ${bodies.bodies["female/M"].chest}`);
check(bodies.bodies["male/M"].landmarks.shoulderL[0] > bodies.bodies["female/M"].landmarks.shoulderL[0] * 0.8, "Anny bodies include shoulder landmarks");
const cylinder = { pos: [], regions: new Uint8Array(64), landmarks: {
  shoulderL: [16, 58, 0], shoulderR: [-16, 58, 0],
  elbowL: [28, 40, 4], elbowR: [-28, 40, 4],
  wristL: [36, 22, 8], wristR: [-36, 22, 8],
  neck: [0, 64, 0],
}};
for (let i = 0; i < 64; i++) {
  const y = (i % 8) * 8;
  const ang = Math.floor(i / 8) * (Math.PI / 4);
  cylinder.pos.push(Math.sin(ang) * 15, y, Math.cos(ang) * 15);
}
const shell = drapeGarment(cylinder, defaultDocument({ sizes: ["M"], activeSize: "M" }), solveProject(defaultDocument({ sizes: ["M"], activeSize: "M" })));
const front = shell.parts[0].geom.pos;
let outside = 0;
for (let i = 1; i < front.length; i += 3 * 20) {
  const radius = Math.hypot(front[i - 1], front[i + 1]);
  if (radius > 15.2) outside += 1;
}
check(outside > 5, "projected panels sit outside the body");
check(shell.parts[0].geom.idx.length > 100 && shell.parts[1].geom.idx.length > 100, "Anny drape builds a body and sleeves");
const fitParts = shell.parts.map((part) => ({ id: part.id, cols: part.cols, rows: part.rows, rest: Float32Array.from(part.geom.pos) }));
const fit = createFit(fitParts);
const hem = fit.handles.find((handle) => handle.part === "body" && handle.seam === "hem");
const before = restPoint(fitParts[0], hem);
dragHandles(fit, fitParts, shell.surface, [hem.id], [6, 0, 0]);
const after = applyFit(fitParts, fit.handles, shell.surface).find((mesh) => mesh.id === "body");
const hemIndex = (Math.round(hem.gv * 35) * 49 + Math.round(hem.gu * 48)) * 3;
check(Math.hypot(after.pos[hemIndex], after.pos[hemIndex + 2]) > Math.hypot(before[0], before[2]) + 1, "a seam handle slides the cloth outward");
const neck = fit.handles.find((handle) => handle.seam === "neck");
neck.lifted = true;
neck.offset = [0, 8, 18];
const lifted = applyFit(fitParts, fit.handles, shell.surface).find((mesh) => mesh.id === "body");
const neckIndex = (35 * 49 + Math.round(neck.gu * 48)) * 3;
check(lifted.pos[neckIndex + 2] > restPoint(fitParts[0], neck)[2] + 8, "a lifted handle stays off the body");
const sleeveHandle = fit.handles.find((handle) => handle.part === "sleeveL");
snapPoints(fit, fitParts, shell.surface, hem.id, sleeveHandle.id);
const joined = applyFit(fitParts, fit.handles, shell.surface);
const hemPos = [joined[0].pos[hemIndex], joined[0].pos[hemIndex + 1], joined[0].pos[hemIndex + 2]];
const sleevePart = fitParts.find((part) => part.id === "sleeveL");
const sleeveIndex = (Math.round(sleeveHandle.gv * (sleevePart.rows - 1)) * sleevePart.cols + Math.round(sleeveHandle.gu * (sleevePart.cols - 1))) * 3;
const sleeveMesh = joined.find((mesh) => mesh.id === "sleeveL");
const sleevePos = [sleeveMesh.pos[sleeveIndex], sleeveMesh.pos[sleeveIndex + 1], sleeveMesh.pos[sleeveIndex + 2]];
check(Math.hypot(hemPos[0] - sleevePos[0], hemPos[1] - sleevePos[1], hemPos[2] - sleevePos[2]) < 0.6, "snap points joins handles from two panels");
const side = "body:sideL";
const under = "sleeveR:under";
const sleeveR = fitParts.find((part) => part.id === "sleeveR");
const restGirth = rowGirth(sleeveR.rest, sleeveR.cols, 2);
const restSleeve = columnLength(sleeveR.rest, sleeveR.cols, sleeveR.rows, Math.round((sleeveR.cols - 1) * 0.5));
snapSeams(fit, fitParts, shell.surface, side, under);
const linked = fit.links.some((link) => link.type === "seam" && link.a === side && link.b === under);
check(linked, "snap seams records a join between two panels");
const snappedSleeve = applyFit(fitParts, fit.handles, shell.surface).find((mesh) => mesh.id === "sleeveR");
const snappedGirth = rowGirth(snappedSleeve.pos, sleeveR.cols, 2);
const snappedLength = columnLength(snappedSleeve.pos, sleeveR.cols, sleeveR.rows, Math.round((sleeveR.cols - 1) * 0.5));
check(snappedGirth > restGirth * 0.65 && snappedGirth < restGirth * 1.45, `snap seams keeps the sleeve a tube (${snappedGirth.toFixed(1)} vs ${restGirth.toFixed(1)} cm)`);
check(snappedLength > restSleeve * 0.65 && snappedLength < restSleeve * 1.45, `snap seams keeps the sleeve length (${snappedLength.toFixed(1)} vs ${restSleeve.toFixed(1)} cm)`);
fit.handles.filter((handle) => handle.part === "body" && handle.gv < 0.01).forEach((handle) => { handle.offset[1] -= 35; });
const targets = restTargets(fitParts, shell.surface);
let moved = 1;
for (let step = 0; step < 24 && moved > 0.15; step++) moved = relaxStep(fit, fitParts, shell.surface, targets);
const seated = applyFit(fitParts, fit.handles, shell.surface).find((mesh) => mesh.id === "body");
const length = columnLength(seated.pos, 49, 36, 12);
check(length < targets.body.length * 1.2, `relax restores body length (${length.toFixed(1)} cm)`);
check(fit.handles.every((handle) => !handle.lifted), "relax seats lifted handles");
bakeFit(fit);
const saved = JSON.parse(JSON.stringify(fit));
check(saved.bake.handles.length === fit.handles.length && saved.bake.links.some((link) => link.type === "seam"), "bake keeps the handles and the seam snap for this size");
const mover = createFit(fitParts);
translateModel(mover, [3, 8, -4], "y");
const shifted = applyFit(fitParts, mover.handles, shell.surface, mover.translation).find((mesh) => mesh.id === "body");
check(mover.translation[0] === 0 && mover.translation[1] === 8 && mover.translation[2] === 0, "an axis constraint moves the garment on that axis only");
check(Math.abs(shifted.pos[1] - fitParts[0].rest[1] - 8) < 0.8, "translating the garment moves the cloth");
mover.handles[0].offset = [4, 2, 1];
mover.handles[0].lifted = true;
mover.links.push({ type: "point", a: "a", b: "b" });
mover.bake = { handles: [] };
resetFit(mover);
check(mover.bake === null && mover.links.length === 0 && mover.translation.every((value) => value === 0), "reset clears the baked fit");
check(mover.handles.every((handle) => !handle.lifted && handle.offset.every((value) => value === 0)), "reset restores the original handles");
const sunk = createFit(fitParts);
sunk.handles.forEach((handle) => {
  if (handle.part !== "body") return;
  const rest = restPoint(fitParts[0], handle);
  handle.offset = [-rest[0] * 0.85, 0, -rest[2] * 0.85];
});
const clearedBody = applyFit(fitParts, sunk.handles, shell.surface).find((mesh) => mesh.id === "body");
let buried = 0;
for (let i = 0; i < clearedBody.pos.length; i += 9) {
  const y = clearedBody.pos[i + 1];
  if (y < 18 || y > 52) continue;
  if (Math.hypot(clearedBody.pos[i], clearedBody.pos[i + 2]) < 12) buried += 1;
}
check(buried === 0, `clearance keeps the body panel off the figure (${buried} buried)`);
let relaxPasses = 0;
let relaxMoved = 1;
for (; relaxPasses < 14 && relaxMoved > 0.15; relaxPasses += 1) relaxMoved = relaxStep(sunk, fitParts, shell.surface);
check(relaxPasses < 14, `relax finishes without repeating (${relaxPasses} passes, last ${relaxMoved.toFixed(2)})`);
check(relaxStep(sunk, fitParts, shell.surface) < 0.2, "a finished relax does not ease the same way again");
const grid = surfaceNodes(fitParts, 6);
const bodyRow = grid.filter((node) => node.part === "body" && node.j === 0);
const steps = bodyRow.slice(1).map((node, index) => node.gu - bodyRow[index].gu);
check(bodyRow.length >= 4 && steps.every((step) => Math.abs(step - steps[0]) < 0.001), "surface nodes are evenly spaced across the panel");
const recorded = createFit(fitParts);
const report = commitSurface(recorded, fitParts, shell.surface, 5);
check(recorded.surface.nodes.length > 12 && recorded.surface.density === 5, "a finished relax records the surface grid");
check(report.nodes.every((node) => node.point.length === 3), "surface nodes sit on the garment");
check(resetFit(recorded).surface === null, "reset clears the surface grid");

const graded = defaultDocument({ sizes: ["M", "L"], activeSize: "M" });
graded.library = [
  { id: "rib", kind: "stitches", cols: 2, rows: 2, cells: { "0,0": "k", "0,1": "p", "1,0": "p", "1,1": "k" } },
  { id: "band", kind: "colours", cols: 1, rows: 1, cells: { "0,0": 1 } },
  { id: "cross", kind: "cables", cols: 4, rows: 2, cells: { "0,0": "C4F", "0,1": "cont", "0,2": "cont", "0,3": "cont" } },
];
graded.charts["M::front"] = {
  stitches: { "3,3": "yo" },
  colours: {},
  motifs: {
    stitches: [{ id: "a", motifId: "rib", axis: "x", originCol: 0, originRow: 8, scaleX: 1, scaleY: 1, at: 1 }],
    colours: [{ id: "b", motifId: "band", axis: "y", originCol: 6, originRow: 0, scaleX: 1, scaleY: 1, at: 2 }],
    cables: [{ id: "c", motifId: "cross", axis: "both", originCol: 0, originRow: 0, scaleX: 1, scaleY: 1, at: 3 }],
  },
};
check(copyRepeatsToSize(graded, "M", "L") === 3, "adding a size copies stitch, colour, and cable repeats");
const gradedSolved = solveProject({ ...graded, activeSize: "L" });
check(symbolAt(graded, gradedSolved.panels.front, "L", 9, 1) === "k", "copied left-to-right stitch repeat");
check(colourAt(graded, "L", "front", 4, 6) === 1, "copied top-to-bottom colour repeat");
check(symbolAt(graded, gradedSolved.panels.front, "L", 0, 0) === "C4F", "copied all-over cable repeat");
check(symbolAt(graded, gradedSolved.panels.front, "L", 3, 3) !== "yo", "hand-painted cells stay on the source size");
graded.charts["L::front"].motifs.stitches[0].originCol = 9;
copyRepeatsToSize(graded, "M", "L");
check(graded.charts["L::front"].motifs.stitches[0].originCol === 9, "existing placements on the new size are kept");

if (failures.length) {
  console.error(`SELF-CHECK FAILED (${failures.length})`);
  failures.forEach((f) => console.error(" - " + f));
  process.exit(1);
}
console.log(`SELF-CHECK OK · ${constructions.length} constructions × ${sizes.length} sizes × closures × directions`);
