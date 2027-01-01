// ─── RACECARDS & RESULTS ─── swipe cards, results, overlay flow

// ─── DISTANCE FORMATTER ───
// Converts API distance values (raw furlongs, "5f", "1m4f", "1408y" etc.)
// into a clean "Xm Yf" display string.
// Field priority: distance_f (furlongs decimal) > distance_round > distance > dist
// distance_round from the Racing API can be a bare number like "2" meaning 2 miles —
// values ≤ 4 with no suffix are treated as miles since no UK race is under 4f shown this way.
// Saved trips, in words: a horse tracked from a result used to keep "23" for 2m 7f
function tripsTidy(s){return String(s||'').split(',').map(function(x){x=x.trim();return/^\d+(\.\d+)?$/.test(x)?formatDist(x):x;}).filter(Boolean).join(', ');}
function formatDist(d){
  if(!d) return '';
  const s = String(d).trim();

  // Already formatted: "1m4f", "1m 4f", "5f", "2m", "1m½f", "2m2½f"
  const mf = s.match(/^(\d+)m\s*(\d*\.?\d*)(f?)$/i);
  if(mf){
    const miles = parseInt(mf[1]);
    const fur   = parseFloat(mf[2]||0);
    if(miles && fur)  return miles+'m '+fur+'f';
    if(miles)         return miles+'m';
    return s;
  }
  // Results send it to the half furlong: "2m5½f"
  const half = s.match(/^(?:(\d+)m)?\s*(\d*)½f$/i);
  if(half) return formatDist((+half[1]||0)*8+(+half[2]||0)+.5+'f');
  const fo = s.match(/^(\d*\.?\d+)f$/i);
  if(fo){
    const fur = parseFloat(fo[1]);
    const miles = Math.floor(fur/8);
    const rem   = Math.round((fur%8)*2)/2;
    if(miles && rem) return miles+'m '+rem+'f';
    if(miles)        return miles+'m';
    return fur+'f';
  }
  // Yards: e.g. "1408y"
  const yd = s.match(/^(\d+)y$/i);
  if(yd){
    const yards  = parseInt(yd[1]);
    const fur    = yards/220;
    const miles  = Math.floor(fur/8);
    const remFur = Math.round((fur%8)*2)/2;
    if(miles && remFur) return miles+'m '+remFur+'f';
    if(miles)           return miles+'m';
    return Math.round(fur)+'f';
  }
  // Raw number — could be furlongs (e.g. 16.0) or a miles shorthand (e.g. 2 = 2m)
  const raw = parseFloat(s);
  if(!isNaN(raw) && raw > 0){
    // Bare integer ≤ 4 with no suffix is almost certainly miles (Racing API distance_round)
    if(Number.isInteger(raw) && raw <= 4 && !/[a-z]/i.test(s)){
      return raw+'m';
    }
    const miles = Math.floor(raw/8);
    const rem   = Math.round((raw%8)*2)/2;
    if(miles && rem) return miles+'m '+rem+'f';
    if(miles)        return miles+'m';
    return raw+'f';
  }
  return s;
}

// ─── HEADGEAR LABEL ───
// The Racing API sends headgear as small letters run together ("tp" is a tongue
// tie and cheekpieces, "b1" first-time blinkers). Shown in capitals with a plus
// between pieces, and "p" as CP because a lone P means nothing to most people.
const _RC_HG={b:['B','blinkers'],p:['CP','cheekpieces'],v:['V','visor'],h:['H','hood'],t:['T','tongue tie'],es:['ES','eyeshield'],ec:['EC','eye cover'],ow:['OW','overreach boots']};
function _rcHgParts(code){
  return ((code||'').toLowerCase().replace(/\be\b(?!\/)/g,'es').match(/e\/?s1?|e\/?c1?|ow1?|[a-z]1?/g)||[]).map(function(x){
    const id=x.replace(/[\/1]/g,'');
    return{id:id==='e'?'es':id,first:x.endsWith('1')};
  });
}
function rcHeadgearLabel(code){
  return _rcHgParts(code).map(function(x){return (_RC_HG[x.id]?_RC_HG[x.id][0]:x.id.toUpperCase())+(x.first?'1':'');}).join('+');
}
// The key for one race: only what its runners are wearing, in the same letters
function _rcHeadgearKey(runners){
  const worn=[].concat.apply([],runners.map(function(r){return _rcHgParts(r.headgear||r.head_gear);}));
  const has=function(id){return worn.some(function(x){return x.id===id;});};
  return Object.keys(_RC_HG).filter(has).map(function(id){return _RC_HG[id].join(' ');})
    .concat(worn.some(function(x){return x.first;})?['1 first time wearing it']:[]).join(', ');
}

// ─── SWIPE RACECARDS / RESULTS ───
let rcSwCurrentRaces=[], rcSwRacesByMeeting={}, rcSwView='time', _pendingRCBet=null, rcSwFilter='all', rcSwDensity='compact';

// Who sees the model's figures on racecards: the owners, and accounts it's been
// shared with (shortlister.model_followers). This only decides what to ask for;
// each Edge Function checks for itself.
let _modelShared='';
function canSeeModel(){return !!SUPA_USER_ID&&(MODEL_OWNER_IDS.includes(SUPA_USER_ID)||_modelShared===SUPA_USER_ID);}
async function loadModelAccess(){
  const id=SUPA_USER_ID;
  _modelShared='';
  if(!id||MODEL_OWNER_IDS.includes(id)||!window._rpAccessToken)return;
  try{
    const r=await fetch(SUPA_URL+'/rest/v1/rpc/my_model_access',{method:'POST',headers:{'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'},body:'{}'});
    if(r.ok&&(await r.json())===true&&SUPA_USER_ID===id)_modelShared=id;
  }catch(e){}
}

// ─── Race Day Bet Shortlister value-runner badges ─────────────────────────────
let rcSwValueRunners=[];
function _rcValNormCourse(s){return(s||'').replace(/\([^)]*\)/g,'').trim().toLowerCase();}
function _rcFindValueRunner(courseStr,offDt,strippedName){
  if(!rcSwValueRunners||!rcSwValueRunners.length)return null;
  const wantCourse=_rcValNormCourse(courseStr);
  const wantName=(strippedName||'').trim().toLowerCase();
  if(!wantName)return null;
  const wantMs=offDt?new Date(offDt).getTime():null;
  return rcSwValueRunners.find(function(v){
    if(_rcValNormCourse(v.venue)!==wantCourse)return false;
    if((v.horse||'').trim().toLowerCase()!==wantName)return false;
    if(wantMs==null||!v.off_at)return true;
    return Math.abs(new Date(v.off_at).getTime()-wantMs)<=5*60*1000;
  })||null;
}
async function rcSwLoadValueRunners(){
  if(!canSeeModel())return;
  if(window._rcValueRunnersLoaded)return;
  window._rcValueRunnersLoaded=true;
  try{
    const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
    const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-value-runners',{method:'POST',headers:hdrs,body:JSON.stringify({})});
    const data=await resp.json().catch(function(){return[];});
    rcSwValueRunners=Array.isArray(data)?data:[];
  }catch(e){rcSwValueRunners=[];}
}

function rcSwipeInit(){
  // Set the heading the instant the card opens, not just once rcSwRenderUI
  // runs after the (async) meetings fetch resolves — otherwise the card's
  // own baked-in HTML title ("Racecards") flashes before the real fetch
  // finishes and swaps it to "Races".
  if(document.body.classList.contains('ui-new')){
    const t1=document.querySelector('#c1 .card-title');if(t1)t1.textContent='Races';
  }
  if(!rcSwCurrentRaces.length) rcSwLoadMeetings();
  else if(document.body.classList.contains('ui-new'))_rcRedrawRaces(); // times and results move on while you're elsewhere
  if(document.body.classList.contains('ui-new'))_rcLoadResults();
}

function rcSwLoad(){ rcSwCurrentRaces=[]; rcSwLoadMeetings(); }

async function rcSwLoadMeetings(){
  const stEl  = document.getElementById('sw-rc-status');
  const uiEl  = document.getElementById('sw-rc-ui');
  if(stEl){ stEl.style.display='block'; stEl.textContent='Loading…'; }
  if(uiEl) uiEl.innerHTML='';
  _rcCardsFailed=false;
  _rcCheckTomorrowPreview(); // fire-and-forget — bonus tab, never blocks the real Today racecards
  try{
    // Credentials are server-side (Cloudflare Worker) — no client check needed
    // Share cache with today.js to avoid double-fetching
    if(!window._todayMeetingsCache) window._todayMeetingsCache=await callRacingAPI('racecards/free',{});
    const data=window._todayMeetingsCache;
    rcSwCurrentRaces=data.racecards||data.races||[];
    if(typeof wlPatchSilksFromRunners==='function') wlPatchSilksFromRunners(rcSwCurrentRaces);
    await rcSwLoadValueRunners();
    if(stEl) stEl.style.display='none';
    if(!rcSwCurrentRaces.length){
      // The day tabs stay, so a day with no racing still leads to the next one's cards
      const isNew=document.body.classList.contains('ui-new');
      if(uiEl) uiEl.innerHTML=(isNew?_rcDayToggleHtml('today'):'')+'<div class="'+(isNew?'nu-empty-txt':'rc-empty')+'">'+(isNew?'No races today.':'No racecards available.')+'</div>';
      _rcCardsFailed=true;_rcRedrawRaces();
      return;
    }
    // Update today card watchlist + edge alerts now that races are cached
    if(typeof renderToday==='function') renderToday();
    rcSwRenderUI();
  }catch(e){
    if(stEl){ stEl.style.display='block'; stEl.textContent='⚠️ '+e.message; }
    if(uiEl&&document.body.classList.contains('ui-new'))uiEl.innerHTML=_rcDayToggleHtml('today');
    _rcCardsFailed=true;_rcRedrawRaces();
  }
}

// ─── TOMORROW PREVIEW ─── browses whatever's already built in the
// shortlister schema (fed from Racing Post PDFs the night before) for the
// day after today — the app only loads today's cards from the racing feed, so
// without this there's no way to see tomorrow's card until it becomes
// "today" itself. A separate, simpler view from the main Today racecard
// engine above on purpose: that engine's upcoming/past split is built
// around the current clock time matching today's races, and would
// misclassify every one of tomorrow's races as already run by evening.
let _rcTomorrowData=null;
let _rcDay='today';
let _rcTomorrowOpenVenue='';
let _rcTomorrowOpenRace='';

// Usually that's tomorrow, but cards can go in early over a gap in the racing
// (Boxing Day's on Christmas Eve), so look up to three days ahead.
const RC_LOOK_AHEAD=3;
let _rcNextChecked=0;
function _rcDayPlus(n){const d=new Date(td()+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
// Worked out each time it's drawn: at midnight "Boxing Day" becomes "Tomorrow"
function _rcNextDayLbl(){
  const d=_rcTomorrowData&&_rcTomorrowData.race_date;
  if(!d||d<=_rcDayPlus(1))return 'Tomorrow';
  if(d.slice(5)==='12-26')return 'Boxing Day';
  return new Date(d+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',timeZone:'UTC'});
}
// Everyone gets prices and past results (30 Dec 2026). Only accounts with the
// Puzzler get the rest of the card, so the others ask a function that leaves it out.
const _rcPriceDays={};
async function _rcFetchDayPrices(day){
  if(!window._rpAccessToken||day>td())return null;
  const kept=_rcPriceDays[day];
  if(kept&&Date.now()-kept.at<120000)return kept.data;
  const get=fetch(SUPA_URL+'/rest/v1/rpc/shortlister_day_prices',{method:'POST',headers:{'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'},body:JSON.stringify({p_race_date:day})})
    .then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
    .then(function(data){return data&&data.races&&data.races.length?data:null;});
  _rcPriceDays[day]={at:Date.now(),data:get};
  get.catch(function(){delete _rcPriceDays[day];});
  return get;
}
// Prices on the rows of an open race, without the Puzzler's figures
async function _rcRowPrices(course,race,el){
  const run=await _rcDayRunners(course,race);
  if(!run)return;
  el.querySelectorAll('.nu-runner-card[data-horse]').forEach(function(card){
    const x=run[_rcTmwKey(card.dataset.horse)];
    if(x)_nuSetRowPrice(card,x.live_price,x.forecast);
  });
}
async function _rcDayRunners(course,race){
  try{
    const day=await _rcFetchDayPreview(td()),off=race.off_dt?new Date(race.off_dt).getTime():0,time=timeToMins(_rcRaceTime(race),course);
    const r=((day&&day.races)||[]).find(function(x){
      return _rcValNormCourse(x.venue)===_rcValNormCourse(course)&&Math.abs(off&&x.off_at?(new Date(x.off_at).getTime()-off)/60000:timeToMins(x.off_time,course)-time)<=5;
    });
    if(!r)return null;
    const by={};(r.runners||[]).forEach(function(x){by[_rcTmwKey(x.horse)]=x;});
    return by;
  }catch(e){return null;} // the card is fine without them
}
async function _rcFetchDayPreview(day){
  // A copy each: callers change the times on theirs
  if(!canSeeModel()){const d=await _rcFetchDayPrices(day);return d&&JSON.parse(JSON.stringify(d));}
  const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
  const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-day-preview',{method:'POST',headers:hdrs,body:JSON.stringify({race_date:day})});
  const data=await resp.json().catch(function(){return null;});
  return data&&data.matched&&data.races&&data.races.length?Object.assign({race_date:day},data):null;
}
async function _rcCheckTomorrowPreview(){
  _rcNextChecked=Date.now();
  try{
    let data=null;
    for(let n=1;n<=RC_LOOK_AHEAD&&!data;n++)data=await _rcFetchDayPreview(_rcDayPlus(n));
    const btn=document.getElementById('rc-day-btn');
    if(data){
      data.races.forEach(raceTo24);
      _rcTomorrowData=data;
      _rcTmwAddForm();
      const seg=document.querySelector('#sw-rc-ui [onclick="_rcGoDay(\'tomorrow\')"]');
      if(seg)seg.textContent=_rcNextDayLbl();
      if(btn&&_rcDay!=='tomorrow')btn.textContent=_rcNextDayLbl()+' →';
      if(btn)btn.style.display='inline-block';
      if(_rcDay==='tomorrow')_rcTmwLoadForm();
      if(_rcDay==='tomorrow')_rcRenderTomorrow(); // replace the "nothing yet" placeholder now it's arrived
    } else {
      _rcTomorrowData=null;
      if(btn)btn.style.display='none';
      // Old UI has no persistent Tomorrow tab, so bounce back to Today if the
      // day rolled over or the data's gone. ui-new always shows the Tomorrow
      // tab, so it just re-renders its own "nothing yet" state instead.
      if(_rcDay==='tomorrow'){
        if(document.body.classList.contains('ui-new'))_rcRenderTomorrow();
        else rcSwSetDay('today');
      }
    }
  }catch(e){/* tomorrow preview is a bonus — never blocks the real Today racecards */}
}

function rcSwToggleDay(){ rcSwSetDay(_rcDay==='tomorrow'?'today':'tomorrow'); }

function rcSwSetDay(day){
  _rcTmwOn=false;
  _rcDay=day;
  const btn=document.getElementById('rc-day-btn');
  if(btn)btn.textContent=day==='tomorrow'?'← Today':_rcNextDayLbl()+' →';
  const uiEl=document.getElementById('sw-rc-ui'),tomEl=document.getElementById('sw-rc-tomorrow'),statusEl=document.getElementById('sw-rc-status'),pastEl=document.getElementById('sw-rc-past');
  if(pastEl)pastEl.style.display=day==='past'?'block':'none';
  if(day==='past'){
    if(uiEl)uiEl.style.display='none';
    if(tomEl)tomEl.style.display='none';
    if(statusEl)statusEl.style.display='none';
    rcPastDay(_rcDayPlus(-1));
  } else if(day==='tomorrow'){
    if(uiEl)uiEl.style.display='none';
    if(statusEl)statusEl.style.display='none';
    if(tomEl){tomEl.style.display='block';_rcRenderTomorrow();}
    _rcTmwLoadForm();
    // More meetings may have gone in since; leave it alone while a race is open
    if(!_rcTomorrowOpenRace&&Date.now()-_rcNextChecked>30000)_rcCheckTomorrowPreview();
  } else {
    if(tomEl)tomEl.style.display='none';
    if(uiEl)uiEl.style.display='block';
  }
}

function _rcRenderTomorrow(){
  const el=document.getElementById('sw-rc-tomorrow');
  if(!el||_rcTmwOn)return; // a Knockout or shortlist is on the page
  const isNewUI=document.body.classList.contains('ui-new');
  if(_rcTomorrowData&&_rcTomorrowData.race_date<=td())_rcTomorrowData=null; // that day has come
  if(!_rcTomorrowData){
    // ui-new always shows the Tomorrow tab (even before the shortlister has
    // built a day) — old UI keeps its existing behaviour of just not
    // showing a Tomorrow tab at all until there's something to show.
    if(isNewUI){
      const t1b=document.querySelector('#c1 .card-title');if(t1b)t1b.textContent='Races';
      el.innerHTML=_rcDayToggleHtml('tomorrow')+'<div class="nu-empty-txt" style="border-top:none;">Nothing built for tomorrow yet.</div>';
    }
    return;
  }
  if(isNewUI){
    const t1=document.querySelector('#c1 .card-title');if(t1)t1.textContent='Races';
  }
  const races=_rcTomorrowData.races||[];
  const byVenue={};const order=[];
  races.forEach(function(r){
    const v=r.venue||'Unknown';
    if(!byVenue[v]){byVenue[v]=[];order.push(v);}
    byVenue[v].push(r);
  });
  let html=isNewUI?_rcDayToggleHtml('tomorrow'):'';
  html+='<div style="'+(isNewUI?'font-size:14px;line-height:1.4;color:var(--nu-quiet);margin:12px 0 6px;':'font-size:12px;color:var(--mut);margin-bottom:10px;')+'">'+(_rcTomorrowData.title||_rcNextDayLbl())+(_rcTomorrowData.venues?' · '+_rcTomorrowData.venues:'')+'</div>';
  html+=order.map(function(v){
    const vRaces=byVenue[v];
    const open=_rcTomorrowOpenVenue===v;
    if(isNewUI){
      return '<div class="nu-meeting-hdr" onclick="_rcToggleTomorrowVenue(\''+v.replace(/'/g,"\\'")+'\')">'
          +'<span class="nu-meeting-course">'+v+'</span>'
          +'<span class="nu-meeting-sub">'+vRaces.length+' race'+(vRaces.length!==1?'s':'')+'</span>'
        +'</div>'
        +(open?vRaces.map(function(r){return _rcTomorrowRaceRow(r);}).join(''):'');
    }
    return '<div style="margin-bottom:8px;border:1px solid var(--bdr);border-radius:10px;overflow:hidden;">'
      +'<div onclick="_rcToggleTomorrowVenue(\''+v.replace(/'/g,"\\'")+'\')" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;cursor:pointer;background:var(--sur2);">'
        +'<span style="font-weight:700;">'+v+'</span>'
        +'<span style="font-size:12px;color:var(--mut);">'+vRaces.length+' race'+(vRaces.length!==1?'s':'')+' '+(open?'▴':'▾')+'</span>'
      +'</div>'
      +(open?'<div>'+vRaces.map(function(r){return _rcTomorrowRaceRow(r);}).join('')+'</div>':'')
    +'</div>';
  }).join('');
  el.innerHTML=html||'<div class="rc-empty">No races.</div>';
}

// Form, age and weight aren't in the cards the model is built from, so they come
// from the racing feed, which has tomorrow's declared runners (no further ahead).
// Matched on the horse, which only runs once a day.
function _rcHorseKey(n){return stripCountrySuffix(n||'').normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g,'');}
// The feed drops a horse once it's a non-runner, so one of ours that's missing
// from the latest runners is out. Too many missing means it isn't the same race.
function _rcMarkOut(runners,latest){
  const now=new Set(latest.filter(function(h){return !_rcIsRunnerNR(h);}).map(function(h){return _rcHorseKey(h.horse||h.name);}));
  const gone=runners.filter(function(x){return !now.has(_rcHorseKey(x.horse||x.name));});
  if(!now.size||gone.length>runners.length/2)return;
  runners.forEach(function(x){
    const out=gone.includes(x);
    if(out&&!_rcIsRunnerNR(x))x.non_runner=x._out=true;
    else if(!out&&x._out)x.non_runner=x._out=false;
  });
}
// Today's cards stay as they were loaded; this picks up horses that have come out since
function _rcMarkOutToday(data){
  const by={},key=function(r,c){return _rcValNormCourse(c)+'|'+timeToMins(_rcRaceTime(r),c);};
  (data&&(data.racecards||data.races)||[]).forEach(function(m){const c=m.course||m.venue||'';(m.runners?[m]:(m.races||[])).forEach(function(r){by[key(r,c)]=r;});});
  rcSwCurrentRaces.forEach(function(m){const c=m.course||m.venue||'';(m.runners?[m]:(m.races||[])).forEach(function(r){
    const now=by[key(r,c)];
    if(now&&now!==r){if(now.race_status)r.race_status=now.race_status;_rcMarkOut(r.runners||r.horses||[],now.runners||now.horses||[]);}
  });});
}
let _rcTmwForm={day:'',by:{},races:[],at:0,busy:false};
function _rcTmwKey(n){return stripCountrySuffix(n||'').replace(/[’‘`]/g,"'").toLowerCase().trim();}
async function _rcTmwLoadForm(){
  const day=_rcTomorrowData&&_rcTomorrowData.race_date,f=_rcTmwForm;
  if(!day||day!==_rcDayPlus(1)||f.busy||(f.day===day&&Date.now()-f.at<(Object.keys(f.by).length?1800000:30000)))return;
  f.busy=true;
  try{
    const data=await callRacingAPI('racecards/free',{day:'tomorrow'}),by={},cards=[];
    (data.racecards||data.races||[]).forEach(function(race){
      if(String(race.date||race.off_dt||'').slice(0,10)!==day)return; // never today's by mistake
      cards.push(race);
      (race.runners||[]).forEach(function(h){by[_rcTmwKey(h.horse||h.name)]={form:String(h.form||'').trim(),age:h.age||'',lbs:h.weight||h.lbs||h.weight_lbs||'',draw:+h.draw||'',silk:h.silk_url||'',comment:rcSay(h,race.runners)};});
    });
    if(Object.keys(by).length||f.day!==day){f.by=by;f.races=cards;}
    f.day=day;
  }catch(e){if(f.day!==day){f.day=day;f.by={};f.races=[];}}
  f.at=Date.now();f.busy=false;
  _rcTmwAddForm();
  pkBadge();
  if(!Object.keys(f.by).length)return;
  if(_rcTmwOn)_rcTmwRefresh();
  else if(!(document.activeElement&&document.activeElement.closest('#sw-rc-tomorrow input')))_rcRenderTomorrow(); // a price is being typed
}
function _rcTmwAddForm(){
  if(!_rcTomorrowData||_rcTmwForm.day!==_rcTomorrowData.race_date)return;
  (_rcTomorrowData.races||[]).forEach(function(race){
    const now=_rcTmwForm.races.find(function(r){return _rcValNormCourse(r.course||r.venue)===_rcValNormCourse(race.venue)&&timeToMins(_rcRaceTime(r),race.venue)===timeToMins(race.off_time,race.venue);});
    if(now)_rcMarkOut(race.runners||[],now.runners||[]);
    race._miss=now?_rcNotOnCard(race.runners||[],now.runners||now.horses||[]):[];
    (race.runners||[]).forEach(function(x){
      const h=_rcTmwForm.by[_rcTmwKey(x.horse)];
      if(h){x.form=h.form;x.age=h.age;x.lbs=h.lbs;x.draw=x.draw||h.draw;x.silk_url=h.silk;x.feedComment=h.comment;}
    });
  });
}

// ── Knockout and shortlist on tomorrow's races ──
// The same screens as Today, fed with the race the model already has. Saved
// under the day it's run, so they're waiting on Today's card in the morning.
let _rcTmwOn=false,_rcTmwY=0,_rcTmwId='';
function _rcTmwRunner(x,to){
  return Object.assign(to||{horse:x.horse,number:x.cloth,jockey:x.jockey,trainer:x.trainer,ofr:x.official_rating,
    silk_1:x.silk_1,silk_2:x.silk_2,silk_3:x.silk_3,_rpr:x.rpr_best,_ts:x.topspeed,_cloth:x.cloth,_spot:x.spotlight_score},
    {form:x.form||'',age:x.age||'',lbs:x.lbs||'',draw:x.draw,silk_url:x.silk_url||'',comment:pzNote(x.note)||x.feedComment||'',_slLive:x.live_price||'',_slPrice:x.live_price||x.forecast||'',_slEv:x.live_ev==null?null:x.live_ev});
}
function _rcTmwPlay(raceId){
  _pkFrom=false;
  const race=((_rcTomorrowData&&_rcTomorrowData.races)||[]).find(function(r){return r.race_id===raceId;});
  if(!race)return;
  _rcTmwY=_rcScroller().scrollTop;
  document.getElementById('sw-rc-ui').innerHTML=''; // drawn again on the way back to Today
  _rcTmwOn=true;
  _rcSlReturnCourse=_rcSlCourse=race.venue;
  _rcSlRace={_day:_rcTomorrowData.race_date,course:race.venue,off:race.off_time,off_dt:race.off_at||null,race_name:race.race_name||''};
  _rcSlRunners=(race.runners||[]).filter(function(x){return !x.non_runner;}).map(function(x){return _rcTmwRunner(x);});
  _rcSlLoad();
  _rcTmwId=raceId;
  const mine=_rcSlRace;
  _rcKoEnter();
  _rcScroller().scrollTop=0;
  _rcTmwLoadForm();
  _rcFetchTomorrowChances(raceId).then(function(){
    if(_rcTmwOn&&_rcSlRace===mine)_rcTmwRefresh();
  }).catch(function(){});
}
// Prices or form have come in: put them on the horses on screen
function _rcTmwRefresh(){
  const race=((_rcTomorrowData&&_rcTomorrowData.races)||[]).find(function(r){return r.race_id===_rcTmwId;});
  if(!race)return;
  let out=false;
  _rcSlAll.forEach(function(r){const x=race.runners.find(function(y){return y.cloth===r._cloth;});if(x){_rcTmwRunner(x,r);r.non_runner=x.non_runner;out=out||!!x.non_runner;}});
  if(out){_rcSlRunners=_rcSlAll.filter(function(r){return !r.non_runner;});_rcSlLoad();if(_rcKoOn)_rcKoSettle();}
  if(_rcKoOn)rcKoRender();else rcSlRenderCard();
}
// Back to tomorrow's list, or to Today if midnight has passed since
function _rcTmwBack(another){
  if(!_rcTmwOn)return false;
  const ahead=_rcSlAhead(_rcSlRace);
  _rcTmwOn=false;
  if(!ahead){_rcGoDay('today');return true;}
  if(another)_rcTomorrowOpenRace='';
  _rcRenderTomorrow();
  _rcScroller().scrollTop=_rcTmwY;
  return true;
}
function _rcTmwToolsHtml(r){
  if(!document.body.classList.contains('ui-new'))return'';
  const n=_rcSlActiveRunners(r).length;
  if(!n)return'';
  const id=_rcEsc(jsq(String(r.race_id)));
  return '<div class="nu-race-tools">'+(n>1?'<button class="nu-race-head-btn" onclick="_rcTmwPlay(\''+id+'\')">Knockout</button>':'')
    +(canSeeModel()?'<button class="nu-race-head-btn quiet" onclick="prcOpen(\''+id+'\',_rcTomorrowData.race_date)">Prices</button>':'')+'</div>';
}
// Races still to come that you could pick in, for picks.js
function _rcTmwToPick(){
  const d=_rcTomorrowData;
  return((d&&d.races)||[]).map(function(r){return{day:d.race_date,course:r.venue||'',time:_rcRaceTime(r),field:_rcSlActiveRunners(r).map(_rcSlName),go:function(){_rcTmwPlay(r.race_id);}};})
    .filter(function(x){return x.field.length>1;}).sort(function(a,b){return timeToMins(a.time,a.course)-timeToMins(b.time,b.course);});
}
function _rcToPick(){
  const out=[],c=window._todayMeetingsCache; // before Races has been opened, the cards Today fetched
  _rcMeetings(rcSwCurrentRaces.length?null:(c&&(c.racecards||c.races))||[]).forEach(function(m){
    if(!isHomeCourse(m.course))return;
    m.races.forEach(function(r){
      const time=_rcRaceTime(r),field=_rcSlActiveRunners(r).map(_rcSlName),day=String(r.date||r.off_dt||'').slice(0,10);
      if((day&&day!==td())||field.length<2||_rcIsAbandoned(r)||_rcIsRun(r,m.course)||_lgIsOff(time,m.course))return;
      out.push({day:td(),course:m.course,time:time,field:field,go:function(){rcKoOpen(m.course,_rcRegisterRace(m.course,r));}});
    });
  });
  return out.sort(function(a,b){return timeToMins(a.time,a.course)-timeToMins(b.time,b.course);});
}
// ── Yesterday, and back from there ────────────────────────────
// The feed only gives today's results, so these come from the shortlister's own
// record (runners.finish_pos): the days whose cards were loaded.
let _rcPast={day:'',races:null,state:'',open:'',find:''},_rcPastKept={};
const RC_PAST_DAYS=14;
async function rcPastDay(day){
  if(day<_rcDayPlus(-RC_PAST_DAYS)||day>=td())return;
  _rcPast={day:day,races:_rcPastKept[day]||null,state:_rcPastKept[day]?'':'loading',open:'',find:''};
  _rcPastRender();
  if(_rcPast.races)return;
  let races=null,failed=false;
  try{races=_rcPastRaces(await _rcFetchDayPreview(day),day);}catch(e){failed=true;}
  if(races&&races.length&&races.every(_rcHasResult))_rcPastKept[day]=races; // a late result can still come in
  if(_rcPast.day!==day)return;
  _rcPast.races=races||[];
  _rcPast.state=failed?'failed':'';
  _rcPastRender();
}
// In the shape of the feed's results, so the same cards and Track buttons work
function _rcPastRaces(data,day){
  return((data&&data.races)||[]).map(function(r){
    raceTo24(r);
    const bits=String(r.meta||'').split(' · '),d=(bits[0]||'').match(/^(?:(\d+)m)?(?:(\d+)?(½)?f)?(?:(\d+)y)?$/);
    const f=d?(+d[1]||0)*8+(+d[2]||0)+(d[3]?.5:0)+(+d[4]||0)/220:0,cls=(bits[1]||'').match(/class (\d)|(?:group|grade) \d|listed|premier/i);
    const pos=function(x){return +x.finish_pos||999;};
    return{_past:true,date:day,course:r.venue||'',off_time:_rcRaceTime(r),race_name:r.race_name||'',
      distance_f:f?String(Math.round(f*2)/2):'',going:bits.length>3?bits[bits.length-2]:'',race_class:cls?cls[1]||cls[0]:'',
      runners:(r.runners||[]).filter(function(x){return !x.non_runner&&(x.finish_pos||x.finish_code!=='NR');}).sort(function(a,b){return pos(a)-pos(b)||(a.finish_code?0:1)-(b.finish_code?0:1)||a.cloth-b.cloth;})
        .map(function(x){return{horse:x.horse,jockey:x.jockey,trainer:x.trainer,ofr:x.official_rating,position:x.finish_pos?String(x.finish_pos):x.finish_code||'-'};})};
  });
}
function _rcPastRender(){
  const el=document.getElementById('sw-rc-past'),p=_rcPast;
  if(!el||!p.day)return;
  const t1=document.querySelector('#c1 .card-title');if(t1)t1.textContent='Races';
  const step=function(n,lbl,d){
    const d2=new Date(p.day+'T12:00:00Z');d2.setUTCDate(d2.getUTCDate()+n);const to=d2.toISOString().slice(0,10);
    const off=to>=td()||to<_rcDayPlus(-RC_PAST_DAYS);
    return '<button class="nu-past-step" aria-label="'+lbl+'"'+(off?' disabled':'')+' onclick="rcPastDay(\''+to+'\')"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg></button>';
  };
  el.innerHTML=_rcDayToggleHtml('past')
    +'<div class="nu-past-day">'+step(-1,'The day before','M15 6l-6 6 6 6')+'<h2>'+new Date(p.day+'T12:00:00Z').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})+'</h2>'+step(1,'The day after','M9 6l6 6-6 6')+'</div>'
    +(p.races&&p.races.length?'<input class="nu-past-find" type="search" aria-label="Find a horse" placeholder="Find a horse" autocomplete="off" value="'+_rcEsc(p.find)+'" oninput="_rcPast.find=this.value;_rcPastList()">':'')
    +'<div id="rc-past-list"></div>';
  _rcPastList();
}
function _rcPastList(){
  const el=document.getElementById('rc-past-list'),p=_rcPast;
  if(!el)return;
  const say=function(t){el.innerHTML='<div class="nu-empty-txt" role="status" style="border-top:none;">'+t+'</div>';};
  if(p.state==='loading')return say('Getting the results…');
  if(p.state==='failed')return say('Couldn’t get the results. <button class="nu-btn nu-btn-outline" style="margin-top:12px;" onclick="rcPastDay(_rcPast.day)">Try again</button>');
  if(!p.races.length)return say('No cards were loaded for this day, so there are no results.');
  const q=_rcHorseKey(p.find),race=function(r,only){
    const i=p.races.indexOf(r);
    return '<div class="nu-past-race"><div class="nu-res-hdr"><span class="nu-res-time">'+_rcEsc(r.off_time)+'</span><span class="nu-res-hdr-main"><span class="nu-res-course">'+_rcEsc(only?r.course:r.race_name)+'</span><span class="nu-res-info">'+_rcEsc(_rcResFacts(r))+'</span></span></div>'
      +(_rcHasResult(r)?_rcResultCardHtml(only?Object.assign({},r,{runners:only}):r,r.course,true):'<div class="nu-empty-txt">No result saved for this race.</div>')+'</div>';
  };
  if(q.length>1){
    const hits=p.races.map(function(r){return[r,r.runners.filter(function(x){return _rcHorseKey(x.horse).includes(q);})];}).filter(function(h){return h[1].length;});
    if(!hits.length)return say('No horse like that ran.');
    el.innerHTML=hits.map(function(h){return race(h[0],h[1]);}).join('');
    return;
  }
  const by={};
  p.races.forEach(function(r){(by[r.course]=by[r.course]||[]).push(r);});
  el.innerHTML=Object.keys(by).map(function(c){
    const open=p.open===c;
    return '<button class="nu-meeting-hdr nu-past-meet" aria-expanded="'+open+'" data-c="'+_rcEsc(c)+'" onclick="_rcPast.open=_rcPast.open===this.dataset.c?\'\':this.dataset.c;_rcPastList()"><span class="nu-meeting-course">'+_rcEsc(c)+'</span><span class="nu-meeting-sub">'+by[c].length+' race'+(by[c].length===1?'':'s')+'</span></button>'
      +(open?by[c].sort(function(a,b){return timeToMins(a.off_time,c)-timeToMins(b.off_time,c);}).map(function(r){return race(r);}).join(''):'');
  }).join('');
}
function _rcToggleTomorrowVenue(v){ _rcTomorrowOpenVenue=_rcTomorrowOpenVenue===v?'':v; _rcRenderTomorrow(); }
function _rcToggleTomorrowRace(raceId){
  const opening=_rcTomorrowOpenRace!==raceId;
  _rcTomorrowOpenRace=opening?raceId:'';
  _rcRenderTomorrow();
  // Fetch model%/market%/EV against whatever price is on file (forecast,
  // or a live price already saved) as soon as the race opens — same
  // enhancement the Today racecard does, just re-rendering this view
  // instead of patching a strip in place.
  if(opening)_rcFetchTomorrowChances(raceId).then(_rcRenderTomorrow);
}

// Pulls model%/market%/EV for every runner in a race from the same
// endpoint the Today racecard uses, and merges it onto the matching
// runners in _rcTomorrowData so _rcRenderTomorrow can show it.
async function _rcFetchTomorrowChances(raceId){
  if(!_rcTomorrowData)return;
  const race=(_rcTomorrowData.races||[]).find(function(r){return r.race_id===raceId;});
  if(!race)return;
  const chances=await rcSwFetchChances(raceId);
  if(!chances||!chances.length)return;
  _rcMergeTomorrowChances(race,chances);
}
function _rcMergeTomorrowChances(race,chances){
  const byCloth={};
  chances.forEach(function(c){byCloth[c.cloth]=c;});
  (race.runners||[]).forEach(function(x){
    const c=byCloth[x.cloth];
    if(!c)return;
    x.live_model_chance=c.chance;
    x.live_market_chance=c.market_chance;
    x.live_ev=c.ev;
    x._only=c.model_only;x._fair=c.fair_price_dec;
    if(c.value!=null)x.value_flag=c.value;
    x.is_live_price=c.is_live_price;
    // Without this the input you just typed into snaps back to blank on
    // the next render (nothing else keeps it in sync with what actually
    // got saved) — looks exactly like the save silently failed, even
    // though the EV above it did update correctly.
    x.live_price=c.is_live_price?c.price:null;
  });
}

// Saves a typed-in live price (same endpoint and shortlister.runners
// column the Today racecard's own live-price input writes to), then
// refetches this race's chances so the EV shown reflects it.
function _rcFindTomorrowRunner(raceId,cloth){
  if(!_rcTomorrowData)return null;
  const race=(_rcTomorrowData.races||[]).find(function(r){return r.race_id===raceId;});
  if(!race)return null;
  return (race.runners||[]).find(function(x){return x.cloth===cloth;})||null;
}

async function _rcSaveTomorrowLivePrice(inp){
  const raceId=inp.dataset.raceId,cloth=parseInt(inp.dataset.cloth,10),price=inp.value.trim();
  if(!price||isNaN(cloth))return;
  const runner=_rcFindTomorrowRunner(raceId,cloth);
  // Shows "Saving…" immediately, then "Saved"/"Save failed" once it
  // settles — same feedback the Today racecard's live-price input gives,
  // so a failed save is visible instead of just silently doing nothing.
  if(runner)runner._liveSaveStatus='Saving…';
  _rcRenderTomorrow();
  try{
    const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
    const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-save-live-price',{method:'POST',headers:hdrs,body:JSON.stringify({race_id:raceId,cloth:cloth,price:price})});
    const data=await resp.json().catch(function(){return{};});
    if(!resp.ok||data.error){
      if(runner)runner._liveSaveStatus='Save failed';
      return;
    }
    await _rcFetchTomorrowChances(raceId);
    if(runner){
      runner._liveSaveStatus='Saved';
      setTimeout(function(){runner._liveSaveStatus='';_rcRenderTomorrow();},1500);
    }
  }catch(e){
    if(runner)runner._liveSaveStatus='Save failed';
  }finally{
    _rcRenderTomorrow();
  }
}

function _rcTomorrowRaceRow(r){
  const open=_rcTomorrowOpenRace===r.race_id;
  const runners=r.runners||[];
  const nrCount=runners.filter(function(x){return x.non_runner;}).length;
  const mine=document.body.classList.contains('ui-new')?pkFor(_rcTomorrowData.race_date,r.venue,r.off_time):'';
  const goingLbl={s:'Soft',g:'Good',aw:'AW'}[r.going_class]||r.going_class||'';
  const miss=document.body.classList.contains('ui-new')&&canSeeModel()&&r._miss||[];
  return '<div style="border-top:1px solid var(--bdr);">'
    +'<div onclick="_rcToggleTomorrowRace(\''+String(r.race_id).replace(/'/g,"\\'")+'\')" style="padding:10px 12px;cursor:pointer;">'
      +'<div style="display:flex;justify-content:space-between;align-items:center;">'
        +'<span style="font-weight:700;">'+(r.off_time||'')+'</span>'
        +'<span style="font-size:11px;color:var(--mut);">'+runners.length+' runners'+(nrCount?' ('+nrCount+' NR)':'')+'</span>'
      +'</div>'
      +'<div style="font-size:12px;color:var(--mut);margin-top:2px;">'+(r.race_name||'')+(goingLbl?' · '+goingLbl:'')+'</div>'
      +(r.spotlight_pick?'<div style="font-size:11px;color:var(--mut);margin-top:2px;">Spotlight: '+r.spotlight_pick+'</div>':'')
      +(mine?'<div class="nu-tmw-pick">Your pick: '+_rcEsc(mine)+'</div>':'')
    +'</div>'
    +(miss.length&&!open?'<div class="nu-pz-miss" style="margin:0 12px 10px;">'+_rcEsc(_rcMissTxt(miss))+'</div>':'')
    +(open?'<div style="padding:0 12px 10px;">'+(miss.length?'<div class="nu-pz-miss" role="status">'+_rcEsc(_rcMissTxt(miss))+'</div>':'')+_rcTmwToolsHtml(r)+_rcTomorrowSortToggleHtml()+_rcTomorrowChart(runners,r.race_id)+_rcSortTomorrowRunners(runners).map(function(x){return _rcTomorrowRunnerRow(x,r.race_id);}).join('')+(document.body.classList.contains('ui-new')?_NU_FC_NOTE:'')+'</div>':'')
  +'</div>';
}

// Same rcSwRunnerSort preference as the Today racecard — one setting
// shared across both views. A full-rebuild render (like this whole view
// already is) makes this trivial: just sort the array before mapping it,
// no DOM patching needed.
function _rcTomorrowSortToggleHtml(){
  const cardOn=rcSwRunnerSort==='card';
  return '<div onclick="event.stopPropagation();" style="display:flex;gap:6px;margin-bottom:10px;">'
    +'<button onclick="_rcSetTomorrowSort(\'card\')" style="flex:1;padding:6px 8px;border-radius:7px;border:1px solid '+(cardOn?'var(--blu)':'var(--bdr)')+';background:'+(cardOn?'var(--blu)':'var(--sur)')+';color:'+(cardOn?'#fff':'var(--mut)')+';font-size:11px;font-weight:700;cursor:pointer;">Card Order</button>'
    +'<button onclick="_rcSetTomorrowSort(\'ev\')" style="flex:1;padding:6px 8px;border-radius:7px;border:1px solid '+(!cardOn?'var(--blu)':'var(--bdr)')+';background:'+(!cardOn?'var(--blu)':'var(--sur)')+';color:'+(!cardOn?'#fff':'var(--mut)')+';font-size:11px;font-weight:700;cursor:pointer;">Best Value First</button>'
    +'</div>';
}
function _rcSetTomorrowSort(mode){
  rcSwRunnerSort=mode;
  _rcRenderTomorrow();
}
function _rcSortTomorrowRunners(runners){
  if(rcSwRunnerSort!=='ev')return runners;
  return runners.slice().sort(function(a,b){
    const ea=a.live_ev==null?null:a.live_ev,eb=b.live_ev==null?null:b.live_ev;
    if(ea==null&&eb==null)return(a.cloth||0)-(b.cloth||0);
    if(ea==null)return 1;
    if(eb==null)return -1;
    return eb-ea;
  });
}

// Same "model vs market" scatter chart the Today racecard draws, fed with
// whatever chances _rcFetchTomorrowChances has resolved so far — live if a
// price's been entered for that runner, forecast-based otherwise. Skipped
// until at least one runner has a chance to plot (the race was just opened
// and the fetch hasn't resolved yet), rather than drawing an empty chart.
function _rcTomorrowChart(runners,raceId){
  const plottable=runners.filter(function(x){return x.live_model_chance!=null&&x.live_market_chance!=null;});
  if(!plottable.length)return'';
  const chartRunners=plottable.map(function(x){
    return{cloth:x.cloth,horse:x.horse,model_chance:x.live_model_chance,market_chance:x.live_market_chance,value_flag:x.value_flag};
  });
  return _rcChartSummaryBar(chartRunners,"_rcOpenTomorrowChartOverlay('"+String(raceId).replace(/'/g,"\\'")+"')");
}

// Looks the race's runners up fresh from _rcTomorrowData (always current —
// unlike Today's engine, nothing here patches the DOM in place without
// also updating this same data) and opens the shared expand overlay.
function _rcOpenTomorrowChartOverlay(raceId){
  if(!_rcTomorrowData)return;
  const race=(_rcTomorrowData.races||[]).find(function(r){return r.race_id===raceId;});
  if(!race)return;
  const chartRunners=(race.runners||[]).filter(function(x){return x.live_model_chance!=null&&x.live_market_chance!=null;})
    .map(function(x){return{cloth:x.cloth,horse:x.horse,model_chance:x.live_model_chance,market_chance:x.live_market_chance,value_flag:x.value_flag};});
  if(!chartRunners.length)return;
  _rcOpenChartOverlay(chartRunners,(race.venue||'')+(race.off_time?' · '+clock24(race.off_time,race.venue):''));
}

let _rcTomorrowOpenRunners={};
function _nuToggleTomorrowRunner(cardId,key){
  _nuRcRunnerToggle(cardId);
  _rcTomorrowOpenRunners[key]=document.getElementById(cardId).classList.contains('nu-runner-open');
}
// What every racecard row shows closed (Today and Tomorrow): number over draw,
// then name, jockey and trainer with price, form and ratings down the right.
// Values are ready-made HTML. form is left out where a card has none to give.
function _nuRowInner(o){
  const line=function(k,left,right){return'<span class="nu-rr-line"><span class="nu-rr-who">'+(left?'<b>'+k+'</b>'+left:'')+'</span><span class="nu-rr-fig">'+right+'</span></span>';};
  const has=o.mine&&o.mine!=='—';
  const ratings=(o.mine===undefined?'':'<span class="nu-rr-mine'+(has?'':' none')+'">Mine <b data-mine>'+o.mine+'</b></span>')+(o.off?'<span>Off. <b>'+o.off+'</b></span>':'');
  const form=o.form===undefined?null:o.form?'<span>Form <b class="nu-rr-form">'+o.form+'</b></span>':'No form';
  return'<span class="nu-rr-no'+(o.silk?' has-silk':'')+'">'+(o.silk?'<img class="nu-rr-silk" src="'+o.silk+'" alt="" loading="lazy" onerror="this.parentElement.classList.remove(\'has-silk\');this.remove()">':'')+'<span class="nu-runner-plate" style="'+o.plate+'">'+o.no+'</span>'+(o.draw?'<span class="nu-rr-draw">Draw '+o.draw+'</span>':'')+'</span>'
    +'<span class="nu-runner-body">'
      +'<span class="nu-rr-line"><span class="nu-runner-name-row"><span class="nu-runner-name">'+o.name+'</span>'+(o.hg?'<span class="nu-runner-hg">'+o.hg+'</span>':'')+'</span>'
        +'<span class="nu-rr-price'+(o.forecast?' fc':'')+'" data-price'+(o.base?' data-base="'+o.base+'"':'')+'>'+o.price+'</span></span>'
      +line('J',o.jockey,form===null?ratings:form)
      +line('T',o.trainer,form===null?'':ratings)
      +(o.extra||'')
    +'</span>';
}
const _NU_FC_NOTE='<div class="nu-fc-note">Prices in grey are forecasts.</div>';

function _nuTomorrowRunnerRow(x,raceId){
  const key=raceId+'|'+x.cloth,id='nu-tr-'+(++_rcRunnerRenderSeq);
  const nr=!!x.non_runner,open=!nr&&!!_rcTomorrowOpenRunners[key];
  const name=_rcEsc(x.horse||'');
  const ratings=[['RPR',x.rpr_best],['Topspeed',x.topspeed]].filter(function(r){return r[1];});
  const live=x.live_price||'',fc=x.forecast||'';
  return '<div class="nu-runner-card'+(open?' nu-runner-open':'')+'" id="'+id+'"'+(nr?' style="opacity:.5;"':'')+'>'
    +'<button class="nu-runner-row"'+(nr?' disabled':' onclick="_nuToggleTomorrowRunner(\''+id+'\',\''+_rcEsc(key)+'\')" aria-expanded="'+open+'"')+'>'
      +(nr?'<span class="nu-runner-plate" style="background:#fff;color:var(--nu-card-fg);">'+(x.cloth||'')+'</span><span class="nu-runner-body"><span class="nu-runner-name">'+name+'</span><span class="nu-runner-sub">Non-runner</span></span>'
        :_nuRowInner({no:x.cloth||'',silk:_rcSilkSrc(x),plate:'background:#fff;color:var(--nu-card-fg);',name:name,jockey:_rcEsc(x.jockey||''),trainer:_rcEsc(x.trainer||''),draw:_rcEsc(x.draw||''),
          price:_rcEsc(live||fc||'—'),base:'—',forecast:!live&&!!fc,off:_rcEsc(x.official_rating||''),form:x.form===undefined?undefined:_rcEsc(x.form),extra:x.value_flag?'<span class="nu-runner-value">Value</span>':''}))
    +'</button>'
    +(nr?'':'<div class="nu-runner-panel-wrap" id="'+id+'-panel" style="display:'+(open?'block':'none')+';"><div class="nu-runner-panel">'
      +_nuPriceStripHtml({raceId:raceId,cloth:x.cloth,model:x.live_model_chance,market:x.live_market_chance,ev:x.live_ev,live:live,forecast:fc,only:x._only,fair:x._fair})
      +_nuSpotHtml(x.spotlight_score)
      +(x.feedComment?'<div class="nu-runner-detail">'+_rcEsc(x.feedComment)+'</div>':'')
      +(ratings.length?'<div class="nu-tcard-rating-cols">'+ratings.map(function(r){return '<div class="nu-tcard-rating-col"><div class="nu-tcard-rating-num">'+_rcEsc(r[1])+'</div><div class="nu-tcard-rating-lbl">'+r[0]+'</div></div>';}).join('')+'</div>':'')
      +(x.note?'<div class="nu-runner-detail">'+_rcEsc(pzNote(x.note))+'</div>':'')
    +'</div></div>')
  +'</div>';
}

function _rcTomorrowRunnerRow(x,raceId){
  if(document.body.classList.contains('ui-new'))return _nuTomorrowRunnerRow(x,raceId);
  const s1=x.silk_1,s2=x.silk_2||x.silk_1,s3=x.silk_3||x.silk_1;
  const swatch=s1?'<span style="position:relative;display:inline-block;width:14px;height:14px;border-radius:4px;flex-shrink:0;box-shadow:0 0 0 1px rgba(0,0,0,.18);background:linear-gradient(135deg,'+s1+' 50%,'+s2+' 50%);margin-right:8px;"><span style="position:absolute;top:-3px;right:-3px;width:7px;height:7px;border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.25);background:'+s3+';"></span></span>':'<span style="width:22px;flex-shrink:0;"></span>';
  const ratings=[x.official_rating?('OR '+x.official_rating):'',x.rpr_best?('RPR '+x.rpr_best):'',x.topspeed?('TS '+x.topspeed):''].filter(Boolean).join(' · ');
  const evBadge=(x.live_ev!=null)?('<div style="font-size:11px;font-weight:700;color:'+(x.live_ev>=0?'var(--grn)':'var(--red)')+';">'+(x.live_ev>=0?'+':'')+Math.round(x.live_ev*100)+'% EV'+(x.is_live_price?'':' (fcst)')+'</div>'):'';
  return '<div style="display:flex;align-items:center;padding:6px 0;border-bottom:1px solid var(--bdr);opacity:'+(x.non_runner?'.45':'1')+';">'
    +'<span style="width:22px;flex-shrink:0;text-align:center;font-weight:700;color:var(--mut);">'+(x.cloth||'')+'</span>'
    +swatch
    +'<div style="flex:1;min-width:0;">'
      +'<div style="font-weight:600;font-size:14px;">'+(x.horse||'')+(x.non_runner?' <span style="font-size:10px;color:var(--red);">NR</span>':'')+(x.value_flag?' <span style="font-size:10px;color:#a78bfa;">VALUE</span>':'')+'</div>'
      +'<div style="font-size:11px;color:var(--mut);">'+(x.jockey||'')+' · '+(x.trainer||'')+(ratings?' · '+ratings:'')+'</div>'
      +(x.note?'<div style="font-size:11px;color:var(--mut);">'+pzNote(x.note)+'</div>':'')
    +'</div>'
    +(x.non_runner?'':'<div style="display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex-shrink:0;">'
      +'<span style="font-family:var(--font-ui);font-size:13px;color:var(--mut);">fcst '+(x.forecast||'—')+'</span>'
      +'<input type="text" value="'+(x.live_price||'')+'" placeholder="live price" data-race-id="'+raceId+'" data-cloth="'+x.cloth+'" '+(x._liveSaveStatus==='Saving…'?'disabled':'')+' onkeydown="if(event.key===\'Enter\')_rcSaveTomorrowLivePrice(this);" onclick="event.stopPropagation();" style="width:76px;font-size:12px;padding:3px 6px;border:1px solid var(--bdr);border-radius:6px;background:var(--sur2);color:var(--txt);text-align:right;">'
      +(x._liveSaveStatus?'<span style="font-size:10px;color:'+(x._liveSaveStatus==='Save failed'?'var(--red)':'var(--mut)')+';">'+x._liveSaveStatus+'</span>':'')
      +evBadge
    +'</div>')
  +'</div>';
}

// Classic UI: shared by Races (rcSwFilter) and Results (rcSwResultsFilter) — each
// view just tracks its own active filter + re-render function.
function _rcFilterPillsHtml(activeKey,varName,renderFn){
  const _svgTarget='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>';
  const _svgTrophy='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4a2 2 0 0 1-2-2V5h4"/><path d="M18 9h2a2 2 0 0 0 2-2V5h-4"/><path d="M8 21h8"/><path d="M12 17v4"/><path d="M6 9a6 6 0 0 0 12 0V3H6z"/></svg>';
  const _svgEye='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  const filters=[
    {k:'all',  lbl:'All Races', icon:''},
    {k:'bets', lbl:'Bets',      icon:_svgTarget},
    {k:'league',lbl:'League',   icon:_svgTrophy},
    {k:'watchlist',lbl:'Tracker',icon:_svgEye},
  ];
  return '<div style="display:flex;gap:6px;padding:0 2px 10px;flex-wrap:wrap;">'
    +filters.map(function(opt){
      const on=activeKey===opt.k;
      return'<button onclick="'+varName+'=\''+opt.k+'\';'+renderFn+'();" style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:700;padding:4px 11px;border-radius:20px;border:1px solid '+(on?'var(--blu)':'var(--bdr)')+';background:'+(on?'var(--blu)':'transparent')+';color:'+(on?'#fff':'var(--mut)')+';cursor:pointer;white-space:nowrap;">'+(opt.icon?opt.icon+' ':'')+opt.lbl+'</button>';
    }).join('')
    +'</div>';
}

// Shared segmented-toggle markup — day switch (Results/Today/Tomorrow), the
// Time/Course view switch, and the Card order/Best value sort all use this
// same look under ui-new (redesign/designs/Races.html, Racecard.html).
function _rcSegHtml(segs,extraClass){
  return '<div class="nu-seg'+(extraClass?(' '+extraClass):'')+'">'
    +segs.map(function(s){return '<button class="nu-seg-btn'+(s.on?' on':'')+'" onclick="'+s.onclick+'">'+s.lbl+'</button>';}).join('')
  +'</div>';
}

// Day switch — Today / Tomorrow. Results live inside Today.
function _rcDayToggleHtml(activeKey){
  // The next day with cards, or Tomorrow with nothing built for it yet —
  // _rcRenderTomorrow renders its own "nothing yet" state rather than this
  // hiding the tab entirely.
  const segs=(SUPA_USER_ID&&document.body.classList.contains('ui-new')?[{k:'past',lbl:'Yesterday'}]:[]).concat([{k:'today',lbl:'Today'},{k:'tomorrow',lbl:_rcNextDayLbl()}]);
  return _rcSegHtml(segs.map(function(s){return{lbl:s.lbl,on:activeKey===s.k,onclick:'_rcGoDay(\''+s.k+'\')'};}),'nu-seg-sm');
}
function _rcGoDay(key){
  navTo('races');
  rcSwSetDay(key);
  if(key==='today')rcSwRenderUI();
}

// All / Tracked / Bets / League as text tabs under the list heading, each with
// how many of these races it would show.
function _rcFilterTabsHtml(activeKey,varName,renderFn,races){
  const filters=[{k:'all',lbl:'Every race'},{k:'watchlist',lbl:'Tracked'},{k:'bets',lbl:'Bets'},{k:'league',lbl:'League'}];
  return '<div class="nu-ftabs" role="group" aria-label="Filter races">'
    +filters.map(function(f){
      const on=activeKey===f.k;
      const n=f.k==='all'?0:(races||[]).filter(function(r){return _rcRaceMatchesFilter(r,f.k);}).length;
      return '<button class="nu-ftab'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="'+varName+'=\''+f.k+'\';'+renderFn+'();">'+f.lbl+(n?' <span>'+n+'</span>':'')+'</button>';
    }).join('')
  +'</div>';
}

// Plain win-rate sentence for the next-race hero — same bet-filtering
// predicate as _rcCourseStats (the badge version), just worded as a
// sentence ("You hit 36% here.") instead of a W/P/R chip.
function _rcCourseHitRateText(course){
  const norm=function(c){return(c||'').toLowerCase().replace(/\s*\(aw\)/i,'').replace(/\s*\([a-z]+\)/i,'').trim();};
  const cn=norm(course);
  const bets=(D.bets||[]).filter(function(b){return b.result&&b.result!=='pending'&&b.result!=='nr'&&norm(b.track)===cn;});
  if(!bets.length)return'';
  const wins=bets.filter(function(b){return b.result==='won'||b.result==='win';}).length;
  return'You hit '+Math.round(wins/bets.length*100)+'% here.';
}

// "Yours: Harbour Lights" — a bet horse takes priority over a merely
// tracked one, both using the exact same filter-key lookups the All/Bets/
// Tracked pills already use (_rcFilterHorseNames).
function _rcHeroYoursText(race){
  const runners=(race.runners||race.horses||[]).map(function(h){return(h.horse||h.name||'').trim();}).filter(Boolean);
  const betNames=_rcFilterHorseNames('bets');
  const found=runners.find(function(n){return betNames.has(n.toLowerCase().trim());});
  if(found)return found;
  const wlNames=_rcFilterHorseNames('watchlist');
  return runners.find(function(n){return wlNames.has(n.toLowerCase().trim());})||'';
}

// Same "does a league still need today's pick" check renderLeagueReminder
// (js/today.js) does for its own ticket — duplicated here as a plain
// boolean/text rather than reused, since that function is wired directly to
// its own DOM element and markup.
function _rcLeaguePickNeededText(){
  if(typeof _lgMyLeagues==='undefined'||!_lgMyLeagues||typeof _lgIsEnded!=='function')return'';
  const today=td();
  const active=_lgMyLeagues.filter(function(l){return !_lgIsEnded(l);});
  if(!active.length)return'';
  const uid=typeof _lgUid==='function'?_lgUid():null;
  const todayDow=['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()];
  const missing=active.filter(function(l){
    if(l.pick_days){
      const allowed=l.pick_days.split(',');
      if(!allowed.includes(todayDow))return false;
    }
    const picks=_todayLeaguePicks(l.id); // js/today.js — your own picks load first
    const todayPick=picks.find(function(p){return p.user_id===uid&&p.pick_date===today;});
    return !todayPick;
  });
  return missing.length?'League pick still needed.':'';
}

function _rcOffIn(time,course){
  const now=new Date(),mins=timeToMins(time,course)-(now.getHours()*60+now.getMinutes());
  return mins<=0?'starting now':mins<60?'in '+mins+' minute'+(mins===1?'':'s'):'in '+Math.floor(mins/60)+'h '+(mins%60)+'m';
}
function _rcTicketHtml(race,course,flatIdx){
  const yours=_rcHeroYoursText(race);
  const sub=[yours?'Yours: '+yours+'.':'',_rcLeaguePickNeededText()].filter(Boolean).join(' ')||_rcFactsText(race);
  return '<button class="nu-rc-ticket" onclick="rcOpenFlatRace('+flatIdx+')">'
    +'<span class="nu-rc-ticket-time">'+_rcRaceTime(race)+'</span>'
    +'<span class="nu-rc-ticket-main"><strong>'+_rcEsc(course)+', '+_rcOffIn(_rcRaceTime(race),course)+'</strong><span>'+_rcEsc(sub)+'</span></span>'
    +'<span class="nu-rc-ticket-go">Open</span>'
  +'</button>';
}

// ── Races, meeting by meeting (ui-new) ─────────────────────────────────────
// "All" lists every race in time order. Picking a course shows its race times
// across the top and the full card for the chosen one underneath.
let _rcMeet='';       // '' is All
let _rcMeetTimes={};  // course -> chosen race time, today only
let _rcMeetDay='';
let _rcAllScroll=0;
let _rcShowResults=false; // All: finished races instead of those to come
let _rcFullCard=null;     // finished race whose card is showing instead of its result
let _rcCardsFailed=false; // no racecards came back, so results stand alone

// Today's results. A refresh empties rcSwResultsData while it fetches, so the
// last good set is kept until new ones arrive.
let _rcResKept={src:null,day:'',list:[],index:{}};
function _rcResults(){
  const src=rcSwResultsData,k=_rcResKept,today=td();
  if(src&&src.length&&src!==k.src){
    const list=src.filter(function(r){return !r.date||String(r.date).slice(0,10)===today;});
    const index={};
    list.filter(_rcHasResult).forEach(function(r){_rcResIndexKeys(r).forEach(function(key){(index[key]=index[key]||[]).push(r);});});
    _rcResKept={src:src,day:today,list:list,index:index};
  }
  return _rcResKept.day===today?_rcResKept.list:[];
}
function _rcHasResult(r){return(r.runners||[]).some(function(x){return parseInt(x.position||x.place)===1;});}
// Same course and time, or same course and race name if the time was changed
function _rcResIndexKeys(r,course){
  const c=_rcValNormCourse(course||r.course||r.venue||''),name=String(r.race_name||r.name||'').trim().toLowerCase();
  const t=timeToMins(r.off||r.off_time||r.time||'',course||r.course);
  return [t!==9999?c+'|'+t:'',name?c+'|'+name:''].filter(Boolean);
}
// A meeting can use one race name twice (Happy Valley often does), so a result
// only belongs to a race if most of its horses were on that race's card
function _rcSameField(race,res){
  const names=function(r){return(r.runners||r.horses||[]).map(function(h){return stripCountrySuffix(h.horse||h.name||'').toLowerCase().trim();}).filter(Boolean);};
  const card=new Set(names(race)),ran=names(res);
  if(!card.size||!ran.length)return null; // can't tell
  return ran.filter(function(n){return card.has(n);}).length*2>ran.length;
}
function _rcResultFor(race,course){
  _rcResults();
  if(_rcResKept.day!==td())return null;
  if(_rcHasResult(race)&&_rcResKept.list.includes(race))return race;
  const keys=_rcResIndexKeys(race,course);
  for(let i=0;i<keys.length;i++){
    const hit=(_rcResKept.index[keys[i]]||[]).find(function(res){
      const same=_rcSameField(race,res);
      return same===null?/\|\d+$/.test(keys[i]):same; // without horses to go on, only the time will do
    });
    if(hit)return hit;
  }
  return null;
}
// Fetches results if none are in yet; Today may already have loaded them
let _rcResultsLoading=false;
async function _rcLoadResults(){
  if(rcSwResultsData.length||_rcResultsLoading)return;
  _rcResultsLoading=true;
  try{
    await fetchTodayResults();
    if(rcSwResultsData.length)autoMatchBetResults(rcSwResultsData);
  }catch(e){}
  _rcResultsLoading=false;
  _rcRedrawRaces();
}
// Redraws Races where you are. Leaves it alone while a runner is open, so a
// price being typed isn't lost, or while a shortlist is on screen.
function _rcRedrawRaces(){
  if(_rcDay==='past'&&_rcPast.races&&!(document.activeElement&&document.activeElement.classList.contains('nu-past-find')))_rcPastList();
  if(!document.body.classList.contains('ui-new'))return;
  const el=document.getElementById('rc-meet');
  if(el?el.querySelector('.nu-runner-row[aria-expanded="true"]'):!(_rcCardsFailed&&_rcResults().length))return;
  const box=_rcScroller(),y=box.scrollTop;
  if(!el){const st=document.getElementById('sw-rc-status');if(st)st.style.display='none';}
  rcSwRenderUI();
  box.scrollTop=y;
}
async function rcRefreshRaces(btn){
  if(!document.body.classList.contains('ui-new')){rcSwCurrentRaces=[];rcSwLoadMeetings();return;}
  if(btn)btn.disabled=true;
  try{
    const data=await callRacingAPI('racecards/free',{});
    if((data.racecards||data.races||[]).length)window._todayMeetingsCache=data;
  }catch(e){}
  if(btn)btn.disabled=false;
  rcSwCurrentRaces=[];rcSwResultsData=[];
  rcSwLoadMeetings();
  _rcLoadResults();
}

function _rcRaceTime(r){return r.off||r.off_time||r.time||'—';}
function _rcFactsText(r){
  const n=(r.runners||r.horses||[]).filter(function(h){return !_rcIsRunnerNR(h);}).length;
  return [formatDist(r.distance_f||r.distance_round||r.distance||r.dist||''),n?n+' run':''].filter(Boolean).join(', ');
}
function _rcNowMins(){const d=new Date();return d.getHours()*60+d.getMinutes();}
// Result in, or gone off more than five minutes ago
function _rcIsRun(r,course){if(_rcResultFor(r,course))return true;const m=timeToMins(_rcRaceTime(r),course);return m!==9999&&m-_rcNowMins()<=-5;}

// Today's races grouped by course: UK first, each in time order
function _rcMeetings(cards){
  const by={};
  (cards||rcSwCurrentRaces).forEach(function(m){
    const c=m.course||m.venue||'Unknown';
    (by[c]=by[c]||[]).push.apply(by[c],m.runners?[m]:(m.races||[]));
  });
  // Results for races that aren't on the cards
  const onCard=new Set();
  Object.keys(by).forEach(function(c){by[c].forEach(function(r){const x=_rcResultFor(r,c);if(x)onCard.add(x);});});
  _rcResults().forEach(function(r){
    if(!_rcHasResult(r)||onCard.has(r))return;
    const rc=r.course||r.venue||'Unknown';
    const c=Object.keys(by).find(function(k){return _rcValNormCourse(k)===_rcValNormCourse(rc);})||rc;
    (by[c]=by[c]||[]).push(r);
  });
  const order={eng:0,sco:0,wal:0,ie:1,aus:2,fra:3,ger:4,rsa:5,usa:6};
  const rank=function(c){const o=order[rcCourseCountry(c)];return o==null?50:o;};
  return Object.keys(by).filter(function(c){return by[c].length;}).sort(function(a,b){return rank(a)-rank(b)||a.localeCompare(b);})
    .map(function(c){return{course:c,races:by[c].slice().sort(function(a,b){return timeToMins(_rcRaceTime(a),c)-timeToMins(_rcRaceTime(b),c);})};});
}
// The next race still to go off, or null
function _rcNextRace(races,course){
  return races.find(function(r){const m=timeToMins(_rcRaceTime(r),course||r._course);return m!==9999&&m>=_rcNowMins()&&!_rcIsAbandoned(r)&&!_rcResultFor(r,course||r._course);})||null;
}

function _rcMeetTabsHtml(meetings){
  const tab=function(key,label){
    const on=_rcMeet===key;
    return '<button class="nu-meet-tab'+(on?' on':'')+'" aria-pressed="'+on+'" data-course="'+_rcEsc(key)+'" onclick="rcPickMeeting(this.dataset.course)">'+_rcEsc(label)+'</button>';
  };
  return '<div class="nu-meet-tabs" role="group" aria-label="Course">'+tab('','All')
    +meetings.map(function(m){return tab(m.course,m.course.replace(/\s*\((AW|IRE|GB)\)\s*$/i,''));}).join('')+'</div>';
}

function rcPickMeeting(course){
  if(_rcDay!=='today')rcSwSetDay('today'); // opened from another page while Yesterday or Tomorrow was showing
  if(!_rcMeet)_rcAllScroll=_rcScroller().scrollTop;
  _rcMeet=course||'';
  _rcFullCard=null;
  rcSwRenderUI();
  _rcScroller().scrollTop=_rcMeet?0:_rcAllScroll;
}
function rcPickRaceTime(btn){
  _rcMeetTimes[_rcMeet]=btn.dataset.time;
  _rcFullCard=null;
  rcSwRenderUI();
}
function _rcScroller(){
  let el=document.getElementById('sw-rc-ui');
  while(el&&el.parentElement){
    el=el.parentElement;
    if(/(auto|scroll)/.test(getComputedStyle(el).overflowY))return el;
  }
  return document.scrollingElement||document.documentElement;
}
// Opens one race's card. Returns false if that race isn't on today's cards.
function rcOpenRaceAt(course,time){
  const want=_rcValNormCourse(course);
  const m=_rcMeetings().find(function(x){return _rcValNormCourse(x.course)===want;});
  if(!m)return false;
  const r=time&&m.races.find(function(x){return timeToMins(_rcRaceTime(x),m.course)===timeToMins(time,m.course);});
  if(r)_rcMeetTimes[m.course]=_rcRaceTime(r);
  rcPickMeeting(m.course);
  return true;
}
// "See the race" on a Today ticket: the race's own page with your horse open,
// and a way back to where you were on Today
let _rcFromToday=null; // {course,y}
function _rcTodayBox(){return document.querySelector('#c0 .cin');}
// Opened from a Morning Read story: {title, key, list:[{course,t,horse}]}. While
// the race on show is one of its own, the page has only the story's races on it.
let _rcRead=null,_rcFromRead=false; // _rcFromRead: all the results, opened from the Evening Read
function _rcReadOn(m,race){
  if(!_rcRead||!m||!race)return -1;
  const c=_rcValNormCourse(m.course),t=timeToMins(_rcRaceTime(race),m.course);
  return _rcRead.list.findIndex(function(x){return _rcValNormCourse(x.course)===c&&timeToMins(x.t,x.course)===t;});
}
function _rcReadGo(i){const x=_rcRead&&_rcRead.list[i];if(x&&rcOpenRaceAt(x.course,x.t)&&x.horse)_rcShowHorse(x.horse);}
function _rcReadAll(){_rcRead=null;_rcFromRead=true;rcSwRenderUI();}
function _rcSeeRace(course,time,horse,read){
  _rcRead=read||null;
  const box=_rcTodayBox(),from={course:_rcValNormCourse(course),y:box?box.scrollTop:0};
  _rcFromToday=from;
  _rcGoToRace(course,time,horse);
}
function _rcBackToToday(){
  const y=_rcFromToday?_rcFromToday.y:0;
  navTo('today');
  const set=function(){const box=_rcTodayBox();if(box)box.scrollTop=y;};
  set();setTimeout(set,60);
}
function _rcShowHorse(horse){
  const want=_rcTmwKey(horse);
  const card=[...document.querySelectorAll('#rc-meet-card .nu-runner-card')].find(function(c){return _rcTmwKey(c.dataset.horse)===want;});
  if(!card)return; // a result, or it's been taken out
  if(!card.classList.contains('nu-runner-open'))_nuRcRunnerToggle(card.id);
  const box=_rcScroller();
  box.scrollTop+=card.getBoundingClientRect().top-box.getBoundingClientRect().top-70;
}
function rcOpenFlatRace(idx){
  const e=_rcSwFlatRaces[idx];
  if(e)rcOpenRaceAt(e.course,_rcRaceTime(e.race));
}

// Runners and Knockout look races up by course and position
function _rcRegisterRace(course,race){
  const list=rcSwRacesByMeeting[course]=rcSwRacesByMeeting[course]||[];
  let i=list.indexOf(race);
  if(i<0){list.push(race);i=list.length-1;}
  return i;
}

function _rcTimeLabel(r,course,next){
  if(_rcIsAbandoned(r))return'Off';
  if(_rcResultFor(r,course))return'Result';
  if(_rcIsRun(r,course))return'Run';
  if(r===next)return'Next';
  if(getRaceBetType(course,_rcRaceTime(r))&&_rcRaceMatchesFilter(r,'bets'))return'Bet';
  if(_rcRaceMatchesFilter(r,'league'))return'Pick';
  if(_rcRaceMatchesFilter(r,'watchlist'))return'Tracked';
  return'';
}

// The one picked, else the next off, else the last
function _rcRaceShown(m){
  const picked=_rcMeetTimes[m.course];
  return m.races.find(function(r){return _rcRaceTime(r)===picked;})||_rcNextRace(m.races,m.course)||m.races[m.races.length-1];
}
function _rcReadStrip(at){
  if(_rcRead.list.length<2)return'';
  const one=new Set(_rcRead.list.map(function(x){return _rcValNormCourse(x.course);})).size===1;
  return '<div class="nu-time-strip nu-rd-strip" role="group" aria-label="'+_rcEsc(_rcRead.title)+'">'+_rcRead.list.map(function(x,i){
    return '<button class="nu-time'+(i===at?' on':'')+'" aria-pressed="'+(i===at)+'" onclick="_rcReadGo('+i+')"><span class="nu-time-t">'+_rcEsc(x.t)+'</span>'+(x.horse||!one?'<span class="nu-time-l">'+_rcEsc(x.horse||x.course.replace(/\s*\([^)]*\)\s*$/,''))+'</span>':'')+'</button>';
  }).join('')+'</div>';
}
function _rcRenderMeeting(el,m){
  const next=_rcNextRace(m.races,m.course),race=_rcRaceShown(m),at=_rcReadOn(m,race);
  const time=_rcRaceTime(race),run=_rcIsRun(race,m.course),gone=_rcIsAbandoned(race);
  const res=gone?null:_rcResultFor(race,m.course),full=!!res&&_rcFullCard===race;
  const idx=_rcRegisterRace(m.course,race);
  const facts=res?['Finished, '+(res.runners||[]).filter(function(h){return !_rcIsRunnerNR(h);}).length+' ran.',_rcResFacts(res)].filter(Boolean).join(' '):[gone?'Abandoned.':run?'Went off at '+time+'. Result to come.':_rcOffIn(time,m.course).replace(/^in /,'Off in ').replace(/^s/,'S')+'.',_rcCourseHitRateText(m.course)].filter(Boolean).join(' ');
  el.innerHTML=(at>-1?_rcReadStrip(at):'<div class="nu-time-strip" role="group" aria-label="Race times at '+_rcEsc(m.course)+'">'
      +m.races.map(function(r){
        const on=r===race,lbl=_rcTimeLabel(r,m.course,next);
        return '<button class="nu-time'+(on?' on':'')+(_rcIsRun(r,m.course)||_rcIsAbandoned(r)?' run':'')+'" aria-pressed="'+on+'" data-time="'+_rcEsc(_rcRaceTime(r))+'" onclick="rcPickRaceTime(this)"><span class="nu-time-t">'+_rcRaceTime(r)+'</span>'+(lbl?'<span class="nu-time-l">'+lbl+'</span>':'')+'</button>';
      }).join('')
    +'</div>')
    +'<div class="nu-race-head"><div class="nu-race-head-main">'+(at>-1?'<div class="nu-race-head-sub">'+_rcEsc(m.course.replace(/\s*\([^)]*\)\s*$/,'')+' '+time)+'</div>':'')+'<h2 class="nu-race-head-name">'+_rcEsc(race.race_name||race.name||race.title||'Race')+'</h2><div class="nu-race-head-sub">'+_rcEsc(facts)+'</div>'+(res&&!full?'':'<div class="nu-race-head-sub">'+_rcEsc(_rcCardFacts(race))+'</div>')+'</div>'
      +(gone||(run&&!full)?'':full?'<button class="nu-race-head-btn quiet" onclick="rcToggleFullCard()">Result</button>'
        :'')
    +'</div>'
    +(gone||run||full?'':'<div class="nu-race-tools">'+(_rcSlActiveRunners(race).length>1?'<button class="nu-race-head-btn" onclick="rcKoOpen(_rcMeet,'+idx+')">Knockout</button>':'')
      // Shown once the race is found on the Puzzler's card (rcSwInjectAnalysis)
      +(canSeeModel()?'<button class="nu-race-head-btn quiet" id="rc-prices-btn" hidden onclick="prcOpen(this.dataset.raceId,td())">Prices</button>':'')+'</div>')
    +'<div id="rc-meet-card"></div>';
  _rcMeetRace=race;
  const box=el.querySelector('#rc-meet-card');
  if(res&&!full)box.innerHTML=_rcResultHtml(res,m.course,res!==race);
  else rcSwRenderRunners(idx,m.course,box);
}
let _rcMeetRace=null;
// Going, trip, class and prize on one line under the race's name
function _rcCardFacts(r){
  const cls=String(r.race_class||r.class||'').trim().replace(/^class\s*/i,''),prize=String(r.prize||r.total_prize_money||'').trim();
  return [r.going||'',formatDist(r.distance_f||r.distance_round||r.distance||r.dist||r.distance_furlongs||r.distance_yards||''),cls?(/^\d$/.test(cls)?'Class '+cls:cls):'',prize].filter(Boolean).join(', ');
}
function rcToggleFullCard(){
  _rcFullCard=_rcFullCard===_rcMeetRace?null:_rcMeetRace;
  rcSwRenderUI();
}

function _rcRenderAll(el,meetings){
  _rcSwFlatRaces=[];
  const all=meetings.reduce(function(a,m){return a.concat(m.races.map(function(r){return{race:r,course:m.course};}));},[])
    .sort(function(a,b){return timeToMins(_rcRaceTime(a.race),a.course)-timeToMins(_rcRaceTime(b.race),b.course);});
  const nextRace=_rcNextRaceOf(all);
  const run=all.filter(function(x){return _rcIsRun(x.race,x.course)&&!_rcIsAbandoned(x.race);});
  const done=run.map(function(x){return{race:_rcResultFor(x.race,x.course),course:x.course};}).filter(function(x){return x.race;});
  const left=all.filter(function(x){return !_rcIsRun(x.race,x.course);});
  // Once the day's racing is over, results are all there is to show
  const over=!left.length,results=done.length>0&&(_rcShowResults||over);
  const ticket=results?_rcLatestResultHtml():'';
  let html=ticket;
  if(!results&&nextRace){
    _rcSwFlatRaces.push(nextRace);
    html+=_rcTicketHtml(nextRace.race,nextRace.course,0);
  }
  html+=_rcFilterTabsHtml(rcSwFilter,'rcSwFilter','rcSwRenderUI',(results?done:all).map(function(x){return x.race;}));
  if(run.length){
    const wait=run.length-done.length;
    const line='<span>'+run.length+' finished'+(results&&wait?', '+wait+' to come':'')+'. '+(ticket?'':_rcDayShortText())+'</span>';
    html+=results?'<div class="nu-run-line">'+line+_rcSortBtnHtml()+(over?'':'<button class="nu-run-go" onclick="rcToggleResults()">Show races</button>')+'</div>'
      :done.length?'<button class="nu-run-line" onclick="rcToggleResults()">'+line+'<span class="nu-run-go">Show results</span></button>'
      :'<div class="nu-run-line">'+line+'<span>Results to come</span></div>';
  }
  if(results){
    const list=done.filter(function(x){return _rcRaceMatchesFilter(x.race);});
    if(rcSwResultsDesc)list.reverse();
    html+='<div class="nu-res-list">'+list.map(function(x){return _rcResultCardHtml(x.race,x.course);}).join('')+'</div>';
    if(!list.length)html+='<div class="nu-empty-txt">'+({watchlist:'None of your tracked horses have run yet.',bets:'No results yet for your bets.',league:'No results yet for your league picks.'})[rcSwFilter]+'</div>';
    el.innerHTML=html;
    return;
  }
  const match=all.filter(function(x){return _rcRaceMatchesFilter(x.race);});
  // On "Every race" the ticket already shows the next race; with a filter on,
  // keep it so the list agrees with the tab's count
  const list=match.filter(function(x){return !_rcIsRun(x.race,x.course)&&(rcSwFilter!=='all'||!nextRace||x.race!==nextRace.race);});
  html+=list.map(function(x){return rcSwRaceCardPreview(x.race,x.course);}).join('');
  if(!list.length&&!(rcSwFilter==='all'&&nextRace))
    html+='<div class="nu-empty-txt">'+(!all.length?'No races today.':rcSwFilter==='all'?'All races have finished for today.':match.length?'No more to come today.':_rcFilterEmptyText())+'</div>';
  el.innerHTML=html;
}
function rcToggleResults(){
  _rcShowResults=!_rcShowResults;
  rcSwRenderUI();
  _rcScroller().scrollTop=0;
}
// It says the order you're seeing; tapping flips it.
function _rcSortBtnHtml(){
  return '<button class="nu-run-go nu-run-sort" aria-label="Sorted '+(rcSwResultsDesc?'latest':'earliest')+' first. Change order" onclick="rcSwResultsDesc=!rcSwResultsDesc;rcSwRenderUI();">'+(rcSwResultsDesc?'Latest':'Earliest')+' <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"/></svg></button>';
}
function _rcNextRaceOf(all){
  return all.find(function(x){return !!_rcNextRace([x.race],x.course);})||null;
}

function _rcRenderRacesNew(uiEl){
  const today=td();
  if(_rcMeetDay!==today){_rcMeetDay=today;_rcMeetTimes={};_rcMeet='';_rcAllScroll=0;_rcShowResults=false;_rcFullCard=null;}
  const meetings=_rcMeetings();
  const m=_rcMeet&&meetings.find(function(x){return x.course===_rcMeet;});
  if(!m)_rcMeet='';
  // Keep the sideways position of the course tabs between redraws
  const old=uiEl.querySelector('.nu-meet-tabs'),x=old?old.scrollLeft:0;
  const reading=m&&_rcReadOn(m,_rcRaceShown(m))>-1;
  if(reading){
    uiEl.innerHTML='<button class="nu-wlp-back nu-rc-from" onclick="mrReturn()">‹ '+_mrTitle()+'</button>'
      +'<div class="nu-rd-h"><h2>'+_rcEsc(_rcRead.title)+'</h2><button type="button" onclick="_rcReadAll()">All races</button></div><div id="rc-meet"></div>';
  }
  const back=_rcFromRead?'<button class="nu-wlp-back nu-rc-from" onclick="evBack()">‹ '+_mrTitle()+'</button>':m&&_rcFromToday&&_rcFromToday.course===_rcValNormCourse(m.course)?'<button class="nu-wlp-back nu-rc-from" onclick="_rcBackToToday()">‹ Back to Today</button>':'';
  if(!reading)uiEl.innerHTML=back+_rcDayToggleHtml('today')+(meetings.length?_rcMeetTabsHtml(meetings):'')+'<div id="rc-meet"></div>';
  const body=uiEl.querySelector('#rc-meet');
  if(m)_rcRenderMeeting(body,m);else _rcRenderAll(body,meetings);
  const tabs=uiEl.querySelector('.nu-meet-tabs');
  if(tabs)tabs.scrollLeft=x;
  uiEl.querySelectorAll('.nu-meet-tab.on,.nu-time.on').forEach(function(b){
    const box=b.parentElement,l=b.offsetLeft-box.offsetLeft;
    if(l<box.scrollLeft)box.scrollLeft=Math.max(0,l-24);
    else if(l+b.offsetWidth>box.scrollLeft+box.clientWidth)box.scrollLeft=l+b.offsetWidth-box.clientWidth+24;
  });
}

function rcSwRenderUI(){
  const uiEl=document.getElementById('sw-rc-ui');
  if(!uiEl)return;
  const isNew=document.body.classList.contains('ui-new');
  if(isNew){
    const t1=document.querySelector('#c1 .card-title');if(t1)t1.textContent='Races';
    _rcRenderRacesNew(uiEl);
    return;
  }

  const v=rcSwView;
  let html='<div style="display:flex;gap:6px;align-items:center;width:100%;margin-bottom:2px;">'
      +'<div class="rc-view-tog" style="flex:1;">'
        +'<button class="rc-view-btn '+(v==='time'?'on':'off')+'" onclick="rcSwView=\'time\';rcSwRenderUI();">Time</button>'
        +'<button class="rc-view-btn '+(v==='course'?'on':'off')+'" onclick="rcSwView=\'course\';rcSwRenderUI();">Course</button>'
      +'</div>'
      +'<div class="rc-view-tog">'
      +'</div>'
    +'</div>'
      +_rcFilterPillsHtml(rcSwFilter,'rcSwFilter','rcSwRenderUI');

  uiEl.innerHTML=html;

  const listEl=document.createElement('div');
  uiEl.appendChild(listEl);

  if(v==='time') rcSwRenderTime(listEl);
  else           rcSwRenderCourse(listEl);
}

function _rcFilterHorseNames(filterKey){
  if(filterKey==null)filterKey=rcSwFilter;
  if(filterKey==='all') return null; // null = no filter
  const norm=function(s){return(s||'').toLowerCase().trim();};
  const today=td();
  if(filterKey==='bets'){
    // Local bets use b.date (not b.bet_date) — real AND virtual (the
    // shortlister model's own bets are virtual-only, so checking D.bets
    // alone missed every model-placed bet, which today is most of them).
    const todaysBets=[...(D.bets||[]),...((getVBank().bets)||[])].filter(function(b){return b.date===today;});
    return new Set(todaysBets.map(function(b){return norm(b.horse);}));
  }
  if(filterKey==='league'){
    // Picks live in _lgMyPicks {leagueId: pick[]} in leagues.js, each pick has pick_date + horse
    const picks=[];
    if(typeof _lgMyPicks!=='undefined'){
      Object.values(_lgMyPicks).forEach(function(arr){
        (arr||[]).forEach(function(p){if(p.pick_date===today&&!_lgCalledOff(p))picks.push(norm(p.horse||''));});
      });
    }
    return new Set(picks.filter(Boolean));
  }
  if(filterKey==='watchlist'){
    return new Set((D.watchlist||[]).filter(function(e){return e.betReadiness!=='cold';}).map(function(e){return norm(e.horse);}));
  }
  return null;
}

function _rcRaceMatchesFilter(r,filterKey){
  const names=_rcFilterHorseNames(filterKey);
  if(!names) return true;
  const runners=r.runners||r.horses||[];
  return runners.some(function(h){
    const n=(h.horse||h.name||h.horseName||'').toLowerCase().trim();
    return names.has(n);
  });
}

function _rcFilterEmptyText(){
  return({watchlist:'None of your tracked horses run today.',bets:'No bets on today\'s races yet.',league:'No league picks on today\'s races yet.'})[rcSwFilter]||'No races today.';
}

function rcSwRenderTime(listEl){
  _rcSwFlatRaces=[];
  // Flatten all races
  const allRaces=[];
  rcSwCurrentRaces.forEach(function(meeting){
    const course=meeting.course||meeting.venue||'Unknown';
    if(meeting.runners){
      allRaces.push({...meeting,_course:course});
    } else {
      (meeting.races||[]).forEach(function(r){allRaces.push({...r,_course:course});});
    }
  });
  allRaces.sort(function(a,b){
    return timeToMins(a.off||a.off_time||a.time||'',a._course) - timeToMins(b.off||b.off_time||b.time||'',b._course);
  });
  // NOT a bare function reference — Array.filter calls its callback with
  // (element, index, array), and that index would otherwise land in
  // _rcRaceMatchesFilter's filterKey parameter (a number is never ==null,
  // so its "fall back to the global rcSwFilter" check never fires and
  // every race silently matches, regardless of which pill is selected).
  const filteredRaces=allRaces.filter(function(r){return _rcRaceMatchesFilter(r);});
  const nowMins=new Date().getHours()*60+new Date().getMinutes();
  const upcoming=[],past=[];
  filteredRaces.forEach(function(r){
    const mins=timeToMins(r.off||r.off_time||r.time||'',r._course);
    if(mins===9999||(mins-nowMins)>-5) upcoming.push(r);
    else past.push(r);
  });
  if(!filteredRaces.length){
    const emptyMsg=rcSwFilter==='all'?'No races today.':'No races today matching this filter.';
    listEl.innerHTML='<div class="rc-empty">'+emptyMsg+'</div>'; return;
  }

  // First upcoming race gets the NEXT badge; mark the closest future race
  const nextIdx=upcoming.findIndex(function(r){
    return timeToMins(r.off||r.off_time||r.time||'')>=nowMins;
  });

  let html=upcoming.map(function(r,i){
    return rcSwRaceCardPreview(r, r._course||r.course||'', i===nextIdx&&nextIdx>=0);
  }).join('');

  if(!upcoming.length){
    html='<div class="rc-empty" style="padding:20px 0;">All races have finished for today.</div>';
  }

  if(past.length){
    html+='<div class="rc-earlier-lbl" onclick="var n=this.nextElementSibling;n.style.display=n.style.display===\'none\'?\'block\':\'none\';" style="cursor:pointer;user-select:none;">'
      +'Earlier today <span style="font-size:10px;color:var(--mut);">('+(past.length)+') ›</span>'
    +'</div>'
    +'<div style="display:none;">'
      +past.map(function(r){ return rcSwRaceCardPreview(r, r._course||r.course||'', false, true); }).join('')
    +'</div>';
  }

  listEl.innerHTML=html;
}

let _rcSwOpenCourse='';

function rcSwToggleCourse(el){
  const course=el.getAttribute('data-course');
  _rcSwOpenCourse=_rcSwOpenCourse===course?'':course;
  const uiEl=document.getElementById('sw-rc-ui');
  if(uiEl){
    const lists=uiEl.getElementsByTagName('div');
    for(let i=0;i<lists.length;i++){
      if(lists[i].getAttribute('data-course-list')){
        rcSwRenderCourse(lists[i]);
        return;
      }
    }
  }
}

function rcSwRenderCourse(listEl){
  _rcSwFlatRaces=[];
  listEl.setAttribute('data-course-list','1');
  const meetings={};
  rcSwCurrentRaces.forEach(function(meeting){
    const course=meeting.course||meeting.venue||'Unknown';
    if(meeting.runners){
      if(!meetings[course])meetings[course]=[];
      meetings[course].push(meeting);
    } else {
      (meeting.races||[]).forEach(function(r){
        if(!meetings[course])meetings[course]=[];
        meetings[course].push(r);
      });
    }
  });
  const sorted=Object.keys(meetings).sort(function(a,b){
    const ca=rcCourseCountry(a),cb=rcCourseCountry(b);
    const order={eng:0,sco:0,wal:0,ie:1,aus:2,fra:3,ger:4,rsa:5,usa:6,intl:99};
    const oa=order[ca]!=null?order[ca]:50,ob=order[cb]!=null?order[cb]:50;
    if(oa!==ob)return oa-ob;
    return a.localeCompare(b);
  });
  const filteredSorted=rcSwFilter==='all'?sorted:sorted.filter(function(course){
    // Not a bare function reference — see the matching comment in
    // rcSwRenderTime for why Array.some's (element, index, array) callback
    // signature breaks _rcRaceMatchesFilter's default-filter fallback.
    return meetings[course].some(function(r){return _rcRaceMatchesFilter(r);});
  });
  if(!filteredSorted.length){
    listEl.innerHTML='<div class="rc-empty">No races today matching this filter.</div>';
    return;
  }
  listEl.innerHTML=filteredSorted.map(function(course){
    const races=meetings[course].slice().sort(function(a,b){
      return cmpTime(a.off||a.off_time||a.time||'',b.off||b.off_time||b.time||'');
    }).filter(function(r){return rcSwFilter==='all'||_rcRaceMatchesFilter(r);});
    const isOpen=_rcSwOpenCourse===course;
    const flag=rcCountryFlag(rcCourseCountry(course));
    const type=rcMeetingType(races);
    const span=rcTimeSpan(races);
    const count=races.length;
    const escapedCourse=course.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
    return '<div class="rc-meeting">'
      +'<div class="rc-meeting-hdr rc-mtg-blue" data-course="'+escapedCourse+'" onclick="rcSwToggleCourse(this)">'
        +'<span class="rc-meeting-flag">'+flag+'</span>'
        +'<div class="rc-meeting-info">'
          +'<div class="rc-mtg-course" style="display:flex;align-items:center;gap:7px;">'+course+'</div>'
          +'<div class="rc-mtg-meta">'+type+' · '+count+' race'+(count!==1?'s':'')+(span?' · '+span:'')+'</div>'
        +'</div>'
        +'<span class="rc-meeting-chevron'+(isOpen?' open':'')+'" >›</span>'
      +'</div>'
      +(isOpen
        ? '<div class="rc-meeting-body">'
            +races.map(function(r){return rcSwFullRaceCard(r,course);}).join('')
          +'</div>'
        : '')
      +'</div>';
  }).join('');
}

// ── Race class chip (shared) ──────────────────────────────────────────────────
function _rcClassChip(raceName, raceClass){
  const _n=raceName||'';
  const _c=String(raceClass||'').trim().replace(/^class\s*/i,'');
  // Detect group/listed from race name only
  const isG1=/(group|grade)\s*1|\bg1\b/i.test(_n);
  const isG2=/(group|grade)\s*2|\bg2\b/i.test(_n);
  const isG3=/(group|grade)\s*3|\bg3\b/i.test(_n);
  const isL=/\blisted\b/i.test(_n);
  const chips=[];
  // Class chip — always show if we have a class number
  if(_c){
    chips.push({lbl:'C'+_c,col:'rgba(255,255,255,.55)'});
  }
  // Group/Listed chip — from race name
  if(isG1)chips.push({lbl:'G1',col:'#f59e0b'});
  else if(isG2)chips.push({lbl:'G2',col:'#f59e0b'});
  else if(isG3)chips.push({lbl:'G3',col:'#a78bfa'});
  else if(isL)chips.push({lbl:'Listed',col:'#a78bfa'});
  if(!chips.length)return'';
  return chips.map(function(ch){
    return'<span style="font-size:9px;font-weight:800;letter-spacing:.04em;padding:1px 5px;border-radius:3px;background:'+ch.col+'18;border:1px solid '+ch.col+'40;color:'+ch.col+';flex-shrink:0;">'+ch.lbl+'</span>';
  }).join(' ');
}

// ── Course strike-rate badge ───────────────────────────────────────────────────
function _rcCourseStats(course){
  const norm=function(c){return(c||'').toLowerCase().replace(/\s*\(aw\)/i,'').replace(/\s*\([a-z]+\)/i,'').trim();};
  const cn=norm(course);
  const bets=(D.bets||[]).filter(function(b){
    return b.result&&b.result!=='pending'&&b.result!=='nr'&&norm(b.track)===cn;
  });
  if(!bets.length)return null;
  const total=bets.length;
  const wins=bets.filter(function(b){return b.result==='won'||b.result==='win';}).length;
  const places=bets.filter(function(b){return b.result==='placed'||b.result==='place';}).length;
  const wr=wins/total;
  // Colour: green ≥20% wins, amber any win or ≥20% places, red no wins/places from ≥4 bets
  let col,bg;
  if(wr>=0.2){col='#4ade80';bg='rgba(22,163,74,.18)';}
  else if(wins>0||(places/total)>=0.2){col='#fbbf24';bg='rgba(245,158,11,.15)';}
  else if(total>=4){col='#f87171';bg='rgba(220,38,38,.14)';}
  else{col='var(--mut)';bg='rgba(255,255,255,.06)';}
  const label=(wins?wins+'W':'0W')+(places?' '+places+'P':'')+(total?' / '+total+'R':'');
  return'<span style="font-size:9px;font-weight:800;letter-spacing:.05em;padding:2px 7px;border-radius:5px;background:'+bg+';color:'+col+';border:1px solid '+col+'28;white-space:nowrap;">'+label+'</span>';
}

// Store flattened races for index-based onclick access
let _rcSwFlatRaces = [];
// Strip country suffix from horse names e.g. "Horse Name (IRE)" -> "Horse Name"
// Phones type a curly apostrophe and the feed sends a straight one, so every
// name is kept with a straight one, without the feed's "(IRE)".
function stripCountrySuffix(name){
  return (name||'').replace(/\s*\([A-Z]{2,3}\)\s*$/,'').replace(/[\u2018\u2019\u02BC`\u00B4]/g,"'").replace(/\s+/g,' ').trim();
}
// The feed's silk address, or '' for the all-grey one it sends when it has no
// colours for a horse.
function realSilk(url){
  return /body=solid:e0e0e0&sleeves=solid:e0e0e0&cap=solid:e0e0e0/i.test(url||'')?'':(url||'');
}
// The silks as a picture, or '' where the feed has none. Only the feed's own address
function _rcSilkSrc(r){
  const u=realSilk(r&&(r.silk_url||r.silkUrl)||'');
  return /^https:\/\/silks\.theracingapi\.com\//.test(u)?_rcEsc(u):'';
}
// ── Silks on a bet ──
// Kept on the bet from that day's card (bets.silk_url), as cards only last the day
let _bsIdx={src:null,by:{}},_bsTimer=null;
function _bsFrom(list){const by={};(list||[]).forEach(function(r){(r.runners||r.horses||[]).forEach(function(h){const u=realSilk(h.silk_url||'');if(u)by[_rcTmwKey(h.horse||h.name)]=u;});});return by;}
function betSilkKeep(b){
  const k=_rcTmwKey(b.horse);
  if(b.silkUrl&&b.silkFor!==k)b.silkUrl=b.silkFor=''; // changed to another horse since
  if(b.silkUrl)return b.silkUrl;
  let u='';
  if(b.date===td()){
    const c=window._todayMeetingsCacheDate===td()&&window._todayMeetingsCache;
    if(c&&_bsIdx.src!==c)_bsIdx={src:c,by:_bsFrom(c.racecards||c.races)};
    u=c&&_bsIdx.by[k]||'';
  }else if(b.date&&b.date===_rcTmwForm.day){const h=_rcTmwForm.by[k];u=realSilk(h&&h.silk||'');}
  if(!/^https:\/\/silks\.theracingapi\.com\/[^\s"'<>]+$/.test(u)||u.length>1000)return'';
  b.silkUrl=u;b.silkFor=k;
  return u;
}
// The picture, or '' with none. A horse you track has its own, for older bets
function betSilkImg(b){
  const had=b.silkUrl;
  let u=betSilkKeep(b);
  if(u&&!had&&b.id){clearTimeout(_bsTimer);_bsTimer=setTimeout(save,4000);}
  if(!u){const k=_rcTmwKey(b.horse),e=k&&getWL().find(function(w){return _rcTmwKey(w.horse)===k;});u=e&&e.silkUrl||'';}
  const src=_rcSilkSrc({silk_url:u});
  return src?'<img class="nu-bsilk" src="'+src+'" alt="" loading="lazy" onerror="this.remove()">':'';
}
// A line on every runner: the feed's comment where it has written one, else one
// of our own made only from what's on the card. Nothing in it is an opinion.
function rcSay(r,field){
  const t=String(r.comment||r.spotlight||'').trim();
  return t||_rcOwnLine(r,field||[]);
}
const _RC_NUM=['','one','two','three','four','five','six'];
const _RC_RUN={1:'Won',2:'Second',3:'Third',4:'Fourth',5:'Fifth',6:'Sixth',7:'Seventh',8:'Eighth',9:'Ninth',0:'Tenth or worse',F:'Fell',P:'Pulled up',U:'Unseated its rider',B:'Brought down',R:'Refused',S:'Slipped up'};
function _rcFormFigs(form){return String(form||'').toUpperCase().replace(/[^0-9A-Z]/g,'').slice(-6).split('');} // latest run last
function _rcFormSay(form){
  const f=_rcFormFigs(form).filter(Boolean),n=f.length,ORD=_RC_RUN;
  if(!n)return'No form to go on yet';
  const last=f[n-1],prev=f[n-2],wins=f.filter(function(x){return x==='1';}).length;
  let run=0;while(run<n&&f[n-1-run]==='1')run++;
  if(run>1)return'Won its last '+_RC_NUM[run];
  const close=function(x){return/[123]/.test(x);};
  const l=ORD[last]?ORD[last]+' last time':'';
  if(!l)return wins?'Won '+_RC_NUM[wins]+' of its last '+_RC_NUM[n]:'Didn’t finish last time';
  if(n===1)return l+', the only run on its form';
  if(n>2&&f.slice(-3).every(close))return l+', and in the first three in each of its last three';
  if(wins>1||(wins&&last!=='1'))return l+(wins===1&&prev==='1'?', after winning the time before':', with '+_RC_NUM[wins]+' win'+(wins>1?'s':'')+' in its last '+_RC_NUM[n]);
  const was={2:'finishing second',3:'finishing third',F:'falling',P:'being pulled up',U:'unseating',B:'being brought down'}[prev];
  if(was)return l+', after '+was+' the time before';
  const near=f.filter(close).length;
  return l+(last==='1'?', its only win in the last '+_RC_NUM[n]:near?', in the first three '+['','once','twice','three times','four times','five times','six times'][near]+' in its last '+_RC_NUM[n]:', and not in the first three in its last '+_RC_NUM[n]);
}
// The feed's last_run: days since it ran in this code, then in brackets any other
// code it has run in. "25", "(73P)", "258 (163F)", or blank if it has never run
const _RC_CODE={F:'on the Flat',J:'under jumps rules',P:'in point-to-points'};
function _rcLastRun(r){
  const given=r.dslr!=null&&r.dslr!==''?r.dslr:r.last_run,t=String(given==null?'':given).trim();
  const o=t.match(/\((\d+)\s*([A-Z])\)/i),here=parseInt(t),x={here:isNaN(here)?0:here,other:o?+o[1]:0,code:o?_RC_CODE[o[2].toUpperCase()]||'':''};
  x.days=x.here&&x.other?Math.min(x.here,x.other):x.here||x.other;
  x.never=r.last_run!==undefined&&/^-?$/.test(t);
  return x;
}
function _rcAgo(d){
  return d>=330?(Math.round(d/30.4)>=22?'about '+Math.round(d/365)+' years ago':'about a year ago'):d>=100?'about '+Math.round(d/30.4)+' months ago':d===1?'a day ago':d+' days ago';
}
function _rcPerf(r){const n=+r.performance_rating;return n>0?n:0;}
// Never run anywhere, as far as the feed knows
function _rcNewcomer(r){return !_rcFormFigs(r.form).filter(Boolean).length&&_rcLastRun(r).never&&!_rcPerf(r);}
function _rcBredSay(r){
  const n=function(x){return stripCountrySuffix(x||'');},sire=n(r.sire),dam=n(r.dam),ds=n(r.damsire);
  return sire&&dam?'by '+sire+' out of '+(ds?'the '+ds+' mare ':'')+dam:sire?'by '+sire:'';
}
// Its experience: a newcomer, one or two runs told in full, or the usual line on its form
function _rcRunsSay(r){
  const f=_rcFormFigs(r.form).filter(Boolean),n=f.length,L=_rcLastRun(r),low=function(x){return(_RC_RUN[x]||'').replace(/^./,function(c){return c.toLowerCase();});};
  const bred=_rcBredSay(r);
  if(!n){
    if(_rcNewcomer(r))return'First run'+(bred?', '+bred:'');
    if(L.other&&!L.here&&L.code)return'All its runs so far were '+L.code+', the last '+_rcAgo(L.other);
    return'No form to go on yet';
  }
  const last=_RC_RUN[f[n-1]],prev=low(f[n-2]),ago=L.here?', '+_rcAgo(L.here):'';
  if(n===1&&last)return last+(L.other?' on the only run in its form':f[0]==='1'?' its only run':' on its only run')+ago;
  if(n===2&&f.join('')==='11')return'Won both '+(L.other?'the runs in its form':'its runs')+(L.here?', the last '+_rcAgo(L.here):'');
  if(n===2&&last&&prev)return last+' last time'+ago+(ago?',':'')+' and '+prev+' on '+(L.other?'the other run in its form':'its only other run');
  return _rcFormSay(r.form);
}
// Where it stands in the field, on whichever ratings enough of them have
function _rcRankSay(r,field){
  const or=function(x){return +orNumber(x.ofr||x.official_rating||x.officialRating||x.or||'')||0;};
  const say=function(get,on,lb){
    const mine=get(r),all=field.map(get).filter(Boolean).sort(function(a,b){return b-a;});
    if(!mine||all.length<3)return'';
    const level=all.filter(function(x){return x===mine;}).length,place=all.indexOf(mine)+1,low=all[all.length-1];
    if(all[0]===low)return'';
    if(place===1)return level>1?'Joint top'+on:'Top'+on+', '+(mine-all[1])+lb+' clear';
    if(mine===low)return(level>1?'Joint lowest':'Lowest')+on+', '+(all[0]-mine)+lb+' below the best';
    return(level>1?'Joint ':'')+ordinal(place)+' of '+all.length+on;
  };
  return say(or,' on official ratings','lb')||say(_rcPerf,' on performance ratings','');
}
// Headgear worn for the first time, or by a horse that has never run
function _rcGearSay(r,newcomer){
  const W={b:'blinkers',v:'a visor',h:'a hood',t:'a tongue tie',p:'cheekpieces',es:'an eye shield',ec:'an eye cover',ow:'overreach boots'};
  const worn=_rcHgParts(r.headgear||r.head_gear).filter(function(x){return W[x.id];});
  const on=String(r.headgear_run||'')==='1'||newcomer?worn:worn.filter(function(x){return x.first;});
  if(!on.length)return'';
  return'Wears '+on.map(function(x){return W[x.id];}).join(' and ')+(newcomer?'':' for the first time');
}
function _rcOwnLine(r,field){
  const all=field.filter(function(x){return !_rcIsRunnerNR(x);}),others=all.filter(function(x){return x!==r;});
  const newcomer=_rcNewcomer(r),figs=function(x){return _rcFormFigs(x.form).filter(Boolean);},n=figs(r).length,L=_rcLastRun(r);
  const out=[_rcRunsSay(r)],add=function(t){if(t&&out.length<3)out.push(t);};
  const fresh=others.filter(_rcNewcomer).length,word=function(k){return _RC_NUM[k]||k;};
  if(newcomer){
    if(others.length)add(!fresh?'The only newcomer here':fresh===others.length?'None of these has run before':'One of '+word(fresh+1)+' newcomers here');
  }else{
    if(fresh&&fresh===others.length)add('The only one of these to have run');
    const rank=_rcRankSay(r,all);
    add(rank);
    if(L.here&&L.other&&L.code&&L.other<L.here)add('Has run '+L.code+' since, '+_rcAgo(L.other));
    if(others.length>2&&figs(r).includes('1')&&!others.some(function(x){return figs(x).includes('1');}))add('The only one here with a win in its form');
    const d=L.days;
    if(d>=100&&n>2)add('Back after '+_rcAgo(d).replace(' ago','')+' off');
    else if(d>0&&d<=7&&n>2)add('Out again after '+(d===1?'a day':d+' days'));
    if(!rank&&fresh>1&&fresh<others.length)add('Up against '+word(fresh)+' newcomers');
  }
  const t=r.trainer_14_days,tr=t&&+t.runs,tw=t&&+t.wins;
  if(tr>=5&&tw>=0)add('Trainer has had '+(tw?tw+' winner'+(tw===1?'':'s'):'no winners')+' from '+tr+' runners in 14 days');
  add(_rcGearSay(r,newcomer));
  const yard=String(r.trainer||'').trim(),same=yard?others.filter(function(x){return String(x.trainer||'').trim()===yard;}).length:0;
  if(same)add('One of '+word(same+1)+' for '+yard);
  const girl=function(x){return/^[FM]$/i.test(x.sex_code||x.sex||'')||/^(filly|mare)$/i.test(x.sex||'');};
  if(others.length>2&&girl(r)&&others.every(function(x){return(x.sex_code||x.sex)&&!girl(x);}))add('The only '+(/^(f|filly)$/i.test(r.sex_code||r.sex)?'filly':'mare')+' in the field');
  const c=_nuClaim(r.jockey||r.jockeyName);
  if(c)add('The jockey takes '+c+'lb off');
  const bred=_rcBredSay(r);
  if(n<3&&!newcomer&&out.length<3&&bred)add(bred.replace(/^b/,'B'));
  if(out.length<2&&!newcomer&&!orNumber(r.ofr||r.official_rating||r.officialRating||r.or||''))add('No official rating yet');
  return out.join('. ')+'.';
}
// Horse names as they arrive from the racing feed
function tidyRaceNames(race){
  (race.races||[]).forEach(tidyRaceNames);
  [].concat(race.runners||[],race.horses||[]).forEach(function(h){
    if(h&&h.sp)h.sp=/^ev/i.test(h.sp)?'Evs':_rvOdds(h.sp); // 9/4F is 9/4, and was the favourite
    if(h&&h.horse)h.horse=stripCountrySuffix(h.horse);
    else if(h&&h.name)h.name=stripCountrySuffix(h.name);
  });
  return race;
}
// Horse names in your own data, on loading and before each save
function tidySavedNames(){
  [D.watchlist,D.bets,D.vBank&&D.vBank.bets].forEach(function(list){
    (list||[]).forEach(function(x){if(x&&x.horse)x.horse=stripCountrySuffix(x.horse);});
  });
  const old=D.ratings||{};
  Object.keys(old).forEach(function(k){
    const key=stripCountrySuffix(old[k].horse||k).toLowerCase();
    if(old[k].horse)old[k].horse=stripCountrySuffix(old[k].horse);
    if(key===k)return;
    if(!old[key])old[key]=old[k];
    delete old[k];
  });
}

// The Racing API's silk_url (only present once the account is on a plan
// that includes it — the free tier this app currently uses never returns
// it) looks like
// https://silks.theracingapi.com/silk?body=solid:ce1126&sleeves=solid:ffffff&cap=solid:ce1126
// — each part is "<pattern>:<colour1>[,<colour2>...]", e.g.
// "large-spots:yellow,black" for a spotted silk. The pattern name (solid,
// spots, stripes, hoops, large-spots, …) only matters for drawing the real
// silk image — for our flat-colour swatch we just take the first colour
// listed, whatever the pattern, rather than only understanding "solid".
// Six hex digits get a '#' prefix; anything else (yellow, black, …) is
// already a valid CSS colour keyword, used as-is.
// Silk colour names that aren't CSS colours, plus the feed's own shades where
// the CSS one is far off.
const _RC_SILK_HEX={emeraldgreen:'#0f9b57',mauve:'#b08bc4',red:'#d8232a',royalblue:'#1457b6',yellow:'#fde02f',black:'#1b1b1b',grey:'#9aa1a9'};
function _rcSilkHex(v){
  v=String(v||'').trim().toLowerCase();
  if(/^#?[0-9a-f]{6}$/.test(v))return'#'+v.replace('#','');
  v=v.replace(/[\s_-]+/g,'');
  return _RC_SILK_HEX[v]||(/^[a-z]+$/.test(v)&&CSS.supports('color',v)?v:null);
}
// Every colour in a silk, main one first. The feed has two kinds of link:
// ?body=stripes:white,red&sleeves=…&cap=… and ?c=<base64 JSON of the design>.
function _rcSilkColours(url){
  if(!url)return null;
  try{
    const q=new URL(url,location.href).searchParams;
    const out={};
    if(q.get('c')){
      const d=JSON.parse(atob(q.get('c').replace(/-/g,'+').replace(/_/g,'/')));
      out.body=[].concat.apply([],((d.body&&d.body.layers)||[]).map(function(l){return l.color?[l.color]:l.colors||[];}));
      ['sleeves','cap'].forEach(function(k){out[k]=(d[k]&&d[k].colors)||[];});
    } else {
      ['body','sleeves','cap'].forEach(function(k){out[k]=((q.get(k)||'').split(':')[1]||'').split(',');});
    }
    ['body','sleeves','cap'].forEach(function(k){out[k]=out[k].map(_rcSilkHex).filter(Boolean);});
    return out.body.length?out:null;
  }catch(e){return null;}
}
function _rcParseSilkUrl(url){
  const s=_rcSilkColours(url);
  return s?{silk_1:s.body[0],silk_2:s.sleeves[0]||s.body[0],silk_3:s.cap[0]||s.body[0]}:null;
}
// Resolves a colour for one runner — only when the live Racing API actually
// supplies a real silk_url (requires a paid plan; returns null otherwise).
// No made-up colour: showing an invented colour next to a horse's name
// reads as real information, which it isn't, so a runner with no real silk
// data shows no colour at all rather than a guess.
function _rcResolveSilk(liveRunner){
  const parsed=_rcParseSilkUrl(liveRunner&&(liveRunner.silk_url||liveRunner.silk||liveRunner.colours_url||liveRunner.color_url));
  return parsed?{source:'real',silk_1:parsed.silk_1,silk_2:parsed.silk_2,silk_3:parsed.silk_3}:null;
}
// Readable text colour (black or white) for a given CSS colour value — used
// for the real silk-colour plates below. Resolves via a throwaway element's
// computed style rather than hand-parsing hex, so it works for any valid CSS
// colour (hex, named, rgb()), not just hex.
function _rcColorLuminance(cssColor){
  try{
    const probe=document.createElement('div');
    probe.style.display='none';
    probe.style.color=cssColor;
    document.body.appendChild(probe);
    const rgb=getComputedStyle(probe).color;
    document.body.removeChild(probe);
    const m=rgb.match(/\d+/g);
    if(!m||m.length<3)return 0.5;
    const f=function(c){c=parseInt(c,10)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4);};
    return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2]);
  }catch(e){return 0.5;}
}
function _rcReadableTextOn(cssColor){
  return _rcColorLuminance(cssColor)>0.45?'#141414':'#ffffff';
}
// Real silk colours (from shortlister.runners, ultimately sourced from the
// Racing Post card — same idea as the Shortlister artifact's own COL map) —
// applied as a coloured plate behind the horse name and cloth number, once
// the per-race analysis fetch resolves. Matches rows already in the DOM by
// horse name rather than re-rendering, since this always runs after
// rcSwRenderRunners has already written the plain rows.
function _rcApplySilkPlates(el,runners){
  if(!el||!runners||!runners.length)return;
  const rows=el.querySelectorAll('.rc-runner');
  runners.forEach(function(r){
    if(!r.silk_1)return;
    const hn=stripCountrySuffix(r.horse||'').toLowerCase().trim();
    if(!hn)return;
    let row=null;
    for(let i=0;i<rows.length;i++){if(rows[i].dataset.horse===hn){row=rows[i];break;}}
    if(!row)return;
    const s1=r.silk_1,s2=r.silk_2||r.silk_1,s3=r.silk_3||r.silk_1;
    // The name itself stays completely plain — all three colours live in a
    // single flag-swatch icon to its left instead, so there's no way for a
    // colour to ever land on top of a letter. Body/sleeves are the two
    // diagonal halves, cap is the corner dot.
    const nameRow=row.querySelector('.rc-runner-name-row');
    if(nameRow){
      let swatch=nameRow.querySelector('.rc-silk-swatch');
      if(!swatch){
        swatch=document.createElement('span');
        swatch.className='rc-silk-swatch';
        swatch.style.cssText='position:relative;display:inline-block;width:14px;height:14px;border-radius:4px;flex-shrink:0;box-shadow:0 0 0 1px rgba(0,0,0,.18);';
        const cap=document.createElement('span');
        cap.className='rc-silk-swatch-cap';
        cap.style.cssText='position:absolute;top:-3px;right:-3px;width:7px;height:7px;border-radius:50%;box-shadow:0 0 0 1px rgba(0,0,0,.25);';
        swatch.appendChild(cap);
        nameRow.insertBefore(swatch,nameRow.firstChild);
      }
      swatch.style.background='linear-gradient(135deg,'+s1+' 50%,'+s2+' 50%)';
      swatch.querySelector('.rc-silk-swatch-cap').style.background=s3;
    }
  });
}

// The Racing API already tells us a race's real status in race_status —
// 'abandoned' means the meeting/race was called off, not just that its
// scheduled time has passed. Read this directly instead of guessing from
// the clock.
function _rcIsAbandoned(r){ return /^(abandoned|cancell?ed)$/i.test(String((r&&r.race_status)||'').trim()); }
// Whether today's race at this course and time has been called off, going by the feed
function _rcCalledOff(course,time){
  const c=window._todayMeetingsCache,at=timeToMins(time,course),key=_rcValNormCourse(course||'');
  if(!c||!key||at===9999)return false;
  return (c.racecards||c.races||[]).some(function(m){
    const mc=m.course||m.venue||'';
    return _rcValNormCourse(mc)===key&&(m.runners?[m]:(m.races||[])).some(function(r){return _rcIsAbandoned(r)&&Math.abs(timeToMins(_rcRaceTime(r),mc)-at)<=5;});
  });
}
function _rcAbandonedBadge(r){
  return _rcIsAbandoned(r)
    ?'<span style="display:inline-flex;align-items:center;font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 7px;border-radius:4px;background:rgba(220,38,38,.1);border:1px solid rgba(220,38,38,.35);color:var(--red);flex-shrink:0;">Abandoned</span>'
    :'';
}



function rcSwRaceCardPreview(r, course, isNext, isPast){
  const time=r.off||r.off_time||r.time||'—';
  const name=r.race_name||r.name||r.title||'';
  const flag=rcCountryFlag(rcCourseCountry(course));
  const activeRunners=(r.runners||r.horses||[]).filter(function(h){
    return !(h.non_runner||h.isNonRunner||(''+h.number).toUpperCase()==='NR');
  }).length;
  const idx=_rcSwFlatRaces.length;
  _rcSwFlatRaces.push({race:r, course:course});
  const uid='rcr-'+idx;
  if(document.body.classList.contains('ui-new')){
    const betType=_rcRaceMatchesFilter(r,'bets')?getRaceBetType(course,time):'';
    const names=_rcFilterHorseNames('watchlist');
    const tracked=(r.runners||r.horses||[]).filter(function(h){return names.has((h.horse||h.name||'').toLowerCase().trim());}).length;
    const tag=function(txt,cls){return'<span class="nu-race-tag '+cls+'">'+txt+'</span>';};
    const tags=[
      _rcIsAbandoned(r)?tag('Abandoned','tag-off'):'',
      betType?tag(betType==='virt'?'Virtual bet':'Your bet','tag-bet'):'',
      tracked?tag(tracked+' tracked','tag-hi'):''
    ].filter(Boolean).join('');
    return '<button class="nu-race-row nu-race-link" onclick="rcOpenFlatRace('+idx+')">'
      +'<span class="nu-race-time">'+time+'</span>'
      +'<span class="nu-race-main"><span class="nu-race-course">'+_rcEsc(course)+(_rcFactsText(r)?'<span class="nu-race-facts"> '+_rcEsc(_rcFactsText(r))+'</span>':'')+'</span>'
        +'<span class="nu-race-name">'+_rcEsc(name)+'</span></span>'
      +(tags?'<span class="nu-race-tags">'+tags+'</span>':'')
      +'<svg class="nu-race-chev" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>'
    +'</button>';
  }
  return '<div class="rc-meeting"'+(isPast?' style="opacity:.38;"':'')+'>'
    +'<div class="rc-meeting-hdr rc-mtg-blue" onclick="rcSwToggleFlatRace('+idx+')">'
      +'<span class="rc-meeting-flag">'+flag+'</span>'
      +'<div class="rc-meeting-info">'
        // NEXT badge on its own line above time/course — it used to sit
        // inside the time span and push the course name sideways by however
        // wide the badge was, so the course column jumped out of line with
        // every other meeting row whenever a race was "next".
        +(isNext?'<div style="margin-bottom:3px;"><span class="rc-next-badge">NEXT</span></div>':'')
        +'<div style="display:flex;align-items:baseline;gap:10px;">'
          +'<span class="rc-mtg-course" style="letter-spacing:.5px;">'+time+'</span>'
          +'<span class="rc-mtg-course" style="color:rgba(255,255,255,.9);letter-spacing:.2px;">'+course+(function(){const s=_rcCourseStats(course);return s?' '+s:'';})()+'</span>'
        +'</div>'
        // Abandoned badge on its own line, same reasoning as NEXT above —
        // sharing a flex row with the course name let it get squeezed out
        // or clipped on narrow (mobile) widths.
        +(_rcIsAbandoned(r)?'<div style="margin:3px 0;">'+_rcAbandonedBadge(r)+'</div>':'')
        +(name?'<div class="rc-mtg-meta">'+name+'</div>':'')
      +'</div>'
      +'<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">'
        /* Simulate ("play") button — disabled, see js/simulate.js
        +'<button onclick="event.stopPropagation();simOpen('+idx+')" title="Simulate this race" style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.15);color:#fff;cursor:pointer;flex-shrink:0;padding:0;">'
          +'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>'
        +'</button>'
        */
        +'<div style="display:flex;flex-direction:column;align-items:center;gap:2px;">'
          +'<button onclick="event.stopPropagation();rcSlStartFromFlat('+idx+')" title="Shortlist runners" style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.15);color:#fff;cursor:pointer;flex-shrink:0;padding:0;">'
            +'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h11v14H4z"/><path d="M18 8l3 1-3 10"/></svg>'
          +'</button>'
          +'<span style="font-size:9px;color:rgba(255,255,255,.75);white-space:nowrap;">'+activeRunners+' run.</span>'
        +'</div>'
        +'<span id="rcfc-chev-'+idx+'" class="rc-meeting-chevron">›</span>'
      +'</div>'
    +'</div>'
    +'<div id="'+uid+'" style="display:none;"></div>'
    +'</div>';
}

function rcSwFullRaceCard(r, course){
  const time=r.off||r.off_time||r.time||'—';
  const name=r.race_name||r.name||r.title||'Race';
  const runners=(r.runners||r.horses||[]);
  const nrCount=runners.filter(function(h){return !!(h.non_runner||h.isNonRunner||(''+h.number).toUpperCase()==='NR');}).length;
  const runnerCount=runners.length-nrCount;
  const idx=_rcSwFlatRaces.length;
  _rcSwFlatRaces.push({race:r, course:course});
  const uid='rcr-'+idx;
  return '<div class="rc-race-row">'
    +'<div onclick="rcSwToggleFlatRace('+idx+')" class="rc-race-hdr">'
      +'<div class="rc-race-hdr-left">'
        +'<div class="rc-race-time">'+time+'</div>'
        +(_rcIsAbandoned(r)?'<div style="margin:3px 0;">'+_rcAbandonedBadge(r)+'</div>':'')
        +'<div class="rc-race-name">'+name+'</div>'
        +'<div class="rc-race-meta" style="display:flex;align-items:center;gap:5px;">'+_rcClassChip(r.race_name||r.name||r.title,r.race_class||r.class)+' <span class="rc-race-count">'+runnerCount+' runners'+(nrCount?' ('+nrCount+' NR)':'')+'</span></div>'
      +'</div>'
      +'<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">'
        /* Simulate ("play") button — disabled, see js/simulate.js
        +'<button onclick="event.stopPropagation();simOpen('+idx+')" title="Simulate this race" style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;border:1px solid var(--bdr);background:var(--sur2);color:var(--txt);cursor:pointer;flex-shrink:0;padding:0;">'
          +'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>'
        +'</button>'
        */
        +'<button onclick="event.stopPropagation();rcSlStartFromFlat('+idx+')" title="Shortlist runners" style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;border:1px solid var(--bdr);background:var(--sur2);color:var(--txt);cursor:pointer;flex-shrink:0;padding:0;">'
          +'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h11v14H4z"/><path d="M18 8l3 1-3 10"/></svg>'
        +'</button>'
        +'<span id="rcfc-chev-'+idx+'" class="rc-chev">›</span>'
      +'</div>'
    +'</div>'
    +'<div id="'+uid+'" style="display:none;"></div>'
    +'</div>';
}

function rcSwToggleFlatRace(idx){
  const el=document.getElementById('rcr-'+idx);
  const chev=document.getElementById('rcfc-chev-'+idx);
  if(!el)return;
  const open=el.style.display!=='none';
  el.style.display=open?'none':'block';
  if(chev){chev.style.transform=open?'':'rotate(90deg)';chev.style.color=open?'#9ca3af':'#3b82f6';}
  if(!open&&!el.dataset.rendered){
    const entry=_rcSwFlatRaces[idx];
    if(entry){
      // Temporarily put race in rcSwRacesByMeeting so rcSwRenderRunners can find it
      if(!rcSwRacesByMeeting[entry.course])rcSwRacesByMeeting[entry.course]=[];
      const tempIdx=rcSwRacesByMeeting[entry.course].length;
      rcSwRacesByMeeting[entry.course].push(entry.race);
      rcSwRenderRunners(tempIdx, entry.course, el);
    }
    el.dataset.rendered='1';
  }
}


// Country detection helpers
const ENG_COURSES=['aintree','ascot','bath','beverley','brighton','carlisle','cartmel','catterick','chelmsford','cheltenham','chester','doncaster','epsom','exeter','fakenham','fontwell','goodwood','haydock','hereford','hexham','huntingdon','kempton','leicester','lingfield','ludlow','market rasen','newbury','newcastle','newmarket','newton abbot','nottingham','plumpton','pontefract','redcar','ripon','salisbury','sandown','sedgefield','southwell','stratford','taunton','thirsk','uttoxeter','warwick','wetherby','wincanton','windsor','wolverhampton','worcester','yarmouth','york'];
const SCO_COURSES=['ayr','hamilton','kelso','musselburgh','perth'];
const WAL_COURSES=['bangor','bangor-on-dee','chepstow','ffos las'];
const IRE_COURSES=['curragh','leopardstown','naas','navan','gowran park','galway','tipperary','cork','killarney','listowel','down royal','downpatrick','dundalk','fairyhouse','kilbeggan','laytown','limerick','roscommon','sligo','tramore','thurles','punchestown','ballinrobe','bellewstown','clonmel','wexford'];
const GER_COURSES=['cologne','baden-baden','hamburg'];
const USA_COURSES=['santa anita','saratoga'];
const FRA_COURSES=['longchamp','auteuil','chantilly','saint-cloud','saint cloud','deauville'];
const AUS_COURSES=['eagle farm','flemington','randwick','moonee valley','caulfield','morphettville'];
const RSA_COURSES=['greyville','turffontein','kenilworth'];

function rcCourseCountry(course){
  const c=(course||'').toLowerCase().trim();
  // Ascot exists in both England and Australia — always resolve to England
  if(c==='ascot'||c==='ascot (berkshire)')return'eng';
  if(SCO_COURSES.some(k=>k==='perth'?(c===k||c.startsWith(k+' ')||c.endsWith(' '+k)):c.includes(k)))return'sco';
  if(WAL_COURSES.some(k=>c.includes(k)))return'wal';
  if(ENG_COURSES.some(k=>c.includes(k)))return'eng';
  if(IRE_COURSES.some(k=>c.includes(k)))return'ie';
  if(GER_COURSES.some(k=>c.includes(k)))return'ger';
  if(USA_COURSES.some(k=>c.includes(k)))return'usa';
  if(FRA_COURSES.some(k=>c.includes(k)))return'fra';
  if(AUS_COURSES.some(k=>c.includes(k)))return'aus';
  if(RSA_COURSES.some(k=>c.includes(k)))return'rsa';
  if(c.includes('(aw)'))return'eng';
  return'intl';
}

function rcCountryFlag(code){
  if(code==='eng')return'🏴󠁧󠁢󠁥󠁮󠁧󠁿';
  if(code==='sco')return'🏴󠁧󠁢󠁳󠁣󠁴󠁿';
  if(code==='wal')return'🏴󠁧󠁢󠁷󠁬󠁳󠁿';
  if(code==='ie')return'🇮🇪';
  if(code==='ger')return'🇩🇪';
  if(code==='usa')return'🇺🇸';
  if(code==='fra')return'🇫🇷';
  if(code==='aus')return'🇦🇺';
  if(code==='rsa')return'🇿🇦';
  return'🌍';
}

function rcMeetingType(races){
  const types=new Set(races.map(r=>(r.type||r.race_type||r.flat_or_jumps||'').toLowerCase()).filter(Boolean));
  if(types.has('jumps')||types.has('chase')||types.has('hurdle'))return types.has('flat')?'Mixed':'Jumps';
  return 'Flat';
}

function rcTimeSpan(races){
  const times=races.map(r=>r.off||r.off_time||r.time||'').filter(Boolean).sort((a,b)=>cmpTime(a,b));
  if(!times.length)return'';
  return times.length===1?times[0]:times[0]+' – '+times[times.length-1];
}


let rcSwOpenMeeting='';

function rcSwToggleMeeting(course){
  const safeId=course.replace(/\W/g,'_');
  const racesEl=document.getElementById('swmtg-races-'+safeId);
  const chevEl=document.getElementById('swmtg-chev-'+safeId);
  if(!racesEl)return;
  const isOpen=racesEl.style.display!=='none';
  // Close all
  document.querySelectorAll('[id^="swmtg-races-"]').forEach(function(el){el.style.display='none';});
  document.querySelectorAll('[id^="swmtg-chev-"]').forEach(function(el){el.style.transform='';el.style.color='var(--mut)';});
  if(isOpen){rcSwOpenMeeting='';return;}
  // Open this
  rcSwOpenMeeting=course;
  racesEl.style.display='block';
  chevEl.style.transform='rotate(180deg)';chevEl.style.color='#93c5fd';
  if(!racesEl.dataset.rendered){
    rcSwRenderMeetingRaces(course, racesEl);
    racesEl.dataset.rendered='1';
  }
  const row=document.getElementById('swmtg-'+safeId);
  if(row)setTimeout(function(){row.scrollIntoView({behavior:'smooth',block:'start'});},60);
}

function rcSwRenderMeetingRaces(course, el){
  const safeId=course.replace(/\W/g,'_');
  const races=rcSwCurrentRaces.filter(r=>(r.course||r.venue||'Unknown')===course)
    .sort(function(a,b){return cmpTime(a.off||a.off_time||a.time||'',b.off||b.off_time||b.time||'');});
  rcSwSortedRaces=races;
  rcSwRacesByMeeting[course]=races;
  el.innerHTML=races.map(function(r,i){
    const time=r.off||r.off_time||r.time||'\u2014';
    const name=r.race_name||r.name||r.title||('Race '+(i+1));
    const dist=formatDist(r.distance_f||r.distance_round||r.distance||r.dist||'');
    const runners=(r.runners||r.horses||[]).length;
    const rname=name.toLowerCase();
    const isG1=rname.includes('group 1')||/\bg1\b/i.test(name);const isG2=rname.includes('group 2')||/\bg2\b/i.test(name);
    const isG3=rname.includes('group 3')||/\bg3\b/i.test(name);const isListed=rname.includes('listed');
    const nameCol=isG1||isG2?'#f59e0b':isG3?'#a78bfa':isListed?'#a78bfa':'var(--txt)';
    const classChip=_rcClassChip(name,r.race_class||r.class);
    const _rbt=getRaceBetType(course,time);
    const _betDot=_rbt==='real'
      ?'<span title="Real bet placed" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#3b82f6;flex-shrink:0;margin-left:6px;box-shadow:0 0 0 2px rgba(59,130,246,.25);"></span>'
      :_rbt==='virt'
      ?'<span title="Virtual bet placed" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#ea580c;flex-shrink:0;margin-left:6px;box-shadow:0 0 0 2px rgba(234,88,12,.25);"></span>'
      :'';
    return'<div id="sw-row-'+safeId+'-'+i+'" class="rc-race-row">'
      +'<div onclick="rcSwToggle('+i+',\''+course.replace(/\'/g,"\\'")+'\',\''+safeId+'\',true)" class="rc-race-hdr">'
        +'<div class="rc-race-hdr-left">'
          +'<div style="display:flex;align-items:center;">'
            +'<div class="rc-race-time">'+time+'</div>'
            +_betDot
          +'</div>'
          +(_rcIsAbandoned(r)?'<div style="margin:3px 0;">'+_rcAbandonedBadge(r)+'</div>':'')
          +'<div class="rc-race-meta-row">'+(dist?'<span class="rc-dist-chip">'+dist+'</span>':'')+(r.going?'<span class="rc-dist-chip" style="color:var(--mut);">'+r.going+'</span>':'')+classChip+' '+runners+' runners</div>'
          +'<div class="rc-race-name" style="color:'+nameCol+';">'+name+'</div>'
        +'</div>'
        +'<div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">'
          +'<button onclick="event.stopPropagation();rcSlStartFromExpanded(\''+course.replace(/'/g,"\\'")+'\','+i+')" title="Shortlist runners" style="display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;border:1px solid var(--bdr);background:var(--sur2);color:var(--txt);cursor:pointer;flex-shrink:0;padding:0;">'
            +'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h11v14H4z"/><path d="M18 8l3 1-3 10"/></svg>'
          +'</button>'
          +'<span id="sw-chev-'+safeId+'-'+i+'" class="rc-chev">›</span>'
        +'</div>'
      +'</div>'
      +'<div class="rc-runners-inline" id="sw-runners-'+safeId+'-'+i+'" data-course="'+course+'" data-idx="'+i+'" style="display:none;"></div>'
    +'</div>';
  }).join('');
}

function rcSwSelectCourse(course){ rcSwToggleMeeting(course); }
function rcSwLoadRaces(course){ if(course)rcSwToggleMeeting(course); }
function rcSwToggle(idx, course, safeId, inMeeting){
  // Support old call signature (no safeId arg) gracefully
  if(typeof safeId === 'boolean'){inMeeting=safeId;safeId=course.replace(/\W/g,'_');}
  if(!safeId)safeId=course.replace(/\W/g,'_');
  const rEl=document.getElementById('sw-runners-'+safeId+'-'+idx);
  const cEl=document.getElementById('sw-chev-'+safeId+'-'+idx);
  if(!rEl)return;
  const open=rEl.style.display!=='none';
  // Only collapse runners within this meeting (not other meetings)
  document.querySelectorAll('[id^="sw-runners-'+safeId+'-"]').forEach(function(el){el.style.display='none';});
  document.querySelectorAll('[id^="sw-chev-'+safeId+'-"]').forEach(function(el){el.style.transform='';el.style.color='var(--mut)';});
  if(open)return;
  rEl.style.display='block';
  if(cEl){cEl.style.transform='rotate(90deg)';cEl.style.color='#3b82f6';}
  if(!rEl.dataset.rendered){rcSwRenderRunners(idx,course,rEl);rEl.dataset.rendered='1';}
  const row=document.getElementById('sw-row-'+safeId+'-'+idx);
  if(row)setTimeout(function(){row.scrollIntoView({behavior:'smooth',block:'start'});},50);
}

// Returns 'real', 'virt', or '' for whether any bet exists on a given race
function getRaceBetType(course, time){
  const today=td();
  const c=(course||'').trim().toLowerCase();
  const hasBet=function(bets){
    return (bets||[]).some(function(b){
      return b.date===today
        &&(!c||(b.track||'').trim().toLowerCase()===c||!b.track)
        &&(!time||!b.time||timeToMins(b.time,course)===timeToMins(time,course));
    });
  };
  if(hasBet(D.bets))return 'real';
  const vb=getVBank();
  if(hasBet((vb&&vb.bets)||[]))return 'virt';
  return '';
}

function getBetHighlight(horseName, course, time){
  const hn=(horseName||'').trim().toLowerCase();
  if(!hn)return '';
  const today=td();
  // Check real bets (blue)
  const realBet=D.bets.find(function(b){
    return b.date===today&&(b.horse||'').trim().toLowerCase()===hn&&(!course||(b.track||'').trim().toLowerCase()===(course||'').trim().toLowerCase()||!b.track)&&(!time||!b.time||timeToMins(b.time,course)===timeToMins(time,course));
  });
  if(realBet)return 'background:rgba(96,165,250,.13);border-left:3px solid #60a5fa;';
  // Check virtual bets (orange)
  const vb=getVBank();
  const virtBet=(vb.bets||[]).find(function(b){
    return b.date===today&&(b.horse||'').trim().toLowerCase()===hn&&(!course||(b.track||'').trim().toLowerCase()===(course||'').trim().toLowerCase()||!b.track)&&(!time||!b.time||timeToMins(b.time,course)===timeToMins(time,course));
  });
  if(virtBet)return 'background:rgba(251,146,60,.13);border-left:3px solid #fb923c;';
  return '';
}

function refreshRacecardHighlights(){
  if(document.getElementById('rc-meet')){rcSwRenderUI();return;} // new Races page: redraw with the bet shown
  document.querySelectorAll('[id^="sw-runners-"].rc-runners-inline').forEach(function(el){
    if(el.style.display!=='none'&&el.dataset.rendered){
      var course=el.dataset.course;
      var idx=parseInt(el.dataset.idx);
      if(course!=null&&!isNaN(idx)){
        delete el.dataset.rendered;
        rcSwRenderRunners(idx,course,el);
        el.dataset.rendered='1';
      }
    }
  });
}

// Global runner data store — avoids string-escaping issues in inline onclick attrs
if(!window._rcRunnerData)window._rcRunnerData=[];
function rcRunnerBet(i,btn){var d=window._rcRunnerData[i];if(!d)return;rcSwBet({stopPropagation:function(){}},d.name,d.course,d.time,d.jockey,d.trainer,d.raceName,_nuCardPrice(btn));}
// The price an opened runner is showing, for the bet slip: what's typed in its
// box, else the one on its row. fc says it's only a forecast.
function _nuCardPrice(btn){
  const card=btn&&btn.closest&&btn.closest('.nu-runner-card');
  if(!card)return null;
  const ok=function(v){
    v=String(v||'').trim().replace(/\s*(JF|CF|F)$/i,'');
    return /^(\d+(\.\d+)?(\/\d+)?|evens|evs)$/i.test(v)&&fo(v)>1?v:'';
  };
  const typed=ok((card.querySelector('.nu-runner-live-input')||{}).value);
  if(typed)return{odds:typed,fc:false};
  const own=card.querySelector('[data-price]'),shown=ok(own&&own.textContent);
  return shown?{odds:shown,fc:!!card.querySelector('.nu-rr-price.fc')}:null;
}
function rcRunnerWatch(i){var d=window._rcRunnerData[i];if(!d)return;rcAddToWatchlist(d.name,d.course,d.jockey,d.trainer,d.raceName,d.ofr,d.going,d.time,d.date,d.distF,d.position,d.raceClass,d.silkUrl,d.age);}

function _rcIsRunnerNR(r){
  return !!(r.non_runner||r.isNonRunner||(''+r.number).toUpperCase()==='NR'||r.status==='non_runner'||(''+r.status).toLowerCase()==='nr'||(''+r.jockey).toUpperCase()==='NON-RUNNER');
}

function _nuRcRunnerToggle(cardId){
  const card=document.getElementById(cardId);
  if(!card)return;
  const panel=document.getElementById(cardId+'-panel');
  const btn=card.querySelector('.nu-runner-row');
  const open=card.classList.toggle('nu-runner-open');
  if(panel)panel.style.display=open?'block':'none';
  if(btn)btn.setAttribute('aria-expanded',open?'true':'false');
}

// Bumped on every rcSwRenderRunners call and included in each runner's element
// IDs. Course + row number alone isn't unique — several races at the same
// course can be on the page at once (Time view), and a tap would then open the
// matching row in whichever race was rendered first.
let _rcRunnerRenderSeq=0;

function rcSwRenderRunners(idx, course, el){
  const race=(rcSwRacesByMeeting[course]||rcSwSortedRaces||[])[idx];if(!race){el.innerHTML='';return;}
  if(_rcIsAbandoned(race)){
    if(document.body.classList.contains('ui-new')){el.innerHTML='<div class="nu-empty-txt">This race won\u2019t be run. Bets on it are refunded, and league picks don\u2019t count.</div>';return;}
    el.innerHTML='<div style="padding:16px;text-align:center;background:rgba(220,38,38,.06);border:1px solid rgba(220,38,38,.2);border-radius:10px;margin:8px;">'
      +'<div style="font-family:var(--font);font-size:13px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--red);margin-bottom:4px;">Meeting Abandoned</div>'
      +'<div style="font-size:12px;color:var(--mut);">This race was called off — no bets can be placed on it.</div>'
    +'</div>';
    return;
  }
  const runners=race.runners||race.horses||[];
  const time=race.off||race.off_time||race.time||'—';
  const dist=formatDist(race.distance_f||race.distance_round||race.distance||race.dist||race.distance_furlongs||race.distance_yards||'');
  const prize=race.prize||race.total_prize_money||'';
  const going=race.going||'';
  const raceClassRaw=String(race.race_class||race.class||'').trim().replace(/^class\s*/i,'');
  const raceClassVal=raceClassRaw?'Class '+raceClassRaw:'';
  const infoItems=[
    going        ? {lbl:'Going',    val:going}        : null,
    dist         ? {lbl:'Distance', val:dist}         : null,
    raceClassVal ? {lbl:'Class',    val:raceClassVal} : null,
    prize        ? {lbl:'Prize',    val:prize}        : null,
  ].filter(Boolean);
  const isNewUI=document.body.classList.contains('ui-new');
  // The new design has these on one line in the race's heading (_rcCardFacts)
  let html=infoItems.length&&!isNewUI
    ? '<div class="rc-info-bar">'
        +infoItems.map(function(item){
          return '<div class="rc-info-item">'
            +'<div class="rc-info-lbl">'+item.lbl+'</div>'
            +'<div class="rc-info-val">'+item.val+'</div>'
            +'</div>';
        }).join('')
      +'</div>'
    : '';
  if(!runners.length){el.innerHTML=html+'<div class="rc-no-runners">No runners listed yet.</div>';return;}
  // ui-new lists active runners first, non-runners last (redesign/screenshots/
  // racecard.png) — a stable sort on the same non-runner predicate used
  // below, so relative order within each group is unchanged.
  const mapSource=isNewUI
    ? runners.slice().sort(function(a,b){return (_rcIsRunnerNR(a)?1:0)-(_rcIsRunnerNR(b)?1:0);})
    : runners;
  const _idBase=course.replace(/\W/g,'_')+'-'+(++_rcRunnerRenderSeq);
  html+=mapSource.map(function(r,i){
    const name=stripCountrySuffix(r.horse||r.name||'—');
    const no=r.number||r.saddle_cloth||(i+1);
    // Store runner data by index so onclick can pass a single safe integer
    const _rdi=window._rcRunnerData.length;
    window._rcRunnerData.push({
      name:name, course:course, time:race.off||race.off_time||race.time||'',
      jockey:fmtJockey(r.jockey||r.jockeyName), trainer:r.trainer||r.trainerName||'',
      raceName:race.race_name||race.name||'',
      ofr:r.ofr||r.rpr||r.official_rating||r.officialRating||r.or||'',
      going:race.going||race.going_description||'',
      date:race.date||td(),
      distF:formatDist(race.distance_f||race.distance_round||race.distance||race.dist||''),
      position:'', raceClass:String(race.race_class||race.class||'').trim().replace(/^class\s*/i,''),
      silkUrl:r.silk_url||r.silk||'', age:String(r.age||'')
    });
    const draw=(r.draw&&r.draw!==0&&r.draw!=='0')?'('+r.draw+')':'';
    const jock=fmtJockey(r.jockey||r.jockeyName);
    const trainer=r.trainer||r.trainerName||'—';
    const age=r.age?r.age+'yo':'';
    const form=r.form||'';
    const rpr=r.ofr||r.rpr||r.official_rating||r.officialRating||r.or||'';
    const _wtRaw=r.weight||r.lbs||r.stone_lbs||r.weight_lbs||'';
    const wt=(function(){
      if(!_wtRaw)return'';
      // Already formatted (e.g. "9-0", "9st 0lb", "9.0")
      if(/[a-zA-Z\-]/.test(String(_wtRaw)))return String(_wtRaw);
      const n=parseInt(_wtRaw,10);
      if(isNaN(n))return String(_wtRaw);
      return Math.floor(n/14)+'st '+( n%14)+'lb';
    })();
    const isNR=!!(r.non_runner||r.isNonRunner||(''+r.number).toUpperCase()==='NR'||r.status==='non_runner'||(''+r.status).toLowerCase()==='nr'||(''+r.jockey).toUpperCase()==='NON-RUNNER');

    if(isNewUI){
      if(isNR){
        return '<div class="nu-nr-row"><span class="nu-nr-no">'+no+'</span><span class="nu-nr-name">'+name+'</span><span class="nu-nr-lbl">Non-runner</span></div>';
      }
      const hn=name.toLowerCase().trim();
      const wl=getWL();
      const prof=wl.find(function(w){return(w.horse||'').toLowerCase().trim()===hn;});
      const qr=(prof&&prof.myRating)?{mr:prof.myRating}:(D.ratings&&D.ratings[hn]);
      const today2=td();
      const realB=(D.bets||[]).find(function(b){return b.date===today2&&(b.horse||'').toLowerCase().trim()===hn;});
      const virtB=((getVBank().bets)||[]).find(function(b){return b.date===today2&&(b.horse||'').toLowerCase().trim()===hn;});
      const anyB=realB||virtB;
      const isVirtB=!realB&&!!virtB;
      const betChipHtml=(function(){
        if(!anyB)return'';
        const stk=parseFloat(anyB.stake)||0;
        const bt=anyB.betType||'win';
        const od=anyB.oddsDisplay||(anyB.odds?decToFrac(anyB.odds):'');
        const btLbl={win:'Win',ew:'E/W',place:'Place'}[bt]||bt;
        const pend=!anyB.result||anyB.result==='pending';
        const pnl=pend?null:(parseFloat(anyB.returns||0)-stk);
        const suffix=pend?'':(pnl>=0?' +£'+pnl.toFixed(2):' -£'+Math.abs(pnl).toFixed(2));
        return'<span class="nu-rr-bet">'+(isVirtB?'Virtual bet: ':'Your bet: ')+'£'+stk.toFixed(2)+' '+btLbl+(od?' @ '+od:'')+suffix+'</span>';
      }());
      const hg=rcHeadgearLabel(r.headgear||r.head_gear||'');
      const valRun=_rcFindValueRunner(course,race.off_dt,name);
      const valueText=valRun?'Value +'+Math.round(valRun.ev*100)+'% at '+(valRun.price||''):'';
      const silk=_rcResolveSilk(r);
      const plateBg=silk?silk.silk_1:'var(--nu-bg)';
      const plateFg=silk?_rcReadableTextOn(silk.silk_1):'#fff';
      const cardId='nu-rc-'+_idBase+'-'+i;
      const panelId=cardId+'-panel';
      const cmt=rcSay(r,runners);
      return '<div class="nu-runner-card" id="'+cardId+'" data-horse="'+name.replace(/"/g,'&quot;').toLowerCase()+'">'
        +'<button class="nu-runner-row" onclick="_nuRcRunnerToggle(\''+cardId+'\')" aria-expanded="false">'
          +_nuRowInner({no:no,silk:_rcSilkSrc(r),plate:'background:'+plateBg+';color:'+plateFg+';',name:name,hg:hg,jockey:jock==='—'?'':jock,trainer:trainer==='—'?'':trainer,
            draw:r.draw&&String(r.draw)!=='0'?r.draw:'',form:form&&form!=='-'?form:'',price:r.sp||r.price||r.odds||'—',mine:qr?qr.mr:'—',off:rpr==='-'?'':rpr,
            extra:betChipHtml+(valueText?'<span class="nu-runner-value">'+valueText+'</span>':'')})
        +'</button>'
        +'<div class="nu-runner-panel-wrap" id="'+panelId+'" style="display:none;">'
          +'<div class="nu-runner-panel">'
            +(cmt?'<div class="nu-runner-detail">'+_rcEsc(cmt)+'</div>':'')
            +_nuFactsHtml(r,runners,_wtRaw,'<button class="nu-fact nu-fact-btn" aria-label="Change my rating" onclick="rcQuickRate(event,\''+name.replace(/'/g,"\\'")+'\',\''+rpr+'\',\''+trainer.replace(/'/g,"\\'")+'\',\''+String(r.age||'')+'\')"><span class="nu-fact-num" data-mine>'+(qr?qr.mr:'—')+'</span><span class="nu-fact-lbl">My rating</span></button>')
            +'<div class="nu-tcard-hero-actions">'
              +'<button class="nu-btn nu-btn-dark" onclick="event.stopPropagation();rcRunnerBet('+_rdi+',this)">Log a bet</button>'
              +(typeof _lgMyLeagues!=='undefined'&&_lgMyLeagues.length?'<button class="nu-btn nu-btn-outline" onclick="event.stopPropagation();lgPickFromRacecard(\''+name.replace(/'/g,"\\'")+'\',\''+course+'\',\''+time+'\',\''+(r.sp||r.price||r.odds||'')+'\')">League pick</button>':'')
              +(prof
                ?'<button class="nu-btn nu-btn-outline" onclick="event.stopPropagation();window._wlProfileSource=\'racecards\';openWLProfile(\''+prof.id+'\')">Full profile</button>'
                :'<button class="nu-btn nu-btn-outline" onclick="event.stopPropagation();rcRunnerWatch('+_rdi+')">Track</button>')
            +'</div>'
            +(prof?'<div class="nu-ticket-divider"></div><div data-pp="'+panelId+'-pp">'+rcProfilePanelHtml(prof,panelId+'-pp')+'</div>':'')
          +'</div>'
        +'</div>'
      +'</div>';
    }

    const _bh=isNR?'':getBetHighlight(name,course,time);
    const _wl2=getWL();const _nl2=(name||'').toLowerCase().trim();
    const _pr2=_wl2.find(function(w){return(w.horse||'').toLowerCase().trim()===_nl2;});
    const _PM2={'eye-catcher':{emoji:'👁',col:'#a78bfa'},'future-target':{emoji:'📰',col:'#34d399'},'trainer-intel':{emoji:'🗣',col:'#38bdf8'},'form-study':{emoji:'📊',col:'#f59e0b'},'tip-source':{emoji:'💡',col:'#fb7185'}};
    const _pm2=_pr2?_PM2[_pr2.reason||'eye-catcher']:null;
    const _qr2=(_pr2&&_pr2.myRating)?{mr:_pr2.myRating}:(D.ratings&&D.ratings[_nl2]);
    const pid='sw-profile-'+_idBase+'-'+i;
    const _profileStrip=(!isNR&&!_bh&&_pm2)?'border-left:3px solid '+_pm2.col+';padding-left:11px;':'';
    const _dpId='rc-dp-'+_idBase+'-'+i;
    return'<div class="rc-runner'+(isNR?' rc-runner-nr':_bh?(_bh.includes('96,165')?' rc-runner-bet-real':' rc-runner-bet-virt'):'')+'" data-horse="'+name.replace(/"/g,'&quot;').toLowerCase()+'" style="'+_profileStrip+'cursor:pointer;" onclick="rcToggleDetail(\''+_dpId+'\',this)">'
      +(isNR
        ?'<div class="rc-cloth"><span class="rc-nr-chip">NR</span></div>'
        :'<div class="rc-cloth"><span>'+no+'</span></div>'
         +((r.silk_url||r.silk)?'<img src="'+(r.silk_url||r.silk)+'" alt="" width="44" height="44" style="object-fit:contain;flex-shrink:0;" onerror="this.style.display=\'none\'">':''))
      +'<div class="rc-runner-body">'
        +(function(){
          const _wl=getWL();const _nl=(name||'').toLowerCase().trim();
          const _pr=_wl.find(function(w){return(w.horse||'').toLowerCase().trim()===_nl;});
          const _PM={'eye-catcher':{emoji:'👁',col:'#a78bfa'},'future-target':{emoji:'📰',col:'#34d399'},'trainer-intel':{emoji:'🗣',col:'#38bdf8'},'form-study':{emoji:'📊',col:'#f59e0b'},'tip-source':{emoji:'💡',col:'#fb7185'}};
          const _pm=_pr?_PM[_pr.reason||'eye-catcher']:null;
          const _badge='';
          const _nc=isNR?'var(--mut)':_pr?_pm.col:'var(--txt)';
          // Bet chip for this runner
          const _today=td();
          const _hn2=(name||'').toLowerCase().trim();
          const _realB=(D.bets||[]).find(function(b){return b.date===_today&&(b.horse||'').toLowerCase().trim()===_hn2;});
          const _virtB=((getVBank().bets)||[]).find(function(b){return b.date===_today&&(b.horse||'').toLowerCase().trim()===_hn2;});
          const _anyB=_realB||_virtB;
          const _isVirtB=!_realB&&!!_virtB;
          const _betChip=(function(){
            if(!_anyB)return'';
            const _stk=parseFloat(_anyB.stake)||0;
            const _bt=_anyB.betType||'win';
            const _od=_anyB.oddsDisplay||(_anyB.odds?decToFrac(_anyB.odds):'');
            const _btLbl={win:'Win',ew:'E/W',place:'Place'}[_bt]||_bt;
            const _col=_isVirtB?'#fb923c':'#60a5fa';
            const _bg=_isVirtB?'rgba(251,146,60,.15)':'rgba(96,165,250,.15)';
            const _bdr=_isVirtB?'rgba(251,146,60,.35)':'rgba(96,165,250,.35)';
            const _pend=!_anyB.result||_anyB.result==='pending';
            const _pnl=_pend?null:(parseFloat(_anyB.returns||0)-_stk);
            const _suffix=_pend?'':(_pnl>=0?' +£'+_pnl.toFixed(2):' -£'+Math.abs(_pnl).toFixed(2));
            return'<span style="display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:700;background:'+_bg+';border:1px solid '+_bdr+';color:'+_col+';border-radius:5px;padding:2px 6px;margin-left:5px;letter-spacing:.01em;">'
              +(_isVirtB?'V ':'')+'£'+_stk.toFixed(2)+' '+_btLbl+(_od?' @ '+_od:'')
              +(_suffix?'<span style="opacity:.8;">'+_suffix+'</span>':'')
              +'</span>';
          }());
          const _hg=rcHeadgearLabel(r.headgear||r.head_gear||'');
          const _valRun=isNR?null:_rcFindValueRunner(course,race.off_dt,name);
          const _valBadge=_valRun?'<span style="display:inline-flex;align-items:center;gap:2px;font-size:10px;font-weight:800;background:rgba(124,58,237,.14);border:1px solid rgba(124,58,237,.4);color:#a78bfa;border-radius:5px;padding:2px 6px;margin-left:5px;letter-spacing:.02em;" title="Race Day Bet Shortlister value pick">VALUE +'+Math.round(_valRun.ev*100)+'% @ '+_valRun.price+'</span>':'';
          return'<div class="rc-runner-name-row">'
            +'<span class="rc-runner-name'+(isNR?' rc-runner-name-nr':'')+'">'+name+'</span>'
            +(_hg?'<span style="font-size:10px;font-weight:700;color:#f59e0b;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.3);border-radius:4px;padding:1px 5px;margin-left:3px;letter-spacing:.03em;">'+_hg+'</span>':'')
            +(rpr?'<span class="rc-or">'+rpr+'</span>':'')
            +(!isNR?'<span onclick="rcQuickRate(event,\''+name.replace(/'/g,"\\'")+'\',\''+rpr+'\',\''+trainer.replace(/'/g,"\\'")+'\',\''+String(r.age||'')+'\')" class="rc-mr-chip'+((_qr2)?' rc-mr-chip-set':'')+'" title="Log My Rating">MR '+(_qr2?_qr2.mr:'—')+'</span>':'')
            +(_badge?'<span class="rc-wl-pill">'+_pm.svg+'</span>':'')
            +_betChip
            +_valBadge
            +(draw?'<span class="rc-runner-age">'+draw+'</span>':'')
          +'</div>'
          +(form
            ?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Form</span><span class="rc-runner-form" style="margin-bottom:0;">'+form+'</span></div>'
            :'');
        }())
        +(jock?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Jockey</span><span class="rc-runner-jt">'+jock+(r.jockey_rtf?'<span style="margin-left:5px;font-size:10px;color:var(--mut);">'+r.jockey_rtf+'</span>':'')+'</span></div>':'')
        +(trainer?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Trainer</span><span class="rc-runner-jt">'+trainer+(r.trainer_rtf?'<span style="margin-left:5px;font-size:10px;color:var(--mut);">'+r.trainer_rtf+'</span>':'')+'</span></div>':'')
      +'</div>'
      +'<div class="rc-runner-actions">'
        +'<div class="rc-runner-actions-icons">'
          +(isNR?''
            :'<button onclick="event.stopPropagation();rcRunnerBet('+_rdi+')" class="rc-act-btn rc-bet-btn" title="Log a bet"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg></button>')
          +(!isNR&&typeof _lgMyLeagues!=='undefined'&&_lgMyLeagues.length?'<button onclick="event.stopPropagation();lgPickFromRacecard(\''+name.replace(/'/g,"\\'")+'\',\''+course+'\',\''+time+'\',\''+(r.sp||r.price||r.odds||'')+'\')" title="Pick for League" class="rc-act-btn" style="border-color:rgba(16,185,129,.3);background:rgba(16,185,129,.08);color:#10b981;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></svg></button>':'')
          +(_pr2&&!isNR?'<button onclick="rcToggleProfile(\''+pid+'\',this)" class="rc-profile-tog" style="border-color:'+_pm2.col+';color:'+_pm2.col+';">\u25bc</button>':'')
        +'</div>'
      +'</div>'
    +'</div>'
    +(function(){
      const _cmt=(r.comment||r.spotlight||'').trim();
      const _hasExtra=!!(age||wt||(r.dslr!=null&&r.dslr!==''))||r.owner||_cmt;
      const _dp=(_hasExtra&&!isNR)
        ?'<div id="'+_dpId+'" style="display:none;padding:8px 14px 10px;border-top:1px solid var(--bdr);background:rgba(0,0,0,.15);">'
          +(age?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Age</span><span class="rc-runner-jt">'+age+'</span></div>':'')
          +(wt?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Weight</span><span class="rc-runner-jt">'+wt+'</span></div>':'')
          +(r.dslr!=null&&r.dslr!==''?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Last run</span><span class="rc-runner-jt">'+r.dslr+' days ago</span></div>':'')
          +(r.owner?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Owner</span><span class="rc-runner-jt" style="color:var(--mut);">'+r.owner+'</span></div>':'')
          +(_cmt?'<div style="margin-top:6px;padding:7px 10px;border-radius:7px;background:rgba(245,158,11,.06);border:1px solid rgba(245,158,11,.2);">'
            +'<div style="font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#f59e0b;margin-bottom:4px;">Comment</div>'
            +'<div style="font-size:12px;line-height:1.6;color:var(--txt);">'+_rcEsc(_cmt)+'</div>'
          +'</div>':'')
        +'</div>'
        :'';
      return _dp+(_pr2?'<div id="'+pid+'" class="rc-profile-panel" style="display:none;">'+rcProfilePanelHtml(_pr2,pid)+'</div>':'');
    }())
    +'</div>';
  }).join('');
  // Headgear key — only if any runner has headgear
  const _hgKey=_rcHeadgearKey(runners);
  if(isNewUI){
    html+=_NU_FC_NOTE;
    if(_hgKey)html+='<div class="nu-hg-key" style="font-size:14px;line-height:1.5;color:var(--nu-quiet);padding:14px 2px 4px;">'+_hgKey+'.</div>';
  } else if(_hgKey){
    html+='<div style="padding:8px 14px 4px;font-size:10px;color:var(--mut);line-height:1.8;border-top:1px solid var(--bdr);">'
      +'<span style="font-weight:700;letter-spacing:.05em;text-transform:uppercase;margin-right:6px;">Headgear:</span>'
      +_hgKey
    +'</div>';
  }
  el.innerHTML=html;
  if(canSeeModel())rcSwEnhanceWithAnalysis(course,race,el);
  else if(isNewUI)_rcRowPrices(course,race,el);
}

// ─── Blend in the Shortlister's full race analysis (Dan-only) ─────────────────
// Lazy per-race fetch, triggered when a race is expanded (rcSwRenderRunners
// already only runs for the race currently open). Adds a model-vs-market
// chart above the runner list and a model%/market%/EV/live-price strip under
// each matched runner — on top of the lighter "VALUE" badge already shown
// from the day-level value-runner fetch (rcSwLoadValueRunners).
async function rcSwEnhanceWithAnalysis(course,race,el){
  try{
    const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
    // Tell the DB which runners the live racecard currently shows as NR —
    // same detection the runner row itself uses — so a withdrawal announced
    // after the model built today's card gets flagged and excluded from the
    // market re-blend, instead of still being counted when another
    // runner's live price gets saved. See shortlister-race-analysis/index.ts.
    const nrHorses=(race.runners||race.horses||[]).filter(function(r){
      return !!(r.non_runner||r.isNonRunner||(''+r.number).toUpperCase()==='NR'||r.status==='non_runner'||(''+r.status).toLowerCase()==='nr'||(''+r.jockey).toUpperCase()==='NON-RUNNER');
    }).map(function(r){return r.horse||r.name||'';}).filter(Boolean);
    const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-race-analysis',{method:'POST',headers:hdrs,body:JSON.stringify({course:course,off_at:race.off_dt||null,nr_horses:nrHorses})});
    const data=await resp.json().catch(function(){return{matched:false};});
    if(!data||!data.matched||!data.runners||!data.runners.length)return;
    // Model%/Market%/EV shown on the strip come from the re-blended chances,
    // not the stale morning-forecast figures on the match record — those are
    // kept only for the chart (which still plots the model's original build-
    // time view) and for the live-price input's forecast fallback/placeholder.
    const chances=await rcSwFetchChances(data.race_id);
    rcSwMergeChances(data.runners,chances);
    rcSwInjectAnalysis(el,data,course+(race.off_time||race.time?' · '+(race.off_time||race.time):''));
    _rcApplySilkPlates(el,data.runners);
    _nuFillDaysOff(el,data.runners);
    _nuFillSpot(el,data.runners);
    _rcSaveMissingSilks(course,race,data.runners); // fire-and-forget — fills the DB cache, never blocks rendering
  }catch(e){/* enhancement only — never blocks the plain racecard */}
}

// Saves a colour back to shortlister.runners for any matched runner whose
// real colour has changed or is missing — so the next time this race is
// viewed (this device or another), the colour comes straight back from
// shortlister_race_analysis instead of being recomputed, and the shortlister
// artifact's own data benefits too. Only ever writes real colours (resolved
// from a live silk_url, which requires a paid Racing API plan) — never a
// guess, so there's nothing to "take over automatically" here beyond real
// data actually arriving once that plan is in place.
async function _rcSaveMissingSilks(course,race,dbRunners){
  if(!MODEL_OWNER_IDS.includes(SUPA_USER_ID))return; // only owners write colours back
  try{
    const liveRunners=race.runners||race.horses||[];
    const byCloth={};
    liveRunners.forEach(function(r){
      const n=parseInt(r.number||r.cloth,10);
      if(!isNaN(n))byCloth[n]=r;
    });
    const realBatch=[];
    dbRunners.forEach(function(dr){
      const resolved=_rcResolveSilk(byCloth[dr.cloth]);
      if(resolved&&(dr.silk_1!==resolved.silk_1||dr.silk_2!==resolved.silk_2||dr.silk_3!==resolved.silk_3))
        realBatch.push({cloth:dr.cloth,silk_1:resolved.silk_1,silk_2:resolved.silk_2,silk_3:resolved.silk_3});
    });
    if(!realBatch.length)return;
    const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
    fetch(SUPA_URL+'/functions/v1/shortlister-save-silks',{method:'POST',headers:hdrs,body:JSON.stringify({course:course,off_at:race.off_dt||null,source:'real',runners:realBatch})}).catch(function(){});
  }catch(e){/* best-effort cache fill — never blocks rendering */}
}

async function rcSwFetchChances(raceId){
  try{
    const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
    const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-race-chances',{method:'POST',headers:hdrs,body:JSON.stringify({race_id:raceId})});
    const data=await resp.json().catch(function(){return[];});
    return Array.isArray(data)?data:[];
  }catch(e){return[];}
}

function rcSwMergeChances(runners,chances){
  const byCloth={};
  (chances||[]).forEach(function(c){byCloth[c.cloth]=c;});
  runners.forEach(function(r){
    const c=byCloth[r.cloth];
    if(!c)return;
    r.live_model_chance=c.chance;
    r.live_market_chance=c.market_chance;
    r.live_ev=c.ev;
    if(c.value!=null)r.value_flag=c.value;
    r.model_only=c.model_only;
    r.fair_price_dec=c.fair_price_dec;
    r.is_live_price=c.is_live_price;
  });
}

// Refetches every runner's re-blended chance for one race (the market is
// renormalised across the whole field, so one price change moves everyone's
// numbers) and patches every matching strip currently in the document —
// called after a live-price save, and whenever the app regains focus.
async function rcSwRefreshRaceChances(raceId){
  const strips=document.querySelectorAll('.rc-sl-strip[data-race-id="'+CSS.escape(raceId)+'"]');
  if(!strips.length)return;
  const chances=await rcSwFetchChances(raceId);
  if(!chances.length)return;
  const _tRace=((_rcTomorrowData&&_rcTomorrowData.races)||[]).find(function(r){return r.race_id===raceId;});
  if(_tRace)_rcMergeTomorrowChances(_tRace,chances);
  // The race list keeps its own copy of today's value runners, so it needs the new price too
  if(chances.some(function(c){return c.value!=null;})){window._rcValueRunnersLoaded=false;rcSwLoadValueRunners();}
  const byCloth={};
  chances.forEach(function(c){byCloth[c.cloth]=c;});
  strips.forEach(function(strip){
    const c=byCloth[parseInt(strip.dataset.cloth,10)];
    if(c)rcSwApplyChanceToStrip(strip,c);
  });
  // Keeps the expand-overlay chart's data source (see
  // _rcResolveLiveChanceRunners) current too, same re-blend the strips above
  // just got, so opening it later reflects this price move.
  const cached=window._rcChanceRunnersCache[raceId];
  if(cached){rcSwMergeChances(cached,chances);_rcRedrawDots(raceId);}
  // A price move can reorder who's best value, so re-sort if that's the
  // active view — same container every strip in this race shares.
  const listEl=strips[0].closest('.rc-runners-inline');
  if(listEl)_rcApplyRunnerSort(listEl);
}

function rcSwRefreshAllVisibleRaceChances(){
  const ids=new Set();
  document.querySelectorAll('.rc-sl-strip[data-race-id]').forEach(function(s){ids.add(s.dataset.raceId);});
  ids.forEach(rcSwRefreshRaceChances);
}
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='visible')rcSwRefreshAllVisibleRaceChances();
});

function rcSwApplyChanceToStrip(strip,c){
  if(strip.classList.contains('nu-price-strip')){_nuApplyChanceToStrip(strip,c);return;}
  const modelEl=strip.querySelector('.rc-sl-model b');
  const marketEl=strip.querySelector('.rc-sl-market b');
  const evEl=strip.querySelector('.rc-sl-ev');
  const driftEl=strip.querySelector('.rc-sl-drift');
  const detailEl=strip.querySelector('.rc-sl-detail');
  if(modelEl)modelEl.textContent=Math.round((c.chance||0)*100)+'%';
  if(marketEl)marketEl.textContent=Math.round((c.market_chance||0)*100)+'%';
  if(evEl&&c.ev!=null){
    evEl.style.color=_rcEvColor3(c.ev);
    evEl.textContent=(c.ev>=0?'+':'')+Math.round(c.ev*100)+'% EV';
  }
  const forecastDec=parseFloat(strip.dataset.forecastPriceDec);
  if(driftEl)driftEl.innerHTML=_rcDriftBadge(c.is_live_price?c.price_dec:null,forecastDec);
  strip.dataset.modelOnly=c.model_only==null?'':c.model_only;
  strip.dataset.fairPriceDec=c.fair_price_dec||'';
  if(detailEl)detailEl.innerHTML=_rcSlDetailText(c.model_only,c.fair_price_dec);
  const row=strip.closest('.rc-runner');
  if(row)row.dataset.evSort=c.ev!=null?c.ev:'';
}

// EV colour: green at +10% or better, red below -5%, neutral in between.
function _rcEvColor3(ev){
  if(ev==null)return'var(--mut)';
  if(ev>=0.10)return'var(--grn)';
  if(ev<-0.05)return'var(--red)';
  return'var(--mut)';
}

// _rcFrac now lives in utils.js (loads before this file) — shared with model.js's _mdlFrac.
function _rcSlDetailText(modelOnly,fairPriceDec){
  if(modelOnly==null)return'Unrated – uses market';
  return'Form-only view: '+Math.round(modelOnly*100)+'% · Fair price: '+_rcFrac(fairPriceDec);
}

// Price movement since the model decided — informational only (see the rule:
// live prices never change value_flag or an already-placed bet, only what
// CLV looks like right now).
function _rcDriftBadge(liveDec,forecastDec){
  liveDec=parseFloat(liveDec);forecastDec=parseFloat(forecastDec);
  if(!liveDec||!forecastDec||Math.abs(liveDec-forecastDec)<1e-9)return'';
  const shortened=liveDec<forecastDec;
  return '<small style="font-weight:700;color:'+(shortened?'var(--blu)':'var(--gld)')+';">'+(shortened?'▼ backed in':'▲ drifting out')+'</small>';
}

// Chart geometry — W/H/pad are overridable per call (see opts below) so the
// same chart can be drawn small inline or big in the expand overlay without
// two copies of the drawing code.
const _RC_CHART_W=400,_RC_CHART_H=220,_RC_CHART_PAD={l:34,r:10,t:10,b:28};
function _rcChartX(w,pad,mx,v){return pad.l+v/mx*(w-pad.l-pad.r);}
function _rcChartY(h,pad,mx,v){return h-pad.b-v/mx*(h-pad.t-pad.b);}

// opts: {w,h,pad,cssHeight,showNames}. showNames prints the horse's name
// under its dot instead of relying on the title tooltip — only worth the
// extra space in the big expand-overlay version, not the compact inline one.
// Themed copy of rcSwAnalysisChart for ui-new (redesign/screenshots/
// racecard.png's "Model against market" scatter) — same data, nu- colour
// tokens, value runners labelled instead of relying on a tooltip.
function _rcNuAnalysisChart(runners){
  const W=_RC_CHART_W,H=_RC_CHART_H,pad=_RC_CHART_PAD;
  const mx=Math.max(.2,...runners.map(function(r){return Math.max(r.model_chance||0,r.market_chance||0);}))*1.08;
  const X=function(v){return _rcChartX(W,pad,mx,v);};
  const Y=function(v){return _rcChartY(H,pad,mx,v);};
  const step=mx>.6?.2:mx>.3?.1:.05;
  let g='';
  for(let v=0;v<=mx+1e-9;v+=step){
    g+='<line x1="'+X(0)+'" x2="'+X(mx)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="var(--nu-divider)"/>'
      +'<text x="'+(pad.l-5)+'" y="'+(Y(v)+4)+'" text-anchor="end" font-size="9" fill="var(--nu-quiet)">'+Math.round(v*100)+'%</text>'
      +'<text x="'+X(v)+'" y="'+(H-pad.b+16)+'" text-anchor="middle" font-size="9" fill="var(--nu-quiet)">'+Math.round(v*100)+'%</text>';
  }
  g+='<line x1="'+X(0)+'" y1="'+Y(0)+'" x2="'+X(mx)+'" y2="'+Y(mx)+'" stroke="var(--nu-quiet)" stroke-dasharray="5 5"/>'
    +'<text x="'+(X(mx)-4)+'" y="'+(H-6)+'" text-anchor="end" font-size="9" fill="var(--nu-quiet)">Market chance →</text>';
  runners.forEach(function(r){
    if(r.model_chance==null||r.market_chance==null)return;
    const val=!!r.value_flag;
    const cx=X(r.market_chance),cy=Y(r.model_chance);
    g+='<g class="nu-dot" tabindex="0" role="button" aria-label="'+_rcEsc(r.horse)+', Puzzler '+_nuPct(r.model_chance)+', market '+_nuPct(r.market_chance)+'" data-x="'+cx+'" data-y="'+cy+'" data-no="'+_rcEsc(r.cloth)+'" data-horse="'+_rcEsc(r.horse)+'" data-model="'+_nuPct(r.model_chance)+'" data-market="'+_nuPct(r.market_chance)+'">'
      +'<circle cx="'+cx+'" cy="'+cy+'" r="'+(val?8:5)+'" fill="'+(val?'var(--nu-accent)':'var(--nu-quiet)')+'"/>'
      +(val?'<text x="'+cx+'" y="'+(cy-11)+'" text-anchor="middle" font-size="11" font-weight="700" fill="var(--nu-accent)">'+_rcEsc(r.horse)+'</text>':'')
      +'</g>';
  });
  return '<svg class="nu-dots" viewBox="0 0 '+W+' '+H+'" width="100%" height="200" role="group" aria-label="The Puzzler’s chance against market chance for each runner." onclick="_rcDotTap(event,this)" onkeydown="if(event.key===\'Enter\'||event.key===\' \'){event.preventDefault();_rcDotTap(event,this)}">'+g+'</svg>'
    +'<div class="nu-dot-out" role="status">Tap a dot to see the horse.</div>'
    +'<div style="font-size:14px;color:var(--nu-quiet);margin-top:6px;">Above the line, the Puzzler thinks the price is too big.</div>';
}
// Dots are small for a thumb, so a tap picks the nearest one. Horses whose dots
// sit on top of each other are all named together.
function _rcDotTap(ev,svg){
  const dots=[...svg.querySelectorAll('.nu-dot')];
  let near=ev.type==='keydown'?ev.target.closest('.nu-dot'):null;
  const gap=function(d,x,y){return Math.hypot(d.dataset.x-x,d.dataset.y-y);};
  if(!near){
    const p=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
    near=dots.slice().sort(function(a,b){return gap(a,p.x,p.y)-gap(b,p.x,p.y);})[0];
    if(!near||gap(near,p.x,p.y)>32)return;
  }
  _rcDotShow(svg,near);
}
function _rcDotShow(svg,near){
  const dots=[...svg.querySelectorAll('.nu-dot')];
  const gap=function(d,x,y){return Math.hypot(d.dataset.x-x,d.dataset.y-y);};
  const on=dots.filter(function(d){return d===near||gap(d,near.dataset.x,near.dataset.y)<7;}).sort(function(a,b){return(a===near?-1:0)-(b===near?-1:0);});
  dots.forEach(function(d){d.classList.toggle('on',on.includes(d));});
  svg.parentNode.querySelector('.nu-dot-out').innerHTML='<table><thead><tr><th scope="col">'+(on.length>1?on.length+' horses here':'')+'</th><th scope="col">Puzzler</th><th scope="col">Market</th></tr></thead><tbody>'
    +on.map(function(d){return'<tr><th scope="row">'+_rcEsc((d.dataset.no?d.dataset.no+'. ':'')+d.dataset.horse)+'</th><td>'+d.dataset.model+'</td><td>'+d.dataset.market+'</td></tr>';}).join('')+'</tbody></table>';
  svg.dataset.picked=near.dataset.no;
}
// A price typed in moves every dot, so draw them again and keep the picked horse
function _rcRedrawDots(raceId){
  document.querySelectorAll('.nu-chart-body[data-race-id="'+CSS.escape(raceId)+'"]').forEach(function(box){
    const old=box.querySelector('.nu-dots'),no=old&&old.dataset.picked;
    box.innerHTML=_rcNuAnalysisChart(_rcResolveLiveChanceRunners(raceId));
    const says=document.querySelector('[data-pz-says="'+CSS.escape(raceId)+'"]');
    if(says)says.textContent=_rcPzSays(_rcResolveLiveChanceRunners(raceId));
    const svg=box.querySelector('.nu-dots'),d=no&&[...svg.querySelectorAll('.nu-dot')].find(function(x){return x.dataset.no===no;});
    if(d)_rcDotShow(svg,d);
  });
}

function rcSwAnalysisChart(runners,opts){
  opts=opts||{};
  const W=opts.w||_RC_CHART_W,H=opts.h||_RC_CHART_H,pad=opts.pad||_RC_CHART_PAD;
  const showNames=!!opts.showNames;
  const mx=Math.max(.2,...runners.map(function(r){return Math.max(r.model_chance||0,r.market_chance||0);}))*1.08;
  const X=function(v){return _rcChartX(W,pad,mx,v);};
  const Y=function(v){return _rcChartY(H,pad,mx,v);};
  const step=mx>.6?.2:mx>.3?.1:.05;
  let g='';
  for(let v=0;v<=mx+1e-9;v+=step){
    g+='<line x1="'+X(0)+'" x2="'+X(mx)+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="var(--bdr)"/>'
      +'<text x="'+(pad.l-5)+'" y="'+(Y(v)+4)+'" text-anchor="end" font-size="9" fill="var(--mut)">'+Math.round(v*100)+'%</text>'
      +'<text x="'+X(v)+'" y="'+(H-pad.b+16)+'" text-anchor="middle" font-size="9" fill="var(--mut)">'+Math.round(v*100)+'%</text>';
  }
  g+='<polygon points="'+X(0)+','+Y(0)+' '+X(mx)+','+Y(mx)+' '+X(0)+','+Y(mx)+'" fill="var(--pur)" opacity=".08"/>'
    +'<line x1="'+X(0)+'" y1="'+Y(0)+'" x2="'+X(mx)+'" y2="'+Y(mx)+'" stroke="var(--mut)" stroke-dasharray="4 4"/>'
    +'<text x="'+(X(mx)-4)+'" y="'+(H-6)+'" text-anchor="end" font-size="9" fill="var(--mut)">market chance →</text>';
  runners.forEach(function(r){
    if(r.model_chance==null||r.market_chance==null)return;
    const val=!!r.value_flag;
    const cx=X(r.market_chance),cy=Y(r.model_chance);
    g+='<g data-cloth="'+r.cloth+'"><title>'+_rcEsc(r.horse)+': Puzzler '+Math.round(r.model_chance*100)+'%, market '+Math.round(r.market_chance*100)+'%</title>'
      +'<circle cx="'+cx+'" cy="'+cy+'" r="11" fill="'+(val?'var(--pur)':'var(--sur)')+'" stroke="'+(val?'var(--pur)':'var(--bdr)')+'" stroke-width="2"/>'
      +'<text x="'+cx+'" y="'+(cy+3.5)+'" text-anchor="middle" font-size="10" font-weight="700" fill="'+(val?'#fff':'var(--txt)')+'">'+r.cloth+'</text>'
      +(showNames?'<text x="'+cx+'" y="'+(cy+24)+'" text-anchor="middle" font-size="11" fill="var(--txt)">'+_rcEsc(r.horse)+'</text>':'')
      +'</g>';
  });
  return '<div class="rc-sl-chart" style="background:var(--sur);border:1px solid var(--bdr);border-radius:10px;padding:8px 6px 4px;">'
    +'<svg viewBox="0 0 '+W+' '+H+'" width="100%" height="'+(opts.cssHeight||200)+'" role="img" aria-label="Puzzler versus market chance">'+g+'</svg>'
    +'<div style="font-size:10px;color:var(--mut);text-align:center;padding:2px 0 4px;">Shaded corner = the Puzzler rates it higher than the market (value). Filled dots are value runners.</div>'
    +'</div>';
}

// Compact one-line trigger shown inline instead of the full chart — tap to
// open the same chart bigger, with horse names, in an overlay. Keeps the
// runner list itself short even in big fields, where the old always-on
// chart (duplicating the same numbers the per-runner strip already shows)
// added a lot of scroll for not much extra information.
function _rcChartSummaryBar(runners,onclickAttr){
  const valueCount=runners.filter(function(r){return r.value_flag;}).length;
  return '<button class="rc-chart-expand-btn" '+(onclickAttr?'onclick="'+onclickAttr+'" ':'')+'style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:9px 12px;margin-bottom:10px;border-radius:9px;border:1px solid var(--bdr);background:var(--sur);color:var(--txt);font-size:12px;cursor:pointer;">'
    +'<span>📊 Puzzler vs Market'+(valueCount?' · <span style="color:var(--pur);font-weight:700;">'+valueCount+' value</span>':'')+'</span>'
    +'<span style="color:var(--mut);">Expand ⤢</span>'
    +'</button>';
}

function _rcEsc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return'&#'+c.charCodeAt(0)+';';});}

// ─── SORT RUNNER LIST BY VALUE ─── a session-level preference (not
// per-race) — once you pick "Best Value First", every race you expand
// after that sorts the same way, same idea as the Time/Course toggle.
let rcSwRunnerSort='card'; // 'card' | 'ev'

function _rcSortToggleHtml(){
  const cardOn=rcSwRunnerSort==='card';
  return '<div class="rc-runner-sort-tog" style="display:flex;gap:6px;margin-bottom:10px;">'
    +'<button class="rc-sort-btn" data-mode="card" style="flex:1;padding:6px 8px;border-radius:7px;border:1px solid '+(cardOn?'var(--blu)':'var(--bdr)')+';background:'+(cardOn?'var(--blu)':'var(--sur)')+';color:'+(cardOn?'#fff':'var(--mut)')+';font-size:11px;font-weight:700;cursor:pointer;">Card Order</button>'
    +'<button class="rc-sort-btn" data-mode="ev" style="flex:1;padding:6px 8px;border-radius:7px;border:1px solid '+(!cardOn?'var(--blu)':'var(--bdr)')+';background:'+(!cardOn?'var(--blu)':'var(--sur)')+';color:'+(!cardOn?'#fff':'var(--mut)')+';font-size:11px;font-weight:700;cursor:pointer;">Best Value First</button>'
    +'</div>';
}

function _rcSetRunnerSort(btn,listEl){
  const mode=btn.dataset.mode;
  if(mode===rcSwRunnerSort)return;
  rcSwRunnerSort=mode;
  const tog=btn.closest('.rc-runner-sort-tog');
  if(tog)tog.querySelectorAll('.rc-sort-btn').forEach(function(b){
    const active=b.dataset.mode===mode;
    b.style.background=active?'var(--blu)':'var(--sur)';
    b.style.color=active?'#fff':'var(--mut)';
    b.style.borderColor=active?'var(--blu)':'var(--bdr)';
  });
  _rcApplyRunnerSort(listEl);
}

// Reorders the already-rendered .rc-runner rows in place (appendChild just
// moves an existing node, so this never re-renders anything — silk plates,
// live-price inputs mid-edit etc. all stay exactly as they were). Runners
// with no EV (non-runners, or the analysis fetch hasn't resolved yet) sink
// to the bottom rather than sorting as if they were the worst price on offer.
function _rcApplyRunnerSort(listEl){
  const rows=Array.prototype.slice.call(listEl.querySelectorAll('.rc-runner[data-card-idx]'));
  if(!rows.length)return;
  rows.sort(function(a,b){
    const idxA=parseInt(a.dataset.cardIdx,10)||0,idxB=parseInt(b.dataset.cardIdx,10)||0;
    if(rcSwRunnerSort!=='ev')return idxA-idxB;
    const evA=a.dataset.evSort===''||a.dataset.evSort==null?null:parseFloat(a.dataset.evSort);
    const evB=b.dataset.evSort===''||b.dataset.evSort==null?null:parseFloat(b.dataset.evSort);
    if(evA==null&&evB==null)return idxA-idxB;
    if(evA==null)return 1;
    if(evB==null)return -1;
    return evB-evA;
  });
  rows.forEach(function(r){listEl.appendChild(r);});
}

// ─── CHART EXPAND OVERLAY ─── bigger version of the same chart, with horse
// names, opened from the compact summary bar on either racecard view
// (Today's live analysis and the Tomorrow preview).
function _rcOpenChartOverlay(runners,label){
  if(!runners||!runners.length)return;
  _rcCloseChartOverlay();
  const ov=document.createElement('div');
  ov.id='_rc-chart-overlay';
  ov.style.cssText='position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.7);display:flex;flex-direction:column;justify-content:flex-end;opacity:0;transition:opacity .2s;';
  const chartHtml=document.body.classList.contains('ui-new')?_rcNuAnalysisChart(runners):rcSwAnalysisChart(runners,{w:600,h:460,cssHeight:380,showNames:true});
  ov.innerHTML='<div id="_rc-chart-sheet" style="background:var(--sur);border-radius:20px 20px 0 0;padding:14px 14px calc(14px + env(safe-area-inset-bottom,0px));max-height:92vh;overflow-y:auto;box-sizing:border-box;transform:translateY(50px);transition:transform .28s cubic-bezier(.2,.8,.4,1),opacity .28s;opacity:0;">'
    +'<div style="display:flex;justify-content:center;padding:0 0 10px;"><div style="width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.12);"></div></div>'
    +'<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">'
      +'<div style="font-weight:700;font-size:15px;">'+(label?_rcEsc(label):'Puzzler vs Market')+'</div>'
      +'<button id="_rc-chart-close" style="width:28px;height:28px;border-radius:50%;border:1px solid var(--bdr);background:rgba(255,255,255,.06);color:var(--mut);font-size:14px;cursor:pointer;">✕</button>'
    +'</div>'
    +chartHtml
  +'</div>';
  ov.addEventListener('click',function(e){if(e.target===ov)_rcCloseChartOverlay();});
  document.body.appendChild(ov);
  const closeBtn=document.getElementById('_rc-chart-close');
  if(closeBtn)closeBtn.addEventListener('click',_rcCloseChartOverlay);
  requestAnimationFrame(function(){
    ov.style.opacity='1';
    const sh=document.getElementById('_rc-chart-sheet');
    if(sh){sh.style.transform='translateY(0)';sh.style.opacity='1';}
  });
}
function _rcCloseChartOverlay(){
  const ov=document.getElementById('_rc-chart-overlay');
  if(!ov)return;
  ov.style.opacity='0';
  const sh=document.getElementById('_rc-chart-sheet');
  if(sh)sh.style.transform='translateY(50px)';
  setTimeout(function(){if(ov.parentNode)ov.parentNode.removeChild(ov);},220);
}

// Keeps the runners array handed to the expand overlay live-accurate — the
// Today racecard's per-runner strips patch in place after a price save
// (see rcSwRefreshRaceChances) without re-running the original analysis
// fetch, so without this the overlay would show whatever was true the
// moment the race was first expanded, not any live prices entered since.
window._rcChanceRunnersCache=window._rcChanceRunnersCache||{};

// Reads back whatever's currently true for a race's runners — live chance
// if a price's been entered since the race was enhanced, the original
// build-time figures otherwise — for the expand-overlay chart to plot.
function _rcResolveLiveChanceRunners(raceId){
  const runners=window._rcChanceRunnersCache[raceId];
  if(!runners)return[];
  return runners.map(function(r){
    return{
      cloth:r.cloth,horse:r.horse,value_flag:!!r.value_flag,
      model_chance:r.live_model_chance!=null?r.live_model_chance:r.model_chance,
      market_chance:r.live_market_chance!=null?r.live_market_chance:r.market_chance
    };
  });
}

// ── ui-new: model figures and live price box inside an opened runner
// (redesign/designs/Racecard.html). Shared by Today and Tomorrow. It is also an
// .rc-sl-strip, so a saved price refreshes it through rcSwRefreshRaceChances.
// ── ui-new: age / weight / days / my rating on one line inside an opened runner. The price,
// draw and official rating are on its row, so they aren't repeated here. Weight is what's carried (less the
// jockey's claim) and how it sits against the top weight in the race. Days
// since the last run come from the racecard if it has them, otherwise from the
// shortlister once its race analysis loads (_nuFillDaysOff).
function _nuLbs(raw){
  if(raw==null||raw==='')return null;
  const s=String(raw).trim();
  let m=s.match(/^(\d+)\s*(?:st|-|\.)\s*(\d+)/i); if(m)return (+m[1])*14+(+m[2]);
  m=s.match(/^(\d+)$/); if(m){const n=+m[1];return n>30?n:n*14;}
  return null;
}
function _nuStLb(n){return Math.floor(n/14)+'-'+(n%14);}
function _nuClaim(j){const m=String(j||'').match(/\((\d{1,2})\)\s*$/);return m?+m[1]:0;}
function _nuDaysTxt(d){
  if(d==null||d===''||isNaN(+d))return{num:'—',lbl:'Since last run'};
  d=+d;
  const flag=d>=100?'Long break':d<=7?'Quick return':'';
  return{num:d+' day'+(d===1?'':'s'),lbl:flag||'Since last run',warn:!!flag};
}
function _nuFact(num,lbl,attr){
  return '<div class="nu-fact"'+(attr||'')+'><div class="nu-fact-num">'+num+'</div><div class="nu-fact-lbl">'+lbl+'</div></div>';
}
function _nuFactsHtml(r,runners,wtRaw,mine){
  const cells=[];
  const sexMap={g:'gelding',m:'mare',f:'filly',c:'colt',h:'horse',r:'rig'};
  const sexRaw=String(r.sex_code||r.sex||'').trim();
  const sex=sexMap[sexRaw.toLowerCase()]||(sexRaw.length>1?sexRaw.toLowerCase():'');
  if(r.age)cells.push(_nuFact(r.age+'yo',sex?sex[0].toUpperCase()+sex.slice(1):'Age'));
  const lbs=_nuLbs(wtRaw);
  if(lbs){
    const claim=_nuClaim(r.jockey||r.jockeyName);
    const carried=lbs-claim;
    const top=Math.max.apply(null,(runners||[]).filter(function(x){return !_rcIsRunnerNR(x);})
      .map(function(x){return _nuLbs(x.weight||x.lbs||x.stone_lbs||x.weight_lbs)||0;}).concat([lbs]));
    const diff=top-lbs;
    cells.push(_nuFact(_nuStLb(carried),diff>0?diff+'lb below top':'Top weight'));
  }
  const dTxt=_nuDaysTxt(_rcLastRun(r).days||'');
  cells.push(_nuFact(dTxt.num,dTxt.lbl,' data-days'+(dTxt.warn?' data-warn':'')+(dTxt.num==='—'?' data-empty':'')));
  cells.push(mine||'');
  const owner=r.owner?'<div class="nu-facts-owner"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>'+r.owner+'</div>':'';
  return '<div class="nu-facts"><div class="nu-facts-grid">'+cells.join('')+'</div>'+owner+'</div>';
}
// Fills "Days since run" from the shortlister for cards that didn't have it.
function _nuFillDaysOff(el,runners){
  if(!el||!runners)return;
  const by={};
  runners.forEach(function(x){if(x&&x.days_off!=null)by[stripCountrySuffix(x.horse||'').toLowerCase().trim()]=x.days_off;});
  el.querySelectorAll('.nu-runner-card[data-horse]').forEach(function(card){
    const cell=card.querySelector('.nu-fact[data-days]');
    if(!cell)return;
    const num=cell.querySelector('.nu-fact-num');
    if(!num||num.textContent!=='—')return;
    const d=by[card.getAttribute('data-horse')];
    if(d==null)return;
    const t=_nuDaysTxt(d);
    num.textContent=t.num;
    cell.querySelector('.nu-fact-lbl').innerHTML=t.lbl;
    if(t.warn)cell.setAttribute('data-warn','');
    cell.removeAttribute('data-empty');
  });
}
// What Spotlight made of a horse, from its verdict on the race (runners.spotlight_score).
// Only the view is kept, never the Racing Post's own words.
function _rcSpot(v,short){
  v=+v||0;
  if(v>=1)return short?'Its pick':'Spotlight’s pick';
  if(v>=.6)return short?'Main danger':'Spotlight’s main danger';
  if(v>0)return short?'Likes it':'Liked by Spotlight';
  return '';
}
function _nuSpotHtml(v){const t=_rcSpot(v);return t?'<div class="nu-spot">'+t+'</div>':'';}
function _nuFillSpot(el,runners){
  if(!el||!runners)return;
  const by={};
  runners.forEach(function(x){by[_rcHorseKey(x.horse)]=x.spotlight_score;});
  el.querySelectorAll('.nu-runner-card[data-horse]').forEach(function(card){
    const facts=card.querySelector('.nu-facts-grid'),old=card.querySelector('.nu-spot');
    if(old)old.remove();
    if(facts)facts.insertAdjacentHTML('beforebegin',_nuSpotHtml(by[_rcHorseKey(card.getAttribute('data-horse'))]));
  });
}
function _nuPct(v){return v==null?'—':Math.round(v*100)+'%';}
function _nuEvTxt(ev){return ev==null?'—':(ev>=0?'+':'')+Math.round(ev*100)+'%';}
// The price it needs to be, in a price you'd see on a board
function _nuFairTxt(only,fair){
  if(!(fair>1))return'';
  if(only==null)return'No ratings, so this is the market’s view';
  const p=PRC_LADDER.find(function(x){return _prcDec(x)>=fair-.005;});
  return p?'Fair at '+p+' or bigger':'';
}
function _nuPriceStripHtml(o){
  const id='nu-lp-'+(++_rcRunnerRenderSeq);
  const col=function(key,val,lbl){return '<div><div class="nu-tcard-rating-num" data-f="'+key+'">'+val+'</div><div class="nu-tcard-rating-lbl">'+lbl+'</div></div>';};
  return '<div class="rc-sl-strip nu-price-strip" data-race-id="'+_rcEsc(o.raceId)+'" data-cloth="'+o.cloth+'" data-forecast="'+_rcEsc(o.forecast||'')+'">'
    +'<div class="nu-runner-chart-stats">'
      +col('model',_nuPct(o.model),'Puzzler')+col('market',_nuPct(o.market),'Market')+col('ev',_nuEvTxt(o.ev),'Value')
      +'<div><label class="nu-runner-live-lbl" for="'+id+'">Live price</label>'
      +'<input id="'+id+'" class="nu-runner-live-input" type="text" autocomplete="off" autocapitalize="off" enterkeyhint="done" placeholder="'+_rcEsc(o.forecast||'9/2')+'" value="'+_rcEsc(o.live||'')+'" data-race-id="'+_rcEsc(o.raceId)+'" data-cloth="'+o.cloth+'"'
      +' onclick="event.stopPropagation()" onkeydown="if(event.key===\'Enter\')this.blur()" onchange="rcSwSaveLivePrice(this,this.closest(\'.rc-sl-strip\'),this.value.trim())"></div>'
    +'</div>'
    +'<div class="nu-price-note"><span class="nu-price-fair">'+_nuFairTxt(o.only,o.fair)+'</span><span class="nu-price-fcst">'+(o.live&&o.forecast?'Forecast was '+_rcEsc(o.forecast):'')+'</span><span class="rc-sl-status" role="status"></span></div>'
  +'</div>';
}
// The price on the runner's row: yours if you've typed one, else the forecast
function _nuSetRowPrice(card,live,forecast){
  if(!card)return;
  const own=card.querySelector('[data-price]');
  if(own&&own.dataset.base===undefined)own.dataset.base=own.textContent;
  const base=own&&own.dataset.base!=='—'?own.dataset.base:'';
  const txt=live||base||forecast||'—';
  const fc=!live&&!base&&!!forecast;
  card.querySelectorAll('[data-price]').forEach(function(n){n.textContent=txt;if(n.classList.contains('nu-rr-price'))n.classList.toggle('fc',fc);});
}
function _nuApplyChanceToStrip(strip,c){
  const set=function(k,v){const n=strip.querySelector('[data-f="'+k+'"]');if(n)n.textContent=v;};
  set('model',_nuPct(c.chance));set('market',_nuPct(c.market_chance));set('ev',_nuEvTxt(c.ev));
  const live=c.is_live_price?String(c.price||''):'',fc=strip.dataset.forecast;
  const inp=strip.querySelector('.nu-runner-live-input');
  if(inp&&document.activeElement!==inp)inp.value=live;
  strip.querySelector('.nu-price-fair').textContent=_nuFairTxt(c.model_only,c.fair_price_dec);
  strip.querySelector('.nu-price-fcst').textContent=live&&fc?'Forecast was '+fc:'';
  _nuSetRowPrice(strip.closest('.nu-runner-card'),live,fc);
  _nuSetRowValue(strip.closest('.nu-runner-card'),c);
}
// The Value tag on a runner's row, from the price just typed. c.value is only
// sent for days on model v8 or later; before that the tag stays as it was drawn.
function _nuSetRowValue(card,c){
  if(!card||c.value==null)return;
  let tag=card.querySelector('.nu-runner-row .nu-runner-value');
  if(!c.value){if(tag)tag.remove();return;}
  if(!tag){
    const body=card.querySelector('.nu-runner-row .nu-runner-body');
    if(!body)return;
    tag=document.createElement('span');tag.className='nu-runner-value';body.appendChild(tag);
  }
  tag.textContent='Value '+_nuEvTxt(c.ev)+' at '+(c.price||'');
}

// The chart starts closed so the horses come first. Open it once and it stays
// open from race to race until the app is closed.
let _rcChartOpen=false;
function _rcChartToggle(btn){
  _rcChartOpen=!_rcChartOpen;
  btn.setAttribute('aria-expanded',_rcChartOpen);
  btn.querySelector('.nu-pz-go').textContent=_rcChartOpen?'Hide chart':'See chart';
  btn.nextElementSibling.hidden=!_rcChartOpen;
}
function _rcPzSays(runners){
  const v=runners.filter(function(r){return r.value_flag;}).map(function(r){return r.horse;});
  return 'Puzzler: '+(!v.length?'nothing at a value price':v.length>2?v.length+' at a value price':'value in '+v.join(' and '));
}
// Horses the racing feed has that the Puzzler's card doesn't, so its figures
// leave them out (Bacha, 31 Dec 2026: the favourite). One with the same number
// as a horse on the card is only spelt another way.
function _rcNotOnCard(card,feed){
  const names=new Set(card.map(function(x){return _rcHorseKey(x.horse);})),nos=new Set(card.map(function(x){return parseInt(x.cloth,10);}));
  const off=feed.filter(function(h){return !_rcIsRunnerNR(h)&&!names.has(_rcHorseKey(h.horse||h.name))&&!nos.has(parseInt(h.number||h.saddle_cloth,10));});
  return off.length*2>feed.length?[]:off.map(function(h){return stripCountrySuffix(h.horse||h.name||'');}).filter(Boolean); // too many missing: not the same race
}
function _rcMissTxt(names){
  const n=names.length;
  return (n>2?n+' horses aren’t':names.join(' and ')+(n>1?' aren’t':' isn’t'))+' on the Puzzler’s card, so its figures for this race are wrong.';
}
function rcSwInjectAnalysis(el,data,raceLabel){
  window._rcChanceRunnersCache[data.race_id]=data.runners;
  // ui-new gets the same "model vs market" scatter (redesign/screenshots/
  // racecard.png) in its own themed chart, but skips the per-runner model%/
  // market%/EV/live-price strip below, which is wired to the old markup. Its
  // own version sits inside each opened runner (_nuPriceStripHtml).
  if(document.body.classList.contains('ui-new')){
    const byHorse={};
    data.runners.forEach(function(r){byHorse[stripCountrySuffix(r.horse||'').toLowerCase().trim()]=r;});
    el.querySelectorAll('.nu-runner-card[data-horse]').forEach(function(card){
      const r=byHorse[stripCountrySuffix(card.dataset.horse).toLowerCase().trim()];
      const panel=card.querySelector('.nu-runner-panel');
      if(!r||!panel||panel.querySelector('.nu-price-strip'))return;
      panel.insertAdjacentHTML('afterbegin',_nuPriceStripHtml({raceId:data.race_id,cloth:r.cloth,
        model:r.live_model_chance!=null?r.live_model_chance:r.model_chance,
        market:r.live_market_chance!=null?r.live_market_chance:r.market_chance,
        ev:r.live_ev!=null?r.live_ev:r.ev,live:r.live_price,forecast:r.forecast_price,only:r.model_only,fair:r.fair_price_dec}));
      _nuSetRowPrice(card,r.live_price,r.forecast_price);
    });
    const pb=document.getElementById('rc-prices-btn');
    if(pb){pb.dataset.raceId=data.race_id;pb.hidden=false;}
    const off=_rcMeetRace?_rcNotOnCard(data.runners,_rcMeetRace.runners||_rcMeetRace.horses||[]):[];
    if(off.length)el.insertAdjacentHTML('afterbegin','<div class="nu-pz-miss" role="status">'+_rcEsc(_rcMissTxt(off))+'</div>');
    // The same live figures as the opened runner, not the ones from when the card went in
    const plottable=_rcResolveLiveChanceRunners(data.race_id).filter(function(r){return r.model_chance!=null&&r.market_chance!=null;});
    if(!plottable.length)return;
    const wrap=document.createElement('div');
    wrap.className='nu-pz-line';
    wrap.innerHTML='<button class="nu-pz-btn" aria-expanded="'+_rcChartOpen+'" onclick="_rcChartToggle(this)"><span data-pz-says="'+_rcEsc(data.race_id)+'">'+_rcEsc(_rcPzSays(plottable))+'</span><span class="nu-pz-go">'+(_rcChartOpen?'Hide chart':'See chart')+'</span></button>'
      +'<div class="nu-chart-body" data-race-id="'+_rcEsc(data.race_id)+'"'+(_rcChartOpen?'':' hidden')+'>'+_rcNuAnalysisChart(plottable)+'</div>';
    const warn=el.querySelector('.nu-pz-miss');
    el.insertBefore(wrap,warn?warn.nextSibling:el.firstChild);
    return;
  }
  const barWrap=document.createElement('div');
  barWrap.innerHTML=_rcChartSummaryBar(data.runners);
  const barBtn=barWrap.firstChild;
  barBtn.addEventListener('click',function(){
    _rcOpenChartOverlay(_rcResolveLiveChanceRunners(data.race_id),raceLabel);
  });
  const firstChild=el.firstChild;
  el.insertBefore(barBtn,firstChild);

  const sortWrap=document.createElement('div');
  sortWrap.innerHTML=_rcSortToggleHtml();
  el.insertBefore(sortWrap.firstChild,barBtn.nextSibling);

  const byName={};
  data.runners.forEach(function(r){byName[(r.horse||'').trim().toLowerCase()]=r;});
  el.querySelectorAll('.rc-runner[data-horse]').forEach(function(rowEl,rowIdx){
    // Stable original order to sort back to ("Card Order") — cloth number
    // would usually do, but this is exact regardless of how the plain
    // racecard happened to list runners.
    rowEl.dataset.cardIdx=rowIdx;
    const r=byName[rowEl.getAttribute('data-horse')];
    if(r)rowEl.dataset.evSort=(r.live_ev!=null?r.live_ev:r.ev)!=null?(r.live_ev!=null?r.live_ev:r.ev):'';
    if(!r||r.model_chance==null)return;
    const body=rowEl.querySelector('.rc-runner-body');
    if(!body)return;
    // Model%/Market%/EV on the strip are the re-blended chances at today's
    // actual price (live if saved, else forecast) — not r.model_chance/
    // r.market_chance/r.ev, which are the static build-time figures the chart
    // above still plots. Falls back to those only if the chances fetch failed.
    const modelPct=r.live_model_chance!=null?r.live_model_chance:r.model_chance;
    const marketPct=r.live_market_chance!=null?r.live_market_chance:r.market_chance;
    const evVal=r.live_ev!=null?r.live_ev:r.ev;
    const strip=document.createElement('div');
    strip.className='rc-sl-strip';
    strip.dataset.raceId=data.race_id;
    strip.dataset.cloth=r.cloth;
    strip.dataset.forecastPriceDec=r.forecast_price_dec||'';
    strip.dataset.modelOnly=r.model_only==null?'':r.model_only;
    strip.dataset.fairPriceDec=r.fair_price_dec||'';
    strip.style.cssText='display:flex;align-items:center;gap:8px;margin-top:5px;padding:5px 8px;background:rgba(124,58,237,.06);border:1px solid rgba(124,58,237,.18);border-radius:6px;font-size:11px;flex-wrap:wrap;cursor:pointer;';
    strip.innerHTML=
      '<span class="rc-sl-model" style="color:var(--mut);">Puzzler <b style="color:var(--txt);">'+Math.round((modelPct||0)*100)+'%</b></span>'
      +'<span class="rc-sl-market" style="color:var(--mut);">Market <b style="color:var(--txt);">'+Math.round((marketPct||0)*100)+'%</b></span>'
      +(evVal!=null?'<span class="rc-sl-ev" style="font-weight:800;color:'+_rcEvColor3(evVal)+';">'+(evVal>=0?'+':'')+Math.round(evVal*100)+'% EV</span>':'')
      +'<span class="rc-sl-drift" style="margin-left:auto;">'+_rcDriftBadge(r.live_price_dec,r.forecast_price_dec)+'</span>'
      +'<span class="rc-sl-status" style="font-size:10px;color:var(--mut);"></span>'
      +'<div class="rc-sl-detail" style="display:none;width:100%;margin-top:2px;padding-top:4px;border-top:1px solid rgba(124,58,237,.18);color:var(--mut);">'+_rcSlDetailText(r.model_only,r.fair_price_dec)+'</div>';
    body.appendChild(strip);

    // Live-price input lives under the bet-log/league icons instead of inside
    // the purple strip — carries its own race-id/cloth since it's no longer a
    // descendant of .rc-sl-strip (see the delegated 'change' listener below).
    const actions=rowEl.querySelector('.rc-runner-actions');
    if(actions){
      const priceInp=document.createElement('input');
      priceInp.className='rc-sl-price';
      priceInp.dataset.raceId=data.race_id;
      priceInp.dataset.cloth=r.cloth;
      priceInp.value=r.live_price||'';
      priceInp.placeholder=r.forecast_price||'price';
      priceInp.title='Your price (fraction like 9/2, or evens) — forecast was '+(r.forecast_price||'');
      priceInp.style.cssText='width:76px;padding:6px 7px;border-radius:5px;border:1px solid var(--bdr);background:var(--sur2);color:var(--txt);font-size:14px;text-align:center;';
      // Row itself toggles the extra-info panel on click — same guard the
      // bet-log/league icons next to it already use, so tapping in to type
      // a price doesn't also expand/collapse the runner.
      priceInp.addEventListener('click',function(ev){ev.stopPropagation();});
      actions.appendChild(priceInp);
    }
  });
  _rcApplyRunnerSort(el); // honour whichever sort you already picked for an earlier race

  // One delegated listener per enhanced race, not one per input.
  el.addEventListener('change',function(ev){
    const inp=ev.target.closest('.rc-sl-price');
    if(!inp)return;
    const row=inp.closest('.rc-runner');
    const strip=row?row.querySelector('.rc-sl-strip'):null;
    rcSwSaveLivePrice(inp,strip,inp.value.trim());
  });
  // Tap/click the strip (not the price input) to show the form-only/fair-
  // price detail. stopPropagation so it doesn't also toggle the runner row's
  // own profile panel underneath. Sort-toggle buttons are handled the same
  // delegated way, checked first since they're a plain tap with no detail
  // panel of their own.
  el.addEventListener('click',function(ev){
    const sortBtn=ev.target.closest('.rc-sort-btn');
    if(sortBtn){
      ev.stopPropagation();
      _rcSetRunnerSort(sortBtn,el);
      return;
    }
    const strip=ev.target.closest('.rc-sl-strip');
    if(!strip||ev.target.closest('.rc-sl-price'))return;
    ev.stopPropagation();
    const detail=strip.querySelector('.rc-sl-detail');
    if(detail)detail.style.display=detail.style.display==='none'?'block':'none';
  });
}

async function rcSwSaveLivePrice(inp,strip,price){
  const statusEl=strip?strip.querySelector('.rc-sl-status'):null;
  if(statusEl)statusEl.textContent='Saving…';
  try{
    const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
    const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-save-live-price',{method:'POST',headers:hdrs,
      body:JSON.stringify({race_id:inp.dataset.raceId,cloth:parseInt(inp.dataset.cloth,10),price:price})});
    const data=await resp.json().catch(function(){return{};});
    if(!resp.ok||data.error){if(statusEl)statusEl.textContent=data.error||'Save failed';return;}
    if(statusEl)statusEl.textContent='Saved';
    setTimeout(function(){if(statusEl)statusEl.textContent='';},1500);
    // The market is renormalised across the whole field on every price move,
    // so every runner's Model%/Market%/EV in this race can change, not just
    // the one just edited — refetch the lot rather than patching just this one.
    await rcSwRefreshRaceChances(inp.dataset.raceId);
    // Lets the Model tab's "Ones to note" list (a different part of the app)
    // know its data may now be stale, without coupling the two files together.
    window.dispatchEvent(new CustomEvent('shortlister:live-price-saved'));
  }catch(e){
    if(statusEl)statusEl.textContent='Save failed';
  }
}

// ── Overlay flow: Racecard R/V → Checklist overlay → Log Bet overlay → back to Racecards ──
function rcSwBet(event, horse, course, time, jockey, trainer, raceName, price){
  event.stopPropagation();
  openBetFlow('real', horse, course, time, jockey, trainer, raceName, price);
}

function openPrebetOverlay(){
  resetCks();
  const overlay=document.getElementById('prebet-overlay');
  const src=document.getElementById('c_PREBET_OLD');
  if(src){
    // Move the actual card into the overlay so IDs are unique and events work
    src.style.display='block';
    src.style.position='static';
    src.style.height='auto';
    src.style.overflow='visible';
    const tgt=document.getElementById('pbo-content');
    if(tgt){tgt.innerHTML='';tgt.appendChild(src);}
  }
  const hEl=document.getElementById('pbo-horse');
  if(hEl&&_pendingRCBet){hEl.textContent='→ '+_pendingRCBet.horse+' · '+_pendingRCBet.course+' · '+_pendingRCBet.time;hEl.style.display='block';}
  overlay.style.display='block';
  document.body.style.overflow='hidden';
  renderPrebet();
  updCkScore();
}

function closePrebetOverlay(){
  const overlay=document.getElementById('prebet-overlay');
  // Return the pre-bet card to its original hidden home
  const src=document.getElementById('c_PREBET_OLD');
  const swShell=document.getElementById('sw-shell');
  if(src&&swShell){src.style.display='none';swShell.appendChild(src);}
  overlay.style.display='none';
  document.body.style.overflow='';
  _pendingRCBet=null;
}

// ─── LOG BET OVERLAY — edit-modal style ───────────────────────────────────────
// Renders a form identical in layout to #emod (the edit bet screen).
// Pre-fills from `prefill` ({horse,course,time,jockey,trainer}) and the
// bet-flow state for source/mode.  Saves via _lboSave().

function openLogbetOverlay(mode, prefill){
  const overlay=document.getElementById('logbet-overlay');
  if(!overlay)return;
  window._lboMode=mode; // stash for _lboSave — do not rely on _betFlowState which may lag

  if(document.body.classList.contains('ui-new')){
    _nuRenderLogbetOverlay(mode, prefill);
    return;
  }

  const accentCol=mode==='virt'?'#fb923c':'#60a5fa';
  const typeLabel=mode==='virt'?'Virtual Bet':'Real Bet';

  // ── Update sticky header ──
  const solidCol=mode==='virt'?'#ea580c':'#1d4ed8';
  const hdrEl=document.getElementById('lbo-header');
  if(hdrEl)hdrEl.style.background=solidCol;

  const typeEl=document.getElementById('lbo-type-lbl');
  const titleEl=document.getElementById('lbo-title');
  const subEl=document.getElementById('lbo-horse-sub');
  const closeBtn=hdrEl&&hdrEl.querySelector('button');

  // Force white text regardless of any cached CSS/HTML state
  if(typeEl){typeEl.textContent=typeLabel;typeEl.style.color='rgba(255,255,255,.7)';}
  if(titleEl){titleEl.textContent=prefill&&prefill.horse?prefill.horse:'Log Bet';titleEl.style.color='#fff';}
  if(closeBtn){closeBtn.style.color='#fff';closeBtn.style.borderColor='rgba(255,255,255,.3)';closeBtn.style.background='rgba(255,255,255,.15)';}
  if(subEl){
    subEl.style.color='rgba(255,255,255,.75)';
    const parts=[];
    if(prefill&&prefill.time)parts.push(prefill.time);
    if(prefill&&prefill.course)parts.push(prefill.course);
    if(parts.length){subEl.textContent=parts.join(' · ');subEl.style.display='block';}
    else subEl.style.display='none';
  }

  // Determine pre-selected source — prefer the explicit prefill values (passed from _rcDoLogBet)
  // so the user's tip/source choice is never lost if _betFlowState has already been cleared.
  const bfs=(prefill&&prefill.source)?prefill:(window._betFlowState||{});
  const preSrc=bfs.source==='tip'?(bfs.tipSource||'Own Form Study'):'Own Form Study';

  // ── Source options — ensure preSrc is always present ──
  const srcOpts=(function(){
    const saved=(D.settings&&D.settings.sources&&D.settings.sources.length)?D.settings.sources:[];
    const labels=saved.map(function(s){return typeof s==='object'?s.label:s;});
    const all=['Own Form Study'].concat(labels.filter(function(s){return s!=='Own Form Study';}));
    if(preSrc!=='Own Form Study'&&all.indexOf(preSrc)===-1)all.push(preSrc);
    return all.map(function(s){return'<option value="'+s+'"'+(s===preSrc?' selected':'')+'>'+s+'</option>';}).join('');
  })();

  // ── Render edit-modal-style form into #lbo-content ──
  const tgt=document.getElementById('lbo-content');
  if(!tgt)return;
  tgt.innerHTML=
    '<div class="em-body" style="padding-bottom:100px;">'
    // Section 1 — Bet Details (coloured to match mode)
    +'<div class="em-section">'
      +'<div class="em-sec-hdr" style="background:'+solidCol+';border-bottom-color:rgba(255,255,255,.15);"><span class="em-sec-num" style="background:rgba(255,255,255,.2);color:#fff;">1</span><span class="em-sec-title" style="color:#fff;">Bet Details</span></div>'
      +'<div class="em-sec-body">'
        +'<div class="g2">'
          +'<div class="fg"><label>Horse</label><input type="text" id="lbo-f-horse" autocomplete="off" value="'+(prefill&&prefill.horse?_escAttr(prefill.horse):'')+'"></div>'
          +'<div class="fg"><label>Track</label><input type="text" id="lbo-f-track" autocomplete="off" value="'+(prefill&&prefill.course?_escAttr(prefill.course):'')+'"></div>'
          +'<div class="fg"><label>Time</label><input type="text" id="lbo-f-time" value="'+(prefill&&prefill.time?_escAttr(prefill.time):'')+'"></div>'
          +'<div class="fg"><label>Odds</label><input type="text" id="lbo-f-odds" style="font-family:monospace;" placeholder="e.g. 5/1" oninput="_lboResChange()"></div>'
          +'<div class="fg"><label>Confidence</label>'
            +'<select id="lbo-f-conf" onchange="_lboCalcStake()">'
            +'<option value="1">1 — Speculative</option>'
            +'<option value="2">2 — Interested</option>'
            +'<option value="3" selected>3 — Solid</option>'
            +'<option value="4">4 — Strong</option>'
            +'<option value="5">5 — Best Bet</option>'
            +'</select>'
          +'</div>'
          +'<div class="fg"><label>Type</label><select id="lbo-f-type" onchange="_lboResChange();_lboCalcStake()"><option value="win">Win</option><option value="ew">Each Way</option><option value="place">Place</option></select></div>'
          +'<div class="fg"><label>Jockey</label><input type="text" id="lbo-f-jockey" autocomplete="off" value="'+(prefill&&prefill.jockey?_escAttr(prefill.jockey):'')+'"></div>'
          +'<div class="fg"><label>Trainer</label><input type="text" id="lbo-f-trainer" autocomplete="off" value="'+(prefill&&prefill.trainer?_escAttr(prefill.trainer):'')+'"></div>'
        +'</div>'
        // Stake guide — tappable, updates on confidence/type change
        +'<div id="lbo-stake-guide" onclick="_lboApplyStake()" style="display:none;cursor:pointer;margin:10px 0 4px;padding:10px 14px;background:rgba(96,165,250,.08);border:1px solid rgba(96,165,250,.25);border-radius:10px;"></div>'
        +'<div class="fg"><label>Stake (£)</label><input type="number" id="lbo-f-stake" step="0.5" min="0" oninput="_lboResChange();_lboCalcStake()"></div>'
        +'<div class="fg"><label>Source</label><select id="lbo-f-source">'+srcOpts+'</select></div>'
        +'<div class="fg"><label>Pre-Race Notes</label><textarea id="lbo-f-prenotes" style="min-height:52px" placeholder="Why are you backing this horse?"></textarea></div>'
      +'</div>'
    +'</div>'
    // Section 2 — Result (coloured to match mode)
    +'<div class="em-section">'
      +'<div class="em-sec-hdr" style="background:'+solidCol+';border-bottom-color:rgba(255,255,255,.15);"><span class="em-sec-num" style="background:rgba(255,255,255,.2);color:#fff;">2</span><span class="em-sec-title" style="color:#fff;">Result <span style="font-weight:400;color:rgba(255,255,255,.65);font-size:11px;">(optional — settle later)</span></span></div>'
      +'<div class="em-sec-body">'
        +'<div class="g2">'
          +'<div class="fg"><label>Result</label><select id="lbo-f-result" onchange="_lboResChange()"><option value="pending" selected>Pending</option><option value="win">Win</option><option value="place">Place (EW)</option><option value="loss">Loss</option><option value="void">Void</option><option value="nr">Non-Runner</option></select></div>'
          +'<div class="fg"><label>Returns (£)</label><input type="number" id="lbo-f-returns" step="0.01" min="0" placeholder="Auto-calculated"></div>'
        +'</div>'
        +'<div class="fg"><label>Post-Race Notes</label><textarea id="lbo-f-postnotes" placeholder="What happened? What did I learn?" style="min-height:52px"></textarea></div>'
      +'</div>'
    +'</div>'
    // Actions
    +'<div class="em-actions">'
      +'<button id="lbo-save-btn" data-mode="'+mode+'" class="em-save-btn" onclick="_lboSave()" style="background:'+solidCol+';color:#fff;">Log '+(mode==='virt'?'Virtual':'Real')+' Bet</button>'
      +'<button class="em-cancel-btn" onclick="_lboBackToChecklist()">← Back</button>'
    +'</div>'
    +'</div>';

  // Set source and trigger stake guide
  setTimeout(function(){
    const srcEl=document.getElementById('lbo-f-source');
    if(srcEl)srcEl.value=preSrc;
    _lboCalcStake();
  },50);

  overlay.style.display='block';
}

// Escape helper for HTML attribute values
function _escAttr(s){return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');}

// ─── Log a Bet overlay — ui-new ─────────────────────────────────────────────
// Same #lbo-f-* field ids as the old-UI form below, so _lboSave/_lboResChange/
// _lboApplyStake/_lboCalcStake all work unchanged — only the markup and the
// pickers (chips + hidden inputs instead of <select>) differ.
function _nuRenderLogbetOverlay(mode, prefill){
  const overlay=document.getElementById('logbet-overlay');
  const hdrEl=document.getElementById('lbo-header');
  if(hdrEl)hdrEl.style.display='none';
  overlay.style.background='var(--nu-bg)';
  overlay.style.color='#fff';

  const isVirt=mode==='virt';
  const bfs=(prefill&&prefill.source)?prefill:({});
  const preSrc=bfs.source==='tip'?(bfs.tipSource||'Own Form Study'):'Own Form Study';
  const saved=(D.settings&&D.settings.sources&&D.settings.sources.length)?D.settings.sources:[];
  const savedLabels=saved.map(function(s){return typeof s==='object'?s.label:s;});
  const allSources=['Own Form Study'].concat(canSeeModel()?['Model']:[],savedLabels.filter(function(s){return !/^own form study$/i.test(s)&&s!=='Model'&&s!=='The Puzzler';}));
  if(preSrc&&allSources.indexOf(preSrc)===-1)allSources.push(preSrc);

  function chip(group,value,label,selected){
    return '<button type="button" class="nu-auth-chip'+(selected?' on':'')+'" data-lbo-group="'+group+'" data-value="'+_escAttr(String(value))+'">'+_escAttr(label)+'</button>';
  }

  const pf=prefill||{};
  const tgt=document.getElementById('lbo-content');
  if(!tgt)return;
  const field=function(id,label,value,attrs){return'<div class="nu-auth-field"><label class="nu-auth-label" for="lbo-f-'+id+'">'+label+'</label><input id="lbo-f-'+id+'" class="nu-auth-input" type="text" autocomplete="off" value="'+_escAttr(value||'')+'" '+(attrs||'')+'></div>';};
  const block=function(label,group,opts,sel){return'<div role="group" aria-label="'+label+'"><div class="nu-auth-label">'+label+'</div><div class="nu-lbo-chiprow">'+opts.map(function(o){return chip(group,o[0],o[1],o[0]===sel);}).join('')+'</div><input type="hidden" id="lbo-f-'+group+'" value="'+_escAttr(sel)+'"></div>';};
  const known=!!(pf.horse&&pf.course);
  const sub=[[pf.time,pf.course].filter(Boolean).join(' '),pf.jockey,pf.trainer].filter(Boolean).map(_escAttr).join(', ');
  tgt.style.padding='0';
  window._lboMode=isVirt?'virt':'real';
  const seg=function(label,group,opts,sel){return'<div role="group" aria-label="'+label+'" class="nu-slip-seg">'+opts.map(function(o){return'<button type="button" class="nu-slip-seg-btn'+(o[0]===sel?' on':'')+'" aria-pressed="'+(o[0]===sel)+'" data-lbo-group="'+group+'" data-value="'+o[0]+'">'+o[1]+'</button>';}).join('')+'</div><input type="hidden" id="lbo-f-'+group+'" value="'+sel+'">';};
  tgt.innerHTML=
    '<div class="nu-lbo-screen nu-slip"><div class="nu-lbo-wrap">'
      +'<div class="nu-lbo-topbar">'
        +'<button class="nu-auth-back" onclick="closeLogbetOverlay()">'+_NU_BF_BACK+'Cancel</button>'
        +'<div role="group" aria-label="Real or virtual" class="nu-slip-mode">'
          +'<button type="button" id="lbo-mode-real" aria-pressed="'+!isVirt+'" class="'+(!isVirt?'on':'')+'" onclick="_nuLboMode(\'real\')">Real</button>'
          +'<button type="button" id="lbo-mode-virt" aria-pressed="'+isVirt+'" class="'+(isVirt?'on':'')+'" onclick="_nuLboMode(\'virt\')">Virtual</button>'
        +'</div>'
      +'</div>'
      +(pf.horse?'<div class="nu-slip-head">'+betSilkImg({horse:pf.horse,date:pf.date||td()})+'<div><h1>'+_escAttr(pf.horse)+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div>'
          +(known?'<button type="button" class="nu-slip-change" aria-expanded="false" aria-label="Change race details" onclick="_nuLboToggle(this,\'lbo-race\')">Change</button>':'')+'</div>'
        :'<h1 class="nu-lbo-title">Log a bet</h1>')
      +'<div id="lbo-ran"></div>'
      +'<div id="lbo-race" class="nu-lbo-fold"'+(known?' style="display:none;"':'')+'>'
        +field('horse','Horse',pf.horse)
        +'<div class="nu-lbo-grid2">'+field('track','Track',pf.course)+field('time','Time',pf.time)+field('jockey','Jockey',pf.jockey)+field('trainer','Trainer',pf.trainer)+'</div>'
      +'</div>'
      // The slip: only what you have to touch
      +'<div class="nu-slip-card">'
        +'<div class="nu-lbo-grid2">'
          +'<div class="nu-auth-field"><label class="nu-auth-label" for="lbo-f-odds">Price taken</label><input id="lbo-f-odds" class="nu-auth-input nu-slip-big" type="text" autocomplete="off" placeholder="5/1" value="'+_escAttr(pf.odds||'')+'" oninput="_nuLboPriceOwn();_lboResChange();_nuLboSummary()"></div>'
          +'<div class="nu-auth-field"><label class="nu-auth-label" for="lbo-f-stake">Stake</label><div class="nu-lbo-money"><input id="lbo-f-stake" class="nu-auth-input nu-slip-big" type="number" inputmode="decimal" step="0.5" min="0" oninput="_lboResChange();_lboCalcStake();_nuLboSummary()"></div></div>'
        +'</div>'
        +(pf.odds&&pf.oddsFc?'<p id="lbo-fc-note" class="nu-slip-fc">Forecast price. Change it to what you got.</p>':'')
        +'<div id="lbo-stake-btns" class="nu-slip-stakes" role="group" aria-label="Quick stakes"></div>'
        +'<button type="button" id="lbo-stake-guide" class="nu-lbo-guide" onclick="_lboApplyStake()" style="display:none;"></button>'
        +seg('Bet type','type',[['win','Win'],['ew','Each way'],['place','Place']],'win')
        +'<div><div class="nu-slip-conf"><span>How sure are you?</span><b id="lbo-conf-word">Solid</b></div>'
          +'<div role="group" aria-label="How sure are you?" class="nu-slip-seg five">'+_LBO_CONF.map(function(w,i){return'<button type="button" class="nu-slip-seg-btn'+(i===2?' on':'')+'" aria-pressed="'+(i===2)+'" aria-label="'+(i+1)+', '+w+'" data-lbo-group="conf" data-value="'+(i+1)+'">'+(i+1)+'</button>';}).join('')+'</div>'
          +'<input type="hidden" id="lbo-f-conf" value="3"></div>'
        +'<div class="nu-slip-ret"><span>Returns if it wins</span><strong id="lbo-retlive">£0</strong></div>'
      +'</div>'
      // Everything else, folded into one row
      +'<button type="button" id="lbo-more-btn" class="nu-slip-more" aria-expanded="false" aria-controls="lbo-more" onclick="_nuLboToggle(this,\'lbo-more\')"><span><b>Add detail</b><span id="lbo-more-sum"></span></span><span aria-hidden="true" class="nu-slip-chev">›</span></button>'
      +'<div id="lbo-more" class="nu-lbo-fold" style="display:none;">'
      +'<div id="lbo-src">'+block('Whose pick is it?','source',allSources.map(function(s){return[s,s==='Own Form Study'?'Mine':srcName(s)];}),preSrc)
          .replace('</div><input type="hidden"','<button type="button" class="nu-auth-chip" aria-expanded="false" onclick="ckNewSource(this)">Someone else</button></div><input type="hidden"')
        +'<form id="lbo-newsrc" class="nu-bf-new" style="display:none;" onsubmit="ckAddSource();return false"><div><input id="lbo-newsrc-in" class="nu-auth-input" type="text" autocomplete="off" aria-label="Name of the tipster or paper" placeholder="Name of the tipster or paper"><button class="nu-btn nu-btn-outline-accent2">Add</button></div></form></div>'
      +'<div id="lbo-checks"></div>'
      +'<div role="group" aria-label="Why this horse?" class="nu-ck-why" data-for="lbo-f-prenotes"><label class="nu-auth-label" for="lbo-f-prenotes">Why this horse?</label><div class="nu-lbo-chiprow">'
        +CK_WHY.map(function(w){return'<button type="button" class="nu-auth-chip" aria-pressed="false" data-w="'+w+'" onclick="_rvReasonTap(this)">'+w+'</button>';}).join('')
        +'</div><textarea id="lbo-f-prenotes" class="nu-auth-textarea" placeholder="Anything else (optional)"></textarea></div>'
      +'<div id="lbo-already"><button class="nu-st-link" aria-expanded="false" onclick="_nuLboToggle(this,\'lbo-settle\')">Already run? Add the result</button>'
        +'<div id="lbo-settle" class="nu-lbo-fold" style="display:none;">'
          +block('Result','result',[['pending','Not yet'],['win','Won'],['place','Placed'],['loss','Lost'],['void','Void'],['nr','Non-runner']],'pending')
          +'<div class="nu-auth-field"><label class="nu-auth-label" for="lbo-f-returns">Returns</label><div class="nu-lbo-money"><input id="lbo-f-returns" class="nu-auth-input" type="number" inputmode="decimal" step="0.01" min="0" placeholder="Worked out for you"></div></div>'
          +'<div class="nu-auth-field"><label class="nu-auth-label" for="lbo-f-postnotes">What happened?</label><textarea id="lbo-f-postnotes" class="nu-auth-textarea" placeholder="Optional"></textarea></div>'
        +'</div></div>'
      +'</div>'
    +'</div></div>'
    +'<div class="nu-bf-foot"><div class="nu-bf-foot-in"><div id="lbo-err" role="alert"></div>'
      +'<button id="lbo-save-btn" data-mode="'+(isVirt?'virt':'real')+'" class="nu-btn nu-btn-solid-accent" style="width:100%;" onclick="_lboSave(window._lboMode)">Log bet</button>'
    +'</div></div>';

  window._lboConfOwn=false;
  tgt.querySelectorAll('[data-lbo-group]').forEach(function(btn){
    btn.addEventListener('click',function(){
      if(btn.getAttribute('data-lbo-group')==='conf')window._lboConfOwn=true;
      _nuLboSetChip(btn.getAttribute('data-lbo-group'),btn.getAttribute('data-value'));
    });
  });

  // A different horse or race needs its own checks and result
  ['horse','track','time'].forEach(function(k){document.getElementById('lbo-f-'+k).addEventListener('change',function(){ckRan(true);ckDraw();});});
  ckStart();ckRan(true);
  _lboCalcStake();
  _nuLboSummary();
  tgt.querySelectorAll('#lbo-more .nu-auth-chip,#lbo-more textarea').forEach(function(el){el.addEventListener(el.tagName==='TEXTAREA'?'input':'click',function(){setTimeout(_nuLboSummary,0);});});
  overlay.style.display='block';
  overlay.scrollTop=0;
}
// ── Log a bet, quick slip (27 Dec 2026): Real/Virtual sits at the top, the
// money is one yellow card with quick stakes, and whose pick / confidence /
// reasons / result fold into "Add detail", whose line says what's set.
function _nuLboMode(m){
  window._lboMode=m;
  const b=document.getElementById('lbo-save-btn');
  if(b)b.setAttribute('data-mode',m);
  ['real','virt'].forEach(function(k){
    const el=document.getElementById('lbo-mode-'+k);
    if(el){el.classList.toggle('on',k===m);el.setAttribute('aria-pressed',k===m);}
  });
  _lboCalcStake();_nuLboSummary();
}
// Typing a price means it's no longer the forecast
function _nuLboPriceOwn(){const n=document.getElementById('lbo-fc-note');if(n)n.remove();}
function _nuLboCash(v){return'£'+(Math.round(v*100)/100).toFixed(2).replace(/\.00$/,'');}
// ── Stakes you really use (28 Dec 2026) ──
// Your usual stake, from the last 50 bets you logged yourself. An each-way
// stake is the total, so half of it is compared with a win bet's stake.
// null until there are 10 to go on; then the point value's guide is used.
const _LBO_CONF=['Speculative','Interested','Solid','Strong','Best bet'];
function _lboHabit(){
  const all=(window._lboMode==='virt'?getVBank().bets:D.bets)||[];
  const at=function(b){return String(b.date||'')+String(+new Date(b.createdAt||0)||0).padStart(15,'0');};
  const mine=all.filter(function(b){return b.source!=='Model'&&parseFloat(b.stake)>0;}).sort(function(a,b){return at(a)<at(b)?1:-1;}).slice(0,50);
  if(mine.length<10)return null;
  const ew=(document.getElementById('lbo-f-type')||{}).value==='ew';
  // Most used first; on a tie, the one given, then the smaller
  const rank=function(list,first){
    const n={};list.forEach(function(v){n[v]=(n[v]||0)+1;});
    return Object.keys(n).map(Number).sort(function(a,b){return n[b]-n[a]||(b===first)-(a===first)||a-b;});
  };
  const part=function(b){return b.betType==='ew'?b.stake/2:+b.stake;};
  const parts=rank(mine.map(part)),usual=parts[0],k=ew?2:1;
  const same=mine.filter(function(b){return(b.betType==='ew')===ew;}).map(function(b){return+b.stake;});
  const top=same.length>=5?rank(same,usual*k):parts.map(function(p){return p*k;});
  const btns=[...new Set(top.concat([usual*k,usual*k/2,usual*k*2]))].slice(0,3).sort(function(a,b){return a-b;});
  return{usual:usual,ew:ew,top:top[0],btns:btns};
}
// How sure you are, going by the stake, until you pick one yourself
function _lboAutoConf(){
  const hid=document.getElementById('lbo-f-conf'),w=document.getElementById('lbo-conf-word');
  if(!hid||!w)return;
  const h=_lboHabit(),stake=parseFloat((document.getElementById('lbo-f-stake')||{}).value)||0;
  if(h&&!window._lboConfOwn){
    const r=stake?(h.ew?stake/2:stake)/h.usual:1;
    const v=r<=.4?'1':r<.9?'2':r<=1.1?'3':r<1.6?'4':'5';
    hid.value=v;
    document.querySelectorAll('[data-lbo-group="conf"]').forEach(function(b){const on=b.dataset.value===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  }
  w.textContent=_LBO_CONF[hid.value-1]+(h&&stake&&!window._lboConfOwn?', from your stake':'');
}
function _nuLboStakeBtns(suggested){
  const box=document.getElementById('lbo-stake-btns');
  if(!box)return;
  const g=suggested>0?suggested:10;
  const h=_lboHabit();
  const opts=h?h.btns.map(function(v){return[v,v===h.top];}):[[g/2,false],[g,suggested>0],[g*2,false]];
  const cur=parseFloat((document.getElementById('lbo-f-stake')||{}).value)||0;
  box.innerHTML=opts.map(function(o){
    const v=h?o[0]:Math.round(o[0]*2)/2, on=Math.abs(cur-v)<.005;
    return'<button type="button" class="nu-slip-stake'+(o[1]?' guide':'')+(on?' on':'')+'" aria-pressed="'+on+'" onclick="_nuLboSetStake('+v+')">'+_nuLboCash(v)+(o[1]?' <span>'+(h?'usual':'guide')+'</span>':'')+'</button>';
  }).join('');
}
function _nuLboSetStake(v){
  const el=document.getElementById('lbo-f-stake');
  if(!el)return;
  el.value=v;
  _lboResChange();_lboCalcStake();_nuLboSummary();
}
function _nuLboSummary(){
  const val=function(id,d){return(document.getElementById('lbo-f-'+id)||{value:d}).value;};
  const stake=parseFloat(val('stake',0))||0, od=fo(val('odds','').trim()), bt=val('type','win');
  const ret=document.getElementById('lbo-retlive');
  if(ret){
    // What comes back if it wins. Each-way stakes are the total outlay, so
    // calcReturns works out both parts with the race's place terms.
    const win=stake>0&&od>1?calcReturns('win',stake,od,bt,typeof ckTerms==='function'?ckTerms():''):0;
    ret.textContent=_nuLboCash(win||0);
    ret.parentNode.style.display=bt==='place'?'none':'';
  }
  const sum=document.getElementById('lbo-more-sum');
  if(sum){
    const src=val('source','Own Form Study');
    const why=document.querySelectorAll('#lbo-more .nu-ck-why [aria-pressed="true"]').length;
    const note=val('prenotes','').trim();
    const res=val('result','pending');
    const bits=[src==='Own Form Study'?'Mine':srcName(src),why?why+' reason'+(why>1?'s':''):(note?'note added':'no reasons yet')];
    if(res&&res!=='pending')bits.push('result added');
    sum.textContent=bits.join(' · ');
  }
  const b=document.getElementById('lbo-save-btn');
  if(b){
    const kind={win:'win',ew:'each-way',place:'place'}[bt]||'';
    b.textContent='Log '+(stake>0?_nuLboCash(stake)+' ':'')+(window._lboMode==='virt'?'virtual ':'')+kind+' bet';
  }
  _nuLboStakeBtns(window._lboSuggested||0);
  _lboAutoConf();
}
function _nuLboToggle(btn,id){
  const el=document.getElementById(id),open=el.style.display==='none';
  el.style.display=open?'':'none';
  btn.setAttribute('aria-expanded',open);
}
function _lboError(msg,id){
  const el=document.getElementById('lbo-err');
  if(!el||!document.body.classList.contains('ui-new')){alert(msg);return;}
  el.textContent=msg;
  const f=document.getElementById('lbo-f-'+id);
  if(id==='horse')document.getElementById('lbo-race').style.display='';
  if(f){f.focus();f.addEventListener('input',function(){el.textContent='';},{once:true});}
}

function _nuLboSetChip(group,value){
  const hid=document.getElementById('lbo-f-'+group);
  if(hid)hid.value=value;
  document.querySelectorAll('[data-lbo-group="'+group+'"]').forEach(function(b){
    const on=b.getAttribute('data-value')===value;
    b.classList.toggle('on',on);
    if(b.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',on);
  });
  if(group==='conf')_lboCalcStake();
  if(group==='type'){_lboResChange();_lboCalcStake();ckRan();}
  if(group==='result')_lboResChange();
  if(group==='source')ckDraw();
  if(typeof _nuLboSummary==='function')_nuLboSummary();
}

// Stake guide — mirrors calcStakeGuide() in utils.js but uses lbo-f-* field IDs
function _lboCalcStake(){
  const guideEl=document.getElementById('lbo-stake-guide');
  if(!guideEl)return;
  const isNew=document.body.classList.contains('ui-new');
  const conf=parseInt((document.getElementById('lbo-f-conf')||{value:'3'}).value)||3;
  const betType=(document.getElementById('lbo-f-type')||{value:'win'}).value;
  const stakeEl=document.getElementById('lbo-f-stake');
  const pv=typeof getPointValue==='function'?getPointValue():parseFloat((D.settings&&D.settings.pointValue)||5);
  const CONF_PTS_LOCAL=[1,1.5,2,2.5,3];
  const pts=CONF_PTS_LOCAL[conf-1]||2;
  const isEW=betType==='ew';
  const suggested=parseFloat((pts*pv).toFixed(2));
  const current=parseFloat(stakeEl&&stakeEl.value)||0;
  const _sb=document.getElementById('lbo-save-btn');
  const mode=(_sb&&_sb.getAttribute('data-mode'))||window._lboMode||'real';

  // Once your own stakes are known the point guide isn't needed
  if(isNew&&_lboHabit()){
    window._lboSuggested=0;
    _nuLboStakeBtns(0);
    guideEl.style.display=isEW&&current?'flex':'none';
    guideEl.disabled=true;
    guideEl.innerHTML='<span>That’s £'+(current/2).toFixed(2).replace(/\.00$/,'')+' each way</span>';
    return;
  }
  guideEl.disabled=false;
  if(!pv||pv<=0){
    if(isNew){guideEl.style.display='none';return;}
    guideEl.style.display='block';
    guideEl.innerHTML='<div style="font-size:12px;color:var(--gld);">⚠️ Set your point value in Settings → Staking Plan.</div>';
    return;
  }

  if(isNew){
    window._lboSuggested=suggested;
    if(typeof _nuLboStakeBtns==='function')_nuLboStakeBtns(suggested);
    const cash=function(v){return'£'+v.toFixed(2).replace(/\.00$/,'');};
    const same=Math.abs(current-suggested)<.005;
    guideEl.style.display='flex';
    guideEl.innerHTML='<span>'+(isEW&&current&&!same?'Your stake covers both parts, '+cash(current/2)+' each way. ':'')+'Suggested '+cash(suggested)+(isEW?', '+cash(suggested/2)+' each way':'')+', '+pts+' point'+(pts===1?'':'s')+'</span>'+(same?'':'<strong>Use '+cash(suggested)+'</strong>');
    return;
  }

  const accentCol=mode==='virt'?'#ea580c':'#60a5fa';
  let html='<div style="display:flex;justify-content:space-between;align-items:center;">'
    +'<div>'
      +'<div style="font-family:var(--font);font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);margin-bottom:2px;">Suggested Stake</div>'
      +'<div style="font-family:monospace;font-size:20px;font-weight:700;color:'+accentCol+';">£'+suggested.toFixed(2)+'</div>'
      +'<div style="font-size:10px;color:var(--mut);margin-top:1px;">'+pts+'pt × £'+pv.toFixed(2)+'/pt'+(isEW?' · EW (£'+(suggested/2).toFixed(2)+' each leg)':'')+'</div>'
    +'</div>'
    +'<div style="text-align:right;">';
  if(current&&current!==suggested){
    const diffPts=(current/pv).toFixed(2);
    html+='<div style="font-size:11px;color:var(--mut);">Your entry: £'+current.toFixed(2)+'</div>'
      +'<div style="font-size:10px;color:var(--mut);">('+diffPts+'pts)</div>';
  } else {
    html+='<div style="font-size:11px;color:'+accentCol+';">Tap to apply →</div>';
  }
  html+='</div></div>';
  guideEl.innerHTML=html;
  guideEl.style.display='block';
  guideEl.style.borderColor=mode==='virt'?'rgba(234,88,12,.3)':'rgba(96,165,250,.25)';
  guideEl.style.background=mode==='virt'?'rgba(234,88,12,.08)':'rgba(96,165,250,.08)';
}

function _lboApplyStake(){
  const conf=parseInt((document.getElementById('lbo-f-conf')||{value:'3'}).value)||3;
  const pv=typeof getPointValue==='function'?getPointValue():parseFloat((D.settings&&D.settings.pointValue)||5);
  const CONF_PTS_LOCAL=[1,1.5,2,2.5,3];
  const pts=CONF_PTS_LOCAL[conf-1]||2;
  const suggested=parseFloat((pts*pv).toFixed(2));
  const stakeEl=document.getElementById('lbo-f-stake');
  if(stakeEl){stakeEl.value=suggested.toFixed(2);}
  _lboCalcStake();
  _lboResChange();
}

// Auto-calculate returns when result/odds/stake change
function _lboResChange(){
  const res=(document.getElementById('lbo-f-result')||{value:'pending'}).value;
  const odRaw=(document.getElementById('lbo-f-odds')||{value:''}).value.trim();
  const stake=parseFloat((document.getElementById('lbo-f-stake')||{value:0}).value)||0;
  const bt=(document.getElementById('lbo-f-type')||{value:'win'}).value;
  const retEl=document.getElementById('lbo-f-returns');
  if(!retEl)return;
  const od=fo(odRaw);
  if(res==='pending'||res==='void'||res==='nr'){retEl.value='';return;}
  if(stake>0&&od>=1){retEl.value=calcReturns(res,stake,od,bt,ckTerms());}
  _ckRanDraw();
}

// Save the new bet from the overlay form
function _lboSave(as){
  const horse=(document.getElementById('lbo-f-horse')||{value:''}).value.trim();
  const track=(document.getElementById('lbo-f-track')||{value:''}).value.trim();
  const time=(document.getElementById('lbo-f-time')||{value:''}).value.trim();
  const odRaw=(document.getElementById('lbo-f-odds')||{value:''}).value.trim();
  const stake=parseFloat((document.getElementById('lbo-f-stake')||{value:0}).value)||0;
  const bt=(document.getElementById('lbo-f-type')||{value:'win'}).value;
  const jockey=(document.getElementById('lbo-f-jockey')||{value:''}).value.trim();
  const trainer=(document.getElementById('lbo-f-trainer')||{value:''}).value.trim();
  const source=(document.getElementById('lbo-f-source')||{value:'Own Form Study'}).value;
  const conf=parseInt((document.getElementById('lbo-f-conf')||{value:'3'}).value)||3;
  const preNotes=(document.getElementById('lbo-f-prenotes')||{value:''}).value.trim();
  const result=(document.getElementById('lbo-f-result')||{value:'pending'}).value;
  const postNotes=(document.getElementById('lbo-f-postnotes')||{value:''}).value.trim();
  const od=fo(odRaw);
  if(!horse){_lboError('Enter a horse name.','horse');return;}
  if(!stake||stake<=0){_lboError('Enter your stake.','stake');return;}

  // Resolve mode: primary = data-mode attr baked into save button at render time; fallback = window._lboMode
  const _saveBtn=document.getElementById('lbo-save-btn');
  const mode=as||(_saveBtn&&_saveBtn.getAttribute('data-mode'))||window._lboMode||'real';
  const _limit=D.settings&&D.settings.dailyLimit?D.settings.dailyLimit:5;
  if(mode==='real'&&D.settings.betWarn!==false){
    const _today=D.bets.filter(function(b){return b.date===td();}).length;
    if(_today>=_limit&&!confirm('⚠️ You\'ve reached your daily limit of '+_limit+' bets. Log anyway?'))return;
  }

  const isNew=document.body.classList.contains('ui-new');
  const autoRet=calcReturns(result,stake,od,bt,isNew?ckTerms():'');
  const returns=parseFloat((document.getElementById('lbo-f-returns')||{value:0}).value)||autoRet;
  if(isNew){const c=ckCollect();_pendingCkScore=c.score;_pendingCkAnswers=c.answers;}

  const bet={
    id:gid(), date:td(), horse, track, time, jockey, trainer,
    odds:od, oddsDisplay:odRaw||String(od), stake, betType:bt,
    conf, source, notes:preNotes, postNotes,
    checklistScore:_pendingCkScore||0,
    checklistAnswers:Object.assign({},_pendingCkAnswers),
    result, returns, betBanked:false, createdAt:Date.now()
  };
  if(isNew&&_ckRan&&parseInt(_ckRan.pos))bet.finishPosition=parseInt(_ckRan.pos);
  _pendingCkScore=0; _pendingCkAnswers={};

  if(mode==='virt'){
    const vb=getVBank();
    // Deduct stake; add returns if already settled at log time
    vb.current=parseFloat((vb.current-stake).toFixed(2));
    if(result&&result!=='pending'&&result!=='nr'&&result!=='void'){
      vb.current=parseFloat((vb.current+returns).toFixed(2));
    }
    vb.bets=vb.bets||[];
    vb.bets.push(bet);
  } else {
    // Pre-deduct stake from real bank immediately (applyBankDelta handles this via betBanked flag)
    applyBankDelta(bet,null,0);
    D.bets.push(bet);
  }

  save();
  updHdr();
  if(typeof flashHdrBalance==='function')flashHdrBalance(mode, stake);
  refreshRacecardHighlights();
  // Close and navigate
  closeLogbetOverlay();
  renderToday();
  if(typeof renderVBMini==='function')renderVBMini();
  if(typeof renderRealBankMini==='function')renderRealBankMini();
}

function closeLogbetOverlay(){
  const overlay=document.getElementById('logbet-overlay');
  // Return log bet card to its hidden home
  const src=document.getElementById('c_LOGBET_OLD');
  const swShell=document.getElementById('sw-shell');
  if(src&&swShell){src.style.display='none';swShell.appendChild(src);}
  overlay.style.display='none';
  const cb=document.getElementById('lbo-close-bar');if(cb)cb.style.display='none';
  const prebetOv=document.getElementById('prebet-overlay');if(prebetOv)prebetOv.style.display='none';
  document.body.style.overflow='';
  _pendingRCBet=null;
  // Classic goes back to Racecards; the new design leaves you where you were
  if(!document.body.classList.contains('ui-new'))goTo(1);
}

function _lboBackToChecklist(){
  // Close the log bet overlay without navigating away
  const overlay=document.getElementById('logbet-overlay');
  if(overlay)overlay.style.display='none';
  const cb=document.getElementById('lbo-close-bar');if(cb)cb.style.display='none';
  const src=document.getElementById('c_LOGBET_OLD');
  const swShell=document.getElementById('sw-shell');
  if(src&&swShell){src.style.display='none';swShell.appendChild(src);}
  document.body.style.overflow='';
  // _betFlowClose() removed _bflow-ov from DOM — rebuild it then show checklist
  // openBetFlow recreates the shell; _betFlowShowChecklist then populates it
  if(typeof openBetFlow==='function'&&typeof _betFlowShowChecklist==='function'){
    const s=_betFlowState;
    openBetFlow(s.mode,s.horse,s.course,s.time,s.jockey,s.trainer,s.raceName);
    // openBetFlow shows source picker — skip it, go straight to checklist
    setTimeout(function(){
      if(s.source==='tip'&&s.tipSource){
        _flowActiveCKS=ckOldList('tip');
      } else {
        _flowActiveCKS=ckOldList('own');
      }
      _betFlowShowChecklist();
    },50);
  }
}


let rcSwResultsData = [], rcSwResultsView = 'time', rcSwResultsOpenCourse = '', rcSwResultsDesc = true, rcSwResultsFilter = 'all';
const _rcResTimeOpen = {}; // tracks which time-view result races are expanded

function rcSwToggleResTime(idx){
  _rcResTimeOpen[idx] = !_rcResTimeOpen[idx];
  const body = document.getElementById('rcrt-body-'+idx);
  const chev = document.getElementById('rcrt-chev-'+idx);
  if(body){ body.style.display = _rcResTimeOpen[idx] ? 'block' : 'none'; }
  if(chev){ chev.style.transform = _rcResTimeOpen[idx] ? 'rotate(90deg)' : ''; }
}

function _rcIsJumps(race){
  const type=String(race.type||race.race_type||'').trim();
  return /\bhurdles?\b|chase\b|\bnh\b|national hunt|\bjumps?\b/i.test(type||race.race_name||race.name||'');
}
// Look up OR for a horse name from today's racecard data
function rcGetOFR(horseName){
  const nl=(horseName||'').toLowerCase().trim();
  for(const race of rcSwCurrentRaces){
    for(const r of (race.runners||[])){
      if((r.horse||r.name||'').toLowerCase().trim()===nl){
        return r.ofr||r['or']||r.official_rating||r.officialRating||r.rpr||'';
      }
    }
  }
  return '';
}

// Classic Results page only; the new design shows results inside Races.
async function rcSwLoadResults(){
  const stEl=document.getElementById('sw-results-status');
  const listEl=document.getElementById('sw-results-list');
  const filterEl=document.getElementById('sw-results-filters');

  if(rcSwResultsData.length){ rcSwRenderResultsUI(); return; }

  if(stEl){ stEl.style.display='block'; stEl.textContent='Loading results\u2026'; }
  if(listEl) listEl.innerHTML='';
  if(filterEl) filterEl.style.display='none';

  try{
    rcSwResultsData=await callRacingAPIAll('results/today/free',{},'results');
    if(stEl) stEl.style.display='none';
    autoMatchBetResults(rcSwResultsData);
    if(!rcSwResultsData.length){
      if(listEl) listEl.innerHTML='<div class="rc-empty">No results yet today \u2014 check back after the first race.</div>';
      return;
    }
    rcSwResultsOpenCourse='';
    rcSwRenderResultsUI();
  }catch(e){
    if(stEl){ stEl.style.display='block'; stEl.textContent='\u26a0\ufe0f '+e.message; }
  }
}
// ── Latest result ticket (ui-new) ──────────────────────────────────────────
// Tops the results on Races the way the next race tops those to come: your latest race, who won it,
// how yours got on, and your day so far. No ticket until one of yours has run.
function _rcResTime(r){return r.off_time||r.off||r.time||'';}
function _rcResKey(r){return ((r.course||r.venue||'')+'_'+_rcResTime(r)).replace(/\W/g,'_');}
function _rcFinishText(pos){
  const code=String(pos||'').trim().toUpperCase();
  return({F:'fell',PU:'pulled up',P:'pulled up',UR:'unseated',U:'unseated',BD:'brought down',RO:'ran out',REF:'refused',R:'refused',SU:'slipped up',DSQ:'disqualified',D:'disqualified',B:'brought down',S:'slipped up',CO:'carried out',C:'carried out',RR:'refused to race',L:'left at the start',LFT:'left at the start',DNF:'did not finish'})[code]||ordinal(pos)||'';
}

// Everything of yours in a race: your own bets first, then tracked horses and
// league picks, then the model's bets. One line per horse.
function _rcYoursInResult(race){
  const today=race._past?race.date:td();
  const norm=function(s){return stripCountrySuffix(s||'').toLowerCase().trim();};
  const course=_rcValNormCourse(race.course||race.venue||'');
  const mine=function(b){return b.date===today&&(!b.track||_rcValNormCourse(b.track)===course);};
  const real=(D.bets||[]).filter(mine),virt=(getVBank().bets||[]).filter(mine);
  const picks=!race._past&&_rcFilterHorseNames('league')||new Set();
  const out=[];
  (race.runners||[]).forEach(function(r){
    const hn=norm(r.horse||r.name),pos=r.position||r.place||'';
    if(!hn)return;
    const has=function(b){return norm(b.horse)===hn;};
    const rb=real.filter(has),vb=virt.filter(has);
    const own=vb.filter(function(b){return !isModelPlacedBet(b,true);});
    const wl=getWL().find(function(w){return norm(w.horse)===hn;});
    const bets=rb.length?rb:own.length?own:vb;
    const model=!rb.length&&!own.length&&vb.length>0&&!wl&&!picks.has(hn);
    if(!bets.length&&!wl&&!picks.has(hn))return;
    out.push({horse:stripCountrySuffix(r.horse||r.name),pos:pos,wl:wl,bets:bets,virtual:!rb.length&&bets.length>0,
      who:model?'The Puzzler':'Yours',rank:rb.length?0:own.length?1:model?4:wl?2:3,runner:r});
  });
  return out.sort(function(a,b){return a.rank-b.rank;});
}

// Your settled bets today: real ones, else your virtual ones, else the model's
function _rcDayBets(){
  const today=td();
  const pick=function(bets,who){
    const done=bets.filter(function(b){return b.date===today&&b.result&&!['pending','void','nr'].includes(b.result);});
    if(!done.length)return null;
    const p=done.reduce(function(s,b){return s+(pnl(b)||0);},0);
    return{who:who,n:done.length,wins:done.filter(function(b){return b.result==='win'||b.result==='won';}).length,
      money:Math.abs(p)<.005?'level':(p>0?'up':'down')+' £'+Math.abs(p).toFixed(2)};
  };
  const v=getVBank().bets||[];
  return pick(D.bets||[],'real')
    ||pick(v.filter(function(b){return !isModelPlacedBet(b,true);}),'virtual')
    ||pick(v,'model');
}
function _rcDaySoFarText(){
  const d=_rcDayBets();
  return d?({real:'Today',virtual:'Virtual today',model:'The Puzzler today'})[d.who]+': '+d.wins+' winner'+(d.wins===1?'':'s')+' from '+d.n+' bet'+(d.n===1?'':'s')+', '+d.money+'.':'';
}
function _rcDayShortText(){
  const d=_rcDayBets();
  return d?({real:'You\'re ',virtual:'Virtual bets ',model:'The Puzzler is '})[d.who]+d.money:'';
}

// The last finished race you had something in: a bet, a tracked horse or a
// league pick. The model's bets don't count on their own.
function _rcLatestResult(){
  let best=null;
  _rcResults().forEach(function(r){
    if(!_rcHasResult(r))return;
    if(best&&cmpTime(_rcResTime(r),_rcResTime(best.race))<=0)return;
    const yours=_rcYoursInResult(r);
    if(yours.some(function(y){return y.who==='Yours';}))best={race:r,yours:yours};
  });
  return best;
}

// What one of yours did, and what it made
function _rcYoursLine(y){
  const settled=y.bets.filter(function(b){return b.result&&b.result!=='pending';});
  return{text:y.who+': '+_rcEsc(y.horse)+', '+_rcEsc(_rcFinishText(y.pos))+(y.virtual&&y.who!=='The Puzzler'?' (virtual)':''),
    money:!y.bets.length?'':settled.length<y.bets.length?'To settle':fmt(settled.reduce(function(s,b){return s+(pnl(b)||0);},0))};
}
function _rcReviewBtnHtml(race,y,cls,label){
  const reviewed=_rcReviewed(y.wl.id);
  return'<button class="'+cls+'" data-race="'+_rcEsc(_rcResKey(race))+'" data-horse="'+_rcEsc(y.wl.id)+'" onclick="_rcReviewResult(this.dataset.race,this.dataset.horse)">'+(label?_rcEsc(label)+(reviewed?', edit':''):reviewed?'Edit review':'Write review')+'</button>';
}

function _rcLatestResultHtml(){
  const L=_rcLatestResult();
  if(!L)return'';
  const race=L.race;
  const won=race.runners.filter(function(x){return parseInt(x.position||x.place)===1;});
  const names=won.map(function(x){return _rcEsc(stripCountrySuffix(x.horse||x.name||''));}).join(' and ');
  const sp=won.length===1?_rcEsc(won[0].sp||''):'';
  const line=function(left,right){return'<div class="nu-res-tk-line"><span>'+left+'</span>'+(right?'<b>'+right+'</b>':'')+'</div>';};
  const yours=L.yours.slice(0,3).map(function(y){
    const l=_rcYoursLine(y);
    return line(l.text,l.money);
  }).join('')+(L.yours.length>3?line('And '+(L.yours.length-3)+' more',''):'');
  const day=_rcDaySoFarText();
  const tracked=L.yours.find(function(y){return y.wl;});
  return'<div class="nu-rc-hero nu-res-tk" id="nu-res-ticket">'
    +'<div class="nu-rc-hero-top"><div class="nu-rc-hero-time">'+_rcEsc(_rcResTime(race))+'</div>'
      +'<div class="nu-rc-hero-course-wrap"><div class="nu-rc-hero-sub">Your latest result</div><div class="nu-rc-hero-course">'+_rcEsc(race.course||race.venue||'')+'</div></div></div>'
    +'<div class="nu-res-tk-won">'+line(names+(won.length>1?' dead-heated':' won'),sp)+'</div>'
    +'<div class="nu-ticket-divider"></div>'
    +yours
    +(day?'<div class="nu-res-tk-day">'+day+'</div>':'')
    +'<div class="nu-rc-hero-actions">'
      +'<button class="nu-rc-hero-btn nu-rc-hero-btn-dark" onclick="_rcSeeLatestResult()">See the race</button>'
      +(tracked?_rcReviewBtnHtml(race,tracked,'nu-rc-hero-btn nu-rc-hero-btn-outline'):'')
    +'</div></div>';
}

function _rcSeeLatestResult(){
  const L=_rcLatestResult();
  if(L)rcOpenRaceAt(L.race.course||L.race.venue||'',_rcResTime(L.race));
}

function _rcReviewResult(raceKey,wlId){
  const race=_rcResults().find(function(r){return _rcResKey(r)===raceKey;});
  const y=race&&_rcYoursInResult(race).find(function(x){return x.wl&&String(x.wl.id)===wlId;});
  if(!y)return;
  const done=_wlReviewFor(y.wl.id,td());
  if(done){openWLEditReview(done.id);return;}
  const n=parseInt(y.pos),size=race.runners.length;
  const places=parseInt(race.each_way_places||race.num_places||race.places||0)||(size>=16?4:size>=8?3:size>=5?2:1);
  const result=n===1?'win':n<=places?'place':'unplaced';
  const r=y.runner;
  openWLPostRaceReview(y.wl.id,y.wl.horse,race.course||race.venue||'',_rcResTime(race),race.race_name||race.name||'',
    formatDist(race.distance_f||race.distance_round||race.distance||race.dist||''),race.going||'',String(race.race_class||race.class||''),
    result,String(y.pos||''),String(r.ovr_btn||r.btn||r.distance_beaten||r.beaten||''),r.sp||'');
}

function rcSwRenderResultsUI(){
  const filterEl = document.getElementById('sw-results-filters');
  if(!filterEl) return;

  const onT = rcSwResultsView==='time';
  filterEl.style.display = 'block';
  filterEl.innerHTML =
      '<div style="margin-bottom:'+(onT?'6':'0')+'px;">'
      + '<div class="rc-view-tog" style="width:100%;margin-bottom:0;">'
      + '<button class="rc-view-btn '+(onT?'on':'off')+'" onclick="rcSwResultsView=\'time\';rcSwRenderResultsUI();">Time</button>'
      + '<button class="rc-view-btn '+(!onT?'on':'off')+'" onclick="rcSwResultsView=\'course\';rcSwResultsOpenCourse=\'\';rcSwRenderResultsUI();">Course</button>'
      + '</div>'
      + '</div>'
      + (onT?'<div style="margin-bottom:8px;"><button onclick="rcSwResultsDesc=!rcSwResultsDesc;rcSwRenderResultsUI();" style="background:none;border:1px solid var(--bdr);border-radius:8px;padding:5px 12px;font-size:11px;font-weight:700;color:var(--mut);cursor:pointer;white-space:nowrap;">'+(rcSwResultsDesc?'↓ Latest first':'↑ Earliest first')+'</button></div>':'')
      + _rcFilterPillsHtml(rcSwResultsFilter,'rcSwResultsFilter','rcSwRenderResultsUI');

  const listEl = document.getElementById('sw-results-list');
  if(!listEl) return;

  if(rcSwResultsView === 'time'){
    rcSwRenderResultsTime(listEl);
  } else {
    rcSwRenderResultsCourse(listEl);
  }
}

// One result as a white card. inMeet: under its own heading on a course's page;
// otherwise in the list on All, where the top opens the race.
const _RC_CHEV='<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M9 5l7 7-7 7"/></svg>';
function _rcResFacts(race){
  const c=String(race.race_class||race.class||'').trim().replace(/^class\s*/i,'');
  return [c?'Class '+c:'',formatDist(race.distance_f||race.distance_round||race.distance||race.dist||race.distance_furlongs||race.distance_yards||''),race.going||''].filter(Boolean).join(', ');
}
function _rcResultHtml(race,course,hasCard){
  const mine=_rcYoursInResult(race).filter(function(y){return y.wl;});
  const done=mine.every(function(y){return _rcReviewed(y.wl.id);});
  const review=!mine.length?'':mine.length===1?_rcReviewBtnHtml(race,mine[0],'nu-btn nu-btn-solid-accent')
    :'<button class="nu-btn nu-btn-solid-accent" aria-expanded="false" onclick="_rcPickReview(this)">'+(done?'Edit review':'Write review')+'</button>';
  const card=hasCard?'<button class="nu-btn nu-res-full" onclick="rcToggleFullCard()">Full racecard</button>':'';
  return _rcResultCardHtml(race,course,true)
    +(review||card?'<div class="nu-res-btns'+(review&&card?' two':'')+'">'+review+card+'</div>':'')
    +(mine.length>1?'<div class="nu-res-which" hidden><div class="nu-res-also">Which horse?</div>'+mine.map(function(y){
        return _rcReviewBtnHtml(race,y,'nu-btn nu-res-full',y.horse);
      }).join('')+'</div>':'');
}
function _rcPickReview(btn){
  const box=btn.parentElement.nextElementSibling;
  box.hidden=!box.hidden;
  btn.setAttribute('aria-expanded',String(!box.hidden));
  if(!box.hidden)box.scrollIntoView({block:'end'}); // it opens under the bottom bar otherwise
}
function _rcReviewed(id){return (D.reviews||[]).some(function(r){return r.profileId===id&&r.date===td();});}
// What you had on it, in words. Yellow rows are the ones you put money or a league pick on.
function _rcStakeText(y){
  if(!y)return'';
  if(!y.bets.length)return (_rcFilterHorseNames('league')||new Set()).has(y.horse.toLowerCase().trim())?'Your league pick':'';
  return (y.who==='The Puzzler'?'The Puzzler’s bet':y.virtual?'Your virtual bet':'Your bet')+', '+(_rcYoursLine(y).money==='To settle'?'to settle':_rcYoursLine(y).money);
}
function _rcResultCardHtml(race,course,inMeet){
  const time=_rcResTime(race)||'—',name=race.race_name||race.name||'Race';
  const yours=_rcYoursInResult(race),runners=race.runners||[],places=race._past?runners:runners.slice(0,5);
  const late=yours.filter(function(y){return !places.includes(y.runner);}).sort(function(a,b){return runners.indexOf(a.runner)-runners.indexOf(b.runner);});
  const esc=function(s){return(s+'').replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'&quot;');};
  const raceClass=String(race.race_class||race.class||'').trim().replace(/^class\s*/i,'');
  const row=function(r,i){
    const pos=r.position||r.place||(i+1),num=parseInt(pos)>0;
    const horse=stripCountrySuffix(r.horse||r.name||'—'),jock=r.jockey||'',trainer=r.trainer||'';
    const ofr=r.ofr||r['or']||r.official_rating||r.officialRating||r.rpr||rcGetOFR(horse)||'';
    const y=yours.find(function(x){return x.runner===r;}),line=_rcStakeText(y),silk=_rcSilkSrc(r);
    const away=parseInt(pos)>1?parseFloat(r.ovr_btn||r.btn):0;
    const ran=away>0?'Beaten '+formatBeatenDistance(away).replace(/^(nose|head|neck)$/,'a $1').replace('short-head','a short head').replace(/ ?1\/4/,'\u00bc').replace(/ ?1\/2/,'\u00bd').replace(/ ?3\/4/,'\u00be'):'';
    // Each name stays whole, so a long line breaks between jockey and trainer
    const who=[num?'':pos==='-'?'No finishing position':_rcFinishText(pos).replace(/^./,function(c){return c.toUpperCase();}),jock,trainer].filter(Boolean);
    const size=parseInt(pos)===1?' style="font-size:'+_vsFit(horse,Math.min(window.innerWidth,480)-190,inMeet?40:30)+'px"':'';
    const btn=y&&y.wl
      ?'<button class="nu-res-act on" aria-label="Open '+_rcEsc(horse)+'’s profile" onclick="window._wlProfileSource=\'racecards\';openWLProfile(\''+esc(y.wl.id)+'\')">Profile</button>'
      :'<button class="nu-res-act" aria-label="Track '+_rcEsc(horse)+'" onclick="rcAddToWatchlist(\''+[horse,course,jock,trainer,name,ofr,race.going||race.going_description||'',time,race.date||td(),race.distance_f||race.distance_round||race.distance||race.dist||'',pos==='-'?'':pos,raceClass,r.silk_url||r.silk||'',r.age||''].map(esc).join('\',\'')+'\')">Track</button>';
    return '<div class="nu-res-row'+(parseInt(pos)===1?' won':'')+(line&&y.who!=='The Puzzler'?' yours':'')+'">'
      +'<div class="nu-res-lead"><span class="nu-res-pos">'+(num?ordinal(pos):_rcEsc(pos))+'</span>'
      +(silk?'<img class="nu-res-silk" src="'+silk+'" alt="" loading="lazy" onerror="this.remove()">':'')+'</div>'
      +'<div class="nu-res-main"><div class="nu-res-name"'+size+'>'+_rcEsc(horse)+'</div>'
        +'<div class="nu-res-sub">'+who.map(function(t,k){return'<span>'+_rcEsc(t)+(k<who.length-1?',':'')+'</span>';}).join(' ')+'</div>'
        +(ran?'<div class="nu-res-ran">'+_rcEsc(ran)+'</div>':'')
        +(line?'<div class="nu-res-bet">'+line+'</div>':'')
        +(inMeet&&y&&r.comment?'<div class="nu-res-say">'+_rcEsc(r.comment)+'</div>':'') // how your own horses ran
      +'</div><div class="nu-res-side">'+(r.sp?'<span class="nu-res-sp">'+_rcEsc(r.sp)+'</span>':'')+btn+'</div></div>';
  };
  return (inMeet?'':'<button class="nu-res-hdr nu-res-open" data-course="'+_rcEsc(course)+'" data-time="'+_rcEsc(time)+'" onclick="rcOpenRaceAt(this.dataset.course,this.dataset.time)"><span class="nu-res-time">'+_rcEsc(time)+'</span><span class="nu-res-hdr-main"><span class="nu-res-course">'+_rcEsc(course)+'</span><span class="nu-res-info">'+_rcEsc(_rcResFacts(race)||name)+'</span></span>'+_RC_CHEV+'</button>')
    +'<div class="nu-res-card'+(inMeet?' big':'')+'">'+places.map(row).join('')
    +(late.length?'<div class="nu-res-also">'+(late.every(function(y){return y.who==='Yours';})?'Also yours':'Further back')+'</div>'+late.map(function(y){return row(y.runner,runners.indexOf(y.runner));}).join(''):'')
  +'</div>';
}

// Classic Results page
function rcSwRaceCard(race, course){
  const time = race.off_time||race.off||race.time||'—';
  const name = race.race_name||race.name||'Race';
  const places = (race.runners||[]).slice(0,5);
  // Named "todayBets" but never actually filtered by date — matched a bet
  // on a horse from any past date, so a horse backed once kept showing the
  // bet badge on every later unrelated run. Scope to this specific race's
  // date (results aren't always for today — you can browse an older day).
  const resultDate=race.date||td();
  const todayBets=[...D.bets,...((D.vBank&&D.vBank.bets)||[])].filter(function(b){return b.date===resultDate;});
  const esc = function(s){return(s+'').replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'&quot;');};
  return '<div class="rc-race-block">'
    + '<div class="rc-race-hdr" >'
      + '<div class="rc-race-hdr-left">'
        + '<div class="rc-race-time">'+time+'</div>'
        + '<div class="rc-race-name">'+name+'</div>'
      + '</div>'
      + '<span class="rc-race-count">'+places.length+' shown</span>'
    + '</div>'
    + (function(){
        var _raceClass=String(race.race_class||race.class||'').trim().replace(/^class\s*/i,'');
        var _g=race.going||'';
        var _d=formatDist(race.distance_f||race.distance_round||race.distance||race.dist||race.distance_furlongs||race.distance_yards||'');
        var _p=race.prize||race.total_prize_money||'';
        var _wt=race.win_time||race.winning_time||'';
        const items=[
          _g?{lbl:'Going',val:_g}:null,
          _d?{lbl:'Distance',val:_d}:null,
          _raceClass?{lbl:'Class',val:'Class '+_raceClass}:null,
          _p?{lbl:'Prize',val:_p}:null,
          _wt?{lbl:'Time',val:_wt}:null,
        ].filter(Boolean);
        return items.length?'<div class="rc-info-bar">'+items.map(function(it){return'<div class="rc-info-item"><div class="rc-info-lbl">'+it.lbl+'</div><div class="rc-info-val">'+it.val+'</div></div>';}).join('')+'</div>':'';
      }())
    + places.map(function(r,i){
        const pos = r.position||r.place||(i+1);
        const horse = stripCountrySuffix(r.horse||r.name||'—');
        const jock = r.jockey||'';
        const trainer = r.trainer||'';
        const sp = r.sp||'';
        const ofr = r.ofr||r['or']||r.official_rating||r.officialRating||r.rpr||rcGetOFR(horse)||'';
        const posClass = pos==1?'rc-pos-1':pos==2?'rc-pos-2':pos==3?'rc-pos-3':'rc-pos-n';
        const hn = horse.toLowerCase().trim();
        const myBet = todayBets.find(function(b){return (b.horse||'').toLowerCase().trim()===hn;});
        const myBetPnl = myBet?(parseFloat(myBet.returns||0)-parseFloat(myBet.stake||0)):0;
        const betBadge = (function(){
          if(!myBet)return'';
          const _stk=parseFloat(myBet.stake)||0;
          const _bt=myBet.betType||'win';
          const _od=myBet.oddsDisplay||(myBet.odds?decToFrac(myBet.odds):'');
          const _btLbl={win:'Win',ew:'E/W',place:'Place'}[_bt]||_bt;
          const _isVirt=!!(myBet.is_virtual||myBet._virt);
          const _pending=!myBet.result||myBet.result==='pending';
          const _won=myBet.result==='win'||myBet.result==='place';
          const _col=_pending?(_isVirt?'#fb923c':'#60a5fa'):_won?'#4ade80':'#f87171';
          const _bg=_pending?(_isVirt?'rgba(251,146,60,.15)':'rgba(96,165,250,.15)'):_won?'rgba(74,222,128,.15)':'rgba(248,113,113,.15)';
          const _bdr=_pending?(_isVirt?'rgba(251,146,60,.35)':'rgba(96,165,250,.35)'):_won?'rgba(74,222,128,.35)':'rgba(248,113,113,.35)';
          const _pnlStr=_pending?'':myBetPnl>=0?' +£'+myBetPnl.toFixed(2):' -£'+Math.abs(myBetPnl).toFixed(2);
          return'<span style="display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:700;background:'+_bg+';border:1px solid '+_bdr+';color:'+_col+';border-radius:5px;padding:2px 6px;margin-left:5px;letter-spacing:.01em;">'
            +(_isVirt?'V ':'')+'£'+_stk.toFixed(2)+' '+_btLbl+(_od?' @ '+_od:'')
            +(_pnlStr?'<span style="opacity:.85;">'+_pnlStr+'</span>':'')
            +'</span>';
        }());
        const wlEntry = getWL().find(function(w){return(w.horse||'').toLowerCase().trim()===hn;});
        const _rGoing = esc(race.going||race.going_description||'');
        const _rDate  = esc(race.date||td());
        const _rDist  = esc(race.distance_f||race.distance_round||race.distance||race.dist||'');
        const _rPos   = String(pos);
        const _eyeSvg='<svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6z"/><circle cx="10" cy="10" r="2.5"/></svg>';
        const watchBtn = wlEntry
          ? '<button onclick="event.stopPropagation();window._wlProfileSource=\'racecards\';openWLProfile(\''+wlEntry.id+'\')" class="rc-act-btn" style="border-color:rgba(22,163,74,.3);background:rgba(22,163,74,.1);color:var(--grn);" title="Open profile">'+_eyeSvg+'</button>'
          : '<button onclick="event.stopPropagation();rcAddToWatchlist(\''+esc(horse)+'\',\''+esc(course)+'\',\''+esc(jock)+'\',\''+esc(trainer)+'\',\''+esc(name)+'\',\''+esc(ofr)+'\',\''+_rGoing+'\',\''+esc(time)+'\',\''+_rDate+'\',\''+_rDist+'\',\''+_rPos+'\',\''+esc(String(race.race_class||race.class||'').trim().replace(/^class\\s*/i,''))+'\',\''+esc(r.silk_url||r.silk||'')+'\',\''+esc(String(r.age||''))+'\')" class="rc-act-btn" style="border-color:var(--clr-watch-a5);background:var(--clr-watch-a1);color:var(--clr-watch);" title="Add to Tracker">'+_eyeSvg+'</button>';
        const _qrRes=(wlEntry&&wlEntry.myRating)?{mr:wlEntry.myRating}:(D.ratings&&D.ratings[hn]);
        const rateBtnRes='<span onclick="rcQuickRate(event,\''+esc(horse)+'\',\''+esc(ofr)+'\',\''+esc(trainer)+'\',\''+esc(String(r.age||''))+'\')" class="rc-mr-chip'+(_qrRes?' rc-mr-chip-set':'')+'" title="Log My Rating">MR '+(_qrRes?_qrRes.mr:'\u2014')+'</span>';
        const _resSilk=r.silk_url||r.silk||'';
        return '<div class="rc-res-runner">'
          + '<span class="rc-pos '+posClass+'">'+ordinal(pos)+'</span>'
          + (_resSilk?'<img src="'+_resSilk+'" alt="" width="48" height="48" style="object-fit:contain;flex-shrink:0;" onerror="this.style.display=\'none\'">':'')
          + '<div class="rc-runner-main">'
            + '<div class="rc-runner-name-row">'
              + '<span class="rc-runner-name">'+horse+'</span>'
              + (ofr?'<span class="rc-or">'+ofr+'</span>':'')
              + rateBtnRes
              + betBadge
            + '</div>'
            + (jock?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Jockey</span><span class="rc-runner-jt">'+jock+'</span></div>':'')
            + (trainer?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Trainer</span><span class="rc-runner-jt">'+trainer+'</span></div>':'')
            + (pos>1&&(r.ovr_btn||r.btn||r.distance_beaten||r.beaten)?'<div class="rc-runner-detail-row"><span class="rc-detail-lbl">Beaten</span><span class="rc-runner-jt" style="color:var(--mut);">'+formatBeatenDistance(r.ovr_btn||r.btn||r.distance_beaten||r.beaten)+'</span></div>':'')
          + '</div>'
          + '<div class="rc-runner-right">'
            + (sp?'<span class="rc-sp">'+sp+'</span>':'')
            + watchBtn
          + '</div>'
        + '</div>';
      }).join('')
    + '</div>';
}


function rcSwRenderResultsTime(listEl){
  // Sort chronologically — ascending by default (earliest first), toggle for latest first
  const all = rcSwResultsData.filter(function(r){return _rcRaceMatchesFilter(r,rcSwResultsFilter);}).sort(function(a,b){
    const ta=a.off_time||a.off||a.time||'', tb=b.off_time||b.off||b.time||'';
    return rcSwResultsDesc ? cmpTime(tb,ta) : cmpTime(ta,tb);
  });

  if(!all.length){
    listEl.innerHTML='<div class="rc-empty">No results match this filter.</div>';
    return;
  }

  let idx = 0;
  let html = all.map(function(race){
    const course = race.course||race.venue||'Unknown';
    const time   = race.off_time||race.off||race.time||'—';
    const name   = race.race_name||race.name||'';
    const flag   = rcCountryFlag(rcCourseCountry(course));
    const count  = (race.runners||[]).length;
    const i      = idx++;
    const isOpen = !!_rcResTimeOpen[i];
    return '<div class="rc-meeting">'
      +'<div class="rc-meeting-hdr rc-mtg-ora" onclick="rcSwToggleResTime('+i+')">'
        +'<span class="rc-meeting-flag">'+flag+'</span>'
        +'<div class="rc-meeting-info">'
          +'<div class="rc-mtg-course">'+time+' <span style="opacity:.85;font-weight:600;">'+course+'</span></div>'
          +'<div class="rc-mtg-meta">'+count+' runners'+(name?' · '+name:'')+'</div>'
        +'</div>'
        +'<span id="rcrt-chev-'+i+'" class="rc-meeting-chevron'+(isOpen?' open':'')+'" style="'+(isOpen?'transform:rotate(90deg);':'')+'">\u203a</span>'
      +'</div>'
      +'<div id="rcrt-body-'+i+'" class="rc-meeting-body" style="display:'+(isOpen?'block':'none')+';">'
        +rcSwRaceCard(race, course)
      +'</div>'
    +'</div>';
  }).join('');

  listEl.innerHTML = html;
}


function rcSwToggleResCourse(course, safeId){
  const opening = rcSwResultsOpenCourse !== course;
  rcSwResultsOpenCourse = opening ? course : '';
  rcSwRenderResultsCourse(document.getElementById('sw-results-list'));
  if(opening){
    const row = document.getElementById('res-mtg-'+safeId);
    if(row) setTimeout(function(){ row.scrollIntoView({behavior:'smooth', block:'start'}); }, 60);
  }
}
function rcSwRenderResultsCourse(listEl){
  const meetings = {};
  rcSwResultsData.filter(function(r){return _rcRaceMatchesFilter(r,rcSwResultsFilter);}).forEach(function(r){
    const c = r.course||r.venue||'Unknown';
    if(!meetings[c]) meetings[c] = [];
    meetings[c].push(r);
  });
  const courses = Object.keys(meetings).sort(function(a,b){
    const ca=rcCourseCountry(a),cb=rcCourseCountry(b);
    const order={eng:0,sco:0,wal:0,ie:1,aus:2,fra:3,ger:4,rsa:5,usa:6,intl:99};
    const oa=order[ca]!=null?order[ca]:50,ob=order[cb]!=null?order[cb]:50;
    if(oa!==ob)return oa-ob;
    return a.localeCompare(b);
  });

  if(!courses.length){
    listEl.innerHTML='<div class="rc-empty">No results match this filter.</div>';
    return;
  }

  listEl.innerHTML = courses.map(function(course){
    const races = meetings[course].slice().sort(function(a,b){
      return cmpTime(a.off_time||a.off||a.time||'',b.off_time||b.off||b.time||'');
    });
    const safeId = course.replace(/\W/g,'_');
    const isOpen = rcSwResultsOpenCourse === course;
    const count = races.length;
    const flag=rcCountryFlag(rcCourseCountry(course));
    return '<div class="rc-meeting">'
      + '<div id="res-mtg-'+safeId+'" class="rc-meeting-hdr rc-mtg-ora" onclick="rcSwToggleResCourse(\''+course.replace(/'/g,"\\'")+'\',\''+safeId+'\')">'
        + '<span class="rc-meeting-flag">'+flag+'</span>'
        + '<div class="rc-meeting-info">'
          + '<div class="rc-mtg-course">'+course+'</div>'
          + '<div class="rc-mtg-meta">'+count+' race'+(count!==1?'s':'')+'</div>'
        + '</div>'
        + '<span class="rc-meeting-chevron'+(isOpen?' open':'')+'" >›</span>'
      + '</div>'
      + (isOpen
          ? '<div class="rc-meeting-body">'
              + races.map(function(race){ return rcSwRaceCard(race, course); }).join('')
            + '</div>'
          : '')
    + '</div>';
  }).join('');
}



function rcProfilePanelHtml(profiled,panelId){
  if(!profiled)return'';
  const rm={'eye-catcher':{svg:'<svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6z"/><circle cx="10" cy="10" r="2.5"/></svg>',col:'#a78bfa',label:'Eye Catcher'},'future-target':{svg:'<svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7"/><circle cx="10" cy="10" r="3"/><line x1="10" y1="1" x2="10" y2="3"/><line x1="10" y1="17" x2="10" y2="19"/><line x1="1" y1="10" x2="3" y2="10"/><line x1="17" y1="10" x2="19" y2="10"/></svg>',col:'#34d399',label:'Future Target'},'trainer-intel':{svg:'<svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13a8 8 0 1 0-8 5h8v-5z"/></svg>',col:'#38bdf8',label:'Trainer Intel'},'form-study':{svg:'<svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15V9M8 15V5M12 15V11M16 15V7"/></svg>',col:'#f59e0b',label:'Form Study'},'tip-source':{svg:'<svg width="11" height="11" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2a6 6 0 0 1 4.47 10.06A4 4 0 0 1 13 15H7a4 4 0 0 1-1.47-2.94A6 6 0 0 1 10 2z"/><line x1="8" y1="18" x2="12" y2="18"/><line x1="9" y1="21" x2="11" y2="21"/></svg>',col:'#fb7185',label:'Tip Source'}};
  const meta=rm[profiled.reason||'eye-catcher']||rm['eye-catcher'];
  const edge=(function(){const mr=parseFloat(profiled.myRating),or=parseFloat(profiled.currentRating);if(!mr||!or)return null;return mr-or;}());
  const edgeHtml=edge===null?''
    :edge>0?'<span style="font-family:var(--font-ui);font-size:10px;font-weight:700;color:var(--grn);background:rgba(74,222,128,.1);border:1px solid rgba(74,222,128,.25);padding:2px 6px;border-radius:4px;">▲ +'+edge+' edge</span>'
    :edge<0?'<span style="font-family:var(--font-ui);font-size:10px;font-weight:700;color:var(--red);background:rgba(248,113,113,.1);border:1px solid rgba(248,113,113,.25);padding:2px 6px;border-radius:4px;">▼ '+edge+' edge</span>'
    :'<span style="font-family:var(--font-ui);font-size:10px;color:var(--mut);border:1px solid var(--bdr);padding:2px 6px;border-radius:4px;">→ on mark</span>';
  const obs=(profiled.observations||[]).slice().sort(function(a,b){return(b.date||'').localeCompare(a.date||'');}).slice(0,3);
  const targets=(profiled.targets||[]).slice(0,3);
  let html='<div class="rc-profile-panel">';
  html+='<div class="rc-pp-header">'
    +'<span class="rc-pp-reason-badge" style="border-color:'+meta.col+';color:'+meta.col+';display:inline-flex;align-items:center;gap:4px;">'+meta.svg+' '+meta.label+'</span>'
    +(profiled.myRating?'<span class="rc-pp-mr">MR '+profiled.myRating+'</span>':'')
    +(profiled.currentRating?'<span class="rc-pp-or">OR '+profiled.currentRating+'</span>':'')
    +edgeHtml
  +'</div>';
  if(profiled.reasonNote)html+='<div style="font-size:12px;color:var(--txt);line-height:1.5;margin-bottom:7px;font-style:italic;">“'+profiled.reasonNote+'”</div>';
  const conditions=[];
  const _vg=['firm','good to firm','good','good to soft','soft','heavy','standard','standard to slow','slow'];
  const _cleanGoing=(profiled.goingPrefs||[]).filter(function(g){return _vg.includes((g||'').toLowerCase().trim());});
  if(_cleanGoing.length)conditions.push(_cleanGoing.join(', '));
  if(profiled.distancePref)conditions.push(profiled.distancePref);
  if(profiled.trackPref)conditions.push(profiled.trackPref);
  if(conditions.length)html+='<div class="rc-pp-cond">'+conditions.join(' · ')+'</div>';
  if(profiled.trainerIntel)html+='<div class="rc-pp-intel" style="display:flex;align-items:flex-start;gap:5px;"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:1px;opacity:.7;"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'+profiled.trainerIntel+'</div>';
  if(profiled.conditionsNotes)html+='<div class="rc-pp-cond-notes" style="display:flex;align-items:flex-start;gap:5px;"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:1px;opacity:.7;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>'+profiled.conditionsNotes+'</div>';
  if(obs.length){
    html+='<div class="rc-pp-sec-lbl">Recent observations</div>';
    obs.forEach(function(o){
      html+='<div class="rc-pp-obs-row">'
        +(o.date?'<span class="rc-pp-obs-date">'+fdate(o.date)+'</span>':'')
        +(o.result?'<span class="'+(o.result.toLowerCase().includes('win')?'rc-pp-obs-result-win':'rc-pp-obs-result-mut')+'">'+o.result+'</span>':'')
        +(o.notes||o.raceName||'')
      +'</div>';
    });
  }
  if(targets.length){
    html+='<div class="rc-pp-sec-lbl" style="margin-top:6px;">Targets</div>';
    targets.forEach(function(t){
      html+='<div class="rc-pp-target" style="display:flex;align-items:center;gap:5px;"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;opacity:.7;"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>'+t.race+(t.date?' · '+t.date:'')+(t.track?' · '+t.track:'')+'</div>';
    });
  }
  html+='</div>';
  return html;
}

function rcToggleDetail(dpId, rowEl){
  const dp=document.getElementById(dpId);
  if(!dp)return;
  const open=dp.style.display!=='none';
  dp.style.display=open?'none':'block';
  if(rowEl)rowEl.style.background=open?'':'rgba(255,255,255,.03)';
}

function rcToggleProfile(panelId,btn){
  const panel=document.getElementById(panelId);
  if(!panel)return;
  const open=panel.style.display!=='none';
  panel.style.display=open?'none':'block';
  if(btn)btn.textContent=open?'▼':'▲';
}


function autoMatchBetResults(resultsData){
  if(!resultsData||!resultsData.length)return 0;
  const today=td();
  let updated=0;

  resultsData.forEach(function(race){
    const course=(race.course||race.venue||'').trim().toLowerCase();
    const ewTerms=race.each_way_terms||race.ew_terms||'';
    const runners=race.runners||[];
    // Determine EW places from API data or estimate from field size
    const numPlaces=parseInt(race.each_way_places||race.num_places||race.places||0)||
      (runners.length>=16?4:runners.length>=8?3:runners.length>=5?2:1);

    const raceHasResult=runners.some(function(r){return !isNaN(parseInt(r.position||r.place));});

    runners.forEach(function(r){
      const posRaw=r.position||r.place;
      const pos=parseInt(posRaw);
      const horseName=(r.horse||r.name||'').trim().toLowerCase();
      if(!horseName)return;
      const isNR=!!(r.non_runner||r.isNonRunner||(''+r.number).toUpperCase()==='NR'||(''+r.status).toLowerCase()==='nr'||(''+r.jockey).toUpperCase()==='NON-RUNNER');

      function resolveResult(b){
        if(isNR)return'nr';
        if(raceHasResult&&isNonFinisher(posRaw))return'loss'; // fell, pulled up etc.
        if(isNaN(pos))return null; // position unknown yet — skip
        if(pos===1)return'win';
        if(pos<=numPlaces&&(b.betType==='ew'||b.betType==='place'))return'place';
        return'loss';
      }

      // ── Real bets ──
      D.bets.forEach(function(b){
        if(b.date!==today)return;
        if(b.result&&b.result!=='pending')return;
        if((b.horse||'').trim().toLowerCase()!==horseName)return;
        if(course&&b.track&&(b.track||'').trim().toLowerCase()!==course)return;
        const result=resolveResult(b);
        if(result===null)return;
        const oldResult=b.result;
        const oldReturns=b.returns||0;
        b.result=result;
        b.returns=calcReturns(result,b.stake,b.odds,b.betType,ewTerms);
        applyBankDelta(b,oldResult,oldReturns);
        updated++;
      });

      // ── Virtual bets ──
      const vb=getVBank();
      (vb.bets||[]).forEach(function(b){
        if(b.date!==today)return;
        if(b.result&&b.result!=='pending')return;
        if((b.horse||'').trim().toLowerCase()!==horseName)return;
        if(course&&b.track&&(b.track||'').trim().toLowerCase()!==course)return;
        const result=resolveResult(b);
        if(result===null)return;
        const oldReturns=b.returns||0;
        b.result=result;
        b.returns=calcReturns(result,b.stake,b.odds,b.betType,ewTerms);
        // Apply to virtual bank: was pending (0 returns banked), now settled
        vb.current=parseFloat((vb.current+(b.returns-oldReturns)).toFixed(2));
        updated++;
      });
    });
  });

  if(updated>0){
    save();updHdr();renderToday();
    // Toast notification
    let toast=document.getElementById('_auto-result-toast');
    if(!toast){
      toast=document.createElement('div');
      toast.id='_auto-result-toast';
      toast.style.cssText='position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:#34d399;color:#141414;font-family:var(--font-ui);font-size:11px;font-weight:700;letter-spacing:.06em;padding:8px 16px;border-radius:20px;z-index:9999;transition:opacity .4s;pointer-events:none;';
      document.body.appendChild(toast);
    }
    toast.textContent='✓ '+updated+' bet'+(updated===1?'':'s')+' auto-updated from results';
    toast.style.opacity='1';
    clearTimeout(toast._t);
    toast._t=setTimeout(function(){toast.style.opacity='0';},4000);
  }
  return updated;
}

async function rcLoadResults(){
  rcSetStatus('Loading today\'s results…');
  const el=document.getElementById('rc-results-list');
  if(el)el.innerHTML='';
  try{
    const results=await callRacingAPIAll('results/today/free',{},'results');
    rcSetStatus('');
    autoMatchBetResults(results);
    if(typeof wlPatchSilksFromRunners==='function') wlPatchSilksFromRunners(results);
    if(!results.length){
      if(el)el.innerHTML='<div class="rc-empty">No results yet today.</div>';
      return;
    }
    // Sort latest first, then render
    results.sort(function(a,b){
      return cmpTime(b.off_time||b.off||b.time||'', a.off_time||a.off||a.time||'');
    });
    if(el){
      el.innerHTML=results.map(function(race){
        const course=race.course||race.venue||'Unknown';
        const time=race.off_time||race.time||race.off||'—';
        const name=race.race_name||race.name||'Race';
        const runners=race.runners||[];
        const places=runners.slice(0,4);
        const flag=rcCountryFlag(rcCourseCountry(course));
        return'<div class="blk">'
          +'<div class="row-g8" style="margin-bottom:8px;">'
            +'<span style="font-size:18px;flex-shrink:0;">'+flag+'</span>'
            +'<div><div class="rc-race-time">'+time+' '+course+'</div>'
            +'<div class="rc-race-name">'+name+'</div></div>'
          +'</div>'
          +places.map(function(r,i){
            const pos=r.position||r.place||(i+1);
            const horse=stripCountrySuffix(r.horse||r.name||'—');
            const jock=fmtJockey(r.jockey);
            const trainer=r.trainer||'—';
            const sp=r.sp||r.starting_price||'—';
            const ofr=r.ofr||r['or']||r.official_rating||r.officialRating||r.rpr||rcGetOFR(horse)||'';
            const posCol=pos==1?'var(--grn)':pos==2?'#60a5fa':pos==3?'#fb923c':'var(--mut)';
            const esc2=function(s){return(s+'').replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'&quot;');};
            const _resSilk2=r.silk_url||r.silk||'';
            return'<div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--bdr);">'
              +'<span style="font-family:var(--font-ui);font-weight:700;font-size:14px;color:'+posCol+';min-width:20px;">'+ordinal(pos)+'</span>'
              +(_resSilk2?'<img src="'+_resSilk2+'" alt="" width="48" height="48" style="object-fit:contain;flex-shrink:0;" onerror="this.style.display=\'none\'">':'')
              +'<div class="rc-runner-body">'
                +'<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">'
                  +'<span style="font-weight:600;font-size:13px;">'+horse+'</span>'
                  +(ofr?'<span class="rc-or">'+ofr+'</span>':'')
                +'</div>'
                +'<div style="font-size:11px;color:var(--mut);">'+jock+'</div>'
              +'</div>'
              +'<span class="rc-sp">'+sp+'</span>'
              +'<button onclick="rcAddToWatchlist(\''+esc2(horse)+'\',\''+esc2(course)+'\',\''+esc2(jock)+'\',\''+esc2(trainer)+'\',\''+esc2(name)+'\',\''+esc2(ofr)+'\',\''+esc2(race.going||'')+'\',\''+esc2(time)+'\',\''+esc2(race.date||td())+'\',\''+esc2(formatDist(race.distance_f||race.distance_round||race.distance||race.dist||''))+'\',\''+String(pos)+'\',\''+esc2(String(race.race_class||race.class||''))+'\',\''+esc2(r.silk_url||r.silk||'')+'\',\''+esc2(String(r.age||''))+'\')" class="rc-watch-btn-sm">W</button>'
              +'</div>';
          }).join('')
          +'</div>';
      }).join('');
    }
  }catch(e){
    rcSetStatus('⚠️ '+e.message);
  }
}

function rcAddToWatchlist(horse, course, jockey, trainer, raceName, ofr, going, time, date, distF, position, raceClass, silkUrl, age){
  // Values arrive pre-escaped for onclick attribute safety (e.g. O\'Brien → O'Brien) — unescape before storing
  function _unesc(s){return(s||'').replace(/\\'/g,"'").replace(/\\"/g,'"').replace(/\\\\/g,'\\');}
  horse=_unesc(horse);trainer=_unesc(trainer);jockey=_unesc(jockey);
  raceName=_unesc(raceName);course=_unesc(course);silkUrl=_unesc(silkUrl);
  var posNum=parseInt(position)||0;
  var resultVal=posNum===1?'win':posNum>=2&&posNum<=3?'place':posNum>3||isNonFinisher(position)?'unplaced':'watched';
  var cleanClass=String(raceClass||'').trim().replace(/^class\s*/i,'');
  var cleanGoing=(going||'').replace(/ To /g,' to ').replace(/ to firm/i,' to Firm').replace(/ to soft/i,' to Soft').replace(/ to slow/i,' to Slow');
  (_rvUi()?rvTrack:openWLForm.bind(null,null))({
    horse:         horse,
    trainer:       trainer,
    age:           age||'',
    currentRating: orNumber(ofr),
    silkUrl:       realSilk(silkUrl),
    firstSighting: {
      date:    date||td(),
      course:  course||'',
      race:    raceName||'',
      dist:    formatDist(distF),
      going:   cleanGoing,
      cls:     cleanClass,
      result:  resultVal,
      position: position||'',
      jockey:  position?_rvJockey(jockey):'', // before the off either can still change
      or:      position?orNumber(ofr):'',
      trainer: trainer||'',
      time:    clock24(time||'',course)||''
    }
  });
}

function rcBetFromRunner(event, horse, course, time, jockey, trainer, raceName){
  event.stopPropagation();
  openBetFlow('real', horse, course, time, jockey, trainer, raceName);
}

// ── Quick MR Rating ──────────────────────────────────────────────────────────
// A tracked horse's rating lives on its profile; any other horse's in D.ratings
function _rcTracked(horse){
  const hn=(horse||'').toLowerCase().trim();
  return getWL().find(function(w){return(w.horse||'').toLowerCase().trim()===hn;})||null;
}
function _rcMyRating(horse){
  const prof=_rcTracked(horse);
  return(prof&&prof.myRating)?{mr:prof.myRating}:((D.ratings||{})[(horse||'').toLowerCase().trim()]||{});
}
function _rcSetMyRating(horse,mr,note,orVal){
  const prof=_rcTracked(horse);
  if(prof){
    if(String(prof.myRating||'')!==String(mr)){
      prof.myRating=String(mr);
      prof.mrHistory=prof.mrHistory||[];
      prof.mrHistory.push({mr:String(mr),date:td(),source:'racecard'});
      prof.updatedAt=Date.now();
    }
    // Left over from before the horse was tracked, or from when this screen
    // saved here for tracked horses too
    if(D.ratings)delete D.ratings[horse.toLowerCase().trim()];
  } else {
    D.ratings=D.ratings||{};
    D.ratings[horse.toLowerCase().trim()]={horse:horse,mr:mr,note:note||'',or:String(orVal||''),date:td()};
  }
  save();
}

// New design: a sheet over the racecard (redesign/designs/QuickRate.html), with
// - and + so a small change doesn't need the keyboard.
let _nuQr=null;
function _nuQrOpen(horse,orVal,trainer,age){
  const prof=_rcTracked(horse),mine=_rcMyRating(horse),old=document.getElementById('rc-qr-overlay');
  if(old)old.remove();
  _nuQr={horse:horse,or:String(orVal||''),trainer:trainer||'',age:age||'',prof:prof,from:document.activeElement};
  const m=document.createElement('div');
  m.id='rc-qr-overlay';m.className='nu-qr';
  m.innerHTML='<div class="nu-qr-sheet" role="dialog" aria-modal="true" aria-labelledby="nu-qr-name">'
    +'<div class="nu-qr-hdr"><div><div class="nu-qr-lbl">My rating</div><h2 id="nu-qr-name">'+_rcEsc(horse)+'</h2></div>'
      +'<button type="button" class="nu-qr-x" aria-label="Close" onclick="_nuQrClose()"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'
    +'<div class="nu-qr-step"><button type="button" aria-label="Lower my rating" onclick="_nuQrStep(-1)">−</button>'
      +'<input id="qr-mr" type="text" inputmode="numeric" maxlength="3" autocomplete="off" aria-label="My rating" placeholder="—" value="'+_rcEsc(String(mine.mr||_nuQr.or||''))+'" oninput="_nuQrSync()">'
      +'<button type="button" aria-label="Raise my rating" onclick="_nuQrStep(1)">+</button></div>'
    +'<div id="nu-qr-gap" class="nu-qr-gap" aria-live="polite"></div>'
    +(prof?'':'<div><label class="nu-qr-lbl" for="qr-note">Note <span style="font-weight:400;">(optional)</span></label><input id="qr-note" class="nu-qr-note" type="text" maxlength="200" autocomplete="off" value="'+_rcEsc(mine.note||'')+'"></div>')
    +'<div class="nu-qr-btns"><button type="button" class="nu-btn nu-btn-dark" onclick="_nuQrSave()">Save rating</button>'
      +'<button type="button" class="nu-btn nu-btn-outline" onclick="_nuQrProfile()">'+(prof?'Full profile':'Track this horse')+'</button></div>'
  +'</div>';
  m.addEventListener('click',function(e){if(e.target===m)_nuQrClose();});
  m.addEventListener('keydown',function(e){
    if(e.key==='Escape')_nuQrClose();
    if(e.key==='Enter'&&e.target.tagName==='INPUT')_nuQrSave();
  });
  document.body.appendChild(m);
  m.querySelector('.nu-qr-x').focus({preventScroll:true});
  _nuQrSync();
}
function _nuQrClose(){
  const m=document.getElementById('rc-qr-overlay');if(m)m.remove();
  if(_nuQr&&_nuQr.from&&_nuQr.from.focus)_nuQr.from.focus({preventScroll:true});
}
function _nuQrVal(){return parseInt(document.getElementById('qr-mr').value,10)||0;}
function _nuQrStep(by){
  const el=document.getElementById('qr-mr'),v=_nuQrVal();
  if(!v){el.focus();return;} // nothing to step from yet
  el.value=Math.min(200,Math.max(1,v+by));
  _nuQrSync();
}
function _nuQrSync(){
  const el=document.getElementById('qr-mr');
  const clean=el.value.replace(/\D/g,'');if(clean!==el.value)el.value=clean;
  const v=_nuQrVal(),or=parseInt(_nuQr.or,10)||0,gap=document.getElementById('nu-qr-gap');
  gap.textContent=!or?'No official rating yet':!v?'Official is '+or
    :v===or?'Same as the official '+or
    :Math.abs(v-or)+(v>or?' higher':' lower')+' than the official '+or;
}
function _nuQrStore(){
  const v=_nuQrVal();
  if(v<1||v>200){document.getElementById('nu-qr-gap').textContent='Put in a rating from 1 to 200';document.getElementById('qr-mr').focus();return false;}
  _rcSetMyRating(_nuQr.horse,v,(document.getElementById('qr-note')||{value:''}).value.trim(),_nuQr.or);
  _nuQrRefresh(_nuQr.horse);
  return true;
}
function _nuQrSave(){
  if(!_nuQrStore())return;
  _nuQrClose();
  _lgToast('Rating saved');
}
function _nuQrProfile(){
  const q=_nuQr;
  if(q.prof){_nuQrClose();window._wlProfileSource='racecards';openWLProfile(q.prof.id);return;}
  const v=_nuQrVal(),note=document.getElementById('qr-note').value.trim();
  _nuQrClose();
  openWLForm(null,{horse:q.horse,trainer:q.trainer,age:q.age,currentRating:q.or,myRating:v?String(v):''});
  const why=document.getElementById('wlf-reason-note');
  if(why&&note)why.value=note;
}
// Puts the new number on the open racecard without closing the horse
function _nuQrRefresh(horse){
  const hn=horse.toLowerCase().trim(),mr=_rcMyRating(horse).mr||'—',prof=_rcTracked(horse);
  document.querySelectorAll('.nu-runner-card').forEach(function(c){
    if((c.dataset.horse||'').trim()!==hn)return;
    c.querySelectorAll('[data-mine]').forEach(function(e){
      e.textContent=mr;
      const w=e.closest('.nu-rr-mine');if(w)w.classList.toggle('none',mr==='—');
    });
    const pp=c.querySelector('[data-pp]');
    if(pp&&prof)pp.innerHTML=rcProfilePanelHtml(prof,pp.dataset.pp);
  });
  renderToday();
}

function rcQuickRate(event, horse, or_val, trainer, age){
  event.stopPropagation();
  function _unesc(s){return(s||'').replace(/\\'/g,"'").replace(/\\"/g,'"').replace(/\\\\/g,'\\');}
  horse=_unesc(horse);trainer=_unesc(trainer);
  const key=(horse||'').toLowerCase().trim();
  if(document.body.classList.contains('ui-new')){_nuQrOpen(horse,or_val,trainer,age);return;}
  const existing=_rcMyRating(horse);
  const overlay=document.createElement('div');
  overlay.id='rc-qr-overlay';
  overlay.style.cssText='position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;';
  overlay.innerHTML=
    '<div style="background:var(--sur);border-radius:16px 16px 0 0;padding:22px 20px 34px;width:100%;max-width:520px;box-shadow:0 -4px 30px rgba(0,0,0,.35);">'
    +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">'
      +'<div>'
        +'<div style="font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin-bottom:3px;">Quick Rating</div>'
        +'<div style="font-size:19px;font-weight:800;color:var(--txt);">'+horse+'</div>'
      +'</div>'
      +'<button onclick="document.getElementById(\'rc-qr-overlay\').remove()" style="background:var(--bdr);border:none;border-radius:50%;width:30px;height:30px;font-size:18px;color:var(--mut);cursor:pointer;display:flex;align-items:center;justify-content:center;">✕</button>'
    +'</div>'
    +'<div style="display:flex;gap:10px;align-items:flex-end;margin-bottom:14px;">'
      +'<div style="flex:1;">'
        +'<label style="font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin-bottom:5px;display:block;">My Rating (MR)</label>'
        +'<input id="qr-mr" type="number" min="0" max="200" value="'+(existing.mr||or_val||'')+'" placeholder="e.g. 115" style="width:100%;padding:10px 12px;border-radius:9px;border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:18px;font-weight:700;text-align:center;">'
      +'</div>'
      +'<div style="flex:1;">'
        +'<label style="font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin-bottom:5px;display:block;">Official Rating</label>'
        +'<div style="padding:10px 12px;border-radius:9px;border:1px solid var(--bdr);background:rgba(0,0,0,.05);color:var(--mut);font-size:18px;font-weight:700;text-align:center;">'+(or_val||'—')+'</div>'
      +'</div>'
    +'</div>'
    +'<div style="margin-bottom:14px;">'
      +'<label style="font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin-bottom:5px;display:block;">Note (optional)</label>'
      +'<input id="qr-note" type="text" value="'+(existing.note||'')+'" placeholder="e.g. Underrated by handicapper…" style="width:100%;padding:9px 12px;border-radius:9px;border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:13px;">'
    +'</div>'
    +'<div style="display:flex;gap:8px;">'
      +'<button onclick="rcSaveQuickRate(\''+horse.replace(/'/g,"\\'")+'\',\''+String(or_val||'')+'\')" style="flex:1;padding:12px;border-radius:10px;border:none;background:var(--gld);color:#000;font-size:14px;font-weight:800;cursor:pointer;">★ Save Rating</button>'
      +'<button onclick="rcPromoteToProfile(\''+horse.replace(/'/g,"\\'")+'\',\''+String(or_val||'')+'\',\''+String(trainer||'').replace(/'/g,"\\'")+'\',\''+String(age||'')+'\')" style="padding:12px 14px;border-radius:10px;border:1px solid var(--bdr);background:transparent;color:var(--mut);font-size:12px;font-weight:700;cursor:pointer;">Full Profile</button>'
    +'</div>'
    +'</div>';
  overlay.addEventListener('click',function(e){if(e.target===overlay)overlay.remove();});
  document.body.appendChild(overlay);
  setTimeout(function(){const inp=document.getElementById('qr-mr');if(inp){inp.focus();inp.select();}},100);
}

function rcSaveQuickRate(horse, or_val){
  function _unesc(s){return(s||'').replace(/\\'/g,"'").replace(/\\"/g,'"').replace(/\\\\/g,'\\');}
  horse=_unesc(horse);
  const key=(horse||'').toLowerCase().trim();
  const mr=parseInt(document.getElementById('qr-mr').value)||0;
  const note=(document.getElementById('qr-note').value||'').trim();
  if(!mr){alert('Please enter a rating.');return;}
  _rcSetMyRating(horse,mr,note,or_val);
  const overlay=document.getElementById('rc-qr-overlay');
  if(overlay){
    overlay.innerHTML='<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;">'
      +'<div style="font-size:40px;margin-bottom:10px;">★</div>'
      +'<div style="font-size:17px;font-weight:700;">Rating saved: MR '+mr+'</div>'
      +'<div style="font-size:13px;color:rgba(255,255,255,.6);margin-top:5px;">'+horse+'</div>'
      +'</div>';
    overlay.style.alignItems='center';
    setTimeout(function(){overlay.remove();},1200);
  }
}

function rcPromoteToProfile(horse, or_val, trainer, age){
  function _unesc(s){return(s||'').replace(/\\'/g,"'").replace(/\\"/g,'"').replace(/\\\\/g,'\\');}
  horse=_unesc(horse);trainer=_unesc(trainer);
  const key=(horse||'').toLowerCase().trim();
  const mr=parseInt((document.getElementById('qr-mr')||{}).value)||0;
  const note=(document.getElementById('qr-note').value||'').trim();
  const prof=_rcTracked(horse);
  if(mr)_rcSetMyRating(horse,mr,note,or_val);
  const overlay=document.getElementById('rc-qr-overlay');
  if(overlay)overlay.remove();
  if(prof){openWLProfile(prof.id);return;}
  openWLForm(null,{horse:horse,trainer:trainer||'',age:age||'',currentRating:String(or_val||''),myRating:mr?String(mr):''});
}

// Called by _betFlowProceed in betting.js once checklist is complete
function _rcDoLogBet(s){
  const _pf={horse:s.horse,course:s.course,time:s.time,jockey:s.jockey,trainer:s.trainer,source:s.source,tipSource:s.tipSource};
  openLogbetOverlay(s.mode, _pf);
}

function rcSetStatus(msg){
  const el=document.getElementById('rc-status');
  if(el){el.textContent=msg;el.style.display=msg?'block':'none';}
}


// ═══════════════════════════════════════════════════════════════════
// ─── SHORTLIST MODE ─── Tinder-style runner cards
// ═══════════════════════════════════════════════════════════════════

// One shortlist per race, kept on this device until the end of its day:
// {days:{date:{key:{keep:[horse...], seen:[names decided on, kept or passed],
//   }}} In the new design it's how a big field is cut before a Knockout
var _RC_SL_KEY = 'rc-shortlists-v2';
// The day a race is run: a race opened from Tomorrow carries its own date
function _rcSlDay(race){return(race&&race._day)||td();}
function _rcSlAhead(race){return _rcSlDay(race)>td();}
// What's saved for one day's races, today's or ahead: {days:{date:races}, races}
function _rcDayStore(key,day){
  let days={};
  try{
    const s=JSON.parse(localStorage.getItem(key)||'null');
    if(s&&s.days)days=s.days;
    else if(s&&s.date&&s.races){ // how it was kept before v770: today only, course and time as the feed wrote them
      const now=days[s.date]={};
      Object.keys(s.races).forEach(function(k){const p=k.split('|');now[_rcSlKey(p[0],p[1])]=s.races[k];});
    }
  }catch(e){}
  Object.keys(days).forEach(function(d){if(d<td())delete days[d];});
  return{days:days,races:days[day]||(days[day]={})};
}
function _rcDayStoreSave(key,s){try{localStorage.setItem(key,JSON.stringify({days:s.days}));}catch(e){}}
function _rcSlStore(race){return _rcDayStore(_RC_SL_KEY,_rcSlDay(race));}
// The same race has the same key on Tomorrow and, next day, on Today
function _rcSlKey(course,time){return _rcValNormCourse(course)+'|'+clock24(time,course);}
function _rcSlRaceKey(course,race){return _rcSlKey(course,_rcRaceTime(race));}
function _rcSlName(r){return stripCountrySuffix(r.horse||r.name||'—');}
function _rcSlActiveRunners(race){
  return (race.runners||race.horses||[]).filter(function(r){return !_rcIsRunnerNR(r);});
}
function _rcSlSave(){
  if(!_rcSlRace)return;
  const s=_rcSlStore(_rcSlRace), key=_rcSlRaceKey(_rcSlCourse,_rcSlRace);
  const seen=_rcSlRunners.slice(0,_rcSlIdx).map(_rcSlName);
  if(seen.length||_rcSlShortlist.length)s.races[key]={keep:_rcSlShortlist,seen:seen};
  else delete s.races[key];
  _rcDayStoreSave(_RC_SL_KEY,s);
  // Half way through there's no list yet
  const listed=_rcSlIdx>=_rcSlRunners.length;
  pkSet('shortlist',listed?_rcSlShortlist.map(function(k){return k._raw;}):[]);
}
// Opens the current race where it was left: the next horse not yet decided on,
// or the finished shortlist.
function _rcSlResume(){
  _rcKoOn=false;
  _rcSlLoad();
  rcSlRenderCard();
}
function _rcSlLoad(){
  const saved=_rcSlStore(_rcSlRace).races[_rcSlRaceKey(_rcSlCourse,_rcSlRace)]||{keep:[],seen:[]};
  const byName={};
  _rcSlAll=_rcSlRunners;
  _rcSlAll.forEach(function(r){byName[_rcSlName(r)]=r;});
  _rcSlShortlist=(saved.keep||[]).filter(function(k){return byName[k.name];})
    .map(function(k){return Object.assign({},k,{_raw:byName[k.name]});});
  const next=_rcSlRunners.findIndex(function(r){return !(saved.seen||[]).includes(_rcSlName(r));});
  _rcSlIdx=next===-1?_rcSlRunners.length:next;
}

let _rcSlShortlist = [];          // horses kept in the current race
let _rcSlRunners   = [];          // runners being gone through
let _rcSlAll       = [];          // every runner in the current race
let _rcSlIdx       = 0;           // current runner index
let _rcSlRace      = null;        // current race object
let _rcSlCourse    = '';          // current course name
// Where it's drawn: Tomorrow has a page of its own
function _rcSlEl(){return document.getElementById(_rcSlRace&&_rcSlRace._day?'sw-rc-tomorrow':'sw-rc-ui');}

// Reason map (shared with profile panel)
const _RC_SL_REASONS = {
  'eye-catcher':  {emoji:'👁', col:'#a78bfa', label:'Eye Catcher'},
  'future-target':{emoji:'📰', col:'#34d399', label:'Future Target'},
  'trainer-intel':{emoji:'🗣', col:'#38bdf8', label:'Trainer Intel'},
  'form-study':   {emoji:'📊', col:'#f59e0b', label:'Form Study'},
  'tip-source':   {emoji:'💡', col:'#fb7185', label:'Tip Source'},
};

// ── Step 1: Race picker ────────────────────────────────────────────
function rcSlRenderPicker(container){
  // Group by meeting (same as Course view)
  const meetings={};
  rcSwCurrentRaces.forEach(function(meeting){
    const course=meeting.course||meeting.venue||'Unknown';
    if(meeting.runners){
      if(!meetings[course])meetings[course]=[];
      meetings[course].push(meeting);
    } else {
      (meeting.races||[]).forEach(function(r){
        if(!meetings[course])meetings[course]=[];
        meetings[course].push(r);
      });
    }
  });

  // Flatten sorted for index lookup
  const allRaces=[];
  const sorted=Object.keys(meetings).sort(function(a,b){return a.localeCompare(b);});
  sorted.forEach(function(course){
    meetings[course].slice().sort(function(a,b){
      return timeToMins(a.off||a.off_time||a.time||'')-timeToMins(b.off||b.off_time||b.time||'');
    }).forEach(function(r){ allRaces.push({race:r,course:course}); });
  });
  window._rcSlAllRaces=allRaces;

  if(!allRaces.length){
    const d=document.createElement('div');
    d.className='rc-empty';d.style.marginTop='20px';
    d.textContent='No races loaded — refresh the card first.';
    container.appendChild(d);
    return;
  }

  // Build grouped HTML matching Course view style
  // Today's picks banner — shown when the shortlist has picks from this session/day
  let html='';
  if(_rcSlShortlist.length){
    html+='<div onclick="rcSlRenderSummary()" style="display:flex;align-items:center;justify-content:space-between;background:rgba(59,130,246,.1);border:1px solid rgba(59,130,246,.3);border-radius:10px;padding:10px 14px;margin-bottom:14px;cursor:pointer;">'
      +'<div>'
        +'<div style="font-size:12px;font-weight:700;color:var(--blu);">★ Today\'s Picks ('+_rcSlShortlist.length+')</div>'
        +'<div style="font-size:11px;color:var(--mut);margin-top:2px;">'+_rcSlShortlist.map(function(s){return s.name;}).join(', ')+'</div>'
      +'</div>'
      +'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>'
    +'</div>';
  }
  html+='<div style="font-size:9px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--mut);margin-bottom:10px;">Select a race to shortlist</div>';
  sorted.forEach(function(course){
    const races=meetings[course].slice().sort(function(a,b){
      return timeToMins(a.off||a.off_time||a.time||'')-timeToMins(b.off||b.off_time||b.time||'');
    });
    const flag=rcCountryFlag(rcCourseCountry(course));
    const type=rcMeetingType(races);
    const span=rcTimeSpan(races);
    const count=races.length;
    html+='<div class="rc-meeting">'
      +'<div class="rc-meeting-hdr rc-mtg-pur">'
        +'<span class="rc-meeting-flag">'+flag+'</span>'
        +'<div class="rc-meeting-info">'
          +'<div class="rc-mtg-course">'+course+'</div>'
          +'<div class="rc-mtg-meta">'+type+' · '+count+' race'+(count!==1?'s':'')+(span?' · '+span:'')+'</div>'
        +'</div>'
      +'</div>'
      +races.map(function(r){
        const idx=allRaces.findIndex(function(a){return a.race===r&&a.course===course;});
        const time=r.off||r.off_time||r.time||'—';
        const name=r.race_name||r.name||r.title||'Race';
        const cnt=(r.runners||r.horses||[]).filter(function(h){
          return !h.non_runner&&!h.isNonRunner&&(''+h.number).toUpperCase()!=='NR';
        }).length;
        const dist=formatDist(r.distance_f||r.distance_round||r.distance||r.dist||'');
        const going=r.going||'';
        return'<div class="rc-race-row rc-sl-race-row" onclick="rcSlStartRace('+idx+')">'
          +'<div class="rc-race-hdr" style="pointer-events:none;">'
            +'<div class="rc-race-hdr-left">'
              +'<div class="rc-race-time">'+time+'</div>'
              +'<div class="rc-race-name">'+name+'</div>'
              +'<div class="rc-race-meta-row" style="display:flex;align-items:center;gap:4px;">'
                +(dist?'<span class="rc-dist-chip">'+dist+'</span>':'')
                +(going?'<span class="rc-dist-chip">'+going+'</span>':'')
                +_rcClassChip(name,r.race_class||r.class)
                +' <span class="rc-race-runners-lbl">'+cnt+' runners</span>'
              +'</div>'
            +'</div>'
            +'<span style="color:var(--blu);font-size:20px;flex-shrink:0;">›</span>'
          +'</div>'
        +'</div>';
      }).join('')
    +'</div>';
  });

  const wrap=document.createElement('div');
  wrap.style.cssText='margin-top:12px;';
  wrap.innerHTML=html;
  container.appendChild(wrap);
}

// ── Entry point from time-view flat race row ──────────────────────
function rcSlStartFromFlat(flatIdx){
  const entry=_rcSwFlatRaces[flatIdx];
  if(!entry||!entry.race)return;
  const course=entry.course;
  const race=entry.race;
  rcSlStartFromExpanded(course,_rcRegisterRace(course,race));
}

// ── Entry point from expanded race (inline toggle) ────────────────
let _rcSlReturnCourse='';
let _rcSlReturnIdx=0;
let _rcSlReturnSafeId='';

function rcSlStartFromExpanded(course, raceIdx){
  if(!_rcSlLoadRace(course,raceIdx))return;
  _rcKoOn=false;
  rcSlRenderCard();
}
// Sets up a race and its saved shortlist, for the shortlist or Knockout to show
function _rcSlLoadRace(course,raceIdx){
  _pkFrom=false;
  const races=rcSwRacesByMeeting[course]||rcSwSortedRaces||[];
  const race=races[raceIdx];
  if(!race)return false;
  _rcSlReturnCourse=course;
  _rcSlReturnIdx=raceIdx;
  _rcSlReturnSafeId=course.replace(/\W/g,'_');
  _rcSlRace=race;
  _rcSlCourse=course;
  _rcSlRunners=(race.runners||race.horses||[]).filter(function(r){
    return !r.non_runner&&!r.isNonRunner
      &&(''+r.number).toUpperCase()!=='NR'
      &&(''+r.status).toLowerCase()!=='nr'
      &&(''+r.jockey).toUpperCase()!=='NON-RUNNER';
  });
  _rcSlLoad();
  _rcSlEnhanceSilks(course,race);
  return true;
}

// Merges real silk colours (shortlister.runners silk_1/2/3) onto the Top-
// Trumps runners once the per-race analysis fetch resolves, matched by horse
// name — same data and same "enhancement only" pattern as
// rcSwEnhanceWithAnalysis, just feeding rcSlRenderCard's silk resolution
// instead of the racecard runner row.
async function _rcSlEnhanceSilks(course,race){
  if(!canSeeModel()){
    const run=await _rcDayRunners(course,race);
    if(!run||race!==_rcSlRace)return;
    _rcSlAll.forEach(function(r){
      const x=run[_rcTmwKey(r.horse||r.name||'')];
      if(x){r._slLive=x.live_price||'';r._slPrice=x.live_price||x.forecast||'';}
    });
    if(document.body.classList.contains('ui-new')&&!document.querySelector('#sw-rc-ui .nu-sl-hdr-row'))return;
    if(_rcKoOn)rcKoRender();else rcSlRenderCard();
    return;
  }
  try{
    const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
    const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-race-analysis',{method:'POST',headers:hdrs,body:JSON.stringify({course:course,off_at:race.off_dt||null})});
    const data=await resp.json().catch(function(){return{matched:false};});
    if(!data||!data.matched||!data.runners||!data.runners.length)return;
    if(race!==_rcSlRace)return; // user already moved to a different race
    data.runners.forEach(function(dr){
      const hn=stripCountrySuffix(dr.horse||'').toLowerCase().trim();
      const match=_rcSlAll.find(function(r){return stripCountrySuffix(r.horse||r.name||'').toLowerCase().trim()===hn;});
      if(!match)return;
      if(dr.silk_1){match.silk_1=dr.silk_1;match.silk_2=dr.silk_2;match.silk_3=dr.silk_3;}
      match._spot=dr.spotlight_score;
      match._slLive=dr.live_price||'';
      match._slPrice=dr.live_price||dr.forecast_price||'';
      match._slEv=dr.live_ev!=null?dr.live_ev:dr.ev;
    });
    // Not if they've already gone back to the racecard
    if(document.body.classList.contains('ui-new')&&!document.querySelector('#sw-rc-ui .nu-sl-hdr-row'))return;
    if(_rcKoOn)rcKoRender();else rcSlRenderCard();
  }catch(e){/* enhancement only — never blocks the shortlist flow */}
}

// From a button that says "a race": the list, not a game left open earlier
function rcFindRace(){
  if(rcSwCurrentRaces.length){if(_rcDay!=='today')_rcGoDay('today');_rcMeet='';rcSwRenderUI();}
  goTo(1);_rcScroller().scrollTop=0;
}
// "Another race" goes to the list of every race
function rcSlAnotherRace(){const from=_pkFrom;_pkFrom=false;_rcAnotherRace();if(from){_nuStPickScope('picks');navTo('stats');}}
function _rcAnotherRace(){if(_rcTmwBack(true))return;_rcMeet='';rcSwRenderUI();_rcScroller().scrollTop=0;}

function rcSlBackToRace(){
  if(_rcTmwBack())return;
  if(document.body.classList.contains('ui-new')){
    if(!rcOpenRaceAt(_rcSlReturnCourse,_rcSlRace?_rcRaceTime(_rcSlRace):''))rcSwRenderUI();
    return;
  }
  // Re-open the meeting and race row
  rcSwView='time';
  rcSwRenderUI();
  if(_rcSlReturnCourse){
    setTimeout(function(){
      rcSwToggleMeeting(_rcSlReturnCourse);
      setTimeout(function(){
        rcSwToggle(_rcSlReturnIdx,_rcSlReturnCourse,_rcSlReturnSafeId,true);
      },120);
    },60);
  }
}

// ── Step 2: Start reviewing a race (from race picker tab — kept for compat) ──
function rcSlStartRace(idx){
  const item=window._rcSlAllRaces[idx];
  if(!item)return;
  _rcSlReturnCourse=''; // no expanded race to go back to
  _rcSlRace=item.race;
  _rcSlCourse=item.course;
  // Filter out non-runners
  _rcSlRunners=(item.race.runners||item.race.horses||[]).filter(function(r){
    return !r.non_runner&&!r.isNonRunner
      &&(''+r.number).toUpperCase()!=='NR'
      &&(''+r.status).toLowerCase()!=='nr'
      &&(''+r.jockey).toUpperCase()!=='NON-RUNNER';
  });
  _rcSlResume();
  _rcSlEnhanceSilks(item.course,item.race);
}

// ── Step 3: Render the current runner card ─────────────────────────
function rcSlRenderCard(){
  const uiEl=_rcSlEl();
  if(!uiEl)return;

  if(_rcSlIdx>=_rcSlRunners.length){ rcSlRenderSummary(); return; }

  const r=_rcSlRunners[_rcSlIdx];
  const total=_rcSlRunners.length;
  const pct=Math.round((_rcSlIdx/total)*100);

  const name=stripCountrySuffix(r.horse||r.name||'—');
  const no=r.number||r.saddle_cloth||(_rcSlIdx+1);
  const draw=(r.draw&&r.draw!==0&&r.draw!=='0')?'('+r.draw+')':'';
  const jock=fmtJockey(r.jockey||r.jockeyName);
  const trainer=r.trainer||r.trainerName||'';
  const age=r.age?r.age+'yo':'';
  const form=r.form||'';
  const rpr=r.ofr||r.rpr||r.official_rating||r.officialRating||r.or||'';
  const wt=(function(){const _r=r.weight||r.lbs||r.stone_lbs||r.weight_lbs||'';if(!_r)return'';if(/[a-zA-Z\-]/.test(String(_r)))return String(_r);const n=parseInt(_r,10);if(isNaN(n))return String(_r);return Math.floor(n/14)+'st '+(n%14)+'lb';})();
  const sp=_rcSlPrice(r);
  const time=_rcSlRace.off||_rcSlRace.off_time||_rcSlRace.time||'—';
  const dist=formatDist(_rcSlRace.distance_f||_rcSlRace.distance_round||_rcSlRace.distance||_rcSlRace.dist||'');
  const going=_rcSlRace.going||'';

  // Profile notes from Puzzle Profiler
  const wl=getWL();
  const nl=name.toLowerCase().trim();
  const prof=wl.find(function(w){return(w.horse||'').toLowerCase().trim()===nl;});
  const profMeta=prof?(_RC_SL_REASONS[prof.reason||'eye-catcher']||_RC_SL_REASONS['eye-catcher']):null;
  const edge=prof?(function(){const mr=parseFloat(prof.myRating),or=parseFloat(prof.currentRating);return(mr&&or)?mr-or:null;}()):null;
  const alreadyIn=_rcSlShortlist.some(function(s){return s.name===name;});

  if(document.body.classList.contains('ui-new')){
    uiEl.innerHTML=_rcSlRenderCardNewHtml();
    _rcSlBindSwipe(document.getElementById('rc-sl-card'));
    return;
  }
  function _rcSlRenderCardNewHtml(){
    const _slBackFnNew=_rcSlReturnCourse?'rcSlBackToRace()':'rcSwView=\'course\';rcSwRenderUI();';
    const dots=_rcSlRunners.map(function(rr,n){
      const kept=_rcSlShortlist.some(function(s){return s.name===stripCountrySuffix(rr.horse||rr.name||'—');});
      if(n>_rcSlIdx)return'background:var(--nu-raised);';
      if(n===_rcSlIdx)return'background:#fff;';
      return kept?'background:var(--nu-accent);':'background:var(--nu-neg);';
    });
    const ev=_rcSlEv(r);
    const evText=ev!=null?(ev>=0?'+':'−')+Math.abs(Math.round(ev*100))+'%':'—';
    const silk=_rcResolveSilk(r);
    const plateBg=(r.silk_1||(silk&&silk.silk_1))||'var(--nu-raised)';
    const plateFg=(r.silk_1||(silk&&silk.silk_1))?_rcReadableTextOn(r.silk_1||silk.silk_1):'#fff';
    return '<div class="nu-sl-hdr-row">'
        +'<button class="nu-sl-back" onclick="'+_slBackFnNew+'"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"></path></svg>Racecard</button>'
        +'<button class="nu-sl-undo" onclick="rcSlUndo()">Undo</button>'
      +'</div>'
      +'<div class="nu-sl-title-row">'
        +'<h1 class="nu-sl-title">Keep or pass?</h1>'
        +'<span class="nu-sl-progress">'+(_rcSlIdx+1)+' of '+total+(_rcSlShortlist.length?', kept '+_rcSlShortlist.length:'')+'</span>'
      +'</div>'
      +'<div class="nu-sl-dots" aria-hidden="true">'+dots.map(function(s){return'<span class="nu-sl-dot" style="'+s+'"></span>';}).join('')+'</div>'
      +'<div class="nu-runner-card" id="rc-sl-card" style="margin-top:18px;overflow:hidden;">'
        +'<div class="nu-sl-plate'+(_rcSilkSrc(r)?' has-silk':'')+'" style="background:'+plateBg+';color:'+plateFg+';padding:16px;display:flex;justify-content:space-between;align-items:flex-end;">'
          +'<div>'+_vsSilk(_rcSilkSrc(r))+'<div style="font-size:15px;font-weight:600;">No. '+no+(draw?', Draw '+r.draw:'')+'</div>'
            +'<div style="font-family:var(--font-display);font-size:40px;line-height:.95;margin-top:8px;">'+name+'</div></div>'
          +'<div style="font-family:var(--font-display);font-size:44px;line-height:.9;">'+(sp||'—')+'</div>'
        +'</div>'
        +'<div style="padding:16px;display:flex;flex-direction:column;gap:14px;background:var(--nu-card);color:var(--nu-card-fg);">'
          +'<div class="nu-tcard-rating-cols" style="justify-content:space-between;">'
            +'<div class="nu-tcard-rating-col"><div class="nu-tcard-rating-num">'+((prof&&prof.myRating)||'—')+'</div><div class="nu-tcard-rating-lbl">My rating</div></div>'
            +'<div class="nu-tcard-rating-col"><div class="nu-tcard-rating-num">'+(rpr||'—')+'</div><div class="nu-tcard-rating-lbl">Official</div></div>'
            +'<div class="nu-tcard-rating-col"><div class="nu-tcard-rating-num">'+evText+'</div><div class="nu-tcard-rating-lbl">Value</div></div>'
          +'</div>'
          +'<div class="nu-ticket-divider" style="margin:0 -16px;"></div>'
          +_nuSpotHtml(r._spot)
          +'<div style="font-size:17px;line-height:1.4;min-height:60px;">'+_rcEsc(rcSay(r,_rcSlAll))+'</div>'
          +'<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">'
            +'<div><div style="font-size:12px;opacity:.75;">'+'Form'+'</div><div style="font-size:15px;font-weight:600;">'+(form||'—')+'</div></div>'
            +'<div><div style="font-size:12px;opacity:.75;">'+'Age and weight'+'</div><div style="font-size:15px;font-weight:600;">'+([age,wt].filter(Boolean).join(', ')||'—')+'</div></div>'
            +(_rcSlRace._day?[['RPR',r._rpr],['Topspeed',r._ts]].map(function(c){return'<div><div style="font-size:12px;opacity:.75;">'+c[0]+'</div><div style="font-size:15px;font-weight:600;">'+(c[1]||'—')+'</div></div>';}).join(''):'')
            +'<div><div style="font-size:12px;opacity:.75;">Jockey</div><div style="font-size:15px;font-weight:600;">'+(jock||'—')+'</div></div>'
            +'<div><div style="font-size:12px;opacity:.75;">Trainer</div><div style="font-size:15px;font-weight:600;">'+(trainer||'—')+'</div></div>'
          +'</div>'
        +'</div>'
      +'</div>'
      +'<div class="nu-sl-actions">'
        +'<button class="nu-sl-pass-btn" onclick="rcSlPass()">Pass</button>'
        +'<button class="nu-sl-keep-btn" onclick="rcSlAdd()">Keep</button>'
      +'</div>'
      +'<div class="nu-sl-swipe-hint">Or swipe left to pass, right to keep</div>';
  }

  const _slBackFn=_rcSlReturnCourse?'rcSlBackToRace()':'rcSwView=\'course\';rcSwRenderUI();';
  const toggleHTML='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">'
    +'<button onclick="'+_slBackFn+'" style="display:flex;align-items:center;gap:5px;background:none;border:none;color:var(--mut);font-family:var(--font);font-size:11px;font-weight:700;letter-spacing:.08em;cursor:pointer;padding:4px 0;text-transform:uppercase;">'
      +'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>'
      +'Back'
    +'</button>'
    +'<span style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:var(--mut);">Shortlist</span>'
    +'<div style="width:48px;"></div>'
  +'</div>';

  // Profile panel — reuses existing rc-profile-panel styles
  let profHtml='';
  if(prof){
    profHtml='<div class="rc-profile-panel" style="margin:0 -14px;border-top:1px solid var(--bdr);border-radius:0;">'
      +'<div class="rc-pp-header">'
        +'<span class="rc-pp-reason-badge" style="border-color:'+profMeta.col+';color:'+profMeta.col+';display:inline-flex;align-items:center;gap:4px;">'+profMeta.svg+' '+profMeta.label+'</span>'
        +(prof.myRating?'<span class="rc-pp-mr">MR '+prof.myRating+'</span>':'')
        +(prof.currentRating?'<span class="rc-pp-or">OR '+prof.currentRating+'</span>':'')
        +(edge!==null?(edge>0?'<span class="rc-sl-edge-pos">▲ +'+edge+'</span>':(edge<0?'<span class="rc-sl-edge-neg">▼ '+edge+'</span>':'')):'')
      +'</div>'
      +(prof.reasonNote?'<div class="rc-pp-note">"'+prof.reasonNote+'"</div>':'')
      +(prof.trainerIntel?'<div class="rc-pp-intel">'+prof.trainerIntel+'</div>':'')
      +(prof.conditionsNotes?'<div class="rc-pp-cond-notes">'+prof.conditionsNotes+'</div>':'')
    +'</div>';
  }

  // ── Silk: real image from API first, then real DB colours (silk_1/2,
  // merged in by _rcSlEnhanceSilks) — a flat neutral grey otherwise, never a
  // per-horse guess, since an invented colour here would read as real. ──
  const _silkUrl=r.silk_url||r.silk||r.colours_url||r.color_url||'';
  const _slkC=r.silk_1?{body:r.silk_1,accent:r.silk_2||r.silk_1}:{body:'#64748b',accent:'#94a3b8'};

  // Large Top-Trumps silk — real image preferred, generated SVG fallback
  const silkSVG=_silkUrl
    ?'<img src="'+_silkUrl+'" alt="silk" width="120" height="120" style="object-fit:contain;filter:drop-shadow(0 2px 8px rgba(0,0,0,.4));" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'">'
     +'<svg width="120" height="120" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:none;">'
       +'<ellipse cx="60" cy="62" rx="34" ry="38" fill="'+_slkC.body+'"/>'
       +'<path d="M26 62 Q60 48 94 62 Q60 76 26 62Z" fill="'+_slkC.accent+'" opacity=".7"/>'
       +'<ellipse cx="60" cy="30" rx="18" ry="10" fill="'+_slkC.body+'"/>'
       +'<rect x="42" y="26" width="36" height="8" rx="4" fill="'+_slkC.accent+'"/>'
       +'<circle cx="60" cy="22" r="12" fill="#f5d0a9"/>'
       +'<ellipse cx="55" cy="21" rx="5" ry="4" fill="rgba(0,0,0,.18)"/>'
       +'<ellipse cx="65" cy="21" rx="5" ry="4" fill="rgba(0,0,0,.18)"/>'
       +'<rect x="44" y="72" width="32" height="20" rx="5" fill="rgba(0,0,0,.25)"/>'
       +'<text x="60" y="87" text-anchor="middle" font-family="Arial Black,sans-serif" font-size="13" font-weight="900" fill="#fff">'+no+'</text>'
     +'</svg>'
    :'<svg width="120" height="120" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">'
       +'<ellipse cx="60" cy="62" rx="34" ry="38" fill="'+_slkC.body+'"/>'
       +'<path d="M26 62 Q60 48 94 62 Q60 76 26 62Z" fill="'+_slkC.accent+'" opacity=".7"/>'
       +'<ellipse cx="60" cy="30" rx="18" ry="10" fill="'+_slkC.body+'"/>'
       +'<rect x="42" y="26" width="36" height="8" rx="4" fill="'+_slkC.accent+'"/>'
       +'<circle cx="60" cy="22" r="12" fill="#f5d0a9"/>'
       +'<ellipse cx="55" cy="21" rx="5" ry="4" fill="rgba(0,0,0,.18)"/>'
       +'<ellipse cx="65" cy="21" rx="5" ry="4" fill="rgba(0,0,0,.18)"/>'
       +'<rect x="44" y="72" width="32" height="20" rx="5" fill="rgba(0,0,0,.25)"/>'
       +'<text x="60" y="87" text-anchor="middle" font-family="Arial Black,sans-serif" font-size="13" font-weight="900" fill="#fff">'+no+'</text>'
     +'</svg>';

  uiEl.innerHTML=toggleHTML
    +'<div id="rc-sl-card-wrap">'

    // ── Race context header ──
    +'<div class="rc-meeting rc-sl-race-header">'
      +'<div class="rc-meeting-hdr rc-mtg-pur" style="cursor:default;border-radius:12px;">'
        +'<div class="rc-meeting-info">'
          +'<div style="display:flex;align-items:baseline;gap:10px;">'
            +'<span class="rc-mtg-course">'+time+'</span>'
            +'<span style="font-size:14px;font-weight:700;color:rgba(255,255,255,.9);">'+_rcSlCourse+'</span>'
          +'</div>'
          +'<div class="rc-mtg-meta">'
            +(_rcSlRace.race_name||_rcSlRace.name||'')
            +(dist?' · '+dist:'')
            +(going?' · '+going:'')
          +'</div>'
        +'</div>'
        +'<div style="text-align:right;flex-shrink:0;">'
          +'<div style="font-size:11px;font-weight:700;color:rgba(255,255,255,.9);">'+(_rcSlIdx+1)+' / '+total+'</div>'
          +(_rcSlShortlist.length?'<div style="font-size:10px;color:rgba(255,255,255,.75);margin-top:2px;">★ '+_rcSlShortlist.length+' picked</div>':'')
        +'</div>'
      +'</div>'
      +'<div style="height:3px;background:rgba(255,255,255,.15);">'
        +'<div style="width:'+pct+'%;height:100%;background:var(--blu);transition:width .3s;"></div>'
      +'</div>'
    +'</div>'

    // ── Top Trumps card ──
    +'<div class="rc-sl-card rc-meeting" id="rc-sl-card" style="overflow:hidden;padding:0;">'

      // Silk panel — coloured band with big silk in centre
      +'<div style="background:linear-gradient(160deg,'+_slkC.body+'dd,'+_slkC.body+'99);padding:20px 14px 16px;display:flex;flex-direction:column;align-items:center;gap:10px;position:relative;">'
        // OR chip top-right
        +(rpr?'<span style="position:absolute;top:12px;right:12px;font-size:12px;font-weight:800;font-family:var(--font);padding:3px 10px;border-radius:20px;background:rgba(255,255,255,.2);border:1px solid rgba(255,255,255,.4);color:#fff;letter-spacing:.04em;">'+rpr+'</span>':'')
        // Draw chip top-left
        +(draw?'<span style="position:absolute;top:12px;left:12px;font-family:var(--font);font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;background:rgba(0,0,0,.25);color:#fff;padding:3px 8px;border-radius:6px;">Draw '+draw+'</span>':'')
        // Silk
        +silkSVG
        // Horse name below silk
        +'<div style="text-align:center;">'
          +'<div style="font-family:var(--font);font-size:26px;font-weight:900;color:#fff;letter-spacing:.3px;line-height:1;text-shadow:0 1px 4px rgba(0,0,0,.4);">'+name+'</div>'
          +(age||wt?'<div style="font-size:11px;color:rgba(255,255,255,.75);margin-top:4px;">'+[age,wt].filter(Boolean).join(' · ')+'</div>':'')
        +'</div>'
      +'</div>'

      // Comment / Spotlight — always visible above stats grid
      +(r.comment||r.spotlight?
        '<div style="padding:10px 14px 12px;border-top:2px solid '+_slkC.body+';background:rgba(245,158,11,.04);">'
          +'<div style="font-family:var(--font);font-size:8px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#f59e0b;margin-bottom:5px;">Comment</div>'
          +'<div style="font-size:12px;line-height:1.65;color:var(--txt);">'+_rcEsc((r.comment||r.spotlight||'').trim())+'</div>'
        +'</div>'
       :'')

      // Stats grid — Form/Weight then Jockey/Trainer
      +'<div style="display:grid;grid-template-columns:1fr 1fr;border-top:'+(r.comment||r.spotlight?'1px':'2px')+' solid '+(r.comment||r.spotlight?'var(--bdr)':_slkC.body)+';">'
        // Row 1: Form | Weight
        +'<div style="padding:10px 14px;border-right:1px solid var(--bdr);border-bottom:1px solid var(--bdr);">'
          +'<div style="font-family:var(--font);font-size:8px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);margin-bottom:2px;">Form</div>'
          +'<div style="font-size:15px;font-weight:800;letter-spacing:3px;color:var(--txt);font-family:var(--font-ui);">'+(form||'—')+'</div>'
        +'</div>'
        +'<div style="padding:10px 14px;border-bottom:1px solid var(--bdr);">'
          +'<div style="font-family:var(--font);font-size:8px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);margin-bottom:2px;">Weight</div>'
          +'<div style="font-size:14px;font-weight:700;color:var(--txt);">'+(wt||'—')+'</div>'
        +'</div>'
        // Row 2: Jockey | Trainer
        +'<div style="padding:10px 14px;border-right:1px solid var(--bdr);">'
          +'<div style="font-family:var(--font);font-size:8px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);margin-bottom:2px;">Jockey</div>'
          +'<div style="font-size:13px;font-weight:700;color:var(--txt);line-height:1.2;">'+(jock||'—')+'</div>'
        +'</div>'
        +'<div style="padding:10px 14px;">'
          +'<div style="font-family:var(--font);font-size:8px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);margin-bottom:2px;">Trainer</div>'
          +'<div style="font-size:13px;font-weight:700;color:var(--txt);line-height:1.2;">'+(trainer||'—')+'</div>'
        +'</div>'
      +'</div>'

      // Profile panel (if horse is in Profiler)
      +profHtml

    +'</div>'

    // ── Pass / Shortlist buttons ──
    +'<div class="rc-sl-actions">'
      +'<button class="rc-sl-btn-pass" onclick="rcSlPass()">✕  Pass</button>'
      +(alreadyIn
        ?'<button class="rc-sl-btn-shortlist rc-sl-btn-added" onclick="rcSlUnshortlist()">★  Added</button>'
        :'<button class="rc-sl-btn-shortlist" onclick="rcSlAdd()">★  Shortlist</button>'
      )
    +'</div>'

    +(_rcSlShortlist.length
      ?'<div style="text-align:center;margin-top:10px;">'
        +'<button class="btn bout bsm" onclick="rcSlRenderSummary()">Review shortlist ('+_rcSlShortlist.length+') →</button>'
      +'</div>'
      :'')

    +'</div>';

  _rcSlBindSwipe(document.getElementById('rc-sl-card'));
}

// ── Swipe gesture binding ──────────────────────────────────────────
function _rcSlBindSwipe(el){
  if(!el)return;
  let startX=0,startY=0,dragging=false;
  el.addEventListener('touchstart',function(e){
    startX=e.touches[0].clientX;startY=e.touches[0].clientY;dragging=true;
    el.style.transition='none';
  },{passive:true});
  el.addEventListener('touchmove',function(e){
    if(!dragging)return;
    const dx=e.touches[0].clientX-startX;
    const dy=e.touches[0].clientY-startY;
    if(Math.abs(dx)>Math.abs(dy)){
      el.style.transform='translateX('+dx+'px) rotate('+(dx*0.04)+'deg)';
      el.style.opacity=String(1-Math.abs(dx)/400);
    }
  },{passive:true});
  el.addEventListener('touchend',function(e){
    if(!dragging)return;dragging=false;
    const dx=e.changedTouches[0].clientX-startX;
    el.style.transition='transform .25s,opacity .25s';
    if(dx>80){
      el.style.transform='translateX(120%) rotate(15deg)';
      el.style.opacity='0';
      setTimeout(rcSlAdd,240);
    } else if(dx<-80){
      el.style.transform='translateX(-120%) rotate(-15deg)';
      el.style.opacity='0';
      setTimeout(rcSlPass,240);
    } else {
      el.style.transform='';el.style.opacity='1';
    }
  },{passive:true});
}

// ── Actions ────────────────────────────────────────────────────────
function _rcSlPrice(r){return String(r.sp||r.price||r.odds||r._slPrice||'');}
function _rcSlEv(r){
  if(r._slEv!=null)return +r._slEv;
  if(_rcSlRace._day)return null;
  const v=_rcFindValueRunner(_rcSlCourse,_rcSlRace.off_dt,_rcSlName(r));
  return v&&v.ev!=null?+v.ev:null;
}
function _rcSlWeight(r){
  const w=r.weight||r.lbs||r.stone_lbs||r.weight_lbs||'';
  if(!w||/[a-zA-Z\-]/.test(String(w)))return String(w);
  const n=parseInt(w,10);
  return isNaN(n)?String(w):Math.floor(n/14)+'st '+(n%14)+'lb';
}
function _rcSlEntry(r){
  return{
    name:_rcSlName(r),
    no:r.number||r.saddle_cloth||(_rcSlAll.indexOf(r)+1),
    jockey:fmtJockey(r.jockey||r.jockeyName),
    trainer:r.trainer||r.trainerName||'',
    odds:_rcSlPrice(r),
    or:r.ofr||r.rpr||r.official_rating||r.officialRating||r.or||'',
    form:r.form||'',
    course:_rcSlCourse,
    time:_rcSlRace.off||_rcSlRace.off_time||_rcSlRace.time||'—',
    raceName:_rcSlRace.race_name||_rcSlRace.name||'',
    _raw:r
  };
}
// Puts a horse on or takes it off, keeping the list in racecard order
function _rcSlSet(r,on){
  const name=_rcSlName(r);
  _rcSlShortlist=_rcSlShortlist.filter(function(k){return k.name!==name;}).concat(on?[_rcSlEntry(r)]:[]);
  const order=_rcSlAll.map(_rcSlName);
  _rcSlShortlist.sort(function(a,b){return order.indexOf(a.name)-order.indexOf(b.name);});
}
function rcSlAdd(){
  const r=_rcSlRunners[_rcSlIdx];
  if(!r)return;
  _rcSlSet(r,true);
  _rcSlIdx++;
  _rcSlSave();
  rcSlRenderCard();
}

function rcSlPass(){
  const r=_rcSlRunners[_rcSlIdx];
  _rcSlIdx++;
  _rcSlSave();
  rcSlRenderCard();
}

// Undo (ui-new only, redesign/designs/Shortlist.html) — steps back one runner
// and reverses what was decided for it. Before the first it's the Knockout's start page.
function rcSlUndo(){
  if(_rcSlIdx<=0){_rcKoOn=true;rcKoRender();return;}
  _rcSlIdx--;
  const r=_rcSlRunners[_rcSlIdx];
  if(r){
    _rcSlSet(r,false);
    _rcSlSave();
  }
  rcSlRenderCard();
}

function rcSlUnshortlist(){
  const r=_rcSlRunners[_rcSlIdx];
  if(!r)return;
  const name=stripCountrySuffix(r.horse||r.name||'—');
  _rcSlShortlist=_rcSlShortlist.filter(function(s){return s.name!==name;});
  _rcSlSave();
  rcSlRenderCard(); // re-render to show Pass state
}

// ── Step 4: Summary screen ─────────────────────────────────────────
// "Start again" (ui-new only) — replays the same race from the first
// runner with every keep/pass decision cleared.
function rcSlStartAgain(){
  _rcSlIdx=0;
  _rcSlShortlist=[];
  _rcSlSave();
  rcSlRenderCard();
}

function rcSlRenderSummary(){
  const uiEl=_rcSlEl();
  if(!uiEl)return;

  if(document.body.classList.contains('ui-new')){
    // Two or more go straight into the Knockout, one is the pick
    const left=_rcSlShortlist.length;
    if(left>1){rcKoFromCut();return;}
    uiEl.innerHTML=left?_slPickHtml()
      :_vsHead('Nobody kept',_vsRaceLabel(),'rcSlUndo()')
        +'<div style="font-size:17px;line-height:1.5;margin:18px 0 14px;">You passed on all '+_rcSlRunners.length+'. That’s a fair answer too.</div>'
        +_vsFoot('rcKoAgain()');
    return;
  }

  const _slBackFn2=_rcSlReturnCourse?'rcSlBackToRace()':'rcSwView=\'course\';rcSwRenderUI();';
  const toggleHTML='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">'
    +'<button onclick="'+_slBackFn2+'" style="display:flex;align-items:center;gap:5px;background:none;border:none;color:var(--mut);font-family:var(--font);font-size:11px;font-weight:700;letter-spacing:.08em;cursor:pointer;padding:4px 0;text-transform:uppercase;">'
      +'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>'
      +'Back'
    +'</button>'
    +'<span style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:var(--mut);">Shortlist</span>'
    +'<div style="width:48px;"></div>'
  +'</div>';

  if(!_rcSlShortlist.length){
    uiEl.innerHTML=toggleHTML
      +'<div style="text-align:center;padding:40px 20px;">'
        +'<div style="font-size:32px;margin-bottom:12px;">🤷</div>'
        +'<div style="font-weight:700;font-size:16px;margin-bottom:8px;">Nothing shortlisted</div>'
        +'<div style="font-size:13px;color:var(--mut);margin-bottom:20px;">You passed on everyone in this race.</div>'
        +'<button class="btn bout" onclick="rcSwView=\'shortlist\';rcSwRenderUI();">Pick another race</button>'
      +'</div>';
    return;
  }

  // Render using full racecard runner rows
  const runners=_rcSlShortlist.map(function(s){return s._raw||s;});
  const fakeEl=document.createElement('div');
  const fakeRace=Object.assign({},_rcSlRace,{runners:runners,horses:runners});
  const _slCourse=_rcSlCourse||'Unknown';
  const savedMeetings=rcSwRacesByMeeting;
  rcSwRacesByMeeting={[_slCourse]:[fakeRace]};
  rcSwRenderRunners(0,_slCourse,fakeEl);
  rcSwRacesByMeeting=savedMeetings;

  uiEl.innerHTML=toggleHTML
    +'<div style="margin-top:12px;">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">'
        +'<div style="font-size:9px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--blu);">★ Your Shortlist ('+_rcSlShortlist.length+')</div>'
        +'<button class="btn bout bsm" onclick="rcSwView=\'shortlist\';rcSwRenderUI();">Review another race</button>'
      +'</div>'
      +fakeEl.innerHTML
    +'</div>';
}

function _rcSlBetOn(s){openBetFlow('real',s.name,s.course,s.time,s.jockey,s.trainer,s.raceName);}
function _rcSlTrack(s){
  getWL().push({
    id:gid(),horse:s.name,trainer:s.trainer,
    currentRating:orNumber(s.or),myRating:'',
    reason:'eye-catcher',reasonNote:'Added from shortlist',
    orHistory:orNumber(s.or)?[{or:orNumber(s.or),date:td()}]:[],observations:[],targets:[],
    createdAt:Date.now()
  });
  save();
}

