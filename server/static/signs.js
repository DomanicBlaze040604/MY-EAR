"use strict";
// Curated links to ISLRTC, plus Hindi search aliases. No video files are bundled.
const coreSigns = [
  ["water", "पानी", "SlORjr0kUM4"],
  ["pain", "दर्द", "BaXoF_r5D4w"],
  ["fever", "बुखार", "xQIXN-eQZ7I"],
  ["headache", "सिरदर्द", "AaHFB_q7AO0"],
  ["interpreter", "दुभाषिया", "IctKxBrrjJI"],
  ["deaf", "बधिर", "F8ZmweysvHM"],
  ["hard of hearing", "कम सुनाई देता है", "WISR3HEeKgU"],
  ["ear", "कान", "3jg1TpRzkGs"],
  ["appointment", "अपॉइंटमेंट", "c4HojUA2FGE"],
  ["please", "कृपया", "vMbLDoCayk8"],
  ["thank you", "धन्यवाद", "wK8amEJAK1Y"],
  ["emergency", "आपातकाल", "hnwJMWsU8tg"],
  ["nurse", "नर्स", "IBYqJ-C2FsA"],
  ["allergy", "एलर्जी", "q_HxcWofEZU"],
  ["yes", "हाँ", "LAT-u9Ww5ZU"],
  ["no", "नहीं", "CXEDTo1PXCg"],
  ["read", "पढ़ना", "OWya5pey33I"],
  ["write", "लिखना", "UFePdoNR_KM"],
  ["today", "आज", "Iji2l3tYxHc"],
  ["tomorrow", "कल", "0DYb-qL1t0A"],
];
const signIndex = new Map();
function normalized(s) {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}
function addSign(label, id) {
  const key = normalized(label);
  if (!key || !/^[\w-]{11}$/.test(id)) return;
  if (!signIndex.has(key)) signIndex.set(key, new Set());
  signIndex.get(key).add(id);
}
for (const [en, hi, id] of coreSigns) {
  addSign(en, id);
  addSign(hi, id);
}
let indexPromise;
function loadIndex() {
  if (!indexPromise) indexPromise = fetchIndex().catch(error => {
    indexPromise = null;
    throw error;
  });
  return indexPromise;
}
async function fetchIndex() {
  const source =
    "https://raw.githubusercontent.com/ISLRTC/iOSApp/8a20cf3b5f74af1d15be060697f444b54048e626/assets/data/words_json/";
  const indexes = await Promise.all(
    ["english", "hindi"].map(async (lang) => {
      const r = await fetch(source + "all_" + lang + ".json", {
        signal: AbortSignal.timeout(12000),
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!r.ok)
        throw Error(
          "Could not load the full index. The short list still works.",
        );
      return r.json();
    }),
  );
  for (const rows of indexes)
    for (const { title, url } of rows) {
      if (typeof title !== "string") continue;
      for (const part of title.split(","))
        addSign(part.replace(/\s*\((sign|संकेत)\s*\d+\)/gi, ""), url);
    }
}
function segment(text) {
  const words = normalized(text).split(" ").filter(Boolean),
    out = [];
  for (let i = 0; i < words.length; ) {
    let n = Math.min(12, words.length - i);
    while (n > 1 && !signIndex.has(words.slice(i, i + n).join(" "))) n--;
    const label = words.slice(i, i + n).join(" ");
    out.push({ label, ids: [...(signIndex.get(label) || [])] });
    i += n;
  }
  return out;
}
// Keep all sign navigation in this panel. Only load an embed after a user action.
function playSignVideos(panel, entries, index = 0) {
  const entry = entries[index];
  if (!entry || !/^[\w-]{11}$/.test(entry.id)) throw Error("Sign unavailable");
  panel.replaceChildren();
  const caption = node("strong", (index + 1) + " / " + entries.length + " · " + entry.label, panel);
  caption.setAttribute("role", "status");
  const frame = node("iframe", "", panel);
  frame.title = "ISLRTC · " + entry.label;
  frame.referrerPolicy = "strict-origin";
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
  frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  frame.allowFullscreen = true;
  frame.src = "https://www.youtube-nocookie.com/embed/" + entry.id +
    "?playsinline=1&autoplay=1&rel=0";
  const go = (n) => playSignVideos(panel, entries, n);
  if (entries.length > 1) {
    button("Previous sign", () => go(index - 1), panel).disabled = index === 0;
    button("Next sign", () => go(index + 1), panel).disabled = index === entries.length - 1;
  }
  button("Replay", () => go(index), panel);
  button("Close video", () => panel.replaceChildren(), panel);
  node("p", "Tap play if needed. If embedding is unavailable, try another sign or variant here.", panel).className = "fine";
  panel.scrollIntoView({ block: "nearest" });
}
modal.addEventListener("close", () => {
  body.querySelectorAll("iframe").forEach(frame => frame.remove());
});
$("videoDictionary").onclick = () => dictionary();

// MY-EAR practice sequences. Publishers retain the original videos.
function openLessons() {
  stopAudio();
  if (mic) mic.stop();
  const storageKey = "myear.lessonAnswers.1";
  let mastered = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (Array.isArray(saved))
      mastered = new Set(coreSigns.map(s => s[2]).filter(id => saved.includes(id)));
  } catch {}
  const lessons = [
    ["Everyday conversation", [9, 10, 14, 15, 4]],
    ["At the hospital", [0, 8, 11, 12, 13]],
    ["Describing symptoms", [1, 2, 3, 5, 7]],
    ["Reading and planning", [6, 16, 17, 18, 19]],
  ];
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify([...mastered])); }
    catch { inform("Progress is only available until you close this lesson."); }
  }
  function menu() {
    show("Basic ISL course");
    node("p", "Watch the sign, practise it, then try a video quiz. Pressing play loads an ISLRTC video from YouTube here.");
    const progress = node("progress", "");
    progress.max = coreSigns.length;
    progress.value = mastered.size;
    progress.setAttribute("aria-label", "Signs correctly identified");
    node("p", mastered.size + " of 20 signs identified · progress on this device");
    for (const [name, indices] of lessons) {
      const list = indices.map(i => coreSigns[i]);
      const count = list.filter(([, , id]) => mastered.has(id)).length;
      const row = node("div", "");
      row.className = "lessonRow";
      node("h3", name + " · " + count + "/5", row);
      node("p", list.map(([en]) => en).join(" · "), row).className = "fine";
      button("Watch " + name, () => watch(name, list), row).className = "primary";
      button("Quiz · " + name, () => quiz(name, list), row);
    }
    button("Search the video dictionary", () => dictionary());
    if (mastered.size) button("Reset lesson progress", () => {
      if (!confirm("Clear the quiz results on this device?")) return;
      mastered.clear(); menu(); save();
    });
  }
  const entries = list => list.map(([en, hi, id]) => ({label: en + " · " + hi, id}));
  function watch(name, list) {
    show(name);
    const panel = node("div", "");
    button("Try this quiz", () => quiz(name, list));
    button("All lessons", menu);
    playSignVideos(panel, entries(list));
  }
  function quiz(name, list) {
    const questions = entries(list);
    for (let i = questions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [questions[i], questions[j]] = [questions[j], questions[i]];
    }
    let score = 0;
    function ask(index) {
      show(name + " · quiz");
      if (index === questions.length) {
        node("p", score + " of 5 correct this round").className = "target";
        button("Practise again", () => watch(name, list));
        button("All lessons", menu);
        return;
      }
      const question = questions[index];
      const panel = node("div", "");
      const choices = node("div", "");
      const note = node("p", "");
      note.setAttribute("role", "status");
      for (const item of entries(list)) {
        button(item.label, () => {
          choices.querySelectorAll("button").forEach(b => b.disabled = true);
          const right = item.id === question.id;
          if (right) {
            score++;
            mastered.add(question.id);
            save();
          }
          note.textContent = (right ? "Correct! " : "The answer is ") + question.label;
          button(index === 4 ? "See results" : "Next question", () => ask(index + 1)).focus();
        }, choices);
      }
      button("All lessons", menu);
      playSignVideos(panel, [{id: question.id, label: "Which sign? " + (index + 1) + " of 5"}]);
    }
    ask(0);
  }
  menu();
}
$("islLessons").onclick = safe(openLessons);
if (new URLSearchParams(location.search).get("player") === "1") {
  // Give embedded mobile screens a small home view when the dialog closes.
  for (const el of document.body.children) {
    if (el !== modal && el !== $("notice")) el.hidden = true;
  }
  document.body.classList.add("lessonPlayer");
  const hub = node("div", "", document.body);
  hub.className = "lessonHub";
  node("h1", "Sign videos", hub);
  button("Basic ISL course", openLessons, hub).className = "primary";
  button("Video dictionary", () => dictionary(), hub);
}
if (location.hash === "#lessons") openLessons();
if (location.hash === "#dictionary") dictionary();

function dictionary(initial = "", voiceOnly = false) {
  stopAudio();
  if (mic) mic.stop();
  show(voiceOnly ? "Text to voice" : "Speech and text to ISL");
  node(
    "p",
    voiceOnly
      ? "Enter English or Hindi text. Playback uses your device’s installed voices."
      : "Type or dictate a phrase. Play matching ISLRTC videos in word order. This is a word lookup, so check missing words and grammar. Playing a video contacts YouTube. Dictation may use online speech services.",
  );
  const text = node("textarea", "");
  text.placeholder = "Try “water please” or “बुखार”";
  text.maxLength = 500;
  text.value = initial;
  text.setAttribute("aria-label", "Words to sign");
  button("Speak text", () => readAloud(text.value)).className = voiceOnly
    ? "primary"
    : "";
  button("Stop voice", () => window.speechSynthesis?.cancel());
  if (voiceOnly) {
    button("Roman → हिन्दी", () => hindi(text));
    button("Show as signs", () => {
      window.speechSynthesis?.cancel();
      dictionary(text.value);
    });
    text.focus();
    return;
  }
  const language = node("select", "");
  language.setAttribute("aria-label", "Recognition language");
  node("option", "English", language).value = "en-IN";
  node("option", "हिन्दी", language).value = "hi-IN";
  let recognizer;
  const voice = button("Dictate", () => {
    if (recognizer) return recognizer.stop();
    const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Speech) throw Error("Speech unavailable. Type a word instead.");
    recognizer = new Speech();
    recognizer.lang = language.value;
    recognizer.onresult = (e) => {
      clearTimeout(timer);
      text.value = e.results[0][0].transcript.slice(0, 500);
      lookup();
    };
    recognizer.onerror = (e) => {
      if (text.isConnected) inform(e.error);
    };
    recognizer.onend = () => {
      recognizer = null;
      voice.textContent = "Dictate";
    };
    recognizer.start();
    voice.textContent = "Stop";
  });
  modal.addEventListener("close", () => recognizer?.abort(), { once: true });
  button("Play matching signs", () => {
    clearTimeout(timer);
    lookup();
    const matched = segment(text.value).filter((part) => part.ids.length);
    if (!matched.length)
      throw Error("No matches. Load the full index or try a different word.");
    if (matched.length > 30) throw Error("Use up to 30 signs at a time.");
    playSignVideos(player, matched.map(part => ({ label: part.label, id: part.ids[0] })));
  }).className = "primary";
  button("Roman → हिन्दी", async () => {
    await hindi(text);
    lookup();
  });
  const expand = button("Load full ISLRTC index", async (e) => {
    e.target.disabled = true;
    try {
      await loadIndex();
      if (text.isConnected) lookup();
    } finally {
      e.target.disabled = false;
    }
  });
  const count = node("p", "");
  count.className = "fine";
  const results = node("div", "");
  results.className = "signList";
  const player = node("div", "");
  function play(label, id) {
    clearTimeout(timer);
    playSignVideos(player, [{ label, id }]);
  }
  let requested = false;
  function lookup() {
    if (!text.isConnected) return;
    results.replaceChildren();
    player.replaceChildren();
    const parts = segment(text.value);
    const full = signIndex.size > coreSigns.length * 2;
    expand.hidden = full;
    count.textContent = signIndex.size + " search terms. " +
      (full ? "Full ISLRTC index loaded." : "Unknown words trigger a dictionary download from GitHub. Only the index is requested.");
    if (!full && !requested && parts.some(p => !p.ids.length)) {
      requested = true;
      count.textContent = "Loading English and Hindi indexes…";
      loadIndex().then(() => {
        if (!player.firstChild && text.isConnected) lookup();
      }).catch(() => {
        count.textContent = "Full index unavailable. Use the short list or retry.";
      });
    }
    if (parts.length)
      node(
        "small",
        parts.filter((p) => p.ids.length).length +
          " of " +
          parts.length +
          " matched · unmatched words are skipped",
        results,
      );
    for (const { label, ids } of parts) {
      if (!ids.length) node("span", label + " · no match", results);
      ids
        .slice(0, 5)
        .forEach((id, i) =>
          button(
            label + (ids.length > 1 ? " · " + (i + 1) : ""),
            () => play(label, id),
            results,
          ),
        );
    }
    const q = normalized(text.value);
    if (!parts.length || parts.some((p) => !p.ids.length)) {
      node(
        "small",
        q ? "Related entries" : "Clinic and everyday signs",
        results,
      );
      let total = 0;
      for (const [label, ids] of signIndex) {
        if (!label.includes(q)) continue;
        button(label, () => play(label, [...ids][0]), results);
        if (++total === 12) break;
      }
    }
  }
  let timer;
  text.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(lookup, 170);
  };
  lookup();
}
$("dictionary").onclick = () => dictionary();
$("captionSign").onclick = () =>
  dictionary($("message").value || lines.at(-1)?.text || "");
