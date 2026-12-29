-- Sends each runner's spotlight_score (1 its pick, 0.6 main danger, 0.3 mentioned
-- positively, 0 nothing) to the app with the race analysis and tomorrow's cards.
-- One field added to each function; nothing else about them changes.
do $$
declare
  f record;
  d text;
  n int := 0;
begin
  for f in
    select p.oid, p.proname, pg_get_functiondef(p.oid) def
    from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname in ('shortlister_race_analysis', 'shortlister_day_preview')
  loop
    if position('''spotlight_score''' in f.def) > 0 then n := n + 1; continue; end if;
    d := case f.proname
      when 'shortlister_race_analysis' then replace(f.def, '''days_off'', ru.days_off,', '''days_off'', ru.days_off, ''spotlight_score'', ru.spotlight_score,')
      else replace(f.def, '''note'', ru.note,', '''note'', ru.note, ''spotlight_score'', ru.spotlight_score,') end;
    if d = f.def then raise exception 'no place found in %', f.proname; end if;
    execute d;
    n := n + 1;
  end loop;
  if n <> 3 then raise exception 'expected 3 functions, changed %', n; end if;
end $$;
