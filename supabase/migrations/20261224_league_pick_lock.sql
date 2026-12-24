-- A league pick is locked once its race goes off: members can't add, change or
-- remove it, and never set the result themselves (functions/push-alerts does).
-- The league's creator can still correct a price or result.

-- Minutes after midnight, UK time. Same rule as timeToMins in js/utils.js:
-- before 9:30 is the afternoon, unless it's written 02:50 or it's Sha Tin.
create or replace function public.league_pick_mins(p_time text, p_course text)
returns integer language sql immutable set search_path = '' as $$
  select case when p[1] is null then null
    when p[1]::int * 60 + p[2]::int < 570 and p[1] !~ '^0\d' and coalesce(p_course, '') !~* 'sha.tin'
      then p[1]::int * 60 + p[2]::int + 720
    else p[1]::int * 60 + p[2]::int end
  from (select regexp_match(trim(coalesce(p_time, '')), '^(\d{1,2})[:.](\d{2})') p) x;
$$;

create or replace function public.league_pick_off(p_date date, p_time text, p_course text)
returns boolean language sql stable set search_path = '' as $$
  select p_date < uk::date or (p_date = uk::date and coalesce(
    public.league_pick_mins(p_time, p_course) <= extract(hour from uk) * 60 + extract(minute from uk), false))
  from (select now() at time zone 'Europe/London' uk) x;
$$;

create or replace function public.league_pick_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Only people using the app. The server jobs, account deletion and removing a
  -- whole league all run as someone else.
  if current_user not in ('authenticated', 'anon') then
    return coalesce(new, old);
  end if;

  if tg_op = 'DELETE' then
    if coalesce(old.result, 'pending') <> 'pending' or public.league_pick_off(old.pick_date, old.race_time, old.course) then
      raise exception 'That race has gone off, so the pick is locked';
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
  end if;

  if public.league_pick_off(new.pick_date, new.race_time, new.course) then
    raise exception 'That race has gone off, so it''s too late to pick';
  end if;
  new.result := 'pending';
  new.returns := 0;
  return new;
end $$;

drop trigger if exists league_pick_guard on public.league_picks;
create trigger league_pick_guard before insert or update or delete on public.league_picks
  for each row execute function public.league_pick_guard();
