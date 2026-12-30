"use strict";
(function localAudio(){
  const rate=16000;
  function timestamp(seconds,delimiter="."){
    const total=Math.round(seconds*1000);
    const pad=(i,l=2)=>String(i).padStart(l,"0");
    return pad(Math.floor(total/3600000))+":"+pad(Math.floor(total/60000)%60)+":"+pad(Math.floor(total/1000)%60)+delimiter+pad(total%1000,3);
  }
  const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  function serialize(rows,vtt){
    const t=s=>timestamp(s,vtt?".":",");
    return (vtt?"WEBVTT\n\n":"")+rows.filter(r=>r.text.trim()).map((r,i)=>{
      const text=escape(r.text.trim().replace(/\s+/g," "));
      return (i+1)+"\n"+t(r.start)+" --> "+t(r.end)+"\n"+text+"\n\n";
    }).join("");
  }
  function engine(progress){
    const worker=new Worker("/speech-worker.js",{type:"module"});
    let rejectCurrent;
    return {
      run(pcm,lang){
        return new Promise((resolve,reject)=>{
          rejectCurrent=reject;
          worker.onerror=()=>reject(Error("Speech model unavailable. Check browser support and connection."));
          worker.onmessage=({data})=>{
            if(data.progress)return progress(data.progress);
            if(data.error)reject(Error(data.error));else resolve(data);
          };
          worker.postMessage({pcm,lang},pcm?[pcm.buffer]:[]);
        });
      },
      stop(){worker.terminate();rejectCurrent?.(Error("Stopped"))}
    };
  }
  // Pick the quietest 50 ms in the last four seconds of a 24 second window.
  function boundary(samples,from){
    const end=from+24*rate;
    if(end>=samples.length)return samples.length;
    let best=Infinity,offset=end;
    for(let i=end-4*rate;i<end;i+=800){
      let power=0;
      for(let j=i;j<i+800;j++)power+=samples[j]**2;
      if(power<best){best=power;offset=i+400;}
    }
    return offset;
  }
  function segments(output,start,end,speaker){
    const chunks=output.chunks?.length?output.chunks:[{text:output.text,timestamp:[0,null]}];
    return chunks.flatMap(c=>{
      const text=c.text.trim();
      const a=Math.max(start,start+(c.timestamp[0]||0));
      const b=c.timestamp[1]==null?end:Math.min(end,start+c.timestamp[1]);
      return text&&b>a?[{start:a,end:b,text:speaker?speaker+" · "+text:text}]:[];
    });
  }
  function open(){
    stopAudio();
    show("Video subtitles");
    node("p","Choose an audio or video file you have permission to caption. Your file stays here. The first run downloads about 65 MB of speech software. Check the results before sharing.");
    const input=node("input","");
    input.type="file";input.accept="audio/*,video/*";input.setAttribute("aria-label","Choose media");
    const media=node("video","");
    media.hidden=true;media.controls=true;media.playsInline=true;media.style.width="100%";
    const lang=node("select","");
    lang.setAttribute("aria-label","Transcription language");
    for(const [value,label] of [["auto","Auto · Hindi / English"],["hi","हिन्दी"],["en","English"]])node("option",label,lang).value=value;
    const stereo=node("label"," Label two separate speakers by left and right channel");
    const split=document.createElement("input");
    split.type="checkbox";split.style.width="auto";stereo.prepend(split);
    node("p","Enable speaker labels only for recordings with one person per channel. Up to 10 minutes and 120 MB.").className="fine";
    const status=node("p","");status.setAttribute("role","status");
    const progress=node("progress","");progress.hidden=true;
    const begin=button("Create subtitles",run);begin.className="primary";
    const cancel=button("Cancel transcription",()=>{reset();status.textContent="Stopped. You can choose another file."});
    const controls=node("div",""),editor=node("div","");
    let url,job,rows=[],generation=0,track;
    function reset(){
      generation++;
      job?.stop();job=null;
      progress.hidden=cancel.hidden=true;
      input.disabled=split.disabled=lang.disabled=false;
      begin.disabled=!input.files.length;
    }
    reset();
    function clear(){
      media.pause();
      if(url)URL.revokeObjectURL(url);
      media.removeAttribute("src");media.load();
      if(track)for(const cue of Array.from(track.cues))track.removeCue(cue);
      rows=[];editor.replaceChildren();controls.replaceChildren();
    }
    modal.addEventListener("close",()=>{reset();clear()},{once:true});
    input.onchange=()=>{
      reset();clear();status.textContent="";
      const file=input.files[0];media.hidden=!file;
      if(!file)return;
      if(file.size>120*1024*1024){begin.disabled=true;status.textContent="Choose a file smaller than 120 MB.";return;}
      url=URL.createObjectURL(file);media.src=url;
      media.onloadedmetadata=()=>{if(media.duration>600){begin.disabled=true;status.textContent="Choose a clip up to 10 minutes."}};
    };
    function download(vtt){
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([serialize(rows,vtt)],{type:vtt?"text/vtt":"application/x-subrip"}));
      a.download="MY-EAR."+(vtt?"vtt":"srt");a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    }
    function render(){
      rows.sort((a,b)=>a.start-b.start);
      status.textContent=rows.length?rows.length+" captions · edit any line or select a timestamp to review.":"No speech detected. Try another language or file.";
      if(!rows.length)return;
      track??=media.addTextTrack("captions","MY-EAR");
      track.mode="showing";
      button("Download SRT",()=>download(false),controls);
      button("Download VTT",()=>download(true),controls);
      for(const r of rows){
        const row=node("div","",editor);row.className="cue";
        button(timestamp(r.start).slice(0,8),()=>{media.currentTime=r.start;return media.play()},row);
        const edit=node("textarea","",row);edit.rows=2;edit.value=r.text;edit.setAttribute("aria-label","Caption at "+timestamp(r.start));
        const cue=new VTTCue(r.start,r.end,"");track.addCue(cue);
        edit.oninput=()=>{r.text=edit.value;cue.text=escape(r.text)};
        edit.oninput();
      }
    }
    async function run(){
      const id=++generation;
      const file=input.files[0];
      if(!file||file.size>120*1024*1024||media.duration>600)throw Error("Choose a clip up to 10 minutes and 120 MB.");
      if(rows.length&&!confirm("Replace your edited captions?"))return;
      if(track)for(const cue of Array.from(track.cues))track.removeCue(cue);
      input.disabled=split.disabled=lang.disabled=begin.disabled=true;
      progress.hidden=cancel.hidden=false;
      progress.removeAttribute("value");
      rows=[];editor.replaceChildren();controls.replaceChildren();
      status.textContent="Reading audio…";
      try{
        let audio;
        try{audio=await new OfflineAudioContext(1,1,rate).decodeAudioData(await file.arrayBuffer())}
        catch{throw Error("Cannot decode this audio track. Try WAV, MP3, WebM or MP4 with supported audio.")}
        if(generation!==id)return;
        if(audio.duration>600)throw Error("Choose a shorter file.");
        if(split.checked&&audio.numberOfChannels!==2)throw Error("Separate speakers requires a stereo recording.");
        const channels=split.checked?2:1;
        job=engine(message=>{status.textContent=message});
        status.textContent="Preparing speech model…";await job.run();
        progress.max=channels*audio.length;
        for(let ch=0;ch<channels;ch++){
          const samples=audio.getChannelData(ch).slice();
          if(!split.checked&&audio.numberOfChannels>1){
            for(let i=1;i<audio.numberOfChannels;i++){
              const other=audio.getChannelData(i);
              for(let n=0;n<samples.length;n++)samples[n]+=other[n];
            }
            for(let n=0;n<samples.length;n++)samples[n]/=audio.numberOfChannels;
          }
          for(let pos=0;pos<samples.length;){
            const end=boundary(samples,pos),pcm=samples.slice(pos,end);
            status.textContent="Transcribing "+timestamp(pos/rate).slice(0,8)+" of "+timestamp(audio.duration).slice(0,8);
            if(pcm.some(v=>Math.abs(v)>.005)){
              const output=await job.run(pcm,lang.value);
              if(generation!==id)return;
              rows.push(...segments(output,pos/rate,end/rate,split.checked?"Speaker "+(ch+1):""));
            }
            pos=end;progress.value=audio.length*ch+pos;
          }
        }
        render();
      }catch(e){if(generation===id)status.textContent=e.message;}
      finally{if(generation===id)reset()}
    }
  }
  $("subtitles").onclick=safe(open);
  if(location.hash==="#subtitles")open();
  window.startLocalCaptions=async function(tab){
    if(mic)return;
    if(!confirm("Local Hindi and English detection downloads about 65 MB once. Recognized phrases are shared with the room. Do all speakers agree?"))return;
    const control=$(tab?"meeting":"listen"),other=$(tab?"listen":"meeting");
    let active=true,stream,ctx,source,processor,model,busy=false,quiet=0,talking=false,frames=[],queue=[];
    const label=control.textContent;
    const status=s=>{if(active)$("partial").textContent=s};
    function stop(){
      if(!active)return;
      active=false;mic=null;queue=[];frames=[];
      model?.stop();processor?.disconnect();source?.disconnect();
      stream?.getTracks().forEach(t=>t.stop());ctx?.close().catch(()=>{});
      other.disabled=false;control.textContent=label;$("language").disabled=false;
      $("partial").textContent="";
    }
    async function drain(){
      if(busy||!active)return;
      busy=true;
      try{
        while(active&&queue.length){
          status("Recognizing speech on this device…");
          const {text}=await model.run(queue.shift(),"auto");
          if(!active)return;
          let final=text.trim();
          for(const rule of $("vocab").value.split("\n")){
            const [from,to]=rule.split("=");
            if(from&&to)final=final.replaceAll(from,to);
          }
          if(final)await send(final.slice(0,500));
        }
        status("Listening · Hindi / English");
      }catch(e){if(active){stop();inform(e.message)}}
      finally{busy=false}
    }
    function receive({data}){
      if(!active)return;
      let power=0;for(const x of data)power+=x*x;
      const voiced=Math.sqrt(power/data.length)>.012;
      frames.push(data);
      if(voiced){talking=true;quiet=0}else quiet++;
      if(!talking){frames=frames.slice(-3);return;}
      if(frames.length<100&&quiet<7)return;
      if(queue.length>=3){stop();inform("This device cannot keep up. Switch to Hindi or English speech recognition.");return;}
      if(frames.length>=10){
        const samples=new Float32Array(frames.length*1600);
        frames.forEach((part,i)=>samples.set(part,i*1600));queue.push(samples);drain();
      }
      frames=[];quiet=0;talking=false;
    }
    mic={stop,abort:stop};other.disabled=true;$("language").disabled=true;control.textContent="Stop local captions";
    try{
      ctx=new AudioContext({sampleRate:rate});
      stream=await (tab?navigator.mediaDevices.getDisplayMedia({audio:true,video:true}):navigator.mediaDevices.getUserMedia({audio:true}));
      stream.getVideoTracks().forEach(t=>t.stop());
      if(!active){stream.getTracks().forEach(t=>t.stop());return}
      if(!stream.getAudioTracks().length)throw Error("Enable audio when choosing a tab.");
      stream.getAudioTracks()[0].onended=stop;
      status("Preparing local speech model…");
      model=engine(status);
      await Promise.all([ctx.audioWorklet.addModule("/pcm.js"),model.run(),ctx.resume()]);
      if(!active)return;
      source=ctx.createMediaStreamSource(stream);processor=new AudioWorkletNode(ctx,"mic-chunks");
      processor.port.onmessage=receive;
      source.connect(processor).connect(ctx.destination);status("Listening · Hindi / English");
    }catch(e){if(active){stop();throw e}}
  };
})();
