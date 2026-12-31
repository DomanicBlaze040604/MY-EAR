"use strict";
(() => {
  let self, ticket = 0;
  const social = (path,data)=>api("social/"+path,data);
  const profile = () => self.profile;
  const title = text => node("h3",text);
  const hint = text => node("p",text).className = "fine";
  function field(tag,name,max,container=body) {
    const el=node(tag,"",container);
    el.setAttribute("aria-label",name);
    el.placeholder=name; el.maxLength=max;
    return el;
  }
  function begin(label) {
    ++ticket;
    show(label);
    modal.scrollTop=0;
    const bar=node("nav","");
    bar.setAttribute("aria-label","Social navigation");
    bar.className="socialNav";
    for(const [name,go] of [
      ["Feed",()=>feed("discover")],["Following",()=>feed("following")],
      ["Stories",()=>feed("stories")],["Clips",()=>feed("clips")],
      ["People",()=>people()],["Activity",activity],["Saved",()=>feed("saved")],
      ["Profile",()=>feed("profile",profile().id)],["+ Create",compose]
    ]) {
      const b=button(name,go,bar);
      if(name===label) b.setAttribute("aria-current","page");
      if(name==="+ Create") b.className="primary";
    }
    if(self.admin) button("Reports",()=>feed("reports"),bar);
    return ticket;
  }
  const stamp=t=>new Date(t*1000).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"});
  const valid = n => modal.open && n===ticket;
  function action(name,act,target,el,refresh,question) {
    return button(name,async e=>{
      if (question && !confirm(question)) return;
      const b=e.currentTarget;
      b.disabled=true;
      try {
        await social("action",{action:act,target});
        if (b.isConnected && modal.open) await refresh();
      } finally {b.disabled=false}
    },el);
  }
  function edit(post) {
    ++ticket;
    show(profile()?"Edit social profile":"Join MY-EAR Social");
    hint("Choose a public handle. Your bio and handle are visible to other members. Keep medical and contact details private.");
    const handle=field("input","Your handle",24);
    handle.autocapitalize="none";
    handle.value=profile()?.handle||"";
    hint("3–24 letters, digits or underscores. Start with a letter.");
    const bio=field("textarea","Short bio",160);
    bio.value=profile()?.bio||"";
    const label=node("label"," Approve followers before they can see your posts");
    const privacy=document.createElement("input");
    privacy.type="checkbox";privacy.checked=profile()?.private??true;
    privacy.style.width="auto";label.prepend(privacy);
    hint("Comments are visible to the post’s audience. Messages require mutual follows. Posts, messages and interactions may remain in private backups for up to seven days after deletion. Stories are excluded.");
    button("Save profile",async()=>{
      const name=handle.value.trim().toLowerCase();
      if(!/^[a-z][a-z0-9_]{2,23}$/.test(name))throw Error("Check your handle.");
      await social("profile",{handle:name,bio:bio.value,private:privacy.checked});
      await open(post);
    }).className="primary";
    if(profile())button("Cancel",()=>feed());
  }
  async function open(post) {
    await config;
    if(!signedIn)return auth(()=>open(post));
    const id=++ticket;
    self=await social("me");
    if(id!==ticket)return;
    if(!profile())return edit(post);
    return post ? feed("post",post) : feed();
  }
  function search(label,q,handler){
    const box=field("input",label,60);
    box.type="search";box.value=q;
    const go=button("Search",()=>handler(box.value.trim()));
    box.onkeydown=e=>{if(e.key==="Enter")go.click()};
  }
  async function people(view="search",after=0,q="") {
    const id=begin("People");
    for(const [k,v] of [["search","Find people"],["requests","Requests"],["followers","Followers"],["following","Following list"],["blocked","Blocked"]])
      button(v,()=>people(k));
    search("Search handles",q,value=>people(view,0,value.slice(0,24)));
    const rows=await social("people?"+new URLSearchParams({view,after,q}));
    if(!valid(id))return;
    if(!rows.length)hint("No profiles here yet.");
    const refresh=()=>people(view,after,q);
    for (const row of rows) {
      const el=node("article","");
      el.className="socialPost";
      node("strong","@"+row.handle,el);
      if(view==="blocked"){action("Unblock","unblock",row.id,el,refresh);continue;}
      node("p",row.bio,el);
      button("Posts",()=>feed("profile",row.id,0,"",row.handle),el);
      if(view==="requests") {
        action("Accept","accept",row.id,el,refresh);
        action("Decline","decline",row.id,el,refresh);
      } else if(row.relationship)
        action(row.relationship==="request"?"Cancel request":"Unfollow","unfollow",row.id,el,refresh);
      else action(row.private?"Request to follow":"Follow","follow",row.id,el,refresh);
      if(row.mutual)button("Message",()=>feed("chat",row.id,0,"",row.handle),el);
      action("Block","block",row.id,el,refresh,"Block this profile and remove both follow connections?");
    }
    if(rows.length===20)button("More profiles",()=>people(view,rows.at(-1).id,q));
  }
  async function activity() {
    const id=begin("Activity");
    button("Follow requests",()=>people("requests"));
    button("Refresh",activity);
    const events=await social("activity");
    if(!valid(id))return;
    if(!events.length)hint("New followers, messages, likes and replies will appear here.");
    for(const event of events){
      const el=node("article","");
      const text={like:"liked your post",follow:"followed you",request:"requested to follow you",message:"sent you a message",reply:"commented on your post"};
      node("p","@"+event.author+" "+text[event.action],el);
      node("small",stamp(event.time),el);
      button("View",()=>event.action==="message"?feed("chat",event.owner,0,"",event.author):
        event.item?feed("post",event.item):people(event.action==="request"?"requests":"followers"),el);
    }
  }
  function composer(kind,target,refresh) {
    const chat=kind==="message";
    const el=field("textarea",chat?"Private message":"Your comment",1000);
    const send=button(chat?"Send message":"Add comment",async()=>{
      if(!el.value.trim())throw Error("Enter a message first.");
      send.disabled=true;
      try {
        await social("publish",{kind,body:el.value,[chat?"peer":"parent"]:target});
        if(el.isConnected && modal.open)await refresh();
      } finally {send.disabled=false}
    });
  }
  function compose(){
    begin("Create");
    hint(profile().private?"Only approved followers can see your posts.":"All signed-in social members can see your posts.");
    const kind=node("select","");
    kind.setAttribute("aria-label","Post type");
    for (const [k,label] of [["post","Post"],["story","Story · 24 hours"],["clip","Video clip"]])
      node("option",label,kind).value=k;
    const caption=field("textarea","Write a caption or describe the video",1000);
    const file=node("input","");
    file.type="file";file.accept="image/jpeg,image/png,image/webp,video/mp4,video/webm";
    file.setAttribute("aria-label","Add a photo or video");
    hint("One photo or MP4/WebM video up to 1.5 MB. Include a text description or transcript. Strip private video metadata before uploading. Only post with permission.");
    const save=button("Publish",async()=>{
      if (!caption.value.trim()) throw Error("Add text or a description.");
      const data=file.files[0];
      if(data?.size>1500000)throw Error("Choose a smaller file, up to 1.5 MB.");
      save.disabled=true;
      try{
        const media=data?await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(Error("Could not read the file."));
          reader.readAsDataURL(data);
        }):"";
        if(!save.isConnected||!modal.open)return;
        await social("publish",{body:caption.value,kind:kind.value,media});
        if(save.isConnected && modal.open)
          await feed(kind.value==="story"?"stories":kind.value==="clip"?"clips":"discover");
      } finally {save.disabled=false}
    });
    save.className="primary";
  }
  async function feed(view="discover",target=0,before=0,q="",who="") {
    const mine=view==="profile"&&target===profile().id;
    const labels={discover:"Feed",following:"Following",stories:"Stories",clips:"Clips",
      saved:"Saved",reports:"Reports",comments:"Comments",chat:"Messages",post:"Post",profile:"Profile"};
    const id=begin(labels[view]);
    const refresh=()=>feed(view,target,before,q,who);
    if(mine) {
      self=await social("me");
      if(!valid(id))return;
      title("@"+profile().handle);
      node("p",profile().bio);
      hint((profile().private?"Private":"Open to members")+" · "+self.followers+" followers · "+self.following+" following");
      button("Edit profile",()=>edit());
      button("Requests",()=>people("requests"));
      button("Blocked",()=>people("blocked"));
    } else if(who)title("@"+who);
    if(view==="discover") search("Search posts or #topics",q,value=>feed(view,0,0,value));
    if(view==="stories")hint("Stories disappear after 24 hours.");
    if(view==="chat"){
      hint("Only mutual followers can send. Messages are stored on the server. Reported messages can be reviewed by admins. Do not share medical information.");
      composer("message",target,refresh);
      button("Refresh",refresh);
    }
    if(view==="comments"){
      hint("Anyone who can read this post can see your comment.");
      composer("reply",target,refresh);
      button("Back to post",()=>feed("post",target));
    }
    const rows=await social("feed?"+new URLSearchParams({view,target,before:before||2147483647,q}));
    if(!valid(id))return;
    if(!rows.length)hint(view==="profile"&&!mine?"This profile is private or has no posts.":"Nothing here yet.");
    for(const post of rows){
      const card=node("article","");
      card.className="socialPost";
      const head=node("div","",card);
      head.className="postHead";
      button("@"+post.handle,()=>feed("profile",post.owner,0,"",post.handle),head);
      node("small",stamp(post.created),head);
      if(post.media){
        const img=post.media.startsWith("image/");
        const media=node(img?"img":"video","",card);
        if(img){media.loading="lazy";media.alt=post.body}
        else {media.controls=true;media.playsInline=true;media.preload="metadata";media.setAttribute("aria-label",post.body)}
        media.src="/api/social/media/"+post.id;
      }
      node("p",post.body,card);
      if(view==="reports"){
        action("Dismiss report","dismiss",post.id,card,refresh);
      } else if(post.kind==="post"||post.kind==="clip"){
        const toggle=action((post.liked?"Unlike":"Like")+" · "+post.likes,post.liked?"unlike":"like",post.id,card,refresh);
        toggle.setAttribute("aria-pressed",String(post.liked));
        button("Comments · "+post.comments,()=>feed("comments",post.id),card);
        action(post.saved?"Unsave":"Save",post.saved?"unsave":"save",post.id,card,refresh);
        button("Copy link",async()=>{
          await navigator.clipboard.writeText(location.origin+"/#post="+post.id);
          inform("Link copied. Viewing still requires access.");
        },card);
      }
      if(post.owner!==profile().id && view!=="reports"){
        action("Report","report",post.id,card,()=>inform("Sent for administrator review."),"Send this item to administrators for review?");
        action("Block","block",post.owner,card,()=>feed(),"Block this profile?");
      }
      if(post.canDelete)action("Delete","remove",post.id,card,refresh,"Delete this item and its comments?");
    }
    if(rows.length===12)button("Older",()=>feed(view,target,rows.at(-1).id,q,who));
    if(before)button("Newest",()=>feed(view,target,0,q,who));
  }
  $("social").onclick=safe(()=>open());
  const post=location.hash.match(/^#post=([0-9]{1,10})$/);
  if(post || location.hash==="#social")safe(()=>open(post?Number(post[1]):0))();
})();
