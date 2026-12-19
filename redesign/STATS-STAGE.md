# Stats stage — kickoff

Continue the Racing Puzzle redesign — this stage is **Stats**.

## Current repo state (read this first, it's changed since the last Tracker/Profile stage)

- Everything is now on branch `main` — the `redesign` branch was merged in, and `ui-new` is the **default** (not an opt-in flag anymore). `?ui=old` is still the only way to see the pre-redesign UI, so that's your regression check, not the normal path.
- `redesign/FEATURES.md`, `PROMPT.md`, `UPDATE-2.md` and `UPDATE-3.md` no longer exist — they were consolidated/removed during the merge. The only surviving instructions doc is `redesign/UPDATE-4.md`, and it doesn't cover Stats at all (it covers sign-in/sign-up, settle-bet, add-horse/quick-rate, review, new-user Today, start-league). Treat it as context for established conventions, not as your spec for this stage.
- There are **no screenshots for Stats** in `redesign/screenshots/` — only `redesign/designs/Stats.html` (an interactive design-tool file) exists. Read that carefully; ask Dan for rendered screenshots if anything in it is ambiguous rather than guessing.
- Already shipped under `ui-new`: Stage 1 foundations, Today (incl. news ticker), Races/Racecard/Results/Tomorrow/Shortlist, Leagues (list + inside-a-league), and Tracker + horse profile (just landed). Don't re-touch those without reason.

## Do Stage 0 first, properly

FEATURES.md is gone, so there's no existing checklist to correct — you're building the checklist from scratch. Read `js/dashboard.js` (the main file for Stats, per `CLAUDE.md`) end to end and cross-check it against `redesign/designs/Stats.html`. Some things worth verifying rather than assuming:

- The real app has only **two** tabs — `Stats` and `Bet Log` (`index.html`, `setStatsTab()`). Everything else (Overview/Breakdown/Discipline-style groupings) is one continuous scroll inside the Stats tab, not separate tabs — confirm this is still true before designing around it.
- The design's sections to map against real code: Coach's Take (Working / Not Working / Worth a Look buckets), "Where your profit comes from", a month-by-month P&L, checklist-score/question breakdowns, jockey/trainer/track/source "best performer" call-outs, model-vs-you comparison for virtual bets, and a searchable/filterable real bet log with a waiting-for-result state.
- Check for dead/unreachable code the same way the Tracker stage did — there were already a few surprises in that area of the code (confidence inferred from stake size when not set explicitly, a study-reminder feature with no caller, etc.) — don't assume the design's wording maps 1:1 to a real feature until you've found the function.

## Pattern to follow

Established across Races/Leagues/Tracker: branch inside existing render functions on `document.body.classList.contains('ui-new')`, new-only helpers prefixed `_nu`, styles in `css/new.css` under `.ui-new`. Look at `js/watchlist.js`'s `_nuRenderWatchlist`/`_nuWlOpenProfile` pattern (list ↔ profile as an in-place view-state, not a second modal) as the closest precedent if Stats needs a similar list↔detail split for the Bet Log. Per `UPDATE-4.md`'s layout rules, Stats is one of the "other tabs" (big title, one action button, bottom nav, no shared balance header) — so it likely wants the same `nu-fullscreen` treatment Races/Results/Leagues/Tracker already have in `updNav()` (`js/ui-shell.js`).

After Stage 0, give Dan a short plan and any questions before writing code — same as before. Remember: `ui-new` ships to real users now, so bugs here are live immediately, not hidden behind a flag.
