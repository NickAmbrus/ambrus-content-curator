-- Feedback round three: wider digests.
--
-- A digest used to hold only what was new since the previous digest. It now
-- starts with those and then fills up with earlier videos from followed
-- channels that the reader has not opened. To have more to fill from, each
-- followed channel's uploads of the last 90 days are fetched once.

alter table public.profiles add column fill_earlier boolean not null default true;
grant update (fill_earlier) on public.profiles to authenticated;

alter table public.sources add column backfilled_at timestamptz;

-- Followed channels whose older uploads have not been fetched yet.
create function public.sources_to_backfill(p_limit int) returns setof public.sources
language sql security definer set search_path = '' as $$
  select s.* from public.sources s
  where s.backfilled_at is null
    and s.uploads_playlist_id is not null
    and exists (select 1 from public.follows f where f.source_id = s.id)
  order by s.created_at
  limit p_limit;
$$;
revoke execute on function public.sources_to_backfill(int) from public, anon, authenticated;
grant execute on function public.sources_to_backfill(int) to service_role;

-- Candidates now say how the reader has met a video before:
--   new      published since the previous digest, never in a digest
--   earlier  older, never in a digest
--   shown    was in a digest and was not opened
-- Opened videos never come back. Suggestions are offered once, as before.
drop function public.digest_candidates(uuid, timestamptz);
create function public.digest_candidates(p_user uuid, p_since timestamptz)
returns table (
  id uuid, source_id uuid, published_at timestamptz, duration_seconds int,
  is_short boolean, rss_short boolean, is_live boolean, embeddable boolean, category_id int, title text, reason text, seen text
)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.suggest_per_page, p.trending, p.region, p.fill_earlier from public.profiles p where p.user_id = p_user
  ),
  cfg as (
    select coalesce((select (c.value #>> '{}')::boolean from public.app_config c where c.key = 'trending_enabled'), false) as trending_on
  ),
  mine as (
    select fi.item_id, bool_or(fi.opened_at is not null) as opened
      from public.feed_items fi
      join public.feeds fe on fe.id = fi.feed_id
      where fe.user_id = p_user
      group by fi.item_id
  ),
  pool as (
    select i.*, 'following'::text as reason
      from public.follows f
      join public.items i on i.source_id = f.source_id
      where f.user_id = p_user and i.published_at >= now() - interval '90 days'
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
  ),
  marked as (
    select pool.*,
      case
        when mine.item_id is not null then 'shown'
        when pool.reason = 'following' and pool.published_at < p_since then 'earlier'
        else 'new'
      end as seen,
      coalesce(mine.opened, false) as opened
    from pool
    left join mine on mine.item_id = pool.id
  )
  select m.id, m.source_id, m.published_at, m.duration_seconds,
         m.is_short, m.rss_short, m.is_live, m.embeddable, m.category_id, m.title, m.reason, m.seen
  from marked m
  cross join me
  where not m.opened
    and (
      m.seen = 'new'
      or (m.reason = 'following' and me.fill_earlier)
    )
    and (
      m.enriched_at is not null
      or (m.reason = 'following' and m.seen = 'new' and m.first_seen_at < now() - interval '2 hours')
    );
$$;
revoke execute on function public.digest_candidates(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.digest_candidates(uuid, timestamptz) to service_role;

-- Videos stay as long as they are younger than 90 days, and at least 30 days after they were first seen.
create or replace function public.run_retention() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.items where first_seen_at < now() - interval '30 days' and published_at < now() - interval '90 days';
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
