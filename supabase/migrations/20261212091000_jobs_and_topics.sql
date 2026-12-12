-- Scheduled jobs and the curated topic list.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Holds the addresses and the shared secret the jobs use. Filled in once per
-- deployment by scripts/configure-jobs.sh, never committed to the repository.
create table if not exists private.cron_config (
  key text primary key,   -- functions_url | app_url | cron_secret
  value text not null
);

create or replace function private.call(p_base_key text, p_path text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare base text;
declare secret text;
declare rid bigint;
begin
  select value into base from private.cron_config where key = p_base_key;
  select value into secret from private.cron_config where key = 'cron_secret';
  if base is null or secret is null then return null; end if;
  select net.http_post(
    url := base || p_path,
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  ) into rid;
  return rid;
end $$;

select cron.schedule('curator-ingest-rss', '*/2 * * * *', $$select private.call('functions_url', '/ingest-rss')$$);
select cron.schedule('curator-enrich-videos', '*/10 * * * *', $$select private.call('functions_url', '/enrich-videos')$$);
select cron.schedule('curator-refresh-discovery', '7 * * * *', $$select private.call('functions_url', '/refresh-discovery')$$);
select cron.schedule('curator-deliver', '*/5 * * * *', $$select private.call('app_url', '/api/jobs/deliver')$$);
select cron.schedule('curator-retention', '23 3 * * *', $$select public.run_retention()$$);
select cron.schedule('curator-net-cleanup', '41 * * * *', $$delete from net._http_response where created < now() - interval '6 hours'$$);

insert into public.topics (id, label, query, sort) values
  ('science', 'Science', 'science explained', 10),
  ('space', 'Space and astronomy', 'space astronomy documentary', 20),
  ('physics', 'Physics', 'physics explained', 30),
  ('math', 'Mathematics', 'mathematics explained', 40),
  ('biology', 'Biology and nature', 'biology nature documentary', 50),
  ('medicine', 'Health and medicine', 'medicine health explained doctor', 60),
  ('psychology', 'Psychology', 'psychology explained research', 70),
  ('history', 'History', 'history documentary', 80),
  ('philosophy', 'Philosophy', 'philosophy lecture explained', 90),
  ('economics', 'Economics', 'economics explained', 100),
  ('investing', 'Personal finance', 'personal finance investing basics', 110),
  ('business', 'Business and startups', 'business startup founders interview', 120),
  ('productivity', 'Productivity', 'productivity deep work habits', 130),
  ('programming', 'Programming', 'programming tutorial software engineering', 140),
  ('ai', 'Artificial intelligence', 'artificial intelligence machine learning explained', 150),
  ('technology', 'Technology', 'technology review explained', 160),
  ('engineering', 'Engineering', 'engineering explained how it works', 170),
  ('design', 'Design', 'graphic design ux design process', 180),
  ('architecture', 'Architecture', 'architecture design documentary', 190),
  ('woodworking', 'Woodworking and making', 'woodworking maker build project', 200),
  ('electronics', 'Electronics', 'electronics project tutorial', 210),
  ('cooking', 'Cooking', 'cooking recipe technique', 220),
  ('fitness', 'Fitness', 'strength training fitness science', 230),
  ('running', 'Running and endurance', 'running training endurance', 240),
  ('cycling', 'Cycling', 'cycling training bike', 250),
  ('outdoors', 'Hiking and outdoors', 'hiking backpacking outdoors', 260),
  ('travel', 'Travel', 'travel documentary', 270),
  ('languages', 'Language learning', 'language learning tips', 280),
  ('music-theory', 'Music and music theory', 'music theory explained', 290),
  ('guitar', 'Guitar', 'guitar lesson', 300),
  ('piano', 'Piano', 'piano lesson', 310),
  ('film', 'Film and video essays', 'film analysis video essay', 320),
  ('photography', 'Photography', 'photography tutorial', 330),
  ('filmmaking', 'Filmmaking and editing', 'filmmaking video editing tutorial', 340),
  ('writing', 'Writing', 'writing advice craft', 350),
  ('books', 'Books', 'book review recommendations', 360),
  ('chess', 'Chess', 'chess game analysis', 370),
  ('gardening', 'Gardening', 'gardening tips', 380),
  ('home', 'Home repair and DIY', 'home repair diy how to', 390),
  ('cars', 'Cars', 'car review engineering', 400),
  ('mindfulness', 'Meditation and mindfulness', 'meditation mindfulness guide', 410),
  ('parenting', 'Parenting', 'parenting advice research', 420)
on conflict (id) do nothing;
