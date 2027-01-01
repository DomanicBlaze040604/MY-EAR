"use strict";
// Keep originals, intermediate frames and soundtrack on this device.
function postEditor(input, own) {
  const panel = node("section", "");
  panel.className = "socialPost editor";
  panel.hidden = true;
  let output,
    dirty = false,
    busy = false,
    dispose = () => {};
  own(() => dispose());
  input.onchange = () => {
    dispose();
    const file = input.files[0];
    output = null;
    dirty = false;
    busy = false;
    panel.replaceChildren();
    panel.hidden = input.files.length !== 1;
    if (panel.hidden) return;
    const movie = file.type.startsWith("video/");
    let active = true,
      previewURL,
      abort;
    const src = URL.createObjectURL(file);
    const source = document.createElement(movie ? "video" : "img");
    source.playsInline = true;
    const summary = node("details", "", panel);
    node("summary", "Edit media", summary);
    const canvas = node("canvas", "", summary);
    canvas.setAttribute("aria-label", "Edit preview");
    const ctx = canvas.getContext("2d");
    const options = node("fieldset", "", summary);
    node("legend", "Frame and sound", options);
    function control(name, type, value) {
      const label = node("label", name, options);
      const el = node(type === "select" ? "select" : "input", "", label);
      if (type !== "select") el.type = type;
      el.setAttribute("aria-label", name);
      if (value !== undefined) el.value = value;
      return el;
    }
    const ratio = control("Crop", "select");
    for (const [label, r] of [
      ["Original", 0],
      ["Square", 1],
      ["Portrait 9 × 16", 9 / 16],
      ["Landscape 16 × 9", 16 / 9],
    ])
      node("option", label, ratio).value = r;
    const tone = control("Filter", "select");
    for (const [label, f] of [
      ["Original", "none"],
      ["Black and white", "grayscale(1)"],
      ["Warm", "sepia(.55)"],
      ["Vivid", "saturate(1.45) contrast(1.12)"],
    ])
      node("option", label, tone).value = f;
    if (!("filter" in ctx)) tone.disabled = true;
    const overlay = control("Text on frame", "text", "");
    overlay.maxLength = 56;
    const start = control("Start in seconds", "number", 0);
    start.min = "0";
    start.step = ".1";
    start.parentNode.hidden = !movie;
    const length = control("Duration in seconds (1–12)", "number", 6);
    length.min = "1";
    length.max = "12";
    length.step = ".1";
    const sound = control("Add audio you have permission to share", "file");
    sound.accept = "audio/*";
    const volume = control("Added audio volume", "range", 60);
    volume.min = "0";
    volume.max = "100";
    const mute = control("Mute original audio", "checkbox");
    mute.parentNode.hidden = !movie;
    node(
      "p",
      "Adding audio to a photo makes a video. Keep this window visible during export. Only publish media you have permission to use.",
      summary,
    ).className = "fine";
    const status = node("p", "Loading preview…", summary);
    status.setAttribute("role", "status");
    const result = node("div", "", summary);
    const apply = button("Apply edits", render, summary);
    apply.disabled = true;
    const reset = button("Use original", () => input.onchange(), summary);
    dispose = () => {
      active = false;
      abort?.();
      source.pause?.();
      source.removeAttribute("src");
      URL.revokeObjectURL(src);
      if (previewURL) URL.revokeObjectURL(previewURL);
    };
    source.onerror = () => {
      status.textContent = "This device cannot preview this file.";
    };
    source[movie ? "onloadeddata" : "onload"] = () => {
      if (!active) return;
      if (movie && Number.isFinite(source.duration))
        length.value = Math.max(1, Math.min(12, source.duration)).toFixed(1);
      draw(source);
      status.textContent = "Original selected.";
      apply.disabled = false;
    };
    source.src = src;
    if (movie) source.onseeked = () => draw(source);
    options.oninput = () => {
      dirty = true;
      result.replaceChildren();
      status.textContent = "Apply edits before publishing.";
      if (movie && Number.isFinite(+start.value))
        source.currentTime = Math.max(0, +start.value);
      if (!apply.disabled) draw(source);
    };
    function draw(media) {
      const w = media.videoWidth || media.naturalWidth,
        h = media.videoHeight || media.naturalHeight;
      if (!w || !h) return;
      const aspect = +ratio.value || w / h;
      const sw = Math.min(w, h * aspect),
        sh = sw / aspect;
      const scale = Math.min(
        (movie || sound.files.length ? 640 : 1080) / Math.max(sw, sh),
        1,
      );
      const cw = Math.max(2, 2 * Math.round((sw * scale) / 2)),
        ch = Math.max(2, 2 * Math.round((sh * scale) / 2));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      ctx.save();
      ctx.filter = tone.value;
      ctx.drawImage(media, (w - sw) / 2, (h - sh) / 2, sw, sh, 0, 0, cw, ch);
      ctx.restore();
      if (overlay.value) {
        const size = Math.max(12, Math.round(cw / 16));
        ctx.font = "bold " + size + "px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(0,0,0,.8)";
        ctx.fillRect(0, ch - size * 2, cw, size * 2);
        ctx.fillStyle = "white";
        ctx.fillText(overlay.value, cw / 2, ch - size * 0.68, cw * 0.94);
      }
    }
    async function render() {
      if (busy) return;
      const audio = sound.files[0];
      const clip = movie || !!audio;
      if (
        clip &&
        (!length.checkValidity() ||
          !+length.value ||
          !start.checkValidity() ||
          (movie && +start.value >= source.duration))
      )
        throw Error("Check the start and duration.");
      dirty =
        busy =
        reset.disabled =
        options.disabled =
        apply.disabled =
        input.disabled =
          true;
      status.textContent = "Applying edits…";
      try {
        draw(source);
        const blob = clip
          ? await record(audio)
          : await new Promise((resolve) =>
              canvas.toBlob(resolve, "image/jpeg", 0.85),
            );
        if (!active) return;
        if (!blob?.size || blob.size > 1500000)
          throw Error("Export failed or exceeded 1.5 MB. Try a shorter clip.");
        const type = blob.type.split(";")[0];
        output = new File([blob], "edited." + type.split("/")[1], { type });
        dirty = false;
        result.replaceChildren();
        const preview = node(clip ? "video" : "img", "", result);
        preview.controls = preview.playsInline = true;
        preview.alt = "Edited preview";
        preview.setAttribute("aria-label", "Edited preview");
        if (previewURL) URL.revokeObjectURL(previewURL);
        preview.src = previewURL = URL.createObjectURL(output);
        status.textContent =
          "Edits applied · " +
          Math.ceil(output.size / 1000) +
          " KB. Preview before publishing.";
      } catch (e) {
        status.textContent = "Edits did not finish. Retry or use the original.";
        throw e;
      } finally {
        input.disabled = false;
        busy = reset.disabled = options.disabled = apply.disabled = false;
      }
    }
    async function record(audio) {
      if (
        !canvas.captureStream ||
        !window.MediaRecorder ||
        !window.AudioContext
      )
        throw Error("This browser cannot export clips.");
      const type = ["video/webm;codecs=vp8,opus", "video/mp4"].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      if (!type) throw Error("No compatible video encoder.");
      const context = new AudioContext();
      const tracks = canvas.captureStream(24);
      const destination = context.createMediaStreamDestination();
      const inputs = [];
      let url, raf, timeout, recorder;
      function add(el, gain) {
        inputs.push(el);
        const volume = context.createGain();
        volume.gain.value = gain;
        context
          .createMediaElementSource(el)
          .connect(volume)
          .connect(destination);
      }
      try {
        const video = movie ? document.createElement("video") : null;
        if (video) {
          video.playsInline = true;
          video.src = src;
          add(video, mute.checked ? 0 : 1);
        }
        if (audio)
          add(
            new Audio((url = URL.createObjectURL(audio))),
            +volume.value / 100,
          );
        tracks.addTrack(destination.stream.getAudioTracks()[0]);
        recorder = new MediaRecorder(tracks, {
          mimeType: type,
          videoBitsPerSecond: 575000,
          audioBitsPerSecond: 64000,
        });
        await context.resume();
        await Promise.all(
          inputs.map(
            (el) =>
              new Promise((resolve, reject) => {
                el.oncanplay = resolve;
                el.onerror = () => reject(Error("Cannot decode this media."));
                if (el === video) el.currentTime = +start.value;
                if (el.readyState >= 3) resolve();
              }),
          ),
        );
        if (!active) return;
        const chunks = [];
        return await new Promise((resolve, reject) => {
          const stop = () => {
            if (recorder.state !== "inactive") recorder.stop();
          };
          abort = stop;
          recorder.ondataavailable = (e) => chunks.push(e.data);
          recorder.onerror = () => reject(Error("Recording failed."));
          recorder.onstop = () => resolve(new Blob(chunks, { type }));
          if (video) video.onended = stop;
          function frame() {
            draw(video || source);
            raf = requestAnimationFrame(frame);
          }
          recorder.start();
          frame();
          timeout = setTimeout(stop, +length.value * 1000);
          Promise.all(inputs.map((el) => el.play())).catch(reject);
        });
      } finally {
        abort = null;
        clearTimeout(timeout);
        cancelAnimationFrame(raf);
        if (recorder?.state === "recording") recorder.stop();
        for (const el of inputs) el.pause();
        tracks.getTracks().forEach((t) => t.stop());
        context.close();
        if (url) URL.revokeObjectURL(url);
      }
    }
  };
  return {
    files() {
      if (busy || dirty)
        throw Error("Apply your edits or select Use original first.");
      return output ? [output] : Array.from(input.files);
    },
  };
}
