// ── Real bank: money in and out ──
// Each one is its own row in settings, 'move:<id>', holding JSON: a amount (minus
// for money out), d day, t time ('' if not known), n note. The bank is what you
// started with, plus these, plus your bets. They are never profit: anything that
// shows how your bets did must leave them out.
let _bkDraft = null; // what's typed on the form, kept while the limit page is up

function _bkRead(v) { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return null; } }
function _bkRound(n) { return Math.round(n * 100) / 100; }
// Oldest first. One with no time counts as the start of its day
function bankMoves() {
  const s = D.settings || {};
  return Object.keys(s).filter(function(k) { return k.startsWith('move:'); }).map(function(k) {
    const m = _bkRead(s[k]) || {};
    return { id: k.slice(5), a: +m.a || 0, d: String(m.d || ''), t: /^\d\d:\d\d$/.test(m.t) ? m.t : '', n: String(m.n || '') };
  }).filter(function(m) { return m.a && /^\d{4}-\d\d-\d\d$/.test(m.d); })
    .sort(function(x, y) { return (x.d + x.t).localeCompare(y.d + y.t) || x.id.localeCompare(y.id); });
}
function _bkSum(list) { return _bkRound(list.reduce(function(a, m) { return a + m.a; }, 0)); }
function bankMoved() { return _bkSum(bankMoves()); }
function _bkTotals() {
  const all = bankMoves(), inn = all.filter(function(m) { return m.a > 0; }), out = all.filter(function(m) { return m.a < 0; });
  return { start: +(D.bank || {}).start || 0, paid: _bkRound((+(D.bank || {}).start || 0) + _bkSum(inn)), out: -_bkSum(out) };
}
// "from £100", or "from £200 paid in, £50 taken out"
function bankFromSay() {
  const t = _bkTotals();
  return 'from ' + _nuStCash(t.paid) + (t.paid !== t.start ? ' paid in' : '') + (t.out ? ', ' + _nuStCash(t.out) + ' taken out' : '');
}

// The most you'll pay in each month. A higher one waits until the day after
function bankLimit() {
  const s = D.settings || {}, next = _bkRead(s.bankLimitNext);
  return next && next.from && next.from <= td() ? +next.v || 0 : +s.bankLimit || 0;
}
function _bkNextLimit() { const n = _bkRead((D.settings || {}).bankLimitNext); return n && n.from > td() ? n : null; }
function _bkPaidThisMonth(but) {
  return _bkSum(bankMoves().filter(function(m) { return m.a > 0 && m.id !== but && m.d.slice(0, 7) === td().slice(0, 7); }));
}
function _bkMonth() { return new Date(td() + 'T12:00').toLocaleDateString('en-GB', { month: 'long' }); }
function _bkDay(d) { return d === td() ? 'Today' : new Date(d + 'T12:00').toLocaleDateString('en-GB', Object.assign({ day: 'numeric', month: 'long' }, d.slice(0, 4) === td().slice(0, 4) ? {} : { year: 'numeric' })); }

function _bkPage() {
  const now = _pfBankNow(false), t = _bkTotals(), wait = (D.bets || []).filter(_nuStWaiting), out = wait.reduce(function(a, b) { return a + (parseFloat(b.stake) || 0); }, 0);
  const bets = _bkRound(now + out - t.paid + t.out), lim = bankLimit(), paid = _bkPaidThisMonth(), left = _bkRound(lim - paid), next = _bkNextLimit();
  const first = (D.bets || []).map(function(b) { return b.date || ''; }).filter(Boolean).sort()[0];
  const col = function(l, v) { return '<div><span>' + l + '</span><b>' + v + '</b></div>'; };
  const row = function(act, name, sub, v) { return '<button class="nu-pf-row nu-bk-row" onclick="' + act + '"><span class="nu-pf-name">' + name + '<span class="nu-pf-hint">' + sub + '</span></span><span class="nu-pf-cash">' + v + '</span>' + _RC_CHEV + '</button>'; };
  return _pfHead('Real bank')
    + '<div class="nu-pf-bank nu-bk-now"><span>In your bank now</span><strong>' + _pfMoney(now) + '</strong><div class="nu-bk-cols">' + col('Paid in', _bkCash(t.paid)) + col('Taken out', _bkCash(t.out)) + col('From bets', _bkCash(bets)) + '</div>'
      + (out ? '<span>' + _pfMoney(out) + ' is out on bets waiting for a result</span>' : '') + '</div>'
    + '<div class="nu-pf-btns nu-bk-two"><button class="nu-btn nu-pf-line" onclick="_bkNew(1)">Money in</button><button class="nu-btn nu-pf-line" onclick="_bkNew(-1)">Money out</button></div>'
    + (lim ? '<section class="nu-pf-group"><div class="nu-bk-h"><h2>' + _bkMonth() + ' limit</h2><button class="nu-pf-link" onclick="_pfGo(\'banklimit\')">Change</button></div>'
        + '<div class="nu-bk-bar"><i style="width:' + Math.min(100, paid / lim * 100).toFixed(0) + '%"></i></div>'
        + '<div class="nu-bk-used"><span>' + _bkCash(paid) + ' paid in this month</span><span>' + (left < 0 ? _bkCash(-left) + ' over ' : _bkCash(left) + ' left of ') + _bkCash(lim) + '</span></div>'
        + (next ? '<p class="nu-pf-hint">' + (+next.v ? 'Goes up to ' + _bkCash(next.v) : 'Comes off') + ' tomorrow.</p>' : '') + '</section>'
      : '<div class="nu-pf-rows nu-pf-menu">' + _pfRow('Set a monthly limit', "_pfGo('banklimit')", '', 'The most you’ll pay in each month') + '</div>')
    + _pfGroup('Money in and out', bankMoves().reverse().map(function(m) {
        return row('_bkEdit(\'' + esc(jsq(m.id)) + '\')', m.a > 0 ? 'Paid in' : 'Taken out', [_bkDay(m.d) + (m.t ? ', ' + m.t : ''), esc(m.n)].filter(Boolean).join('. '), (m.a > 0 ? '+' : '') + _bkCash(m.a));
      }).join('') + row("_pfGo('bankstart')", 'Started with', first ? _bkDay(first) : 'Before your first bet', t.start ? '+' + _bkCash(t.start) : 'Set'))
    + '<p class="nu-pf-hint nu-bk-foot">Tap one to change it. Money in never counts as winnings in your stats.</p>';
}
// Whole pounds without the pence
function _bkCash(n) { return _pfMoney(n).replace(/\.00(?=<)/, ''); }

function _bkNew(sign) {
  const n = new Date();
  _bkDraft = { id: '', sign: sign, a: '', d: td(), t: String(n.getHours()).padStart(2, '0') + ':' + String(n.getMinutes()).padStart(2, '0'), n: '' };
  _pfGo('bankmove');
}
function _bkEdit(id) {
  const m = bankMoves().find(function(x) { return x.id === id; });
  if (!m) return;
  _bkDraft = { id: id, sign: m.a < 0 ? -1 : 1, a: Math.abs(m.a).toFixed(2), d: m.d, t: m.t, n: m.n };
  _pfGo('bankmove');
}
function _bkForm() {
  const f = _bkDraft || (_bkDraft = { id: '', sign: 1, a: '', d: td(), t: '', n: '' }), inn = f.sign > 0;
  return _pfHead(inn ? 'Money in' : 'Money out')
    + '<p class="nu-pf-txt">Log what you’ve ' + (inn ? 'paid in to' : 'taken out of') + ' your bookmaker. The app doesn’t move any money.</p>'
    + '<div class="nu-bk-form">' + _pfField('nu-bk-a', 'How much', f.a, 'type="number" min="0" step="any" inputmode="decimal" placeholder="0.00" oninput="_bkTyped()"', '', true)
    + '<div class="nu-bk-when">' + _pfField('nu-bk-d', 'Day', f.d, 'type="date" max="' + td() + '" oninput="_bkTyped()"') + _pfField('nu-bk-t', 'Time', f.t, 'type="time" oninput="_bkTyped()"') + '</div>'
    + _pfField('nu-bk-n', 'Note, if you want one', f.n, 'type="text" maxlength="40" autocomplete="off" placeholder="Which bookmaker" oninput="_bkTyped()"') + '</div>'
    + '<div id="nu-bk-after">' + _bkAfter() + '</div>'
    + '<div id="nu-pf-err" class="nu-setup-err" role="alert"></div><div class="nu-pf-end"><button class="nu-btn nu-btn-solid-accent" onclick="_bkSave()">' + (f.id ? 'Save changes' : inn ? 'Save money in' : 'Save money out') + '</button>'
    + (f.id ? '<button class="nu-btn nu-pf-line nu-bk-del" onclick="_bkDelete()">Delete it</button>' : '') + '</div>';
}
function _bkTyped() {
  ['a', 'd', 't', 'n'].forEach(function(k) { _bkDraft[k] = document.getElementById('nu-bk-' + k).value.trim(); });
  _pfErr('');
  document.getElementById('nu-bk-after').innerHTML = _bkAfter();
}
// What saving it will do
function _bkAfter() {
  const f = _bkDraft, a = _bkRound(parseFloat(f.a) || 0);
  if (!(a > 0)) return '';
  const was = bankMoves().find(function(m) { return m.id === f.id; }), by = f.sign * a - (was ? was.a : 0), t = _bkTotals(), lim = bankLimit();
  const thisMonth = (f.d || '').slice(0, 7) === td().slice(0, 7), line = function(l, v) { return '<div><span>' + l + '</span><b>' + v + '</b></div>'; };
  return '<div class="nu-bk-after">' + line('Your bank goes to', _bkCash(_bkRound(_pfBankNow(false) + by)))
    + (f.sign > 0 ? line('Paid in altogether', _bkCash(_bkRound(t.paid + by))) : line('Taken out altogether', _bkCash(_bkRound(t.out - by))))
    + (f.sign > 0 && lim && thisMonth ? (function() { const left = _bkRound(lim - _bkPaidThisMonth(f.id) - a); return line(left < 0 ? 'Over ' + _bkMonth() + '’s limit by' : 'Left of ' + _bkMonth() + '’s limit', _bkCash(Math.abs(left))); })() : '') + '</div>';
}
function _bkOver() {
  const f = _bkDraft, lim = bankLimit();
  return f.sign > 0 && lim > 0 && f.d.slice(0, 7) === td().slice(0, 7) && _bkPaidThisMonth(f.id) + (parseFloat(f.a) || 0) > lim + .001;
}
function _bkSave(sure) {
  const f = _bkDraft, a = _bkRound(parseFloat(f.a) || 0);
  if (!sure) {
    if (!(a > 0)) { _pfErr('Enter an amount above zero.'); return; }
    if (!/^\d{4}-\d\d-\d\d$/.test(f.d)) { _pfErr('Pick the day.'); return; }
    if (f.d > td()) { _pfErr('That day hasn’t come yet.'); return; }
    if (_bkOver()) { _pfGo('bankover'); return; }
  }
  D.settings = D.settings || {};
  D.settings['move:' + (f.id || gid())] = JSON.stringify({ a: f.sign * a, d: f.d, t: f.t || '', n: f.n || '' });
  _bkDone(f.id ? 'Changes saved' : f.sign > 0 ? 'Money in saved' : 'Money out saved');
}
function _bkDelete() {
  if (!confirm('Delete this ' + (_bkDraft.sign > 0 ? 'money in' : 'money out') + '? Your bank will change to match.')) return;
  delete D.settings['move:' + _bkDraft.id];
  _bkDone('Deleted');
}
function _bkDone(t) {
  _bkDraft = null;
  updHdr(); // works out the new total before it's saved
  save();
  renderBkCard();
  _pfDirty = true;
  _pfGo('real');
  _lgToast(t);
}

// Going past the limit
function _bkOverPage() {
  const f = _bkDraft, a = _bkRound(parseFloat(f.a) || 0), lim = bankLimit(), t = _bkTotals(), d = new Date(td() + 'T12:00');
  const now = _pfBankNow(false), out = (D.bets || []).filter(_nuStWaiting).reduce(function(x, b) { return x + (parseFloat(b.stake) || 0); }, 0), bets = _bkRound(now + out - t.paid + t.out);
  const again = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  return _pfHead('Over your limit')
    + '<p class="nu-pf-txt nu-bk-say">You said you’d pay in no more than ' + _bkCash(lim) + ' in ' + _bkMonth() + '. This would make it ' + _bkCash(_bkRound(_bkPaidThisMonth(f.id) + a)) + '.</p>'
    + '<div class="nu-bk-sofar"><span>Your betting so far</span><strong>' + _bkCash(bets) + '</strong><span>From ' + _bkCash(t.paid) + ' paid in</span><hr>'
      + '<p>Your limit starts again on <b>' + again + '</b>. Until then you can still make picks with your virtual bank and in your leagues.</p></div>'
    + '<button class="nu-btn nu-btn-solid-accent nu-bk-gap" onclick="_bkDraft=null;_pfGo(\'real\')">Leave it for now</button>'
    + '<button class="nu-btn nu-pf-line nu-bk-gap" onclick="_bkSave(true)">I’ve already paid it in, log it</button>'
    + '<button class="nu-pf-link nu-bk-mid" onclick="_pfGo(\'banklimit\')">Raise my limit from tomorrow</button>'
    + _bkHelp();
}
function _bkHelp() {
  return '<p class="nu-pf-end nu-bk-help">If betting is worrying you, the National Gambling Helpline is free, day or night: <a href="tel:08088020133">0808 8020 133</a></p>';
}
function _bkLimitPage() {
  const lim = bankLimit();
  return _pfHead('Monthly limit') + '<p class="nu-pf-txt">The most you’ll pay in each month. The app stops and asks if you go past it.</p>'
    + _pfField('nu-bk-lim', 'Each month', lim ? lim.toFixed(2) : '', 'type="number" min="0" step="any" inputmode="decimal" placeholder="0.00"', lim ? 'A lower limit starts now. A higher one starts tomorrow.' : 'You can lower it any time. Raising it waits until the next day.', true)
    + '<p class="nu-pf-txt">This only covers what you log here. Most bookmakers let you set a deposit limit that stops the payment itself.</p>'
    + '<div id="nu-pf-err" class="nu-setup-err" role="alert"></div><div class="nu-pf-end"><button class="nu-btn nu-btn-solid-accent" onclick="_bkSaveLimit()">Save limit</button>'
    + (lim ? '<button class="nu-btn nu-pf-line nu-bk-del" onclick="_bkSaveLimit(true)">Take it off from tomorrow</button>' : '') + '</div>';
}
function _bkSaveLimit(off) {
  const lim = bankLimit(), v = off ? 0 : _bkRound(parseFloat(document.getElementById('nu-bk-lim').value) || 0);
  if (!off && !(v > 0)) { _pfErr('Enter an amount above zero.'); return; }
  const s = D.settings = D.settings || {}, later = lim && (off || v > lim), d = new Date(td() + 'T12:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  s.bankLimit = String(later ? lim : v);
  s.bankLimitNext = later ? JSON.stringify({ v: v, from: d.toISOString().slice(0, 10) }) : '';
  _bkDone(off ? 'Your limit comes off tomorrow' : later ? 'Your limit goes up tomorrow' : 'Limit saved');
}
function _bkStartPage() {
  const start = +(D.bank || {}).start || 0;
  return _pfHead('Started with') + '<p class="nu-pf-txt">What was in your bank before your first bet here. Log anything you’ve paid in since as money in.</p>'
    + _pfField('nu-pf-start', 'Started with', start ? start.toFixed(2) : '', 'type="number" min="0" step="any" inputmode="decimal" placeholder="0.00"', '', true) + _pfSaveBtn('_bkSaveStart()');
}
function _bkSaveStart() {
  const v = parseFloat(document.getElementById('nu-pf-start').value);
  if (!(v >= 0)) { _pfErr('Enter an amount, zero or more.'); return; }
  if (!D.bank) D.bank = { start: 0, current: 0 };
  D.bank.start = _bkRound(v);
  _bkDone('Bank saved');
}

Object.assign(_PF_PAGES, { real: _bkPage, bankmove: _bkForm, bankover: _bkOverPage, banklimit: _bkLimitPage, bankstart: _bkStartPage });
Object.assign(_PF_UP, { bankmove: 'real', bankover: 'bankmove', banklimit: 'real', bankstart: 'real' });
