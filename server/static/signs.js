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
async function loadIndex() {
  const source =
    "https://raw.githubusercontent.com/ISLRTC/iOSApp/8a20cf3b5f74af1d15be060697f444b54048e626/assets/data/words_json/";
  const indexes = await Promise.all(
    ["english", "hindi"].map(async (lang) => {
      const r = await fetch(source + "all_" + lang + ".json", {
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

function dictionary(initial = "", voiceOnly = false) {
  stopAudio();
  if (mic) mic.stop();
  show(voiceOnly ? "Text to voice" : "Speech and text to ISL");
  node(
    "p",
    voiceOnly
      ? "Enter English or Hindi text. Playback uses your device’s installed voices."
      : "Type or dictate a phrase. Play matching ISLRTC videos in word order. This is a word lookup, so check missing words and grammar. Playing a video contacts YouTube.",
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
  button("Load full ISLRTC index", async (e) => {
    e.target.disabled = true;
    try {
      await loadIndex();
      lookup();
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
  function lookup() {
    results.replaceChildren();
    player.replaceChildren();
    count.textContent =
      signIndex.size +
      " search terms. Full index loads from GitHub. Dictation may use online speech services.";
    const parts = segment(text.value);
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
