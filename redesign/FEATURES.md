# Feature checklist

Everything here must still work in the new design. **Corrected against the real code** (commit `93a8760` plus everything still true at HEAD) during Stage 0. Changes from the original checklist are marked **[FIXED]**, **[MISSING DETAIL]**, or **[GAP]** (a real feature the checklist didn't mention at all). Lines marked **[DEAD]** are built but currently unreachable from any UI — carrying them into the redesign would resurrect something, not preserve it, so that needs a decision, not an assumption.

"Not drawn" means the feature isn't in the pictures and still needs a place.

## Everywhere
- [ ] Real and virtual balances in the header, with arrows — `index.html:35-48`, arrows computed `js/ui-shell.js:248,271`
- [ ] Hide balances, which also blurs the money on Today — `toggleBalanceVisibility()`/`_applyBalanceVisibility()` `js/ui-shell.js:170-199`, blurs header + 4 Today tiles (`tpnl`, `t-real-bank-sub`, `t-virt-pnl`, `t-virt-bank-sub`)
- [ ] Profile button, settings, help, legal pages, install guide — profile sheet `profileOpen()` `js/auth.js:138-165`; from it: Coach, Help (`helpOpen('overview')`, only call site in the repo), Settings, Delete Account. Legal pages (`showToS()`) are reachable from several places, not just Profile — Settings footer, auth screens, the ToS modal's own tabs. Install guide (`igShow()`) lives inside **Settings**, not the profile sheet
- [ ] **[FIXED]** Light and dark mode — ~~not drawn~~ **this already exists and works today**: full toggle `js/init.js:6-34` (`_DARK_KEY='rp-dark-mode'`), switch inside the profile overlay, applies before first paint, persisted to localStorage. It is not a gap to design from scratch — it's an existing feature the redesign must decide what to do with (see Stage 0 questions)
- [ ] **[FIXED]** Desktop side menu and its collapse button — ~~not drawn~~ **this already exists**: there's no separate side-menu element, the same `<nav id="bnav">` used for the bottom tab bar becomes the sidebar at `≥768px` (`css/app.css:570,682-686`). Collapse button `index.html:810-814` → `toggleNavCollapse()` `js/ui-shell.js:31-35`, persisted in `localStorage['rp-nav-collapsed']`
- [ ] Swiping between screens, and the sync error message — swipe engine `js/ui-shell.js:66-151`. **[MISSING DETAIL]** "the sync error message" is actually two separate things: a transient bottom-toast (`showSupaBanner()`, `js/supabase.js:59-76`, red for errors/6s, blue for info/3s) fired from several sync call sites, **plus** an always-visible header status dot (`#supa-dot`, pinged every so often by `_supaPing()` in `js/init.js`)
- [ ] **[MISSING DETAIL]** Responsible gambling footer — exists (`index.html:794-806`, content mirrors `js/legal.js:79-85`) but is **desktop-only today** (`display:none` inline, only re-enabled at `≥768px` in `css/app.css:702-716`, fixed to the bottom next to the (collapsible) side nav). "Not drawn, must stay" undersells this: there is currently **no mobile placement at all** to preserve — the redesign needs to invent one, not just carry one forward
- [ ] **[FIXED]** Coach drawer, notifications and in-app banners — Coach drawer exists and works (`#coach-drawer`, opened from the profile sheet). **In-app running-today banner** exists and works (`_notifInAppBanner()`, `js/notifications.js:112-129`, auto-dismisses after 8s). **[DEAD]** The header bell icon notification entry point does not exist in `index.html` — `notifHdrClick()`/`#hdr-notif-dot` in `js/notifications.js:301-323` have no matching element anywhere in the markup. Notification *settings* (permission, test, pause) are only reachable via Settings today; there's no bell to redesign, only one to decide whether to add
- [ ] Works offline from saved data — `sw.js` cache-first app shell with network-only bypass for `supabase.co`/the racing-proxy worker/Google Fonts (`sw.js:9-55`). **[MISSING DETAIL]** `CLAUDE.md`'s documented script load order is itself stale — `sw.js`'s `APP_SHELL` list and the real `index.html` both include files (e.g. `js/simulate.js`) not mentioned in `CLAUDE.md`'s order comment

## Races
- [ ] Refresh — `index.html:328`
- [ ] **[MISSING DETAIL]** Filters: all, bets, league, tracker — internal key for the fourth pill is `watchlist`, not `tracker` (`js/racecards.js:391-396`); label is "Tracker", id is `watchlist`. Just a naming note for anyone wiring up new markup by key
- [ ] Group by time or by course, with meeting open and close — `js/racecards.js:411-414, 467-523, 542-600`
- [ ] **[MISSING DETAIL]** Next race, past races, abandoned races and meetings — abandonment is read from the API's real `race_status` field, not guessed from the clock (`_rcIsAbandoned`, `js/racecards.js:754-763`); a `race_status:'abandoned'` flag on one race in a meeting is treated by the code as the whole meeting being called off, so "abandoned races" and "abandoned meetings" are the same signal, not two features
- [ ] Course strike rate badge — `_rcCourseStats`, `js/racecards.js:628-647` (green ≥20% win rate, amber any win or ≥20% place rate, red 0/≥4 bets)
- [ ] **[FIXED]** Country flags and meeting type — ~~not drawn~~ **both already built**: flags `js/racecards.js:880-908` (England/Scotland/Wales, Ascot hard-coded English), meeting type (Flat/Jumps/Mixed) `js/racecards.js:909-914`
- [ ] Class, distance, runner count and number of non-runners — class/group chip `_rcClassChip` `js/racecards.js:602-625`; runner/NR counts in the course-view race header
- [ ] Shortlist button on each race — present on both the time-view and course-view rows
- [ ] Tomorrow's card, only shown when one has been built — polls a Supabase function, only reveals the Tomorrow tab/button when matched races exist (`_rcCheckTomorrowPreview`, `js/racecards.js:154-170`)

## Racecard
- [ ] Going, distance, class, prize — info bar, `js/racecards.js:1080-1098`
- [ ] Number, draw, form, headgear and headgear key — headgear key only auto-shows if any runner actually has headgear (`js/racecards.js:1226-1233`)
- [ ] **[FIXED]** Jockey and trainer recent form figures — ~~not drawn~~ **already built**: `r.jockey_rtf`/`r.trainer_rtf` rendered next to jockey/trainer (`js/racecards.js:1195-1196`)
- [ ] Official rating, my rating, and quick rating by tapping it — MR chip opens `rcQuickRate` (`js/racecards.js:2539-2579`)
- [ ] Turning a quick rating into a full profile — "Full Profile" button inside the Quick Rate sheet, `rcPromoteToProfile` (`js/racecards.js:2602-2615`)
- [ ] Age, weight, days since last run, owner, spotlight — expandable detail panel, hidden for non-runners
- [ ] Non-runners — multi-signal detection, excluded from bet/league-pick/profile icons
- [ ] **[FIXED]** Reason colour for tracked horses, and the profile panel — ~~not drawn~~ **already built**: reason→colour map (`js/racecards.js:1135-1136,1150-1151`), coloured left-border strip, full toggleable profile panel (`rcProfilePanelHtml`, `js/racecards.js:2296-2342`)
- [ ] **[FIXED]** My bet shown on the runner, real or virtual, with profit once settled — ~~not drawn~~ **already built**: `_betChip` (`js/racecards.js:1161-1177`), `V` prefix for virtual, `+£x.xx`/`-£x.xx` once settled
- [ ] Log a bet: source choice, checklist, bet form, back to the racecard — existing flow, correctly marked "not drawn" (`openLogbetOverlay`, `js/racecards.js:1736-1840`, hands off from `betting.js`)
- [ ] League pick, including choosing between several leagues — auto-picks silently if exactly one eligible league, otherwise opens a picker sheet (`js/leagues.js:1153-1224`)
- [ ] **[GAP]** Track a horse — **the checklist is wrong to list this as a working racecard feature**: `rcRunnerWatch()` (`js/racecards.js:1065`) is defined but never called from anywhere. The live Racecard's runner action-icon row has a bet icon, a league-pick icon, and (if already profiled) a profile toggle — **no "add to tracker" icon exists today on an un-profiled runner's racecard row**. Tracking currently only works from Results' watch icon, or via Quick Rate → Full Profile. The redesign needs to add a real entry point here, not just restyle one
- [ ] Owner only: value badge, model and market chance, value %, live price entry, price movement, chart and full-size chart, card order or best value — all gated by `MODEL_OWNER_IDS` (`js/config.js:24-27`), "belt-and-braces" since the Edge Function itself also restricts by user
- [ ] Saving a live price updates every runner, and typing isn't interrupted — `rcSwSaveLivePrice` renormalises the whole field (`js/racecards.js:1670-1691`); input listens on `change`, not `input`, so typing is never interrupted by a re-render
- [ ] **[MISSING DETAIL / PARTIAL GAP]** Shortlist cards: swipe, add, pass, undo, summary, bet, add to tracker — swipe/add/pass/summary all work. **"Undo" doesn't exist** — there is no undo-last-swipe function anywhere in the shortlist code (the closest thing, `rcSlUnshortlist`, removes a horse while still viewing its own card, it isn't an undo). **[DEAD]** "Bet" and "add to tracker" from the shortlist summary screen are both dead code: `rcSlBet`/`rcSlAddToTracker` are defined but never called, and the summary actually renders runners through the ordinary racecard row (which has a bet icon and league-pick icon but no tracker icon). So two of these seven sub-features need to be built, not restyled

## Results
- [ ] **[FIXED]** Same filters, and time or course view — the checklist said "the results design has no time or course switch, so add one"; **the app already has this today**, identical to Races' own toggle (`js/racecards.js:2082-2085`). The new *design* just doesn't draw it, the feature itself isn't new
- [ ] Going, distance, class, prize, winning time — `js/racecards.js:2119-2133`
- [ ] First five, starting price, beaten distance, official rating — exactly 5 placed runners; beaten distance only shown for position > 1
- [ ] My rating, and rating a horse from here — `rateBtnRes` → `rcQuickRate`
- [ ] My bet and its profit or loss — same bet-chip logic as the racecard, scoped correctly to the result's own date
- [ ] Track a horse or open its profile — one icon does both jobs depending on whether a profile already exists
- [ ] **[MISSING DETAIL]** Automatic bet settling, league settling and refresh — personal bet settling does run from the Results view/refresh (`autoMatchBetResults`, `js/racecards.js:2361-2440`). **League pick settling does not** — `lgSyncResults()` is only ever called from Today's own background polling loop (`js/today.js`, every 10 min / on tab-foreground), never from Results. Opening/refreshing Results settles your personal bets but not league picks; the redesign needs to either keep that dependency on Today running in the background, or wire league settling into Results too

## Stats
**[FIXED — structural correction]** The checklist's four headings (Overview / Breakdown / Discipline / Bet log) aren't four tabs in the real app — there are only **two** real tabs, `Stats` and `Bet Log` (`index.html:362-377`, `setStatsTab()`). Everything below "Overview/Breakdown/Discipline" is one continuous scrolling stack of sections inside the single Stats tab. Treat those three names as content groupings for planning, not literal tab boundaries to preserve — only Stats-vs-Bet-Log is a real boundary.

### Stats: Overview
- [ ] Both, real or virtual
- [ ] Own study filter — **[MISSING DETAIL]** when on, also hides the "By Source" block and "Best Source" card since every bet is already that one source
- [ ] Month filter and all time
- [ ] Profit, return, strike rate, bank, average odds, pending — 6 metrics in one summary card
- [ ] Monthly profit and loss
- [ ] Coach's take: working, not working, angles to explore
- [ ] **[MISSING DETAIL]** Losing streak warning — there's a second, separate alert type alongside it: a same-day volume warning ("N bets settled already today…")
- [ ] Real against virtual, with different wording when virtual bets are mostly the model's — `_vIsModelDominated()`, ≥70% of virtual bets sourced "Model"
- [ ] Message when there are no settled bets

### Stats: Breakdown
- [ ] By source, confidence, bet type, jockey, trainer, track — **[MISSING DETAIL]** confidence has no explicit value for many bets (e.g. quarter-Kelly-staked model virtual bets); `_statConf()` infers a level from stake size in that case
- [ ] **[MISSING DETAIL]** Best jockey, trainer, source and racecourse — these "best performer" cards actually live inside the **Overview** summary card today, not in a separately-labelled Breakdown block
- [ ] Profiler performance: strike rate, place rate, level stakes, return, rating accuracy, average edge, upgrade accuracy, and the explanation for each — confirmed in full, every row has its own info-button tooltip

### Stats: Discipline
- [ ] **[MISSING DETAIL]** Checklist score bands, how often the checklist is used, average score by month — this whole section (plus Key Signals and both per-question tables below) is hidden entirely if `D.settings.checklistEnabled===false` — an on/off switch the checklist doesn't mention
- [ ] Key signals: time before race, replay, research depth, price, reason
- [ ] **[FIXED]** Every own study question and every tip question, with results for each answer — ~~only the entry rows are drawn~~ this is **already fully built**, not partial: all 7 own-study questions and all 8 tip questions each have their own per-answer strike-rate/ROI table

### Stats: Bet log
- [ ] Real and virtual bets, awaiting results
- [ ] **[FIXED]** Search, result filters including non-runner and needs review, clear, count, show more — **true for real bets only**. The virtual bet log's filter dropdown has no "needs review" option at all (only pending/win/place/loss/nr) — a real gap between the two logs the redesign should either replicate or consciously drop
- [ ] Tap to edit, settle or delete, with before and after race notes — delete correctly reverses bank/stake impact for both pending and settled, real and virtual
- [ ] Why the model picked a virtual bet — shown only for Model-sourced virtual bets that carry shortlister metadata

### Stats — gaps not in the original checklist at all
- [ ] **[GAP]** Confidence-calibration insight in Coach's Take (high vs low confidence ROI, flags over/under-confidence)
- [ ] **[GAP]** Discipline/race-type insight (Flat/Chase/Hurdle/NH Flat ROI) — note this is a *different* "discipline" than the Discipline tab, easy to conflate by name in the redesign
- [ ] **[GAP]** Seasonality insight (best/worst calendar month by ROI, across all years — distinct from the Monthly P&L chart)
- [ ] **[GAP]** Average-odds commentary ("angle to explore" about strike rate needed at current average odds)
- [ ] **[GAP]** Jockey/Trainer/Track one-line call-outs inside Coach's Take, separate from the breakdown tables
- [ ] **[GAP]** Bet Log's own empty states, distinct from the Stats "no settled bets" message ("no bets logged yet" vs "no bets match your filters")

## Today
- [ ] **[FIXED]** Tracked horses running today, with readiness, rating gap, conditions and my note — readiness/rating gap/conditions are all confirmed on-screen. **"My note" (`w.reasonNote`) is not rendered in the live card at all** — it currently only appears in the dead PDF export (see below). If it needs to show, that's new work, not a restyle
- [ ] **[MISSING DETAIL]** Watching and reviewing modes — these aren't just a filter, they render materially different card layouts, and the mode **auto-switches by time of day** (after 16:00 → reviewing, resets at midnight) unless the user manually overrode it that day
- [ ] **[PARTIAL GAP]** Select, share and PDF of tracked horses — select mode, per-card checkboxes, and "share N selected" (clipboard/text) all work. **[DEAD]** `generateWatchlistPDF()` is a fully built jsPDF export (per-horse cards, observations, reviews, targets, trainer intel) but has **no caller anywhere and no button in `index.html`** — PDF export does not currently work from any UI control
- [ ] Real and virtual profit today, last five, bet count
- [ ] **[MISSING DETAIL]** Day streak, mood, focus and check-in, with undo — these are **architecturally and visually separate today**, not one group: streak is computed in `js/ui-shell.js` (not `today.js`) and sits at the very top of the card, inline with the date. Mood/focus/check-in sits roughly two-thirds down the card, after tracked horses and Next Race, before the bet-listing sections. See exact current order below
- [ ] Track pulse and the today feed — ticker tap-expands into a feed panel, auto-refreshes every 10 min and on tab-foreground
- [ ] League reminder, respecting each league's pick days
- [ ] Next race — live countdown with urgency colour, auto-expands the race on tap
- [ ] **[FIXED]** Today's bets and outstanding bets — ~~singular~~ "outstanding" is actually **two separate sections**: "Needs Settling" (overdue pending) and a distinct "Upcoming" section (bets dated after today, e.g. overnight model picks)
- [ ] **[FIXED]** This week and the study reminder — "This week" (labelled "Coming Up" on screen) is live. **[DEAD]** The study reminder (`renderStudyReminder()`/`markStudyDone()`) is never called from anywhere and has no matching element in `index.html` — it doesn't currently render; don't carry it forward as an existing feature without deciding to resurrect it
- [ ] **[MISSING DETAIL]** Opening a racecard, or logging a virtual bet, from Today — racecard opens via a bottom-sheet mini-racecard OR full navigation to Races with the race auto-expanded. "Place Bet" on a tracked horse opens the **full** multi-step bet-flow sheet (source → real/virtual → checklist → form), not a one-tap quick bet. **[DEAD]** A separate, simpler "quick virtual bet" sheet is fully built (`_todayOpenVirtBet` etc.) but has **zero callers anywhere** — also not currently reachable

### Today — current top-to-bottom layout (for the Stage 4 placement decision)
1. Day Streak (inline with the date, top of card)
2. Real/Virtual P&L tiles
3. "Last 5" bet-count strip
4. Watching/Reviewing toggle + Select button
5. Stat pills (High Conviction / Interest / Pass)
6. Track Pulse
7. Today Feed (expands from Track Pulse)
8. League reminder
9. **Running Today (tracked horses)** — the only part the design draws
10. Next race
11. **Mood + Focus + check-in strip**
12. Outstanding — Needs Settling
13. Outstanding — Upcoming
14. Today's Bets
15. Coming Up ("this week")

### Today — gaps not in the original checklist at all
- [ ] **[GAP]** Demo mode (`runTodayDemo()`) — fills the screen with fake historical horses for screenshots. **[DEAD]**, no button exists to trigger it
- [ ] **[GAP]** Stat pills summary (High Conviction / Interest / Pass counts) — a distinct mini-dashboard, separate from the P&L tiles
- [ ] **[GAP]** Collapsible Running Today list, collapsed state persisted
- [ ] **[GAP]** Auto official-rating-update detection — silently updates a tracked horse's stored OR when today's racecard disagrees, shows an "OR updated: X → Y" note
- [ ] **[GAP]** Pending-review auto-capture — every tracked horse running today gets a snapshot written to `D.pendingReviews` automatically, independent of whether the review is ever written up
- [ ] **[GAP]** Today is the actual settlement engine — real/virtual bet auto-settling AND league-pick settling both run from Today's background refresh cycle, not from Results (see the Results note above)
- [ ] **[DEAD]** Legacy course-chip picker (`getTracks`/`setTracks`/`addTrack`/etc.) — targets DOM ids that no longer exist in `index.html`; don't resurrect, but note its underlying data is still read by `coach.js` and `betting.js`

## Horse profile
- [ ] My rating, official rating, readiness — readiness is a 5-stage `BR_STAGES` bar with a tap-to-cycle picker
- [ ] Why I'm watching, going, distance, class, style, track
- [ ] Trainer intel, future targets, first sighting, ideal conditions — **[MISSING DETAIL]** trainer intel is a dated timeline of entries, not a single field; future targets show "Reviewed"/"Awaiting" status via fuzzy matching against logged reviews
- [ ] Race reviews: add, edit, delete, verdict and rating change — **[MISSING DETAIL]** the review modal also computes a live 1-5 star "signals" panel cross-checking going/distance/track against stated preferences and suggesting readiness changes
- [ ] **[FIXED]** Observations, betting record, completeness and momentum — betting record/completeness/momentum are all confirmed and working. **"Observations" as an addable, standalone item is dead**: the "Add Observation" UI calls a function (`_renderObsList`) that targets an element id that doesn't exist anywhere in the rendered tabs, and the delete function it would need doesn't exist at all. In the live app, "observations" is really just the single first-sighting record shown read-only — users can't add a second one; further race-by-race notes now go through Race Reviews instead
- [ ] AI assessment and screenshot scan — both confirmed and working (`wlAIAssess`, `wlScanScreenshot`)

### Horse profile — gaps not in the original checklist at all
- [ ] **[GAP]** Auto-inference engine — going/distance/surface/race-type preferences are silently learned from saved reviews; this is what actually populates most of "Ideal Conditions"
- [ ] **[GAP]** OR/MR rating-history line chart (full SVG trend chart with legend)
- [ ] **[GAP]** Pending-review lifecycle — reviews can be pre-populated from results data elsewhere and then written up or dismissed from the profile
- [ ] **[GAP]** Silk-colour theming — dominant colours extracted from the silk image, used to re-skin the profile hero gradient
- [ ] **[GAP]** Three overlapping "needs review" signals exist side by side (a DB-sourced `needsReview` flag per CLAUDE.md's documented schema quirk, the Awaiting-Review queue, and the Needs-Attention tracker filter) — worth consolidating in the redesign rather than preserving all three literally

## Tracker list (new colours only)
- [ ] Groups, filters, search, counts, calendar, readiness changes, rated list, add and delete — **[MISSING DETAIL]**, this one bullet hides several distinct features: 4 group-by modes (reason/race-type/surface/age); insight filter pills *plus* a separate "Needs Attention" badge-button with its own count; a "Rated List" modal (profiles with a rating but no full profile); a pinned "Running Today" section; a pinned "Awaiting Review" queue; and a "cold" readiness stage that's hidden from every filter view by default
- [ ] **[GAP]** Silk images in list rows/calendar, with a bulk "fetch & patch silks from the live API" action and a deterministic placeholder-colour fallback when there's no real silk

## Leagues (new colours only)
- [ ] Create, join, community leagues, join link, invite code, WhatsApp share — **[MISSING DETAIL]** the community-league gate is a single hardcoded owner email (`theracingpuzzle@gmail.com`), not the `MODEL_OWNER_IDS` array pattern used elsewhere — worth normalising if the redesign generalises "owner-only" gating
- [ ] Scoring by wins or £1 stakes, pick days, end date — **[MISSING DETAIL]** the in-file SQL header comment's documented schema is stale: it doesn't define `end_date` or `pick_days` at all, though the app writes both — the live DB has columns the code comments never caught up to
- [ ] **[FIXED]** Make, edit and remove picks, with the cut-off once a race is off — make/remove/cut-off are all confirmed. **"Edit" is narrower than it sounds: there is no way to change which horse a pick refers to.** The only edit capability is editing/adding the **odds** on an existing pick (and an admin can do this for other members' picks too) — call it "edit a pick's odds," not "edit a pick," unless changing the selection itself is new scope
- [ ] Standings, activity feed and reactions — **[MISSING DETAIL]** the `league_activity` and `league_reactions` tables are used extensively but have **no schema/RLS documentation anywhere in the codebase**, unlike `leagues`/`league_members`/`league_picks` which at least have a (stale) comment
- [ ] End, leave, delete and archived leagues

## Data safety
- [ ] `save()` is still called after every change to `D` — confirmed as the dominant convention; spot-checked in `betting.js` and `watchlist.js`
- [ ] **[FIXED — important]** Empty local data never wipes the cloud copy — **this is only true for `horse_reviews` (an explicit, commented guard) and, incidentally, `horse_profiles`.** For `bets`, `rules`, `daily_log`, `settings`, `mr_ratings`, and `bank`, the sync functions do an **unconditional delete-all-for-user then conditionally re-insert** — if local state is empty when a sync flush fires (e.g. localStorage cleared, or a flush racing ahead of boot-time load), those tables get wiped on the server. This hasn't bitten anyone because the normal boot sequence loads before the UI can trigger a save, but it's a real latent risk, not a settled guarantee, and the redesign must not change timing/ordering around `supaLoad()`/`save()` in a way that could expose it
- [ ] Each-way bets still store the total staked — confirmed, one-time migration in `state.js` guarded by a localStorage flag; note it writes directly to localStorage and does not itself push the correction to Supabase (a later `save()` will)

## Answers to the Stage 0 questions (for reference, see the plan message for the actual questions back to Dan)
- Light/dark mode: a working toggle already exists; the new design is dark-only — needs a product decision, see plan
- Invite links: `js/leagues.js:1347` hardcodes `https://theracingpuzzle.github.io/?join='+code` — confirmed, this is correct and intentional, unrelated to the `racingpuzzle2.0` repo/folder name
- Leagues RLS: the setup comment at the top of `js/leagues.js` (lines 1-41) documents `FOR ALL USING (true) WITH CHECK (true)` on `leagues`, `league_members`, and `league_picks` — functionally open access for anyone holding the anon key, not real per-user RLS. The JS's own write calls (e.g. `lgDeleteLeague`, `lgSaveOdds` editing another member's pick) rely on this being open — several would break under real per-user RLS. This can't be confirmed against the live database from code alone; it's a report of what's documented and assumed, not a live DB check. **Not changed, per instructions.**
