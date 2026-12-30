-- Yesterday's results in Races: sends each runner's finish_pos, and the race's own
-- line (trip, class, going), with a day's cards. Two fields added, nothing else changes.
do $$
declare
  o oid := 'public.shortlister_day_preview(date)'::regprocedure;
  a text := pg_get_functiondef(o);
  d text := a;
begin
  if position('''finish_pos''' in a) = 0 then
    d := replace(replace(a, '''note'', ru.note,', '''note'', ru.note, ''finish_pos'', ru.finish_pos,'),
      '''race_name'', ra.race_name,', '''race_name'', ra.race_name, ''meta'', ra.meta,');
    if position('''finish_pos''' in d) = 0 or position('''meta''' in d) = 0 then raise exception 'no place found'; end if;
    execute d;
  end if;
end $$;
