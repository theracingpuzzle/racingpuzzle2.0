-- £1 level stakes at starting price on every horse the value rule picks, for the Worth a look card.
-- Only horses with a starting price count (sp_runners, sp_won, sp_pl), so it's never a forecast price.
alter table shortlister.value_record add column if not exists sp_runners integer not null default 0,
  add column if not exists sp_won integer not null default 0, add column if not exists sp_pl numeric not null default 0;
do $do$
declare d text; n text;
begin
  d := pg_get_functiondef('shortlister.refresh_value_record()'::regprocedure);
  n := replace(d, 'ru.price_dec, ru.finish_pos,', 'ru.price_dec, ru.sp_dec, ru.finish_pos,');
  n := replace(n, '(part, runners, won, expected)', '(part, runners, won, expected, sp_runners, sp_won, sp_pl)');
  n := replace(n, 'round(coalesce(sum(k.mk), 0), 1)', 'round(coalesce(sum(k.mk), 0), 1),
    count(*) filter (where k.sp_dec > 1), count(*) filter (where k.sp_dec > 1 and k.finish_pos = 1),
    round(coalesce(sum(case when k.finish_pos = 1 then k.sp_dec - 1 else -1 end) filter (where k.sp_dec > 1), 0), 2)');
  n := replace(n, 'expected = excluded.expected,', 'expected = excluded.expected, sp_runners = excluded.sp_runners, sp_won = excluded.sp_won, sp_pl = excluded.sp_pl,');
  if position('k.sp_dec - 1' in n) = 0 or position('excluded.sp_pl' in n) = 0 or position('ru.sp_dec' in n) = 0 or position('sp_won, sp_pl)' in n) = 0 then raise exception 'refresh_value_record: nothing swapped'; end if;
  execute n;
  d := pg_get_functiondef('public.shortlister_race_chances(text)'::regprocedure);
  n := replace(d, '''fair_price_dec'', fair_dec', '''since'', case when vn.value then (select jsonb_build_array(sp_runners, sp_won, sp_pl) from shortlister.value_record where part = ''since'') end,
    ''fair_price_dec'', fair_dec');
  if n = d then raise exception 'race_chances: nothing swapped'; end if;
  execute n;
end $do$;
select shortlister.refresh_value_record();
