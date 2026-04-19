"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowser } from "@/lib/supabase-browser";
import { CHAT_MODELS, DEFAULT_CHAT_MODEL, type ChatModel } from "@/lib/models";

export default function SettingsPage() {
  const supabase = createSupabaseBrowser();

  const [userId, setUserId] = useState<string | null>(null);

  // The raw key is only shown on first entry. Once saved, we display a masked
  // preview ("AIza...XxYz") so people can confirm which key is stored without
  // exposing the whole thing when someone's watching over their shoulder.
  const [storedPreview, setStoredPreview] = useState<string | null>(null);
  const [keyInput, setKeyInput]           = useState("");
  const [model, setModel]                 = useState<ChatModel>(DEFAULT_CHAT_MODEL);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving]   = useState(false);
  const [msg, setMsg]         = useState<string | null>(null);
  const [err, setErr]         = useState<string | null>(null);

  // Load current settings via the anon client. RLS guarantees we only see
  // our own row, so no user_id filter is needed (but we add it for clarity).
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);

      const { data } = await supabase
        .from("user_settings")
        .select("gemini_api_key, chat_model")
        .eq("user_id", user.id)
        .maybeSingle();

      if (data) {
        if (data.gemini_api_key) setStoredPreview(maskKey(data.gemini_api_key));
        if (data.chat_model)     setModel(data.chat_model as ChatModel);
      }
      setLoading(false);
    })();
  }, [supabase]);

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    setMsg(null);
    setErr(null);
    setSaving(true);

    const payload: Record<string, unknown> = {
      user_id: userId,
      chat_model: model,
      updated_at: new Date().toISOString(),
    };
    // Only overwrite the key if the user typed a new one. This lets users
    // change only their model without re-entering the key.
    if (keyInput.trim()) {
      payload.gemini_api_key = keyInput.trim();
    }

    const { error } = await supabase
      .from("user_settings")
      .upsert(payload, { onConflict: "user_id" });

    setSaving(false);

    if (error) {
      setErr(error.message);
      return;
    }

    if (keyInput.trim()) {
      setStoredPreview(maskKey(keyInput.trim()));
      setKeyInput("");
    }
    setMsg("Saved — Magpie will use this key from now on.");
  }

  async function onClear() {
    if (!userId) return;
    if (!confirm("Remove your saved Gemini key from Magpie?")) return;
    setSaving(true);
    const { error } = await supabase
      .from("user_settings")
      .update({ gemini_api_key: null, updated_at: new Date().toISOString() })
      .eq("user_id", userId);
    setSaving(false);
    if (error) {
      setErr(error.message);
      return;
    }
    setStoredPreview(null);
    setMsg("Key removed.");
  }

  return (
    <div className="mx-auto max-w-lg">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.18em] text-accent">
        settings
      </p>
      <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">
        Your <span className="italic text-accent">keys</span>.
      </h1>
      <p className="mt-3 max-w-md text-sm text-mute">
        Magpie is bring-your-own-key. Paste a Gemini API key below and pick a
        chat model. Your key is stored in your own Supabase row and protected
        by row-level security — only you (and the Magpie backend, via the
        service key) can read it.
      </p>

      <form
        onSubmit={onSave}
        className="mt-8 space-y-5 rounded-3xl border border-line bg-paper p-6 shadow-paper"
      >
        {/* ---- Gemini key ---- */}
        <div>
          <div className="mb-1 flex items-baseline justify-between">
            <label className="text-[11px] font-medium uppercase tracking-wider text-mute">
              Gemini API key
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] text-accent hover:text-accent-dark"
            >
              get a key →
            </a>
          </div>

          {storedPreview && !keyInput && (
            <div className="mb-2 flex items-center justify-between rounded-xl border border-line bg-cream/40 px-3 py-2 text-xs">
              <span className="text-mute">
                Saved: <span className="font-mono text-ink">{storedPreview}</span>
              </span>
              <button
                type="button"
                onClick={onClear}
                className="text-mute hover:text-red-600"
                disabled={saving}
              >
                remove
              </button>
            </div>
          )}

          <input
            type="password"
            autoComplete="off"
            placeholder={storedPreview ? "Paste a new key to replace the saved one" : "AIza..."}
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            className="w-full rounded-xl border border-line bg-cream/40 px-3 py-2.5 text-sm outline-none
                       transition focus:border-accent/50 focus:bg-paper"
          />
        </div>

        {/* ---- Model ---- */}
        <div>
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-mute">
            Chat model
          </label>
          <div className="space-y-2">
            {CHAT_MODELS.map((m) => (
              <label
                key={m.id}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition
                            ${model === m.id
                              ? "border-accent/60 bg-accent-soft/60"
                              : "border-line bg-cream/40 hover:border-line/80"}`}
              >
                <input
                  type="radio"
                  name="model"
                  value={m.id}
                  checked={model === m.id}
                  onChange={() => setModel(m.id)}
                  className="mt-1 accent-accent"
                />
                <span className="flex-1">
                  <span className="block text-sm font-medium text-ink">{m.label}</span>
                  <span className="block text-xs text-mute">{m.blurb}</span>
                  <span className="block font-mono text-[10px] text-mute/80">{m.id}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-mute">
            Embeddings always use <code className="rounded bg-cream/60 px-1 text-[10px]">gemini-embedding-001</code> —
            changing that would break search over your existing bookmarks.
          </p>
        </div>

        {err && <p className="text-sm text-red-600">{err}</p>}
        {msg && <p className="text-sm text-emerald-700 animate-pop-in">{msg}</p>}

        <div className="flex items-center justify-between gap-3 pt-1">
          <Link
            href="/"
            className="text-sm text-mute transition hover:text-ink"
          >
            ← back to stash
          </Link>
          <button
            type="submit"
            disabled={saving || loading}
            className="rounded-xl bg-ink px-5 py-2.5 text-sm font-medium text-cream
                       transition hover:bg-accent active:scale-[0.99]
                       disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving…" : "Save settings"}
          </button>
        </div>
      </form>
    </div>
  );
}

function maskKey(k: string): string {
  if (k.length <= 8) return "••••";
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}
