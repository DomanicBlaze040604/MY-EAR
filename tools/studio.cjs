module.exports = async function testStudio(browser,base){
  const assert=require("node:assert/strict");
  const p=await browser.newPage({viewport:{width:390,height:850}});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  const click=name=>p.getByRole("button",{name,exact:true}).click();
  const visible=s=>p.getByText(s,{exact:true}).waitFor();
  const data=()=>p.evaluate(()=>JSON.parse(localStorage.getItem("myear.speech.sessions.v1")));
  try{
    await p.goto(base+"#practice");
    await p.getByLabel("Game language").selectOption("hi");
    await p.getByLabel("Session length").selectOption("3");
    await click("Build a phrase");
    const s=await data();
    for(const w of s.active.tasks[0].prompt.split(" "))await click(w);
    await click("Check phrase");await click("Pause session");
    await p.reload();await click("Resume session");await click("Skip round");await click("Next round");await click("Skip round");await click("See session results");
    await click("View progress");await visible("1 / 5 rounds today · 1 day streak");
    await p.getByLabel("Daily goal").selectOption("3");
    await click("Retry 2 rounds");
    await click("Pause session");await click("Finish early");await click("Play again");
    await click("Speak and compare");
    await click("Record phrase");await p.waitForTimeout(600);await click("Stop recording");
    await p.waitForFunction(()=>document.querySelector("audio")?.readyState>0);
    await click("Felt comfortable");await click("Pause session");await click("Finish early");await click("Play again");
    await click("Sound pairs");
    await p.evaluate(()=>{window.readAloud=word=>window.testWord=word});
    await click("Play word");await click(await p.evaluate(()=>window.testWord));await click("Pause session");await click("Finish early");await click("Play again");
    await click("Steady syllables");
    await p.evaluate(async n=>{
      const tap=[...document.querySelectorAll("#body button")].find(b=>b.textContent==="Tap beat");
      for(let i=0;i<n;i++){tap.click();await new Promise(r=>setTimeout(r,300))}
    },(await data()).active.tasks[0].prompt.split(" ").length);
    await click("Pause session");await click("Finish early");await click("View progress");
    await visible("4 / 3 rounds today · 1 day streak");
    const [dl]=await Promise.all([p.waitForEvent("download"),click("Export progress")]);
    const result=JSON.parse(require("fs").readFileSync(await dl.path(),"utf8"));
    assert.equal(result.history.length,4);
    assert.deepEqual(result.history[0].results.map(r=>r.rating),["met","skip","skip"]);
    assert.equal(result.history[1].results[0].rating,"met");
    assert.equal(result.history[2].results[0].rating,"met");
    assert.ok(!JSON.stringify(result).includes("blob:"));
    p.once("dialog",d=>d.accept());await click("Clear speech progress");
    assert.equal(await data(),null);
    assert.deepEqual(errors,[]);console.log("Speech games, saved session, retry, goal, streak, export and reset passed");
  }catch(e){console.log((await p.locator("#body").innerText()).slice(-350));throw e}
  finally{await p.close()}
};
