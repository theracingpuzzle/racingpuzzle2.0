# Supabase Edge Functions — Deploy Guide

## Prerequisites

Install the Supabase CLI (if not already):
```bash
brew install supabase/tap/supabase
```

Login and link to your project:
```bash
supabase login
supabase link --project-ref <your-project-ref>
```

Your project ref is the string in your Supabase URL:
`https://XXXXXXXXXXXXXXXX.supabase.co` → project ref = `XXXXXXXXXXXXXXXX`

---

## delete-user

Deletes a user's auth record from Supabase Auth using the service role key.
Data rows are deleted by the function too (belt-and-braces alongside the client-side deletion).

### Deploy

```bash
supabase functions deploy delete-user --no-verify-jwt
```

The `--no-verify-jwt` flag is needed because the function verifies the JWT manually
(so it can extract the user ID from the token).

### Environment variables

The function automatically has access to:
- `SUPABASE_URL` — your project URL
- `SUPABASE_ANON_KEY` — anon key
- `SUPABASE_SERVICE_ROLE_KEY` — service role key (needed for auth.admin.deleteUser)

These are injected automatically by Supabase for all Edge Functions — no manual setup needed.

### Test

After deploying, test it with:
```bash
curl -X POST https://<project-ref>.supabase.co/functions/v1/delete-user \
  -H "Authorization: Bearer <a valid user JWT>" \
  -H "Content-Type: application/json"
```

A successful response:
```json
{ "success": true }
```

### How the client uses it

In `js/legal.js`, `authDeleteAccount()` calls:
```
POST /functions/v1/delete-user
Authorization: Bearer <user JWT>
```

If the function returns 404 (not yet deployed), it falls back to client-side
data deletion + sign out automatically — so the app works either way.

---

---

## shortlister-stats / shortlister-sync-results

Serve stats for, and settle, the Race Day Bet Shortlister model's own virtual
bets. These live in `public.bets` (`source='Model'`, `is_virtual=true`,
`user_id='0c3b4d3d-5380-4cfe-9485-e4cafa1ca03f'` — the app's own `bets` table,
not a separate shortlister-only one), with `ev`/`kelly_pct`/`model_version`/
`shortlister_race_id`/`shortlister_cloth` added as extra columns to tie each
bet back to its match in the private `shortlister` schema (races/runners/
results — course+time+horse matching, calibration, etc. all still live there
and stay off PostgREST's exposed-schema list). Both functions are locked to
two hardcoded owner user ids (`dan.hill7@
hotmail.com` and `theracingpuzzle@gmail.com`) checked via `auth.getUser()`,
since `verify_jwt` only proves *some* valid session on this multi-user project.

`shortlister` is deliberately not on PostgREST's exposed-schema list, so these
functions never call `.from()`/`.rpc()` against it directly — they call two
`public`-schema RPC wrappers instead (`shortlister_model_stats`,
`shortlister_sync_results`, from migration `shortlister_public_rpc_wrappers`),
which are themselves granted to `service_role` only. All the actual matching/
aggregation SQL lives in those functions and in `shortlister.model_stats()` —
see migrations `shortlister_model_stats_fn*` and `shortlister_public_rpc_wrappers`
(applied directly to the live project; this repo doesn't track migrations
locally yet).

### Deploy

```bash
supabase functions deploy shortlister-stats
supabase functions deploy shortlister-sync-results
```

Both keep default JWT verification (no `--no-verify-jwt`) — they still do
their own owner-id check on top of that.

### How the client uses them

`js/model.js`'s owner-only Settings tab calls `shortlister-stats` to render
the Model tab, and would call `shortlister-sync-results` to settle a day's
bets once results are in (not yet wired to a button — currently triggered
manually via the Supabase dashboard/SQL).

---

## shortlister_submit_league_picks (DB function, no edge function)

Auto-submits the model's single highest-EV virtual bet for a race day as
that day's pick in every Community League (`public.leagues.is_community =
true`), under the model's own account (`0c3b4d3d-5380-4cfe-9485-e4cafa1ca03f`
— already a `league_members` row in existing community leagues; the function
inserts one for any new community league it hasn't joined yet).

Not a standalone cron/edge function — `shortlister_place_bets(p_race_date)`
calls it directly at the end of its own run, so it fires automatically
whenever that function places/updates a day's bets, with no new scheduling.
Safe to re-run for the same date (e.g. as more of the day's races get
decided): it recomputes the best bet so far and can upgrade to it, but only
ever replaces a row it created itself (`league_picks.source = 'model'`),
never a pick a human made manually under the same account.

Respects each community league's own `pick_days`/`end_date` the same way the
manual "Pick for League" button does. Settlement of these picks still goes
through the existing client-side `lgSyncResults()` (`js/today.js`) — same as
every other league pick — so it resolves once any logged-in user's browser
loads that day's results, not purely server-side.

Also writes a `public.league_activity` row (`type='pick_made'`, same message
format the client's own `lgWriteActivity()` uses) whenever the picked horse
actually changes from what was there before — so the auto-pick shows up in
a league's Activity feed like any human pick, without spamming a fresh entry
every time this re-runs for a day whose pick hasn't moved (migration
`shortlister_league_pick_writes_activity`).

Applied directly to the live project (migrations
`model_auto_submits_community_league_pick` and
`shortlister_league_pick_writes_activity`; this repo doesn't track
migrations locally yet, same as the shortlister functions above).

---

## shortlister-race-analysis — live non-runner flagging

`shortlister.runners.non_runner` was only ever set once, when the model
first built the day's card — nothing updated it if a horse was withdrawn
afterward, so `shortlister.current_chances()` (the live Model/Market/EV
re-blend used by the racecard strip and chart) kept counting a withdrawn
horse in the market when another runner's live price got saved.

Fixed without a new sync job: the client already knows a runner's current
NR status in real time from the Racing API's own racecard feed (it's what
renders the "NR" chip), so `rcSwEnhanceWithAnalysis()` (`js/racecards.js`)
now sends that list as `nr_horses` on every `shortlister-race-analysis`
call. The RPC (`public.shortlister_race_analysis`, rewritten as plpgsql in
migration `shortlister_race_analysis_flag_then_select_separately` — the
first attempt used a single SQL statement with a data-modifying CTE, which
doesn't work: a sibling CTE's `UPDATE` isn't visible to the main `SELECT`
in the same statement, both read the same pre-statement snapshot) flags
any matching `shortlister.runners` rows as `non_runner = true` before
computing the response, so every subsequent chance/EV recompute for that
race — including ones triggered by someone else saving a live price —
sees the field as it actually stands today.

No deploy needed beyond the existing `shortlister-race-analysis` function
(already redeployed to pick up the `p_nr_horses` passthrough); the matching
logic lives entirely in the DB function, applied directly to the live
project.

---

## shortlister-bet-explanation

Powers "Why The Model Picked This" in the bet edit modal (`js/dashboard.js`
`_openModal`/`_mdlShowBetExplanation`) — shown only for virtual bets with
`source` matching `/model/i` (the shortlister places these as `'Model'`,
capital M). Looks up the ratings/chances behind the pick (official rating,
RPR best/last, topspeed, spotlight score, model score, model/market chance)
from `shortlister.runners`, keyed by the `shortlister_race_id`/
`shortlister_cloth` already stored on the `public.bets` row
(`shortlister_bet_explanation(p_race_id, p_cloth)` RPC, migration
`shortlister_bet_explanation_rpc`). The bet's own `ev` and odds are read
straight off the bet row client-side — no need to recompute those.

```bash
supabase functions deploy shortlister-bet-explanation
```

Keeps default JWT verification — does its own owner-id check on top, same
pattern as the rest of the shortlister functions.

### How the client uses it

`js/supabase.js`'s bet-load mapping now carries `ev`/`shortlisterRaceId`/
`shortlisterCloth` through onto `D.vBank.bets` entries (read-only — omitting
them from `_syncBets`'s upsert payload is safe, since PostgREST's
merge-duplicates upsert only touches columns actually submitted). Opening a
virtual bet with those fields set calls this function with
`{race_id, cloth}` and renders the response as a short explanation sentence
plus a line of the underlying ratings.

---

## Adding more functions

Create a new folder under `supabase/functions/<function-name>/` with an `index.ts`,
then deploy with `supabase functions deploy <function-name>`.
