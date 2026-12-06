// ─── MODEL ─── Race Day Bet Shortlister's virtual bets — stats tab (Dan-only)
// Reads shortlister.model_bets via the shortlister-stats Edge Function, which
// checks the caller's user id server-side. This tab only renders for the
// accounts in MODEL_OWNER_IDS (config.js) — this app has other users, and the
// shortlister schema is private.

let _mdlFiltersBuilt = false;
let _mdlFilters = { course: '', code: '', handicap: '', model_version: '' };
let _mdlMethodLoaded = false;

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
  if (!el) return;
  el.innerHTML = '<div style="font-size:12px;color:var(--mut);">Loading method…</div>';
  try {
    const data = await _mdlCallMethod({});
    _mdlRenderMethod(data.model_version, data.notes || '');
  } catch (e) {
    el.innerHTML = '<div style="font-size:12px;color:var(--red);">' + _mdlEsc(e.message) + '</div>';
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
    sel('mdl-f-version', '<option value="">All model versions</option>' + versions.map(v => '<option value="' + _mdlEsc(v) + '">' + _mdlEsc(v) + '</option>').join(''));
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
    '<div style="font-family:var(--font-display);font-size:17px;color:var(--pur);">' + _mdlPct(s.model_pct_to_winners) + ' <span style="color:var(--mut);font-size:12px;">model</span> &nbsp;vs&nbsp; ' + _mdlPct(s.market_pct_to_winners) + ' <span style="color:var(--mut);font-size:12px;">market</span></div>' +
    '<div style="font-size:10.5px;color:var(--mut);margin-top:2px;">Chance given to winners · log loss model ' + (s.model_log_loss == null ? '—' : s.model_log_loss) + ' vs market ' + (s.market_log_loss == null ? '—' : s.market_log_loss) + ' (lower is better)</div>' +
    '</div></div>';

  const cal = data.calibration || [];
  const calTable = !cal.length ? '<div style="font-size:12px;color:var(--mut);">No settled runners yet for this filter.</div>' :
    '<div style="overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:11px;">' +
    '<tr><th style="text-align:left;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Model %</th><th style="text-align:right;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Runners</th><th style="text-align:right;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Model</th><th style="text-align:right;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Market</th><th style="text-align:right;color:var(--mut);padding:4px 6px;border-bottom:1px solid var(--bdr);">Actual</th></tr>' +
    cal.map(r => '<tr><td style="padding:5px 6px;border-bottom:1px solid var(--bdr);">' + _mdlEsc(r.model_range) + '</td><td style="text-align:right;padding:5px 6px;border-bottom:1px solid var(--bdr);">' + r.runners + '</td><td style="text-align:right;padding:5px 6px;border-bottom:1px solid var(--bdr);">' + r.model_pct + '%</td><td style="text-align:right;padding:5px 6px;border-bottom:1px solid var(--bdr);">' + r.market_pct + '%</td><td style="text-align:right;padding:5px 6px;border-bottom:1px solid var(--bdr);">' + r.actual_win_pct + '%</td></tr>').join('') +
    '</table></div>';

  bodyEl.innerHTML = bankBlock + tiles +
    '<div class="card-sec-divider">Calibration</div>' + calTable +
    '<div style="font-size:10px;color:var(--mut);margin-top:8px;">Small sample — treat every number here as provisional until more days are logged.</div>';
}
