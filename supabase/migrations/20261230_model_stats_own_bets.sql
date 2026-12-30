-- The Model page counted every follower's copy of the model's bets as well as the
-- model's own, so its bets, profit and graph were too high from 22 December. It
-- also showed the whole virtual bank, which a virtual bet of your own would move.
-- Now both come from the model's own bets alone.
do $mig$
declare
  p oid := 'public.shortlister_model_stats(text,text,boolean,text)'::regprocedure;
  a text := pg_get_functiondef(p);
  u text := (regexp_match(a, 'user_id = (''[0-9a-f-]{36}'')'))[1];
  d text;
  b text;
begin
  if u is null then raise exception 'account: not found'; end if;
  if position('b.user_id = ' in a) > 0 then return; end if;
  b := replace(a, 'where lower(b.source)=''model'' and b.is_virtual = true', 'where b.user_id = ' || u || ' and lower(b.source)=''model'' and b.is_virtual = true');
  if b = a then raise exception 'bets: no place found'; end if;
  d := replace(b, '(select virtual_current from public.bank where user_id = ' || u || ')',
    '(select round(virtual_start + coalesce((select sum(coalesce(m.returns,0) - m.stake) from public.bets m'
    || ' where m.user_id = ' || u || ' and m.is_virtual and m.shortlister_race_id is not null'
    || ' and m.result in (''win'',''loss'',''place'',''unplaced'')), 0), 2) from public.bank where user_id = ' || u || ')');
  if d = b then raise exception 'bank: no place found'; end if;
  execute d;
end $mig$;

-- A published non-runner is a void bet. Until now only a horse marked out on the
-- card was, so Diamond Ri (29 December) went down as a £7.50 loss.
do $mig$
declare
  p oid := 'shortlister.settle_model_bets(date)'::regprocedure;
  a text := pg_get_functiondef(p);
  d text;
begin
  if position('finish_code' in a) > 0 then return; end if;
  d := replace(a, 'ru.finish_pos, ru.non_runner,', 'ru.finish_pos, (ru.non_runner or coalesce(ru.finish_code, '''') = ''NR'') as non_runner,');
  if d = a then raise exception 'settle: no place found'; end if;
  execute d;
end $mig$;

update public.bets b set result = 'nr', returns = b.stake, finish_position = null
from shortlister.runners ru
where ru.race_id = b.shortlister_race_id and ru.cloth = b.shortlister_cloth
  and ru.finish_code = 'NR' and b.is_virtual and lower(b.source) = 'model' and b.result in ('loss', 'unplaced');
