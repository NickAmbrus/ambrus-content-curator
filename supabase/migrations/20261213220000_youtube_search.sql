-- Search across YouTube. One search costs 100 units of YouTube's daily allowance,
-- so every answer is stored and reused: page two and a repeated search cost nothing.
-- The table holds the search words and the answer, never who searched.

create table public.search_cache (
  query text primary key,                  -- the words, lower case, single spaces
  results jsonb not null,                  -- up to 25 videos, in YouTube's order
  fetched_at timestamptz not null default now()
);

alter table public.search_cache enable row level security;
-- No policies: only the server reads and writes it.
revoke all on public.search_cache from anon, authenticated;
