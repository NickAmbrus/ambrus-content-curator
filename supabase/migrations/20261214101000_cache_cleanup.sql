-- Stored search answers and channel pages are deleted after 7 days.
-- The functions already do this on each fresh fetch. This daily job covers quiet days.
select cron.schedule(
  'curator-cache-cleanup',
  '37 3 * * *',
  $$delete from public.search_cache where fetched_at < now() - interval '7 days';
    delete from public.channel_cache where fetched_at < now() - interval '7 days'$$
);
