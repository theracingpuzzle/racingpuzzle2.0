-- What a tracked horse's run needs to read as one full line: when it was off,
-- who rode and trained it, and the official rating it ran off that day.
alter table public.horse_reviews add column if not exists race_time text;
alter table public.horse_reviews add column if not exists jockey text;
alter table public.horse_reviews add column if not exists trainer text;
alter table public.horse_reviews add column if not exists official_rating smallint;
