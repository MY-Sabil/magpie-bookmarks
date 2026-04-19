"""Very small fetch + parse helper. Intentionally minimal - no readability,
no JS rendering. Good enough for most article pages and blog posts."""
from __future__ import annotations

import httpx
from bs4 import BeautifulSoup

# Pretend to be a real browser so fewer sites block us.
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0 Safari/537.36"
)

# Cap body text to keep the OpenAI prompt cheap and well within the context window.
MAX_BODY_CHARS = 8000


async def fetch_page(url: str) -> tuple[str, str]:
    """Return (title, body_text) for the given URL.

    Body text is the visible page text with scripts/styles stripped out and
    truncated to MAX_BODY_CHARS. Falls back gracefully if anything is missing.
    """
    async with httpx.AsyncClient(
        follow_redirects=True,
        timeout=20.0,
        headers={"User-Agent": UA},
    ) as client:
        resp = await client.get(url)
        resp.raise_for_status()
        html = resp.text

    soup = BeautifulSoup(html, "html.parser")

    # Remove non-content elements before extracting text.
    for tag in soup(["script", "style", "noscript", "header", "footer", "nav", "svg"]):
        tag.decompose()

    title = (soup.title.string.strip() if soup.title and soup.title.string else url)

    # Prefer <article>/<main> content if present, otherwise fall back to <body>.
    main = soup.find("article") or soup.find("main") or soup.body or soup
    body_text = " ".join(main.get_text(separator=" ").split())

    return title, body_text[:MAX_BODY_CHARS]
