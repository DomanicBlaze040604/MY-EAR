const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = process.env.BASE || "http://localhost:3000/";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--allow-loopback-in-peer-connection",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const failures = [];
    async function actor(provider) {
      const p = await browser.newPage();
      p.on("pageerror", (err) => failures.push(err.message));
      p.setDefaultTimeout(18000);
      await p.goto(url);
      const res = await p.request.post(
        url + "api/auth/" + (provider ? "login" : "register"),
        {
          data: {
            email: provider || Date.now() + "@example.org",
            password: "TryMYEAR2026!",
          },
        },
      );
      assert.ok(res.ok(), String(res.status()));
      const { token } = await res.json();
      await p.evaluate((t) => (sessionStorage.token = t), token);
      await p.reload();
      return { p, headers: { Authorization: "Bearer " + token } };
    }
    const patient = await actor(false),
      provider = await actor("clinic@example.org"),
      interpreter = await actor("interpreter@example.org");
    const name = "Browser test " + Date.now();
    const res = await provider.p.request.post(url + "api/slots", {
      headers: provider.headers,
      data: {
        provider: name,
        service: "Audiology + ISL",
        start: Math.floor(Date.now() / 1000) + 240,
      },
    });
    const { id } = await res.json();
    const path = url + "api/slots/" + id;
    assert.ok(
      (
        await patient.p.request.post(path + "/book", {
          headers: patient.headers,
        })
      ).ok(),
    );
    assert.ok(
      (
        await provider.p.request.post(
          url + "api/visits/" + id + "/interpreter",
          {
            headers: provider.headers,
            data: { email: "interpreter@example.org" },
          },
        )
      ).ok(),
    );
    await Promise.all(
      [patient, provider, interpreter].map(async ({ p }) => {
        await p.click("#schedule");
        const card = p.locator("#body article").filter({ hasText: name });
        if (p === patient.p) {
          const [dl] = await Promise.all([
            p.waitForEvent("download"),
            card.getByText("Save appointment (FHIR)").click(),
          ]);
          const record = JSON.parse(
            require("node:fs").readFileSync(await dl.path(), "utf8"),
          );
          assert.equal(record.resourceType, "Appointment");
          assert.equal(record.participant[0].actor.display, name);
        }
        await card.getByText("Join visit").click();
        await p.getByText("Start camera and join").click();
        await p.waitForFunction(
          () =>
            document.querySelectorAll(".gallery video").length === 3 &&
            [...document.querySelectorAll(".gallery video")].every(
              (v) => v.videoWidth > 0,
            ),
        );
        await p.getByText(/Connected · 2 remote/).waitFor();
      }),
    );
    await patient.p.fill('[aria-label="Visit message"]', "नमस्ते");
    await patient.p.getByText("Send message").click();
    await provider.p.getByText("Patient · नमस्ते").waitFor();
    await interpreter.p.getByText("Patient · नमस्ते").waitFor();
    await patient.p.evaluate(() => {
      window.SpeechRecognition = class {
        start() {
          const result = [{ transcript: "धन्यवाद" }];
          result.isFinal = true;
          this.onresult({ results: [result], resultIndex: 0 });
        }
        abort() {
          this.onend();
        }
      };
    });
    patient.p.once("dialog", (d) => d.accept());
    await patient.p.getByText("Share live captions").click();
    await interpreter.p.getByText("Patient · धन्यवाद").waitFor();
    await patient.p.getByText("Disable microphone").click();
    assert.equal(
      await patient.p.evaluate(
        () =>
          document.querySelector(".gallery video").srcObject.getAudioTracks()[0]
            .enabled,
      ),
      false,
    );
    await patient.p.request.post(path + "/cancel", {
      headers: patient.headers,
    });
    for (const { p } of [patient, provider, interpreter]) {
      await p.getByText("Visit ended").waitFor();
      assert.equal(await p.locator(".gallery video").count(), 0);
    }
    assert.deepEqual(failures, []);
    console.log(
      "Video, audio controls, FHIR, data channel and access revocation passed",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
