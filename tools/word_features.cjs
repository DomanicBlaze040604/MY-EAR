// Convert numeric MediaPipe frames to browser features, without loading any video.
const {wordFeatures} = require("../server/static/isl.js");
const raw = require('node:fs').readFileSync(0);
const data = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength/4);
const out=[];
for (let n=0;n<data.length;) {
  const clip=[];
  for(let i=0;i<64;i++) {
    const frame=[];
    for(let h=0;h<2;h++) {
      const hand=[];
      for(let j=0;j<21;j++,n+=3)
        if (data[n+2]) hand.push({x:data[n],y:data[n+1]});
      if (hand.length===21) frame.push(hand);
    }
    clip.push(frame);
  }
  out.push(wordFeatures(clip));
}
process.stdout.write(JSON.stringify(out));
