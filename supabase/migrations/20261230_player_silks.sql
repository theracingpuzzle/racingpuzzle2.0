-- Each person's league silks: set patterns and colours only, so nothing typed
-- can be saved here. The lists match SK_PATS and SK_COLS in js/silks-nu.js.
create table public.player_silks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  silk text not null constraint player_silks_known check (
    silk ~ '^(plain|star|hoops|stripes|spots|sash|crossbelts|chevron|diamond|halved|quartered|check)\.(white|black|grey|red|maroon|pink|orange|yellow|green|darkgreen|lightblue|blue|navy|purple|mauve|brown)\.(white|black|grey|red|maroon|pink|orange|yellow|green|darkgreen|lightblue|blue|navy|purple|mauve|brown)-(plain|hoops|armlets|stars|spots)\.(white|black|grey|red|maroon|pink|orange|yellow|green|darkgreen|lightblue|blue|navy|purple|mauve|brown)\.(white|black|grey|red|maroon|pink|orange|yellow|green|darkgreen|lightblue|blue|navy|purple|mauve|brown)-(plain|star|hoops|quartered|spots)\.(white|black|grey|red|maroon|pink|orange|yellow|green|darkgreen|lightblue|blue|navy|purple|mauve|brown)\.(white|black|grey|red|maroon|pink|orange|yellow|green|darkgreen|lightblue|blue|navy|purple|mauve|brown)$'),
  updated_at timestamptz not null default now()
);
alter table public.player_silks enable row level security;
revoke all on public.player_silks from anon, authenticated;
grant select, insert, update, delete on public.player_silks to authenticated;

-- Your own, and anyone you share a league with. league_members only lets you
-- see the members of leagues you are in, so this can't reach further.
create policy "read silks in my leagues" on public.player_silks for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.league_members m where m.user_id = player_silks.user_id::text));
create policy "save my silks" on public.player_silks for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change my silks" on public.player_silks for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove my silks" on public.player_silks for delete to authenticated using (user_id = (select auth.uid()));
create index if not exists league_members_user_id_idx on public.league_members (user_id);
