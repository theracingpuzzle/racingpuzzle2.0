// ─── UI SHELL ─── shell height, mode, swipe engine, header

const NAV_SWIPE_IDS = ['today','races','results','tracker'];
const NAV_CARD_MAP  = {today:0, races:1, results:2, tracker:3};

function setH(){
  // On desktop (≥768px) nav is a fixed sidebar — shell fills full height minus
  // header only. Below that breakpoint, app.css sizes the shell with flexbox
  // instead (a JS window.innerHeight read can go stale right after an
  // installed PWA launches, leaving a blank gap below the bottom nav).
  const isDesktop = window.innerWidth >= 768;
  if(isDesktop){
    const tTop = document.createElement('div');
    tTop.style.cssText = 'position:fixed;top:env(safe-area-inset-top,0px);height:0;pointer-events:none;visibility:hidden;';
    document.body.appendChild(tTop);
    const sat = tTop.getBoundingClientRect().top;
    document.body.removeChild(tTop);
    // nu-fullscreen (ui-new Races/Results — redesign/designs/Races.html has
    // no shared header at all) hides .hdr via CSS, so the 56px it normally
    // takes isn't there to subtract.
    const hdrH = document.body.classList.contains('nu-fullscreen') ? 0 : 56;
    document.documentElement.style.setProperty('--shell-h', (window.innerHeight - hdrH - sat - 34) + 'px');
  }
}
setH();
window.addEventListener('resize', setH);
window.addEventListener('orientationchange', function(){ setTimeout(setH, 300); });

// ─── NAV COLLAPSE (desktop) ───
(function(){
  if(localStorage.getItem('rp-nav-collapsed')==='1') document.body.classList.add('nav-collapsed');
})();
function toggleNavCollapse(){
  const collapsed = document.body.classList.toggle('nav-collapsed');
  localStorage.setItem('rp-nav-collapsed', collapsed ? '1' : '0');
  setH(); // recalc shell height
}

// ─── MODE ───
let mode='sw';
function setMode(m){
  mode=m;
  const sw=document.getElementById('sw-shell'),cmd=document.getElementById('cmd-shell');
  sw.classList.toggle('gone',m!=='sw');
  cmd.classList.toggle('on',m==='cmd');
  document.body.classList.toggle('swipe-mode',m==='sw');
  // cmd shell removed — content now in swipe cards
  updHdr();
}
function goHome(){if(mode!=='sw')navTo('today');else goTo(0);}

// ─── NAV ───
function navTo(id){
  if(id==='settings'&&document.body.classList.contains('ui-new')){_pfOpen('settings');return;}
  if(mode!=='sw')setMode('sw');
  const idx={today:0,races:1,results:2,tracker:3,watch:3,stats:4,leagues:5,settings:6}[id];
  if(idx!=null)goTo(idx);
}

const _NAV_IDS=['today','races','results','tracker','stats','leagues'];
function updNav(activeId){
  const isNew=document.body.classList.contains('ui-new');
  _NAV_IDS.forEach(function(id){
    const el=document.getElementById('bn-'+id);
    if(!el)return;
    const on=id===activeId;
    el.classList.toggle('on',on);
  });
  // Races/Results/Leagues/Tracker/Stats go full-screen under ui-new, same as
  // the designs (no shared header) — the shell height calc needs to know,
  // since it normally reserves space for the header on desktop.
  document.body.classList.toggle('nu-fullscreen', isNew&&(activeId==='races'||activeId==='leagues'||activeId==='tracker'||activeId==='stats'));
  setH();
}


// ─── NEW VERSIONS ───
// The phone opens the copy it saved last time and fetches a new one behind it.
// Once that's ready: swap straight over if you've only just opened the app and
// haven't touched it, otherwise offer it, so nothing you're typing is lost.
let _appTouched=false,_appUpdating=false;
['pointerdown','keydown'].forEach(function(t){document.addEventListener(t,function(){_appTouched=true;},{capture:true,once:true});});
async function appReload(){
  if(_appUpdating)return;
  _appUpdating=true;
  // Loading reads the account back over this phone, so send anything unsaved first
  try{if(window._rpAccessToken&&window._rpBooted)await Promise.race([_supaFlushSilent(),new Promise(function(r){setTimeout(r,4000);})]);}catch(e){}
  location.reload();
}
function appNewVersion(){
  if(!_appTouched&&performance.now()<15000){_appUpdating=true;location.reload();return;}
  if(document.getElementById('nu-update'))return;
  const d=document.createElement('div');
  d.id='nu-update';d.setAttribute('role','status');
  d.innerHTML='<span>A new version is ready</span><button onclick="this.textContent=\'Updating…\';appReload()">Update</button>';
  document.body.appendChild(d);
}
async function appCheckUpdate(btn){
  const say=function(t){if(btn&&btn.isConnected)btn.textContent=t;};
  say('Checking…');
  try{
    const reg=await navigator.serviceWorker.getRegistration();
    if(!reg)throw new Error('none');
    await reg.update();
    say(reg.installing||reg.waiting||document.getElementById('nu-update')?'Getting the new one…':'You’ve got the latest');
  }catch(e){say('Couldn’t check. Try again');}
}
if('serviceWorker' in navigator){
  // Only a change of version: the first visit has none to change from
  let had=!!navigator.serviceWorker.controller,at=Date.now();
  navigator.serviceWorker.addEventListener('controllerchange',function(){if(had)appNewVersion();had=true;});
  // An app left open never looks by itself
  document.addEventListener('visibilitychange',function(){
    if(document.visibilityState!=='visible'||Date.now()-at<1800000)return;
    at=Date.now();
    navigator.serviceWorker.getRegistration().then(function(r){return r&&r.update();}).catch(function(){});
  });
}

// ─── SWIPE ENGINE ───
let cur=0,drag=false,sx=0,dx=0,px=0,pt=0,vel=0;
const swShell=document.getElementById('sw-shell');
const bNav=document.getElementById('bnav');
const cEls=CARDS.map((_,i)=>document.getElementById('c'+i));

function getTX(e){return e.touches?e.touches[0].clientX:e.clientX;}

function onStart(e){
  // only swipe if mode is sw
  if(mode!=='sw')return;
  drag=true;sx=getTX(e);px=sx;
  pt=performance.now();vel=0;dx=0;
}
function onMove(e){
  if(!drag)return;
  e.preventDefault();
  const x=getTX(e),now=performance.now(),dt=now-pt;
  if(dt>0)vel=(x-px)/dt;
  px=x;pt=now;dx=x-sx;
  rpos(dx,true);
}
function onEnd(){
  if(!drag)return;
  drag=false;
  // If barely moved it's a tap — let the button's onclick handle it
  if(Math.abs(dx)<8&&Math.abs(vel)<.15){dx=0;vel=0;return;}
  const order=_swOrder(),at=order.indexOf(cur),n0=order.length;
  let n=cur;
  if(dx<-40||vel<-.3)n=order[(at+1)%n0];              // swipe left: next page, then back round to Today
  else if(dx>40||vel>.3)n=order[at<=0?n0-1:at-1];     // swipe right: the page before
  goTo(n);dx=0;vel=0;
}

if(bNav){
  bNav.addEventListener('touchstart',onStart,{passive:true});
  bNav.addEventListener('touchmove',onMove,{passive:false});
  bNav.addEventListener('touchend',onEnd,{passive:true});
  bNav.addEventListener('touchcancel',onEnd,{passive:true});
  bNav.addEventListener('mousedown',onStart);
}
document.addEventListener('mousemove',e=>{if(drag)onMove(e);});
document.addEventListener('mouseup',()=>{if(drag)onEnd();});

// The new design shows results inside Races, so it has no Results card: swipes
// pass over it and links to it open the results on Races.
const RESULTS_CARD=CARDS.findIndex(c=>c.id==='results');
function _noResultsCard(){return document.body.classList.contains('ui-new');}

// Swipe order, the same as the bottom bar (css/new.css puts Leagues after Races).
// Settings isn't in it: that's only reached from the profile button.
function _swOrder(){
  const ids=document.body.classList.contains('ui-new')?['today','cards','leagues','watch','stats']:['today','cards','results','watch','stats','leagues'];
  return ids.map(function(id){return CARDS.findIndex(function(c){return c.id===id;});});
}
// How many pages away each card sits. The order goes round, so the last page
// waits to the left of the first, and the first to the right of the last.
function _swRels(){
  const order=_swOrder(),n=order.length,pos=function(i){const k=order.indexOf(i);return k<0?n:k;};
  const here=pos(cur);
  return CARDS.map(function(_,i){
    const p=pos(i);
    if(here===0&&p===n-1)return -1;
    if(here===n-1&&p===0)return 1;
    return p-here;
  });
}
let _swWas=null,_swWasCur=0;

function rpos(off=0,isDrag=false){
  const W=window.innerWidth,rels=_swRels();
  cEls.forEach((el,i)=>{
    const rel=rels[i];
    // A page that changes sides jumps there out of sight, not across the screen
    const jumps=_swWas&&i!==cur&&i!==_swWasCur&&_swWas[i]*rel<0;
    const tilt=isDrag&&i===cur?off*.01:0;
    const sc=i===cur?Math.max(.93,1-Math.abs(off)*.00015):.93;
    el.style.transition=isDrag||jumps?'none':'transform .38s cubic-bezier(.25,.46,.45,.94)';
    el.style.transform=`translateX(${rel*W+off}px) scale(${sc}) rotate(${tilt}deg)`;
    el.style.opacity=i===cur?'1':Math.abs(rel)===1?'0.4':'0';
  });
  _swWas=rels;_swWasCur=cur;
}

function goTo(i){
  if(i===RESULTS_CARD&&_noResultsCard()){i=RESULTS_CARD-1;rcSwSetDay('today');_rcMeet='';_rcShowResults=true;}
  if(i!==1){_rcFromToday=null;_rcRead=null;_rcFromRead=false;}
  cur=i;
  rpos(0,false);
  // Sync bottom nav
  const navKeys=['today','races','results','tracker','stats','leagues','settings'];
  updNav(navKeys[i]||'today');
  renderSwCard();
  const hb=document.getElementById('hbtn');if(hb)hb.classList.toggle('vis',i!==0);
  setTimeout(()=>cEls.forEach(el=>el.style.transition='none'),420);
  // A tap on a page still sliding in can nudge the row sideways
  const dk=document.getElementById('deck');if(dk){dk.scrollLeft=0;setTimeout(()=>{dk.scrollLeft=0;},430);}
}

function go(i){goTo(i);}
// bldDots / updDots kept as no-ops for any lingering calls
function bldDots(){}
function updDots(){}

function renderSwCard(){
  const id=CARDS[cur].id;
  if(id==='today')renderToday();
  if(id==='cards')rcSwipeInit();
  if(id==='results')rcSwLoadResults();
  if(id==='watch')renderWatchlist();
  if(id==='stats'){const _sc=document.querySelector('#c4 .cin');if(_sc)_sc.scrollTop=0;if(typeof renderStats==='function')renderStats();if(typeof renderHist==='function')renderHist();}
  if(id==='settings'){const _sc=document.querySelector('#c6 .cin');if(_sc)_sc.scrollTop=0;setTab('banks',document.querySelector('.set-tab'));}
  if(id==='leagues'){if(typeof lgInit==='function')lgInit();}
}

// ─── BALANCE VISIBILITY TOGGLE ───────────────────────────────────────────────
function _applyBalanceVisibility(){
  const hidden=!!(D.settings&&D.settings.balancesHidden);
  const btn=document.getElementById('hdr-bal-toggle');
  if(btn){btn.title=hidden?'Show balances':'Hide balances';btn.setAttribute('aria-label',btn.title);}
  // The new design shows dots instead (.bal-hidden in css/new.css)
  const nu=document.body.classList.contains('ui-new'),blur=hidden&&!nu;
  document.body.classList.toggle('bal-hidden',hidden&&nu);
  const wrap=document.getElementById('hdr-bal-wrap');
  const eye=document.getElementById('hdr-bal-eye');
  if(wrap){
    const vals=wrap.querySelectorAll('.hdr-bal-val');
    vals.forEach(function(el){
      el.style.filter=blur?'blur(6px)':'';
      el.style.userSelect=blur?'none':'';
    });
  }
  // Also blur today page P&L tiles
  ['tpnl','t-real-bank-sub','t-virt-pnl','t-virt-bank-sub'].forEach(function(id){
    const el=document.getElementById(id);
    if(el){el.style.filter=blur?'blur(6px)':'';el.style.userSelect=blur?'none':'';}
  });
  if(eye){
    if(hidden){
      eye.innerHTML='<path d="M2 10s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6z"/><circle cx="10" cy="10" r="2.5"/><path d="M3 2l14 16"/>';
    } else {
      eye.innerHTML='<path d="M2 10s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6z"/><circle cx="10" cy="10" r="2.5"/>';
    }
  }
}
function toggleBalanceVisibility(){
  if(!D.settings)D.settings={};
  D.settings.balancesHidden=!D.settings.balancesHidden;
  save();
  _applyBalanceVisibility();
}

// ─── HEADER FLASH — visual confirmation when a balance changes ───
function flashHdrBalance(mode, deductedAmount){
  // mode: 'real' | 'virt'
  const elId = mode==='virt' ? 'hvbank' : 'hbank';
  const el = document.getElementById(elId);
  const col = mode==='virt' ? '#ea580c' : '#1d4ed8';
  if(el){
    // pulse the number
    el.style.transition='transform .15s,color .15s';
    el.style.transform='scale(1.25)';
    el.style.color=col;
    setTimeout(function(){
      el.style.transform='scale(1)';
      el.style.color='';
    },700);
  }
  // Toast
  if(deductedAmount&&deductedAmount>0){
    const label = mode==='virt' ? 'Virtual bank' : 'Real bank';
    const toast = document.createElement('div');
    toast.setAttribute('aria-live','polite');
    toast.style.cssText='position:fixed;bottom:80px;left:50%;transform:translateX(-50%);'
      +'background:'+col+';color:#fff;font-size:13px;font-weight:600;'
      +'padding:8px 18px;border-radius:20px;z-index:99999;'
      +'box-shadow:0 4px 18px rgba(0,0,0,.35);pointer-events:none;'
      +'opacity:0;transition:opacity .2s;white-space:nowrap;';
    toast.textContent='−£'+parseFloat(deductedAmount).toFixed(2)+' from '+label;
    document.body.appendChild(toast);
    requestAnimationFrame(function(){
      toast.style.opacity='1';
      setTimeout(function(){
        toast.style.opacity='0';
        setTimeout(function(){ toast.remove(); }, 250);
      }, 2400);
    });
  }
}

// ─── HEADER ───
// Days in a row the app has been opened, up to today (or yesterday, if today
// isn't recorded yet). Steps in UTC to match td(): local steps skip a day when
// the clocks go back.
function _dayStreak(){
  const days=new Set((D.dailyLog||[]).map(function(d){return d.date;}));
  const d=new Date(td());
  const key=function(){return d.toISOString().slice(0,10);};
  if(!days.has(key()))d.setUTCDate(d.getUTCDate()-1);
  let n=0;
  while(days.has(key())){n++;d.setUTCDate(d.getUTCDate()-1);}
  return n;
}

// Opening the app counts towards the streak. Sends only today's row, and never
// over an existing one, rather than save(): a full sync from a phone that has
// been asleep could overwrite newer data from another device.
function recordVisit(){
  const today=td();
  D.dailyLog=D.dailyLog||[];
  if(D.dailyLog.some(function(l){return l.date===today;}))return false;
  D.dailyLog.push({date:today,visited:true,checkedIn:false,mood:'neutral',notes:'',tracks:[],createdAt:Date.now()});
  saveLocal();
  if(window._rpAccessToken&&SUPA_USER_ID){
    fetch(SUPA_URL+'/rest/v1/daily_log?on_conflict=user_id,log_date',{
      method:'POST',
      headers:{'Content-Type':'application/json','apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Prefer':'resolution=ignore-duplicates,return=minimal'},
      body:JSON.stringify([{user_id:SUPA_USER_ID,log_date:today,visited:true}])
    }).then(function(r){if(!r.ok)console.warn('Streak not synced:',r.status);}).catch(function(){});
  }
  return true;
}

// Phones keep the app in memory overnight, so coming back to it on a new day
// has to count too
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState!=='visible'||!window._rpBooted)return;
  const day=_newDay();
  if(recordVisit()||day){updHdr();renderToday();}
  if(day&&CARDS[cur]&&CARDS[cur].id==='cards')rcSwLoadMeetings();
});

function updHdr(){
  // ── Real bank — settled P&L minus pending stakes ──
  const bankStart=(D.bank&&D.bank.start!=null?+D.bank.start||0:0)+bankMoved(); // with money paid in and taken out
  const realSettledPnl=(D.bets||[]).filter(function(b){return b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr';}).reduce(function(a,b){return a+(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0);},0);
  const realPendingStake=(D.bets||[]).filter(function(b){return !b.result||b.result==='pending';}).reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
  const bankCur=bankStart+realSettledPnl-realPendingStake;
  D.bank.current=bankCur;
  const diff=bankCur-bankStart;
  const arrow=!bankStart?'':diff>0?'<span style="color:#4ade80;font-size:9px;">▲</span>':diff<0?'<span style="color:#f87171;font-size:9px;">▼</span>':'';
  const hbank=document.getElementById('hbank');
  const hbankArrow=document.getElementById('hbank-arrow');
  if(hbank)hbank.textContent=bankCur.toFixed(2);
  if(hbankArrow)hbankArrow.innerHTML=arrow;

  // ── Virtual bank — settled P&L minus pending stakes ──
  const vs=D.vBank&&D.vBank.start!=null?D.vBank.start:500;
  const virtSettledPnl=(D.vBank&&D.vBank.bets||[]).filter(function(b){return b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr';}).reduce(function(a,b){return a+(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0);},0);
  const virtPendingBets=(D.vBank&&D.vBank.bets||[]).filter(function(b){return !b.result||b.result==='pending';});
  // The stored ledger (D.vBank.current, synced to Supabase, used by Stats/
  // settlement maths) only ever subtracts stake actually taken out of the
  // bank at logging time — the shortlister model's own bets never pre-deduct
  // (see _vbWasPreDeducted), so this must match the server's real accounting.
  const virtPendingStake=virtPendingBets.filter(_vbWasPreDeducted).reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
  const vc=vs+virtSettledPnl-virtPendingStake;
  if(D.vBank)D.vBank.current=vc;
  // The header display, though, is "what's actually available to spend" —
  // so it also nets out stake sitting in pending model bets, even though
  // that stake was never literally removed from the ledger above.
  const virtPendingStakeAll=virtPendingBets.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
  // With the model betting in this account, only its own bets move this figure
  const vAvail=vIsSplit()?vBankOf(true).free:vs+virtSettledPnl-virtPendingStakeAll;
  const vdiff=vAvail-vs;
  const varrow=!vs?'':vdiff>0?'<span style="color:#4ade80;font-size:9px;">▲</span>':vdiff<0?'<span style="color:#f87171;font-size:9px;">▼</span>':'';
  const hvbank=document.getElementById('hvbank');
  const hvbankArrow=document.getElementById('hvbank-arrow');
  if(hvbank)hvbank.textContent=vAvail.toFixed(2);
  if(hvbankArrow)hvbankArrow.innerHTML=varrow;

  // ── Streak ──
  const streak=_dayStreak();
  window._streak=streak;
  const st=document.getElementById('tstreak-tile');
  if(st){st.innerHTML='<div style="font-family:var(--font);font-size:26px;font-weight:800;color:var(--txt);margin-bottom:2px;letter-spacing:1px;">'+streak+'</div><div style="font-family:var(--font);font-size:8px;letter-spacing:.15em;text-transform:uppercase;color:var(--mut);">Day Streak</div>';}

}

// ─── Auto-Scroll Widget ───────────────────────────────────────────────────────
(function(){
  var _raf=null, _speed=1.0, _active=false;

  function _scrollTarget(){
    // Find the active card (.card with opacity:1) and return its .cin
    var cards=document.querySelectorAll('.card');
    for(var i=0;i<cards.length;i++){
      var card=cards[i];
      var op=parseFloat(card.style.opacity);
      if(op>=0.99){
        var cin=card.querySelector('.cin');
        if(cin)return cin;
      }
    }
    // CMD mode fallback
    var pane=document.querySelector('.cpane-wrap');
    if(pane&&pane.scrollHeight>pane.clientHeight)return pane;
    return document.scrollingElement||document.documentElement;
  }

  function _tick(){
    var el=_scrollTarget();
    if(el)el.scrollTop+=_speed;
    _raf=requestAnimationFrame(_tick);
  }

  function _play(){
    _active=true;
    _raf=requestAnimationFrame(_tick);
    var btn=document.getElementById('as-playbtn');
    if(btn){btn.textContent='⏸';btn.style.background='var(--red)';}
  }

  function _pause(){
    _active=false;
    if(_raf){cancelAnimationFrame(_raf);_raf=null;}
    var btn=document.getElementById('as-playbtn');
    if(btn){btn.textContent='▶';btn.style.background='var(--gld)';}
  }

  window.asToggle=function(){_active?_pause():_play();};

  window.asSetSpeed=function(v){
    _speed=parseFloat(v)||1.0;
    var lbl=document.getElementById('as-speedlbl');
    if(lbl)lbl.textContent=_speed.toFixed(1)+'×';
  };

  window.asClose=function(){
    _pause();
    var w=document.getElementById('as-widget');
    if(w)w.remove();
  };

  window.asMinimise=function(){
    var controls=document.getElementById('as-controls');
    var dot=document.getElementById('as-dot');
    if(controls)controls.style.display='none';
    if(dot)dot.style.display='flex';
  };
  window.asExpand=function(){
    var controls=document.getElementById('as-controls');
    var dot=document.getElementById('as-dot');
    if(controls)controls.style.display='flex';
    if(dot)dot.style.display='none';
  };

  window.initAutoScroll=function(){
    if(document.getElementById('as-widget'))return;
    var w=document.createElement('div');
    w.id='as-widget';
    w.style.cssText='position:fixed;bottom:72px;left:50%;transform:translateX(-50%);z-index:9999;pointer-events:all;';
    w.innerHTML=
      // Full controls pill
      '<div id="as-controls" style="background:rgba(0,0,0,.75);backdrop-filter:blur(8px);border-radius:50px;padding:6px 10px 6px 14px;display:flex;align-items:center;gap:10px;box-shadow:0 2px 12px rgba(0,0,0,.4);">'
        +'<input type="range" id="as-slider" min="0.2" max="5" step="0.1" value="1" oninput="asSetSpeed(this.value)" style="width:80px;accent-color:#f59e0b;cursor:pointer;">'
        +'<span id="as-speedlbl" style="font-size:11px;font-weight:700;color:rgba(255,255,255,.6);min-width:26px;">1.0×</span>'
        +'<button id="as-playbtn" onclick="asToggle()" style="width:34px;height:34px;border-radius:50%;border:none;background:var(--gld);color:#000;font-size:15px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;">▶</button>'
        +'<button onclick="asMinimise()" title="Hide" style="background:none;border:none;color:rgba(255,255,255,.5);font-size:18px;cursor:pointer;padding:0 2px;line-height:1;flex-shrink:0;">–</button>'
        +'<button onclick="asClose()" style="background:none;border:none;color:rgba(255,255,255,.5);font-size:16px;cursor:pointer;padding:0 2px;line-height:1;flex-shrink:0;">✕</button>'
      +'</div>'
      // Minimised dot — tap to restore
      +'<div id="as-dot" onclick="asExpand()" style="display:none;width:12px;height:12px;border-radius:50%;background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.3);cursor:pointer;margin:0 auto;"></div>';
    document.body.appendChild(w);
  };
})();

// ─── Settings Tabs ────────────────────────────────────────────────────────────
function setTab(name, btn) {
  document.querySelectorAll('.set-tab').forEach(function(b){b.classList.remove('on');});
  document.querySelectorAll('.set-panel').forEach(function(p){p.classList.remove('on');});
  if(btn) btn.classList.add('on');
  const panel = document.getElementById('set-panel-'+name);
  if(panel) panel.classList.add('on');
  // Trigger any lazy renders needed for this tab
  if(name==='banks'){if(typeof renderBkCard==='function')renderBkCard();if(typeof renderVBKDisp==='function')renderVBKDisp();if(typeof loadStartBankField==='function')loadStartBankField();}
  if(name==='setup'){if(typeof renderSettingsSources==='function')renderSettingsSources();if(typeof renderCmdRules==='function')renderCmdRules();if(typeof initChecklistToggle==='function')initChecklistToggle();}
  if(name==='racing'){if(typeof loadRacingCredsFields==='function')loadRacingCredsFields();}
  if(name==='model'){if(typeof renderModelStats==='function')renderModelStats();}
}
