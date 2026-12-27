-- Model v8 (first used 28 Dec 2026). Days on earlier versions keep behaving exactly as they did.
-- value_needs_live: on versions with this set, a runner only counts as value once a live price is typed.
alter table shortlister.model_versions add column if not exists value_needs_live boolean not null default false;
-- What each factor scored (0 to 1) and the card facts behind it, so factors can be tested one at a time later.
alter table shortlister.runners add column if not exists factors jsonb;
alter table shortlister.runners add column if not exists card jsonb;

-- Value as it stands now. No rows for versions that don't need a live price.
create or replace function shortlister.live_value(p_race_id text)
 returns table(cloth integer, value boolean, ev numeric)
 language sql stable set search_path to 'shortlister', 'public'
as $function$
  select c.cloth,
         coalesce(c.is_live and c.model_only is not null and c.price_dec <= 21
                  and c.ev * 100 >= mv.value_threshold_pct, false),
         c.ev
  from shortlister.races ra
  join shortlister.race_days rd on rd.race_date = ra.race_date
  join shortlister.model_versions mv on mv.id = rd.model_version and mv.value_needs_live
  cross join lateral shortlister.current_chances(ra.race_id) c
  where ra.race_id = p_race_id
$function$;
revoke all on function shortlister.live_value(text) from public;

-- Every run logged here, with the conditions it was run under, for trip, class and track records.
create or replace view shortlister.past_runs as
select ru.horse, ra.race_date, ra.race_id, ra.venue, ra.going_class, ra.handicap, ra.runners, ru.finish_pos,
       ru.official_rating,
       nullif(coalesce((substring(ra.meta from '^\s*(\d+)m'))::int, 0) * 8
            + coalesce((substring(ra.meta from '^\s*(?:\d+m)?(\d+)½?f'))::int, 0)
            + case when ra.meta ~ '^\s*(\d+m)?\d*½f' then 0.5 else 0 end
            + round(coalesce((substring(ra.meta from '^\s*(?:\d+m)?(?:\d*½?f)?(\d+)y'))::numeric, 0) / 220, 2), 0) as furlongs,
       (substring(ra.meta from 'Class (\d)'))::int as race_class,
       case when ra.meta ~* 'chase' then 'chase' when ra.meta ~* 'hurdle' then 'hurdle'
            when ra.meta ~* 'bumper|nh flat|national hunt flat' then 'bumper' else 'flat' end as race_code
from shortlister.runners ru join shortlister.races ra using (race_id) join shortlister.results re using (race_id)
where not ru.non_runner;

CREATE OR REPLACE FUNCTION public.shortlister_race_chances(p_race_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'shortlister'
AS $function$
  select coalesce(jsonb_agg(jsonb_build_object(
    'cloth', c.cloth, 'horse', horse, 'price', price, 'price_dec', price_dec, 'is_live_price', is_live,
    'market_chance', market_now, 'model_only', model_only, 'chance', chance, 'value', lv.value,
    'fair_price_dec', fair_dec, 'ev', c.ev, 'forecast', forecast, 'forecast_chance', forecast_chance)), '[]'::jsonb)
  from shortlister.current_chances(p_race_id) c
  left join shortlister.live_value(p_race_id) lv on lv.cloth = c.cloth;
$function$;

CREATE OR REPLACE FUNCTION public.shortlister_race_analysis(p_course text, p_off_at timestamp with time zone, p_nr_horses text[] DEFAULT NULL::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'shortlister'
AS $function$
declare
  v_race_id text;
  v_flagged int := 0;
  v_result jsonb;
begin
  select race_id into v_race_id
  from shortlister.races
  where lower(trim(regexp_replace(venue, '\([^)]*\)', '', 'g')))
      = lower(trim(regexp_replace(p_course, '\([^)]*\)', '', 'g')))
    and (p_off_at is null or off_at is null or abs(extract(epoch from (off_at - p_off_at))) <= 300)
  order by abs(extract(epoch from (coalesce(off_at, p_off_at) - p_off_at)))
  limit 1;

  if v_race_id is null then
    return jsonb_build_object('matched', false);
  end if;

  if p_nr_horses is not null then
    update shortlister.runners ru
    set non_runner = true
    where ru.race_id = v_race_id
      and not ru.non_runner
      and exists (
        select 1 from unnest(p_nr_horses) h
        where lower(trim(regexp_replace(ru.horse, '\([^)]*\)', '', 'g')))
            = lower(trim(regexp_replace(h, '\([^)]*\)', '', 'g')))
      );
    get diagnostics v_flagged = row_count;
  end if;

  select jsonb_build_object(
    'matched', true,
    'race_id', v_race_id,
    'non_runners_flagged', v_flagged,
    'runners', coalesce((
      select jsonb_agg(jsonb_build_object(
        'cloth', ru.cloth,
        'horse', ru.horse,
        'jockey', ru.jockey,
        'trainer', ru.trainer,
        'model_chance', ru.model_chance,
        'market_chance', ru.market_chance,
        'price', coalesce(ru.live_price, ru.price),
        'price_dec', coalesce(ru.live_price_dec, ru.price_dec),
        'forecast_price', ru.price,
        'forecast_price_dec', ru.price_dec,
        'live_price', ru.live_price,
        'live_price_dec', ru.live_price_dec,
        'value_flag', coalesce(lv.value, ru.value_flag),
        'finish_pos', ru.finish_pos,
        'silk_1', ru.silk_1,
        'silk_2', ru.silk_2,
        'silk_3', ru.silk_3,
        'ev', case when ru.model_chance is not null and coalesce(ru.live_price_dec, ru.price_dec) is not null
                    then round(ru.model_chance * coalesce(ru.live_price_dec, ru.price_dec) - 1, 3) end
      ) order by ru.cloth)
      from shortlister.runners ru
      left join shortlister.live_value(v_race_id) lv on lv.cloth = ru.cloth
      where ru.race_id = v_race_id and not ru.non_runner
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

CREATE OR REPLACE FUNCTION public.shortlister_race_analysis(p_course text, p_off_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'shortlister'
AS $function$
  with matched as (
    select race_id from shortlister.races
    where lower(trim(regexp_replace(venue, '\([^)]*\)', '', 'g')))
        = lower(trim(regexp_replace(p_course, '\([^)]*\)', '', 'g')))
      and (p_off_at is null or off_at is null or abs(extract(epoch from (off_at - p_off_at))) <= 300)
    order by abs(extract(epoch from (coalesce(off_at, p_off_at) - p_off_at)))
    limit 1
  )
  select case when not exists (select 1 from matched) then jsonb_build_object('matched', false)
  else jsonb_build_object(
    'matched', true,
    'race_id', (select race_id from matched),
    'runners', coalesce((
      select jsonb_agg(jsonb_build_object(
        'cloth', ru.cloth,
        'horse', ru.horse,
        'jockey', ru.jockey,
        'trainer', ru.trainer,
        'model_chance', ru.model_chance,
        'market_chance', ru.market_chance,
        'price', coalesce(ru.live_price, ru.price),
        'price_dec', coalesce(ru.live_price_dec, ru.price_dec),
        'forecast_price', ru.price,
        'forecast_price_dec', ru.price_dec,
        'live_price', ru.live_price,
        'live_price_dec', ru.live_price_dec,
        'value_flag', coalesce(lv.value, ru.value_flag),
        'finish_pos', ru.finish_pos,
        'silk_1', ru.silk_1,
        'silk_2', ru.silk_2,
        'silk_3', ru.silk_3,
        'ev', case when ru.model_chance is not null and coalesce(ru.live_price_dec, ru.price_dec) is not null
                    then round(ru.model_chance * coalesce(ru.live_price_dec, ru.price_dec) - 1, 3) end
      ) order by ru.cloth)
      from shortlister.runners ru
      left join shortlister.live_value((select race_id from matched)) lv on lv.cloth = ru.cloth
      where ru.race_id = (select race_id from matched) and not ru.non_runner
    ), '[]'::jsonb)
  ) end;
$function$;

CREATE OR REPLACE FUNCTION public.shortlister_day_preview(p_race_date date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'shortlister'
AS $function$
  select case when not exists (select 1 from shortlister.race_days where race_date=p_race_date)
    then jsonb_build_object('matched', false)
    else jsonb_build_object(
      'matched', true,
      'race_date', p_race_date,
      'title', (select title from shortlister.race_days where race_date=p_race_date),
      'venues', (select venues from shortlister.race_days where race_date=p_race_date),
      'races', coalesce((
        select jsonb_agg(jsonb_build_object(
          'race_id', ra.race_id,
          'venue', ra.venue,
          'off_time', ra.off_time,
          'off_at', ra.off_at,
          'race_name', ra.race_name,
          'going_class', ra.going_class,
          'handicap', ra.handicap,
          'runners_count', ra.runners,
          'spotlight_pick', ra.spotlight_pick,
          'runners', (
            select jsonb_agg(jsonb_build_object(
              'cloth', ru.cloth,
              'horse', ru.horse,
              'jockey', ru.jockey,
              'trainer', ru.trainer,
              'official_rating', ru.official_rating,
              'rpr_best', ru.rpr_best,
              'rpr_last', ru.rpr_last,
              'topspeed', ru.topspeed,
              'forecast', ru.forecast,
              'live_price', ru.live_price,
              'live_price_dec', ru.live_price_dec,
              'non_runner', ru.non_runner,
              'value_flag', coalesce(lv.value, ru.value_flag),
              'note', ru.note,
              'silk_1', ru.silk_1,
              'silk_2', ru.silk_2,
              'silk_3', ru.silk_3
            ) order by ru.cloth)
            from shortlister.runners ru left join shortlister.live_value(ra.race_id) lv on lv.cloth=ru.cloth
            where ru.race_id=ra.race_id
          )
        ) order by ra.off_at nulls last, ra.off_time)
        from shortlister.races ra where ra.race_date=p_race_date
      ), '[]'::jsonb)
    )
  end;
$function$;

CREATE OR REPLACE FUNCTION public.shortlister_value_runners(p_race_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'shortlister'
AS $function$
  with d as (select coalesce(p_race_date, (now() at time zone 'Europe/London')::date) dt),
  -- before v8: the horses the model backed. From v8: runners that are value at a price typed in.
  x as (
    select ra.venue, ra.off_time, ra.off_at, ru.horse, ru.price, ru.price_dec, c.ev, ru.model_chance, ru.market_chance
    from d cross join lateral shortlister.contenders(d.dt) c
    join shortlister.runners ru on ru.race_id=c.race_id and ru.cloth=c.cloth
    join shortlister.races ra on ra.race_id=c.race_id
    where not exists (select 1 from shortlister.race_days rd join shortlister.model_versions mv on mv.id=rd.model_version
                      where rd.race_date=d.dt and mv.value_needs_live)
    union all
    select ra.venue, ra.off_time, ra.off_at, ru.horse, ru.live_price, ru.live_price_dec, lv.ev, ru.model_chance, ru.market_chance
    from d join shortlister.races ra on ra.race_date=d.dt
    cross join lateral shortlister.live_value(ra.race_id) lv
    join shortlister.runners ru on ru.race_id=ra.race_id and ru.cloth=lv.cloth
    where lv.value
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'venue', venue, 'off_time', off_time, 'off_at', off_at, 'horse', horse,
    'price', price, 'price_dec', price_dec, 'ev', round(ev, 3),
    'model_chance', model_chance, 'market_chance', market_chance)), '[]'::jsonb)
  from x
$function$;

CREATE OR REPLACE FUNCTION public.shortlister_ones_to_note(p_race_date date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'shortlister'
AS $function$
  with d as (select coalesce(p_race_date, (now() at time zone 'Europe/London')::date) dt),
  x as (
    select ra.venue, ra.off_time, ra.off_at, ra.race_name, ra.race_id, c.*, ru.jockey, ru.trainer, ru.note, ru.finish_pos, ru.sp
    from shortlister.races ra cross join d
    cross join lateral shortlister.current_chances(ra.race_id) c
    join shortlister.runners ru on ru.race_id = ra.race_id and ru.cloth = c.cloth
    where ra.race_date = d.dt
      and not exists (select 1 from public.bets b where lower(b.source)='model'
                      and b.shortlister_race_id = ra.race_id and b.shortlister_cloth = c.cloth)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'venue', venue, 'off_time', off_time, 'off_at', off_at, 'race_name', race_name,
    'race_id', race_id, 'cloth', cloth, 'horse', horse, 'jockey', jockey, 'trainer', trainer,
    'price', price, 'price_dec', price_dec, 'is_live_price', is_live,
    'fair_price_dec', fair_dec, 'ev', ev, 'model_chance', chance, 'market_chance', market_now, 'model_only', model_only,
    'note', coalesce(note, 'Model makes it a '||round(chance*100)||'% chance against '||round(market_now*100)||'% in the market.'),
    'finish_pos', finish_pos, 'sp', sp) order by off_at), '[]'::jsonb)
  from x
  where price_dec <= 21 and ev >= 0.10 and model_only is not null
    and (is_live or not exists (select 1 from d join shortlister.race_days rd on rd.race_date = d.dt
         join shortlister.model_versions mv on mv.id = rd.model_version where mv.value_needs_live));
$function$;
