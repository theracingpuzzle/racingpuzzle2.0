// ─── MODEL ─── Race Day Bet Shortlister's virtual bets — stats tab (Dan-only)
// Reads shortlister.model_bets via the shortlister-stats Edge Function, which
// checks the caller's user id server-side. This tab only renders for the
// accounts in MODEL_OWNER_IDS (config.js) — this app has other users, and the
// shortlister schema is private.

let _mdlFiltersBuilt = false;
let _mdlFilters = { course: '', code: '', handicap: '', model_version: '' };
let _mdlMethodLoaded = false;
let _mdlOtnLoaded = false;

function initModelTab() {
  if (!MODEL_OWNER_IDS.includes(SUPA_USER_ID)) return;
  const tab = document.getElementById('set-tab-model');
  if (tab) tab.style.display = '';
}

function _mdlEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'); }
function _mdlMoney(n) { return (n == null) ? '—' : '£' + Number(n).toFixed(2); }
function _mdlPct(n) { return (n == null) ? '—' : n + '%'; }
function _mdlPL(n, suffix) {
  if (n == null) return '—';
  const v = Number(n);
  return (v >= 0 ? '+' : '-') + '£' + Math.abs(v).toFixed(2) + (suffix || '');
}

async function _mdlFetch(filters) {
  const token = _rpToken();
  const hdrs = { 'apikey': SUPA_ANON, 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };
  const body = {};
  if (filters.course) body.course = filters.course;
  if (filters.code) body.code = filters.code;
  if (filters.handicap === 'true') body.handicap = true;
  if (filters.handicap === 'false') body.handicap = false;
  if (filters.model_version) body.model_version = filters.model_version;
  const resp = await fetch(SUPA_URL + '/functions/v1/shortlister-stats', { method: 'POST', headers: hdrs, body: JSON.stringify(body) });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || ('Server error ' + resp.status));
  return data;
}

async function renderModelStats() {
  const panel = document.getElementById('set-panel-model');
  if (!panel) return;
  const bodyEl = document.getElementById('mdl-body');
  if (bodyEl && !_mdlFiltersBuilt) {
    bodyEl.innerHTML = '<div style="padding:24px;text-align:center;color:var(--mut);font-size:13px;">Loading…</div>';
  }
  if (!_mdlMethodLoaded) { _mdlMethodLoaded = true; _mdlLoadMethod(); }
  if (!_mdlOtnLoaded) { _mdlOtnLoaded = true; _mdlLoadOnesToNote(); }
  try {
    const data = await _mdlFetch(_mdlFilters);
    if (!_mdlFiltersBuilt) { _mdlBuildFilters(data.facets); _mdlFiltersBuilt = true; }
    _mdlRenderBody(data);
  } catch (e) {
    if (bodyEl) bodyEl.innerHTML = '<div style="padding:24px;text-align:center;color:var(--red);font-size:13px;">' + _mdlEsc(e.message) + '</div>';
  }
}

// ─── Method explanation — plain text, editable from the tab ────────────────
async function _mdlCallMethod(payload) {
  const token = _rpToken();
  const hdrs = { 'apikey': SUPA_ANON, 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };
  const resp = await fetch(SUPA_URL + '/functions/v1/shortlister-method-notes', { method: 'POST', headers: hdrs, body: JSON.stringify(payload || {}) });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data.error || ('Server error ' + resp.status));
  return data;
}

async function _mdlLoadMethod() {
  const el = document.getElementById('mdl-method');
  const adjEl = document.getElementById('mdl-adjust');
  if (!el) return;
  el.innerHTML = '<div style="font-size:12px;color:var(--mut);">Loading method…</div>';
  try {
    const data = await _mdlCallMethod({});
    _mdlRenderMethod(data.model_version, data.notes || '');
    if (adjEl) _mdlRenderAdjust(data);
  } catch (e) {
    el.innerHTML = '<div style="font-size:12px;color:var(--red);">' + _mdlEsc(e.message) + '</div>';
  }
}

// ─── Adjust — the weighting sliders, mirroring the Shortlister artifact's own
// Weighting panel (same factors, presets and ranges). Auto-saves on release
// (the 'change' event), not while dragging.
const _MDL_F = [
  ['ab', 'Ability (best RPR)', 'var(--blu)'],
  ['fm', 'Current form (last RPR)', 'var(--grn)'],
  ['gg', 'Going record', 'var(--gld)'],
  ['tr', 'Trainer form', 'var(--pur)'],
  ['cd', 'Course / distance', '#06b6d4'],
  ['fr', 'Freshness', 'var(--ora)'],
  ['jp', 'Jumping record', '#64748b'],
  ['ts', 'Topspeed (time)', '#0ea5a5'],
  ['sp', 'Spotlight view', 'var(--red)'],
];
const _MDL_P = {
  'Balanced': { ab: 25, fm: 20, gg: 13, tr: 8, cd: 5, fr: 9, jp: 8, ts: 7, sp: 5, k: 6 },
  'Ratings only': { ab: 40, fm: 25, gg: 10, tr: 0, cd: 0, fr: 0, jp: 0, ts: 25, sp: 0, k: 9 },
  'Form and fitness': { ab: 12, fm: 30, gg: 12, tr: 18, cd: 0, fr: 13, jp: 10, ts: 5, sp: 0, k: 7 },
  'Going specialists': { ab: 18, fm: 12, gg: 40, tr: 5, cd: 5, fr: 8, jp: 7, ts: 5, sp: 0, k: 8 },
};
// From v8 (28 Dec 2026) the model scores on these instead. A version's own
// weights say which set it uses, so a save never drops a factor it relies on.
const _MDL_F8 = [
  ['ab', 'Ability (best RPR)', 'var(--blu)'],
  ['fm', 'Latest run (last RPR)', 'var(--grn)'],
  ['ff', 'Recent finishes', 'var(--ora)'],
  ['sp', 'Spotlight view', 'var(--red)'],
  ['gg', 'Going record', 'var(--gld)'],
  ['tr', 'Trainer form', 'var(--pur)'],
  ['ag', 'Age against the field', '#06b6d4'],
];
const _MDL_P8 = {
  'Balanced': { ab: 20, fm: 10, ff: 20, sp: 15, gg: 10, tr: 5, ag: 20, k: 6 },
  'Ratings only': { ab: 60, fm: 40, ff: 0, sp: 0, gg: 0, tr: 0, ag: 0, k: 6 },
};
function _mdlSet(w) { return w && w.ff != null ? { F: _MDL_F8, P: _MDL_P8 } : { F: _MDL_F, P: _MDL_P }; }

function _mdlAdjustSummary(w, k) {
  const set = _mdlSet(w);
  const match = Object.entries(set.P).find(([, v]) => set.F.every(f => v[f[0]] === +w[f[0]]) && +v.k === +k);
  return (match ? match[0] : 'Custom') + ' settings';
}

function _mdlRenderAdjust(cfg) {
  const el = document.getElementById('mdl-adjust');
  if (!el) return;
  const w = Object.assign({}, cfg.weights || {});
  const set = _mdlSet(w);
  const k = cfg.softmax_k, mix = cfg.market_mix_pct, thr = cfg.value_threshold_pct;
  const dial = (label, color, id, min, max, step, val) =>
    '<label style="display:flex;align-items:center;gap:8px;font-size:12px;margin-bottom:7px;">' +
    '<i style="width:9px;height:9px;border-radius:50%;background:' + color + ';flex-shrink:0;"></i>' +
    '<span style="flex:0 0 140px;color:var(--txt);">' + label + '</span>' +
    '<input type="range" class="mdl-dial" data-w="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" style="flex:1;">' +
    '<output style="width:28px;text-align:right;color:var(--mut);font-size:11px;">' + val + '</output>' +
    '</label>';
  el.innerHTML =
    '<details id="mdl-adjust-det">' +
    '<summary style="cursor:pointer;display:flex;justify-content:space-between;align-items:baseline;background:var(--sur);border:1px solid var(--bdr);border-radius:10px;padding:10px 14px;">' +
    '<span style="font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);">Adjust weighting</span>' +
    '<span id="mdl-wsum" style="font-size:11px;color:var(--pur);">' + _mdlAdjustSummary(w, k) + '</span>' +
    '</summary>' +
    '<div style="background:var(--sur);border:1px solid var(--bdr);border-top:none;border-radius:0 0 10px 10px;padding:12px 14px;">' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">' +
    Object.keys(set.P).map(name => '<button data-preset="' + _mdlEsc(name) + '" class="btn bout" style="padding:5px 10px;font-size:11px;">' + _mdlEsc(name) + '</button>').join('') +
    '</div>' +
    set.F.map(f => dial(f[1], f[2], f[0], 0, 60, 5, w[f[0]] != null ? w[f[0]] : 0)).join('') +
    '<div style="height:1px;background:var(--bdr);margin:10px 0;"></div>' +
    dial('Confidence', 'var(--mut)', 'k', 2, 16, 1, k != null ? k : 6) +
    dial('Puzzler vs market', 'var(--mut)', 'mix', 0, 100, 10, mix != null ? mix : 30) +
    dial('Value flag at', 'var(--mut)', 'thr', 0, 80, 5, thr != null ? thr : 10) +
    '<div id="mdl-adjust-status" style="font-size:11px;color:var(--mut);margin-top:4px;"></div>' +
    '</div></details>';

  const container = el.querySelector('div[style*="border-top:none"]');

  const readState = () => {
    const weights = {};
    set.F.forEach(f => { weights[f[0]] = +el.querySelector('[data-w="' + f[0] + '"]').value; });
    return {
      weights: weights,
      softmax_k: +el.querySelector('[data-w="k"]').value,
      market_mix_pct: +el.querySelector('[data-w="mix"]').value,
      value_threshold_pct: +el.querySelector('[data-w="thr"]').value,
    };
  };

  const applyState = (w2, k2) => {
    set.F.forEach(f => {
      const inp = el.querySelector('[data-w="' + f[0] + '"]');
      inp.value = w2[f[0]] != null ? w2[f[0]] : 0;
      inp.nextElementSibling.textContent = inp.value;
    });
    const kInp = el.querySelector('[data-w="k"]');
    kInp.value = k2;
    kInp.nextElementSibling.textContent = kInp.value;
    document.getElementById('mdl-wsum').textContent = _mdlAdjustSummary(w2, k2);
  };

  el.addEventListener('input', e => {
    const inp = e.target.closest('.mdl-dial');
    if (!inp) return;
    inp.nextElementSibling.textContent = inp.value;
    const s = readState();
    document.getElementById('mdl-wsum').textContent = _mdlAdjustSummary(s.weights, s.softmax_k);
  });

  el.addEventListener('change', async e => {
    if (!e.target.closest('.mdl-dial')) return;
    await _mdlSaveAdjust(readState());
  });

  el.addEventListener('click', async e => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    const p = set.P[btn.dataset.preset];
    applyState(p, p.k);
    const weights = {};
    set.F.forEach(f => { weights[f[0]] = p[f[0]]; });
    await _mdlSaveAdjust({ weights: weights, softmax_k: p.k, market_mix_pct: +el.querySelector('[data-w="mix"]').value, value_threshold_pct: +el.querySelector('[data-w="thr"]').value });
  });
}

async function _mdlSaveAdjust(state) {
  const statusEl = document.getElementById('mdl-adjust-status');
  if (statusEl) { statusEl.style.color = 'var(--mut)'; statusEl.textContent = 'Saving…'; }
  try {
    await _mdlCallMethod(state);
    if (statusEl) { statusEl.style.color = 'var(--mut)'; statusEl.textContent = 'Saved'; setTimeout(() => { if (statusEl) statusEl.textContent = ''; }, 1500); }
  } catch (e) {
    if (statusEl) { statusEl.style.color = 'var(--red)'; statusEl.textContent = e.message; }
  }
}

function _mdlRenderMethod(modelVersion, notes) {
  const el = document.getElementById('mdl-method');
  if (!el) return;
  el.innerHTML =
    '<div style="background:var(--sur);border:1px solid var(--bdr);border-radius:10px;padding:12px 14px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-bottom:6px;">' +
    '<div style="font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);">How it works (' + _mdlEsc(modelVersion) + ')</div>' +
    '<button onclick="_mdlMethodEdit()" style="background:none;border:none;color:var(--pur);font-size:11px;font-weight:700;cursor:pointer;text-decoration:underline;padding:0;">Edit</button>' +
    '</div>' +
    '<div id="mdl-method-text" style="font-size:13px;line-height:1.55;color:var(--txt);white-space:pre-wrap;">' + (notes ? _mdlEsc(notes) : '<span style="color:var(--mut);">No description yet — tap Edit to add one.</span>') + '</div>' +
    '</div>';
  el.dataset.notes = notes || '';
  el.dataset.modelVersion = modelVersion || '';
}

function _mdlMethodEdit() {
  const el = document.getElementById('mdl-method');
  if (!el) return;
  const notes = el.dataset.notes || '';
  const modelVersion = el.dataset.modelVersion || '';
  el.innerHTML =
    '<div style="background:var(--sur);border:1px solid var(--bdr);border-radius:10px;padding:12px 14px;">' +
    '<div style="font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);margin-bottom:6px;">How it works (' + _mdlEsc(modelVersion) + ')</div>' +
    '<textarea id="mdl-method-input" rows="5" style="width:100%;box-sizing:border-box;background:var(--sur2);border:1px solid var(--bdr);border-radius:8px;color:var(--txt);font-family:var(--font);font-size:13px;line-height:1.5;padding:8px 10px;resize:vertical;">' + _mdlEsc(notes) + '</textarea>' +
    '<div style="display:flex;gap:8px;margin-top:8px;">' +
    '<button onclick="_mdlMethodSave()" class="btn bgld" style="padding:6px 14px;font-size:12px;">Save</button>' +
    '<button onclick="_mdlMethodCancel()" class="btn bout" style="padding:6px 14px;font-size:12px;">Cancel</button>' +
    '</div><div id="mdl-method-status" style="font-size:11px;margin-top:6px;"></div>' +
    '</div>';
  const ta = document.getElementById('mdl-method-input');
  if (ta) ta.focus();
}

function _mdlMethodCancel() {
  const el = document.getElementById('mdl-method');
  if (!el) return;
  _mdlRenderMethod(el.dataset.modelVersion || '', el.dataset.notes || '');
}

async function _mdlMethodSave() {
  const ta = document.getElementById('mdl-method-input');
  const statusEl = document.getElementById('mdl-method-status');
  if (!ta) return;
  const notes = ta.value;
  if (statusEl) { statusEl.style.color = 'var(--mut)'; statusEl.textContent = 'Saving…'; }
  try {
    const data = await _mdlCallMethod({ notes: notes });
    _mdlRenderMethod(data.model_version, data.notes);
  } catch (e) {
    if (statusEl) { statusEl.style.color = 'var(--red)'; statusEl.textContent = e.message; }
  }
}

function _mdlBuildFilters(facets) {
  const el = document.getElementById('mdl-filters');
  if (!el) return;
  const courses = (facets && facets.courses) || [];
  const versions = (facets && facets.model_versions) || [];
  const sel = (id, opts) => '<select id="' + id + '" onchange="_mdlFilterChanged()" style="padding:8px 10px;border-radius:8px;background:var(--sur2);border:1px solid var(--bdr);color:var(--txt);font-size:12px;">' + opts + '</select>';
  el.innerHTML =
    sel('mdl-f-course', '<option value="">All courses</option>' + courses.map(c => '<option value="' + _mdlEsc(c) + '">' + _mdlEsc(c) + '</option>').join('')) +
    sel('mdl-f-code', '<option value="">Flat + Jumps</option><option value="flat">Flat</option><option value="jumps">Jumps</option><option value="hurdle">Hurdle</option><option value="chase">Chase</option>') +
    sel('mdl-f-handicap', '<option value="">Handicap + Non-hcap</option><option value="true">Handicap</option><option value="false">Non-handicap</option>') +
    sel('mdl-f-version', '<option value="">All versions</option>' + versions.map(v => '<option value="' + _mdlEsc(v) + '">' + _mdlEsc(v) + '</option>').join(''));
}

function _mdlFilterChanged() {
  _mdlFilters = {
    course: (document.getElementById('mdl-f-course') || {}).value || '',
    code: (document.getElementById('mdl-f-code') || {}).value || '',
    handicap: (document.getElementById('mdl-f-handicap') || {}).value || '',
    model_version: (document.getElementById('mdl-f-version') || {}).value || '',
  };
  renderModelStats();
}

function _mdlSparkline(series) {
  if (!series || series.length < 2) return '';
  const vals = series.map(p => p.bank_after);
  const lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
  const W = 400, H = 60, pad = 4;
  const range = (hi - lo) || 1;
  const pts = vals.map((v, i) => {
    const x = vals.length === 1 ? 0 : (i / (vals.length - 1)) * W;
    const y = H - pad - ((v - lo) / range) * (H - pad * 2);
    return x.toFixed(1) + ',' + y.toFixed(1);
  }).join(' ');
  const up = vals[vals.length - 1] >= vals[0];
  const col = up ? 'var(--grn)' : 'var(--red)';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" preserveAspectRatio="none">' +
    '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

function _mdlRenderBody(data) {
  const bodyEl = document.getElementById('mdl-body');
  if (!bodyEl) return;
  const s = data.stats || {};
  const tile = (label, value, sub, color) =>
    '<div style="background:var(--sur);border:1px solid var(--bdr);border-radius:10px;padding:10px 12px;">' +
    '<div style="font-family:var(--font-display);font-size:19px;color:' + (color || 'var(--txt)') + ';">' + value + '</div>' +
    '<div style="font-size:10.5px;color:var(--mut);margin-top:2px;line-height:1.3;">' + label + (sub ? '<br>' + sub : '') + '</div></div>';
  const plColor = n => n == null ? null : (n >= 0 ? 'var(--grn)' : 'var(--red)');

  const bankBlock =
    '<div style="background:var(--sur);border:1px solid var(--bdr);border-radius:12px;padding:14px;margin-bottom:12px;">' +
    '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;">' +
    '<div style="font-family:var(--font-display);font-size:24px;color:var(--txt);">' + _mdlMoney(data.bank_now) + '</div>' +
    '<div style="font-size:11px;color:var(--mut);">free ' + _mdlMoney(data.bank_free) + ' · start ' + _mdlMoney(data.bank_start) + '</div>' +
    '</div>' + _mdlSparkline(data.bank_series) +
    '<div style="font-size:10.5px;color:var(--mut);margin-top:4px;">' + s.bets_settled + ' settled, ' + s.bets_pending + ' pending (' + s.bets_total + ' total)</div>' +
    '</div>';

  const tiles =
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;">' +
    tile('Strike rate', _mdlPct(s.strike_rate_pct), s.wins + ' / ' + s.bets_settled + ' settled') +
    tile('P&amp;L (actual stakes)', _mdlPL(s.pnl_settled), 'staked ' + _mdlMoney(s.staked_settled) + ' · ROI ' + _mdlPct(s.roi_pct), plColor(s.pnl_settled)) +
    tile('Level-stakes P&amp;L, price taken', _mdlPL(s.level_stakes_pl_price_taken), '£1 per bet', plColor(s.level_stakes_pl_price_taken)) +
    tile('Level-stakes P&amp;L, at SP', s.sp_coverage ? _mdlPL(s.level_stakes_pl_sp) : '—', s.sp_coverage ? s.sp_coverage + ' with SP' : 'no SP recorded yet', s.sp_coverage ? plColor(s.level_stakes_pl_sp) : null) +
    '<div style="grid-column:1/-1;background:var(--sur);border:1px solid var(--bdr);border-radius:10px;padding:10px 12px;">' +
    '<div style="font-family:var(--font-display);font-size:17px;color:var(--pur);">' + _mdlPct(s.model_pct_to_winners) + ' <span style="color:var(--mut);font-size:12px;">Puzzler</span> &nbsp;vs&nbsp; ' + _mdlPct(s.market_pct_to_winners) + ' <span style="color:var(--mut);font-size:12px;">market</span></div>' +
    '<div style="font-size:10.5px;color:var(--mut);margin-top:2px;">Chance given to winners · log loss Puzzler ' + (s.model_log_loss == null ? '—' : s.model_log_loss) + ' vs market ' + (s.market_log_loss == null ? '—' : s.market_log_loss) + ' (lower is better)</div>' +
    '</div></div>';

  const cal = data.calibration || [];
  const calTable = !cal.length ? '<div style="font-size:12px;color:var(--mut);">No settled runners yet for this filter.</div>' :
    '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:11px;">' +
    '<tr><th style="text-align:left;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Puzzler %</th><th style="text-align:right;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Runners</th><th style="text-align:right;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Puzzler</th><th style="text-align:right;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Market</th><th style="text-align:right;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Actual</th></tr>' +
    cal.map(r => '<tr><td style="padding:5px 6px;border-bottom:1px solid var(--bdr);">' + _mdlEsc(r.model_range) + '</td><td style="text-align:right;padding:5px 6px;border-bottom:1px solid var(--bdr);">' + r.runners + '</td><td style="text-align:right;padding:5px 6px;border-bottom:1px solid var(--bdr);">' + r.model_pct + '%</td><td style="text-align:right;padding:5px 6px;border-bottom:1px solid var(--bdr);">' + r.market_pct + '%</td><td style="text-align:right;padding:5px 6px;border-bottom:1px solid var(--bdr);">' + r.actual_win_pct + '%</td></tr>').join('') +
    '</table></div>';

  bodyEl.innerHTML = bankBlock + tiles +
    '<div class="card-sec-divider">Calibration</div>' + calTable +
    '<div style="font-size:10px;color:var(--mut);margin-top:8px;">Small sample — treat every number here as provisional until more days are logged.</div>';
}

// ─── Ones to note — value runners the model isn't backing ──────────────────
// Read-only: never places a bet, never touches the virtual bank. Refetches
// when a live price is saved anywhere in the app, and when this tab regains
// focus, since both can change what's "live" here.
// Shared with racecards.js's _rcFrac — the curated table now lives once in utils.js.
function _mdlFrac(dec) { return _rcFrac(dec); }
function _mdlFinishLabel(pos) {
  if (pos == null) return '';
  if (pos === 1) return 'Won';
  if (pos === 2) return '2nd';
  if (pos === 3) return '3rd';
  return 'Unplaced';
}

async function _mdlLoadOnesToNote() {
  const el = document.getElementById('mdl-otn');
  if (!el) return;
  el.innerHTML = '<div class="card-sec-divider">Ones to note</div><div style="font-size:12px;color:var(--mut);">Loading…</div>';
  try {
    const token = _rpToken();
    const hdrs = { 'apikey': SUPA_ANON, 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };
    const resp = await fetch(SUPA_URL + '/functions/v1/shortlister-ones-to-note', { method: 'POST', headers: hdrs, body: JSON.stringify({ race_date: td() }) });
    const data = await resp.json().catch(() => []);
    if (!resp.ok) throw new Error((data && data.error) || ('Server error ' + resp.status));
    _mdlRenderOnesToNote(Array.isArray(data) ? data : []);
  } catch (e) {
    el.innerHTML = '<div class="card-sec-divider">Ones to note</div><div style="font-size:12px;color:var(--red);">' + _mdlEsc(e.message) + '</div>';
  }
}

function _mdlRenderOnesToNote(list) {
  const el = document.getElementById('mdl-otn');
  if (!el) return;
  const header = '<div class="card-sec-divider">Ones to note</div>' +
    '<div style="font-size:11px;color:var(--mut);margin:-4px 0 10px;">Value the Puzzler isn\'t backing — not counted in the virtual bank</div>';
  if (!list.length) {
    el.innerHTML = header + '<div style="font-size:12px;color:var(--mut);">No other value runners today</div>';
    return;
  }
  const cards = list.map(r => {
    const finish = _mdlFinishLabel(r.finish_pos);
    const finishChip = finish ? '<span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:5px;margin-left:6px;' +
      (r.finish_pos === 1 ? 'background:rgba(22,163,74,.15);color:var(--grn);' : 'background:rgba(220,38,38,.12);color:var(--red);') +
      '">' + finish + '</span>' : '';
    return '<div style="background:var(--sur);border:1px solid var(--bdr);border-radius:10px;padding:10px 12px;margin-bottom:8px;">' +
      '<div style="display:flex;align-items:baseline;flex-wrap:wrap;gap:4px;font-size:13px;color:var(--txt);">' +
      '<b>' + _mdlEsc(clock24(r.off_time, r.venue)) + '</b>&nbsp;' + _mdlEsc(r.venue) +
      '&nbsp;·&nbsp;<b>' + _mdlEsc(r.horse) + '</b>&nbsp;(' + r.cloth + ')' +
      '&nbsp;·&nbsp;' + _mdlEsc(r.price) +
      (r.is_live_price ? '&nbsp;<span style="font-size:9px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--pur);background:rgba(124,58,237,.12);border:1px solid rgba(124,58,237,.3);border-radius:4px;padding:1px 5px;">live</span>' : '') +
      finishChip +
      '</div>' +
      '<div style="font-size:12px;color:var(--mut);margin-top:3px;">' +
      '<span style="color:var(--grn);font-weight:700;">+' + Math.round((r.ev || 0) * 100) + '% value</span>' +
      ' · fair price ' + _mdlFrac(r.fair_price_dec) +
      '</div>' +
      (r.note ? '<div style="font-size:12.5px;color:var(--txt);margin-top:5px;line-height:1.45;">' + _mdlEsc(pzNote(r.note)) + '</div>' : '') +
      '</div>';
  }).join('');
  el.innerHTML = header + cards;
}

// Cross-module refetch triggers: a live price can be saved from the Races
// card (js/racecards.js), in a different part of the app from this tab.
window.addEventListener('shortlister:live-price-saved', () => {
  if (_mdlOtnLoaded && document.getElementById('set-panel-model') && document.getElementById('set-panel-model').classList.contains('on')) {
    _mdlLoadOnesToNote();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && _mdlOtnLoaded && document.getElementById('set-panel-model') && document.getElementById('set-panel-model').classList.contains('on')) {
    _mdlLoadOnesToNote();
  }
});
