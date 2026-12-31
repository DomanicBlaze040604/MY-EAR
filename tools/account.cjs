// Run against an isolated demo only. No external Google account or real email.
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME || "/usr/bin/chromium"});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844}});
    const url="http://localhost:3000/";
    const button = name => p.getByRole("button",{name,exact:true});
    await p.goto(url);
    const config = await (await p.request.get(url+"api/config")).json();
    assert.equal(config.demo,true);
    await p.click("#account");
    await p.getByLabel("Email",{exact:true}).waitFor();
    assert.equal(await button("Continue with Google").count(),0);
    const email = "tester-" + Date.now() + "@example.org";
    const password = "local-only-pass1234";
    const fill = async () => {
      await p.fill("#body input[type=email]", email);
      await p.fill("#body input[type=password]",password);
    };
    await fill();
    await button("Create account").click();
    await p.getByText(email,{exact:true}).waitFor();
    await p.reload();
    await button("Account").click();
    await p.getByText(email,{exact:true}).waitFor();
    await button("Sign out").click();
    await p.waitForFunction(()=>document.getElementById("account").textContent==="Sign in");
    await p.click("#account");
    await fill();
    await p.locator("#body input[type=password]").press("Enter");
    await p.getByText(email,{exact:true}).waitFor();
    assert.equal(await p.evaluate(()=>document.cookie.includes("myear=")),false);
    await p.keyboard.press("Escape");
    await p.click("#progress");
    const saved = p.waitForResponse(r=>r.url().endsWith("/api/progress") && r.request().method()==="POST");
    await p.getByLabel(/Daily goal/).selectOption("10");
    assert.equal((await saved).status(),200);
    await p.getByText(/Account progress · synced/).waitFor();
    await p.keyboard.press("Escape");
    await p.click("#sessions");
    await p.getByLabel("Session length").selectOption("3");
    await button("Mixed session").click();
    await button("Skip round").click();
    await p.evaluate(()=>learning.flush());
    const other=await browser.newPage();
    await other.goto(url);
    await other.click("#account");
    await other.fill("#body input[type=email]",email);
    await other.fill("#body input[type=password]",password);
    await other.locator("#body input[type=password]").press("Enter");
    await other.getByText(email,{exact:true}).waitFor();
    await other.keyboard.press("Escape");
    await other.click("#progress");
    await other.getByText("0 / 10 rounds today",{exact:false}).first().waitFor();
    await other.getByRole("button",{name:"Resume session"}).waitFor();
    const next = name => other.getByRole("button",{name,exact:true});
    await next("Resume session").click();
    await other.getByText(/Round 2 of 3/).waitFor();
    const beats = (await other.locator("#body .target").innerText()).split("·").length;
    assert.ok(beats >= 3 && beats <= 6);
    for(let i=0;i<beats;i++){
      await next("Tap beat").click();
      await other.waitForTimeout(210);
    }
    await next("Next round").click();
    await next("Skip round").click();
    await next("See session results").click();
    await next("View progress").click();
    await other.getByText("Completed · 1 practiced of 3",{exact:true}).waitFor();
    assert.equal(await other.evaluate(()=>learning.flush()),true);
    await other.keyboard.press("Escape");
    await other.click("#course");
    await next("Cochlear implants").click();
    await next("Speech processor").click();
    assert.equal(await other.evaluate(()=>learning.flush()),true);
    await p.keyboard.press("Escape");
    await p.click("#course");
    await p.getByText("1 of 4 lessons complete",{exact:true}).waitFor();
    await p.keyboard.press("Escape");
    await p.click("#progress");
    await p.getByText("Completed · 1 practiced of 3",{exact:true}).waitFor();
    await p.getByText(/1 completed sessions · 1 rounds practiced · 2 skipped/).waitFor();
    await other.keyboard.press("Escape");
    await other.click("#progress");
    await other.getByLabel(/Daily goal/).selectOption("15");
    assert.equal(await other.evaluate(()=>learning.flush()),true);
    await p.getByLabel(/Daily goal/).selectOption("5");
    assert.equal(await p.evaluate(()=>learning.flush()),false);
    await p.keyboard.press("Escape");
    await p.click("#progress");
    await p.getByText(/Another device saved newer progress/).waitFor();
    p.once("dialog",dialog=>dialog.accept());
    await Promise.all([p.waitForEvent("load"),button("Use saved account version").click()]);
    await p.click("#progress");
    await p.getByText(/1 \/ 15 rounds today/).waitFor();
    await p.getByText("Completed · 1 practiced of 3",{exact:true}).waitFor();
    console.log("Finished session, scores, lessons and stale-save recovery verified across two browsers");
    await p.route("**/api/progress",route=>route.abort("failed"),{times:1});
    await p.getByLabel(/Daily goal/).selectOption("20");
    assert.equal(await p.evaluate(()=>learning.flush()),false);
    await p.reload();
    await p.click("#progress");
    await p.getByText(/Account progress · synced/).waitFor();
    await other.keyboard.press("Escape");
    await other.click("#progress");
    await other.getByText(/1 \/ 20 rounds today/).waitFor();
    console.log("Pending edit after an interrupted save retried on reload");
    await other.close();
    console.log("Independent browser restored the account goal and unfinished session");
    await p.keyboard.press("Escape");
    await p.click("#social");
    await p.getByLabel("Your handle").fill("tester_"+Date.now());
    await button("Save profile").click();
    await button("+ Create").click();
    const caption="A caption "+Date.now();
    await p.getByLabel("Write a caption or describe the video").fill(caption);
    await button("Publish").click();
    await p.getByText(caption,{exact:true}).waitFor();
    await button("Like · 0").click();
    await button("Unlike · 1").waitFor();
    await p.reload();
    await p.click("#social");
    await button("Unlike · 1").waitFor();
    p.once("dialog",dialog=>dialog.accept());
    await button("Delete").click();
    await p.getByText("Nothing here yet.",{exact:true}).waitFor();
    console.log("Private social post and like persisted across reload, deletion verified");
    // Simulated GIS client handles display and callback only. Real signature checks run in Python.
    await p.route("**/api/google/start",r=>r.fulfill({json:{clientId:"test",nonce:"test-nonce"}}));
    await p.route("https://accounts.google.com/gsi/client",r=>r.fulfill({
      contentType:"application/javascript",body:`
      let settings;
      window.google={accounts:{id:{
        initialize(c){settings=c},
        renderButton(el){
          if(settings.nonce!=="test-nonce" || settings.client_id!=="test")throw Error("incorrect challenge");
          const button=document.createElement("button");
          button.textContent="Choose test account";
          button.onclick=()=>settings.callback({credential:"sample-token"});
          el.append(button)
        }
      }}};
      `
    }));
    let callbacks=0;
    await p.route("**/api/google/verify",r=>{
      assert.deepEqual(r.request().postDataJSON(),{credential:"sample-token"});
      callbacks++;
      return r.fulfill({json:{signedIn:true}});
    });
    await p.goto(url+"google.html#link");
    await button("Choose test account").click();
    await p.getByText(email,{exact:true}).waitFor();
    assert.equal(callbacks,1);
    console.log("Password signup, persistence, logout, login and simulated Google UI passed");
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
