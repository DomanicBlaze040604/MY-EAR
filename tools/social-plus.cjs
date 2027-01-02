// Local demo only. Never send messages to real members.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = process.env.BASE || "http://localhost:3000/";
assert.equal(new URL(base).hostname, "localhost");
const btn = (p, name) => p.getByRole("button", { name, exact: true });
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--allow-loopback-in-peer-connection",
      "--disable-features=WebRtcHideLocalIpsWithMdns",
    ],
  });
  try {
    const setup = async (handle) => {
      const p = await browser.newPage({
        viewport: { width: 375, height: 812 },
      });
      p.setDefaultTimeout(12000);
      p.on("pageerror", (e) => console.error(e));
      p.on("response", (r) => {
        if (r.status() >= 400) console.error(r.url(), r.status());
      });
      const config = await (await p.request.get(base + "api/config")).json();
      assert.equal(config.demo, true);
      const post = async (path, data) => {
        const r = await p.request.post(base + "api/" + path, { data });
        assert(r.ok(), path + " " + r.status());
        return r.json();
      };
      await post("auth/register", {
        email: handle + "@example.org",
        password: "local_inbox_example",
      });
      const profile = await post("social/profile", { handle, private: false });
      p.on("dialog", (d) => d.accept());
      return { p, profile, post };
    };
    const id = Date.now();
    const a = await setup("a" + id),
      b = await setup("b" + id);
    for (const [x, y] of [
      [a, b],
      [b, a],
    ])
      await x.post("social/action", { action: "follow", target: y.profile.id });
    const x = a.p,
      y = b.p;
    await Promise.all([x, y].map((p) => p.goto(base + "#social")));
    await btn(x, "Groups").click();
    await x.getByText("Create group", { exact: true }).click();
    await x.getByLabel("Group name").fill("Practice");
    await x.getByLabel("Handles separated by commas").fill(b.profile.handle);
    await btn(x, "Send invitations").click();
    await x.getByLabel("Group message").fill("नमस्ते everyone");
    await btn(x, "Send to group").click();
    await x.getByText("नमस्ते everyone").waitFor();
    await btn(y, "Groups").click();
    await btn(y, "Join group").click();
    await y.getByText("नमस्ते everyone").waitFor();
    await y.reload();
    await btn(y, "Groups").click();
    await btn(y, "Open group").click();
    await y.getByText("नमस्ते everyone").waitFor();
    console.log("Joined group and restored messages after reload");
    await btn(x, "+ Create").click();
    await x
      .getByLabel("Add a photo or video")
      .setInputFiles("server/static/clinic.webp");
    await x.getByText("Edit media", { exact: true }).click();
    await x.getByLabel("Text on frame").fill("Hello");
    await x.getByLabel("Crop", { exact: true }).selectOption("1");
    await x.getByLabel("Filter", { exact: true }).selectOption("grayscale(1)");
    await btn(x, "Apply edits").click();
    await x.getByText(/Edits applied/).waitFor();
    await x
      .getByLabel("Write a caption or describe the video")
      .fill("Square photo");
    await btn(x, "Publish").click();
    await x.getByText("Square photo", { exact: true }).waitFor();
    await btn(y, "For you").click();
    await y
      .getByText("You follow this creator", { exact: true })
      .first()
      .waitFor();
    await y.waitForFunction(() => {
      const img = document.querySelector('img[alt="Square photo"]');
      return img?.naturalWidth > 0 && img.naturalWidth === img.naturalHeight;
    });
    console.log("Edited photo is square and ranked in follower feed");
    const item = y.locator(".feedPost").filter({ hasText: "Square photo" });
    let reads = 0;
    y.on("request", (r) => {
      if (r.url().includes("/social/feed?")) reads++;
    });
    await item.evaluate((el) => (el.dataset.stable = "yes"));
    await btn(item, "Like · 0").click();
    await btn(item, "Unlike · 1").waitFor();
    await btn(item, "Save").click();
    await btn(item, "Unsave").waitFor();
    assert.equal(await item.getAttribute("data-stable"), "yes");
    assert.equal(reads, 0);
    await btn(item, "Comments · 0").click();
    await item.getByLabel("Your comment").fill("Looking good");
    await btn(item, "Add comment").click();
    await item.getByText("Looking good", { exact: true }).waitFor();
    await btn(item, "Share").click();
    await btn(item, "Send to @" + a.profile.handle).click();
    await btn(item, "Sent to @" + a.profile.handle).waitFor();
    await btn(x, "Inbox").click();
    await x.locator(".threads strong").filter({ hasText: "1" }).waitFor();
    await btn(x, "@" + b.profile.handle).click();
    await btn(x, "View shared post").waitFor();
    await x.locator('[aria-label=Inbox][data-count="0"]').waitFor();
    const input = x.getByLabel("Private message");
    await input.fill("Draft still here");
    await b.post("social/publish", {
      kind: "message",
      peer: a.profile.id,
      body: "पानी please",
    });
    await x
      .getByText("पानी please", { exact: true })
      .waitFor({ timeout: 20000 });
    assert.equal(await input.inputValue(), "Draft still here");
    await x
      .locator(".received")
      .filter({ hasText: "पानी please" })
      .locator(".dmHeart")
      .click();
    await x.getByText("♥ Liked", { exact: true }).waitFor();
    const bubble = x.locator(".received").filter({ hasText: "पानी please" });
    await x.route("https://www.youtube-nocookie.com/**", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<p>Local playback check</p>",
      }),
    );
    await x.evaluate(() => {
      window.speechSynthesis.speak = (u) => {
        window.testVoice = [u.lang, u.text];
      };
    });
    await bubble.getByText("Speak or show signs").click();
    await bubble.getByText("2 of 2 matched", { exact: true }).waitFor();
    assert.equal(await bubble.locator("iframe").count(), 0);
    await btn(bubble, "Read aloud").click();
    assert.deepEqual(await x.evaluate(() => window.testVoice), [
      "hi-IN",
      "पानी please",
    ]);
    await btn(bubble, "Play matching signs").click();
    await bubble.locator('iframe[title="ISLRTC · पानी"]').waitFor();
    await btn(bubble, "Next sign").click();
    await bubble.locator('iframe[title="ISLRTC · please"]').waitFor();
    await bubble.getByText("Speak or show signs").click();
    await bubble.locator("iframe").waitFor({ state: "detached" });
    await x.getByText("Search this chat", { exact: true }).click();
    await x.getByLabel("Search messages").fill("पानी");
    await btn(x, "Search").click();
    await btn(x, "Latest messages").waitFor();
    await x.getByText("पानी please", { exact: true }).waitFor();
    assert.equal(await btn(x, "View shared post").count(), 0);
    await btn(x, "Latest messages").click();
    await btn(x, "View shared post").click();
    await x.getByText("Square photo", { exact: true }).waitFor();
    console.log(
      "Stable reactions, inline comments, sharing, unread count, search, heart and draft-safe message refresh passed",
    );
    await a.post("social/publish", { kind: "story", body: "Story one" });
    await a.post("social/publish", { kind: "story", body: "Story two" });
    await btn(y, "Stories").click();
    await y.getByText("Story two", { exact: true }).waitFor();
    await btn(y, "Next story").click();
    await y.getByText("Story one", { exact: true }).waitFor();
    await btn(y, "Previous story").click();
    await y.getByText("Story two", { exact: true }).waitFor();
    await btn(y, "Feed").click();
    const query = y.getByLabel("Search posts or #topics");
    await query.fill("no result");
    await query.fill("Square photo");
    await item.waitFor();
    assert(await query.evaluate((el) => el === document.activeElement));
    assert(
      await y
        .locator("#modal")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    console.log("Stories and mobile search passed");
    // Two seconds of silence, no external media.
    const wav = Buffer.alloc(32044);
    wav.write("RIFF");
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(8000, 24);
    wav.writeUInt32LE(16000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write("data", 36);
    wav.writeUInt32LE(32000, 40);
    await btn(x, "+ Create").click();
    await x
      .getByLabel("Add a photo or video")
      .setInputFiles("server/static/clinic.webp");
    await x.getByText("Edit media", { exact: true }).click();
    await x.getByLabel("Add audio you have permission to share").setInputFiles({
      name: "silence.wav",
      mimeType: "audio/wav",
      buffer: wav,
    });
    await x.getByLabel(/Duration in seconds/).fill("2");
    await btn(x, "Apply edits").click();
    await x.getByText(/Edits applied/).waitFor();
    await x.getByLabel("Post type").selectOption("clip");
    await x
      .getByLabel("Write a caption or describe the video")
      .fill("Silent photo clip");
    await btn(x, "Publish").click();
    await x.getByText("Silent photo clip", { exact: true }).waitFor();
    await x.waitForFunction(
      () => document.querySelector(".socialPost video")?.videoWidth > 0,
    );
    console.log("Uploaded and decoded exported photo clip with local audio");
    await btn(x, "Play on scroll").click();
    await x.waitForFunction(
      () => !document.querySelector(".feedPost video").paused,
    );
    await btn(x, "Stop autoplay").click();
    assert(
      await x
        .locator(".feedPost video")
        .first()
        .evaluate((v) => v.paused),
    );
    console.log("Muted on-scroll playback and stop passed");
    await btn(x, "Live").click();
    await x.getByLabel("Broadcast title").fill("Practice together");
    await btn(x, "Start live broadcast").click();
    await x.getByText(/Live · 0\/4/).waitFor();
    await btn(y, "Live").click();
    await btn(y, "Watch @" + a.profile.handle).click();
    await x.getByText(/Live · 1\/4/).waitFor();
    await x.getByLabel("Live caption", { exact: true }).fill("Hello there");
    await btn(x, "Send caption").click();
    await y
      .getByText("Hello there", { exact: true })
      .waitFor({ timeout: 35000 })
      .catch(async (e) => {
        console.error(
          await x.locator(".socialPost").innerText(),
          await y.locator(".socialPost").innerText(),
        );
        throw e;
      });
    await y.waitForFunction(
      () => document.querySelector(".socialPost video")?.videoWidth > 0,
    );
    await btn(x, "End broadcast").click();
    await y.getByText("Broadcast ended.", { exact: true }).waitFor();
    console.log(
      "Follower received live video and typed caption, then disconnected",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
