const fs = require("node:fs");
const { decodeWords } = require("../server/static/isl.js");
const { signWindows } = require("../server/static/sequence.js");
const model = decodeWords(require("../server/static/words.json"));
const set = JSON.parse(fs.readFileSync(0, "utf8"));
let count = 0,
  top = 0,
  any = 0,
  exact = 0,
  hit = 0,
  segments = 0,
  example;
for (const { labels, frames, ends } of set) {
  const path = signWindows(frames, model);
  segments += path.length;
  if (path.length === labels.length) count++;
  const correct =
    path.length === 3 &&
    path.every((span, i) => span.candidates[0] === labels[i]);
  if (correct) {
    exact++;
    example ??= { frames, labels };
  }
  for (let i = 0; i < labels.length; i++) {
    const start = ends[i - 1] || 0;
    const match = path.find(
      (s) =>
        (Math.min(s.end, ends[i]) - Math.max(s.start, start)) /
          (Math.max(s.end, ends[i]) - Math.min(s.start, start)) >
        0.5,
    );
    if (!match) continue;
    hit++;
    if (match.candidates[0] === labels[i]) top++;
    if (match.candidates.includes(labels[i])) any++;
  }
}
console.log({
  sessions: set.length,
  count,
  segments,
  expected: 3 * set.length,
  hit,
  top,
  any,
  exact,
});
if (process.argv[2] && example)
  fs.writeFileSync(process.argv[2], JSON.stringify(example), { mode: 0o600 });
