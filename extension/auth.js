// Minimal Supabase Auth client using `fetch`. No dependencies - MV3 forbids
// loading remote scripts, and bundling supabase-js into the extension just for
// email/password auth is overkill. We call the same REST endpoints that
// supabase-js does under the hood.
//
// Session shape stored in chrome.storage.local (under key "magpie_session"):
//   { access_token, refresh_token, expires_at (epoch seconds), user: { id, email } }

const authUrl = (base) => `${base.replace(/\/$/, "")}/auth/v1`;

function stampExpiry(session) {
  // Normalize: Supabase returns `expires_in` (seconds) on sign-in; we stamp
  // `expires_at` as an epoch-second timestamp so refresh-checks are trivial.
  const now = Math.floor(Date.now() / 1000);
  return {
    ...session,
    expires_at: now + (session.expires_in || 3600),
  };
}

async function apiPost(base, path, apikey, body, accessToken) {
  const headers = { "Content-Type": "application/json", apikey };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const res = await fetch(`${authUrl(base)}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data.msg ||
        data.error_description ||
        data.error ||
        `Auth request failed (${res.status})`
    );
  }
  return data;
}

async function signIn(base, anonKey, email, password) {
  const data = await apiPost(
    base,
    "/token?grant_type=password",
    anonKey,
    { email, password }
  );
  return stampExpiry(data);
}

async function signUp(base, anonKey, email, password) {
  // Supabase's signup returns a user record but not necessarily a session
  // (depends on whether email confirmation is required). We just let the
  // caller inspect what comes back and show the right message.
  return await apiPost(base, "/signup", anonKey, { email, password });
}

async function refresh(base, anonKey, refreshToken) {
  const data = await apiPost(
    base,
    "/token?grant_type=refresh_token",
    anonKey,
    { refresh_token: refreshToken }
  );
  return stampExpiry(data);
}

async function signOutRemote(base, anonKey, accessToken) {
  // Best-effort - if this fails (e.g. token already invalid), we still clear
  // local storage in the caller.
  try {
    await fetch(`${authUrl(base)}/logout`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    /* ignore */
  }
}

// ---- chrome.storage.local wrappers ---------------------------------------

async function getSession() {
  const { magpie_session } = await chrome.storage.local.get("magpie_session");
  return magpie_session || null;
}

async function setSession(session) {
  await chrome.storage.local.set({ magpie_session: session });
}

async function clearSession() {
  await chrome.storage.local.remove("magpie_session");
}

// If the session is expired (or within 60s of expiring), transparently swap
// it for a fresh one using the refresh token. Returns null if there's no
// usable session at all, so callers can fall back to the login view.
async function ensureFreshSession(cfg) {
  const session = await getSession();
  if (!session) return null;

  const now = Math.floor(Date.now() / 1000);
  if ((session.expires_at || 0) > now + 60) return session;

  try {
    const fresh = await refresh(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY,
      session.refresh_token
    );
    await setSession(fresh);
    return fresh;
  } catch {
    await clearSession();
    return null;
  }
}

// Expose for popup.js
window.MagpieAuth = {
  signIn,
  signUp,
  signOutRemote,
  getSession,
  setSession,
  clearSession,
  ensureFreshSession,
};
