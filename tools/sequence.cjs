const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { signWindows, phraseDraft } = require("../server/static/sequence.js");
const { wordHindi, decodeWords } = require("../server/static/isl.js");
const model = decodeWords(require("../server/static/words.json"));
assert.equal(phraseDraft(["I", "happy"], false, wordHindi), "I am happy.");
assert.equal(phraseDraft(["you", "sad"], true, wordHindi), "आप दुखी हैं।");
assert.equal(phraseDraft(["School", "sick"], false, wordHindi), "");
assert.equal(phraseDraft(["you", "sick", "Tomorrow"], false, wordHindi), "");
const hand = (x) =>
  Array.from({ length: 21 }, (_, i) => ({
    x: x + i * 0.003,
    y: 0.4 + (i % 5) * 0.02,
  }));
assert.deepEqual(signWindows(Array(30).fill([]), model), []);
assert.deepEqual(signWindows(Array(20).fill([hand(0.3)]), model), []);
const track = Array.from({ length: 36 }, (_, i) => [
  hand((i % 12) * 0.02 + (i >= 12 && i < 24 ? 0.65 : 0.07)),
]);
const parts = signWindows(track, model);
assert.equal(parts.length, 3);
assert.equal(parts[0].start, 0);
assert.equal(parts[2].end, 36);
if (process.env.SEQUENCE_EXAMPLE) {
  const { frames, labels } = JSON.parse(
    require("node:fs").readFileSync(process.env.SEQUENCE_EXAMPLE),
  );
  assert.deepEqual(
    signWindows(frames, model).map((m) => m.candidates[0]),
    labels,
  );
}
if (process.env.UNIT_ONLY) process.exit(0);
(async () => {
  const base = process.env.BASE || "http://localhost:3000/";
  const b = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--allow-loopback-in-peer-connection",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const errors = [],
      posts = [];
    const p = await b.newPage({ viewport: { width: 320, height: 790 } });
    const click = (name, page = p) =>
      page.getByRole("button", { name, exact: true }).click();
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (r.method() !== "GET") posts.push(r.url());
    });
    await p.goto(base + "#combine");
    await p.getByText("Supported signs · 262").waitFor();
    await p.evaluate(async (track) => {
      const { GestureRecognizer } = await import(
        "/vendor/dist/vision_bundle.mjs"
      );
      GestureRecognizer.createFromOptions = async () => {
        let i = 0;
        return {
          recognize() {
            return { landmarks: track[i++] || [] };
          },
          close() {},
        };
      };
    }, track);
    await click("Start camera");
    await click("Record signs");
    await p
      .getByText(/Review 3 detected movements/)
      .waitFor({ timeout: 35000 });
    const field = (n) => p.getByLabel("Movement " + n, { exact: true });
    await click("Replay movement 1");
    await p.getByLabel("Hand movement preview").waitFor();
    await click("Merge movement 1 with next");
    await click("Split movement 1");
    await field(1).fill("चाय");
    await field(2).fill("या");
    await field(3).fill("कॉफ़ी");
    await click("Remember movement 1");
    await p.getByText("Personal signs · 1 / 20").click();
    await p.getByLabel("Sign file passphrase").fill("temporary example only");
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      click("Save personal signs"),
    ]);
    await click("Use reviewed words");
    const draft = p.getByLabel("Signed turn", { exact: true });
    assert.equal(await draft.inputValue(), "चाय या कॉफ़ी");
    assert(
      await p
        .locator("#modal")
        .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    );
    await click("Add signed turn");
    await click("Clear conversation");
    await p
      .getByLabel("Personal sign file")
      .setInputFiles(await download.path());
    await p.getByLabel("Sign file passphrase").fill("temporary example only");
    await click("Open personal signs");
    await p.getByText("Personal signs opened.").waitFor();
    assert.deepEqual(posts, []);
    await p.getByLabel("Signing mode").selectOption("partner");
    await click("Create private signing link");
    const link = await p.getByLabel("Guest link").inputValue();
    assert(link.includes("/#interpret="));
    const g = await b.newPage({ viewport: { width: 390, height: 844 } });
    g.on("pageerror", (e) => errors.push(e.message));
    await g.goto(link);
    assert(!g.url().includes("#interpret="));
    for (const page of [p, g]) {
      await page.evaluate(() => {
        window.speechSynthesis.speak = (u) => (window.lastSpeech = u.text);
        window.streamList = [];
        const gum = navigator.mediaDevices.getUserMedia.bind(
          navigator.mediaDevices,
        );
        navigator.mediaDevices.getUserMedia = async (constraints) => {
          if (constraints.audio) throw Error("Unexpected microphone request");
          const media = await gum(constraints);
          window.streamList.push(media);
          return media;
        };
      });
    }
    await Promise.all(
      [p, g].map(async (page) => {
        await click("Start camera and join", page);
        await page
          .getByText("Connected · 1 remote")
          .waitFor({ timeout: 40000 });
        assert.equal(await page.locator(".gallery video").count(), 2);
        assert.equal(
          await page.evaluate(
            () => window.streamList[0].getAudioTracks().length,
          ),
          0,
        );
      }),
    );
    await g.getByLabel("Visit message").fill("स्वागत है");
    await click("Send message", g);
    await click("Use in speech draft");
    assert.equal(await p.evaluate(() => window.lastSpeech), undefined);
    await p.getByLabel("Speech draft").fill("आपका स्वागत है");
    await click("Speak interpretation");
    assert.equal(await p.evaluate(() => window.lastSpeech), "आपका स्वागत है");
    await click("Clear my history");
    assert.equal(await p.locator(".chat").innerText(), "");
    await click("End call for both");
    await g.getByRole("heading", { name: "Call ended" }).waitFor();
    for (const page of [p, g])
      await page.waitForFunction(() =>
        window.streamList[0].getTracks().every((t) => t.readyState === "ended"),
      );
    assert.deepEqual(errors, []);
    console.log(
      "Combined signs, personal file, bilingual review, video-only interpretation and cleanup passed",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
