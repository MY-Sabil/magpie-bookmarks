-- Secondbrain database schema
-- Run this in the Supabase SQL editor once, before starting the backend.

-- 1. Enable pgvector (required for semantic search)
create extension if not exists vector;

-- 2. Bookmarks table
-- user_id references Supabase's built-in auth.users table; no custom users table needed.
create table if not exists public.bookmarks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  url        text not null,
  title      text,
  summary    text,
  tags       text[] default '{}',
  collection text,
  created_at timestamptz not null default now()
);

create index if not exists bookmarks_user_id_created_at_idx
  on public.bookmarks (user_id, created_at desc);

-- 3. Embeddings table
-- 1536 dims matches OpenAI's text-embedding-3-small output.
create table if not exists public.embeddings (
  id          uuid primary key default gen_random_uuid(),
  bookmark_id uuid not null references public.bookmarks(id) on delete cascade,
  embedding   vector(1536) not null
);

-- ivfflat index for approximate cosine-similarity search.
-- `lists = 100` is a reasonable default for small-to-medium datasets.
create index if not exists embeddings_embedding_idx
  on public.embeddings
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- 4. Row Level Security
-- The backend uses the service role key (which bypasses RLS), but we still
-- enable RLS so any client using the anon key can only see its own rows.
alter table public.bookmarks  enable row level security;
alter table public.embeddings enable row level security;

drop policy if exists "bookmarks_owner_rw" on public.bookmarks;
create policy "bookmarks_owner_rw"
  on public.bookmarks
  for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "embeddings_owner_rw" on public.embeddings;
create policy "embeddings_owner_rw"
  on public.embeddings
  for all
  using (
    exists (
      select 1 from public.bookmarks b
      where b.id = embeddings.bookmark_id
        and b.user_id = auth.uid()
    )
  );

-- 5. Per-user settings (Bring-Your-Own-Key)
-- Each user supplies their own Gemini API key and picks a chat model.
-- The backend reads this row before every AI call; if it's missing, requests
-- fail fast with a helpful 400 and the UI points the user at /settings.
create table if not exists public.user_settings (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  gemini_api_key text,
  chat_model     text not null default 'gemini-2.5-flash',
  updated_at     timestamptz not null default now()
);

alter table public.user_settings enable row level security;

drop policy if exists "user_settings_owner_rw" on public.user_settings;
create policy "user_settings_owner_rw"
  on public.user_settings
  for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 6. Semantic-search RPC
-- Takes a query embedding and a user_id, returns the top-K most similar
-- bookmarks belonging to that user ordered by cosine distance (smaller = closer).
-- We expose `similarity` as 1 - distance so callers can sort descending.
create or replace function public.match_bookmarks(
  query_embedding vector(1536),
  match_user_id   uuid,
  match_count     int default 5
)
returns table (
  id         uuid,
  url        text,
  title      text,
  summary    text,
  tags       text[],
  collection text,
  created_at timestamptz,
  similarity float
)
language sql stable
as $$
  select
    b.id,
    b.url,
    b.title,
    b.summary,
    b.tags,
    b.collection,
    b.created_at,
    1 - (e.embedding <=> query_embedding) as similarity
  from public.embeddings e
  join public.bookmarks  b on b.id = e.bookmark_id
  where b.user_id = match_user_id
  order by e.embedding <=> query_embedding
  limit match_count;
$$;
