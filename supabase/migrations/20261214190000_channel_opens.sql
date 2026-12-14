-- Which videos a person opened, kept for 90 days. The digest order uses it: in the days before the current
-- period, the channels the reader opens most come first. Digests are deleted after 30 days and on a refresh,
-- so their own "opened" marks cannot carry this.

create table public.opens (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- No link to items: videos are deleted after 30 days and the open still counts for its channel.
  item_id uuid not null,
  source_id uuid not null references public.sources (id) on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create index opens_user_opened_idx on public.opens (user_id, opened_at desc);

alter table public.opens enable row level security;
create policy opens_select on public.opens for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.opens from anon, authenticated;
grant select on public.opens to authenticated;

-- Every open of a video in a digest is written here once, whichever page marked it.
create function public.record_open()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_source uuid;
begin
  if new.opened_at is null then return new; end if;
  if tg_op = 'UPDATE' and old.opened_at is not null then return new; end if;
  select fe.user_id into v_user from public.feeds fe where fe.id = new.feed_id;
  select i.source_id into v_source from public.items i where i.id = new.item_id;
  if v_user is null or v_source is null then return new; end if;
  insert into public.opens (user_id, item_id, source_id, opened_at)
    values (v_user, new.item_id, v_source, new.opened_at)
    on conflict (user_id, item_id) do nothing;
  delete from public.opens o where o.user_id = v_user and o.opened_at < now() - interval '90 days';
  return new;
end;
$$;
revoke execute on function public.record_open() from public, anon, authenticated;

create trigger feed_items_record_open
  after insert or update of opened_at on public.feed_items
  for each row execute function public.record_open();

-- The opens that the stored digests still hold.
insert into public.opens (user_id, item_id, source_id, opened_at)
  select fe.user_id, fi.item_id, i.source_id, min(fi.opened_at)
    from public.feed_items fi
    join public.feeds fe on fe.id = fi.feed_id
    join public.items i on i.id = fi.item_id
    where fi.opened_at is not null
    group by fe.user_id, fi.item_id, i.source_id
  on conflict (user_id, item_id) do nothing;

-- Opened videos per channel for one person since a moment.
create function public.channel_opens(p_user uuid, p_since timestamptz)
returns table (source_id uuid, opens int)
language sql stable security definer set search_path = '' as $$
  select o.source_id, count(*)::int
    from public.opens o
    where o.user_id = p_user and o.opened_at >= p_since
    group by o.source_id;
$$;
revoke execute on function public.channel_opens(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.channel_opens(uuid, timestamptz) to service_role;
