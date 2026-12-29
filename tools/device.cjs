// Branch and cleanup tests using deterministic devices. No tel/sms URL is opened.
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
    const p = await browser.newPage({
      geolocation: { latitude: 12.5, longitude: 70.5 },
      permissions: ["geolocation"],
    });
    p.setDefaultTimeout(9000);
    await p.goto(process.env.BASE || "http://localhost:3000/");
    await p.evaluate(() => {
      window.DeviceMotionEvent = class extends Event {};
      window.vibrations = [];
      Object.defineProperty(navigator, "vibrate", {
        value: (pattern) => {
          vibrations.push(pattern);
          return true;
        },
      });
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
    const click = (text) =>
      p.getByRole("button", { name: text, exact: true }).click();
    const close = () => p.keyboard.press("Escape");
    await p.click("#phrases");
    await p.fill("#body textarea", "मुझे मदद चाहिए।");
    await click("Speak");
    assert.deepEqual(await p.evaluate(() => window.spoken), [
      "मुझे मदद चाहिए।",
      "hi-IN",
    ]);
    await close();
    await p.click("#motionAlert");
    await click("Enable motion");
    const trigger = (x) =>
      p.evaluate(
        (x) =>
          window.dispatchEvent(
            Object.assign(new Event("devicemotion"), {
              accelerationIncludingGravity: { x, y: 0, z: 0 },
            }),
          ),
        x,
      );
    await trigger(9.8);
    await p.getByText("Motion sensing on").waitFor();
    await trigger(31);
    await p.getByText("Are you OK?").waitFor();
    await click("Draft SOS");
    await click("Add my location");
    await p.waitForFunction(() =>
      document.querySelector("#body textarea")?.value.includes("12.5,70.5"),
    );
    await click("Draft SMS");
    await p.getByText(/Enter phone digits/).waitFor();
    await close();
    assert.equal(await p.locator('a[href="tel:112"]').count(), 1);
    await p.click("#alerts");
    await p.fill("#threshold", "1");
    await click("Start monitoring");
    await p.getByText("Loud sound detected").waitFor();
    await click("Stop monitoring");
    assert.equal(await p.evaluate(() => vibrations.includes(300)), true);
    await close();
    for (const url of [
      "https://www.swavlambancard.gov.in/",
      "https://www.myscheme.gov.in/",
      "https://islrtc.nic.in/ncert-books-in-isl/",
    ]) {
      assert.equal(await p.locator('a[href="' + url + '"]').count(), 1);
    }
    console.log(
      "Simulated TTS, acceleration, vibration, SOS location and resource links passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
