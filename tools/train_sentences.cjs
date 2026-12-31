// Run with Node 20+ and Python 3 with NumPy. No network or camera access.
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const {
  sentenceFeatures,
  sentenceMatches,
} = require("../server/static/conversation.js");
const phrases = require("./isl_phrases.json");
const [folder, output, fixture] = process.argv.slice(2);
if (!folder || !output)
  throw Error(
    "Expected tracks directory, model destination and optional private fixture file",
  );
const read = spawnSync(
  "python",
  [
    "-c",
    `
import sys,json,numpy as np
from pathlib import Path
rows=[]
for path in sorted(Path(sys.argv[1]).glob("*.npz")):
    with np.load(path,allow_pickle=False) as f:
        frames=[dict(body=b.tolist(),hands=h.tolist()) for b,h in zip(f["body"],f["hands"])]
        rows.append(dict(label=str(f["label"]),fold=int(f["folder"]),frames=frames))
print(json.dumps(rows,allow_nan=False))
`,
    folder,
  ],
  { maxBuffer: 32 * 1024 * 1024, encoding: "utf8" },
);
if (read.status !== 0) throw Error(read.stderr);
const rows = JSON.parse(read.stdout);
const labels = Object.values(phrases),
  keys = Object.keys(phrases);
for (const row of rows) {
  row.id = keys.indexOf(row.label);
  if (row.id < 0 || row.fold < 1 || row.fold > 7)
    throw Error("Unexpected label or folder");
  row.curve = sentenceFeatures(row.frames);
}
const usable = rows.filter((r) => r.curve);
const stats = labels.map(([, en], i) => [
  en,
  usable.filter((r) => r.id === i).length,
]);
console.log(
  "Clips",
  rows.length,
  "usable",
  usable.length,
  "underrepresented",
  stats.filter(([, n]) => n > 0 && n < 4),
);
let example;
const predictions = usable.map((row) => {
  const rest = usable
    .filter((r) => r.fold !== row.fold)
    .map((r) => [r.id, r.curve]);
  const best = sentenceMatches(row.curve, rest);
  if (best[0].id === row.id && best[0].score / best[1].score < 0.78 && !example)
    example = { frames: row.frames, id: row.id, fold: row.fold };
  return { id: row.id, best };
});
for (const filtered of [false, true]) {
  let shown = 0,
    first = 0,
    top3 = 0;
  for (const { id, best } of predictions) {
    const options = best
      .filter(
        (p) =>
          p.score <= 0.7 && (!filtered || labels[id][0] === labels[p.id][0]),
      )
      .slice(0, 3);
    if (options.length) shown++;
    if (options[0]?.id === id) first++;
    if (options.some((p) => p.id === id)) top3++;
  }
  console.log({ filtered, shown, first, top3 });
}
if (stats.some(([, n]) => n < 3)) throw Error("Incomplete reference set");
const bank = usable.map(({ id, curve }) => [
  id,
  Buffer.from(curve.buffer).toString("base64"),
]);
const credit =
  "ISL-CSLTR · Elakkiya R · doi:10.17632/kcmpdxky7p.1 · drblack00 Kaggle v1 · MY-EAR normalized motion and bilingual labels · https://creativecommons.org/licenses/by-sa/4.0/";
fs.writeFileSync(output, JSON.stringify({ credit, labels, bank }) + "\n");
if (fixture)
  fs.writeFileSync(fixture, JSON.stringify(example), { mode: 0o600 });
