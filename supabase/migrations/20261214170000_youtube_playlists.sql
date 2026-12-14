-- Copies of a person's own YouTube playlists, made by "Import my YouTube playlists".
-- The app reads them once through Google sign-in. It never writes to YouTube.
alter table public.playlists add column if not exists youtube_id text check (youtube_id is null or youtube_id ~ '^[A-Za-z0-9_-]{2,64}$');
alter table public.playlists add column if not exists imported_at timestamptz;
alter table public.playlists drop constraint if exists playlists_kind_check;
alter table public.playlists add constraint playlists_kind_check check (kind in ('later', 'liked', 'custom', 'youtube'));
alter table public.playlists drop constraint if exists playlists_name_check;
alter table public.playlists add constraint playlists_name_check check (char_length(name) between 1 and 150);

-- A YouTube playlist may carry the same name as a list made in the app.
drop index if exists public.playlists_user_name_idx;
create unique index playlists_user_name_idx on public.playlists (user_id, lower(name)) where kind <> 'youtube';
drop index if exists public.playlists_user_kind_idx;
create unique index playlists_user_kind_idx on public.playlists (user_id, kind) where kind in ('later', 'liked');
create unique index if not exists playlists_user_youtube_idx on public.playlists (user_id, youtube_id) where youtube_id is not null;

-- 60 playlists a person (30 made in the app plus the copies from YouTube), 500 videos a playlist.
create or replace function public.enforce_playlist_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_table_name = 'playlists' then
    select count(*) into n from public.playlists where user_id = new.user_id and (kind = 'youtube') = (new.kind = 'youtube');
    if n >= 30 then raise exception 'You can have up to 30 playlists.' using errcode = 'P0001'; end if;
  else
    select count(*) into n from public.playlist_items where playlist_id = new.playlist_id;
    if n >= 500 then raise exception 'A playlist holds up to 500 videos.' using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
