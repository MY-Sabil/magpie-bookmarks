"""Thin wrappers around Gemini: summarization, tagging, embeddings, digest.

Every function takes the caller's own Gemini API key. Magpie has no shared
server-side key - each user brings their own from
https://aistudio.google.com/apikey (and picks a chat model) in /settings.
"""
from __future__ import annotations

import json
import math
from typing import Iterable

from google import genai
from google.genai import types

from . import config


def _client(api_key: str) -> genai.Client:
    # A fresh per-call client is cheap; we avoid caching per-key to keep user
    # keys out of long-lived process memory.
    return genai.Client(api_key=api_key)


# ---------------------------------------------------------------------------
# Summarize + tag
# ---------------------------------------------------------------------------

_SUMMARY_SYSTEM = (
    "You are a concise research assistant. Given the title and body of a web "
    "page, reply with a JSON object of the form:\n"
    '{"summary": "<2-3 sentence summary>", "tags": ["tag1", "tag2", "tag3"]}\n'
    "Rules:\n"
    "- summary must be 2-3 sentences, plain prose, no markdown.\n"
    "- tags must be a JSON array of 3-5 short lowercase topical tags "
    "(single words or short hyphenated phrases). No '#' characters."
)

_SUMMARY_SCHEMA = {
    "type": "object",
    "properties": {
        "summary": {"type": "string"},
        "tags": {
            "type": "array",
            "items": {"type": "string"},
        },
    },
    "required": ["summary", "tags"],
}


def summarize_and_tag(
    title: str,
    body: str,
    *,
    api_key: str,
    model: str,
) -> tuple[str, list[str]]:
    """Return (summary, tags) for a page using the caller's own key + model."""
    resp = _client(api_key).models.generate_content(
        model=model,
        contents=f"Title: {title}\n\nBody:\n{body}",
        config=types.GenerateContentConfig(
            system_instruction=_SUMMARY_SYSTEM,
            response_mime_type="application/json",
            response_schema=_SUMMARY_SCHEMA,
            temperature=0.3,
        ),
    )
    raw = resp.text or "{}"

    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        data = {}

    summary = (data.get("summary") or "").strip()
    tags_raw = data.get("tags") or []
    tags = [str(t).strip().lower().lstrip("#") for t in tags_raw if str(t).strip()][:5]

    return summary, tags


# ---------------------------------------------------------------------------
# Embeddings
# ---------------------------------------------------------------------------

def _normalize(vec: list[float]) -> list[float]:
    """L2-normalize a vector to unit length.

    gemini-embedding-001's native 3072-dim output is already unit-normalized,
    but truncating to a smaller dim (we use 1536 to fit the existing column)
    requires re-normalizing so cosine similarity stays well-behaved.
    """
    norm = math.sqrt(sum(v * v for v in vec))
    if norm == 0.0:
        return vec
    return [v / norm for v in vec]


def embed(text: str, *, api_key: str) -> list[float]:
    """Return a 1536-dim embedding using the caller's own key."""
    resp = _client(api_key).models.embed_content(
        model=config.EMBEDDING_MODEL,
        contents=text or " ",
        config=types.EmbedContentConfig(
            output_dimensionality=config.EMBEDDING_DIMS,
        ),
    )
    return _normalize(list(resp.embeddings[0].values))


# ---------------------------------------------------------------------------
# Weekly digest
# ---------------------------------------------------------------------------

_DIGEST_SYSTEM = (
    "You are an insightful editor writing a weekly digest of the bookmarks "
    "a user saved this week. Identify thematic connections between the items, "
    "call out the most interesting ideas, and suggest one or two follow-up "
    "questions worth exploring.\n"
    "Write 150-250 words of clean HTML (use <p>, <h3>, <ul>, <li>). "
    "Do not include <html> or <body> tags. Do not include a greeting. "
    "Do not wrap the output in code fences."
)


def write_digest(
    items: Iterable[dict],
    *,
    api_key: str,
    model: str,
) -> str:
    """Given dicts with 'title' and 'summary', return an HTML digest."""
    lines = [
        f"- {it.get('title', 'Untitled')}: {it.get('summary', '')}"
        for it in items
    ]
    user_msg = "Here are this week's bookmarks:\n\n" + "\n".join(lines)

    resp = _client(api_key).models.generate_content(
        model=model,
        contents=user_msg,
        config=types.GenerateContentConfig(
            system_instruction=_DIGEST_SYSTEM,
            temperature=0.6,
        ),
    )
    return (resp.text or "").strip()
