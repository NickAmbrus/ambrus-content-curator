-- Playlists inside the app: "Watch later", "Liked videos" and lists a person names.
-- They live in this database only. Nothing here reads or changes playlists on YouTube.

create table public.playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  kind text not null default 'custom' check (kind in ('later', 'liked', 'custom')),
  created_at timestamptz not null default now()
);
create unique index playlists_user_name_idx on public.playlists (user_id, lower(name));
create unique index playlists_user_kind_idx on public.playlists (user_id, kind) where kind <> 'custom';

create table public.playlist_items (
  playlist_id uuid not null references public.playlists (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  video_id text not null check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (char_length(title) between 1 and 300),
  channel_title text not null default '' check (char_length(channel_title) <= 200),
  published_at timestamptz,
  duration_seconds int check (duration_seconds is null or duration_seconds between 0 and 864000),
  description text check (description is null or char_length(description) <= 6000),
  chapters jsonb,
  added_at timestamptz not null default now(),
  primary key (playlist_id, video_id)
);
create index playlist_items_user_video_idx on public.playlist_items (user_id, video_id);

-- 30 playlists a person, 500 videos a playlist.
create function public.enforce_playlist_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_table_name = 'playlists' then
    select count(*) into n from public.playlists where user_id = new.user_id;
    if n >= 30 then raise exception 'You can have up to 30 playlists.' using errcode = 'P0001'; end if;
  else
    select count(*) into n from public.playlist_items where playlist_id = new.playlist_id;
    if n >= 500 then raise exception 'A playlist holds up to 500 videos.' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
revoke execute on function public.enforce_playlist_limits() from public, anon, authenticated;
create trigger playlists_limit before insert on public.playlists for each row execute function public.enforce_playlist_limits();
create trigger playlist_items_limit before insert on public.playlist_items for each row execute function public.enforce_playlist_limits();

alter table public.playlists enable row level security;
alter table public.playlist_items enable row level security;

create policy playlists_select on public.playlists for select to authenticated using (user_id = (select auth.uid()));
create policy playlists_insert on public.playlists for insert to authenticated with check (user_id = (select auth.uid()));
create policy playlists_update on public.playlists for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy playlists_delete on public.playlists for delete to authenticated using (user_id = (select auth.uid()));

create policy playlist_items_select on public.playlist_items for select to authenticated using (user_id = (select auth.uid()));
create policy playlist_items_insert on public.playlist_items for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = (select auth.uid())));
create policy playlist_items_delete on public.playlist_items for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.playlists, public.playlist_items from anon;
revoke update on public.playlists from authenticated;
grant update (name) on public.playlists to authenticated;
revoke update on public.playlist_items from authenticated;
revoke truncate, references, trigger on public.playlists, public.playlist_items from authenticated;
