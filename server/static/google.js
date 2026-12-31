"use strict";
// Keep the provider SDK off the main app, including its care and caption tools.
(async () => {
  const get = id => document.getElementById(id);
  const link = location.hash === "#link";
  const status = get("status");
  const provider = get("provider");
  const retry = get("retry");
  retry.onclick = () => location.reload();
  if (link) {
    get("heading").textContent = "Link a Google account";
    get("explanation").textContent =
      "Choose the Google account with your current MY-EAR email. You can then use Google to sign in.";
  }
  function fail(error) {
    provider.replaceChildren();
    retry.hidden = false;
    status.textContent = error.message || "Could not reach Google. Try again or go back.";
  }
  async function post(action, values) {
    const response = await fetch("/api/google/" + action, {
      method: "POST", credentials: "same-origin", cache: "no-store",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(values), signal: AbortSignal.timeout(15000)
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.detail || "Sign-in failed.");
    return result;
  }
  try {
    const {clientId, nonce} = await post("start", {mode:link ? "link" : "login"});
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timer = setTimeout(() => reject(Error("Google took too long to load.")), 15000);
      script.src = "https://accounts.google.com/gsi/client";
      script.onload = () => {clearTimeout(timer); resolve()};
      script.onerror = () => {clearTimeout(timer); reject(Error("Google could not load."))};
      document.head.append(script);
    });
    let busy = false;
    const expiry = setTimeout(() => {
      if (!busy) fail(Error("Sign-in expired. Start again."));
    }, 300000);
    google.accounts.id.initialize({
      client_id: clientId, nonce, auto_select: false, ux_mode: "popup",
      callback: async result => {
        if (busy) return;
        busy = true;
        clearTimeout(expiry);
        status.textContent = "Verifying your Google account…";
        try {
          const data = await post("verify", {credential: result.credential});
          if (!data.signedIn) throw Error("Sign-in failed.");
          location.replace("/#account");
        } catch (error) { fail(error); }
      }
    });
    google.accounts.id.renderButton(provider, {
      type:"standard", theme:"outline", size:"large", text:"continue_with", shape:"pill"
    });
    status.textContent = "Choose a Google account to continue.";
  } catch (error) { fail(error); }
})();
