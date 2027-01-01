"use strict";

// Find a sequence of word boundaries without requiring deliberate pauses.
// Frames are unmirrored MediaPipe hand landmarks at approximately 10 Hz.
const scoreSignWindow =
  typeof module !== "undefined" ? require("./isl.js").rankWords : rankWords;

function signChange(left, right) {
  if (!left.length || !right.length)
    return left.length === right.length ? 0.55 : 0.95;
  const movements = left.map((hand) =>
    Math.min(
      ...right.map((other) => {
        let delta = 0;
        for (const i of [0, 4, 8, 12, 16, 20])
          delta += Math.hypot(hand[i].x - other[i].x, hand[i].y - other[i].y);
        return delta / 6;
      }),
    ),
  );
  return Math.min(
    1,
    Math.max(...movements) * 6 + (left.length !== right.length ? 0.4 : 0),
  );
}

function signWindows(frames, model) {
  const first = frames.findIndex((h) => h.length);
  let last = frames.length;
  while (last > 0 && !frames[last - 1].length) last--;
  if (first < 0 || last - first < 5) return [];
  const input = frames.slice(first, last);
  const motion = input.map((h, i) => (i ? signChange(input[i - 1], h) : 0));
  if (!motion.some((v) => v > 0.06)) return [];
  // Always include local motion peaks. Sparse regular candidates bound the
  // cost of scoring long tracks and allow cuts in slow transitions.
  const cuts = [0];
  for (let t = 5; t <= input.length - 5; t++) {
    if (
      t % 3 === 0 ||
      (motion[t] > 0.28 &&
        motion[t] >= motion[t - 1] &&
        motion[t] > motion[t + 1])
    )
      cuts.push(t);
  }
  cuts.push(input.length);
  const dp = [{ value: 0, path: [] }];
  for (let end = 1; end < cuts.length; end++) {
    const b = cuts[end];
    let best;
    for (let start = end - 1; start >= 0; start--) {
      const a = cuts[start],
        len = b - a;
      if (len > 25) break;
      if (len < 5 || !dp[start]) continue;
      const span = input.slice(a, b);
      const visible = span.filter((h) => h.length).length;
      const moving = motion.slice(a + 1, b).some((v) => v > 0.06);
      const ranked =
        moving && visible >= Math.max(4, len * 0.42)
          ? scoreSignWindow(span, model)
          : [];
      const strength = ranked[0]?.score || 0;
      const change = a ? motion[a] : 0;
      // The class posterior alone is unreliable on partial movements.
      // Prefer complete signs, plausible lengths and clear changes of hand pose.
      const value =
        dp[start].value +
        Math.log(0.12 + strength) * 0.48 -
        0.014 * (len - 12) ** 2 +
        (a ? 1.25 * change - 1.55 : 0);
      if (!best || value > best.value) {
        const candidates =
          strength >= 0.1 ? ranked.slice(0, 3).map((r) => r.label) : [];
        best = {
          value,
          path: [
            ...dp[start].path,
            { start: a + first, end: b + first, candidates },
          ],
        };
      }
    }
    dp.push(best);
  }
  return dp.at(-1)?.path || [];
}

if (typeof module !== "undefined") module.exports = { signWindows, signChange };

// Suggestions only for simple subject + description clauses. Never infer a
// question, negation, tense, gender or missing content from the movements.
function phraseDraft(tokens, hindi, glossary) {
  if (tokens.length !== 2) return "";
  const [who, description] = tokens;
  const verbs = {
    I: ["I am", "मैं", "हूँ"],
    you: ["You are", "आप", "हैं"],
    he: ["He is", "वह", "है"],
    she: ["She is", "वह", "है"],
    we: ["We are", "हम", "हैं"],
    they: ["They are", "वे", "हैं"],
  };
  if (
    !Object.hasOwn(verbs, who) ||
    ![
      "happy",
      "sad",
      "sick",
      "healthy",
      "strong",
      "weak",
      "quiet",
      "poor",
      "rich",
      "Deaf",
    ].includes(description)
  )
    return "";
  const [english, subject, copula] = verbs[who];
  return hindi
    ? subject + " " + glossary[description] + " " + copula + "।"
    : english + " " + description + ".";
}
if (typeof module !== "undefined") module.exports.phraseDraft = phraseDraft;

// Only landmark tracks are kept during review. Edits are separate from the
// suggested glosses until the signer explicitly accepts the finished turn.
function compositionReview(container, language, draft, vocabulary) {
  const library = [];
  const personal = node("details", "", vocabulary.parentElement);
  personal.className = "sign-pack";
  vocabulary.after(personal);
  personal.hidden = true;
  const summary = node("summary", "", personal);
  node(
    "p",
    "Remember a corrected movement for this conversation. Download an encrypted .myear file to keep examples. It contains hand coordinates and labels. Keep your passphrase safe.",
    personal,
  );
  const names = node("div", "", personal);
  const pass = node("input", "", personal);
  pass.type = "password";
  pass.autocomplete = "new-password";
  pass.setAttribute("aria-label", "Sign file passphrase");
  pass.placeholder = "Passphrase · 12 or more characters";
  pass.maxLength = 256;
  const file = node("input", "", personal);
  file.type = "file";
  file.accept = ".myear";
  file.setAttribute("aria-label", "Personal sign file");
  const state = node("p", "", personal);
  state.setAttribute("role", "status");
  let generation = 0,
    busy = false;
  async function transfer(save) {
    const current = generation;
    busy = true;
    refresh();
    try {
      const result = save
        ? await sealSigns(library, pass.value)
        : await openSigns(file.files[0], pass.value);
      if (current !== generation || !container.isConnected || !modal.open)
        return;
      if (save) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(result);
        link.download = "my-ear-signs.myear";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      } else {
        if (library.length) throw Error("Open a file in an empty library.");
        library.push(...result);
        file.value = "";
        draw();
      }
      pass.value = "";
      state.textContent = save ? "Download started." : "Personal signs opened.";
    } catch (e) {
      if (current === generation) state.textContent = e.message;
    } finally {
      if (current === generation) {
        busy = false;
        refresh();
      }
    }
  }
  const save = button("Save personal signs", () => transfer(true), personal);
  const open = button("Open personal signs", () => transfer(false), personal);
  file.onchange = refresh;
  function refresh() {
    summary.textContent = "Personal signs · " + library.length + " / 20";
    file.disabled = busy || !!library.length;
    pass.disabled = busy;
    save.disabled = busy || !library.length;
    open.disabled = busy || !!library.length || !file.files.length;
    names.replaceChildren();
    library.forEach(({ label }, i) => {
      button(
        "Forget · " + label,
        () => {
          library.splice(i, 1);
          refresh();
          draw();
        },
        names,
      ).disabled = busy;
    });
  }
  refresh();
  let replay;
  function stopReplay() {
    clearInterval(replay);
    container.querySelectorAll("canvas").forEach((canvas) => canvas.remove());
  }
  function replayHands(card, clip) {
    stopReplay();
    const canvas = node("canvas", "", card);
    canvas.setAttribute("aria-label", "Hand movement preview");
    canvas.width = 400;
    canvas.height = 300;
    const ctx = canvas.getContext("2d");
    let i = 0;
    const drawFrame = () => {
      ctx.fillStyle = "#162754";
      ctx.fillRect(0, 0, 400, 300);
      ctx.lineCap = "round";
      ctx.lineWidth = 5;
      for (const [j, points] of clip[i].entries()) {
        ctx.strokeStyle = j ? "#ffd36b" : "#7aead6";
        for (const chain of [
          [0, 1, 2, 3, 4],
          [0, 5, 6, 7, 8],
          [5, 9, 10, 11, 12],
          [9, 13, 14, 15, 16],
          [13, 17, 18, 19, 20],
          [17, 0],
        ]) {
          ctx.beginPath();
          for (const k of chain)
            ctx.lineTo(400 * (1 - points[k].x), 300 * points[k].y);
          ctx.stroke();
        }
      }
      if (++i >= clip.length) clearInterval(replay);
    };
    replay = setInterval(drawFrame, 150);
    drawFrame();
  }
  let track = [],
    spans = [],
    model;
  function empty() {
    stopReplay();
    track = [];
    spans = [];
    container.replaceChildren();
  }
  const label = (key) => (language.value === "hi-IN" ? wordHindi[key] : key);
  function draw() {
    stopReplay();
    container.replaceChildren();
    if (!spans.length) return;
    const info = node(
      "p",
      "Check each movement. Tap a word or type a correction. Empty boxes are unresolved.",
      container,
    );
    info.className = "fine";
    const fields = node("div", "", container);
    const preview = node("p", "", container);
    preview.setAttribute("role", "status");
    const change = (start, end) => {
      const ranked = scoreSignWindow(track.slice(start, end), model);
      return {
        start,
        end,
        candidates:
          ranked[0]?.score >= 0.1 ? ranked.slice(0, 3).map((r) => r.label) : [],
      };
    };
    const value = (s) => (s.key ? label(s.key) : s.manual?.trim() || "");
    const proposal = () =>
      phraseDraft(
        spans.map((s) => s.key),
        language.value === "hi-IN",
        wordHindi,
      );
    const join = () => spans.map(value).join(" ");
    function append(text) {
      const combined = [draft.value.trim(), text].filter(Boolean).join(" ");
      if (combined.length > draft.maxLength)
        return inform("Your message is too long. Add a turn first.");
      draft.value = combined;
      empty();
      draft.focus();
    }
    const use = button("Use reviewed words", () => append(join()), container);
    use.className = "primary";
    const grammar = button("", () => append(proposal()), container);
    function update() {
      use.disabled = spans.some((s) => !value(s));
      preview.textContent = spans.map((s) => value(s) || "…").join(" ");
      grammar.hidden = !proposal();
      grammar.textContent = "Use sentence · " + proposal();
    }
    spans.forEach((s, index) => {
      const card = node("div", "", fields);
      card.className = "movementCard";
      const number = index + 1;
      node(
        "strong",
        "Movement " +
          number +
          " · " +
          (s.start / 10).toFixed(1) +
          "–" +
          (s.end / 10).toFixed(1) +
          " s",
        card,
      );
      const input = node("input", "", card);
      input.maxLength = 80;
      input.setAttribute("aria-label", "Movement " + number);
      input.placeholder = s.candidates.length
        ? "Choose or type"
        : "No clear match · type here";
      input.value = value(s);
      input.oninput = () => {
        s.key = null;
        s.manual = input.value;
        update();
      };
      for (const key of s.candidates) {
        const pick = button(
          label(key),
          () => {
            s.key = key;
            s.manual = null;
            input.value = value(s);
            update();
          },
          card,
        );
        pick.setAttribute(
          "aria-label",
          "Choose " + label(key) + " for movement " + number,
        );
      }
      const raw = track.slice(s.start, s.end);
      const clip = raw
        .filter((frame) => frame.length)
        .map((h) => [...h].sort((a, b) => a[0].x - b[0].x));
      if (clip.length >= 6 && library.length) {
        const known = closestSign(clip, library);
        if (known)
          button(
            "Personal · " + known,
            () => {
              s.key = null;
              s.manual = known;
              input.value = known;
              update();
            },
            card,
          );
      }
      const edit = node("div", "", card);
      button("Replay", () => replayHands(card, raw), edit).setAttribute(
        "aria-label",
        "Replay movement " + number,
      );
      if (clip.length >= 6 && clip.length <= 45) {
        const remember = button(
          "Remember",
          () => {
            if (!value(s)) throw Error("Choose or type the meaning first.");
            if (busy || library.length >= 20)
              throw Error(
                "Check your personal sign library before adding a movement.",
              );
            library.push({ label: value(s), clip });
            refresh();
            remember.disabled = true;
            remember.textContent = "Remembered";
          },
          edit,
        );
        remember.setAttribute("aria-label", "Remember movement " + number);
      }
      const replace = (n, ...items) => {
        spans.splice(index, n, ...items);
        draw();
      };
      if (s.end - s.start >= 8) {
        const split = button(
          "Split",
          () => {
            const mid = Math.round((s.start + s.end) / 2);
            replace(1, change(s.start, mid), change(mid, s.end));
          },
          edit,
        );
        split.setAttribute("aria-label", "Split movement " + number);
      }
      const next = spans[index + 1];
      if (next)
        button(
          "Merge next",
          () => replace(2, change(s.start, next.end)),
          edit,
        ).setAttribute("aria-label", "Merge movement " + number + " with next");
      button(
        "Remove",
        () => {
          replace(1);
          if (!spans.length) empty();
        },
        edit,
      ).setAttribute("aria-label", "Remove movement " + number);
    });
    update();
  }
  return {
    empty,
    draw,
    show(enabled) {
      personal.hidden = !enabled;
      pass.value = "";
      file.value = "";
      generation++;
      busy = false;
      refresh();
    },
    clear() {
      empty();
      library.length = 0;
      generation++;
      busy = false;
      pass.value = file.value = state.textContent = "";
      refresh();
    },
    analyze(frames, classifier) {
      empty();
      model = classifier;
      const results = signWindows(frames, model);
      if (!results.length)
        return "No clear sign sequence. Keep your hands in frame or type below.";
      spans = results;
      track = frames;
      draw();
      return (
        "Review " +
        spans.length +
        " detected movement" +
        (spans.length === 1 ? "" : "s") +
        " below. The suggested words can be wrong."
      );
    },
  };
}
