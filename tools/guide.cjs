const assert = require("node:assert/strict");

module.exports = async function guideChecks(browser, base) {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({viewport:{width, height:830}, reducedMotion:"reduce"});
    const errors = [], posts = [];
    page.on("console",msg=>{if(msg.text().startsWith("Layout change")) console.log(msg.text())});
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => {if(r.method()==="POST")posts.push(r.url())});
    page.setDefaultTimeout(5500);
    const guide=page.locator("#guide");
    const click = name=>guide.getByRole("button",{name,exact:true}).click();
    try {
      await page.addInitScript(()=>{
        window.requested=0;
        window.pageShifts=0;
        if (PerformanceObserver.supportedEntryTypes.includes("layout-shift")) {
          new PerformanceObserver(entries=>{
            for(const entry of entries.getEntries()) {
              if(!entry.hadRecentInput){
                window.pageShifts+=entry.value;
                console.info("Layout change",entry.value,entry.sources.map(s=>s.node?.id||s.node?.tagName).join(","));
              }
            }
          }).observe({type:"layout-shift",buffered:true});
        }
        for(const method of ["getUserMedia","getDisplayMedia"])
          navigator.mediaDevices[method]=async()=>{window.requested++;throw Error("No consent")};
      });
      await page.goto(base);
      await page.evaluate(async()=>{await document.fonts.ready;await document.querySelector(".preview img").decode()});
      await page.waitForTimeout(250);
      await page.locator(".logo img").evaluate(image=>image.decode());
      assert.equal(await page.locator(".footBrand img").getAttribute("src"),"/my-ear.svg");
      assert.equal(await page.locator('link[rel="icon"]').getAttribute("href"),"/my-ear.svg");
      const shift=await page.evaluate(()=>window.pageShifts);
      assert.ok(shift<.01,"Unexpected landing-page shift "+shift);
      console.log("Landing shift at",width,shift);
      await page.goto(base+"?tour=1#guide");
      assert.equal(await guide.locator(".guideMatches button").count(),34);
      assert.equal(await guide.locator(".guideMatches button").filter({hasText:"MY-EAR Social"}).count(),1);
      const input=guide.locator("input");
      await input.fill("How do I play speech games?");
      await input.press("Enter");
      assert.equal(await guide.locator("h2").innerText(),"Play speech games");
      await click("हिन्दी");
      assert.equal(await guide.locator("h2").innerText(),"बोलने के खेल");
      await click("सभी विषय");
      await input.fill("बैटरी");
      await input.press("Enter");
      assert.equal(await guide.locator("h2").innerText(),"श्रवण यंत्र की मदद");
      await click("English");
      await page.keyboard.press("Escape");
      assert.equal(await page.evaluate(()=>document.activeElement.id),"askMitra");
      await page.click("#tourStart");
      await click("Next step");
      await page.keyboard.press("Escape");
      await page.reload();
      await click("Resume at 2");
      await click("Back");
      async function tour(count) {
        for (let n=1;n<=count;n++) {
          const dims = await page.evaluate(()=>{
            const target=document.querySelector(".mitraSpot");
            if (!target) return null;
            const a=target.getBoundingClientRect(),b=document.getElementById("guide").getBoundingClientRect();
            return [target.id, a.width>0 && a.height>0 && a.top<innerHeight && a.bottom>0,
              a.bottom<=b.top||a.right<=b.left||a.left>=b.right||a.top>=b.bottom,
              document.documentElement.scrollWidth<=innerWidth+1];
          });
          assert.ok(dims && dims[1] && dims[3],JSON.stringify({width,n,dims}));
          if (width<860) assert.ok(dims[2],JSON.stringify({width,n,dims}));
          await click(n===count?"Finish":"Next step");
        }
        await click("Explore on my own");
        assert.equal(await page.locator(".mitraSpot").count(),0);
      }
      await tour(34);
      assert.deepEqual(posts,[]);
      await page.click("#askMitra");
      await input.fill("speech games");
      await input.press("Enter");
      await click("Open tool");
      await page.locator("#modal[open]").waitFor();
      assert.equal(await page.locator("#title").innerText(),"Speech games");
      await page.keyboard.press("Escape");
      for (const phone of [320,375,390,430,768,1024,1280]) {
        await page.setViewportSize({width:phone,height:844});
        await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
        await page.locator("#footGuide #askMitra").waitFor();
        const bounds=await page.evaluate(()=>{
          const dial=document.querySelector(".dial112").getBoundingClientRect();
          const guide=document.querySelector("#askMitra").getBoundingClientRect();
          const links=[...document.querySelectorAll("#resources a,#pageEnd a")];
          return [document.documentElement.scrollWidth<=innerWidth+1,guide.top>=dial.bottom,
            links.every(a=>a.clientHeight>=44 && a.scrollWidth<=a.clientWidth+1),guide.right<=innerWidth];
        });
        assert.ok(bounds.every(Boolean),JSON.stringify({phone,bounds}));
      }
      await page.setViewportSize({width,height:830});
      await page.locator(".backTop").click();
      await page.locator(".hero .create").click();
      await page.locator("#roomView").waitFor();
      await page.click("#askMitra");
      assert.equal(await guide.locator(".guideMatches button").count(),14);
      await click("Start walkthrough");
      await tour(14);
      assert.equal(await page.evaluate(()=>window.requested),0);
      assert.deepEqual(errors,[]);
      assert.ok(posts.every(s=>/\/api\/(rooms|read)$/.test(s)));
      console.log("Mitra walkthrough and search passed at",width);
    } catch(e) {
      console.error(width,errors,(await guide.innerText()).slice(0,220));
      throw e;
    } finally {await page.close()}
  }
};
