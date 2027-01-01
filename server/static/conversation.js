"use strict";

// Shared by the camera and the recording-folder evaluation in tools/train_sentences.cjs.
// Coordinates on both axes are fractions of frame width. Align the two hand
// detections to the anatomical wrists before discarding absolute position.
function sentenceFeatures(frames) {
  const visible = (p) => p && p.some(Boolean) && p.every(Number.isFinite);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const poses = frames.filter(
    ({ body: b }) =>
      b?.length === 13 && b.slice(1).every(visible) && dist(b[1], b[2]) > 0.045,
  );
  if (poses.length < 6) return null;
  const widths = poses
    .map(({ body: b }) => dist(b[1], b[2]))
    .sort((a, b) => a - b);
  const width = widths[Math.floor(widths.length / 2)];
  let tracked = 0;
  const path = poses.map(({ body: b, hands }) => {
    const center = b[1].map((v, i) => (v + b[2][i]) / 2);
    const matches = [];
    for (const hand of hands.filter((h) => h.length === 21 && visible(h[0]))) {
      for (let side = 0; side < 2; side++)
        matches.push({ side, hand, d: dist(b[5 + side], hand[0]) / width });
    }
    const assigned = [null, null];
    for (const { side, hand, d } of matches.sort((a, b) => a.d - b.d))
      if (d < 0.55 && !assigned[side] && !assigned.includes(hand))
        assigned[side] = hand;
    if (assigned.some(Boolean)) tracked++;
    return assigned.flatMap((hand, side) => {
      const wrist = b[5 + side],
        elbow = b[3 + side],
        tip = b[9 + side];
      const relative = (p, origin, weight) =>
        p.map((v, i) => ((v - origin[i]) * weight) / width);
      const palm =
        hand && Math.max(0.01, dist(hand[0], hand[9]), dist(hand[5], hand[17]));
      return [
        ...relative(wrist, center, 1),
        ...relative(elbow, center, 0.52),
        ...relative(tip, wrist, 1.1),
        ...[4, 8, 12, 16, 20].map((i) =>
          hand ? 0.16 * (dist(hand[i], hand[0]) / palm - 1.35) : 0,
        ),
      ];
    });
  });
  if (tracked < 2) return null;
  const curve = [];
  for (let t = 0; t < 10; t++) {
    const x = (t * (path.length - 1)) / 9,
      i = Math.floor(x);
    path[i].forEach((v, k) => {
      const value = v + (path[Math.ceil(x)][k] - v) * (x - i);
      curve.push(Math.max(-127, Math.min(127, Math.round(64 * value))));
    });
  }
  // A stationary person is not an utterance.
  if (
    ![0, 1, 11, 12].some((k) => {
      const axis = curve.filter((_, i) => i % 22 === k);
      return Math.max(...axis) - Math.min(...axis) >= 10;
    })
  )
    return null;
  return Int8Array.from(curve);
}

// Banded dynamic time warping allows changes in signing speed while keeping
// movement order. The diagonals have double weight so every path weighs 20.
function sentenceDistance(a, b) {
  const row = new Float64Array(11).fill(Infinity);
  row[0] = 0;
  for (let i = 1; i <= 10; i++) {
    let diagonal = row[0];
    row[0] = Infinity;
    for (let j = 1; j <= 10; j++) {
      const above = row[j];
      if (Math.abs(i - j) > 2) row[j] = Infinity;
      else {
        let cost = 0;
        for (let k = 0; k < 22; k++) {
          const d = a[(i - 1) * 22 + k] - b[(j - 1) * 22 + k];
          cost += d * d;
        }
        cost = Math.sqrt(cost) / 64;
        row[j] = Math.min(diagonal + cost, above, row[j - 1]) + cost;
      }
      diagonal = above;
    }
  }
  return row[10] / 20;
}

function sentenceMatches(curve, bank) {
  if (!curve) return [];
  const groups = new Map();
  for (const [id, reference] of bank) {
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(sentenceDistance(curve, reference));
  }
  return Array.from(groups, ([id, ds]) => {
    ds.sort((a, b) => a - b);
    return {
      id,
      score:
        0.6 * ds[0] + 0.25 * (ds[1] ?? ds[0]) + 0.15 * (ds[2] ?? ds.at(-1)),
    };
  }).sort((a, b) => a.score - b.score);
}

function decodeSentences(model) {
  return model.bank.map(([id, s]) => {
    const vector = Int8Array.from(atob(s), (c) => c.charCodeAt(0));
    if (vector.length !== 220 || !model.labels[id])
      throw Error("Check sentence model version");
    return [id, vector];
  });
}
if (typeof module !== "undefined")
  module.exports = {
    sentenceFeatures,
    sentenceMatches,
    decodeSentences,
    sentenceDistance,
  };

// Take short-lived, evenly spaced video snapshots. Run the trackers on the
// selected frames after capture so slow devices don't skip parts of a sign.
function sentenceCamera(parent, accept, mode, composer) {
  let words;
  const combining = () => mode.value === "combine";
  const video = node("video", "", parent);
  video.hidden = true;
  video.playsInline = video.muted = true;
  const status = node(
    "p",
    "Show your face, shoulders and both hands. Camera frames stay on this device.",
    parent,
  );
  status.setAttribute("role", "status");
  const progress = node("progress", "", parent);
  progress.setAttribute("aria-label", "Sentence capture");
  progress.hidden = true;
  let epoch = 0,
    pose,
    gesture,
    interval,
    snapshots = [],
    phase = "off";
  const current = (n) =>
    n === epoch && parent.isConnected && modal.open && !document.hidden;
  const start = button("Start camera", open, parent);
  start.disabled = true;
  const record = button(
    "Record sentence",
    () => (phase === "recording" ? finish() : begin()),
    parent,
  );
  record.className = "primary";
  record.hidden = true;
  function release() {
    clearInterval(interval);
    for (const canvas of snapshots) canvas.width = canvas.height = 0;
    snapshots = [];
    progress.hidden = true;
  }
  function stop() {
    epoch++;
    phase = "off";
    release();
    video.srcObject?.getTracks().forEach((track) => track.stop());
    video.srcObject = null;
    video.hidden = record.hidden = true;
    pose?.close();
    gesture?.close();
    pose = gesture = null;
    start.textContent = "Start camera";
    status.textContent = "Camera off";
  }
  function ready(message) {
    release();
    phase = "ready";
    record.hidden = record.disabled = false;
    record.textContent = combining() ? "Record signs" : "Record sentence";
    status.textContent = message;
  }
  async function open() {
    if (phase !== "off") return stop();
    const n = ++epoch;
    phase = "loading";
    start.textContent = "Stop camera";
    status.textContent = combining()
      ? "Preparing hand tracking…"
      : "Preparing hand and body tracking…";
    try {
      const { FilesetResolver, PoseLandmarker, GestureRecognizer } =
        await import("/vendor/dist/vision_bundle.mjs");
      const files = await FilesetResolver.forVisionTasks("/vendor/dist");
      if (!current(n)) return;
      if (combining()) {
        if (!words) {
          const response = await fetch("/words.json", {
            signal: AbortSignal.timeout(20000),
          });
          if (!response.ok) throw Error();
          words = decodeWords(await response.json());
          if (!current(n)) return;
        }
      } else {
        const bodyModel = await PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: "/vendor/dist/pose.task" },
          minPoseDetectionConfidence: 0.35,
          minPosePresenceConfidence: 0.35,
        });
        if (!current(n)) return bodyModel.close();
        pose = bodyModel;
      }
      const handsModel = await GestureRecognizer.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/vendor/dist/gesture.task" },
        numHands: 2,
        minHandDetectionConfidence: 0.35,
        minHandPresenceConfidence: 0.35,
      });
      if (!current(n)) return handsModel.close();
      gesture = handsModel;
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      if (!current(n)) return media.getTracks().forEach((t) => t.stop());
      video.srcObject = media;
      media.getVideoTracks()[0].onended = () => {
        if (current(n)) stop();
      };
      video.hidden = false;
      await video.play();
      if (!current(n)) return;
      ready(
        combining()
          ? "Ready. Sign at a steady pace, about one second per sign. You can keep your hands up."
          : "Ready. After the countdown, sign one complete sentence without pausing between signs.",
      );
      video.scrollIntoView({ block: "nearest" });
    } catch {
      if (current(n)) {
        stop();
        status.textContent =
          "Camera unavailable. Check permission and go online for first use, or type below.";
      }
    }
  }
  function begin() {
    if (phase !== "ready") return;
    accept(null);
    composer.empty();
    phase = "countdown";
    record.disabled = true;
    record.textContent = "Get ready";
    status.textContent = "Start in 2…";
    video.scrollIntoView({ block: "nearest" });
    const at = performance.now() + 2000;
    progress.hidden = false;
    const limit = combining() ? 9000 : 6000;
    progress.max = limit;
    progress.value = 0;
    interval = setInterval(() => {
      const elapsed = performance.now() - at;
      if (elapsed < 0) {
        const msg = "Start in " + Math.ceil(-elapsed / 1000) + "…";
        if (status.textContent !== msg) status.textContent = msg;
        return;
      }
      if (phase === "countdown") {
        phase = "recording";
        status.textContent = "Sign now · up to " + limit / 1000 + " seconds";
        record.textContent = "Finish";
      }
      if (elapsed >= limit || snapshots.length >= limit / 100) return finish();
      if (video.readyState < 2 || !video.videoWidth) return;
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(
          1,
          (combining() ? 384 : 512) /
            Math.max(video.videoWidth, video.videoHeight),
        );
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        snapshots.push(canvas);
        canvas
          .getContext("2d")
          .drawImage(video, 0, 0, canvas.width, canvas.height);
        progress.value = elapsed;
        record.disabled = snapshots.length < 10;
      } catch {
        ready("Could not sample the camera. Try a shorter recording.");
      }
    }, 100);
  }
  async function finish() {
    if (phase !== "recording") return;
    phase = "analyzing";
    clearInterval(interval);
    record.disabled = true;
    record.textContent = "Checking…";
    status.textContent = "Checking the movement…";
    if (snapshots.length < 10)
      return ready("Too few frames. Please record again.");
    const n = epoch,
      frames = [];
    const steps = combining() ? snapshots.length : 10;
    progress.max = steps;
    progress.value = 0;
    try {
      for (let i = 0; i < steps; i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        if (!current(n)) return;
        const image =
          snapshots[Math.round(((snapshots.length - 1) * i) / (steps - 1))];
        if (combining()) {
          frames.push(gesture.recognize(image).landmarks);
          image.width = image.height = 0;
          progress.value = i + 1;
          continue;
        }
        const point = (p) => [p.x, (p.y * image.height) / image.width];
        const b = pose.detect(image).landmarks[0];
        frames.push({
          body: b ? [b[0], ...b.slice(11, 23)].map(point) : [],
          hands: gesture
            .recognize(image)
            .landmarks.map((hand) => hand.map(point)),
        });
        progress.value = i + 1;
      }
      const result = combining()
        ? composer.analyze(frames, words)
        : accept(sentenceFeatures(frames));
      ready(result);
    } catch {
      if (current(n))
        ready(
          "Tracking failed. Check that both hands are visible and try again.",
        );
    }
  }
  return {
    stop,
    enable: (enabled = true) => {
      start.disabled = !enabled;
    },
  };
}

async function conversation(initial = "") {
  stopAudio();
  mic?.abort();
  show("ISL conversation");
  const panel = node("div", "");
  panel.className = "conversation";
  const alive = () => modal.open && panel.isConnected;
  node(
    "p",
    "Camera suggestions are experimental. Check every word with the signer. Use a qualified interpreter for medical, legal or emergency decisions.",
    panel,
  );
  const mode = node("select", "", panel);
  mode.setAttribute("aria-label", "Signing mode");
  mode.className = "signingMode";
  node("option", "Match a sentence", mode).value = "fixed";
  node("option", "Combine signs", mode).value = "combine";
  node("option", "Live signing with a partner", mode).value = "partner";
  const tip = node(
    "p",
    "Choose a topic, then sign one listed sentence.",
    panel,
  );
  const options = node("div", "", panel);
  options.className = "signingOptions";
  const language = node("select", "", options),
    topic = node("select", "", options);
  language.setAttribute("aria-label", "Conversation language");
  node("option", "English", language).value = "en-IN";
  node("option", "हिन्दी", language).value = "hi-IN";
  topic.setAttribute("aria-label", "Sentence topic");
  node("option", "All topics", topic).value = "";
  const vocab = node("details", "", panel);
  vocab.className = "wordBank";
  const summary = node("summary", "Loading sentences…", vocab);
  const phrases = node("div", "", vocab);
  phrases.className = "phraseList";
  node("p", "Tap a phrase to use it without the camera.", vocab).className =
    "fine";
  node(
    "p",
    "In 308 recorded examples, the right sentence appeared among three suggestions 225 times with the correct topic and 135 times across all topics. Live results can differ.",
    vocab,
  ).className = "fine";
  const vocabulary = node("details", "", panel);
  vocabulary.className = "wordBank";
  vocabulary.hidden = true;
  node("summary", "Supported signs · 262", vocabulary);
  const wordsList = node("p", "", vocabulary);
  node(
    "p",
    "INCLUDE · Sridhar et al. · Hand landmarks by Bahia and Rani · MY-EAR motion classifier",
    vocabulary,
  ).className = "fine";
  node(
    "p",
    "In a test joining 356 sets of three isolated clips, only four had all three first suggestions correct. This is a drafting aid. Use live signing for open conversation.",
    vocabulary,
  ).className = "fine";
  const license = node("a", "CC BY 4.0", vocabulary);
  license.href = "https://creativecommons.org/licenses/by/4.0/";
  license.target = "_blank";
  license.rel = "noopener noreferrer";
  const partner = node("div", "", panel);
  partner.hidden = true;
  node(
    "p",
    "Invite one person who knows ISL. They can sign back or send an interpretation for you to read, edit and speak. You supply the partner. No interpreter is assigned.",
    partner,
  );
  node(
    "p",
    "The call opens separately and clears this conversation. Copy any turns you need first. Nothing from this draft is sent.",
    partner,
  ).className = "fine";
  const invite = button(
    "Create private signing link",
    async () => {
      invite.disabled = true;
      try {
        const keys = await api("calls", {});
        if (!alive() || mode.value !== "partner") return;
        dispose();
        familyCall(
          keys.host,
          location.origin + "/#interpret=" + keys.guest,
          true,
        );
      } finally {
        invite.disabled = false;
      }
    },
    partner,
  );
  invite.className = "primary";
  const cameraPanel = node("div", "", panel);
  cameraPanel.className = "sentenceCapture";
  const localTools = node("div", "", panel);
  const movementPanel = node("div", "", localTools);
  movementPanel.className = "movementReview";
  const choices = node("div", "", localTools);
  choices.className = "wordChoices";
  const draft = node("textarea", "", localTools);
  draft.setAttribute("aria-label", "Signed turn");
  draft.placeholder = "Choose a suggestion or type your message";
  draft.rows = 2;
  draft.maxLength = 500;
  draft.value = initial;
  const composer = compositionReview(
    movementPanel,
    language,
    draft,
    vocabulary,
  );
  const camera = sentenceCamera(cameraPanel, review, mode, composer);
  button("Speak message", () => readAloud(draft.value), localTools);
  button("Add signed turn", () => add(draft, true), localTools).className =
    "primary";
  const teach = button(
    "Remember this motion",
    () => {
      if (!recent || !draft.value.trim())
        return inform("Enter the intended phrase first.");
      if (personal.length >= 20)
        return inform(
          "Session limit reached. Clear this conversation to start again.",
        );
      personal.push([draft.value.trim(), recent]);
      teach.hidden = true;
      teaching.textContent =
        "Saved for this conversation only · " + personal.length + " of 20";
    },
    localTools,
  );
  teach.hidden = true;
  const teaching = node("p", "", localTools);
  teaching.className = "fine";
  teaching.setAttribute("role", "status");
  const thread = node("div", "", localTools);
  thread.setAttribute("role", "log");
  thread.setAttribute("aria-label", "Conversation turns");
  const replyTitle = node("h3", "Your partner’s reply", localTools);
  const reply = node("textarea", "", localTools);
  reply.setAttribute("aria-label", "Partner reply");
  reply.placeholder = "Type a reply or use dictation";
  reply.maxLength = 500;
  reply.rows = 2;
  const recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  let listener,
    revision = 0,
    model,
    bank,
    recent;
  const personal = [];
  const dictate = button(
    "Dictate reply",
    () => {
      if (listener) return listener.stop();
      window.speechSynthesis?.cancel();
      const speech = new recognition();
      speech.lang = language.value;
      speech.onresult = (e) => {
        if (listener !== speech) return;
        reply.value = (reply.value + " " + e.results[0][0].transcript)
          .trim()
          .slice(0, 500);
        resetVideos();
      };
      speech.onerror = () => {
        if (listener === speech)
          inform("Could not hear a reply. Try again or type.");
      };
      speech.onend = () => {
        if (listener === speech) resetMic();
      };
      speech.start();
      listener = speech;
      dictate.textContent = "Stop dictation";
    },
    localTools,
  );
  dictate.hidden = !recognition;
  button("Add reply", () => add(reply, false), localTools).className =
    "primary";
  button(
    "Show reply as signs",
    async () => {
      const value = reply.value.trim();
      if (!value) return inform("Enter a reply first.");
      resetVideos();
      const pending = revision;
      let entries = segment(value);
      if (entries.some((e) => !e.ids.length)) {
        node("p", "Checking the ISLRTC index…", videos);
        try {
          await loadIndex();
        } catch {}
        if (!alive() || pending !== revision) return;
        videos.replaceChildren();
        entries = segment(value);
      }
      const matches = entries
        .filter((e) => e.ids.length)
        .map((e) => ({ label: e.label, id: e.ids[0] }));
      const missing = entries.filter((e) => !e.ids.length).map((e) => e.label);
      if (missing.length)
        node("p", "No video for “" + missing.join("”, “") + "”", videos);
      if (!matches.length)
        return node(
          "p",
          "No matching signs. Show the written reply instead.",
          videos,
        );
      node(
        "p",
        "Dictionary signs in input order. This may miss the meaning of the sentence.",
        videos,
      );
      const player = node("div", "", videos);
      button(
        "Play " +
          matches.length +
          " matching " +
          (matches.length === 1 ? "sign" : "signs"),
        () => playSignVideos(player, matches),
        videos,
      );
    },
    localTools,
  );
  node(
    "p",
    (recognition
      ? "Dictation may send audio to your browser’s speech provider. "
      : "Dictation unavailable in this browser. ") +
      "Sign lookup can contact GitHub. Playing videos connects to YouTube.",
    localTools,
  ).className = "fine";
  const videos = node("div", "", localTools);
  function resetVideos() {
    revision++;
    videos.replaceChildren();
  }
  reply.oninput = resetVideos;
  function resetMic() {
    const old = listener;
    listener = null;
    dictate.textContent = "Dictate reply";
    if (old) old.onend = old.onerror = old.onresult = null;
    old?.abort();
  }
  function add(input, signed) {
    const value = input.value.trim();
    if (!value) return inform("Enter a message first.");
    $("error").textContent = "";
    const bubble = node("div", "", thread);
    bubble.className = signed ? "signed" : "reply";
    node("strong", signed ? "Signed" : "Reply", bubble);
    node("div", value, bubble);
    input.value = "";
    if (signed) {
      composer.empty();
      review(null);
      replyTitle.scrollIntoView({ block: "center" });
    } else {
      resetMic();
      resetVideos();
      thread.scrollIntoView({ block: "nearest" });
    }
    thread.scrollTop = thread.scrollHeight;
  }
  function clear() {
    camera.stop();
    resetMic();
    resetVideos();
    window.speechSynthesis?.cancel();
    composer.clear();
    personal.length = 0;
    teaching.textContent = reply.value = draft.value = "";
    thread.replaceChildren();
    review(null);
  }
  const copyTurns = button(
    "Copy conversation",
    async () => {
      if (!thread.childElementCount) return inform("Add a turn first.");
      await navigator.clipboard.writeText(thread.innerText);
      inform("Conversation copied.");
    },
    localTools,
  );

  const clearTurns = button("Clear conversation", clear, localTools);
  node(
    "p",
    "Turns and remembered movements are cleared on close. Nothing is saved to your account.",
    localTools,
  ).className = "fine";
  const credit = node("p", "Adapted from Elakkiya R · ", panel);
  credit.className = "fine";
  for (const [name, href] of [
    ["ISL-CSLTR", "https://doi.org/10.17632/kcmpdxky7p.1"],
    [
      "drblack00",
      "https://www.kaggle.com/datasets/drblack00/isl-csltr-indian-sign-language-dataset",
    ],
    ["CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"],
  ]) {
    const link = node("a", name, credit);
    link.href = href;
    link.target = "_blank";
    link.rel = "noreferrer noopener";
    credit.append(" ");
  }
  function pause() {
    if (document.hidden) {
      camera.stop();
      resetMic();
    }
  }
  document.addEventListener("visibilitychange", pause);
  window.addEventListener("pagehide", clear);
  function dispose() {
    modal.removeEventListener("close", dispose);
    document.removeEventListener("visibilitychange", pause);
    window.removeEventListener("pagehide", clear);
    clear();
    panel.remove();
  }
  modal.addEventListener("close", dispose, { once: true });
  function switchMode() {
    camera.stop();
    window.speechSynthesis?.cancel();
    review(null);
    composer.empty();
    resetMic();
    resetVideos();
    const fixed = mode.value === "fixed",
      live = mode.value === "partner";
    vocab.hidden = topic.hidden = !fixed;
    vocabulary.hidden = mode.value !== "combine";
    composer.show(!vocabulary.hidden);
    partner.hidden = !live;
    cameraPanel.hidden = live;
    options.hidden = live;
    localTools.hidden = live;
    credit.hidden = !fixed;
    if (live) partner.append(copyTurns);
    else localTools.insertBefore(copyTurns, clearTurns);
    copyTurns.hidden = live && !thread.childElementCount;
    tip.textContent = live
      ? "For open-ended conversation, use live video."
      : fixed
        ? "Choose a topic, then sign one listed sentence."
        : "Sign several words together for up to nine seconds. Review each movement before using the words. Facial expressions and ISL grammar are not recognized.";
    camera.enable(!fixed || !!bank);
    showList();
  }
  mode.onchange = switchMode;
  language.onchange = topic.onchange = showList;
  if (location.hash === "#combine" || location.hash === "#signcall") {
    mode.value = location.hash === "#combine" ? "combine" : "partner";
    switchMode();
  }
  function allowed(id) {
    return !topic.value || model.labels[id][0] === topic.value;
  }
  const label = (id) => model.labels[id][language.value === "hi-IN" ? 2 : 1];
  function choose(text) {
    draft.value = text;
    vocab.open = false;
    draft.focus();
  }
  function review(curve) {
    choices.replaceChildren();
    recent = curve;
    teach.hidden = !curve;
    if (curve)
      teaching.textContent =
        "To teach a personal phrase, edit the text and remember the motion for this session.";
    else teaching.textContent = "";
    if (!curve)
      return "No clear motion. Show both hands and your upper body, then try again.";
    const results = sentenceMatches(
      curve,
      bank.filter(([id]) => allowed(id)),
    );
    const own = sentenceMatches(curve, personal).filter((m) => m.score <= 0.42);
    const candidates = [
      ...new Set([
        ...own.slice(0, 1).map((m) => m.id),
        ...results
          .filter((m) => m.score <= 0.7)
          .slice(0, 3)
          .map((m) => label(m.id)),
      ]),
    ];
    for (const text of candidates) button(text, () => choose(text), choices);
    if (!candidates.length)
      return "No close match. Try again or type the intended phrase.";
    return "Possible matches · choose only if correct, or type your own.";
  }
  function showList() {
    if (mode.value === "combine") {
      wordsList.textContent = Object.keys(wordHindi)
        .map((key) => (language.value === "hi-IN" ? wordHindi[key] : key))
        .join(" · ");
      composer.draw();
      return;
    }
    if (!bank || mode.value !== "fixed") return;
    phrases.replaceChildren();
    for (let id = 0; id < model.labels.length; id++)
      if (allowed(id)) button(label(id), () => choose(label(id)), phrases);
    summary.textContent = "Supported sentences · " + phrases.childElementCount;
    if (recent) review(recent);
  }
  try {
    const response = await fetch("/sentences.json", {
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error();
    model = await response.json();
    if (!alive()) return;
    bank = decodeSentences(model);
    for (const name of new Set(model.labels.map((row) => row[0])))
      node("option", name, topic);

    showList();
    camera.enable();
  } catch {
    summary.textContent =
      "Sentence model unavailable. Reopen online or type below.";
  }
}

if (typeof document !== "undefined") {
  $("conversation").onclick = safe(() => conversation());
  if (["#conversation", "#combine", "#signcall"].includes(location.hash))
    safe(() => conversation())();
}
