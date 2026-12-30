-- Fallers, pulled up and the rest on past results. finish_pos only holds a number,
-- so the results job dropped every letter the feed sent. They go in finish_code:
-- PU, F, UR, BD, RO, REF, SU..., or NR for a horse the feed's result leaves out.
alter table shortlister.runners add column if not exists finish_code text;

do $mig$
declare
  o oid := 'public.shortlister_sync_results(date,jsonb)'::regprocedure;
  a text := pg_get_functiondef(o);
  d text;
  b text;
  p oid := 'public.shortlister_day_preview(date)'::regprocedure;
begin
  if position('finish_code' in a) = 0 then
    -- 1. keep the letters
    b := replace(a, 'if v_pos is null then continue; end if;', $x$if v_pos is null then
        if r_runner.position_raw ~ '[A-Za-z]' then
          update shortlister.runners set finish_code = upper(left(trim(r_runner.position_raw), 5))
          where race_id = r_race.race_id
            and regexp_replace(lower(regexp_replace(horse, '\([^)]*\)', '', 'g')), '[^a-z0-9]', '', 'g')
              = regexp_replace(lower(regexp_replace(r_runner.horse, '\([^)]*\)', '', 'g')), '[^a-z0-9]', '', 'g');
        end if;
        continue;
      end if;$x$);
    if b = a then raise exception 'letters: no place found'; end if;
    -- 2. match names whatever the punctuation (Hermino AA finished 4th and was missed)
    d := replace(b, $x$and lower(trim(regexp_replace(horse, '\([^)]*\)', '', 'g')))
          = lower(trim(regexp_replace(r_runner.horse, '\([^)]*\)', '', 'g')))$x$, $x$and regexp_replace(lower(regexp_replace(horse, '\([^)]*\)', '', 'g')), '[^a-z0-9]', '', 'g')
          = regexp_replace(lower(regexp_replace(r_runner.horse, '\([^)]*\)', '', 'g')), '[^a-z0-9]', '', 'g')$x$);
    if d = b then raise exception 'names: no place found'; end if;
    b := d;
    -- 3. a horse missing from a full result didn't run. Only when every horse in the
    --    result was matched, so a name that didn't match is never called a non-runner
    d := replace(b, '  insert into shortlister.results (race_id, placings, source, recorded_at)', $x$  update shortlister.runners ru set finish_code = 'NR'
  from _match m
  where ru.race_id = m.race_id and ru.finish_pos is null and ru.finish_code is null
    and exists (select 1 from _finish f where f.race_id = m.race_id)
    and not exists (select 1 from jsonb_array_elements(m.api_race->'runners') rn
      where regexp_replace(lower(regexp_replace(rn->>'horse', '\([^)]*\)', '', 'g')), '[^a-z0-9]', '', 'g') = regexp_replace(lower(regexp_replace(ru.horse, '\([^)]*\)', '', 'g')), '[^a-z0-9]', '', 'g'))
    and not exists (select 1 from jsonb_array_elements(m.api_race->'runners') rn
      where not exists (select 1 from shortlister.runners r2 where r2.race_id = m.race_id
        and regexp_replace(lower(regexp_replace(r2.horse, '\([^)]*\)', '', 'g')), '[^a-z0-9]', '', 'g') = regexp_replace(lower(regexp_replace(rn->>'horse', '\([^)]*\)', '', 'g')), '[^a-z0-9]', '', 'g')));

  insert into shortlister.results (race_id, placings, source, recorded_at)$x$);
    if d = b then raise exception 'non-runners: no place found'; end if;
    execute d;
  end if;

  a := pg_get_functiondef(p);
  if position('finish_code' in a) = 0 then
    d := replace(a, '''finish_pos'', ru.finish_pos,', '''finish_pos'', ru.finish_pos, ''finish_code'', ru.finish_code,');
    if d = a then raise exception 'preview: no place found'; end if;
    execute d;
  end if;
end $mig$;

-- 29 December, filled in from the published results
update shortlister.runners ru set finish_code = v.code
from (values
  ('Royal March','PU'),
  ('Biscuit Billy','PU'),
  ('Ruby Island','PU'),
  ('All Well And Good','PU'),
  ('Ki Woo','PU'),
  ('Klic Boum','PU'),
  ('Aj''s Diamond','PU'),
  ('Love Sonnet','PU'),
  ('Rula Bula','PU'),
  ('Lord Byron','PU'),
  ('Stick To The Board','PU'),
  ('West Hill Verde','PU'),
  ('Green Hope','PU'),
  ('Zillow','PU'),
  ('Newbawn Lady','PU'),
  ('Westmoreland Star','PU'),
  ('Charismatic Kid','PU'),
  ('Raglan Road','PU'),
  ('Kish Bank','PU'),
  ('Rising Dust','PU'),
  ('Illtakehimmyself','PU'),
  ('Onethreefivenotout','PU'),
  ('The Passing Wife','PU'),
  ('Champagne Kid','PU'),
  ('Mister Pessimistic','PU'),
  ('Ifiwerearichman','PU'),
  ('Tinto De Verano','PU'),
  ('Liscolman','PU'),
  ('Seventy Eight Team','PU'),
  ('Jackmoon','PU'),
  ('Is Charlie Around','PU'),
  ('Buddy Holly','PU'),
  ('Kingkong Ciergues','PU'),
  ('Castle Garden','PU'),
  ('Itaintmebabe','PU'),
  ('Rockon Henry','PU'),
  ('Bloomhill','PU'),
  ('Awordinyourear','PU'),
  ('Hakensack','PU'),
  ('Not So Proper','PU'),
  ('The Stags','PU'),
  ('Afondou','PU'),
  ('Its My Party','PU'),
  ('An Capaill Oir','PU'),
  ('Its My Twist','PU'),
  ('Maganey','PU'),
  ('The Poitin Maker','PU'),
  ('Frankies Fortune','F'),
  ('Sleedagh','F'),
  ('Southfield Finale','F'),
  ('I''m A Lumberjack','F'),
  ('Castlewarden West','F'),
  ('Fort Dino','F'),
  ('Miss Doyenne','F'),
  ('Minella Sixo','F'),
  ('Cadoudal Saint','F'),
  ('Thetownilovedsowel','F'),
  ('Humble Brag','F'),
  ('Shotgun Jack','F'),
  ('Coffeys Forge','F'),
  ('Only A Dollar','F'),
  ('Madison Twist','F'),
  ('Tom Cody','UR'),
  ('Rob Roy Macgregor','UR'),
  ('Ridin Solo','UR'),
  ('Downings Bay','UR'),
  ('Mahon''s Party','UR'),
  ('Daily Present','UR'),
  ('Hunt Away','UR'),
  ('Dinner Dance','UR'),
  ('Green Splendour','SU'),
  ('Trinity Street','NR'),
  ('Minella Missile','NR'),
  ('Diamond Ri','NR'),
  ('Jipcot','NR'),
  ('Calimystic','NR'),
  ('Shannon Royale','NR'),
  ('Minella Premier','NR'),
  ('Thehardandthewild','NR'),
  ('Hardy Stuff','NR'),
  ('Tomahawk Juke','NR'),
  ('Menez Are','NR')
) v(horse, code)
where ru.race_id like '2026-12-29|%' and ru.horse = v.horse and ru.finish_pos is null;
update shortlister.runners set finish_pos = 4 where race_id = '2026-12-29|1.37' and horse = 'Hermino Aa' and finish_pos is null;
update shortlister.results set placings = (select array_agg(cloth order by finish_pos) from shortlister.runners where race_id = '2026-12-29|1.37' and finish_pos <= 4)
where race_id = '2026-12-29|1.37';

-- Earlier days: the ones a Knockout or shortlist pick already recorded
update shortlister.runners ru set finish_code = upper(p.position)
from public.race_picks p join shortlister.races ra on ra.race_date = p.race_date
where ru.race_id = ra.race_id and ru.finish_pos is null and ru.finish_code is null
  and p.position ~ '^[A-Za-z]+$' and jsonb_array_length(to_jsonb(p.horses)) = 1
  and lower(ru.horse) = lower(to_jsonb(p.horses)->>0);
