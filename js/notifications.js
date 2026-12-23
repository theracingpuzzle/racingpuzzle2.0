// ─── NOTIFICATIONS ─── alerts for Racing Puzzle
// The server sends them (supabase/functions/push-alerts), so they arrive with the
// app closed: a morning message, one up to 30 minutes before a race, and the result.
// This file signs the phone up. A phone that can't sign up falls back to alerts from the
// app itself, which only work while it's open (notifScheduleToday).

const NOTIF_PERM_KEY   = 'rp-notif-permission';  // 'granted'|'denied'|'default'
const NOTIF_FIRED_KEY  = 'rp-notif-fired-';       // + date string, stores array of notif IDs fired

// Public key of the old Cloudflare job, still used by accounts not yet on server alerts
const VAPID_PUBLIC_KEY = window._VAPID_PUBLIC_KEY || '';
const NOTIF_SERVER_KEY = 'rp-notif-server';       // user this phone is signed up for

// ── Permission state ──────────────────────────────────────────────────────────
function notifPermission() {
  return (typeof Notification !== 'undefined') ? Notification.permission : 'unsupported';
}

function notifSupported() {
  return typeof Notification !== 'undefined' && 'serviceWorker' in navigator;
}

// ── Request permission + subscribe to Web Push ────────────────────────────────
async function notifRequestPermission() {
  if (!notifSupported()) return 'unsupported';
  const result = await Notification.requestPermission();
  localStorage.setItem(NOTIF_PERM_KEY, result);
  if (result === 'granted') await notifSavePushSubscription();
  renderNotifSettings();
  return result;
}

// ── Sign this phone up for alerts from the server ─────────────────────────────
function _notifCall(path, method, body) {
  return fetch(SUPA_URL + path, {
    method: method,
    headers: {
      'apikey': SUPA_ANON,
      'Authorization': 'Bearer ' + (window._rpAccessToken || SUPA_ANON),
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
let _notifSaving = null;
// Runs at every sign-in and token refresh. True once the server has this phone,
// 'old' if this account isn't on server alerts yet (push_allowed), false if it failed.
function notifSavePushSubscription() {
  if (!_notifSaving) _notifSaving = _notifSignUp().finally(function() { _notifSaving = null; });
  return _notifSaving;
}
async function _notifSignUp() {
  if (localStorage.getItem('rp-notif-disabled') === '1' || !SUPA_USER_ID || !window._rpAccessToken) return false;
  const uid = SUPA_USER_ID;
  try {
    const got = await _notifCall('/functions/v1/push-alerts', 'POST', { action: 'key' });
    if (!got.ok) return false;
    const key = (await got.json()).key;
    if (!key) return await _notifSignUpOld(uid);
    const got2 = await _notifSubscribe(key), sub = got2.sub, old = got2.old;
    const j = sub.toJSON();
    const resp = await _notifCall('/rest/v1/rpc/push_register', 'POST', {
      p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth,
      p_paused: localStorage.getItem('rp-notif-paused') === '1', p_old: old,
    });
    if (!resp.ok) throw new Error('sign-up ' + resp.status);
    localStorage.setItem(NOTIF_SERVER_KEY, uid);
    notifCancelAll();
    return true;
  } catch(e) {
    console.error('[notif] Sign-up failed:', e);
    localStorage.removeItem(NOTIF_SERVER_KEY);
    return false;
  }
}
// Signed up with a different key: the phone has to start again. old is its previous address.
async function _notifSubscribe(key) {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription(), old = null;
  // Some browsers don't say which key was used, so fall back to the one we noted
  if (sub && (_notifKeyOf(sub) || localStorage.getItem('rp-notif-key') || VAPID_PUBLIC_KEY) !== key) {
    old = sub.endpoint;
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), function(c) { return c.charCodeAt(0); }),
  });
  localStorage.setItem('rp-notif-key', key);
  return { sub: sub, old: old };
}
async function _notifSignUpOld(uid) {
  localStorage.removeItem(NOTIF_SERVER_KEY);
  if (!VAPID_PUBLIC_KEY) return false;
  const j = (await _notifSubscribe(VAPID_PUBLIC_KEY)).sub.toJSON();
  const resp = await fetch(SUPA_URL + '/rest/v1/push_subscriptions?on_conflict=user_id,endpoint', {
    method: 'POST',
    headers: {
      'apikey': SUPA_ANON,
      'Authorization': 'Bearer ' + window._rpAccessToken,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ user_id: uid, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, paused: localStorage.getItem('rp-notif-paused') === '1' }),
  });
  return resp.ok ? 'old' : false;
}
function _notifKeyOf(sub) {
  const k = sub.options && sub.options.applicationServerKey;
  return k ? btoa(String.fromCharCode.apply(null, new Uint8Array(k))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';
}
function notifFromServer() {
  return !!SUPA_USER_ID && localStorage.getItem(NOTIF_SERVER_KEY) === SUPA_USER_ID;
}
// This phone's row on the server, in the new list or the old one
async function _notifDevice(method, body) {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return true;
  const q = '?endpoint=eq.' + encodeURIComponent(sub.endpoint);
  const done = await Promise.all(['push_devices', 'push_subscriptions'].map(function(t) { return _notifCall('/rest/v1/' + t + q, method, body); }));
  return done.every(function(r) { return r.ok; });
}
// Take this phone off the server. Used by Disable and when signing out.
async function notifForgetPhone() {
  try { await _notifDevice('DELETE'); } catch(e) {}
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
  } catch(e) {}
  localStorage.removeItem(NOTIF_SERVER_KEY);
}

// ── Open the page an alert is about ───────────────────────────────────────────
// ?go=today | leagues | race&course=&time=, with d= the day it was sent
function notifOpen(search) {
  const p = new URLSearchParams(search), go = p.get('go');
  if (!go) return;
  if (typeof _pfClose === 'function' && document.getElementById('nu-prof')) _pfClose();
  const stale = p.get('d') && p.get('d') !== td();
  if (go === 'race' && !stale) _rcGoToRace(p.get('course') || '', p.get('time') || '');
  else if (go === 'leagues') navTo('leagues');
  else navTo('today');
}
let _notifWaiting = ''; // tapped while the app was still loading
// Called once the app has loaded, for an alert that opened it
function notifOpenFromLink() {
  const q = _notifWaiting || window.location.search;
  _notifWaiting = '';
  if (!new URLSearchParams(q).get('go')) return;
  window.history.replaceState({}, '', window.location.pathname);
  notifOpen(q);
}
if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function(e) {
  if (!e.data || typeof e.data.go !== 'string') return;
  if (window._rpBooted) notifOpen(e.data.go);
  else _notifWaiting = e.data.go;
});

// ── Fire an immediate notification via the SW registration ───────────────────
async function notifFire(title, body, tag, icon) {
  if (notifPermission() !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(title, {
      body:    body  || '',
      icon:    icon  || './icons/icon-192.png',
      badge:         './icons/icon-192.png',
      tag:     tag   || 'rp-' + Date.now(),
      vibrate: [200, 100, 200],
    });
  } catch(e) {
    // SW not ready — fall back to basic Notification
    try { new Notification(title, { body, icon, tag }); } catch(_) {}
  }
}

// ── Schedule a notification at a specific time (setTimeout-based) ─────────────
// Returns a timeout ID so it can be cancelled.
function notifSchedule(title, body, tag, fireAt) {
  const delay = fireAt - Date.now();
  if (delay < 0) return null;  // already past
  return setTimeout(function() {
    notifFire(title, body, tag);
  }, delay);
}

// Keep track of scheduled timeouts so we can cancel on re-schedule
const _notifScheduled = {};

// ── Cancel all pending notification timers ────────────────────────────────────
function notifCancelAll() {
  Object.keys(_notifScheduled).forEach(function(k) {
    clearTimeout(_notifScheduled[k]);
    delete _notifScheduled[k];
  });
}

// ── In-app banner fallback (shown when app is in foreground) ─────────────────
function _notifInAppBanner(alerts) {
  if (!alerts.length) return;
  const existing = document.getElementById('rp-notif-banner');
  if (existing) existing.remove();
  const banner = document.createElement('div');
  banner.id = 'rp-notif-banner';
  banner.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:var(--navy,#1a2236);border-bottom:2px solid var(--gld,#F5A623);padding:10px 14px;display:flex;align-items:flex-start;gap:10px;';
  const lines = alerts.map(function(a) {
    return '<div style="font-size:13px;font-weight:700;color:var(--txt);">🏇 '+a.horse
      +'<span style="font-size:11px;font-weight:400;color:var(--mut);margin-left:8px;">'+a.time+' · '+a.course+(a.edge>0?' · +'+a.edge+' edge':'')+'</span></div>';
  }).join('');
  banner.innerHTML = '<div style="flex:1;">'+lines+'</div>'
    + '<button onclick="document.getElementById(\'rp-notif-banner\').remove()" style="background:none;border:none;color:var(--mut);font-size:18px;line-height:1;cursor:pointer;padding:0;flex-shrink:0;">×</button>';
  document.body.appendChild(banner);
  // Auto-dismiss after 8s
  setTimeout(function() { if (banner.parentNode) banner.remove(); }, 8000);
}

// ── Main: schedule notifications from today's meetings ───────────────────────
// Called from today.js after checkWatchlistRunners resolves.
function notifScheduleToday(races, watchlistAlerts) {
  if (!notifSupported() || notifPermission() !== 'granted') return;
  if (localStorage.getItem('rp-notif-disabled') === '1') return;
  if (localStorage.getItem('rp-notif-paused') === '1') return;

  notifCancelAll();
  if (notifFromServer()) return; // the server sends these

  const todayKey = NOTIF_FIRED_KEY + (typeof td === 'function' ? td() : new Date().toISOString().slice(0, 10));
  const fired = JSON.parse(localStorage.getItem(todayKey) || '[]');
  const newAlerts = [];

  // 1. "Running Today" — fire when we detect a Profiler horse is running
  (watchlistAlerts || []).forEach(function(alert) {
    const tag = 'rp-running-' + alert.horse.replace(/\s+/g, '-').toLowerCase();
    if (fired.includes(tag)) return;
    const body = alert.time + ' · ' + alert.course
      + (alert.edge > 0 ? ' · ⭐ MR edge +' + alert.edge + ' pts' : '');
    notifFire('🏇 Running Today — ' + alert.horse, body, tag);
    fired.push(tag);
    newAlerts.push(alert);
    localStorage.setItem(todayKey, JSON.stringify(fired));
  });

  // Show in-app banner for new alerts (system notification is suppressed in foreground)
  if (newAlerts.length) _notifInAppBanner(newAlerts);

  // 2. "Race in 30 minutes" — scheduled via setTimeout (requires app to stay open)
  (watchlistAlerts || []).forEach(function(alert) {
    const tag = 'rp-30min-' + alert.horse.replace(/\s+/g, '-').toLowerCase();
    if (fired.includes(tag)) return;
    const fireAt = _notifParseRaceTime(alert.time, -30);
    if (!fireAt || fireAt < Date.now()) return; // already passed
    const tid = notifSchedule(
      '⏰ Race in 30 mins — ' + alert.horse,
      alert.time + ' · ' + alert.course,
      tag,
      fireAt
    );
    if (tid) _notifScheduled[tag] = tid;
  });
}

// Parse "14:30" → today's Date at 14:30, offset by `minutesBefore`
function _notifParseRaceTime(timeStr, minutesBefore) {
  const mins = timeToMins(timeStr);
  if (mins === 9999) return null;
  const fire = new Date();
  fire.setHours(0, mins + (minutesBefore || 0), 0, 0);
  return fire.getTime();
}

// ── Settings UI ──────────────────────────────────────────────────────────────
function renderNotifSettings() {
  _notifUpdateDot();
  const el = document.getElementById('notif-settings-block');
  if (!el) return;

  const supported = notifSupported();
  const perm      = notifPermission();

  if (!supported) {
    el.innerHTML = '<div style="font-size:12px;color:var(--mut);">Push notifications are not supported in this browser.</div>';
    return;
  }

  if (perm === 'granted') {
    const disabled = localStorage.getItem('rp-notif-disabled') === '1';
    if (disabled) {
      el.innerHTML = '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">'
        + '<div style="display:flex;align-items:center;gap:8px;">'
        +   '<div style="width:8px;height:8px;border-radius:50%;background:#ef4444;flex-shrink:0;"></div>'
        +   '<span style="font-size:13px;color:var(--txt);">Notifications disabled</span>'
        + '</div>'
        + '<button onclick="notifReEnable()" class="btn bblu" style="font-size:11px;padding:5px 12px;">Re-enable</button>'
        + '</div>'
        + '<div style="font-size:11px;color:var(--mut);margin-top:8px;line-height:1.6;">Background alerts are off. Tap Re-enable to start receiving them again.</div>';
      return;
    }
    const paused = localStorage.getItem('rp-notif-paused') === '1';
    el.innerHTML = '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">'
      + '<div style="display:flex;align-items:center;gap:8px;">'
      +   '<div style="width:8px;height:8px;border-radius:50%;background:'+(paused?'#f59e0b':'#34d399')+';flex-shrink:0;"></div>'
      +   '<span style="font-size:13px;color:var(--txt);">Notifications '+(paused?'paused':'enabled')+'</span>'
      + '</div>'
      + '<div style="display:flex;gap:8px;">'
      +   '<button onclick="notifTest()" class="btn bout" style="font-size:11px;padding:5px 12px;">Test</button>'
      +   '<button onclick="notifTogglePause()" class="btn bout" style="font-size:11px;padding:5px 12px;">'+(paused?'Resume':'Pause')+'</button>'
      +   '<button onclick="notifDisable()" class="btn bout" style="font-size:11px;padding:5px 12px;color:var(--red);border-color:var(--red);">Disable</button>'
      + '</div>'
      + '</div>'
      + '<div style="font-size:11px;color:var(--mut);margin-top:8px;line-height:1.6;">'
      + (paused ? 'Alerts are paused — tap Resume to start receiving them again.' : 'Alerts enabled — you\'ll get a message in the morning when your horses are running, one up to 30 minutes before each race, and the result.')
      + '</div>';
  } else if (perm === 'denied') {
    el.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">'
      +   '<div style="width:8px;height:8px;border-radius:50%;background:#ef4444;flex-shrink:0;"></div>'
      +   '<span style="font-size:13px;color:var(--txt);">Notifications blocked</span>'
      + '</div>'
      + '<div style="font-size:12px;color:var(--mut);line-height:1.6;">You\'ve blocked notifications for this site. To enable them, tap the lock/info icon in your browser address bar and allow notifications, then reload the app.</div>';
  } else {
    el.innerHTML = '<div style="font-size:13px;color:var(--mut);margin-bottom:12px;line-height:1.6;">'
      + 'Get alerted when your Profiler horses are running today, and 30 minutes before race time.'
      + '</div>'
      + '<button onclick="notifRequestPermission()" class="btn bblu">Enable Notifications</button>';
  }
}

// ── Pause / resume ────────────────────────────────────────────────────────────
async function notifTogglePause() {
  const paused = localStorage.getItem('rp-notif-paused') !== '1';
  localStorage.setItem('rp-notif-paused', paused ? '1' : '0');
  renderNotifSettings();
  let ok = false;
  // Turning them back on signs the phone up again, in case it had dropped off
  try { ok = paused ? await _notifDevice('PATCH', { paused: true }) : await notifSavePushSubscription(); } catch(e) {}
  if (!paused || ok) return;
  localStorage.setItem('rp-notif-paused', '0');
  renderNotifSettings();
  if (typeof _pfPage !== 'undefined' && _pfPage === 'settings') _pfGo('settings', true);
  _lgToast('Couldn’t turn alerts off. Check your connection and try again.');
}

// ── Disable — removes subscription from Supabase and unsubscribes SW ─────────
async function notifReEnable() {
  localStorage.removeItem('rp-notif-disabled');
  await notifSavePushSubscription();
  renderNotifSettings();
}

async function notifDisable() {
  if (!confirm('Disable background alerts? You can re-enable them here at any time.')) return;
  await notifForgetPhone();
  localStorage.removeItem('rp-notif-paused');
  localStorage.setItem('rp-notif-disabled', '1');
  renderNotifSettings();
}

// Asks the server for a test, sent 12 seconds later so there's time to close the app
async function notifTest() {
  let msg = 'Couldn’t send a test. Check your connection and try again.';
  try {
    const signedUp = await notifSavePushSubscription();
    if (signedUp === 'old') { notifFire('Alerts are working', 'You’ll be alerted when your horses run, while the app is open.', 'rp-test'); return; }
    if (signedUp) {
      const r = await _notifCall('/functions/v1/push-alerts', 'POST', { action: 'test' });
      if (r.ok) msg = 'Close the app now. The test arrives in about 12 seconds.';
      else if (r.status === 429) msg = 'You’ve just sent one. Try again in a minute.';
    }
  } catch(e) {}
  _lgToast(msg);
}

// ── Header bell button ────────────────────────────────────────────────────────
function notifHdrClick() {
  const perm = notifPermission();
  if (perm === 'granted') {
    // Scroll to notifications settings panel
    navTo('settings');
    setTimeout(function() {
      const el = document.getElementById('notif-settings-block');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 300);
  } else {
    notifRequestPermission();
  }
}

function _notifUpdateDot() {
  const dot = document.getElementById('hdr-notif-dot');
  if (!dot) return;
  const perm = notifPermission();
  const disabled = localStorage.getItem('rp-notif-disabled') === '1';
  const paused = localStorage.getItem('rp-notif-paused') === '1';
  // Red dot = enabled & active. No dot = off/denied/paused.
  dot.style.display = (perm === 'granted' && !disabled && !paused) ? '' : 'none';
}

// ── Auto-init: render settings block on load ──────────────────────────────────
document.addEventListener('DOMContentLoaded', function() {
  renderNotifSettings();
  _notifUpdateDot();
});
