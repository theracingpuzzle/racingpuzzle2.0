// ─── UI-NEW: SIGN IN / SIGN UP ───
// redesign/designs/Welcome.html, SignIn.html, SignUp.html, NewPassword.html
// redesign/UPDATE-4.md section 1.
//
// Renders into #auth-nu-root (inside the existing #auth-overlay) and
// #auth-reset-nu-root (inside #auth-reset-overlay). Hooked from auth.js's
// authGoHome()/authGoForm()/authShowResetForm() whenever document.body has
// 'ui-new' — those still own session state (authSignIn/authSignUp/
// authResetPasswordFor/authResendConfirmation/authUpdatePassword); this file
// only owns the new markup and the sign-up wizard's own steps.
//
// The sign-up wizard's steps 2-4 (display name, banks, sources) replace
// onboarding.js's wizard for ui-new — see window._nuSignupWizardActive and
// the guard at the top of obMaybeShow() in onboarding.js. They write to D
// only *after* bootApp() has already run, because supaLoad() unconditionally
// resets D.bank/D.vBank/D.settings for a brand-new user (see supabase.js) —
// writing them earlier would just be wiped out by the pull.
//
// Invite links (?join=CODE): lg_join_by_code requires auth and joins in the
// same call (RLS blocks a preview-only lookup), so there's no league name to
// show before sign-up. The code is kept on the phone, and they join as soon as
// they've given a name. If the app is closed before that, the next time it
// opens signed in it goes to the join page (js/init.js).

let _nuAuth = {
  screen: 'welcome',   // 'welcome' | 'signin' | 'forgot' | 'sent' | 'signup'
  err: '',
  busy: false,

  siEmail: '', siPw: '', siShow: false,
  fpEmail: '',

  suStep: 0,
  suEmail: '', suPw: '', suShow: false,
  suResent: false,
  suName: '',
  suRealBank: '', suVirtBank: '',
  suSources: [], suOwn: [], suCustomSource: '',
  suDoneLeagueName: '', suLeagueErr: '',
  suCheck: false,       // asking if the email is right
  suEmailStep: false,   // only when Supabase asks for a confirmation email
  errSignIn: false,     // the error is that they already have an account
};

const _NU_SOURCE_CHIPS = ['Own Form Study', 'Racing Post', 'Racing TV', 'Tipster', 'Trainer intel', 'Paddock watch', 'A friend', 'The Puzzler'];
const _NU_RESERVED_NAMES = ['the racing puzzle', 'racing puzzle', 'racing puzzle admin'];

// ── Invite link capture — read ?join=CODE before the auth screen even
// shows, and strip it so the old post-boot lgHandleJoinLink() never sees it
// (it would otherwise also try to open the join modal once bootApp() runs).
const _NU_INVITE_KEY = 'rp-invite';
let _nuAuthInviteCode = null;
(function _nuAuthCaptureInvite() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('join');
  if (code) {
    _nuAuthInviteCode = code.trim().toUpperCase();
    try { localStorage.setItem(_NU_INVITE_KEY, JSON.stringify({ code: _nuAuthInviteCode, at: Date.now() })); } catch (e) {}
    window.history.replaceState({}, '', window.location.pathname);
    return;
  }
  // One from a visit in the last fortnight that never got as far as joining
  try {
    const kept = JSON.parse(localStorage.getItem(_NU_INVITE_KEY) || 'null');
    // Once they've seen the join page it's only for a reload, such as a new version arriving
    if (kept && kept.code && Date.now() - kept.at < 14 * 86400000 && !(kept.shown && Date.now() - kept.shown > 600000)) _nuAuthInviteCode = kept.code;
    else localStorage.removeItem(_NU_INVITE_KEY);
  } catch (e) {}
})();
function _nuInviteForget() { _nuAuthInviteCode = null; try { localStorage.removeItem(_NU_INVITE_KEY); } catch (e) {} }

// The join page is up. Keep the code until they join or go back
function _nuInviteShown() {
  const code = _nuAuthInviteCode;
  _nuAuthInviteCode = null;
  try {
    const kept = JSON.parse(localStorage.getItem(_NU_INVITE_KEY) || 'null') || { code: code, at: Date.now() };
    localStorage.setItem(_NU_INVITE_KEY, JSON.stringify({ code: kept.code, at: kept.at, shown: kept.shown || Date.now() }));
  } catch (e) {}
}

// Joins the league they were invited to. Gives back { league } or { err }.
async function _nuInviteJoin(name) {
  const code = _nuAuthInviteCode;
  try {
    let id = null;
    try {
      id = await _lgFetch('rpc/lg_join_by_code', { method: 'POST', body: JSON.stringify({ p_code: code, p_display_name: name || 'Member' }) });
    } catch (e) { if (!/already_member/.test(e.message)) throw e; }
    _nuInviteForget();
    await lgLoad();
    const l = (_lgMyLeagues || []).find(function(x) { return x.id === id || (x.invite_code || '').toUpperCase() === code; });
    return { league: l ? l.name : 'your league' };
  } catch (e) {
    // A wrong code never works; anything else is kept for next time
    if (!/no league found/i.test(e.message)) return { err: 'We couldn\u2019t join your league just now. We\u2019ll ask again next time you open the app.' };
    _nuInviteForget();
    return { err: 'That league invite didn\u2019t work. Ask your friend for a new one, or join with their code from Leagues.' };
  }
}

// What to tell someone when signing in or up fails
function _nuAuthFail(e) {
  const m = (e && e.message) || '';
  _nuAuth.busy = false;
  _nuAuth.suCheck = false;
  _nuAuth.errSignIn = /already (been )?registered|already exists/i.test(m);
  _nuAuth.err = _nuAuth.errSignIn ? 'You already have an account with that email.'
    : /invalid login/i.test(m) ? 'That email and password don\u2019t match. Check them and try again.'
    : /not confirmed/i.test(m) ? 'Your email isn\u2019t confirmed yet. Tap the link we sent you, then try again.'
    : /failed to fetch|load failed|network|timed? ?out/i.test(m) ? 'We can\u2019t reach the server. Check your signal and try again.'
    : /rate limit|too many|security purposes/i.test(m) ? 'Too many tries. Wait a few minutes, then try again.'
    : /valid(ate)? email|email.*invalid/i.test(m) ? 'That email address doesn\u2019t look right. Check it and try again.'
    : m || 'Something went wrong. Try again.';
  _nuAuthRender();
}

// ── Entry points called from auth.js ──────────────────────────────────────
function _nuAuthShowRoot() {
  const home = document.getElementById('auth-home');
  const form = document.getElementById('auth-form-screen');
  const root = document.getElementById('auth-nu-root');
  if (home) home.style.display = 'none';
  if (form) form.style.display = 'none';
  if (root) root.style.display = 'block';
}

function _nuAuthGoHome() {
  _nuAuthShowRoot();
  _nuAuth.screen = 'welcome';
  _nuAuth.err = '';
  _nuAuthRender();
}

function _nuAuthGoForm(mode) {
  _nuAuthShowRoot();
  _nuAuth.err = '';
  if (mode === 'signup') {
    _nuAuth.screen = 'signup';
  } else {
    _nuAuth.screen = 'signin';
  }
  _nuAuthRender();
}

function _nuAuthShowReset() {
  const old  = document.getElementById('auth-reset-old');
  const root = document.getElementById('auth-reset-nu-root');
  if (old)  old.style.display  = 'none';
  if (root) root.style.display = 'block';
  _nuRp = { pw: '', show: false, err: '', done: false };
  _nuRpRender();
}

// They already have an account: take what they typed to the sign-in page
function _nuSuToSignIn() {
  _nuAuth.siEmail = _nuAuth.suEmail; _nuAuth.siPw = _nuAuth.suPw;
  _nuToSignin();
}

// ── Shared render helpers ─────────────────────────────────────────────────
function _nuBackIcon() {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>';
}
function _nuLogoSmall() {
  return '<div class="nu-auth-logo"><img src="icons/icon-192.png" alt=""><span>Racing <span style="color:var(--nu-accent);">Puzzle</span></span></div>';
}
function _nuErrBox(msg) {
  if (!msg) return '<div id="nu-auth-err" style="display:none;"></div>';
  return '<div id="nu-auth-err" class="nu-auth-err" role="alert"><span class="nu-auth-err-mark">!</span><span>' + esc(msg)
    + (_nuAuth.errSignIn ? ' <button class="nu-auth-link" style="display:inline;text-decoration:underline;" onclick="_nuSuToSignIn()">Sign in instead</button>' : '') + '</span></div>';
}
function _nuLegalFooter() {
  return '<div class="nu-auth-legal">18+ only. Please gamble responsibly.<br>'
    + '<a href="#" onclick="showToS();return false;">Terms</a> and <a href="#" onclick="showToS(\'privacy\');return false;">Privacy</a></div>';
}
// Four steps, or five when there's an email to confirm
function _nuSuPlace(step) { return _nuAuth.suEmailStep || step < 2 ? step : step - 1; }
function _nuDots(at) {
  const step = _nuSuPlace(at), of = _nuAuth.suEmailStep ? 5 : 4;
  let html = '<div class="nu-auth-dots" aria-hidden="true">';
  for (let i = 0; i < of; i++) {
    const past = i < step;
    const cur  = i === step;
    html += '<span class="nu-auth-dot" style="background:' + (past ? 'var(--nu-accent)' : cur ? '#fff' : 'var(--nu-divider)') + ';"></span>';
  }
  return html + '</div>';
}
function _nuInviteBanner() {
  if (!_nuAuthInviteCode) return '';
  return '<div class="nu-auth-banner"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v5M8 20h8"/></svg>'
    + '<span>You’ve been invited to join a league. You’ll join it when you’ve signed up or signed in.</span></div>';
}

// ── Master render ──────────────────────────────────────────────────────────
function _nuAuthRender() {
  const root = document.getElementById('auth-nu-root');
  if (!root) return;
  if (_nuAuth.screen === 'welcome') root.innerHTML = _nuAuthWelcomeHTML();
  else if (_nuAuth.screen === 'signup') root.innerHTML = _nuAuthSignupHTML();
  else root.innerHTML = _nuAuthSigninHTML(); // 'signin' | 'forgot' | 'sent'
}

// ═══════════════════════════════════════════════════════════
// WELCOME
// ═══════════════════════════════════════════════════════════
function _nuAuthWelcomeHTML() {
  const items = [
    ['Your own ratings', 'Spot horses before the handicapper does'],
    ['Real and virtual bets', 'Every bet tracked, with the stats to learn from'],
    ['Leagues with friends', 'Pick against your mates, every race day'],
    ['Live racecards and results', 'UK and Irish racing, all day'],
  ];
  return '<div class="nu-auth-screen"><div class="nu-auth-wrap">'
    + _nuLogoSmall()
    + '<div><h1 class="nu-auth-title" style="font-size:54px;">Back your<br><span style="color:var(--nu-accent);">own judgement</span></h1>'
    + '<div class="nu-welcome-hero">Rate horses yourself, track every bet, and find out whether you’re really ahead of the handicapper.</div></div>'
    + '<div class="nu-auth-ticket-accent"><div style="font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding-bottom:4px;">What you get</div>'
    + items.map(function(it, i) {
        return '<div class="nu-welcome-item"><span class="nu-welcome-item-num">' + (i + 1) + '</span>'
          + '<span><span class="nu-welcome-item-title">' + it[0] + '</span><span class="nu-welcome-item-desc">' + it[1] + '</span></span></div>';
      }).join('')
    + '</div>'
    + '<div style="margin-top:auto;display:flex;flex-direction:column;gap:10px;">'
    + '<button class="nu-btn nu-btn-solid-accent" onclick="authGoForm(\'signup\')">Create a free account</button>'
    + '<button class="nu-btn nu-btn-outline-light" onclick="authGoForm(\'signin\')">I already have an account</button>'
    + '</div>'
    + _nuLegalFooter()
    + '</div></div>';
}

// ═══════════════════════════════════════════════════════════
// SIGN IN / FORGOT / SENT
// ═══════════════════════════════════════════════════════════
function _nuAuthSigninHTML() {
  const s = _nuAuth.screen;
  let body;
  if (s === 'signin') {
    body = '<h1 class="nu-auth-title" style="font-size:50px;">Welcome back</h1>'
      + _nuErrBox(_nuAuth.err)
      + '<div class="nu-auth-field"><label class="nu-auth-label" for="nu-si-email">Email</label>'
      + '<input id="nu-si-email" class="nu-auth-input" type="email" autocomplete="email" value="' + esc(_nuAuth.siEmail) + '" '
      +   'oninput="_nuAuth.siEmail=this.value.trim();_nuClearErr();" onkeydown="if(event.key===\'Enter\')document.getElementById(\'nu-si-pw\').focus()"></div>'
      + '<div class="nu-auth-field"><div class="nu-auth-label-row"><label class="nu-auth-label" for="nu-si-pw">Password</label>'
      + '<button class="nu-auth-showbtn" onclick="_nuSiToggleShow()">' + (_nuAuth.siShow ? 'Hide' : 'Show') + '</button></div>'
      + '<input id="nu-si-pw" class="nu-auth-input" type="' + (_nuAuth.siShow ? 'text' : 'password') + '" autocomplete="current-password" value="' + esc(_nuAuth.siPw) + '" '
      +   'oninput="_nuAuth.siPw=this.value;_nuClearErr();" onkeydown="if(event.key===\'Enter\')_nuSiSubmit()"></div>'
      + '<div style="margin-top:-10px;"><button class="nu-auth-link" onclick="_nuToForgot()">Forgotten your password?</button></div>'
      + '<button id="nu-auth-submit" class="nu-btn nu-btn-solid-accent" onclick="_nuSiSubmit()">' + (_nuAuth.busy ? 'Signing in…' : 'Sign in') + '</button>'
      + '<div class="nu-auth-foot">New here? <a href="#" class="nu-auth-link" style="display:inline" onclick="authGoForm(\'signup\');return false;">Create an account</a></div>';
  } else if (s === 'forgot') {
    body = '<h1 class="nu-auth-title" style="font-size:50px;">Reset your<br>password</h1>'
      + '<div class="nu-auth-sub">Enter the email you signed up with and we’ll send you a link to choose a new one.</div>'
      + _nuErrBox(_nuAuth.err)
      + '<div class="nu-auth-field"><label class="nu-auth-label" for="nu-fp-email">Email</label>'
      + '<input id="nu-fp-email" class="nu-auth-input" type="email" autocomplete="email" value="' + esc(_nuAuth.fpEmail) + '" '
      +   'oninput="_nuAuth.fpEmail=this.value.trim();_nuClearErr();" onkeydown="if(event.key===\'Enter\')_nuSendReset()"></div>'
      + '<button class="nu-btn nu-btn-solid-accent" onclick="_nuSendReset()">' + (_nuAuth.busy ? 'Sending…' : 'Send reset link') + '</button>';
  } else { // sent
    body = '<div class="nu-auth-ticket"><div class="nu-auth-ticket-title">Check your email</div>'
      + '<div style="font-size:15px;line-height:1.45;margin-top:10px;">If there’s an account for <strong>' + esc(_nuAuth.fpEmail) + '</strong>, a reset link is on its way. It works for one hour.</div></div>'
      + '<div style="font-size:14px;line-height:1.5;color:var(--nu-quiet);">Nothing there? Check your junk folder, or <button class="nu-auth-link" style="display:inline" onclick="_nuSendReset()">send it again</button>.</div>'
      + '<button class="nu-btn nu-btn-outline-light" onclick="_nuToSignin()">Back to sign in</button>';
  }
  const topLeft = s === 'signin'
    ? '<button class="nu-auth-back" onclick="authGoHome()">' + _nuBackIcon() + 'Back</button>'
    : '<button class="nu-auth-back accent" onclick="_nuToSignin()">' + _nuBackIcon() + 'Sign in</button>';
  return '<div class="nu-auth-screen"><div class="nu-auth-wrap">'
    + '<div class="nu-auth-topbar">' + topLeft + _nuLogoSmall() + '</div>'
    + body
    + _nuLegalFooter()
    + '</div></div>';
}

function _nuClearErr() {
  _nuAuth.err = '';
  _nuAuth.errSignIn = false;
  const e = document.getElementById('nu-auth-err');
  if (e) { e.style.display = 'none'; e.textContent = ''; }
}
function _nuSiToggleShow() {
  _nuAuth.siShow = !_nuAuth.siShow;
  const inp = document.getElementById('nu-si-pw');
  if (inp) inp.type = _nuAuth.siShow ? 'text' : 'password';
  const field = inp ? inp.closest('.nu-auth-field') : null;
  const btn = field ? field.querySelector('.nu-auth-showbtn') : null;
  if (btn) btn.textContent = _nuAuth.siShow ? 'Hide' : 'Show';
}
function _nuToForgot() { _nuAuth.screen = 'forgot'; _nuAuth.err = ''; _nuAuth.fpEmail = _nuAuth.fpEmail || _nuAuth.siEmail; _nuAuthRender(); }
function _nuToSignin() { _nuAuth.screen = 'signin'; _nuAuth.err = ''; _nuAuth.errSignIn = false; _nuAuthRender(); }

async function _nuSiSubmit() {
  if (_nuAuth.busy) return;
  const email = _nuAuth.siEmail.trim();
  const pw = _nuAuth.siPw;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { _nuAuth.err = 'Enter your email address, like name@example.com.'; _nuAuthRender(); return; }
  if (!pw) { _nuAuth.err = 'Enter your password.'; _nuAuthRender(); return; }
  _nuAuth.busy = true; _nuAuth.err = ''; _nuAuthRender();
  try {
    await authSignIn(email, pw);
    authHideLogin();
    await bootApp();
    _nuAuth.busy = false;
    if (_nuAuthInviteCode) await _nuAuthJoinPendingLeague();
  } catch (e) { _nuAuthFail(e); }
}

async function _nuSendReset() {
  if (_nuAuth.busy) return;
  const email = _nuAuth.fpEmail.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { _nuAuth.err = 'Enter your email address, like name@example.com.'; _nuAuthRender(); return; }
  _nuAuth.busy = true; _nuAuth.err = ''; _nuAuthRender();
  try {
    await authResetPasswordFor(email);
    _nuAuth.busy = false;
    _nuAuth.screen = 'sent';
    _nuAuthRender();
  } catch (e) { _nuAuthFail(e); }
}

// After a sign-in with a pending invite code, join silently and toast it —
// the sign-up wizard has its own done screen for this, but sign-in has no
// extra step to show it on.
// With no name saved they go to the join page, which asks for one.
async function _nuAuthJoinPendingLeague() {
  const name = _lgDefaultDisplayName();
  if (name === 'Member') { const code = _nuAuthInviteCode; _nuInviteShown(); lgOpenInvite(code); return; }
  const r = await _nuInviteJoin(name);
  _lgToast(r.league ? 'You\u2019re in ' + r.league : r.err);
  if (r.league) navTo('leagues');
}

// ═══════════════════════════════════════════════════════════
// SIGN UP — 5 steps + done
// ═══════════════════════════════════════════════════════════
function _nuAuthSignupHTML() {
  const step = _nuAuth.suStep;
  // No way back from the name: the account is made by then
  const showBack = step > 2 && step < 5;
  let top = '';
  if (step === 0 && _nuAuth.suCheck) {
    top = '<button class="nu-auth-back accent" onclick="_nuSuChange()">' + _nuBackIcon() + 'Back</button>';
  } else if (step === 0) {
    top = '<button class="nu-auth-back" onclick="authGoHome()">' + _nuBackIcon() + 'Back</button>';
  } else if (showBack) {
    top = '<button class="nu-auth-back accent" onclick="_nuSuPrev()">' + _nuBackIcon() + 'Back</button>';
  } else {
    top = '<span></span>';
  }
  const stepText = step < 5 ? 'Step ' + (_nuSuPlace(step) + 1) + ' of ' + (_nuAuth.suEmailStep ? 5 : 4) : 'All done';

  let body;
  if (step === 0) body = _nuSuStep0();
  else if (step === 1) body = _nuSuStep1();
  else if (step === 2) body = _nuSuStep2();
  else if (step === 3) body = _nuSuStep3();
  else if (step === 4) body = _nuSuStep4();
  else body = _nuSuStep5();

  return '<div class="nu-auth-screen"><div class="nu-auth-wrap">'
    + '<div class="nu-auth-topbar">' + top + '<span class="nu-auth-steplbl">' + stepText + '</span></div>'
    + (step < 5 ? _nuDots(step) : '')
    + (step < 3 ? _nuInviteBanner() : '')
    + body
    + (step === 0 ? _nuLegalFooter() : '')
    + '</div></div>';
}

// Emails aren't checked by Supabase, and a mistyped one can never reset its
// password, so they see it once more before the account is made
function _nuSuCheckHTML() {
  return '<h1 class="nu-auth-title">Is this<br>right?</h1>'
    + '<div class="nu-auth-ticket"><div style="font-size:14px;">Your email</div>'
      + '<div style="margin-top:4px;font-size:22px;font-weight:700;line-height:1.25;overflow-wrap:anywhere;">' + esc(_nuAuth.suEmail) + '</div>'
      + '<div class="nu-auth-ticket-divider"></div>'
      + '<div style="font-size:15px;line-height:1.45;">You’ll sign in with it, and need it if you forget your password.</div></div>'
    + '<button class="nu-btn nu-btn-solid-accent" ' + (_nuAuth.busy ? 'disabled ' : '') + 'onclick="_nuSuCreate()">' + (_nuAuth.busy ? 'Creating account…' : 'Yes, create my account') + '</button>'
    + '<div style="text-align:center;"><button class="nu-auth-link" onclick="_nuSuChange()">Change it</button></div>';
}
function _nuSuChange() {
  if (_nuAuth.busy) return;
  _nuAuth.suCheck = false; _nuAuthRender();
  document.getElementById('nu-su-email').focus();
}
function _nuSuStep0() {
  if (_nuAuth.suCheck) return _nuSuCheckHTML();
  const pwOk = _nuAuth.suPw.length >= 6;
  return '<h1 class="nu-auth-title">Create your<br>account</h1>'
    + _nuErrBox(_nuAuth.err)
    + '<div class="nu-auth-field"><label class="nu-auth-label" for="nu-su-email">Email</label>'
    + '<input id="nu-su-email" class="nu-auth-input" type="email" autocomplete="email" value="' + esc(_nuAuth.suEmail) + '" '
    +   'oninput="_nuAuth.suEmail=this.value.trim();_nuClearErr();" onkeydown="if(event.key===\'Enter\')document.getElementById(\'nu-su-pw\').focus()"></div>'
    + '<div class="nu-auth-field"><div class="nu-auth-label-row"><label class="nu-auth-label" for="nu-su-pw">Choose a password</label>'
    + '<button class="nu-auth-showbtn" onclick="_nuSuToggleShow()">' + (_nuAuth.suShow ? 'Hide' : 'Show') + '</button></div>'
    + '<input id="nu-su-pw" class="nu-auth-input" type="' + (_nuAuth.suShow ? 'text' : 'password') + '" autocomplete="new-password" value="' + esc(_nuAuth.suPw) + '" '
    +   'oninput="_nuAuth.suPw=this.value;_nuClearErr();_nuSuUpdatePwRule();" onkeydown="if(event.key===\'Enter\')_nuSuAsk()">'
    + '<div id="nu-su-pwrule" class="nu-auth-rule' + (pwOk ? ' ok' : '') + '"><span class="nu-auth-rule-mark">' + (pwOk ? '✓' : '') + '</span>At least 6 characters</div>'
    + '</div>'
    + '<button class="nu-btn nu-btn-solid-accent" onclick="_nuSuAsk()">' + 'Create account' + '</button>'
    + '<div class="nu-auth-foot">Got an account? <a href="#" class="nu-auth-link" style="display:inline" onclick="authGoForm(\'signin\');return false;">Sign in</a></div>';
}
function _nuSuToggleShow() {
  _nuAuth.suShow = !_nuAuth.suShow;
  const inp = document.getElementById('nu-su-pw');
  if (inp) inp.type = _nuAuth.suShow ? 'text' : 'password';
  const field = inp ? inp.closest('.nu-auth-field') : null;
  const btn = field ? field.querySelector('.nu-auth-showbtn') : null;
  if (btn) btn.textContent = _nuAuth.suShow ? 'Hide' : 'Show';
}
function _nuSuUpdatePwRule() {
  const ok = _nuAuth.suPw.length >= 6;
  const wrap = document.getElementById('nu-su-pwrule');
  if (!wrap) return;
  wrap.className = 'nu-auth-rule' + (ok ? ' ok' : '');
  const mark = wrap.querySelector('.nu-auth-rule-mark');
  if (mark) mark.textContent = ok ? '✓' : '';
}

function _nuSuAsk() {
  const email = _nuAuth.suEmail.trim();
  const pw = _nuAuth.suPw;
  _nuAuth.errSignIn = false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { _nuAuth.err = 'Enter your email address, like name@example.com.'; _nuAuthRender(); return; }
  if (pw.length < 6) { _nuAuth.err = 'Your password needs at least 6 characters.'; _nuAuthRender(); return; }
  _nuAuth.err = ''; _nuAuth.suCheck = true;
  _nuAuthRender();
}
async function _nuSuCreate() {
  if (_nuAuth.busy) return;
  const email = _nuAuth.suEmail.trim(), pw = _nuAuth.suPw;
  _nuAuth.busy = true; _nuAuth.err = ''; _nuAuthRender();
  try {
    const result = await authSignUp(email, pw);
    if (result.needsConfirmation) {
      _nuAuth.busy = false; _nuAuth.suCheck = false;
      _nuAuth.suEmailStep = true;
      _nuAuth.suStep = 1;
      _nuAuthRender();
    } else {
      await _nuSuEnterApp();
    }
  } catch (e) { _nuAuthFail(e); }
}

function _nuSuStep1() {
  return '<div class="nu-auth-ticket"><div class="nu-auth-ticket-title">One more step</div>'
    + '<div style="font-size:15px;line-height:1.45;margin-top:10px;">We’ve sent a link to <strong>' + esc(_nuAuth.suEmail) + '</strong>. Tap it to confirm your email, then come back here.</div>'
    + '<div class="nu-auth-ticket-divider"></div>'
    + '<div style="font-size:13px;">It can take a minute. Check your junk folder too.' + (_nuAuth.suResent ? ' <strong>Sent again.</strong>' : '') + '</div></div>'
    + _nuErrBox(_nuAuth.err)
    + '<button class="nu-btn nu-btn-solid-accent" onclick="_nuSuConfirmed()">' + (_nuAuth.busy ? 'Checking…' : 'I’ve confirmed it') + '</button>'
    + '<div style="display:flex;justify-content:space-between;">'
    + '<button class="nu-auth-link" onclick="_nuSuResend()">Send the link again</button>'
    + '<button class="nu-auth-link" onclick="_nuSuPrev()">Change email</button>'
    + '</div>';
}
async function _nuSuConfirmed() {
  if (_nuAuth.busy) return;
  _nuAuth.busy = true; _nuAuth.err = ''; _nuAuthRender();
  try {
    await authSignIn(_nuAuth.suEmail.trim(), _nuAuth.suPw);
    await _nuSuEnterApp();
  } catch (e) { _nuAuthFail(e); }
}
async function _nuSuResend() {
  try {
    await authResendConfirmation(_nuAuth.suEmail.trim());
    _nuAuth.suResent = true;
    _nuAuthRender();
  } catch (e) { _nuAuthFail(e); }
}
function _nuSuPrev() {
  _nuAuth.suStep = Math.max(0, _nuAuth.suStep - 1);
  _nuAuth.err = '';
  _nuAuthRender();
}

// Boot the real app now (step 0/1 complete) — must happen *before* the
// name/bank/sources steps write to D, since supaLoad() resets those fields
// unconditionally for a new user (see header comment).
async function _nuSuEnterApp() {
  window._nuSignupWizardActive = true;
  await bootApp();
  _nuAuth.busy = false; _nuAuth.suCheck = false;
  _nuAuth.suStep = 2;
  _nuAuthRender();
}

function _nuSuStep2() {
  const shown = esc(_nuAuth.suName.trim() || 'You');
  return '<h1 class="nu-auth-title">What should<br>we call you?</h1>'
    + '<div class="nu-auth-sub">Friends see this in leagues.</div>'
    + '<div class="nu-auth-field"><label class="nu-auth-label" for="nu-su-name">Your name</label>'
    + '<input id="nu-su-name" class="nu-auth-input" type="text" autocomplete="nickname" maxlength="24" placeholder="First name or nickname" value="' + esc(_nuAuth.suName) + '" '
    +   'oninput="_nuAuth.suName=this.value;_nuSuUpdateNamePreview();"></div>'
    + '<div id="nu-su-name-err" class="nu-auth-hint" style="display:none;color:#f08a9b;"></div>'
    + '<div style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:10px;background:var(--nu-accent);color:var(--nu-card-fg);">'
    + '<span style="font-family:var(--font-display);font-size:28px;width:20px;">7</span>'
    + '<span id="nu-su-name-preview" style="flex:1;font-size:16px;font-weight:700;">' + shown + '</span>'
    + '<span style="font-family:var(--font-display);font-size:24px;">£0.00</span></div>'
    + '<button class="nu-btn nu-btn-solid-accent" onclick="_nuSuNameNext()">Carry on</button>'
    // Joining a friend's league, they need something to call you
    + (_nuAuthInviteCode ? '' : '<div style="text-align:center;"><button class="nu-auth-link" onclick="_nuSuNamed()">Skip for now</button></div>');
}
function _nuSuUpdateNamePreview() {
  const el = document.getElementById('nu-su-name-preview');
  if (el) el.textContent = _nuAuth.suName.trim() || 'You';
  const err = document.getElementById('nu-su-name-err');
  if (err) { err.style.display = 'none'; err.textContent = ''; }
}
function _nuSuNameNext() {
  const val = _nuAuth.suName.trim();
  const err = document.getElementById('nu-su-name-err');
  if (val && _NU_RESERVED_NAMES.includes(val.toLowerCase())) {
    if (err) { err.style.display = 'block'; err.textContent = 'That name is reserved. Please choose a different one.'; }
    return;
  }
  if (!val && _nuAuthInviteCode) {
    if (err) { err.style.display = 'block'; err.textContent = 'Enter a name so your friends know it\u2019s you.'; }
    return;
  }
  if (val && val.length < 2) {
    if (err) { err.style.display = 'block'; err.textContent = 'Must be at least 2 characters.'; }
    return;
  }
  _nuSuNamed();
}
// They have a name now, so join the league that invited them straight away
function _nuSuNamed() {
  _nuAuth.suStep = 3;
  _nuAuthRender();
  if (_nuAuthInviteCode && !_nuAuth.joining) _nuAuth.joining = _nuInviteJoin(_nuAuth.suName.trim()).then(function(r) {
    _nuAuth.suDoneLeagueName = r.league || '';
    _nuAuth.suLeagueErr = r.err || '';
    _nuAuth.joining = null;
  });
}
function _nuSuSkip(toStep) { _nuAuth.suStep = toStep; _nuAuthRender(); }

function _nuSuStep3() {
  return '<h1 class="nu-auth-title">Set your<br>banks</h1>'
    + '<div class="nu-auth-sub">Your figures and stats are worked out from these. You can change them any time in Settings.</div>'
    + '<div class="nu-auth-field"><label class="nu-auth-label" for="nu-su-real">Real bank</label>'
    + '<div class="nu-auth-field-money"><input id="nu-su-real" class="nu-auth-input money" type="number" min="0" step="1" inputmode="decimal" placeholder="0.00" value="' + esc(_nuAuth.suRealBank) + '" '
    +   'oninput="_nuAuth.suRealBank=this.value;"></div>'
    + '<div class="nu-auth-hint">The money you actually bet with.</div></div>'
    + '<div class="nu-auth-field"><label class="nu-auth-label" for="nu-su-virt">Virtual bank</label>'
    + '<div class="nu-auth-field-money"><input id="nu-su-virt" class="nu-auth-input money" type="number" min="0" step="1" inputmode="decimal" placeholder="0.00" value="' + esc(_nuAuth.suVirtBank) + '" '
    +   'oninput="_nuAuth.suVirtBank=this.value;"></div>'
    + '<div class="nu-auth-hint">Pretend money for testing ideas. Nothing real is staked.</div></div>'
    + '<button class="nu-btn nu-btn-solid-accent" onclick="_nuSuSkip(4)">Carry on</button>'
    + '<div style="text-align:center;"><button class="nu-auth-link" onclick="_nuSuSkip(4)">Skip for now</button></div>';
}

function _nuSuStep4() {
  return '<h1 class="nu-auth-title">Where do your<br>bets come from?</h1>'
    + '<div class="nu-auth-sub">Pick any. Stats will show which one makes you money.</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:8px;">'
    + _NU_SOURCE_CHIPS.filter(function(s) { return s !== 'The Puzzler' || canSeeModel(); }).concat(_nuAuth.suOwn).map(function(label) {
        const on = _nuAuth.suSources.indexOf(label) !== -1;
        return '<button class="nu-auth-chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-src="' + esc(label) + '" onclick="_nuSuToggleSource(this.dataset.src)">' + esc(label) + '</button>';
      }).join('')
    + '</div>'
    + '<div class="nu-auth-field"><label class="nu-auth-label" for="nu-su-src">Add your own</label>'
    + '<input id="nu-su-src" class="nu-auth-input" type="text" autocomplete="off" maxlength="40" value="' + esc(_nuAuth.suCustomSource) + '" '
    +   'oninput="_nuAuth.suCustomSource=this.value;" onkeydown="if(event.key===\'Enter\'){event.preventDefault();_nuSuAddCustomSource();}"></div>'
    + '<button class="nu-btn nu-btn-solid-accent" onclick="_nuSuFinish()">' + (_nuAuth.busy ? 'Finishing…' : 'Finish') + '</button>'
    + '<div style="text-align:center;"><button class="nu-auth-link" onclick="_nuSuFinish()">Skip for now</button></div>';
}
function _nuSuToggleSource(label) {
  const i = _nuAuth.suSources.indexOf(label);
  if (i === -1) _nuAuth.suSources.push(label); else _nuAuth.suSources.splice(i, 1);
  _nuAuthRender();
}
function _nuSuAddCustomSource(quiet) {
  const val = (_nuAuth.suCustomSource || '').trim();
  if (!val) return;
  const same = function(x) { return x.toLowerCase() === val.toLowerCase(); };
  const label = _NU_SOURCE_CHIPS.concat(_nuAuth.suOwn).find(same) || val;
  if (label === val && !_NU_SOURCE_CHIPS.concat(_nuAuth.suOwn).includes(val)) _nuAuth.suOwn.push(val);
  if (!_nuAuth.suSources.includes(label)) _nuAuth.suSources.push(label);
  _nuAuth.suCustomSource = '';
  _nuAuthRender();
  const box = document.getElementById('nu-su-src'); if (box && !quiet) box.focus();
}

async function _nuSuFinish() {
  if (_nuAuth.busy) return;
  _nuSuAddCustomSource(true); // typed but not added yet
  const name = _nuAuth.suName.trim();
  if (name) {
    if (!D.settings) D.settings = {};
    D.settings.displayName = name;
  }
  const real = parseFloat(_nuAuth.suRealBank) || 0;
  const virt = parseFloat(_nuAuth.suVirtBank) || 0;
  D.bank = { start: real, current: real };
  if (!D.vBank) D.vBank = {};
  D.vBank.start = virt;
  D.vBank.current = virt;
  if (_nuAuth.suSources.length) {
    if (!D.settings) D.settings = {};
    if (!D.settings.sources) D.settings.sources = [];
    _nuAuth.suSources.forEach(function(s) {
      if (D.settings.sources.indexOf(s) === -1) D.settings.sources.push(s);
    });
  }
  D.onboardingComplete = true;
  D.settings = Object.assign(D.settings || {}, { setupList: 'done' });
  save();
  updHdr();
  renderBkCard();
  if (typeof renderSources === 'function') renderSources();
  if (typeof renderSetSources === 'function') renderSetSources();
  if (typeof renderToday === 'function') renderToday();

  if (_nuAuth.joining) { _nuAuth.busy = true; _nuAuthRender(); await _nuAuth.joining; _nuAuth.busy = false; }
  window._nuSignupWizardActive = false;
  _nuAuth.suStep = 5;
  _nuAuthRender();
}

function _nuSuStep5() {
  const name = esc(_nuAuth.suName.trim());
  const joined = !!_nuAuth.suDoneLeagueName;
  const doneText = joined
    ? 'You’re in ' + esc(_nuAuth.suDoneLeagueName) + '. Make a pick on any race day.'
    : 'Start by tracking a horse you rate. You’ll see it on Today whenever it runs.';
  const btnText = joined ? 'Go to your league' : 'Track your first horse';
  return '<div class="nu-auth-ticket-accent"><div style="font-size:14px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;">You’re in</div>'
    + '<div class="nu-auth-ticket-title" style="font-size:48px;margin-top:8px;">' + (name ? 'Welcome,<br>' + name : 'Welcome') + '</div>'
    + '<div class="nu-auth-ticket-divider"></div>'
    + '<div style="font-size:15px;line-height:1.45;font-weight:500;">' + doneText + '</div></div>'
    + (_nuAuth.suLeagueErr ? '<div class="nu-auth-err" role="alert"><span class="nu-auth-err-mark">!</span><span>' + _nuAuth.suLeagueErr + '</span></div>' : '')
    + '<button class="nu-btn nu-btn-outline-white" onclick="_nuSuDone(' + (joined ? "'leagues'" : "'watch'") + ')">' + btnText + '</button>';
}
function _nuSuDone(destCard) {
  authHideLogin();
  navTo(destCard);
  igAfterSignup(); // on top of the app, so closing it is how they arrive
}

// ═══════════════════════════════════════════════════════════
// NEW PASSWORD — redesign/designs/NewPassword.html
// Shown in #auth-reset-nu-root when Supabase redirects back from the
// reset-link email (authShowResetForm() in auth.js).
// ═══════════════════════════════════════════════════════════
let _nuRp = { pw: '', show: false, err: '', done: false };

function _nuRpRender() {
  const root = document.getElementById('auth-reset-nu-root');
  if (!root) return;
  root.innerHTML = '<div class="nu-auth-screen"><div class="nu-auth-wrap">'
    + '<div class="nu-auth-topbar"><span></span>' + _nuLogoSmall() + '</div>'
    + (_nuRp.done ? _nuRpDoneHTML() : _nuRpEditHTML())
    + _nuLegalFooter()
    + '</div></div>';
}
function _nuRpEditHTML() {
  const ok = _nuRp.pw.length >= 6;
  return '<h1 class="nu-auth-title">Choose a new<br>password</h1>'
    + _nuErrBox(_nuRp.err)
    + '<div class="nu-auth-field"><div class="nu-auth-label-row"><label class="nu-auth-label" for="nu-rp-pw">New password</label>'
    + '<button class="nu-auth-showbtn" onclick="_nuRpToggleShow()">' + (_nuRp.show ? 'Hide' : 'Show') + '</button></div>'
    + '<input id="nu-rp-pw" class="nu-auth-input" type="' + (_nuRp.show ? 'text' : 'password') + '" autocomplete="new-password" '
    +   'oninput="_nuRp.pw=this.value;_nuRpClearErr();_nuRpUpdateRule();" onkeydown="if(event.key===\'Enter\')_nuRpSave()">'
    + '<div id="nu-rp-rule" class="nu-auth-rule' + (ok ? ' ok' : '') + '"><span class="nu-auth-rule-mark">' + (ok ? '✓' : '') + '</span>At least 6 characters</div>'
    + '</div>'
    + '<button class="nu-btn nu-btn-solid-accent" onclick="_nuRpSave()">' + (_nuRp.busy ? 'Updating…' : 'Save new password') + '</button>';
}
function _nuRpDoneHTML() {
  return '<div class="nu-auth-ticket-accent"><div class="nu-auth-ticket-title">Password changed</div>'
    + '<div style="font-size:15px;line-height:1.45;margin-top:10px;">You’re signed in. Use the new password next time.</div></div>'
    + '<button class="nu-btn nu-btn-outline-white" onclick="_nuRpGoToday()">Go to Today</button>';
}
function _nuRpToggleShow() {
  _nuRp.show = !_nuRp.show;
  const inp = document.getElementById('nu-rp-pw');
  if (inp) inp.type = _nuRp.show ? 'text' : 'password';
  const field = inp ? inp.closest('.nu-auth-field') : null;
  const btn = field ? field.querySelector('.nu-auth-showbtn') : null;
  if (btn) btn.textContent = _nuRp.show ? 'Hide' : 'Show';
}
function _nuRpClearErr() {
  _nuRp.err = '';
  const e = document.getElementById('nu-auth-err');
  if (e) { e.style.display = 'none'; e.textContent = ''; }
}
function _nuRpUpdateRule() {
  const ok = _nuRp.pw.length >= 6;
  const wrap = document.getElementById('nu-rp-rule');
  if (!wrap) return;
  wrap.className = 'nu-auth-rule' + (ok ? ' ok' : '');
  const mark = wrap.querySelector('.nu-auth-rule-mark');
  if (mark) mark.textContent = ok ? '✓' : '';
}
async function _nuRpSave() {
  if (_nuRp.pw.length < 6) { _nuRp.err = 'Password must be at least 6 characters.'; _nuRpRender(); return; }
  _nuRp.busy = true; _nuRp.err = ''; _nuRpRender();
  try {
    await authUpdatePassword(_nuRp.pw);
    _nuRp.busy = false;
    _nuRp.done = true;
    _nuRpRender();
  } catch (e) {
    _nuRp.busy = false;
    _nuRp.err = e.message;
    _nuRpRender();
  }
}
async function _nuRpGoToday() {
  const resetOv = document.getElementById('auth-reset-overlay');
  if (resetOv) resetOv.style.display = 'none';
  await bootApp();
}
