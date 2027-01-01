"use strict";

function visitControls(slot, card) {
  const booked = slot.mine || slot.interpreting || slot.contact;
  if (!booked) return;
  node(
    "small",
    slot.interpreterAssigned
      ? "Patient · Provider · Interpreter"
      : "Patient · Provider",
    card,
  );
  if (slot.owner && slot.upcoming && slot.service.includes("ISL")) {
    const email = node("input", "", card);
    email.placeholder = "Verified interpreter email";
    email.setAttribute("aria-label", email.placeholder);
    const assign = async (value) => {
      await api("visits/" + slot.id + "/interpreter", { email: value });
      await schedule(true);
    };
    button(
      "Assign interpreter",
      () => {
        if (!email.value.trim()) throw Error("Enter a staff email");
        return assign(email.value.trim());
      },
      card,
    );
    if (slot.interpreterAssigned)
      button("Remove interpreter", () => assign(null), card);
  }
  if (slot.canJoin) button("Join visit", () => visitLobby(slot), card);
  else node("p", "Join from 15 minutes before the appointment.", card);
  if (slot.mine)
    button("Save appointment (FHIR)", () => saveAppointment(slot), card);
}

// Portable, minimal R4 Appointment. No email, room secrets or medical observations.
function saveAppointment(slot) {
  const record = {
    resourceType: "Appointment",
    status: "booked",
    description: slot.service,
    start: new Date(slot.start * 1000).toISOString(),
    end: new Date((slot.start + 3600) * 1000).toISOString(),
    participant: [
      { actor: { display: slot.provider }, status: "accepted" },
      { actor: { display: "Patient" }, status: "accepted" },
    ],
  };
  const file = new Blob([JSON.stringify(record, null, 2)], {
    type: "application/fhir+json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = "my-ear-appointment.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

function familyCall(key, invite, signing = false) {
  const slot = { id: 0, key, invite, signing, interpreterAssigned: false };
  visitLobby(slot);
}
$("family").onclick = safe(async () => {
  const keys = await api("calls", {});
  familyCall(keys.host, location.origin + "/#call=" + keys.guest);
});
if (/^#interpret=[a-zA-Z0-9_-]{32}$/.test(location.hash)) {
  const key = location.hash.slice(11);
  history.replaceState(null, "", "/");
  familyCall(key, null, true);
}
if (/^#call=[a-zA-Z0-9_-]{32}$/.test(location.hash)) {
  const key = location.hash.slice(6);
  history.replaceState(null, "", "/");
  familyCall(key);
}
function invitation(slot) {
  if (!slot.invite) return;
  const input = node("input", "");
  input.readOnly = true;
  input.setAttribute("aria-label", "Guest link");
  input.value = slot.invite;
  input.onclick = () => input.select();
  button("Copy guest link", async () => {
    await navigator.clipboard.writeText(slot.invite);
    inform("Guest link copied");
  });
}
function visitLobby(slot) {
  show("Before you join");
  if (slot.key) {
    node("strong", slot.signing ? "Live signing" : "Personal video call");
    if (slot.signing) {
      node(
        "p",
        slot.invite
          ? "Send the link privately to your signing partner. They can sign back or type an interpretation."
          : "You’ve been invited to sign or interpret. Agree on roles with your partner before sharing any details.",
      );
    }
    node(
      "p",
      "Only share this link with one trusted person. Anyone with the link can take the guest seat, including after a guest leaves. Verify who joined before sharing details. The link expires after an hour. Use the same Wi-Fi if your networks block a direct connection.",
    );
    invitation(slot);
  } else {
    node("p", slot.provider + " · " + slot.service);
    node(
      "strong",
      slot.interpreterAssigned
        ? "Participants include a provider, patient and assigned interpreter."
        : "Participants include a provider and patient.",
    );
  }
  node(
    "p",
    slot.signing
      ? "This call shares your video and network address directly with your partner. Joining uses no microphone. Optional speech dictation may send audio to your browser’s speech service. Only join with someone you trust. A participant can record what they see."
      : "Calls share your camera, microphone and network address directly with participants. Text is sent through the peer connection. MY-EAR does not record calls.",
  );
  if (demo && !slot.key)
    node(
      "p",
      "This demo uses a shared provider login. Anyone using it can join. Use test data only.",
    );
  const start = button("Start camera and join", async () => {
    start.disabled = true;
    try {
      await startVisit(slot);
    } finally {
      start.disabled = false;
    }
  });
}
async function startVisit(slot) {
  stopAudio();
  const startPanel = body.lastElementChild;
  const signing = slot.signing;
  const local = await navigator.mediaDevices.getUserMedia({
    audio: !signing,
    video: signing
      ? { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } }
      : true,
  });
  const release = () => local.getTracks().forEach((t) => t.stop());
  if (!modal.open || !startPanel.isConnected) return release();
  const path = "visits/" + slot.id + "/";
  const headers = slot.key ? { "X-Call": slot.key } : {};
  const sendRequest = (action, payload) => api(path + action, payload, headers);
  let session;
  try {
    session = await sendRequest("join", {
      interpreter: slot.interpreterAssigned,
    });
  } catch (e) {
    release();
    throw e;
  }
  const { peer, role, iceServers } = session;
  const peers = new Map();
  let callRoot, live;
  let running = true,
    timeout,
    dictation;
  function drop(id) {
    const remote = peers.get(id);
    if (!remote) return;
    peers.delete(id);
    remote.pc.close();
    remote.card.remove();
  }
  function end() {
    if (!running) return;
    running = false;
    dictation?.abort();
    live?.close();
    live = null;
    clearTimeout(timeout);
    release();
    for (const id of peers.keys()) drop(id);
    window.removeEventListener("pagehide", end);
    modal.classList.remove("call", "signingCall");
    if (signing) {
      window.speechSynthesis?.cancel();
      if (callRoot?.isConnected) body.replaceChildren();
    }
    sendRequest("poll", { peer, leave: true }).catch(() => {});
  }
  if (!modal.open || !startPanel.isConnected) return end();
  show(
    signing ? "Live signing" : slot.key ? "Personal video call" : "Video visit",
  );
  if (signing) {
    modal.classList.add("signingCall");
    callRoot = node(
      "p",
      "Keep your hands and face in view. Type the meaning of a sign or send a reply. Your partner decides whether to speak it aloud.",
    );
    callRoot.className = "fine";
  }
  invitation(slot);
  modal.classList.add("call");
  modal.addEventListener("close", end, { once: true });
  window.addEventListener("pagehide", end);
  const gallery = node("div", "");
  gallery.className = "gallery";
  function tile(name, muted) {
    const card = node("div", "", gallery);
    const video = node("video", "", card);
    video.autoplay = true;
    video.playsInline = true;
    video.muted = muted || signing;
    video.setAttribute("aria-label", name);
    node("strong", name, card);
    return { card, video };
  }
  const selfVideo = tile("You · " + role, true).video;
  selfVideo.srcObject = local;
  const status = node("p", "Waiting for another participant…");
  status.setAttribute("role", "status");
  for (const track of local.getTracks()) {
    const name = track.kind === "video" ? "camera" : "microphone";
    const toggle = button("Disable " + name, () => {
      track.enabled = !track.enabled;
      if (!track.enabled) {
        if (track.kind === "audio") {
          dictation?.abort();
          live?.stopSpeech();
        }
        if (track.kind === "video") live?.stopCamera();
      }
      toggle.textContent = (track.enabled ? "Disable " : "Enable ") + name;
    });
  }
  if (slot.invite)
    button("End call for both", async () => {
      await api("calls/end", {}, headers);
      modal.close();
    }).className = "primary";
  else
    button(slot.key ? "Leave call" : "Leave visit", () =>
      modal.close(),
    ).className = "primary";
  const liveToggle = button("Live conversation", () => {
    if (live) {
      live.close();
      live = null;
      liveToggle.textContent = "Live conversation";
      return;
    }
    const root = node("div", "", liveArea);
    live = liveConversation(root, {
      video: selfVideo,
      send: sendText,
      sharingCaptions: () => !!dictation,
      micBusy: () =>
        !!dictation || local.getAudioTracks()[0]?.enabled === false,
    });
    liveToggle.textContent = "Close live conversation";
    liveArea.scrollIntoView({ block: "nearest" });
  });
  liveToggle.className = "primary";
  const liveArea = node("div", "");
  const chat = node("div", "");
  chat.className = "chat";
  chat.setAttribute("role", "log");
  function line(who, text) {
    const entry = node("div", "", chat);
    entry.dir = "auto";
    if (signing) {
      node("strong", who, entry);
      node("p", text, entry);
      if (who !== "You") {
        button(
          "Use in speech draft",
          () => {
            if (
              spoken.value.trim() &&
              spoken.value !== text &&
              !confirm("Replace the current speech draft with this message?")
            )
              return;
            spoken.value = text;
            spoken.focus();
          },
          entry,
        );
      }
    } else entry.textContent = who + " · " + text;
    if (chat.childElementCount > 100) chat.firstChild.remove();
    chat.scrollTop = chat.scrollHeight;
  }
  const draft = node("input", "");
  draft.setAttribute("aria-label", "Visit message");
  draft.placeholder = "Type a message";
  draft.maxLength = 500;
  function sendText(text) {
    if (!running) throw Error("Call ended.");
    if (!text) return;
    if (
      !peers.size ||
      [...peers.values()].some((p) => p.channel?.readyState !== "open")
    )
      throw Error("Wait for participants to connect.");
    for (const p of peers.values()) p.channel.send(text);
    line("You", text);
    $("error").textContent = "";
  }
  const send = button("Send message", () => {
    sendText(draft.value.trim());
    draft.value = "";
  });
  draft.onkeydown = (e) => {
    if (e.key === "Enter") send.click();
  };
  let spoken;
  if (signing) {
    const shortcuts = node("div", "");
    for (const value of [
      "Please sign again",
      "A little slower",
      "समझ गया",
      "फिर से दिखाएँ",
    ]) {
      button(
        value,
        () => {
          draft.value = value;
          draft.focus();
        },
        shortcuts,
      );
    }
    node("h3", "Review interpretation");
    node(
      "p",
      "Choose a received message and correct it before speaking. Speech uses your device’s voice service.",
    ).className = "fine";
    spoken = node("textarea", "");
    spoken.maxLength = 500;
    spoken.setAttribute("aria-label", "Speech draft");
    button("Speak interpretation", () => readAloud(spoken.value)).className =
      "primary";
    button("Clear speech draft", () => {
      window.speechSynthesis?.cancel();
      spoken.value = "";
    });
    button("Clear my history", () => {
      if (live) liveToggle.click();
      chat.replaceChildren();
      spoken.value = draft.value = "";
      window.speechSynthesis?.cancel();
    });
  }
  if (!signing) {
    const lang = node("select", "");
    lang.setAttribute("aria-label", "Live caption language");
    node("option", "English (India)", lang).value = "en-IN";
    node("option", "हिन्दी", lang).value = "hi-IN";
    const captions = button("Share live captions", () => {
      if (dictation) return dictation.stop();
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Speech)
        throw Error("No speech service. Type in the visit chat instead.");
      if (!local.getAudioTracks()[0].enabled)
        throw Error("Enable your microphone first.");
      if (
        !confirm(
          "With everyone's permission, share your finalized speech as text with visit participants? Your browser may send audio to its speech provider.",
        )
      )
        return;
      live?.stopSpeech();
      dictation = new Speech();
      dictation.lang = lang.value;
      dictation.continuous = true;
      dictation.onresult = (e) => {
        if (!running || !local.getAudioTracks()[0].enabled) return;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (!e.results[i].isFinal) continue;
          const text = e.results[i][0].transcript.slice(0, 500);
          line("Your caption", text);
          for (const remote of peers.values())
            if (remote.channel?.readyState === "open")
              remote.channel.send(text);
        }
      };
      dictation.onerror = (e) => {
        if (running && e.error !== "aborted") inform(e.error);
      };
      dictation.onend = () => {
        dictation = null;
        captions.textContent = "Share live captions";
      };
      dictation.start();
      captions.textContent = "Stop captions";
    });
  }
  function broadcast(target, event, data) {
    return sendRequest("signal", {
      peer,
      target,
      event,
      data: JSON.stringify(data),
    });
  }
  function attach(target, name) {
    const pc = new RTCPeerConnection({ iceServers });
    const p = { pc, ...tile(name, false), pending: [] };
    peers.set(target, p);
    for (const track of local.getTracks()) pc.addTrack(track, local);
    pc.ontrack = (e) => {
      p.video.srcObject = e.streams[0];
      p.video.play().catch(() => {
        p.video.controls = true;
      });
    };
    pc.onicecandidate = (e) => {
      if (e.candidate && running)
        broadcast(target, "candidate", e.candidate).catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed")
        status.textContent =
          "Connection failed. Try another network or ask the clinic about a relay.";
    };
    const chatChannel = (channel) => {
      p.channel = channel;
      channel.onmessage = (e) => {
        if (running && peers.get(target) === p && typeof e.data === "string") {
          const message = e.data.slice(0, 500);
          line(name, message);
          live?.receive(message);
        }
      };
      channel.onopen = () =>
        (status.textContent =
          "Connected · " +
          [...peers.values()].filter((p) => p.channel?.readyState === "open")
            .length +
          " remote");
    };
    pc.ondatachannel = (e) => chatChannel(e.channel);
    if (peer < target) chatChannel(pc.createDataChannel("visit"));
    return p;
  }
  async function poll() {
    try {
      const state = await sendRequest("poll", { peer });
      if (!running) return;
      for (const id of peers.keys()) if (!state.peers[id]) drop(id);
      if (!peers.size) status.textContent = "Waiting for another participant…";
      for (const [id, name] of Object.entries(state.peers)) {
        if (id === peer || peers.has(id)) continue;
        const { pc } = attach(id, name);
        status.textContent = "Connecting…";
        // Only the smaller peer ID makes an offer, avoiding offer collisions.
        if (peer < id) {
          await pc.setLocalDescription(await pc.createOffer());
          await broadcast(id, "offer", pc.localDescription);
        }
      }
      for (const msg of state.signals) {
        const p = peers.get(msg.peer);
        if (!p) continue;
        const data = JSON.parse(msg.data);
        if (msg.event === "candidate") {
          if (p.pc.remoteDescription) await p.pc.addIceCandidate(data);
          else p.pending.push(data);
        } else {
          await p.pc.setRemoteDescription(data);
          for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c);
          if (msg.event === "offer") {
            await p.pc.setLocalDescription(await p.pc.createAnswer());
            await broadcast(msg.peer, "answer", p.pc.localDescription);
          }
        }
      }
      if (running) timeout = setTimeout(poll, 900);
    } catch (e) {
      if (running) {
        end();
        show(slot.key ? "Call ended" : "Visit ended");
        node("p", e.message);
        if (!slot.key) button("Back to schedule", () => schedule());
      }
    }
  }
  poll();
}

$("devices").onclick = () => {
  show("Hearing aid support");
  node(
    "p",
    "Read the battery of a paired device that exposes the Bluetooth Battery Service. Some hearing aids only work with the manufacturer’s app. No settings are changed.",
  );
  const result = node("p", "");
  result.setAttribute("role", "status");
  if (navigator.bluetooth) {
    button("Choose Bluetooth device", async () => {
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ services: ["battery_service"] }],
      });
      if (!result.isConnected) return;
      result.textContent = "Reading battery…";
      const connected = device.gatt.connected;
      try {
        const server = await device.gatt.connect();
        const service = await server.getPrimaryService("battery_service");
        const characteristic = await service.getCharacteristic("battery_level");
        const level = (await characteristic.readValue()).getUint8(0);
        if (level > 100) throw Error("Battery reading unavailable");
        result.textContent =
          (device.name || "Device") + " · " + level + "% battery";
      } catch (e) {
        result.textContent = "No battery reading available.";
        throw e;
      } finally {
        if (!connected) device.gatt.disconnect();
      }
    });
  } else
    result.textContent =
      "Bluetooth reading needs a compatible browser such as Chrome on Android or desktop.";
  node("h3", "Find my hearing aid");
  node(
    "p",
    "Save your phone’s location when you put the device away. This is a manual location bookmark. It does not track a missing device. Coordinates are stored in this browser until cleared.",
  );
  const place = node("div", "");
  function renderPlace() {
    place.replaceChildren();
    const point = JSON.parse(localStorage.getItem("myear.aidPlace") || "null");
    if (!point) return;
    const link = node(
      "a",
      "Open saved location · " + new Date(point.at).toLocaleString(),
      place,
    );
    link.href = "https://maps.google.com/?q=" + point.lat + "," + point.lon;
    link.target = "_blank";
    link.rel = "noreferrer";
    button(
      "Forget location",
      () => {
        localStorage.removeItem("myear.aidPlace");
        renderPlace();
      },
      place,
    );
  }
  renderPlace();
  button(
    "Save this location",
    () =>
      new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          ({ coords }) => {
            if (place.isConnected && modal.open) {
              localStorage.setItem(
                "myear.aidPlace",
                JSON.stringify({
                  lat: coords.latitude,
                  lon: coords.longitude,
                  at: Date.now(),
                }),
              );
              renderPlace();
            }
            resolve();
          },
          () => reject(Error("Location permission required.")),
          { timeout: 10000 },
        );
      }),
  );
  node(
    "p",
    "For fitting and tuning, contact a qualified audiologist. Book an appointment to discuss the device.",
  );
  button("Find an audiologist", () => schedule());
};
