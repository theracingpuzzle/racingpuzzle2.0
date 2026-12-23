-- Your own past ratings for a tracked horse: [{mr, date, ...}], oldest first.
-- They were only kept in memory, so the ratings chart lost them on every load.
alter table public.horse_profiles add column if not exists mr_history jsonb default '[]'::jsonb;
