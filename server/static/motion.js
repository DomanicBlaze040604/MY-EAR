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
// Hands leaving the frame for 450 ms separate deliberate signs. A long
// unbroken movement must end before another guess is possible.
function segmentMotions() {
  let clip = [], last = 0, tooLong = false;
  return (hands, time) => {
    let finished = null;
    if ((clip.length || tooLong) && time - last >= 450) {
      if (clip.length >= 6 && !tooLong) finished = clip;
      clip = [];
      tooLong = false;
    }
    if (hands.length) {
      last = time;
      if (!tooLong) clip.push([...hands].sort((a, b) => a[0].x - b[0].x));
      if (clip.length > 45) {
        clip = [];
        tooLong = true;
        return "long";
      }
    }
    return finished;
  };
}
function taughtSequence(text, library) {
  const words = s => s.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const bank = library.map(item => ({...item, words:words(item.label)}))
    .filter(item => item.words.length)
    .sort((a,b) => b.words.length - a.words.length);
  const tokens = words(text), clips = [], missing = [];
  for (let i = 0; i < tokens.length;) {
    const item = bank.find(e => e.words.every((word,j) => word === tokens[i+j]));
    if (item) {
      clips.push(item);
      i += item.words.length;
    } else missing.push(tokens[i++]);
  }
  return {clips, missing};
}
if (typeof module !== "undefined")
  module.exports = { motionFeatures, motionDistance, closestSign, segmentMotions, taughtSequence };
else
  $("personal").onclick = safe(async () => {
    stopAudio();
    show("My signs to speech");
    node(
      "p",
      "Teach a personal motion shortcut by recording a two-second example. For a sequence, sign for about two seconds, then lower both hands out of sight for half a second between signs. This only compares hand movements, so check every suggested reply.",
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
    let loop = null;
    function stop() {
      clearInterval(loop);
      loop = null;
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
    const continuous = button("Start continuous matching", () => {
      if (loop !== null) return endLoop();
      if (!model || recording || !library.length) return;
      const segment = segmentMotions();
      save.disabled = match.disabled = true;
      continuous.textContent = "Stop continuous matching";
      state.textContent = "Signing · lower your hands between signs.";
      loop = setInterval(() => {
        try {
          const t = performance.now();
          const {landmarks} = model.recognizeForVideo(video, t);
          const clip = segment(landmarks,t);
          if (!clip) return;
          if (clip === "long") {
            state.textContent = "Movement too long. Lower both hands and try again.";
            return;
          }
          const result = closestSign(clip,library);
          if (result) {
            const next = (reply.value.trim() + " " + result).trim();
            if (next.length > 500) {
              endLoop();
              state.textContent = "Reply full. Review before continuing.";
              return;
            }
            reply.value = next;
            state.textContent = "Added " + result + ". Sign again or stop and review.";
          } else state.textContent = "No clear match. Try that sign again.";
        } catch {
          endLoop();
          state.textContent = "Tracking paused. Check your camera.";
        }
      }, 80);
    });
    continuous.disabled = true;
    function endLoop() {
      clearInterval(loop);
      loop = null;
      save.disabled = false;
      continuous.textContent = "Start continuous matching";
      state.textContent = "Stopped. Review your message before speaking.";
      list();
    }
    button("Clear reply", () => {reply.value = ""});
    reply.maxLength = 500;
    node("p", "Type a reply above or use the matched words. Replay animates only the hand movements you taught.").className = "fine";
    const feedback = node("p", "");
    feedback.setAttribute("role", "status");
    button("Animate my reply", () => {
      const {clips, missing} = taughtSequence(reply.value, library);
      if (!clips.length) throw Error("Teach a matching example first.");
      if (clips.length > 20) throw Error("Replay up to 20 signs at a time.");
      feedback.textContent = missing.length ? "Skipped untrained words · " + missing.join(", ") : "";
      play(clips);
    });
    button("Stop animation", () => {
      cancelAnimationFrame(animation);
      replay.hidden = true;
      caption.textContent = "";
    });
    const caption = node("strong", "");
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
    function play(sequence) {
      cancelAnimationFrame(animation);
      const start = performance.now();
      replay.hidden = false;
      function draw(t) {
        ctx.fillStyle = "#14203c";
        ctx.fillRect(0, 0, 480, 360);
        const elapsed = Math.max(0, t - start);
        const n = Math.min(sequence.length - 1, Math.floor(elapsed / 2000));
        const {clip,label} = sequence[n];
        const title = (n+1) + " / " + sequence.length + " · " + label;
        if (caption.textContent !== title) caption.textContent = title;
        const i = Math.min(clip.length - 1,
          Math.floor((elapsed - n*2000) * clip.length / 2000));
        ctx.lineCap = ctx.lineJoin = "round";
        for (const [j, points] of clip[Math.max(i, 0)].entries()) {
          ctx.strokeStyle = ctx.fillStyle = j ? "#ffd36b" : "#7aead6";
          const radius = Math.max(3, Math.min(11, Math.hypot(
            (points[0].x - points[9].x) * 480, (points[0].y - points[9].y) * 360
          ) * .115));
          ctx.lineWidth = radius * 1.65;
          ctx.beginPath();
          for (const k of [0,1,5,9,13,17]) ctx.lineTo((1-points[k].x)*480, points[k].y*360);
          ctx.closePath();
          ctx.fill();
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
            ctx.arc((1 - x) * 480, y * 360, radius, 0, 2 * Math.PI);
            ctx.fill();
          }
        }
        if (elapsed < 2000 * sequence.length && active) animation = requestAnimationFrame(draw);
      }
      animation = requestAnimationFrame(draw);
    }
    function list() {
      saved.replaceChildren();
      library.forEach(({ label, clip }, i) => {
        button("Replay · " + label, () => play([{label,clip}]), saved);
        button(
          "Remove · " + label,
          () => {
            if (!recording && loop === null) {
              caption.textContent = "";
              cancelAnimationFrame(animation);
              replay.hidden = true;
              library.splice(i, 1);
              list();
            }
          },
          saved,
        );
      });
      continuous.disabled = match.disabled = !library.length;
    }
    async function capture(teaching) {
      if (recording || !active || !model || loop !== null) return;
      const phrase = label.value.trim();
      if (teaching && !phrase) throw Error("Enter a phrase.");
      if (teaching && library.length >= 20)
        throw Error("Remove an example first. Limit 20.");
      recording = true;
      continuous.disabled = match.disabled = save.disabled = true;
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
