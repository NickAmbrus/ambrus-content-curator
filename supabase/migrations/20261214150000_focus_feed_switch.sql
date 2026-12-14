-- Focus Feed (Reddit links) is switched off unless a person turns it on in Settings.
alter table public.profiles add column if not exists focus_enabled boolean not null default false;
grant update (focus_enabled) on public.profiles to authenticated;
