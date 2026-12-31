-- A phone holding an older copy of a horse, saved with no silks, must not blank
-- the silks it already has. New silks still replace old ones.
create or replace function public.keep_horse_silks()
returns trigger language plpgsql set search_path to '' as $$
begin
  if coalesce(new.silk_url, '') = '' then new.silk_url := old.silk_url; end if;
  return new;
end $$;
revoke all on function public.keep_horse_silks() from public, anon, authenticated;

drop trigger if exists trg_keep_horse_silks on public.horse_profiles;
create trigger trg_keep_horse_silks before update on public.horse_profiles
  for each row execute function public.keep_horse_silks();
