"use strict";
(function speechGames(){
  const key = "myear.speech.sessions.v1";
  const skills = {
    echo: ["Speak and compare", "Listen to your recording and review how the phrase felt."],
    sound: ["Sound pairs", "Pick which of two similar words you hear."],
    order: ["Build a phrase", "Arrange the words and practice saying them aloud."],
    beat: ["Steady syllables", "Say a syllable on each tap at a comfortable pace."]
  };
  const packs = {
    en: {
      pairs: ["pin bin","ship sip","coat goat","cap cab","fan van","rice rise","light right","bat pat","seat sheet","ten den"],
      phrases: ["Please speak slowly","Can you repeat that","I would like water","Where is the bus","I need a break","My appointment is today","Please write it down","See you tomorrow","How much is this","Thank you for helping"],
      beats: ["pa pa pa","ma ma ma ma","ta ka ta ka","ba da ga","pa ta ka pa ta ka"]
    },
    hi: {
      pairs: ["बाल पाल","कल खल","ताल दाल","बात रात","बस दस","माल जाल","नाक नाग","साल शाल","पानी रानी","कल फल"],
      phrases: ["कृपया धीरे बोलिए","क्या आप फिर बोलेंगे","मुझे पानी चाहिए","बस कहाँ है","मुझे आराम चाहिए","आज मेरी मुलाकात है","कृपया लिख कर बताइए","कल फिर मिलेंगे","यह कितने का है","मदद के लिए धन्यवाद"],
      beats: ["पा पा पा","मा मा मा मा","ता का ता का","बा दा गा","पा ता का पा ता का"]
    }
  };
  function offset(n){
    const d = new Date();
    d.setHours(12,0,0,0);
    d.setDate(d.getDate()+n);
    return d;
  }
  function day(d=new Date()){
    return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  }
  function read(){
    return JSON.parse(learning.get(key) || "null") || {goal:5,lang:"en",history:[],active:null};
  }
  function write(state){
    learning.set(key,state);
  }
  function shuffle(items){
    const a = [...items];
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  function makeTasks(mode,lang,n){
    const pack = packs[lang];
    const decks = {sound:shuffle(pack.pairs),echo:shuffle(pack.phrases),order:shuffle(pack.phrases),beat:shuffle([...pack.beats,...pack.beats])};
    return Array.from({length:n},(_,i)=>{
      const type=mode==="mix"?["order","beat","sound","echo"][i%4]:mode;
      return {type,prompt:decks[type].pop(),choice:Math.floor(Math.random()*2)};
    });
  }
  function meter(value,max,label,parent=body){
    const bar=node("progress","",parent);
    bar.max=max; bar.value=Math.min(value,max);
    bar.setAttribute("aria-label",label);
  }
  function summary(state){
    const all=state.history.flatMap(s=>s.results).concat(state.active?.results||[]);
    const byDay=new Map();
    for(const r of all)if(r.rating!=="skip")byDay.set(r.day,(byDay.get(r.day)||0)+1);
    let streak=0;
    for(let n=byDay.has(day())?0:-1;byDay.has(day(offset(n)));n--)streak++;
    return {all,byDay,streak};
  }
  let release=()=>{};
  function cleanup(){release();release=()=>{};window.speechSynthesis?.cancel()}
  function panel(title){cleanup();show(title);modal.scrollTop=0}
  function launch(view){
    stopAudio();
    modal.removeEventListener("close",cleanup);
    modal.addEventListener("close",cleanup,{once:true});
    view();
  }
  function dashboard(){
    panel("My speech progress");
    learning.label();
    if (learning.cloud()) button("Import guest results",()=>{if(learning.importGuest())dashboard()});
    const state=read(), {all,byDay,streak}=summary(state);
    const done=byDay.get(day())||0;
    node("strong",done+" / "+state.goal+" rounds today · "+streak+" day streak");
    meter(done,state.goal,"Daily practice goal");
    const graph=node("div","");graph.className="week";
    for(let i=-6;i<=0;i++){
      const date=offset(i),count=byDay.get(day(date))||0;
      const tile=node("div",date.toLocaleDateString("en-IN",{weekday:"short"}),graph);
      node("b",String(count),tile);
      tile.setAttribute("aria-label",day(date)+": "+count+" rounds");
      if(count>=state.goal)tile.className="met";
    }
    node("p",state.history.filter(s=>s.complete).length+" completed sessions · "+all.filter(r=>r.rating!=="skip").length+" rounds practiced · "+all.filter(r=>r.rating==="skip").length+" skipped");
    const goal=node("select","",node("label","Daily goal "));
    for(const n of [3,5,10,15,20])node("option",n+" rounds",goal).value=n;
    goal.value=state.goal;
    goal.onchange=safe(()=>{write({...read(),goal:Number(goal.value)});dashboard()});
    node("h3","Progress by skill");
    for(const [type,[name]] of Object.entries(skills)){
      const attempts=all.filter(r=>r.type===type&&r.rating!=="skip");
      const tally=items=>items.filter(r=>r.rating==="met").length;
      const wins=tally(attempts);
      const box=node("div","");box.className="skill";
      node("strong",name,box);
      const unit=type==="echo"?"self-rated comfortable":type==="beat"?"steady taps":"correct";
      node("p",attempts.length?wins+" of "+attempts.length+" "+unit:"No rounds yet",box);
      if(attempts.length)meter(wins,attempts.length,name,box);
      if(attempts.length>=10)node("small","Last five · "+tally(attempts.slice(-5))+"/5. Previous five · "+tally(attempts.slice(-10,-5))+"/5.",box);
    }
    node("p","Streaks count consecutive local days with at least one practiced round. These are game results and self-ratings. They cannot assess speech or hearing ability.");
    if(state.active)button("Resume session",play);
    button("Choose a game",menu);
    node("h3","Session history");
    if(!state.history.length)node("p","Finish a session to see its results here.");
    for(const s of state.history.slice(-10).reverse()){
      const box=node("div","");box.className="skill";
      node("strong",s.finished+" · "+(s.mode==="mix"?"Mixed":skills[s.mode][0])+" · "+(s.lang==="hi"?"हिन्दी":"English"),box);
      node("p",(s.complete?"Completed":"Ended early")+" · "+s.results.filter(r=>r.rating!=="skip").length+" practiced of "+s.tasks.length,box);
      const retry=s.tasks.filter((_,i)=>s.results[i]?.rating!=="met");
      if(retry.length&&!state.active)button("Retry "+retry.length+" rounds",()=>begin(s.mode,s.lang,retry),box);
    }
    button("Export progress",()=>{
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([JSON.stringify(read(),null,2)],{type:"application/json"}));
      a.download="my-ear-progress-"+day()+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);
    });
    button("Clear speech progress",()=>{if(confirm("Erase the speech sessions, goal and history shown here? This also clears synced speech results for a signed-in account.")){learning.set(key,null);dashboard()}});
  }
  function begin(mode,lang,tasks){
    const state=read();
    if(state.active)throw Error("Resume the saved session first.");
    if (learning.cloud() && state.history.length>=200)
      throw Error("Account history full. Export and clear speech progress before starting again.");
    state.lang=lang;
    state.active={id:crypto.randomUUID(),mode,lang,tasks,started:day(),results:[]};
    write(state);play();
  }
  function menu(){
    panel("Speech games");
    const state=read();
    node("p",(summary(state).byDay.get(day())||0)+" / "+state.goal+" rounds today. Take breaks whenever you need to.");
    learning.label();
    node("p","Speech results and goals sync when signed in. Guest results stay in this browser. Audio stays in memory until you leave a round.").className="fine";
    button("My progress",dashboard);
    if(state.active){
      node("h3","Saved session · "+state.active.results.length+" / "+state.active.tasks.length);
      button("Resume session",play).className="primary";
      button("Finish early",()=>finish(state.active));
      return;
    }
    const lang=node("select","");lang.setAttribute("aria-label","Game language");
    node("option","English",lang).value="en";node("option","हिन्दी",lang).value="hi";lang.value=state.lang;
    const count=node("select","");count.setAttribute("aria-label","Session length");
    for(const n of [3,5,8,10])node("option",n+" rounds",count).value=n;
    count.value=5;
    const start=mode=>()=>begin(mode,lang.value,makeTasks(mode,lang.value,Number(count.value)));
    button("Mixed session",start("mix")).className="primary";
    for(const [id,[name,desc]] of Object.entries(skills)){
      const box=node("div","");box.className="skill";button(name,start(id),box);node("p",desc,box);
    }
  }
  function current(s){
    const state=read();
    if(state.active?.id!==s.id||state.active.results.length!==s.results.length)throw Error("Progress changed in another tab. Reopen Speech games.");
    return state;
  }
  function finish(s){
    const state=current(s);
    const tried=s.results.filter(r=>r.rating!=="skip").length;
    const ended={...s,finished:day(),complete:tried>0&&s.results.length===s.tasks.length};
    if(s.results.length)state.history.push(ended);
    state.active=null;write(state);
    panel(ended.complete?"Session complete":"Session ended");
    node("p",tried+" rounds practiced · "+(s.results.length-tried)+" skipped");
    for(const [i,r] of s.results.entries())node("p",(i+1)+". "+skills[r.type][0]+" · "+r.detail);
    button("View progress",dashboard).className="primary";button("Play again",menu);
  }
  function play(){
    const s=read().active;if(!s)return menu();
    const i=s.results.length;
    if(i===s.tasks.length)return finish(s);
    const {type,prompt,choice}=s.tasks[i];
    panel(skills[type][0]);
    node("small","Round "+(i+1)+" of "+s.tasks.length+" · "+(s.lang==="en"?"English":"हिन्दी"));
    meter(i,s.tasks.length,"Session progress");
    const stage=node("div",""),footer=node("div","");
    const feedback=node("p","",stage);feedback.setAttribute("role","status");
    function record(rating,detail){
      if(!stage.isConnected||stage.dataset.finished)return;
      const state=current(s);
      state.active.results.push({day:day(),type,rating,detail});write(state);
      stage.dataset.finished="yes";cleanup();stage.replaceChildren();footer.replaceChildren();
      const msg=node("p",detail,stage);msg.setAttribute("role","status");msg.className="target";
      button(i===s.tasks.length-1?"See session results":"Next round",play,stage).className="primary";
      button("Pause session",menu,stage);
    }
    const target=value=>{const t=node("p",value,stage);t.lang=s.lang;t.className="target";return t};
    const hear=value=>button("Hear example",()=>readAloud(value),stage);
    const words=prompt.split(" ");
    if(type==="order"){
      node("p","Select the words in order. Say the phrase aloud when ready.",stage);
      const answer=target("…"),wordBox=node("div","",stage),selected=[];
      const order=shuffle(words);
      if(order.join(" ")===prompt)order.push(order.shift());
      for(const word of order){
        const b=button(word,()=>{b.disabled=true;selected.push(b);answer.textContent=selected.map(t=>t.textContent).join(" ");check.disabled=selected.length!==words.length},wordBox);
      }
      button("Undo",()=>{const last=selected.pop();if(last)last.disabled=false;answer.textContent=selected.map(t=>t.textContent).join(" ")||"…";check.disabled=true},stage);
      hear(prompt);
      const check=button("Check phrase",()=>{const ok=answer.textContent===prompt;record(ok?"met":"review",(ok?"Correct · ":"Practice again · ")+prompt)},stage);check.disabled=true;
    }else if(type==="sound"){
      node("p","Listen for the word, then select it. Reveal the word for visual practice if needed.",stage);
      const expected=words[choice];
      button("Play word",()=>{readAloud(expected);for(const el of choices.children)el.disabled=false},stage).className="primary";
      const choices=node("div","",stage);
      for(const word of words)button(word,()=>{const ok=word===expected;record(ok?"met":"review",(ok?"Correct · ":"The word was · ")+expected)},choices).disabled=true;
      button("Reveal word",()=>record("skip","Visual review · "+expected),stage);
    }else if(type==="beat"){
      node("p","Say one syllable per tap. Only the timing of your taps is measured. Keep each interval within 25% of your average.",stage);
      target(words.join(" · "));hear(words.join(", "));
      let taps=[];
      button("Tap beat",()=>{
        const time=performance.now();
        if(taps.length&&time-taps.at(-1)<150)return;
        taps.push(time);feedback.textContent=taps.length+" of "+words.length;
        if(taps.length===words.length){
          const spaces=taps.slice(1).map((v,i)=>v-taps[i]);
          const avg=(time-taps[0])/spaces.length;
          const ok=spaces.every(v=>Math.abs(v-avg)/avg<=.25);
          record(ok?"met":"review",(ok?"Steady taps":"Try a steadier rhythm")+" · "+Math.round(avg)+" ms per beat");
        }
      },stage).className="primary";
      button("Restart rhythm",()=>{taps=[];feedback.textContent="Ready"},stage);
    }else{
      target(prompt);
      node("p","Record and listen back. Rate how it felt. The rating is yours.",stage);
      let stream,recorder,url,timer,disposed=false;
      const playback=node("audio","",stage);playback.controls=true;playback.hidden=true;
      const review=node("div","",stage);
      function stop(){
        clearTimeout(timer);
        if(recorder?.state==="recording")recorder.stop();
        stream?.getTracks().forEach(t=>t.stop());
      }
      release=()=>{disposed=true;stop();playback.pause();if(url)URL.revokeObjectURL(url)};
      const listen=hear(prompt);
      const toggle=button("Record phrase",async()=>{
        if(recorder?.state==="recording"){stop();return}
        window.speechSynthesis?.cancel();toggle.disabled=true;playback.pause();
        try{
          stream=await navigator.mediaDevices.getUserMedia({audio:true});
          if(disposed||!stage.isConnected)return stop();
          const parts=[];
          recorder=new MediaRecorder(stream);
          recorder.ondataavailable=e=>parts.push(e.data);
          recorder.onstop=()=>{
            if(disposed)return;
            stop();listen.disabled=false;
            if(url)URL.revokeObjectURL(url);
            const blob=new Blob(parts,{type:recorder.mimeType});url=URL.createObjectURL(blob);
            playback.src=url;playback.hidden=false;toggle.textContent="Record again";
            feedback.textContent="Play it back, then rate your practice.";
            review.replaceChildren();
            button("Felt comfortable",()=>record("met","Self-rated comfortable · "+prompt),review);
            button("Needs more practice",()=>record("review","Self-rated for review · "+prompt),review);
          };
          recorder.start();review.replaceChildren();timer=setTimeout(stop,15000);
          listen.disabled=true;toggle.textContent="Stop recording";feedback.textContent="Recording · up to 15 seconds";
        }catch(e){stop();throw Error("Allow microphone access or skip this round.")}
        finally{toggle.disabled=false}
      },stage);
    }
    button("Skip round",()=>record("skip","Skipped"),footer);
    button("Pause session",menu,footer);
  }
  const enterGame = view => safe(async()=>{await learning.open();launch(view)});
  $("sessions").onclick=enterGame(menu);$("progress").onclick=enterGame(dashboard);
  if(location.hash==="#practice")$("sessions").click();
  if(location.hash==="#progress")$("progress").click();
})();
