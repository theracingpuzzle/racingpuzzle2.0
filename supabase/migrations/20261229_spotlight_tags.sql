-- Up to three points from each horse's Spotlight comment, as keys from a fixed list
-- (_RC_SPOT_TAGS in racecards.js). The check keeps the comment itself out.
alter table shortlister.runners add column if not exists spotlight_tags text[];
alter table shortlister.runners add constraint spotlight_tags_known check (
  spotlight_tags is null or (cardinality(spotlight_tags) <= 3 and spotlight_tags <@ array['form','improving','unexposed','mark','drop','ground','trip','course','stable','jockey','fitter','form-no','mark-no','up','ground-no','trip-no','jumping','break','stable-no','inconsistent','prove']::text[])
);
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
    if position('''spotlight_tags''' in f.def) > 0 then n := n + 1; continue; end if;
    d := replace(f.def, '''spotlight_score'', ru.spotlight_score,', '''spotlight_score'', ru.spotlight_score, ''spotlight_tags'', ru.spotlight_tags,');
    if d = f.def then raise exception 'no place found in %', f.proname; end if;
    execute d;
    n := n + 1;
  end loop;
  if n <> 3 then raise exception 'expected 3 functions, changed %', n; end if;
end $$;
