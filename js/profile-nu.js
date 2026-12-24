// ── Profile and Settings, new design (body.ui-new) ──
// Full-screen pages drawn into #nu-prof. The old profile sheet and Settings
// card stay in index.html for ?ui=old. Both banks are always worked out from
// "started with" plus the bets (updHdr in ui-shell.js), so that is the only
// bank figure to edit here.
let _pfPage = 'home', _pfDirty = false;
const _pfLent = {}; // old Settings panels borrowed by a page, and where they live

function _pfOpen(page) {
  let el = document.getElementById('nu-prof');
  if (!el) {
    el = document.createElement('div');
    el.id = 'nu-prof';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Your profile');
    el.addEventListener('keydown', function(e) { if (e.key === 'Escape') _pfBack(); });
    document.body.appendChild(el);
    _pfDirty = false;
  }
  _pfGo(page || 'home');
}
function _pfClose() {
  const el = document.getElementById('nu-prof');
  if (!el) return;
  _pfReturn();
  el.remove();
  if (_pfDirty) renderSwCard();
}
const _PF_UP = { settings: 'home', coach: 'home', guide: 'home', topic: 'guide' }; // everything else belongs to Settings
function _pfBack() {
  if (_pfPage === 'home') _pfClose();
  else _pfGo(_PF_UP[_pfPage] || 'settings');
}
function _pfThen(fn) { _pfClose(); fn(); }

function _pfBorrow(id) {
  const n = document.getElementById(id), to = document.getElementById('nu-pf-lent');
  if (!n || !to) return;
  _pfLent[id] = { parent: n.parentNode, next: n.nextSibling };
  to.appendChild(n);
}
function _pfReturn() {
  Object.keys(_pfLent).forEach(function(id) {
    const n = document.getElementById(id), was = _pfLent[id];
    if (n) was.parent.insertBefore(n, was.next);
    delete _pfLent[id];
  });
}

function _pfGo(page, keep) {
  const el = document.getElementById('nu-prof');
  if (!el) return;
  const top = keep ? el.scrollTop : 0;
  _pfReturn();
  _pfPage = page;
  el.innerHTML = '<div class="nu-pf-in">' + _PF_PAGES[page]() + '</div>';
  el.scrollTop = top;
  if (page === 'coach') _coDraw(true);
  if (page === 'checklist') { _pfBorrow('cp-rules'); renderCmdRules(); }
  if (page === 'model') { _pfBorrow('set-panel-model'); renderModelStats(); }
  if (page === 'tools') { document.getElementById('racing-api-status').innerHTML = ''; _pfBorrow('racing-api-status'); }
  if (!keep) { const h = el.querySelector('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
}

// ── Pieces ──
function _pfMoney(n) {
  if ((D.settings || {}).balancesHidden) return '<span aria-label="hidden">£••••</span>';
  n = +n || 0;
  const s = (n < 0 ? '-' : '') + '£' + Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '<span>' + s + '</span>';
}
// The same figures as the app header
function _pfBankNow(virt) {
  updHdr();
  return parseFloat(document.getElementById(virt ? 'hvbank' : 'hbank').textContent) || 0;
}
function _pfSources() {
  return ((D.settings || {}).sources || []).map(function(s) { return typeof s === 'object' ? s.label : s; });
}
function _pfX(back) {
  return '<button class="nu-lbo-close" aria-label="' + (back ? 'Back' : 'Close') + '" onclick="' + (back ? '_pfBack()' : '_pfClose()') + '">'
    + _obSvg(back ? '<path d="M15 5l-7 7 7 7"/>' : '<path d="M6 6l12 12M18 6L6 18"/>', 18, 2.6) + '</button>';
}
function _pfHead(title) { return '<div class="nu-pf-head">' + _pfX(true) + '<h1>' + title + '</h1></div>'; }
function _pfRow(name, act, value, sub) {
  return '<button class="nu-pf-row" onclick="' + act + '"><span class="nu-pf-name">' + name + (sub ? '<span class="nu-pf-hint">' + sub + '</span>' : '') + '</span>'
    + (value || '') + _RC_CHEV + '</button>';
}
function _pfTog(name, act, on, sub) {
  return '<button class="nu-pf-row" role="switch" aria-checked="' + on + '" onclick="' + act + '"><span class="nu-pf-name">' + name + (sub ? '<span class="nu-pf-hint">' + sub + '</span>' : '') + '</span>'
    + '<span class="nu-pf-val">' + (on ? 'On' : 'Off') + '</span><span class="nu-pf-tog"><i></i></span></button>';
}
function _pfVal(v) { return '<span class="nu-pf-val">' + v + '</span>'; }
function _pfCash(n) { return '<span class="nu-pf-cash">' + _pfMoney(n) + '</span>'; }
function _pfGroup(title, rows) { return '<section class="nu-pf-group"><h2>' + title + '</h2><div class="nu-pf-rows">' + rows + '</div></section>'; }
function _pfField(id, label, value, attrs, hint, money) {
  return '<div class="nu-auth-field"><label class="nu-auth-label" for="' + id + '">' + label + '</label>'
    + (money ? '<div class="nu-auth-field-money">' : '') + '<input id="' + id + '" class="nu-auth-input' + (money ? ' money' : '') + '" value="' + esc(value) + '" ' + attrs + '>' + (money ? '</div>' : '')
    + (hint ? '<div class="nu-pf-hint">' + hint + '</div>' : '') + '</div>';
}
function _pfSaveBtn(act, label) {
  return '<div id="nu-pf-err" class="nu-setup-err" role="alert"></div><div class="nu-pf-end"><button class="nu-btn nu-btn-solid-accent" onclick="' + act + '">' + (label || 'Save changes') + '</button></div>';
}
function _pfErr(t) { document.getElementById('nu-pf-err').textContent = t; }
function _pfDone(t) { save(); _pfDirty = true; _pfGo('settings'); _lgToast(t); }

// ── Pages ──
const _PF_PAGES = {
  home: function() {
    const name = ((D.settings || {}).displayName || '').trim();
    const stat = function(l, v) { return '<div><span>' + l + '</span><strong>' + v + '</strong></div>'; };
    return '<div class="nu-pf-close">' + _pfX() + '</div>'
      + '<div class="nu-pf-ticket"><div class="nu-pf-who"><div><h1' + (name.length > 9 || !name ? ' class="long"' : '') + '>' + esc(name || 'Your profile') + '</h1><div class="nu-pf-mail">' + esc(window._rpUserEmail || '') + '</div></div>'
      + '<img src="icons/icon-192.png" alt="" width="56" height="56"></div><div class="nu-tear"><span></span></div>'
      + '<div class="nu-pf-stats">' + stat('Real bank', _pfMoney(_pfBankNow(false))) + stat('Virtual bank', _pfMoney(_pfBankNow(true)))
      + stat('Bets logged', (D.bets || []).length) + stat('Horses tracked', (D.watchlist || []).length) + '</div></div>'
      + '<div class="nu-pf-rows nu-pf-menu">' + _pfRow('Settings', "_pfGo('settings')", '', 'Banks, stakes, bet sources, alerts')
      + _pfRow('Coach', "_pfGo('coach')", '', 'Where your betting could be tighter')
      + _pfRow('Guide', "_pfGo('guide')", '', 'How everything works') + '</div>'
      + '<div class="nu-pf-end"><button class="nu-btn nu-pf-line" onclick="authSignOut()">Sign out</button>'
      + '<div class="nu-pf-small"><button onclick="authDeleteAccountPrompt()">Delete account</button><button onclick="showToS()">Terms and privacy</button></div></div>';
  },
  settings: function() {
    const s = D.settings || {}, n = _pfSources().length, ck = s.checklistEnabled !== false;
    return _pfHead('Settings')
      + _pfGroup('Money', _pfRow('Real bank', "_pfGo('real')", _pfCash(_pfBankNow(false))) + _pfRow('Virtual bank', "_pfGo('virt')", _pfCash(_pfBankNow(true)))
        + _pfRow('One point', "_pfGo('point')", _pfCash(getPointValue())))
      + _pfGroup('Betting', _pfRow('Bet sources', "_pfGo('sources')", _pfVal(n ? n + ' added' : 'None yet'))
        + _pfTog('Checklist before a bet', '_pfChecklist()', ck) + (ck ? _pfRow('Checklist questions', "_pfGo('checklist')") : ''))
      + _pfGroup('App', _pfRow('Name in leagues', "_pfGo('name')", _pfVal(esc((s.displayName || '').trim() || 'Not set'))) + _pfAlertsRow()
        + _pfRow('Add to Home Screen', 'igShow()') + _pfRow('Your data', "_pfGo('data')", _pfVal('Export, import, clear'))
        + (MODEL_OWNER_IDS.includes(SUPA_USER_ID) ? _pfRow('Model', "_pfGo('model')") + _pfRow('Tools', "_pfGo('tools')", _pfVal('Racing feed, recording')) : ''));
  },
  real: function() { return _pfBankPage(false); },
  virt: function() { return _pfBankPage(true); },
  point: function() {
    return _pfHead('One point') + '<p class="nu-pf-txt">Your stake comes from how sure you are. Set what one point is worth and the rest follows.</p>'
      + _pfField('nu-pf-pv', 'One point is worth', getPointValue().toFixed(2), 'type="number" min="0.5" step="0.5" inputmode="decimal" oninput="_pfStakes()"', '', true)
      + '<div class="nu-pf-rows nu-pf-menu" id="nu-pf-stakes">' + _pfStakeRows(getPointValue()) + '</div>' + _pfSaveBtn('_pfSavePoint()');
  },
  sources: function() {
    const list = _pfSources();
    return _pfHead('Bet sources') + '<p class="nu-pf-txt">Pick one each time you log a bet. Stats shows which ones make you money.</p>'
      + (list.length ? '<div class="nu-pf-rows">' + list.map(function(s, i) {
          return '<div class="nu-pf-row"><span class="nu-pf-name">' + esc(s) + '</span><button class="nu-pf-link" aria-label="Remove ' + esc(s) + '" onclick="_pfDropSource(' + i + ')">Remove</button></div>';
        }).join('') + '</div>' : '<p class="nu-pf-txt">Nothing added yet.</p>')
      + '<div class="nu-pf-add">' + _pfField('nu-pf-src', 'Add a source', '', 'type="text" maxlength="40" autocomplete="off" onkeydown="if(event.key===\'Enter\')_pfAddSource()"')
      + '<button class="nu-btn nu-btn-solid-accent" onclick="_pfAddSource()">Add</button></div><div id="nu-pf-err" class="nu-setup-err" role="alert"></div>'
      + '<p class="nu-pf-hint">Taking one off the list doesn’t change bets you’ve already logged.</p>';
  },
  name: function() {
    return _pfHead('Name in leagues') + '<p class="nu-pf-txt">What friends see next to your picks.</p>'
      + _pfField('nu-pf-nick', 'Your name', (D.settings || {}).displayName || '', 'type="text" maxlength="24" autocomplete="nickname"') + _pfSaveBtn('_pfSaveName()');
  },
  checklist: function() { return _pfHead('Questions') + '<p class="nu-pf-txt">What you’re asked before you log a bet.</p><div id="nu-pf-lent"></div>'; },
  data: function() {
    return _pfHead('Your data')
      + _pfGroup('Keep a copy', '<div class="nu-pf-btns"><button class="nu-btn nu-pf-line" onclick="exportData()">Export everything</button>'
        + '<button class="nu-btn nu-pf-line" onclick="importDataPrompt()">Import a copy</button></div><p class="nu-pf-hint">Importing replaces everything you have now.</p>')
      + _pfGroup('Clear bets', '<p class="nu-pf-txt">This can’t be undone. Your horses, sources and starting banks stay.</p>'
        + '<div class="nu-pf-btns"><button class="nu-btn nu-pf-line" onclick="_pfClear(_clearRealBets)">Clear real bets</button><button class="nu-btn nu-pf-line" onclick="_pfClear(_clearVirtBets)">Clear virtual bets</button></div>');
  },
  model: function() { return _pfHead('Model') + '<div id="nu-pf-lent"></div>'; },
  tools: function() {
    return _pfHead('Tools')
      + _pfGroup('Racing feed', '<p class="nu-pf-txt">Checks that racecards and results are coming through.</p><button class="nu-btn nu-pf-line" onclick="testRacingAPI()">Test the feed</button><div id="nu-pf-lent"></div>')
      + _pfGroup('Recording', '<p class="nu-pf-txt">Scrolls the app by itself, for filming a demo.</p><button class="nu-btn nu-pf-line" onclick="_pfThen(initAutoScroll)">Start scrolling</button>');
  },
};

// ── Banks ──
function _pfBankPage(virt) {
  const b = virt ? getVBank() : D.bank, start = +b.start || 0, now = _pfBankNow(virt), diff = Math.round((now - start) * 100) / 100;
  const out = (virt ? b.bets : D.bets || []).filter(_nuStWaiting).reduce(function(a, x) { return a + (parseFloat(x.stake) || 0); }, 0);
  const line = !start && !diff ? 'Set what you started with below' : diff ? (diff > 0 ? 'Up ' : 'Down ') + _pfMoney(Math.abs(diff)) + ' from ' + _pfMoney(start) : 'Level with what you started with';
  return _pfHead(virt ? 'Virtual bank' : 'Real bank')
    + '<div class="nu-pf-bank"><span>' + (virt ? 'Pretend money, for testing ideas' : 'In your bank now') + '</span><strong>' + _pfMoney(now) + '</strong><span>' + line + '</span>'
    + (out ? '<span>' + _pfMoney(out) + ' is out on bets waiting for a result</span>' : '') + '</div>'
    + _pfField('nu-pf-start', 'Started with', start ? start.toFixed(2) : '', 'type="number" min="0" step="1" inputmode="decimal" placeholder="0.00"',
      virt ? 'Your bets are added and taken off from here.' : 'Your bets are added and taken off from here. If the total doesn’t match your bookmaker, change this.', true)
    + _pfSaveBtn('_pfSaveBank(' + virt + ')');
}
function _pfSaveBank(virt) {
  const v = parseFloat(document.getElementById('nu-pf-start').value);
  if (!(v >= 0) || (virt && !v)) { _pfErr(virt ? 'Enter an amount above zero.' : 'Enter an amount, zero or more.'); return; }
  if (!D.bank) D.bank = { start: 0, current: 0 };
  (virt ? getVBank() : D.bank).start = Math.round(v * 100) / 100;
  updHdr(); // works out the new total before it's saved
  renderBkCard();
  _pfDone('Bank saved');
}

// ── Point value ──
function _pfStakeRows(pv) {
  return ['Speculative', 'Interested', 'Solid', 'Strong', 'Best bet'].map(function(l, i) {
    const p = CONF_PTS[i];
    return '<div class="nu-pf-row"><span class="nu-pf-name">' + l + '</span>' + _pfVal(p + (p === 1 ? ' point' : ' points')) + '<span class="nu-pf-cash">' + fp(p * pv) + '</span></div>';
  }).join('');
}
function _pfStakes() { document.getElementById('nu-pf-stakes').innerHTML = _pfStakeRows(parseFloat(document.getElementById('nu-pf-pv').value) || 0); }
function _pfSavePoint() {
  const v = parseFloat(document.getElementById('nu-pf-pv').value);
  if (!(v > 0)) { _pfErr('Enter an amount above zero.'); return; }
  D.settings.pointValue = Math.round(v * 100) / 100;
  _pfDone('Point value saved');
}

// ── Sources, name, checklist, data ──
function _pfAddSource() {
  const v = document.getElementById('nu-pf-src').value.trim();
  if (!v) { _pfErr('Type a name for it.'); return; }
  if (_pfSources().concat('Own Form Study', 'Model').some(function(s) { return s.toLowerCase() === v.toLowerCase(); })) { _pfErr('You already have that one.'); return; }
  (D.settings.sources = D.settings.sources || []).push({ label: v, type: 'tip' });
  _pfSourcesSaved();
  document.getElementById('nu-pf-src').focus();
}
function _pfDropSource(i) { D.settings.sources.splice(i, 1); _pfSourcesSaved(); }
function _pfSourcesSaved() { save(); _pfDirty = true; renderSetSources(); _pfGo('sources', true); }
function _pfSaveName() {
  const v = document.getElementById('nu-pf-nick').value.trim();
  if (v.length < 2) { _pfErr('Your name needs at least 2 letters.'); return; }
  if (_NU_RESERVED_NAMES.includes(v.toLowerCase())) { _pfErr('That name is taken. Try another.'); return; }
  D.settings.displayName = v;
  _pfDone('Name saved');
}
function _pfChecklist() {
  D.settings.checklistEnabled = D.settings.checklistEnabled === false;
  save(); _pfDirty = true;
  _pfGo('settings', true);
}
function _pfClear(fn) { fn(); _pfDirty = true; _pfGo('data', true); }

// ── Alerts ──
function _pfAlertsRow() {
  const name = 'Alerts when your horses run';
  const stuck = function(v, sub) { return '<div class="nu-pf-row"><span class="nu-pf-name">' + name + '<span class="nu-pf-hint">' + sub + '</span></span>' + _pfVal(v) + '</div>'; };
  if (!notifSupported()) return stuck('Not available', 'On an iPhone, add the app to your Home Screen first.');
  if (notifPermission() === 'denied') return stuck('Blocked', 'Allow notifications for Racing Puzzle in your phone’s settings.');
  return _pfTog(name, '_pfAlerts()', _pfAlertsOn(), notifFromServer() ? 'In the morning, before each race, and with the result' : 'While the app is open')
    + (_pfAlertsOn() ? _pfRow('Send a test alert', 'notifTest()') : '');
}
function _pfAlertsOn() {
  return notifPermission() === 'granted' && localStorage.getItem('rp-notif-disabled') !== '1' && localStorage.getItem('rp-notif-paused') !== '1';
}
async function _pfAlerts() {
  if (notifPermission() !== 'granted') await notifRequestPermission();
  else if (localStorage.getItem('rp-notif-disabled') === '1') await notifReEnable();
  else notifTogglePause();
  if (_pfPage === 'settings') _pfGo('settings', true);
}

// ── Checklist questions (rules.js reads and saves them by these ids) ──
function _pfChecksHTML() {
  const kinds = { scale: 'Scored 1 to 5', multi: 'Pick one', auto: 'Filled in for you' };
  const icon = function(act, label, path) { return '<button class="nu-pf-ic" aria-label="' + label + '" onclick="' + act + '">' + _obSvg(path, 18, 2.4) + '</button>'; };
  const list = function(type, title, items) {
    return '<section class="nu-pf-group"><h2>' + title + '</h2>' + items.map(function(c, i) {
      const k = type + '-' + i, n = ' question ' + (i + 1);
      return '<div class="nu-pf-q"><div class="nu-pf-q-top"><span class="nu-pf-hint">' + (kinds[c.type] || 'Yes or no') + '</span>'
        + (i ? icon("_cksMoveItem('" + type + "'," + i + ',-1)', 'Move up' + n, '<path d="M5 15l7-7 7 7"/>') : '')
        + (i < items.length - 1 ? icon("_cksMoveItem('" + type + "'," + i + ',1)', 'Move down' + n, '<path d="M5 9l7 7 7-7"/>') : '')
        + icon("_cksDelItem('" + type + "'," + i + ')', 'Remove' + n, '<path d="M6 6l12 12M18 6L6 18"/>') + '</div>'
        + '<input class="nu-auth-input" id="cks-t-' + k + '" aria-label="Question ' + (i + 1) + '" value="' + esc(c.t) + '">'
        + '<input class="nu-auth-input nu-pf-q-help" id="cks-s-' + k + '" aria-label="Help for' + n + '" value="' + esc(c.s) + '">'
        + (c.type === 'multi' ? (c.options || []).map(function(o, j) {
            return '<div class="nu-pf-q-opt"><input class="nu-auth-input" id="cks-opt-lbl-' + k + '-' + j + '" aria-label="Answer ' + (j + 1) + '" value="' + esc(o.label) + '">'
              + '<input class="nu-auth-input" id="cks-opt-scr-' + k + '-' + j + '" type="number" min="0" max="100" aria-label="Score for answer ' + (j + 1) + '" value="' + esc(o.score) + '"></div>';
          }).join('') : '') + '</div>';
    }).join('') + '<div class="nu-pf-btns"><button class="nu-btn nu-pf-line" onclick="_cksAddItem(\'' + type + '\')">Add a question</button>'
      + '<button class="nu-btn nu-btn-solid-accent" onclick="_cksSave(\'' + type + '\');_lgToast(\'Questions saved\')">Save</button></div></section>';
  };
  return list('own', 'Your own picks', D.cksOwn) + list('tip', 'Everyone else’s tips', D.cksTip);
}
