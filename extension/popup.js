// Wires together the login view and the save view.
// Auth state lives in chrome.storage.local (see auth.js).

const cfg = window.MAGPIE_CONFIG;
const $   = (id) => document.getElementById(id);

let mode = "signin";     // "signin" | "signup"
let currentTabUrl = null;

// ---- boot ----------------------------------------------------------------

(async function init() {
  // If we have a non-expired (or refreshable) session, jump straight to save.
  const session = await MagpieAuth.ensureFreshSession(cfg);
  if (session) showSave(session);
  else         showLogin();
})();

// ---- view switching ------------------------------------------------------

function show(view) {
  $("view-loading").hidden = true;
  $("view-login").hidden   = view !== "login";
  $("view-save").hidden    = view !== "save";
}

function showLogin() {
  show("login");
  setTimeout(() => $("email").focus(), 0);
}

function showSave(session) {
  show("save");
  $("who").textContent = session.user?.email || "";

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    currentTabUrl = tabs[0]?.url || null;
    $("url").textContent = currentTabUrl || "No active tab.";
    $("btn-save").disabled = !currentTabUrl;
  });
}

// ---- login / signup ------------------------------------------------------

$("btn-toggle-mode").addEventListener("click", () => {
  mode = mode === "signin" ? "signup" : "signin";
  $("btn-auth").textContent     = mode === "signin" ? "Sign in" : "Create account";
  $("btn-toggle-mode").textContent =
    mode === "signin"
      ? "New here? Create an account →"
      : "← Already have one? Sign in";
  $("login-msg").textContent = "";
  $("login-msg").className   = "msg";
});

$("btn-auth").addEventListener("click", async () => {
  const email = $("email").value.trim();
  const pw    = $("password").value;
  if (!email || !pw) return;

  const btn = $("btn-auth");
  const msg = $("login-msg");
  btn.disabled = true;
  btn.textContent = mode === "signin" ? "Signing in…" : "Creating…";
  msg.textContent = "";
  msg.className = "msg";

  try {
    if (mode === "signup") {
      // After signup, whether we get a session depends on Supabase's
      // "confirm email" setting. If we do, we can log the user straight in.
      const res = await MagpieAuth.signUp(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, email, pw);
      if (res.access_token) {
        await MagpieAuth.setSession({
          ...res,
          expires_at: Math.floor(Date.now() / 1000) + (res.expires_in || 3600),
        });
        showSave(res);
        return;
      }
      msg.textContent = "Check your email to confirm, then sign in.";
      msg.className = "msg ok";
      mode = "signin";
      $("btn-auth").textContent = "Sign in";
      $("btn-toggle-mode").textContent = "New here? Create an account →";
      return;
    }

    const session = await MagpieAuth.signIn(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY,
      email,
      pw
    );
    await MagpieAuth.setSession(session);
    showSave(session);
  } catch (err) {
    msg.textContent = err.message || "Something went wrong.";
    msg.className = "msg err";
  } finally {
    btn.disabled = false;
    if (mode === "signin") btn.textContent = "Sign in";
    else btn.textContent = "Create account";
  }
});

// ---- save ----------------------------------------------------------------

$("btn-save").addEventListener("click", async () => {
  const session = await MagpieAuth.ensureFreshSession(cfg);
  if (!session) { showLogin(); return; }
  if (!currentTabUrl) return;

  const btn = $("btn-save");
  const msg = $("save-msg");
  btn.disabled = true;
  btn.textContent = "Saving…";
  msg.textContent = "";
  msg.className = "msg";

  try {
    const res = await fetch(`${cfg.API_URL}/bookmarks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: currentTabUrl,
        user_id: session.user.id,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      // The backend returns { detail: { code: "no_key", ... } } when the user
      // hasn't added a Gemini key yet. Show a more actionable message.
      if (body?.detail?.code === "no_key") {
        throw new Error("Add your Gemini key in the Magpie web app first.");
      }
      const detail =
        typeof body.detail === "string"
          ? body.detail
          : body.detail?.message || `Request failed (${res.status})`;
      throw new Error(detail);
    }
    msg.textContent = "✨ stashed!";
    msg.className = "msg ok";
    btn.textContent = "Saved";
  } catch (err) {
    msg.textContent = err.message || "Failed to save.";
    msg.className = "msg err";
    btn.disabled = false;
    btn.textContent = "Try again";
  }
});

// ---- sign out ------------------------------------------------------------

$("btn-signout").addEventListener("click", async () => {
  const session = await MagpieAuth.getSession();
  if (session?.access_token) {
    await MagpieAuth.signOutRemote(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY,
      session.access_token
    );
  }
  await MagpieAuth.clearSession();
  showLogin();
});
