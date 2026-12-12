-- Ambrus Content Curator: data model.
-- Every table has row level security switched on. Tables with no policy are
-- reachable only by the server (secret key) and by scheduled jobs.

create extension if not exists citext with schema extensions;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- ---------------------------------------------------------------------------
-- Instance settings and sign-up list (server only)
-- ---------------------------------------------------------------------------

create table public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_config (key, value) values
  ('signup_mode', '"open"'),            -- "open" or "invite" (only approved emails can create an account)
  ('email_digests_enabled', 'true'),
  ('trending_enabled', 'false'),
  ('google_import_enabled', 'false'),
  ('search_daily_cap', '80'),           -- YouTube allows 100 searches a day per API project
  ('general_daily_cap', '8000'),        -- lowered to 1500 by a later migration
  ('email_daily_cap', '70')             -- Resend free plan: 100 a day, the rest is kept for login codes
on conflict (key) do nothing;

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null unique,
  source text not null default 'landing',
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'UTC',
  page_size int not null default 6 check (page_size between 3 and 12),
  max_items int not null default 18 check (max_items between 3 and 60),
  daily_minutes int check (daily_minutes between 5 and 600), -- null means no limit
  hide_shorts boolean not null default true,
  discovery text not null default 'off' check (discovery in ('off', 'low', 'medium')),
  trending boolean not null default false,
  region text not null default 'US' check (region ~ '^[A-Z]{2}$'),
  reddit_links boolean not null default false,
  subreddits text[] not null default '{}',
  email_digest boolean not null default true,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Sources and items (shared between users, written by jobs only)
-- ---------------------------------------------------------------------------

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'youtube_channel' check (kind in ('youtube_channel')),
  external_id text not null,              -- YouTube channel id (UC...)
  title text not null,
  handle text,
  thumbnail_url text,
  uploads_playlist_id text,
  last_fetched_at timestamptz,
  next_fetch_at timestamptz not null default now(),
  fail_count int not null default 0,
  last_status int,
  similar_checked_at timestamptz,
  refreshed_at timestamptz not null default now(), -- age of the YouTube API metadata
  created_at timestamptz not null default now(),
  unique (kind, external_id)
);
create index sources_next_fetch_idx on public.sources (next_fetch_at);

create table public.follows (
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id uuid not null references public.sources (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, source_id)
);
create index follows_source_idx on public.follows (source_id);

create table public.source_similar (
  source_id uuid not null references public.sources (id) on delete cascade,
  similar_source_id uuid not null references public.sources (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (source_id, similar_source_id)
);
create index source_similar_target_idx on public.source_similar (similar_source_id);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.sources (id) on delete cascade,
  kind text not null default 'youtube_video' check (kind in ('youtube_video')),
  external_id text not null unique,       -- YouTube video id
  title text not null,
  thumbnail_url text,
  published_at timestamptz not null,
  first_seen_at timestamptz not null default now(),
  rss_short boolean not null default false, -- the channel feed linked it as /shorts/
  duration_seconds int,
  is_short boolean,                       -- final verdict, set by enrichment
  is_live boolean not null default false, -- live now or scheduled
  embeddable boolean,
  enriched_at timestamptz,
  enrich_attempts int not null default 0
);
create index items_source_published_idx on public.items (source_id, published_at desc);
create index items_unenriched_idx on public.items (first_seen_at) where enriched_at is null;

-- ---------------------------------------------------------------------------
-- Discovery (shared, written by jobs only)
-- ---------------------------------------------------------------------------

create table public.topics (
  id text primary key,
  label text not null,
  query text not null,
  sort int not null default 0,
  active boolean not null default true
);

create table public.user_topics (
  user_id uuid not null references auth.users (id) on delete cascade,
  topic_id text not null references public.topics (id) on delete cascade,
  primary key (user_id, topic_id)
);

create table public.discovery_items (
  kind text not null check (kind in ('topic', 'trending')),
  key text not null,                      -- topic id or region code
  item_id uuid not null references public.items (id) on delete cascade,
  rank int not null,
  fetched_at timestamptz not null default now(),
  primary key (kind, key, item_id)
);

create table public.discovery_runs (
  kind text not null,
  key text not null,
  fetched_at timestamptz not null default now(),
  primary key (kind, key)
);

-- ---------------------------------------------------------------------------
-- Schedules, digests, usage, delivery
-- ---------------------------------------------------------------------------

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  local_time time not null,
  weekdays smallint[] not null default '{1,2,3,4,5,6,7}', -- ISO: 1 Monday .. 7 Sunday
  enabled boolean not null default true,
  next_due_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, local_time)
);
create index schedules_due_idx on public.schedules (next_due_at) where enabled;

create table public.feeds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  schedule_id uuid references public.schedules (id) on delete set null,
  local_date date not null,
  slot_time time not null,
  page_size int not null,
  item_count int not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, local_date, slot_time)
);
create index feeds_user_created_idx on public.feeds (user_id, created_at desc);

create table public.feed_items (
  feed_id uuid not null references public.feeds (id) on delete cascade,
  position int not null,
  item_id uuid not null references public.items (id) on delete cascade,
  reason text not null default 'following', -- following | similar | topic:<id> | trending
  opened_at timestamptz,
  primary key (feed_id, position),
  unique (feed_id, item_id)
);
create index feed_items_item_idx on public.feed_items (item_id);

create table public.usage_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  local_date date not null,
  seconds int not null default 0,
  last_flush_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  schedule_id uuid references public.schedules (id) on delete set null,
  local_date date not null,
  slot_time time not null,
  feed_id uuid references public.feeds (id) on delete set null,
  status text not null default 'claimed' check (status in ('claimed', 'sent', 'empty', 'skipped', 'failed')),
  push_sent int not null default 0,
  email_status text,
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, local_date, slot_time)
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  fail_count int not null default 0,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- Operations (server only)
-- ---------------------------------------------------------------------------

create table public.quota_ledger (
  bucket text not null,                   -- search | general | email
  day date not null,                      -- Pacific time day, which is when YouTube resets
  used int not null default 0,
  primary key (bucket, day)
);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);

create table public.job_runs (
  id bigint generated always as identity primary key,
  job text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  ok boolean,
  detail jsonb
);
create index job_runs_job_idx on public.job_runs (job, started_at desc);

-- ---------------------------------------------------------------------------
-- Limits enforced in the database
-- ---------------------------------------------------------------------------

create function public.enforce_user_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_table_name = 'schedules' then
    select count(*) into n from public.schedules where user_id = new.user_id;
    if n >= 3 then raise exception 'You can have up to 3 digest times.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'follows' then
    select count(*) into n from public.follows where user_id = new.user_id;
    if n >= 150 then raise exception 'You can follow up to 150 channels.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'user_topics' then
    select count(*) into n from public.user_topics where user_id = new.user_id;
    if n >= 6 then raise exception 'You can pick up to 6 topics.' using errcode = 'P0001'; end if;
  elsif tg_table_name = 'push_subscriptions' then
    select count(*) into n from public.push_subscriptions where user_id = new.user_id;
    if n >= 8 then raise exception 'Too many devices.' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;

create trigger schedules_limit before insert on public.schedules for each row execute function public.enforce_user_limits();
create trigger follows_limit before insert on public.follows for each row execute function public.enforce_user_limits();
create trigger user_topics_limit before insert on public.user_topics for each row execute function public.enforce_user_limits();
create trigger push_subscriptions_limit before insert on public.push_subscriptions for each row execute function public.enforce_user_limits();

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

-- Atomically reserve n units of a daily budget. Returns false when the cap would be exceeded.
create function public.reserve_quota(p_bucket text, p_n int, p_cap int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'America/Los_Angeles')::date;
begin
  insert into public.quota_ledger (bucket, day, used) values (p_bucket, d, 0) on conflict do nothing;
  update public.quota_ledger set used = used + p_n
    where bucket = p_bucket and day = d and used + p_n <= p_cap;
  return found;
end $$;

-- Fixed-window rate limit. Returns true when the call is allowed.
create function public.hit_rate_limit(p_key text, p_window_seconds int, p_max int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
declare c int;
begin
  insert into public.rate_limits (key, window_start, count) values (p_key, w, 1)
    on conflict (key, window_start) do update set count = public.rate_limits.count + 1
    returning count into c;
  return c <= p_max;
end $$;

-- Add foreground seconds for the signed-in user. The server decides how much to
-- believe: at most 75 seconds per call, and never more than the time that has
-- passed since the previous call. Returns today's total.
create function public.add_usage(p_seconds int) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
declare tz text;
declare d date;
declare prev timestamptz;
declare allowed int;
declare total int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select timezone into tz from public.profiles where user_id = uid;
  d := (now() at time zone coalesce(tz, 'UTC'))::date;
  select last_flush_at into prev from public.usage_days where user_id = uid and local_date = d;
  allowed := greatest(0, least(coalesce(p_seconds, 0), 75));
  if prev is not null then
    allowed := least(allowed, ceil(extract(epoch from (now() - prev)))::int + 2);
  end if;
  insert into public.usage_days (user_id, local_date, seconds, last_flush_at)
    values (uid, d, allowed, now())
    on conflict (user_id, local_date) do update
      set seconds = public.usage_days.seconds + excluded.seconds, last_flush_at = now()
    returning seconds into total;
  return total;
end $$;

-- Sources that are due for a feed check: followed by someone, or featured by a followed channel.
create function public.sources_due(p_limit int) returns setof public.sources
language sql security definer set search_path = '' as $$
  select s.* from public.sources s
  where s.next_fetch_at <= now()
    and (
      exists (select 1 from public.follows f where f.source_id = s.id)
      or exists (
        select 1 from public.source_similar ss
        join public.follows f on f.source_id = ss.source_id
        join public.profiles p on p.user_id = f.user_id and p.discovery <> 'off'
        where ss.similar_source_id = s.id
      )
    )
  order by s.next_fetch_at
  limit p_limit;
$$;

-- Auth hook: runs before an account is created.
create function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare mode text;
declare em text := lower(event -> 'user' ->> 'email');
begin
  select value #>> '{}' into mode from public.app_config where key = 'signup_mode';
  if mode = 'invite' and not exists (select 1 from public.leads where email = em and approved) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'Sign-ups are by invitation at the moment.'));
  end if;
  return '{}'::jsonb;
end $$;

-- Daily clean-up. YouTube API data may be kept for 30 days at most.
create function public.run_retention() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.items where first_seen_at < now() - interval '30 days';
  delete from public.feeds where created_at < now() - interval '30 days';
  delete from public.deliveries where created_at < now() - interval '30 days';
  delete from public.usage_days where local_date < (now() - interval '90 days')::date;
  delete from public.job_runs where started_at < now() - interval '14 days';
  delete from public.rate_limits where window_start < now() - interval '2 days';
  delete from public.quota_ledger where day < (now() - interval '60 days')::date;
  delete from public.discovery_items where fetched_at < now() - interval '14 days';
  delete from public.push_subscriptions where fail_count >= 5;
  delete from public.sources s
    where s.created_at < now() - interval '2 days'
      and not exists (select 1 from public.follows f where f.source_id = s.id)
      and not exists (select 1 from public.source_similar ss where ss.similar_source_id = s.id)
      and not exists (select 1 from public.items i where i.source_id = s.id);
end $$;

revoke execute on function public.reserve_quota(text, int, int) from public, anon, authenticated;
revoke execute on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
revoke execute on function public.sources_due(int) from public, anon, authenticated;
revoke execute on function public.run_retention() from public, anon, authenticated;
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.enforce_user_limits() from public, anon, authenticated;
revoke execute on function public.add_usage(int) from public, anon;
grant execute on function public.add_usage(int) to authenticated;
grant execute on function public.reserve_quota(text, int, int) to service_role;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;
grant execute on function public.sources_due(int) to service_role;
grant execute on function public.run_retention() to service_role;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant select on public.app_config, public.leads to supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.app_config enable row level security;
alter table public.leads enable row level security;
alter table public.profiles enable row level security;
alter table public.sources enable row level security;
alter table public.follows enable row level security;
alter table public.source_similar enable row level security;
alter table public.items enable row level security;
alter table public.topics enable row level security;
alter table public.user_topics enable row level security;
alter table public.discovery_items enable row level security;
alter table public.discovery_runs enable row level security;
alter table public.schedules enable row level security;
alter table public.feeds enable row level security;
alter table public.feed_items enable row level security;
alter table public.usage_days enable row level security;
alter table public.deliveries enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.quota_ledger enable row level security;
alter table public.rate_limits enable row level security;
alter table public.job_runs enable row level security;

-- Own profile: read and change.
create policy profiles_select on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Shared catalogue: any signed-in person may read. Nobody writes through the API.
create policy sources_select on public.sources for select to authenticated using (true);
create policy items_select on public.items for select to authenticated using (true);
create policy topics_select on public.topics for select to authenticated using (active);

-- Own follows and topics: read, add, remove.
create policy follows_select on public.follows for select to authenticated using (user_id = (select auth.uid()));
create policy follows_insert on public.follows for insert to authenticated with check (user_id = (select auth.uid()));
create policy follows_delete on public.follows for delete to authenticated using (user_id = (select auth.uid()));
create policy user_topics_select on public.user_topics for select to authenticated using (user_id = (select auth.uid()));
create policy user_topics_insert on public.user_topics for insert to authenticated with check (user_id = (select auth.uid()));
create policy user_topics_delete on public.user_topics for delete to authenticated using (user_id = (select auth.uid()));

-- Own digest times: full control (the database caps them at 3).
create policy schedules_select on public.schedules for select to authenticated using (user_id = (select auth.uid()));
create policy schedules_insert on public.schedules for insert to authenticated with check (user_id = (select auth.uid()));
create policy schedules_update on public.schedules for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy schedules_delete on public.schedules for delete to authenticated using (user_id = (select auth.uid()));

-- Digests, usage and delivery log: read only. Only the server writes them.
create policy feeds_select on public.feeds for select to authenticated using (user_id = (select auth.uid()));
create policy feed_items_select on public.feed_items for select to authenticated
  using (exists (select 1 from public.feeds f where f.id = feed_id and f.user_id = (select auth.uid())));
create policy usage_days_select on public.usage_days for select to authenticated using (user_id = (select auth.uid()));
create policy deliveries_select on public.deliveries for select to authenticated using (user_id = (select auth.uid()));

-- Own devices for notifications.
create policy push_select on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy push_delete on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- Column-level guard: people may change their preferences, never the bookkeeping columns.
revoke update on public.profiles from authenticated;
grant update (timezone, page_size, max_items, daily_minutes, hide_shorts, discovery, trending, region,
  reddit_links, subreddits, email_digest, onboarded_at, updated_at) on public.profiles to authenticated;
revoke insert, update, delete on public.sources, public.items, public.source_similar, public.topics,
  public.discovery_items, public.discovery_runs, public.feeds, public.feed_items, public.usage_days,
  public.deliveries, public.quota_ledger, public.rate_limits, public.job_runs, public.app_config,
  public.leads from anon, authenticated;
revoke all on public.app_config, public.leads, public.quota_ledger, public.rate_limits, public.job_runs,
  public.discovery_runs from anon, authenticated;
