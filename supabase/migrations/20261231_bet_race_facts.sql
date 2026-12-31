-- What kind of race each bet was in: bets.race_facts, for Stats.
--   d: aw | flat | hurdle | chase | bumper     f: trip in furlongs
--   c: class '1' to '7', '' for an Irish race with none (Group, Graded and Listed are '1')
--   h: handicap     n: runners
-- Filled in from the race records whenever a bet is saved or settled. If that
-- race isn't there, what the app read off the racecard is kept instead.

create or replace function shortlister.race_facts_for(p_date date, p_track text, p_time text)
returns jsonb language plpgsql stable set search_path to '' as $$
declare
  v_mins int; r record; t text; m text[]; f numeric; words text;
begin
  if p_date is null or p_track is null or p_time !~ '^\d{1,2}[.:]\d\d$' then return null; end if;
  -- Saved times may be 2.30 or 14:30; no race goes off before ten in the morning
  v_mins := split_part(translate(p_time, '.', ':'), ':', 1)::int * 60 + split_part(translate(p_time, '.', ':'), ':', 2)::int;
  if v_mins < 600 then v_mins := v_mins + 720; end if;

  select x.race_name, x.meta, x.going_class, x.handicap, x.runners,
         abs(extract(hour from x.off_at at time zone 'Europe/London') * 60 + extract(minute from x.off_at at time zone 'Europe/London') - v_mins) as away
    into r
    from shortlister.races x
   where x.race_date = p_date and x.off_at is not null
     and lower(trim(regexp_replace(x.venue, '\([^)]*\)', '', 'g'))) = lower(trim(regexp_replace(p_track, '\([^)]*\)', '', 'g')))
   order by away limit 1;
  if not found or r.away > 10 then return null; end if;

  t := trim(split_part(coalesce(r.meta, ''), '·', 1));
  words := coalesce(r.race_name, '') || ' ' || coalesce(r.meta, '');
  m := regexp_match(t, '^(?:(\d+)m)?(?:(\d*)(½?)f)?(?:(\d+)y)?');
  f := coalesce(m[1]::numeric, 0) * 8 + coalesce(nullif(m[2], '')::numeric, 0)
     + case when m[3] = '½' then 0.5 else 0 end + coalesce(m[4]::numeric, 0) / 220;

  return jsonb_strip_nulls(jsonb_build_object(
    'd', case when words ~* 'bumper|NH flat|national hunt flat|INH flat|open flat race' then 'bumper'
              when words ~* 'hurdle' then 'hurdle' when words ~* 'chase' then 'chase'
              when r.going_class = 'aw' then 'aw' else 'flat' end,
    'f', case when f > 0 then round(f, 2) end,
    'c', case when words ~* '\m(group|grade) [123]\M|\mlisted\M|premier handicap' then '1'
              else coalesce(substring(r.meta from 'Class (\d)'), '') end,
    'h', coalesce(r.handicap, false) or words ~* 'handicap|nursery',
    'n', r.runners, 'src', 'card'));
end $$;

create or replace function public.set_bet_race_facts()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  v := shortlister.race_facts_for(new.bet_date, new.track, new.race_time);
  if v is not null then
    new.race_facts := v;
  elsif new.race_facts is not null then
    -- From the app: only the parts we know, in the shapes we expect
    v := new.race_facts;
    new.race_facts := case when jsonb_typeof(v) = 'object' and v->>'d' in ('aw', 'flat', 'hurdle', 'chase', 'bumper') then
      jsonb_strip_nulls(jsonb_build_object('d', v->>'d',
        'f', case when v->>'f' ~ '^\d{1,2}(\.\d{1,3})?$' then (v->>'f')::numeric end,
        'c', case when v->>'c' ~ '^[1-7]?$' then v->>'c' end,
        'h', case when v->>'h' in ('true', 'false') then (v->>'h')::boolean end,
        'n', case when v->>'n' ~ '^\d{1,2}$' then (v->>'n')::int end, 'src', 'app')) end;
  elsif tg_op = 'UPDATE' and (new.bet_date, new.track, new.race_time) is not distinct from (old.bet_date, old.track, old.race_time) then
    new.race_facts := old.race_facts;
  end if;
  return new;
exception when others then
  -- Never let this stop a bet being saved
  raise warning 'set_bet_race_facts: %', sqlerrm;
  return new;
end $$;

revoke all on function shortlister.race_facts_for(date, text, text) from public, anon, authenticated;
revoke all on function public.set_bet_race_facts() from public, anon, authenticated;

alter table public.bets add column if not exists race_facts jsonb;

drop trigger if exists trg_set_bet_race_facts on public.bets;
create trigger trg_set_bet_race_facts before insert or update on public.bets
  for each row execute function public.set_bet_race_facts();

-- The bets already logged. Nobody's bank changes, so its trigger sits this out
alter table public.bets disable trigger trg_update_bank_balance;
update public.bets set race_facts = null where race_facts is null;
alter table public.bets enable trigger trg_update_bank_balance;
