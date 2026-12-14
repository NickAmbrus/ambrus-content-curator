-- Channel kinds: which channels are for learning and which for entertainment.
-- The goals "Teach me" and "Entertain me" use them. YouTube's own topic labels give the automatic kind,
-- and each reader can set the kind of a followed channel by hand.
alter table public.sources add column if not exists topics text[];
alter table public.follows add column if not exists kind text check (kind in ('learn', 'entertain', 'both'));
-- Only the kind can be changed on a follow.
revoke update on public.follows from authenticated;
grant update (kind) on public.follows to authenticated;
drop policy if exists follows_update on public.follows;
create policy follows_update on public.follows for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The reader's channels with everything the kind is worked out from.
create or replace function public.my_channels()
returns table (id uuid, title text, handle text, topics text[], kind text, main_category int)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.handle, s.topics, f.kind,
         (select mode() within group (order by i.category_id) from public.items i where i.source_id = s.id and i.category_id is not null)
  from public.follows f
  join public.sources s on s.id = f.source_id
  where f.user_id = (select auth.uid())
  order by f.created_at;
$$;
revoke execute on function public.my_channels() from public, anon;
grant execute on function public.my_channels() to authenticated;

drop function public.digest_candidates(uuid, timestamptz);
create function public.digest_candidates(p_user uuid, p_since timestamptz)
returns table (
  id uuid, source_id uuid, published_at timestamptz, duration_seconds int,
  is_short boolean, rss_short boolean, is_live boolean, embeddable boolean, category_id int, title text, reason text, seen text,
  source_topics text[], follow_kind text, main_category int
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
  cats as (
    select i.source_id, mode() within group (order by i.category_id) as main_category
      from public.follows f
      join public.items i on i.source_id = f.source_id
      where f.user_id = p_user and i.category_id is not null
      group by i.source_id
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
         m.is_short, m.rss_short, m.is_live, m.embeddable, m.category_id, m.title, m.reason, m.seen,
         s.topics, fo.kind, cats.main_category
  from marked m
  cross join me
  join public.sources s on s.id = m.source_id
  left join public.follows fo on fo.user_id = p_user and fo.source_id = m.source_id
  left join cats on cats.source_id = m.source_id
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
