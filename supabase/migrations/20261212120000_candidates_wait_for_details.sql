-- Only videos whose details are known can enter a digest. Before this, a video found by a topic
-- search could slip past the Shorts filter in the minutes before its details were fetched.
create or replace function public.digest_candidates(p_user uuid, p_since timestamptz)
returns table (
  id uuid, source_id uuid, published_at timestamptz, duration_seconds int,
  is_short boolean, rss_short boolean, is_live boolean, embeddable boolean, reason text
)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.discovery, p.trending, p.region from public.profiles p where p.user_id = p_user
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
      where f.user_id = p_user and me.discovery <> 'off'
        and i.published_at >= now() - interval '7 days'
        and not exists (select 1 from public.follows f2 where f2.user_id = p_user and f2.source_id = ss.similar_source_id)
    union all
    select i.*, 'topic:' || ut.topic_id
      from public.user_topics ut
      join public.discovery_items d on d.kind = 'topic' and d.key = ut.topic_id
      join public.items i on i.id = d.item_id
      cross join me
      where ut.user_id = p_user and me.discovery <> 'off' and d.fetched_at >= now() - interval '3 days'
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
         pool.is_short, pool.rss_short, pool.is_live, pool.embeddable, pool.reason
  from pool
  where (
      -- A video waits until its details (length, Short or not, live or not) are known,
      -- so the Shorts filter and the live filter always have something to work with.
      -- If details stay unavailable for two hours, videos from followed channels go out anyway.
      pool.enriched_at is not null
      or (pool.reason = 'following' and pool.first_seen_at < now() - interval '2 hours')
    )
    and not exists (
    select 1 from public.feed_items fi
    join public.feeds fe on fe.id = fi.feed_id
    where fe.user_id = p_user and fi.item_id = pool.id
  )
  order by pool.published_at desc
  limit 800;
$$;
