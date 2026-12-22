-- League setting: one pick a day, or as many as they like (the default, and how
-- every league has worked so far). The app enforces it.
alter table public.leagues add column if not exists one_pick_a_day boolean not null default false;
