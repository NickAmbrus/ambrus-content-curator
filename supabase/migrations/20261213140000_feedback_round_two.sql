-- Second round of owner feedback (13 Dec 2026).

-- ---------------------------------------------------------------------------
-- What one page of a digest holds: videos from followed channels plus a fixed
-- number of suggestions. Twelve cards per page at most.
-- ---------------------------------------------------------------------------
alter table public.profiles drop constraint profiles_page_size_check;
alter table public.profiles alter column page_size set default 4;
alter table public.profiles add constraint profiles_page_size_check check (page_size between 1 and 12);
alter table public.profiles add column suggest_per_page int not null default 1 check (suggest_per_page between 0 and 8);
alter table public.profiles add column suggest_separate boolean not null default false;

update public.profiles set suggest_per_page = case discovery when 'off' then 0 when 'medium' then 2 else 1 end;
update public.profiles set page_size = 4 where page_size = 6; -- 6 was the old default
update public.profiles set page_size = 12 - suggest_per_page where page_size + suggest_per_page > 12;
alter table public.profiles add constraint profiles_page_total_check check (page_size + suggest_per_page <= 12);

-- No ceiling on a digest unless the person sets one. Empty means no limit.
alter table public.profiles drop constraint profiles_max_items_check;
alter table public.profiles alter column max_items drop not null;
alter table public.profiles alter column max_items drop default;
alter table public.profiles add constraint profiles_max_items_check check (max_items between 1 and 200);
update public.profiles set max_items = null where max_items = 18; -- 18 was the old default

-- Two goals the person writes themself, and the goals they chose to hide.
alter table public.profiles drop constraint profiles_feed_mode_check;
alter table public.profiles add constraint profiles_feed_mode_check
  check (feed_mode in ('all', 'learn', 'entertain', 'company', 'scroll', 'custom1', 'custom2'));
alter table public.profiles add column custom_modes jsonb not null default '{}'::jsonb
  check (jsonb_typeof(custom_modes) = 'object' and pg_column_size(custom_modes) < 4000);
alter table public.profiles add column hidden_modes text[] not null default '{}'
  check (coalesce(array_length(hidden_modes, 1), 0) <= 7);

grant update (suggest_per_page, suggest_separate, custom_modes, hidden_modes) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- A digest stores which page each video is on. Page 0 holds suggestions that
-- the person asked to see in their own list.
-- ---------------------------------------------------------------------------
alter table public.feeds add column page_count int;
alter table public.feeds add column extra_count int not null default 0;
alter table public.feed_items add column page int;

update public.feed_items fi set page = fi.position / f.page_size + 1 from public.feeds f where f.id = fi.feed_id;
update public.feeds set page_count = greatest(1, ceil(item_count::numeric / page_size)::int);
alter table public.feed_items alter column page set not null;
alter table public.feeds alter column page_count set not null;
create index feed_items_page_idx on public.feed_items (feed_id, page, position);

create or replace function public.create_feed(
  p_user uuid, p_schedule uuid, p_local_date date, p_slot_time time, p_page_size int, p_entries jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare fid uuid;
begin
  insert into public.feeds (user_id, schedule_id, local_date, slot_time, page_size, item_count, page_count, extra_count)
    select p_user, p_schedule, p_local_date, p_slot_time, p_page_size,
           count(*) filter (where coalesce((e.val ->> 'page')::int, 1) > 0),
           greatest(1, coalesce(max((e.val ->> 'page')::int), 1)),
           count(*) filter (where (e.val ->> 'page')::int = 0)
      from jsonb_array_elements(p_entries) as e(val)
    on conflict (user_id, local_date, slot_time) do nothing
    returning id into fid;
  if fid is null then return null; end if;
  insert into public.feed_items (feed_id, position, item_id, reason, page)
    select fid, (e.ord - 1)::int, (e.val ->> 'id')::uuid, coalesce(e.val ->> 'reason', 'following'),
           coalesce((e.val ->> 'page')::int, ((e.ord - 1)::int / p_page_size) + 1)
    from jsonb_array_elements(p_entries) with ordinality as e(val, ord);
  return fid;
end $$;

-- ---------------------------------------------------------------------------
-- Video descriptions, shown folded under the video. Kept as long as the video
-- itself (30 days at most).
-- ---------------------------------------------------------------------------
alter table public.items add column description text;

-- ---------------------------------------------------------------------------
-- Candidates: suggestions follow the new per-page number, and the title comes
-- along so a goal the person wrote can look for words in it.
-- ---------------------------------------------------------------------------
drop function public.digest_candidates(uuid, timestamptz);
create function public.digest_candidates(p_user uuid, p_since timestamptz)
returns table (
  id uuid, source_id uuid, published_at timestamptz, duration_seconds int,
  is_short boolean, rss_short boolean, is_live boolean, embeddable boolean, category_id int, title text, reason text
)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.suggest_per_page, p.trending, p.region from public.profiles p where p.user_id = p_user
  ),
  cfg as (
    select coalesce((select (c.value #>> '{}')::boolean from public.app_config c where c.key = 'trending_enabled'), false) as trending_on
  ),
  pool as (
    select i.*, 'following'::text as reason
      from public.follows f
      join public.items i on i.source_id = f.source_id
      where f.user_id = p_user and i.published_at >= p_since
    union all
    select i.*, 'similar'::text
      from public.follows f
      join public.source_similar ss on ss.source_id = f.source_id
      join public.items i on i.source_id = ss.similar_source_id
      cross join me
      where f.user_id = p_user and me.suggest_per_page > 0
        and i.published_at >= now() - interval '7 days'
        and not exists (select 1 from public.follows f2 where f2.user_id = p_user and f2.source_id = ss.similar_source_id)
    union all
    select i.*, 'topic:' || ut.topic_id
      from public.user_topics ut
      join public.discovery_items d on d.kind = 'topic' and d.key = ut.topic_id
      join public.items i on i.id = d.item_id
      cross join me
      where ut.user_id = p_user and me.suggest_per_page > 0 and d.fetched_at >= now() - interval '3 days'
    union all
    select i.*, 'trending'::text
      from public.discovery_items d
      join public.items i on i.id = d.item_id
      cross join me
      cross join cfg
      where d.kind = 'trending' and d.key = me.region and me.trending and cfg.trending_on
        and d.fetched_at >= now() - interval '1 day'
  )
  select pool.id, pool.source_id, pool.published_at, pool.duration_seconds,
         pool.is_short, pool.rss_short, pool.is_live, pool.embeddable, pool.category_id, pool.title, pool.reason
  from pool
  where (
      pool.enriched_at is not null
      or (pool.reason = 'following' and pool.first_seen_at < now() - interval '2 hours')
    )
    and not exists (
    select 1 from public.feed_items fi
    join public.feeds fe on fe.id = fi.feed_id
    where fe.user_id = p_user and fi.item_id = pool.id
  );
$$;
revoke execute on function public.digest_candidates(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.digest_candidates(uuid, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Sittings: one row per stretch of use, so the digest email can report this
-- month's total, the usual starting hour and the usual length of a sitting.
-- A report more than five minutes after the previous one starts a new sitting.
-- ---------------------------------------------------------------------------
create table public.usage_sessions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  started_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  seconds int not null default 0
);
create index usage_sessions_user_idx on public.usage_sessions (user_id, started_at desc);
alter table public.usage_sessions enable row level security;
create policy usage_sessions_own on public.usage_sessions for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.usage_sessions from anon, authenticated;

create or replace function public.add_usage(p_seconds int) returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
declare tz text;
declare d date;
declare prev timestamptz;
declare allowed int;
declare total int;
declare sid bigint;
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

  if allowed > 0 then
    select s.id into sid from public.usage_sessions s
      where s.user_id = uid and s.last_at > now() - interval '5 minutes'
      order by s.last_at desc limit 1;
    if sid is null then
      insert into public.usage_sessions (user_id, started_at, last_at, seconds)
        values (uid, now() - make_interval(secs => allowed), now(), allowed);
    else
      update public.usage_sessions set seconds = seconds + allowed, last_at = now() where id = sid;
    end if;
  end if;
  return total;
end $$;

create or replace function public.run_retention() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.items where first_seen_at < now() - interval '30 days';
  delete from public.feeds where created_at < now() - interval '30 days';
  delete from public.deliveries where created_at < now() - interval '30 days';
  delete from public.usage_days where local_date < (now() - interval '90 days')::date;
  delete from public.usage_sessions where started_at < now() - interval '90 days';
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
