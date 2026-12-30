-- Since 17 December nobody could start a league or join a community one. The app
-- asks for the new row back, and is_league_member can't see a row that is still
-- being saved, so the read was refused and the join with it. You can always read
-- your own membership.
alter policy lm_select on public.league_members
  using (user_id = (auth.uid())::text or is_league_member(league_id, (auth.uid())::text));
