# Design update 4: sign-in, first day, reviews, horses, bets and leagues

Follow this where it disagrees with `PROMPT.md`, `UPDATE-2.md` or `UPDATE-3.md`. The same rules apply as before:
- Everything stays behind `?ui=new`, with styles in `css/new.css` scoped under `.ui-new`.
- Don't change sync, save, auth or the database. Reuse the existing functions and keep the element IDs.
- Nothing is lost unless this note lists it as removed.
- Bump `?v=` and `CACHE_VERSION` in `sw.js`.

The interactive designs are in `designs/` and the pictures are in `screenshots/`. `designs/` also has updated copies of earlier screens (Today, Racecard, Stats, Tracker, Leagues, inside a league, horse profile, shortlist) with the layout rules applied. Use these copies in place of the older ones. Where a design and the code disagree on a field, the code wins: keep the field and style it to match.

## 0. Layout rules for every screen
These come first. Where an older design breaks one of them, follow the rule.

**Three kinds of screen:**
1. **Today** is the only screen with the full header (logo, real and virtual balances, profile button). The news ticker sits under the header.
2. **The other tabs** (Races, Leagues, Tracker, Stats) have a big title, one action button on the right, and the bottom nav. They have no balances header.
3. **Screens you go into** have "‹ Back to [where you came from]" at the top left, named after that place (Today, Tracker, Bet log…). Anything extra goes on the right, such as the race, a REAL/VIRTUAL label, Undo, or Leave.

**Bottom nav:**
- **Pages you browse keep the nav**, with the tab you came from highlighted: Racecard, inside a league, horse profile.
- **Forms hide the nav**, so you can't lose half-typed work: place a bet, settle a bet, review, add a horse, start a league, shortlist.
- Sign-in and sign-up have no nav.

**Sizes:**
- Every page title is 50px Bebas Neue.
- Only the Welcome page and the invite landing page use a bigger title.
- Section headings are 30px.

**Buttons that lead to the new screens:**

| Button | Opens |
|---|---|
| Tracker "Add a horse" | Add horse |
| Leagues "Start one" | Start a league |
| Today "Settle", and any bet row in the Stats bet log (including "Update" under waiting) | Settle a bet |
| "Write review" / "Edit review" on a Today ticket | Review |
| Racecard "Change my rating" and "Track this horse", and "Rate" on quiet-day Today | Quick rating |

## 1. Sign-in and sign-up
Designs: `Welcome.html`, `SignIn.html`, `SignUp.html`, `NewPassword.html`
Pictures: `welcome.png`, `sign-in.png`, `reset-password.png`, `sign-up.png`, `new-password.png`

- **Welcome** has the logo, a short pitch, "Create a free account" and "I already have an account".
- **Sign in** has email, password with Show, and "Forgotten your password?". Reset is on the same screen, followed by a "check your email" state.
- **Sign up** has 5 steps with dots:
  1. Email and password
  2. Confirm your email
  3. Display name
  4. Real and virtual banks
  5. Where your bets come from (the source chips, plus "Add your own")

  It then finishes with a done screen.
- **Invite links:** if the person arrived from an invite link, show the invite banner on every step. The done screen then says they're in the league, and its button is "Make your first pick". Without an invite the button is "Track your first horse". The design's `invited` setting shows both versions.
- **New password** is the page the reset email link opens.
- Use the existing Supabase auth calls. Errors show in plain words above the form.

**Don't build these two without Dan's OK.** They're in the design but would change behaviour:
- an "I'm 18 or over" tick box on sign-up
- an 8-character password minimum, which also needs the Supabase auth setting changed

Until he agrees, keep the current rules and leave both out.

## 2. Today for a brand-new user
Design: `TodayNew.html`. Picture: `today-new-user.png`

Use this when the user has no tracked horses, no bets and no leagues:
1. Header and ticker
2. "Let's fill in your puzzle"
3. Orange "Three things to start" card with a count (0 of 3):
   - Track a horse: opens Add horse
   - Log a bet: opens Races
   - Join or start a league: opens Leagues

   Each line is ticked off once done. Once all three are done, Today switches to the normal layouts.
4. "Racing today": the next off and today's race count
5. "Open to everyone": community leagues they can join
6. Responsible gambling line

## 3. Writing a race review
Design: `Review.html`. Pictures: `review.png`, `review-edit-result.png`

This replaces the look of `openWLPostRaceReview`/`saveWLReview`, and edit review uses the same screen.
- Fill in the result from the race result where possible: position, beaten distance, SP, going, trip, class, field size and race name. Show it as a white tote ticket. "Change" opens the fields to edit by hand. Keep every current field, including course, date, ground and the Win/Place/Unplaced/Missed Target result.
- "What did you see?" holds the notes.
- Verdict chips map to the existing values: Upgrade, Hold, Downgrade, Back next time.
- My Mark uses − and + buttons. Show the change from the old mark and the official rating.
- Bet readiness chips use the existing values.
- "Save review" calls `saveWLReview`. "Not now" closes without saving. Keep delete review on the edit version.

## 4. Adding a horse and the quick rating
Designs: `AddHorse.html`, `QuickRate.html`. Pictures: `add-horse.png`, `add-horse-detail.png`, `quick-rating.png`

**Add horse** is the new look for `openWLForm`.
- Shown at first:
  - Horse name, with a match from today's cards; "Use this" fills in trainer, age and OR
  - My rating and official rating, with the gap in words
  - Why watching
  - The one-sentence reason
  - The unraced tick box
- "Add more detail" opens trainer, age, surface, going preferences, trip, running style and the rest of the current fields. Keep every one: class, field size, track type, race type, future targets, trainer intel and Puzzle Report. Fields that don't fit can sit in the full profile, but they must still be reachable here or there.
- "Start tracking" saves with the existing function.

**Quick rating** (`rcQuickRate`) is a white bottom sheet over the racecard. It has My rating, Official (read only), an optional note, "Save rating" and "Full profile". Full profile opens Add horse with the name and ratings filled in.

## 5. Settling or editing a bet
Design: `SettleBet.html`. Pictures: `settle-bet.png`, `edit-bet.png`

This is the new look for the `#emod` screen.
- The top shows horse, price, race and stake, plus a REAL or VIRTUAL label (virtual uses the dashed style).
- Result buttons are Won, Placed, Lost, Void, Non-runner and Waiting. They map to win, place, loss, void, nr and pending.
- Finishing position and returns. Returns fill in from the odds and stake as `onEditResChange` does now, and can still be typed over.
- A white ticket shows the profit and the bank after it.
- "After the race" holds the post-race notes.
- "Edit the bet" opens every editable field: horse, track, time, odds, stake, type, jockey, trainer, source and pre-race notes.
- Save uses `settleBet` and the existing save path. Keep "Delete this bet" with its confirm. For owners in `MODEL_OWNER_IDS`, keep "Why The Model Picked This".

## 6. Starting a league
Design: `NewLeague.html`. Pictures: `new-league.png`, `new-league-done.png`

This is the new look for `lgShowCreate`/`lgRenderCreate`/`lgCreateSubmit`.
- Fields:
  - League name
  - How you win, as two big choices: "£1 level stakes" or "Most winners"
  - Pick days (Every day, Weekends, Saturdays, Choose days), with day chips that change to "Choose days" when edited
  - End date
  - Your name in this league
- After it's created, show the code on an orange ticket. Then show "Invite on WhatsApp" (the share image and invite link from `UPDATE-2.md`), "Copy invite link" and "Go to the league".

## 7. Restyle only (no new design drawn)
The profile and settings page, the Coach panel and notifications keep their current layout. Apply the new colours and fonts and the shared components:
- Fonts: Bebas Neue for headings and numbers, Outfit for text
- Colours: navy background, `#1e3a5f` raised controls, orange actions, white tickets
- Sizes: nothing below 12px and every tap target at least 44px

## Order
0. The layout rules, applied to the screens already built
1. Sign-in and sign-up (without the two changes above)
2. Settling a bet
3. Add horse and quick rating
4. Review
5. New-user Today
6. Start a league
7. The restyles

After each one, check it in `?ui=old` as well, to make sure nothing leaked.
