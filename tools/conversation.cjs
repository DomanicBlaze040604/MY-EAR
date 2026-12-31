const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("playwright");
const {
  sentenceFeatures,
  sentenceMatches,
  decodeSentences,
  sentenceDistance,
} = require("../server/static/conversation.js");
const model = require("../server/static/sentences.json");
const bank = decodeSentences(model);
assert.equal(model.labels.length, 45);
assert(
  model.labels.every((_, id) => bank.filter(([key]) => key === id).length >= 3),
);
assert.deepEqual(model.labels, Object.values(require("./isl_phrases.json")));
assert.equal(new Set(model.labels.map((r) => r[0])).size, 6);
assert(model.labels.every(([, en, hi]) => en && /[ऀ-ॿ]/.test(hi)));
assert.equal(sentenceFeatures([]), null);
assert.deepEqual(sentenceMatches(null, bank), []);
for (const [, curve] of bank) assert.equal(sentenceDistance(curve, curve), 0);
const fixture =
  process.env.SENTENCE_EXAMPLE &&
  JSON.parse(fs.readFileSync(process.env.SENTENCE_EXAMPLE));
if (fixture) {
  const { frames, id } = fixture;
  assert.equal(sentenceFeatures(Array(10).fill(frames[0])), null);
  assert.equal(
    sentenceFeatures(frames.map(({ body }) => ({ body, hands: [] }))),
    null,
  );
  const curve = sentenceFeatures(frames);
  assert.equal(sentenceMatches(curve, bank)[0].id, id);
  assert.deepEqual(
    sentenceFeatures(
      frames.map(({ body, hands }) => ({
        body,
        hands: hands.slice().reverse(),
      })),
    ),
    curve,
  );
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 740 },
    });
    const errors = [],
      writes = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (r.method() !== "GET") writes.push(r.method());
    });
    const url = process.env.BASE || "http://localhost:3000/";
    await page.addInitScript(() => {
      window.SpeechRecognition = class {
        start() {
          setTimeout(() => {
            this.onresult?.({ results: [[{ transcript: "पानी कृपया" }]] });
            this.onend?.();
          }, 20);
        }
        abort() {}
      };
      window.speechSynthesis.speak = (u) => (window.voice = [u.lang, u.text]);
    });
    await page.route("https://www.youtube-nocookie.com/**", (route) =>
      route.fulfill({ body: "", contentType: "text/html" }),
    );
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    await page.goto(url + "#conversation");
    await page.getByText("Supported sentences · 45").waitFor();
    await page.getByLabel("Conversation language").selectOption("hi-IN");
    await page.getByLabel("Sentence topic").selectOption("Needs");
    await page.getByText("Supported sentences · 6").click();
    const draft = page.getByLabel("Signed turn", { exact: true });
    const thread = page.getByRole("log");
    await click("मुझे पानी चाहिए।");
    assert.equal(await draft.inputValue(), "मुझे पानी चाहिए।");
    await click("Speak message");
    assert.deepEqual(await page.evaluate(() => window.voice), [
      "hi-IN",
      "मुझे पानी चाहिए।",
    ]);
    await click("Add signed turn");
    await click("Dictate reply");
    await page.waitForFunction(
      () => document.querySelector('[aria-label="Partner reply"]').value,
    );
    await click("Show reply as signs");
    await click("Play 2 matching signs");
    assert.equal(await page.locator(".conversation iframe").count(), 1);
    await click("Next sign");
    await click("Add reply");
    assert.equal(await page.locator(".conversation iframe").count(), 0);
    assert.match(
      await thread.textContent(),
      /Signedमुझे पानी चाहिए।Replyपानी कृपया/,
    );
    assert(
      await page
        .locator("#modal")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await click("Clear conversation");
    assert.equal(await thread.textContent(), "");
    await page.getByLabel("Sentence topic").selectOption("");
    await page.evaluate(async (fixture) => {
      const { PoseLandmarker, GestureRecognizer } = await import(
        "/vendor/dist/vision_bundle.mjs"
      );
      let i = 0;
      const point = (p, c) => ({ x: p[0], y: (p[1] * c.width) / c.height });
      PoseLandmarker.createFromOptions = async () => ({
        detect(c) {
          if (!fixture) return { landmarks: [] };
          const b = fixture.frames[i % fixture.frames.length].body;
          return {
            landmarks: [
              [b[0], ...Array(10).fill(b[0]), ...b.slice(1)].map((p) =>
                point(p, c),
              ),
            ],
          };
        },
        close() {},
      });
      GestureRecognizer.createFromOptions = async () => ({
        recognize(c) {
          if (!fixture) return { landmarks: [] };
          return {
            landmarks: fixture.frames[i++ % fixture.frames.length].hands.map(
              (h) => h.map((p) => point(p, c)),
            ),
          };
        },
        close() {},
      });
    }, fixture || null);
    await click("Start camera");
    await click("Record sentence");
    await click("Finish");
    if (fixture) {
      await page.getByText(/Possible matches/).waitFor();
      assert.equal(await draft.inputValue(), "");
      const result = page.locator(".conversation .wordChoices button").first();
      assert.equal(await result.textContent(), model.labels[fixture.id][2]);
      await result.click();
      await draft.fill("मेरे शब्द");
      await click("Remember this motion");
      await click("Record sentence");
      await click("Finish");
      await click("मेरे शब्द");
    } else await page.getByText(/No clear motion/).waitFor();
    await page.evaluate(
      () =>
        (window.track = document
          .querySelector(".conversation video")
          .srcObject.getTracks()[0]),
    );
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => window.track.readyState === "ended");
    assert.equal(await page.locator(".conversation").count(), 0);
    await page.locator("#translate").click();
    await page
      .locator("#modal")
      .getByRole("button", { name: "ISL conversation" })
      .click();
    assert.equal(await draft.inputValue(), "");
    assert.deepEqual(errors, []);
    assert.deepEqual(writes, []);
    console.log(
      "Bilingual turns, video, camera, cleanup and privacy passed. Motion fixture:",
      !!fixture,
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
