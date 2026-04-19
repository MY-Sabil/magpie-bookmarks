"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowser } from "@/lib/supabase-browser";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createSupabaseBrowser();

  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode]         = useState<"signin" | "signup">("signin");
  const [error, setError]       = useState<string | null>(null);
  const [info, setInfo]         = useState<string | null>(null);
  const [loading, setLoading]   = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    const { error } =
      mode === "signin"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    if (mode === "signup") {
      setInfo("Almost there — check your email to confirm.");
      setMode("signin");
      return;
    }

    router.replace("/");
    router.refresh();
  }

  return (
    <div className="mx-auto mt-12 max-w-sm">
      <div className="mb-8 text-center">
        <div className="mb-2 inline-flex items-baseline gap-1.5">
          <span className="font-display text-3xl font-semibold tracking-tight text-ink">
            Magpie
          </span>
          <span className="inline-block h-2 w-2 -translate-y-[4px] rounded-full bg-accent" />
        </div>
        <p className="text-sm text-mute">
          {mode === "signin"
            ? "Welcome back. Back to the stash."
            : "Start your pocket museum."}
        </p>
      </div>

      <form
        onSubmit={onSubmit}
        className="space-y-3 rounded-3xl border border-line bg-paper p-6 shadow-paper"
      >
        <div>
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-mute">
            Email
          </label>
          <input
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-line bg-cream/40 px-3 py-2.5 text-sm outline-none
                       transition focus:border-accent/50 focus:bg-paper"
          />
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-mute">
            Password
          </label>
          <input
            type="password"
            required
            minLength={6}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-line bg-cream/40 px-3 py-2.5 text-sm outline-none
                       transition focus:border-accent/50 focus:bg-paper"
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {info  && <p className="text-sm text-emerald-700">{info}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-ink py-2.5 text-sm font-medium text-cream
                     transition hover:bg-accent active:scale-[0.99]
                     disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? "One moment…"
            : mode === "signin"
            ? "Sign in"
            : "Create account"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        className="mt-5 block w-full text-center text-xs text-mute transition hover:text-ink"
      >
        {mode === "signin"
          ? "New here? Make an account →"
          : "← Already have one? Sign in"}
      </button>
    </div>
  );
}
