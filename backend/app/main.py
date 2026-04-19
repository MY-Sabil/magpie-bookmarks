"""Magpie FastAPI backend.

Endpoints:
  POST   /bookmarks         - save + summarize + embed a URL
  GET    /bookmarks         - list all bookmarks for a user
  DELETE /bookmarks/{id}    - delete a bookmark (cascades to its embedding)
  GET    /search            - semantic search via pgvector
  POST   /digest            - email a weekly digest via Resend

Magpie is BYOK (bring-your-own-key). Every AI-powered endpoint looks up the
caller's Gemini API key + chat model preference from `user_settings` before
making any Gemini call. If the user hasn't set one, the endpoint fails fast
with a 400 and a message telling them to add a key in /settings.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

import resend
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, HttpUrl

from . import ai, config
from .clients import configure_resend, supabase_client
from .scraper import fetch_page


app = FastAPI(title="Magpie API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=r"chrome-extension://.*",  # allow the MV3 popup to call us
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

configure_resend()


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class CreateBookmark(BaseModel):
    url: HttpUrl
    user_id: UUID
    collection: str | None = None


class Bookmark(BaseModel):
    id: UUID
    user_id: UUID
    url: str
    title: str | None = None
    summary: str | None = None
    tags: list[str] = []
    collection: str | None = None
    created_at: datetime


# ---------------------------------------------------------------------------
# User-settings lookup (BYOK)
# ---------------------------------------------------------------------------

# The shape of the error we return when a user hasn't added a key yet. The
# frontend keys off `detail.code == "no_key"` to show the "Add your key →"
# banner instead of a generic error toast.
_NO_KEY_DETAIL = {
    "code": "no_key",
    "message": "Add your Gemini API key in Settings before using Magpie.",
}


def _get_user_settings(user_id: UUID) -> dict:
    """Fetch the caller's Gemini key + chat model, or 400 if not set."""
    res = (
        supabase_client()
        .table("user_settings")
        .select("gemini_api_key, chat_model")
        .eq("user_id", str(user_id))
        .limit(1)
        .execute()
    )
    row = (res.data or [{}])[0]
    key = (row.get("gemini_api_key") or "").strip()
    if not key:
        raise HTTPException(status_code=400, detail=_NO_KEY_DETAIL)
    return {
        "api_key": key,
        "model":   row.get("chat_model") or config.DEFAULT_CHAT_MODEL,
    }


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

@app.get("/")
def root():
    return {"ok": True, "service": "magpie"}


# ---------------------------------------------------------------------------
# POST /bookmarks
# ---------------------------------------------------------------------------

@app.post("/bookmarks", response_model=Bookmark)
async def create_bookmark(payload: CreateBookmark):
    # Look up the user's BYOK settings first. If they haven't added a key
    # yet we short-circuit before spending time scraping.
    settings = _get_user_settings(payload.user_id)

    url = str(payload.url)

    # 1) Scrape
    try:
        title, body = await fetch_page(url)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to fetch URL: {e}")

    # 2) Summarize + tag with the user's own key + chosen model
    try:
        summary, tags = ai.summarize_and_tag(
            title, body,
            api_key=settings["api_key"],
            model=settings["model"],
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Gemini summarization failed: {e}")

    # 3) Embed the summary (not the full body) - cheaper, and search queries
    #    are typically "summary-shaped" sentences rather than full articles.
    try:
        vector = ai.embed(summary or title, api_key=settings["api_key"])
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Gemini embedding failed: {e}")

    sb = supabase_client()

    # 4) Insert bookmark
    inserted = (
        sb.table("bookmarks")
        .insert(
            {
                "user_id":    str(payload.user_id),
                "url":        url,
                "title":      title,
                "summary":    summary,
                "tags":       tags,
                "collection": payload.collection,
            }
        )
        .execute()
    )
    if not inserted.data:
        raise HTTPException(status_code=500, detail="Failed to insert bookmark")
    bookmark = inserted.data[0]

    # 5) Insert embedding, linked to the new bookmark.
    sb.table("embeddings").insert(
        {"bookmark_id": bookmark["id"], "embedding": vector}
    ).execute()

    return bookmark


# ---------------------------------------------------------------------------
# GET /bookmarks?user_id=
# ---------------------------------------------------------------------------

@app.get("/bookmarks", response_model=list[Bookmark])
def list_bookmarks(user_id: UUID = Query(...)):
    res = (
        supabase_client()
        .table("bookmarks")
        .select("*")
        .eq("user_id", str(user_id))
        .order("created_at", desc=True)
        .execute()
    )
    return res.data or []


# ---------------------------------------------------------------------------
# DELETE /bookmarks/{id}
# ---------------------------------------------------------------------------

@app.delete("/bookmarks/{bookmark_id}")
def delete_bookmark(bookmark_id: UUID):
    # `on delete cascade` on the embeddings FK removes the matching row automatically.
    supabase_client().table("bookmarks").delete().eq("id", str(bookmark_id)).execute()
    return {"ok": True}


# ---------------------------------------------------------------------------
# GET /search?user_id=&q=
# ---------------------------------------------------------------------------

@app.get("/search")
def search(
    user_id: UUID = Query(...),
    q: str         = Query(..., min_length=1),
):
    settings = _get_user_settings(user_id)

    # Embed the query with the same model we used for the stored embeddings -
    # mixing models will silently produce bad search results.
    vector = ai.embed(q, api_key=settings["api_key"])

    # Call the `match_bookmarks` Postgres function defined in sql/schema.sql.
    # It computes cosine distance (`<=>`) against the user's embeddings,
    # returns the top N rows joined with their bookmark metadata, and exposes
    # `similarity = 1 - distance` so higher means more relevant.
    res = supabase_client().rpc(
        "match_bookmarks",
        {
            "query_embedding": vector,
            "match_user_id":   str(user_id),
            "match_count":     5,
        },
    ).execute()

    return res.data or []


# ---------------------------------------------------------------------------
# POST /digest?user_id=
# ---------------------------------------------------------------------------

@app.post("/digest")
def send_digest(user_id: UUID = Query(...)):
    settings = _get_user_settings(user_id)

    sb = supabase_client()

    # Bookmarks from the last 7 days
    since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    res = (
        sb.table("bookmarks")
        .select("title, summary, url, created_at")
        .eq("user_id", str(user_id))
        .gte("created_at", since)
        .order("created_at", desc=True)
        .execute()
    )
    items = res.data or []

    if not items:
        return {"ok": False, "reason": "No bookmarks saved in the last 7 days."}

    # Look up the user's email via the Supabase auth admin API.
    try:
        user_resp = sb.auth.admin.get_user_by_id(str(user_id))
        email = user_resp.user.email if user_resp and user_resp.user else None
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Could not look up user email: {e}")

    if not email:
        raise HTTPException(status_code=404, detail="User has no email on file")

    # Ask the user's chosen Gemini model to weave the items into a digest.
    digest_html = ai.write_digest(
        items,
        api_key=settings["api_key"],
        model=settings["model"],
    )

    # Simple wrapper with a list of links at the bottom.
    links_html = "".join(
        f'<li><a href="{it["url"]}">{(it.get("title") or it["url"])}</a></li>'
        for it in items
    )
    html = f"""
      <div style="font-family: -apple-system, Segoe UI, Roboto, sans-serif;
                  max-width: 620px; margin: 0 auto; color: #1a1917;
                  background: #fdfbf7; padding: 24px; border-radius: 16px;">
        <h2 style="margin:0 0 4px 0;">Magpie · your shiny things this week</h2>
        <p style="margin:0 0 20px 0; color:#8b8680; font-size: 14px;">
          A weekly digest of the internet you collected.
        </p>
        {digest_html}
        <h3>Everything you saved</h3>
        <ul>{links_html}</ul>
      </div>
    """

    try:
        resend.Emails.send(
            {
                "from":    config.RESEND_FROM,
                "to":      [email],
                "subject": "Your Magpie weekly digest",
                "html":    html,
            }
        )
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Resend failed: {e}")

    return {"ok": True, "sent_to": email, "count": len(items)}
