<div align="center">

# 🪶 Magpie

**Collect the shiny bits of the internet.**

A tiny, AI-powered bookmark manager. Paste a URL — Magpie reads the page, writes a 2–3 sentence summary, picks a few tags, and tucks it into a stash you can later search in plain language.

<sub>Next.js 14 · FastAPI · Supabase · pgvector · Gemini · Resend</sub>

NOTE: This app was fully vibecoded! 🤖

</div>

---

## ✨ What it does

- **Save by URL.** Paste a link; Magpie scrapes it, summarizes it with Gemini, and auto-tags it. The whole thing takes a few seconds.
- **Search by meaning, not keywords.** A plain-language query like *"stuff about focus"* returns the top-5 most semantically similar bookmarks via `pgvector` cosine search — even if none of them contain the word "focus".
- **Weekly digest.** One button emails you a short AI-written essay that connects the dots across everything you saved this week.
- **Chrome extension, with real auth.** Sign in inside the popup, click once on any page → stashed.
- **Bring your own Gemini key.** No shared server-side key — every user pastes their own Gemini API key in `/settings` and picks their preferred chat model (2.5 Flash / Flash Lite / Pro / 2.0 Flash).

## 🎨 Design

The UI is deliberately warm and playful — cream paper background, one coral accent, Fraunces serif for personality, Inter for the rest. Cards are **summary-first**: the AI-written summary is the visual hero; the title and URL are demoted to small metadata. Saving is the primary action on every screen.

```
┌─────────────────────────────────────────────────┐
│  Magpie •                        Digest  |  ⏻  │
├─────────────────────────────────────────────────┤
│                                                 │
│          ONE FOR THE STASH                      │
│       Found something shiny?                    │
│                                                 │
│   ┌───────────────────────────────┐ ┌────────┐  │
│   │ https://...                   │ │ Save it│  │
│   └───────────────────────────────┘ └────────┘  │
│      + add to a collection                      │
│                                                 │
│   🔍 Ask your stash...                          │
│                                                 │
│   Your stash · 23                               │
│   ┌──────────┐ ┌──────────┐ ┌──────────┐        │
│   │ summary  │ │ summary  │ │ summary  │        │
│   │ goes     │ │ goes     │ │ goes     │        │
│   │ here...  │ │ here...  │ │ here...  │        │
│   │ #tag #tag│ │ #tag #tag│ │ #tag #tag│        │
│   └──────────┘ └──────────┘ └──────────┘        │
└─────────────────────────────────────────────────┘
```

## 🏗️ Architecture

```
┌──────────────┐     ┌───────────────┐     ┌────────────────────────┐
│  Next.js 14  │────▶│   FastAPI     │────▶│ Supabase (PG + pgvec)  │
│   Tailwind   │     │    Python     │     │  auth · bookmarks ·    │
│   (Vercel)   │◀────│   (Railway)   │◀────│  embeddings · settings │
└──────────────┘     └───────┬───────┘     └────────────────────────┘
       ▲                     │                       ▲
       │                     ├─ Gemini (user's key, user's model)
       │                     ├─ gemini-embedding-001 @ 1536 dims
       │                     └─ Resend  (weekly email)
       │                                             │
┌──────┴────────┐                                    │
│  Chrome MV3   │──── Supabase Auth (email/pw) ──────┘
│   extension   │
└───────────────┘
```

No Celery. No Redis. No job queues. Every save is a synchronous request: **scrape → summarize → embed → insert**. Most pages take 3–8 seconds end-to-end.

**Bring your own key.** Magpie never ships a shared Gemini key. Each user saves their own key (plus their chosen chat model) to a `user_settings` row; the backend looks it up before every AI call. If no key is set, the API returns a structured `{ code: "no_key" }` error and the UI nudges the user to `/settings`.

## 🧠 How the AI pipeline works

When you paste a URL, the backend runs this pipeline:

1. **Look up the user's key.** Read `user_settings.gemini_api_key` + `chat_model` for the calling user. If no key → fail fast with `400 { code: "no_key" }`.
2. **Scrape.** `httpx` fetches the page with a real-browser User-Agent, `BeautifulSoup` strips out `<script>`, `<style>`, `<nav>`, etc., and extracts the first 8 KB of visible text from `<article>` / `<main>` / `<body>` (in that order).
3. **Summarize + tag.** One call to the user's chosen Gemini model with `response_mime_type="application/json"` and a strict response schema. Returns `{ summary, tags[] }` in one shot — no regex parsing, no retries.
4. **Embed.** The *summary* (not the body) is embedded with `gemini-embedding-001`, truncated to 1536 dims via Matryoshka and L2-normalized. Embedding summaries instead of raw pages makes semantic search retrieve by *meaning* rather than keyword overlap, and keeps each embedding cheap.
5. **Store.** Bookmark row + embedding row go into Supabase in two inserts. `ON DELETE CASCADE` keeps them in sync.

Semantic search runs a single Postgres RPC:

```sql
-- sql/schema.sql
select b.*, 1 - (e.embedding <=> query_embedding) as similarity
from embeddings e
join bookmarks  b on b.id = e.bookmark_id
where b.user_id = match_user_id
order by e.embedding <=> query_embedding
limit match_count;
```

The `<=>` is pgvector's cosine-distance operator; we subtract from 1 so that a bigger number = more similar, which is what the UI displays as a `% match` badge.

## 🛠️ Tech stack

| Layer       | Tech                                                            |
| ----------- | --------------------------------------------------------------- |
| Frontend    | Next.js 14 (App Router), TypeScript, Tailwind CSS, `@supabase/ssr` |
| Backend     | FastAPI, `httpx`, `beautifulsoup4`, `google-genai`, `resend`    |
| Database    | Supabase Postgres + `pgvector`                                  |
| Auth        | Supabase Auth (email + password)                                |
| AI          | `gemini-2.5-flash` · `gemini-embedding-001` (1536 dim)          |
| Email       | Resend                                                          |
| Extension   | Chrome Manifest V3                                              |
| Deploy      | Vercel (frontend) · Railway (backend)                           |

## 📂 Project structure

```
magpie/
├── backend/            FastAPI app
│   ├── app/
│   │   ├── main.py         # 5 endpoints + per-user key lookup
│   │   ├── scraper.py      # httpx + BeautifulSoup
│   │   ├── ai.py           # Gemini: summarize, embed, digest (BYOK)
│   │   ├── clients.py      # Supabase + Resend singletons
│   │   └── config.py       # env + model constants
│   ├── requirements.txt
│   └── Procfile            # Railway entrypoint
│
├── frontend/           Next.js 14 app
│   ├── app/
│   │   ├── page.tsx           # dashboard / save hero
│   │   ├── settings/page.tsx  # BYOK: Gemini key + model picker
│   │   ├── digest/page.tsx
│   │   ├── login/page.tsx
│   │   └── auth/signout/route.ts
│   ├── components/BookmarkCard.tsx
│   ├── lib/{api,supabase-browser,supabase-server,models}.ts
│   ├── middleware.ts       # auth guard → /login
│   └── tailwind.config.ts  # cream/ink/coral palette
│
├── extension/          Chrome MV3 popup
│   ├── manifest.json       # permissions: tabs, activeTab, storage
│   ├── popup.html / popup.js
│   ├── auth.js             # tiny Supabase REST auth client (~120 LoC)
│   └── config.js           # set API_URL + SUPABASE_URL + ANON_KEY
│
├── sql/schema.sql      pgvector + RLS + match_bookmarks RPC + user_settings
└── README.md
```

## 🚀 Quick start

**Prereqs:** Node 18+, Python 3.10+, a Supabase project, a Resend API key. (Each end-user brings their own Gemini key from <https://aistudio.google.com/apikey>.)

### 1. Database

Open the Supabase SQL editor and run [`sql/schema.sql`](./sql/schema.sql). It:

- enables the `pgvector` extension
- creates `bookmarks`, `embeddings`, and `user_settings` tables
- adds an `ivfflat (vector_cosine_ops) lists=100` index
- enables RLS with owner-only policies on every table
- creates the `match_bookmarks` RPC used by semantic search

### 2. Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env                                 # then fill it in
uvicorn app.main:app --reload --port 8000
```

`backend/.env`:

```env
SUPABASE_URL=https://YOUR.supabase.co
SUPABASE_SERVICE_KEY=eyJ...service-role  # bypasses RLS — backend only
RESEND_API_KEY=re_...
RESEND_FROM=Magpie <onboarding@resend.dev>
CORS_ORIGINS=http://localhost:3000

# NOTE: no GEMINI_API_KEY — Magpie is bring-your-own-key.
# Each user adds their own key via /settings in the web app.
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local                     # then fill it in
npm run dev
```

`frontend/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...anon
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Visit <http://localhost:3000>. The middleware bounces you to `/login` — sign up, confirm via email (or disable confirmation in Supabase Auth settings for local dev), and you're in.

**First-time setup:** Magpie will show a banner asking for your Gemini API key. Click **Settings →**, paste your key from <https://aistudio.google.com/apikey>, pick a model, save.

### 4. Chrome extension (optional)

1. In `extension/config.js`, fill in:
   - `API_URL` — your backend URL (e.g. `http://localhost:8000`)
   - `SUPABASE_URL` — the same Supabase project URL the web app uses
   - `SUPABASE_ANON_KEY` — the *anon* key (never the service key)
2. Visit `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, pick the `extension/` folder.
3. Pin the icon. Click it → **sign in** with your Magpie account (the extension supports sign-up too, but you'll still need to set your Gemini key in the web app's `/settings`).
4. Once signed in, every click on the icon → hit **Save it** → ✨ *stashed!*. The session auto-refreshes, so you stay signed in until you explicitly sign out.

## 📡 API reference

| Method | Path              | Query / Body                     | Description                                       |
| -----: | ----------------- | -------------------------------- | ------------------------------------------------- |
| `POST` | `/bookmarks`      | `{ url, user_id, collection? }`  | scrape → summarize → tag → embed → insert         |
| `GET`  | `/bookmarks`      | `?user_id=`                      | all bookmarks, newest first                       |
| `DELETE` | `/bookmarks/{id}` | –                              | deletes bookmark + embedding (cascades)           |
| `GET`  | `/search`         | `?user_id=&q=`                   | top-5 semantic matches via pgvector               |
| `POST` | `/digest`         | `?user_id=`                      | Gemini writes the digest, Resend emails it        |

Interactive docs at `http://localhost:8000/docs` (FastAPI).

## ☁️ Deployment

**Frontend → Vercel**

1. Import the repo, set the **Root Directory** to `frontend`.
2. Add the three `NEXT_PUBLIC_*` env vars; point `NEXT_PUBLIC_API_URL` at your deployed backend URL.

**Backend → Railway**

1. New project → Deploy from GitHub, set **Root Directory** to `backend`. Railway uses the provided `Procfile`:

   ```
   web: uvicorn app.main:app --host 0.0.0.0 --port $PORT
   ```

2. Add the env vars from `backend/.env.example`.
3. Add your Vercel domain to `CORS_ORIGINS` (e.g. `https://magpie.vercel.app`).

## 🧪 Implementation notes

- **Why BYOK?** Gemini usage is cheap but not free, and hosting a shared key invites abuse, rate-limit contention, and billing surprises. Having each user bring their own key means the app costs $0/month to run the AI side and users get full control over model choice + spend.
- **Where are keys stored?** In the `user_settings` table, gated by owner-only RLS. The web app reads and writes it with the anon key (RLS scopes each user to their own row); the backend reads it with the service-role key so it can fetch on behalf of the requester. There's no client-side cache.
- **Why embed the summary, not the body?** Summaries are already noise-filtered and roughly uniform in length, so cosine similarity retrieves by *topic* rather than surface-level keyword overlap. It's also much cheaper.
- **Why 1536-dim embeddings?** `gemini-embedding-001` natively produces 3072 dims but supports Matryoshka truncation. 1536 matches OpenAI's `text-embedding-3-small`, which makes the schema provider-agnostic if you ever swap the model. After truncation, embeddings are L2-normalized (required by Google below 3072 dims). **Only the chat model is user-configurable** — changing the embedding model would invalidate every stored vector.
- **Why `ivfflat` with `lists=100`?** Fine for under ~50K bookmarks. Past that, bump `lists` or switch to HNSW.
- **Why service-role key on the backend?** So RLS doesn't interfere with server-side inserts. The table-level RLS policies still exist for safety: if anything ever reads these tables with the anon key from the browser, it's scoped to its own rows.
- **Why JSON mode for summarization?** Gemini's `response_schema` lets us define `{ summary: string, tags: string[] }` and parse the reply with a plain `json.loads`. No regex. No retries.
- **How does extension auth work without a bundler?** Chrome MV3 forbids loading remote scripts, and bundling supabase-js just for email/password login is overkill. The extension talks directly to Supabase's REST auth endpoints (`/auth/v1/token`, `/auth/v1/signup`, `/auth/v1/logout`) via `fetch` — under ~120 lines in `extension/auth.js`. Sessions live in `chrome.storage.local` and refresh transparently when within 60s of expiry.

## 🗺️ Ideas for later

- [ ] Full-text fallback when semantic search returns low-confidence matches
- [ ] Per-collection pages (`/c/reading-list`)
- [ ] Chat over your stash (RAG with the same embeddings)
- [ ] Readwise-style highlight capture
- [ ] Mobile PWA manifest
- [ ] Encrypt the stored Gemini key at rest (currently RLS-protected but plaintext)
- [ ] Let extension pre-configure a default collection

## 📄 License

MIT. Go collect shiny things.

---

<div align="center">
<sub>Built with Next.js, FastAPI, Supabase, and a healthy obsession with reading on the internet.</sub>
</div>
