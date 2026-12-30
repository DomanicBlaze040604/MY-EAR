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

const {segmentMotions,taughtSequence} = require("../server/static/motion.js");
const segment = segmentMotions();
trace(1,14).forEach((frame,i) => assert.equal(segment(frame,i*80),null));
assert.equal(segment([],1280), null);
assert.equal(closestSign(segment([],1600),signs), "right");
assert.equal(segment([],2160),null);
trace(-1,12).forEach((frame,i) => segment(frame,2400+i*80));
assert.equal(closestSign(segment([],4000),signs), "left");
trace(1,46).forEach((frame,i) => assert.equal(segment(frame,5000+i*80),i===45?"long":null));
assert.equal(segment([],10000),null);
const bank = [...signs, {label:"right now",clip:[]},{label:"पानी",clip:[]}];
const plan = taughtSequence("Right now, पानी! missing LEFT.",bank);
assert.deepEqual(plan.clips.map(x=>x.label), ["right now","पानी","left"]);
assert.deepEqual(plan.missing, ["missing"]);
