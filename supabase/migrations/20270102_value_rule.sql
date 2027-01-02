-- The new value rule (2 Jan 2027). Over the first 765 races the value tag won no more often than the
-- forecast prices said (47 from 438, against 46). From today a runner is only value in a handicap, at
-- 16/1 or shorter, still worth backing at the price typed in, and with at least one sign behind it:
-- top two in the race on best RPR, last RPR or Topspeed, or Spotlight's pick or main danger.
-- runners.value_flag is left alone, so the old tag can still be measured against this one, and nothing
-- the Puzzler backs (shortlister.contenders) changes.

-- One row per runner. Days before the rule keep what they had: value is null there unless the day was
-- on a model that needs a live price.
create or replace function shortlister.value_now(p_race_id text)
 returns table(cloth integer, value boolean, ev numeric, signs jsonb)
 language sql stable set search_path to 'shortlister', 'public'
as $function$
  with r as (
    select ru.cloth, ru.price_dec, ru.live_price_dec, ru.value_flag, ru.spotlight_score, ru.rpr_best, ru.rpr_last, ru.topspeed,
           coalesce(ra.handicap, false) hcp, ra.race_date, count(*) over () n,
           rank() over (order by ru.rpr_best desc nulls last) rb, count(*) over (partition by ru.rpr_best) tb,
           rank() over (order by ru.rpr_last desc nulls last) rl, count(*) over (partition by ru.rpr_last) tl,
           rank() over (order by ru.topspeed desc nulls last) rt, count(*) over (partition by ru.topspeed) tt
    from shortlister.runners ru join shortlister.races ra using (race_id)
    where ru.race_id = p_race_id and not ru.non_runner and ru.price_dec > 1
  ),
  s as (
    select r.*, (case when rpr_best is not null and rb <= 2 then 1 else 0 end) + (case when rpr_last is not null and rl <= 2 then 1 else 0 end)
              + (case when topspeed is not null and rt <= 2 then 1 else 0 end) + (case when spotlight_score >= 0.6 then 1 else 0 end) sig
    from r
  )
  select s.cloth,
         case when s.race_date < date '2027-01-02' then lv.value
              else coalesce(lv.value, s.value_flag, false) and s.hcp and s.price_dec <= 17 and coalesce(s.live_price_dec, s.price_dec) <= 17
                   and s.sig >= 1 and coalesce(c.ev, 0) >= 0.10 end,
         c.ev,
         jsonb_build_object('n', s.n, 'hcp', s.hcp, 'count', s.sig, 'spot', s.spotlight_score,
           'best', case when s.rpr_best is not null then jsonb_build_array(s.rb, s.tb > 1) end,
           'last', case when s.rpr_last is not null then jsonb_build_array(s.rl, s.tl > 1) end,
           'speed', case when s.topspeed is not null then jsonb_build_array(s.rt, s.tt > 1) end)
  from s
  left join shortlister.current_chances(p_race_id) c on c.cloth = s.cloth
  left join shortlister.live_value(p_race_id) lv on lv.cloth = s.cloth
$function$;
revoke all on function shortlister.value_now(text) from public;

-- How horses the rule would pick have done, judged at forecast prices. since = the days since the rule
-- went live, which it wasn't chosen on: that's the fair test of it.
create table if not exists shortlister.value_record (
  part text primary key, runners integer not null, won integer not null, expected numeric not null, updated_at timestamptz not null default now());
alter table shortlister.value_record enable row level security;
create or replace function shortlister.refresh_value_record()
 returns void language sql security definer set search_path to 'shortlister', 'public'
as $function$
  with b as (
    select ru.race_id, ra.race_date, ru.value_flag, ru.price_dec, ru.finish_pos, ru.spotlight_score, ru.rpr_best, ru.rpr_last, ru.topspeed, ra.handicap,
           ru.market_chance / nullif(sum(ru.market_chance) over (partition by ru.race_id), 0) mk,
           rank() over (partition by ru.race_id order by ru.rpr_best desc nulls last) rb,
           rank() over (partition by ru.race_id order by ru.rpr_last desc nulls last) rl,
           rank() over (partition by ru.race_id order by ru.topspeed desc nulls last) rt
    from shortlister.runners ru join shortlister.races ra using (race_id) join shortlister.results re using (race_id)
    where not ru.non_runner and ru.price_dec > 1
  ),
  k as (
    select * from b where value_flag and handicap and price_dec <= 17
      and ((rb <= 2 and rpr_best is not null) or (rl <= 2 and rpr_last is not null) or (rt <= 2 and topspeed is not null) or spotlight_score >= 0.6)
  )
  insert into shortlister.value_record as v (part, runners, won, expected)
  select p.part, count(k.race_id), count(*) filter (where k.finish_pos = 1), round(coalesce(sum(k.mk), 0), 1)
  from (values ('all', date '2026-12-05'), ('since', date '2027-01-02')) p(part, d) left join k on k.race_date >= p.d
  group by p.part
  on conflict (part) do update set runners = excluded.runners, won = excluded.won, expected = excluded.expected, updated_at = now();
$function$;
revoke all on function shortlister.refresh_value_record() from public;

-- What the app reads for an open race
create or replace function public.shortlister_race_chances(p_race_id text)
 returns jsonb language sql stable security definer set search_path to 'public', 'shortlister'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'cloth', c.cloth, 'horse', horse, 'price', price, 'price_dec', price_dec, 'is_live_price', is_live,
    'market_chance', market_now, 'model_only', model_only, 'chance', chance, 'value', vn.value, 'signs', vn.signs,
    'record', case when vn.value then (select jsonb_build_array(runners, won, expected) from shortlister.value_record where part = 'all') end,
    'fair_price_dec', fair_dec, 'ev', c.ev, 'forecast', forecast, 'forecast_chance', forecast_chance)), '[]'::jsonb)
  from shortlister.current_chances(p_race_id) c
  left join shortlister.value_now(p_race_id) vn on vn.cloth = c.cloth;
$function$;

-- The rest read the same rule. Each is the function as it stood with only the parts below swapped.
do $do$
declare
  f record; d text; n text;
begin
  for f in select p.oid, p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.proname in ('shortlister_race_analysis', 'shortlister_day_preview', 'shortlister_ones_to_note', 'shortlister_value_runners', 'shortlister_sync_results')
  loop
    d := pg_get_functiondef(f.oid);
    if f.proname in ('shortlister_race_analysis', 'shortlister_day_preview') then
      n := replace(d, 'shortlister.live_value(', 'shortlister.value_now(');
    elsif f.proname = 'shortlister_ones_to_note' then
      n := replace(d, 'and model_only is not null', 'and model_only is not null
    and ((select dt from d) < date ''2027-01-02'' or exists (select 1 from shortlister.value_now(x.race_id) vn where vn.cloth = x.cloth and vn.value))');
    elsif f.proname = 'shortlister_value_runners' then
      n := replace(replace(d, 'where not exists (select 1 from shortlister.race_days rd', 'where d.dt < date ''2027-01-02'' and not exists (select 1 from shortlister.race_days rd'),
        'where lv.value', 'where lv.value and d.dt < date ''2027-01-02''
    union all
    -- from 2 Jan 2027: the same runners that carry the Value tag
    select ra.venue, ra.off_time, ra.off_at, ru.horse, coalesce(ru.live_price, ru.price), coalesce(ru.live_price_dec, ru.price_dec), vn.ev, ru.model_chance, ru.market_chance
    from d join shortlister.races ra on ra.race_date=d.dt and d.dt >= date ''2027-01-02''
    cross join lateral shortlister.value_now(ra.race_id) vn
    join shortlister.runners ru on ru.race_id=ra.race_id and ru.cloth=vn.cloth
    where vn.value');
    else
      -- starting prices, for every runner that had one, finished or not ("9/2F" is kept as 9/2)
      n := replace(d, 'select (rn->>''horse'') as horse, (rn->>''position'') as position_raw',
        'select (rn->>''horse'') as horse, (rn->>''position'') as position_raw,
             case when rn->>''sp'' ~* ''^\s*ev'' then ''Evens'' else substring(rn->>''sp'' from ''^\s*(\d+/\d+)'') end as sp');
      n := replace(n, '    loop
      v_pos := case', '    loop
      if shortlister._parse_price_dec(r_runner.sp) > 1 then
        update shortlister.runners set sp = r_runner.sp, sp_dec = shortlister._parse_price_dec(r_runner.sp)
        where race_id = r_race.race_id and not non_runner
          and regexp_replace(lower(regexp_replace(horse, ''\([^)]*\)'', '''', ''g'')), ''[^a-z0-9]'', '''', ''g'')
            = regexp_replace(lower(regexp_replace(r_runner.horse, ''\([^)]*\)'', '''', ''g'')), ''[^a-z0-9]'', '''', ''g'');
      end if;
      v_pos := case');
      n := replace(n, '  select (x->>''settled'')::int, (x->>''bank_delta'')', '  perform shortlister.refresh_value_record();

  select (x->>''settled'')::int, (x->>''bank_delta'')');
      n := replace(n, 'SP not available on the Free plan — sp/sp_dec and returns_sp are left for manual entry', 'Starting prices saved where the feed gave them');
      if position('_parse_price_dec(r_runner.sp)' in n) = 0 or position('refresh_value_record' in n) = 0 or position('as sp' in n) = 0 then raise exception 'sync_results: nothing swapped'; end if;
    end if;
    if n = d then raise exception '%: nothing swapped', f.proname; end if;
    execute n;
  end loop;
end $do$;

select shortlister.refresh_value_record();
