-- The channel of a saved video, so its name under the player can lead to the channel's page in the app.
alter table public.playlist_items
  add column channel_id text check (channel_id is null or channel_id ~ '^UC[A-Za-z0-9_-]{22}$');
