"use strict";
$("historyBook").onclick = () => {
  show("Health journal");
  node(
    "p",
    "Local notes only. Choose a separate passphrase of at least 12 characters. There is no recovery. Clearing browser data removes your notes. Use fictional entries during testing.",
  );
  const keyName = "myear.journal.v1";
  const password = node("input", "");
  password.type = "password";
  password.autocomplete = "off";
  password.placeholder = "Journal passphrase";
  password.setAttribute("aria-label", password.placeholder);
  const existing = localStorage.getItem(keyName);
  const enc = new TextEncoder();
  let active = true,
    entries = [];
  const clear = () => {
    active = false;
    entries = [];
    body.replaceChildren();
  };
  modal.addEventListener("close", clear, { once: true });
  const hide = () => {
    if (document.hidden && active) modal.close();
    if (!active) document.removeEventListener("visibilitychange", hide);
  };
  document.addEventListener("visibilitychange", hide);
  const unlock = button(
    existing ? "Unlock notes" : "Create journal",
    async () => {
      if (password.value.length < 12)
        throw Error("Enter at least 12 characters.");
      const record = existing ? JSON.parse(existing) : null;
      const salt = record
        ? new Uint8Array(record.salt)
        : crypto.getRandomValues(new Uint8Array(16));
      const material = await crypto.subtle.importKey(
        "raw",
        enc.encode(password.value),
        "PBKDF2",
        false,
        ["deriveKey"],
      );
      const key = await crypto.subtle.deriveKey(
        { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
        material,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
      );
      if (record) {
        try {
          const raw = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: new Uint8Array(record.iv) },
            key,
            new Uint8Array(record.data),
          );
          entries = JSON.parse(new TextDecoder().decode(raw));
        } catch {
          throw Error("Could not unlock notes. Check your passphrase.");
        }
      }
      if (!active || !unlock.isConnected) return;
      password.value = "";
      body.replaceChildren();
      $("error").textContent = "";
      const date = node("input", "");
      date.type = "date";
      date.valueAsDate = new Date();
      date.setAttribute("aria-label", "Entry date");
      const note = node("textarea", "");
      note.placeholder = "Visit, medication or device note";
      note.maxLength = 1500;
      note.setAttribute("aria-label", note.placeholder);
      let revision = existing;
      async function persist(next) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt(
          { name: "AES-GCM", iv },
          key,
          enc.encode(JSON.stringify(next)),
        );
        if (!active) return;
        if (localStorage.getItem(keyName) !== revision)
          throw Error("Notes changed in another tab. Close and reopen.");
        const value = JSON.stringify({
          salt: [...salt],
          iv: [...iv],
          data: [...new Uint8Array(data)],
        });
        localStorage.setItem(keyName, value);
        revision = value;
        entries = next;
        render();
      }
      button("Save note", async () => {
        if (!date.value || !note.value.trim())
          throw Error("Enter a date and note.");
        await persist([
          { date: date.value, text: note.value.trim() },
          ...entries,
        ]);
        note.value = "";
      });
      button("Lock", () => modal.close());
      button("Erase journal", () => {
        if (confirm("Permanently delete all journal entries?")) {
          localStorage.removeItem(keyName);
          modal.close();
        }
      });
      const list = node("div", "");
      function render() {
        list.replaceChildren();
        entries.forEach((entry, i) => {
          const a = node("article", "", list);
          node("small", entry.date, a);
          node("p", entry.text, a);
          button(
            "Remove note",
            () => persist(entries.filter((_, j) => i !== j)),
            a,
          );
        });
      }
      if (!record) await persist([]);
      else render();
    },
  );
};
$("tones").onclick = () => {
  stopAudio();
  show("Listening check");
  node(
    "p",
    "Use stereo headphones at a low, comfortable setting. Keep hearing devices at your usual setting. Do not turn up the volume to hear a tone. Stop if uncomfortable.",
  );
  node(
    "p",
    "Uncalibrated practice only. This cannot measure hearing loss. Contact an audiologist for a hearing assessment.",
  );
  const state = node("strong", "");
  let index = 0,
    ctx,
    played = false;
  const steps = ["Left", "Right"].flatMap((side) =>
    [500, 1000, 2000].map((hz) => ({ side, hz })),
  );
  const results = node("div", "");
  const play = button("Play soft tone", async () => {
    ctx ??= new AudioContext();
    await ctx.resume();
    if (!state.isConnected || !modal.open) return;
    const { side, hz } = steps[index];
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    const t = ctx.currentTime;
    osc.frequency.value = hz;
    pan.pan.value = side === "Left" ? -1 : 1;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.012, t + 0.08);
    gain.gain.setValueAtTime(0.012, t + 0.55);
    gain.gain.linearRampToValueAtTime(0, t + 0.65);
    osc.connect(gain).connect(pan).connect(ctx.destination);
    play.disabled = true;
    osc.onended = () => {
      played = true;
      play.disabled = false;
    };
    osc.start(t);
    osc.stop(t + 0.7);
  });
  for (const answer of ["Heard", "Unsure", "Did not hear"]) {
    button(answer, () => {
      if (!played || play.disabled)
        throw Error("Play the tone first and wait for it to finish.");
      node("p", state.textContent + " · " + answer, results);
      played = false;
      index++;
      $("error").textContent = "";
      update();
    });
  }
  function update() {
    if (index === steps.length) {
      state.textContent = "Completed · 6 responses";
      body.querySelectorAll("button").forEach((b) => (b.disabled = true));
      button("Find audiology support", () => {
        ctx?.close();
        return schedule();
      });
    } else
      state.textContent = steps[index].side + " · " + steps[index].hz + " Hz";
  }
  update();
  modal.addEventListener("close", () => ctx?.close(), { once: true });
};
$("noise").onclick = () => {
  stopAudio();
  show("Background sound");
  node(
    "p",
    "A quiet sound option for tinnitus comfort. It is not treatment. Keep playback low and stop if symptoms worsen.",
  );
  const minutes = node("select", "");
  minutes.setAttribute("aria-label", "Timer");
  for (const t of [1, 5, 10, 20]) node("option", t + " min", minutes).value = t;
  const state = node("p", "Off");
  let ctx, clock;
  function stop() {
    clearInterval(clock);
    ctx?.close();
    ctx = null;
    state.textContent = "Off";
    minutes.disabled = false;
  }
  const start = button("Start soft noise", () => {
    if (ctx) return;
    ctx = new AudioContext();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const wave = buffer.getChannelData(0);
    for (let i = 0; i < wave.length; i++)
      wave[i] = (Math.random() * 2 - 1) * 0.015;
    const sound = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1300;
    sound.buffer = buffer;
    sound.loop = true;
    sound.connect(filter).connect(ctx.destination);
    sound.start();
    const duration = Number(minutes.value) * 60;
    sound.stop(ctx.currentTime + duration);
    minutes.disabled = true;
    const update = () => {
      if (ctx)
        state.textContent =
          Math.ceil(duration - ctx.currentTime) + " seconds remaining";
    };
    update();
    clock = setInterval(update, 500);
    sound.onended = () => {
      if (state.isConnected && start.isConnected && ctx === sound.context)
        stop();
    };
  });
  button("Stop sound", stop);
  modal.addEventListener("close", stop, { once: true });
};
$("motionAlert").onclick = () => {
  show("Impact cue");
  node(
    "p",
    "Foreground experiment. A sharp movement may trigger a check-in. This can miss falls and cause false alerts. It never calls anyone. Do not drop your phone to test it.",
  );
  const state = node("strong", "Off");
  state.setAttribute("role", "status");
  let alerting = false;
  function impact() {
    if (alerting) return;
    alerting = true;
    state.textContent = "Are you OK?";
    navigator.vibrate?.([300, 150, 300]);
    state.className = "impact";
  }
  function watch(e) {
    const a = e.accelerationIncludingGravity;
    if (a && a.x != null && !alerting) state.textContent = "Motion sensing on";
    if (a && Math.hypot(a.x, a.y, a.z) > 28) impact();
  }
  function stop() {
    window.removeEventListener("devicemotion", watch);
    state.className = "";
    state.textContent = "Off";
    alerting = false;
  }
  button("Enable motion", async () => {
    if (!window.DeviceMotionEvent) throw Error("No device motion support.");
    if (
      DeviceMotionEvent.requestPermission &&
      (await DeviceMotionEvent.requestPermission()) !== "granted"
    )
      throw Error("Motion permission denied.");
    if (!modal.open || !state.isConnected) return;
    stop();
    window.addEventListener("devicemotion", watch);
    state.textContent = "Waiting for sensor data";
  });
  button("Test check-in", impact);
  button("Dismiss and stop", stop);
  button("Draft SOS", () => {
    stop();
    $("sos").click();
  });
  modal.addEventListener("close", stop, { once: true });
};
$("classroom").onclick = () => {
  const showing = document.body.classList.toggle("project");
  $("classroom").textContent = showing ? "Exit classroom" : "Classroom view";
};
