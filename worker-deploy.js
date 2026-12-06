const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

// ── Utilities ─────────────────────────────────────────────────────────────────

function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}

function b64urlEncode(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function concatBufs(...arrays) {
  const total = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) { out.set(a, off); off += a.length; }
  return out;
}

function normHorse(s) {
  return (s || '').replace(/\([^)]*\)/g, '').replace(/[''`]/g, "'").trim().toLowerCase();
}

function timeToMins(t) {
  if (!t) return 0;
  const parts = t.split(':');
  let h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (h < 9 || (h === 9 && m < 30)) h += 12;
  return h * 60 + m;
}

// ── Odds / returns — server-side port of fo() and calcReturns() from js/utils.js ──

function foToDecimal(s) {
  if (!s) return 0;
  s = String(s).trim().toUpperCase().replace(/\s/g, '');
  if (s === 'EVS' || s === 'EVENS' || s === '1/1') return 2;
  const m = s.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);
  if (m) {
    const n = parseFloat(m[1]), d = parseFloat(m[2]);
    return d > 0 ? parseFloat((n / d + 1).toFixed(4)) : 0;
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

// Standard UK each-way place terms by field size
function placeTermsFor(numRunners) {
  if (numRunners <= 4) return null;
  if (numRunners <= 7) return '1/4';
  if (numRunners <= 12) return '1/5';
  return '1/4';
}
function placesNumFor(numRunners) {
  if (numRunners <= 4) return 1;
  if (numRunners <= 7) return 2;
  if (numRunners <= 12) return 3;
  return 4;
}

function calcReturnsServer(result, stake, odDec, betType, ewTerms) {
  stake = parseFloat(stake) || 0; odDec = parseFloat(odDec) || 0;
  if (!stake || !odDec) return 0;
  if (result === 'win') {
    if (betType === 'ew') {
      const leg = stake / 2;
      let frac = 0.25; const m = (ewTerms || '').match(/1\/(\d+)/); if (m) frac = 1 / parseInt(m[1]);
      return parseFloat((leg * odDec + leg * (frac * (odDec - 1) + 1)).toFixed(2));
    }
    return parseFloat((stake * odDec).toFixed(2));
  }
  if (result === 'place') {
    if (betType === 'ew') {
      const leg = stake / 2;
      let frac = 0.25; const m = (ewTerms || '').match(/1\/(\d+)/); if (m) frac = 1 / parseInt(m[1]);
      return parseFloat((leg * (frac * (odDec - 1) + 1)).toFixed(2));
    }
    if (betType === 'place') return parseFloat((stake * odDec).toFixed(2));
    return 0;
  }
  if (result === 'loss') return 0;
  if (result === 'void' || result === 'nr') return stake;
  return 0;
}

// ── HKDF ─────────────────────────────────────────────────────────────────────

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    key, length * 8
  );
  return new Uint8Array(bits);
}

// ── Web Push payload encryption (RFC 8291 / aes128gcm) ───────────────────────

async function encryptWebPush(plaintext, p256dhB64, authB64) {
  const receiverPub = b64urlDecode(p256dhB64);
  const authSecret  = b64urlDecode(authB64);
  const salt        = crypto.getRandomValues(new Uint8Array(16));

  const senderKP = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']
  );
  const senderPubRaw = new Uint8Array(
    await crypto.subtle.exportKey('raw', senderKP.publicKey)
  );

  const receiverKey = await crypto.subtle.importKey(
    'raw', receiverPub, { name: 'ECDH', namedCurve: 'P-256' }, true, []
  );
  const sharedSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: receiverKey }, senderKP.privateKey, 256)
  );

  const keyInfo = concatBufs(
    new TextEncoder().encode('WebPush: info\x00'),
    receiverPub,
    senderPubRaw
  );
  const prk = await hkdf(authSecret, sharedSecret, keyInfo, 32);

  const cekInfo = concatBufs(new TextEncoder().encode('Content-Encoding: aes128gcm\x00'), new Uint8Array([1]));
  const cek = await hkdf(salt, prk, cekInfo, 16);

  const nonceInfo = concatBufs(new TextEncoder().encode('Content-Encoding: nonce\x00'), new Uint8Array([1]));
  const nonce = await hkdf(salt, prk, nonceInfo, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const plainBytes = new TextEncoder().encode(plaintext);
  const padded = concatBufs(plainBytes, new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded)
  );

  const header = new Uint8Array(21 + senderPubRaw.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = senderPubRaw.length;
  header.set(senderPubRaw, 21);

  return concatBufs(header, ciphertext);
}

// ── VAPID JWT ─────────────────────────────────────────────────────────────────

async function vapidJWT(audience, privateKeyB64, subject) {
  const b64json = obj => btoa(JSON.stringify(obj))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const header  = { typ: 'JWT', alg: 'ES256' };
  const payload = { aud: audience, exp: Math.floor(Date.now() / 1000) + 43200, sub: subject };
  const unsigned = b64json(header) + '.' + b64json(payload);

  const keyData = b64urlDecode(privateKeyB64);
  const key = await crypto.subtle.importKey(
    'pkcs8', keyData, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned))
  );
  return unsigned + '.' + b64urlEncode(sig);
}

// ── Send a Web Push notification ──────────────────────────────────────────────

async function sendWebPush(sub, payload, vapidPub, vapidPriv, subject) {
  const endpoint = sub.endpoint;
  const audience = new URL(endpoint).origin;
  const jwt  = await vapidJWT(audience, vapidPriv, subject);
  const body = await encryptWebPush(JSON.stringify(payload), sub.p256dh, sub.auth);

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Authorization': `vapid t=${jwt}, k=${vapidPub}`,
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      'TTL': '86400',
      'Urgency': 'high',
    },
    body,
  });
  return resp.status;
}

// ── Supabase REST helper ───────────────────────────────────────────────────────

async function supaFetch(env, path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: {
      'apikey': env.SUPA_SERVICE_KEY,
      'Authorization': `Bearer ${env.SUPA_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      'Prefer': method === 'POST' ? 'resolution=merge-duplicates' : '',
    },
  };
  if (body) opts.body = JSON.stringify(body);
  return fetch(env.SUPA_URL + '/rest/v1' + path, opts);
}

// ── Racing API: fetch a results endpoint, following pagination ────────────────
// (results/today and results/yesterday cap at 50 per page by default — a busy
// day can have 70+ results, so a single unpaginated fetch silently drops some.)
async function fetchResultsPaginated(env, endpoint) {
  const all = [];
  let skip = 0;
  const LIMIT = 100;
  while (true) {
    const resp = await fetch(
      `https://api.theracingapi.com/v1/${endpoint}?limit=${LIMIT}&skip=${skip}`,
      { headers: { 'Authorization': 'Basic ' + btoa(`${env.RACING_API_USER}:${env.RACING_API_PASS}`), 'Accept': 'application/json' } }
    );
    const data = await resp.json().catch(() => ({}));
    const page = data.results || data.races || [];
    if (!page.length) break;
    all.push(...page);
    if (page.length < LIMIT) break;
    skip += LIMIT;
    if (skip >= 1000) break; // safety cap
  }
  return all;
}

// Build normalized-horse-name → {pos, numRunners, sp} lookup from a results payload
function buildResultMap(races) {
  const map = {};
  (races || []).forEach(race => {
    const runners = race.runners || race.horses || [];
    const numRunners = runners.length;
    runners.forEach(r => {
      const hn = normHorse(r.horse || r.name || '');
      if (!hn) return;
      const posRaw = r.position || r.place || '';
      const pos = parseInt(posRaw);
      if (!posRaw || isNaN(pos)) return;
      if (!map[hn]) map[hn] = { pos, numRunners, sp: r.sp || r.starting_price || '' };
    });
  });
  return map;
}

// ── Cron: settle pending real/virtual bets and league picks server-side ───────
// Mirrors syncBetResults() (js/today.js) and lgSyncResults() (js/leagues.js),
// but runs independently of any device opening the app. Originally also
// covered "yesterday" as a catch-up for bets the app didn't settle same-day,
// but the account is now on the Racing API Free plan: results/today/free is
// the only results endpoint it grants at all (results/yesterday/free doesn't
// exist — confirmed 404, not just a plan-tier block — and plain
// results/today used to 401/404 the same way until this fix). So same-day
// settlement works again; the overnight catch-up for anything still pending
// from a prior day does not, and can't be restored without a paid plan.
async function settleResults(env, subs) {
  const now = new Date();
  const month = now.getUTCMonth();
  const isDST = month >= 2 && month <= 9;
  const ukTime = new Date(now.getTime() + (isDST ? 3600000 : 0));
  const todayStr = ukTime.toISOString().slice(0, 10);
  const yesterdayStr = new Date(ukTime.getTime() - 86400000).toISOString().slice(0, 10);

  let resultsToday = [], resultsYesterday = [];
  try {
    resultsToday = await fetchResultsPaginated(env, 'results/today/free');
    resultsYesterday = await fetchResultsPaginated(env, 'results/yesterday'); // always empty on Free — see comment above
  } catch (e) {
    console.error('settleResults: results fetch failed', e);
    return;
  }
  const mapToday = buildResultMap(resultsToday);
  const mapYesterday = buildResultMap(resultsYesterday);
  if (!Object.keys(mapToday).length && !Object.keys(mapYesterday).length) return;

  const resultMapFor = dateStr => dateStr === todayStr ? mapToday : dateStr === yesterdayStr ? mapYesterday : null;

  // Newly-settled items this run, per user — used to send one consolidated
  // "here's what happened" push per user below, instead of per-bet spam.
  const settledByUser = {};
  const addSettled = (userId, item) => {
    if (!settledByUser[userId]) settledByUser[userId] = [];
    settledByUser[userId].push(item);
  };

  // ── Real + virtual bets (one table, distinguished by is_virtual) ────────────
  try {
    const resp = await supaFetch(
      env,
      `/bets?bet_date=in.(${todayStr},${yesterdayStr})&or=(result.is.null,result.eq.pending)&select=*`
    );
    const pending = await resp.json();
    for (const b of (pending || [])) {
      const resMap = resultMapFor(b.bet_date);
      if (!resMap) continue;
      const res = resMap[normHorse(b.horse || '')];
      if (!res) continue;

      const patch = {};
      let odDec = foToDecimal(b.odds_display || b.odds || '');
      if (!odDec && res.sp) {
        patch.odds = foToDecimal(String(res.sp));
        patch.odds_display = String(res.sp);
        odDec = patch.odds;
      }
      if (!b.finish_position && res.pos) patch.finish_position = res.pos;

      const places = placesNumFor(res.numRunners);
      const betType = b.bet_type || 'win';
      let result;
      if (res.pos === 1) result = 'win';
      else if (res.pos <= places && (betType === 'ew' || betType === 'place')) result = 'place';
      else result = 'loss';

      const ewT = placeTermsFor(res.numRunners) || '1/4';
      patch.result = result;
      patch.returns = calcReturnsServer(result, b.stake, odDec, betType, ewT);

      await supaFetch(env, `/bets?id=eq.${encodeURIComponent(b.id)}`, 'PATCH', patch);

      const stake = parseFloat(b.stake) || 0;
      const pnl = (parseFloat(patch.returns) || 0) - stake; // match the app's own P&L display (returns − stake)
      addSettled(b.user_id, { horse: b.horse, result, pnl, virtual: !!b.is_virtual });
    }
  } catch (e) { console.error('settleResults: bets settlement failed', e); }

  // ── League picks (win/loss only, no each-way) ───────────────────────────────
  try {
    const resp = await supaFetch(
      env,
      `/league_picks?pick_date=in.(${todayStr},${yesterdayStr})&result=eq.pending&select=*`
    );
    const pending = await resp.json();
    for (const p of (pending || [])) {
      const resMap = resultMapFor(p.pick_date);
      if (!resMap) continue;
      const res = resMap[normHorse(p.horse || '')];
      if (!res) continue;

      const result = res.pos === 1 ? 'win' : 'loss';
      const oddsStr = p.odds || res.sp || '';
      const dec = foToDecimal(oddsStr);
      const returns = result === 'win' && dec > 0 ? dec : 0;

      await supaFetch(env, `/league_picks?id=eq.${encodeURIComponent(p.id)}`, 'PATCH', {
        result, returns, odds: p.odds || oddsStr || null,
      });

      addSettled(p.user_id, { horse: p.horse, result, pnl: returns, league: true });
    }
  } catch (e) { console.error('settleResults: league_picks settlement failed', e); }

  // ── One consolidated "results in" push per user with anything newly settled ──
  for (const [userId, items] of Object.entries(settledByUser)) {
    const sub = (subs || []).find(s => s.user_id === userId);
    if (!sub) continue;

    const winners = items.filter(i => i.result === 'win' || i.result === 'place');
    const title = winners.length
      ? `✅ ${items.length} settled — ${winners.length} winner${winners.length !== 1 ? 's' : ''}`
      : `${items.length} bet${items.length !== 1 ? 's' : ''} settled`;
    const body = items.map(i => {
      const label = i.league ? `${i.horse} (league)` : i.virtual ? `${i.horse} (virtual)` : i.horse;
      const resLabel = i.result === 'win' ? 'WON' : i.result === 'place' ? 'PLACED' : 'lost';
      const pnlStr = i.pnl ? ` ${i.pnl >= 0 ? '+' : '-'}£${Math.abs(i.pnl).toFixed(2)}` : '';
      return `${label} — ${resLabel}${pnlStr}`;
    }).join('\n');

    try {
      const status = await sendWebPush(
        sub,
        { title, body, tag: `rp-settled-${userId}-${Date.now()}` },
        env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY,
        'mailto:dan.hill7@hotmail.com'
      );
      if (status === 410) {
        await supaFetch(env, `/push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, 'DELETE');
      }
    } catch (e) { console.error('Settlement push failed:', e); }
  }
}

// ── 07:00 reminder: read today's racecards, make a league pick ────────────────
// Mirrors renderLeagueReminder()'s "missing pick" logic (js/today.js) exactly:
// active (not ended) leagues, respecting pick_days, with no pick yet today.
async function sendLeagueReminders(env, subs, todayStr, ukTime) {
  const todayDow = ['sun','mon','tue','wed','thu','fri','sat'][ukTime.getUTCDay()];

  for (const sub of (subs || [])) {
    const userId = sub.user_id;
    const reminderId = `rp-lgreminder-${todayStr}-${userId.slice(-6)}`;

    const sentResp = await supaFetch(env, `/push_sent?id=eq.${encodeURIComponent(reminderId)}&select=id`);
    const sent = await sentResp.json().catch(() => []);
    if (sent.length) continue;

    try {
      const memResp = await supaFetch(
        env,
        `/league_members?user_id=eq.${encodeURIComponent(userId)}&select=league_id,leagues(id,name,end_date,pick_days)`
      );
      const memberships = await memResp.json().catch(() => []);
      const activeLeagues = (memberships || [])
        .map(m => m.leagues)
        .filter(l => l && (!l.end_date || todayStr <= l.end_date))
        .filter(l => !l.pick_days || l.pick_days.split(',').includes(todayDow));
      if (!activeLeagues.length) continue;

      const picksResp = await supaFetch(
        env,
        `/league_picks?user_id=eq.${encodeURIComponent(userId)}&pick_date=eq.${todayStr}&select=league_id`
      );
      const todaysPicks = await picksResp.json().catch(() => []);
      const pickedIds = new Set((todaysPicks || []).map(p => p.league_id));
      const missing = activeLeagues.filter(l => !pickedIds.has(l.id));
      if (!missing.length) continue;

      const names = missing.map(l => l.name);
      const title = '🏇 New race day — pick time';
      const body = names.length === 1
        ? `Check today's racecards and make your pick for ${names[0]}`
        : `Check today's racecards and make your picks for ${names.join(', ')}`;

      const status = await sendWebPush(
        sub,
        { title, body, tag: reminderId },
        env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY,
        'mailto:dan.hill7@hotmail.com'
      );
      if (status === 410) {
        await supaFetch(env, `/push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, 'DELETE');
      }
    } catch (e) { console.error('League reminder push failed:', e); }

    await supaFetch(env, '/push_sent', 'POST', { id: reminderId, user_id: userId, sent_at: new Date().toISOString() });
  }
}

// ── Cron: check watchlists and send push alerts ───────────────────────────────

async function handleScheduled(env) {
  const now    = new Date();
  const month  = now.getUTCMonth();
  const isDST  = month >= 2 && month <= 9;
  const ukTime = new Date(now.getTime() + (isDST ? 3600000 : 0));
  const ukHour = ukTime.getUTCHours();
  const todayStr = ukTime.toISOString().slice(0, 10);

  // Fetched once, shared by settlement notices, the league-pick reminder, and
  // the racecard-dependent alerts below.
  const subsResp = await supaFetch(env, '/push_subscriptions?select=*&paused=eq.false');
  const subs = await subsResp.json();

  // Settle any pending bets/league picks against real results — independent
  // of whether anyone opens the app. Safe to run every tick: it only touches
  // rows still marked pending, so re-running is a no-op once settled. Results
  // can land outside racing hours too, so this runs on a wider window than
  // the racecard-dependent alerts below.
  if (ukHour >= 7 && ukHour < 23) {
    await settleResults(env, subs);
  }

  // 07:00 "read today's racecards and make your league pick" reminder.
  if (ukHour === 7) {
    await sendLeagueReminders(env, subs, todayStr, ukTime);
  }

  if (ukHour < 10 || ukHour >= 21) return;

  const nowMins  = ukTime.getUTCHours() * 60 + ukTime.getUTCMinutes();

  // Get racecard — use cache if < 2 hours old, else fetch fresh
  let races = null;
  const cacheResp = await supaFetch(env, `/racecard_cache?cache_date=eq.${todayStr}&select=data,fetched_at`);
  const cacheRows = await cacheResp.json();
  if (cacheRows.length) {
    const ageMin = (Date.now() - new Date(cacheRows[0].fetched_at).getTime()) / 60000;
    if (ageMin < 120) races = cacheRows[0].data;
  }

  if (!races) {
    try {
      const apiResp = await fetch('https://api.theracingapi.com/v1/racecards/free', {
        headers: {
          'Authorization': 'Basic ' + btoa(`${env.RACING_API_USER}:${env.RACING_API_PASS}`),
          'Accept': 'application/json',
        }
      });
      const apiData = await apiResp.json();
      races = apiData.racecards || apiData.races || [];
      await supaFetch(env, '/racecard_cache', 'POST', {
        cache_date: todayStr,
        data: races,
        fetched_at: new Date().toISOString(),
      });
    } catch (e) {
      console.error('Racecard fetch failed:', e);
      return;
    }
  }

  if (!races.length) return;
  if (!subs.length) return;

  const isMorning = ukHour === 8; // morning summary fires during the 8am cron window
  const userIds = [...new Set(subs.map(s => s.user_id))];

  for (const userId of userIds) {
    const sub = subs.find(s => s.user_id === userId);
    if (!sub) continue;

    const wlResp = await supaFetch(env, `/horse_profiles?user_id=eq.${encodeURIComponent(userId)}&select=horse`);
    const watchlist = await wlResp.json();
    if (!watchlist.length) continue;

    const watched = new Set(watchlist.map(w => normHorse(w.horse)));

    // Find all watched horses running today
    const todayRunners = [];
    for (const race of races) {
      const runners = race.runners || race.horses || [];
      for (const runner of runners) {
        const horseName = runner.horse || runner.name || '';
        if (watched.has(normHorse(horseName))) {
          todayRunners.push({
            horse:  horseName,
            time:   race.time || race.off || '',
            course: race.course || race.venue || '',
          });
        }
      }
    }

    // ── Morning summary — one notification listing all runners today ──────────
    if (isMorning && todayRunners.length) {
      const summaryId = `rp-morning-${todayStr}-${userId.slice(-6)}`;
      const sentResp  = await supaFetch(env, `/push_sent?id=eq.${encodeURIComponent(summaryId)}&select=id`);
      const sent      = await sentResp.json();
      if (!sent.length) {
        const title = todayRunners.length === 1
          ? `🏇 ${todayRunners[0].horse} runs today`
          : `🏇 ${todayRunners.length} Profiler horses run today`;
        const body = todayRunners.map(r => `${r.horse} · ${r.time} ${r.course}`).join('\n');
        try {
          const status = await sendWebPush(
            sub,
            { title, body, tag: summaryId },
            env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY,
            'mailto:dan.hill7@hotmail.com'
          );
          if (status === 410) {
            await supaFetch(env, `/push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, 'DELETE');
          }
        } catch(e) { console.error('Morning push failed:', e); }
        await supaFetch(env, '/push_sent', 'POST', { id: summaryId, user_id: userId, sent_at: new Date().toISOString() });
      }
    }

    // ── Pre-race alerts — 15 to 30 mins before each race ─────────────────────
    const preRaceAlerts = todayRunners.filter(r => {
      const minsUntil = timeToMins(r.time) - nowMins;
      return minsUntil >= 15 && minsUntil <= 30;
    }).map(r => ({ ...r, minsUntil: Math.round(timeToMins(r.time) - nowMins) }));

    for (const alert of preRaceAlerts) {
      const slug    = alert.horse.replace(/[^a-z0-9]/gi, '-').toLowerCase();
      const notifId = `rp-prerace-${todayStr}-${userId.slice(-6)}-${slug}`;

      const sentResp = await supaFetch(env, `/push_sent?id=eq.${encodeURIComponent(notifId)}&select=id`);
      const sent = await sentResp.json();
      if (sent.length) continue;

      try {
        const status = await sendWebPush(
          sub,
          {
            title: `⏰ Race in ${alert.minsUntil} mins — ${alert.horse}`,
            body:  `${alert.time} · ${alert.course}`,
            tag:   notifId,
          },
          env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY,
          'mailto:dan.hill7@hotmail.com'
        );
        if (status === 410) {
          await supaFetch(env, `/push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`, 'DELETE');
        }
      } catch(e) { console.error('Pre-race push failed:', e); }

      await supaFetch(env, '/push_sent', 'POST', { id: notifId, user_id: userId, sent_at: new Date().toISOString() });
    }
  }
}

// ── Anthropic API proxy (screenshot extraction + coach) ───────────────────────

async function handleAI(body, env) {
  const { model, max_tokens, system, messages } = body;
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Anthropic API key not configured on server' }), {
      status: 500, headers: { 'Content-Type': 'application/json', ...CORS }
    });
  }
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: model || 'claude-haiku-4-5-20251001',
      max_tokens: max_tokens || 1024,
      ...(system ? { system } : {}),
      messages,
    }),
  });
  const data = await resp.text();
  return new Response(data, {
    status: resp.status,
    headers: { 'Content-Type': 'application/json', ...CORS }
  });
}

// ── Main export ───────────────────────────────────────────────────────────────

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS });
    }

    let body;
    try { body = await request.json(); } catch(e) {
      return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
        status: 400, headers: { 'Content-Type': 'application/json', ...CORS }
      });
    }

    // Route AI calls to Anthropic proxy
    if (body.type === 'coach' || body.type === 'screenshot') {
      return handleAI(body, env);
    }

    try {
      const { endpoint, params } = body;

      const username = env.RACING_API_USER;
      const password = env.RACING_API_PASS;

      if (!username || !password) {
        return new Response(JSON.stringify({ error: 'Racing API credentials not configured on server' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', ...CORS }
        });
      }

      const qs = (params && Object.keys(params).length)
        ? '?' + new URLSearchParams(params).toString()
        : '';

      const resp = await fetch('https://api.theracingapi.com/v1/' + endpoint + qs, {
        headers: {
          'Authorization': 'Basic ' + btoa(username + ':' + password),
          'Accept': 'application/json',
          'User-Agent': 'RacingPuzzleApp/1.0'
        }
      });

      const rawText = await resp.text();

      let data;
      try {
        data = JSON.parse(rawText);
      } catch (parseErr) {
        return new Response(JSON.stringify({
          error: 'Upstream returned non-JSON response',
          status: resp.status,
          detail: rawText.slice(0, 300)
        }), {
          status: 502,
          headers: { 'Content-Type': 'application/json', ...CORS }
        });
      }

      return new Response(JSON.stringify(data), {
        status: resp.status,
        headers: { 'Content-Type': 'application/json', ...CORS }
      });

    } catch (e) {
      return new Response(JSON.stringify({ error: e.message || 'Worker error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...CORS }
      });
    }
  },

  async scheduled(event, env) {
    await handleScheduled(env);
  }
};
