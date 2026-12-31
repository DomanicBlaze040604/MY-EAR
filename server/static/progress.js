"use strict";
// Guest data stays on this device. Account data is isolated from guest storage.
const learning = (() => {
  const keys = {
    "myear.speech.sessions.v1":"speech", "myear.lessonAnswers.1":"signs", "myear.practice.v1":"lessons"
  };
  let doc, pending = Promise.resolve(), blocked = "", dirty = false;
  function pendingKey(owner) { return "myear.learning.pending." + owner; }
  function status() {
    if (!doc) return "Guest progress · only on this device";
    if (blocked) return blocked;
    return dirty ? "Saving to your account…" : "Account progress · synced";
  }
  function update() {
    for(const el of document.querySelectorAll(".learningStatus")) el.textContent = status();
  }
  function label() {
    const n=node("p",status());
    n.className="fine learningStatus";
    n.setAttribute("role","status");
    if (blocked && doc) {
      button("Download pending progress",()=> {
        const a=document.createElement("a");
        a.href=URL.createObjectURL(new Blob([JSON.stringify(doc.data)],{type:"application/json"}));
        a.download="my-ear-pending.json";
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),10000);
      });
      button("Use saved account version",()=>{
        if (!confirm("Discard pending changes on this device and load the saved version?")) return;
        localStorage.removeItem(pendingKey(doc.owner));
        location.reload();
      });
    }
  }
  function queue() {
    const current=doc;
    const serialized=JSON.stringify(current.data);
    if ((current.data.speech?.history.length||0)>200 || new Blob([serialized]).size>490000)
      throw Error("Account history full. Export your progress before clearing older sessions.");
    dirty=true;
    update();
    const key=pendingKey(current.owner);
    const stash=()=>localStorage.setItem(key,JSON.stringify(current));
    stash();
    pending=pending.then(async()=>{
      if (current!==doc || blocked) return;
      try {
        const result=await api("progress",{owner:current.owner,version:current.version,
          data:JSON.parse(serialized)});
        current.version=result.version;
        if (JSON.stringify(current.data)===serialized) {
          if (localStorage.getItem(key) && JSON.stringify(JSON.parse(localStorage.getItem(key)).data)===serialized)
            localStorage.removeItem(key);
          dirty=false;
        } else stash();
      } catch (error) {
        blocked="Pending on this device. " + error.message + " Reopen progress to retry.";
      }
      update();
    });
  }
  async function open() {
    await config;
    await pending;
    if (!signedIn) {
      if (doc && dirty) throw Error("Sign in again to sync your pending progress.");
      doc=null;
      blocked="";
      return;
    }
    const fresh=await api("progress");
    const saved=JSON.parse(localStorage.getItem(pendingKey(fresh.owner))||"null");
    doc=fresh;
    blocked="";
    dirty=false;
    if (saved?.owner===fresh.owner) {
      if (JSON.stringify(fresh.data)===JSON.stringify(saved.data)) {
        localStorage.removeItem(pendingKey(fresh.owner));
      } else {
        doc=saved;
        if (saved.version===fresh.version) queue();
        else {
          dirty=true;
          blocked="Another device saved newer progress. Your pending copy has not overwritten it.";
        }
      }
    }
  }
  function get(key) {
    return doc ? JSON.stringify(doc.data[keys[key]]) : localStorage.getItem(key);
  }
  function set(key, data) {
    if (!doc) {
      if (data===null) localStorage.removeItem(key);
      else localStorage.setItem(key,JSON.stringify(data));
      return;
    }
    if (blocked) throw Error(blocked);
    const old=doc.data[keys[key]];
    doc.data[keys[key]]=data;
    try {queue()} catch(e) {doc.data[keys[key]]=old; throw e}
  }
  function importGuest() {
    if (!doc || blocked) return;
    if (!confirm("Only import if this browser’s guest history belongs to you. Add its completed speech sessions and lesson results to this account?")) return;
    const guest=JSON.parse(localStorage.getItem("myear.speech.sessions.v1")||"null");
    const data=structuredClone(doc.data);
    if (guest) {
      data.speech ??= {lang:guest.lang,goal:guest.goal,history:[],active:null};
      const known=new Set(data.speech.history.map(s=>s.id));
      data.speech.history.push(...guest.history.filter(s=>!known.has(s.id)));
      data.speech.history.sort((a,b)=>a.finished.localeCompare(b.finished));
    }
    for(const [key,field] of Object.entries(keys)) if (field!=="speech")
      data[field]=Array.from(new Set([...data[field],...JSON.parse(localStorage.getItem(key)||"[]")]));
    const original=doc.data;
    doc.data=data;
    try {queue()} catch(e) {doc.data=original;throw e}
    return true;
  }
  return {get,set,open,label,importGuest,flush:async()=>{await pending;return !dirty},cloud:()=>!!doc};
})();
