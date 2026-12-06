import {
  CONSTRUCTIONS,
  SIZE_CODES,
  defaultDocument,
  solveProject,
  solveAll,
} from "../assets/js/engine.js";
import { compileProject, analyzeFloats, colourAt, findRepeat, speakRow, symbolAt } from "../assets/js/compiler.js";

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

if (failures.length) {
  console.error(`SELF-CHECK FAILED (${failures.length})`);
  failures.forEach((f) => console.error(" - " + f));
  process.exit(1);
}
console.log(`SELF-CHECK OK · ${constructions.length} constructions × ${sizes.length} sizes × closures × directions`);
