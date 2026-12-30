-- The bank graph left out finished bets with no settled time saved. Order it by
-- when each race went off instead, which every bet has.
do $mig$
declare
  p oid := 'public.shortlister_model_stats(text,text,boolean,text)'::regprocedure;
  a text := pg_get_functiondef(p);
  b text;
  d text;
begin
  if position('ran_at' in a) > 0 then return; end if;
  b := replace(a, 'ru.model_chance, ru.market_chance, ru.sp_dec, ru.finish_pos', 'ru.model_chance, ru.market_chance, ru.sp_dec, ru.finish_pos, coalesce(ra.off_at, b.settled_at) as ran_at');
  if b = a then raise exception 'base: no place found'; end if;
  d := replace(b, 'select settled_at, race_id, cloth, horse, stake', 'select ran_at, race_id, cloth, horse, stake');
  if d = b then raise exception 'events: no place found'; end if;
  b := replace(d, 'over (order by settled_at, race_id, cloth)', 'over (order by ran_at, race_id, cloth)');
  if b = d then raise exception 'running total: no place found'; end if;
  d := replace(b, 'from settled where settled_at is not null', 'from settled where ran_at is not null');
  if d = b then raise exception 'filter: no place found'; end if;
  b := replace(d, '''at'', settled_at,', '''at'', ran_at,');
  if b = d then raise exception 'at: no place found'; end if;
  d := replace(b, ') order by settled_at) from bank_events', ') order by ran_at, race_id, cloth) from bank_events');
  if d = b then raise exception 'series: no place found'; end if;
  execute d;
end $mig$;
