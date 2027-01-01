const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { liveWindows, stableSign } = require("../server/static/live.js");
const hand = (x) => [
  Array.from({ length: 21 }, (_, i) => ({
    x: x + i * 0.003,
    y: 0.4 + (i % 5) * 0.02,
  })),
];
const stable = stableSign();
const word = { label: "Hello", score: 0.91 };
assert.equal(stable(word, 0), undefined);
assert.equal(stable(word, 350), undefined);
assert.equal(stable({ label: "Hello", score: 0.12 }, 700), undefined);
assert.equal(stable(word, 1050), undefined);
assert.equal(stable(word, 1400), undefined);
assert.equal(stable(word, 1750), "Hello");
assert.equal(stable(word, 2100), undefined);
assert.equal(stable(word, 3050), undefined);
assert.equal(stable(word, 3400), undefined);
assert.equal(stable(word, 3750), "Hello");
let auto = [];
const rolling = liveWindows(
  () => [word],
  (key) => auto.push(key),
);
for (let i = 0; i < 33; i++)
  rolling(hand(0.1 + (i % 12) * 0.03), 1000 + i * 100);
assert.deepEqual(auto, ["Hello"]);
let calls = 0;
const score = liveWindows((frames) => {
  assert(frames.length <= 18);
  calls++;
  return [
    { label: "I", score: 0.7 },
    { label: "Boy", score: 0.12 },
  ];
});
for (let i = 0; i < 6; i++)
  assert.equal(score(hand(0.1), 1000 + i * 90)?.length || 0, 0);
assert.equal(calls, 0);
assert.equal(score([], 2200), undefined);
let best;
for (let i = 0; i < 45; i++)
  best = score(hand(0.1 + (i % 12) * 0.03), 2400 + i * 95) ?? best;
assert.deepEqual(best, ["I", "Boy"]);
assert(calls > 3);
score([], 8000);
assert.equal(score(hand(0.1), 8200), undefined);
if (process.env.UNIT_ONLY) process.exit(0);
(async () => {
  const url = process.env.BASE || "http://localhost:3000/";
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--allow-loopback-in-peer-connection",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 360, height: 810 } });
    const g = await browser.newPage();
    const errors = [];
    const click = (name, page = p) =>
      page.getByRole("button", { name, exact: true }).click();
    for (const page of [p, g]) {
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(() => {
        window.speechSynthesis.speak = (u) => (window.testVoice = u.text);
        window.SpeechRecognition = class {
          start() {
            const results = [[{ transcript: "water please" }]];
            results[0].isFinal = true;
            setTimeout(() => this.onresult?.({ resultIndex: 0, results }), 30);
          }
          abort() {
            window.micReleased = true;
          }
        };
        window.gumCount = 0;
        const gum = navigator.mediaDevices.getUserMedia.bind(
          navigator.mediaDevices,
        );
        navigator.mediaDevices.getUserMedia = (args) => {
          window.gumCount++;
          return gum(args);
        };
      });
      await page.route("https://www.youtube-nocookie.com/**", (r) =>
        r.fulfill({ body: "", contentType: "text/html" }),
      );
    }
    async function hands(page) {
      await page.evaluate(async () => {
        const { GestureRecognizer } = await import(
          "/vendor/dist/vision_bundle.mjs"
        );
        let i = 0;
        GestureRecognizer.createFromOptions = async () => ({
          recognizeForVideo() {
            const x = 0.1 + (i++ % 12) * 0.025;
            return {
              landmarks: [
                Array.from({ length: 21 }, (_, k) => ({
                  x: x + k * 0.003,
                  y: 0.4 + (k % 5) * 0.02,
                })),
              ],
            };
          },
          close() {},
        });
      });
    }
    await p.goto(url + "#live");
    await hands(p);
    await click("Start live signs");
    await p.locator(".liveOptions button").first().waitFor();
    assert.equal(await p.getByLabel("Live signed message").inputValue(), "");
    assert.equal(await p.evaluate(() => window.testVoice), undefined);
    await p.getByLabel("Speak each word I choose").check();
    await p.locator(".liveOptions button").first().click();
    const selected = await p.getByLabel("Live signed message").inputValue();
    assert(selected);
    assert.equal(await p.evaluate(() => window.testVoice), selected);
    await click("Stop live signs");
    assert(
      await p
        .locator(".liveConversation video")
        .evaluate((v) => v.srcObject === null),
    );
    await click("Clear signed text");
    // Exercise the hands-free UI with deterministic high scoring windows.
    await p.evaluate(() => {
      window.originalRank = rankWords;
      rankWords = () => [{ label: "Hello", score: 0.97 }];
    });
    await p.getByLabel("Add repeated predictions to my draft").check();
    await p.getByLabel("Speak automatic guesses aloud").check();
    await click("Start live signs");
    await p.waitForFunction(
      () =>
        document.querySelector('[aria-label="Live signed message"]').value ===
        "Hello",
    );
    assert.equal(await p.evaluate(() => window.testVoice), "Hello");
    await click("Stop live signs");
    await p.evaluate(() => {
      rankWords = window.originalRank;
    });
    await click("Start live speech");
    await p.getByText("2 matched", { exact: true }).waitFor();
    assert.equal(await p.locator(".liveConversation iframe").count(), 0);
    await p.getByLabel(/Play matching ISLRTC/).check();
    await p
      .frameLocator(".liveConversation iframe")
      .locator("body")
      .waitFor({ state: "attached" });
    assert.match(
      await p.locator(".liveConversation iframe").getAttribute("src"),
      /SlORjr0kUM4/,
    );
    await click("Next sign");
    assert.match(
      await p.locator(".liveConversation iframe").getAttribute("src"),
      /vMbLDoCayk8/,
    );
    await click("Stop live speech");
    assert(await p.evaluate(() => window.micReleased));
    await p.getByLabel("Live spoken or typed reply").fill("पानी कोडशब्द");
    await p.getByText(/Missing कोडशब्द/).waitFor();
    assert(
      await p
        .locator("#modal")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await p.keyboard.press("Escape");
    if (process.env.IN_PERSON_ONLY) {
      assert.deepEqual(errors, []);
      console.log("In-person live reader passed");
      return;
    }
    await p.locator("#family").click();
    await g.goto(await p.getByLabel("Guest link").inputValue());
    await Promise.all(
      [p, g].map(async (page) => {
        await click("Start camera and join", page);
        await page
          .getByText("Connected · 1 remote")
          .waitFor({ timeout: 45000 });
        await page
          .locator("#body")
          .getByRole("button", { name: "Live conversation", exact: true })
          .click();
      }),
    );
    await p.bringToFront();
    await hands(p);
    await click("Start live signs");
    await p
      .locator(".liveOptions button")
      .first()
      .waitFor()
      .catch(async (error) => {
        console.error(
          await p.evaluate(() => ({
            status: document.querySelector(".livePair [role=status]")
              ?.textContent,
            preview: document.querySelector(".livePair video")?.readyState,
            hidden: document.hidden,
          })),
        );
        throw error;
      });
    assert.equal(
      await p.evaluate(
        () =>
          document
            .querySelector(".livePair video")
            .srcObject.getVideoTracks()[0] ===
          document
            .querySelector(".gallery video")
            .srcObject.getVideoTracks()[0],
      ),
      true,
    );
    assert.equal(await p.evaluate(() => window.gumCount), 3);
    await click("Stop live signs");
    assert.equal(
      await p
        .locator(".gallery video")
        .first()
        .evaluate((v) => v.srcObject.getVideoTracks()[0].readyState),
      "live",
    );
    await g.getByLabel("Read incoming messages aloud").check();
    await p.getByLabel("Live signed message").fill("पानी कृपया");
    await click("Send signed text");
    await g.getByText("2 matched", { exact: true }).waitFor();
    assert.equal(await g.evaluate(() => window.testVoice), "पानी कृपया");
    assert.equal(await g.locator(".liveConversation iframe").count(), 0);
    await g.getByLabel("Live spoken or typed reply").fill("water");
    await click("Send reply", g);
    await p.getByText("1 matched", { exact: true }).waitFor();
    await click("Close live conversation");
    await click("End call for both");
    await g.getByRole("heading", { name: "Call ended" }).waitFor();
    assert.equal(await g.locator(".liveConversation").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "Live sign choices, TTS, typed and spoken sign lookup, video call exchange and cleanup passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
