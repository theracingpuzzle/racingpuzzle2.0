-- When you'd back a tracked horse: {m: highest mark, g: [ground], t: [trips], p: lowest price}
alter table public.horse_profiles add column if not exists back_when jsonb;
alter table public.horse_profiles add constraint horse_profiles_back_when_ok
  check (back_when is null or (jsonb_typeof(back_when) = 'object' and pg_column_size(back_when) < 1000));
comment on column public.horse_profiles.back_when is 'When you''d back it: m highest mark, g ground keys, t trip keys, p lowest price. Null if never said.';
