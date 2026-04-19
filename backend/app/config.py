"""Centralized environment config. Reads from .env at import time."""
import os
from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL         = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "")
RESEND_API_KEY       = os.getenv("RESEND_API_KEY", "")
RESEND_FROM          = os.getenv("RESEND_FROM", "Magpie <onboarding@resend.dev>")

CORS_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]

# Magpie is BYOK - users bring their own Gemini API key. There is no shared
# server-side key. Each request looks up the caller's key from user_settings.

# Embedding model stays fixed so the Supabase `vector(1536)` column keeps
# working. Changing this means re-embedding every existing bookmark.
EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIMS  = 1536

# Fallback if a user row has no chat_model set (shouldn't happen - column has
# a NOT NULL DEFAULT - but safe to have).
DEFAULT_CHAT_MODEL = "gemini-2.5-flash"

# Chat models users can pick in the settings UI. The frontend validates
# against this list, and the backend trusts whatever the user row says
# (Gemini itself will reject unknown model names).
SUPPORTED_CHAT_MODELS = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.5-pro",
    "gemini-2.0-flash",
]
