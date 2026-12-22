-- Accounts that get their own copy of the shortlister model's virtual bets.
-- Bets only: the model's league picks, league settling and stats all stay on
-- the model's own account and never read this table.
create table if not exists shortlister.model_followers (
  user_id    text primary key references public.profiles(id) on delete cascade,
  from_date  date not null default current_date,
  created_at timestamptz not null default now()
);
alter table shortlister.model_followers enable row level security;

-- Copies the model's bets for p_race_date and the week before it (null: every
-- date) to each follower. Safe to repeat. The week lets it put back a copy an
-- open app overwrote or removed when it saved older data. A copy is only
-- updated while it's still pending, so a follower's own edits are kept.
create or replace function shortlister.copy_model_bets(p_race_date date default null)
returns int language plpgsql security definer set search_path to 'public', 'shortlister' as $function$
declare
  v_model constant text := '0c3b4d3d-5380-4cfe-9485-e4cafa1ca03f';
  n int;
begin
  insert into public.bets as c (id, user_id, bet_date, horse, track, race_time, jockey, trainer,
    odds, odds_display, stake, bet_type, source, result, returns, bet_banked, is_virtual, finish_position,
    model_version, shortlister_race_id, shortlister_cloth, ev, kelly_pct, settled_at, race_type, created_at)
  select b.id || '_f' || left(md5(f.user_id), 8), f.user_id, b.bet_date, b.horse, b.track, b.race_time, b.jockey, b.trainer,
    b.odds, b.odds_display, b.stake, b.bet_type, b.source, b.result, b.returns, false, true, b.finish_position,
    b.model_version, b.shortlister_race_id, b.shortlister_cloth, b.ev, b.kelly_pct, b.settled_at, b.race_type, b.created_at
  from public.bets b
  cross join shortlister.model_followers f
  where b.user_id = v_model and f.user_id <> v_model
    and b.is_virtual and lower(b.source) = 'model' and b.shortlister_race_id is not null
    and b.bet_date >= f.from_date
    and (p_race_date is null or b.bet_date between p_race_date - 7 and p_race_date)
  on conflict (id) do update
    set result = excluded.result, returns = excluded.returns,
        finish_position = excluded.finish_position, settled_at = excluded.settled_at
    where c.result = 'pending' and excluded.result <> 'pending';
  get diagnostics n = row_count;
  return n;
exception when others then
  -- never let copying stop the model's own bets being placed or settled
  raise warning 'copy_model_bets: %', sqlerrm;
  return -1;
end $function$;
revoke all on function shortlister.copy_model_bets(date) from public, anon, authenticated;

-- Copy after the model places its bets and after it settles them. Each edit
-- must find its line exactly once or the whole migration stops.
do $do$
declare
  d text; a text;
begin
  d := pg_get_functiondef('public.shortlister_place_bets(date)'::regprocedure);
  a := '  v_league_result := public.shortlister_submit_league_picks(p_race_date);';
  if position('copy_model_bets' in d) = 0 then
    if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'place_bets has changed'; end if;
    execute replace(d, a, '  perform shortlister.copy_model_bets(p_race_date);' || chr(10) || a);
  end if;

  d := pg_get_functiondef('shortlister.settle_model_bets(date)'::regprocedure);
  a := '  return jsonb_build_object(''settled'', n, ''bank_delta'', delta);';
  if position('copy_model_bets' in d) = 0 then
    if (length(d) - length(replace(d, a, ''))) <> length(a) then raise exception 'settle_model_bets has changed'; end if;
    execute replace(d, a, '  perform shortlister.copy_model_bets(p_race_date);' || chr(10) || a);
  end if;
end $do$;
