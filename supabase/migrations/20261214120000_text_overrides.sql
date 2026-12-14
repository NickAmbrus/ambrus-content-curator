-- Texts the owner renamed in the app's edit mode: { "original text": "new text" }.
-- Only the server reads and writes app_config. The site reads this row through /api/texts.
insert into public.app_config (key, value) values ('text_overrides', '{}'::jsonb)
on conflict (key) do nothing;
