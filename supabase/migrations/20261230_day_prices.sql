-- Prices and past results for every signed-in account, not only those with the
-- model. None of the model's figures, value, notes, RPR, Topspeed or Spotlight.
create or replace function public.shortlister_day_prices(p_race_date date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('race_date', p_race_date, 'matched', true, 'races', coalesce((
    select jsonb_agg(jsonb_build_object(
      'race_id', ra.race_id, 'venue', ra.venue, 'off_time', ra.off_time, 'off_at', ra.off_at,
      'race_name', ra.race_name, 'meta', ra.meta,
      'runners', (select jsonb_agg(jsonb_build_object(
          'cloth', ru.cloth, 'horse', ru.horse, 'jockey', ru.jockey, 'trainer', ru.trainer,
          'official_rating', ru.official_rating, 'forecast', ru.forecast, 'live_price', ru.live_price,
          'non_runner', ru.non_runner, 'finish_pos', ru.finish_pos, 'finish_code', ru.finish_code) order by ru.cloth)
        from shortlister.runners ru where ru.race_id = ra.race_id)
    ) order by ra.off_at nulls last, ra.off_time)
    from shortlister.races ra where ra.race_date = p_race_date), '[]'::jsonb))
  where auth.uid() is not null
    and p_race_date between (now() at time zone 'Europe/London')::date - 14 and (now() at time zone 'Europe/London')::date;
$$;
revoke all on function public.shortlister_day_prices(date) from public, anon;
grant execute on function public.shortlister_day_prices(date) to authenticated, service_role;
