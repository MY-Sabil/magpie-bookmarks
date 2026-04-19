"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase-browser";
import { API_URL } from "@/lib/api";

export default function DigestPage() {
  const supabase = createSupabaseBrowser();
  const [userId, setUserId]   = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [msg, setMsg]         = useState<string | null>(null);
  const [err, setErr]         = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, [supabase]);

  async function send() {
    if (!userId) return;
    setSending(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch(
        `${API_URL}/digest?user_id=${encodeURIComponent(userId)}`,
        { method: "POST" }
      );
      const body = await res.json();
      if (!res.ok) {
        if (body?.detail?.code === "no_key") {
          throw new Error("Add your Gemini key in Settings first.");
        }
        throw new Error(
          typeof body.detail === "string"
            ? body.detail
            : body.detail?.message || "Failed to send digest"
        );
      }
      if (body.ok === false) {
        setMsg(body.reason || "Nothing to digest yet — go collect some shiny things!");
      } else {
        setMsg(`Flown off to ${body.sent_to} · ${body.count} bookmarks.`);
      }
    } catch (e: any) {
      setErr(e.message || "Something went wrong.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md text-center">
      <p className="mb-2 text-sm font-medium uppercase tracking-[0.18em] text-accent">
        weekly digest
      </p>
      <h1 className="font-display text-4xl font-semibold tracking-tight text-ink">
        Connect the <span className="italic text-accent">dots</span>.
      </h1>
      <p className="mx-auto mt-3 max-w-sm text-sm text-mute">
        Magpie reads everything you've stashed in the last 7 days, finds the
        throughlines, and emails you a little essay about the week.
      </p>

      <div className="mt-8 rounded-3xl border border-line bg-paper p-8 shadow-paper">
        <button
          onClick={send}
          disabled={sending || !userId}
          className="w-full rounded-2xl bg-ink py-3.5 text-sm font-medium text-cream
                     transition hover:bg-accent active:scale-[0.99]
                     disabled:cursor-not-allowed disabled:opacity-60"
        >
          {sending ? "Writing your digest…" : "✉  Send this week to my inbox"}
        </button>

        {msg && (
          <p className="mt-4 text-sm text-emerald-700 animate-pop-in">{msg}</p>
        )}
        {err && (
          <p className="mt-4 text-sm text-red-600 animate-pop-in">{err}</p>
        )}
      </div>

      <p className="mt-6 text-xs italic text-mute">
        takes 5–10 seconds · writes only when there's something to say
      </p>
    </div>
  );
}
