"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import BookmarkCard from "@/components/BookmarkCard";
import { createSupabaseBrowser } from "@/lib/supabase-browser";
import { API_URL, type Bookmark } from "@/lib/api";

export default function DashboardPage() {
  const supabase = createSupabaseBrowser();

  const [userId, setUserId]     = useState<string | null>(null);
  const [hasKey, setHasKey]     = useState<boolean | null>(null); // null = unknown yet
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [results, setResults]   = useState<Bookmark[] | null>(null);
  const [loading, setLoading]   = useState(true);

  // Save form
  const [url, setUrl]                 = useState("");
  const [collection, setCollection]   = useState("");
  const [showCollection, setShowColl] = useState(false);
  const [saving, setSaving]           = useState(false);
  const [saveErr, setSaveErr]         = useState<string | null>(null);

  // Search
  const [query, setQuery]       = useState("");
  const [searching, setSearching] = useState(false);

  // Load user + their settings (to know if a key is set).
  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id ?? null;
      setUserId(uid);
      if (!uid) return;
      const { data: row } = await supabase
        .from("user_settings")
        .select("gemini_api_key")
        .eq("user_id", uid)
        .maybeSingle();
      setHasKey(Boolean(row?.gemini_api_key));
    })();
  }, [supabase]);

  const loadAll = useCallback(async (uid: string) => {
    setLoading(true);
    const res = await fetch(
      `${API_URL}/bookmarks?user_id=${encodeURIComponent(uid)}`
    );
    const data = (await res.json()) as Bookmark[];
    setBookmarks(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (userId) loadAll(userId);
  }, [userId, loadAll]);

  // ---- save ----
  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !url.trim()) return;
    setSaveErr(null);
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/bookmarks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: url.trim(),
          user_id: userId,
          collection: collection.trim() || null,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        // Special-case the "no key yet" error so we nudge to /settings.
        if (isNoKeyError(body)) {
          setHasKey(false);
          throw new Error("Add your Gemini key in Settings first.");
        }
        throw new Error(
          typeof body.detail === "string"
            ? body.detail
            : body.detail?.message || `Request failed (${res.status})`
        );
      }
      const newBm = (await res.json()) as Bookmark;
      setBookmarks((prev) => [newBm, ...prev]);
      setUrl("");
      setCollection("");
      setShowColl(false);
    } catch (err: any) {
      setSaveErr(err.message || "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  // ---- search ----
  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    const q = query.trim();
    if (!q) {
      setResults(null);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(
        `${API_URL}/search?user_id=${encodeURIComponent(userId)}&q=${encodeURIComponent(q)}`
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        if (isNoKeyError(body)) setHasKey(false);
        setResults([]);
        return;
      }
      setResults((await res.json()) as Bookmark[]);
    } finally {
      setSearching(false);
    }
  }

  function clearSearch() {
    setQuery("");
    setResults(null);
  }

  function onDeleted(id: string) {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
    setResults((prev) => (prev ? prev.filter((b) => b.id !== id) : prev));
  }

  const showing = results ?? bookmarks;
  const needsKey = hasKey === false;

  return (
    <div className="space-y-12">
      {/* ========== "Add your key" banner ========== */}
      {needsKey && (
        <div className="mx-auto flex max-w-2xl items-center gap-3 rounded-2xl border border-accent/30 bg-accent-soft/60 px-4 py-3 text-sm animate-pop-in">
          <span className="text-lg">🔑</span>
          <div className="flex-1">
            <p className="font-medium text-ink">
              Add your Gemini API key to start collecting.
            </p>
            <p className="text-xs text-mute">
              Magpie is bring-your-own-key — nothing gets saved until you paste one in.
            </p>
          </div>
          <Link
            href="/settings"
            className="shrink-0 rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-cream hover:bg-accent"
          >
            Settings →
          </Link>
        </div>
      )}

      {/* ========== HERO: save a new bookmark ========== */}
      <section className="text-center">
        <p className="mb-2 text-sm font-medium uppercase tracking-[0.18em] text-accent">
          one for the stash
        </p>
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Found something <span className="italic text-accent">shiny?</span>
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-mute">
          Paste a link. Magpie reads it, summarizes it, tags it, and tucks it
          into your stash.
        </p>

        <form
          onSubmit={onSave}
          className="mx-auto mt-7 max-w-2xl rounded-3xl border border-line bg-paper p-2
                     shadow-paper transition focus-within:border-accent/50 focus-within:shadow-pop"
        >
          <div className="flex items-stretch gap-2">
            <input
              type="url"
              required
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://something-worth-keeping.com"
              className="flex-1 rounded-2xl bg-transparent px-4 py-3 text-base outline-none placeholder:text-mute/70"
              disabled={saving}
            />
            <button
              type="submit"
              disabled={saving || !url.trim() || !userId}
              className="shrink-0 rounded-2xl bg-ink px-5 text-sm font-medium text-cream
                         transition hover:bg-accent active:scale-[0.98]
                         disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Reading…" : "Save it"}
            </button>
          </div>

          {/* Optional collection, tucked underneath */}
          <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-2">
            {showCollection ? (
              <input
                type="text"
                value={collection}
                onChange={(e) => setCollection(e.target.value)}
                placeholder="Collection name, e.g. 'reading pile'"
                className="flex-1 bg-transparent py-1 text-xs text-ink outline-none placeholder:text-mute/70"
                disabled={saving}
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowColl(true)}
                className="text-xs text-mute transition hover:text-ink"
              >
                + add to a collection
              </button>
            )}
            {saving && (
              <span className="text-xs italic text-mute">
                summarizing with AI · takes a few seconds
              </span>
            )}
          </div>
        </form>

        {saveErr && (
          <p className="mx-auto mt-3 max-w-md text-sm text-red-600">{saveErr}</p>
        )}
      </section>

      {/* ========== SEARCH (secondary) ========== */}
      {bookmarks.length > 0 && (
        <section>
          <form onSubmit={onSearch} className="mx-auto flex max-w-2xl items-center gap-2">
            <div className="relative flex-1">
              <svg
                width="14" height="14" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask your stash — e.g. &quot;stuff about focus&quot;"
                className="w-full rounded-full border border-line bg-paper py-2.5 pl-10 pr-4
                           text-sm outline-none placeholder:text-mute/80
                           focus:border-accent/50 focus:shadow-paper"
              />
            </div>
            {results !== null && (
              <button
                type="button"
                onClick={clearSearch}
                className="rounded-full border border-line bg-paper px-4 py-2.5 text-xs text-mute hover:text-ink"
              >
                Clear
              </button>
            )}
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="rounded-full bg-accent px-4 py-2.5 text-xs font-medium text-white
                         transition hover:bg-accent-dark disabled:opacity-50"
            >
              {searching ? "…" : "Search"}
            </button>
          </form>
        </section>
      )}

      {/* ========== STASH ========== */}
      <section>
        <div className="mb-5 flex items-baseline justify-between">
          <h2 className="font-display text-xl font-semibold text-ink">
            {results !== null ? "Matches" : "Your stash"}
            <span className="ml-2 text-sm font-normal text-mute">
              {results !== null ? results.length : bookmarks.length}
            </span>
          </h2>
          {results !== null && (
            <p className="text-xs italic text-mute">
              sorted by meaning, not keywords
            </p>
          )}
        </div>

        {loading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-48 animate-pulse rounded-2xl border border-line bg-paper/60"
              />
            ))}
          </div>
        )}

        {!loading && showing.length === 0 && (
          <div className="mx-auto max-w-md rounded-3xl border border-dashed border-line bg-paper/60 p-10 text-center">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-accent/10 text-accent">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </div>
            <p className="font-display text-lg text-ink">
              {results !== null ? "Nothing matches — yet." : "An empty nest."}
            </p>
            <p className="mt-1 text-sm text-mute">
              {results !== null
                ? "Try broader words, or clear the search."
                : "Paste your first link above to get started."}
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {showing.map((b) => (
            <BookmarkCard key={b.id} bookmark={b} onDeleted={onDeleted} />
          ))}
        </div>
      </section>
    </div>
  );
}

// The backend returns { detail: { code: "no_key", message: "..." } } when a
// user hasn't added their Gemini key yet. We match on that exact shape.
function isNoKeyError(body: any): boolean {
  return body?.detail?.code === "no_key";
}
