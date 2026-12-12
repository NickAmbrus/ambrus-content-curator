-- Keep the instance inside YouTube's 10,000 units a day under either way of counting:
-- 80 searches at 100 units each (8,000) plus 1,500 general units stays below the limit.
-- Normal use needs a few hundred general units a day.
update public.app_config set value = '1500' where key = 'general_daily_cap' and value = '8000';
