-- Leagues are typed by other people and anyone signed in can write to the
-- database without the app, so it refuses anything that could be code.
-- _lgClean in js/leagues.js checks the same things on the way back out.
alter table public.leagues
  add constraint leagues_safe_text check (
    id ~ '^[A-Za-z0-9_-]{1,64}$' and invite_code ~ '^[A-Z0-9]{4,12}$'
    and length(name) between 1 and 60 and name !~ '[<>"`\\]'
    and scoring in ('stakes', 'wins')
    and (pick_days is null or pick_days ~ '^[a-z]{3}(,[a-z]{3}){0,6}$'));
alter table public.league_members
  add constraint league_members_safe_text check (
    id ~ '^[A-Za-z0-9_-]{1,64}$' and length(display_name) between 1 and 40 and display_name !~ '[<>"`\\]');
alter table public.league_picks
  add constraint league_picks_safe_text check (
    id ~ '^[A-Za-z0-9_-]{1,64}$'
    and length(horse) between 1 and 80 and horse !~ '[<>"`\\]'
    and (course is null or (length(course) <= 60 and course !~ '[<>"`\\]'))
    and (race_time is null or race_time ~ '^(\d{1,2}[:.]\d{2})?$')
    and (odds_display is null or odds_display ~ '^[A-Za-z0-9/. +-]{0,20}$')
    and (result is null or result in ('pending', 'win', 'loss', 'void')));
alter table public.league_activity
  add constraint league_activity_safe_text check (
    id ~ '^[A-Za-z0-9_-]{1,64}$' and (pick_id is null or pick_id ~ '^[A-Za-z0-9_-]{1,64}$')
    and (display_name is null or length(display_name) <= 40) and (message is null or length(message) <= 400)
    and (type is null or type ~ '^[a-z_]{1,30}$') and (emoji is null or (length(emoji) <= 8 and emoji !~ '[<>"''`\\&]')));
alter table public.league_reactions
  add constraint league_reactions_safe_text check (
    id ~ '^[A-Za-z0-9_-]{1,64}$' and pick_id ~ '^[A-Za-z0-9_-]{1,64}$'
    and (display_name is null or length(display_name) <= 40) and length(emoji) <= 8 and emoji !~ '[<>"''`\\&]');

-- A community league is shown to everyone, so only the account that runs them
-- can make one. Any account could before.
drop policy leagues_insert on public.leagues;
create policy leagues_insert on public.leagues for insert with check (
  created_by = (select auth.uid())::text
  and (not coalesce(is_community, false) or (select auth.uid()) = '0c3b4d3d-5380-4cfe-9485-e4cafa1ca03f'::uuid));
drop policy leagues_update on public.leagues;
create policy leagues_update on public.leagues for update
  using (created_by = (select auth.uid())::text)
  with check (created_by = (select auth.uid())::text
    and (not coalesce(is_community, false) or (select auth.uid()) = '0c3b4d3d-5380-4cfe-9485-e4cafa1ca03f'::uuid));
