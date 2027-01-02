"use strict";
const $ = (id) => document.getElementById(id),
  modal = $("modal"),
  body = $("body");
let signedIn = false,
  googleEnabled = false,
  demoHelp,
  demo = false,
  timer,
  room,
  lines = [],
  mic,
  poll;
function node(tag, text, parent = body) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
function inform(text) {
  if (modal.open) {
    $("error").textContent = text;
    return;
  }
  $("notice").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => ($("notice").textContent = ""), 6000);
}
function safe(fn) {
  return async (e) => {
    try {
      await fn(e);
    } catch (err) {
      body.querySelector(".loading")?.remove();
      inform(err.message);
    }
  };
}
function button(label, action, parent) {
  const b = node("button", label, parent);
  b.onclick = safe(action);
  return b;
}
function show(title) {
  $("title").textContent = title;
  body.replaceChildren();
  $("error").textContent = "";
  if (!modal.open) modal.showModal();
}
async function api(path, data, headers = {}, page = null, cancel = null) {
  const timeout = AbortSignal.timeout(20000);
  const res = await fetch("/api/" + path, {
    signal: cancel && AbortSignal.any ? AbortSignal.any([cancel, timeout]) : timeout,
    method: data ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",

      ...headers,
    },
    body: JSON.stringify(data),
  });
  if (res.status === 401) {
    signedIn = false;
    $("account").textContent = "Sign in";
  }
  if (!res.ok) {
    const d = await res.json();
    const err = Error(typeof d.detail === "string" ? d.detail : "Please check your entries");
    err.status = res.status;
    throw err;
  }
  if (page) page.next = res.headers.get("X-Next-Cursor");
  return res.json();
}
const config = api("config")
  .then((c) => {
    googleEnabled = c.googleEnabled === true;
    demo = c.demo;
    demoHelp = c.demoHelp;
    signedIn = c.signedIn;
    if (signedIn) $("account").textContent = "Account";
    if (demo)
      $("care").querySelector("small").textContent =
        "DEMO APPOINTMENTS • USE FICTIONAL DETAILS";
  })
  .catch(() => inform("Offline • use phrase cards"));
const samples = [
  ["कल कितने बजे मिलें?", "Let’s meet at ten."],
  ["Can you send the notes?", "हाँ, अभी भेजता हूँ।"],
  ["चाय या कॉफ़ी?", "Chai sounds great!"],
];
let example = 1;
function sample() {
  $("dialogue").replaceChildren();
  samples[example].forEach((t, i) => {
    const row = node("div", "", $("dialogue"));
    node("b", i ? "K" : "A", row);
    const line = node("div", "", row);
    node("small", i ? "Kabir" : "Aditi", line);
    node("span", t, line);
  });
  example = (example + 1) % samples.length;
}
$("next").onclick = sample;
const card = document.querySelector(".preview");
card.onpointermove = (e) => {
  const b = card.getBoundingClientRect();
  card.style.setProperty(
    "--x",
    (0.5 - (e.clientY - b.y) / b.height) * 10 + "deg",
  );
  card.style.setProperty(
    "--y",
    ((e.clientX - b.x) / b.width - 0.5) * 12 + "deg",
  );
};
card.onpointerleave = () => card.removeAttribute("style");

function loading(title, refreshOnly) {
  if (refreshOnly === true) return;
  show(title);
  const panel = node("p", "Loading…");
  panel.className = "loading";
  panel.setAttribute("role", "status");
  return panel;
}
async function schedule(refreshOnly = false, after = null) {
  await config;
  if (!signedIn) return auth(schedule);
  const panel = loading("Schedule", refreshOnly);
  const page = {};
  const path = "slots" + (after ? "?after=" + encodeURIComponent(after) : "");
  const [me, slots] = await Promise.all([api("me"), api(path, undefined, {}, page)]);
  if (panel && (!modal.open || !panel.isConnected)) return;
  if (
    refreshOnly === true &&
    (!modal.open || $("title").textContent !== "Schedule")
  )
    return;
  show("Schedule");
  if (demo)
    node(
      "p",
      "Demo accounts are shared. Video and audio are real. Use fictional details only.",
    );
  node("p", "Booking shares your email with the provider. Times are local.");
  if (!slots.length) node("p", "No upcoming openings.");
  for (const s of slots) {
    const a = node("article", "");
    node("strong", s.provider, a);
    node("p", s.service + " · " + new Date(s.start * 1000).toLocaleString(), a);
    visitControls(s, a);
    if (s.owner) node("span", s.contact || "Open", a);
    else if (!s.interpreting && s.upcoming) {
      const key = crypto.randomUUID();
      button(
        s.mine ? "Cancel booking" : "Book",
        async () => {
          await api(
            "slots/" + s.id + (s.mine ? "/cancel" : "/book"),
            {},
            { "Idempotency-Key": key },
          );
          await schedule(true, after);
        },
        a,
      );
    }
  }
  if (after) button("First appointments", () => schedule());
  if (page.next) button("Later appointments", () => schedule(false, page.next));
  if (after || page.next) modal.scrollTop = 0;
  if (me.staff) {
    node("h3", "Offer a slot");
    const name = node("input", "");
    name.placeholder = "Clinic name";
    name.setAttribute("aria-label", "Clinic name");
    const service = node("select", "");
    service.setAttribute("aria-label", "Service");
    for (const v of [
      "Audiology",
      "ISL interpreter",
      "Audiology + ISL",
      "Hearing aid fitting review",
    ])
      node("option", v, service);
    const start = node("input", "");
    start.type = "datetime-local";
    start.setAttribute("aria-label", "Appointment time");
    button("Publish", async () => {
      await api("slots", {
        provider: name.value,
        service: service.value,
        start: new Date(start.value).getTime() / 1000,
      });
      await schedule(true);
    });
  }
}
function recoveryForm(reset, after) {
  show(reset ? "Recover account" : "Create recovery code");
  const field = (label, type, fill) => {
    const el = node("input", "", node("label",label));
    el.type = type;
    el.autocomplete = fill;
    el.required = true;
    return el;
  };
  node("p",reset
    ? "Enter the code you saved earlier. Resetting signs out all devices and revokes passkeys. Your linked Google account stays connected."
    : "A new code replaces your previous one. Save it in a private password manager. Anyone with your email and code can reset your password.");
  const email = reset && field("Account email","email","email");
  const code = reset && field("Saved recovery code","password","off");
  const password = field(reset ? "New password" : "Current password","password",reset ? "new-password" : "current-password");
  password.minLength=10;
  password.maxLength=128;
  const submit = button(reset ? "Reset password" : "Generate code", async()=>{
    if (password.value.trim().length < 10) throw Error("Use at least 10 characters.");
    if (reset && (!email.reportValidity() || !code.reportValidity())) return;
    submit.disabled = true;
    try {
      if (reset) {
        await api("recovery/reset",{email:email.value,code:code.value,password:password.value});
        signedIn = false;
        await auth(after);
        inform("Password updated. Sign in and save a new recovery code.");
      } else {
        const result = await api("recovery/issue",{password:password.value});
        if (!modal.open || !submit.isConnected) return;
        show("Save your recovery code");
        node("p","Use once before " + new Date(result.expires*1000).toLocaleDateString() + ". You cannot view this code again.");
        const value = field("Recovery code","text","off");
        value.readOnly = true;
        value.value = result.code;
        value.spellcheck = false;
        const clear = () => {value.value = ""; value.remove()};
        modal.addEventListener("close",clear,{once:true});
        button("I saved my code",()=>{clear();return auth()});
      }
    } finally {
      password.value = "";
      if(code)code.value = "";
      submit.disabled = false;
    }
  });
  button("Cancel",()=>auth(after));
}
async function auth(after = auth) {
  await config;
  if (signedIn) {
    const me = await api("me");
    show("Account");
    node("p", me.email);
    if (googleEnabled && me.googleLinked) node("p", "Google account linked");
    if (googleEnabled && !me.googleLinked && !(demo && me.staff))
      button("Link Google account", () => location.assign("/google.html#link"));
    if (me.admin) {
      const m = await api("metrics");
      node("p", m.accounts + " accounts · " + m.bookings + " bookings");
    }
    button("My progress", () => $("progress").click());
    button("Schedule", schedule);
    if (!(demo && me.staff)) button("Create recovery code",()=>recoveryForm(false,after));
    if (canUseKeys() && !(demo && me.staff)) {
      button("Add passkey", () => passkey(true));
      button("Revoke all passkeys", async () => {
        if (confirm("Revoke all your MY-EAR passkeys?")) {
          await api("passkeys/remove", {});
          inform("Passkeys revoked");
        }
      });
    }
    button("Sign out", async () => {
      if (!(await learning.flush()) && !confirm("Changes are still pending on this device. Sign out anyway?")) return;
      await api("logout", {});
      location.reload();
    });
    return;
  }
  show("Welcome");
  if (demo) node("p", demoHelp);
  if (googleEnabled)
    button("Continue with Google", () => location.assign("/google.html")).className = "primary";
  const email = node("input", "");
  email.autocomplete = "username";
  email.type = "email";
  email.placeholder = "Email";
  email.setAttribute("aria-label", "Email");
  const pw = node("input", "");
  pw.type = "password";
  pw.autocomplete = "current-password";
  pw.placeholder = "Password · at least 10 characters";
  pw.setAttribute("aria-label", "Password");
  if (canUseKeys())
    button("Use a passkey", async () => {
      await passkey(false);
      await after();
    });
  const login = button("Sign in", () => submit("login"));
  const register = button("Create account", () => submit("register"));
  button("Use recovery code",()=>recoveryForm(true,after));
  async function submit(action) {
    if (login.disabled) return;
    if (!email.value.trim() || !email.reportValidity() || pw.value.length < 10)
      throw Error("Enter an email and a password of at least 10 characters.");
    login.disabled = register.disabled = true;
    $("error").textContent = "";
    try {
      signedIn = (
        await api("auth/" + action, {email: email.value.trim(), password: pw.value})
      ).signedIn;
      pw.value = "";
      $("account").textContent = "Account";
      await after();
    } finally {
      login.disabled = register.disabled = false;
    }
  }
  pw.onkeydown = e => {
    if (e.key === "Enter" && !e.isComposing) login.click();
  };
}

$("account").onclick = safe(() => auth());
if (location.hash === "#account") {
  history.replaceState(null, "", location.pathname);
  config.then(safe(() => auth()));
}
$("schedule").onclick = safe(schedule);

function enter(id, owner) {
  if (!/^[\w-]{32}$/.test(id)) throw Error("Enter a valid code");
  modal.close();
  stopAudio();
  room = id;
  history.replaceState(null, "", "#room=" + room);
  if (owner) sessionStorage[room] = owner;
  $("home").hidden = true;
  $("roomView").hidden = false;
  $("end").hidden = !sessionStorage[room];
  scrollTo(0, 0);
  refresh();
}
async function refresh() {
  try {
    const next = await api("read", { room });
    if (JSON.stringify(next) !== JSON.stringify(lines) || !lines.length) {
      lines = next;
      const log = $("lines");
      log.replaceChildren();
      if (!lines.length)
        node(
          "p",
          "Ready. Enter your name, then type or start the microphone.",
          log,
        );
      for (const line of lines) {
        const d = node("div", "", log);
        node("strong", line.speaker, d);
        node("span", line.text, d);
      }
      log.scrollTop = log.scrollHeight;
    }
  } catch (err) {
    inform(err.message);
    if (err.message.includes("expired")) {
      mic?.abort();
      $("lines").textContent = err.message;
      lines = [];
      return;
    }
  }
  poll = setTimeout(refresh, 1400);
}
document.querySelectorAll(".create").forEach(
  (b) =>
    (b.onclick = safe(async () => {
      const data = await api("rooms", {});
      enter(data.room, data.owner);
    })),
);
$("join").onclick = () => {
  show("Join room");
  const input = node("input", "");
  input.placeholder = "Room link or code";
  input.setAttribute("aria-label", "Room link or code");
  button("Join", () => enter(input.value.trim().split("#room=").pop()));
  button("Scan QR", () => camera(true));
};
$("share").onclick = safe(async () => {
  show("Scan to join");
  const res = await fetch("/api/qr", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room }),
  });
  if (!res.ok) throw Error("QR unavailable");
  const img = node("img", "");
  img.alt = "QR invitation";
  img.src = URL.createObjectURL(await res.blob());
  img.onload = () => URL.revokeObjectURL(img.src);
  node("p", room);
  button("Copy link", async () => {
    await navigator.clipboard.writeText(location.href);
    node("p", "Copied");
  });
});
$("end").onclick = safe(async () => {
  await api("end", { room }, { "X-Owner": sessionStorage[room] });
  sessionStorage.removeItem(room);
  location.replace("/");
});
$("leave").onclick = () => location.replace("/");
$("big").onclick = () => $("lines").classList.toggle("large");
async function send(text) {
  await api("say", { room, speaker: $("speaker").value, text });
}
$("caption").onsubmit = safe(async (e) => {
  e.preventDefault();
  const value = $("message").value;
  await send(value);
  if ($("message").value === value) $("message").value = "";
});
$("listen").onclick = safe(() => startRecognition(false));
$("meeting").onclick = safe(() => startRecognition(true));
async function startRecognition(tab) {
  if (mic) return mic.stop();
  if (!$("speaker").value.trim()) throw Error("Enter your name first");
  if ($("language").value === "local") return startLocalCaptions(tab);
  const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognizer)
    throw Error("Speech recognition unavailable. Try typing or use Chrome.");
  let capture;
  const control = $(tab ? "meeting" : "listen");
  const other = $(tab ? "listen" : "meeting");
  if (tab) {
    if (!navigator.mediaDevices?.getDisplayMedia)
      throw Error("Tab sharing requires a supported desktop browser.");
    if (
      !confirm(
        "Ask participants first. Choose a meeting tab with audio enabled. Only audio is used. Your browser may process speech online. Use current desktop Chrome with audio-track speech recognition. Older browsers may use your microphone instead.",
      )
    )
      return;
    capture = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: true,
      preferCurrentTab: false,
    });
    capture.getVideoTracks().forEach((track) => track.stop());
    if (!capture.getAudioTracks().length || mic) {
      capture.getTracks().forEach((track) => track.stop());
      throw Error(
        "Stop the microphone first, then select a tab and include tab audio.",
      );
    }
  }
  mic = new Recognizer();
  mic.lang = $("language").value;
  mic.interimResults = true;
  mic.continuous = true;
  mic.onresult = safe(async (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const result = e.results[i];
      let text = result[0].transcript;
      $("partial").textContent = text;
      if (result.isFinal) {
        for (const rule of $("vocab").value.split("\n")) {
          const [from, to] = rule.split("=");
          if (from && to) text = text.replaceAll(from, to);
        }
        await send(text);
        $("partial").textContent = "";
      }
    }
  });
  mic.onerror = (e) => inform("Microphone: " + e.error);
  mic.onend = () => {
    mic = null;
    capture?.getTracks().forEach((track) => track.stop());
    control.textContent = tab ? "Caption a tab" : "Start mic";
    other.disabled = false;
  };
  try {
    if (tab) {
      const track = capture.getAudioTracks()[0];
      track.onended = () => mic?.stop();
      mic.start(track);
    } else mic.start();
    control.textContent = tab ? "Stop tab" : "Stop mic";
    other.disabled = true;
  } catch (e) {
    mic.onend();
    throw e;
  }
}
const format = (l) => l.speaker + ": " + l.text;
$("summary").onclick = () => {
  show("Highlights");
  node(
    "p",
    lines.length +
      " lines · " +
      new Set(lines.map((l) => l.speaker)).size +
      " speakers",
  );
  const key = lines.filter((l) =>
    /[?？]|tomorrow|today|will|please|must|कल|आज|चाहिए|कृपया/i.test(l.text),
  );
  node("small", key.length ? "Questions & possible actions" : "Latest lines");
  for (const line of (key.length ? key : lines).slice(-6))
    node("p", format(line));
};
function save(srt) {
  if (!lines.length) return inform("No lines yet");
  const stamp = (s) =>
    new Date(s * 1000).toISOString().slice(11, 23).replace(".", ",");
  const data = lines
    .map((l, i) => {
      const start = l.time - lines[0].time;
      return srt
        ? [
            i + 1,
            stamp(start) +
              " --> " +
              stamp(
                start +
                  Math.min(
                    4,
                    Math.max(1, (lines[i + 1]?.time ?? l.time + 4) - l.time),
                  ),
              ),
            format(l),
            "",
          ].join("\n")
        : format(l);
    })
    .join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type: "text/plain" }));
  a.download = "MY-EAR." + (srt ? "srt" : "txt");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$("export").onclick = () => save(false);
$("srt").onclick = () => save(true);
let lexicon;
async function hindi(input) {
  lexicon ??= await (await fetch("/hindi.json")).json();
  input.value = input.value.replace(
    /[A-Za-z]+/g,
    (w) => lexicon[w.toLowerCase()] || w,
  );
  input.focus();
}
$("convert").onclick = safe(() => hindi($("message")));
$("phrases").onclick = () => {
  show("Show or speak");
  const input = node("textarea", "");
  input.rows = 4;
  input.style.fontSize = "1.6rem";
  input.setAttribute("aria-label", "Your message");
  const examples = [
    ["Hospital", "I need an interpreter.", "मुझे दुभाषिया चाहिए।"],
    [
      "Police",
      "I need help. Please write it down.",
      "मुझे मदद चाहिए। कृपया लिखकर बताएं।",
    ],
    [
      "Travel",
      "Which platform is my train on?",
      "मेरी ट्रेन किस प्लेटफ़ॉर्म पर है?",
    ],
    [
      "Conversation",
      "I am hard of hearing. Please face me.",
      "मुझे कम सुनाई देता है। कृपया मेरी ओर देखें।",
    ],
  ];
  input.value = examples[0][1];
  button("Speak", () => {
    if (!window.speechSynthesis) throw Error("Speech unavailable");
    const speech = new SpeechSynthesisUtterance(input.value);
    speech.lang = /[ऀ-ॿ]/.test(input.value) ? "hi-IN" : "en-IN";
    speech.onerror = () => inform("Voice unavailable on this device");
    speechSynthesis.cancel();
    speechSynthesis.speak(speech);
  });
  button("Roman → हिन्दी", () => hindi(input));
  node(
    "p",
    "Try “namaste”. Check word matches before speaking. Hindi pairs from AI4Bharat Aksharantar.",
  );
  for (const [title, en, hi] of examples) {
    node("small", title);
    button("English", () => (input.value = en));
    button("हिन्दी", () => (input.value = hi));
  }
};
// Project a ring of upright capsules from world coordinates through a perspective camera.
const canvas = document.querySelector("canvas"),
  ctx = canvas.getContext("2d");
let angle = 0.3,
  drag,
  amplitude = 0,
  stream,
  audioContext,
  frame,
  monitoring = false;
function draw() {
  ctx.clearRect(0, 0, 720, 620);
  const bars = Array.from({ length: 48 }, (_, i) => {
    const a = (i * Math.PI) / 24 + angle;
    return { x: 230 * Math.cos(a), z: 230 * Math.sin(a), i };
  }).sort((a, b) => a.z - b.z);
  for (const { x, z, i } of bars) {
    const scale = 800 / (900 - z),
      w = 26 * scale,
      left = 360 + x * scale - w / 2;
    const h =
      scale *
      (54 +
        (+$("height").value * 18 + amplitude * 85) *
          (0.5 + 0.45 * Math.sin(i * 0.65 + angle * 3)));
    const y = 305 + z * 0.55 * scale - h / 2;
    const g = ctx.createLinearGradient(left, y, left + w, y);
    const color = i % 12 < 4 ? 42 : i % 12 < 8 ? 165 : 218;
    for (const [t, l] of [
      [0, 47],
      [0.32, 85],
      [0.72, 63],
      [1, 35],
    ])
      g.addColorStop(t, "hsl(" + color + " 93% " + l + "%)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(left, y, w, h, w / 2);
    ctx.fill();
  }
}
draw();
canvas.onpointerdown = (e) => {
  drag = e.clientX;
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove = (e) => {
  if (drag != null) {
    angle += (e.clientX - drag) * 0.015;
    drag = e.clientX;
    draw();
  }
};
canvas.onlostpointercapture = () => (drag = null);
$("height").oninput = draw;
$("rotate").onclick = () => {
  angle += Math.PI / 8;
  draw();
};
function stopAudio() {
  monitoring = false;
  cancelAnimationFrame(frame);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  audioContext?.close();
  audioContext = null;
  amplitude = 0;
  $("react").textContent = "Use microphone";
  draw();
}
async function measure(alerts) {
  stopAudio();
  if (!navigator.mediaDevices)
    throw Error("Microphone requires HTTPS and a compatible browser");
  const input = await navigator.mediaDevices.getUserMedia({ audio: true });
  if ((alerts && !modal.open) || document.hidden || room) {
    input.getTracks().forEach((t) => t.stop());
    return;
  }
  stream = input;
  monitoring = alerts;
  audioContext = new AudioContext();
  const analyser = audioContext.createAnalyser();
  audioContext.createMediaStreamSource(stream).connect(analyser);
  const values = new Float32Array(analyser.fftSize);
  let last = -5000,
    lastNotification = -30000;
  function tick(t) {
    analyser.getFloatTimeDomainData(values);
    amplitude = Math.min(
      1,
      5 * Math.sqrt(values.reduce((s, v) => s + v * v, 0) / values.length),
    );
    if (alerts) {
      $("level").value = amplitude;
      if (amplitude * 100 > Number($("threshold").value) && t - last > 2500) {
        last = t;
        navigator.vibrate?.(300);
        if (
          $("notify")?.checked &&
          t - lastNotification >= 30000 &&
          Notification.permission === "granted"
        ) {
          lastNotification = t;
          navigator.serviceWorker.ready
            .then((r) =>
              r.showNotification("MY-EAR · Loud sound detected", {
                tag: "my-ear-volume",
              }),
            )
            .catch(() => inform("Notifications unavailable"));
        }
      }
      const loud = t - last < 1500;
      $("signal").style.background = loud ? "#ffda83" : "#ecf0ff";
      $("signal").textContent = loud ? "Loud sound detected" : "Listening";
    } else draw();
    frame = requestAnimationFrame(tick);
  }
  tick(performance.now());
}
$("react").onclick = safe(async () => {
  if (stream) return stopAudio();
  await measure(false);
  if (stream) $("react").textContent = "Stop microphone";
});
$("alerts").onclick = () => {
  stopAudio();
  show("Sound alerts");
  node(
    "p",
    "Foreground volume cues and vibration on supported devices. Cannot identify alarms or replace safety equipment. Audio stays on this page.",
  );
  const label = node("label", "Volume threshold");
  const range = node("input", "", label);
  range.type = "range";
  range.id = "threshold";
  range.value = 35;
  const meter = node("meter", "");
  meter.id = "level";
  meter.setAttribute("aria-label", "Volume");
  const signal = node("h3", "Ready");
  signal.id = "signal";
  if (window.Notification && navigator.serviceWorker) {
    const consent = node(
      "label",
      "Send phone notifications (paired watches may mirror them)",
    );
    const notify = node("input", "", consent);
    notify.type = "checkbox";
    notify.id = "notify";
    notify.style.width = "auto";
    notify.onchange = safe(async () => {
      if (
        notify.checked &&
        (await Notification.requestPermission()) !== "granted"
      ) {
        notify.checked = false;
        inform("Permission denied.");
      }
    });
  }
  const toggle = button("Start monitoring", async () => {
    if (stream) {
      stopAudio();
      signal.textContent = "Stopped";
      signal.style.background = "white";
      toggle.textContent = "Start monitoring";
      return;
    }
    await measure(true);
    if (stream) toggle.textContent = "Stop monitoring";
  });
};
modal.addEventListener("close", () => {
  if (monitoring) stopAudio();
  window.speechSynthesis?.cancel();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (monitoring) modal.close();
    stopAudio();
    if (!$("listen").disabled) mic?.abort();
  }
});
if (location.hash.startsWith("#room="))
  safe(() => enter(location.hash.slice(6)))();

$("sos").onclick = () => {
  show("Emergency SMS");
  node(
    "p",
    "You must send the draft in your SMS app. In India you can also dial 112. Location is added only if you request it.",
  );
  const phone = node("input", "");
  phone.type = "tel";
  phone.placeholder = "Trusted phone number";
  phone.setAttribute("aria-label", phone.placeholder);
  const text = node("textarea", "");
  text.rows = 4;
  text.setAttribute("aria-label", "SOS message");
  text.value = "I need help. Please text me now.";
  button(
    "Add my location",
    () =>
      new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            text.value +=
              " https://maps.google.com/?q=" +
              coords.latitude +
              "," +
              coords.longitude;
            resolve();
          },
          () =>
            reject(Error("Location unavailable. You can type your address.")),
          { timeout: 10000 },
        );
      }),
  );
  button("Draft SMS", () => {
    if (!/^\+?\d{7,15}$/.test(phone.value))
      throw Error("Enter phone digits with optional + prefix.");
    location.href =
      "sms:" + phone.value + "?body=" + encodeURIComponent(text.value);
  });
};
async function board(refreshOnly = false, before = null) {
  await config;
  if (!signedIn) return auth(board);
  const panel = loading("Community and jobs", refreshOnly);
  const [me, posts] = await Promise.all([
    api("me"),
    api("posts" + (before ? "?before=" + before : "")),
  ]);
  if (panel && (!modal.open || !panel.isConnected)) return;
  if (
    refreshOnly === true &&
    (!modal.open || $("title").textContent !== "Community and jobs")
  )
    return;
  show("Community and jobs");
  button("Open MY-EAR Social",()=> $("social").click());
  node(
    "p",
    "Members can read these messages. Keep personal and medical details private. Never pay to apply for work.",
  );
  const text = node("textarea", "");
  text.placeholder = "Share advice or ask a question";
  text.maxLength = 500;
  text.setAttribute("aria-label", text.placeholder);
  async function post(kind) {
    if (!text.value.trim() || text.disabled) return;
    text.disabled = true;
    const pending = node("article", "Sending… " + text.value);
    try {
      await api("posts", { kind, text: text.value });
    } finally {
      text.disabled = false;
      pending.remove();
    }
    await board(true);
  }
  button("Post", () => post("Community"));
  if (me.staff) button("Publish job", () => post("Job"));
  if (!posts.length) node("p", "No messages yet. Start a discussion.");
  for (const p of posts) {
    const card = node("article", "");
    node(
      "small",
      p.kind + " · " + new Date(p.created * 1000).toLocaleDateString(),
      card,
    );
    node("p", p.text, card);
    if (p.canDelete)
      button(
        "Remove",
        async () => {
          await api("posts/" + p.id + "/remove", {});
          await board(true);
        },
        card,
      );
  }
  if (posts.length === 20)
    button("Older posts", () => board(true, posts.at(-1).id));
  if (before) button("Newest posts", () => board(true));
}
$("board").onclick = safe(board);
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
$("contrast").onclick = () => {
  const on = document.documentElement.classList.toggle("contrast");
  $("contrast").setAttribute("aria-pressed", on);
  localStorage.setItem("contrast", on);
};
if (localStorage.getItem("contrast") === "true") $("contrast").click();

function canUseKeys() {
  return (
    window.PublicKeyCredential?.parseCreationOptionsFromJSON &&
    window.PublicKeyCredential?.parseRequestOptionsFromJSON
  );
}
async function passkey(enroll) {
  const { ticket, options } = await api(
    "passkeys/" + (enroll ? "enroll" : "start"),
    {},
  );
  const credential = enroll
    ? await navigator.credentials.create({
        publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options),
      })
    : await navigator.credentials.get({
        publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options),
      });
  const result = await api("passkeys/" + (enroll ? "save" : "verify"), {
    ticket,
    credential: credential.toJSON(),
  });
  if (enroll)
    node("p", "Passkey added. Your device can verify with a biometric or PIN.");
  else {
    signedIn = result.signedIn;
    $("account").textContent = "Account";
  }
}
