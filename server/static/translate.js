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
  button("Sign to text and voice", fingerspell).className = "primary";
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

async function fingerspell() {
  stopAudio();
  show("Sign to text and voice");
  node(
    "p",
    "Experimental ISL fingerspelling. Hold a letter or digit still, keeping both hands visible. Add each suggestion to build a message. This reads individual hand shapes and can miss movement or confuse similar signs.",
  );
  node(
    "p",
    "Camera analysis stays on this device. Review your draft before speaking or sharing it.",
  );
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
  let stream,
    tracker,
    interval,
    active = true,
    last,
    streak = 0,
    letter;
  const stop = () => {
    clearInterval(interval);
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
    start.disabled = false;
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
        fetch("/fingers.json").then((r) => r.json()),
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
      interval = setInterval(() => {
        if (video.readyState < 2) return;
        const now = performance.now();
        const {landmarks} = tracker.recognizeForVideo(video, now);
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
      }, 160);
    } catch (e) {
      stop();
      throw e;
    }
  });
  const add = button("Add character", () => {
    if (letter) out.value = (out.value + letter).slice(0, 500);
  });
  add.className = "primary";
  add.disabled = true;
  const out = node("textarea", "");
  out.setAttribute("aria-label", "Signed message");
  out.placeholder = "Your editable message";
  out.maxLength = 500;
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
if (typeof module !== "undefined") module.exports = { fingerLetter, autoSpeller };
else {
  $("translate").onclick = safe(translator);
  $("spell").onclick = safe(fingerspell);
  $("roomSpell").onclick = safe(fingerspell);
  if (location.hash === "#translate") translator();
}
