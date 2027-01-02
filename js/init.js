// ─── INIT ─── boot sequence — Auth → Supabase → App render

load(); // load localStorage immediately (offline fallback)
bldDots();

// ── New UI switch ────────────────────────────────────────────────────────────
// ?ui=new / ?ui=old sets the choice (persisted in localStorage so it sticks
// without the param on every link); anything else — including no param at
// all, and the existing ?join=CODE invite link — is left untouched and never
// read or stripped here. The redesign is now the default: a visitor with no
// stored preference gets ui-new; ?ui=old (or a previously-stored 'old') is
// the only way back to the old UI, so that opt-out keeps working for anyone
// who already used it.
const _UI_KEY = 'rp-ui';
(function () {
  const uiParam = new URLSearchParams(window.location.search).get('ui');
  if (uiParam === 'new' || uiParam === 'old') localStorage.setItem(_UI_KEY, uiParam);
  document.body.classList.toggle('ui-new', localStorage.getItem(_UI_KEY) !== 'old');
})();

// ── Dark mode ────────────────────────────────────────────────────────────────
const _DARK_KEY = 'rp-dark-mode';
const _MOON_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const _SUN_SVG  = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';

function _applyDark(dark) {
  document.body.classList.toggle('dark', dark);
  const icon = document.getElementById('profile-dark-icon');
  if (icon) icon.innerHTML = dark ? _SUN_SVG : _MOON_SVG;
  const label = document.getElementById('profile-dark-label');
  if (label) label.textContent = dark ? 'Dark mode — tap to switch to light' : 'Light mode — tap to switch to dark';
  const sw = document.getElementById('profile-dark-switch');
  if (sw) {
    sw.style.background = dark ? 'var(--navy)' : 'var(--bdr)';
    const dot = sw.firstElementChild;
    if (dot) dot.style.transform = dark ? 'translateX(18px)' : 'translateX(0)';
  }
}

function toggleDarkMode() {
  // The new design (ui-new) is dark-only for now — its own switch is hidden
  // (css/new.css), but guard the function too in case it's ever called some
  // other way, rather than letting it desync body.dark from the new palette.
  if (document.body.classList.contains('ui-new')) return;
  const isDark = document.body.classList.contains('dark');
  localStorage.setItem(_DARK_KEY, !isDark ? '1' : '0');
  _applyDark(!isDark);
  // Re-render current card so inline theme colours (bg, border) update
  if(typeof renderSwCard==='function')renderSwCard();
}

// Apply on page load before first paint. ui-new's palette is hardcoded dark
// (css/new.css --nu-* vars don't read body.dark at all) — but a few shared
// overlays (join/create league, quick-rate, log-bet) still use the old
// --sur/--txt/--bdr vars, which do. Forcing body.dark here keeps those
// consistent with the new design instead of rendering light-on-dark.
_applyDark(document.body.classList.contains('ui-new') || localStorage.getItem(_DARK_KEY) === '1');

// ── Main boot ─────────────────────────────────────────────────────────────────
// Called after auth confirms a valid session (or on login success)
async function bootApp() {
  const dot          = document.getElementById('supa-dot');
  const splashStatus = document.getElementById('splash-status');

  // Fetch today's cards alongside your data: Today's layout depends on both
  const cards = loadTodayCards().catch(function() {});

  if (SUPA_URL && SUPA_ANON && SUPA_USER_ID) {
    claimPhone(SUPA_USER_ID, window._rpNewAccount);
    window._rpNewAccount = false;
    if (splashStatus) splashStatus.textContent = 'Syncing your data…';
    document.getElementById('splash').classList.add('signed-in');
    if (dot) { dot.style.background = '#f59e0b'; dot.title = 'Supabase: syncing...'; }
    try {
      const access = typeof loadModelAccess === 'function' ? loadModelAccess() : null;
      window._rpSynced = (await supaLoad()) === true;
      pkLoad(); // sends any pick made with no signal
      await access;
      if (dot) { dot.style.background = '#34d399'; dot.title = 'Supabase: synced ✅'; }
      if(window._rpSynced){wlTidyRatings();if(_rvTidyDoubles())save();}
      if(typeof wlBackfillInference==='function')wlBackfillInference();
      if (D.settings && D.settings.racingCreds) {
        const rc = typeof D.settings.racingCreds === 'string' ? JSON.parse(D.settings.racingCreds) : D.settings.racingCreds;
        if (rc.username && rc.password) localStorage.setItem(RACING_CREDS_KEY, JSON.stringify(rc));
      }
      if (D.settings && D.settings.apiKey) {
        localStorage.setItem(COACH_KEY_STORE, D.settings.apiKey);
      }
    } catch(e) {
      if (dot) { dot.style.background = '#f59e0b'; dot.title = 'Supabase: offline'; }
    }
  }

  if (typeof initModelTab === 'function') initModelTab();

  // Show user initial in the header profile button
  if (window._rpUserEmail) {
    const btn = document.getElementById('hdr-profile-btn');
    if (btn) {
      const initial = window._rpUserEmail.charAt(0).toUpperCase();
      btn.innerHTML = '<span style="font-family:var(--font);font-size:14px;font-weight:900;color:var(--gld2);">' + initial + '</span>';
    }
  }

  // Give the cards a moment, so Today opens as it's going to stay
  await Promise.race([cards, new Promise(function(r) { setTimeout(r, 2500); })]);

  // After the load above, which replaces the day log with the saved one
  recordVisit();
  window._rpBooted = true;

  goTo(0, true);
  updHdr();
  _applyBalanceVisibility();
  renderToday();
  renderBkCard();
  if (typeof renderCmdRules === 'function') renderCmdRules();
  rfrTL();
  renderChips();
  seedRules();
  if (typeof renderSources === 'function') renderSources();

  const _cd = document.getElementById('cdate');
  if (_cd) _cd.value = td();

  const it = getTracks();
  if (it.length === 1) {
    const _lbt = document.getElementById('lbt');
    if (_lbt) _lbt.value = it[0];
  }

  setTimeout(function() {
    if (typeof loadTodayMeetings === 'function') loadTodayMeetings();
  }, 800);

  // Load league memberships in the background so the trophy button
  // shows on racecards without needing to visit the Leagues card first.
  // Today's league reminder (and ui=new's quiet-day league pick ticket)
  // reads this same data — without the refresh below it only ever showed
  // up once the Leagues card had been opened at least once, since nothing
  // else re-rendered Today after this background load finished.
  setTimeout(function() {
    if (typeof lgLoad === 'function' && !_lgLoaded) {
      lgLoad().then(function() {
        if (typeof renderToday === 'function') renderToday();
      });
    }
  }, 1500);

  // Show onboarding for new users — after data loaded so we can detect empty state
  if (typeof obMaybeShow === 'function') obMaybeShow();

  // Show install guide once for users not yet running as installed PWA
  if (typeof igMaybeShow === 'function') igMaybeShow();

  // Handle ?join=CODE deep link from WhatsApp invite
  if (typeof lgHandleJoinLink === 'function') lgHandleJoinLink();

  // Opened by tapping an alert
  if (typeof notifOpenFromLink === 'function') notifOpenFromLink();

}

// ── Auth-first startup ─────────────────────────────────────────────────────────
(async function startup() {
  try {
    const hasSession = await authInit();
    if (hasSession) {
      await bootApp();
      // auth-nu.js takes the code out of an invite link's address for the sign-in
      // screens; already signed in, it goes straight to the join page
      if (typeof _nuAuthInviteCode !== 'undefined' && _nuAuthInviteCode) {
        const invite = _nuAuthInviteCode;
        _nuInviteShown();
        lgOpenInvite(invite);
      }
    } else {
      authShowLogin();
    }
  } catch(e) {
    console.error('[Auth] init failed:', e.message);
    // Try to render with whatever local data we have
    try { await bootApp(); } catch(e2) { console.error('[Boot] failed:', e2.message); }
  } finally {
    // Always dismiss the splash — no matter what happened above
    const _splash = document.getElementById('splash');
    if (_splash) _splash.style.display = 'none';
  }
})();

// ─── SUPABASE PING (settings test button) ───
function _supaPing() {
  if (!SUPA_URL || !SUPA_ANON) return;
  const dot = document.getElementById('supa-dot');
  if (dot) { dot.style.background = '#f59e0b'; dot.title = 'Supabase: connecting...'; }
  fetch(SUPA_URL + '/rest/v1/profiles?limit=1', {
    headers: { 'apikey': SUPA_ANON, 'Authorization': 'Bearer ' + (window._rpAccessToken || SUPA_ANON) }
  }).then(function(r) {
    const dot = document.getElementById('supa-dot');
    if (r.ok) {
      if (dot) { dot.style.background = '#34d399'; dot.title = 'Supabase: connected ✅'; }
    } else {
      if (dot) { dot.style.background = '#ef4444'; dot.title = 'Supabase: error ' + r.status; }
    }
  }).catch(function(e) {
    const dot = document.getElementById('supa-dot');
    if (dot) { dot.style.background = '#ef4444'; dot.title = 'Supabase: ' + e.message; }
  });
}

function enterApp() {
  const s = document.getElementById('splash');
  if (!s) return;
  s.style.display = 'none';
  updHdr();
  renderBkCard();
}
