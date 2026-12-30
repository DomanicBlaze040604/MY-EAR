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

const {checkedSigns, sealSigns, openSigns} = require("../server/static/motion.js");
if (!globalThis.crypto) globalThis.crypto = require("node:crypto").webcrypto;
(async () => {
  const phrase = "test signs 12345";
  const bundle = [...signs,{label:"पानी",clip:trace(-1,15)}];
  const encrypted = await sealSigns(bundle,phrase);
  const bytes = Buffer.from(await encrypted.arrayBuffer());
  assert(!bytes.includes("right"));
  const decoded = await openSigns(encrypted,phrase);
  assert.deepEqual(decoded,bundle);
  assert.equal(closestSign(trace(1,15),decoded),"right");
  await assert.rejects(openSigns(encrypted, "another phrase"));
  bytes[bytes.length-1] ^= 1;
  await assert.rejects(openSigns(new Blob([bytes]),phrase));
  await assert.rejects(openSigns({size:4000000},phrase));
  await assert.rejects(sealSigns(bundle,"short"));
  assert.throws(() => checkedSigns(Array(21).fill(signs[0])));
  assert.throws(() => checkedSigns([{label:"",clip:trace(1,20)}]));
  assert.throws(() => checkedSigns([{label:"test",clip:trace(1,5)}]));
  assert.throws(() => checkedSigns([{label:"test",clip:trace(Infinity,20)}]));
  console.log("Encrypted sign file checks passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
