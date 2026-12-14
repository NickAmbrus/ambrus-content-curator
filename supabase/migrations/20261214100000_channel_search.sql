-- Channels in search, and a channel page inside the app.
-- Search answers now also hold the channels YouTube returned for the words.
-- A channel page costs 3 units of YouTube's daily allowance, so it is stored and reused for a day.

alter table public.search_cache add column channels jsonb not null default '[]'::jsonb;

create table public.channel_cache (
  channel_id text primary key,
  data jsonb not null,                     -- { channel: {...}, videos: [...] }
  fetched_at timestamptz not null default now()
);

alter table public.channel_cache enable row level security;
-- No policies: only the server reads and writes it.
revoke all on public.channel_cache from anon, authenticated;
