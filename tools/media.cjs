module.exports = async function testVideo(browser,base){
  const assert=require("node:assert/strict");
  const fs=require("node:fs");
  const p=await browser.newPage({viewport:{width:390,height:800}});
  const uploads=[];
  p.on("request",req=>{if(req.method()==="POST")uploads.push(req.url())});
  try{
    await p.goto(base+"#subtitles");
    const file=process.env.MEDIA;
    if(file){
      await p.getByLabel("Choose media").setInputFiles(file);
    }else{
      // Exercise the editor deterministically even on workers without test media.
      await p.evaluate(()=>{
        const file=new Uint8Array(32044);
        const view=new DataView(file.buffer);
        const text=(offset,word)=>file.set(new TextEncoder().encode(word),offset);
        text(0,"RIFF");view.setUint32(4,32036,true);text(8,"WAVEfmt ");
        view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
        view.setUint32(24,16000,true);view.setUint32(28,32000,true);
        view.setUint16(32,2,true);view.setUint16(34,16,true);text(36,"data");
        view.setUint32(40,32000,true);
        for(let i=44;i<file.length;i+=2)view.setInt16(i,Math.sin(i*.05)*5000,true);
        window.Worker=class {
          postMessage({pcm}){queueMicrotask(()=>this.onmessage({data:pcm?{chunks:[{timestamp:[0,.9],text:"water"}]}:{ready:true}}))}
          terminate(){}
        };
        const dt=new DataTransfer();
        dt.items.add(new File([file],"test.wav",{type:"audio/wav"}));
        const input=document.querySelector("input[type=file]");
        input.files=dt.files;input.dispatchEvent(new Event("change"));
      });
    }
    await p.getByText("Create subtitles",{exact:true}).click();
    await p.getByText("Download SRT",{exact:true}).waitFor({timeout:150000});
    const edit=p.locator(".cue textarea").first();
    const text=await p.locator(".cue textarea").evaluateAll(fields=>fields.map(f=>f.value).join(" "));
    assert.match(text,/water/i);
    await edit.fill("Hello नमस्ते");
    for(const ext of ["SRT","VTT"]){
      const [download]=await Promise.all([p.waitForEvent("download"),p.getByText("Download "+ext).click()]);
      const content=fs.readFileSync(await download.path(),"utf8");
      assert.match(content,/Hello नमस्ते/);
      assert.match(content,ext==="SRT"?/00:00:\d\d,\d{3} --> /:/WEBVTT\n\n1\n00:00:\d\d\.\d{3} --> /);
    }
    assert.deepEqual(uploads,[]);
    console.log("Subtitle editing and downloads passed using",file?"local inference":"test cues");
  }catch(e){console.log((await p.locator("#body").innerText()).slice(-250));throw e}
  finally{await p.close()}
};
