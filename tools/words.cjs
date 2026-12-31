const assert = require("node:assert/strict");
const fs = require("node:fs");
const {chromium} = require("playwright");
const {wordFeatures,rankWords,decodeWords,wordHindi} = require("../server/static/isl.js");
const {signSegments} = require("../server/static/translate.js");
const segment=signSegments();
for(const base of [0,2000]){
  for(let t=0;t<600;t+=50)assert.equal(segment([{}],base+t),undefined);
  assert.equal(segment([],base+700),undefined);
  assert.equal(segment([],base+1200).frames.length,12);
  assert.equal(segment([],base+1350),undefined);
}
segment([{}],4000);
assert.equal(segment([],4600),undefined);
const model = decodeWords(require("../server/static/words.json"));
assert.equal(model.labels.length,262);
assert(model.labels.every(w=>wordHindi[w]));
assert.equal(new Set(model.labels).size,262);
assert.equal(new Set(Object.values(model.topics)).size,15);
assert.equal(wordFeatures([[],[]]),null);
assert.deepEqual(rankWords([], model),[]);
const fixtures = process.env.WORD_EXAMPLES ? JSON.parse(fs.readFileSync(process.env.WORD_EXAMPLES)) : [];
for (const [frames,top,expected] of fixtures) {
  const choices = rankWords(frames,model);
  assert.deepEqual(choices.slice(0,3).map(x=>x.label),top);
  assert.ok(Math.abs(choices[0].score-expected)<.0001);
}
console.log(fixtures.length,"held-out prediction cross-checks");
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME||"/usr/bin/chromium",
    args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    const url = process.env.BASE || "http://localhost:3000/";
    const click = name=>page.getByRole("button",{name,exact:true}).click();
    await page.goto(url+"#isl");
    await page.getByText("Supported signs · 262").waitFor();
    const topic=page.getByLabel("ISL topic");
    await topic.selectOption("Seasons");
    await page.locator(".wordBank summary").click();
    await page.locator(".wordBank p").filter({hasText:"Monsoon"}).waitFor();
    await page.locator(".wordBank summary").click();
    await topic.selectOption("");
    await page.evaluate(async clip=>{
      const {GestureRecognizer}=await import("/vendor/dist/vision_bundle.mjs");
      let first;
      GestureRecognizer.createFromOptions=async()=>({
        recognizeForVideo:(_,now)=>{
          if (window.testFrames) return window.testFrames();
          first??=now;
          const i=Math.min(clip.length-1,Math.floor((now-first)*clip.length/2500));
          return {landmarks:clip[i]||[]};
        }, close(){}
      });
    }, fixtures[0]?.[0]||[]);
    const out=page.getByLabel("Signed message");
    await out.fill("Draft");
    await click("Start camera");
    await click("Read one sign");
    if (fixtures.length) {
      await page.locator(".wordChoices button").first().waitFor();
      assert.equal(await out.inputValue(),"Draft");
      await page.getByLabel("Sign output language").selectOption("hi");
      const label = await page.locator(".wordChoices button").first().innerText();
      assert.match(label,/^Add [ऀ-ॿ]/);
      await click(label);
      assert.equal(await out.inputValue(),"Draft "+label.slice(4));
    } else {
      await page.getByText(/No clear match/).waitFor();
      assert.equal(await out.inputValue(),"Draft");
    }
    await page.evaluate(()=>{
      let n=0;
      const one=Array.from({length:21},(_,i)=>({x:i/35,y:i/50,z:0}));
      const fake=[one];
      window.testFrames=()=>({landmarks:n++%30<14?fake:[]});
    });
    await click("Start sign sequence");
    await page.getByText(/2 of 10 captured/).waitFor({timeout:10000});
    await click("Finish and review");
    await page.getByLabel("Sign 1",{exact:true}).fill("Hello");
    await page.getByLabel("Sign 2",{exact:true}).fill("friend");
    await click("Add reviewed signs");
    assert.ok((await out.inputValue()).endsWith("Hello friend"));
    const before=await out.inputValue();
    await click("Switch to fingerspelling");
    assert.equal(await out.inputValue(),before);
    assert.equal(await page.locator("#body video").evaluate(v=>v.srcObject),null);
    await page.keyboard.press("Escape");
    await page.route("https://raw.githubusercontent.com/ISLRTC/**",r=>{
      const en=r.request().url().endsWith("all_english.json");
      const json=process.env.ISL_INDEX
        ? JSON.parse(fs.readFileSync(process.env.ISL_INDEX+"/"+(en?"english":"hindi")+".json"))
        : [{title:en?"good morning":"नमस्कार",url:"L37McuHckSI"}];
      return r.fulfill({json});
    });
    await page.goto(url+"?player=1#dictionary");
    await page.getByLabel("Words to sign").fill("good morning नमस्कार");
    await page.getByText(/Full ISLRTC index loaded/).waitFor();
    await page.getByText(/2 of 2 matched/).waitFor();
    const count = await page.evaluate(()=>signIndex.size);
    if (process.env.ISL_INDEX) assert(count>10000);
    console.log("Dictionary term count",count);
    assert.deepEqual(errors,[]);
    console.log("Topic selection, word capture, draft review, camera release and bilingual lookup passed.");
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
