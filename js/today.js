// ─── TODAY ─── today card, tracks, chips, next race, study reminder

// ─── TRACKS ───
function getTracks(){const l=(D.dailyLog||[]).find(d=>d.date===td());return(l&&Array.isArray(l.tracks))?l.tracks:[];}
function setTracks(t){D.dailyLog=D.dailyLog||[];let l=D.dailyLog.find(d=>d.date===td());if(!l){l={date:td(),checkedIn:false,mood:'neutral',notes:'',tracks:[],createdAt:Date.now()};D.dailyLog.push(l);}l.tracks=t;save();}
function addTrack(){const el=document.getElementById('ttrack');const v=el.value.trim();if(!v)return;const t=getTracks();if(!t.includes(v)){t.push(v);setTracks(t);}el.value='';renderChips();rfrTL();}
function rmTrack(n){setTracks(getTracks().filter(x=>x!==n));renderChips();rfrTL();}

// ─── TODAY MODE TOGGLE ───
let _todayMode='watching'; // 'watching' | 'reviewing'
function _todayAutoMode(){
  const h=new Date().getHours();
  // After 16:00 and before midnight switch to reviewing; midnight resets to watching
  return (h>=16)?'reviewing':'watching';
}

function _toggleRunningToday(){
  const list=document.getElementById('t-running-today-list');
  const chev=document.getElementById('t-running-chevron');
  if(!list)return;
  const collapsed=list.style.display==='none';
  list.style.display=collapsed?'block':'none';
  if(chev)chev.style.transform=collapsed?'rotate(0deg)':'rotate(-90deg)';
  localStorage.setItem('rp-running-today-collapsed',collapsed?'0':'1');
}

// ─── TODAY SELECT MODE ───
let _todaySelectMode=false;
let _todaySelected=new Set();

const _SVG_SQUARE='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#4A5570" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/></svg>';
const _SVG_CHECK_SQUARE='<svg width="20" height="20" viewBox="0 0 24 24" fill="#F5A623" stroke="#F5A623" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m9 12 2 2 4-4" stroke="#000" stroke-width="2.5"/></svg>';

function setTodaySelectMode(on){
  _todaySelectMode=!!on;
  _todaySelected.clear();
  const btn=document.getElementById('t-select-toggle-btn');
  if(btn){
    const svgLC='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/><path d="m3 6 2 2 4-4"/><path d="m3 12 2 2 4-4"/><path d="m3 18 2 2 4-4"/></svg>';
    btn.innerHTML=svgLC+(_todaySelectMode?'Cancel':'Select');
    btn.style.color=_todaySelectMode?'#F5A623':'var(--mut)';
  }
  _todayUpdateSelectBar();
  const races=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
  checkWatchlistRunners(races);
}

function _todayToggleSelect(id){
  if(_todaySelected.has(id))_todaySelected.delete(id);
  else _todaySelected.add(id);
  const isNow=_todaySelected.has(id);
  // Swap icon without re-render
  const cbBtn=document.getElementById(id);
  if(cbBtn)cbBtn.innerHTML=isNow?_SVG_CHECK_SQUARE:_SVG_SQUARE;
  // Update card border colour
  const card=document.getElementById('tcard_'+id);
  if(card){
    const tierBorder=card.getAttribute('data-tier-border')||'var(--bdr)';
    card.style.borderColor=isNow?'#F5A623':tierBorder;
  }
  _todayUpdateSelectBar();
}

function _todayUpdateSelectBar(){
  const bar=document.getElementById('t-select-bar');
  if(!bar)return;
  const n=_todaySelected.size;
  const isNew=document.body.classList.contains('ui-new');
  if(_todaySelectMode&&n>0){
    bar.style.display='flex';
    const label=document.getElementById('t-select-bar-label');
    if(label)label.textContent=isNew?('Share '+n+' horse'+(n===1?'':'s')):('Share '+n+' selected');
  } else {
    bar.style.display='none';
  }
}

function _todayRestoreCheckboxes(){
  _todaySelected.forEach(function(id){
    const cbBtn=document.getElementById(id);
    if(cbBtn)cbBtn.innerHTML=_SVG_CHECK_SQUARE;
    const card=document.getElementById('tcard_'+id);
    if(card)card.style.borderColor='#F5A623';
  });
}

function _todayShareSelected(){
  const alerts=window._wlAlerts||[];
  if(document.body.classList.contains('ui-new')){
    const picked=[];
    _todaySelected.forEach(function(selId){
      const a=alerts.find(function(al){
        return('tsel_'+(al.horse+(al.time||'')).replace(/[^a-zA-Z0-9]/g,'_'))===selId;
      });
      if(a)picked.push(a);
    });
    _shareAlertsCore(picked,'My Tracker Picks');
    setTodaySelectMode(false);
    return;
  }
  const lines=[];
  _todaySelected.forEach(function(selId){
    const a=alerts.find(function(al){
      return('tsel_'+(al.horse+(al.time||'')).replace(/[^a-zA-Z0-9]/g,'_'))===selId;
    });
    if(!a)return;
    const tier=_computeAlertTier(a);
    const tc=_TIER_CFG[tier]||_TIER_CFG['watching'];
    const meta=[a.time,a.course,a.raceDist].filter(Boolean).join(' · ');
    const condParts=[];
    const w=a.wlEntry||{};
    const gPrefs=Array.isArray(w.goingPrefs)?w.goingPrefs:[];
    if(a.raceGoing){
      const ok=gPrefs.length&&gPrefs.some(function(g){return(g||'').toLowerCase().trim()===(a.raceGoing||'').toLowerCase().trim();});
      condParts.push((ok?'✓':'~')+' Going: '+a.raceGoing);
    }
    if(a.raceDist){
      const dPref=(w.distancePref||'').trim();
      const dWins=Array.isArray(w.distanceWins)?w.distanceWins:[];
      function _dm(x,y){return(x||'').toLowerCase().replace(/\s/g,'')===(y||'').toLowerCase().replace(/\s/g,'');}
      const ok=(_dm(dPref,a.raceDist))||dWins.some(function(d){return _dm(d,a.raceDist);});
      condParts.push((ok?'✓':'~')+' Distance: '+a.raceDist);
    }
    if(a.mr&&a.or){
      const _edgeStr=a.edge>0?'+'+a.edge:a.edge===0?'on mark':a.edge;
      condParts.push((a.edge>0?'✓':'~')+' Mark: MR '+a.mr+' vs OR '+a.or+' ('+_edgeStr+')');
    }
    lines.push(
      a.horse.toUpperCase()
      +'\n   '+meta
      +'\n   '+tc.label
      +(condParts.length?'\n   '+condParts.join('\n   '):'')
    );
  });
  if(!lines.length)return;
  const text='🏇 Racing Puzzle — Today\'s Selections\n\n'+lines.join('\n\n');
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){
      _todayShowToast('Copied to clipboard');
    }).catch(function(){
      prompt('Copy this text:',text);
    });
  } else {
    prompt('Copy this text:',text);
  }
}

function _todayShowToast(msg){
  let t=document.getElementById('t-share-toast');
  if(!t){
    t=document.createElement('div');
    t.id='t-share-toast';
    t.style.cssText='position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:#F5A623;color:#000;font-size:13px;font-weight:700;padding:10px 20px;border-radius:20px;z-index:3000;transition:opacity .3s;pointer-events:none;';
    document.body.appendChild(t);
  }
  t.textContent=msg;
  t.style.opacity='1';
  clearTimeout(t._to);
  t._to=setTimeout(function(){t.style.opacity='0';},2000);
}

// Derive a bet-readiness tier from a running-today alert object.
// IDs match BR_STAGES in watchlist.js: 'ready' | 'on-radar' | 'interesting' | 'watching' | 'cold'
function _computeAlertTier(a){
  const w=a.wlEntry||{};
  // Manual override from Bet Readiness buttons in the review form wins over computed value
  const manual=w.betReadiness||'';
  if(manual&&manual!=='watching')return manual;
  const gPrefs=Array.isArray(w.goingPrefs)?w.goingPrefs:[];
  const gPoor=w._goingPoor||{};
  const dWins=Array.isArray(w.distanceWins)?w.distanceWins:[];
  const dPref=(w.distancePref||'').trim();
  const rg=(a.raceGoing||'').trim();
  const rd=(a.raceDist||'').trim();
  function _ng(g){return(g||'').toLowerCase().replace(/\s+/g,' ').trim();}
  function _dm(x,y){return(x||'').toLowerCase().replace(/\s/g,'')===(y||'').toLowerCase().replace(/\s/g,'');}
  const poorKey=rg?Object.keys(gPoor).find(function(k){return _ng(k)===_ng(rg);})||'':'';
  const poorCount=rg?(gPoor[rg]||gPoor[poorKey]||0):0;
  if(poorCount>=2||(a.mr&&a.or&&a.edge<=-8))return'cold';
  const pts=[
    rg&&gPrefs.length?gPrefs.some(function(g){return _ng(g)===_ng(rg);}):null,
    rd&&(dPref||dWins.length)?(dPref&&_dm(dPref,rd))||dWins.some(function(d){return _dm(d,rd);}):null,
    (a.mr&&a.or)?a.edge>0:null,
  ].filter(function(v){return v!==null;});
  const ok=pts.filter(Boolean).length;
  const total=pts.length;
  if(!total)return'watching';
  if(ok>=total&&total>=2&&a.edge>0)return'ready';
  if(ok===total)return'on-radar';
  if(ok>=1)return'interesting';
  return'watching';
}
const _TIER_CFG_DARK={
  'watching':    {label:'WATCHING',      text:'#8B93A7', border:'#3A4258',             bg:'rgba(27,34,51,0.5)'},
  'interesting': {label:'INTERESTING',   text:'#5B8DEF', border:'#3A5A9E',             bg:'rgba(24,34,54,0.8)'},
  'on-radar':    {label:'ON RADAR',      text:'#F5A623', border:'rgba(245,166,35,0.6)',bg:'rgba(42,36,24,0.8)'},
  'ready':       {label:'READY TO BACK', text:'#2FBF8F', border:'rgba(47,191,143,0.6)',bg:'rgba(18,42,36,0.8)'},
  'cold':        {label:'COLD',          text:'#8B7FE0', border:'#4A4270',             bg:'rgba(30,27,48,0.8)'},
};
const _TIER_CFG_LIGHT={
  'watching':    {label:'WATCHING',      text:'#4B5563', border:'rgba(107,114,128,0.35)',bg:'rgba(107,114,128,0.06)'},
  'interesting': {label:'INTERESTING',   text:'#1d4ed8', border:'rgba(37,99,235,0.4)',  bg:'rgba(37,99,235,0.06)'},
  'on-radar':    {label:'ON RADAR',      text:'#b45309', border:'rgba(217,119,6,0.5)',  bg:'rgba(217,119,6,0.07)'},
  'ready':       {label:'READY TO BACK', text:'#15803d', border:'rgba(22,163,74,0.45)', bg:'rgba(22,163,74,0.07)'},
  'cold':        {label:'COLD',          text:'#6d28d9', border:'rgba(124,58,237,0.4)', bg:'rgba(124,58,237,0.06)'},
};
function _getTierCfg(){return document.body.classList.contains('dark')?_TIER_CFG_DARK:_TIER_CFG_LIGHT;}
const _TIER_CFG=new Proxy({},{get:function(_,k){return _getTierCfg()[k];}});
let _todayModeManual=false; // true once user explicitly clicks a tab
let _todayModeDay=''; // tracks which day the auto-mode last applied
function _applyAutoMode(){
  const today=td();
  if(_todayModeManual&&_todayModeDay===today)return; // user chose manually today — respect it
  const auto=_todayAutoMode();
  if(_todayModeDay!==today||_todayMode!==auto){
    _todayMode=auto;
    _todayModeDay=today;
    _todayModeManual=false;
  }
}
function setTodayMode(m,_auto){
  if(!_auto)_todayModeManual=true;
  _todayMode=m;
  _todaySelectMode=false;_todaySelected.clear();_todayUpdateSelectBar();
  const btn=document.getElementById('t-select-toggle-btn');
  if(btn){btn.innerHTML='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/><path d="m3 6 2 2 4-4"/><path d="m3 12 2 2 4-4"/><path d="m3 18 2 2 4-4"/></svg>Select';btn.style.color='var(--mut)';}
  const wBtn=document.getElementById('t-mode-watching');
  const rBtn=document.getElementById('t-mode-reviewing');
  if(wBtn){wBtn.style.background=m==='watching'?'#F5A623':'transparent';wBtn.style.color=m==='watching'?'#000':'var(--mut)';}
  if(rBtn){rBtn.style.background=m==='reviewing'?'#F5A623':'transparent';rBtn.style.color=m==='reviewing'?'#000':'var(--mut)';}
  const races=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
  checkWatchlistRunners(races);
}

// ─── TODAY DEMO ───
function runTodayDemo(){
  const btn = document.getElementById('t-demo-btn');
  if(btn && btn.textContent.trim() === 'Demo ›'){
    btn.textContent = 'Clear ✕';
    btn.style.color = 'var(--red)';
    btn.style.borderColor = 'rgba(196,58,58,.3)';
    _showTodayDemo();
  } else {
    if(btn){ btn.textContent = 'Demo ›'; btn.style.color = 'rgba(232,228,220,.4)'; btn.style.borderColor = 'rgba(232,228,220,.15)'; }
    renderToday(); // restore real state
  }
}

function _showTodayDemo(){
  // ── P&L tiles ──
  const pe = document.getElementById('tpnl');
  if(pe){ pe.textContent = '+£68.00'; pe.style.color = '#3b82f6'; }
  const vpe = document.getElementById('t-virt-pnl');
  if(vpe){ vpe.textContent = '+£34.50'; vpe.style.color = '#ea580c'; }
  const rbs = document.getElementById('t-real-bank-sub');
  if(rbs) rbs.textContent = '£368.00';
  const vbs = document.getElementById('t-virt-bank-sub');
  if(vbs) vbs.textContent = '£534.50';

  // ── Bet strip ──
  const bl = document.getElementById('tbetlimit');
  if(bl) bl.innerHTML =
    '<div style="display:flex;align-items:center;gap:5px;padding:5px 2px;">'
    +'<span style="font-family:var(--font);font-size:8px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);">Last 5</span>'
    +'<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#3b82f6;"></span>'
    +'<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#3b82f6;"></span>'
    +'<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#ea580c;"></span>'
    +'<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.08);"></span>'
    +'<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:rgba(255,255,255,.08);"></span>'
    +'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#3b82f6;margin-left:6px;"></span>'
    +'<span style="font-size:9px;color:var(--mut);">Real</span>'
    +'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#ea580c;margin-left:4px;"></span>'
    +'<span style="font-size:9px;color:var(--mut);">Virtual</span>'
    +'<span style="flex:1;"></span>'
    +'<span style="font-size:11px;color:var(--mut);font-weight:600;">2 real · 1 virtual today</span>'
    +'</div>';

  // ── Check-in ──
  const ci = document.getElementById('tcin');
  if(ci) ci.innerHTML =
    '<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;background:rgba(255,255,255,.03);border:1px solid var(--bdr);border-radius:9px;">'
    +'<span style="font-size:16px;flex-shrink:0;">🙂</span>'
    +'<div style="flex:1;min-width:0;">'
      +'<div style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#4ade80;">Good mindset</div>'
      +'<div style="font-size:12px;color:var(--txt);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Watching the Gosden runners — looks a strong day at Ascot</div>'
    +'</div>'
    +'</div>';

  // ── Running Today — iconic horses / real races ──
  const ta = document.getElementById('t-today-alerts');
  if(ta){
    ta.style.display = 'block';
    ta.innerHTML = '<div class="t-alert-pur">'
      + '<div class="t-wl-hdr"><div class="t-alert-lbl-pur">Running Today</div></div>'
      + [
          // Frankel — 2000 Guineas, Newmarket 2011
          {horse:'Frankel',       course:'Newmarket', time:'14:00', jockey:'T. Queally',   race:"2000 Guineas (Group 1)",        edge:8, mr:140, or:132},
          // Enable — King George VI & QE Stakes, Ascot 2017
          {horse:'Enable',        course:'Ascot',     time:'15:45', jockey:'F. Dettori',   race:'King George VI & QE Stakes (G1)',edge:5, mr:128, or:123},
          // Kauto Star — Cheltenham Gold Cup 2009
          {horse:'Kauto Star',    course:'Cheltenham',time:'15:20', jockey:'R. Walsh',      race:'Cheltenham Gold Cup (Grade 1)', edge:0, mr:0,   or:0},
        ].map(function(a){
          const edgeBadge=a.edge>0
            ?'<span class="t-edge-badge" style="margin-left:7px;">MR '+a.mr+' · OR '+a.or+' · +'+a.edge+'</span>'
            :'';
          return '<div class="t-alert-row-pur">'
            +'<div class="t-row-sb-gap">'
              +'<div class="t-flex-info">'
                +'<div style="display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin-bottom:3px;">'
                  +'<span class="t-horse-name">'+a.horse+'</span>'+edgeBadge
                +'</div>'
                +'<div class="t-muted" style="font-size:11px;">'+a.time+' · '+a.course+' · '+a.race+' · J: '+fmtJockey(a.jockey)+'</div>'
              +'</div>'
              +'<div class="t-flex-col-end">'
                +'<button class="t-review-btn">Review</button>'
                +'<button style="background:none;border:none;padding:2px 0;cursor:pointer;font-size:10px;color:var(--mut);text-align:right;letter-spacing:.02em;">Profile →</button>'
              +'</div>'
            +'</div>'
          +'</div>';
        }).join('')
      +'</div>';
  }

  // ── Next race ──
  const nr = document.getElementById('t-next-race');
  const nrc = document.getElementById('t-next-race-content');
  if(nr && nrc){
    nr.style.display = 'block';
    nrc.innerHTML =
      '<div class="t-next-card" style="border-left:3px solid #f87171;">'
        +'<div style="flex:1;min-width:0;">'
          +'<div class="t-next-title">14:00 · Newmarket</div>'
          +'<div class="mm" style="margin-top:2px;">2000 Guineas (Group 1)</div>'
          +'<div class="mm" style="margin-top:2px;display:flex;gap:6px;flex-wrap:wrap;">'
            +'<span>14 runners</span><span>· 1m</span><span>· Good to Firm</span>'
          +'</div>'
        +'</div>'
        +'<div style="text-align:right;flex-shrink:0;">'
          +'<div style="font-family:var(--font-display);font-size:20px;font-weight:400;line-height:1.1;color:#f87171;">8m</div>'
          +'<div style="font-size:10px;opacity:.6;letter-spacing:.05em;text-transform:uppercase;">away</div>'
          +'<div class="t-next-cta">Racecards →</div>'
        +'</div>'
      +'</div>';
  }

  // ── Today's bets — real historical results ──
  const le = document.getElementById('tbets');
  if(le){
    le.innerHTML = [
      // Frankel 2000 Guineas 2011 — SP 1/2, Tom Queally
      {horse:"Frankel",       track:'Newmarket', time:'14:00', odds:'1/2',  stake:20, result:'win',     returns:30,   type:'real',  race:'2000 Guineas'},
      // Sea The Stars Epsom Derby 2009 — SP 11/4, Mick Kinane
      {horse:'Sea The Stars', track:'Epsom',     time:'15:00', odds:'11/4', stake:10, result:'win',     returns:37.5, type:'real',  race:'Epsom Derby'},
      // Enable King George 2017 — SP 8/13, Frankie Dettori
      {horse:'Enable',        track:'Ascot',     time:'15:45', odds:'8/13', stake:15, result:'pending', returns:0,    type:'virt',  race:'King George'},
    ].map(function(b){
      const isV=b.type==='virt';
      const p=b.result==='win'?b.returns-b.stake:b.result==='loss'?-b.stake:null;
      const bgMap={win:'bw1',loss:'bl1',pending:'bpend'};
      return '<div class="mb '+(b.result)+'" style="border-left-color:'+(isV?'var(--ora)':'')+';cursor:pointer;">'
        +'<div class="mbl">'
          +'<div class="mh">'+b.horse+(isV?' <span class="t-virt-lbl">VIRT</span>':'')+'</div>'
          +'<div class="mm">'+b.track+' · '+b.time+' · '+b.race+' · <span style="font-family:var(--font-ui);">'+b.odds+'</span></div>'
        +'</div>'
        +'<div class="mbr">'
          +'<span class="bdg '+(bgMap[b.result]||'bpend')+'">'+b.result+'</span>'
          +'<div class="mp '+(p===null?'':p>=0?'pos':'neg')+'" style="margin-top:2px;">'+(p===null?'—':fmt(p))+'</div>'
        +'</div>'
      +'</div>';
    }).join('');
  }
}

// Today's cards, shared via window._todayMeetingsCache. Asked for once, however
// many places want them while they're on their way.
// Every race here is today's. The feed can still be on yesterday just after
// midnight, and a phone keeps the app in memory overnight, so yesterday's races
// must never be taken for today's.
function _todayOnly(races){const d=td();return(races||[]).filter(function(r){return!r.date||String(r.date).slice(0,10)===d;});}
function _todayKeep(data){
  const k=data&&data.racecards?'racecards':'races',all=data&&data[k]||[],now=_todayOnly(all);
  if(now.length!==all.length)data=Object.assign({},data,{[k]:now});
  window._todayMeetingsCache=data;
  window._todayMeetingsCacheDate=all.length&&!now.length?'':td(); // still yesterday's: ask again next time
  return data;
}
// A new day since the races were loaded: let go of them. True if it had to
let _racesDay=td();
function _newDay(){
  if(_racesDay===td())return false;
  _racesDay=td();
  window._todayMeetingsCache=null;window._todayMeetingsCacheDate='';window._todayResultsCache=null;
  window._lastCheckedRaces=[];window._wlAlerts=[];
  rcSwResultsData=[];rcSwCurrentRaces=[];
  return true;
}
let _todayCardsLoading=null;
function loadTodayCards(){
  if(window._todayMeetingsCache&&window._todayMeetingsCacheDate===td())return Promise.resolve(window._todayMeetingsCache);
  if(!_todayCardsLoading){
    _todayCardsLoading=callRacingAPI('racecards/free',{}).then(function(data){
      data=_todayKeep(data);
      setTimeout(function(){pkBadge();_settleCalledOff();});
      return data;
    }).finally(function(){_todayCardsLoading=null;});
  }
  return _todayCardsLoading;
}
// Until the cards arrive nobody knows which Today to show, so say it's loading
// rather than show one layout and swap it for another.
// Only once per launch.
let _nuTodayWaitTimer=null;
function _nuTodayWait(on){
  if(on&&_nuTodayWaitTimer)return;
  document.body.classList.toggle('nu-today-wait',on);
  if(on)_nuTodayWaitTimer=setTimeout(function(){_nuTodayWait(false);},6000);
}
async function loadTodayMeetings(){
  const stEl=document.getElementById('t-meetings-status');
  if(stEl)stEl.textContent='Loading…';
  // Credentials are server-side (Cloudflare Worker) — no client check needed
  try{
    const data=await loadTodayCards();
    const races=data.racecards||data.races||[];
    if(typeof wlPatchSilksFromRunners==='function') wlPatchSilksFromRunners(races);
    const courses=[...new Set(races.map(r=>r.course||r.venue||'').filter(Boolean))].sort();
    const current=getTracks();
    const listEl=document.getElementById('t-meetings-list');
    const picker=document.getElementById('t-meetings-picker');
    if(listEl){
      listEl.innerHTML=courses.map(function(c){
        const active=current.includes(c);
        const el=document.createElement('div');el.setAttribute('onclick','toggleMeetingChip("'+c+'")');el.id='tmc-'+c.replace(/[^a-zA-Z0-9]/g,'_');el.style.cssText='cursor:pointer;display:inline-flex;align-items:center;gap:4px;padding:4px 11px;border-radius:20px;font-size:12px;font-weight:600;border:1px solid;transition:all .12s;'+(active?'background:rgba(232,228,220,.1);border-color:rgba(232,228,220,.3);color:var(--gld)':'background:var(--sur2);border-color:var(--bdr);color:var(--mut)');el.textContent=c;return el.outerHTML;
      }).join('');
    }
    if(picker)picker.style.display='block';
    if(stEl)stEl.textContent=courses.length+' meetings';
    rfrTL();
    checkWatchlistRunners(races);
    renderNextRace();
    // Now we know whether there's anything to pick from, stop asking if not
    if(_nuPkShut()){
      renderLeagueReminder();
      if(_lgLoaded&&_lgView==='list'&&!(document.activeElement||{}).value)lgRender();
    }
    initTrackPulse();
  }catch(e){if(stEl)stEl.textContent='';}
}


function toggleMeetingChip(course){
  const t=getTracks();
  if(t.includes(course)){
    setTracks(t.filter(x=>x!==course));
  } else {
    t.push(course);setTracks(t);
  }
  renderChips();
  // Update the picker chip styling
  const el=document.getElementById('tmc-'+course.replace(/\s/g,'-'));
  const active=getTracks().includes(course);
  if(el){
    el.style.background=active?'rgba(232,228,220,.1)':'var(--sur2)';
    el.style.borderColor=active?'rgba(232,228,220,.3)':'var(--bdr)';
    el.style.color=active?'var(--gld)':'var(--mut)';
  }
}


function renderNextRace(){
  const el=document.getElementById('t-next-race');
  const content=document.getElementById('t-next-race-content');
  if(!el||!content)return;

  // Prefer the shared cache; fall back to rcSwCurrentRaces
  const raw=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))
    || (typeof rcSwCurrentRaces!=='undefined'?rcSwCurrentRaces:[]);
  if(!raw||!raw.length){el.style.display='none';return;}

  // Flatten meetings → individual races (same logic as rcSwRenderTime)
  const flat=[];
  raw.forEach(function(meeting){
    const course=meeting.course||meeting.venue||'Unknown';
    if(meeting.runners){
      // Meeting IS the race
      flat.push({race:meeting,course:course});
    } else {
      (meeting.races||[]).forEach(function(r){
        flat.push({race:r,course:course});
      });
    }
  });
  if(!flat.length){el.style.display='none';return;}

  // Use td() for the date string (local date, avoids UTC offset issues in BST)
  const todayStr=td();
  const now=new Date();

  // Build timed list using timeToMins for consistency with racecards
  const allTimed=flat.map(function(item){
    const t=item.race.off||item.race.off_time||item.race.time||'';
    if(!t)return null;
    const mins=timeToMins(t,item.course);
    if(mins===9999)return null;
    const dt=new Date(todayStr+'T00:00:00');dt.setHours(0,mins,0,0);
    if(isNaN(dt.getTime()))return null;
    return{race:item.race,course:item.course,dt,diff:Math.round((dt-now)/60000)};
  }).filter(Boolean).filter(function(r){return typeof _rcIsAbandoned!=='function'||!_rcIsAbandoned(r.race);});

  if(!allTimed.length){el.style.display='none';return;}

  const upcoming=allTimed.filter(function(r){return r.diff>-5;}).sort(function(a,b){return a.diff-b.diff;});
  const past=allTimed.filter(function(r){return r.diff<=-5;}).sort(function(a,b){return b.diff-a.diff;});

  // Show the soonest upcoming; if all races finished show the most recent
  const next=upcoming.length?upcoming[0]:past.length?past[0]:null;
  if(!next){el.style.display='none';return;}

  const mins=next.diff;
  const absMins=Math.abs(mins);
  const hrs=Math.floor(absMins/60);
  const remMins=absMins%60;

  let countdown,countdownSub='';
  if(mins<=-5){
    countdown='Result pending';
  } else if(mins<=2){
    countdown='Starting now';
  } else if(hrs>0){
    countdown=hrs+'h '+remMins+'m';
    countdownSub='away';
  } else {
    countdown=remMins+'m';
    countdownSub='away';
  }

  // Colour: red <15m, amber <45m, green otherwise, grey if past
  const urgency=mins<=-5?'var(--mut)':mins<=15?'var(--red)':mins<=45?'var(--gld)':'var(--grn)';

  const course=next.course;
  const raceName=next.race.race_name||next.race.name||next.race.title||'';
  const raceTime=next.race.off||next.race.off_time||next.race.time||'';
  const runners=(next.race.runners||next.race.horses||[]).filter(function(r){
    return !r.non_runner&&!r.isNonRunner;
  }).length;
  const dist=typeof formatDist==='function'
    ?formatDist(next.race.distance_round||next.race.distance_f||next.race.distance||next.race.dist||''):'';
  const going=next.race.going||next.race.going_description||'';

  el.style.display='block';
  // Store for the click handler
  window._nextRaceCourse=course;
  window._nextRaceTime=raceTime;

  if(document.body.classList.contains('ui-new')){
    // "Around the Tracks" row 1 — same computed next-race data as above,
    // just a plain row instead of the old bordered card (today.png).
    const metaBits=[];
    metaBits.push(countdownSub==='away'?'In '+countdown:countdown);
    if(runners)metaBits.push(runners+' runners');
    content.innerHTML='<div class="nu-track-row" onclick="goToNextRace()">'
      +'<div class="nu-track-row-info">'
        +'<div class="nu-track-row-title">Next off: '+(raceTime?raceTime+' ':'')+course+'</div>'
        +'<div class="nu-track-row-meta">'+metaBits.join(', ')+'</div>'
      +'</div>'
      +'<div class="nu-track-row-cta">Open card</div>'
    +'</div>';
    if(window._nextRaceTimer)clearTimeout(window._nextRaceTimer);
    window._nextRaceTimer=setTimeout(renderNextRace,60000);
    return;
  }

  content.innerHTML=
    '<div class="t-next-card" style="border-left:3px solid '+urgency+';cursor:pointer;" onclick="goToNextRace()">'
      +'<div style="flex:1;min-width:0;">'
        +'<div class="t-next-title">'+raceTime+(raceTime&&course?' · ':'')+course+'</div>'
        +(typeof _rcIsAbandoned==='function'&&_rcIsAbandoned(next.race)?'<div style="margin:3px 0;">'+_rcAbandonedBadge(next.race)+'</div>':'')
        +(raceName?'<div class="mm" style="margin-top:2px;">'+raceName+'</div>':'')
        +'<div class="mm" style="margin-top:2px;display:flex;gap:6px;flex-wrap:wrap;">'
          +(runners?'<span>'+runners+' runners</span>':'')
          +(dist?'<span>· '+dist+'</span>':'')
          +(going?'<span>· '+going+'</span>':'')
        +'</div>'
      +'</div>'
      +'<div class="t-next-count" style="color:'+urgency+';text-align:right;flex-shrink:0;">'
        +'<div style="font-family:var(--font-display);font-size:20px;font-weight:400;line-height:1.1;">'+countdown+'</div>'
        +(countdownSub?'<div style="font-size:10px;opacity:.6;letter-spacing:.05em;text-transform:uppercase;">'+countdownSub+'</div>':'')
        +'<div class="t-next-cta">Racecards →</div>'
      +'</div>'
    +'</div>';

  // Refresh every minute so the countdown ticks
  if(window._nextRaceTimer)clearTimeout(window._nextRaceTimer);
  window._nextRaceTimer=setTimeout(renderNextRace,60000);
}

// "Around the Tracks" row 2, ui-new only — the most recently settled bet
// today (real or virtual), e.g. "Soft Focus won the 1:40 / Kempton, 11/4.
// One of your bets" (today.png). Real, honest data: today's own settled
// bets, nothing invented. Hidden entirely if nothing's settled yet today.
function _nuRenderLatestBet(){
  const el=document.getElementById('t-nu-latest-bet');
  if(!el)return;
  if(!document.body.classList.contains('ui-new')){el.style.display='none';return;}
  const t=td();
  const real=(D.bets||[]).filter(function(b){
    return b.date===t&&b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr';
  }).map(function(b){return Object.assign({},b,{_isVirt:false});});
  const vb=typeof getVBank==='function'?getVBank():{bets:[]};
  const virt=((vb&&vb.bets)||[]).filter(function(b){
    return b.date===t&&b.result&&b.result!=='pending'&&b.result!=='nr';
  }).map(function(b){return Object.assign({},b,{_isVirt:true});});
  const all=real.concat(virt).sort(function(a,b){return(b.createdAt||0)-(a.createdAt||0);});
  if(!all.length){el.style.display='none';return;}
  const b=all[0];
  const won=b.result==='win';
  el.style.display='block';
  const openFn=b._isVirt?'openVEM':'openEM';
  el.innerHTML='<div class="nu-track-row" onclick="'+openFn+'(\''+b.id+'\')">'
    +'<div class="nu-track-row-info">'
      +'<div class="nu-track-row-title">'+b.horse+' '+(won?'won':'lost')+(b.time?' the '+clock24(b.time,b.track):'')+'</div>'
      +'<div class="nu-track-row-meta">'+[b.track,(b.oddsDisplay||b.odds)].filter(Boolean).join(', ')+'. One of your bets</div>'
    +'</div>'
    +'<div class="nu-track-row-cta" onclick="event.stopPropagation();toggleTodayFeed();">All news</div>'
  +'</div>';
}

// Navigate to Racecards and auto-expand a specific meeting + race row.
// Polls for the Races tab to actually finish loading (async fetch + DOM build)
// instead of guessing a fixed delay — fixes "lands on Races tab but race never opens"
// on cold loads / slow connections where the old setTimeout(350) fired too early.
function _rcGoToRace(course, time, horse){
  if(!course){navTo('races');return;}
  navTo('races');
  if(document.body.classList.contains('ui-new')){
    rcSwSetDay('today');
    const until=Date.now()+8000;
    (function open(){
      // Not loaded yet: wait. Loaded without this course: leave them on Races.
      if(rcSwCurrentRaces.length){if(rcOpenRaceAt(course,time)&&horse)_rcShowHorse(horse);return;}
      if(Date.now()<until)setTimeout(open,100);
    })();
    return;
  }
  const safeId=course.replace(/\W/g,'_');
  const deadline=Date.now()+4000;
  (function waitForMeetingRow(){
    const row=document.getElementById('swmtg-'+safeId);
    if(row){
      rcSwSelectCourse(course);
      waitForRaceData();
      return;
    }
    if(Date.now()<deadline){setTimeout(waitForMeetingRow,100);}
    // else: meeting never appeared (course not racing today / bad name) — leave user on Races tab
  })();
  function waitForRaceData(){
    const races=window.rcSwRacesByMeeting&&window.rcSwRacesByMeeting[course];
    if(races&&races.length){
      const idx=races.findIndex(function(r){
        const t=r.off||r.off_time||r.time||'';
        return t===time;
      });
      if(idx>-1)rcSwToggle(idx,course,safeId,true);
      return;
    }
    if(Date.now()<deadline){setTimeout(waitForRaceData,100);}
  }
}

function goToNextRace(){
  _rcGoToRace(window._nextRaceCourse,window._nextRaceTime);
}

function renderStudyReminder(){
  const el=document.getElementById('t-study-reminder');
  if(!el)return;
  const todayKey='study-done-'+td();
  const done=!!localStorage.getItem(todayKey);
  const todayBets=D.bets.filter(b=>b.date===td());
  const hasBets=todayBets.length>0;
  el.style.display='block';
  el.innerHTML='<div class="t-study-card '+(done?'done':'pending')+'">'
    +'<div class="row-sb" style="gap:10px;">'
      +'<div>'
        +'<div class="'+(done?'t-study-lbl-done':'t-study-lbl-pending')+'">📋 Form Study</div>'
        +'<div class="t-body">'+(done?'Done for today — good discipline.':hasBets?'You\'ve bet today. Form studied?':'Have you studied today\'s form before betting?')+'</div>'
      +'</div>'
      +(done
        ?'<span class="t-study-done-ico">✅</span>'
        :'<button onclick="markStudyDone()" class="t-study-btn">Mark done</button>'
      )
    +'</div>'
  +'</div>';
}

function markStudyDone(){
  localStorage.setItem('study-done-'+td(),'1');
  renderStudyReminder();
}

// ── Combined "Running Today" — watchlist + edge in one section ──
// Cross-reference a watched horse against today's results cache (already fetched for Track Pulse).
// Returns {position, result, going} once the race has actually finished, else null.
// NOTE: Using results/today/free (Free plan) — sp and beaten distance are not available on this tier, so those fields will be blank.
function _wlFindResult(horseName, course){
  const results=window._todayResultsCache||[];
  if(!results.length)return null;
  // Strip country suffix e.g. "Frankel (IRE)" — results feed includes it, watchlist entries don't
  const strip=function(s){return(typeof stripCountrySuffix==='function'?stripCountrySuffix(s||''):(s||'')).toLowerCase().trim();};
  // Strip trailing track-type qualifiers e.g. "Newcastle (AW)" so course names line up across feeds
  const normCourse=function(s){return(s||'').replace(/\s*\([^)]*\)\s*$/,'').toLowerCase().trim();};
  const hn=strip(horseName);
  const cn=normCourse(course);
  for(let i=0;i<results.length;i++){
    const race=results[i];
    const rc=normCourse(race.course||race.venue||'');
    if(cn&&rc&&rc!==cn)continue;
    const runners=race.runners||race.horses||[];
    for(let j=0;j<runners.length;j++){
      const r=runners[j];
      const rn=strip(r.horse||r.name||'');
      if(rn!==hn)continue;
      const pos=r.position||r.place||'';
      if(!pos)continue; // race hasn't returned a result for this runner yet
      const posNum=parseInt(pos)||0;
      const result=posNum===1?'win':(posNum>=2&&posNum<=3?'place':(posNum>3||isNonFinisher(pos)?'unplaced':(/^nr$/i.test(String(pos).trim())?'nr':''))); // fell, pulled up etc. ran unplaced
      return{
        position:String(pos),result:result,field:runners.length,
        going:race.going||race.going_description||'',
        sp:r.sp||'',
        beatenDistance:posNum>1?(r.ovr_btn||r.btn||r.distance_beaten||r.beaten||''):''
      };
    }
  }
  return null;
}

// ─── NEW UI: Today's tracked-horses tickets ──────────────────────────────────
// Each ticket works out its own state from its own race — not a global
// watching/reviewing mode (that toggle doesn't exist under ui-new; _todayMode
// keeps running in the background for ui=old, untouched, but ui-new ignores
// it). Exactly one ticket is "open" at a time (the rest render as compact
// rows): the next horse still to run, or if they've all run, the first one
// that still needs a review. Uses the same .t-wl-race-btn / .t-wl-profile-btn
// / .t-wl-review-btn classes + data-* attributes as the old markup, so
// _wlBindAlertButtons() wires these up without any changes.
// Tapping a ticket opens it and closes the others — overrides the automatic
// choice (next to run, else first needing review) until the tracked list
// itself changes shape (a horse added/removed today), at which point the
// manual choice no longer lines up with anything and auto-pick resumes.
let _nuManualOpenHorse=null;
function _nuOpenTicket(horseKey){
  _nuManualOpenHorse=horseKey;
  const races=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
  checkWatchlistRunners(races);
}

function _nuEscAttr(s){return(s+'').replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'&quot;');}

function _nuRaceMinsPast(time,course){
  const m=timeToMins(time,course),d=new Date();
  return m!==9999&&d.getHours()*60+d.getMinutes()>m;
}

// Which of the 4 states a ticket is in, from its own race/review data alone.
function _nuTicketInfo(a,todayStr){
  const wid=(a.wlEntry&&a.wlEntry.id)||'';
  const alreadyReviewed=(D.reviews||[]).some(function(r){return r.profileId===wid&&r.date===todayStr;});
  const existingReview=_wlReviewFor(wid,todayStr);
  const loggedBet=(D.bets||[]).find(function(b){
    return(b.horse||'').toLowerCase().trim()===(a.horse||'').toLowerCase().trim()
      && b.date===todayStr && b.result && b.result!=='pending';
  });
  const riOrBet=a.resultInfo||(loggedBet?{result:loggedBet.result,position:loggedBet.result==='win'?'1':''}:null);
  let state='upcoming';
  if(alreadyReviewed)state='reviewed';
  else if(riOrBet)state='result-in';
  else if(_nuRaceMinsPast(a.time,a.course))state='off-pending';
  return {wid:wid,alreadyReviewed:alreadyReviewed,existingReview:existingReview,riOrBet:riOrBet,state:state};
}

// Lightweight re-derivation of the going/distance/class "suits" signal — the
// old per-card scope computed this inline; duplicated here since the new UI
// builds its own markup pass entirely (see _nuRenderAlerts).
function _nuConditionSuits(a){
  const w=a.wlEntry||{};
  const goingPrefs=Array.isArray(w.goingPrefs)?w.goingPrefs:[];
  const distanceWins=Array.isArray(w.distanceWins)?w.distanceWins:[];
  const distancePref=(w.distancePref||'').trim();
  const classPref=(w.classPref||'').trim();
  const raceGoing=(a.raceGoing||'').trim();
  const raceDist=(a.raceDist||'').trim();
  function normGoing(g){return(g||'').toLowerCase().replace(/\s+/g,' ').trim();}
  function distMatch(x,y){return(x||'').toLowerCase().replace(/\s/g,'')===(y||'').toLowerCase().replace(/\s/g,'');}
  const goingOk=!!(raceGoing&&goingPrefs.length&&goingPrefs.some(function(g){return normGoing(g)===normGoing(raceGoing);}));
  const distOk=!!(raceDist&&((distancePref&&distMatch(distancePref,raceDist))||distanceWins.some(function(d){return distMatch(d,raceDist);})));
  const classOk=_classFits(classPref,a.raceName,a.raceClass)===true;
  return {goingOk:goingOk,distOk:distOk,classOk:classOk};
}

const _NU_SHARE_SVG='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';

// ── The price on a ticket ──
// Starting price once it's run. Before that, the price typed on the racecard,
// the price you bet at, the feed's price, then the forecast.
let _tdPrices={day:'',at:0,busy:false,by:{}};
function _tdPriceOf(a,info){
  const k=_rcTmwKey(a.horse),m=_tdPrices.day===td()&&_tdPrices.by[k]||{};
  const bet=(D.bets||[]).find(function(b){return b.date===td()&&_rcTmwKey(b.horse)===k&&(b.oddsDisplay||b.odds);});
  const betAt=bet?(/\//.test(bet.oddsDisplay||'')||/^ev/i.test(bet.oddsDisplay||'')?bet.oddsDisplay:decToFrac(bet.odds)):'';
  return[[info.riOrBet&&info.riOrBet.sp,'SP'],[m.live,'Price'],[betAt,'Your bet'],[a.price,'Price'],[m.forecast,'Forecast']]
    .map(function(p){const v=_rvOdds(p[0]);return[/\d/.test(v)?v:'',p[1]];}).find(function(p){return p[0];})||null;
}
function _tdPriceInner(a,info){
  const p=_tdPriceOf(a,info);
  return p?'<b>'+esc(p[0])+'</b>'+p[1]:'';
}
// The model's cards hold the forecasts and typed prices. They're put on the
// tickets where they are, so nothing you have open moves.
async function _tdLoadPrices(){
  const p=_tdPrices;
  if(!SUPA_USER_ID||p.busy||(p.day===td()&&Date.now()-p.at<120000))return;
  p.busy=true;
  try{
    const day=td(),data=await _rcFetchDayPreview(day),by={};
    ((data&&data.races)||[]).forEach(function(r){(r.runners||[]).forEach(function(x){by[_rcTmwKey(x.horse)]={live:x.live_price||'',forecast:x.forecast||''};});});
    p.day=day;p.by=by;
  }catch(e){/* no signal: tickets go without, and it tries again later */}
  p.at=Date.now();p.busy=false;
  _tdShowPrices();_bwTodayDraw();_wlTodayPrices();
}
window.addEventListener('shortlister:live-price-saved',function(){_tdPrices.at=0;}); // typed on a racecard: read them again
function _tdShowPrices(){
  document.querySelectorAll('.nu-tcard-price').forEach(function(el){
    const a=(window._wlAlerts||[]).find(function(x){return x.horse+'|'+x.time===el.dataset.key;});
    if(a)el.innerHTML=_tdPriceInner(a,_nuTicketInfo(a,td()));
  });
}

function _nuTodayAlertCard(a,isOpen,idx,info){
  // A long one-word name needs the width, so its price goes underneath
  const word=Math.max.apply(null,a.horse.split(/[\s-]+/).map(function(w){return w.length;})),long=word>11;
  const nameCls=word>14?' nu-tcard-longer':long?' nu-tcard-long':'';
  const price='<div class="nu-tcard-price'+(long?' under':'')+'" data-key="'+_rcEsc(a.horse+'|'+a.time)+'">'+_tdPriceInner(a,info)+'</div>';
  const silk=a.silkUrl
    ?'<img src="'+a.silkUrl+'" alt="" class="nu-tcard-silk" onerror="this.style.display=\'none\'">'
    :'<div class="nu-tcard-silk nu-tcard-silk-ph"></div>';
  const hasMR=a.mr&&a.mr>0, hasOR=a.or&&a.or>0;
  // The shared `a.edge` is floored at 0 whenever MR<=OR (other code — tier
  // computation, the stats pills — relies on that floor, so it's left
  // alone). Display wants the honest signed gap, so it's computed fresh
  // here rather than touching the shared field.
  const trueGap=(hasMR&&hasOR)?Math.round(a.mr-a.or):null;

  const selId='tsel_'+(a.horse+a.time).replace(/[^a-zA-Z0-9]/g,'_');
  const isSelected=_todaySelected.has(selId);
  const cbBtn=_todaySelectMode
    ?'<button id="'+selId+'" onclick="event.stopPropagation();_todayToggleSelect(\''+selId+'\')" class="nu-tcard-cb">'+(isSelected?_SVG_CHECK_SQUARE:_SVG_SQUARE)+'</button>'
    :'';

  const timeCol=_tkTimeHtml(a.time,a.course);

  if(!isOpen){
    let subTxt;
    // Only an actual result that hasn't been written up yet is genuinely
    // "Needs review" — a race that simply hasn't finished yet can't need
    // one. (Both used to say "Needs review", which is wrong: a ticket
    // whose race hasn't returned a result isn't reviewable yet.)
    if(info.state==='reviewed')subTxt='Reviewed';
    else if(info.state==='result-in')subTxt='Needs review';
    else if(info.state==='off-pending')subTxt='Waiting for result';
    else{
      const meets=bwVerdict(bwCheck(a.wlEntry,a.wlEntry&&bwRun(a.wlEntry)));
      subTxt=esc(meets)||(trueGap===null?'Not rated yet':trueGap>0?'You rate it '+trueGap+' higher':trueGap<0?'You rate it '+(-trueGap)+' lower':'You rate it the same');
    }
    const openKey=_nuEscAttr(a.horse+'|'+a.time);
    return '<div class="nu-tcard nu-tcard-compact" data-wlid="'+info.wid+'" onclick="_nuOpenTicket(\''+openKey+'\')">'
      +cbBtn+timeCol
      +'<div class="nu-tcard-compact-mid">'
        +'<div class="nu-tcard-horse'+nameCls+'">'+a.horse+'</div>'
        +'<div class="nu-tcard-sub'+(info.state==='result-in'?' nu-tcard-sub-alert':'')+'">'+subTxt+'</div>'
      +(long?price:'')+'</div>'
      +(long?'':price)+silk
    +'</div>';
  }

  // ── OPEN ticket — content + actions depend on state ──
  const reviewDataAttrs=''
    +' data-wlid="'+info.wid+'"'
    +' data-horse="'+a.horse.replace(/"/g,'&quot;')+'"'
    +' data-course="'+(a.course||'').replace(/"/g,'&quot;')+'"'
    +' data-time="'+(a.time||'')+'"'
    +' data-race="'+(a.raceName||'').replace(/"/g,'&quot;')+'"'
    +' data-dist="'+(a.raceDist||'')+'"'
    +' data-going="'+(a.raceGoing||'')+'"'
    +' data-class="'+(a.raceClass||'')+'"'
    +(info.riOrBet?' data-result="'+info.riOrBet.result+'" data-pos="'+(info.riOrBet.position||'')+'"':'')
    +(info.riOrBet&&info.riOrBet.beatenDistance?' data-beaten="'+(info.riOrBet.beatenDistance||'')+'"':'')
    +(info.riOrBet&&info.riOrBet.sp?' data-sp="'+(info.riOrBet.sp||'')+'"':'');
  const hn=_nuEscAttr(a.horse),co=_nuEscAttr(a.course||''),ti=a.time||'',jk=_nuEscAttr(a.jockey||''),tr=_nuEscAttr(a.trainer||''),rn=_nuEscAttr(a.raceName||'');
  const ratingCols=(hasMR&&hasOR)
    ?'<div class="nu-tcard-rating-cols">'
      +'<div class="nu-tcard-rating-col"><div class="nu-tcard-rating-num">'+a.mr+'</div><div class="nu-tcard-rating-lbl">My rating</div></div>'
      +'<div class="nu-tcard-rating-col"><div class="nu-tcard-rating-num">'+a.or+'</div><div class="nu-tcard-rating-lbl">Official</div></div>'
    +'</div>'
    :'';
  const shareBtn='<button class="nu-btn nu-btn-outline" onclick="event.stopPropagation();_nuShareOpenTicket('+idx+')">Share</button>';

  let subTxt,body,buttons;

  if(info.state==='upcoming'){
    const meets=bwCheck(a.wlEntry,a.wlEntry&&bwRun(a.wlEntry));
    subTxt=esc(bwVerdict(meets));
    const suits=meets.length?{}:_nuConditionSuits(a);
    const suitsBits=[];
    if(suits.goingOk)suitsBits.push('Going suits');
    if(suits.distOk)suitsBits.push('Trip suits');
    if(suits.classOk)suitsBits.push('Class suits');
    if(a.jockey)suitsBits.push(fmtJockey(a.jockey)+' rides');
    const noteDate=a.wlEntry&&a.wlEntry.createdAt?new Date(a.wlEntry.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'long'}):'';
    const why=a.wlEntry?whyOf(a.wlEntry):null,noteTxt=why?esc(whySay(why.tags)||why.words):'';
    body=(hasMR&&hasOR
        ?'<div class="nu-tcard-hero-stats">'
          +'<div class="nu-tcard-edge-block">'
            +'<div class="nu-tcard-edge">'+(trueGap>0?'+'+trueGap:trueGap<0?trueGap:'Level')+'</div>'
            +'<div class="nu-tcard-edge-cap">'+(trueGap>0?'You rate this higher':trueGap<0?'You rate this lower':'You rate this the same')+'</div>'
          +'</div>'+ratingCols
        +'</div>'
        :'')
      +(noteTxt?'<div class="nu-tcard-note-hdr">Why you’re tracking it'+(noteDate?', since '+noteDate:'')+'</div><div class="nu-tcard-note">'+noteTxt+'</div>':'')
      +(meets.length?'<div class="nu-tcard-note-hdr">Back it when</div>'+bwRowsHTML(meets):'')
      +(suitsBits.length?'<div class="nu-tcard-suits">'+suitsBits.join('. ')+'.</div>':'');
    buttons='<button class="nu-btn nu-btn-dark" onclick="event.stopPropagation();openBetFlow(null,\''+hn+'\',\''+co+'\',\''+ti+'\',\''+jk+'\',\''+tr+'\',\''+rn+'\')">Place bet</button>'
      +'<button class="nu-btn nu-btn-outline t-wl-race-btn" data-course="'+co+'" data-time="'+ti+'" data-horse="'+hn+'">See the race</button>'
      +(info.wid?'<button class="nu-btn nu-btn-outline t-wl-profile-btn" data-wlid="'+info.wid+'">Full profile</button>':'')
      +shareBtn;
  } else if(info.state==='off-pending'){
    subTxt='Waiting for result';
    body='<div class="nu-tcard-note-hdr">Waiting for the result</div><div class="nu-tcard-note">You can write your review once it\'s in.</div>';
    // No Share here — there's nothing of substance to share before a result exists.
    buttons='<button class="nu-btn nu-btn-dark t-wl-race-btn" data-course="'+co+'" data-time="'+ti+'" data-horse="'+hn+'">See the race</button>'
      +(info.wid?'<button class="nu-btn nu-btn-outline t-wl-profile-btn" data-wlid="'+info.wid+'">Full profile</button>':'');
  } else if(info.state==='result-in'){
    subTxt='Finished';
    const ri=info.riOrBet;
    const posNum=ri&&ri.position?parseInt(ri.position)||0:0;
    const ranWell=(posNum>=1&&posNum<=3)||(ri&&(ri.result==='win'||ri.result==='place'));
    let outcomeText='';
    if(hasMR&&hasOR){
      if(trueGap>0&&ranWell)outcomeText='Value confirmed — ran to the rating';
      else if(trueGap>0&&!ranWell)outcomeText='Underperformed the rating gap';
      else if(trueGap<=0&&ranWell)outcomeText='Ran above OR — reassess MR upward';
      else outcomeText='Ran to OR expectation';
    }
    const finishTxt=ri&&ri.position?ordinal(ri.position):(ri&&ri.result?(ri.result+'').toUpperCase():'—');
    body='<div class="nu-tcard-hero-stats">'
        +'<div class="nu-tcard-edge-block"><div class="nu-tcard-edge">'+finishTxt+'</div><div class="nu-tcard-edge-cap">'+(ri&&isNonFinisher(ri.position)?_rvDidNot(ri.position):'Finished')+'</div></div>'
        +ratingCols
      +'</div>'
      +(outcomeText?'<div class="nu-tcard-note">'+outcomeText+'</div>':'');
    buttons='<button class="nu-btn nu-btn-dark t-wl-review-btn"'+reviewDataAttrs+'>Write review</button>'
      +(info.wid?'<button class="nu-btn nu-btn-outline t-wl-profile-btn" data-wlid="'+info.wid+'">Full profile</button>':'')
      +'<button class="nu-btn nu-btn-outline t-wl-race-btn" data-course="'+co+'" data-time="'+ti+'" data-horse="'+hn+'">See the race</button>'
      +shareBtn;
  } else { // reviewed
    subTxt='Reviewed';
    body=info.existingReview&&info.existingReview.verdict
      ?'<div class="nu-tcard-note">Verdict: '+(info.existingReview.verdict+'').replace(/^./,function(c){return c.toUpperCase();})+'</div>'
      :'';
    buttons='<button class="nu-btn nu-btn-outline t-wl-review-btn"'+reviewDataAttrs+(info.existingReview?' data-review-id="'+info.existingReview.id+'"':'')+'>Edit review</button>'
      +(info.wid?'<button class="nu-btn nu-btn-outline t-wl-profile-btn" data-wlid="'+info.wid+'">Full profile</button>':'')
      +shareBtn;
  }

  return '<div class="nu-tcard nu-tcard-hero">'
    +'<div class="nu-tcard-hero-top">'
      +cbBtn+timeCol
      +'<div class="nu-tcard-hero-mid">'
        +'<div class="nu-tcard-horse nu-tcard-horse-hero'+nameCls+'">'+a.horse+'</div>'
        +'<div class="nu-tcard-sub">'+subTxt+'</div>'
      +(long?price:'')+'</div>'
      +(long?'':price)+silk
    +'</div>'
    +'<div class="nu-ticket-divider"></div>'
    +body
    +'<div class="nu-tcard-hero-actions">'+buttons+'</div>'
  +'</div>';
}

// Sorts strictly by race time, computes each ticket's state, picks the one
// open ticket (next still to run, else first needing review), and renders.
function _nuRenderAlerts(alertEl,alerts,todayStr,races){
  alerts.sort(function(a,b){return(a.time||'').localeCompare(b.time||'');});
  const infos=alerts.map(function(a){return _nuTicketInfo(a,todayStr);});

  const upcomingCount=infos.filter(function(i){return i.state==='upcoming';}).length;
  const reviewCount=infos.filter(function(i){return i.state==='result-in';}).length;
  if(upcomingCount>0)_nuSetHeadline(upcomingCount,'run');
  else if(reviewCount>0)_nuSetHeadline(reviewCount,'review');
  else _nuSetHeadline(null);
  // "How Today Is Going" → "How Today Went" once nothing of mine is left to
  // run (redesign/screenshots/today-review.png, today-waiting.png).
  const goingHdr=document.getElementById('t-nu-going-heading');
  if(goingHdr)goingHdr.textContent=upcomingCount>0?'How Today Is Going':'How Today Went';

  let openIdx=_nuManualOpenHorse?alerts.findIndex(function(a){return(a.horse+'|'+a.time)===_nuManualOpenHorse;}):-1;
  if(openIdx===-1){
    openIdx=infos.findIndex(function(info){return info.state==='upcoming';});
    if(openIdx===-1)openIdx=infos.findIndex(function(info){return info.state!=='reviewed';});
  }
  // While ticking horses to share, every ticket collapses to the simple
  // closed row (with a checkbox) — there's no single "open" one to study.
  if(_todaySelectMode)openIdx=-1;

  alertEl.style.display='block';
  alertEl.innerHTML=(_todaySelectMode?'':bwTodayLinkHTML())+alerts.map(function(a,idx){
    return _nuTodayAlertCard(a,idx===openIdx,idx,infos[idx]);
  }).join('');

  if(typeof notifScheduleToday==='function')notifScheduleToday(races,alerts);
  setTimeout(function(){_wlBindAlertButtons(alertEl);},0);
  _tdLoadPrices();
}

// Shares a single tracked horse from its open ticket's Share button.
function _nuShareOpenTicket(idx){
  const a=(window._wlAlerts||[])[idx];
  if(a)_shareAlertsCore([a],'My Pick');
}

// Enters the headline "Share" flow: every ticket gets a checkbox, all ticked
// by default (this replaces the old Select affordance for ui-new).
function _nuEnterShareMode(){
  _todaySelectMode=true;
  _todaySelected.clear();
  (window._wlAlerts||[]).forEach(function(a){
    _todaySelected.add('tsel_'+(a.horse+(a.time||'')).replace(/[^a-zA-Z0-9]/g,'_'));
  });
  _todayUpdateSelectBar();
  const races=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
  checkWatchlistRunners(races);
}
function _nuToggleShareMode(){
  if(_todaySelectMode){
    setTodaySelectMode(false);
  } else {
    _nuEnterShareMode();
  }
  const btn=document.getElementById('t-nu-share-btn');
  if(btn)btn.innerHTML=_NU_SHARE_SVG+(_todaySelectMode?'Cancel':'Share');
}

// Updates the headline. n=null/0 hides it. mode 'run' (default) → "X OF
// YOURS RUN TODAY" (counts tickets still to run); mode 'review' → "X OF
// YOURS TO REVIEW" (counts tickets with a result in but not yet reviewed) —
// shown instead, once nothing is left upcoming. Set from _nuRenderAlerts,
// which has each ticket's state to hand; see redesign-1/screenshots/
// today-waiting.png for the "TO REVIEW" wording.
function _nuSetHeadline(n,mode){
  const el=document.getElementById('t-nu-headline');
  const shareBtn=document.getElementById('t-nu-share-btn');
  // These two elements only ever belong to the new UI — bail out before
  // showing either one if ui-new isn't active (e.g. ?ui=old with the same
  // tracked-horses data would otherwise reveal them, since this function
  // runs from the shared checkWatchlistRunners() regardless of UI).
  const isNew=document.body.classList.contains('ui-new');
  if(shareBtn){
    shareBtn.style.display=(isNew&&n&&mode!=='quiet')?'inline-flex':'none';
    shareBtn.innerHTML=_NU_SHARE_SVG+(_todaySelectMode?'Cancel':'Share');
  }
  if(!el)return;
  // Quiet-day headline — "NO TRACKED HORSES TODAY" — shown regardless of n
  // (there's nothing to count) and with no Share button (nothing to share).
  if(mode==='quiet'){
    if(!isNew){el.style.display='none';return;}
    const ran=getWL().filter(function(e){return e.betReadiness!=='cold'&&hpToday(e);}).length; // tracked once their race had gone
    el.style.display='block';
    el.textContent=ran?(ran===1?'ONE':ran)+' OF YOURS RAN TODAY':'NO TRACKED HORSES TODAY';
    return;
  }
  // New accounts get a welcome here until their setup list is done
  if(isNew&&!n&&obListOpen()&&!getWL().some(function(e){return e.horse;})){
    const nm=((D.settings||{}).displayName||'').trim();
    el.style.display='block';
    el.textContent='Welcome'+(nm?', '+nm:'');
    return;
  }
  if(!isNew||!n){el.style.display='none';return;}
  el.style.display='block';
  const countWord=n===1?'ONE':String(n);
  el.textContent=countWord+' OF YOURS '+(mode==='review'?'TO REVIEW':(n===1?'RUNS TODAY':'RUN TODAY'));
}

// ── The yellow ticket on a quiet day ──
// Your own bets from earlier days with no result yet, oldest first. The model's
// settle themselves on the server, so they're never asked about.
function _nuToSettle(){
  const t=td();
  const real=(D.bets||[]).map(function(b){return{b:b,virt:false};});
  const virt=(getVBank().bets||[]).filter(function(b){return !isModelPlacedBet(b,true);}).map(function(b){return{b:b,virt:true};});
  return real.concat(virt).filter(function(x){return _nuBetIsPending(x.b)&&x.b.date&&x.b.date<t;})
    .sort(function(x,y){return x.b.date.localeCompare(y.b.date)||cmpTime(x.b.time||'',y.b.time||'');});
}
function _nuDayShort(d){return new Date(d+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});}
function _nuBetTerms(b){
  const odds=b.oddsDisplay||b.odds;
  return fp(b.stake).replace(/\.00$/,'')+' '+({ew:'each way',place:'to place'}[b.betType]||'to win')+(odds?' at '+odds:'');
}
function _nuQuietSettleHtml(){
  const list=_nuToSettle();
  if(!list.length)return'';
  const b=list[0].b,v=list[0].virt;
  const opts=(b.betType==='place'?[]:[['win','Won']]).concat(b.betType==='ew'||b.betType==='place'?[['place','Placed']]:[],[['loss','Lost'],['nr','Didn’t run']]);
  return'<div class="nu-tcard nu-tcard-hero nu-qt">'
    +'<div class="nu-qt-lbl">'+(list.length===1?'One bet still needs a result':list.length+' bets still need a result')+'</div>'
    +'<button class="nu-qt-bet" onclick="'+(v?'openVEM':'openEM')+'(\''+jsq(b.id)+'\')" aria-label="Edit your bet on '+esc(b.horse)+'"><span class="nu-qt-name">'+esc(b.horse)+'</span>'
    +'<span class="nu-qt-sub">'+esc(_nuDayShort(b.date)+', '+[clock24(b.time,b.track),b.track].filter(Boolean).join(' '))+'<br>'+esc(_nuBetTerms(b))+(v?', virtual':'')+'</span></button>'
    +'<div class="nu-ticket-divider"></div>'
    +'<div class="nu-qt-ask" id="nu-qt-ask">How did it do?</div>'
    +'<div class="nu-qt-btns'+(opts.length>3?' nu-qt-four':'')+'" role="group" aria-labelledby="nu-qt-ask">'+opts.map(function(o){
      return'<button class="nu-btn '+(o[0]==='nr'?'nu-btn-outline':'nu-btn-dark')+'" onclick="_nuSettle(\''+jsq(b.id)+'\','+v+',\''+o[0]+'\')">'+o[1]+'</button>';
    }).join('')+'</div>'
  +'</div>';
}
// Settles a bet the way the edit form does, or puts it back to waiting
function _nuSetBetResult(b,virt,res){
  const was=b.result||'pending',old=parseFloat(b.returns)||0,stake=parseFloat(b.stake)||0;
  b.result=res;
  b.returns=res==='pending'?0:res==='nr'?stake:calcReturns(res,stake,b.odds,b.betType,'');
  if(!virt)applyBankDelta(b,was,old);
  // updHdr works both banks out again from the bets themselves
  updHdr();save();renderToday();
}
let _nuLastSettled=null,_nuSettledTimer=null;
function _nuFindBet(id,virt){return(virt?getVBank().bets:D.bets).find(function(x){return x.id===id;});}
function _nuSettle(id,virt,res){
  const b=_nuFindBet(id,virt);
  if(!b)return;
  // No price, no winnings: ask for it rather than record a win of nothing
  if((res==='win'||res==='place')&&!(parseFloat(b.odds)>1)){
    (virt?openVEM:openEM)(id);
    _lgToast('Add the odds, then save the result');
    return;
  }
  clearTimeout(_nuSettledTimer);
  _nuLastSettled={id:id,virt:virt};
  _nuSettledTimer=setTimeout(function(){
    _nuLastSettled=null;
    const el=document.getElementById('nu-qt-done');if(el)el.remove();
  },15000);
  _nuSetBetResult(b,virt,res);
}
function _nuUnsettle(){
  const x=_nuLastSettled,b=x&&_nuFindBet(x.id,x.virt);
  clearTimeout(_nuSettledTimer);_nuLastSettled=null;
  if(b)_nuSetBetResult(b,x.virt,'pending');else renderToday();
}
function _nuSettledLineHtml(){
  const x=_nuLastSettled,b=x&&_nuFindBet(x.id,x.virt);
  if(!b||_nuBetIsPending(b))return'';
  const word={win:'won',place:'placed',loss:'lost'}[b.result];
  return'<div class="nu-qt-done" id="nu-qt-done" role="status"><span>'+esc(b.horse)+(word?' '+word+', '+fmt(_nuBetsProfit([b])):' didn’t run, stake back')+'</span><button onclick="_nuUnsettle()">Undo</button></div>';
}
// Countdown to the next big meeting (FIXTURES in js/virtual.js)
function _nuFixtureName(f){return(/^(Royal Ascot|Glorious|Super|Cheltenham Showcase)|(Day|Weekend)$/.test(f.name)?'':'the ')+f.name;}
function _nuQuietCountdownHtml(tracking){
  const t=td(),noon=function(d){return new Date(d+'T12:00:00');};
  const cap=function(x){return x.charAt(0).toUpperCase()+x.slice(1);};
  const now=FIXTURES.find(function(f){return f.dates.includes(t);});
  const next=FIXTURES.filter(function(f){return f.dates[0]>t;}).sort(function(a,b){return a.dates[0].localeCompare(b.dates[0]);});
  const off=_nuNextRaceOffTime();
  let main,sub,notes=[];
  if(now){
    const day=now.dates.indexOf(t)+1;
    main='<div class="nu-qt-name">'+esc(now.name)+'</div>';
    sub=now.dates.length>1?'Day '+day+' of '+now.dates.length+' at '+now.course:'Today at '+now.course;
    getFixtureForDate(t).slice(1,3).forEach(function(g){notes.push(cap(_nuFixtureName(g))+(/Festivals$/.test(g.name)?' are':' is')+' on today too.');});
  }else if(next.length){
    const f=next[0],n=Math.round((noon(f.dates[0])-noon(t))/86400000);
    main='<div class="nu-qt-count"><span class="nu-qt-n">'+n+'</span><span class="nu-qt-to">'+(n===1?'Day':'Days')+' to '+esc(_nuFixtureName(f))+'</span></div>';
    sub=f.course+', '+noon(f.dates[0]).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
    next.slice(1).filter(function(g){return(noon(g.dates[0])-noon(f.dates[0]))/86400000<=2;}).slice(0,2).forEach(function(g){
      notes.push(cap(_nuFixtureName(g))+(g.dates[0]===f.dates[0]?(g.dates.length>1?' starts the same day.':' is the same day.'):' is on '+noon(g.dates[0]).toLocaleDateString('en-GB',{weekday:'long'})+'.'));
    });
  }else{
    main='<div class="nu-qt-name">Nothing on yet</div>';sub='';
  }
  if(off)notes=['The next race today is at '+off+'.'];
  return'<div class="nu-tcard nu-tcard-hero nu-qt">'
    +'<div class="nu-qt-lbl">'+(_nuPkShut()==='none'?_nuPkShutText().slice(0,-1):tracking?'No tracked horses run today':'Nothing on for you today')+'</div>'+main
    +(sub?'<div class="nu-qt-sub">'+esc(sub)+'</div>':'')
    +(notes.length?'<div class="nu-ticket-divider"></div><div class="nu-qt-note">'+esc(notes.join(' '))+'</div>':'')
    +(off?'<div class="nu-qt-btns"><button class="nu-btn nu-btn-dark" onclick="rcFindRace()">Play a Knockout</button></div>':'')
  +'</div>';
}
// The model's own overdue bets, if the server hasn't settled them yet
function _nuModelOverdueHtml(){
  const t=td();
  const list=(getVBank().bets||[]).filter(function(b){return isModelPlacedBet(b,true)&&_nuBetIsPending(b)&&b.date<t;}).map(function(b){return Object.assign({},b,{_type:'virt'});});
  return list.length?_nuBetsSectionHtml('The Puzzler, no result yet',list,'','',{showDate:true,status:'Settle'}):'';
}
// Bets already placed for a later day, yours and the model's together by day
function _nuQuietUpcomingHtml(){
  const t=td(),noon=function(d){return new Date(d+'T12:00:00');};
  const tag=function(type){return function(b){return Object.assign({},b,{_type:type});};};
  const all=(D.bets||[]).map(tag('real')).concat((getVBank().bets||[]).map(tag('virt')))
    .filter(function(b){return _nuBetIsPending(b)&&b.date>t;})
    .sort(function(a,b){return a.date.localeCompare(b.date)||timeToMins(a.time,a.track)-timeToMins(b.time,b.track);});
  return[...new Set(all.map(function(b){return b.date;}))].map(function(d){
    const n=Math.round((noon(d)-noon(t))/86400000);
    const title=n===1?'Tomorrow’s bets':n<7?noon(d).toLocaleDateString('en-GB',{weekday:'long'})+'’s bets':'Bets for '+noon(d).toLocaleDateString('en-GB',{day:'numeric',month:'long'});
    return _nuBetsSectionHtml(title,all.filter(function(b){return b.date===d;}),n===1?'':n+' days away','',{upcoming:true});
  }).join('');
}

// ── Quiet day (design update 3) — shown instead of the tracked-horse
// tickets when none of them run today. redesign/screenshots/today-quiet.png
// (bets and a league pick) and today-quiet-empty.png (nothing on). ──

// The first active league whose pick window applies today, or null. Used to
// decide whether the league pick ticket (or the "Make league pick" button
// on the empty card) shows at all.
function _nuTodaysLeague(){
  if(typeof _lgMyLeagues==='undefined'||!_lgMyLeagues||typeof _lgIsEnded!=='function')return null;
  const todayDow=['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()];
  const active=_lgMyLeagues.filter(function(l){return !_lgIsEnded(l);});
  const todays=active.filter(function(l){
    if(!l.pick_days)return true;
    return l.pick_days.split(',').includes(todayDow);
  });
  return todays.length?todays[0]:null;
}

// Picks to check for "have I picked today?". Everyone's picks (_lgPicks) load
// after your own (_lgMyPicks), so use your own until they arrive — otherwise
// Today says "No pick yet" to someone who has already picked.
function _todayLeaguePicks(leagueId){
  // One on an abandoned race doesn't count as a pick
  return (_lgPicks[leagueId]||_lgMyPicks[leagueId]||[]).filter(function(p){return !_lgCalledOff(p);});
}

// Builds the league pick ticket — either the full "my pick, my position, how
// many have picked, the leader's pick" ticket once a pick is made, or a
// smaller "no pick yet" ticket with "Make your pick" as the main button.
// Returns {hasPick, html, nextOff} so the caller can decide whether this
// counts as "a league pick" for the nothing-on-yet condition.
function _nuQuietLeagueTicketData(l){
  const uid=typeof _lgUid==='function'?_lgUid():null;
  const today=td();
  const picks=_todayLeaguePicks(l.id);
  const todayPick=picks.find(function(p){return p.user_id===uid&&p.pick_date===today;});
  const members=(typeof _lgMembers!=='undefined'&&_lgMembers[l.id])||[];

  if(!todayPick){
    const nextOff=_nuNextRaceOffTime();
    const html='<div class="nu-tcard nu-tcard-hero">'
      +'<div class="nu-lgticket-hdr"><div class="nu-lgticket-label">Your '+esc(l.name)+' pick</div></div>'
      +'<div class="nu-tcard-horse nu-tcard-horse-hero">No pick yet</div>'
      +(nextOff?'<div class="nu-tcard-sub">Picks close at '+esc(nextOff)+'.</div>':'')
      +'<div class="nu-tcard-hero-actions" style="margin-top:12px;">'
        +'<button class="nu-btn nu-btn-dark" onclick="navTo(\'leagues\')">Make your pick</button>'
      +'</div>'
    +'</div>';
    return{hasPick:false,html:html,nextOff:nextOff};
  }

  const standing=_lgComputeStanding(l);
  const pickedToday=picks.filter(function(p){return p.pick_date===today;});
  const pickedUserIds=[...new Set(pickedToday.map(function(p){return p.user_id;}))];
  const leaderPick=(standing&&!standing.isLeader)?pickedToday.find(function(p){return p.user_id===standing.leaderUid&&!p.hidden;}):null;

  const subParts=[];
  if(todayPick.race_time)subParts.push(clock24(todayPick.race_time,todayPick.course));
  if(todayPick.course)subParts.push(todayPick.course);
  let sub=subParts.join(' ');
  const odds=todayPick.odds_display||todayPick.odds;
  if(odds)sub+=(sub?' at ':'')+odds;
  if(sub)sub+='.';

  const mineToday=picks.filter(function(p){return p.user_id===uid&&p.pick_date===today;});
  const others=mineToday.filter(function(p){return p!==todayPick;});
  if(others.length)sub+=(sub?' ':'')+'You also picked '+_nuPkList(others)+'.';
  const unpriced=mineToday.find(function(p){return _lgNeedsPrice(l,p);});
  const st=_lgPickState(l);
  const pickedLine=members.length
    ?pickedUserIds.length+' of '+members.length+' have picked.'+(leaderPick?' '+esc(standing.leaderName||'Leader')+' went for '+esc(leaderPick.horse)+'.':'')
    :'';

  const html='<div class="nu-tcard nu-tcard-hero">'
    +'<div class="nu-lgticket-hdr">'
      +'<div class="nu-lgticket-label">Your '+esc(l.name)+' pick</div>'
      +(standing?'<div class="nu-lgticket-pos">'+ordinal(standing.pos)+' of '+standing.total+'</div>':'')
    +'</div>'
    +'<div class="nu-tcard-horse nu-tcard-horse-hero">'+esc(todayPick.horse)+'</div>'
    +(sub?'<div class="nu-tcard-sub">'+esc(sub)+'</div>':'')
    +(unpriced?'<div class="nu-tcard-sub">No price on '+(others.length?esc(unpriced.horse):'it')+' yet. A winner with no price scores nothing.</div>':'')
    +(pickedLine?'<div class="nu-ticket-divider"></div><div class="nu-tcard-suits">'+pickedLine+'</div>':'')
    +'<div class="nu-tcard-hero-actions" style="margin-top:12px;">'
      +'<button class="nu-btn nu-btn-dark" onclick="navTo(\'leagues\');lgOpenLeague(\''+l.id+'\',\'board\')">See the table</button>'
      +(unpriced?'<button class="nu-btn nu-btn-outline" onclick="_nuPkPriceSheet(\''+unpriced.id+'\')">Add the price</button>'
        :st.off?'':'<button class="nu-btn nu-btn-outline" onclick="navTo(\'leagues\');_nuLgGoPick(\''+l.id+'\')">'+(st.swap?'Change pick':'Add another')+'</button>')
    +'</div>'
  +'</div>';
  return{hasPick:true,html:html,nextOff:null};
}

// The time and course on a ticket. Every ticket on the page gives them the same
// width, enough for the longest course, so the dashes and names line up.
let _tkW={key:'',w:54};
function _tkWidth(){
  const on=(D.bets||[]).concat((D.vBank&&D.vBank.bets)||[]).filter(function(b){return b.date>=td()||_nuBetIsPending(b);}).map(function(b){return b.track;}).concat((window._wlAlerts||[]).map(function(a){return a.course;}));
  const words=[...new Set(on.map(_tkCourse).join(' ').split(/[\s-]+/))].filter(Boolean),key=words.join(' ');
  if(key!==_tkW.key||!_tkW.w){
    const x=document.createElement('canvas').getContext('2d');
    x.font='600 13px '+getComputedStyle(document.body).fontFamily;
    _tkW={key:key,w:Math.min(86,Math.max.apply(null,[54].concat(words.map(function(w){return Math.ceil(x.measureText(w).width)+3;}))))};
  }
  return _tkW.w;
}
function _tkCourse(c){return String(c||'').replace(/\s*\(AW\)\s*$/i,'');}
function _tkTimeHtml(time,course){return'<div class="nu-tcard-compact-time nu-tk-time" style="width:'+_tkWidth()+'px"><div class="nu-tcard-time">'+(time||'—')+'</div><div class="nu-tcard-course"'+(/\w{12}/.test(course)?' style="font-size:12px;letter-spacing:-.02em"':'')+'>'+_rcEsc(_tkCourse(course)||'—')+'</div></div>';}
// One bet as a ticket — used for every bet on Today under ui-new, so they look
// the same whether or not a tracked horse is running.
// opts.showDate puts the bet's date in the details; opts.status replaces "To run".
function _nuBetTicketHtml(b,opts){
  opts=opts||{};
  const isV=b._type==='virt';
  const isModel=isModelPlacedBet(b,isV);
  const isPend=!b.result||b.result==='pending';
  const p2=isPend?null:(isV?((b.result==='void'||b.result==='nr')?0:(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0)):pnl(b));
  const os=b.oddsDisplay||(b.odds||'—');
  let desc=(opts.showDate?fdate(b.date)+' · ':'')+fp(b.stake).replace(/\.00$/,'')+' '+(b.betType||'win')+' at '+os;
  if(opts.upcoming)desc=_nuBetTerms(b)+(isModel?'. The Puzzler':b.source?' · '+srcName(b.source):'');
  else if(!isPend){
    const resWord=b.result==='win'?'Won.':b.result==='place'?'Placed.':b.result==='loss'?'Lost.':'';
    desc=(resWord?resWord+' ':'')+desc;
  } else if(b.source&&!isModel){
    desc+=' · '+srcName(b.source);
  }
  const statusColor=p2===null?'':(p2>=0?'var(--nu-accent)':(isV?'var(--nu-quiet)':'var(--nu-card-fg)'));
  const statusHtml=isPend
    ?(opts.status?'<span style="color:var(--nu-accent);">'+opts.status+'</span>':'<span class="wait">To run</span>')
    :'<span style="color:'+statusColor+';">'+fmt(p2)+'</span>';
  // A long name gets smaller rather than run into what's beside it
  const room=Math.min(window.innerWidth,480)-(window.innerWidth>350?124:86)-_tkWidth()-(isPend?46:68);
  return'<div class="nu-bet-ticket'+(isV?' nu-bet-ticket-virt':'')+'" onclick="'+(isV?'openVEM':'openEM')+'(\''+b.id+'\')">'
    +_tkTimeHtml(clock24(b.time,b.track),b.track)
    +'<div class="nu-bet-ticket-sep"></div><div class="nu-tk-silk">'+betSilkImg(b)+'</div>'
    +'<div class="nu-bet-ticket-info">'
      +'<div class="nu-bet-ticket-name" style="font-size:'+_vsFit(String(b.horse||''),room,25)+'px">'+esc(b.horse)+'</div>'
      +'<div class="nu-bet-ticket-desc">'+esc(desc)+'</div>'
    +'</div>'
    +(opts.upcoming&&isModel?'':'<div class="nu-bet-ticket-status">'+(opts.upcoming?'':statusHtml)+(isModel?'':'<small>'+(isV?'Virtual':'Real')+'</small>')+'</div>')
  +'</div>';
}

function _nuBetIsPending(b){return!b.result||b.result==='pending';}
function _nuBetsProfit(list){
  return list.reduce(function(s,b){
    if(_nuBetIsPending(b)||b.result==='void'||b.result==='nr')return s;
    return s+((parseFloat(b.returns)||0)-(parseFloat(b.stake)||0));
  },0);
}
function _nuBetsTotalHtml(list,lbl,neutral){
  return'<div><div class="nu-quiet-total-value'+(neutral?' nu-quiet-total-neutral':'')+'">'+fmt(_nuBetsProfit(list))+'</div><div class="nu-quiet-total-lbl">'+lbl+'</div></div>';
}
function _nuBetsSectionHtml(title,list,note,totalsHtml,opts){
  return'<div class="nu-quiet-bets-hdr"><div class="t-section-lbl">'+title+'</div><span class="nu-quiet-bets-running">'+(note||'')+'</span></div>'
    +list.map(function(b){return _nuBetTicketHtml(b,opts);}).join('')
    +(totalsHtml?'<div class="nu-quiet-totals">'+totalsHtml+'</div>':'<div style="height:12px;"></div>');
}
function _nuRunningNote(list){
  const running=list.filter(_nuBetIsPending).reduce(function(sum,b){return sum+(parseFloat(b.stake)||0);},0);
  return running?fp(running)+' still running':'';
}

// "Your bets today" tickets — real solid, virtual dashed, both labelled,
// plus the amount still running and real/virtual totals for today.
function _nuQuietBetsHtml(){
  const today=td();
  const real=(D.bets||[]).filter(function(b){return b.date===today;}).map(function(b){return Object.assign({},b,{_type:'real'});});
  const virt=((getVBank().bets)||[]).filter(function(b){return b.date===today;}).map(function(b){return Object.assign({},b,{_type:'virt'});});
  const all=real.concat(virt);
  if(!all.length)return'';

  all.sort(function(a,b){
    const aPend=!a.result||a.result==='pending',bPend=!b.result||b.result==='pending';
    if(aPend!==bPend)return aPend?-1:1;
    return cmpTime(a.time||'',b.time||'');
  });

  const mine=all.filter(function(b){return!isModelPlacedBet(b,b._type==='virt');});
  const model=all.filter(function(b){return isModelPlacedBet(b,b._type==='virt');});

  let html='';
  if(mine.length){
    const real=mine.filter(function(b){return b._type==='real';});
    const virt=mine.filter(function(b){return b._type==='virt';});
    html+=_nuBetsSectionHtml('Your bets today',mine,_nuRunningNote(mine),(real.length?_nuBetsTotalHtml(real,'Real today'):'')+(virt.length?_nuBetsTotalHtml(virt,'Virtual today',true):''));
  }
  if(model.length)html+=_nuBetsSectionHtml("The Puzzler's bets today",model,_nuRunningNote(model),_nuBetsTotalHtml(model,'The Puzzler today, virtual',true));
  return html;
}

// "Use the quiet day" — races left at my best track (only with enough
// settled bets there), reviews due, and horses with no rating. Any line
// with nothing behind it is left out rather than invented.
function _nuQuietUseTheDayHtml(races){
  const lines=[];

  const settled={};
  (D.bets||[]).concat(getVBank().bets||[]).forEach(function(b){
    if(!b.result||b.result==='pending'||b.result==='void'||b.result==='nr')return;
    const t=(b.track||'').trim();if(!t)return;
    if(!settled[t])settled[t]={n:0,w:0};
    settled[t].n++;
    if(b.result==='win')settled[t].w++;
  });
  const qualifying=Object.keys(settled).filter(function(t){return settled[t].n>=5;});
  if(qualifying.length){
    qualifying.sort(function(a,b){return(settled[b].w/settled[b].n)-(settled[a].w/settled[a].n);});
    const bestTrack=qualifying[0];
    const pct=Math.round(settled[bestTrack].w/settled[bestTrack].n*100);
    const now=new Date();
    const nowMins=now.getHours()*60+now.getMinutes();
    let racesLeft=0;
    (races||[]).forEach(function(m){
      const course=(m.course||m.venue||'').trim();
      if(course.toLowerCase()!==bestTrack.toLowerCase())return;
      const raceList=m.runners?[m]:(m.races||[]);
      raceList.forEach(function(r){
        const t=r.off||r.off_time||r.time||'';
        const mins=t&&typeof timeToMins==='function'?timeToMins(t):null;
        if(mins!=null&&mins>nowMins)racesLeft++;
      });
    });
    if(racesLeft>0){
      lines.push({title:bestTrack+', '+racesLeft+' race'+(racesLeft!==1?'s':'')+' left',meta:'You hit '+pct+'% here, your best track',cta:'See races',onclick:'_nuOpenCourseInRaces(\''+jsq(bestTrack)+'\')'});
    }
  }

  // The last week's runs have their own card at the top (rvTodayCard)
  const due=rvDue();
  if(due.length&&!rvRecent().length){
    lines.push({
      title:due.length+(due.length===1?' run':' runs')+' to review',
      meta:due.slice(0,3).map(function(d){return d.horse;}).join(', ')+(due.length>3?' and '+(due.length-3)+' more':''),
      cta:'Review',
      onclick:'rvOpenDue()'
    });
  }

  const notRated=getWL().filter(function(e){return e.horse&&!parseFloat(e.myRating);});
  if(notRated.length){
    const shown=notRated.slice(0,3).map(function(e){return e.horse;});
    let nameStr;
    if(notRated.length>3)nameStr=shown.join(', ')+' and '+(notRated.length-3)+' more';
    else if(shown.length===1)nameStr=shown[0];
    else{const last=shown[shown.length-1];nameStr=shown.slice(0,-1).join(', ')+' and '+last;}
    lines.push({
      title:notRated.length+' horse'+(notRated.length!==1?'s':'')+' not rated',
      meta:nameStr,
      cta:'Rate',
      // Tracker's own screen has to be the visible card for its profile
      // view to be seen — opening the profile alone just updates the
      // Tracker card's state off-screen while Today stays on top.
      onclick:'navTo(\'tracker\');openWLProfile(\''+jsq(notRated[0].id)+'\')'
    });
  }

  if(!lines.length)return'';
  return'<div class="t-section-lbl" style="margin-top:16px;">While it’s quiet</div>'
    +lines.map(function(l){
      return'<div class="nu-track-row" onclick="'+l.onclick+'">'
        +'<div class="nu-track-row-info"><div class="nu-track-row-title">'+esc(l.title)+'</div><div class="nu-track-row-meta">'+esc(l.meta)+'</div></div>'
        +'<div class="nu-track-row-cta">'+l.cta+'</div>'
      +'</div>';
    }).join('');
}

// "Your horses next" — the next declared run or race target for each
// tracked horse, whichever is sooner. No declared time is available for a
// future (non-today) race from the watchlist entry, so it's left out rather
// than invented — only the date and track show.
function _nuQuietHorsesNextHtml(){
  const todayStr=td();
  const rows=[];
  getWL().filter(function(e){return e.horse&&e.betReadiness!=='cold';}).forEach(function(e){
    const nextTarget=(e.targets||[]).filter(function(t){return t.date&&t.date>=todayStr;}).sort(function(a,b){return a.date.localeCompare(b.date);})[0]||null;
    const hasRun=e.raceDate&&e.raceDate>todayStr;
    if(hasRun&&(!nextTarget||e.raceDate<=nextTarget.date)){
      const d=new Date(e.raceDate+'T00:00:00');
      const diff=Math.round((d-new Date(todayStr+'T00:00:00'))/86400000);
      const mr=parseFloat(e.myRating),or=parseFloat(e.currentRating);
      let edgeNote='';
      if(mr&&or){
        const diffR=Math.round(mr-or);
        if(diffR>0)edgeNote=' You rate them '+diffR+' higher.';
      }
      rows.push({date:e.raceDate,title:e.horse,meta:(diff===1?'Runs tomorrow':'Runs')+(e.track?' at '+e.track:'')+'.'+edgeNote,onclick:'openWLProfile(\''+jsq(e.id)+'\')'});
    } else if(nextTarget){
      rows.push({date:nextTarget.date,title:e.horse,meta:'Your target: '+[nextTarget.race,nextTarget.track].filter(Boolean).join(', '),onclick:'openWLProfile(\''+jsq(e.id)+'\')'});
    }
  });
  if(!rows.length)return'';
  rows.sort(function(a,b){return a.date.localeCompare(b.date);});
  return'<div class="t-section-lbl" style="margin-top:16px;">Your horses next</div>'
    +rows.map(function(r){
      const d=new Date(r.date+'T12:00:00'),soon=(d-new Date(todayStr+'T12:00:00'))/86400000<7;
      return'<button class="nu-qt-next" onclick="'+r.onclick+'"><span class="nu-qt-date"><b>'+d.getDate()+'</b>'+d.toLocaleDateString('en-GB',soon?{weekday:'short'}:{month:'short'})+'</span>'
        +'<span class="nu-track-row-info"><span class="nu-track-row-title">'+esc(r.title)+'</span><span class="nu-track-row-meta">'+esc(r.meta)+'</span></span></button>';
    }).join('');
}

function _nuOpenCourseInRaces(course){_rcGoToRace(course,'');}

// Clears any inline display the quiet-day layout left on shared elements —
// each one's own render function (renderOutstanding, renderTodayBets, etc.)
// decides its real visibility from here on. #t-pnl-tiles is restored to its
// own default ('grid', set inline in index.html) rather than '', since it
// has no stylesheet rule of its own to fall back on.
function _nuRestoreNormalDayLayout(){
  ['t-league-reminder','t-outstanding-wrap','t-upcoming-wrap','t-todays-bets-wrap',
    'tbetlimit','t-this-week'].forEach(function(id){
    const elx=document.getElementById(id);if(elx)elx.style.display='';
  });
  const pnlTiles=document.getElementById('t-pnl-tiles');
  if(pnlTiles)pnlTiles.style.display='grid';
  // Its own default (index.html) is display:none — needs an explicit
  // 'block' on a normal day, same as #t-pnl-tiles just above.
  const goingHdr=document.getElementById('t-nu-going-heading');
  if(goingHdr)goingHdr.style.display='block';
}

// The normal-day sections a quiet day hides. With no horses tracked at all,
// every day is quiet, so To Settle and Upcoming stay or they'd never be seen.
function _nuHideForQuietDay(){
  ['t-league-reminder','t-todays-bets-wrap','t-pnl-tiles','tbetlimit','t-nu-going-heading','t-this-week','t-outstanding-wrap','t-upcoming-wrap'].forEach(function(id){
    const elx=document.getElementById(id);if(elx)elx.style.display='none';
  });
}

// Shown on Today until the first horse is tracked
function _nuTrackFirstHorseHtml(){
  return'<div class="nu-empty-card">'
    +'<div class="nu-empty-card-title">Track your first horse</div>'
    +'<div class="nu-empty-card-body">Horses you track show here on the days they run.</div>'
    +'<div class="nu-tcard-hero-actions"><button class="nu-btn nu-btn-solid-accent" onclick="navTo(\'tracker\');openWLForm()">Track a horse</button></div>'
  +'</div>';
}

// Main quiet-day render — hides the normal-day sections and builds the
// league pick / bets / nothing-on-yet / use-the-quiet-day / horses-next /
// responsible-gambling stack into the single #t-nu-quiet container.
function _nuRenderQuietDay(races){
  document.body.classList.add('nu-quiet-day');
  const tracking=getWL().some(function(e){return e.horse;});

  _nuHideForQuietDay();
  ['t-mode-toggle','t-today-headline'].forEach(function(id){
    const elx=document.getElementById(id);if(elx)elx.style.display='none';
  });

  let league=_nuTodaysLeague();
  let leagueData=league?_nuQuietLeagueTicketData(league):null;
  // Nothing left to pick from: don't ask for one
  const shut=league&&!leagueData.hasPick?_nuPkShut():'';
  if(shut)league=leagueData=null;
  const betsHtml=_nuQuietBetsHtml();
  const hasBets=!!betsHtml;
  const hasLeaguePick=!!(leagueData&&leagueData.hasPick);
  // Leagues load in the background just after boot — until then, don't claim
  // there's no pick.
  const leaguesLoading=typeof _lgLoaded!=='undefined'&&!_lgLoaded&&!_lgFailed;

  // One yellow ticket leads: a bet that still needs a result, else your league
  // pick, else a countdown to the next big meeting.
  const settle=_nuQuietSettleHtml();
  const newAccount=!hasBets&&!league&&!shut&&!tracking&&obListOpen(); // their setup list says enough
  const countdown=(settle||league||hasBets||newAccount)?'':_nuQuietCountdownHtml(tracking);
  _nuSetHeadline(null,tracking&&!settle&&!countdown?'quiet':undefined);
  const checking=leaguesLoading&&!countdown&&!newAccount?'<div class="nu-tcard-sub" style="padding:8px 0 12px;color:var(--nu-quiet);">Checking your league picks…</div>':'';
  const topHtml=_nuSettledLineHtml()+settle+countdown+(leagueData?leagueData.html:checking)+_nuModelOverdueHtml()+betsHtml+_nuQuietUpcomingHtml();

  const quietDayHtml=_nuQuietUseTheDayHtml(races);
  const horsesNextHtml=_nuQuietHorsesNextHtml();
  const rg='<div class="nu-rg-line"><span>18+. Gamble responsibly.</span><a href="https://www.begambleaware.org" target="_blank" rel="noopener noreferrer">Get help</a></div>';

  const el=document.getElementById('t-nu-quiet');
  if(el){
    el.style.display='block';
    el.innerHTML=topHtml+(tracking?'':_nuTrackFirstHorseHtml())+quietDayHtml+horsesNextHtml+rg;
  }
  rvTodayCard();
}

async function checkWatchlistRunners(races){
  races=_todayOnly(races);
  // Stashed so a review save elsewhere (js/watchlist.js) can reliably
  // re-render this list from the same data, without depending on whatever
  // racecard cache happens to still be populated at that later point.
  if(races&&races.length)window._lastCheckedRaces=races;
  const wl=getWL();
  const watching=wl.filter(function(e){return e.horse&&e.betReadiness!=='cold';}); // not the ones you've let go
  const alertEl=document.getElementById('t-today-alerts');
  if(!watching.length&&document.body.classList.contains('ui-new')){
    if(alertEl){alertEl.style.display='none';alertEl.innerHTML='';}
    window._wlAlerts=[];
    _nuRenderQuietDay(races);
    return;
  }
  if(!watching.length){
    _nuSetHeadline(null);
    document.body.classList.remove('nu-quiet-day');
    const quietEl0=document.getElementById('t-nu-quiet');
    if(quietEl0)quietEl0.style.display='none';
    _nuRestoreNormalDayLayout();
    if(alertEl){
      alertEl.style.display='block';
      alertEl.innerHTML='<div class="t-alert-pur" style="text-align:center;padding:20px 16px;">'
        +'<div style="display:flex;justify-content:center;margin-bottom:10px;"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" style="color:var(--mut);opacity:.7;"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div>'
        +'<div style="font-family:var(--font);font-size:14px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:var(--txt);margin-bottom:6px;">No horses on your Profiler</div>'
        +'<div style="font-size:12px;color:var(--mut);line-height:1.6;margin-bottom:14px;">Add horses to your Puzzle Profiler and they\'ll appear here when they\'re declared to run today.</div>'
        +'<button onclick="navTo(\'watch\')" style="padding:9px 18px;border-radius:10px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;">Open Profiler →</button>'
        +'</div>';
    }
    return;
  }

  const todayStr2=td();
  // A horse you started tracking today counts, unless its race had already gone
  // off: then you were tracking it for next time
  const addedAfter=function(w,time,course){
    const at=w.createdAt?new Date(w.createdAt):null;
    if(!at||isNaN(at)||at.toLocaleDateString('en-CA',{timeZone:'Europe/London'})!==todayStr2)return false;
    const hm=at.toLocaleTimeString('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit'}).split(':'),off=timeToMins(time,course);
    return off===9999||(+hm[0])*60+(+hm[1])>=off;
  };

  const alerts=[];
  (races||[]).forEach(function(race){
    const time=race.off||race.off_time||race.time||'—';
    const course=race.course||race.venue||'—';
    const raceName=race.race_name||race.name||'';
    const raceDist=typeof formatDist==='function'?formatDist(race.distance_round||race.distance_f||race.distance||race.dist||''):(race.distance_round||race.distance_f||race.distance||race.dist||'');
    const raceGoing=race.going||race.going_description||'';
    const raceClass=race.race_class||race.class||'';
    (race.runners||race.horses||[]).filter(function(r){
      if(r.non_runner||r.isNonRunner)return false;
      if(String(r.status||'').toLowerCase()==='nr')return false;
      if(String(r.jockey||'').toUpperCase()==='NON-RUNNER')return false;
      if(String(r.jockey||'').toUpperCase()==='NR')return false;
      if(String(r.number||'').toUpperCase()==='NR')return false;
      return true;
    }).forEach(function(r){
      const horseName=(typeof stripCountrySuffix==='function'?stripCountrySuffix(r.horse||r.name||''):(r.horse||r.name||'')).toLowerCase().trim();
      const racecardOR=orNumber(r.ofr)||orNumber(r['or'])||orNumber(r.official_rating)||orNumber(r.officialRating);
      watching.forEach(function(w){
        const wlName=(typeof stripCountrySuffix==='function'?stripCountrySuffix(w.horse||''):(w.horse||'')).toLowerCase().trim();
        if(horseName&&wlName&&horseName===wlName&&!addedAfter(w,time,course)){
          // Auto-update OR if racecard has one and it differs from stored value — once per day only
          const storedOR=String(w.currentRating||'').trim();
          const alreadyUpdatedToday=w.orUpdatedDate===td();
          // Flat and jumps ratings are separate scales, so a flat horse keeps
          // its flat rating when it goes hurdling, and the other way round
          const otherCode=!!orNumber(storedOR)&&!!w.surface&&(w.surface==='jumps')!==_rcIsJumps(race);
          const orChanged=racecardOR&&racecardOR!==storedOR&&!alreadyUpdatedToday&&!otherCode;
          if(orChanged){
            w.currentRating=racecardOR;
            w.orUpdatedDate=td();
            w.orHistory=(w.orHistory||[]).concat({or:racecardOR,prev:storedOR,date:td(),auto:true}).slice(-20);
            save();
          }
          if(!alerts.find(function(a){return a.horse.toLowerCase()===horseName;})){
            // Calculate edge (myRating vs currentRating)
            const mr=parseFloat(w.myRating);
            const or=parseFloat(orChanged?racecardOR:storedOR||w.currentRating);
            const edge=(mr&&or&&mr>or)?Math.round(mr-or):0;
            const resultInfo=_wlFindResult(r.horse||r.name,course);
            alerts.push({
              horse:r.horse||r.name,course,time,raceName,
              jockey:r.jockey||'',trainer:r.trainer||'',raceDist,raceGoing,raceClass,
              wlEntry:w,
              orUpdated:orChanged?racecardOR:null,
              orPrev:orChanged?storedOR:null,
              edge,mr,or,price:r.sp||r.price||r.odds||'',
              resultInfo,
              silkUrl:r.silk_url||r.silk||w.silkUrl||''
            });
          }
        }
      });
    });
  });

  if(!alertEl)return;
  if(!alerts.length){
    alertEl.style.display='none';
    window._wlAlerts=[];
    if(document.body.classList.contains('ui-new')){
      _nuRenderQuietDay(races);
      return;
    }
    _nuSetHeadline(null);
    ['t-mode-toggle','t-today-headline'].forEach(function(id){
      const el=document.getElementById(id);if(el)el.style.display='none';
    });
    return;
  }
  document.body.classList.remove('nu-quiet-day');
  const quietEl=document.getElementById('t-nu-quiet');
  if(quietEl)quietEl.style.display='none';
  _nuRestoreNormalDayLayout();

  // Edge horses first (highest edge), then by time
  if(_todayMode==='reviewing'){
    const _todayStr_s=td();
    alerts.sort(function(a,b){
      const aRev=(D.reviews||[]).some(function(r){return r.profileId===((a.wlEntry&&a.wlEntry.id)||'')&&r.date===_todayStr_s;});
      const bRev=(D.reviews||[]).some(function(r){return r.profileId===((b.wlEntry&&b.wlEntry.id)||'')&&r.date===_todayStr_s;});
      if(aRev!==bRev)return aRev?1:-1;
      return(a.time||'').localeCompare(b.time||'');
    });
  } else {
    alerts.sort(function(a,b){
      return(a.time||'').localeCompare(b.time||'');
    });
  }

  window._wlAlerts=alerts; // stored for PDF generation
  // ui-new's headline count/wording is set from each ticket's own state in
  // _nuRenderAlerts below (needs per-ticket state, not just a plain count);
  // old UI doesn't use this element at all, so nothing to do for it here.

  // ── Persist pending review snapshots ─────────────────────────────────────
  // Save each alert to D.pendingReviews so the data survives beyond today.
  // Only save if not already reviewed and not already saved for this horse+date.
  if(!D.pendingReviews)D.pendingReviews=[];
  const todayDateStr=td();
  let pendingChanged=false;
  alerts.forEach(function(a){
    const wid=(a.wlEntry&&a.wlEntry.id)||'';
    if(!wid)return;
    // Skip if already fully reviewed
    const alreadyReviewed=(D.reviews||[]).some(function(r){return r.profileId===wid&&r.date===todayDateStr;});
    if(alreadyReviewed)return;
    // Skip if snapshot already saved for this profile + race date
    const alreadySaved=D.pendingReviews.some(function(p){return p.profileId===wid&&p.date===todayDateStr;});
    if(alreadySaved){
      // Update result/position/sp/beatenDistance if we now have result info we didn't before
      if(a.resultInfo){
        const saved=D.pendingReviews.find(function(p){return p.profileId===wid&&p.date===todayDateStr;});
        if(saved&&!saved.result){
          saved.result=a.resultInfo.result||'';
          saved.position=a.resultInfo.position||'';
          saved.sp=a.resultInfo.sp||'';
          saved.beatenDistance=a.resultInfo.beatenDistance||'';
          pendingChanged=true;
        }
      }
      return;
    }
    D.pendingReviews.push({
      id:gid?gid():(Date.now().toString(36)+Math.random().toString(36).slice(2,5)),
      profileId:wid,
      horse:a.horse,
      course:a.course,
      date:todayDateStr,
      time:a.time||'',
      raceName:a.raceName||'',
      raceDist:a.raceDist||'',
      raceGoing:a.raceGoing||'',
      raceClass:a.raceClass||'',
      jockey:a.jockey||'',or:a.or||'',trainer:a.trainer||'',
      result:(a.resultInfo&&a.resultInfo.result)||'',
      position:(a.resultInfo&&a.resultInfo.position)||'',
      sp:(a.resultInfo&&a.resultInfo.sp)||'',
      beatenDistance:(a.resultInfo&&a.resultInfo.beatenDistance)||'',
      savedAt:new Date().toISOString(),
    });
    pendingChanged=true;
  });
  if(pendingChanged)save();
  alertEl.style.display='block';
  const modeToggle=document.getElementById('t-mode-toggle');
  if(modeToggle)modeToggle.style.display='flex';

  // ── 1. Stat pills ─────────────────────────────────────────────────────────
  const headlineEl=document.getElementById('t-today-headline');
  if(headlineEl){
    let _conv=0,_int=0,_pass=0;
    alerts.forEach(function(a){
      const t=_computeAlertTier(a);
      if(t==='ready')_conv++;
      else if(t==='on-radar'||t==='interesting')_int++;
      else _pass++;
    });
    const _ps='flex:1;border-radius:9px;border:1px solid;padding:8px 4px;text-align:center;';
    headlineEl.style.display='block';
    headlineEl.innerHTML=''
      +'<div style="display:flex;gap:6px;">'
        +'<div style="'+_ps+'border-color:rgba(22,163,74,.35);background:rgba(22,163,74,.08);">'
          +'<div class="t-display-num" style="color:var(--grn);">'+_conv+'</div>'
          +'<div style="font-size:8px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--grn);margin-top:3px;">High Conviction</div>'
        +'</div>'
        +'<div style="'+_ps+'border-color:rgba(217,119,6,.35);background:rgba(217,119,6,.08);">'
          +'<div class="t-display-num" style="color:var(--gld);">'+_int+'</div>'
          +'<div style="font-size:8px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--gld);margin-top:3px;">Interest</div>'
        +'</div>'
        +'<div style="'+_ps+'border-color:var(--bdr);background:var(--sur2);">'
          +'<div class="t-display-num" style="color:var(--mut);">'+_pass+'</div>'
          +'<div style="font-size:8px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;color:var(--mut);margin-top:3px;">Pass</div>'
        +'</div>'
      +'</div>';
  }

  const todayStr=td();

  if(document.body.classList.contains('ui-new')){
    _nuRenderAlerts(alertEl,alerts,todayStr,races);
    rvTodayCard();
    return;
  }

  const _runTodayCollapsed=localStorage.getItem('rp-running-today-collapsed')==='1';
  alertEl.innerHTML='<div class="t-alert-pur">'
    +'<div class="t-wl-hdr" onclick="_toggleRunningToday()" style="cursor:pointer;user-select:none;">'
      +'<div style="display:flex;align-items:center;gap:7px;">'
        +'<div class="t-alert-lbl-pur">Running Today</div>'
        +'<span style="font-size:11px;color:var(--mut);">'+alerts.length+' horse'+(alerts.length!==1?'s':'')+'</span>'
      +'</div>'
      +'<div style="display:flex;align-items:center;gap:6px;">'
        +'<button onclick="event.stopPropagation();shareWatchlistAlerts()" class="t-pdf-btn" style="display:flex;align-items:center;gap:5px;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>Share</button>'
        +'<span id="t-running-chevron" style="font-size:16px;color:var(--mut);transition:transform .2s;display:inline-block;transform:rotate('+(_runTodayCollapsed?'-90':'0')+'deg);">⌄</span>'
      +'</div>'
    +'</div>'
    +'<div id="t-running-today-list" style="display:'+(_runTodayCollapsed?'none':'block')+';">'
    +alerts.map(function(a,_nuIdx){
      const wid=(a.wlEntry&&a.wlEntry.id)?a.wlEntry.id:'';
      const alreadyReviewed=(D.reviews||[]).some(function(r){
        return r.profileId===wid&&r.date===todayStr;
      });
      const _existingReview=_wlReviewFor(wid,todayStr);
      const _hasOR=a.or&&a.or>0,_hasMR=a.mr&&a.mr>0;
      const edgeBadge=(_hasOR||_hasMR)
        ?'<span class="t-edge-badge" style="margin-left:7px;">'
          +(_hasMR?'MR '+a.mr:'MR —')
          +' · '
          +(_hasOR?'OR '+a.or:'OR —')
          +(a.edge>0?' · <span style="color:#4ade80;font-weight:800;">+'+a.edge+'</span>':'')
          +'</span>'
        :'';
      const ri=a.resultInfo;
      // Fallback: if API hasn't returned a result yet, check the user's logged bet for this horse today
      const _loggedBet=(D.bets||[]).find(function(b){
        return (b.horse||'').toLowerCase().trim()===(a.horse||'').toLowerCase().trim()
          && b.date===todayStr
          && b.result && b.result!=='pending';
      });
      const _riOrBet=ri||((_loggedBet)?{result:_loggedBet.result,position:_loggedBet.result==='win'?'1':''}:null);
      const finishBadge=_riOrBet
        ?'<span style="font-size:10px;font-weight:800;letter-spacing:.04em;padding:2px 8px;border-radius:6px;margin-left:5px;'
          +(_riOrBet.result==='win'?'background:rgba(22,163,74,.15);color:var(--grn);':_riOrBet.result==='place'?'background:rgba(217,119,6,.15);color:var(--gld);':'background:rgba(220,38,38,.12);color:var(--red);')
          +'">'+(_riOrBet.position?'Finished '+ordinal(_riOrBet.position):(_riOrBet.result||'').toUpperCase())+'</span>'
        :'';
      // Don't show review button if the watchlist entry was created today (just added)
      const addedToday=a.wlEntry&&a.wlEntry.createdAt&&new Date(a.wlEntry.createdAt).toISOString().slice(0,10)===todayStr;
      // Only show review button once the race has a result or the time has passed
      const raceMinsPast=_nuRaceMinsPast(a.time,a.course);
      const reviewedInline=alreadyReviewed?'<span class="t-reviewed-inline">✓ Reviewed</span>':'';
      const reviewBtn=alreadyReviewed
        ?''
        :addedToday?''
        :(_riOrBet||raceMinsPast)
          ?'<button data-wlid="'+wid+'" data-horse="'+a.horse+'" data-course="'+a.course+'" data-time="'+a.time+'" data-race="'+(a.raceName||'')+'" data-dist="'+(a.raceDist||'')+'" data-going="'+(a.raceGoing||'')+'" data-class="'+(a.raceClass||'')+'"'
            +(_riOrBet?' data-result="'+_riOrBet.result+'" data-pos="'+(_riOrBet.position||'')+'"':'')
            +(ri&&ri.beatenDistance?' data-beaten="'+(ri.beatenDistance||'')+'"':'')
            +(ri&&ri.sp?' data-sp="'+(ri.sp||'')+'"':'')
            +' class="t-wl-review-btn t-review-btn"'+(ri?' style="background:rgba(22,163,74,.12);border-color:rgba(22,163,74,.35);color:var(--grn);"':'')+'>'
            +(ri?'✓ Confirm Review':'Review ✍️')+'</button>'
          :'';
      // Reason badge — shows why this horse is logged
      const _REASON_META={
        'eye-catcher':  {label:'Eye-Catcher', col:'#a78bfa'},
        'future-target':{label:'Future Target',col:'#34d399'},
        'trainer-intel':{label:'Trainer Intel',col:'#38bdf8'},
        'form-study':   {label:'Form Study',  col:'#f59e0b'},
        'tip-source':   {label:'Tip Source',  col:'#fb7185'},
      };
      const _rm=_REASON_META[a.wlEntry&&a.wlEntry.reason]||null;
      const reasonBadge=_rm
        ?'<span style="font-size:9px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:2px 7px;border-radius:5px;background:'+_rm.col+'18;border:1px solid '+_rm.col+'35;color:'+_rm.col+';">'+_rm.label+'</span>'
        :'';
      // Race meta: time · course only (no race name)
      const raceMeta=[a.time,a.course].filter(Boolean).join(' · ');
      // Derive race type from name + explicit class number
      const _rn2=a.raceName||'';
      const _rc=String(a.raceClass||'').trim().replace(/^class\s*/i,'');
      // Race type — from race name only, never conflated with class number
      let raceType='';
      if(/\bGroup\s*1\b|\bGr(ade)?\s*1\b|\bG1\b/i.test(_rn2))raceType='G1';
      else if(/\bGroup\s*2\b|\bGr(ade)?\s*2\b|\bG2\b/i.test(_rn2))raceType='G2';
      else if(/\bGroup\s*3\b|\bGr(ade)?\s*3\b|\bG3\b/i.test(_rn2))raceType='G3';
      else if(/\bListed\b/i.test(_rn2))raceType='Listed';
      else if(/\bHandicap\b|\bHcap\b|H'cap/i.test(_rn2))raceType='Handicap';
      else if(/\bNovice\b/i.test(_rn2))raceType='Novice';
      else if(/\bMaiden\b/i.test(_rn2))raceType='Maiden';
      else if(/\bChase\b/i.test(_rn2))raceType='Chase';
      else if(/\bHurdle\b/i.test(_rn2))raceType='Hurdle';
      // Class number always shown separately when available
      const raceClassLabel=_rc?'C'+_rc:'';
      // ── Conditions suitability chips ─────────────────────────────────────────
      const _wle=a.wlEntry||{};
      const _goingPrefs=Array.isArray(_wle.goingPrefs)?_wle.goingPrefs:[];
      const _goingPoor=_wle._goingPoor||{};
      const _distanceWins=Array.isArray(_wle.distanceWins)?_wle.distanceWins:[];
      const _distancePref=(_wle.distancePref||'').trim();
      const _raceGoing=(a.raceGoing||'').trim();
      const _raceDist=(a.raceDist||'').trim();

      // Normalise for loose matching (e.g. "Good to Firm" ≈ "Good To Firm")
      function _normGoing(g){return(g||'').toLowerCase().replace(/\s+/g,' ').trim();}
      function _distMatch(a,b){return(a||'').toLowerCase().replace(/\s/g,'')===(b||'').toLowerCase().replace(/\s/g,'');}

      // Going suitability
      let goingChipStyle='';
      let goingLabel=_raceGoing;
      let goingIcon='';
      if(_raceGoing&&(_goingPrefs.length||Object.keys(_goingPoor).length)){
        const suitsGoing=_goingPrefs.some(function(g){return _normGoing(g)===_normGoing(_raceGoing);});
        const poorCount=_goingPoor[_raceGoing]||_goingPoor[Object.keys(_goingPoor).find(function(k){return _normGoing(k)===_normGoing(_raceGoing);})||'']||0;
        if(suitsGoing){
          goingChipStyle='background:rgba(22,163,74,.12);border-color:rgba(22,163,74,.35);color:var(--grn);';
          goingIcon='✓ ';
        } else if(poorCount>=2){
          goingChipStyle='background:rgba(220,38,38,.1);border-color:rgba(220,38,38,.3);color:var(--red);';
          goingIcon='✗ ';
        } else if(poorCount===1){
          goingChipStyle='background:rgba(234,88,12,.1);border-color:rgba(234,88,12,.3);color:var(--ora);';
          goingIcon='? ';
        }
      }

      // Distance suitability
      let distChipStyle='';
      let distIcon='';
      if(_raceDist&&(_distancePref||_distanceWins.length)){
        const suitsDistPref=_distancePref&&_distMatch(_distancePref,_raceDist);
        const suitsDistWins=_distanceWins.some(function(d){return _distMatch(d,_raceDist);});
        if(suitsDistPref||suitsDistWins){
          distChipStyle='background:rgba(22,163,74,.12);border-color:rgba(22,163,74,.35);color:var(--grn);';
          distIcon='✓ ';
        }
      }

      // Class suitability
      const _classPref=(_wle.classPref||'').trim();
      let classChipStyle='';
      let classIcon='';
      const _fits=_classFits(_classPref,a.raceName,a.raceClass);
      if(_fits===true){
        classChipStyle='background:rgba(22,163,74,.12);border-color:rgba(22,163,74,.35);color:var(--grn);';
        classIcon='✓ ';
      } else if(_fits===false){
        classChipStyle='background:rgba(220,38,38,.1);border-color:rgba(220,38,38,.3);color:var(--red);';
        classIcon='✗ ';
      }

      // ── Match score ──────────────────────────────────────────────────────────
      const _conditions=[];
      if(_goingPrefs.length&&_raceGoing){
        const suitsG=_goingPrefs.some(function(g){return _normGoing(g)===_normGoing(_raceGoing);});
        _conditions.push({label:'Going',ok:suitsG});
      }
      if((_distancePref||_distanceWins.length)&&_raceDist){
        const suitsD=(_distancePref&&_distMatch(_distancePref,_raceDist))||_distanceWins.some(function(d){return _distMatch(d,_raceDist);});
        _conditions.push({label:'Distance',ok:suitsD});
      }
      if(_fits!==null){
        _conditions.push({label:'Class',ok:_fits});
      }
      if(a.mr&&a.or){
        _conditions.push({label:'My Mark',ok:a.edge>0});
      }
      const _matched=_conditions.filter(function(c){return c.ok;}).length;
      const _total=_conditions.length;
      const _pct=_total?Math.round((_matched/_total)*100):0;

      const matchBadge='';

      const chipBase='font-size:10px;font-weight:600;padding:1px 6px;border-radius:4px;border:1px solid var(--bdr);background:rgba(255,255,255,.06);color:var(--mut);';
      // Icons after the word
      const chipGoing=_raceGoing
        ?'<span style="'+chipBase+(goingChipStyle||'')+'" title="Going">'+_raceGoing+(goingIcon?'<span style="margin-left:3px;">'+goingIcon.trim()+'</span>':'')+'</span>'
        :'';
      const chipDist=_raceDist
        ?'<span style="'+chipBase+(distChipStyle||'')+'" title="Distance">'+_raceDist+(distIcon?'<span style="margin-left:3px;">'+distIcon.trim()+'</span>':'')+'</span>'
        :'';
      const chipClass=raceType
        ?'<span style="'+chipBase+(classChipStyle||'')+'">'+raceType+(classIcon?'<span style="margin-left:3px;">'+classIcon.trim()+'</span>':'')+'</span>'
        :'';
      const chipClassNum=raceClassLabel
        ?'<span style="'+chipBase+'">'+raceClassLabel+'</span>'
        :'';
      const detailLine=(chipClassNum||chipClass||chipGoing||chipDist)
        ?'<div style="display:flex;align-items:center;flex-wrap:wrap;gap:4px;margin-top:3px;">'
          +chipClassNum+chipClass+chipGoing+chipDist
          +'</div>'
        :'';
      // Ideal conditions summary under jockey
      const jockeyLine=(a.jockey||a.trainer)?'<div class="t-muted" style="font-size:13px;margin-top:2px;">'+(a.jockey?'J: '+fmtJockey(a.jockey):'')+((a.jockey&&a.trainer)?' · ':'')+( a.trainer?'T: '+a.trainer:'')+'</div>':'';
      // Primary action: review (if available/past) or race (if upcoming)
      const primaryBtn=reviewBtn
        ?reviewBtn
        :'<button data-course="'+a.course+'" data-time="'+a.time+'" data-horse="'+a.horse+'" class="t-wl-race-btn t-race-btn">'
          +'<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M17 11c.34 1.76.52 3.51.52 5.26 0 .79-.04 1.57-.11 2.35"/><path d="M3.52 16.26A14.26 14.26 0 0 1 3 11"/><path d="M13 3c-2.76 0-5.52.84-7 2.52"/><path d="M13 3c2.76 0 5.52.84 7 2.52"/><path d="M7 16.95a10 10 0 0 0 6 0"/><circle cx="13" cy="9" r="2"/></svg>'
          +' Racecard'
        +'</button>';
      const profileClick=wid?'window._wlProfileSource=\'today\';openWLProfile(\''+wid+'\');':'';
      const _escAttr=function(s){return(s+'').replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'&quot;');};
      const _hn=_escAttr(a.horse);
      const _co=_escAttr(a.course||'');
      const _ti=a.time||'';
      const _jk=_escAttr(a.jockey||'');
      const _tr=_escAttr(a.trainer||'');
      const _rn=_escAttr(a.raceName||'');
      // ── Review data attributes (shared by both mode review buttons) ──────────
      const _reviewDataAttrs=''
        +' data-wlid="'+wid+'"'
        +' data-horse="'+a.horse.replace(/"/g,'&quot;')+'"'
        +' data-course="'+(a.course||'').replace(/"/g,'&quot;')+'"'
        +' data-time="'+(a.time||'')+'"'
        +' data-race="'+(a.raceName||'').replace(/"/g,'&quot;')+'"'
        +' data-dist="'+(_raceDist||'')+'"'
        +' data-going="'+(a.raceGoing||'')+'"'
        +' data-class="'+(a.raceClass||'')+'"'
        +(_riOrBet?' data-result="'+_riOrBet.result+'" data-pos="'+(_riOrBet.position||'')+'"':'')
        +(ri&&ri.beatenDistance?' data-beaten="'+(ri.beatenDistance||'')+'"':'')
        +(ri&&ri.sp?' data-sp="'+(ri.sp||'')+'"':'');

      const _selId='tsel_'+(a.horse+a.time).replace(/[^a-zA-Z0-9]/g,'_');
      const _isSelected=_todaySelected.has(_selId);
      const _cbBtn=_todaySelectMode
        ?'<button id="'+_selId+'" onclick="event.stopPropagation();_todayToggleSelect(\''+_selId+'\')" style="background:none;border:none;cursor:pointer;padding:0;flex-shrink:0;line-height:0;margin-top:3px;">'+(_isSelected?_SVG_CHECK_SQUARE:_SVG_SQUARE)+'</button>'
        :'';

      // ════════════════════════════════════════════════════════════════
      // WATCHING MODE — study & racecard focus, sorted by time
      // ════════════════════════════════════════════════════════════════
      if(_todayMode==='watching'){
        const _tier=_computeAlertTier(a);
        const _tc=_TIER_CFG[_tier]||_TIER_CFG['watching'];
        const watchingRaceMeta=[a.time,a.course,_raceDist].filter(Boolean).join(' · ');

        // Condition comparison table: Race vs Horse ideal
        const _condResult=(function(){
          const rows=[];
          var _met=0,_total=0;
          const _mkRow=function(label,raceVal,idealVal,ok,note){
            if(ok===true||ok===false){_total++;if(ok===true)_met++;}
            const dot='<span style="width:7px;height:7px;border-radius:50%;flex-shrink:0;display:inline-block;background:'+(ok===true?'var(--grn)':ok===false?'var(--gld)':'var(--bdr)')+';margin-top:1px;"></span>';
            return'<div style="display:grid;grid-template-columns:52px 1fr 1fr 10px;gap:6px;align-items:start;padding:4px 0;border-bottom:1px solid var(--bdr);">'
              +'<span style="font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);padding-top:1px;">'+label+'</span>'
              +'<span style="font-size:12px;font-weight:600;color:var(--txt);">'+(raceVal||'—')+(note?'<div style="font-size:9px;color:var(--mut);margin-top:1px;">'+note+'</div>':'')+'</span>'
              +'<span style="font-size:12px;color:var(--mut);">'+(idealVal||'Any')+'</span>'
              +dot
            +'</div>';
          };

          // Shared helpers & review lookup
          const _hReviews=(D.reviews||[]).filter(function(r){return r.profileId===wid;});
          const _NC=['1','2','3','4','5','6','7'];
          const _GOING_SCALE=['Firm','Good to Firm','Good','Good to Soft','Soft','Heavy'];
          const _normG=function(g){return(g||'').toLowerCase().replace(/\s+/g,' ').trim();};
          const _goingIdx=function(g){return _GOING_SCALE.findIndex(function(s){return _normG(s)===_normG(g);});};
          const _VALID_G=['firm','good to firm','good','good to soft','soft','heavy'];
          const _distToF=function(d){
            if(!d)return null;
            const s=d.replace(/\s/g,'').toLowerCase();
            var f=0;
            const mM=s.match(/(\d+(?:\.\d+)?)m/);const fM=s.match(/(\d+(?:\.\d+)?)f/);const yM=s.match(/(\d+)y/);
            if(mM)f+=parseFloat(mM[1])*8;if(fM)f+=parseFloat(fM[1]);if(yM)f+=parseFloat(yM[1])/220;
            return f>0?f:null;
          };
          const _fToStr=function(f){
            const m=Math.floor(f/8);const rem=Math.round((f%8)*10)/10;
            return m>0?(m+'m'+(rem>0?rem+'f':'')):(Math.round(f*10)/10+'f');
          };

          // ── Going ─────────────────────────────────────────────────────────────
          {
            const _getG=function(r){return r.groundConditions||r.going||r.raceGoing||'';};
            const _goingRvws=_hReviews.filter(function(r){return _VALID_G.includes(_normG(_getG(r)));});
            const _goodG=_goingRvws.filter(function(r){return r.result==='win'||r.result==='place';});
            const _badG=_goingRvws.filter(function(r){return r.result==='unplaced';});
            var _goingLabel=null,_goingOk=null,_goingNote='';
            if(_goingRvws.length){
              const _goodIs=_goodG.map(function(r){return _goingIdx(_getG(r));}).filter(function(i){return i>-1;});
              const _badIs=_badG.map(function(r){return _goingIdx(_getG(r));}).filter(function(i){return i>-1;});
              if(_goodIs.length){
                const _minI=Math.min.apply(null,_goodIs),_maxI=Math.max.apply(null,_goodIs);
                const _tol=_goodIs.length>1?1:0;
                const _tolMin=Math.max(0,_minI-_tol),_tolMax=Math.min(_GOING_SCALE.length-1,_maxI+_tol);
                const _rangeStr=_GOING_SCALE[_minI]+(_minI<_maxI?' – '+_GOING_SCALE[_maxI]:'');
                _goingLabel=_rangeStr+(_goingRvws.length>1?' ('+_goingRvws.length+' runs)':'');
                if(_raceGoing){
                  const _tI=_goingIdx(_raceGoing);
                  _goingOk=_tI>=_tolMin&&_tI<=_tolMax;
                  if(!_goingOk&&_badIs.includes(_tI)){
                    // Only flag if pattern is clear: 2+ poor runs, or 1 poor run with significant beaten distance
                    const _badAtToday=_badG.filter(function(r){return _goingIdx(_getG(r))===_tI;});
                    const _maxBeaten=Math.max.apply(null,_badAtToday.map(function(r){return parseFloat(r.beatenDistance)||0;}));
                    if(_badAtToday.length>=2||_maxBeaten>5)_goingNote=_badAtToday.length>=2?'Unplaced '+_badAtToday.length+'x on this going':'Beaten '+_maxBeaten+'L on this ground';
                  }
                }
              } else if(_badIs.length){
                const _badGs=[...new Set(_badG.map(function(r){return _getG(r);}))].join(', ');
                _goingLabel='Unproven — poor on: '+_badGs;
                if(_raceGoing){const _tI=_goingIdx(_raceGoing);_goingOk=_badIs.includes(_tI)?false:null;}
              }
            }
            // Fall back to manual going prefs
            if(!_goingLabel){
              const _cleanPrefs=(_goingPrefs||[]).filter(function(g){return _VALID_G.includes(_normG(g));});
              if(_cleanPrefs.length){
                const _pIs=_cleanPrefs.map(_goingIdx).filter(function(i){return i>-1;});
                if(_pIs.length){
                  const _minI=Math.min.apply(null,_pIs),_maxI=Math.max.apply(null,_pIs);
                  const _softI=Math.min(_maxI+1,_GOING_SCALE.length-1);
                  _goingLabel=_cleanPrefs.slice(0,2).join(', ')+(_softI>_maxI?' ('+_GOING_SCALE[_softI]+' OK)':'');
                  if(_raceGoing){const _tI=_goingIdx(_raceGoing);_goingOk=_tI>=_minI&&_tI<=_softI;}
                }
              }
            }
            rows.push(_mkRow('Going',_raceGoing,_goingLabel,_goingOk,_goingNote));
          }

          // ── Distance ──────────────────────────────────────────────────────────
          {
            const _getD=function(r){return r.distance||r.raceDist||'';};
            const _distRvws=_hReviews.filter(function(r){return _distToF(_getD(r))!==null;});
            const _goodD=_distRvws.filter(function(r){return r.result==='win'||r.result==='place';});
            const _badD=_distRvws.filter(function(r){return r.result==='unplaced';});
            var _distLabel=null,_distOk=null,_distNote='';
            if(_distRvws.length){
              const _goodFs=_goodD.map(function(r){return _distToF(_getD(r));}).filter(Boolean);
              const _badFs=_badD.map(function(r){return _distToF(_getD(r));}).filter(Boolean);
              if(_goodFs.length){
                const _minF=Math.min.apply(null,_goodFs),_maxF=Math.max.apply(null,_goodFs);
                const _tol=_minF<8?1:_minF<16?2:4;
                const _tolMin=Math.max(_minF-_tol,1),_tolMax=_maxF+_tol;
                const _rStr=_minF===_maxF?_fToStr(_minF):_fToStr(_minF)+'–'+_fToStr(_maxF);
                _distLabel=_rStr+(_distRvws.length>1?' ('+_distRvws.length+' runs)':'');
                if(_raceDist){
                  const _tF=_distToF(_raceDist);
                  if(_tF!==null){
                    _distOk=_tF>=_tolMin&&_tF<=_tolMax;
                    if(!_distOk){
                      // Check beaten distances at this trip from poor runs
                      const _bl=_badD.filter(function(r){const f=_distToF(_getD(r));return f!==null&&Math.abs(f-_tF)<_tol+1;})
                        .map(function(r){return parseFloat(r.beatenDistance);}).filter(function(n){return !isNaN(n)&&n>0;});
                      if(_bl.length){const _avg=(_bl.reduce(function(a,b){return a+b;},0)/_bl.length).toFixed(1);_distNote='Avg beaten '+_avg+'L at this trip';}
                    }
                  }
                }
              } else if(_badFs.length){
                const _badStrs=[...new Set(_badD.map(function(r){return _getD(r);}))].join(', ');
                _distLabel='Unproven — poor at: '+_badStrs;
                if(_raceDist){const _tF=_distToF(_raceDist);_distOk=_tF!==null&&_badFs.some(function(f){return Math.abs(f-_tF)<2;})?false:null;}
              }
            }
            // Fall back to manual prefs
            if(!_distLabel){
              const _srcFs=[_distancePref,..._distanceWins].filter(Boolean).map(_distToF).filter(Boolean);
              if(_srcFs.length){
                const _minF=Math.min.apply(null,_srcFs)-1,_maxF=Math.max.apply(null,_srcFs)+2;
                _distLabel=_fToStr(Math.max(_minF,1))+'–'+_fToStr(_maxF);
                if(_raceDist){const _tF=_distToF(_raceDist);_distOk=_tF!=null&&_tF>=_minF&&_tF<=_maxF;}
              } else if(_distancePref){
                _distLabel=_distancePref;
                if(_raceDist)_distOk=_distMatch(_distancePref,_raceDist);
              }
            }
            rows.push(_mkRow('Dist',_raceDist,_distLabel,_distOk,_distNote));
          }

          // ── Class ─────────────────────────────────────────────────────────────
          {
            const _wpR=_hReviews.filter(function(r){return r.result==='win'||r.result==='place';});
            const _winC=_wpR.map(function(r){return(r.raceClass||'').trim();}).filter(function(c){return _NC.indexOf(c)>-1;});
            var _idealClassLabel=null,_classOk=null,_stepUp=false;
            if(_winC.length){
              const _nums=_winC.map(Number).sort(function(a,b){return a-b;});
              const _best=_nums[0],_worst=_nums[_nums.length-1];
              const _allC=_hReviews.map(function(r){return parseInt(r.raceClass||'');}).filter(function(n){return !isNaN(n);});
              const _higher=_allC.some(function(n){return n<_best;});
              const _ceil=_higher&&_best>1?_best-1:_best;
              const _stepCeil=!_higher&&_best>1?_best-1:_ceil;
              _idealClassLabel='Class '+_stepCeil+(_stepCeil<_worst?'–'+_worst:'+')+(_stepCeil<_best?' ↑':'');
              const _todayNum=parseInt(_rc)||parseInt((raceType||'').replace(/[^0-9]/g,''));
              if(!isNaN(_todayNum)){_classOk=_todayNum>=_stepCeil&&_todayNum<=_worst+1;_stepUp=_todayNum<_best;}
            } else if(_classPref){
              _idealClassLabel=_classPref;
              _classOk=_fits;
            }
            const _classToday=(_rc?'C'+_rc+(raceType?' · '+raceType:''):raceType)||'—';
            const _classRow=_mkRow('Class',_classToday,_idealClassLabel,_classOk);
            rows.push(_stepUp?_classRow.replace('</div>','<div style="font-size:9px;color:var(--gld);margin-top:1px;">Step up ↑</div></div>'):_classRow);
          }

          // ── Mark (only when MR+OR both set) ───────────────────────────────────
          if(a.mr&&a.or){
            const ok=a.edge>0;
            rows.push(_mkRow('Mark',(a.edge>0?'+':'')+a.edge+' edge','My '+a.mr+' vs OR '+a.or,ok));
          }
          const html='<div style="margin-bottom:8px;">'
            +'<div style="display:grid;grid-template-columns:52px 1fr 1fr 10px;gap:6px;margin-bottom:4px;">'
              +'<span></span>'
              +'<span style="font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);">Today</span>'
              +'<span style="font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);">Horse Wants</span>'
              +'<span></span>'
            +'</div>'
            +rows.join('')
          +'</div>';
          return{html:html,met:_met,total:_total};
        })();
        const _condRows=_condResult?_condResult.html:'';
        const _condMet=_condResult?_condResult.met:0;
        const _condTotal=_condResult?_condResult.total:0;
        const matchBadge=_condTotal>=2?(function(){
          const allGood=_condMet===_condTotal;
          const someGood=_condMet>0;
          const bg=allGood?'rgba(22,163,74,.12)':someGood?'rgba(217,119,6,.12)':'rgba(220,38,38,.1)';
          const col=allGood?'var(--grn)':someGood?'var(--gld)':'var(--red)';
          const bdr=allGood?'rgba(22,163,74,.35)':someGood?'rgba(217,119,6,.35)':'rgba(220,38,38,.3)';
          const pct=Math.round((_condMet/_condTotal)*100);
          return'<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;">'
            +'<span style="font-size:9px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;padding:3px 8px;border-radius:5px;background:'+bg+';color:'+col+';border:1px solid '+bdr+';">'+_condMet+'/'+_condTotal+' CONDITIONS MATCHED</span>'
            +'<span style="font-size:11px;font-weight:800;color:'+col+';">'+pct+'%</span>'
          +'</div>';
        })():'';

        const watchCard='<div id="tcard_'+_selId+'" data-tier-border="'+_tc.border+'" class="t-alert-row-pur" style="border-color:'+(_isSelected?'#F5A623':_tc.border)+';background:'+_tc.bg+';">'
          +'<div class="t-flex-info"'+(profileClick?' onclick="'+profileClick+'" style="cursor:pointer;"':'')+'>'
            // Top: checkbox (if select mode) + horse name + tier badge
            +'<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:6px;">'
              +_cbBtn
              +'<div style="flex:1;min-width:0;display:flex;align-items:flex-start;gap:8px;">'
                +(a.silkUrl?'<img src="'+a.silkUrl+'" alt="" width="52" height="52" style="object-fit:contain;flex-shrink:0;margin-top:2px;" onerror="this.style.display=\'none\'">':'')
                +'<div style="flex:1;min-width:0;">'
                +(reasonBadge?'<div style="margin-bottom:5px;">'+reasonBadge+'</div>':'')
                +'<span class="t-horse-name">'+a.horse+'</span>'
                +'<div class="t-muted" style="font-size:13px;margin-top:2px;">'+watchingRaceMeta+'</div>'
              +'</div>'
              +'</div>'
              +'<span style="font-size:8px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:4px 8px;border-radius:6px;border:1px solid '+_tc.border+';color:'+_tc.text+';white-space:nowrap;flex-shrink:0;margin-top:4px;">'+_tc.label+'</span>'
            +'</div>'
            // Match badge
            +(matchBadge?'<div style="margin-bottom:8px;">'+matchBadge+'</div>':'')
            // Bullet-dot condition rows
            +(_condRows?'<div style="margin-bottom:8px;">'+_condRows+'</div>':'')
            // Jockey
            +(a.jockey?'<div class="t-muted" style="font-size:12px;margin-bottom:6px;">J: '+fmtJockey(a.jockey)+'</div>':'')
            // OR update alert
            +(a.orUpdated?'<div style="font-size:12px;color:var(--gld);margin-bottom:8px;">OR updated: '+(a.orPrev?a.orPrev+' → ':'')+a.orUpdated+'</div>':'')
            // 3-col action grid (stacked icon + label, matching JSX)
            +'<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:4px;">'
              +'<button onclick="event.stopPropagation();_todayOpenRacecard(\''+_co+'\',\''+_ti+'\',\''+_hn+'\')" style="padding:9px 4px;font-size:11px;font-weight:600;background:var(--sur2);color:var(--txt);border:1px solid var(--bdr);border-radius:8px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;line-height:1.2;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>Racecard</button>'
              +'<button onclick="event.stopPropagation();openBetFlow(null,\''+_hn+'\',\''+_co+'\',\''+_ti+'\',\''+_jk+'\',\''+_tr+'\',\''+_rn+'\')" style="padding:9px 4px;font-size:11px;font-weight:600;background:var(--sur2);color:var(--txt);border:1px solid var(--bdr);border-radius:8px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;line-height:1.2;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>Place Bet</button>'
              +'<button onclick="event.stopPropagation();(function(){_todaySelected.clear();_todaySelected.add(\''+_selId+'\');_todayShareSelected();})()" style="padding:9px 4px;font-size:11px;font-weight:600;background:var(--sur2);color:var(--txt);border:1px solid var(--bdr);border-radius:8px;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;line-height:1.2;"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>Share</button>'
            +'</div>'
          +'</div>'
        +'</div>';
        return watchCard;
      }

      // ════════════════════════════════════════════════════════════════
      // REVIEWING MODE — outcome & review focus, unreviewed first
      // ════════════════════════════════════════════════════════════════
      const posNum=_riOrBet&&_riOrBet.position?parseInt(_riOrBet.position)||0:0;
      const ranWell=posNum>=1&&posNum<=3||(_riOrBet&&(_riOrBet.result==='win'||_riOrBet.result==='place'));
      let outcomeText='',outcomeCol='var(--mut)';
      if(_riOrBet&&_hasMR&&_hasOR){
        if(a.edge>0&&ranWell){outcomeText='Value confirmed — ran to the rating';outcomeCol='var(--grn)';}
        else if(a.edge>0&&!ranWell){outcomeText='Underperformed the rating gap';outcomeCol='var(--red)';}
        else if(a.edge<=0&&ranWell){outcomeText='Ran above OR — reassess MR upward';outcomeCol='var(--blu)';}
        else{outcomeText='Ran to OR expectation';outcomeCol='var(--mut)';}
      } else if(raceMinsPast&&!_riOrBet){
        outcomeText='Awaiting result';outcomeCol='var(--mut)';
      }

      const reviewingCTA=alreadyReviewed
        ?'<button'+_reviewDataAttrs+(_existingReview?' data-review-id="'+_existingReview.id+'"':'')+' class="t-wl-review-btn" style="width:100%;padding:7px 0;font-size:12px;font-weight:600;color:var(--mut);background:none;border:none;cursor:pointer;text-decoration:underline;text-align:center;">Logged — tap to edit review</button>'
        :addedToday?''
        :(_riOrBet||raceMinsPast)
          ?'<button'+_reviewDataAttrs+' class="t-wl-review-btn t-review-btn" style="width:100%;display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 0;font-size:13px;">'
            +(_riOrBet?'✓ Confirm Review':'Review ✍️')+'</button>'
          :'<div style="font-size:11px;color:var(--mut);text-align:center;padding:5px 0;">Race not yet run</div>';

      const _revTier=_computeAlertTier(a);
      const _rtc=_TIER_CFG[_revTier]||_TIER_CFG['watching'];
      const reviewCard='<div id="tcard_'+_selId+'" data-tier-border="'+_rtc.border+'" class="t-alert-row-pur" style="border-color:'+(_isSelected?'#F5A623':_rtc.border)+';">'
        +'<div'+(profileClick?' onclick="'+profileClick+'" style="cursor:pointer;"':'')+'>'
          +'<div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:3px;">'
            +_cbBtn
            +(a.silkUrl?'<img src="'+a.silkUrl+'" alt="" width="44" height="44" style="object-fit:contain;flex-shrink:0;" onerror="this.style.display=\'none\'">':'')
            +'<div style="flex:1;min-width:0;display:flex;align-items:center;gap:7px;flex-wrap:wrap;">'
              +'<span class="t-horse-name">'+a.horse+'</span>'
              +(alreadyReviewed?'<span class="t-reviewed-inline">✓ Reviewed</span>':'')
              +finishBadge
            +'</div>'
          +'</div>'
          +'<div class="t-muted" style="font-size:12px;margin-bottom:8px;">'+raceMeta+'</div>'
          +'<div style="display:flex;align-items:stretch;gap:1px;border-radius:8px;overflow:hidden;border:1px solid var(--bdr);margin-bottom:8px;">'
            +'<div style="flex:1;background:var(--sur2);padding:8px 12px;">'
              +'<div style="font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin-bottom:2px;">Finished</div>'
              +'<div class="t-display-num" style="color:var(--txt);">'+(_riOrBet&&_riOrBet.position?ordinal(_riOrBet.position):(_riOrBet&&_riOrBet.result?(_riOrBet.result).toUpperCase():'—'))+'</div>'
            +'</div>'
            +'<div style="width:1px;background:var(--bdr);flex-shrink:0;"></div>'
            +'<div style="flex:1;background:var(--sur2);padding:8px 12px;text-align:right;">'
              +'<div style="font-size:9px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin-bottom:2px;">MR vs OR</div>'
              +'<div class="t-display-num" style="color:'+(_hasMR&&_hasOR?(a.edge>0?'var(--grn)':a.edge<0?'var(--red)':'var(--txt)'):'var(--mut)')+';">'
                +((_hasMR&&_hasOR)?(a.edge>0?'+':'')+a.edge:'—')
              +'</div>'
            +'</div>'
          +'</div>'
          +(outcomeText?'<div style="font-size:13px;font-weight:600;color:'+outcomeCol+';margin-bottom:8px;">'+outcomeText+'</div>':'')
          +reviewingCTA
        +'</div>'
      +'</div>';
      return reviewCard;
    }).join('')
  +'</div>'  // close t-running-today-list
  +'</div>';

  // Schedule push notifications for declared Profiler horses
  if(typeof notifScheduleToday==='function') notifScheduleToday(races, alerts);

  setTimeout(function(){ _wlBindAlertButtons(alertEl); },0);
}

// Delegated click handlers for the review/profile/race buttons inside
// #t-today-alerts — shared by both the old UI's and the new UI's markup,
// since both use the same .t-wl-* classes and data-* attributes.
function _wlBindAlertButtons(alertEl){
  alertEl.querySelectorAll('.t-wl-review-btn').forEach(function(btn){
    btn.addEventListener('click',function(ev){
      ev.stopPropagation();
      // Already-reviewed state carries the existing review's id — editing
      // it must update that record, never create another one alongside it.
      const _reviewId=btn.getAttribute('data-review-id');
      if(_reviewId&&typeof openWLEditReview==='function'){
        openWLEditReview(_reviewId);
        return;
      }
      openWLPostRaceReview(
        btn.getAttribute('data-wlid'),
        btn.getAttribute('data-horse'),
        btn.getAttribute('data-course'),
        btn.getAttribute('data-time'),
        btn.getAttribute('data-race'),
        btn.getAttribute('data-dist')||'',
        btn.getAttribute('data-going')||'',
        btn.getAttribute('data-class')||'',
        btn.getAttribute('data-result')||'',
        btn.getAttribute('data-pos')||'',
        btn.getAttribute('data-beaten')||'',
        btn.getAttribute('data-sp')||''
      );
    });
  });
  alertEl.querySelectorAll('.t-wl-profile-btn').forEach(function(btn){
    btn.addEventListener('click',function(ev){
      ev.stopPropagation();
      var id=btn.getAttribute('data-wlid');if(id){window._wlProfileSource='today';openWLProfile(id);}
    });
  });
  alertEl.querySelectorAll('.t-wl-race-btn').forEach(function(btn){
    btn.addEventListener('click',function(ev){
      ev.stopPropagation();
      _todayOpenRacecard(btn.getAttribute('data-course'),btn.getAttribute('data-time')||'',btn.getAttribute('data-horse')||'');
    });
  });
  _todayRestoreCheckboxes();
}

// ── WATCHLIST SHARE ──
// Builds the same share text shareWatchlistAlerts() always has, for an
// arbitrary subset of alerts (used by the new UI's per-ticket and
// tick-to-share flows, as well as the full-list share below).
function _shareAlertsCore(list,titlePrefix){
  if(!list||!list.length)return;
  const today=new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
  const lines=list.map(function(a){
    const meta=[a.time,a.course,a.raceName].filter(Boolean).join(' · ');
    const edge=a.edge>0?' [MR '+a.mr+' OR '+a.or+' +'+a.edge+']':'';
    return a.horse.toUpperCase()+edge+'\n   '+meta+(a.jockey?'\n   J: '+a.jockey:'');
  });
  const prefix=titlePrefix||'My Tracker Alerts';
  const text='Racing Puzzle — '+(titlePrefix?titlePrefix:'Tracker Alerts')+'\n'+today+'\n\n'+lines.join('\n\n');
  if(navigator.share){
    navigator.share({title:prefix+' — '+today,text:text}).catch(function(){});
  } else if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){
      if(typeof flash==='function')flash('Copied to clipboard');
      else if(typeof _todayShowToast==='function')_todayShowToast('Copied to clipboard');
    }).catch(function(){
      alert(text);
    });
  } else {
    alert(text);
  }
}
function shareWatchlistAlerts(){
  const alerts=window._wlAlerts||[];
  if(!alerts.length){alert('No watchlist horses running today.');return;}
  _shareAlertsCore(alerts);
}

// ── WATCHLIST PDF EXPORT ──
function generateWatchlistPDF(){
  const alerts=window._wlAlerts||[];
  if(!alerts.length){alert('No watchlist horses running today.');return;}

  function _buildPDF(){
    const {jsPDF}=window.jspdf;
    const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
    const PW=210,PH=297,M=12,CW=PW-M*2;
    const dateStr=new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});

    // ── Colours ──
    const BLACK=[15,23,36];
    const NAVY=[15,23,36];
    const WHITE=[255,255,255];
    const LGREY=[245,246,248];
    const MGREY=[200,205,215];
    const DGREY=[100,110,130];
    const BLUE=[59,130,246];
    const GREEN=[22,163,74];
    const ORANGE=[234,88,12];
    const PURPLE=[245,158,11]; // matches CLR_WATCH
    const GOLD=[217,119,6];
    const RED=[220,38,38];

    const REASON_COL={
      'eye-catcher':PURPLE,'future-target':ORANGE,
      'trainer-intel':BLUE,'form-study':RED,'tip-source':GOLD
    };
    const REASON_LBL={
      'eye-catcher':'Eye Catcher','future-target':'Future Target',
      'trainer-intel':'Trainer Intel','form-study':'Form Study','tip-source':'Tip Source'
    };

    function sf(...c){doc.setFillColor(...c);}
    function ss(...c){doc.setDrawColor(...c);}
    function st(...c){doc.setTextColor(...c);}
    function rr(x,y,w,h,r,mode){doc.roundedRect(x,y,w,h,r,r,mode||'F');}

    // ── Page background ──
    sf(...LGREY); doc.rect(0,0,PW,PH,'F');

    // ── Header bar ──
    sf(...NAVY); doc.rect(0,0,PW,20,'F');
    doc.setFont('helvetica','bold');
    doc.setFontSize(14);
    st(...WHITE);
    doc.text('Racing Puzzle',M,13);
    doc.setFont('helvetica','normal');
    doc.setFontSize(7);
    st(180,185,195);
    doc.text('Watchlist Briefing',M+36,13);
    doc.setFont('helvetica','normal');
    doc.setFontSize(7);
    st(150,155,170);
    doc.text(dateStr,PW-M,13,{align:'right'});

    // ── Sub-header ──
    sf(...WHITE); rr(M,24,CW,12,2,'F');
    ss(...MGREY); doc.setLineWidth(.2); rr(M,24,CW,12,2,'D');
    doc.setFont('helvetica','bold');
    doc.setFontSize(8);
    st(...NAVY);
    doc.text(alerts.length+' horse'+(alerts.length===1?'':'s')+' from your watchlist running today',M+4,31.5);
    doc.setFont('helvetica','normal');
    doc.setFontSize(7);
    st(...DGREY);
    doc.text('theracingpuzzle.github.io',PW-M-4,31.5,{align:'right'});

    let y=40;

    alerts.forEach(function(a){
      const w=a.wlEntry||{};
      const obs=(w.observations||[]).slice().sort(function(x,z){return(z.date||'').localeCompare(x.date||'');});
      const tgts=w.targets||[];
      const revs=(D.reviews||[]).filter(function(r){return r.profileId===w.id;}).slice().sort(function(x,z){return(z.date||'').localeCompare(x.date||'');});
      const lastRev=revs[0]||null;
      const mr=w.myRating?parseFloat(w.myRating):null;
      const or=w.currentRating?parseFloat(w.currentRating):null;
      const hasObs=obs.length>0;
      const hasTgt=tgts.length>0;
      const hasRev=!!lastRev;
      const hasIntel=!!(w.trainerIntel);

      // Estimate card height
      let ch=28; // header section always
      if(w.reasonNote)ch+=5;
      if(hasObs)ch+=6+(Math.min(obs.length,2)*10);
      if(hasRev)ch+=6+8;
      if(hasTgt)ch+=6+6;
      if(hasIntel)ch+=6+6;
      ch+=4; // bottom padding

      // Page break check
      if(y+ch>PH-14){
        doc.addPage();
        sf(...LGREY); doc.rect(0,0,PW,PH,'F');
        y=14;
      }

      const accentCol=REASON_COL[w.reason||'eye-catcher']||PURPLE;

      // ── Card shadow (simulate) ──
      sf(220,222,228); rr(M+.5,y+.8,CW,ch,2,'F');

      // ── Card background ──
      sf(...WHITE); rr(M,y,CW,ch,2,'F');

      // ── Left accent bar ──
      sf(...accentCol); doc.rect(M,y,2,ch,'F');
      // round the left corners of accent bar
      sf(...accentCol); rr(M,y,3,3,1.5,'F');
      sf(...accentCol); rr(M,y+ch-3,3,3,1.5,'F');

      const TX=M+6, TW=CW-10;
      let cy=y+7;

      // ── Race badge top-right ──
      const raceStr=a.time+(a.course?' · '+a.course:'');
      sf(...LGREY); rr(PW-M-4-doc.getTextWidth(raceStr)*1.8,y+3,doc.getTextWidth(raceStr)+8,5.5,1.5,'F');
      doc.setFont('helvetica','bold');
      doc.setFontSize(7);
      st(...DGREY);
      doc.text(raceStr,PW-M-4,y+7.2,{align:'right'});

      // ── Horse name ──
      doc.setFont('helvetica','bold');
      doc.setFontSize(13);
      st(...BLACK);
      doc.text(a.horse,TX,cy);
      cy+=5;

      // ── Race name ──
      if(a.raceName){
        doc.setFont('helvetica','normal');
        doc.setFontSize(7);
        st(...DGREY);
        doc.text(a.raceName,TX,cy,{maxWidth:TW-40});
        cy+=4;
      }

      // ── Trainer & jockey ──
      const jt=[];
      if(a.jockey)jt.push({lbl:'J: '+fmtJockey(a.jockey),col:GREEN});
      if(w.trainer)jt.push({lbl:'T: '+w.trainer,col:ORANGE});
      if(jt.length){
        let px=TX;
        jt.forEach(function(item){
          doc.setFont('helvetica','normal');
          doc.setFontSize(7.5);
          st(...item.col);
          doc.text(item.lbl,px,cy);
          px+=doc.getTextWidth(item.lbl)+6;
        });
        cy+=5;
      }

      // ── Pills row: reason tag + OR + MR ──
      let px=TX;
      // Reason tag
      const rlbl=REASON_LBL[w.reason]||'Watchlist';
      const rw2=doc.getTextWidth(rlbl)+6;
      doc.setFontSize(6.5);
      doc.setFont('helvetica','bold');
      // background
      doc.setFillColor(accentCol[0],accentCol[1],accentCol[2],.12);
      sf(accentCol[0]+(255-accentCol[0])*.85,accentCol[1]+(255-accentCol[1])*.85,accentCol[2]+(255-accentCol[2])*.85);
      rr(px,cy-3,rw2,5,1.5,'F');
      st(...accentCol);
      doc.text(rlbl,px+3,cy+.5);
      px+=rw2+4;

      if(or){
        const lbl='OR '+or;
        const pw2=doc.getTextWidth(lbl)+6;
        sf(219,234,254); rr(px,cy-3,pw2,5,1.5,'F');
        st(...BLUE); doc.text(lbl,px+3,cy+.5);
        px+=pw2+4;
      }
      if(mr){
        const lbl='MR '+mr;
        const pw2=doc.getTextWidth(lbl)+6;
        sf(254,243,199); rr(px,cy-3,pw2,5,1.5,'F');
        st(...GOLD); doc.text(lbl,px+3,cy+.5);
        px+=pw2+4;
      }
      cy+=6;

      // ── Reason note ──
      if(w.reasonNote){
        doc.setFont('helvetica','italic');
        doc.setFontSize(7);
        st(...DGREY);
        doc.text('"'+w.reasonNote+'"',TX,cy,{maxWidth:TW});
        cy+=5;
      }

      // ── Divider ──
      ss(...MGREY); doc.setLineWidth(.15);
      doc.line(TX,cy,M+CW-4,cy);
      cy+=4;

      // ── Observations ──
      if(hasObs){
        doc.setFont('helvetica','bold');
        doc.setFontSize(6.5);
        st(...NAVY);
        doc.text('OBSERVATIONS ('+obs.length+')',TX,cy);
        cy+=3.5;
        obs.slice(0,2).forEach(function(o){
          const res=o.result||'';
          const rc=res==='win'?GREEN:res==='place'?GOLD:res==='loss'?RED:DGREY;
          const resBg=res==='win'?[220,252,231]:res==='place'?[254,243,199]:res==='loss'?[254,226,226]:[243,244,246];
          // result pill
          doc.setFontSize(6.5);
          doc.setFont('helvetica','bold');
          const rl=(res||'—').toUpperCase();
          const rw3=doc.getTextWidth(rl)+5;
          sf(...resBg); rr(TX,cy-2.5,rw3,4.5,1,'F');
          st(...rc); doc.text(rl,TX+2.5,cy+.5);
          // meta
          doc.setFont('helvetica','normal');
          doc.setFontSize(7);
          st(...DGREY);
          const meta=[(o.date||''),(o.raceName||''),(o.going||'')].filter(Boolean).join(' · ');
          doc.text(meta,TX+rw3+2,cy+.5,{maxWidth:TW-rw3-2});
          cy+=4;
          if(o.notes){
            doc.setFont('helvetica','italic');
            doc.setFontSize(6.5);
            st(...DGREY);
            const lines=doc.splitTextToSize(o.notes,TW-4);
            doc.text(lines.slice(0,2),TX+2,cy);
            cy+=lines.slice(0,2).length*3+1;
          }
        });
        cy+=2;
      }

      // ── Last review ──
      if(hasRev){
        doc.setFont('helvetica','bold');
        doc.setFontSize(6.5);
        st(...NAVY);
        doc.text('LAST REVIEW',TX,cy);
        cy+=3.5;
        const vc=lastRev.verdict==='upgrade'?GREEN:lastRev.verdict==='downgrade'?RED:BLUE;
        const vBg=lastRev.verdict==='upgrade'?[220,252,231]:lastRev.verdict==='downgrade'?[254,226,226]:[219,234,254];
        const vl=(lastRev.verdict||'—').toUpperCase();
        const vw=doc.getTextWidth(vl)+5;
        sf(...vBg); rr(TX,cy-2.5,vw,4.5,1,'F');
        st(...vc); doc.setFontSize(6.5); doc.setFont('helvetica','bold');
        doc.text(vl,TX+2.5,cy+.5);
        doc.setFont('helvetica','normal'); doc.setFontSize(7); st(...DGREY);
        const rl2=[(lastRev.result||''),(lastRev.date||'')].filter(Boolean).join(' · ');
        doc.text(rl2,TX+vw+3,cy+.5);
        cy+=4;
        if(lastRev.notes){
          doc.setFont('helvetica','italic'); doc.setFontSize(6.5); st(...DGREY);
          doc.text(doc.splitTextToSize(lastRev.notes,TW-4).slice(0,2),TX+2,cy);
          cy+=7;
        } else { cy+=2; }
      }

      // ── Next target ──
      if(hasTgt){
        doc.setFont('helvetica','bold'); doc.setFontSize(6.5); st(...NAVY);
        doc.text('NEXT TARGET',TX,cy);
        cy+=3.5;
        const tgt=tgts[0];
        const tStr=[tgt.race,tgt.track,tgt.date].filter(Boolean).join(' · ');
        const tw2=doc.getTextWidth(tStr)+6;
        sf(255,237,213); rr(TX,cy-2.5,tw2,4.5,1,'F');
        st(...ORANGE); doc.setFont('helvetica','normal'); doc.setFontSize(7);
        doc.text(tStr,TX+3,cy+.5,{maxWidth:TW});
        cy+=6;
      }

      // ── Trainer intel ──
      if(hasIntel){
        doc.setFont('helvetica','bold'); doc.setFontSize(6.5); st(...NAVY);
        doc.text('TRAINER INTEL',TX,cy);
        cy+=3.5;
        doc.setFont('helvetica','italic'); doc.setFontSize(6.5); st(...DGREY);
        doc.text(doc.splitTextToSize(w.trainerIntel,TW-4).slice(0,2),TX+2,cy);
        cy+=7;
      }

      y+=ch+5;
    });

    // ── Footer ──
    sf(...NAVY); doc.rect(0,PH-10,PW,10,'F');
    doc.setFont('helvetica','normal'); doc.setFontSize(6); st(...[150,155,170]);
    doc.text('Racing Puzzle · theracingpuzzle.github.io',M,PH-4);
    doc.text(dateStr,PW-M,PH-4,{align:'right'});

    // ── Save / Share ──
    const fname='racing-puzzle-'+new Date().toISOString().slice(0,10)+'.pdf';
    if(navigator.share&&typeof navigator.canShare==='function'){
      try{
        const blob=doc.output('blob');
        const file=new File([blob],fname,{type:'application/pdf'});
        if(navigator.canShare({files:[file]})){
          navigator.share({files:[file],title:'Racing Puzzle Watchlist'});
          return;
        }
      }catch(e){}
    }
    doc.save(fname);
  }

  if(window.jspdf&&window.jspdf.jsPDF){
    _buildPDF();
  } else {
    const s=document.createElement('script');
    s.src='https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
    s.onload=_buildPDF;
    s.onerror=function(){alert('Could not load PDF library.');};
    document.head.appendChild(s);
  }
}

function renderThisWeek(){
  const el=document.getElementById('t-this-week');
  const listEl=document.getElementById('t-this-week-list');
  if(!el||!listEl)return;
  const today=new Date();const todayStr=td();
  const nextWeek=new Date(today);nextWeek.setDate(today.getDate()+7);
  const items=[];
  if(typeof FIXTURES!=='undefined')FIXTURES.forEach(function(f){
    f.dates.forEach(function(d){
      if(d>todayStr&&new Date(d+'T00:00:00')<=nextWeek){
        if(!items.find(i=>i.label===f.name&&i.date===d))
          items.push({type:'fixture',date:d,label:f.name,sub:f.course,col:f.colour});
      }
    });
  });
  getWL().filter(e=>e.raceDate&&e.raceDate>todayStr&&new Date(e.raceDate+'T00:00:00')<=nextWeek).forEach(function(e){
    items.push({type:'watch',date:e.raceDate,label:e.horse,sub:(e.raceName||'')+(e.track?' · '+e.track:''),col:CLR_WATCH});
  });
  items.sort(function(a,b){return a.date.localeCompare(b.date);});
  if(!items.length){el.style.display='none';return;}
  el.style.display='block';
  listEl.innerHTML=items.map(function(item){
    const d=new Date(item.date+'T00:00:00');
    const diff=Math.round((d-today)/(1000*60*60*24));
    const dayLbl=diff===1?'Tomorrow':d.toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
    return'<div class="t-week-row">'
      +'<div class="t-week-bar" style="background:'+item.col+';"></div>'
      +'<div style="flex:1;min-width:0;"><div class="t-week-label">'+item.label+'</div>'+(item.sub?'<div class="mm">'+item.sub+'</div>':'')+'</div>'
      +'<div class="t-week-day" style="color:'+item.col+';">'+dayLbl+'</div>'
    +'</div>';
  }).join('');
}

function renderChips(){
  const el=document.getElementById('tchips');if(!el)return;
  const t=getTracks();
  el.innerHTML=t.length?t.map(n=>'<div class="t-track-chip"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:.7;"><path d="M17 11c.34 1.76.52 3.51.52 5.26 0 .79-.04 1.57-.11 2.35"/><path d="M3.52 16.26A14.26 14.26 0 0 1 3 11"/><path d="M13 3c-2.76 0-5.52.84-7 2.52"/><path d="M13 3c2.76 0 5.52.84 7 2.52"/><path d="M7 16.95a10 10 0 0 0 6 0"/><circle cx="13" cy="9" r="2"/></svg> '+n+'<span class="t-track-rm" onclick="rmTrack(\''+n+'\')">×</span></div>').join(''):'<span class="t-no-tracks">No courses added yet — tap Load from API</span>';
}
function rfrTL(){const c=[...new Set([...getTracks(),...TKS])];document.querySelectorAll('.tl').forEach(dl=>{dl.innerHTML=c.map(t=>`<option value="${t}">`).join('');});}

// ─── TODAY ───
function renderToday(){
  const t=td();
  const dl=document.getElementById('tdlbl');
  if(dl){
    if(document.body.classList.contains('ui-new')){
      // Streak folds into the date line itself under ui-new (the separate
      // #tstreak-tile box is hidden by CSS) — window._streak is set by
      // updHdr() in ui-shell.js, which always runs before this on boot.
      const dateStr=new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
      dl.textContent=dateStr+', '+(window._streak||0)+' day streak';
    } else {
      dl.textContent=new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'});
    }
  }

  // Section heading renames, ui-new only — same sections, new wording per
  // redesign-1/screenshots/today-sharing.png ("TO SETTLE", "YOUR BETS").
  if(document.body.classList.contains('ui-new')){
    const _nuLbl=function(sel,txt){const el=document.querySelector(sel);if(el)el.textContent=txt;};
    _nuLbl('#t-outstanding-wrap .t-section-lbl','To Settle');
    _nuLbl('#t-todays-bets-wrap .t-section-lbl','Your Bets');
  }

  // ── Auto-switch mode by time of day (16:00 → reviewing, midnight → watching) ──
  _applyAutoMode();
  const _wBtn=document.getElementById('t-mode-watching');
  const _rBtn=document.getElementById('t-mode-reviewing');
  if(_wBtn){_wBtn.style.background=_todayMode==='watching'?'#F5A623':'transparent';_wBtn.style.color=_todayMode==='watching'?'#000':'var(--mut)';}
  if(_rBtn){_rBtn.style.background=_todayMode==='reviewing'?'#F5A623':'transparent';_rBtn.style.color=_todayMode==='reviewing'?'#000':'var(--mut)';}

  // ── Real P&L today ──
  const tb=D.bets.filter(b=>b.date===t);
  const set=tb.filter(b=>b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr');
  const p=set.reduce((a,b)=>a+(pnl(b)||0),0);
  const pe=document.getElementById('tpnl');
  if(pe){
    pe.textContent=set.length?fmt(p):'—';
    pe.style.color=!set.length?'rgba(255,255,255,.4)':'#60a5fa';
  }
  const realBankSub=document.getElementById('t-real-bank-sub');
  if(realBankSub)realBankSub.textContent=fp(D.bank&&D.bank.current!=null?D.bank.current:0);

  // ── Virtual P&L today ──
  const vb=getVBank();
  const vtb=(vb.bets||[]).filter(b=>b.date===t);
  const vset=vtb.filter(b=>b.result&&b.result!=='pending'&&b.result!=='nr');
  const vp=vset.reduce((a,b)=>a+((parseFloat(b.returns)||0)-(parseFloat(b.stake)||0)),0);
  const vpe=document.getElementById('t-virt-pnl');
  if(vpe){
    vpe.textContent=vset.length?fmt(vp):'—';
    vpe.style.color=!vset.length?'rgba(255,255,255,.4)':'#fb923c';
  }
  // Name it for the model when every virtual bet today is the model's
  const virtLbl=document.querySelector('#t-pnl-tiles .t-pnl-tile:nth-child(2) .t-pnl-label');
  if(virtLbl)virtLbl.textContent=(vtb.length&&vtb.every(function(b){return isModelPlacedBet(b,true);}))?'The Puzzler Today':'Virtual Today';
  const virtBankSub=document.getElementById('t-virt-bank-sub');
  if(virtBankSub)virtBankSub.textContent=fp(vb.current!=null?vb.current:500);

  // ── Show/hide P&L tiles ──
  const pnlTiles=document.getElementById('t-pnl-tiles');
  if(pnlTiles)pnlTiles.style.display=(tb.length||vtb.length)?'grid':'none';

  // ── Bet strip ──
  renderBetLimit();

  // ── Check-in state ──
  renderCheckIn();

  // ── Watchlist + Edge alerts ──
  if(window._todayMeetingsCache){
    const races=window._todayMeetingsCache.racecards||window._todayMeetingsCache.races||[];
    checkWatchlistRunners(races);
    renderNextRace();
  } else {
    // Cache not yet loaded — fetch now so alerts get race data (going, distance, class)
    _nuTodayWait(true);
    loadTodayMeetings().then(function(){_nuTodayWait(false);mrRender();});
  }
  _nuRenderLatestBet();

  // ── Streak ──

  // ── Today's bets ──
  renderTodayBets(tb, vtb);

  // ── League reminder ──
  renderLeagueReminder();

  // ── Outstanding ──
  renderOutstanding();

  // ── This week ──
  renderThisWeek();

  // checkWatchlistRunners() above may have switched on the quiet-day layout
  // (nu-quiet-day body class) — but renderBetLimit/renderOutstanding/
  // renderTodayBets/renderLeagueReminder/renderThisWeek all ran afterwards
  // in this same call and don't know about it, so they can re-show the
  // normal-day elements it just hid. Re-assert the hide last.
  if(document.body.classList.contains('nu-quiet-day'))_nuHideForQuietDay();
  obListRender();
  mrRender();
}

function renderCheckIn(){
  const t=td();
  const log=(D.dailyLog||[]).find(d=>d.date===t);
  const ci=document.getElementById('tcin');
  if(!ci) return;
  if(log&&log.checkedIn){
    const moodEmoji ={poor:'😔',neutral:'😐',good:'🙂',great:'😄'}[log.mood||'neutral']||'😐';
    const moodLabel ={poor:'Below par',neutral:'Neutral',good:'Good mindset',great:'Sharp today'}[log.mood||'neutral']||'Checked in';
    const moodCol   ={poor:'#f87171',neutral:'var(--mut)',good:'#4ade80',great:'#34d399'}[log.mood||'neutral']||'var(--mut)';
    ci.innerHTML=
      '<div style="display:flex;align-items:center;gap:8px;padding:7px 10px;background:rgba(255,255,255,.03);border:1px solid var(--bdr);border-radius:9px;">'
        +'<span style="font-size:16px;flex-shrink:0;">'+moodEmoji+'</span>'
        +'<div style="flex:1;min-width:0;">'
          +'<div style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:'+moodCol+';">'+moodLabel+'</div>'
          +(log.focus
            ?'<div style="font-size:12px;color:var(--txt);margin-top:1px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">'+log.focus+'</div>'
            :'<div style="font-size:11px;color:var(--mut);font-style:italic;">No focus set for today</div>'
          )
        +'</div>'
        +'<button onclick="undoCheckIn()" style="flex-shrink:0;padding:2px 8px;border-radius:5px;border:1px solid var(--bdr);background:transparent;color:var(--mut);font-size:10px;cursor:pointer;">Edit</button>'
      +'</div>';
  } else {
    // Show check-in strip — restore mood button active state
    const mood=(log&&log.mood)||'neutral';
    const _moodCols={poor:'var(--red)',neutral:'var(--mut)',good:'var(--grn)',great:'#34d399'};
    document.querySelectorAll('.mood-btn-sm').forEach(function(b){
      const m=b.getAttribute('onclick').replace("setMood('","").replace("')","");
      const activeCol=_moodCols[m]||'rgba(232,228,220,.8)';
      const isActive=m===mood;
      b.style.background=isActive?'rgba(255,255,255,.06)':'transparent';
      b.style.borderColor=isActive?activeCol:'var(--bdr)';
      b.style.color=isActive?activeCol:'var(--mut)';
      b.style.opacity=isActive?'1':'.4';
    });
    const tf=document.getElementById('t-focus');
    if(tf&&log&&log.focus) tf.value=log.focus;
  }
}

function setMood(mood){
  const moodCols={poor:'var(--red)',neutral:'var(--mut)',good:'var(--grn)',great:'#34d399'};
  document.querySelectorAll('.mood-btn-sm').forEach(function(b){
    b.style.background='transparent';b.style.borderColor='var(--bdr)';b.style.opacity='.4';b.style.color='var(--mut)';
  });
  const btn=document.getElementById('mood-'+mood);
  const activeCol=moodCols[mood]||'rgba(232,228,220,.8)';
  if(btn){btn.style.background='rgba(255,255,255,.06)';btn.style.borderColor=activeCol;btn.style.opacity='1';btn.style.color=activeCol;}
  const t=td();
  D.dailyLog=D.dailyLog||[];
  let log=D.dailyLog.find(d=>d.date===t);
  if(!log){log={date:t,checkedIn:false,mood:'neutral',notes:'',tracks:[],createdAt:Date.now()};D.dailyLog.push(log);}
  log.mood=mood;
  save();
  if(typeof updHdr==='function')updHdr();
}

function saveFocus(val){
  const t=td();
  D.dailyLog=D.dailyLog||[];
  let log=D.dailyLog.find(d=>d.date===t);
  if(!log){log={date:t,checkedIn:false,mood:'neutral',notes:'',tracks:[],createdAt:Date.now()};D.dailyLog.push(log);}
  log.focus=val.trim();
  save();
  if(typeof updHdr==='function')updHdr();
}

function doCheckIn(){
  const t=td();
  D.dailyLog=D.dailyLog||[];
  let log=D.dailyLog.find(d=>d.date===t);
  if(!log){log={date:t,checkedIn:false,mood:'neutral',notes:'',tracks:[],createdAt:Date.now()};D.dailyLog.push(log);}
  // mood is already written to log by setMood() on tap — just ensure a default
  if(!log.mood)log.mood='neutral';
  const focus=document.getElementById('t-focus');
  if(focus)log.focus=focus.value.trim();
  log.checkedIn=true;
  log.checkedInAt=Date.now();
  save();
  if(typeof updHdr==='function')updHdr();
  renderCheckIn();
}

function undoCheckIn(){
  const t=td();
  const log=D.dailyLog&&D.dailyLog.find(d=>d.date===t);
  if(log)log.checkedIn=false;
  save();
  // Re-inject the strip HTML then pre-fill saved values
  const ci=document.getElementById('tcin');
  if(ci){
    ci.innerHTML=
      '<div id="tmood-btns" style="display:flex;align-items:center;gap:5px;padding:6px 10px;background:rgba(255,255,255,.03);border:1px solid var(--bdr);border-radius:9px;">'
        +'<span style="font-family:var(--font);font-size:8px;font-weight:700;letter-spacing:.15em;text-transform:uppercase;color:var(--mut);flex-shrink:0;margin-right:2px;">Mood</span>'
        +'<button class="mood-btn-sm" onclick="setMood(\'poor\')" id="mood-poor" title="Poor" style="display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;border:1px solid var(--bdr);background:transparent;cursor:pointer;padding:0;color:var(--mut);transition:all .12s;">'
          +'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>'
        +'</button>'
        +'<button class="mood-btn-sm" onclick="setMood(\'neutral\')" id="mood-neutral" title="Neutral" style="display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;border:1px solid var(--bdr);background:transparent;cursor:pointer;padding:0;color:var(--mut);transition:all .12s;">'
          +'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="8" y1="15" x2="16" y2="15"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>'
        +'</button>'
        +'<button class="mood-btn-sm" onclick="setMood(\'good\')" id="mood-good" title="Good" style="display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;border:1px solid var(--bdr);background:transparent;cursor:pointer;padding:0;color:var(--mut);transition:all .12s;">'
          +'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 13s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>'
        +'</button>'
        +'<button class="mood-btn-sm" onclick="setMood(\'great\')" id="mood-great" title="Great" style="display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;border:1px solid var(--bdr);background:transparent;cursor:pointer;padding:0;color:var(--mut);transition:all .12s;">'
          +'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 13s1.5 3 4 3 4-3 4-3"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>'
        +'</button>'
        +'<input type="text" id="t-focus" placeholder="Focus for today…" autocomplete="off"'
          +' style="flex:1;min-width:0;background:transparent;border:none;outline:none;font-size:12px;color:var(--txt);padding:0 6px;"'
          +' onblur="saveFocus(this.value)">'
        +'<button onclick="doCheckIn()" id="t-checkin-btn"'
          +' style="flex-shrink:0;padding:4px 10px;border-radius:6px;border:none;background:rgba(22,163,74,.2);color:#4ade80;font-family:var(--font);font-size:10px;font-weight:800;letter-spacing:.08em;cursor:pointer;">✓</button>'
      +'</div>';
    // Pre-fill saved values
    if(log){
      const focusEl=document.getElementById('t-focus');
      if(focusEl&&log.focus)focusEl.value=log.focus;
      if(log.mood)setMood(log.mood);
    }
  }
}

// renderEdgeAlerts merged into checkWatchlistRunners above

// Points the bet was staked at (stake ÷ point value) — same formula the
// stake guide shows while logging a bet (see js/utils.js), so what's shown
// here always matches what was actually chosen at the time.
function _betPts(b){
  const pv=getPointValue();
  const stake=parseFloat(b.stake)||0;
  if(!pv||pv<=0)return fp(stake);
  const pts=stake/pv;
  const s=pts.toFixed(2).replace(/\.?0+$/,'');
  return s+(pts===1?'pt':'pts');
}

function renderTodayBets(tb, vtb){
  const le=document.getElementById('tbets');
  if(!le) return;
  // Pending (not yet run/settled) bets first, soonest race time first — so
  // the next race off is always at the top and rotates out once it settles.
  // Settled bets follow, in the same chronological order, below them.
  const allBets=[...tb.map(b=>({...b,_type:'real'})),...vtb.map(b=>({...b,_type:'virt'}))]
    .sort((a,b)=>{
      const aPend=!a.result||a.result==='pending', bPend=!b.result||b.result==='pending';
      if(aPend!==bPend)return aPend?-1:1;
      return cmpTime(a.time||'',b.time||'');
    });
  if(!allBets.length){
    const emptyLbl=document.querySelector('#t-todays-bets-wrap > .t-section-lbl');
    if(emptyLbl)emptyLbl.style.display='';
    if(document.body.classList.contains('ui-new')){le.innerHTML='<div class="nu-empty-txt">No bets yet today. Open a race to log one.</div>';return;}
    le.innerHTML='<div style="text-align:center;padding:28px 16px;">'
      +'<div style="display:flex;justify-content:center;margin-bottom:10px;"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" style="color:var(--mut);opacity:.7;"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg></div>'
      +'<div style="font-family:var(--font);font-size:14px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:var(--txt);margin-bottom:6px;">No bets today</div>'
      +'<div style="font-size:12px;color:var(--mut);line-height:1.6;">Use the form above to log your first bet of the day.</div>'
      +'</div>';
    return;
  }
  const bg={win:'bw1',place:'bp1',loss:'bl1',pending:'bpend',void:'bnr',nr:'bnr'};
  const isNew=document.body.classList.contains('ui-new');
  // Same tickets and sections as a quiet day
  const staticLbl=document.querySelector('#t-todays-bets-wrap > .t-section-lbl');
  if(staticLbl)staticLbl.style.display=(isNew&&allBets.length)?'none':'';
  if(isNew){le.innerHTML=_nuQuietBetsHtml();return;}
  const rowHtml=function(b){
    const isV=b._type==='virt';
    const p2=isV?((b.result&&b.result!=='pending'&&b.result!=='nr')?(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0):null):pnl(b);
    const os=b.oddsDisplay||(b.odds||'—');
    const el=document.createElement('div');
    const isPend=!b.result||b.result==='pending';
    const pendBadge=isPend?(isV?'bpend':'bpend-neu'):(bg[b.result]||'bpend');
    const badgeLabel=(isNew&&isPend)?'To run':(b.result||'pending');
    el.className='mb '+(b.result||'pending');
    el.style.borderLeftColor=isV?'var(--ora)':'var(--blu)';
    el.style.cursor='pointer';
    el.setAttribute('onclick',isV?'openVEM("'+b.id+'")':'openEM("'+b.id+'")');
    el.innerHTML='<div class="mbl"><div class="mh">'+b.horse+(isV&&!isModelPlacedBet(b,true)?' <span class="t-virt-lbl">VIRT</span>':'')+'</div>'
      +'<div class="mm">'+(b.track||'—')+(b.time?' · '+b.time:'')+' · <span style="font-family:var(--font-ui);">'+os+'</span> · '+_betPts(b)+'</div></div>'
      +'<div class="mbr"><span class="bdg '+pendBadge+'">'+badgeLabel+(b.finishPosition&&b.result!=='win'?' · '+b.finishPosition+(b.finishPosition===1?'st':b.finishPosition===2?'nd':b.finishPosition===3?'rd':'th'):'')+'</span>'
      +'<div class="mp '+(p2===null?'':p2>=0?'pos':'neg')+'" style="margin-top:2px;">'+(p2===null?'—':fmt(p2))+'</div></div>';
    return el.outerHTML;
  };
  // Your own bets first, then the model's under their own heading
  const mine=allBets.filter(function(b){return!isModelPlacedBet(b,b._type==='virt');});
  const model=allBets.filter(function(b){return isModelPlacedBet(b,b._type==='virt');});
  le.innerHTML=(mine.length?mine.map(rowHtml).join(''):'<div class="t-empty" style="padding:6px 0;">You have no bets today.</div>')
    +(model.length?'<div class="t-section-lbl" style="margin-top:22px;">The Puzzler\'s Bets</div>'+model.map(rowHtml).join(''):'');
}

// Position + gap-to-leader for a league, using the exact same scoring
// (_lgCalcScore, from leagues.js) the Leaderboard tab itself ranks by.
// A solo league (exactly one member) is a real, known standing — you're
// 1st of 1 — so it's reported as such rather than withheld. Returns null
// only when it genuinely can't be worked out yet (members/picks not
// loaded) rather than guessing.
// The off time of the next race a league pick can come from, or null
function _nuNextRaceOffTime(){
  let best=null,mins=9999;
  _nuPkMeetings().forEach(function(m){m.races.forEach(function(r){
    const t=_rcRaceTime(r),n=timeToMins(t,m.course);
    if(_nuPkOpen(r,m.course)&&n<mins){mins=n;best=t;}
  });});
  return best;
}

function _lgComputeStanding(l){
  if(typeof _lgCalcScore!=='function'||typeof _lgMembers==='undefined'||typeof _lgPicks==='undefined')return null;
  const members=_lgMembers[l.id];
  const picks=_lgPicks[l.id];
  const uid=typeof _lgUid==='function'?_lgUid():null;
  if(!members||!members.length||!picks||!uid)return null;
  // The same order as the table. No results yet means no place in it
  const ranked=_lgOrder(l,members,picks),leader=ranked[0],mine=ranked.find(function(r){return r.isMe;});
  if(!mine||!mine.place)return null;
  return{pos:mine.place,joint:mine.level,total:ranked.length,leaderName:leader.m.display_name||'',leaderUid:leader.m.user_id,gap:Math.round((leader.v-mine.v)*100)/100,isWins:l.scoring==='wins',isLeader:mine.place===1};
}

function renderLeagueReminder(){
  const el=document.getElementById('t-league-reminder');if(!el)return;
  if(typeof _lgMyLeagues==='undefined'||!_lgMyLeagues){el.style.display='none';return;}
  const today=td();
  const active=_lgMyLeagues.filter(function(l){return !_lgIsEnded(l);});
  if(!active.length){el.style.display='none';return;}
  const uid=typeof _lgUid==='function'?_lgUid():null;
  const todayDow=['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()];
  const missing=active.filter(function(l){
    // If the league has pick_days set, only alert on those days
    if(l.pick_days){
      const allowed=l.pick_days.split(',');
      if(!allowed.includes(todayDow))return false;
    }
    const picks=_todayLeaguePicks(l.id);
    const todayPick=picks.find(function(p){return p.user_id===uid&&p.pick_date===today;});
    return !todayPick;
  });
  if(!missing.length||_nuPkShut()){el.style.display='none';return;}
  const names=missing.map(function(l){return l.name;});
  const multi=missing.length>1;
  el.style.display='block';
  if(document.body.classList.contains('ui-new')){
    // Standing + gap-to-leader, worked out from the same scoring leagues.js
    // uses for its own leaderboard — only shown when it can actually be
    // computed (2+ members, picks loaded); left out otherwise rather than
    // invented. Only for the first missing league, to keep one ticket simple.
    const standing=_lgComputeStanding(missing[0]);
    // Name + position + gap all stack into one text column so the button
    // never has to compete with three separate inline items for space at
    // narrow widths (that used to wrap awkwardly).
    const detailHtml=standing
      ?'<span class="nu-league-ticket-pos">'+ordinal(standing.pos)+'</span> '
        +(standing.isLeader
          ?'Leading'
          :!standing.gap?'Level with '+(standing.leaderName||'the leader')
          :(standing.isWins
            ?standing.gap+' win'+(standing.gap===1?'':'s')+' behind'+(standing.leaderName?' '+standing.leaderName:'')
            :fp(standing.gap)+' behind'+(standing.leaderName?' '+standing.leaderName:'')))
      :'No pick yet for today';
    const nextOff=_nuNextRaceOffTime();
    const pickBtnTxt=nextOff?'Pick by '+nextOff:'Pick now';
    el.innerHTML='<div onclick="navTo(\'leagues\')" class="nu-league-ticket">'
      +'<div class="nu-league-ticket-info">'
        +'<div class="nu-league-ticket-name">'+(multi?names.length+' leagues':names[0])+'</div>'
        +'<div class="nu-league-ticket-body">'+detailHtml+'</div>'
      +'</div>'
      +'<button class="nu-btn nu-btn-outline-accent">'+pickBtnTxt+'</button>'
    +'</div>';
    return;
  }
  el.innerHTML='<div onclick="navTo(\'leagues\')" class="t-league-banner">'
    +'<div class="t-league-icon">'
      +'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>'
    +'</div>'
    +'<div style="flex:1;min-width:0;">'
      +'<div class="t-league-title">League Pick Needed</div>'
      +'<div class="t-league-body">No selection yet for <strong>'+names.join('</strong> &amp; <strong>')+'</strong></div>'
    +'</div>'
    +'<div class="t-league-arrow">›</div>'
  +'</div>';
}

function renderOutstanding(){
  const t=td();
  const isNew=document.body.classList.contains('ui-new');
  // Overdue — pending bets from a day that's already passed, genuinely
  // needing a result. Upcoming — pending bets dated AFTER today (e.g. the
  // shortlister model's picks, placed the night before the race day they're
  // for) — nothing to settle yet, so these get their own section instead of
  // being lumped in with "Needs Settling".
  const real=D.bets.filter(b=>!b.result||b.result==='pending').map(b=>({...b,_type:'real'}));
  const virt=getVBank().bets.filter(b=>!b.result||b.result==='pending').map(b=>({...b,_type:'virt'}));
  const all=[...real,...virt];
  const overdue=all.filter(b=>b.date<t).sort(function(a,b){return a.date.localeCompare(b.date);});
  const upcoming=all.filter(b=>b.date>t).sort(function(a,b){return a.date.localeCompare(b.date)||cmpTime(a.time||'',b.time||'');});

  function betRow(b,badgeHtml){
    const isV=b._type==='virt';
    const fn=isV?'openVEM':'openEM';
    const os=b.oddsDisplay||(b.odds||'—');
    return'<div class="mb pending" onclick="'+fn+'(\''+b.id+'\')" style="cursor:pointer;border-left-color:'+(isV?'var(--ora)':'var(--blu)')+';">'
      +'<div class="mbl"><div class="mh">'+b.horse+(isV?' <span class="t-virt-lbl">VIRT</span>':'')+'</div>'
      +'<div class="mm">'+fdate(b.date)+(b.time?' · '+b.time:'')+' · '+(b.track||'—')+' · <span style="font-family:var(--font-ui);">'+os+'</span> · '+_betPts(b)+'</div></div>'
      +'<div class="mbr">'+badgeHtml+'</div></div>';
  }

  const owrap=document.getElementById('t-outstanding-wrap');
  const olist=document.getElementById('t-outstanding');
  const ocnt=document.getElementById('t-outstanding-count');
  if(owrap) owrap.style.display=overdue.length?'block':'none';
  if(ocnt) ocnt.textContent=overdue.length+' pending';
  if(olist&&overdue.length){
    olist.innerHTML=isNew
      ?overdue.map(function(b){return _nuBetTicketHtml(b,{showDate:true,status:'Settle'});}).join('')
      :overdue.map(function(b){return betRow(b,'<span class="bdg bdg-settle">settle</span>');}).join('');
  }

  const uwrap=document.getElementById('t-upcoming-wrap');
  const ulist=document.getElementById('t-upcoming');
  const ucnt=document.getElementById('t-upcoming-count');
  if(uwrap) uwrap.style.display=upcoming.length?'block':'none';
  if(ucnt) ucnt.textContent=upcoming.length+' upcoming';
  if(ulist&&upcoming.length){
    const mine=upcoming.filter(function(b){return!isModelPlacedBet(b,b._type==='virt');});
    const model=upcoming.filter(function(b){return isModelPlacedBet(b,b._type==='virt');});
    const uhdr=document.querySelector('#t-upcoming-wrap > .row-g8');
    if(uhdr)uhdr.style.display=isNew?'none':'';
    if(isNew){
      ulist.innerHTML=(mine.length?_nuBetsSectionHtml('Your upcoming bets',mine,'','',{showDate:true}):'')
        +(model.length?_nuBetsSectionHtml("The Puzzler's upcoming bets",model,'','',{showDate:true}):'');
    } else {
      const row=function(b){return betRow(b,'<span class="bdg bpend">upcoming</span>');};
      ulist.innerHTML=mine.map(row).join('')
        +(model.length?'<div class="t-section-lbl" style="margin-top:14px;">The Puzzler</div>'+model.map(row).join(''):'');
    }
  }
}
function saveToday(){D.dailyLog=D.dailyLog||[];const ex=D.dailyLog.find(d=>d.date===td());const e={date:td(),checkedIn:true,mood:document.getElementById('tmood').value,notes:document.getElementById('tnotes').value.trim(),tracks:getTracks(),createdAt:Date.now()};if(ex)Object.assign(ex,e);else D.dailyLog.push(e);save();updHdr();flash('tsaved');renderToday();}


// ─── TRACK PULSE ─────────────────────────────────────────────────────────────
// Rolling ticker: analyses today's results (jockeys, trainers, going,
// favourite SR, notable winners) from the Racing API.

async function fetchTodayResults(){
  // 1. Use rcSwResultsData if Results tab has already loaded it this session
  if(typeof rcSwResultsData!=='undefined'&&rcSwResultsData&&rcSwResultsData.length){
    window._todayResultsCache=rcSwResultsData;
    return rcSwResultsData;
  }
  // 2. Fetch from the correct results endpoint (paginated — busy days exceed the 50/page default)
  try{
    const res=await callRacingAPIAll('results/today/free',{},'results');
    if(res.length){
      window._todayResultsCache=res;
      if(typeof wlPatchSilksFromRunners==='function') wlPatchSilksFromRunners(res);
      // Share with racecards so Results tab benefits too
      if(typeof rcSwResultsData!=='undefined')rcSwResultsData=res;
      return res;
    }
  }catch(e){}
  // 3. Fallback: racecard cache (pre-race data only — no positions)
  const raw=(window._todayMeetingsCache&&
    (window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
  window._todayResultsCache=raw;
  return raw;
}

function _tpIsGB(course){return isHomeCourse(course);}
// The line shown before anything has finished, or none if there's no British or
// Irish racing. The feed lists races, so count the courses.
function _tpWaitItems(races){
  var n=new Set((races||[]).map(function(m){return m.course||m.venue||'';}).filter(_tpIsGB)).size;
  return n?['Awaiting results — '+n+' meeting'+(n!==1?'s':'')+' today','Results update every 5 minutes']:[];
}

function _tpBuildItems(races){
  const winners=[];
  const jockeyWins={};
  const trainerWins={};
  const trainerRuns={};
  const goingWins={};
  let totalFavs=0,favWins=0,totalRacesResult=0;

  // Filter to GB meetings only
  races=(races||[]).filter(function(m){return _tpIsGB(m.course||m.venue||'');});

  (races||[]).forEach(function(meeting){
    var course=meeting.course||meeting.venue||'';
    var meetingGoing=meeting.going||meeting.going_description||'';
    var meetingRaces=meeting.runners?[meeting]:(meeting.races||[]);
    meetingRaces.forEach(function(race){
      var raceGoing=race.going||race.going_description||meetingGoing||'';
      var raceTime=race.off||race.off_time||race.time||'';
      var runners=(race.runners||race.horses||[]).filter(function(r){
        return !r.non_runner&&!r.isNonRunner;
      });
      if(!runners.length)return;
      // Detect if this race has a result (any runner has a numeric position)
      var hasResult=runners.some(function(r){
        var pos=String(r.position||r.pos||'').trim().toLowerCase();
        return pos==='1'||pos==='w'||pos==='won'||pos==='1st';
      });
      if(!hasResult)return;
      totalRacesResult++;
      if(raceGoing){goingWins[raceGoing]=(goingWins[raceGoing]||0)+1;}

      // Identify favourite (lowest SP)
      var fav=null;
      runners.forEach(function(r){
        var sp=fo(r.sp||r.starting_price||'');
        if(sp>1&&(!fav||sp<fo(fav.sp||fav.starting_price||''))){fav=r;}
      });
      if(fav){
        totalFavs++;
        var favPos=String(fav.position||fav.pos||'').trim().toLowerCase();
        if(favPos==='1'||favPos==='w')favWins++;
      }

      // Collect winner data
      runners.forEach(function(r){
        var pos=String(r.position||r.pos||'').trim().toLowerCase();
        if(pos==='1'||pos==='w'||pos==='won'||pos==='1st'){
          var jk=r.jockey||r.jockey_name||'';
          var tr=r.trainer||r.trainer_name||'';
          var sp=r.sp||r.starting_price||'';
          var horse=r.horse||r.name||'';
          if(jk){jockeyWins[jk]=(jockeyWins[jk]||0)+1;}
          if(tr){trainerWins[tr]=(trainerWins[tr]||0)+1;}
          winners.push({horse:horse,course:course,time:raceTime,jockey:jk,trainer:tr,sp:sp,going:raceGoing});
        }
        // Track trainer runner count (for strike rate)
        var tr2=r.trainer||r.trainer_name||'';
        if(tr2)trainerRuns[tr2]=(trainerRuns[tr2]||0)+1;
      });
    });
  });

  var items=[];

  // ── No results yet — mine the racecard data for rich pre-race intel ──
  if(totalRacesResult===0){
    var allRaces=[];
    var jockeyMounts={};
    var trainerMounts={};
    var biggestFields=[];
    var notableRaces=[];
    var highRatedHorses=[];
    var courseGoings={};

    (races||[]).forEach(function(meeting){
      var course=meeting.course||meeting.venue||'';
      var meetingGoingRaw=meeting.going||meeting.going_description||'';
      var raceList=meeting.runners?[meeting]:(meeting.races||[]);
      raceList.forEach(function(race){
        var raceGoing=race.going||race.going_description||meetingGoingRaw||'';
        var raceTime=race.off||race.off_time||race.time||'';
        var raceName=race.race_name||race.name||race.title||'';
        var raceClass=String(race.race_class||race.class||'').trim();
        var runners=(race.runners||race.horses||[]).filter(function(r){return !r.non_runner&&!r.isNonRunner;});

        // Going per course (first race's going for that course)
        if(course&&raceGoing&&!courseGoings[course])courseGoings[course]=raceGoing;

        allRaces.push({time:raceTime,course:course,going:raceGoing,name:raceName,raceClass:raceClass,runnerCount:runners.length});

        // Notable races — Group/Grade 1/2/3 or Listed
        if(raceName&&(/\bGroup\b|\bGrade\b|\bGr\b|\bG1\b|\bG2\b|\bG3\b|\bListed\b/i.test(raceName)||/\bGroup\b|\bGrade\b/i.test(raceClass))){
          notableRaces.push({name:raceName,time:raceTime,course:course,runners:runners.length});
        }

        // Biggest fields
        if(runners.length>=12){
          biggestFields.push({course:course,time:raceTime,count:runners.length,name:raceName});
        }

        runners.forEach(function(r){
          var jk=r.jockey||r.jockey_name||'';
          var tr=r.trainer||r.trainer_name||'';
          var orRating=parseFloat(r.ofr||r['or']||r.official_rating||r.officialRating||0);
          var horse=r.horse||r.name||'';
          if(jk)jockeyMounts[jk]=(jockeyMounts[jk]||0)+1;
          if(tr)trainerMounts[tr]=(trainerMounts[tr]||0)+1;
          if(orRating>=110&&horse){highRatedHorses.push({horse:horse,or:orRating,course:course,time:raceTime,jockey:jk});}
        });
      });
    });

    var courses=[...new Set(allRaces.map(function(r){return r.course;}).filter(Boolean))];
    if(!allRaces.length)return items;

    // Total races and meetings
    items.push(allRaces.length+' races across '+courses.length+(courses.every(isHomeCourse)?' UK and Irish':'')+' meeting'+(courses.length!==1?'s':'')+' today');

    // Going — per course, concise
    var goingParts=Object.entries(courseGoings).slice(0,6).map(function(e){return e[0]+': '+e[1];});
    if(goingParts.length){items.push('Going — '+goingParts.join(' · '));}

    // First and last race
    var sorted=allRaces.filter(function(r){return r.time;}).sort(function(a,b){return timeToMins(a.time)-timeToMins(b.time);});
    if(sorted.length){
      items.push('First off: '+sorted[0].time+' '+sorted[0].course);
      if(sorted.length>1){items.push('Last race: '+sorted[sorted.length-1].time+' '+sorted[sorted.length-1].course);}
    }

    // Notable races
    notableRaces.slice(0,4).forEach(function(r){
      items.push(r.name+' — '+r.time+' '+r.course+' ('+r.runners+' runners)');
    });

    // Biggest fields
    biggestFields.sort(function(a,b){return b.count-a.count;}).slice(0,3).forEach(function(r){
      items.push('Big field: '+r.count+' runners — '+r.time+' '+r.course+(r.name?' · '+r.name:''));
    });

    // Busiest jockeys (5+ mounts = serious book)
    var jkBusy=Object.entries(jockeyMounts).sort(function(a,b){return b[1]-a[1];}).slice(0,4);
    jkBusy.forEach(function(e){
      var jk=e[0],m=e[1];
      if(m>=4)items.push(fmtJockey(jk)+' — '+m+' rides today');
    });

    // Busiest trainers
    var trBusy=Object.entries(trainerMounts).sort(function(a,b){return b[1]-a[1];}).slice(0,3);
    trBusy.forEach(function(e){
      var tr=e[0],m=e[1];
      if(m>=5)items.push(tr+' — '+m+' runners declared today');
    });

    // High-rated horses (OR 110+)
    highRatedHorses.sort(function(a,b){return b.or-a.or;}).slice(0,4).forEach(function(h){
      items.push('OR '+h.or+': '+h.horse+' runs '+h.time+' at '+h.course+(h.jockey?' — '+fmtJockey(h.jockey):''));
    });

    // Watchlist horses running today (cross-reference)
    var wl=typeof getWL==='function'?getWL():[];
    var wlNames=wl.map(function(w){return (w.horse||'').toLowerCase().trim();}).filter(Boolean);
    if(wlNames.length){
      allRaces.forEach(function(race){
        // We can't easily get runners from allRaces here — already flattened
        // so skip — handled by checkWatchlistRunners separately
      });
    }

    return items;
  }

  // ── Results are in ──

  // Hot jockeys (2+ wins first, then singles)
  var jkSorted=Object.entries(jockeyWins).sort(function(a,b){return b[1]-a[1];});
  jkSorted.slice(0,3).forEach(function(entry){
    var jk=entry[0],w=entry[1];
    if(w>=2){items.push('[HOT_JK] Hot jockey: '+fmtJockey(jk)+' — '+w+' winner'+(w>1?'s':'')+' today');}
    else{items.push('[WIN] '+fmtJockey(jk)+' lands a winner today');}
  });

  // Hot trainers
  var trSorted=Object.entries(trainerWins).sort(function(a,b){return b[1]-a[1];});
  trSorted.slice(0,2).forEach(function(entry){
    var tr=entry[0],w=entry[1];
    var runs=trainerRuns[tr]||w;
    if(w>=2){items.push('[HOT_TR] Trainer in form: '+tr+' — '+w+'/'+runs+' today');}
    else if(runs>=3){items.push('[TR] '+tr+': 1 from '+runs+' runners today');}
  });

  // Favourite strike rate
  if(totalFavs>=2){
    var pct=Math.round(favWins/totalFavs*100);
    items.push((pct>=50?'[FAV_UP]':'[FAV_DN]')+' Fav SR: '+favWins+'/'+totalFavs+' ('+pct+'%) today'+(pct>=50?' — follow the market':' — market struggling'));
  }else if(totalFavs===1){
    items.push(favWins?'[FAV_UP] Favourite won in the only completed race so far':'[FAV_DN] Favourite beaten in the only result so far');
  }

  // Going patterns
  var goingSorted=Object.entries(goingWins).sort(function(a,b){return b[1]-a[1];});
  if(goingSorted.length){
    var g=goingSorted[0][0],c=goingSorted[0][1];
    items.push(c+' race'+(c>1?'s':'')+' completed on '+g+' ground today');
  }

  // Recent winners — last 5 as individual items
  var recent=winners.slice(-5).reverse();
  recent.forEach(function(w){
    var jkLabel=w.jockey?' — '+fmtJockey(w.jockey):'';
    items.push('[WIN] '+w.time+(w.course?' '+w.course:'')+': '+w.horse+jkLabel);
  });

  return items.length?items:[totalRacesResult+' result'+(totalRacesResult>1?'s':'')+' processed today'];
}

// News items the ticker never surfaces: abandoned meetings and declared
// non-runners. Pulled separately from _tpBuildItems (which is result/form
// focused) so both the ticker and the expanded feed panel can show them.
function _tpNewsItems(races){
  var items=[];
  var filtered=(races||[]).filter(function(m){return _tpIsGB(m.course||m.venue||'');});
  var abandonedCourses=[];
  var nrList=[];
  filtered.forEach(function(meeting){
    var course=meeting.course||meeting.venue||'';
    var meetingRaces=meeting.runners?[meeting]:(meeting.races||[]);
    meetingRaces.forEach(function(race){
      if((race.race_status||'')==='abandoned'&&course&&abandonedCourses.indexOf(course)===-1){
        abandonedCourses.push(course);
      }
      var runners=race.runners||race.horses||[];
      runners.forEach(function(r){
        var isNR=r.non_runner||r.isNonRunner||String(r.status||'').toLowerCase()==='nr'||
          String(r.jockey||'').toUpperCase()==='NON-RUNNER'||String(r.jockey||'').toUpperCase()==='NR'||
          String(r.number||'').toUpperCase()==='NR';
        if(isNR){
          var horse=r.horse||r.name||'';
          if(horse)nrList.push(horse+(course?' ('+course+')':''));
        }
      });
    });
  });
  abandonedCourses.forEach(function(c){items.push('[ABANDON] '+c+' meeting abandoned');});
  if(nrList.length){
    if(nrList.length<=3){nrList.forEach(function(n){items.push('[NR] Non-runner: '+n);});}
    else{items.push('[NR] '+nrList.length+' non-runners declared today');}
  }
  return items;
}

function _tpRelTime(ts){
  if(!ts)return'';
  var s=Math.floor((Date.now()-ts)/1000);
  if(s<60)return'just now';
  var m=Math.floor(s/60);
  if(m<60)return m+'m ago';
  return Math.floor(m/60)+'h ago';
}

// ── News ticker (design update 3) — replaces the old single-line Track
// Pulse bar below for ui-new. Built from the exact same _tpBuildItems/
// _tpNewsItems data (no new items invented); renderTrackPulse() itself is
// left fully intact and still runs for ?ui=old.

// Pulls a course name out of a tagged ticker string where the item clearly
// ties to one race (declared time + course embedded in the text), so a tap
// can jump straight to that race's result. Returns null for anything
// aggregate (a strike-rate summary, a multi-runner trainer line, etc.) —
// those open the news panel instead.
function _nuTickerCourseFor(raw){
  var s=(raw||'').replace(/^\[[A-Z_]+\]\s*/,'');
  var m;
  if((m=s.match(/^First off: \d{1,2}:\d{2} (.+)$/)))return m[1];
  if((m=s.match(/^Last race: \d{1,2}:\d{2} (.+)$/)))return m[1];
  if((m=s.match(/^\d{1,2}:\d{2}(?: ([^:]+))?: /)))return(m[1]||'').trim()||null;
  if((m=s.match(/— \d{1,2}:\d{2} ([^·(]+)/)))return m[1].trim();
  if((m=s.match(/runs \d{1,2}:\d{2} at ([^—]+)/)))return m[1].trim();
  if((m=s.match(/^(.+) meeting abandoned$/)))return m[1];
  if((m=s.match(/^Non-runner: .+\(([^)]+)\)$/)))return m[1];
  return null;
}

function _nuOpenRaceResult(course,raw){
  const m=String(raw||'').match(/\b\d{1,2}:\d{2}\b/);
  _rcGoToRace(course,m?m[0]:'');
}

function _nuOpenFeedPanel(){
  window._tpFeedOpen=true;
  renderFeedPanel();
}

function _nuTickerTogglePause(){
  var wrap=document.getElementById('t-nu-ticker-viewport');
  var btn=document.getElementById('t-nu-ticker-pause-btn');
  if(!wrap||!btn)return;
  window._nuTickerPaused=!window._nuTickerPaused;
  wrap.classList.toggle('nu-ticker-paused',window._nuTickerPaused);
  btn.setAttribute('aria-pressed',window._nuTickerPaused?'true':'false');
  var pauseIcon=btn.querySelector('.nu-ticker-icon-pause'),playIcon=btn.querySelector('.nu-ticker-icon-play');
  if(pauseIcon)pauseIcon.style.display=window._nuTickerPaused?'none':'';
  if(playIcon)playIcon.style.display=window._nuTickerPaused?'':'none';
}
function _nuTickerHoldStart(){
  var vp=document.getElementById('t-nu-ticker-viewport');
  if(vp)vp.classList.add('nu-ticker-holding');
}
function _nuTickerHoldEnd(){
  var vp=document.getElementById('t-nu-ticker-viewport');
  if(vp)vp.classList.remove('nu-ticker-holding');
}

function _nuRenderTicker(){
  var wrap=document.getElementById('t-nu-ticker');
  var track=document.getElementById('t-nu-ticker-track');
  if(!wrap||!track)return;
  var races=(window._todayResultsCache||
    (window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races)))||[];
  if(!races.length){wrap.style.display='none';return;}

  var items=_tpNewsItems(races).concat(_tpBuildItems(races));
  if(!items.length){
    var rcRaces=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
    items=_tpWaitItems(rcRaces);
    if(!items.length){wrap.style.display='none';return;}
  }

  wrap.style.display='flex';
  window._nuTickerItems=items;

  function itemHtml(t,idx,hidden){
    var cls='nu-ticker-item-btn';
    var display=t;
    if(t.startsWith('[WIN]')){cls+=' nu-ticker-item-highlight';display=t.slice(5).trimStart();}
    else if(t.startsWith('[HOT_JK]')){cls+=' nu-ticker-item-highlight';display=t.slice(8).trimStart();}
    else if(t.startsWith('[HOT_TR]')){cls+=' nu-ticker-item-highlight';display=t.slice(8).trimStart();}
    else if(t.startsWith('[TR]')){display=t.slice(4).trimStart();}
    else if(t.startsWith('[FAV_UP]')){cls+=' nu-ticker-item-highlight';display=t.slice(8).trimStart();}
    else if(t.startsWith('[FAV_DN]')){cls+=' nu-ticker-item-warn';display=t.slice(8).trimStart();}
    else if(t.startsWith('[ABANDON]')){cls+=' nu-ticker-item-warn';display=t.slice(9).trimStart();}
    else if(t.startsWith('[NR]')){display=t.slice(4).trimStart();}
    var attrs=hidden?' tabindex="-1" aria-hidden="true"':' data-nu-ticker-idx="'+idx+'"';
    return'<button type="button" class="'+cls+'"'+attrs+'>'+esc(display)+'</button><span class="nu-ticker-sep" aria-hidden="true">•</span>';
  }

  var reducedMotion=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var first=items.map(function(t,i){return itemHtml(t,i,false);}).join('');
  var second=reducedMotion?'':items.map(function(t,i){return itemHtml(t,i,true);}).join('');
  track.innerHTML=first+second;

  // Speed, not a fixed duration — a busy day's ticker has much more text,
  // so a fixed ~45s loop raced past far faster than a quiet day's. 55px/s
  // reads comfortably; the single-set width is half the (doubled) track.
  if(!reducedMotion){
    var singleSetWidth=track.scrollWidth/2;
    var duration=Math.max(20,singleSetWidth/55);
    track.style.animationDuration=duration+'s';
  }

  // Event delegation on the stable track element — survives re-renders
  // (only its innerHTML changes, the node itself persists) and sidesteps
  // any escaping concerns from embedding raw item text in attributes.
  if(!track._nuClickBound){
    track._nuClickBound=true;
    track.addEventListener('click',function(ev){
      var btn=ev.target.closest('[data-nu-ticker-idx]');
      if(!btn)return;
      var idx=parseInt(btn.getAttribute('data-nu-ticker-idx'),10);
      var raw=(window._nuTickerItems||[])[idx];
      if(raw==null)return;
      var course=_nuTickerCourseFor(raw);
      if(course)_nuOpenRaceResult(course,raw);
      else _nuOpenFeedPanel();
    });
  }
  var vp=document.getElementById('t-nu-ticker-viewport');
  if(vp&&!vp._nuHoldBound){
    vp._nuHoldBound=true;
    vp.addEventListener('pointerdown',_nuTickerHoldStart);
    vp.addEventListener('pointerup',_nuTickerHoldEnd);
    vp.addEventListener('pointerleave',_nuTickerHoldEnd);
    vp.addEventListener('pointercancel',_nuTickerHoldEnd);
  }
}

function renderTrackPulse(){
  var el=document.getElementById('t-track-pulse');
  if(!el)return;
  if(document.body.classList.contains('ui-new')){
    el.style.display='none';
    _nuRenderTicker();
    return;
  }
  var races=(window._todayResultsCache||
    (window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races)))||[];
  if(!races.length){el.style.display='none';return;}

  var items=_tpNewsItems(races).concat(_tpBuildItems(races));
  // No results processed yet — show a standing-by message rather than hiding
  if(!items.length){
    var rcRaces=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
    items=_tpWaitItems(rcRaces);
    if(!items.length){el.style.display='none';return;}
  }

  // Double items so the CSS scroll loop is perfectly seamless
  var doubled=items.concat(items);

  el.style.display='block';
  el.innerHTML=
    '<div class="tp-bar" onclick="toggleTodayFeed()" style="cursor:pointer;">'
      +'<div class="tp-label"><svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><rect x="2" y="9" width="4" height="6" rx="1"/><path d="M6 9l6-6v18l-6-6"/></svg></div>'
      +'<div class="tp-track-wrap">'
        +'<div class="tp-track">'
          +doubled.map(function(t){
            var cls='tp-item';
            var display=t;
            if(t.startsWith('[WIN]')){cls+=' tp-item-highlight';display=t.slice(5).trimStart();}
            else if(t.startsWith('[HOT_JK]')){cls+=' tp-item-highlight';display=t.slice(8).trimStart();}
            else if(t.startsWith('[HOT_TR]')){cls+=' tp-item-highlight';display=t.slice(8).trimStart();}
            else if(t.startsWith('[TR]')){display=t.slice(4).trimStart();}
            else if(t.startsWith('[FAV_UP]')){cls+=' tp-item-highlight';display=t.slice(8).trimStart();}
            else if(t.startsWith('[FAV_DN]')){cls+=' tp-item-warn';display=t.slice(8).trimStart();}
            else if(t.startsWith('[ABANDON]')){cls+=' tp-item-warn';display=t.slice(9).trimStart();}
            else if(t.startsWith('[NR]')){display=t.slice(4).trimStart();}
            return'<span class="'+cls+'">'+display+'</span><span class="tp-sep">·</span>';
          }).join('')
        +'</div>'
      +'</div>'
      +'<div class="tp-chevron'+(window._tpFeedOpen?' tp-chevron-open':'')+'"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg></div>'
    +'</div>';
}

function toggleTodayFeed(){
  window._tpFeedOpen=!window._tpFeedOpen;
  renderTrackPulse();
  renderFeedPanel();
}

function renderFeedPanel(){
  var el=document.getElementById('t-feed-panel');
  if(!el)return;
  if(!window._tpFeedOpen){el.style.display='none';return;}
  var races=(window._todayResultsCache||
    (window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races)))||[];
  if(!races.length){el.style.display='none';return;}

  var items=_tpNewsItems(races).concat(_tpBuildItems(races));
  if(!items.length){el.style.display='none';return;}

  function rowFor(t){
    var cls='feed-neutral',display=t;
    if(t.startsWith('[WIN]')){cls='feed-win';display=t.slice(5).trimStart();}
    else if(t.startsWith('[HOT_JK]')){cls='feed-hot';display=t.slice(8).trimStart();}
    else if(t.startsWith('[HOT_TR]')){cls='feed-hot';display=t.slice(8).trimStart();}
    else if(t.startsWith('[TR]')){display=t.slice(4).trimStart();}
    else if(t.startsWith('[FAV_UP]')){cls='feed-good';display=t.slice(8).trimStart();}
    else if(t.startsWith('[FAV_DN]')){cls='feed-bad';display=t.slice(8).trimStart();}
    else if(t.startsWith('[ABANDON]')){cls='feed-bad';display=t.slice(9).trimStart();}
    else if(t.startsWith('[NR]')){cls='feed-warn';display=t.slice(4).trimStart();}
    return'<div class="feed-item '+cls+'"><span class="feed-dot"></span><span class="feed-text">'+display+'</span></div>';
  }

  var isNew=document.body.classList.contains('ui-new');
  el.style.display='block';
  el.innerHTML='<div class="feed-panel">'
    +(isNew?'<div class="nu-feed-hdr"><span>News</span><button type="button" class="nu-feed-close" onclick="toggleTodayFeed()" aria-label="Close">×</button></div>':'')
    +'<div class="feed-list">'+items.map(rowFor).join('')+'</div>'
    +'<div class="feed-footer">Updated '+_tpRelTime(window._tpLastRefreshAt)+' · refreshes every 5 min</div>'
  +'</div>';
}

// Merge racecard + results into a unified race list so checkWatchlistRunners
// sees both declared runners AND finishing positions in a single pass.
function _mergeRacecardsAndResults(){
  const rcRaces=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
  const resRaces=window._todayResultsCache||[];
  if(!resRaces.length)return rcRaces;
  if(!rcRaces.length)return resRaces;
  // Index results by course+time for fast lookup
  const resIdx={};
  resRaces.forEach(function(r){
    const key=(r.course||r.venue||'').toLowerCase().trim()+'|'+(r.off||r.off_time||r.time||'');
    resIdx[key]=r;
  });
  // Return merged list: result version if available (has positions), else racecard version
  return rcRaces.map(function(rc){
    const key=(rc.course||rc.venue||'').toLowerCase().trim()+'|'+(rc.off||rc.off_time||rc.time||'');
    return resIdx[key]||rc;
  }).concat(resRaces.filter(function(r){
    const key=(r.course||r.venue||'').toLowerCase().trim()+'|'+(r.off||r.off_time||r.time||'');
    return !rcRaces.some(function(rc){
      return (rc.course||rc.venue||'').toLowerCase().trim()+'|'+(rc.off||rc.off_time||rc.time||'')=== key;
    });
  }));
}

async function initTrackPulse(){
  await fetchTodayResults();
  window._tpLastRefreshAt=Date.now();
  renderTrackPulse();
  renderFeedPanel();

  // Pass merged racecard+results data to watchlist checker so it sees
  // both declared runners AND finishing positions in a single pass
  if(typeof checkWatchlistRunners==='function'){
    const merged=_mergeRacecardsAndResults();
    if(merged.length)checkWatchlistRunners(merged);
  }

  // Settle league picks — wait for leagues to finish loading if needed
  function _doLgSync(){
    if(typeof lgSyncResults==='function'&&window._todayResultsCache&&window._todayResultsCache.length){
      if(typeof _lgLoaded!=='undefined'&&!_lgLoaded&&!_lgFailed){
        // Leagues not loaded yet — retry in 3 seconds
        setTimeout(_doLgSync,3000);
        return;
      }
      lgSyncResults();
    }
  }
  _doLgSync();

  // Auto-settle personal bets
  if(window._todayResultsCache&&window._todayResultsCache.length){
    syncBetResults(window._todayResultsCache);
  }
  _rcRedrawRaces();

  // Refresh every 5 minutes while the app is open — bust caches so results are genuinely fresh
  if(window._tpRefreshTimer)clearInterval(window._tpRefreshTimer);
  window._tpRefreshTimer=setInterval(function(){if(document.visibilityState==='visible')_tpRefreshResults();},5*60*1000);
}

// Shared by the 5-minute timer above and the visibilitychange listener below.
// Pulled out so returning to a backgrounded tab/PWA can force the same fresh
// refetch without waiting on the interval, which mobile browsers routinely
// suspend while the app isn't in the foreground — see the visibilitychange
// listener's comment for why that matters here.
async function _tpRefreshResults(){
  _newDay();
  const had=typeof rcSwResultsData!=='undefined'?rcSwResultsData:[];
  window._todayResultsCache=null;
  if(typeof rcSwResultsData!=='undefined')rcSwResultsData=[];
  try{ _todayKeep(await callRacingAPI('racecards/free',{})); _rcMarkOutToday(window._todayMeetingsCache); _settleCalledOff(); }catch(e){}
  await fetchTodayResults();
  // The feed didn't answer: keep today's results we already had
  if(had.length&&!rcSwResultsData.length&&String(had[0].date||'').slice(0,10)===td())window._todayResultsCache=rcSwResultsData=had;
  renderTrackPulse();
  renderFeedPanel();
  if(typeof checkWatchlistRunners==='function'){
    const merged=_mergeRacecardsAndResults();
    if(merged.length)checkWatchlistRunners(merged);
  }
  if(typeof lgSyncResults==='function'&&window._todayResultsCache&&window._todayResultsCache.length){
    lgSyncResults();
  }
  if(window._todayResultsCache&&window._todayResultsCache.length){
    syncBetResults(window._todayResultsCache);
  }
  window._tpLastRefreshAt=Date.now();
  _rcRedrawRaces();
  pkBadge();
  _pkAhead();
}

// A watched horse's race can finish while the app is backgrounded/suspended —
// common on mobile, where the OS throttles or kills the 5-minute setInterval
// above once the tab/PWA isn't foregrounded. Without this, reopening the app
// just re-renders Today from whatever stale _todayResultsCache it already had
// (possibly from before the race), so the "Running Today" list never shows
// the finish and the Review button never gets its prefilled position/SP.
// Force a fresh pull whenever the app comes back to the foreground, throttled
// so rapid tab-switching doesn't hammer the API.
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState!=='visible')return;
  if(typeof initTrackPulse!=='function')return;
  const last=window._tpLastRefreshAt||0;
  if(Date.now()-last<60000)return; // already fresh within the last minute
  _tpRefreshResults();
});

// A bet on a race that's been called off is refunded. It's put down as a
// non-runner, so if the feed had it wrong the result still settles it.
function _settleCalledOff(){
  const today=td();let changed=false;
  (D.bets||[]).concat(getVBank().bets||[]).forEach(function(b){
    if(b.date!==today||(b.result&&b.result!=='pending')||!_rcCalledOff(b.track,b.time))return;
    b.result='nr';b.returns=parseFloat(b.stake)||0;changed=true;
  });
  if(!changed)return;
  save();updHdr();renderStats();renderToday();
}

// ── Auto-settle personal bets from race results ───────────────────────────────
function syncBetResults(results){
  results=_todayOnly(results);
  if(!results||!results.length)return;
  const today=td();

  const normHorse=function(s){return(s||'').replace(/\s*\([^)]+\)\s*$/,'').toLowerCase().trim();};
  const normCourse=function(s){return(s||'').toLowerCase().trim();};

  // Build result map: horseName → {pos, numRunners, sp}
  const resultMap={};
  // Race-level lookup too — the Racing API simply omits a non-runner from
  // the results list rather than flagging it, so a horse missing from
  // resultMap could mean either "hasn't run yet" or "was withdrawn". Only
  // a race that's actually settled (has results in here at all) can tell
  // those apart — see the NR fallback in settleBet below.
  const raceMap={};
  results.forEach(function(race){
    const numRunners=(race.runners||race.horses||[]).length;
    const names=new Set();
    const nonFinishers=[];
    let hasFinisher=false;
    (race.runners||race.horses||[]).forEach(function(r){
      const hn=normHorse(r.horse||r.name||'');
      if(!hn)return;
      const posRaw=r.position||r.place||'';
      if(String(posRaw).trim().toUpperCase()==='NR')return; // listed, but didn't run
      names.add(hn);
      if(isNonFinisher(posRaw)){nonFinishers.push({hn,sp:r.sp||r.starting_price||''});return;}
      const pos=parseInt(posRaw);
      if(!posRaw||isNaN(pos))return;
      hasFinisher=true;
      if(!resultMap[hn]){
        resultMap[hn]={pos,numRunners,sp:r.sp||r.starting_price||''};
      }
    });
    const course=normCourse(race.course||race.venue||'');
    // Fell, pulled up etc. — only once the race itself has a result in
    if(hasFinisher)nonFinishers.forEach(function(n){
      if(!resultMap[n.hn])resultMap[n.hn]={pos:null,didNotFinish:true,numRunners,sp:n.sp};
    });
    if(!course||!hasFinisher)return; // no finishing positions = not a settled race
    if(!raceMap[course])raceMap[course]=[];
    raceMap[course].push({off:race.off||race.off_time||race.time||'',names});
  });

  if(!Object.keys(resultMap).length)return;

  // Finds the one race at this bet's course whose off-time matches, so a
  // horse missing from it can be told apart from a horse in a race at the
  // same course that just hasn't gone off yet. Skips silently (stays
  // pending) unless the off-time matches — never guess which race a bet
  // belongs to. That includes when the course has only one result in: early
  // in the day that's just the first race, not necessarily this bet's.
  function _findSettledRace(track,time){
    const races=raceMap[normCourse(track)];
    if(!races||!races.length||!time)return null;
    const tMins=timeToMins(time,track);
    if(tMins===9999)return null; // unreadable time
    const match=races.find(function(r){return Math.abs(timeToMins(r.off,track)-tMins)<=2;});
    return match||null;
  }

  let changed=false;

  // Determine place terms based on field size (standard UK rules)
  function placeTerms(numRunners){
    if(numRunners<=4)return null;       // no place market
    if(numRunners<=7)return'1/4';       // 2 places
    if(numRunners<=12)return'1/5';      // 3 places
    return'1/4';                        // 4+ places (handicaps etc.)
  }

  // How many places paid
  function placesNum(numRunners){
    if(numRunners<=4)return 1;
    if(numRunners<=7)return 2;
    if(numRunners<=12)return 3;
    return 4;
  }

  function settleBet(b){
    if(b.date!==today)return false; // only today's bets
    const hn=normHorse(b.horse||'');
    const res=resultMap[hn];
    if(!res){
      // Not in the results at all — either the race hasn't gone off yet,
      // or (the Racing API omits non-runners entirely rather than
      // flagging them) it was withdrawn. Only worth checking which for a
      // bet that's still actually pending — an already-settled one has
      // nothing left to backfill from a race it was never matched in.
      if(b.result&&b.result!=='pending')return false;
      const settled=_findSettledRace(b.track,b.time);
      if(settled&&!settled.names.has(hn)){
        b.result='nr';
        b.returns=parseFloat(b.stake)||0;
        return true;
      }
      return false;
    }

    let changed=false;

    // Always backfill missing odds/SP and finishing position regardless of settlement status
    if(res.sp){
      if(!b.odds){b.odds=fo(String(res.sp));changed=true;}
      if(!b.oddsDisplay){b.oddsDisplay=String(res.sp);changed=true;}
    }
    if(!b.finishPosition&&res.pos){b.finishPosition=res.pos;changed=true;}

    // A horse that finished, fell or pulled up can't have been a non-runner, so an
    // 'nr' bet reaching here was voided by mistake — fall through and settle it.
    if(b.result&&b.result!=='pending'&&b.result!=='nr')return changed; // already settled — fields filled above, done

    const pos=res.pos;
    const places=placesNum(res.numRunners);
    const betType=b.betType||'win';

    let result;
    if(res.didNotFinish){
      result='loss';
    } else if(pos===1){
      result='win';
    } else if(pos<=places&&(betType==='ew'||betType==='place')){
      result='place';
    } else {
      result='loss';
    }

    // Use stored odds (now guaranteed to exist if SP available) or SP directly
    const oddsRaw=b.oddsDisplay||b.odds||res.sp||'';
    const odDec=fo(String(oddsRaw));
    const ewT=placeTerms(res.numRunners)||'1/4';
    const returns=calcReturns(result,b.stake,odDec,betType,ewT);

    b.result=result;
    b.returns=returns;
    return true;
  }

  // Settle real bets
  (D.bets||[]).forEach(function(b){if(settleBet(b))changed=true;});

  // Settle virtual bets
  const vb=getVBank();
  (vb.bets||[]).forEach(function(b){if(settleBet(b))changed=true;});

  if(changed){
    save();
    if(typeof updHdr==='function')updHdr();
    if(typeof renderStats==='function')renderStats();
    if(typeof renderToday==='function')renderToday();
  }
}

// ── TODAY RACECARD SHEET ──────────────────────────────────────────────────────
function _todayOpenRacecard(course,time,trackedHorse){
  // The new design has a full page for the race, so go there with the horse open
  if(document.body.classList.contains('ui-new')){_rcSeeRace(course,time,trackedHorse);return;}
  const norm=function(s){return(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');};
  const raw=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
  // Flatten meetings → individual races (meetings may have nested .races array)
  const flat=[];
  raw.forEach(function(m){
    const mc=m.course||m.venue||'';
    if(m.runners){flat.push({race:m,course:mc});}
    else{(m.races||[]).forEach(function(r){flat.push({race:r,course:mc});});}
  });
  const found=flat.find(function(item){
    return norm(item.course)==norm(course)&&timeToMins(item.race.off||item.race.off_time||item.race.time||item.race.race_time||'',course)===timeToMins(time,course);
  });
  const race=found&&found.race;
  const runners=(race&&(race.runners||race.horses||[]))||[];

  const ov=document.getElementById('t-racecard-sheet');
  if(!ov){
    const el=document.createElement('div');
    el.id='t-racecard-sheet';
    el.style.cssText='position:fixed;inset:0;z-index:2000;display:flex;flex-direction:column;justify-content:flex-end;';
    document.body.appendChild(el);
  }
  const sheet=document.getElementById('t-racecard-sheet');

  let rows='';
  if(runners.length){
    const trackHn=norm(trackedHorse);
    runners.filter(function(r){return String(r.jockey||'').toUpperCase()!=='NON-RUNNER'&&String(r.number||'').toUpperCase()!=='NR';}).forEach(function(r){
      const hn=r.horse||r.name||'';
      const isTracked=norm(hn)==trackHn;
      const no=r.number||r.cloth||'';
      const jk=r.jockey||r.jockey_name||'';
      const or=r.ofr||r['or']||r.official_rating||r.rpr||'';
      rows+='<div style="display:flex;align-items:center;gap:10px;padding:10px 16px;border-radius:10px;margin-bottom:4px;'
        +(isTracked?'background:rgba(245,158,11,0.12);border:1.5px solid var(--gld,#f59e0b);':'background:var(--sur2);border:1px solid var(--bdr);')
        +'">'
        +'<span style="min-width:22px;font-size:12px;color:var(--mut);font-weight:700;">'+(no||'·')+'</span>'
        +'<span style="flex:1;font-size:14px;font-weight:'+(isTracked?'800':'600')+';color:'+(isTracked?'var(--gld,#f59e0b)':'var(--txt,#f1f5f9)')+';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+hn+(isTracked?' ★':'')+'</span>'
        +'<span style="font-size:12px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px;">'+jk+'</span>'
        +(or?'<span style="min-width:30px;text-align:right;font-size:12px;color:var(--mut);">OR '+or+'</span>':'')
        +'</div>';
    });
  } else {
    rows='<div style="text-align:center;padding:20px;color:var(--mut);font-size:13px;">No runner data in cache — check Racecards tab</div>';
  }

  const raceMeta=[time,course].filter(Boolean).join(' · ')+(race&&race.distance?' · '+(race.distance||race.dist||''):'');
  sheet.innerHTML=''
    +'<div onclick="_todayCloseRacecard()" style="flex:1;background:rgba(0,0,0,0.55);"></div>'
    +'<div style="background:var(--sur);border-radius:20px 20px 0 0;max-height:70vh;overflow-y:auto;padding-bottom:env(safe-area-inset-bottom,0);">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;padding:16px 16px 12px;">'
        +'<div>'
          +'<div style="font-size:15px;font-weight:700;color:var(--txt,#f1f5f9);">'+course+'</div>'
          +'<div style="font-size:12px;color:var(--mut);">'+raceMeta+'</div>'
        +'</div>'
        +'<button onclick="_todayCloseRacecard()" style="background:none;border:none;color:var(--mut);font-size:20px;cursor:pointer;padding:4px;">✕</button>'
      +'</div>'
      +'<div style="padding:0 12px 16px;">'
        +rows
      +'</div>'
    +'</div>';
  sheet.style.display='flex';
  document.body.style.overflow='hidden';
}

function _todayCloseRacecard(){
  const s=document.getElementById('t-racecard-sheet');
  if(s)s.style.display='none';
  document.body.style.overflow='';
}

// ── TODAY VIRTUAL BET SHEET ───────────────────────────────────────────────────
function _todayOpenVirtBet(horse,course,time,jockey,raceName){
  const ov=document.getElementById('t-vbet-sheet');
  if(!ov){
    const el=document.createElement('div');
    el.id='t-vbet-sheet';
    el.style.cssText='position:fixed;inset:0;z-index:2001;display:flex;flex-direction:column;justify-content:flex-end;';
    document.body.appendChild(el);
  }
  const sheet=document.getElementById('t-vbet-sheet');
  const pv=getPointValue();

  sheet.innerHTML=''
    +'<div onclick="_todayCloseVirtBet()" style="flex:1;background:rgba(0,0,0,0.55);"></div>'
    +'<div style="background:var(--bg2,#151b27);border-radius:20px 20px 0 0;padding:20px 16px calc(20px + env(safe-area-inset-bottom,0));">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">'
        +'<div>'
          +'<div style="font-size:15px;font-weight:700;color:#a78bfa;">Virtual Bet</div>'
          +'<div style="font-size:13px;font-weight:600;color:var(--txt,#f1f5f9);">'+horse+'</div>'
          +'<div style="font-size:12px;color:var(--mut);">'+(raceName||([time,course].filter(Boolean).join(' · ')))+'</div>'
        +'</div>'
        +'<button onclick="_todayCloseVirtBet()" style="background:none;border:none;color:var(--mut);font-size:20px;cursor:pointer;padding:4px;">✕</button>'
      +'</div>'
      +'<div style="margin-bottom:14px;">'
        +'<div style="font-size:12px;color:var(--mut);margin-bottom:8px;font-weight:600;">BET TYPE</div>'
        +'<div style="display:flex;gap:8px;" id="tvb-type-row">'
          +['win','place','ew'].map(function(t){return'<button onclick="_tvbSetType(\''+t+'\')" id="tvb-t-'+t+'" style="flex:1;padding:9px 0;font-size:13px;font-weight:600;border-radius:8px;border:2px solid '+(t==='win'?'#7c3aed':'var(--bdr,#2a3347)')+';background:'+(t==='win'?'rgba(124,58,237,0.15)':'none')+';color:'+(t==='win'?'#a78bfa':'var(--mut)')+';cursor:pointer;">'+t.toUpperCase()+'</button>';}).join('')
        +'</div>'
      +'</div>'
      +'<div style="margin-bottom:18px;">'
        +'<div style="font-size:12px;color:var(--mut);margin-bottom:8px;font-weight:600;">STAKE (£)</div>'
        +'<input id="tvb-stake" type="number" min="0.5" step="0.5" value="'+pv+'" style="width:100%;box-sizing:border-box;padding:11px 12px;font-size:16px;background:var(--card,#1e2433);border:2px solid var(--bdr,#2a3347);border-radius:10px;color:var(--txt,#f1f5f9);outline:none;">'
        +'<div style="font-size:11px;color:var(--mut);margin-top:5px;">Point value: £'+pv+' — EW doubles stake outlay</div>'
      +'</div>'
      +'<button onclick="_tvbSave(\''+horse.replace(/'/g,"\\'")+'\','
        +'\''+course.replace(/'/g,"\\'")+'\','
        +'\''+time+'\','
        +'\''+jockey.replace(/'/g,"\\'")+'\','
        +'\''+raceName.replace(/'/g,"\\'")+'\''
        +')" style="width:100%;padding:13px 0;font-size:15px;font-weight:700;background:#7c3aed;color:#fff;border:none;border-radius:10px;cursor:pointer;">Save Virtual Bet</button>'
    +'</div>';
  sheet._vbType='win';
  sheet.style.display='flex';
  document.body.style.overflow='hidden';
}

function _tvbSetType(t){
  const sheet=document.getElementById('t-vbet-sheet');
  if(!sheet)return;
  sheet._vbType=t;
  ['win','place','ew'].forEach(function(x){
    const b=document.getElementById('tvb-t-'+x);
    if(!b)return;
    const on=x===t;
    b.style.borderColor=on?'#7c3aed':'var(--bdr,#2a3347)';
    b.style.background=on?'rgba(124,58,237,0.15)':'none';
    b.style.color=on?'#a78bfa':'var(--mut)';
  });
}

function _tvbSave(horse,course,time,jockey,raceName){
  const sheet=document.getElementById('t-vbet-sheet');
  const stakeEl=document.getElementById('tvb-stake');
  if(!sheet||!stakeEl)return;
  const stake=parseFloat(stakeEl.value)||getPointValue();
  const betType=sheet._vbType||'win';
  const vb=getVBank();
  vb.bets=vb.bets||[];
  const bet={
    id:gid(),
    date:td(),
    horse:horse,
    course:course,
    time:time,
    jockey:jockey,
    raceName:raceName||'',
    betType:betType,
    stake:betType==='ew'?stake*2:stake,
    isVirtual:true,
    result:'pending',
    returns:0,
    createdAt:Date.now()
  };
  vb.bets.push(bet);
  save();
  _todayCloseVirtBet();
  if(typeof renderToday==='function')renderToday();
  if(typeof updHdr==='function')updHdr();
}

function _todayCloseVirtBet(){
  const s=document.getElementById('t-vbet-sheet');
  if(s)s.style.display='none';
  document.body.style.overflow='';
}
