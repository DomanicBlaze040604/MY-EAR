"use strict";
async function camera(scan) {
  show(scan ? "Scan invitation" : "Gesture shortcuts");
  node(
    "p",
    scan
      ? "Point the camera at a MY-EAR invitation. Frames stay on this device."
      : "Personal shortcuts, not ISL. Try thumbs up, thumbs down or an open palm. Check the message before speaking. Frames stay on this device.",
  );
  const video = node("video", "");
  video.muted = true;
  video.playsInline = true;
  video.style.width = "100%";
  const status = node("p", "Loading…");
  status.setAttribute("role", "status");
  let active = true,
    model,
    media,
    interval;
  const close = () => {
    active = false;
    clearInterval(interval);
    media?.getTracks().forEach((t) => t.stop());
    model?.close();
    model = null;
  };
  modal.addEventListener("close", close, { once: true });
  document.addEventListener("visibilitychange", function hide() {
    if (document.hidden && active) {
      modal.close();
      close();
    }
    if (!active) document.removeEventListener("visibilitychange", hide);
  });
  try {
    if (scan) await import("/vendor/dist/jsQR.js");
    else {
      const { FilesetResolver, GestureRecognizer } = await import(
        "/vendor/dist/vision_bundle.mjs"
      );
      const files = await FilesetResolver.forVisionTasks("/vendor/dist");
      model = await GestureRecognizer.createFromOptions(files, {
        baseOptions: { modelAssetPath: "/vendor/dist/gesture.task" },
        runningMode: "VIDEO",
      });
    }
    if (!active) return close();
    media = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, facingMode: scan ? "environment" : "user" },
    });
    if (!active) return close();
    video.srcObject = media;
    await video.play();
    if (!active) return close();
    status.textContent = scan ? "Looking for QR…" : "Show a gesture";
    const buffer = document.createElement("canvas"),
      ctx = buffer.getContext("2d", { willReadFrequently: true });
    buffer.width = video.videoWidth;
    buffer.height = video.videoHeight;
    const shortcuts = {
      Thumb_Up: "Yes",
      Thumb_Down: "No",
      Open_Palm: "Please wait",
      Victory: "Thank you",
      Pointing_Up: "I have a question",
      Closed_Fist: "Please stop",
      ILoveYou: "I love you",
    };
    let previous,
      count = 0;
    const reply = !scan && node("input", "");
    if (!scan) {
      reply.setAttribute("aria-label", "Gesture message");
      button("Speak message", () => {
        if (!reply.value) throw Error("Show a gesture or type a message first");
        const u = new SpeechSynthesisUtterance(reply.value);
        u.lang = "en-IN";
        speechSynthesis.speak(u);
      });
    }
    interval = setInterval(() => {
      if (video.readyState < 2) return;
      if (scan) {
        ctx.drawImage(video, 0, 0);
        const { width, height, data } = ctx.getImageData(
          0,
          0,
          buffer.width,
          buffer.height,
        );
        const id = window
          .jsQR(data, width, height)
          ?.data.match(/#room=([\w-]{32})$/)?.[1];
        if (id) {
          close();
          enter(id);
        }
      } else {
        const gesture = model.recognizeForVideo(video, performance.now())
          .gestures[0]?.[0];
        const pose = gesture?.score > 0.75 ? gesture.categoryName : "";
        count = pose === previous ? count + 1 : 1;
        previous = pose;
        if (count === 3 && shortcuts[pose]) {
          status.textContent = pose.replaceAll("_", " ");
          reply.value = shortcuts[pose];
        }
      }
    }, 180);
  } catch (e) {
    close();
    if (modal.open) status.textContent = "Camera unavailable. " + e.message;
  }
}
$("gesture").onclick = safe(() => camera(false));
