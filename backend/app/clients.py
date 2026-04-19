"""Lazy singletons for the third-party clients we use.

Note: there is no `gemini_client()` here anymore. Magpie is BYOK - we spin up
a fresh Gemini client per request using the caller's own key (see ai.py).
"""
from functools import lru_cache

from supabase import create_client, Client
import resend

from . import config


@lru_cache(maxsize=1)
def supabase_client() -> Client:
    # Service-role key bypasses RLS. Never expose this key to the browser.
    return create_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY)


def configure_resend() -> None:
    resend.api_key = config.RESEND_API_KEY
