-- Functions the app server uses to assemble and store one digest.

-- Everything that could go into a person's next digest, minus what they already received.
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
  where not exists (
    select 1 from public.feed_items fi
    join public.feeds fe on fe.id = fi.feed_id
    where fe.user_id = p_user and fi.item_id = pool.id
  )
  order by pool.published_at desc
  limit 800;
$$;

-- Store a digest and its frozen, ordered item list in one step.
-- Returns null when a digest for that slot already exists.
create or replace function public.create_feed(
  p_user uuid, p_schedule uuid, p_local_date date, p_slot_time time, p_page_size int, p_entries jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare fid uuid;
begin
  insert into public.feeds (user_id, schedule_id, local_date, slot_time, page_size, item_count)
    values (p_user, p_schedule, p_local_date, p_slot_time, p_page_size, jsonb_array_length(p_entries))
    on conflict (user_id, local_date, slot_time) do nothing
    returning id into fid;
  if fid is null then return null; end if;
  insert into public.feed_items (feed_id, position, item_id, reason)
    select fid, (e.ord - 1)::int, (e.val ->> 'id')::uuid, coalesce(e.val ->> 'reason', 'following')
    from jsonb_array_elements(p_entries) with ordinality as e(val, ord);
  return fid;
end $$;

revoke execute on function public.digest_candidates(uuid, timestamptz) from public, anon, authenticated;
revoke execute on function public.create_feed(uuid, uuid, date, time, int, jsonb) from public, anon, authenticated;
grant execute on function public.digest_candidates(uuid, timestamptz) to service_role;
grant execute on function public.create_feed(uuid, uuid, date, time, int, jsonb) to service_role;
