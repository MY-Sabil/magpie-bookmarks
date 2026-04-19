"use client";

import { useState } from "react";
import type { Bookmark } from "@/lib/api";
import { API_URL } from "@/lib/api";

// Rotate through a few soft tints so the tag row feels alive but still calm.
const TAG_TINTS = [
  "bg-[#FCE6DD] text-[#8A3D23]",
  "bg-[#E8EED9] text-[#4C5A2E]",
  "bg-[#E4EAF5] text-[#30466B]",
  "bg-[#F3E4F0] text-[#6B2F60]",
  "bg-[#F7ECCB] text-[#6B5415]",
];

function tintFor(tag: string) {
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  return TAG_TINTS[h % TAG_TINTS.length];
}

function relativeTime(iso: string) {
  const then = new Date(iso).getTime();
  const diff = Date.now() - then;
  const d = Math.floor(diff / 86_400_000);
  if (d < 1) return "today";
  if (d === 1) return "yesterday";
  if (d < 7)  return `${d}d ago`;
  if (d < 30) return `${Math.floor(d / 7)}w ago`;
  return new Date(iso).toLocaleDateString();
}

export default function BookmarkCard({
  bookmark,
  onDeleted,
}: {
  bookmark: Bookmark;
  onDeleted: (id: string) => void;
}) {
  const [deleting, setDeleting] = useState(false);

  async function onDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm("Let this one fly away?")) return;
    setDeleting(true);
    try {
      await fetch(`${API_URL}/bookmarks/${bookmark.id}`, { method: "DELETE" });
      onDeleted(bookmark.id);
    } finally {
      setDeleting(false);
    }
  }

  let host = bookmark.url;
  try {
    host = new URL(bookmark.url).host.replace(/^www\./, "");
  } catch {}

  return (
    <a
      href={bookmark.url}
      target="_blank"
      rel="noreferrer"
      className="group relative flex flex-col rounded-2xl border border-line bg-paper p-5
                 shadow-paper transition-all duration-200 animate-pop-in
                 hover:-translate-y-0.5 hover:rotate-[-0.25deg] hover:border-accent/40 hover:shadow-pop"
    >
      {/* Delete – absolute so it doesn't steal visual weight from the summary */}
      <button
        onClick={onDelete}
        disabled={deleting}
        aria-label="Delete"
        className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center
                   rounded-full text-mute opacity-0 transition-all
                   hover:bg-accent/10 hover:text-accent
                   group-hover:opacity-100"
      >
        {deleting ? (
          <span className="text-xs">…</span>
        ) : (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        )}
      </button>

      {/* Tiny metadata strip - de-emphasized so the summary wins */}
      <div className="mb-3 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-mute">
        <span className="inline-block h-1 w-1 rounded-full bg-accent/60" />
        <span className="truncate">{host}</span>
        <span>·</span>
        <span>{relativeTime(bookmark.created_at)}</span>
        {typeof bookmark.similarity === "number" && (
          <span className="ml-auto rounded-full bg-accent/10 px-1.5 py-0.5 text-[10px] normal-case tracking-normal text-accent-dark">
            {(bookmark.similarity * 100).toFixed(0)}% match
          </span>
        )}
      </div>

      {/* THE STAR: the summary. Serif + generous line height. */}
      {bookmark.summary ? (
        <p className="font-display text-[17px] leading-snug text-ink line-clamp-6">
          {bookmark.summary}
        </p>
      ) : (
        <p className="font-display text-[17px] italic leading-snug text-mute">
          {bookmark.title || bookmark.url}
        </p>
      )}

      {/* Title is secondary - small, muted, italic-ish */}
      {bookmark.summary && bookmark.title && (
        <p className="mt-3 text-xs italic text-mute line-clamp-1">
          from "{bookmark.title}"
        </p>
      )}

      {/* Tags + collection */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {bookmark.collection && (
          <span className="rounded-full border border-accent/30 bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-dark">
            ★ {bookmark.collection}
          </span>
        )}
        {(bookmark.tags || []).map((t) => (
          <span
            key={t}
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${tintFor(t)}`}
          >
            {t}
          </span>
        ))}
      </div>
    </a>
  );
}
