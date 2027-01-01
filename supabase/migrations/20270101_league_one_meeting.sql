-- Two league settings, both set by whoever runs it.
-- one_meeting: everyone picks from one course a day, one horse a race. The app
--   works out the course from the day's first pick.
-- hide_picks: a pick can't be read by anyone else until everyone in the league
--   has picked in that race, or it has gone off. Held here, not just on screen.
alter table public.leagues add column if not exists one_meeting boolean not null default false;
alter table public.leagues add column if not exists hide_picks boolean not null default false;

-- "Southwell (AW)" and "Southwell" are one course
create or replace function public.league_course_key(p_course text)
returns text language sql immutable set search_path = '' as $$
  select lower(trim(regexp_replace(coalesce(p_course, ''), '\([^)]*\)', '', 'g')));
$$;

-- Has everyone in the league picked in this race?
create or replace function public.league_race_all_in(p_league text, p_date date, p_course text, p_time text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.league_members m
    where m.league_id = p_league and not exists (
      select 1 from public.league_picks p
      where p.league_id = p_league and p.user_id = m.user_id and p.pick_date = p_date
        and public.league_course_key(p.course) = public.league_course_key(p_course)
        and public.league_pick_mins(p.race_time, p.course) = public.league_pick_mins(p_time, p_course)));
$$;

create or replace function public.league_pick_hidden(p_league text, p_date date, p_course text, p_time text, p_result text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_result, 'pending') = 'pending'
    and exists (select 1 from public.leagues l where l.id = p_league and l.hide_picks)
    and not public.league_pick_off(p_date, p_time, p_course)
    and not public.league_race_all_in(p_league, p_date, p_course, p_time);
$$;

-- Days gone by are checked first, so a long league stays quick to load
drop policy if exists lp_select on public.league_picks;
create policy lp_select on public.league_picks for select using (
  public.is_league_member(league_id, (select auth.uid())::text)
  and (user_id = (select auth.uid())::text
    or pick_date < (now() at time zone 'Europe/London')::date
    or not public.league_pick_hidden(league_id, pick_date, course, race_time, result)));

-- The activity feed names the horse
create or replace function public.league_pick_id_hidden(p_pick text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.league_picks p where p.id = p_pick
    and public.league_pick_hidden(p.league_id, p.pick_date, p.course, p.race_time, p.result));
$$;
drop policy if exists la_select on public.league_activity;
create policy la_select on public.league_activity for select using (
  public.is_league_member(league_id, (select auth.uid())::text)
  and (user_id = (select auth.uid())::text or type <> 'pick_made' or pick_id is null
    or not public.league_pick_id_hidden(pick_id)));

-- Who has a hidden pick and in which race, never the horse or its price
create or replace function public.league_hidden_picks(p_league text)
returns table (user_id text, pick_date date, course text, race_time text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.pick_date, p.course, p.race_time, p.created_at from public.league_picks p
  where p.league_id = p_league
    and public.is_league_member(p_league, (select auth.uid())::text)
    and p.user_id <> (select auth.uid())::text
    and p.pick_date >= (now() at time zone 'Europe/London')::date
    and public.league_pick_hidden(p.league_id, p.pick_date, p.course, p.race_time, p.result);
$$;
revoke all on function public.league_hidden_picks(text) from public, anon;
grant execute on function public.league_hidden_picks(text) to authenticated;
revoke all on function public.league_pick_id_hidden(text) from public;
revoke all on function public.league_pick_hidden(text, date, text, text, text) from public;
revoke all on function public.league_race_all_in(text, date, text, text) from public;
grant execute on function public.league_pick_id_hidden(text), public.league_pick_hidden(text, date, text, text, text),
  public.league_race_all_in(text, date, text, text) to anon, authenticated, service_role;

-- The same lock as 20261224_league_pick_lock.sql, and for these leagues:
-- one horse a race, and once everyone's in and can see the picks, no changing horse.
create or replace function public.league_pick_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  l record;
begin
  -- Only people using the app. The server jobs, account deletion and removing a
  -- whole league all run as someone else.
  if current_user not in ('authenticated', 'anon') then
    return coalesce(new, old);
  end if;
  select x.hide_picks, x.one_meeting into l from public.leagues x where x.id = coalesce(new.league_id, old.league_id);

  if tg_op = 'DELETE' then
    if coalesce(old.result, 'pending') <> 'pending' or public.league_pick_off(old.pick_date, old.race_time, old.course) then
      raise exception 'That race has gone off, so the pick is locked';
    end if;
    if l.hide_picks and public.league_race_all_in(old.league_id, old.pick_date, old.course, old.race_time)
       and (select count(*) from public.league_members m where m.league_id = old.league_id) > 1 then
      raise exception 'Everyone has picked in that race, so the picks are locked';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if (new.id, new.league_id, new.user_id, new.pick_date) is distinct from (old.id, old.league_id, old.user_id, old.pick_date) then
      raise exception 'That can''t be changed on a pick';
    end if;
    if coalesce(old.result, 'pending') <> 'pending' or public.league_pick_off(old.pick_date, old.race_time, old.course) then
      if not public.is_league_admin(old.league_id, (select auth.uid())::text) or new.horse is distinct from old.horse then
        raise exception 'That race has gone off, so the pick is locked';
      end if;
      return new;
    end if;
    if l.hide_picks and (new.horse, new.course, new.race_time) is distinct from (old.horse, old.course, old.race_time) then
      if old.user_id <> (select auth.uid())::text then
        raise exception 'Only they can change that pick';
      end if;
      if public.league_race_all_in(old.league_id, old.pick_date, old.course, old.race_time)
         and (select count(*) from public.league_members m where m.league_id = old.league_id) > 1 then
        raise exception 'Everyone has picked in that race, so the picks are locked';
      end if;
    end if;
  end if;

  if public.league_pick_off(new.pick_date, new.race_time, new.course) then
    raise exception 'That race has gone off, so it''s too late to pick';
  end if;
  if (l.hide_picks or l.one_meeting) and exists (
    select 1 from public.league_picks p
    where p.league_id = new.league_id and p.user_id = new.user_id and p.pick_date = new.pick_date and p.id <> new.id
      and public.league_course_key(p.course) = public.league_course_key(new.course)
      and public.league_pick_mins(p.race_time, p.course) = public.league_pick_mins(new.race_time, new.course)) then
    raise exception 'You already have a pick in that race';
  end if;
  new.result := 'pending';
  new.returns := 0;
  return new;
end $$;

-- Hidden picks can't be uncovered by turning the setting off for a minute
create or replace function public.league_rules_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.hide_picks and not new.hide_picks and exists (
    select 1 from public.league_picks p
    where p.league_id = old.id and p.pick_date >= (now() at time zone 'Europe/London')::date
      and p.user_id <> coalesce((select auth.uid())::text, '')
      and public.league_pick_hidden(p.league_id, p.pick_date, p.course, p.race_time, p.result)) then
    raise exception 'There are hidden picks still to run, so wait until those races have gone off';
  end if;
  return new;
end $$;
drop trigger if exists league_rules_guard on public.leagues;
create trigger league_rules_guard before update of hide_picks on public.leagues
  for each row execute function public.league_rules_guard();
revoke all on function public.league_rules_guard() from public, anon, authenticated;
