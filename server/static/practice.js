"use strict";
const lessons = [
  [
    "Cochlear implants",
    "A hearing aid amplifies sound. A cochlear implant converts sound into electrical signals that stimulate the auditory nerve. An external processor works with an implanted receiver and electrodes. Results vary. An implant does not restore typical hearing.",
    "Which part is worn outside the body?",
    ["Speech processor", "Implanted receiver", "Electrode array"],
    0,
  ],
  [
    "Device care",
    "Protect the processor from water according to its model instructions. Check for low batteries and follow your clinic’s troubleshooting guide. If use becomes painful or performance changes suddenly, contact the implant team. Only a qualified professional should change a clinical map.",
    "Who should change a clinical map?",
    ["A friend", "The implant team", "A sales agent"],
    1,
  ],
  [
    "Indian Sign Language",
    "ISL is a visual language with its own grammar. Facial expressions, hand movement, body location and context can change meaning. A series of dictionary clips may miss these details.",
    "What matters in addition to hand shape?",
    ["Microphone volume", "Video file size", "Facial expression and context"],
    2,
  ],
  [
    "Working with an interpreter",
    "Face the signer, keep hands and face visible and speak directly to your conversation partner. Pause for interpretation. Ask what communication style the person prefers.",
    "How do you begin?",
    [
      "Ask about communication preferences",
      "Talk only to the interpreter",
      "Block the view of your hands",
    ],
    0,
  ],
];
$("course").onclick = safe(async () => {
  await learning.open();
  show("Lessons and games");
  learning.label();
  const key = "myear.practice.v1";
  const completed = new Set(JSON.parse(learning.get(key) || "[]"));
  const state = node("p", ""),
    menu = node("div", ""),
    panel = node("div", "");
  function display() {
    state.textContent =
      completed.size +
      " of " +
      lessons.length +
      " lessons complete";
    menu.replaceChildren();
    lessons.forEach(([title, text, question, answers, correct], i) => {
      button(
        (completed.has(i) ? "✓ " : "") + title,
        () => {
          panel.replaceChildren();
          node("h3", title, panel);
          node("p", text, panel);
          node("strong", question, panel);
          const feedback = node("p", "", panel);
          feedback.setAttribute("role", "status");
          answers.forEach((a, j) =>
            button(
              a,
              () => {
                if (j !== correct) {
                  feedback.textContent = "Read the lesson and try again.";
                  return;
                }
                feedback.textContent = "Correct";
                completed.add(i);
                learning.set(key, [...completed]);
                display();
              },
              panel,
            ),
          );
          if (i === 0) {
            const link = node("a", "Read more at NIDCD", panel);
            link.href = "https://www.nidcd.nih.gov/health/cochlear-implants";
            link.target = "_blank";
            link.rel = "noopener";
          }
          if (i === 2)
            button("Explore ISL videos", () => dictionary("thank you"), panel);
        },
        menu,
      );
    });
    button("Play word match", game, menu).className = "primary";
    button(
      "Reset progress",
      () => {
        completed.clear();
        learning.set(key, []);
        display();
        panel.replaceChildren();
      },
      menu,
    );
  }
  function game() {
    let score = 0,
      round = 0;
    function shuffle(a) {
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    const pool = shuffle([...coreSigns]).slice(0, 5);
    function next() {
      panel.replaceChildren();
      if (round === pool.length) {
        node("h3", "Score · " + score + " / 5", panel);
        button("Play again", game, panel);
        return;
      }
      const answer = pool[round];
      node("h3", "Match " + answer[0] + " · " + (round + 1) + "/5", panel);
      const choices = node("div", "", panel);
      const options = shuffle([
        answer,
        ...shuffle(coreSigns.filter((s) => s !== answer)).slice(0, 2),
      ]);
      for (const option of options)
        button(
          option[1],
          () => {
            if (answer === option) score++;
            choices.replaceChildren();
            node(
              "p",
              (answer === option ? "Correct" : "Answer") + " · " + answer[1],
              panel,
            );
            const player = node("div", "", panel);
            button("See the ISL sign", () => playSignVideos(player, [
              { label: answer[0] + " · " + answer[1], id: answer[2] }
            ]), panel);
            round++;
            button("Next round", next, panel);
          },
          choices,
        );
    }
    next();
  }
  display();
});
$("therapy").onclick = () => {
  stopAudio();
  show("Speech practice");
  node(
    "p",
    "Listen, record and compare at your own pace. Recording stays in this tab and stops after 15 seconds. This is a practice exercise, not a clinical assessment.",
  );
  const text = node("textarea", "");
  text.setAttribute("aria-label", "Practice phrase");
  text.value = "Please speak slowly.";
  for (const phrase of [
    "My appointment is today.",
    "Could you repeat that?",
    "कृपया धीरे बोलिए।",
    "मुझे पानी चाहिए।",
  ])
    button(phrase, () => (text.value = phrase));
  const state = node("p", "Ready");
  state.setAttribute("role", "status");
  let stream, recorder, timer, url;
  const playback = node("audio", "");
  playback.controls = true;
  playback.hidden = true;
  function release() {
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
  }
  function stop() {
    if (recorder?.state === "recording") recorder.stop();
    release();
  }
  button("Hear example", () => {
    if (stream) throw Error("Finish recording first.");
    const line = new SpeechSynthesisUtterance(text.value);
    line.lang = /[ऀ-ॿ]/.test(text.value) ? "hi-IN" : "en-IN";
    line.onerror = () =>
      inform("Voice unavailable. Check installed languages.");
    speechSynthesis.cancel();
    speechSynthesis.speak(line);
  });
  const toggle = button("Record voice", async () => {
    if (stream) return stop();
    toggle.disabled = true;
    try {
      window.speechSynthesis?.cancel();
      playback.pause();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!modal.open || !state.isConnected) return release();
      const chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        if (!modal.open || !state.isConnected) return;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(
          new Blob(chunks, { type: recorder.mimeType }),
        );
        playback.src = url;
        playback.hidden = false;
        state.textContent = "Play your recording below";
        toggle.textContent = "Record voice";
      };
      recorder.start();
      timer = setTimeout(stop, 15000);
      state.textContent = "Recording…";
      toggle.textContent = "Stop recording";
    } catch (e) {
      release();
      throw e;
    } finally {
      toggle.disabled = false;
    }
  });
  modal.addEventListener(
    "close",
    () => {
      stop();
      playback.pause();
      playback.removeAttribute("src");
      if (url) URL.revokeObjectURL(url);
    },
    { once: true },
  );
};
