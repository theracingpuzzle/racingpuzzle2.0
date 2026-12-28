// ── Coach, new design (body.ui-new) ── a page inside #nu-prof (profile-nu.js).
// Shares what it knows, its history and the daily limit with coach.js; the old
// drawer there still serves ?ui=old.
let _coLog = [], _coDay = '', _coBusy = false, _coRetry = null;

const _CO_ASKS = [
  { t: 'Give me today’s briefing', msg: _coBriefing },
  { t: 'What suits me coming up?', msg: 'Look ahead at the races still to come today and tomorrow. Going by my own record with courses, trainers, jockeys and prices, what fits the things I do well, and what should I be wary of? Point me to what\'s worth studying rather than giving me tips.' },
  { t: 'Should I be betting today?', msg: 'Based on my current stats and today so far, should I be placing a bet right now?' },
  { t: 'How’s my discipline?', msg: 'Honestly assess my discipline and betting patterns based on my recent data.' },
  { t: 'What should my stakes be?', msg: 'How is my bank looking and what should my stake sizes be right now?' },
  { t: 'I’m on a losing run', msg: 'I\'ve had a few losers in a row. What should I do?' },
  { t: 'I just fancy a bet', msg: 'I\'m feeling like I want to back something just to have a bet. Talk me out of it or through it.' },
];
const _CO_MORE = [{ t: 'Tell me more', msg: 'Tell me more about that.' }, { t: 'What do I stake?', msg: _CO_ASKS[4].msg }];

function _coBriefing() {
  const d = new Date(); d.setDate(d.getDate() - 1);
  const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const bets = (D.bets || []).filter(function(b) { return b.date === day && _nuStSettled(b); });
  return 'Give me today\'s racing briefing in 4-5 short lines: my bank in one line, yesterday in one line ('
    + (bets.length ? bets.length + ' bets, P&L ' + fmt(bets.reduce(function(a, b) { return a + (pnl(b) || 0); }, 0)) : 'no bets logged')
    + '), then one sharp piece of advice from my patterns and data. End with one practical focus for today.';
}

function _coLeft() { return Math.max(0, getAIDailyLimit() - (getAIUsage().calls || 0)); }

// Worked out here from your real bets, so opening Coach costs nothing
function _coToday() {
  const bets = (D.bets || []).filter(_nuStSettled).sort(function(a, b) { return (b.date || '').localeCompare(a.date || '') || timeToMins(b.time || '') - timeToMins(a.time || '') || (b.createdAt || 0) - (a.createdAt || 0); });
  const run = function(res) { let n = 0; while (n < bets.length && res.includes(bets[n].result)) n++; return n; };
  const lost = run(['loss', 'unplaced']), won = run(['win']), all = Math.round(bets.reduce(function(a, b) { return a + (pnl(b) || 0); }, 0) * 100) / 100;
  const money = function(n) { return (n > 0 ? 'up ' : 'down ') + _pfMoney(Math.abs(n)); };
  const big = !bets.length ? 'No results yet' : lost > 2 ? lost + ' losers in a row' : won > 1 ? won + ' winners in a row' : !all ? 'All square' : money(all).replace(/^./, function(c) { return c.toUpperCase(); });
  const wait = (D.bets || []).filter(_nuStWaiting).length;
  const say = [];
  if (!bets.length) say.push('Log a few bets and Coach will have more to go on.');
  else if (+(D.bank || {}).start) say.push('Real bank ' + _pfMoney(_pfBankNow(false)) + (all && (lost > 2 || won > 1) ? ', ' + money(all) + ' on your bets' : '') + '.');
  else say.push('From ' + bets.length + ' bet' + (bets.length === 1 ? '' : 's') + '.');
  if (wait) say.push(wait === 1 ? 'One bet waiting for a result.' : wait + ' bets waiting for a result.');
  return '<div class="nu-pf-bank nu-co-today"><span>Where you are today</span><strong>' + big + '</strong><span>' + say.join(' ') + '</span></div>';
}

_PF_PAGES.coach = function() {
  if (_coDay !== td() && !_coBusy) { _coDay = td(); _coLog = []; _coRetry = null; coachHistory = []; }
  return '<div class="nu-pf-head">' + _pfX(true) + '<h1>Coach</h1><span id="nu-co-left"></span></div><div id="nu-co-body" aria-live="polite"></div>'
    + '<div class="nu-co-foot"><div id="nu-co-more"></div><div class="nu-co-ask"><input id="nu-co-in" class="nu-auth-input" type="text" maxlength="500" autocomplete="off" aria-label="Ask the coach" onkeydown="if(event.key===\'Enter\')_coSend()">'
    + '<button id="nu-co-go" class="nu-btn nu-btn-solid-accent" onclick="_coSend()">Ask</button></div></div>';
};

function _coDraw(toNew) {
  const body = document.getElementById('nu-co-body');
  if (!body) return;
  const left = _coLeft(), inp = document.getElementById('nu-co-in'), off = _coBusy || !left;
  const help = '<p class="nu-co-help">Betting getting on top of you? Free, private help: <a href="tel:08088020133">0808 8020 133</a></p>';
  body.innerHTML = !_coLog.length
    ? _coToday() + '<section class="nu-pf-group"><h2>What’s on your mind?</h2><div class="nu-pf-rows">' + _CO_ASKS.map(function(a, i) {
        return '<button class="nu-pf-row"' + (off ? ' disabled' : '') + ' onclick="_coAsk(_CO_ASKS[' + i + '])"><span class="nu-pf-name">' + a.t + '</span></button>';
      }).join('') + '</div></section>' + help
    : '<div class="nu-co-log">' + _coLog.map(function(m) { return '<div class="nu-co-' + m.who + '">' + (m.who === 'you' ? esc(m.text) : _coText(m.text)) + '</div>'; }).join('')
      + (_coBusy ? '<div class="nu-co-him nu-co-wait">Thinking…</div>' : '')
      + (_coRetry ? '<div class="nu-co-him"><p>Coach couldn’t answer. Check your signal and try again. It hasn’t used up a question.</p><button class="nu-btn nu-pf-line" onclick="_coAsk(_coRetry)">Try again</button></div>' : '')
      + '</div>' + help;
  document.getElementById('nu-co-left').textContent = left ? left + (left === 1 ? ' question' : ' questions') + ' left today' : 'No questions left today';
  document.getElementById('nu-co-more').innerHTML = !_coLog.length || off || _coRetry ? '' : _CO_MORE.map(function(a, i) {
    return '<button class="nu-pf-line" onclick="_coAsk(_CO_MORE[' + i + '])">' + a.t + '</button>';
  }).join('') + '<button class="nu-pf-line" onclick="_coClear()">Start again</button>';
  inp.disabled = !left;
  inp.placeholder = !left ? 'More tomorrow' : _coLog.length ? 'Ask something else' : 'Ask your own question';
  document.getElementById('nu-co-go').disabled = off;
  if (toNew) { const y = body.querySelectorAll('.nu-co-you'); if (y.length) y[y.length - 1].scrollIntoView({ block: 'start' }); }
}
function _coClear() { _coLog = []; _coRetry = null; coachHistory = []; _coDraw(); document.getElementById('nu-prof').scrollTop = 0; }

// Replies are plain text; anything that still looks like markdown is tidied
function _coText(t) {
  return String(t).trim().split(/\n+/).map(function(l) {
    return '<p>' + esc(l.replace(/^\s*(#+|[-*•])\s+/, '')).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>') + '</p>';
  }).join('');
}

function _coSend() {
  const el = document.getElementById('nu-co-in'), t = el.value.trim();
  if (!t || _coBusy || !_coLeft()) return;
  el.value = '';
  _coAsk({ t: t, msg: t });
}
async function _coAsk(a) {
  if (_coBusy || !_coLeft()) return;
  const again = _coRetry === a, day = _coDay;
  _coBusy = true; _coRetry = null;
  if (!again) _coLog.push({ who: 'you', text: a.t });
  coachHistory.push({ role: 'user', content: typeof a.msg === 'function' ? a.msg() : a.msg });
  _coDraw(true);
  try {
    await coachCards();
    const res = await fetch('https://racing-proxy.theracingpuzzle.workers.dev', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'coach', model: 'claude-sonnet-4-6', max_tokens: 1000, messages: coachHistory,
        system: buildCoachContext() + '\n- Write in short plain paragraphs. No markdown, headings, bullet points or emoji.' }),
    });
    const text = res.ok && (((await res.json()).content || [])[0] || {}).text;
    if (!text) throw new Error('Coach ' + res.status);
    trackAIUsage();
    coachHistory.push({ role: 'assistant', content: text });
    if (coachHistory.length > 20) coachHistory = coachHistory.slice(-20);
    _coLog.push({ who: 'him', text: text });
  } catch (e) {
    console.warn('[Coach]', e);
    coachHistory.pop();
    _coRetry = a;
  }
  _coBusy = false;
  _coDraw(true);
}
