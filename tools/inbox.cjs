// Local demo only. Never send messages to real members.
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const base=process.env.BASE||"http://localhost:3000/";
assert.equal(new URL(base).hostname,"localhost");
const btn=(p,name)=>p.getByRole("button",{name,exact:true});
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME||"/usr/bin/chromium"});
  try {
    const setup=async handle=>{
      const p=await browser.newPage({viewport:{width:375,height:812}});
      const config=await (await p.request.get(base+"api/config")).json();
      assert.equal(config.demo,true);
      const post=async(path,data)=>{
        const r=await p.request.post(base+"api/"+path,{data});
        assert(r.ok(),path+" "+r.status());
        return r.json();
      };
      await post("auth/register",{email:handle+"@example.org",password:"local_inbox_example"});
      const profile=await post("social/profile",{handle,private:false});
      p.on("dialog",d=>d.accept());
      return {p,profile,post};
    };
    const id=Date.now();
    const a=await setup("a"+id), b=await setup("b"+id);
    for(const [x,y] of [[a,b],[b,a]])
      await x.post("social/action",{action:"follow",target:y.profile.id});
    await a.post("social/publish",{kind:"message",peer:b.profile.id,body:"Meeting today?"});
    const conversation=async(x,y)=>{
      if(x.p.url()==="about:blank")await x.p.goto(base+"#social");
      else {
        await x.p.keyboard.press("Escape");
        await x.p.click("#social");
      }
      await btn(x.p,"Inbox").click();
      await btn(x.p,"@"+y.profile.handle).click();
      await x.p.getByLabel("Private message").waitFor();
    };
    await conversation(a,b);
    await btn(a.p,"Invite to video call").click();
    await a.p.getByLabel("Guest link").waitFor();
    await conversation(b,a);
    await btn(b.p,"Join video call").click();
    await b.p.getByText("Personal video call",{exact:true}).waitFor();
    await conversation(a,b);
    await btn(a.p,"Start group caption room").click();
    await a.p.locator("#roomView").waitFor();
    await conversation(b,a);
    await btn(b.p,"Join caption room").click();
    await b.p.locator("#roomView").waitFor();
    assert.equal(new URL(b.p.url()).hash,new URL(a.p.url()).hash);
    console.log("Two mutuals opened the same caption room and both video call lobbies through Inbox");
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
