const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const url = process.env.BASE || "http://localhost:3000/";
    const page = await browser.newPage({
      viewport: { width: 1360, height: 880 },
    });
    const guest = await browser.newPage({
      viewport: { width: 375, height: 800 },
    });
    const errors = [];
    for (const p of [page, guest]) {
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(process.env.LIVE ? 35000 : 6000);
      await p.goto(url);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    if (process.env.SCREENSHOTS) {
      await page.screenshot({ path: "../desktop.png" });
      await guest.screenshot({ path: "../mobile.png" });
    }
    await page.click("#next");
    await page.click("#gesture");
    await page.getByText("Speak message").waitFor({ timeout: 30000 });
    await page.waitForTimeout(1000);
    await page.keyboard.press("Escape");
    await page.click("#join");
    await page.getByText("Scan QR").click();
    await page.getByText("Looking for QR…").waitFor();
    await page.keyboard.press("Escape");
    await page.click("#sos");
    await page.getByText("Draft SMS").waitFor();
    await page.keyboard.press("Escape");
    await page.click("#rotate");
    await page.click("#react");
    await page.getByText("Stop microphone").click();
    await page.click("#alerts");
    await page.getByText("Start monitoring").click();
    await page.getByText("Stop monitoring").click();
    await page.keyboard.press("Escape");
    await guest.click("#phrases");
    await guest.fill("textarea:visible", "namaste");
    await guest.locator("#body button").nth(1).click();
    await guest.waitForFunction(
      () => document.querySelector("#body textarea").value === "नमस्ते",
    );
    assert.equal(await guest.inputValue("textarea:visible"), "नमस्ते");
    await guest.keyboard.press("Escape");
    await page.click(".create");
    await page.click("#share");
    await page.waitForSelector("#body img");
    const decoded = await page.evaluate(async () => {
      await import("/vendor/dist/jsQR.js");
      const image = document.querySelector("#body img");
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 600;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 600, 600);
      ctx.drawImage(image, 0, 0, 600, 600);
      return window.jsQR(ctx.getImageData(0, 0, 600, 600).data, 600, 600)?.data;
    });
    assert.equal(new URL(decoded).origin, new URL(url).origin);
    assert.equal(decoded.split("#room=")[1], page.url().split("#room=")[1]);
    await page.keyboard.press("Escape");
    await guest.reload();
    await guest.click("#join");
    await guest.fill("#body input", page.url());
    await guest.click("#body button");
    await guest.fill("#speaker", "Nila");
    await guest.fill("#message", "नमस्ते");
    await guest.click("#caption .primary");
    await page.getByText("नमस्ते", { exact: true }).waitFor();
    await guest.evaluate(() => {
      document.querySelector("#vocab").value = "my ear=MY-EAR";
      window.SpeechRecognition = class {
        start() {
          const row = [{ transcript: "my ear कल?" }];
          row.isFinal = true;
          this.onresult({ results: [row], resultIndex: 0 });
        }
        stop() {
          this.onend();
        }
      };
    });
    await guest.click("#listen");
    await page.getByText("MY-EAR कल?", { exact: true }).waitFor();
    await guest.click("#listen");
    await guest.evaluate(() => {
      window.confirm = () => true;
      const stream = new AudioContext().createMediaStreamDestination().stream;
      window.testMeeting = stream;
      navigator.mediaDevices.getDisplayMedia = async () => stream;
      window.SpeechRecognition = class {
        start(track) {
          if (track.kind !== "audio") throw Error("Expected audio");
          const line = [{ transcript: "Meeting test" }];
          line.isFinal = true;
          this.onresult({ results: [line], resultIndex: 0 });
        }
        stop() {
          this.onend();
        }
      };
    });
    await guest.click("#meeting");
    await page.getByText("Meeting test", { exact: true }).waitFor();
    await guest.click("#meeting");
    assert.equal(
      await guest.evaluate(() => testMeeting.getAudioTracks()[0].readyState),
      "ended",
    );
    await page.click("#classroom");
    assert(
      await page.evaluate(() => document.body.classList.contains("project")),
    );
    await page.click("#classroom");
    await page.click("#summary");
    await page.getByText("Nila: MY-EAR कल?", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    for (const id of ["export", "srt"]) {
      const [dl] = await Promise.all([
        page.waitForEvent("download"),
        page.click("#" + id),
      ]);
      assert(
        require("fs")
          .readFileSync(await dl.path(), "utf8")
          .includes("नमस्ते"),
      );
    }
    await page.click("#end");
    await page.waitForSelector("#schedule");
    if (!process.env.LIVE) {
      await page.click("#schedule");
      await page.fill("#body input[type=email]", Date.now() + "@example.org");
      await page.fill("#body input[type=password]", "ExampleTest42!");
      await page.getByText("Create account").click();
      await page.getByText("Book", { exact: true }).first().click();
      await page.getByText("Cancel booking").click();
      await page.getByText("Cancel booking").waitFor({ state: "hidden" });
      await page.getByText("Book", { exact: true }).first().waitFor();
      await page.keyboard.press("Escape");
      await page.click("#board");
      await page.fill("#body textarea", "A test message");
      await page.getByText("Post", { exact: true }).click();
      await page.getByText("Remove", { exact: true }).first().click();
      await page.getByText("A test message").waitFor({ state: "hidden" });
      await page.keyboard.press("Escape");
    }
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.context().setOffline(true);
    await page.reload();
    await page.click("#phrases");
    await page.getByText("Speak", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log("Browser flows passed");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
