// ─── STATE ───
// Central data object — single source of truth
function emptyState() { return {
  bets: [], bank: {start:0, current:0}, rules: [], dailyLog: [],
  impulse: [], vBank: {start:0, current:0, bets:[]}, watchlist: [], reviews: [], pendingReviews: [],
  ratings: {}  // quick MR ratings — keyed by lowercase horse name
}; }
let D = emptyState();

// Whose data this phone holds. A different person, or a brand new account,
// starts empty: otherwise the last person's settings, name and saved logins
// would be sent to theirs. Call before supaLoad().
const OWNER_KEY = 'rp-owner';
function claimPhone(uid, isNew) {
  const was = localStorage.getItem(OWNER_KEY);
  if (was !== uid && (was || isNew)) {
    D = emptyState();
    [SK, 'racing-puzzle-api', 'racing-edge-api-key', 'rp-lg-last-opened', 'rc-knockout-v1', 'rc-shortlists-v2'].forEach(function(k) { localStorage.removeItem(k); });
  }
  try { localStorage.setItem(OWNER_KEY, uid); } catch(e) {}
}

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

// Time helpers
// Race times are shown and compared on a 24-hour clock, UK time. The Racing API
// and the model send "2:30" or "2.30" for 14:30, so cards are converted as they
// arrive (raceTo24). Saved bets and picks may still hold the old style, so read
// any time with timeToMins and show it with clock24.
// Sha Tin mostly races in the UK morning. Only used when a race has no full date.
const _EARLY_MORNING_COURSES = ['sha tin','sha-tin'];
function timeToMins(t, course) {
  if (!t) return 9999;
  const p = String(t).trim().split(/[:.]/);
  if (p.length < 2) return 9999;
  let h = parseInt(p[0])||0, m = parseInt(p[1])||0;
  const early = /^0\d/.test(p[0]) // "02:50" is already 24-hour
    || (course && _EARLY_MORNING_COURSES.some(function(c){return (course+'').toLowerCase().includes(c);}));
  if (!early && (h < 9 || (h === 9 && m < 30))) h += 12;
  return h*60+m;
}
function clock24(t, course) {
  const m = timeToMins(t, course);
  if (!/^\s*\d{1,2}[:.]\d{2}/.test(t||'') || m >= 1440) return t || '';
  return _minsToClock(m);
}
function _minsToClock(m) { return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); }
// Puts a race from a card on the 24-hour clock. The full date settles morning or
// afternoon, as long as it agrees with the printed time.
// The feed keeps only the last few form figures, so a mark between two seasons
// ("/" a season missed, "-" a new one) can be left at the front with nothing
// before it, as in "/364-1".
function tidyForm(f) { return String(f || '').trim().replace(/^[\/\-]+(?=.)/, ''); }
function raceTo24(r) {
  if (r.races) r.races.forEach(raceTo24);
  (r.runners || r.horses || []).forEach(function(h) { if (h && h.form) h.form = tidyForm(h.form); });
  const raw = r.off || r.off_time || r.time;
  if (!raw || r._rawOff) return r;
  let t = clock24(raw, r.course || r.venue);
  const at = new Date(r.off_dt || r.off_at || NaN);
  if (!isNaN(at)) {
    const uk = at.toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
    if (timeToMins(uk) % 720 === timeToMins(t) % 720) t = uk;
  }
  // Nothing starts at Sha Tin after midnight there (4pm in the UK), so a time that
  // late is a morning race the feed has put down as the afternoon
  if (/sha[ -]tin/i.test(r.course || r.venue || '') && timeToMins(t) >= 960 && timeToMins(t) < 1440) t = _minsToClock(timeToMins(t) - 720);
  r._rawOff = raw;
  if (r.off) r.off = t;
  if (r.off_time) r.off_time = t;
  if (!r.off && !r.off_time) r.time = t; // on results "time" can be the winning time
  return r;
}
function cmpTime(a, b) { return timeToMins(a) - timeToMins(b); }

const CONF_PTS = [1, 1.5, 2, 2.5, 3]; // points per confidence level 1–5
function getPointValue() { return parseFloat((D.settings && D.settings.pointValue) || 5); }
