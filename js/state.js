// ─── STATE ───
// Central data object — single source of truth
let D = {
  bets: [], bank: {start:0, current:0}, rules: [], dailyLog: [],
  impulse: [], vBank: {start:0, current:0, bets:[]}, watchlist: [], reviews: [], pendingReviews: [],
  ratings: {}  // quick MR ratings — keyed by lowercase horse name
};

function load() {
  try {
    const s = localStorage.getItem(SK);
    if (s) {
      const p = JSON.parse(s);
      D = {...D, ...p};
      ['bets','rules','dailyLog','impulse','watchlist','reviews','pendingReviews'].forEach(k => {
        if (!Array.isArray(D[k])) D[k] = [];
      });
      if (!D.bank || typeof D.bank !== 'object') D.bank = {start:0, current:0};
      if (!D.vBank || typeof D.vBank !== 'object') D.vBank = {start:0, current:0, bets:[]};
      if (!Array.isArray(D.vBank.bets)) D.vBank.bets = [];
      if (!D.ratings || typeof D.ratings !== 'object') D.ratings = {};
      if (Array.isArray(D.watchlist)) {
        D.watchlist.forEach(w => { if (w.notes && !w.conditionsNotes) w.conditionsNotes = w.notes; });
      }
    }
  } catch(e) {}
  _migrateEWStakes();
  _migrateGoingPoorReset();
}

// ─── MIGRATION: EW stake → total outlay ───
// Previously stake stored per-leg; now stored as total (×2).
// Runs once, guarded by a flag in localStorage.
function _migrateEWStakes() {
  const FLAG = 'rp-ew-stake-migrated-v1';
  if (localStorage.getItem(FLAG)) return;
  let changed = false;
  const migrate = function(bets) {
    (bets || []).forEach(function(b) {
      if (b.betType === 'ew' && b.stake) {
        b.stake = parseFloat((b.stake * 2).toFixed(2));
        changed = true;
      }
    });
  };
  migrate(D.bets);
  migrate(D.vBank && D.vBank.bets);
  if (changed) { try { localStorage.setItem(SK, JSON.stringify(D)); } catch(e) {} }
  localStorage.setItem(FLAG, '1');
}

// ─── MIGRATION: reset inflated _goingPoor counts ───
// _goingPoor was incremented on every app boot (not just on real reviews),
// so counts could be inflated. wlBackfillInference() rebuilds it correctly
// from review history on the next boot once cleared.
// Runs once, guarded by a flag in localStorage.
function _migrateGoingPoorReset() {
  const FLAG = 'rp-going-poor-reset-v1';
  if (localStorage.getItem(FLAG)) return;
  let changed = false;
  (D.watchlist || []).forEach(function(w) {
    if (w._goingPoor && Object.keys(w._goingPoor).length) { w._goingPoor = {}; changed = true; }
    if (w._goingPoorCounted && w._goingPoorCounted.length) { w._goingPoorCounted = []; changed = true; }
  });
  if (changed) { try { localStorage.setItem(SK, JSON.stringify(D)); } catch(e) {} }
  localStorage.setItem(FLAG, '1');
}

function saveLocal() {
  try { localStorage.setItem(SK, JSON.stringify(D)); } catch(e) {}
}

// save() is defined in supabase.js and calls saveLocal + queues Supabase sync

function gid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,5); }
function td()  { return new Date().toISOString().slice(0,10); }

// Courses that race in genuine early-morning UK time (HK, etc.) — no PM-bump for these
const _EARLY_MORNING_COURSES = ['sha tin','happy valley','sha-tin'];

// Time helpers
// The Racing API returns 12h-format times (e.g. "2:30" = 14:30, "6:00" = 18:00).
// Apply a PM-bump for times before 09:30, UNLESS the course is a known early-morning venue.
function timeToMins(t, course) {
  if (!t) return 9999;
  // Race times show up in both "H:MM" (Racing API racecards) and "H.MM"
  // (the shortlister model's own race_time, written in traditional UK
  // racecard notation e.g. "2.20") -- split on either so neither format
  // silently falls through to the 9999 "unknown" fallback below.
  const p = String(t).split(/[:.]/);
  if (p.length < 2) return 9999;
  let h = parseInt(p[0])||0, m = parseInt(p[1])||0;
  const isEarlyVenue = course && _EARLY_MORNING_COURSES.some(function(c){return (course+'').toLowerCase().includes(c);});
  if (!isEarlyVenue && (h < 9 || (h === 9 && m < 30))) h += 12;
  return h*60+m;
}
function cmpTime(a, b) { return timeToMins(a) - timeToMins(b); }

const CONF_PTS = [1, 1.5, 2, 2.5, 3]; // points per confidence level 1–5
function getPointValue() { return parseFloat((D.settings && D.settings.pointValue) || 5); }
