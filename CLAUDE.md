# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

A single-page progressive web app (PWA) for horse racing bet tracking and analysis. No build step, no framework, no package manager — plain HTML/CSS/JS served directly from the filesystem or any static host. Open `index.html` in a browser to run it.

## Architecture

### JS Load Order (critical)
Scripts are loaded in this exact order in `index.html` and must stay that way:
```
config.js → state.js → utils.js → supabase.js → auth.js → racing-api.js →
racecards.js → knockout.js → prices-nu.js → value-nu.js → ui-shell.js → today.js → betting.js → rules.js →
dashboard.js → stats-nu.js → take-nu.js → picks.js → virtual.js → watchlist.js → review-nu.js → why-nu.js → fresh-nu.js → horse-nu.js → festivals-nu.js → back-nu.js → track-nu.js → checks-nu.js → coach.js → profile-nu.js → bank-nu.js →
coach-nu.js → guide-nu.js → morning-words.js → morning-nu.js → evening-nu.js → init.js
```
`init.js` is the entry point — it calls `authInit()` first, then `bootApp()` which calls `supaLoad()` then renders all cards. `auth.js` must come after `supabase.js` (uses `SUPA_URL`/`SUPA_ANON`) and before `init.js`.

### Auth
- Supabase JS client loaded via CDN (`@supabase/supabase-js@2`) — used only for session management
- `authInit()` in `auth.js` — checks for existing session on startup, sets `SUPA_USER_ID` and `window._rpAccessToken`
- `window._rpAccessToken` — the user's JWT, used by `_rpToken()` in `supabase.js` as the Bearer token in all REST calls
- Sessions persist in `localStorage` under key `rp-auth-session` and auto-refresh — users stay logged in indefinitely
- `claimPhone(uid, isNew)` in `state.js` runs before `supaLoad()` and empties the phone when a different person signs in, so nothing of the last person's syncs to them
- Login screen overlay (`#auth-overlay`) shown only when no session exists

### Global State
`D` in `state.js` is the single source of truth — a plain object persisted to `localStorage` under the key `SK` (`'racing-edge-v2'`). Shape:
- `D.bets` — real bet log
- `D.vBank.bets` — virtual bet log
- `D.bank` — `{start, current}` real bank
- `D.vBank` — `{start, current, bets}` virtual bank
- `D.watchlist`, `D.rules`, `D.dailyLog`, `D.reviews`, `D.impulse`
- `D.settings` — API keys, Racing API credentials, staking plan

`save()` (in `supabase.js`) = `saveLocal()` + debounced Supabase upsert. Always call `save()` after mutating `D`, never `saveLocal()` alone unless intentionally skipping remote sync.

### Dual Persistence
- **localStorage** — instant, offline-capable. Primary read path on boot.
- **Supabase** — remote sync via REST. `supaLoad()` pulls on boot and overwrites localStorage. `supaSync()` debounces writes (1500ms).

## Verified Supabase Schema

All tables confirmed against live DB export. **Never add columns to JS sync without adding them to the DB first.**

### `bank`
| Column | Type | Nullable |
|---|---|---|
| id | uuid PK | NO |
| user_id | text | NO |
| real_start | numeric | YES (default 0) |
| real_current | numeric | YES (default 0) |
| virtual_start | numeric | YES (default 500) |
| virtual_current | numeric | YES (default 500) |
| updated_at | timestamptz | YES |

### `bets`
Single table for real **and** virtual bets — distinguished by `is_virtual` boolean.
| Column | Type | Nullable |
|---|---|---|
| id | text PK | NO |
| user_id | text | NO |
| bet_date | date | NO |
| horse | text | NO |
| track | text | YES |
| race_time | text | YES |
| jockey | text | YES |
| trainer | text | YES |
| odds | numeric | YES |
| odds_display | text | YES |
| stake | numeric | NO |
| bet_type | text | YES (default 'win') |
| confidence | smallint | YES |
| source | text | YES |
| pre_notes | text | YES |
| post_notes | text | YES |
| checklist_score | smallint | YES (default 0) |
| result | text | YES |
| returns | numeric | YES (default 0) |
| bet_banked | boolean | YES (default false) |
| is_virtual | boolean | YES (default false) |
| race_facts | jsonb | YES: the race it was in. `d` discipline (aw/flat/hurdle/chase/bumper), `f` furlongs, `c` class ('' for none), `h` handicap, `n` runners |
| silk_url | text | YES: the horse's silks from that day's card (`betSilkKeep`); `betSilkImg(b)` draws them. The `keep_bet_silks` trigger keeps them when a save sends none and drops any link that isn't the feed's |
| created_at | timestamptz | YES |

### `bet_stats`
DB-level view/aggregate — **read only, never written by JS**.

### `daily_log`
| Column | Type | Nullable |
|---|---|---|
| id | uuid PK | NO |
| user_id | text | NO |
| log_date | date | NO |
| visited | boolean | YES |
| checked_in | boolean | YES |
| mood | text | YES (default 'neutral') |
| notes | text | YES |
| focus | text | YES |
| tracks | text[] | YES |
| created_at | timestamptz | YES |

### `horse_profiles`
| Column | Type | Nullable |
|---|---|---|
| id | text PK | NO |
| user_id | text | NO |
| horse | text | NO |
| trainer | text | YES |
| current_rating | text | YES |
| my_rating | text | YES |
| or_history | jsonb | YES (default []), oldest first |
| mr_history | jsonb | YES (default []), oldest first |
| reason | text | YES (default 'eye-catcher') |
| reason_note | text | YES |
| trainer_intel | text | YES |
| going_prefs | text[] | YES (default {}) |
| distance_pref | text | YES |
| track_pref | text | YES |
| surface | text | YES: the discipline, 'flat' or 'jumps' (shown as Discipline). All weather is a going, not a discipline |
| class_pref / field_size_pref / run_style | text | YES |
| conditions_notes | text | YES |
| track_status | text | YES: 'keep' or 'rest' from the weekly five, null if never chosen. Let go is `bet_readiness` = 'cold' |
| checked_at | date | YES: the day it was last kept, rested or let go |
| back_when | jsonb | YES: when you'd back it. `m` highest mark, `g` ground keys, `t` trip keys, `p` lowest price; null if never said. Keys are in `back-nu.js` |
| needs_review | boolean | YES (default false) |
| created_at | timestamptz | YES |
| updated_at | timestamptz | YES |

The `keep_horse_silks` trigger keeps `silk_url` when a save sends it blank, so an old copy on a phone can't wipe it. To clear one on purpose, drop the trigger for that change.

### `horse_reviews`
Post-race reviews linked to a horse profile. Synced by `_syncReviews()` in `supabase.js`.
| Column | Type | Nullable |
|---|---|---|
| id | text PK | NO |
| user_id | text | NO |
| profile_id | text | NO |
| date | date | YES |
| race_name | text | YES |
| course | text | YES |
| result | text | YES |
| position | text | YES |
| beaten_distance | text | YES |
| verdict | text | YES |
| mr_adjustment | integer | YES (default 0) |
| going_confirmed | text | YES |
| back_next_time | text | YES |
| notes | text | YES |
| source | text | YES (default 'manual') |
| race_class | text | YES: how good the race is (1-7, Group/Grade 1-3, Listed, 'No class' for Irish). Read with `_rvwLevelOf(r)` |
| race_kind | text | YES: what type (Handicap, Novice, Maiden...). Read with `_rvwKindOf(r)` |
| race_time / jockey / trainer / official_rating | text, smallint | YES: the run's time, people and mark (`r.time`, `r.jockey`, `r.trainer`, `r.or`). `_rvKeepOdds` fills them and the price from the day's record |
| created_at | timestamptz | YES |

> ⚠️ The JS reads `r.needs_review` from this table but **`needs_review` does not exist** in `horse_reviews` — it only exists on `horse_profiles`. The JS fallback `||false` masks this silently.

### `profile_observations`
Race observations attached to a profile. Synced by `_syncProfiles()`.
| Column | Type | Nullable |
|---|---|---|
| id | text PK | NO |
| profile_id | text | NO |
| user_id | text | NO |
| obs_date | date | YES |
| race_name | text | YES |
| track | text | YES |
| going | text | YES |
| result | text | YES |
| notes | text | YES |
| created_at | timestamptz | YES |

### `profile_race_results`
Exists in DB (`id`, `profile_id`, `user_id`, `result_date`, `track`) but is **not read or written by any JS code**. Likely a legacy or unused table.

### `profile_targets`
Race targets attached to a profile. Synced by `_syncProfiles()`.
| Column | Type | Nullable |
|---|---|---|
| id | text PK | NO |
| profile_id | text | NO |
| user_id | text | NO |
| race | text | YES |
| track | text | YES |
| target_date | date | YES |
| condition | text | YES |
| created_at | timestamptz | YES |

### `push_devices` / `push_cards` / `push_sent`
Alerts sent by the server. `push_devices` has one row per phone (endpoint PK, user_id uuid, p256dh, auth, paused, created_at, seen_at); the app writes it only through the `push_register` RPC. `push_cards` keeps today's racecards for the job, `push_sent` stops an alert going twice. `push_allowed` lists the accounts that get server alerts; everyone else stays on `push_subscriptions`, the old Cloudflare job's list.

### `race_picks`
The horse landed on in Knockout or a shortlist, one row per user, race and kind (PK user_id uuid + id text). The app (`js/picks.js`) writes it before the off; `functions/push-alerts` fills in status, position, won, winner and field. `horses` holds more than one name when a shortlist stopped early.

### `league_picks`
Settled by `functions/push-alerts` (`result` win/loss/void), never by the app. The `league_pick_guard` trigger locks a pick when its race goes off; only the league's creator can change its price or result after that.

### Inside a league
The new design's Today, Table, Results and player page are in `js/league-nu.js`; `leagues.js` loads and saves. Work out money with `_lgCalcScore`, never from `returns` (that includes the stake). `_lgOrder` gives places everywhere: level players share one, and anyone with no results is last with place 0. Every pick since the league began is loaded, 1,000 at a time (`_lgFetchAll`).

A day where anyone has two or more picks (`_lgIsMany`) is drawn differently in Today and Results: race by race with two players (`_lgRaces`), a card for each player with more (`_lgManyToday`, `_lgManyDay`). Picks have no reactions in the new design; `league_reactions` is only used by the classic one.

The price box on a league pick starts at the price typed on the racecard, else the forecast (`_nuPkFill`), and says when it's a forecast.

A beaten pick that came 2nd or 3rd gets a tag (`_lgPlTag`). `league_picks` only knows it lost, so `_lgPlaceOf` reads the place from today's results, else from the day's race record (the last 14 days, days whose cards were loaded).

`_lgWhereYouAre(l)` says where you are in a league today (`need`: 'pick', 'price' or ''); the leagues list, the switcher (`lgSwitch`) and the prices sheet (`lgPrices`) all come from it.

### Starting a league, and its options
`js/start-league-nu.js` (new design). A league's kind is two columns: `one_pick_a_day`, `one_meeting`, or neither. What's typed on Start a league is kept in `_lgCreateDraft`, so drawing the page again never loses it. League options saves each rule with `_loSave`; only the creator can change them, and scoring is fixed once the league has a pick.

### One meeting a day, and hidden picks
`leagues.one_meeting` and `leagues.hide_picks` (1 Jan 2027, switches in League options). `js/meeting-nu.js` draws both for the new design: the day's first pick that isn't on an abandoned race sets the course (`_lmFirst`), `_lmTodayTab` lists the races with picks side by side, `_lmRenderPick` picks race by race, and `_lgSavePick` checks the course again before saving. Hiding is done by the database (`lp_select`, `la_select`, `league_pick_hidden`): the app gets stand-ins with `hidden:true` and no horse from `rpc/league_hidden_picks`. In both kinds of league it allows one pick a race, and with hidden picks nobody can change horse once everyone is in. Never add a function or a message that gives a hidden horse away. Until the day has a meeting, `_lmCheck` asks the server every 10 seconds (and when the app comes back or Choose a meeting opens), so two people don't both get asked to choose.

### Invite links
`?join=CODE` is kept on the phone (`rp-invite`) until they join or go back. `_nuInviteShown` marks the join page as seen, so a reload in the next 10 minutes (a new version arriving) brings it up again and later ones don't. iPhones open links in Safari, never the Home Screen app, so the message gives the code too.

### `player_silks`
One row per person (user_id uuid PK, `silk` text): their league silks as a code of set patterns and colours, never typed text. Read with `skParse` in `js/silks-nu.js`. The `silk` check in the database lists every pattern and colour, so adding one needs a migration first.

### `rules` / `settings`
Simple key/value and ordered text rows — no complex schema.

## Known Schema Discrepancies
1. **`horse_reviews.needs_review`** — JS reads this field but it does not exist in the DB. Masked by `||false`. Safe to add the column or remove the read.
2. **`profile_race_results`** — table exists in DB but is completely unused by the JS. Do not write to it without understanding its purpose first.
3. **`bet_stats`** — likely a DB view. Never attempt to upsert/insert into it.

### External APIs
- **Racing API** — proxied through `https://racing-proxy.theracingpuzzle.workers.dev` (Cloudflare Worker). Credentials stored in `D.settings.racingCreds` (Supabase-synced) and cached in `localStorage` under `RACING_CREDS_KEY`. `callRacingAPI(endpoint, params)` in `racing-api.js` is the single call site. On the Basic plan (1 Jan 2027) it swaps `racecards/free` and `results/today/free` for the fuller lists (`_RA_FULL`), and falls back to the free ones. They add `silk_url` and `comment` (the feed's own pre-race note: it stopped sending Spotlight in June 2026) to each runner, and `sp`, `btn` to results. Many runners come with no comment, so `rcSay(r, field)` (`racecards.js`) gives one for every runner: the feed's, else a line made from the card's own facts. The feed never comments on non-handicap maidens and novices (its support, 1 Jan 2027; Standard is the same), so `_rcOwnLine` says more there: a first run with its breeding, one or two runs in full, its place on `performance_rating`, newcomers, first-time headgear. Facts only, and never the Racing Post's figures, as everyone sees it. `last_run` can hold another code, "258 (163F)": read it with `_rcLastRun`. Show the feed's comment live and don't save it. Odds, tip and verdict need the Standard plan.
- **Claude API** (Coach, horse reports, filling in from a screenshot): only the account in `canCoach()` (config.js) has them. `_coFetch` in `coach.js` calls `supabase/functions/coach`, which checks the login and holds the key (`ANTHROPIC_API_KEY`); until that key is set it answers 503 and the old Cloudflare route is used.
- **League rows are other people's typing**: `_lgClean` checks every row in `_lgFetch`; use `_lgEsc` in HTML and `_lgJs` inside an `onclick`. The database refuses the same characters.

### Alerts
`supabase/functions/push-alerts` runs every 5 minutes from pg_cron and sends alerts with the app closed: `plan.ts` decides what's due, `webpush.ts` encrypts and signs. The signing key is in Supabase Vault (`push_vapid_key`); never print or commit it. `js/notifications.js` signs the phone up, and `notifOpen` opens the page an alert links to.

### Model versions
`shortlister.model_versions` holds each version; `race_days.model_version` says which one a day was judged on, so old days never change. From v8 (28 Dec 2026) `value_needs_live` is set: a runner is only value once a live price is typed (`shortlister.live_value`), and `c.value` comes back with each race's chances. `runners.factors` / `runners.card` keep each factor's score and the card facts; `shortlister.past_runs` has every logged run with its trip, class and going. `runners.days_off` (27 Dec 2026) is days since the last run, from the Racing Post card; `shortlister_race_analysis` returns it and `_nuFillDaysOff` shows it in the opened runner's facts grid when the racecard has no `dslr`.

`runners.spotlight_score` is the Racing Post Spotlight verdict's view of each horse: 1 its pick, 0.6 main danger, 0.3 mentioned positively, 0 nothing. `_rcSpot(v,short)` words it. Never store or show Spotlight's own text.

**The value rule** (2 Jan 2027, `shortlister.value_now(race_id)`): the old tag won no more often than the forecast prices said, so from that day a runner is value only in a handicap, at 16/1 or shorter, at +10% or better at the price now, with at least one of four signs (top two on best RPR, last RPR or Topspeed, or Spotlight's pick or main danger). Every Value tag reads it, never `runners.value_flag`, which stays as the old tag so the two can be compared. The Puzzler's bets (`contenders`) don't use it. `shortlister.value_record` has how the rule's horses have done at forecast prices: `since` is the fair test, as the rule was picked by looking back at the races before it. Its `sp_*` columns are £1 level stakes at starting price, shown on the card (`_vgSince`). `js/value-nu.js` draws the race's value card and the gap for each runner (`vgHTML`). Starting prices (`runners.sp`, `sp_dec`) are saved by the results job from 2 Jan 2027, so value can be measured against them.

`runners.finish_pos` is a number only; a horse that didn't finish has `runners.finish_code` (PU, F, UR, BD, NR...), both written by `shortlister_sync_results` from what the feed says. Never guess one: with nothing published it stays null and shows as "No finishing position".

### The model is "the Puzzler" on screen
Every word people read says the Puzzler (30 Dec 2026). Code, the database and `bets.source='Model'` keep "model": show a source with `srcName(s)` and a day's note with `pzNote(t)`.

### Prices and past results
Everyone gets these: accounts without the Puzzler call `rpc/shortlister_day_prices` (today and the 14 days before), which leaves out its figures, notes, ratings and value. `_rcFetchDayPreview` picks the right one. Never add the model's columns to that function.

### The race page, Prices and Knockout
Prices (`js/prices-nu.js`, `prcOpen(raceId, day)`) is every runner's live price on one screen, for accounts with the Puzzler, today or tomorrow. `PRC_LADDER` holds the steps. Shortlist isn't a button any more: Knockout offers to cut the field first when there are `_RC_KO_BIG` runners or more, and the ones kept play off (`rcKoFromCut`). `_rcNotOnCard` finds horses the racing feed has and the Puzzler's card doesn't, and the race says so.

### Abandoned races
`_rcIsAbandoned(race)` reads the feed's `race_status`; `_rcCalledOff(course, time)` looks a race up on today's cards. `_settleCalledOff` refunds today's bets on one (as `nr`). A league pick on one shows as Abandoned (`_lgCalledOff`), doesn't count, and doesn't use up a one-a-day pick. Its `result` in the database stays pending: `push-alerts` doesn't void them yet. The same goes once it's been voided by hand.

### The Morning Read
`js/morning-nu.js`: a card at the top of Today and the page it opens. `_mrStatStories` turns your settled bets (before today) into stories about today's cards, by jockey, trainer, course, discipline, class and trip; `_mrRec` measures winners against the prices. Nothing is a story under `MR_MIN` bets. `_mrNews` and `_mrTracker` fill the rest. `_mrLead` picks the race that leads it and up to two more; `_mrMode` says what each is good for (`real` only where two or more of your records hold up, `league`, `practice`). All the wording is in `js/morning-words.js`: several ways to say each thing, moving on one a day (`mwPick`), and one true line about each track (`MW_TRACK`). The day's races and stories are chosen on the first look and don't change after, run or not (only an abandoned race drops out). After the last race it's the Evening Read until midnight (`js/evening-nu.js`): who had a good day (`_evRacingHTML`, home courses only), your day, the same stories with what happened, and a tracked horse to review. `_evWays` says every way you were on a horse (bet, Knockout, leagues, tracker); a horse added to the tracker today is new, never one you were tracking. A race opened from a story sets `_rcRead` (`racecards.js`), and the Races page then shows only that story's races until All races is tapped. The day's choice is kept in `D.settings.morning` (`d`, `k`, `r` for the races, `seen`), and a story seen in the last `MR_REST` days gives way to a fresh one.

### Money in and out of the real bank
`js/bank-nu.js`. Each deposit or withdrawal is its own `settings` row, `move:<id>`, holding JSON (`a` amount, minus for out; `d` day; `t` time or ''; `n` note); read them with `bankMoves()`. The real bank is `D.bank.start` + `bankMoved()` + the bets, so anything comparing the bank with its start must add `bankMoved()` to the start. They are never profit: the day page starts from the bank before that day's money in, and draws it as a step that lifts the dashed level line too, so the gap is always the day's profit. `bankLimit()` is the monthly limit: lowering it is immediate, raising or removing it waits in `bankLimitNext` until the next day.

### Deleted bets
`_dropDeletedBets` runs before every bet save: a bet this phone knew that's gone from the server was deleted somewhere else, so it goes from the phone too instead of being saved back.

### What race a bet was in
`bets.race_facts` is filled in by the `set_bet_race_facts` trigger from the race records on every save. Where there's no record, it keeps what `raceFactsFor(b)` (`js/stats-nu.js`) read off today's racecard. Stats uses it for Discipline, Distance, Class and Handicaps, and for Through the year (`_nuStYearHTML`).

### Coach in Stats
`js/take-nu.js` (new design). `stTake` goes through every measure in `_NU_ST_CUTS`, plus bets on or against your Knockout pick, how you bet (`_tkHabits`), Knockout picks and checks. It judges winners against what the prices expected (`_mrRec`), never profit alone. A new measure only needs adding to `_NU_ST_CUTS` and `_nuStGroups`, with its wording in `_TK_SAY`. The AI Coach is told the same through `_coRecord`. `_computeCoachInsights` is the classic design's.

### Virtual bets and the model's
Both are in `D.vBank.bets`. `vBets()` is the user's own, `vBets(true)` the model's, and `vBankOf(model)` works out each bank; never total the whole list. `vIsSplit()` is true only where the model bets. Then `D.vBank.start` is the model's bank and `D.settings.myVirtualStart` the user's (500 if unset). `bank.virtual_current` in the DB still covers both, so don't show it. `bets` also holds followers' copies of the model's bets: filter by the model's account when measuring it.

### Releasing
Each release: `CACHE_VERSION` in `sw.js`, `APP_VERSION` in `config.js` (shown in Settings) and `?v=` in `index.html` for every changed file. The app swaps to a new version by itself on opening, or shows "A new version is ready" (`appNewVersion` in `ui-shell.js`).

### UI Modes
Two parallel UI modes exist side by side:
- **Swipe mode** — card-based swipe navigation (`#sw-shell` / `#deck`). Cards defined in `CARDS` array in `config.js`.
- **CMD mode** — traditional tab/command interface.
Toggle via `setMode('sw'|'cmd')` in `ui-shell.js`.

### Racecard Cache
Yesterday's races must never be taken for today's: a phone keeps the app in memory overnight and the feed can still be on yesterday just after midnight. Save today's cards only with `_todayKeep(data)`, pass any list through `_todayOnly(races)`, and `_newDay()` lets go of everything loaded the day before.

`window._todayMeetingsCache` is a shared in-memory cache between `racecards.js` and `today.js` to avoid double-fetching the same API call in one session.

## Key Conventions

- **IDs over classes** for JS targeting — nearly all DOM lookups use `getElementById`.
- **Inline styles** are common and intentional — the app generates large amounts of dynamic HTML as template strings.
- **No module system** — all functions are global. Name collisions are avoided by prefixing (e.g. `rcSw*` for racecard swipe functions).
- **`gid()`** generates IDs for new records (`Date.now().toString(36) + random`).
- **`td()`** returns today's date as `YYYY-MM-DD`.
- **Race times** are 24-hour, UK time. `raceTo24(race)` converts every card as it arrives; show saved times with `clock24(t, course)` and compare any two with `timeToMins(t, course)`, never as strings (saved bets may still hold `2.30`). `raceTo24` moves a Sha Tin race timed at 16:00 or later back 12 hours: nothing starts there after midnight.
- EW bets store **total outlay** (stake × 2), not per-leg stake. A one-time migration in `state.js` handles legacy data.

- **Tracker groups** (`fresh-nu.js`): `_frGroup(e, _frFacts())` gives active, rest or gone: a horse rests once it's two months since it ran, was added or was kept, unless it's ready to back, has a target in the next two months or is declared. The five to look at this week are in `D.settings.trackerFive`; `_frWhy` scores who's next. A horse let go (`cold`) gets no alerts and no reviews to do.
- **The Tracker's album and list** (`watchlist.js`): `_wlSilk(e)` draws a horse's silks, `_nuWlAlbumCardHTML` a card and `_nuWlListRowHTML` a row. `_wlNext(e)` says what's next for it (runs today, review due, its target). Running today (`_wlToday`) comes first, with prices from `_tdPrices`. Reviews, the weekly five and festivals are small buttons at the top (`_frTileFacts`, `_fsTileFacts`). From 700px wide the cards fit as many across as they can.
- **Checks on a bet** (`checks-nu.js`) save to `bets.checklist_answers`: `tracker`, `rating`, `trip`, `ground` (yes/no), `time-of-day`, `betno`, `after` (logged once the race had gone off) and one yes/no per button. Your own buttons live in `D.settings.checks`; `D.cksOwn`/`D.cksTip` are the classic design's questions.
- **A horse's page** (`horse-nu.js`, `review-nu.js`): `rvRuns(e)` is one entry a race, merging notes on the same day and adding runs still to review; always read runs through it. `_rvRunSay(r,e)` words a run. `_rvMineThen(e,r)` is your rating when it ran, blank if you weren't tracking it yet. `_rvBefore(it)` is true for a run from before you tracked it, which never gets better, as expected or worse, or a review to do. The **ratings log** (`_hpLog`, `hlOpen`) edits `mrHistory` and `orHistory`, which draw the graph as steps. Runs and ratings are one list (`rvEvidenceHTML`): each run has both ratings as they stood that day (`_rvRates`), and a rating that moved on another day has its own line; `myRating` and `currentRating` always follow the latest in each. A point with `est` was worked out by `_wlRedate` (ratings weren't kept before 23 Dec 2026), and `set` was put in by hand. `hpToday(e)` says Runs today, Ran today or how it finished. Why you track a horse is only ever on the card, never copied into a run.
- **Why you track a horse** (`why-nu.js`): set reasons as tiles (`WHY`), saved as the words `e.reasonNote` starts with. Always read them with `whyOf(e)`: where none were chosen it reads them out of your notes (`_WHY_READ`) and says `guess:true`, and nothing is saved until you agree. The old five groups (`e.reason`) aren't asked any more; `whyGroup` keeps them right for the classic design. `WHY_ALL` is the order they're always shown in, two to a row. `tkStatus(e)` is the one status: active, rest or gone (`_frGroup`), changed with `tkSetStatus`; use `tkGone(e)` in lists, as `tkStatus` reads every card. Ready to back went on 2 January 2027: `betReadiness` 'ready' is only read to ask those horses first.
- **Tracking a horse** (`track-nu.js`): `tkOpen(p)` is the only way in, from every screen. `tkLatest(horse)` finds its last run (today's results, then the last fortnight's record) and `tkLink(e, fs)` puts it on the page, one a day. What you saw has its own box under Last run, named after the course, and goes on that run (`notes`), or with the reasons where there's no run. That run is never asked for reasons again once some are chosen. Every Track button is `tkBtn(horse, cls, from)`; `save()` calls `tkSync()`, which puts them all right. Match horses with `_rcTracked`, and `wlAddHorse` never adds one twice. Tracking a horse, its page and Edit are one card (`ttHead`, `ttRow`, `ttRateRow` in `horse-nu.js`): name, silks, My rating (gold only when it's above the official one), Official, Last run, its declared race or next target (`_hpGoing`), why and what you saw (`tkStory`), and Back it when. Nothing it wants is ever taken from one run. What someone else said (`tkHeard`) goes under the card. Add (`tkAdd`) is the one button for a run, a rating, a target or a comment.
- **Back it when** (`back-nu.js`): `e.backWhen`, only ever what you chose. `bwSay(e)` words it, `bwRun(e)` finds its race today or tomorrow, `bwCheck(e, x)` checks each part (the mark only in handicaps; null where nothing's known yet) and `bwVerdict` sums it up. `bwPut` is the only way to save it: it keeps `goingPrefs` and `distancePref` in step for Checks, Festivals and the classic design. `bwTodayOpen` is Your horses today.
- **Festivals** (`festivals-nu.js`): `FESTS` lists each festival's races (name, trip, ages, sex, handicap), with its days read off `FIXTURES`. A horse aimed at one has an ordinary target with race and track but **no date**, as days move from year to year; `festOf(t)` finds its festival, using the day in the target's id so last year's don't come back, and `targetOver(t)` says when it's gone. Your one where horses clash is `D.settings.festPicks`. `horseAge(e)` is a horse's age now: always use it, as `e.age` is its age when it was added and often wrong (a run in a two-year-old race settles it).
- **Race notes** start with the words tapped in a review ("Hampered, needs further. My own words"). `rvSplit(note)` / `rvJoin(tags, words)` in `review-nu.js` read and write them; `verdict` stays upgrade/hold/downgrade (Better/As expected/Worse on screen).

## Config Constants (`config.js`)
- `SK` — localStorage key
- `SUPA_URL` / `SUPA_ANON` — Supabase project URL and anon key
- `SUPA_USER_ID` — user identifier (currently a fixed string; auth not yet implemented)
- `CARDS` — swipe card definitions (id, label, colour, comingSoon flag)
- `TKS` — sorted list of UK/IRE racecourses
- `CKS` / `CKS_OWN` / `CKS_TIP` — pre-bet checklist question definitions
