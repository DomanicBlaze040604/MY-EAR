const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: [
      "--allow-loopback-in-peer-connection",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  });
  try {
    const a = await b.newPage(),
      g = await b.newPage();
    for (const p of [a, g]) p.setDefaultTimeout(40000);
    await a.goto(process.env.BASE || "http://localhost:3000/");
    await a.click("#family");
    await g.goto(await a.getByLabel("Guest link").inputValue());
    await Promise.all(
      [a, g].map((p) => p.getByText("Start camera and join").click()),
    );
    await Promise.all(
      [a, g].map((p) => p.getByText("Connected · 1 remote").waitFor()),
    );
    await a.getByLabel("Visit message").fill("नमस्ते");
    await a.getByText("Send message").click();
    await g.getByText("Host · नमस्ते").waitFor();
    await a.getByText("End call for both").click();
    await g.getByRole("heading", { name: "Call ended" }).waitFor();
    assert.equal(await g.locator(".gallery video").count(), 0);
    console.log("Personal call passed");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
