alter table public.horse_reviews add column if not exists race_kind text;
alter table public.horse_profiles add column if not exists class_pref text, add column if not exists field_size_pref text, add column if not exists run_style text;
