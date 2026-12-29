const assert = require("node:assert/strict");
const { closestSign } = require("../server/static/motion.js");
function trace(direction, frames, offset = 0) {
  return Array.from({ length: frames }, (_, i) => [
    Array.from({ length: 21 }, (_, j) => ({
      x: 0.4 + offset + (i / frames) * 0.3 * direction,
      y: 0.4 + j * 0.01,
    })),
  ]);
}
const signs = [
  { label: "right", clip: trace(1, 20) },
  { label: "left", clip: trace(-1, 18) },
];
assert.equal(closestSign(trace(1, 14, 0.1), signs), "right");
assert.equal(closestSign(trace(-1, 12), signs), "left");
assert.equal(closestSign(trace(0, 14), signs), null);
assert.equal(
  closestSign(trace(1, 15), [...signs, { label: "other", clip: trace(1, 20) }]),
  null,
);
assert.equal(closestSign([], signs), null);
console.log("Motion matching tests passed");
