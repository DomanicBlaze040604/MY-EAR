"use strict";
// Normalise each hand to its palm size, retaining wrist motion relative to the
// first frame. Match sequences using dynamic time warping for speed variation.
function motionFeatures(clip) {
  return clip.map((frame) =>
    frame.map((hand, i) => {
      const wrist = hand[0],
        base = clip[0][i]?.[0] || wrist;
      const scale = Math.max(
        0.025,
        Math.hypot(hand[9].x - wrist.x, hand[9].y - wrist.y),
      );
      return [
        (wrist.x - base.x) / scale,
        (wrist.y - base.y) / scale,
        ...hand.flatMap((p) => [
          (p.x - wrist.x) / scale,
          (p.y - wrist.y) / scale,
        ]),
      ];
    }),
  );
}
function motionDistance(a, b) {
  if (!a.length || !b.length) return Infinity;
  let row = new Array(b.length + 1).fill(Infinity);
  row[0] = 0;
  for (const x of a) {
    const prev = row;
    row = [Infinity];
    b.forEach((y, j) => {
      let cost = 0;
      if (x.length !== y.length) cost = 1;
      else
        x.forEach((hand, k) => {
          const squared = hand.map((v, h) => (v - y[k][h]) ** 2);
          cost +=
            Math.sqrt(
              (squared[0] + squared[1]) * 0.07 +
                squared.slice(2).reduce((u, v) => u + v, 0) / 42,
            ) / x.length;
        });
      row.push(cost + Math.min(prev[j], prev[j + 1], row[j]));
    });
  }
  return row[b.length] / Math.max(a.length, b.length);
}
function closestSign(clip, library) {
  const x = motionFeatures(clip);
  const matches = library
    .map((s) => ({
      label: s.label,
      d: motionDistance(x, motionFeatures(s.clip)),
    }))
    .sort((a, b) => a.d - b.d);
  if (!matches.length || matches[0].d > 0.38) return null;
  const other = matches.find((m) => m.label !== matches[0].label);
  if (other && other.d - matches[0].d < 0.08) return null;
  return matches[0].label;
}
if (typeof module !== "undefined")
  module.exports = { motionFeatures, motionDistance, closestSign };
else
  $("personal").onclick = safe(async () => {
    stopAudio();
    show("My signs to speech");
    node(
      "p",
      "Teach a personal motion shortcut by recording a two-second example. Match one sign at a time. This only compares hand movements, so check every suggested reply.",
    );
    node(
      "p",
      "Examples use hand coordinates in memory. Closing this panel clears them. No recordings leave your device.",
    );
    const library = [];
    const label = node("input", "");
    label.placeholder = "Phrase to speak";
    label.setAttribute("aria-label", label.placeholder);
    label.maxLength = 150;
    const video = node("video", "");
    video.playsInline = true;
    video.muted = true;
    video.style.width = "100%";
    video.style.transform = "scaleX(-1)";
    const state = node("p", "Start the camera when ready.");
    state.setAttribute("role", "status");
    let model,
      media,
      active = true,
      recording = false;
    function stop() {
      media?.getTracks().forEach((t) => t.stop());
      model?.close();
      media = null;
      model = null;
    }
    modal.addEventListener(
      "close",
      () => {
        active = false;
        stop();
        library.length = 0;
        document.removeEventListener("visibilitychange", hide);
      },
      { once: true },
    );
    function hide() {
      if (document.hidden && video.isConnected) modal.close();
    }
    document.addEventListener("visibilitychange", hide);
    const start = button("Start camera", async () => {
      start.disabled = true;
      try {
        state.textContent = "Loading hand tracker…";
        const { FilesetResolver, GestureRecognizer } = await import(
          "/vendor/dist/vision_bundle.mjs"
        );
        const files = await FilesetResolver.forVisionTasks("/vendor/dist");
        model = await GestureRecognizer.createFromOptions(files, {
          baseOptions: { modelAssetPath: "/vendor/dist/gesture.task" },
          runningMode: "VIDEO",
          numHands: 2,
        });
        if (!active) return stop();
        media = await navigator.mediaDevices.getUserMedia({
          video: { width: 640 },
          audio: false,
        });
        if (!active) return stop();
        video.srcObject = media;
        await video.play();
        start.hidden = true;
        save.disabled = false;
        state.textContent =
          "Keep both hands in view. Enter a phrase and record its sign.";
      } catch (e) {
        stop();
        start.disabled = false;
        state.textContent = "Camera unavailable.";
        throw e;
      }
    });
    const save = button("Record example", () => capture(true)),
      match = button("Match sign", () => capture(false));
    save.disabled = match.disabled = true;
    const reply = node("input", "");
    reply.placeholder = "Review the match";
    reply.setAttribute("aria-label", reply.placeholder);
    button("Speak reply", () => {
      if (!reply.value.trim()) throw Error("Check the reply first.");
      const u = new SpeechSynthesisUtterance(reply.value);
      u.lang = /[ऀ-ॿ]/.test(reply.value) ? "hi-IN" : "en-IN";
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    });
    const saved = node("div", "");
    const replay = node("canvas", "");
    replay.hidden = true;
    replay.width = 480;
    replay.height = 360;
    replay.setAttribute("aria-label", "Hand landmark replay");
    const ctx = replay.getContext("2d");
    let animation;
    modal.addEventListener("close", () => cancelAnimationFrame(animation), {
      once: true,
    });
    function play(clip) {
      cancelAnimationFrame(animation);
      const start = performance.now();
      replay.hidden = false;
      function draw(t) {
        ctx.fillStyle = "#14203c";
        ctx.fillRect(0, 0, 480, 360);
        const i = Math.min(
          clip.length - 1,
          Math.floor(((t - start) * clip.length) / 2000),
        );
        for (const [j, points] of clip[Math.max(i, 0)].entries()) {
          ctx.strokeStyle = ctx.fillStyle = j ? "#ffd36b" : "#7aead6";
          ctx.lineWidth = 4;
          for (const indexes of [
            [0, 1, 2, 3, 4],
            [0, 5, 6, 7, 8],
            [5, 9, 10, 11, 12],
            [9, 13, 14, 15, 16],
            [13, 17, 18, 19, 20],
            [17, 0],
          ]) {
            ctx.beginPath();
            for (const index of indexes) {
              const { x, y } = points[index];
              ctx.lineTo((1 - x) * 480, y * 360);
            }
            ctx.stroke();
          }
          for (const { x, y } of points) {
            ctx.beginPath();
            ctx.arc((1 - x) * 480, y * 360, 5, 0, 2 * Math.PI);
            ctx.fill();
          }
        }
        if (t - start < 2000 && active) animation = requestAnimationFrame(draw);
      }
      animation = requestAnimationFrame(draw);
    }
    function list() {
      saved.replaceChildren();
      library.forEach(({ label, clip }, i) => {
        button("Replay · " + label, () => play(clip), saved);
        button(
          "Remove · " + label,
          () => {
            if (!recording) {
              cancelAnimationFrame(animation);
              replay.hidden = true;
              library.splice(i, 1);
              list();
            }
          },
          saved,
        );
      });
      match.disabled = !library.length;
    }
    async function capture(teaching) {
      if (recording || !active || !model) return;
      const phrase = label.value.trim();
      if (teaching && !phrase) throw Error("Enter a phrase.");
      if (teaching && library.length >= 20)
        throw Error("Remove an example first. Limit 20.");
      recording = true;
      match.disabled = save.disabled = true;
      reply.value = "";
      try {
        const clip = [];
        state.textContent = "Get ready…";
        await new Promise((r) => setTimeout(r, 700));
        const begin = performance.now();
        while (active && performance.now() - begin < 2000) {
          state.textContent =
            "Sign now · " +
            ((2000 - performance.now() + begin) / 1000).toFixed(1) +
            " s";
          const { landmarks } = model.recognizeForVideo(
            video,
            performance.now(),
          );
          if (landmarks.length)
            clip.push(landmarks.sort((a, b) => a[0].x - b[0].x));
          await new Promise((r) => setTimeout(r, 75));
        }
        if (!active) return;
        if (clip.length < 6) {
          state.textContent = "Too few frames. Keep hands visible and retry.";
          return;
        }
        if (teaching) {
          library.push({ label: phrase, clip });
          label.value = "";
          state.textContent = "Saved. Repeat the motion with Match sign.";
        } else {
          const result = closestSign(clip, library);
          reply.value = result || "";
          state.textContent = result
            ? "Possible match. Review before speaking."
            : "No clear match. Try again.";
        }
      } finally {
        recording = false;
        save.disabled = false;
        list();
      }
    }
  });
