// Real bundled tracker and WASM, synthetic camera, no permission or data writes on a real device.
const assert = require("node:assert/strict");
const {chromium}=require("playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||"/usr/bin/chromium",
    args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
  try {
    const p=await browser.newPage({viewport:{width:390,height:844}});
    const url=process.env.BASE||"http://localhost:3000/";
    const errors=[];
    p.on("pageerror",error=>errors.push(error.message));
    await p.goto(url+"#isl");
    await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    const manifest=await p.evaluate(async()=>{
      const icon=await fetch(document.querySelector('[rel="apple-touch-icon"]').href);
      if (!icon.ok || !icon.headers.get("content-type").startsWith("image/png")) throw Error("Home Screen icon missing");
      return (await fetch(document.querySelector('[rel="manifest"]').href)).json();
    });
    assert.equal(manifest.display,"standalone");
    assert.equal(manifest.start_url,"/");
    async function camera(){
      await p.getByRole("button",{name:"Start camera",exact:true}).click();
      await p.getByText("Camera ready. Tap Read one sign.").waitFor({timeout:55000});
      await p.getByRole("button",{name:"Read one sign",exact:true}).click();
      await p.getByText(/No clear match|Check the suggestions|Uncertain match/).waitFor();
      assert.equal(await p.getByLabel("Signed message").inputValue(),"");
      await p.getByRole("button",{name:"Stop camera",exact:true}).click();
    }
    async function sentences(){
      await p.keyboard.press("Escape");
      await p.locator("#conversation").click();
      await p.getByRole("button",{name:"Start camera",exact:true}).click();
      await p.getByText(/Ready. After the countdown/).waitFor({timeout:55000});
      await p.getByRole("button",{name:"Record sentence",exact:true}).click();
      await p.getByRole("button",{name:"Finish",exact:true}).click();
      await p.getByText(/No clear motion/).waitFor();
      assert.equal(await p.getByLabel("Signed turn").inputValue(),"");
      await p.getByRole("button",{name:"Stop camera",exact:true}).click();
    }
    await camera();
    await sentences();
    const cached=await p.evaluate(async()=>{
      const assets=[];
      for (const name of await caches.keys()) {
        for (const r of await (await caches.open(name)).keys()) assets.push(new URL(r.url).pathname);
      }
      return assets;
    });
    assert(cached.includes("/vendor/dist/gesture.task"));
    assert(cached.includes("/vendor/dist/pose.task"));
    assert(cached.includes("/sentences.json"));
    assert(cached.some(x=>x.endsWith(".wasm")));
    assert(!cached.some(x=>x.startsWith("/api/")));
    await p.context().setOffline(true);
    await p.reload();
    await camera();
    await sentences();
    assert.deepEqual(errors,[]);
    console.log("Home Screen metadata, camera capture and real tracker restart offline passed");
  } finally {await browser.close()}
})().catch(e=>{console.error(e); process.exitCode=1});
