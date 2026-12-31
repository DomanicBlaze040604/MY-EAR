// Anonymous smoke checks only. No camera access, speech playback or account changes.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { webkit, devices } = require("playwright");

(async () => {
  const base = process.env.BASE || "http://localhost:3000/";
  const browser = await webkit.launch();
  try {
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    for (const file of ["index.html", "app.webmanifest", "my-ear.png", "sw.js",
      "conversation.js", "sentences.json", "words.json", "isl.js", "signs.js", "translate.js", "style.css"]) {
      const response = await context.request.get(base + (file === "index.html" ? "" : file));
      assert(response.ok(), file + " unavailable");
      const bytes = await response.body();
      assert(bytes.equals(fs.readFileSync("server/static/" + file)), file + " differs from main");
    }
    console.log("Production assets match the checked-out release");
    const p = await context.newPage();
    const errors = [];
    p.on("pageerror", e => errors.push(e.message));
    const tap = name => p.getByRole("button", {name, exact:true}).tap();
    await p.goto(base + "#isl");
    await p.getByText("Supported signs · 262").waitFor();
    await p.getByLabel("ISL topic").selectOption("Greetings");
    await p.getByLabel("Sign output language").selectOption("hi");
    await p.locator(".wordBank summary").tap();
    await p.locator(".wordBank p").filter({hasText:"नमस्ते"}).waitFor();
    for (const width of [320,390,430]) {
      await p.setViewportSize({width, height:844});
      assert(await p.locator("#modal").evaluate(el => el.scrollWidth <= el.clientWidth+1));
    }
    const reply = "पानी please";
    await p.getByLabel("Signed message").fill(reply);
    await tap("Switch to fingerspelling");
    assert.equal(await p.getByLabel("Signed message").inputValue(), reply);
    await tap("Show as signs");
    assert.equal(await p.getByLabel("Words to sign").inputValue(), reply);
    await p.getByText(/2 of 2 matched/).waitFor();
    await p.goto(base + "?check=conversation#conversation");
    await p.getByText("Supported sentences · 45").waitFor();
    await p.getByLabel("Sentence topic").selectOption("Needs");
    await p.getByLabel("Conversation language").selectOption("hi-IN");
    await p.getByText("Supported sentences · 6").tap();
    await tap("मुझे पानी चाहिए।");
    await tap("Add signed turn");
    await p.getByLabel("Partner reply").fill("पानी कृपया");
    await tap("Add reply");
    assert.match(await p.getByRole("log").textContent(), /मुझे पानी चाहिए।Replyपानी कृपया/);
    for (const width of [320,390,430]) {
      await p.setViewportSize({width,height:844});
      assert(await p.locator("#modal").evaluate(el => el.scrollWidth <= el.clientWidth+1));
    }
    await tap("Clear conversation");
    assert.equal(await p.getByRole("log").textContent(),"");
    assert.deepEqual(errors, []);
    console.log("WebKit iPhone layout, Hindi text, draft preservation and sign lookup passed");
  } finally {
    await browser.close();
  }
})().catch(e => {console.error(e); process.exitCode = 1});
