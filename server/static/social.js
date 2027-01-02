"use strict";
(() => {
  let self,
    ticket = 0;
  const social = (path, data, signal) =>
    api("social/" + path, data, {}, null, signal);
  let cycle, inboxTab, speaking;
  const limit = 2147483647;
  function clearScreen() {
    ++ticket;
    if (speaking) {
      window.speechSynthesis?.cancel();
      speaking = null;
    }
    cycle?.abort();
    extras.stop();
  }
  modal.addEventListener("close", clearScreen);
  window.addEventListener("pagehide", clearScreen);
  function badge(n) {
    if (!inboxTab) return;
    self.unread = Math.max(0, n || 0);
    inboxTab.dataset.count = self.unread > 99 ? "99+" : String(self.unread);
    inboxTab.setAttribute(
      "aria-description",
      self.unread + " unread direct messages",
    );
  }
  function placeholder(container = body) {
    const panel = node("div", "", container);
    panel.className = "socialLoading";
    panel.setAttribute("role", "status");
    panel.setAttribute("aria-label", "Loading");
    return panel;
  }
  function avatar(name, parent) {
    const icon = node("span", name.slice(0, 1).toUpperCase(), parent);
    icon.className = "socialAvatar";
    icon.setAttribute("aria-hidden", "true");
    icon.dataset.tone = name.charCodeAt(0) % 4;
  }
  function status(text, parent) {
    const el = node("p", text, parent);
    el.className = "fine inlineStatus";
    el.setAttribute("role", "status");
    return el;
  }
  const profile = () => self.profile;
  const title = (text) => node("h3", text);
  const hint = (text) => (node("p", text).className = "fine");
  function field(tag, name, max, container = body) {
    const el = node(tag, "", container);
    el.setAttribute("aria-label", name);
    el.placeholder = name;
    el.maxLength = max;
    return el;
  }
  function begin(label) {
    clearScreen();
    cycle = new AbortController();
    show(label);
    modal.scrollTop = 0;
    const dock = node("div", "");
    dock.className = "socialDock";
    const bar = node("nav", "", dock);
    bar.setAttribute("aria-label", "Social navigation");
    bar.className = "socialNav";
    for (const [name, go] of [
      ["Feed", () => feed("discover")],
      ["For you", () => feed("recommended")],
      ["Following", () => feed("following")],
      ["Stories", () => feed("stories")],
      ["Clips", () => feed("clips")],
      ["Live", extras.live],
      ["Groups", () => extras.groups()],
      ["People", () => people()],
      ["Inbox", () => inbox()],
      ["Activity", activity],
      ["Saved", () => feed("saved")],
      ["Profile", () => feed("profile", profile().id)],
      ["+ Create", compose],
    ]) {
      const b = button(name, go, bar);
      if (name === "Inbox") {
        inboxTab = b;
        b.setAttribute("aria-label", "Inbox");
        badge(self.unread);
      }
      if (
        name === label ||
        (name === "Inbox" && label === "Messages") ||
        (name === "+ Create" && label === "Create")
      )
        b.setAttribute("aria-current", "page");
      if (name === "+ Create") b.className = "primary";
    }
    if (self.admin) button("Reports", () => feed("reports"), bar);
    const all = button(
      "☷",
      () => {
        const expanded = dock.classList.toggle("expanded");
        all.setAttribute("aria-expanded", String(expanded));
        if (!expanded) center();
      },
      dock,
    );
    all.setAttribute("aria-label", "All social tabs");
    all.setAttribute("aria-expanded", "false");
    function center() {
      const active = bar.querySelector("[aria-current]");
      if (active)
        bar.scrollLeft =
          active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2;
    }
    center();
    return ticket;
  }
  const stamp = (t) =>
    new Date(t * 1000).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  const valid = (n) => modal.open && n === ticket;
  function action(name, act, target, el, refresh, question) {
    return button(
      name,
      async (e) => {
        if (question && !confirm(question)) return;
        const b = e.currentTarget;
        b.disabled = true;
        try {
          await social("action", { action: act, target });
          if (b.isConnected && modal.open) await refresh();
        } finally {
          b.disabled = false;
        }
      },
      el,
    );
  }
  function edit(post) {
    clearScreen();
    show(profile() ? "Edit social profile" : "Join MY-EAR Social");
    hint(
      "Choose a public handle. Your bio and handle are visible to other members. Keep medical and contact details private.",
    );
    const handle = field("input", "Your handle", 24);
    handle.autocapitalize = "none";
    handle.value = profile()?.handle || "";
    hint("3–24 letters, digits or underscores. Start with a letter.");
    const bio = field("textarea", "Short bio", 160);
    bio.value = profile()?.bio || "";
    const label = node(
      "label",
      " Approve followers before they can see your posts",
    );
    const privacy = document.createElement("input");
    privacy.type = "checkbox";
    privacy.checked = profile()?.private ?? true;
    privacy.style.width = "auto";
    label.prepend(privacy);
    hint(
      "Comments are visible to the post’s audience. Messages require mutual follows. Posts, messages and interactions may remain in private backups for up to seven days after deletion. Stories are excluded.",
    );
    button("Save profile", async () => {
      const name = handle.value.trim().toLowerCase();
      if (!/^[a-z][a-z0-9_]{2,23}$/.test(name))
        throw Error("Check your handle.");
      await social("profile", {
        handle: name,
        bio: bio.value,
        private: privacy.checked,
      });
      await open(post);
    }).className = "primary";
    if (profile()) button("Cancel", () => feed());
  }
  async function open(post) {
    await config;
    if (!signedIn) return auth(() => open(post));
    clearScreen();
    const id = ticket;
    show("MY-EAR Social");
    const wait = placeholder();
    const user = await social("me").finally(() => wait.remove());
    if (!valid(id)) return;
    self = user;
    if (!profile()) return edit(post);
    return post ? feed("post", post) : feed();
  }
  function search(label, q, handler, parent = body) {
    const row = node("div", "", parent);
    row.className = "socialSearch";
    const box = field("input", label, 60, row);
    box.type = "search";
    box.value = q;
    const go = button("Search", () => handler(box.value.trim()), row);
    box.onkeydown = (e) => {
      if (e.key === "Enter") go.click();
    };
  }
  async function people(view = "search", after = 0, q = "") {
    const id = begin("People");
    for (const [k, v] of [
      ["search", "Find people"],
      ["mutual", "Mutuals"],
      ["requests", "Requests"],
      ["followers", "Followers"],
      ["following", "Following list"],
      ["blocked", "Blocked"],
    ])
      button(v, () => people(k));
    search("Search handles", q, (value) => people(view, 0, value.slice(0, 24)));
    const rows = await social(
      "people?" + new URLSearchParams({ view, after, q }),
    );
    if (!valid(id)) return;
    if (!rows.length) hint("No profiles here yet.");
    const refresh = () => people(view, after, q);
    for (const row of rows) {
      const el = node("article", "");
      el.className = "socialPost";
      node("strong", "@" + row.handle, el);
      if (view === "blocked") {
        action("Unblock", "unblock", row.id, el, refresh);
        continue;
      }
      node("p", row.bio, el);
      button("Posts", () => feed("profile", row.id, 0, "", row.handle), el);
      if (view === "requests") {
        action("Accept", "accept", row.id, el, refresh);
        action("Decline", "decline", row.id, el, refresh);
      } else if (row.relationship)
        action(
          row.relationship === "request" ? "Cancel request" : "Unfollow",
          "unfollow",
          row.id,
          el,
          refresh,
        );
      else
        action(
          row.private ? "Request to follow" : "Follow",
          "follow",
          row.id,
          el,
          refresh,
        );
      if (view === "followers")
        action(
          "Remove follower",
          "remove_follower",
          row.id,
          el,
          refresh,
          "Remove this follower?",
        );
      if (row.mutual)
        button("Message", () => feed("chat", row.id, 0, "", row.handle), el);
      action(
        "Block",
        "block",
        row.id,
        el,
        refresh,
        "Block this profile and remove both follow connections?",
      );
    }
    if (rows.length === 20)
      button("More profiles", () => people(view, rows.at(-1).id, q));
  }
  async function activity() {
    const id = begin("Activity");
    extras.push();
    button("Follow requests", () => people("requests"));
    button("Refresh", activity);
    const events = await social("activity");
    if (!valid(id)) return;
    if (!events.length)
      hint("New followers, messages, likes and replies will appear here.");
    for (const event of events) {
      const el = node("article", "");
      const text = {
        heart: "liked your message",
        like: "liked your post",
        follow: "followed you",
        request: "requested to follow you",
        message: "sent you a message",
        reply: "commented on your post",
      };
      node("p", "@" + event.author + " " + text[event.action], el);
      node("small", stamp(event.time), el);
      button(
        "View",
        () =>
          ["message", "heart"].includes(event.action)
            ? feed("chat", event.owner, 0, "", event.author)
            : event.item
              ? feed("post", event.item)
              : people(event.action === "request" ? "requests" : "followers"),
        el,
      );
    }
  }
  // Poll only the current, visible page. An in-flight read cannot overwrite a newer result.
  function updates(id, fn, period) {
    const signal = cycle.signal;
    let timer,
      request,
      failures = 0;
    async function run() {
      if (!valid(id) || signal.aborted) return;
      clearTimeout(timer);
      request?.abort();
      if (document.hidden) return;
      const active = (request = new AbortController());
      try {
        await fn(active.signal);
        if (!active.signal.aborted) failures = 0;
      } catch (err) {
        if (active.signal.aborted || !valid(id)) return;
        if ([401, 403, 404].includes(err.status)) {
          clearScreen();
          show("Conversation unavailable");
          inform(err.message);
          return;
        }
        failures++;
        if (failures === 1) inform("Could not refresh. Retrying shortly.");
      } finally {
        if (
          (period || failures) &&
          !active.signal.aborted &&
          valid(id) &&
          !signal.aborted
        )
          timer = setTimeout(
            run,
            (period || 4000) * Math.min(6, 2 ** failures),
          );
      }
    }
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        request?.abort();
      },
      { once: true },
    );
    document.addEventListener("visibilitychange", run, { signal });
    run();
    return run;
  }

  function inbox(before = 0) {
    const id = begin("Inbox");
    const tools = node("div", "");
    tools.className = "socialTools";
    button("New conversation", () => people("mutual"), tools);
    button("Refresh inbox", () => (before ? inbox() : refresh()), tools);
    const list = node("section", "");
    list.className = "threads";
    placeholder(list);
    let last;
    const refresh = updates(
      id,
      async (signal) => {
        const rows = await social(
          "inbox" + (before ? "?before=" + before : ""),
          undefined,
          signal,
        );
        if (signal.aborted || !valid(id)) return;
        const key = JSON.stringify(rows);
        if (key === last) return;
        last = key;
        if (!before) badge(rows[0]?.totalUnread || 0);
        const focus = document.activeElement?.dataset.peer;
        list.replaceChildren();
        if (!rows.length)
          node(
            "p",
            "Follow each other to start a conversation from People.",
            list,
          );
        for (const row of rows) {
          const el = node("article", "", list);
          avatar(row.handle, el);
          const content = node("div", "", el);
          const open = button(
            "@" + row.handle,
            () => chat(row.peer, row.handle),
            content,
          );
          open.dataset.peer = row.peer;
          node("small", stamp(row.created), content);
          node("p", (row.sent ? "You · " : "") + row.preview, content);
          if (row.unread) {
            const count = node("strong", String(row.unread), el);
            count.setAttribute("aria-label", row.unread + " unread messages");
            open.setAttribute(
              "aria-description",
              row.unread + " unread messages",
            );
          }
          if (focus === String(row.peer)) open.focus({ preventScroll: true });
        }
        if (rows.length === 20)
          button("Older chats", () => inbox(rows.at(-1).id), list);
      },
      10000,
    );
  }

  function chat(peer, who, before = 0, query = "") {
    const id = begin("Messages"),
      signal = cycle.signal;
    const tools = node("div", "");
    tools.className = "socialTools";
    button("Back to inbox", () => inbox(), tools);
    button("@" + who, () => feed("profile", peer, 0, "", who), tools);
    const options = node("details", "");
    node("summary", "Search this chat", options);
    search("Search messages", query, (q) => chat(peer, who, 0, q), options);

    const tools2 = node("div", "");
    tools2.className = "socialTools chatInvites";
    button(
      "Invite to video call",
      (e) => invite(peer, true, e.currentTarget),
      tools2,
    );
    button(
      "Start group caption room",
      (e) => invite(peer, false, e.currentTarget),
      tools2,
    );
    const earlier = button("Earlier messages", () =>
      chat(peer, who, cursor, query),
    );
    earlier.hidden = true;
    if (query || before) button("Latest messages", () => chat(peer, who));
    if (query) hint("Matches for “" + query + "”");
    const log = node("div", "");
    log.className = "dmLog";
    log.setAttribute("role", "log");
    log.setAttribute("aria-label", "Messages with @" + who);
    placeholder(log);
    let cursor,
      marked = 0,
      latest = 0,
      last,
      marking = false;
    const jump = button("Read new messages", () => {
      log.scrollTop = log.scrollHeight;
      mark();
    });
    jump.hidden = true;
    const bottom = () =>
      log.scrollTop + log.clientHeight >= log.scrollHeight - 24;
    async function mark() {
      if (
        !valid(id) ||
        !log.isConnected ||
        document.hidden ||
        query ||
        before ||
        !bottom()
      )
        return;
      jump.hidden = true;
      if (!latest || marked >= latest || marking) return;
      const through = latest;
      marking = true;
      try {
        await social("read/" + through, {});
        marked = through;
        if (valid(id)) {
          const me = await social("me", undefined, signal);
          if (valid(id)) badge(me.unread);
        }
      } catch {
        /* The next visible refresh retries an unconfirmed read. */
      } finally {
        marking = false;
      }
    }
    log.addEventListener("scroll", mark, { passive: true });
    const refresh = updates(
      id,
      async (s) => {
        const rows = query
          ? await social(
              "messages/search",
              { peer, before: before || limit, q: query },
              s,
            )
          : await social(
              "feed?" +
                new URLSearchParams({
                  view: "chat",
                  target: peer,
                  before: before || limit,
                }),
              undefined,
              s,
            );
        if (s.aborted || !valid(id) || !log.isConnected) return;
        const key = JSON.stringify(rows);
        if (key === last) {
          await mark();
          return;
        }
        const stick = last === undefined || bottom();
        last = key;
        cursor = rows.at(-1)?.id;
        earlier.hidden = rows.length < 12;
        latest = rows.find((r) => r.owner === peer)?.id || 0;
        const old = new Map(
          [...log.querySelectorAll("article")].map((el) => [
            Number(el.dataset.key),
            el,
          ]),
        );
        for (const child of [...log.children])
          if (!rows.some((r) => r.id === Number(child.dataset.key)))
            child.remove();
        if (!rows.length)
          node("p", query ? "No matches." : "No messages here yet.", log);
        // Reconcile in chronological order, including when deleting an item
        // brings an older one back into this page.
        const ordered = [...rows].reverse();
        for (const row of ordered) {
          let el = old.get(row.id);
          if (el) {
            const heart = el.querySelector(".dmHeart");
            if (heart && !heart.disabled) paintHeart(heart, row);
            continue;
          }
          el = node("article", "", log);
          el.dataset.key = row.id;
          el.className = row.owner === peer ? "received" : "sent";
          const link = row.body.startsWith(location.origin + "/#")
            ? row.body.slice(location.origin.length)
            : "";
          if (/^\/#(call|room)=[a-zA-Z0-9_-]{32}$/.test(link)) {
            button(
              link.startsWith("/#call")
                ? "Join video call"
                : "Join caption room",
              () => {
                if (
                  !confirm(
                    "Open this invitation? Check who joined before sharing anything private.",
                  )
                )
                  return;
                location.hash = link.slice(1);
                location.reload();
              },
              el,
            );
          } else if (/^\/#post=\d{1,10}$/.test(link)) {
            button(
              "View shared post",
              () => feed("post", Number(link.split("=")[1])),
              el,
            );
          } else {
            node("p", row.body, el);
            accessTools(el, () => row.body);
          }
          node(
            "small",
            (row.owner === peer ? "@" + who : "You") +
              " · " +
              stamp(row.created),
            el,
          );
          if (row.owner === peer) {
            const heart = button(
              "",
              async () => {
                const liked = heart.getAttribute("aria-pressed") === "true";
                heart.disabled = true;
                paintHeart(heart, { liked: !liked });
                try {
                  await social("action", {
                    action: liked ? "unlike" : "like",
                    target: row.id,
                  });
                  await refresh();
                } catch (e) {
                  paintHeart(heart, { liked });
                  throw e;
                } finally {
                  heart.disabled = false;
                }
              },
              el,
            );
            heart.className = "dmHeart";
            paintHeart(heart, row);
            action(
              "Report",
              "report",
              row.id,
              el,
              () => inform("Sent for administrator review."),
              "Report this message?",
            );
          } else {
            const receipt = node("span", "", el);
            receipt.className = "dmHeart";
            paintHeart(receipt, row);
            action(
              "Unsend",
              "remove",
              row.id,
              el,
              refresh,
              "Delete this message for both people? A shared call or room will stay open.",
            );
          }
        }
        for (const [index, row] of ordered.entries()) {
          if (Number(log.children[index]?.dataset.key) !== row.id) {
            const el = log.querySelector('[data-key="' + row.id + '"]');
            log.insertBefore(el, log.children[index] || null);
          }
        }
        if (stick) log.scrollTop = log.scrollHeight;
        else if (latest > marked) jump.hidden = false;
        await mark();
      },
      query || before ? 0 : 4000,
    );
    function paintHeart(el, row) {
      if (el.tagName === "BUTTON") {
        el.setAttribute("aria-pressed", String(row.liked));
        el.textContent = row.liked ? "♥ Liked" : "♡ Like";
      } else el.textContent = row.likes ? "♥ Liked" : "";
    }
    if (!before && !query) {
      const form = node("div", "");
      form.className = "writeMessage";
      const input = field("textarea", "Private message", 1000, form);
      input.rows = 2;
      const send = button(
        "Send message",
        async () => {
          const text = input.value;
          if (!text.trim()) throw Error("Write a message first.");
          send.disabled = true;
          try {
            await social("publish", { kind: "message", body: text, peer });
            if (!valid(id)) return;
            if (input.value === text) input.value = "";
            log.scrollTop = log.scrollHeight;
            await refresh();
          } finally {
            send.disabled = false;
          }
        },
        form,
      );
      send.className = "primary";
      input.onkeydown = (e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) send.click();
      };
    }
    button("Refresh", () => refresh());
    hint(
      "Mutual followers can send messages. Messages are stored on the server. Admins can review reports. Avoid sharing medical information.",
    );
  }
  async function invite(target, video, control) {
    if (
      !confirm(
        video
          ? "Send a private call invitation? The link works for one hour and can be forwarded."
          : "Create a group caption room and send an invitation? Anyone with the link can join for one hour.",
      )
    )
      return;
    control.disabled = true;
    try {
      const keys = await api(video ? "calls" : "rooms", {});
      const link =
        location.origin +
        (video ? "/#call=" + keys.guest : "/#room=" + keys.room);
      if (!control.isConnected || !modal.open) return;
      await social("publish", { kind: "message", body: link, peer: target });
      if (!control.isConnected || !modal.open) return;
      clearScreen();
      if (video) familyCall(keys.host, link);
      else enter(keys.room, keys.owner);
    } finally {
      control.disabled = false;
    }
  }
  function compose() {
    begin("Create");
    hint(
      profile().private
        ? "Only approved followers can see your posts."
        : "All signed-in social members can see your posts.",
    );
    const kind = node("select", "");
    kind.setAttribute("aria-label", "Post type");
    for (const [k, label] of [
      ["post", "Post"],
      ["story", "Story · 24 hours"],
      ["clip", "Video clip"],
    ])
      node("option", label, kind).value = k;
    const caption = field(
      "textarea",
      "Write a caption or describe the video",
      1000,
    );
    const file = node("input", "");
    file.type = "file";
    file.multiple = true;
    file.accept = "image/jpeg,image/png,image/webp,video/mp4,video/webm";
    file.setAttribute("aria-label", "Add a photo or video");
    hint(
      "Attach 1–5 photos to a post, one MP4/WebM video or one story file. Up to 1.5 MB total. Include a text description or transcript. Strip private video metadata before uploading. Only post with permission.",
    );
    const studio = postEditor(file, extras.own);
    const save = button("Publish", async () => {
      if (!caption.value.trim()) throw Error("Add text or a description.");
      const files = studio.files();
      if (
        files.length > 5 ||
        files.reduce((sum, f) => sum + f.size, 0) > 1500000
      )
        throw Error("Choose up to 5 files totaling 1.5 MB or less.");
      if (
        files.length > 1 &&
        (kind.value !== "post" ||
          files.some((f) => !f.type.startsWith("image/")))
      )
        throw Error("Only photo posts can include multiple files.");
      save.disabled = true;
      try {
        const uploads = await Promise.all(
          files.map(
            (data) =>
              new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () =>
                  reject(Error("Could not read the file."));
                reader.readAsDataURL(data);
              }),
          ),
        );
        if (!save.isConnected || !modal.open) return;
        const media =
          uploads.length > 1
            ? { photos: uploads }
            : { media: uploads[0] || "" };
        await social("publish", {
          body: caption.value,
          kind: kind.value,
          ...media,
        });
        if (save.isConnected && modal.open)
          await feed(
            kind.value === "story"
              ? "stories"
              : kind.value === "clip"
                ? "clips"
                : "discover",
          );
      } finally {
        save.disabled = false;
      }
    });
    save.className = "primary";
  }
  // Load speech and third-party embeds only after separate, explicit actions.
  function accessTools(parent, content) {
    const box = node("details", "", parent);
    box.className = "socialAccess";
    node("summary", "Speak or show signs", box);
    const stop = () => {
      box.querySelectorAll("iframe").forEach((frame) => frame.remove());
      if (speaking === box) {
        window.speechSynthesis?.cancel();
        speaking = null;
      }
    };
    box.ontoggle = () => {
      if (!box.open) {
        stop();
        return;
      }
      if (box.childElementCount > 1) return;
      node(
        "p",
        "Speech uses your device’s voice service. ISL lookup matches words, not full sentence grammar. Video playback contacts YouTube.",
        box,
      ).className = "fine";
      const voice = button(
        "Read aloud",
        () => {
          readAloud(content());
          speaking = box;
        },
        box,
      );
      voice.disabled = !window.speechSynthesis;
      if (!window.speechSynthesis)
        node("p", "Speech unavailable in this browser.", box);
      else
        button(
          "Stop speech",
          () => {
            if (speaking === box) {
              speechSynthesis.cancel();
              speaking = null;
            }
          },
          box,
        );
      const matches = status("", box);
      const choices = node("div", "", box);
      const player = node("div", "", box);
      const draw = () => {
        const parts = segment(content());
        const entries = parts
          .filter((p) => p.ids.length)
          .map((p) => ({ id: p.ids[0], label: p.label }));
        const missing = parts.filter((p) => !p.ids.length).map((p) => p.label);
        matches.textContent =
          entries.length +
          " of " +
          parts.length +
          " matched" +
          (missing.length ? ". Missing signs · " + missing.join(", ") : "");
        choices.replaceChildren();
        if (entries.length)
          button(
            "Play matching signs",
            () => {
              if (!box.open) return;
              body.querySelectorAll(".socialAccess[open]").forEach((b) => {
                if (b !== box) b.open = false;
              });
              body
                .querySelectorAll(".feedPost video")
                .forEach((v) => v.pause());
              playSignVideos(player, entries);
            },
            choices,
          );
        if (missing.length && signIndex.size <= coreSigns.length * 2) {
          const load = button(
            "Load full ISL index",
            async () => {
              load.disabled = true;
              try {
                await loadIndex();
                if (box.isConnected) draw();
              } finally {
                load.disabled = false;
              }
            },
            choices,
          );
          node(
            "small",
            "Downloads the word list from GitHub without your message.",
            choices,
          );
        }
      };
      draw();
    };
    return box;
  }

  function swipe(el, move) {
    let start;
    el.style.touchAction = "pan-y pinch-zoom";
    el.addEventListener("pointerdown", (e) => {
      if (e.isPrimary) start = [e.clientX, e.clientY];
    });
    el.addEventListener("pointercancel", () => (start = null));
    el.addEventListener("pointerup", (e) => {
      if (!start || !e.isPrimary) return;
      const dx = e.clientX - start[0],
        dy = e.clientY - start[1];
      start = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy))
        move(dx < 0 ? 1 : -1);
    });
  }

  function richText(el, text) {
    el.replaceChildren();
    for (const part of text.split(/(#[\p{L}\p{M}\p{N}_]{1,59})/gu)) {
      if (part.startsWith("#") && part.length > 1 && part.length <= 60) {
        const b = button(part, () => feed("discover", 0, 0, part), el);
        b.className = "topic";
      } else el.append(document.createTextNode(part));
    }
  }

  function sharePicker(post, el) {
    const results = node("div", "", el);
    let request;
    async function find(q = "", after = 0) {
      request?.abort();
      const active = (request = new AbortController());
      results.replaceChildren();
      const wait = placeholder(results);
      try {
        const rows = await social(
          "people?" + new URLSearchParams({ view: "mutual", q, after }),
          undefined,
          active.signal,
        );
        if (!results.isConnected || active.signal.aborted) return;
        if (!rows.length) node("p", "No mutual followers found.", results);
        for (const row of rows) {
          const send = button(
            "Send to @" + row.handle,
            async () => {
              send.disabled = true;
              try {
                await social("publish", {
                  kind: "message",
                  peer: row.id,
                  body: location.origin + "/#post=" + post.id,
                });
                send.textContent = "Sent to @" + row.handle;
              } catch (e) {
                send.disabled = false;
                throw e;
              }
            },
            results,
          );
        }
        if (rows.length === 20)
          button("More people", () => find(q, rows.at(-1).id), results);
      } catch (e) {
        if (!active.signal.aborted) node("p", e.message, results);
      } finally {
        wait.remove();
      }
    }
    node(
      "p",
      "Send a link to a mutual follower. Private posts still require approval.",
      el,
    );
    search("Find mutual followers", "", (q) => find(q.slice(0, 24)), el);
    el.append(results);
    find();
  }

  function comments(post, el, counter) {
    const input = field("textarea", "Your comment", 1000, el);
    input.rows = 2;
    const send = button(
      "Add comment",
      async () => {
        const text = input.value;
        if (!text.trim()) throw Error("Write a comment first.");
        send.disabled = true;
        try {
          await social("publish", {
            kind: "reply",
            body: text,
            parent: post.id,
          });
          if (input.value === text) input.value = "";
          counter.textContent = "Comments · " + ++post.comments;
          if (el.isConnected) await load();
        } finally {
          send.disabled = false;
        }
      },
      el,
    );
    const list = node("div", "", el);
    const more = button("Older comments", () => load(cursor), el);
    more.hidden = true;
    let cursor,
      generation = 0;
    async function load(before = 0) {
      const n = ++generation;
      more.disabled = true;
      const wait = placeholder(list);
      try {
        const rows = await social(
          "feed?" +
            new URLSearchParams({
              view: "comments",
              target: post.id,
              before: before || limit,
            }),
        );
        if (!el.isConnected || n !== generation) return;
        if (!before) list.replaceChildren();
        cursor = rows.at(-1)?.id;
        more.hidden = rows.length < 12;
        if (!rows.length && !before)
          node("p", "Be the first to comment.", list);
        for (const comment of rows) {
          const item = node("div", "", list);
          item.className = "comment";
          node("strong", "@" + comment.handle, item);
          node("small", stamp(comment.created), item);
          node("p", comment.body, item);
          accessTools(item, () => comment.body);
          if (comment.canDelete)
            action(
              "Delete comment",
              "remove",
              comment.id,
              item,
              () => {
                item.remove();
                counter.textContent =
                  "Comments · " + Math.max(0, --post.comments);
              },
              "Delete this comment?",
            );
          if (comment.owner !== profile().id)
            action(
              "Report comment",
              "report",
              comment.id,
              item,
              () => inform("Sent for review."),
              "Report this comment?",
            );
        }
      } finally {
        wait.remove();
        more.disabled = false;
      }
    }
    input.focus({ preventScroll: true });
    return load();
  }

  async function feed(
    view = "discover",
    target = 0,
    before = 0,
    q = "",
    who = "",
  ) {
    if (view === "chat") return chat(target, who, before);
    const mine = view === "profile" && target === profile().id;
    const labels = {
      recommended: "For you",
      discover: "Feed",
      following: "Following",
      stories: "Stories",
      clips: "Clips",
      saved: "Saved",
      reports: "Reports",
      post: "Post",
      profile: "Profile",
    };
    const id = begin(labels[view]),
      signal = cycle.signal;
    const current = () => valid(id) && !signal.aborted;
    if (mine) {
      const me = await social("me");
      if (!current()) return;
      self = me;
      badge(me.unread);
      title("@" + profile().handle);
      node("p", profile().bio);
      hint(
        (profile().private ? "Private" : "Open to members") +
          " · " +
          self.followers +
          " followers · " +
          self.following +
          " following",
      );
      button("Edit profile", () => edit());
      button("Requests", () => people("requests"));
      button("Blocked", () => people("blocked"));
    } else if (who) title("@" + who);
    let searchBox, timer;
    if (["discover", "saved", "following", "clips"].includes(view)) {
      const row = node("div", "");
      row.className = "socialSearch";
      searchBox = field("input", "Search posts or #topics", 60, row);
      searchBox.type = "search";
      searchBox.value = q;
      const searchNow = () => {
        clearTimeout(timer);
        q = searchBox.value.trim();
        return load();
      };
      const go = button("Search", searchNow, row);
      searchBox.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (current()) go.click();
        }, 320);
      };
      searchBox.onkeydown = (e) => {
        if (e.key === "Enter" && !e.isComposing) go.click();
      };
    }
    if (view === "recommended")
      hint(
        "Ranked by your follows, likes and saves. Feed stays chronological.",
      );
    if (view === "post") button("Back to feed", () => feed());
    let autoPlay = false,
      videoObserver;
    if (view === "clips" && "IntersectionObserver" in window) {
      const toggle = button("Play on scroll", () => {
        autoPlay = !autoPlay;
        toggle.setAttribute("aria-pressed", String(autoPlay));
        toggle.textContent = autoPlay ? "Stop autoplay" : "Play on scroll";
        for (const v of list.querySelectorAll("video")) {
          if (!autoPlay) v.pause();
          videoObserver.unobserve(v);
          videoObserver.observe(v);
        }
      });
      toggle.setAttribute("aria-pressed", "false");
    }
    if ("IntersectionObserver" in window) {
      videoObserver = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const v = e.target;
            if (!current() || document.hidden || e.intersectionRatio < 0.25)
              v.pause();
            else if (autoPlay && e.intersectionRatio >= 0.7 && v.paused) {
              v.muted = true;
              v.play().catch(() => {});
            }
          }
        },
        { threshold: [0, 0.25, 0.7] },
      );
    }
    const stories = view === "stories";
    let prev,
      next,
      progress,
      position = 0;
    if (stories) {
      const tools = node("div", "");
      tools.className = "storyControl";
      prev = button("Previous story", () => step(-1), tools);
      progress = status("", tools);
      next = button("Next story", () => step(1), tools);
      prev.disabled = next.disabled = true;
      hint("Swipe to browse stories. They disappear after 24 hours.");
    }
    const list = node("section", "");
    list.className = "streamList";
    const note = status("");
    const older = button("Older", () => load(cursor));
    older.hidden = true;
    const top = button("Back to top", () => {
      modal.scrollTop = 0;
      body.querySelector(".socialNav button")?.focus({ preventScroll: true });
    });
    top.hidden = true;
    let cursor,
      request,
      autoPages = 0;
    const pause = () =>
      list.querySelectorAll("video").forEach((v) => v.pause());
    const sentinel =
      !stories && "IntersectionObserver" in window
        ? new IntersectionObserver(
            (entries) => {
              if (
                current() &&
                entries.some((e) => e.isIntersecting) &&
                !older.hidden &&
                !older.disabled &&
                autoPages < 2 &&
                !navigator.connection?.saveData
              ) {
                autoPages++;
                older.click();
              }
            },
            { root: modal, rootMargin: "0px 0px 280px 0px" },
          )
        : null;
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        request?.abort();
        sentinel?.disconnect();
        videoObserver?.disconnect();
        pause();
      },
      { once: true },
    );
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) pause();
      },
      { signal },
    );
    function showStory() {
      const count = list.children.length;
      position = Math.min(position, Math.max(0, count - 1));
      for (const [i, card] of [...list.children].entries()) {
        card.hidden = i !== position;
        if (card.hidden)
          card
            .querySelectorAll("details[open]")
            .forEach((d) => (d.open = false));
        if (card.hidden) card.querySelector("video")?.pause();
      }
      prev.disabled = !position;
      next.disabled = position >= count - 1 && !cursor;
      progress.textContent = count ? position + 1 + " / " + count : "";
    }
    async function step(delta) {
      if (
        (next.disabled && delta > 0) ||
        (prev.disabled && delta < 0) ||
        older.disabled
      )
        return;
      if (position + delta >= list.children.length && cursor)
        await load(cursor);
      if (!current()) return;
      position = Math.max(0, position + delta);
      showStory();
    }
    async function load(start = 0) {
      if (!current()) return;
      request?.abort();
      const active = (request = new AbortController());
      sentinel?.disconnect();
      older.disabled = true;
      if (!start) {
        videoObserver?.disconnect();
        pause();
        list.replaceChildren();
        cursor = 0;
        autoPages = 0;
        position = 0;
        top.hidden = older.hidden = true;
      }
      const wait = placeholder(start ? body : list);
      note.textContent = "";
      const params = new URLSearchParams({
        view,
        target,
        before: start || limit,
        q,
      });
      try {
        const rows = await social("feed?" + params, undefined, active.signal);
        if (!current() || active.signal.aborted) return;
        wait.remove();
        const fragment = document.createDocumentFragment();
        for (const row of rows) render(row, fragment);
        list.append(fragment);
        cursor = rows.length === 12 ? Math.min(...rows.map((r) => r.id)) : 0;
        older.hidden = stories || !cursor;
        top.hidden = stories || !start;
        if (!older.hidden) sentinel?.observe(older);
        if (stories) showStory();
        if (!list.childElementCount) {
          note.textContent = q
            ? "No matches. Try another keyword."
            : view === "profile" && !mine
              ? "This profile is private or has no posts."
              : view === "post"
                ? "Post unavailable or private."
                : "Nothing here yet.";
          if (!q && view === "discover")
            button("Find people", () => people(), note);
        }
      } catch (e) {
        if (!current() || active.signal.aborted) return;
        note.textContent = e.message + " ";
        button("Retry", () => load(start), note);
      } finally {
        wait.remove();
        if (request === active) older.disabled = false;
      }
    }

    function render(post, parent) {
      const card = node("article", "", parent);
      card.className = "socialPost feedPost";
      const head = node("div", "", card);
      head.className = "postHead";
      avatar(post.handle, head);
      const byline = node("div", "", head);
      button(
        "@" + post.handle,
        () => feed("profile", post.owner, 0, "", post.handle),
        byline,
      );
      const date = node("small", stamp(post.created), byline);
      if (post.reason) node("span", post.reason, date);
      const mediaPost = ["post", "clip"].includes(post.kind);
      const admin = view === "reports";
      let media;
      if (post.media) {
        const img = post.photoCount > 0 || post.media.startsWith("image/");
        media = node(img ? "img" : "video", "", card);
        if (img) {
          media.loading = "lazy";
          media.decoding = "async";
          media.alt = post.body;
        } else {
          media.controls = true;
          media.playsInline = true;
          media.preload =
            navigator.connection?.saveData || parent.childElementCount > 1
              ? "none"
              : "metadata";
          media.setAttribute("aria-label", post.body);
          media.onplay = () =>
            list.querySelectorAll("video").forEach((v) => {
              if (v !== media) v.pause();
            });
          videoObserver?.observe(media);
        }
        const src = "/api/social/media/" + post.id;
        if (post.photoCount) {
          let index = 0;
          const controls = node("div", "", card);
          controls.className = "albumControl";
          const previous = button("Previous photo", () => change(-1), controls);
          const counter = node("span", "", controls);
          counter.setAttribute("role", "status");
          const after = button("Next photo", () => change(1), controls);
          function change(delta) {
            if (index + delta < 0 || index + delta >= post.photoCount) return;
            index += delta;
            counter.textContent = index + 1 + " of " + post.photoCount;
            media.alt = "Photo " + counter.textContent + " · " + post.body;
            media.src = src + "?index=" + index;
            previous.disabled = !index;
            after.disabled = index === post.photoCount - 1;
          }
          swipe(media, change);
          controls.onkeydown = (e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              change(e.key === "ArrowLeft" ? -1 : 1);
            }
          };
          change(0);
        } else media.src = src;
      }
      if (stories) swipe(card, (d) => safe(() => step(d))());
      const copy = node("p", "", card);
      richText(copy, post.body);
      const line = node("div", "", card);
      line.className = "postActions";
      const detail = node("div", "", card);
      let expanded;
      function panel(b, init) {
        detail.replaceChildren();
        expanded?.setAttribute("aria-expanded", "false");
        expanded = expanded === b ? null : b;
        if (expanded) {
          b.setAttribute("aria-expanded", "true");
          return init();
        }
      }
      if (mediaPost && !admin) {
        function reaction(kind) {
          const like = kind === "like",
            key = like ? "liked" : "saved";
          function paint() {
            const active = post[key];
            b.setAttribute("aria-pressed", String(active));
            b.textContent = like
              ? (active ? "Unlike" : "Like") + " · " + post.likes
              : active
                ? "Unsave"
                : "Save";
            b.setAttribute("aria-label", b.textContent);
          }
          const b = button(
            "",
            async () => {
              const old = post[key];
              post[key] = !old;
              if (like) post.likes += old ? -1 : 1;
              b.disabled = true;
              paint();
              try {
                await social("action", {
                  action: old ? "un" + kind : kind,
                  target: post.id,
                });
                if (!like && old && view === "saved") removeCard();
              } catch (e) {
                post[key] = old;
                if (like) post.likes += old ? 1 : -1;
                paint();
                if (card.isConnected)
                  feedback.textContent = "Change undone. " + e.message;
              } finally {
                b.disabled = false;
              }
            },
            line,
          );
          b.className = kind;
          paint();
          return b;
        }
        const like = reaction("like");
        if (media?.tagName === "IMG")
          media.ondblclick = () => {
            if (!post.liked) like.click();
          };
        const replies = button(
          "Comments · " + post.comments,
          () => panel(replies, () => comments(post, detail, replies)),
          line,
        );
        reaction("save");
        const share = button(
          "Share",
          () => panel(share, () => sharePicker(post, detail)),
          line,
        );
        for (const b of [share, replies])
          b.setAttribute("aria-expanded", "false");
      }
      let reader;
      if (!admin) reader = accessTools(card, () => post.body);
      const secondary = node("div", "", card);
      secondary.className = "postTools";
      const feedback = status("", card);
      if (admin)
        action("Dismiss report", "dismiss", post.id, secondary, removeCard);
      else if (mediaPost)
        button(
          "Copy link",
          async () => {
            await navigator.clipboard.writeText(
              location.origin + "/#post=" + post.id,
            );
            feedback.textContent =
              "Link copied. Viewing still requires access.";
          },
          secondary,
        );
      if (post.owner === profile().id && mediaPost && !admin) {
        const edit = button(
          "Edit caption",
          () =>
            panel(edit, () => {
              const input = field("textarea", "Updated caption", 1000, detail);
              input.value = post.body;
              input.focus();
              const save = button(
                "Save caption",
                async () => {
                  const text = input.value.trim();
                  if (!text) throw Error("Include text or a description.");
                  save.disabled = true;
                  try {
                    await social("edit", { target: post.id, body: text });
                    post.body = text;
                    reader.open = false;
                    reader.replaceChildren(reader.firstElementChild);
                    richText(copy, text);
                    if (media?.tagName === "IMG") media.alt = text;
                    if (media?.tagName === "VIDEO")
                      media.setAttribute("aria-label", text);
                    if (expanded === edit) edit.click();
                  } finally {
                    save.disabled = false;
                  }
                },
                detail,
              );
              button("Cancel edit", () => edit.click(), detail);
            }),
          secondary,
        );
      }
      if (post.owner !== profile().id && !admin) {
        action(
          "Report",
          "report",
          post.id,
          secondary,
          () => {
            feedback.textContent = "Sent for review.";
          },
          "Send this item to administrators for review?",
        );
        action(
          "Block",
          "block",
          post.owner,
          secondary,
          () => feed(),
          "Block this profile?",
        );
      }
      function removeCard() {
        if (!card.isConnected) return;
        if (media?.tagName === "VIDEO") {
          media.pause();
          videoObserver?.unobserve(media);
        }
        card.remove();
        if (stories) showStory();
        if (!list.childElementCount) {
          if (cursor) return load(cursor);
          note.textContent = "Nothing here yet.";
        }
      }
      if (post.canDelete)
        action(
          "Delete",
          "remove",
          post.id,
          secondary,
          removeCard,
          "Delete this item and its comments?",
        );
    }
    await load(before);
  }
  const extras = socialExtras({
    social,
    begin,
    valid,
    profile,
    title,
    hint,
    field,
    stamp,
    accessTools,
  });
  $("social").onclick = safe(() => open());
  const post = location.hash.match(/^#post=([0-9]{1,10})$/);
  if (post || location.hash === "#social")
    safe(() => open(post ? Number(post[1]) : 0))();
})();
