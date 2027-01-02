"use strict";
function socialExtras({
  social,
  begin,
  valid,
  profile,
  title,
  hint,
  field,
  stamp,
  accessTools,
}) {
  let cleanup;
  function stop() {
    const fn = cleanup;
    cleanup = null;
    fn?.();
  }
  modal.addEventListener("close", stop);
  window.addEventListener("pagehide", stop);
  function own(fn) {
    stop();
    cleanup = fn;
  }

  async function groups(before = 0) {
    const t = begin("Groups");
    const box = node("details", "");
    node("summary", "Create group", box);
    node(
      "p",
      "Invite up to 15 mutual followers. Everyone who joins can read the full history. Avoid private health details.",
      box,
    );
    const name = field("input", "Group name", 64, box);
    const people = field("textarea", "Handles separated by commas", 400, box);
    const create = button(
      "Send invitations",
      async () => {
        const handles = people.value.split(/[,\s]+/).filter(Boolean);
        if (!handles.length || !name.value.trim())
          throw Error("Enter a name and at least one handle.");
        create.disabled = true;
        try {
          const g = await social("groups", { name: name.value, handles });
          if (valid(t)) await thread(g.id);
        } finally {
          create.disabled = false;
        }
      },
      box,
    );
    button("Refresh groups", () => groups());
    const rows = await social("groups" + (before ? "?before=" + before : ""));
    if (!valid(t)) return;
    if (!rows.length)
      hint(
        "No groups here yet. Invite mutual followers or wait for an invitation.",
      );
    for (const row of rows) {
      const card = node("article", "");
      card.className = "socialPost";
      node("strong", row.name, card);
      node("p", "Hosted by @" + row.host, card);
      if (row.joined) button("Open group", () => thread(row.id), card);
      else
        for (const action of ["join", "leave"])
          button(
            action === "join" ? "Join group" : "Decline",
            async () => {
              await social("groups/" + row.id, { action });
              if (valid(t))
                await (action === "join" ? thread(row.id) : groups());
            },
            card,
          );
    }
    if (rows.length === 30)
      button("Older groups", () => groups(rows.at(-1).id));
  }

  async function thread(gid, before = 0) {
    const t = begin("Groups"),
      path = "groups/" + gid;
    const load = () => social(path + (before ? "?before=" + before : ""));
    const g = await load();
    if (!valid(t)) return;
    title(g.name);
    const details = node("details", "");
    node("summary", "Members and invitations", details);
    const update = async (action, member) => {
      if (
        !confirm(
          {
            delete: "Delete the group and all messages?",
            leave: "Leave this group? Earlier messages will remain.",
            remove: "Remove this member or invitation?",
          }[action],
        )
      )
        return;
      await social(path, { action, member });
      if (valid(t)) await (action === "remove" ? thread(gid) : groups());
    };
    for (const m of g.members) {
      const row = node(
        "p",
        "@" + m.handle + (m.joined ? "" : " · Invited"),
        details,
      );
      if (g.own && m.id !== profile().id)
        button("Remove @" + m.handle, () => update("remove", m.id), row);
    }
    button(
      g.own ? "Delete group" : "Leave group",
      () => update(g.own ? "delete" : "leave"),
      details,
    );
    hint(
      "Messages are stored on the server. Members can read earlier messages. Keep medical information private.",
    );
    const log = node("div", "");
    log.className = "groupLog";
    log.setAttribute("role", "log");
    const older = button("Earlier messages", () => thread(gid, cursor));
    let cursor, last;
    function display(data) {
      const msgs = data.messages;
      const key = JSON.stringify(msgs);
      if (key === last) return;
      last = key;
      cursor = msgs.at(-1)?.id;
      older.hidden = msgs.length < 40;
      const bottom = log.scrollTop + log.clientHeight >= log.scrollHeight - 24;
      log.replaceChildren();
      if (!msgs.length) node("p", "Start the conversation.", log);
      for (const m of [...msgs].reverse()) {
        const el = node("article", "", log);
        node("small", "@" + m.author + " · " + stamp(m.created), el);
        node("p", m.body, el);
        accessTools(el,()=>m.body);
      }
      if (bottom) log.scrollTop = log.scrollHeight;
    }
    display(g);
    if (before) {
      button("Latest messages", () => thread(gid));
      return;
    }
    const input = field("textarea", "Group message", 1000);
    let generation = 0;
    async function refresh() {
      const n = ++generation,
        data = await load();
      if (valid(t) && n === generation) display(data);
    }
    const send = button("Send to group", async () => {
      if (!input.value.trim()) throw Error("Write a message first.");
      send.disabled = true;
      const text = input.value;
      try {
        await social(path, { action: "send", body: text });
        if (input.value === text) input.value = "";
        await refresh();
      } finally {
        send.disabled = false;
      }
    });
    let timer;
    async function poll() {
      if (!valid(t)) return;
      try {
        if (!document.hidden) await refresh();
      } catch (err) {
        if (valid(t)) {
          log.replaceChildren();
          send.disabled = true;
          inform(err.message);
        }
        return;
      }
      if (valid(t)) timer = setTimeout(poll, 5000);
    }
    timer = setTimeout(poll, 5000);
    own(() => clearTimeout(timer));
  }

  function push() {
    if (
      !window.PushManager ||
      !window.Notification ||
      !navigator.serviceWorker
    ) {
      hint(
        "For alerts, use a browser with Web Push. On iPhone, add MY-EAR to your Home Screen and open it there.",
      );
      return;
    }
    const box = node("details", "");
    node("summary", "Browser alerts", box);
    node(
      "p",
      "Get a general notification for messages, group invitations, follows, requests, likes and comments. Alerts can appear on your lock screen, even after sign-out. Turn them off before sharing this device.",
      box,
    );
    const status = node("p", "", box);
    status.setAttribute("role", "status");
    async function change(enabled) {
      if (enabled && (await Notification.requestPermission()) !== "granted")
        throw Error("Allow notifications in browser settings.");
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration?.active)
        throw Error("Reload to activate the offline worker.");
      const manager = registration.pushManager;
      let sub = await manager.getSubscription();
      if (enabled) {
        const { key } = await social("push/key", {});
        const raw = atob(
          key.replace(/-/g, "+").replace(/_/g, "/").padEnd(88, "="),
        );
        const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
        if (
          sub &&
          String(new Uint8Array(sub.options.applicationServerKey)) !==
            String(bytes)
        ) {
          await sub.unsubscribe();
          sub = null;
        }
        const created = !sub;
        sub ??= await manager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: bytes,
        });
        try {
          await social("push", { enabled, endpoint: sub.endpoint });
        } catch (e) {
          if (created) await sub.unsubscribe();
          throw e;
        }
      } else if (sub) {
        try {
          await social("push", { enabled, endpoint: sub.endpoint });
        } finally {
          await sub.unsubscribe();
        }
      }
      status.textContent = enabled
        ? "Alerts enabled on this device."
        : "Alerts turned off on this device.";
    }
    button("Enable alerts", () => change(true), box);
    button("Turn off alerts", () => change(false), box);
  }

  async function live() {
    const t = begin("Live");
    hint(
      "Broadcast camera and microphone to up to four followers. Viewers share no camera or microphone. Direct connections can reveal network addresses. Anyone watching could record.",
    );
    if (!window.RTCPeerConnection) {
      hint("This browser cannot connect to live video.");
      return;
    }
    const name = field("input", "Broadcast title", 80);
    button("Start live broadcast", async () => {
      if (!name.value.trim()) throw Error("Enter a broadcast title.");
      await broadcast({ title: name.value.trim() });
    }).className = "primary";
    button("Refresh live list", live);
    title("Live from people you follow");
    const streams = await social("live");
    if (!valid(t)) return;
    if (!streams.length) hint("No one you follow is live right now.");
    for (const row of streams) {
      const card = node("article", "");
      card.className = "socialPost";
      node("strong", row.title, card);
      button("Watch @" + row.host, () => broadcast(row), card);
    }
  }
  async function localSDP(pc, description) {
    await pc.setLocalDescription(description);
    if (pc.iceGatheringState !== "complete")
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, 3500);
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === "complete") {
            clearTimeout(timer);
            resolve();
          }
        };
      });
    return pc.localDescription.sdp;
  }
  async function broadcast(row) {
    const t = begin("Live"),
      host = !row.id;
    title(row.title);
    const stage = node("section", "");
    stage.className = "socialPost";
    const video = node("video", "", stage);
    video.playsInline = true;
    video.autoplay = true;
    video.muted = host;
    video.controls = !host;
    video.setAttribute(
      "aria-label",
      host ? "Your live camera" : "Live from @" + row.host,
    );
    const caption = node("p", "", stage);
    caption.setAttribute("aria-live", "polite");
    const status = node("p", "Connecting…", stage);
    status.setAttribute("role", "status");
    const peers = new Map();
    let stream,
      path,
      seat,
      timer,
      connectionDeadline,
      closed = false,
      iceServers;
    const running = () => !closed && valid(t) && stage.isConnected;
    const send = (action, extra) => social(path, { action, seat, ...extra });
    const disconnect = () => {
      if (!path) return;
      const url = path;
      path = null;
      return social(url, { action: host ? "end" : "leave", seat }).catch(
        () => {},
      );
    };
    function finish() {
      closed = true;
      clearTimeout(timer);
      clearTimeout(connectionDeadline);
      for (const pc of peers.values()) pc.close();
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      return disconnect();
    }
    own(finish);
    button(host ? "End broadcast" : "Leave broadcast", async () => {
      await finish();
      if (valid(t)) await live();
    });
    if (host) {
      const text = field("input", "Live caption", 200);
      const post = button("Send caption", () => {
        if (!text.value.trim()) return;
        caption.textContent = text.value.trim();
        text.value = "";
        for (const pc of peers.values())
          if (pc.captions?.readyState === "open")
            pc.captions.send(caption.textContent);
      });
      text.onkeydown = (e) => {
        if (e.key === "Enter") post.click();
      };
    }
    function fail(err) {
      if (!running()) return;
      finish();
      status.textContent =
        err.message || "Disconnected. Return to Live to try again.";
      button("Back to live list", live);
    }
    function connection(id) {
      const pc = new RTCPeerConnection({ iceServers });
      peers.set(id, pc);
      pc.onconnectionstatechange = () => {
        if (!running() || host) return;
        if (pc.connectionState === "failed")
          fail(Error("Network connection failed. Rejoin or switch networks."));
        else if (pc.connectionState === "connected") {
          clearTimeout(connectionDeadline);
          status.textContent = "Live · @" + row.host;
        } else if (pc.connectionState === "disconnected")
          status.textContent = "Reconnecting…";
      };
      return pc;
    }
    async function updateViewer(offer) {
      if (!offer || peers.size) return;
      const pc = connection(seat);
      pc.ontrack = (e) => {
        video.srcObject = e.streams[0];
        video.play().catch(() => {
          video.muted = true;
          video.play().catch(() => {});
        });
      };
      pc.ondatachannel = (e) => {
        e.channel.onmessage = (m) => {
          if (typeof m.data === "string")
            caption.textContent = m.data.slice(0, 200);
        };
      };
      await pc.setRemoteDescription({ type: "offer", sdp: offer });
      const sdp = await localSDP(pc, await pc.createAnswer());
      if (running()) await send("answer", { sdp });
    }
    async function updateHost({ id, offered, answer }) {
      let pc = peers.get(id);
      if (!pc && !offered) {
        pc = connection(id);
        for (const track of stream.getTracks())
          pc.addTransceiver(track, {
            direction: "sendonly",
            streams: [stream],
          });
        pc.captions = pc.createDataChannel("captions");
        pc.captions.onopen = () => pc.captions.send(caption.textContent);
        const sdp = await localSDP(pc, await pc.createOffer());
        if (running()) await send("offer", { seat: id, sdp });
      } else if (answer && pc && !pc.remoteDescription) {
        await pc.setRemoteDescription({ type: "answer", sdp: answer });
      }
    }
    async function poll() {
      if (!running()) return;
      try {
        const data = await send("poll");
        if (!running()) return;
        if (host) {
          const list = data.audience;
          for (const [id, pc] of peers)
            if (!list.some((s) => s.id === id)) {
              pc.close();
              peers.delete(id);
            }
          await Promise.all(
            list.map(async (s) => {
              try {
                await updateHost(s);
              } catch {
                peers.get(s.id)?.close();
              }
            }),
          );
          status.textContent =
            "Live · " +
            list.length +
            "/4 · " +
            list
              .map(
                (s) =>
                  "@" +
                  s.handle +
                  " (" +
                  (peers.get(s.id)?.connectionState || "waiting") +
                  ")",
              )
              .join(", ");
        } else await updateViewer(data.offer);
        if (running()) timer = setTimeout(poll, 2000);
      } catch (e) {
        fail(e);
      }
    }
    try {
      if (host) {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        if (!running()) return finish();
        video.srcObject = stream;
        for (const track of stream.getTracks())
          track.onended = () => fail(Error("Media capture stopped."));
      }
      const data = host
        ? await social("live", { title: row.title })
        : await social("live/" + row.id, { action: "watch" });
      path = "live/" + (row.id || data.id);
      seat = data.seat;
      iceServers = data.iceServers;
      if (!running()) return finish();
      if (!host)
        connectionDeadline = setTimeout(
          () =>
            fail(
              Error(
                "No video connection. Rejoin on another network or ask the host to check their connection.",
              ),
            ),
          30000,
        );
      await poll();
    } catch (err) {
      fail(err);
    }
  }
  return { stop, own, groups, live, push };
}
