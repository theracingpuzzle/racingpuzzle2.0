-- The horse you land on in a Knockout or at the end of a shortlist, for the
-- "My picks" page in Stats. The app writes a row before the off (js/picks.js);
-- functions/push-alerts fills in the result.
create table if not exists public.race_picks (
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id           text not null check (length(id) <= 200),        -- date|course|time|kind
  race_date    date not null,
  course       text not null check (length(course) <= 80),
  race_time    text not null check (race_time ~ '^\d{2}:\d{2}$'),
  race_name    text check (length(race_name) <= 300),
  kind         text not null check (kind in ('knockout', 'shortlist')),
  horses       text[] not null check (cardinality(horses) between 1 and 40), -- more than one: a shortlist that stopped early
  beat         smallint,                                         -- Knockout: how many in a row it beat
  odds         numeric check (odds > 1),                         -- price when picked, else the starting price
  odds_display text check (length(odds_display) <= 20),
  picked_at    timestamptz not null default now(),
  status       text not null default 'pending' check (status in ('pending', 'done', 'void', 'none')), -- none: no result ever came
  position     text check (length(position) <= 10),
  won          boolean,                                          -- one of the horses won
  winner       text check (length(winner) <= 120),
  field        smallint,
  primary key (user_id, id)
);
create index if not exists race_picks_pending on public.race_picks (race_date) where status = 'pending';
alter table public.race_picks enable row level security;
revoke all on public.race_picks from anon, authenticated;
grant select, insert, update, delete on public.race_picks to authenticated;
create policy "own picks" on public.race_picks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
