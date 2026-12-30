// ─── ONBOARDING ─── first-run wizard for new users

const OB_STEPS = ['welcome', 'displayname', 'bank', 'sources'];
let _obStep = 0;

// ── Entry point ───────────────────────────────────────────────────
// Called from init.js after bootApp(). Shows only for new users.
function obMaybeShow() {
  // ui-new's sign-up wizard (auth-nu.js) handles its own display-name/bank/
  // sources steps inline and sets D.onboardingComplete itself — don't also
  // pop this overlay open underneath it mid-flow.
  if (window._nuSignupWizardActive) return;
  if (document.body.classList.contains('ui-new')) {
    const hasData = (D.bets && D.bets.length > 0) || (D.watchlist && D.watchlist.length > 0);
    _obListNew = !D.onboardingComplete && !hasData;
    // Remember it on the account, but only once we know the account is empty
    // rather than failing to load
    if (_obListNew && window._rpSynced && !(D.settings || {}).setupList) _obSaveSetup({});
    if (_obListNew) renderToday();
    return;
  }
  // Already completed or has existing data — skip
  if (D.onboardingComplete) return;
  if ((D.bets && D.bets.length > 0) || (D.watchlist && D.watchlist.length > 0)) {
    D.onboardingComplete = true; save(); return;
  }
  _obStep = 0;
  obShow();
}

function obShow() {
  const el = document.getElementById('ob-overlay');
  if (el) el.style.display = 'flex';
  obRender();
}

function obHide() {
  const el = document.getElementById('ob-overlay');
  if (el) el.style.display = 'none';
}

function obSkip() {
  D.onboardingComplete = true;
  save();
  obHide();
}

function obNext() {
  _obStep++;
  if (_obStep >= OB_STEPS.length) {
    obComplete();
  } else {
    obRender();
  }
}

function obComplete() {
  D.onboardingComplete = true;
  save();
  obHide();
  // Refresh UI so bank and sources take effect immediately
  updHdr();
  renderBkCard();
  if (typeof renderSources === 'function') renderSources();
  if (typeof renderSetSources === 'function') renderSetSources();
}

// ── Dots ─────────────────────────────────────────────────────────
function obRenderDots() {
  const el = document.getElementById('ob-dots');
  if (!el) return;
  el.innerHTML = OB_STEPS.map(function(_, i) {
    const active = i === _obStep;
    return '<div style="width:' + (active ? '20' : '6') + 'px;height:6px;border-radius:3px;background:' +
      (active ? 'var(--gld2)' : 'rgba(255,255,255,.2)') + ';transition:all .25s;"></div>';
  }).join('');
}

// ── Render current step ───────────────────────────────────────────
function obRender() {
  obRenderDots();
  const step = OB_STEPS[_obStep];
  const el = document.getElementById('ob-content');
  if (!el) return;

  if (step === 'welcome')     el.innerHTML = obStepWelcome();
  if (step === 'displayname') el.innerHTML = obStepDisplayName();
  if (step === 'bank')        el.innerHTML = obStepBank();
  if (step === 'sources')     el.innerHTML = obStepSources();
}

// ── Step styles (shared) ─────────────────────────────────────────
const _OB_CARD  = 'background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:24px 20px;margin-bottom:24px;';
const _OB_LBL   = 'display:block;font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.15em;text-transform:uppercase;color:rgba(255,255,255,.45);margin-bottom:7px;';
const _OB_INPUT = 'width:100%;box-sizing:border-box;padding:12px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.08);color:#fff;font-family:var(--font);font-size:16px;outline:none;';
const _OB_BTN   = 'width:100%;padding:15px;border-radius:10px;border:none;background:var(--gld2);color:#fff;font-family:var(--font);font-size:14px;font-weight:800;letter-spacing:.15em;text-transform:uppercase;cursor:pointer;';
const _OB_BTN_S = 'width:100%;padding:13px;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:transparent;color:rgba(255,255,255,.45);font-family:var(--font);font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;margin-top:10px;';

// ─────────────────────────────────────────────────────────────────
// STEP 1 — Welcome
// ─────────────────────────────────────────────────────────────────
function obStepWelcome() {
  return '<div style="text-align:center;margin-bottom:32px;">'
    + '<div style="font-size:48px;margin-bottom:16px;">🏇</div>'
    + '<div style="font-family:var(--font);font-size:30px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:#fff;line-height:1.1;margin-bottom:10px;">'
    +   'Your betting,<br><span style="color:var(--gld2);">your edge.</span>'
    + '</div>'
    + '<div style="font-size:14px;color:rgba(255,255,255,.55);line-height:1.65;margin-top:14px;">'
    +   'Racing Puzzle helps you track every bet, build detailed horse profiles, and understand where your real edge lies.'
    + '</div>'
    + '</div>'

    + '<div style="' + _OB_CARD + '">'
    + _obFeatureRow('📊', 'Track real & virtual bets', 'Log every bet with odds, stake, notes and results.')
    + _obFeatureRow('🐴', 'Puzzle Profiler', 'Build a private diary on every horse you follow.')
    + _obFeatureRow('⭐', 'Find your edge', 'Your My Rating vs Official Rating — see where you outthink the market.')
    + '</div>'

    + '<button style="' + _OB_BTN + '" onclick="obNext()">Get Started →</button>';
}

function _obFeatureRow(emoji, title, desc) {
  return '<div style="display:flex;gap:14px;align-items:flex-start;margin-bottom:16px;">'
    + '<div style="font-size:20px;flex-shrink:0;margin-top:1px;">' + emoji + '</div>'
    + '<div>'
    +   '<div style="font-size:14px;font-weight:700;color:#fff;margin-bottom:2px;">' + title + '</div>'
    +   '<div style="font-size:12px;color:rgba(255,255,255,.45);line-height:1.5;">' + desc + '</div>'
    + '</div>'
    + '</div>';
}

// ─────────────────────────────────────────────────────────────────
// STEP 2 — Display Name (used in Community Leagues)
// ─────────────────────────────────────────────────────────────────
function obStepDisplayName() {
  const suggested = _obSuggestDisplayName();
  return '<div style="margin-bottom:24px;">'
    + '<div style="font-family:var(--font);font-size:26px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:#fff;margin-bottom:8px;">Your display name</div>'
    + '<div style="font-size:13px;color:rgba(255,255,255,.5);line-height:1.6;">This is the name other members see in Community Leagues. Pick something you\'re happy being known by — you can change it any time in Settings.</div>'
    + '</div>'

    + '<div style="' + _OB_CARD + '">'
    + '<label style="' + _OB_LBL + '">Display Name</label>'
    + '<input id="ob-dname-input" type="text" maxlength="24" placeholder="e.g. ' + suggested + '" '
    +   'value="' + suggested + '" '
    +   'style="' + _OB_INPUT + '" oninput="obDisplayNamePreview()">'
    + '<div id="ob-dname-hint" style="font-size:11px;color:rgba(255,255,255,.3);margin-top:6px;">Max 24 characters. Shown to other members in shared leagues.</div>'
    + '</div>'

    + '<button style="' + _OB_BTN + '" onclick="obSaveDisplayName()">Save & Continue →</button>'
    + '<button style="' + _OB_BTN_S + '" onclick="obNext()">Skip for now</button>';
}

function _obSuggestDisplayName() {
  // Use saved value if already set
  if (D.settings && D.settings.displayName) return _lgEsc ? _lgEsc(D.settings.displayName) : D.settings.displayName;
  const email = window._rpUserEmail || '';
  if (!email) return '';
  const local = email.split('@')[0] || '';
  const base = (local.split('.')[0] || local).replace(/[^a-zA-Z]/g, '');
  const name = base ? base.charAt(0).toUpperCase() + base.slice(1).toLowerCase() : '';
  // Don't suggest reserved names
  const reserved = ['the racing puzzle','racing puzzle','racing puzzle admin'];
  return reserved.includes(name.toLowerCase()) ? '' : name;
}

function obDisplayNamePreview() {
  const inp = document.getElementById('ob-dname-input');
  const hint = document.getElementById('ob-dname-hint');
  if (!inp || !hint) return;
  const val = inp.value.trim();
  const reserved = ['the racing puzzle','racing puzzle','racing puzzle admin'];
  if (reserved.includes(val.toLowerCase())) {
    hint.style.color = '#f87171';
    hint.textContent = 'That name is reserved. Please choose a different one.';
  } else if (val.length > 0 && val.length < 2) {
    hint.style.color = '#f87171';
    hint.textContent = 'Must be at least 2 characters.';
  } else {
    hint.style.color = 'rgba(255,255,255,.3)';
    hint.textContent = 'Max 24 characters. Shown to other members in shared leagues.';
  }
}

function obSaveDisplayName() {
  const inp = document.getElementById('ob-dname-input');
  if (!inp) { obNext(); return; }
  const val = inp.value.trim();
  const reserved = ['the racing puzzle','racing puzzle','racing puzzle admin'];
  if (val && reserved.includes(val.toLowerCase())) {
    const hint = document.getElementById('ob-dname-hint');
    if (hint) { hint.style.color='#f87171'; hint.textContent='That name is reserved. Please choose a different one.'; }
    return;
  }
  if (val && val.length < 2) {
    const hint = document.getElementById('ob-dname-hint');
    if (hint) { hint.style.color='#f87171'; hint.textContent='Must be at least 2 characters.'; }
    return;
  }
  if (val) {
    if (!D.settings) D.settings = {};
    D.settings.displayName = val;
    save();
  }
  obNext();
}

// ─────────────────────────────────────────────────────────────────
// STEP 3 — Set Starting Bank
// ─────────────────────────────────────────────────────────────────
function obStepBank() {
  return '<div style="margin-bottom:24px;">'
    + '<div style="font-family:var(--font);font-size:26px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:#fff;margin-bottom:8px;">Set your bank</div>'
    + '<div style="font-size:13px;color:rgba(255,255,255,.5);line-height:1.6;">This is your starting bankroll. The app uses this to track your P&L and ROI over time. You can change it any time in Settings.</div>'
    + '</div>'

    + '<div style="' + _OB_CARD + '">'

    // Real bank
    + '<div style="margin-bottom:18px;">'
    +   '<label style="' + _OB_LBL + '">Real Bank (£)</label>'
    +   '<input id="ob-bank-real" type="number" min="0" step="1" placeholder="e.g. 500" style="' + _OB_INPUT + '" '
    +     'oninput="obBankPreview()">'
    +   '<div style="font-size:11px;color:rgba(255,255,255,.3);margin-top:6px;">Your actual betting bank in pounds.</div>'
    + '</div>'

    // Virtual bank
    + '<div>'
    +   '<label style="' + _OB_LBL + '">Virtual Bank (£)</label>'
    +   '<input id="ob-bank-virt" type="number" min="0" step="1" placeholder="e.g. 500" style="' + _OB_INPUT + '" '
    +     'oninput="obBankPreview()">'
    +   '<div style="font-size:11px;color:rgba(255,255,255,.3);margin-top:6px;">A paper-trading bank to test selections without real money.</div>'
    + '</div>'

    + '</div>'

    + '<button style="' + _OB_BTN + '" onclick="obSaveBank()">Save & Continue →</button>'
    + '<button style="' + _OB_BTN_S + '" onclick="obNext()">Skip for now</button>';
}

function obBankPreview() { /* live preview could go here */ }

function obSaveBank() {
  const real = parseFloat(document.getElementById('ob-bank-real').value) || 0;
  const virt = parseFloat(document.getElementById('ob-bank-virt').value) || 0;
  D.bank = { start: real, current: real };
  if (!D.vBank) D.vBank = {};
  D.vBank.start = virt;
  D.vBank.current = virt;
  save();
  obNext();
}

// ─────────────────────────────────────────────────────────────────
// STEP 3 — Bet Sources
// ─────────────────────────────────────────────────────────────────
const OB_SOURCE_SUGGESTIONS = [
  'Own Form Study', 'Tissue Price', 'Racing Post NB',
  'Tipster', 'Trainer Intel', 'Paddock Watch'
];

function obStepSources() {
  return '<div style="margin-bottom:24px;">'
    + '<div style="font-family:var(--font);font-size:26px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:#fff;margin-bottom:8px;">Your sources</div>'
    + '<div style="font-size:13px;color:rgba(255,255,255,.5);line-height:1.6;">Where do your bets come from? Add your sources so you can track which ones are profitable. You can add more any time in Settings.</div>'
    + '</div>'

    + '<div style="' + _OB_CARD + '">'

    // Quick-add suggestion chips
    + '<div style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.15em;text-transform:uppercase;color:rgba(255,255,255,.35);margin-bottom:10px;">Quick add</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px;" id="ob-suggestions">'
    + OB_SOURCE_SUGGESTIONS.map(function(s) {
        return '<button onclick="obAddSuggestion(\'' + s.replace(/'/g, "\\'") + '\')" '
          + 'style="padding:6px 12px;border-radius:20px;border:1px solid rgba(255,255,255,.2);background:transparent;color:rgba(255,255,255,.6);font-family:var(--font);font-size:12px;font-weight:600;cursor:pointer;">+ ' + s + '</button>';
      }).join('')
    + '</div>'

    // Custom input
    + '<div style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.15em;text-transform:uppercase;color:rgba(255,255,255,.35);margin-bottom:8px;">Or type your own</div>'
    + '<div style="display:flex;gap:8px;">'
    +   '<input id="ob-src-input" type="text" placeholder="e.g. My Trainer Contact" maxlength="40" '
    +     'style="flex:1;' + _OB_INPUT + 'font-size:14px;" '
    +     'onkeydown="if(event.key===\'Enter\')obAddCustomSource()">'
    +   '<button onclick="obAddCustomSource()" '
    +     'style="padding:12px 16px;border-radius:10px;border:none;background:var(--gld2);color:#fff;font-family:var(--font);font-size:13px;font-weight:800;cursor:pointer;flex-shrink:0;">Add</button>'
    + '</div>'

    // Added sources list
    + '<div id="ob-src-list" style="margin-top:14px;"></div>'

    + '</div>'

    + '<button style="' + _OB_BTN + '" onclick="obComplete()">Finish Setup ✓</button>'
    + '<button style="' + _OB_BTN_S + '" onclick="obComplete()">Skip for now</button>';
}

function obAddSuggestion(label) {
  _obSourceAdd(label);
  // Dim the tapped chip
  const btns = document.querySelectorAll('#ob-suggestions button');
  btns.forEach(function(b) {
    if (b.textContent.replace('+ ', '') === label) {
      b.style.opacity = '.3';
      b.disabled = true;
    }
  });
}

function obAddCustomSource() {
  const inp = document.getElementById('ob-src-input');
  if (!inp) return;
  const val = inp.value.trim();
  if (!val) return;
  _obSourceAdd(val);
  inp.value = '';
}

function _obSourceAdd(label) {
  if (!D.settings) D.settings = {};
  if (!D.settings.sources) D.settings.sources = [];
  if (D.settings.sources.some(function(s) {
    return (typeof s === 'object' ? s.label : s) === label;
  })) return; // already exists
  D.settings.sources.push(label);
  save();
  _obRenderSourceList();
}

function _obRenderSourceList() {
  const el = document.getElementById('ob-src-list');
  if (!el) return;
  const sources = (D.settings && D.settings.sources) || [];
  if (!sources.length) { el.innerHTML = ''; return; }
  el.innerHTML = '<div style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.15em;text-transform:uppercase;color:rgba(255,255,255,.35);margin-bottom:8px;">Added</div>'
    + sources.map(function(s, i) {
        const label = typeof s === 'object' ? s.label : s;
        return '<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08);">'
          + '<span style="font-size:13px;color:#fff;">' + label + '</span>'
          + '<button onclick="obRemoveSource(' + i + ')" style="font-size:10px;color:rgba(255,255,255,.35);background:transparent;border:none;cursor:pointer;padding:2px 6px;">✕</button>'
          + '</div>';
      }).join('');
}

function obRemoveSource(i) {
  if (!D.settings || !D.settings.sources) return;
  D.settings.sources.splice(i, 1);
  save();
  _obRenderSourceList();
}

// ─── NEW DESIGN ─── "Get set up" list on Today, instead of the wizard above.
// D.settings.setupList is 'open' or 'done' and syncs with the account. It
// covers people who didn't go through the sign-up steps in auth-nu.js.
let _obListNew = false; // a new account, decided at boot, before anything is saved

const _OB_JOBS = [
  { id: 'name',    title: 'Your name',                  hint: 'Friends see this in leagues' },
  { id: 'banks',   title: 'Set your banks',             hint: 'So your profit adds up' },
  { id: 'sources', title: 'Where your bets come from',  hint: 'See which one makes you money' },
  { id: 'home',    title: 'Add it to your Home Screen', hint: 'Opens like any other app' },
];

function obListOpen() {
  const st = (D.settings || {}).setupList;
  return document.body.classList.contains('ui-new') && st !== 'done' && (st === 'open' || _obListNew);
}

function _obInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function _obJobDone(id) {
  const s = D.settings || {};
  if (id === 'name') return !!(s.displayName || '').trim();
  if (id === 'banks') return !!((D.bank && +D.bank.start > 0) || (D.vBank && +D.vBank.start > 0));
  if (id === 'sources') return !!(s.sources && s.sources.length);
  return s.setupHome === 'done' || _obInstalled();
}

function obListRender() {
  const el = document.getElementById('t-nu-setup');
  if (!el) return;
  if (!obListOpen()) { el.style.display = 'none'; el.innerHTML = ''; return; }
  const done = _OB_JOBS.filter(function(j) { return _obJobDone(j.id); }).length;
  el.style.display = 'block';
  el.innerHTML = '<div class="nu-setup">'
    + '<div class="nu-setup-hdr"><h2 class="nu-setup-title">Get set up</h2><span>' + done + ' of ' + _OB_JOBS.length + ' done</span></div>'
    + _OB_JOBS.map(function(j) {
        const ok = _obJobDone(j.id);
        const hint = ok && j.id === 'name' ? esc(D.settings.displayName) : ok ? 'Done' : j.hint;
        return '<button type="button" class="nu-setup-job" onclick="obJobOpen(\'' + j.id + '\')">'
          + '<span class="nu-setup-mark' + (ok ? ' done' : '') + '">' + (ok ? _obSvg('<path d="M4 12.5l5.5 5.5L20 7"/>', 17, 3) : '') + '</span>'
          + '<span class="nu-setup-txt"><span class="nu-setup-name">' + j.title + '</span><span class="nu-setup-hint">' + hint + '</span></span>'
          + _obSvg('<path d="M9 5l7 7-7 7"/>', 18, 2.5) + '</button>';
      }).join('')
    + '<button type="button" class="nu-setup-hide" onclick="obListFinish(false)">Hide this list</button>'
  + '</div>';
}

function _obSvg(path, size, w) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>';
}

function _obSaveSetup(changes) {
  D.settings = Object.assign(D.settings || {}, { setupList: 'open' }, changes);
  save();
}

// After each job: close the list for good once everything's done
function _obJobSaved() {
  obJobClose();
  if (_OB_JOBS.every(function(j) { return _obJobDone(j.id); })) { obListFinish(true); return; }
  renderToday();
}

function obListFinish(all) {
  _obListNew = false;
  D.onboardingComplete = true;
  _obSaveSetup({ setupList: 'done' });
  localStorage.setItem(_IG_KEY, '1'); // the list already offered the Home Screen steps
  renderToday();
  _lgToast(all ? 'You\u2019re all set up' : 'You can change these in Settings');
}

// ── One job, full screen ──
let _obSources = [];
function obJobOpen(id) {
  if (id === 'home') { igShow(true); return; }
  obJobClose();
  const m = document.createElement('div');
  m.id = 'nu-setup-job';
  m.setAttribute('role', 'dialog');
  m.setAttribute('aria-modal', 'true');
  document.body.appendChild(m);
  if (id === 'sources') _obSources = ((D.settings || {}).sources || []).map(function(s) { return typeof s === 'object' ? s.label : s; });
  _obJobDraw(id);
}
function obJobClose() {
  const m = document.getElementById('nu-setup-job');
  if (m) m.remove();
}

function _obJobDraw(id) {
  const m = document.getElementById('nu-setup-job');
  if (!m) return;
  const field = function(fid, label, value, hint, attrs) {
    return '<div class="nu-auth-field"><label class="nu-auth-label" for="' + fid + '">' + label + '</label>'
      + (attrs.money ? '<div class="nu-auth-field-money">' : '')
      + '<input id="' + fid + '" class="nu-auth-input' + (attrs.money ? ' money' : '') + '" ' + attrs.html + ' value="' + esc(value) + '">'
      + (attrs.money ? '</div>' : '')
      + (hint ? '<div class="nu-auth-hint">' + hint + '</div>' : '') + '</div>';
  };
  let title, sub, body, btn = 'Save';
  if (id === 'name') {
    title = 'What should<br>we call you?'; sub = 'Friends see this in leagues.';
    body = field('nu-job-name', 'Your name', (D.settings || {}).displayName || _nuSuSuggestName(), '', { html: 'type="text" autocomplete="nickname" maxlength="24"' });
  } else if (id === 'banks') {
    const v = function(b) { return b && +b.start > 0 ? String(b.start) : ''; };
    const money = { money: true, html: 'type="number" min="0" step="1" inputmode="decimal" placeholder="0.00"' };
    title = 'Set your<br>banks'; sub = 'Your profit and stats are worked out from these. Change them any time in Settings.';
    body = field('nu-job-real', 'Real bank', v(D.bank), 'The money you actually bet with.', money)
      + field('nu-job-virt', 'Virtual bank', v(vBankOf(false)), 'Pretend money for testing ideas.', money);
  } else {
    title = 'Where do your<br>bets come from?'; sub = 'Pick any. Stats will show which one makes you money.';
    const base = _NU_SOURCE_CHIPS.filter(function(s) { return s !== 'The model' || canSeeModel(); });
    body = '<div class="nu-setup-chips">' + [...new Set(base.concat(_obSources))].map(function(s) {
        const on = _obSources.includes(s);
        return '<button type="button" class="nu-auth-chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" onclick="_obSourceTap(\'' + esc(jsq(s)) + '\')">' + esc(s) + '</button>';
      }).join('') + '</div>'
      + field('nu-job-src', 'Add your own', '', '', { html: 'type="text" autocomplete="off" maxlength="40" onkeydown="if(event.key===\'Enter\'){event.preventDefault();_obSourceType();}"' });
  }
  m.innerHTML = '<div class="nu-auth-screen"><div class="nu-auth-wrap">'
    + '<div class="nu-auth-topbar"><button type="button" class="nu-auth-back" onclick="obJobClose()">' + _obSvg('<path d="M15 5l-7 7 7 7"/>', 18, 2.5) + 'Today</button></div>'
    + '<h1 class="nu-auth-title">' + title + '</h1><div class="nu-auth-sub">' + sub + '</div>' + body
    + '<div id="nu-job-err" class="nu-setup-err" role="alert"></div>'
    + '<button type="button" class="nu-btn nu-btn-solid-accent" style="margin-top:auto;" onclick="_obJobSave(\'' + id + '\')">' + btn + '</button>'
  + '</div></div>';
}

function _obSourceTap(s) {
  const i = _obSources.indexOf(s);
  if (i < 0) _obSources.push(s); else _obSources.splice(i, 1);
  const typed = document.getElementById('nu-job-src').value;
  _obJobDraw('sources');
  document.getElementById('nu-job-src').value = typed;
}
function _obSourceType() {
  const v = document.getElementById('nu-job-src').value.trim();
  if (v && !_obSources.includes(v)) _obSources.push(v);
  _obJobDraw('sources');
}

function _obJobSave(id) {
  const err = function(t) { document.getElementById('nu-job-err').textContent = t; };
  const val = function(fid) { return document.getElementById(fid).value.trim(); };
  if (id === 'name') {
    const name = val('nu-job-name');
    if (name.length < 2) { err('Your name needs at least 2 letters.'); return; }
    if (_NU_RESERVED_NAMES.includes(name.toLowerCase())) { err('That name is taken. Try another.'); return; }
    _obSaveSetup({ displayName: name });
  } else if (id === 'banks') {
    const real = parseFloat(val('nu-job-real')) || 0, virt = parseFloat(val('nu-job-virt')) || 0;
    if (real < 0 || virt < 0) { err('A bank can\u2019t be less than zero.'); return; }
    if (!real && !virt) { err('Put an amount in at least one.'); return; }
    // Keep any profit or loss already made on top of the new starting amount
    const set = function(b, start) {
      const moved = (+b.current || 0) - (+b.start || 0);
      b.start = start; b.current = Math.round((start + moved) * 100) / 100;
    };
    D.bank = D.bank || {}; set(D.bank, real);
    if (vIsSplit()) vSetStart(false, virt); else set(getVBank(), virt);
    _obSaveSetup({});
    updHdr(); renderBkCard();
  } else {
    const typed = val('nu-job-src');
    if (typed && !_obSources.includes(typed)) _obSources.push(typed);
    if (!_obSources.length) { err('Pick at least one.'); return; }
    const had = (D.settings || {}).sources || [];
    _obSaveSetup({ sources: _obSources.map(function(s) {
      return had.find(function(h) { return (typeof h === 'object' ? h.label : h) === s; }) || s;
    }) });
    if (typeof renderSources === 'function') renderSources();
    if (typeof renderSetSources === 'function') renderSetSources();
  }
  _obJobSaved();
}
