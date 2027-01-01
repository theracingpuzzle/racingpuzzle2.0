-- The silks a horse wore, kept with each bet so old bets still show them once
-- that day's racecards have gone. The racing feed's own picture links only.
alter table public.bets add column if not exists silk_url text;

create or replace function public.keep_bet_silks()
returns trigger language plpgsql set search_path to '' as $$
begin
  -- Anything else is dropped, so a bad link can't stop a bet being saved
  if new.silk_url !~ '^https://silks\.theracingapi\.com/[^\s"''<>]+$' or length(new.silk_url) > 1000 then new.silk_url := null; end if;
  -- A phone with an older copy of the bet must not blank what's there
  if tg_op = 'UPDATE' and new.silk_url is null and lower(trim(new.horse)) = lower(trim(old.horse)) then new.silk_url := old.silk_url; end if;
  return new;
end $$;
revoke all on function public.keep_bet_silks() from public, anon, authenticated;

drop trigger if exists trg_keep_bet_silks on public.bets;
create trigger trg_keep_bet_silks before insert or update on public.bets
  for each row execute function public.keep_bet_silks();
