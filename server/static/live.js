"use strict";

// A bounded rolling window keeps camera latency independent of call length.
// Predictions are provisional. A new window never sends a turn.
const liveChange =
  typeof module !== "undefined"
    ? require("./sequence.js").signChange
    : signChange;
// A short gap resets the evidence. Repeating a word requires a deliberate
// release or a different accepted word. Scores are uncalibrated model outputs.
function stableSign() {
  let word,
    count = 0,
    last,
    previous = 0;
  return (best, time) => {
    if (time - previous > 850) {
      count = 0;
      last = null;
    }
    previous = time;
    if (!best || best.score < 0.85) {
      count = 0;
      return;
    }
    if (word !== best.label) count = 0;
    word = best.label;
    if (++count >= 3 && word !== last) {
      last = word;
      return word;
    }
  };
}
function liveWindows(rank, onStable = () => {}) {
  let accept = stableSign();
  let frames = [],
    lastSeen = 0,
    previous = 0;
  return (hands, time) => {
    if (time - lastSeen > 470) {
      frames = [];
      previous = 0;
      accept = stableSign();
    }
    if (!hands.length) return;
    lastSeen = time;
    frames.push({ hands, time });
    while (frames.length > 18 || time - frames[0].time > 1650) frames.shift();
    if (
      frames.length < 6 ||
      time - frames[0].time < 340 ||
      time - previous < 300
    )
      return;
    previous = time;
    const sample = frames.map((f) => f.hands);
    if (
      !sample.some((frame, i) => i && liveChange(sample[i - 1], frame) > 0.06)
    ) {
      accept(null, time);
      return [];
    }
    const scores = rank(sample);
    const stable = accept(scores[0], time);
    if (stable) onStable(stable);
    return scores[0]?.score >= 0.1
      ? scores.slice(0, 3).map((r) => r.label)
      : [];
  };
}

// Play only reviewed dictionary IDs. The embed receives no draft, call link,
// identity or invitation. Subscribe to events without giving third-party JS
// access to the page. Manual navigation also works when events are blocked.
function liveSignPlayer(root) {
  const origin = "https://www.youtube-nocookie.com";
  let queue = [],
    pos = 0,
    frame,
    active = false;
  function stop() {
    window.removeEventListener("message", event);
    active = false;
    queue = [];
    frame = null;
    root.replaceChildren();
  }
  function event(e) {
    if (!frame || e.source !== frame.contentWindow || e.origin !== origin)
      return;
    let data;
    try {
      data = JSON.parse(e.data);
    } catch {
      return;
    }
    if (data?.event === "onStateChange" && data.info === 0 && active) {
      active = false;
      if (pos + 1 < queue.length) show(pos + 1);
    }
    if (data?.event === "onStateChange" && data.info === 1) active = true;
  }
  function show(i) {
    active = false;
    pos = i;
    root.replaceChildren();
    const { id, label } = queue[i];
    if (!/^[\w-]{11}$/.test(id)) return stop();
    node(
      "strong",
      i + 1 + " / " + queue.length + " · " + label,
      root,
    ).setAttribute("role", "status");
    const player = node("iframe", "", root);
    frame = player;
    player.title = "Live ISL · " + label;
    player.referrerPolicy = "strict-origin";
    player.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin allow-presentation",
    );
    player.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
    player.onload = () => {
      if (player !== frame) return;
      const post = (data) =>
        player.contentWindow.postMessage(JSON.stringify(data), origin);
      post({ event: "listening", id: "myear-isl" });
      post({
        event: "command",
        func: "addEventListener",
        args: ["onStateChange"],
      });
    };
    player.src =
      origin +
      "/embed/" +
      id +
      "?autoplay=1&mute=1&playsinline=1&rel=0&enablejsapi=1&origin=" +
      encodeURIComponent(location.origin);
    button("Previous sign", () => show(i - 1), root).disabled = !i;
    button("Next sign", () => show(i + 1), root).disabled =
      i + 1 === queue.length;
    button("Replay sign", () => show(i), root);
    button("Close video", stop, root);
  }
  return {
    stop,
    play(entries, i = 0) {
      stop();
      if (!entries.length) return;
      queue = entries.slice(0, 60);
      window.addEventListener("message", event);
      show(i);
    },
  };
}

function liveConversation(root, call = null) {
  root.className = "liveConversation";
  let active = true,
    cameraEpoch = 0,
    tracker,
    stream,
    timer,
    speech,
    guesses = [],
    lookupTimer;
  const alive = () => active && root.isConnected && modal.open;
  const text = (tag, words, parent = root) => node(tag, words, parent);
  const listen = window.SpeechRecognition || window.webkitSpeechRecognition;
  function option(parent, label) {
    const row = text("label", "", parent);
    const input = text("input", "", row);
    input.type = "checkbox";
    text("span", label, row);
    return input;
  }
  const intro = text(
    "p",
    "Camera guesses often miss signs. Check the meaning together. Use an interpreter for critical decisions.",
  );
  intro.className = "fine";
  const language = text("select", "");
  language.setAttribute("aria-label", "Live translation language");
  text("option", "English · India", language).value = "en-IN";
  text("option", "हिन्दी", language).value = "hi-IN";
  const pair = text("div", "");
  pair.className = "livePair";
  const signer = text("section", "", pair);
  const partner = text("section", "", pair);
  text("h3", "Sign to words", signer);
  // Keep an inline preview beside the choices. A browser may pause autoplay
  // on the gallery tile when it scrolls out of view on a small screen.
  const video = text("video", "", signer);
  video.muted = video.playsInline = true;
  video.hidden = true;
  video.setAttribute("aria-label", "Live sign preview");
  const status = text(
    "p",
    call
      ? "Read your own video. Guesses stay private until you send a message."
      : "Keep both hands in view. Video stays on this device.",
    signer,
  );
  status.setAttribute("role", "status");
  const start = button("Start live signs", startCamera, signer);
  start.className = "primary";
  const alternatives = text("div", "", signer);
  alternatives.className = "liveOptions";
  const signed = text("textarea", "", signer);
  signed.rows = 2;
  signed.maxLength = 500;
  signed.placeholder = "Tap a suggestion or type";
  signed.setAttribute("aria-label", "Live signed message");
  const speakPicks = option(signer, "Speak each word I choose");
  const handsFree = option(signer, "Add repeated predictions to my draft");
  const voiceGuesses = call
    ? null
    : option(signer, "Speak automatic guesses aloud");
  if (voiceGuesses) voiceGuesses.disabled = true;
  const warning = text(
    "p",
    "Experimental. Repeated guesses can be wrong. Lower your hands briefly to repeat a word. Nothing is sent automatically.",
    signer,
  );
  warning.className = "fine";
  warning.hidden = true;
  handsFree.onchange = () => {
    warning.hidden = !handsFree.checked;
    if (voiceGuesses) {
      voiceGuesses.disabled = !handsFree.checked;
      if (!handsFree.checked) {
        voiceGuesses.checked = false;
        window.speechSynthesis?.cancel();
      }
    }
  };
  if (voiceGuesses)
    voiceGuesses.onchange = () => {
      if (voiceGuesses.checked) stopSpeech();
      else window.speechSynthesis?.cancel();
    };
  function suggested(word) {
    if (
      !handsFree.checked ||
      document.activeElement === signed ||
      signed.value.length >= 500
    )
      return;
    const next = [signed.value.trim(), label(word)].filter(Boolean).join(" ");
    if (next.length > 500) return;
    signed.value = next;
    if (voiceGuesses?.checked && !speech) {
      try {
        readAloud(label(word));
      } catch (e) {
        voiceGuesses.checked = false;
        inform(e.message);
      }
    }
  }
  button("Speak signed message", () => say(signed.value), signer);
  if (call)
    button(
      "Send signed text",
      () => {
        const value = signed.value.trim();
        if (!value) throw Error("Choose or type a word first.");
        call.send(value);
        signed.value = "";
      },
      signer,
    ).className = "primary";
  button(
    "Undo word",
    () => (signed.value = signed.value.trimEnd().replace(/\s*\S+$/u, "")),
    signer,
  );
  button(
    "Clear signed text",
    () => {
      signed.value = "";
      window.speechSynthesis?.cancel();
    },
    signer,
  );
  const bank = text("details", "", signer);
  text("summary", "Available signs · 262", bank);
  const list = text("p", "", bank);
  const label = (word) => (language.value === "hi-IN" ? wordHindi[word] : word);
  function showWords() {
    list.textContent = Object.keys(wordHindi).map(label).join(" · ");
  }
  showWords();
  function display(words) {
    // Keep the current options stable while the user is choosing by keyboard.
    if (words.length && alternatives.contains(document.activeElement)) return;
    if (words.join("|") === guesses.join("|")) return;
    guesses = words;
    alternatives.replaceChildren();
    for (const key of words) {
      const word = label(key);
      button(
        word,
        () => {
          const line = [signed.value.trim(), word].filter(Boolean).join(" ");
          if (line.length > 500) return inform("Shorten the message first.");
          signed.value = line;
          start.focus({ preventScroll: true });
          if (speakPicks.checked) say(word);
        },
        alternatives,
      );
    }
  }
  function stopCamera() {
    cameraEpoch++;
    if (voiceGuesses?.checked) {
      voiceGuesses.checked = false;
      window.speechSynthesis?.cancel();
    }
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    video.hidden = true;
    tracker?.close();
    tracker = null;
    display([]);
    start.textContent = "Start live signs";
    status.textContent = "Sign reader off";
  }
  async function startCamera() {
    if (start.textContent !== "Start live signs") return stopCamera();
    if (call && !call.video.srcObject?.getVideoTracks()[0]?.enabled)
      return inform("Enable your camera first.");
    const current = ++cameraEpoch;
    const valid = () => alive() && !document.hidden && current === cameraEpoch;
    start.textContent = "Stop live signs";
    status.textContent = "Starting the hand reader…";
    try {
      const [{ FilesetResolver, GestureRecognizer }, response] =
        await Promise.all([
          import("/vendor/dist/vision_bundle.mjs"),
          fetch("/words.json", { signal: AbortSignal.timeout(20000) }),
        ]);
      const model = decodeWords(await response.json());
      const files = await FilesetResolver.forVisionTasks("/vendor/dist");
      if (!valid()) return;
      const detector = await GestureRecognizer.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/vendor/dist/gesture.task" },
        runningMode: "VIDEO",
        numHands: 2,
      });
      if (!valid()) return detector.close();
      tracker = detector;
      if (!call) {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 } },
          audio: false,
        });
        if (!valid()) return media.getTracks().forEach((t) => t.stop());
        stream = media;
        stream.getVideoTracks()[0].onended = () => {
          if (valid()) stopCamera();
        };
        video.srcObject = media;
      } else {
        // Reuse the video track without borrowing audio or owning its lifetime.
        video.srcObject = new MediaStream(
          call.video.srcObject.getVideoTracks(),
        );
      }
      video.hidden = false;
      await video.play();
      if (!valid()) return;
      const analyze = liveWindows(
        (frames) => rankWords(frames, model),
        suggested,
      );
      status.textContent = "Signing live · choose a word, then keep signing.";
      let lastFrame = -1,
        lastSeen = 0;
      function tick() {
        if (!valid()) return;
        const track = video.srcObject?.getVideoTracks()[0];
        if (!track?.enabled || track.readyState === "ended")
          return stopCamera();
        try {
          const now = performance.now();
          if (video.readyState >= 2 && lastFrame !== video.currentTime) {
            lastFrame = video.currentTime;
            const hands = tracker.recognizeForVideo(video, now).landmarks;
            if (hands.length) lastSeen = now;
            const words = analyze(hands, now);
            if (words?.length) display(words);
            else if (words && !guesses.length)
              status.textContent = "No clear word. Adjust your hands or type.";
            if (words?.length)
              status.textContent = "Possible words · tap to accept";
          }
          if (
            guesses.length &&
            now - lastSeen > 4000 &&
            !alternatives.contains(document.activeElement)
          ) {
            display([]);
            status.textContent = "Show your hands to continue signing.";
          }
          timer = setTimeout(tick, 95);
        } catch {
          stopCamera();
          status.textContent =
            "Tracking stopped. Check camera access and retry.";
        }
      }
      tick();
    } catch {
      if (valid()) {
        stopCamera();
        status.textContent =
          "Check camera permission and connect for the first download.";
      }
    }
  }

  text("h3", "Voice or text to signs", partner);
  const reply = text("textarea", "", partner);
  reply.setAttribute("aria-label", "Live spoken or typed reply");
  reply.rows = 2;
  reply.maxLength = 500;
  reply.placeholder = "Try water please or पानी कृपया";
  const dictate = button("Start live speech", startSpeech, partner);
  dictate.hidden = !listen;
  if (call)
    button(
      "Send reply",
      () => {
        const message = reply.value.trim();
        if (!message) throw Error("Type or dictate a reply first.");
        stopSpeech();
        call.send(message);
        reply.value = "";
        update(false);
      },
      partner,
    );
  button("Speak reply aloud", () => say(reply.value), partner);
  button(
    "Clear reply",
    () => {
      stopSpeech();
      reply.value = "";
      update(false);
    },
    partner,
  );
  const micStatus = text(
    "p",
    listen
      ? "Speech recognition may send audio to your browser’s provider."
      : "This browser supports typed replies only.",
    partner,
  );
  micStatus.setAttribute("role", "status");
  const incoming = call ? text("div", "", partner) : null;
  const voiced = call ? option(partner, "Read incoming messages aloud") : null;
  const autoplay = option(
    partner,
    "Play matching ISLRTC videos automatically via YouTube",
  );
  const load = button(
    "Load extended dictionary",
    async () => {
      load.disabled = true;
      try {
        await loadIndex();
        if (!alive()) return;
        load.textContent = "Extended dictionary loaded";
        lookup(latest, autoplay.checked);
      } catch {
        load.disabled = false;
        inform(
          "Could not reach the extended dictionary. The short list still works.",
        );
      }
    },
    partner,
  );
  text(
    "p",
    "Dictionary signs follow word order. They can miss the intended meaning. The extended index loads from GitHub. Video playback contacts YouTube.",
    partner,
  ).className = "fine";
  const captions = text("p", "", partner);
  captions.className = "liveCaption";
  captions.setAttribute("aria-live", "polite");
  const buttons = text("div", "", partner);
  const player = liveSignPlayer(text("div", "", partner));
  let latest = "";
  function lookup(value, play) {
    latest = value;
    const entries = segment(value);
    const known = entries
      .filter((e) => e.ids.length)
      .slice(0, 60)
      .map((e) => ({ label: e.label, id: e.ids[0] }));
    const missing = entries.filter((e) => !e.ids.length).map((e) => e.label);
    captions.textContent = entries.length
      ? known.length +
        " matched" +
        (missing.length ? " · Missing " + missing.join(", ") : "") +
        (entries.length > 60 ? " · Up to 60 clips" : "")
      : "";
    buttons.replaceChildren();
    known.forEach((e, i) =>
      button(e.label, () => player.play(known, i), buttons),
    );
    if (play && autoplay.checked) player.play(known);
  }
  function update(play) {
    clearTimeout(lookupTimer);

    if (!reply.value.trim()) player.stop();
    lookup(reply.value, play);
  }
  autoplay.onchange = () => {
    if (autoplay.checked) lookup(latest, true);
    else player.stop();
  };
  reply.oninput = () => {
    player.stop();
    update(false);
    lookupTimer = setTimeout(() => update(true), 550);
  };
  function stopSpeech() {
    const old = speech;
    speech = null;
    if (old) {
      old.onresult = old.onerror = old.onend = null;
      old.abort();
    }
    dictate.textContent = "Start live speech";
    reply.readOnly = false;
  }
  function say(value) {
    stopSpeech();
    readAloud(value);
  }
  function startSpeech() {
    if (speech) return stopSpeech();
    if (call?.micBusy())
      return inform(
        "Stop call captions first and enable your microphone if muted.",
      );
    window.speechSynthesis?.cancel();
    if (voiceGuesses) voiceGuesses.checked = false;
    const session = new listen();
    session.lang = language.value;
    session.continuous = true;
    session.interimResults = true;
    const before = reply.value.trim();
    session.onresult = (e) => {
      if (speech !== session || !alive() || !e.results.length) return;
      const lines = [before];
      for (let j = 0; j < e.results.length; j++)
        lines.push(e.results[j][0].transcript.trim());
      reply.value = lines.filter(Boolean).join(" ").slice(0, 500);
      update(false);
      if (
        autoplay.checked &&
        e.results.length &&
        e.results[e.results.length - 1].isFinal
      ) {
        const justSpoken = [];
        for (let i = e.resultIndex; i < e.results.length; i++)
          if (e.results[i].isFinal) justSpoken.push(e.results[i][0].transcript);
        lookup(justSpoken.join(" "), true);
      }
      if (reply.value.length === 500) stopSpeech();
    };
    session.onend = () => {
      if (session === speech) stopSpeech();
    };
    session.onerror = (e) => {
      if (session === speech) {
        stopSpeech();
        micStatus.textContent =
          "Speech stopped · " + e.error + ". You can still type.";
      }
    };
    session.start();
    speech = session;
    reply.readOnly = true;
    dictate.textContent = "Stop live speech";
  }
  language.onchange = () => {
    stopSpeech();
    display([]);
    showWords();
  };
  function receive(message) {
    if (!alive() || !call || document.hidden) return;
    clearTimeout(lookupTimer);
    incoming.textContent = message;
    incoming.className = "liveCaption";

    lookup(message, true);
    if (voiced.checked && !speech && !call.sharingCaptions()) {
      try {
        readAloud(message);
      } catch (e) {
        voiced.checked = false;
        inform(e.message);
      }
    }
  }
  function pause() {
    stopSpeech();
    stopCamera();
    clearTimeout(lookupTimer);
    window.speechSynthesis?.cancel();
    player.stop();
  }
  const hidden = () => {
    if (document.hidden) pause();
  };
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", pause);
  function close() {
    if (!active) return;
    active = false;
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", pause);
    modal.removeEventListener("close", close);
    pause();
    root.remove();
  }
  modal.addEventListener("close", close, { once: true });
  return { close, receive, stopSpeech, stopCamera };
}

function openLive() {
  stopAudio();
  mic?.abort();
  show("Live conversation");
  modal.classList.add("liveStandalone");
  modal.addEventListener(
    "close",
    () => modal.classList.remove("liveStandalone"),
    { once: true },
  );
  liveConversation(node("div", ""));
}
if (typeof module !== "undefined") module.exports = { liveWindows, stableSign };
else {
  $("live").onclick = safe(openLive);
  if (location.hash === "#live") openLive();
}
