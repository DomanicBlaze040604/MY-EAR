const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { fingerLetter, autoSpeller } = require("../server/static/translate.js");
const spell = autoSpeller();
assert.equal(spell(true, "A", 0), "A");
assert.equal(spell(true, null, 700), "");
assert.equal(spell(true, "A", 1500), "");
assert.equal(spell(true, "B", 2200), "B");
assert.equal(spell(false, null, 2300), "");
assert.equal(spell(false, null, 3000), "");
assert.equal(spell(true, "B", 3800), "B");
assert.equal(spell(false, null, 3900), "");
assert.equal(spell(false, null, 6100), "");
assert.equal(spell(true, null, 6300), "");
assert.equal(spell(true, "C", 7000), " C");
const bank = require("../server/static/fingers.json");
const source = process.env.SIGN_EXAMPLES;
const samples = source
  ? JSON.parse(require("node:fs").readFileSync(source))
  : [];
function hands(points) {
  return points.map((hand) =>
    hand.map(([x, y]) => ({ x: 0.4 + x * 0.1, y: 0.4 + y * 0.1 })),
  );
}
for (const [expected, points] of samples)
  assert.equal(fingerLetter(hands(points), bank), expected);
assert.equal(fingerLetter([], bank), null);
assert.equal(fingerLetter([Array(21).fill({ x: 0, y: 0 })], bank), null);
if (samples.length)
  console.log(samples.length, "held-out examples matched JS predictions");
const [letter, points] = samples[0] || [
  bank["1"][0][0],
  [
    Array.from({ length: 21 }, (_, i) =>
      bank["1"][0][1].slice(2 * i, 2 * i + 2),
    ),
  ],
];
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 800 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const url = process.env.BASE || "http://localhost:3000/";
    await p.route("https://www.youtube-nocookie.com/**", (r) => r.abort());
    await p.goto(url + "#translate");
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    const close = async () => {
      await p.keyboard.press("Escape");
      await p.locator("dialog").waitFor({ state: "hidden" });
    };
    await p.evaluate(() => {
      window.SpeechRecognition = class {
        start() {
          this.onresult({
            results: [[{ transcript: "water unknown please" }]],
          });
          this.onend();
        }
        abort() {}
      };
      Object.defineProperty(window, "speechSynthesis", {
        value: {
          speak: (u) => {
            window.spoken = [u.text, u.lang];
          },
          cancel() {},
        },
      });
      window.SpeechSynthesisUtterance = class {
        constructor(text) {
          this.text = text;
        }
      };
    });
    await click("Speech or text to ISL");
    await click("Dictate");
    await p.getByText("unknown · no match").waitFor();
    await click("Play matching signs");
    const src = new URL(await p.locator("#body iframe").getAttribute("src"));
    assert.ok(src.pathname.endsWith("SlORjr0kUM4"));
    const frame = p.locator("#body iframe");
    assert.equal(src.host, "www.youtube-nocookie.com");
    assert.doesNotMatch(await frame.getAttribute("sandbox"), /allow-popups|allow-top-navigation/);
    await click("Next sign");
    assert.ok((await frame.getAttribute("src")).includes("vMbLDoCayk8"));
    await click("Previous sign");
    await click("Replay");
    assert.ok((await frame.getAttribute("src")).includes("SlORjr0kUM4"));
    assert.equal(await p.locator('a[href*="youtube.com"]').count(), 0);
    assert.equal(p.context().pages().length, 1);
    await click("Close video");
    assert.equal(await frame.count(), 0);
    await close();
    await p.click("#translate");
    await click("Text to voice");
    await p.getByLabel("Words to sign").fill("नमस्ते");
    await click("Speak text");
    assert.deepEqual(await p.evaluate(() => window.spoken), [
      "नमस्ते",
      "hi-IN",
    ]);
    await close();
    await p.click("#islLessons");
    await click("Watch Everyday conversation");
    assert.match(await frame.getAttribute("src"), /vMbLDoCayk8/);
    await click("Next sign");
    assert.match(await frame.getAttribute("src"), /wK8amEJAK1Y/);
    await click("Try this quiz");
    for (let i = 0; i < 5; i++) {
      const id = new URL(await frame.getAttribute("src")).pathname.split("/").pop();
      const answer = await p.evaluate(id => coreSigns.find(s => s[2] === id).slice(0,2).join(" · "), id);
      await click(answer);
      await click(i === 4 ? "See results" : "Next question");
    }
    await p.getByText("5 of 5 correct this round").waitFor();
    await click("All lessons");
    await close();
    await p.click("#islLessons");
    await p.getByText(/5 of 20 signs identified/).waitFor();
    assert.equal(p.context().pages().length, 1);
    await close();
    await p.click("#spell");
    await p.evaluate(async (landmarks) => {
      const { GestureRecognizer } = await import(
        "/vendor/dist/vision_bundle.mjs"
      );
      GestureRecognizer.createFromOptions = async () => ({
        recognizeForVideo: () => ({ landmarks }),
        close() {},
      });
    }, hands(points));
    await click("Start camera");
    await click("Add " + letter);
    await click("Stop camera");
    await click("Speak message");
    assert.deepEqual(await p.evaluate(() => window.spoken), [letter, "en-IN"]);
    await click("Backspace");
    assert.equal(await p.getByLabel("Signed message").inputValue(), "");
    await p.getByLabel("Hands-free spelling").check();
    await click("Start camera");
    await p.waitForFunction(expected =>
      document.querySelector('[aria-label="Signed message"]').value === expected, letter);
    await p.waitForTimeout(1100);
    await click("Stop camera");
    assert.equal(await p.getByLabel("Signed message").inputValue(),letter);
    assert.deepEqual(await p.evaluate(()=>window.spoken), [letter, "en-IN"]);
    await close();
    await p.click("#personal");
    await p.evaluate(async (landmarks) => {
      const { GestureRecognizer } = await import("/vendor/dist/vision_bundle.mjs");
      GestureRecognizer.createFromOptions = async () => ({
        recognizeForVideo: () => ({
          landmarks: window.remaining === undefined || window.remaining-- > 0 ? landmarks : []
        }),
        close() {},
      });
    }, hands(points));
    await click("Start camera");
    await p.getByLabel("Phrase to speak").fill("water");
    await click("Record example");
    await p.getByText("Replay · water").waitFor();
    await p.evaluate(() => { window.remaining = 14; });
    await click("Start continuous matching");
    await p.getByText(/Added water/).waitFor();
    await click("Stop continuous matching");
    assert.equal(await p.getByLabel("Review the match").inputValue(), "water");
    await p.getByLabel("Review the match").fill("water again water");
    await click("Animate my reply");
    await p.getByText("Skipped untrained words · again").waitFor();
    await p.getByText("2 / 2 · water").waitFor();
    await click("Stop animation");
    await click("Stop camera");
    const passphrase = p.getByLabel("Sign file passphrase");
    const file = p.getByLabel("Encrypted sign file");
    await p.locator(".sign-pack summary").click();
    assert(await file.isDisabled());
    await passphrase.fill("one two three four");
    const downloading = p.waitForEvent("download");
    await click("Save encrypted file");
    const download = await downloading;
    assert.equal(download.suggestedFilename(), "my-ear-signs.myear");
    const bytes = require("node:fs").readFileSync(await download.path());
    assert(!bytes.includes("water"));
    await close();
    await p.click("#personal");
    await p.locator(".sign-pack summary").click();
    assert.equal(await passphrase.inputValue(), "");
    await file.setInputFiles({name:download.suggestedFilename(),mimeType:"application/octet-stream",buffer:bytes});
    await passphrase.fill("incorrect phrase");
    await click("Open saved signs");
    await p.getByText(/Could not open signs/).waitFor();
    assert.equal(await p.getByText("Replay · water").count(), 0);
    await passphrase.fill("one two three four");
    await click("Open saved signs");
    await click("Replay · water");
    await p.getByText("1 / 1 · water").waitFor();
    assert(await file.isDisabled());
    assert(await p.getByRole("button",{name:"Match sign",exact:true}).isDisabled());
    assert.equal(await p.locator("#body video").evaluate(v => v.srcObject), null);
    await p.evaluate(() => { window.remaining = 30; });
    await click("Start camera");
    await click("Match sign");
    await p.getByText(/Possible match/).waitFor();
    assert.equal(await p.getByLabel("Review the match").inputValue(), "water");
    await click("Stop camera");
    console.log("Sign file download, rejection, camera-free replay and matching passed");
    await close();
    await p.goto(url + "?player=1#lessons");
    await click("Watch At the hospital");
    assert.match(await frame.getAttribute("src"), /SlORjr0kUM4/);
    await close();
    await p.locator(".lessonHub").getByText("Video dictionary").click();
    await p.getByLabel("Words to sign").waitFor();
    await close();
    assert.equal(await frame.count(), 0);
    assert.deepEqual(errors, []);
    await require("./guide.cjs")(browser, url);
    console.log(
      "Sign to text to voice, speech to ISL playlist and Hindi voice passed with fixtures",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
