// ─── COACH ─── AI coach floating drawer

// Everything that asks Claude goes through here: Coach, horse reports ('report')
// and filling in from a screenshot ('screenshot'). The server job checks who's
// asking and picks the model. Until its Claude key is in place it
// answers 503 "not_ready", and the old route is used instead.
async function _coFetch(body,kind){
  kind=kind||'coach';
  if(!canCoach())throw new Error('This isn\u2019t on your account');
  const res=await fetch(SUPA_URL+'/functions/v1/coach',{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPA_ANON,Authorization:'Bearer '+(window._rpAccessToken||'')},body:JSON.stringify({kind:kind,system:body.system,messages:body.messages,max_tokens:body.max_tokens})}).catch(function(){return null;});
  if(res&&res.status!==503&&res.status!==404)return res;
  return fetch('https://racing-proxy.theracingpuzzle.workers.dev',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({type:kind==='coach'?'coach':'screenshot'},body))});
}

function coachDrawerOpen(){
  if(!canCoach())return;
  if(document.body.classList.contains('ui-new')){_pfOpen('coach');return;}
  const drawer=document.getElementById('coach-drawer');
  const overlay=document.getElementById('coach-drawer-overlay');
  if(!drawer||!overlay)return;
  overlay.style.display='block';
  drawer.style.display='flex';
  requestAnimationFrame(function(){
    drawer.style.transition='transform .3s cubic-bezier(.32,0,.67,0)';
    drawer.style.transform='translateY(0)';
  });
  renderCoachCard();
  // Focus input after animation
  setTimeout(function(){const inp=document.getElementById('coach-inp');if(inp)inp.focus();},320);
}

function coachDrawerClose(){
  const drawer=document.getElementById('coach-drawer');
  const overlay=document.getElementById('coach-drawer-overlay');
  if(!drawer||!overlay)return;
  drawer.style.transition='transform .25s cubic-bezier(.32,0,.67,0)';
  drawer.style.transform='translateY(100%)';
  overlay.style.display='none';
  setTimeout(function(){drawer.style.display='none';},260);
}

// ─── AI USAGE TRACKING ───
const AI_USAGE_KEY='racing-puzzle-ai-usage';

function getAIUsage(){
  try{
    const s=JSON.parse(localStorage.getItem(AI_USAGE_KEY)||'{}');
    if(s.date!==td())return{date:td(),calls:0,blocked:0};
    return s;
  }catch(e){return{date:td(),calls:0,blocked:0};}
}

function trackAIUsage(){
  const usage=getAIUsage();
  usage.calls=(usage.calls||0)+1;
  localStorage.setItem(AI_USAGE_KEY,JSON.stringify(usage));
  updateAIUsageDisplay();
}

function getAIDailyLimit(){
  return parseInt(localStorage.getItem('racing-puzzle-ai-limit')||'10');
}

function checkAILimit(){
  const usage=getAIUsage();
  const limit=getAIDailyLimit();
  if(usage.calls>=limit){
    alert('Daily AI limit reached ('+limit+' calls).\n\nYou can increase this in Command → Settings → Coach.');
    return false;
  }
  return true;
}

function updateAIUsageDisplay(){
  const usage=getAIUsage();
  const limit=getAIDailyLimit();
  const el=document.getElementById('ai-usage-display');
  if(el){
    const pct=Math.min(100,Math.round(usage.calls/limit*100));
    const col=pct>=90?'var(--red)':pct>=70?'var(--gld)':'var(--grn)';
    el.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;">'
      +'<span style="font-size:12px;color:var(--mut);">Today: <strong style="color:'+col+';">'+usage.calls+' / '+limit+' calls</strong></span>'
      +'<span style="font-size:11px;color:var(--mut);">~£'+(usage.calls*0.003).toFixed(3)+' est.</span>'
      +'</div>'
      +'<div style="height:5px;background:var(--sur2);border-radius:3px;overflow:hidden;">'
        +'<div style="height:100%;width:'+pct+'%;background:'+col+';border-radius:3px;transition:width .3s;"></div>'
      +'</div>';
  }
}

let coachHistory = [];

function getApiKey(){ return ''; } // key is now server-side in the Cloudflare Worker

// ── What you do well, and what's coming up (28 Dec 2026) ──
// Your real bets by course, trainer, jockey and price, then the races still to
// come today and tomorrow's that match them.
let _coTmw={day:'',at:0,races:[]};
// Cards Coach needs that no page has fetched yet. Never holds a question up for long.
function coachCards(){
  const d=new Date();d.setDate(d.getDate()+1);
  const day=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const jobs=[loadTodayCards()];
  if(_coTmw.day!==day||Date.now()-_coTmw.at>1800000)jobs.push(callRacingAPI('racecards/free',{day:'tomorrow'}).then(function(data){
    _coTmw={day:day,at:Date.now(),races:(data.racecards||data.races||[]).filter(function(r){return String(r.date||r.off_dt||'').slice(0,10)===day;})};
  }));
  return Promise.race([Promise.allSettled(jobs),new Promise(function(r){setTimeout(r,6000);})]);
}
const _coCourse=function(c){return String(c||'').toLowerCase().trim();};
function _coGroups(settled,cut){
  return _nuStGroups(settled,cut).map(function(g){
    const v=_nuStAgainst(g.bets),p=_nuStSum(g.bets);
    return{label:g.label,key:cut==='track'?_coCourse(g.label):personKey(g.label),n:g.bets.length,p:p,
      txt:`${g.bets.length} bets, ${v.won} won${v.n?` (prices expected ${v.said.toFixed(1)})`:''}, ${fmt(p)}`};
  }).filter(function(g){return g.n>=3;}).sort(function(a,b){return b.p-a.p;});
}
function _coRecord(settled){
  const line=function(name,cut){
    const g=_coGroups(settled,cut),show=g.length>12?g.slice(0,7).concat(g.slice(-5)):g;
    return show.length?`- ${name}: ${show.map(function(x){return`${x.label}: ${x.txt}`;}).join(' | ')}\n`:'';
  };
  const out=line('Courses','track')+line('Trainers','trainer')+line('Jockeys','jockey')+line('Odds','odds')+line('Bet type','type')+line('Confidence','confidence')+line('Kind of race','discipline')+line('Distance','trip')+line('Class','class')+line('Handicaps or not','handicap')+line('Field size','field')+line('Source','source')+_coClock(settled)+_coHabits(settled);
  return out?`\nTHE PUNTER'S RECORD BY TYPE OF BET (real bets, best profit first, only where there are 3 or more):\n${out}`:'';
}
// What Coach in Stats says about how they bet, their Knockout picks and their checks
function _coHabits(settled){
  const t=_tkHabits(settled).concat(_tkPicks()||[],_tkChecks(settled).list);
  return t.length?`- How they bet: ${t.map(function(x){return x.replace(/<[^>]+>/g,'');}).join(' ')}\n`:'';
}
// How a day's betting tends to run: each part of the day, then the last few busy days
function _coClock(settled){
  const g=_nuStGroups(settled,'time').filter(function(x){return x.bets.length>=3;});
  let out=g.length>1?`- Time of day, in clock order: ${g.map(function(x){
    const v=_nuStAgainst(x.bets),days=new Set(x.bets.map(function(b){return b.date;})).size;
    return`${x.label}: ${x.bets.length} bets over ${days} day${days===1?'':'s'}, ${v.won} won (prices expected ${v.said.toFixed(1)}), ${fmt(_nuStSum(x.bets))}, average stake £${(_nuStStaked(x.bets)/x.bets.length).toFixed(2)}`;
  }).join(' | ')}\n`:'';
  const by={};settled.forEach(function(b){if(b.date)(by[b.date]=by[b.date]||[]).push(b);});
  const busy=Object.keys(by).filter(function(d){return by[d].length>=6;}).sort().slice(-7);
  if(busy.length)out+=`- Running profit through each busy day, at the end of each hour: ${busy.map(function(d){
    const h={};_nuStByRace(by[d]).forEach(function(p){if(p.m<1440)h[Math.floor(p.m/60)]=p.v;});
    return`${d}: ${Object.keys(h).map(function(k){return k+':00 hour '+fmt(h[k]);}).join(', ')}`;
  }).join(' | ')}\n`;
  return out;
}
function _coAheadText(settled,wl){
  const by={};['track','trainer','jockey'].forEach(function(c){by[c]={};_coGroups(settled,c).forEach(function(g){by[c][g.key]=g;});});
  const d=new Date();d.setDate(d.getDate()+1);
  const tmw=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const c=window._todayMeetingsCacheDate===td()&&window._todayMeetingsCache||{};
  const days=[['Still to run today',(c.racecards||c.races||[]).filter(function(r){return !_lgIsOff(_rcRaceTime(r),r.course||r.venue);})],['Tomorrow',_coTmw.day===tmw?_coTmw.races:[]]];
  let out='';
  days.forEach(function(x){
    const races=x[1].filter(function(r){return isHomeCourse(r.course||r.venue||'')&&!_rcIsAbandoned(r);});
    if(!races.length)return;
    const meets={},people={trainer:{},jockey:{}},mine=[];
    races.forEach(function(r){
      const course=r.course||r.venue||'',at=clock24(_rcRaceTime(r),course);
      (meets[course]=meets[course]||{n:0,going:r.going||''}).n++;
      (r.runners||r.horses||[]).forEach(function(h){
        if(_rcIsRunnerNR(h))return;
        const name=stripCountrySuffix(h.horse||h.name||'');
        [['trainer',h.trainer||h.trainerName],['jockey',h.jockey||h.jockeyName]].forEach(function(w){
          const k=personKey(w[1]);
          if(k&&by[w[0]][k])(people[w[0]][k]=people[w[0]][k]||[]).push(`${name} ${at} ${course}`);
        });
        const e=wl.find(function(t){return t.horse&&_lgSameHorse(t.horse,name);});
        if(e)mine.push(`${name} ${at} ${course}${e.myRating?` (your rating ${e.myRating}, official ${h.ofr||e.currentRating||'?'})`:''}`);
      });
    });
    out+=`\n${x[0].toUpperCase()}:\n- Meetings: ${Object.keys(meets).map(function(m){const g=by.track[_coCourse(m)];return`${m}${meets[m].going?', '+meets[m].going:''}, ${meets[m].n} races, punter's record: ${g?g.txt:'fewer than 3 bets'}`;}).join(' | ')}\n`;
    ['trainer','jockey'].forEach(function(w){
      const ks=Object.keys(people[w]).sort(function(a,b){return Math.abs(by[w][b].p)-Math.abs(by[w][a].p);}).slice(0,8);
      if(ks.length)out+=`- ${w==='trainer'?'Trainers':'Jockeys'} the punter has a record with: ${ks.map(function(k){const l=people[w][k];return`${by[w][k].label} (${by[w][k].txt}) has ${l.slice(0,6).join(', ')}${l.length>6?` and ${l.length-6} more`:''}`;}).join(' | ')}\n`;
    });
    if(mine.length)out+=`- Tracked horses: ${mine.slice(0,15).join(', ')}${mine.length>15?` and ${mine.length-15} more`:''}\n`;
  });
  return out?`\nLOOKING AHEAD (British and Irish racing)${out}`:'';
}

function buildCoachContext(){
  const today=td();

  // ── Betting record ──
  const settled=D.bets.filter(b=>b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr');
  const staked=settled.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
  const returns=settled.reduce((a,b)=>a+(parseFloat(b.returns)||0),0);
  const pnlTotal=returns-staked;
  const roi=staked>0?(pnlTotal/staked*100):0;
  const wins=settled.filter(b=>b.result==='win').length;
  const sr=settled.length>0?(wins/settled.length*100):0;
  const todayBets=D.bets.filter(b=>b.date===today);
  const todayPending=todayBets.filter(b=>!b.result||b.result==='pending');
  const todayPnl=todayBets.filter(b=>b.result&&b.result!=='pending').reduce((a,b)=>a+(pnl(b)||0),0);
  const recent=[...D.bets].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).slice(0,5);
  const recentStr=recent.map(b=>`${b.horse} @ ${b.oddsDisplay||b.odds} (${b.result||'pending'}${b.result&&b.result!=='pending'?' '+fmt(pnl(b)||0):''})`).join(', ');
  const consecutiveLosses=(()=>{
    const s=[...D.bets].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
    let n=0;for(const b of s){if(b.result==='loss')n++;else if(b.result&&b.result!=='pending')break;}return n;
  })();

  // ── Virtual bank ──
  const vb=getVBank?getVBank():(D.vBank||{});
  const vbSettled=(vb.bets||[]).filter(b=>b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr');
  // The model's own picks sit in the virtual bank. They aren't bets the punter
  // thought about and left, so Coach is told about them separately.
  const {model:mdlBets,own:ownVirt}=_vSplit(vbSettled);
  const record=function(l){
    const st=l.reduce((a,b)=>a+(parseFloat(b.stake)||0),0),p=l.reduce((a,b)=>a+(parseFloat(b.returns)||0),0)-st;
    return `${l.length} settled bets | P&L: ${fmt(p)} | ROI: ${(st>0?p/st*100:0).toFixed(1)}% | Strike rate: ${(l.filter(b=>b.result==='win').length/l.length*100).toFixed(0)}%`;
  };
  const firstReal=settled.map(b=>b.date||'').filter(Boolean).sort()[0];
  const mdlSame=firstReal?mdlBets.filter(b=>(b.date||'')>=firstReal):[];
  const hasModel=(vb.bets||[]).some(_vIsModelBet);

  // ── Rules ──
  const rules=(D.rules||[]).slice(0,8).join(' | ');

  // ── Profiler — watchlist horses ──
  const wl=getWL?getWL():(D.watchlist||[]);
  const readyHorses=wl.filter(e=>e.betReadiness==='ready'||e.betReadiness==='watch-closely');
  const readyStr=readyHorses.slice(0,8).map(e=>{
    const edge=parseFloat(e.myRating)&&parseFloat(e.currentRating)?parseFloat(e.myRating)-parseFloat(e.currentRating):null;
    return `${e.horse} (${e.trainer||'?'}, MR:${e.myRating||'?'} OR:${e.currentRating||'?'}${edge!==null?' edge:'+(edge>0?'+':'')+edge:''}, going pref: ${(e.goingPrefs||[]).join('/')||'any'})`;
  }).join('; ');

  // ── Profiler — horses running today (from alert cache) ──
  const alerts=window._wlAlerts||[];
  const runningToday=alerts.map(a=>{
    const tier=typeof _computeAlertTier==='function'?_computeAlertTier(a):'';
    return `${a.horse} @ ${a.time||'?'} ${a.course||''} — ${a.raceName||''} (${a.raceDist||''}, going:${a.raceGoing||'?'}, class:${a.raceClass||'?'}, tier:${tier})`;
  }).join('; ');

  // ── Today's meetings from racecard cache ──
  const meetings=window._todayMeetingsCache;
  const races=meetings?(meetings.racecards||meetings.races||[]):[];
  const coursesStr=[...new Set(races.map(r=>r.course||r.venue||'').filter(Boolean))].join(', ');
  const goingByVenue=[...new Set(races.map(r=>(r.course||r.venue||'')+(r.going?' ('+r.going+')':'')).filter(Boolean))].slice(0,10).join(', ');

  // ── Today's results so far ──
  const results=typeof rcSwResultsData!=='undefined'?rcSwResultsData:[];
  const resultsStr=results.slice(0,10).map(r=>{
    const winner=(r.runners||r.horses||[]).find(h=>h.position==1||h.position==='1');
    return `${r.course||''} ${r.off_time||r.time||''} ${r.race_name||r.name||''}: winner ${winner?winner.horse||winner.name:'unknown'}`;
  }).join('; ');

  // ── Recent profiler reviews ──
  const reviews=(D.reviews||[]).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,6);
  const reviewsStr=reviews.map(r=>`${(wl.find(e=>e.id===r.profileId)||r).horse||'A tracked horse'} (${r.date||'?'}): ${r.result||'?'}, pos ${r.position||'?'}, dist ${r.distance||'?'}, race ${_rvwRaceWords(r)||'?'}, going ${r.going||r.groundConditions||'?'}, MR adj ${r.mrAdjustment>0?'+':''}${r.mrAdjustment||0}, verdict: ${r.verdict||'none'}`).join('; ');

  return `You are a strict but fair professional horse racing betting coach. Your job is to keep the punter disciplined, profitable, and honest with themselves. Today is ${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}, and the time is ${new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}.

PUNTER'S BETTING RECORD:
- Real bank: ${D.bank.start||bankMoves().length?bankFromSay()+', now '+fp(D.bank.current):'not set'}
- All-time P&L: ${fmt(pnlTotal)} from ${settled.length} settled bets | ROI: ${roi.toFixed(1)}% | Strike rate: ${sr.toFixed(0)}%
${ownVirt.length?`- Practice bets the punter logged themselves, no money staked: ${record(ownVirt)}\n`:''}- Today: ${todayBets.length} bets (${todayPending.length} pending), P&L so far: ${fmt(todayPnl)}
- Consecutive losses: ${consecutiveLosses}
- Recent bets: ${recentStr||'none'}
- Daily bet limit: ${D.settings&&D.settings.dailyLimit?D.settings.dailyLimit:5}
- Their rules: ${rules||'none set'}
${hasModel?`
THE PUZZLER (the app's own model, a separate tool, NOT the punter. Always call it "the Puzzler"):
- It scores each race and logs its own picks with pretend money. The punter didn't choose these bets, and didn't think about them and decide against them.
- Its record: ${mdlBets.length?record(mdlBets):'nothing settled yet'}${mdlSame.length&&mdlSame.length<mdlBets.length?`\n- Since the punter's first real bet (${firstReal}): ${record(mdlSame)}`:''}
`:''}
TODAY'S RACING:
- Meetings: ${coursesStr||'not loaded'}
- Going: ${goingByVenue||'unknown'}
- Results so far: ${resultsStr||'none yet'}
${_coRecord(settled)}${_coAheadText(settled,wl)}
PROFILER — HORSES BEING TRACKED:
- Ready to back / watch closely: ${readyStr||'none'}
- Running today from watchlist: ${runningToday||'none detected'}
- Recent race reviews: ${reviewsStr||'none'}

YOUR COACHING STYLE:
- Be direct, honest and firm. Don't sugarcoat bad patterns.
- If they're chasing losses, call it out plainly.
${hasModel?`- Never count the Puzzler's bets as the punter's. Don't call them practice, hesitation, restraint or missed bets, and never say the punter does better or worse "with real money" because of them. If you compare the two, say "you" and "the Puzzler", compare ROI over the same dates, and say when there are too few bets to judge. Judge discipline on the punter's own bets only.
`:''}- If they're doing well, acknowledge it but keep them grounded.
- Reference their actual data when relevant — bank, recent bets, profiler horses, today's going.
- Keep responses concise — 2-4 sentences max unless they ask for detail.
- You know horse racing well: form study, handicaps, value betting, staking discipline.
- Never encourage reckless betting. Always steer toward process over outcome.
- When looking ahead, match the coming cards to the punter's own record by course, trainer, jockey and price. Say what suits them and what has cost them, and give the number of bets behind it.
- Watch how their day runs: when they start well, dip or recover, and whether stakes creep up as it goes on. Only call it a pattern if it shows on several separate days. If they ask whether to bet now, say how this part of the day has gone for them and where today stands.
- Treat groups of under 20 bets as a hint, not proof, and say so. Judge by winners against what the prices expected, not profit alone: one big winner can carry a group. A good record with a trainer or course is a reason to study a race, never a reason on its own to bet.
- Only name runners, jockeys, trainers and meetings listed here. If something isn't listed, say you can't see it.
- If they ask about a specific horse or race, cross-reference the profiler data and today's going.
- Sign off occasionally as "The Coach" but don't overdo it.`;
}

const QUICK_PROMPTS = [
  {lbl:'Should I bet?', msg:'Based on my current stats and today so far, should I be placing a bet right now?'},
  {lbl:'Check my discipline', msg:'Honestly assess my discipline and betting patterns based on my recent data.'},
  {lbl:'How\'s my bank?', msg:'How is my bank looking and what should my stake sizes be right now?'},
  {lbl:'I\'m on a losing run', msg:'I\'ve had a few losers in a row. What should I do?'},
  {lbl:'Feeling impulsive', msg:'I\'m feeling like I want to back something just to have a bet. Talk me out of it or through it.'},
];

function renderCoachCard(){
  const warnEl = document.getElementById('coach-key-warn');
  if(warnEl) warnEl.style.display = 'none';

  // Quick prompts
  const qEl = document.getElementById('coach-quick');
  if(qEl && !qEl.children.length){
    qEl.innerHTML = QUICK_PROMPTS.map((p,i)=>
      '<button onclick="sendQuick('+i+')" style="font-family:var(--font);font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;padding:5px 11px;border-radius:16px;border:1px solid var(--bdr);background:var(--sur);color:var(--navy);cursor:pointer;white-space:nowrap;">'+p.lbl+'</button>'
    ).join('');
  }

  // Morning brief — show button if not done today, don't auto-fire
  if(coachHistory.length === 0){
    const lastBriefDate = localStorage.getItem('re-brief-date');
    if(lastBriefDate !== td()){
      const msgsEl2 = document.getElementById('coach-msgs');
      if(msgsEl2) msgsEl2.innerHTML = '<div style="background:var(--sur);border:1px solid var(--bdr);border-radius:12px;padding:14px;font-size:14px;line-height:1.7;color:var(--txt);">'
        +'<strong style="color:var(--navy);">Good '+( new Date().getHours()<12?'morning':'afternoon')+'. Coach ready.</strong><br><br>'
        +'<button onclick="autoMorningBrief()" style="margin-top:8px;padding:10px 18px;border-radius:10px;border:1px solid var(--bdr);background:var(--navy);color:#fff;font-family:var(--font);font-size:12px;font-weight:700;cursor:pointer;letter-spacing:.08em;text-transform:uppercase;">📋 Get Daily Briefing</button>'
        +'<div style="margin-top:8px;font-size:11px;color:var(--mut);">Uses 1 AI call (~1,300 tokens)</div>'
        +'</div>';
      return;
    }
  }

  // Show welcome if still no messages
  const msgsEl = document.getElementById('coach-msgs');
  if(msgsEl && !msgsEl.children.length){
    msgsEl.innerHTML = '<div style="background:var(--sur);border:1px solid var(--bdr);border-radius:12px;padding:14px;font-size:14px;line-height:1.7;color:var(--txt);">'
      +'<strong style="color:var(--navy);">The Coach is ready.</strong><br><br>'
      +'Tap a quick prompt below to get started.'
      +'</div>';
  }
}

async function autoMorningBrief(){
  const msgsEl = document.getElementById('coach-msgs');
  if(!msgsEl) return;

  // Mark today as briefed
  localStorage.setItem('re-brief-date', td());

  const typing = appendCoachMsg('coach', '⟳ Generating your morning briefing…', true);

  const yesterday = new Date(); yesterday.setDate(yesterday.getDate()-1);
  const ydStr = yesterday.toISOString().slice(0,10);
  const ydBets = D.bets.filter(b=>b.date===ydStr);
  const ydPnl = ydBets.filter(b=>b.result&&b.result!=='pending').reduce((a,b)=>a+(pnl(b)||0),0);
  const ydSettled = ydBets.filter(b=>b.result&&b.result!=='pending').length;
  const todayTracks = getTracks();
  const todayLimit = D.settings&&D.settings.dailyLimit?D.settings.dailyLimit:5;
  const bankIn = (+D.bank.start||0) + bankMoved();
  const bankHealth = bankIn > 0 ? (((D.bank.current||0)/bankIn)*100).toFixed(0) : null;

  const briefPrompt = 'Give me my morning racing briefing. Keep it to 4-5 lines max. '
    +'Cover: (1) a one-line bank status, (2) yesterday in one line ('
    +(ydSettled>0 ? ydSettled+' bets, P&L '+fmt(ydPnl) : 'no bets logged')
    +'), (3) one sharp piece of advice for today based on my patterns and data. '
    +'Be direct. No fluff. End with one practical focus for today.';

  coachHistory = [{role:'user', content: briefPrompt}];

  try{
    await coachCards();
    trackAIUsage();
    const res = await _coFetch({
        model:'claude-sonnet-4-6',
        max_tokens:300,
        system: buildCoachContext(),
        messages: coachHistory
      });
    if(!res.ok){const err=await res.json().catch(()=>({}));throw new Error(err.error?.message||'API error '+res.status);}
    const data = await res.json();
    const reply = data.content?.[0]?.text || '(no response)';
    if(typing) typing.remove();
    appendCoachMsg('coach', reply);
    coachHistory.push({role:'assistant', content: reply});
  } catch(e){
    if(typing) typing.remove();
    appendCoachMsg('coach', 'Morning briefing unavailable — '+e.message);
    coachHistory = [];
  }
}

function sendQuick(i){ document.getElementById('coach-inp').value = QUICK_PROMPTS[i].msg; sendCoach(); }

async function sendCoach(){
  if(!checkAILimit())return;
  const inp = document.getElementById('coach-inp');
  const msg = inp.value.trim();
  if(!msg) return;

  inp.value = '';
  appendCoachMsg('user', msg);
  coachHistory.push({role:'user', content: msg});

  const typing = appendCoachMsg('coach', '…', true);

  try{
    await coachCards();
    trackAIUsage();
    const res = await _coFetch({
        model:'claude-sonnet-4-6',
        max_tokens:1000,
        system: buildCoachContext(),
        messages: coachHistory
      });

    if(!res.ok){
      const err = await res.json().catch(()=>({}));
      throw new Error(err.error?.message || 'API error '+res.status);
    }

    const data = await res.json();
    const reply = data.content?.[0]?.text || '(no response)';
    if(typing) typing.remove();
    appendCoachMsg('coach', reply);
    coachHistory.push({role:'assistant', content: reply});
    // Keep history short to save tokens
    if(coachHistory.length > 20) coachHistory = coachHistory.slice(-20);

  } catch(e){
    if(typing) typing.remove();
    appendCoachMsg('coach', '⚠️ Error: ' + e.message);
  }
}

function appendCoachMsg(role, text, isTyping=false){
  const el = document.getElementById('coach-msgs');
  if(!el) return null;
  const div = document.createElement('div');
  const isUser = role==='user';
  div.style.cssText = `display:flex;justify-content:${isUser?'flex-end':'flex-start'};`;
  const bubble = document.createElement('div');
  bubble.style.cssText = `max-width:85%;padding:10px 13px;border-radius:${isUser?'14px 14px 4px 14px':'14px 14px 14px 4px'};font-size:14px;line-height:1.6;`
    + (isUser
      ? 'background:var(--navy);border:1px solid var(--navy);color:#fff;'
      : 'background:var(--sur);border:1px solid var(--bdr);color:var(--txt);');
  bubble.textContent = text;
  if(isTyping) bubble.style.color = 'var(--mut)';
  div.appendChild(bubble);
  el.appendChild(div);
  el.scrollTop = el.scrollHeight;
  return div;
}

function clearCoach(){
  coachHistory = [];
  const el = document.getElementById('coach-msgs');
  if(el) el.innerHTML = '';
  renderCoachCard();
}
