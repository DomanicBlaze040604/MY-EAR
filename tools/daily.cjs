const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const base = process.env.BASE || "http://localhost:3000/";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  const p = await browser.newPage({
    viewport: { width: 390, height: 850 },
    geolocation: { latitude: 12.5, longitude: 70.5 },
    permissions: ["geolocation"],
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12500);
  const click = (text) =>
    p.getByRole("button", { name: text, exact: true }).click();
  const visible = (text) => p.getByText(text, { exact: true }).waitFor();
  const close = async () => {
    await p.keyboard.press("Escape");
    await p.waitForSelector("dialog", { state: "hidden" });
  };
  try {
    await p.goto(base);
    await p.click("#dictionary");
    await p.fill('[aria-label="Words to sign"]', "thank you बुखार");
    await visible("thank you");
    await visible("बुखार");
    assert.equal(await p.locator(".signList button").count(), 2);
    if (process.env.REAL_INDEX) {
      await click("Load full ISLRTC index");
      await p.waitForFunction(() => signIndex.size > 10000, null, {
        timeout: 35000,
      });
      console.log("ISLRTC terms:", await p.evaluate(() => signIndex.size));
    }
    await close();
    await p.click("#personal");
    await click("Start camera");
    await p.getByText(/Keep both hands/).waitFor({ timeout: 35000 });
    await p.fill('[aria-label="Phrase to speak"]', "Yes");
    await click("Record example");
    await p.getByText(/Too few frames/).waitFor();
    await close();
    await p.evaluate(() => {
      Object.defineProperty(navigator, "bluetooth", {
        value: {
          requestDevice: async () => ({
            name: "Test battery",
            gatt: {
              connected: false,
              disconnect() {},
              connect: async () => ({
                getPrimaryService: async () => ({
                  getCharacteristic: async () => ({
                    readValue: async () =>
                      new DataView(Uint8Array.of(63).buffer),
                  }),
                }),
              }),
            },
          }),
        },
      });
    });
    await p.click("#devices");
    await click("Choose Bluetooth device");
    await visible("Test battery · 63% battery");
    await click("Save this location");
    await p.getByText(/Open saved location/).waitFor();
    await click("Forget location");
    assert.equal(
      await p.evaluate(() => localStorage.getItem("myear.aidPlace")),
      null,
    );
    await close();
    await p.click("#motionAlert");
    await click("Test check-in");
    await visible("Are you OK?");
    await click("Dismiss and stop");
    await close();
    await p.click("#tones");
    for (let i = 0; i < 6; i++) {
      await click("Play soft tone");
      await p.waitForTimeout(900);
      await click("Unsure");
    }
    await visible("Completed · 6 responses");
    await close();
    await p.click("#noise");
    await click("Start soft noise");
    await p.getByText(/seconds remaining/).waitFor();
    await click("Stop sound");
    await close();
    await p.click("#course");
    await click("Cochlear implants");
    await click("Speech processor");
    await visible("Correct");
    await click("Play word match");
    for (let i = 0; i < 5; i++) {
      await p.locator("#body h3+div button").first().click();
      await click("Next round");
    }
    await p.getByText(/Score ·/).waitFor();
    await close();
    await p.click("#therapy");
    await click("Record voice");
    await p.waitForTimeout(800);
    await click("Stop recording");
    await p.waitForFunction(
      () => document.querySelector("audio")?.readyState > 0,
    );
    await close();
    await p.click("#historyBook");
    const password = "fictional test only";
    await p.fill("#body input", password);
    await click("Create journal");
    await p.fill("#body textarea", "A private test entry");
    await click("Save note");
    await visible("A private test entry");
    await click("Lock");
    assert(
      !(
        await p.evaluate(() => localStorage.getItem("myear.journal.v1"))
      ).includes("private test entry"),
    );
    await p.click("#historyBook");
    await p.fill("#body input", "another password");
    await click("Unlock notes");
    await p.getByText(/Could not unlock/).waitFor();
    await p.fill("#body input", password);
    await click("Unlock notes");
    await visible("A private test entry");
    await click("Remove note");
    await p.getByText("A private test entry").waitFor({ state: "hidden" });
    await close();
    console.log("Daily tools, dictionary, media, exercises and journal passed");
    const session = await p.context().newCDPSession(p);
    await session.send("WebAuthn.enable");
    await session.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    const email = Date.now() + "@example.org";
    await p.click("#account");
    await p.fill("#body input[type=email]", email);
    await p.fill("#body input[type=password]", "TestingAccount20!");
    await click("Create account");
    await click("Add passkey");
    await p.getByText(/Passkey added/).waitFor();
    await click("Sign out");
    await p.waitForFunction(() => !document.querySelector("dialog").open);
    await p.click("#account");
    await click("Use a passkey");
    await visible(email);
    assert.deepEqual(errors, []);
    console.log("Virtual passkey registration and login passed");
    await require("./studio.cjs")(browser, base);
    await require("./media.cjs")(browser, base);
  } catch (e) {
    console.error(
      (await p.locator("dialog").textContent()).slice(-300),
      errors,
    );
    throw e;
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
