-- Who rode a tracked horse and the official rating it ran off, kept with each run.
alter table public.horse_reviews add column if not exists jockey text;
alter table public.horse_reviews add column if not exists official_rating smallint;
