"use strict";
// Wrist-centred coordinates, normalized separately for each hand. Compare both
// camera orientations and hand orders against a compact bank of centroids.
function fingerLetter(landmarks, model) {
  const n = landmarks.length;
  if (!model[n]) return null;
  const features = landmarks.map((hand) => {
    const points = hand.flatMap(({ x, y }) => [x - hand[0].x, y - hand[0].y]);
    const scale = Math.hypot(...points) / Math.sqrt(21);
    return scale > 0.02 ? points.map((x) => x / scale) : null;
  });
  if (features.some((x) => !x)) return null;
  const scores = new Map();
  for (const [letter, centroid] of model[n]) {
    let best = Infinity;
    for (let k = 0; k < n; k++) {
      let normal = 0,
        mirrored = 0;
      for (let j = 0; j < n; j++) {
        const hand = features[(k + j) % n];
        for (let h = 0; h < 42; h++) {
          const x = hand[h],
            y = centroid[j * 42 + h];
          normal += (x - y) ** 2;
          mirrored += ((h % 2 ? x : -x) - y) ** 2;
        }
      }
      best = Math.min(best, normal, mirrored);
    }
    scores.set(
      letter,
      Math.min(scores.get(letter) ?? Infinity, best / (21 * n)),
    );
  }
  const [first, next] = [...scores].sort((a, b) => a[1] - b[1]);
  return first && next && first[1] < 0.065 && first[1] < next[1] * 0.72
    ? first[0]
    : null;
}

function readAloud(value) {
  const phrase = value.trim();
  if (!phrase) throw Error("Enter some text first.");
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance)
    throw Error("Speech unavailable on this device.");
  const u = new SpeechSynthesisUtterance(phrase);
  u.lang = /[ऀ-ॿ]/.test(phrase) ? "hi-IN" : "en-IN";
  u.onerror = (e) => {
    if (!["interrupted", "canceled"].includes(e.error))
      inform("Voice unavailable. Check installed voices.");
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

function translator() {
  stopAudio();
  show("Sign, speak or type");
  node(
    "p",
    "Choose how to start a conversation. You can review the result before speaking.",
  );
  button("Live conversation",()=>openLive()).className="primary";
  button("ISL conversation", () => conversation());
  button("Sign to text and voice", () => fingerspell());
  button("Read whole ISL signs", () => fingerspell(true));
  button("Speech or text to ISL", () => dictionary());
  button("Text to voice", () => dictionary("", true));
  node("h3", "Your own signs");
  node(
    "p",
    "Record a custom sign for a word or phrase, then repeat the movement to get editable text.",
  );
  button("Match personal signs", () => $("personal").click());
}

// Track a deliberate release separately from an uncertain classification.
// An unclear pose must never repeat a previously accepted letter.
function autoSpeller() {
  let accepted = null, absentSince = null, spacePending = false;
  return (present, stable, now) => {
    if (!present) {
      absentSince ??= now;
      if (now - absentSince >= 480) accepted = null;
      if (now - absentSince >= 1800) spacePending = true;
      return "";
    }
    absentSince = null;
    if (!stable || stable === accepted) return "";
    accepted = stable;
    const next = (spacePending ? " " : "") + stable;
    spacePending = false;
    return next;
  };
}

// One segment per deliberate hand-lowering pause. Keep memory bounded on slow phones.
function signSegments() {
  let clip = [], last = 0, start = 0, waiting = false;
  return (hands, t, finish = false) => {
    if (waiting) {
      if (hands.length) last=t;
      else if (t-last >= 550) waiting=false;
      return;
    }
    if (hands.length) {
      if (!clip.length) start=t;
      last=t;
      if (clip.length<100) clip.push(hands);
    }
    if (!clip.length) return;
    const long = t-start >= 4500 || clip.length>=100;
    if (!finish && !long && t-last<550) return;
    const result=clip;
    clip=[];
    waiting=long && !finish;
    if (result.length<6 || last-start<280) return;
    return {frames:result,long};
  };
}

async function fingerspell(wordMode = false, draft = "") {
  stopAudio();
  show(wordMode ? "Read whole ISL signs" : "Sign to text and voice");
  node(
    "p",
    wordMode ? "Experimental · 262 signs. Read one sign or build a sequence. For a sequence, lower both hands out of view between signs. Review each word. This cannot translate continuous ISL grammar." :
    "Experimental ISL fingerspelling. Hold a letter or digit still, keeping both hands visible. Add each suggestion to build a message. This reads individual hand shapes and can miss movement or confuse similar signs.",
  );
  node(
    "p",
    "Camera analysis stays on this device. Review your draft before speaking or sharing it.",
  );
  button(wordMode ? "Switch to fingerspelling" : "Read whole ISL signs", () => {
    active = false;
    stop();
    document.removeEventListener("visibilitychange", hide);
    fingerspell(!wordMode, out.value);
  });
  button("ISL conversation", () => {
    active = false;
    stop();
    document.removeEventListener("visibilitychange", hide);
    conversation(out.value);
  });
  const video = node("video", "");
  video.playsInline = true;
  video.muted = true;
  video.className = "spellVideo";
  video.hidden = true;
  const status = node("p", "Camera off");
  status.setAttribute("role", "status");
  let auto = autoSpeller();
  const options = node("label", " Hands-free spelling");
  const handsFree = document.createElement("input");
  handsFree.type = "checkbox";
  handsFree.style.width = "auto";
  options.prepend(handsFree);
  const tip = node("p", "Hold each letter steady to add it. Move both hands out of view for a second to repeat a letter, or two seconds for a space.");
  tip.className = "fine";
  tip.hidden = true;
  handsFree.onchange = () => {
    auto = autoSpeller();
    streak = 0;
    letter = last = null;
    add.hidden = handsFree.checked;
    tip.hidden = !handsFree.checked;
    add.disabled = true;
    add.textContent = "Add character";
  };
  let model, sampling = false, frames = [], until = 0, readyAt = 0;
  const outputLanguage = node("select", "");
  outputLanguage.hidden = !wordMode;
  outputLanguage.setAttribute("aria-label", "Sign output language");
  node("option", "English words", outputLanguage).value = "en";
  node("option", "हिन्दी शब्द", outputLanguage).value = "hi";
  const displayWord = w => outputLanguage.value === "hi" ? wordHindi[w] : w;
  const topic = node("select", "");
  topic.hidden = !wordMode;
  topic.setAttribute("aria-label", "ISL topic");
  const choices = node("div", "");
  choices.className = "wordChoices";
  const vocabulary = node("details", "");
  vocabulary.hidden = !wordMode;
  vocabulary.className = "wordBank";
  const terms = node("summary", "Supported signs", vocabulary);
  const names = node("p", "", vocabulary);
  if (wordMode) {
    options.hidden = true;
    const credit = node("p", "INCLUDE · Sridhar et al. Hand landmarks by Bahia and Rani. Adapted for MY-EAR · ", vocabulary);
    const attribution = node("a", "CC BY 4.0", credit);
    attribution.href = "https://creativecommons.org/licenses/by/4.0/";
    attribution.target = "_blank";
    attribution.rel = "noopener noreferrer";
    credit.className = "fine";
    topic.disabled = true;
    topic.onchange = outputLanguage.onchange = () => {
      if (!model) return;
      const labels = model.labels.filter(w=>!topic.value || model.topics[w]===topic.value);
      terms.textContent = "Supported signs · " + labels.length;
      names.textContent = labels.map(displayWord).join(" · ");
      choices.replaceChildren();
      if (frames.length && !sampling) suggest();
    };
    fetch("/words.json").then(r=>{
      if (!r.ok) throw Error();
      return r.json();
    }).then(data=>{
      if (!active) return;
      model = decodeWords(data);
      node("option","All topics",topic).value = "";
      for (const group of [...new Set(Object.values(model.topics))].sort())
        node("option",group,topic).value = group;
      topic.disabled = false;
      topic.onchange();
      start.disabled = false;
      status.textContent = "Choose a topic or try any supported sign.";
    }).catch(()=>{
      if (active) status.textContent = "Could not load the word reader. Reopen when online.";
    });
  }
  let scanning=false, segment, results=[];
  const review=node("div","");
  review.className="sequenceReview";
  function reviewWords(){
    review.replaceChildren();
    if (!results.length) return;
    node("h3","Review signs · "+results.length,review);
    node("p","Choose a suggestion, type a correction or leave a box empty to skip. Check the word order before adding.",review);
    const values=results.map((row,i)=>{
      const line=node("div","",review);
      const field=node("input","",node("label","Sign "+(i+1),line));
      field.placeholder=row.length?"Choose or type":"No clear match · type or skip";
      field.maxLength=80;
      for (const option of row)
        button(displayWord(option.label),()=>{field.value=displayWord(option.label)},line);
      return field;
    });
    button("Add reviewed signs",()=>{
      const words=values.map(f=>f.value.trim()).filter(Boolean);
      if (!words.length) throw Error("Choose or type at least one word.");
      const next=[out.value.trim(),...words].filter(Boolean).join(" ");
      if (next.length>out.maxLength) throw Error("Message full. Edit it first.");
      out.value=next;
      clearReview();
      out.focus();
    },review).className="primary";
    button("Discard sequence",clearReview,review);
    capture.disabled=sequence.disabled=topic.disabled=outputLanguage.disabled=true;
  }
  function clearReview(){
    results=[];
    review.replaceChildren();
    capture.disabled=sequence.disabled=!tracker;
    outputLanguage.disabled=false;
    topic.disabled=!model;
    status.textContent=tracker?"Ready for the next sign.":"Camera off";
  }
  function readSegment(hands,t,finish=false){
    const clip=segment(hands,t,finish);
    if (clip) {
      const matches=clip.long?[]:rankWords(clip.frames,model)
        .filter(r=>!topic.value || model.topics[r.label]===topic.value);
      results.push(matches.length && matches[0].score >= (topic.value ? .10 : .50) ? matches.slice(0,3) : []);
      status.textContent=results.length+" of 10 captured. Lower your hands, then sign again.";
    }
    if (finish || results.length>=10){
      scanning=false;
      segment=null;
      sequence.textContent="Start sign sequence";
      capture.disabled=sequence.disabled=topic.disabled=outputLanguage.disabled=false;
      status.textContent=results.length?"Capture paused for review.":"No signs captured. Try a slower movement.";
      reviewWords();
    }
  }
  function resetWord() {
    scanning=false;
    segment=null;
    results=[];
    review.replaceChildren();
    sequence.textContent="Start sign sequence";
    sequence.disabled=true;
    outputLanguage.disabled=false;
    sampling = false;
    frames = [];
    choices.replaceChildren();
    topic.disabled = !model;
    capture.disabled = true;
  }
  function suggest() {
    choices.replaceChildren();
    const ranked = rankWords(frames,model)
      .filter(r=>!topic.value || model.topics[r.label]===topic.value);
    if (frames.filter(h=>h.length).length < 6 || !ranked.length || ranked[0].score < (topic.value ? .10 : .50)) {
      status.textContent = "No clear match. Try again with both hands visible.";
      return;
    }
    status.textContent = ranked[0].score < .8
      ? "Uncertain match. Check these suggestions or try again."
      : "Check the suggestions. Choose a word to add it.";
    for (const {label} of ranked.slice(0,3))
      button("Add " + displayWord(label), () => {
        const next = (out.value.trim() + " " + displayWord(label)).trim();
        if (next.length > out.maxLength) throw Error("Message full. Edit it first.");
        out.value = next;
        out.scrollTop = out.scrollHeight;
        choices.replaceChildren();
        frames = [];
        status.textContent = "Added " + displayWord(label) + ". Review or sign another word.";
      }, choices);
    button("None of these", () => {
      choices.replaceChildren();
      frames = [];
      status.textContent = "Nothing added. Try again or edit the message.";
    }, choices);
  }
  let stream,
    tracker,
    interval,
    active = true,
    last,
    streak = 0,
    letter;
  const stop = () => {
    clearInterval(interval);
    resetWord();
    auto = autoSpeller();
    stream?.getTracks().forEach((track) => track.stop());
    tracker?.close();
    tracker = null;
    video.srcObject = null;
    video.hidden = true;
    letter = last = null;
    streak = 0;
    add.disabled = true;
    add.textContent = "Add character";
    start.disabled = wordMode && !model;
    start.textContent = "Start camera";
    status.textContent = "Camera off";
  };
  const hide = () => {
    if (document.hidden) stop();
  };
  document.addEventListener("visibilitychange", hide);
  modal.addEventListener(
    "close",
    () => {
      active = false;
      stop();
      document.removeEventListener("visibilitychange", hide);
    },
    { once: true },
  );
  const start = button("Start camera", async () => {
    if (tracker) {
      stop();
      return;
    }
    start.disabled = true;
    status.textContent = "Loading hand reader…";
    try {
      const [{ FilesetResolver, GestureRecognizer }, bank] = await Promise.all([
        import("/vendor/dist/vision_bundle.mjs"),
        wordMode ? null : fetch("/fingers.json").then((r) => r.json()),
      ]);
      if (!active || document.hidden) return stop();
      const files = await FilesetResolver.forVisionTasks("/vendor/dist");
      tracker = await GestureRecognizer.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/vendor/dist/gesture.task" },
        runningMode: "VIDEO",
        numHands: 2,
      });
      if (!active || document.hidden) return stop();
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480 },
        audio: false,
      });
      if (!active || !tracker || document.hidden) return stop();
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      if (!active || !tracker) return stop();
      start.textContent = "Stop camera";
      start.disabled = false;
      if (wordMode) {
        vocabulary.open = false;
        sequence.disabled = capture.disabled = false;
        video.scrollIntoView({block:"start"});
        status.textContent = "Camera ready. Tap Read one sign.";
      }
      interval = setInterval(() => {
        if (video.readyState < 2) return;
        const now = performance.now();
        if (wordMode && !scanning && (!sampling || now < readyAt)) return;
        let landmarks;
        try {
          landmarks = tracker.recognizeForVideo(video, now).landmarks;
        } catch {
          stop();
          status.textContent = "Camera tracking stopped. Try restarting.";
          return;
        }
        if (wordMode) {
          if (scanning) return readSegment(landmarks,now);
          frames.push(landmarks);
          const remaining = until-now;
          const countdown = "Sign now · " + Math.max(1,Math.ceil(remaining/1000));
          if (status.textContent !== countdown) status.textContent = countdown;
          if (remaining <= 0) {
            sampling = capture.disabled = topic.disabled = sequence.disabled = false;
            suggest();
          }
          return;
        }
        const guess = fingerLetter(landmarks, bank);
        streak = guess === last ? streak + 1 : 1;
        last = guess;
        letter = streak >= 4 ? guess : null;
        let message = letter
          ? "Suggested character · " + letter
          : guess
            ? "Hold still…"
            : "No clear match. Adjust your hands or lighting.";
        if (handsFree.checked) {
          const token = auto(landmarks.length > 0, letter, now);
          const text = out.value && !/\s$/.test(out.value) ? token : token.trimStart();
          const fits = out.value.length + text.length <= out.maxLength;
          if (text && fits) {
            out.value += text;
            out.scrollTop = out.scrollHeight;
          }
          if (letter) message = "Holding " + letter + " · change pose or lower hands";
          if (!landmarks.length) message = "Ready for the next letter";
          if (!fits || out.value.length >= out.maxLength) {
            message = "Message full. Review your draft.";
          }
        }
        if (status.textContent !== message) status.textContent = message;
        add.disabled = !letter;
        add.textContent = letter ? "Add " + letter : "Add character";
      }, wordMode ? 50 : 160);
    } catch (e) {
      stop();
      throw e;
    }
  });
  if (wordMode) start.disabled = true;
  const capture = button("Read one sign", () => {
    if (!tracker || !model || sampling) return;
    choices.replaceChildren();
    frames = [];
    readyAt = performance.now() + 900;
    until = readyAt + 2500;
    sampling = capture.disabled = topic.disabled = sequence.disabled = true;
    status.textContent = "Get ready…";
  });
  capture.className = "primary";
  capture.hidden = !wordMode;
  capture.disabled = true;
  const sequence=button("Start sign sequence",()=>{
    if (scanning) return readSegment([],performance.now(),true);
    if (!tracker || !model || sampling || results.length) return;
    frames=[];
    choices.replaceChildren();
    segment=signSegments();
    scanning=true;
    capture.disabled=topic.disabled=outputLanguage.disabled=true;
    sequence.textContent="Finish and review";
    status.textContent="Sign now. Lower both hands out of view for one second between words. Up to 10 signs.";
  });
  sequence.hidden=!wordMode;
  sequence.disabled=true;
  const add = button("Add character", () => {
    if (letter) out.value = (out.value + letter).slice(0, 500);
  });
  add.className = "primary";
  add.hidden = wordMode;
  add.disabled = true;
  const out = node("textarea", "");
  out.setAttribute("aria-label", "Signed message");
  out.placeholder = "Your editable message";
  out.maxLength = 500;
  out.value = draft;
  button("Space", () => (out.value = (out.value + " ").slice(0, 500)));
  button(
    "Backspace",
    () => (out.value = Array.from(out.value).slice(0, -1).join("")),
  );
  button("Speak message", () => readAloud(out.value));
  button("Copy text", () => navigator.clipboard.writeText(out.value));
  button("Show as signs", () => {
    active = false;
    stop();
    document.removeEventListener("visibilitychange", hide);
    dictionary(out.value);
  });
  if (room)
    button("Use in room", () => {
      $("message").value = out.value;
      modal.close();
    });
}
if (typeof module !== "undefined") module.exports = { fingerLetter, autoSpeller, signSegments };
else {
  $("translate").onclick = safe(translator);
  $("spell").onclick = safe(() => fingerspell());
  $("roomSpell").onclick = safe(() => fingerspell());
  if (location.hash === "#translate") translator();
  $("wordReader").onclick = safe(() => fingerspell(true));
  if (location.hash === "#isl") fingerspell(true);
}
