/**
 * Classic repeat tiles for the three design editors.
 * Rows are stored bottom-up, the same order the chart compiler samples.
 * Cable rows use tokens: k/p, A/B 4-st cables, C/D 6-st, E/F 2-st,
 * G/H 3-st twists, I/J 8-st cables. Colour rows use x for the contrast yarn.
 */

const TOKEN = {
  k: ["k", 1],
  p: ["p", 1],
  A: ["C4F", 4],
  B: ["C4B", 4],
  C: ["C6F", 6],
  D: ["C6B", 6],
  E: ["C2F", 2],
  F: ["C2B", 2],
  G: ["T3F", 3],
  H: ["T3B", 3],
  I: ["C8F", 8],
  J: ["C8B", 8],
};

function motif(kind, id, name, group, rows) {
  const cells = {};
  let cols = 0;
  rows.forEach((row, r) => {
    let c = 0;
    for (const ch of row) {
      if (kind === "cables") {
        const spec = TOKEN[ch];
        if (!spec) throw new Error(`${id} has unknown cable token ${ch}`);
        const [code, span] = spec;
        cells[`${r},${c}`] = code;
        for (let i = 1; i < span; i++) cells[`${r},${c + i}`] = "cont";
        c += span;
      } else if (kind === "colours") {
        cells[`${r},${c}`] = ch === "x" ? 1 : 0;
        c += 1;
      } else {
        cells[`${r},${c}`] = ch === "p" ? "p" : "k";
        c += 1;
      }
    }
    if (r === 0) cols = c;
    else if (c !== cols) throw new Error(`${id} row ${r} is ${c} sts wide, expected ${cols}`);
  });
  return { id: `classic-${id}`, name, group, kind, classic: true, cols, rows: rows.length, cells };
}

const gansey = (id, name, rows) => motif("stitches", id, name, "Gansey", rows);
const aran = (id, name, rows) => motif("cables", id, name, "Aran", rows);
const nordic = (id, name, rows) => motif("colours", id, name, "Norwegian", rows);

export const CLASSIC_MOTIFS = [
  gansey("seed", "Seed stitch", ["p.", ".p"]),
  gansey("double-moss", "Double moss", ["..pp", "..pp", "pp..", "pp.."]),
  gansey("marriage-lines", "Marriage lines", ["p....p....", "p....p...."]),
  gansey("ladder", "Ladder stitch", ["p...", "p...", "p...", "p..."]),
  gansey("diamond", "Diamond", [
    "....p....",
    "...p.p...",
    "..p...p..",
    ".p.....p.",
    "p.......p",
    ".p.....p.",
    "..p...p..",
    "...p.p...",
    "....p....",
  ]),
  gansey("flag", "Flag", [
    "..........",
    ".pppppppp.",
    ".p......p.",
    ".p......p.",
    ".p......p.",
    ".pppppppp.",
    "..........",
    "..........",
  ]),
  gansey("chevron", "Chevron", [
    "p......p",
    ".p....p.",
    "..p..p..",
    "...pp...",
    "..p..p..",
    ".p....p.",
    "p......p",
    ".p....p.",
  ]),
  gansey("tree", "Tree", [
    ".........",
    "....p....",
    "...ppp...",
    "..ppppp..",
    "...ppp...",
    "....p....",
    "....p....",
    "....p....",
    ".p..p..p.",
    "..p.p.p..",
    "...ppp...",
    "....p....",
  ]),
  gansey("basket", "Basket weave", [
    "pppp....",
    "pppp....",
    "pppp....",
    "pppp....",
    "....pppp",
    "....pppp",
    "....pppp",
    "....pppp",
  ]),
  gansey("ridge", "Ridge and furrow", ["....", "....", "....", "pppp", "pppp", "...."]),
  gansey("anchor", "Anchor", [
    "....p....",
    "....p....",
    ".ppppppp.",
    "..p.p.p..",
    "...ppp...",
    "....p....",
    "....p....",
    "...ppp...",
    "..ppppp..",
    "...ppp...",
    "....p....",
  ]),
  gansey("humber-star", "Humber star", [
    ".....p.....",
    "....ppp....",
    "...p.p.p...",
    "..p..p..p..",
    ".p...p...p.",
    "ppppppppppp",
    ".p...p...p.",
    "..p..p..p..",
    "...p.p.p...",
    "....ppp....",
    ".....p.....",
  ]),
  gansey("betty-martin", "Betty Martin", [
    "p.....",
    ".p....",
    "..p...",
    "...p..",
    "....p.",
    ".....p",
  ]),
  gansey("zigzag", "Zigzag", ["p..p..", ".p.p..", "..p...", ".p.p..", "p..p..", ".p.p.."]),

  aran("rope", "Rope cable", ["A", "kkkk", "kkkk", "kkkk"]),
  aran("double-rope", "Double rope", ["AA", "kkkkkkkk", "kkkkkkkk", "kkkkkkkk", "kkkkkkkk", "kkkkkkkk"]),
  aran("honeycomb", "Honeycomb", [
    "AB",
    "kkkkkkkk",
    "kkkkkkkk",
    "kkkkkkkk",
    "BA",
    "kkkkkkkk",
    "kkkkkkkk",
    "kkkkkkkk",
  ]),
  aran("horseshoe", "Horseshoe", ["BA", "kkkkkkkk", "kkkkkkkk", "pppppppp", "kkkkkkkk", "kkkkkkkk"]),
  aran("plait", "Plait", ["Akk", "kkkkkk", "kkkkkk", "kkB", "kkkkkk", "kkkkkk"]),
  aran("wishbone", "Wishbone", [
    "EppppF",
    "kkkkkkkk",
    "kkkkkkkk",
    "kkkkkkkk",
    "FppppE",
    "kkkkkkkk",
    "kkkkkkkk",
    "kkkkkkkk",
  ]),
  aran("oxo", "OXO cable", [
    "kABk",
    "kkkkkkkkkk",
    "kkkkkkkkkk",
    "kkkAkkk",
    "kkkkkkkkkk",
    "kkkkkkkkkk",
    "kBAk",
    "kkkkkkkkkk",
  ]),
  aran("medallion", "Medallion", ["ppIpp", "kkkkkkkkkkkk", "kkkkkkkkkkkk", "kkkkkkkkkkkk", "kkkkkkkkkkkk", "pppppppppppp"]),
  aran("twists", "Twist columns", ["EkEkEk", "kkkkkkkkk", "kkkkkkkkk", "FkFkFk", "kkkkkkkkk", "kkkkkkkkk"]),
  aran("lobster", "Lobster claw", ["GppH", "kkkkkkkk", "kkkkkkkk", "HppG", "kkkkkkkk", "kkkkkkkk"]),

  nordic("lice", "Lice", [
    "...x....",
    "........",
    "......x.",
    "........",
    ".x......",
    "........",
    "....x...",
    "........",
  ]),
  nordic("selbu-star", "Selbu star", [
    "......x......",
    ".....xxx.....",
    "..x..xxx..x..",
    ".xxx.xxx.xxx.",
    "xxxxxx.xxxxxx",
    ".xxx.xxx.xxx.",
    "..x..xxx..x..",
    ".....xxx.....",
    "......x......",
  ]),
  nordic("fana-heart", "Fana heart", [
    ".........",
    "....x....",
    "...xxx...",
    "..xxxxx..",
    ".xxxxxxx.",
    ".xxxxxxx.",
    "..xx.xx..",
    ".........",
  ]),
  nordic("snowflake", "Snowflake", [
    ".....x.....",
    "....xxx....",
    ".x.xxxxx.x.",
    "..xxxxxxx..",
    "xxxxxxxxxxx",
    "..xxxxxxx..",
    ".x.xxxxx.x.",
    "....xxx....",
    ".....x.....",
  ]),
  nordic("diamond-diaper", "Diamond diaper", [
    "...x...",
    "..x.x..",
    ".x...x.",
    "x.....x",
    ".x...x.",
    "..x.x..",
    "...x...",
  ]),
  nordic("zigzag-border", "Zigzag border", ["x.....", ".x....", "..x...", "...x..", "....x.", ".....x"]),
  nordic("cross-border", "Cross border", [
    "..x..x..",
    "..x..x..",
    "xxxxxxxx",
    "..x..x..",
    "..x..x..",
    "........",
  ]),
  nordic("marius-check", "Marius check", ["xx..", "xx..", "..xx", "..xx"]),
  nordic("wave", "Wave border", [
    "x.......",
    "xx.....x",
    ".xx...xx",
    "..xx.xx.",
    "...xxx..",
    "........",
  ]),
  nordic("tree-border", "Tree border", [
    "....x....",
    "...xxx...",
    "..xxxxx..",
    ".xxxxxxx.",
    "....x....",
    "...xxx...",
    "..xxxxx..",
    "xxxxxxxxx",
  ]),
  nordic("reindeer", "Reindeer", [
    "...............",
    ".....x.........",
    "...xx.xx.......",
    "..xx...xx......",
    "...x...x.......",
    "....xxx........",
    "...xxxxx.......",
    "..xxxxxxx.x....",
    "...xxx..xxx....",
    "....x....x.....",
    "...............",
  ]),
  nordic("rose", "Marius rose", [
    "....x....",
    ".x.xxx.x.",
    "..xxxxx..",
    "xxx.x.xxx",
    "..xxxxx..",
    ".x.xxx.x.",
    "....x....",
    ".........",
  ]),
];

export function ensureClassicLibrary(doc) {
  if (!Array.isArray(doc.library)) doc.library = [];
  const have = new Set(doc.library.map((item) => item.id));
  CLASSIC_MOTIFS.forEach((motifItem) => {
    if (!have.has(motifItem.id)) doc.library.push(structuredClone(motifItem));
  });
  return doc.library;
}
