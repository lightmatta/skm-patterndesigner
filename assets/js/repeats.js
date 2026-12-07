/**
 * Copy placed repeats from one graded size onto another.
 * Hand-painted cells stay on the size where they were drawn.
 */

const KINDS = ["stitches", "colours", "cables"];

export function copyRepeatsToSize(doc, fromCode, toCode) {
  if (!doc || !fromCode || !toCode || fromCode === toCode) return 0;
  const charts = doc.charts || {};
  const prefix = `${fromCode}::`;
  let copied = 0;
  Object.keys(charts).forEach((key) => {
    if (!key.startsWith(prefix)) return;
    const chart = charts[key];
    if (!chart || Array.isArray(chart)) return;
    const panel = key.slice(prefix.length);
    const destKey = `${toCode}::${panel}`;
    const existing = charts[destKey];
    const dest = existing && !Array.isArray(existing) ? existing : { stitches: {}, colours: {} };
    if (!dest.stitches || Array.isArray(dest.stitches)) dest.stitches = {};
    if (!dest.colours || Array.isArray(dest.colours)) dest.colours = {};
    KINDS.forEach((kind) => {
      const placed = chart.motifs?.[kind];
      if (!placed?.length) return;
      dest.motifs = dest.motifs || {};
      if (!dest.motifs[kind]?.length) {
        dest.motifs[kind] = structuredClone(placed);
        copied += placed.length;
      }
    });
    if (chart.repeats && !dest.repeats) dest.repeats = structuredClone(chart.repeats);
    charts[destKey] = dest;
  });
  doc.charts = charts;
  return copied;
}
