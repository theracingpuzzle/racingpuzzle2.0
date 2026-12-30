// ─── LEAGUES ────────────────────────────────────────────────────────────────
// Social prediction league system.
// Requires these Supabase tables (run once in SQL editor):
//
//   CREATE TABLE leagues (
//     id text PRIMARY KEY,
//     name text NOT NULL,
//     created_by text NOT NULL,
//     invite_code text UNIQUE NOT NULL,
//     scoring text DEFAULT 'stakes',  -- 'wins' or 'stakes'
//     created_at timestamptz DEFAULT now()
//   );
//   ALTER TABLE leagues ENABLE ROW LEVEL SECURITY;
//   CREATE POLICY "leagues_all" ON leagues FOR ALL USING (true) WITH CHECK (true);
//
//   CREATE TABLE league_members (
//     id text PRIMARY KEY,
//     league_id text NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
//     user_id text NOT NULL,
//     display_name text,
//     joined_at timestamptz DEFAULT now(),
//     UNIQUE(league_id, user_id)
//   );
//   ALTER TABLE league_members ENABLE ROW LEVEL SECURITY;
//   CREATE POLICY "lm_all" ON league_members FOR ALL USING (true) WITH CHECK (true);
//
//   CREATE TABLE league_picks (
//     id text PRIMARY KEY,
//     league_id text NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
//     user_id text NOT NULL,
//     pick_date date NOT NULL,
//     horse text NOT NULL,
//     course text,
//     race_time text,
//     odds numeric,
//     result text DEFAULT 'pending',   -- 'win', 'loss', 'pending'
//     returns numeric DEFAULT 0,
//     created_at timestamptz DEFAULT now()
//   );
//   ALTER TABLE league_picks ENABLE ROW LEVEL SECURITY;
//   CREATE POLICY "lp_all" ON league_picks FOR ALL USING (true) WITH CHECK (true);

// ─── DB migration (run once in Supabase SQL editor) ─────────────────────────
// ALTER TABLE leagues ADD COLUMN IF NOT EXISTS is_community boolean DEFAULT false;

// ─── State ──────────────────────────────────────────────────────────────────
let _lgMyLeagues   = [];   // leagues this user belongs to
let _lgCurrent     = null; // league object being viewed
let _lgMembers     = {};   // { leagueId: member[] }
let _lgPicks       = {};   // { leagueId: pick[] }
let _lgMyPicks     = {};   // { leagueId: pick[] } — own picks only (quick lookup)
let _lgLoaded      = false;
let _lgFailed      = false; // the last load didn't get through; tried again on the next open
let _lgView        = 'list'; // 'list' | 'detail' | 'create' | 'join' | 'pick'
let _lgPickRaces   = [];   // races available to pick from (shared cache)

let _lgAllCommunity   = [];   // all community leagues (joined or not)
let _lgShowArchived   = false; // toggle for archived (ended) leagues section
let _lgReactions      = {};   // { pickId: { emoji: [{user_id,display_name}] } }
let _lgActivity       = [];   // activity feed for current league
let _lgActivityLeague = null;

// ui-new Create League screen (redesign/designs/NewLeague.html) — a full
// page within #lg-inner, not the old bottom-sheet modal. _lgCreateDraft
// holds the free-text fields so they survive a re-render when a day/scoring
// pill elsewhere on the form is clicked (each click re-renders the whole
// screen; the pills themselves never lose focus the way a text input would).
let _lgCreateScreen = 'form';              // 'form' | 'done'
let _lgCreateDraft  = {name:'',dname:'',end:''};
let _lgDetailTab      = 'today'; // 'today' | 'board' | 'history' | 'feed'

// ─── Supabase helpers ────────────────────────────────────────────────────────
async function _lgFetch(path, opts){
  const token=typeof _rpToken==='function'?_rpToken():'';
  const headers={'Content-Type':'application/json',apikey:SUPA_ANON,Prefer:'return=representation'};
  if(token)headers['Authorization']='Bearer '+token;
  // Merge caller headers on top of defaults rather than replacing them
  const mergedOpts=Object.assign({},opts||{});
  if(opts&&opts.headers)mergedOpts.headers=Object.assign({},headers,opts.headers);
  else mergedOpts.headers=headers;
  const res=await _rpFetch(SUPA_URL+'/rest/v1/'+path,mergedOpts);
  if(!res.ok){const e=await res.text();throw new Error(e);}
  const txt=await res.text();
  return txt?_lgClean(JSON.parse(txt)):[];
}
// Everything in a league is typed by other people, and anyone can write to the
// database without using the app. So what comes back is checked here, before any
// of it reaches the page. The database refuses the same things
// (supabase/migrations/20261230_league_safety.sql).
const _LG_IDS=['id','league_id','user_id','created_by','pick_id','invite_code'];
const _LG_ID_OK=/^[\w-]{1,64}$/,_LG_BAD=/[<>"`\\]/g;
function _lgClean(d){
  if(!Array.isArray(d))return d;
  return d.filter(function(r){
    if(!r||typeof r!=='object')return false;
    if(_LG_IDS.some(function(k){return r[k]!=null&&!_LG_ID_OK.test(r[k]);}))return false;
    ['name','display_name','horse','course','emoji'].forEach(function(k){if(r[k]!=null)r[k]=String(r[k]).replace(_LG_BAD,'');});
    if(r.emoji!=null)r.emoji=r.emoji.replace(/['&]/g,'');
    const only=function(k,ok,or){if(r[k]!=null&&!ok.test(r[k]))r[k]=or;};
    only('scoring',/^(wins|stakes)$/,'stakes');
    only('pick_days',/^[a-z]{3}(,[a-z]{3}){0,6}$/,null);
    only('result',/^(pending|win|loss|void)$/,'pending');
    only('race_time',/^\d{1,2}[:.]\d{2}$/,'');
    only('odds_display',/^[\w/. +-]{1,20}$/,null);
    ['end_date','pick_date'].forEach(function(k){only(k,/^\d{4}-\d{2}-\d{2}/,null);});
    return true;
  });
}
// A name someone's about to save, without the characters the database refuses
function _lgTidyName(v,max){return String(v||'').replace(_LG_BAD,'').replace(/\s+/g,' ').trim().slice(0,max);}
// Joining yourself to a league. It can't ask for the row back: reading a league
// needs you to be in it, and you aren't until this has saved, so asking makes
// the database refuse the whole thing (17-30 Dec 2026: no one could start one).
function _lgAddMe(leagueId,dname){
  return _lgFetch('league_members',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({id:_lgGid(),league_id:leagueId,user_id:_lgUid(),display_name:dname})});
}
function _lgGid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
function _lgCode(){const c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let s='';for(let i=0;i<6;i++)s+=c[Math.floor(Math.random()*c.length)];return s;}
function _lgUid(){return SUPA_USER_ID||'anon';}
function _lgToday(){return typeof td==='function'?td():new Date().toISOString().slice(0,10);}

// ─── Load ────────────────────────────────────────────────────────────────────
// Never made from the email: friends would see it, and it's rarely what anyone
// is called. 'Member' means they haven't given a name yet.
const _LG_RESERVED_NAMES=['the racing puzzle','racing puzzle','racing puzzle admin'];
function _lgDefaultDisplayName(){
  if(typeof D!=='undefined'&&D.settings&&D.settings.displayName){
    const chosen=D.settings.displayName.trim();
    if(chosen&&!_LG_RESERVED_NAMES.includes(chosen.toLowerCase()))return chosen;
  }
  return'Member';
}

async function lgLoad(){
  const uid=_lgUid();
  _lgFailed=false;
  try{
    // ── Fetch all community leagues (for the "join" discovery section) ──────
    try{
      _lgAllCommunity=await _lgFetch('leagues?is_community=eq.true&order=created_at.asc');
    }catch(e){console.warn('community-load',e);_lgAllCommunity=[];}

    // ── My memberships ──────────────────────────────────────────────────────
    const mems=await _lgFetch('league_members?user_id=eq.'+encodeURIComponent(uid)+'&select=league_id,display_name,joined_at');
    if(!mems.length){_lgMyLeagues=[];_lgLoaded=true;lgRender();return;}
    const ids=mems.map(m=>m.league_id);
    // League details
    const leagues=await _lgFetch('leagues?id=in.('+ids.map(encodeURIComponent).join(',')+')'+'&order=created_at.desc');
    _lgMyLeagues=leagues.map(function(l){
      const m=mems.find(x=>x.league_id===l.id);
      return Object.assign({},l,{myDisplayName:m?m.display_name:'',myMem:m});
    });
    // My picks (all leagues, today)
    const picks=await _lgFetch('league_picks?user_id=eq.'+encodeURIComponent(uid)+'&league_id=in.('+ids.map(encodeURIComponent).join(',')+')'+'&order=created_at.desc');
    _lgMyLeagues.forEach(function(l){
      _lgMyPicks[l.id]=picks.filter(function(p){return p.league_id===l.id;});
    });
    _lgLoaded=true;
    lgRender();
    // Background-load full detail for each league so the list can show position
    Promise.all(_lgMyLeagues.map(function(l){return lgLoadDetail(l.id);})).then(function(){
      lgRender();
      // Today's league ticket also shows position and who else has picked
      if(typeof renderToday==='function'&&typeof cur!=='undefined'&&CARDS[cur]&&CARDS[cur].id==='today')renderToday();
    }).catch(function(){});
  }catch(e){
    // Leagues already on screen stay there; otherwise say so and offer another go
    console.warn('[Leagues]',e.message);
    if(!_lgLoaded){_lgFailed=true;lgRender();}
  }
}

// Load full detail for a league (all members + last 90 days of picks)
async function lgLoadDetail(leagueId){
  try{
    // 90-day window keeps payload small while covering a full season
    const cutoff=new Date(Date.now()-90*24*60*60*1000).toISOString().slice(0,10);
    const [members,picks]=await Promise.all([
      _lgFetch('league_members?league_id=eq.'+encodeURIComponent(leagueId)+'&order=joined_at.asc'),
      _lgFetch('league_picks?league_id=eq.'+encodeURIComponent(leagueId)+'&pick_date=gte.'+cutoff+'&order=pick_date.desc,created_at.desc'),
    ]);
    _lgMembers[leagueId]=members;
    _lgPicks[leagueId]=picks;
    await skLoad(members.map(function(m){return m.user_id;}));
  }catch(e){console.warn('lgLoadDetail',e);}
}

// ─── Scoring ─────────────────────────────────────────────────────────────────
function _lgCalcScore(picks, scoring){
  if(!picks||!picks.length)return{score:0,wins:0,settled:0};
  const settled=picks.filter(function(p){return p.result==='win'||p.result==='loss';});
  const wins=picks.filter(function(p){return p.result==='win';}).length;
  let score=0;
  if(scoring==='wins'){
    score=wins;
  }else{
    // £1 level stakes
    settled.forEach(function(p){
      if(p.result==='win'){
        const dec=_lgOddsToDecimal(p.odds);
        score+=dec>0?(dec-1):0;
      }else{
        score-=1;
      }
    });
    score=Math.round(score*100)/100;
  }
  return{score,wins,settled:settled.length};
}

function _lgOddsToDecimal(odds){
  if(!odds)return 0;
  const s=String(odds).trim();
  // Already decimal
  if(!s.includes('/'))return parseFloat(s)||0;
  // Fractional e.g. 5/2
  const parts=s.split('/');
  if(parts.length===2){
    const n=parseFloat(parts[0]),d=parseFloat(parts[1]);
    if(d)return Math.round((n/d+1)*100)/100;
  }
  return 0;
}

// ─── ui-new (redesign/UPDATE-2.md "Leagues and inside a league", designs/
// Leagues.html, League.html, screenshots/league-*.png) ───────────────────────
// Reuses every existing data/action function (_lgCalcScore, lgAddPickFromCard,
// lgSyncResults, reactions, activity feed, swipe-to-delete, etc.) untouched —
// this only changes what gets rendered when document.body has 'ui-new'.

function _nuLgScoringWord(l){ return l.scoring==='wins'?'most winners':'£1 stakes'; }
function _nuLgFmtScore(l,score){
  if(l.scoring==='wins')return score.wins+' win'+(score.wins===1?'':'s');
  return fmt(score.score);
}
function _nuLgFmtDateLong(d){
  if(!d)return'';
  try{
    const dt=new Date(d.slice(0,10)+'T00:00:00');
    const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
    const thisYear=new Date().getFullYear();
    return dt.getDate()+' '+months[dt.getMonth()]+(dt.getFullYear()!==thisYear?' '+dt.getFullYear():'');
  }catch(e){return _lgFmtDate(d);}
}
function _nuLgPickDaysPhrase(l){
  if(l.one_pick_a_day)return _nuLgPickDaysPhrase({pick_days:l.pick_days}).replace(/^picks/,'one pick a day').replace(/ every day$/,'');
  if(!l.pick_days)return'picks every day';
  const days=l.pick_days.split(',');
  if(days.length===7)return'picks every day';
  if(days.length===2&&days.includes('sat')&&days.includes('sun'))return'picks on weekends';
  const labels={mon:'Mon',tue:'Tue',wed:'Wed',thu:'Thu',fri:'Fri',sat:'Sat',sun:'Sun'};
  return'picks on '+days.map(function(d){return labels[d]||d;}).join(', ');
}
function _nuLgDetailSubtitle(l, members){
  const parts=[l.scoring==='wins'?'Most winners':'£1 level stakes', _nuLgPickDaysPhrase(l)];
  if(l.end_date)parts.push('ends '+_nuLgFmtDateLong(l.end_date));
  let sentence=parts.join(', ')+'.';
  const admin=(members||[]).find(function(m){return m.user_id===l.created_by;});
  if(admin&&admin.display_name)sentence+=' Run by '+_lgEsc(admin.display_name)+'.';
  return sentence;
}
function _nuLgPickToday(leagueId){
  const picks=_lgPicks[leagueId]||_lgMyPicks[leagueId]||[];
  return picks.find(function(p){return p.user_id===_lgUid()&&p.pick_date===_lgToday();})||null;
}
function _nuLgNeedsPick(l){
  if(_lgIsEnded(l))return false;
  if(!_lgPickDayAllowed(l)||_nuPkShut())return false;
  return !_nuLgPickToday(l.id);
}
function _nuLgChooseHero(){
  const active=_lgMyLeagues.filter(function(l){return !_lgIsEnded(l);});
  if(!active.length)return null;
  const needing=active.find(function(l){return _nuLgNeedsPick(l);});
  if(needing)return needing;
  let lastId=null;
  try{lastId=localStorage.getItem('rp-lg-last-opened');}catch(e){}
  const last=lastId&&active.find(function(l){return l.id===lastId;});
  return last||active[0];
}
// "Would do it" line under the Table tab — only shown when it can actually be
// worked out from real, loaded scores (redesign/UPDATE-2.md). Never invented.
function _nuLgWouldDoIt(l){
  if(typeof _lgComputeStanding!=='function')return'';
  const standing=_lgComputeStanding(l);
  if(!standing||standing.isLeader||!standing.gap)return'';
  if(standing.isWins){
    const n=Math.ceil(standing.gap);
    return n+' more win'+(n===1?'':'s')+' would catch '+(standing.leaderName||'the leader')+'.';
  }
  const neededDec=Math.round((standing.gap+1)*100)/100;
  if(!(neededDec>1))return'';
  return fp(standing.gap)+' to catch '+(standing.leaderName||'the leader')+'. A winner at '+neededDec.toFixed(2)+' or bigger today would do it.';
}
function _nuLgGoPick(leagueId){
  const l=_lgMyLeagues.find(function(x){return x.id===leagueId;});
  if(!l)return;
  _lgCurrent=l;
  lgShowPick();
}

// ─── List screen ──────────────────────────────────────────────────────────
function _nuLgOtherRow(l, dimmed){
  const uid=_lgUid();
  const myPicks=_lgMyPicks[l.id]||[];
  const score=_lgCalcScore(myPicks,l.scoring);
  const standing=typeof _lgComputeStanding==='function'?_lgComputeStanding(l):null;
  const posTxt=standing?ordinal(standing.pos):'';
  const members=_lgMembers[l.id];
  const memberCount=members?members.length:null;
  const isCommunity=!!l.is_community;
  const subParts=[isCommunity?'Community':(memberCount!==null?memberCount+' player'+(memberCount===1?'':'s'):''),_nuLgScoringWord(l)];
  let sub=subParts.filter(Boolean).join(', ');
  sub+=_lgIsEnded(l)?' · Ended '+_nuLgFmtDateLong(l.end_date):(_nuLgPickToday(l.id)?'. Picked today':_nuPkShut()==='none'?'. No racing today':'. No pick yet');
  return '<div class="nu-lg-row'+(dimmed?' dimmed':'')+'" onclick="lgOpenLeague(\''+l.id+'\')">'
    +'<span class="nu-lg-row-pos">'+posTxt+'</span>'
    +'<span class="nu-lg-row-info">'
      +'<span class="nu-lg-row-name">'+_lgEsc(l.name)+'</span>'
      +'<span class="nu-lg-row-sub">'+sub+'</span>'
    +'</span>'
    +'<span class="nu-lg-row-score">'+_nuLgFmtScore(l,score)+'</span>'
  +'</div>';
}

function _nuLgHeroTicket(l){
  const myPicks=_lgMyPicks[l.id]||[];
  const score=_lgCalcScore(myPicks,l.scoring);
  const standing=typeof _lgComputeStanding==='function'?_lgComputeStanding(l):null;
  const posTxt=standing?ordinal(standing.pos):'';
  const members=_lgMembers[l.id];
  const memberCount=members?members.length:null;
  const gapTxt=standing
    ?(standing.isLeader?'Leading':(standing.isWins?standing.gap+' win'+(standing.gap===1?'':'s')+' behind'+(standing.leaderName?' '+standing.leaderName:''):fp(standing.gap)+' behind'+(standing.leaderName?' '+standing.leaderName:'')))
    :'';
  const subParts=[];
  if(memberCount!==null)subParts.push(memberCount+' player'+(memberCount===1?'':'s'));
  subParts.push(_nuLgScoringWord(l));
  if(l.end_date)subParts.push('ends '+_nuLgFmtDateLong(l.end_date));
  const needsPick=_nuLgNeedsPick(l);
  const todayPick=_nuLgPickToday(l.id);
  const nextOff=typeof _nuNextRaceOffTime==='function'?_nuNextRaceOffTime():'';

  let actionsHtml;
  if(needsPick){
    actionsHtml='<div class="nu-lg-hero-msg">You still need a pick.'+(nextOff?' First race is '+nextOff+'.':'')+'</div>'
      +'<div class="nu-lg-hero-actions">'
        +'<button class="nu-btn nu-btn-dark" onclick="_nuLgGoPick(\''+l.id+'\')">Make your pick</button>'
        +'<button class="nu-btn nu-btn-outline" onclick="lgOpenLeague(\''+l.id+'\')">See the table</button>'
      +'</div>';
  }else if(todayPick){
    actionsHtml='<div class="nu-ticket-divider"></div>'
      +'<div class="nu-lg-hero-actions">'
        +'<div class="nu-lg-hero-pick"><strong>'+_lgEsc(todayPick.horse)+'</strong>'+(todayPick.odds?' · '+_lgEsc(todayPick.odds_display||todayPick.odds):'')+'</div>'
        +'<button class="nu-btn nu-btn-outline" onclick="lgOpenLeague(\''+l.id+'\')">See the table</button>'
      +'</div>';
  }else{
    const shut=_lgPickDayAllowed(l)?_nuPkShutText():'';
    actionsHtml='<div class="nu-ticket-divider"></div>'
      +(shut?'<div class="nu-lg-hero-msg">'+shut+'</div>':'')
      +'<div class="nu-lg-hero-actions">'
        +'<button class="nu-btn nu-btn-outline" onclick="lgOpenLeague(\''+l.id+'\')">See the table</button>'
      +'</div>';
  }

  return '<div class="nu-rc-hero">'
    +'<div class="nu-rc-hero-top">'
      +'<div class="nu-lg-hero-pos">'+posTxt+'</div>'
      +'<div class="nu-lg-hero-stats">'
        +'<div class="nu-lg-hero-pnl">'+_nuLgFmtScore(l,score)+'</div>'
        +(gapTxt?'<div class="nu-lg-hero-gap">'+gapTxt+'</div>':'')
      +'</div>'
    +'</div>'
    +'<div class="nu-lg-hero-name">'+_lgEsc(l.name)+'</div>'
    +'<div class="nu-lg-hero-sub">'+subParts.join(', ')+'</div>'
    +(needsPick?'<div class="nu-ticket-divider"></div>':'')
    +actionsHtml
  +'</div>';
}

async function _nuLgQuickJoin(){
  const inp=document.getElementById('lg-nu-code');
  const errEl=document.getElementById('lg-nu-code-err');
  const btn=document.getElementById('lg-nu-code-btn');
  const code=(inp?inp.value:'').trim().toUpperCase();
  if(errEl)errEl.textContent='';
  if(code.length!==6){if(errEl)errEl.textContent='Enter a 6-character code.';return;}
  const dname=_lgDefaultDisplayName();
  if(dname==='Member'){_nuLgOpenJoin(code);return;} // asks for a name
  if(btn){btn.disabled=true;btn.textContent='…';}
  try{
    // Only members can read a private league, so the lookup has to go through
    // the server function
    const leagueId=await _lgFetch('rpc/lg_join_by_code',{method:'POST',body:JSON.stringify({p_code:code,p_display_name:dname})});
    await _lgOpenJoined(leagueId);
  }catch(e){
    if(errEl)errEl.textContent=_lgJoinErrText(e);
    if(btn){btn.disabled=false;btn.textContent='Join';}
  }
}

// Before your first league: how one works, with an example table
function _nuLgStartHtml(){
  const row=function(pos,name,pick,score,me){
    return '<div class="nu-lg-row nu-lg-eg-row'+(me?' me':'')+'"><span class="nu-lg-row-pos">'+pos+'</span><span class="nu-lg-row-info"><span class="nu-lg-row-name">'+name+'</span><span class="nu-lg-row-sub">'+pick+'</span></span><span class="nu-lg-row-score">'+score+'</span></div>';
  };
  return '<h2 class="nu-wl-start-h">Pick a horse.<br>Beat your friends.</h2>'
    +'<p class="nu-wl-start-p">Everyone picks from the day’s races, with a pretend £1 on each. The table shows who’s ahead.</p>'
    +'<div class="nu-lg-eg"><div class="nu-lg-eg-hdr"><span>Saturday Club</span><span class="nu-wl-start-tag">Example</span></div>'
      +row('1st','You','Harbour Lights won at 5/1','+£6.50',true)
      +row('2nd','Sam','Copper Mill won at 3/1','+£4.00')
      +row('3rd','Alex','Slow Burn lost','-£2.00')
    +'</div>'
    +'<button class="nu-btn nu-btn-solid-accent nu-wl-start-go" onclick="lgShowCreate()">Start a league</button>';
}

function _nuLgRenderList(el){
  let h='<div class="nu-lg-page-hdr">'
    +'<h1 class="nu-lg-page-title">Leagues</h1>'
    +'<div class="nu-lg-hdr-btns">'
      +'<button class="nu-lg-hdr-btn" onclick="lgShowJoin()">Join</button>'
      +'<button class="nu-lg-hdr-btn accent" onclick="lgShowCreate()">Start one</button>'
    +'</div>'
  +'</div>';

  const active=_lgMyLeagues.filter(function(l){return !_lgIsEnded(l);});
  const archived=_lgMyLeagues.filter(function(l){return _lgIsEnded(l);});
  const hero=_nuLgChooseHero();
  const others=active.filter(function(l){return !hero||l.id!==hero.id;});

  if(hero)h+=_nuLgHeroTicket(hero);

  if(others.length){
    h+='<div style="margin-top:18px;">'
      +'<h2 class="nu-list-title">Your other leagues</h2>'
      +'<div>';
    others.forEach(function(l){ h+=_nuLgOtherRow(l); });
    h+='</div></div>';
  }

  if(!_lgMyLeagues.length){
    h+=_nuLgStartHtml();
  }else h+=skCard();

  const myJoinedIds=new Set(_lgMyLeagues.map(function(l){return l.id;}));
  const availableCommunity=(_lgAllCommunity||[]).filter(function(l){return !myJoinedIds.has(l.id)&&!_lgIsEnded(l);});
  if(availableCommunity.length){
    h+='<div style="margin-top:18px;">'
      +'<h2 class="nu-list-title">Open to everyone</h2>'
      +'<div>';
    availableCommunity.forEach(function(l){
      h+='<div class="nu-lg-avail-row">'
        +'<span class="nu-lg-row-info">'
          +'<span class="nu-lg-row-name">'+_lgEsc(l.name)+'</span>'
          +'<span class="nu-lg-row-sub">Community, '+_nuLgScoringWord(l)+(l.end_date?', ends '+_nuLgFmtDateLong(l.end_date):'')+'</span>'
        +'</span>'
        +'<button class="nu-lg-avail-join" onclick="lgJoinCommunity(\''+l.id+'\')">Join</button>'
      +'</div>';
    });
    h+='</div></div>';
  }

  h+='<div class="nu-lg-code-box" style="margin-top:18px;">'
    +'<div class="nu-lg-code-title">Got a code from a friend?</div>'
    +'<label for="lg-nu-code" class="nu-lg-code-lbl">Six letters or numbers</label>'
    +'<div class="nu-lg-code-row">'
      +'<input id="lg-nu-code" type="text" maxlength="6" autocomplete="off" class="nu-lg-code-input" oninput="this.value=this.value.toUpperCase()">'
      +'<button id="lg-nu-code-btn" class="nu-lg-code-join" onclick="_nuLgQuickJoin()">Join</button>'
    +'</div>'
    +'<div id="lg-nu-code-err" style="color:#f87171;font-size:12px;margin-top:8px;"></div>'
  +'</div>';

  if(archived.length){
    h+='<button class="nu-lg-finished-row" onclick="_lgToggleArchived()">'
      +'<span>Finished leagues</span>'
      +'<span class="nu-lg-finished-count">'+archived.length+'</span>'
    +'</button>';
    if(_lgShowArchived){
      h+='<div style="margin-top:4px;">';
      archived.forEach(function(l){ h+=_nuLgOtherRow(l,true); });
      h+='</div>';
    }
  }

  el.innerHTML=h;
}

// ─── League detail ─────────────────────────────────────────────────────────
function _nuLgPickSub(p){
  const res=p.result||'pending';
  let s=(p.horse||'');
  const where=clock24(p.race_time,p.course)+(p.race_time&&p.course?' ':'')+(p.course||'');
  if(where)s+=', '+where;
  if(res==='win')s+='. Won';
  else if(res==='loss')s+='. Lost';
  else if(res==='void')s+='. Didn\u2019t run';
  else if(p.pick_date<_lgToday())s+='. No result found';
  else if(!_lgPickOpen(p))s+='. Waiting for the result';
  return s;
}
function _nuLgPickValue(l,p){
  const res=p.result||'pending';
  if(res==='pending')return p.odds?(p.odds_display||p.odds):'';
  if(l.scoring==='wins'||res==='void')return'';
  if(res==='win')return fmt(p.returns||0);
  return fmt(-1);
}
function _nuLgPickRow(l, p, member, uid, isAdmin, isHistory){
  const isMe=p.user_id===uid;
  const canEditOdds=((isMe&&_lgPickOpen(p))||isAdmin)&&!p.odds;
  const canOverrideOdds=((isMe&&_lgPickOpen(p))||isAdmin)&&p.odds;
  const res=p.result||'pending';
  const name=_lgEsc(member?member.display_name:'Member');
  const showReact=isHistory?((Date.now()-new Date(p.pick_date).getTime())<2*24*60*60*1000):true;
  return '<div class="nu-lg-row nu-lg-row-pick'+(isMe?' me':'')+'">'
    +'<div style="display:flex;align-items:center;gap:8px;width:100%;">'
      +skFor(p.user_id,34)
      +'<span class="nu-lg-row-info">'
        +'<span class="nu-lg-row-name">'+name+'</span>'
        +'<span class="nu-lg-row-sub">'+_lgEsc(_nuLgPickSub(p))+'</span>'
      +'</span>'
      +(canEditOdds||canOverrideOdds?'<span id="lg-odds-edit-'+p.id+'"><button class="nu-lg-edit-odds-btn" onclick="lgShowOddsEdit(\''+p.id+'\',\''+_lgJs(p.odds_display||p.odds||'')+'\')">'+(p.odds?'Edit price':'Add price')+'</button></span>':'')
      +'<span class="nu-lg-row-score">'+_lgEsc(_nuLgPickValue(l,p))+'</span>'
      +(isMe&&_lgPickOpen(p)?'<button class="nu-lg-row-remove" onclick="lgRemovePick(\''+p.id+'\',\''+l.id+'\')" title="Remove pick">\u2715</button>':'')
    +'</div>'
    +(showReact?'<div id="lg-react-'+p.id+'" style="padding-left:2px;margin-top:4px;">'+_lgReactionBar(p.id,l.id)+'</div>':'')
  +'</div>';
}
// A player's last five results, oldest first like form figures
function _nuLgForm(picks){
  return picks.filter(function(p){return p.result==='win'||p.result==='loss';})
    .sort(function(a,b){return a.pick_date<b.pick_date?1:a.pick_date>b.pick_date?-1:timeToMins(b.race_time,b.course)-timeToMins(a.race_time,a.course);}).slice(0,5).reverse();
}
function _nuLgFormHtml(last){
  if(!last.length)return'';
  return'<span class="nu-lg-form"><span class="nu-sr">Last '+(last.length>1?last.length+' picks':'pick')+', newest last: </span>'
    +last.map(function(p){const w=p.result==='win';return'<span class="'+(w?'w':'l')+'"><span aria-hidden="true">'+(w?'W':'L')+'</span><span class="nu-sr">'+(w?'won':'lost')+', </span></span>';}).join('')+'</span>';
}
// The table, best first
function _nuLgRanked(l, members, allPicks, uid){
  return members.map(function(m){
    const mp=allPicks.filter(function(p){return p.user_id===m.user_id;});
    return{m:m,s:_lgCalcScore(mp,l.scoring),form:_nuLgForm(mp),isMe:m.user_id===uid};
  }).sort(function(a,b){return l.scoring==='wins'?(b.s.wins-a.s.wins):(b.s.score-a.s.score);});
}
function _nuLgBoardTab(l, members, allPicks, uid){
  const board=_nuLgRanked(l,members,allPicks,uid);
  if(!board.length)return'<div class="nu-empty-txt">No members yet</div>';
  let h='<div>';
  board.forEach(function(entry,i){
    const silk=skFor(entry.m.user_id,42);
    h+='<div class="nu-lg-row'+(silk?' silks':'')+(entry.isMe?' me':'')+'">'
      +'<span class="nu-lg-row-pos">'+(i+1)+'</span>'+silk
      +'<span class="nu-lg-row-info">'
        +'<span class="nu-lg-row-name">'+_lgEsc(entry.m.display_name||'Member')+(entry.isMe?' (you)':'')+'</span>'
        +'<span class="nu-lg-row-sub">'+entry.s.wins+' winner'+(entry.s.wins===1?'':'s')+' from '+entry.s.settled+'</span>'
        +_nuLgFormHtml(entry.form)
      +'</span>'
      +'<span class="nu-lg-row-score">'+_nuLgFmtScore(l,entry.s)+'</span>'
    +'</div>';
  });
  h+='</div>';
  const would=_nuLgWouldDoIt(l);
  if(would)h+='<div class="nu-lg-would">'+would+'</div>';
  h+=skCard();
  // Your own leagues have this on the invite card below
  if(l.is_community)h+='<button class="nu-btn nu-btn-outline" style="width:100%;margin-top:16px;" onclick="lgShareTable(\''+l.id+'\')">Share the table</button>';
  return h;
}
function _nuLgTodayTab(l, members, allPicks, uid, isAdmin, isArchived){
  const todayPicks=allPicks.filter(function(p){return p.pick_date===_lgToday();});
  let h='';
  if(!isArchived){
    const st=_lgPickState(l);
    if(st.shut)h+='<div class="nu-empty-txt">'+st.off+'</div>';
    if(!st.off)h+='<button class="nu-btn nu-btn-solid-accent" style="margin-bottom:10px;" onclick="lgShowPick()">'+(st.swap?'Change your pick':st.mine.length?'Add another pick':'Make your pick')+'</button>';
  }
  const rows=[];
  members.forEach(function(m){
    const mp=todayPicks.filter(function(p){return p.user_id===m.user_id;});
    if(!mp.length){
      rows.push('<div class="nu-lg-row'+(m.user_id===uid?' me':'')+'">'+skFor(m.user_id,34)+'<span class="nu-lg-row-info"><span class="nu-lg-row-name">'+_lgEsc(m.display_name||'Member')+'</span><span class="nu-lg-row-sub">'+(_nuPkShut()==='none'?'No racing today':'No pick yet')+'</span></span></div>');
      return;
    }
    mp.forEach(function(p){ rows.push(_nuLgPickRow(l,p,m,uid,isAdmin,false)); });
  });
  h+='<div class="nu-lg-hist">'+(rows.join('')||'<div class="nu-empty-txt">No picks yet today</div>')+'</div>';
  return h;
}
function _nuLgHistoryTab(l, members, allPicks, uid, isAdmin){
  const histPicks=isAdmin
    ?allPicks.slice().sort(function(a,b){return b.pick_date<a.pick_date?-1:b.pick_date>a.pick_date?1:0;})
    :allPicks.filter(function(p){return p.user_id===uid;}).sort(function(a,b){return b.pick_date<a.pick_date?-1:b.pick_date>a.pick_date?1:0;});
  if(!histPicks.length)return'<div class="nu-empty-txt">No pick history yet</div>';
  let day=null;
  return '<div class="nu-lg-hist">'+histPicks.map(function(p){
    const m=members.find(function(x){return x.user_id===p.user_id;});
    const hdr=p.pick_date===day?'':'<h3 class="nu-lg-hist-day">'+new Date(p.pick_date.slice(0,10)+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})+'</h3>';
    day=p.pick_date;
    return hdr+_nuLgPickRow(l,p,m,uid,isAdmin,true);
  }).join('')+'</div>';
}
function _nuLgReactCount(pickId){
  const r=_lgReactions[pickId];
  if(!r)return 0;
  return Object.keys(r).reduce(function(sum,k){return sum+(r[k]||[]).length;},0);
}
function _nuLgRenderFeedItems(items){
  function timeAgo(ts){
    const diff=Math.floor((Date.now()-new Date(ts).getTime())/1000);
    if(diff<60)return'just now';
    if(diff<3600)return Math.floor(diff/60)+'m ago';
    if(diff<86400)return Math.floor(diff/3600)+'h ago';
    return Math.floor(diff/86400)+'d ago';
  }
  return items.map(function(a){
    const count=a.pick_id?_nuLgReactCount(a.pick_id):0;
    const label=count>0?count+' reaction'+(count===1?'':'s'):'React';
    const silk=skFor(a.user_id,30);
    return '<div class="nu-lg-feed-item'+(silk?' silks':'')+'">'+silk
      +'<div class="nu-lg-feed-text">'+_lgEsc(a.message||'')+'</div>'
      +'<div class="nu-lg-feed-row">'
        +'<span class="nu-lg-feed-when">'+timeAgo(a.created_at)+'</span>'
        +(a.pick_id?'<button class="nu-lg-feed-react" onclick="_lgToggleReactPicker(\''+a.pick_id+'\',\''+(a.league_id||_lgActivityLeague||'')+'\')">'+label+'</button>':'')
      +'</div>'
      +(a.pick_id?'<div id="lg-react-'+a.pick_id+'" style="margin-top:4px;">'+(_lgReactOpen[a.pick_id]?_lgReactionBar(a.pick_id,a.league_id||_lgActivityLeague||''):'')+'</div>':'')
    +'</div>';
  }).join('');
}
// ── Share the table: a picture, so it works in any chat ──
function _nuLgTablePicture(l){
  const all=_nuLgRanked(l,_lgMembers[l.id]||[],_lgPicks[l.id]||[],_lgUid()),board=all.slice(0,10);
  const NAVY='#12233d',YEL='#ffb938',WHITE='#fff',QUIET='#b4c4db',LINE='#2f4d78',W=1080,M=64,ROW=184;
  const ended=_lgIsEnded(l),code=!ended&&!l.is_community&&l.invite_code;
  // Silks go on once anyone in the picture has some
  const silks=board.some(function(r){return _skAll[r.m.user_id];}),nx=M+(silks?196:110);
  const top=420,foot=code?250:130,H=top+board.length*ROW+(all.length>10?64:0)+foot;
  const c=document.createElement('canvas');c.width=W;c.height=H;
  const x=c.getContext('2d');
  const text=function(t,px,py,font,col,align,max){
    x.fillStyle=col;x.textAlign=align||'left';x.font=font;
    let s=String(t);
    if(max&&x.measureText(s).width>max){while(s.length>1&&x.measureText(s+'\u2026').width>max)s=s.slice(0,-1);s=s.trim()+'\u2026';}
    x.fillText(s,px,py);return x.measureText(s).width;
  };
  const box=function(bx,by,w,h,r,fill,stroke){
    x.beginPath();x.moveTo(bx+r,by);x.arcTo(bx+w,by,bx+w,by+h,r);x.arcTo(bx+w,by+h,bx,by+h,r);x.arcTo(bx,by+h,bx,by,r);x.arcTo(bx,by,bx+w,by,r);x.closePath();
    if(fill){x.fillStyle=fill;x.fill();}
    if(stroke){x.strokeStyle=stroke;x.lineWidth=4;x.stroke();}
  };
  const big=function(n){return'400 '+n+'px "Bebas Neue", sans-serif';},body=function(n,w){return(w||500)+' '+n+'px Outfit, sans-serif';};
  x.fillStyle=NAVY;x.fillRect(0,0,W,H);
  const logo=document.querySelector('#hdr .logo img');
  if(logo&&logo.complete&&logo.naturalWidth){x.save();box(M,56,72,72,17);x.clip();x.drawImage(logo,M,56,72,72);x.restore();}
  const w1=text('RACING ',M+92,106,body(38,700),WHITE);
  text('PUZZLE',M+92+w1,106,body(38,700),YEL);
  // The name on one line, as big as fits
  const name=(l.name||'League').toUpperCase();let size=132;
  x.font=big(size);while(size>64&&x.measureText(name).width>W-M*2){size-=4;x.font=big(size);}
  text(name,M,282,big(size),WHITE,'left',W-M*2);
  text((ended?'Final table':'Table on '+_nuLgFmtDateLong(_lgToday()))+(l.scoring==='wins'?', most winners':', \u00a31 on every pick'),M,344,body(34),QUIET);
  board.forEach(function(r,i){
    const y=top+i*ROW,lead=i===0,fg=lead?NAVY:WHITE,sub=lead?NAVY:QUIET;
    if(lead)box(M-24,y-8,W-(M-24)*2,ROW-8,20,YEL);
    else if(i>1){x.fillStyle=LINE;x.fillRect(M,y-10,W-M*2,2);}
    text(i+1,M+8,y+104,big(84),lead?NAVY:YEL);
    if(silks)skCanvas(x,_skAll[r.m.user_id]||null,M+78,y+24,100);
    const score=_nuLgFmtScore(l,r.s),sw=text(score,W-M-8,y+104,big(76),fg,'right');
    text(r.m.display_name||'Member',nx,y+54,body(42,700),fg,'left',W-M-40-nx-sw);
    text(r.s.wins+' winner'+(r.s.wins===1?'':'s')+' from '+r.s.settled,nx,y+97,body(30),sub);
    r.form.forEach(function(p,k){
      const win=p.result==='win',bx=nx+k*46;
      box(bx+2,y+115,36,34,7,win?fg:null,win?fg:sub);
      text(win?'W':'L',bx+20,y+140,body(23,700),win?(lead?WHITE:NAVY):fg,'center');
    });
  });
  let y=top+board.length*ROW;
  if(all.length>10){text('And '+(all.length-10)+' more',M+110,y+34,body(32),QUIET);y+=64;}
  if(code){
    x.strokeStyle=QUIET;x.lineWidth=3;x.setLineDash([12,10]);x.beginPath();x.moveTo(M,y+14);x.lineTo(W-M,y+14);x.stroke();x.setLineDash([]);
    text('Think you can beat us?',M,y+84,body(36,700),WHITE);
    text('Join with code',M,y+130,body(32),QUIET);
    text(code,W-M,y+122,big(92),YEL,'right');
    y+=120;
  }
  text(location.host+location.pathname.replace(/index\.html$/,'').replace(/\/$/,''),M,y+84,body(28),QUIET);
  return c;
}
// Built in one go inside the tap: iPhones only open the share sheet from one
function lgShareTable(leagueId){
  const l=_lgMyLeagues.find(function(x){return x.id===leagueId;});if(!l)return;
  if(!_lgMembers[l.id]||!_lgPicks[l.id]){_lgToast('The table is still loading. Try again in a moment.');return;}
  const url=_nuLgTablePicture(l).toDataURL('image/png');
  const bin=atob(url.split(',')[1]),bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  const file=new File([bytes],(l.name||'League').replace(/[^\w ]+/g,'').trim().replace(/ +/g,'-')+'-table.png',{type:'image/png'});
  const save=function(){const a=document.createElement('a');a.href=url;a.download=file.name;a.click();_lgToast('Picture saved');};
  if(navigator.canShare&&navigator.canShare({files:[file]}))navigator.share({files:[file]}).catch(function(e){if(e.name!=='AbortError')save();});
  else save();
}
function _nuLgInviteCard(l){
  return '<div class="nu-lg-invite">'
    +'<div class="nu-lg-invite-title">Get another friend in</div>'
    +'<div class="nu-lg-invite-row">'
      +'<span class="nu-lg-invite-code">'+l.invite_code+'</span>'
      +'<button class="nu-lg-invite-copy" onclick="lgCopyCode(\''+l.invite_code+'\')">Copy code</button>'
    +'</div>'
    +'<div class="nu-lg-invite-actions">'
      +'<button class="nu-btn nu-btn-dark" onclick="lgShareWhatsApp(\''+_lgJs(l.name)+'\',\''+l.invite_code+'\')">WhatsApp invite</button>'
      +'<button class="nu-btn nu-btn-outline" onclick="lgShareTable(\''+l.id+'\')">Share the table</button>'
    +'</div>'
  +'</div>';
}
function _nuLgActionSheet(leagueId){
  const l=_lgMyLeagues.find(function(x){return x.id===leagueId;});
  if(!l)return;
  const uid=_lgUid();
  const isAdmin=l.created_by===uid;
  const members=_lgMembers[l.id]||[];
  const soloAdmin=isAdmin&&members.length<=1;
  const old=document.getElementById('_nu-lg-sheet-ov');if(old)old.remove();
  const ov=document.createElement('div');
  ov.id='_nu-lg-sheet-ov';
  ov.className='nu-lg-sheet-ov';
  let body='';
  if(isAdmin){
    body+='<button class="nu-lg-sheet-opt" onclick="_nuLgSetOnePick(\''+l.id+'\','+!l.one_pick_a_day+')">'+(l.one_pick_a_day?'Allow more than one pick a day':'Only allow one pick a day')+'</button>';
  }
  if(l.is_community){
    // Everyone's league: nobody leaves or ends it from here
  }else if(!isAdmin){
    body+='<button class="nu-lg-sheet-opt danger" onclick="_nuLgCloseSheet();lgLeaveLeague(\''+l.id+'\')">Leave league</button>';
  }else if(soloAdmin){
    body+='<button class="nu-lg-sheet-opt danger" onclick="_nuLgCloseSheet();lgDeleteLeague(\''+l.id+'\')">Delete league</button>';
  }else{
    body+='<button class="nu-lg-sheet-opt danger" onclick="_nuLgCloseSheet();lgEndLeague(\''+l.id+'\')">End league</button>';
  }
  body+='<button class="nu-lg-sheet-opt" onclick="_nuLgCloseSheet()">Cancel</button>';
  ov.innerHTML='<div class="nu-lg-sheet">'+body+'</div>';
  ov.addEventListener('click',function(e){if(e.target===ov)_nuLgCloseSheet();});
  document.body.appendChild(ov);
}
function _nuLgCloseSheet(){
  const ov=document.getElementById('_nu-lg-sheet-ov');
  if(ov)ov.remove();
}

function _nuLgRenderDetail(el){
  const l=_lgCurrent;
  const members=_lgMembers[l.id]||[];
  const allPicks=_lgPicks[l.id]||[];
  const uid=_lgUid();
  const isAdmin=l.created_by===uid;
  const isCommunity=!!l.is_community;
  const isArchived=_lgIsEnded(l);

  let h='<div class="nu-lg-detail-top">'
    +'<button class="nu-lg-back" onclick="lgBack()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>Leagues</button>'
    +(((!isCommunity||isAdmin)&&!isArchived)?'<button class="nu-lg-leave" onclick="_nuLgActionSheet(\''+l.id+'\')">'+(isAdmin?'League options':'Leave')+'</button>':'')
  +'</div>'
  +'<div class="nu-lg-detail-title">'+_lgEsc(l.name)+'</div>'
  +'<div class="nu-lg-detail-sub">'+_nuLgDetailSubtitle(l,members)+(isArchived?' Competition ended.':'')+'</div>';

  const tabsDef=[{id:'board',label:'Table'},{id:'today',label:'Today'},{id:'history',label:'History'},{id:'feed',label:'Feed'}];
  h+='<div class="nu-seg" style="margin-bottom:16px;">'
    +tabsDef.map(function(t){
      const on=_lgDetailTab===t.id;
      return'<button class="nu-seg-btn'+(on?' on':'')+'" onclick="lgDetailTab(\''+t.id+'\')">'+t.label+'</button>';
    }).join('')
  +'</div>';

  const tab=_lgDetailTab;
  if(tab==='board')h+=_nuLgBoardTab(l,members,allPicks,uid);
  if(tab==='today')h+=_nuLgTodayTab(l,members,allPicks,uid,isAdmin,isArchived);
  if(tab==='history')h+=_nuLgHistoryTab(l,members,allPicks,uid,isAdmin);
  if(tab==='feed')h+='<div id="lg-feed-'+l.id+'">'+lgRenderFeed(l.id)+'</div>';

  if(!isCommunity)h+=_nuLgInviteCard(l);

  el.innerHTML=h;
}

// ─── Render (main entry) ─────────────────────────────────────────────────────
function lgRender(){
  const el=document.getElementById('lg-inner');
  if(!el)return;
  if(_lgFailed){lgRenderError('Your leagues are safe, they just didn’t load this time.');return;}
  if(!_lgLoaded){
    el.innerHTML='<div style="padding:40px;text-align:center;color:var(--mut);font-size:13px;">Loading…</div>';
    return;
  }
  if(_lgView==='detail'&&_lgCurrent)  {lgRenderDetail(el);return;}
  if(_lgView==='create')              {lgRenderCreate(el);return;}
  if(_lgView==='join')                {lgRenderJoin(el);return;}
  if(_lgView==='pick')                {lgRenderPick(el);return;}
  if(_lgView==='silks'&&document.body.classList.contains('ui-new')){skRender(el);return;}
  lgRenderList(el);
}

function lgRenderError(msg){
  const el=document.getElementById('lg-inner');
  if(!el)return;
  el.innerHTML='<div class="blk" style="text-align:center;">'
    +'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom:10px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>'
    +'<div style="font-size:12px;color:var(--mut);line-height:1.6;'+(document.body.classList.contains('ui-new')?'font-size:16px;color:#fff;':'')+'">'+msg+'</div>'
    +'<button type="button" class="'+(document.body.classList.contains('ui-new')?'nu-btn nu-btn-solid-accent':'btn-refresh')+'" style="margin-top:14px;" onclick="lgRetry()">Try again</button>'
    +'</div>';
}

// ─── Back button (shared) ─────────────────────────────────────────────────────
function _lgBackBtn(label){
  return '<button onclick="lgBack()" class="btn-refresh" style="display:inline-flex;align-items:center;gap:4px;margin-bottom:14px;">'
    +'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>'
    +(label||'Back')
  +'</button>';
}

const SVG_TROPHY='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/></svg>';

// ─── Screen 1: My Leagues list ───────────────────────────────────────────────
const SVG_GLOBE='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';

function lgRenderList(el){
  if(document.body.classList.contains('ui-new')){_nuLgRenderList(el);return;}
  let h='';

  // Action buttons row
  h+='<div style="display:flex;gap:8px;margin-bottom:14px;">'
    +'<button onclick="lgShowJoin()" class="btn-refresh" style="flex:1;">Join a League</button>'
    +'<button onclick="lgShowCreate()" class="btn-refresh" style="flex:1;">+ Create</button>'
  +'</div>';

  const communityLeagues=_lgMyLeagues.filter(function(l){return l.is_community&&!_lgIsEnded(l);});
  const privateLeagues=_lgMyLeagues.filter(function(l){return !l.is_community&&!_lgIsEnded(l);});
  const activeLeagues=_lgMyLeagues.filter(function(l){return !_lgIsEnded(l);});
  const archivedLeagues=_lgMyLeagues.filter(function(l){return _lgIsEnded(l);});

  function _lgLeagueRow(l, idx, dimmed){
    const uid=_lgUid();
    const myPicks=_lgMyPicks[l.id]||[];
    const allScore=_lgCalcScore(myPicks,l.scoring);
    const scoreVal=l.scoring==='wins'?allScore.wins+' W':(allScore.score>=0?'+':'')+allScore.score.toFixed(2);
    const scoreCol=dimmed?'var(--mut)':allScore.score>0?'var(--grn)':allScore.score<0?'#f87171':'var(--txt)';
    let posHtml='';
    const allMembers=_lgMembers[l.id];
    const allPicks=_lgPicks[l.id];
    if(allMembers&&allMembers.length>1&&allPicks){
      const ranked=allMembers.map(function(m){
        const mp=allPicks.filter(function(p){return p.user_id===m.user_id;});
        return{uid:m.user_id,s:_lgCalcScore(mp,l.scoring)};
      }).sort(function(a,b){
        return l.scoring==='wins'?(b.s.wins-a.s.wins):(b.s.score-a.s.score);
      });
      const pos=ranked.findIndex(function(r){return r.uid===uid;})+1;
      const total=ranked.length;
      const posLabel=pos===1?'1st':pos===2?'2nd':pos===3?'3rd':pos+'th';
      const isLast=pos===total;
      const posCol=dimmed?'var(--mut)':pos===1?'#f59e0b':pos===2?'#9ca3af':pos===3?'#b45309':isLast&&total>1?'#f87171':'var(--mut)';
      const posBg=dimmed?'var(--sur2)':pos===1?'rgba(245,158,11,.12)':pos===2?'rgba(156,163,175,.1)':pos===3?'rgba(180,83,9,.1)':isLast&&total>1?'rgba(248,113,113,.1)':'var(--sur2)';
      const posBdr=dimmed?'var(--bdr)':pos===1?'rgba(245,158,11,.4)':pos===2?'rgba(156,163,175,.3)':pos===3?'rgba(180,83,9,.3)':isLast&&total>1?'rgba(248,113,113,.3)':'var(--bdr)';
      posHtml='<div style="display:inline-flex;align-items:center;gap:4px;font-family:var(--font);font-size:14px;font-weight:900;letter-spacing:.03em;color:'+posCol+';background:'+posBg+';border:1px solid '+posBdr+';border-radius:7px;padding:2px 9px;margin-top:5px;">'
        +(pos===1&&!dimmed?'<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/></svg>':'')
        +posLabel+' <span style="font-size:11px;font-weight:700;opacity:.7;">of '+total+'</span>'
      +'</div>';
    }
    // Community leagues: no swipe action; private leagues: delete if owner+solo, leave otherwise
    const isCommunity=!!l.is_community;
    const isOwner=l.created_by===uid;
    const memberCount=allMembers?allMembers.length:1;
    const canDelete=!isCommunity&&isOwner&&memberCount<=1;
    const actionLabel=canDelete?'Delete':'Leave';
    const actionBg=canDelete?'#dc2626':'#f59e0b';
    const actionFn=canDelete?'lgDeleteLeague(\''+l.id+'\')':'lgLeaveLeague(\''+l.id+'\')';
    const communityBadge=isCommunity
      ?'<span style="display:inline-flex;align-items:center;gap:3px;font-size:9px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:1px 6px;border-radius:4px;background:rgba(30,58,95,.1);border:1px solid rgba(30,58,95,.25);color:var(--navy-fg);vertical-align:middle;margin-left:6px;">'+SVG_GLOBE+' Community</span>'
      :'';
    const rowContent='<div style="flex:1;min-width:0;">'
      +'<div style="font-family:var(--font);font-size:20px;font-weight:800;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.1;">'+_lgEsc(l.name)+communityBadge+'</div>'
      +'<div style="font-size:12px;color:var(--mut);margin-top:2px;">'+(l.scoring==='wins'?'Win count':'£1 stakes')+(l.end_date?' · Ended '+_lgFmtDate(l.end_date):'')+'</div>'
      +posHtml
    +'</div>'
    +'<div style="text-align:right;flex-shrink:0;">'
      +'<div style="font-family:var(--font);font-size:22px;font-weight:900;color:'+scoreCol+';">'+scoreVal+'</div>'
      +'<div style="font-size:10px;color:var(--mut);text-transform:uppercase;letter-spacing:.05em;">'+(l.scoring==='wins'?'wins':'P&L')+'</div>'
    +'</div>'
    +(isCommunity?'':'<button onclick="event.stopPropagation();'+actionFn+'" title="'+actionLabel+' league" style="background:none;border:none;color:var(--mut);padding:4px;margin-left:2px;flex-shrink:0;cursor:pointer;display:flex;align-items:center;"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button>')
    +'<span id="lg-row-chev-'+l.id+'" style="color:var(--mut);font-size:18px;margin-left:2px;">›</span>';
    // Community leagues: no swipe-to-action exposed
    if(isCommunity){
      return '<div style="position:relative;overflow:hidden;'+(idx?'border-top:1px solid var(--bdr);':'')+'">'
        +'<div id="lg-row-inner-'+l.id+'" onclick="_lgRowClick(\''+l.id+'\')" '
          +'style="display:flex;align-items:center;gap:12px;padding:15px 16px;cursor:pointer;'+(dimmed?'opacity:.75;':'')+';background:var(--sur);position:relative;">'
          +rowContent
        +'</div>'
      +'</div>';
    }
    return '<div style="position:relative;overflow:hidden;'+(idx?'border-top:1px solid var(--bdr);':'')+'">'
      +'<div style="position:absolute;right:0;top:0;bottom:0;width:88px;display:flex;align-items:center;justify-content:center;background:'+actionBg+';">'
        +'<button onclick="'+actionFn+'" style="background:none;border:none;color:#fff;font-family:var(--font);font-size:12px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;padding:0;display:flex;flex-direction:column;align-items:center;gap:3px;">'
          +(canDelete?'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>':'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>')
          +actionLabel
        +'</button>'
      +'</div>'
      +'<div id="lg-row-inner-'+l.id+'" '
        +'ontouchstart="_lgSwipeStart(\''+l.id+'\',event)" '
        +'ontouchmove="_lgSwipeMove(\''+l.id+'\',event)" '
        +'ontouchend="_lgSwipeEnd(\''+l.id+'\')" '
        +'onclick="_lgRowClick(\''+l.id+'\')" '
        +'style="display:flex;align-items:center;gap:12px;padding:15px 16px;cursor:pointer;'+(dimmed?'opacity:.75;':'')+';background:var(--sur);position:relative;will-change:transform;">'
        +rowContent
      +'</div>'
    +'</div>';
  }

  // ── Community leagues section (joined) ────────────────────────────────────
  if(communityLeagues.length){
    h+='<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;padding:0 2px;">'
      +'<span style="color:var(--navy-fg);">'+SVG_GLOBE+'</span>'
      +'<span style="font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);">Community Leagues</span>'
    +'</div>'
    +'<div class="blk" style="padding:0;margin-bottom:14px;">';
    communityLeagues.forEach(function(l,idx){ h+=_lgLeagueRow(l,idx,false); });
    h+='</div>';
  }

  // ── Available community leagues (not yet joined) ───────────────────────────
  const myJoinedIds=new Set(_lgMyLeagues.map(function(l){return l.id;}));
  const availableCommunity=(_lgAllCommunity||[]).filter(function(l){return !myJoinedIds.has(l.id)&&!_lgIsEnded(l);});
  if(availableCommunity.length){
    h+='<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;padding:0 2px;">'
      +'<span style="color:var(--navy-fg);">'+SVG_GLOBE+'</span>'
      +'<span style="font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);">Available to Join</span>'
    +'</div>'
    +'<div class="blk" style="padding:0;margin-bottom:14px;">';
    availableCommunity.forEach(function(l,idx){
      h+='<div style="'+(idx?'border-top:1px solid var(--bdr);':'')+'">'
        +'<div style="display:flex;align-items:center;gap:12px;padding:15px 16px;">'
          +'<div style="flex:1;min-width:0;">'
            +'<div style="font-family:var(--font);font-size:17px;font-weight:800;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+_lgEsc(l.name)+'</div>'
            +'<div style="font-size:12px;color:var(--mut);margin-top:2px;">'+(l.scoring==='wins'?'Win count':'£1 stakes')+'</div>'
          +'</div>'
          +'<button onclick="lgJoinCommunity(\''+l.id+'\')" style="flex-shrink:0;padding:7px 14px;border-radius:8px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;">Join</button>'
        +'</div>'
      +'</div>';
    });
    h+='</div>';
  }

  // ── Private leagues section ────────────────────────────────────────────────
  if(privateLeagues.length){
    h+='<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px;padding:0 2px;">'
      +'<span style="color:var(--mut);">'+SVG_TROPHY+'</span>'
      +'<span style="font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);">My Leagues</span>'
    +'</div>'
    +'<div class="blk" style="padding:0;">';
    privateLeagues.forEach(function(l,idx){ h+=_lgLeagueRow(l,idx,false); });
    h+='</div>';
  }

  if(!_lgMyLeagues.length){
    h+='<div class="blk" style="text-align:center;padding:30px 16px;">'
      +'<div style="display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:12px;background:rgba(30,58,95,.08);border:1px solid rgba(30,58,95,.15);color:var(--navy-fg);margin-bottom:14px;">'+SVG_TROPHY+'</div>'
      +'<div style="font-family:var(--font);font-size:14px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:var(--txt);margin-bottom:6px;">No leagues yet</div>'
      +'<div style="font-size:12px;color:var(--mut);line-height:1.6;">Create a league or join one with a friend\'s invite code.</div>'
    +'</div>';
  }

  // Archived leagues
  if(archivedLeagues.length){
    h+='<button onclick="_lgToggleArchived()" style="display:flex;align-items:center;gap:8px;width:100%;padding:10px 14px;border-radius:10px;border:1px solid var(--bdr);background:var(--sur2);color:var(--mut);font-family:var(--font);font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;margin-top:4px;">'
      +'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>'
      +'Archived Leagues <span style="background:var(--bdr);color:var(--txt);border-radius:10px;padding:1px 7px;font-size:11px;margin-left:2px;">'+archivedLeagues.length+'</span>'
      +'<span style="margin-left:auto;font-size:16px;transition:transform .2s;transform:rotate('+(_lgShowArchived?'180':'0')+'deg);">▾</span>'
    +'</button>';
    if(_lgShowArchived){
      h+='<div class="blk" style="padding:0;margin-top:4px;">';
      archivedLeagues.forEach(function(l,idx){ h+=_lgLeagueRow(l,idx,true); });
      h+='</div>';
    }
  }

  el.innerHTML=h;
}

// ─── Screen 2: League Detail ──────────────────────────────────────────────────
async function lgRefreshFeed(leagueId){
  const el=document.getElementById('lg-feed-'+leagueId);
  if(el)el.innerHTML='<div style="font-size:12px;color:var(--mut);padding:8px 0;">Loading…</div>';
  await lgLoadActivity(leagueId);
  if(el)el.innerHTML=lgRenderFeed(leagueId);
}

async function lgOpenLeague(id){
  _lgCurrent=_lgMyLeagues.find(function(l){return l.id===id;})||null;
  if(!_lgCurrent)return;
  _lgDetailTab=document.body.classList.contains('ui-new')?'board':'today';
  _lgView='detail';
  try{localStorage.setItem('rp-lg-last-opened',id);}catch(e){}
  lgRender();
  await lgLoadDetail(id);
  // Load reactions and activity feed in parallel
  await Promise.all([lgLoadReactions(id), lgLoadActivity(id)]);
  lgRender();
}

function lgDetailTab(tab){ _lgDetailTab=tab; lgRender(); }
window.lgDetailTab=lgDetailTab;

function lgRenderDetail(el){
  if(document.body.classList.contains('ui-new')){_nuLgRenderDetail(el);return;}
  const l=_lgCurrent;
  const allPicks=_lgPicks[l.id]||[];
  const members=_lgMembers[l.id]||[];
  const uid=_lgUid();

  const board=members.map(function(m){
    const mp=allPicks.filter(function(p){return p.user_id===m.user_id;});
    const s=_lgCalcScore(mp,l.scoring);
    const todayCount=mp.filter(function(p){return p.pick_date===_lgToday();}).length;
    return{m,mp,s,todayCount,isMe:m.user_id===uid};
  });
  board.sort(function(a,b){
    return l.scoring==='wins'?(b.s.wins-a.s.wins):(b.s.score-a.s.score);
  });

  const myPicks=allPicks.filter(function(p){return p.user_id===uid;});
  const todayPicks=myPicks.filter(function(p){return p.pick_date===_lgToday();});
  const isAdmin=l.created_by===uid;
  const SVG_ADMIN_KEY='<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="5.5"/><path d="M21 2l-9.6 9.6"/><path d="M15.5 7.5 18 5l3 3-2.5 2.5"/></svg>';

  let h=_lgBackBtn('Leagues');

  // League info blk
  const _isCommunity=!!l.is_community;
  h+='<div class="blk" style="background:'+(_isCommunity?'rgba(30,58,95,.04)':'rgba(16,185,129,.05)')+';border-color:rgba(30,58,95,.15);">'
    +'<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">'
      +'<div>'
        +(_isCommunity?'<div style="display:inline-flex;align-items:center;gap:4px;font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;padding:2px 7px;border-radius:4px;background:rgba(30,58,95,.1);border:1px solid rgba(30,58,95,.25);color:var(--navy-fg);margin-bottom:6px;">'+SVG_GLOBE+' Community League · Everyone is a member</div>':'')
        +'<div style="font-family:var(--font);font-size:22px;font-weight:900;letter-spacing:.02em;color:var(--txt);">'+_lgEsc(l.name)+'</div>'
        +'<div style="font-size:13px;color:var(--mut);margin-top:3px;">'+(l.scoring==='wins'?'Win count scoring':'£1 level stakes scoring')+(l.end_date?' · Ends '+_lgFmtDate(l.end_date):'')+(l.pick_days?(' · '+_lgFmtPickDays(l.pick_days)):'')+'</div>'
        +(function(){var admin=members.find(function(m){return m.user_id===l.created_by;});return admin?'<div style="margin-top:6px;display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--mut);">'+SVG_ADMIN_KEY+'<span>League Admin: <strong style="color:var(--txt);">'+_lgEsc(admin.display_name||'Unknown')+'</strong></span></div>':'';})()
        +(_lgIsEnded(l)?'<div style="margin-top:6px;display:inline-flex;align-items:center;gap:5px;font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 8px;border-radius:5px;background:rgba(248,113,113,.1);border:1px solid rgba(248,113,113,.3);color:#f87171;">Competition Ended</div>':'')
      +'</div>'
      // Invite code only makes sense for a private league you invite people
      // into — a community league auto-includes everyone, so there's
      // nothing to share and this whole column was pure clutter there.
      +(_isCommunity?'':'<div style="text-align:right;flex-shrink:0;">'
        +'<div class="bttl" style="border:none;padding:0;margin-bottom:4px;">Invite Code</div>'
        +'<div onclick="lgCopyCode(\''+l.invite_code+'\')" style="font-family:var(--font);font-size:18px;font-weight:900;letter-spacing:.2em;color:var(--txt);cursor:pointer;background:rgba(30,58,95,.08);border:1px solid rgba(30,58,95,.25);border-radius:7px;padding:4px 10px;margin-bottom:6px;">'+l.invite_code+'</div>'
        +(!_lgIsEnded(l)?'<div style="display:flex;gap:6px;justify-content:flex-end;">'
          +'<button onclick="lgCopyCode(\''+l.invite_code+'\')" style="display:flex;align-items:center;gap:4px;padding:5px 9px;border-radius:7px;border:1px solid var(--bdr);background:var(--sur2);color:var(--mut);font-family:var(--font);font-size:10px;font-weight:700;letter-spacing:.05em;cursor:pointer;">'
            +'<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
            +'Copy'
          +'</button>'
          +'<button onclick="lgShareWhatsApp(\''+_lgJs(l.name)+'\',\''+l.invite_code+'\')" style="display:flex;align-items:center;gap:4px;padding:5px 9px;border-radius:7px;border:1px solid rgba(37,211,102,.4);background:rgba(37,211,102,.08);color:#25d366;font-family:var(--font);font-size:10px;font-weight:700;letter-spacing:.05em;cursor:pointer;">'
            +'<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>'
            +'WhatsApp'
          +'</button>'
        +'</div>':'')
      +'</div>')
    +'</div>'
  +'</div>';

  // ── Tab bar ──────────────────────────────────────────────────────────────────
  const tabs=[
    {id:'today',label:'Today'},
    {id:'board',label:'Leaderboard'},
    {id:'history',label:'History'},
    {id:'feed',label:'Feed'},
  ];
  h+='<div style="display:flex;gap:0;border-radius:10px;overflow:hidden;border:1px solid var(--bdr);margin-bottom:12px;">'
    +tabs.map(function(t){
      const active=_lgDetailTab===t.id;
      return'<button onclick="lgDetailTab(\''+t.id+'\')" style="flex:1;padding:10px 4px;border:none;border-right:'+(t.id!=='feed'?'1px solid var(--bdr)':'none')+';background:'+(active?'var(--navy)':'var(--sur2)')+';color:'+(active?'#fff':'var(--mut)')+';font-family:var(--font);font-size:13px;font-weight:'+(active?'800':'600')+';letter-spacing:.03em;cursor:pointer;transition:background .15s;">'+t.label+'</button>';
    }).join('')
  +'</div>';

  const tab=_lgDetailTab;

  // Today's picks — all members grouped
  const allTodayPicks=allPicks.filter(function(p){return p.pick_date===_lgToday();});
  if(tab==='today') h+='<div class="blk">'
    +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">'
      +'<div class="bttl" style="border:none;padding:0;margin:0;">Today\'s Picks</div>'
      +(_lgIsEnded(l)
        ?'<span style="font-family:var(--font);font-size:9px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--mut);">Picks closed</span>'
        :'<button onclick="lgShowPick()" class="btn-refresh" style="color:var(--txt);border-color:var(--bdr);">+ Add Pick</button>'
      )
    +'</div>';

  if(tab==='today'){
  if(!allTodayPicks.length){
    h+='<div style="padding:12px;border-radius:8px;border:1px dashed var(--bdr);text-align:center;font-size:12px;color:var(--mut);">No picks yet today</div>';
  }else{
    // Group by member — show each member who has picks today
    members.forEach(function(m, mi){
      const memberPicks=allTodayPicks.filter(function(p){return p.user_id===m.user_id;});
      if(!memberPicks.length)return;
      const isMe=m.user_id===uid;
      h+='<div style="'+(mi>0?'margin-top:10px;border-top:1px solid var(--bdr);padding-top:10px;':'')+'">'
        // Name + badges grouped on the left (wraps onto its own line if a
        // long display name and both badges don't fit together), pick
        // count anchored on the right — was all one unwrapped row, which
        // squeezed name+badges+count together on narrow screens.
        +'<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">'
          +'<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;">'
            +'<span style="font-family:var(--font);font-size:15px;font-weight:800;letter-spacing:.04em;color:var(--txt);">'+_lgEsc(m.display_name||'Member')+'</span>'
            +(m.user_id===l.created_by?'<span style="display:inline-flex;align-items:center;gap:3px;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--mut);background:var(--sur2);border:1px solid var(--bdr);border-radius:4px;padding:1px 6px;white-space:nowrap;">'+SVG_ADMIN_KEY+' Admin</span>':'')
            +(isMe?'<span style="font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:var(--txt);background:rgba(30,58,95,.08);border:1px solid var(--bdr);border-radius:4px;padding:1px 5px;white-space:nowrap;">You</span>':'')
          +'</div>'
          +'<span style="font-size:12px;color:var(--mut);flex-shrink:0;white-space:nowrap;">'+memberPicks.length+' pick'+(memberPicks.length!==1?'s':'')+'</span>'
        +'</div>'
        +'<div style="display:flex;flex-direction:column;gap:5px;">';
      memberPicks.forEach(function(p,pi){
        const res=p.result||'pending';
        const resCol=res==='win'?'var(--grn)':res==='loss'?'#f87171':'var(--mut)';
        const resBg=res==='win'?'rgba(30,58,95,.08)':res==='loss'?'rgba(248,113,113,.1)':'rgba(255,255,255,.04)';
        const canEditOdds=((isMe&&_lgPickOpen(p))||isAdmin)&&!p.odds;
        const canOverrideOdds=((isMe&&_lgPickOpen(p))||isAdmin)&&p.odds;
        // Flat row, matching the Leaderboard/Feed tabs' style — a bordered
        // card per pick here was the odd one out and ate side padding that
        // matters more on narrow screens than the extra framing was worth.
        h+='<div style="display:flex;flex-direction:column;gap:4px;'+(pi?'border-top:1px solid var(--bdr);padding-top:8px;':'')+'">'
          +'<div style="display:flex;align-items:center;gap:10px;padding:2px 0;">'
            +'<div style="flex:1;min-width:0;">'
              +'<div style="font-size:16px;font-weight:700;color:var(--txt);">'+_lgEsc(p.horse)+'</div>'
              +'<div style="font-size:12px;color:var(--mut);">'+_lgEsc(clock24(p.race_time,p.course)+(p.course?' · '+p.course:''))+(p.odds?' · <span style="color:var(--gld);font-weight:700;">'+_lgEsc(p.odds_display||p.odds)+'</span>':'')+'</div>'
            +'</div>'
            +'<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">'
              +(canEditOdds||canOverrideOdds?'<div id="lg-odds-edit-'+p.id+'">'
                +'<button onclick="lgShowOddsEdit(\''+p.id+'\',\''+_lgJs(p.odds_display||p.odds||'')+'\')" style="display:flex;align-items:center;gap:3px;padding:3px 8px;border-radius:6px;border:1px solid var(--bdr);background:var(--sur2);color:var(--mut);font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;">'
                  +'<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>'
                  +(p.odds?'Edit Odds':'Add Odds')
                +'</button>'
              +'</div>':'')
              +'<span style="font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 7px;border-radius:5px;background:'+resBg+';border:1px solid '+(res==='win'?'rgba(22,163,74,.25)':res==='loss'?'rgba(248,113,113,.25)':'var(--bdr)')+';color:'+resCol+';">'+res+'</span>'
              +(isMe&&_lgPickOpen(p)?'<button onclick="lgRemovePick(\''+p.id+'\',\''+l.id+'\')" style="background:none;border:none;color:var(--mut);font-size:13px;cursor:pointer;padding:0;line-height:1;" title="Remove pick">✕</button>':'')
            +'</div>'
          +'</div>'
          +'<div id="lg-react-'+p.id+'" style="display:flex;gap:5px;padding:4px 0 2px 2px;">'+_lgReactionBar(p.id,l.id)+'</div>'
        +'</div>';
      });
      h+='</div></div>';
    });
    // Members with no picks today
    const membersWithPicks=new Set(allTodayPicks.map(function(p){return p.user_id;}));
    const noPicks=members.filter(function(m){return !membersWithPicks.has(m.user_id);});
    if(noPicks.length){
      h+='<div style="margin-top:10px;border-top:1px solid var(--bdr);padding-top:10px;display:flex;flex-wrap:wrap;gap:6px;">';
      noPicks.forEach(function(m){
        const isMe=m.user_id===uid;
        h+='<span style="font-size:13px;color:var(--mut);background:var(--bg);border:1px solid var(--bdr);border-radius:6px;padding:3px 8px;">'+_lgEsc(m.display_name||'Member')+(isMe?' (you)':'')+'<span style="margin-left:4px;opacity:.5;">— no pick</span></span>';
      });
      h+='</div>';
    }
  }
  }
  if(tab==='today') h+='</div>';

  // Leaderboard blk
  if(tab==='board'){ h+='<div class="blk">';
  h+='<div class="bttl">Leaderboard</div>';
  if(!board.length){
    h+='<div style="font-size:12px;color:var(--mut);text-align:center;padding:12px 0;">No members yet</div>';
  }else{
    board.forEach(function(entry,i){
      const pos=i===0?'1st':i===1?'2nd':i===2?'3rd':(i+1)+'th';
      const scoreDisp=l.scoring==='wins'?entry.s.wins+' W':(entry.s.score>=0?'+':'')+entry.s.score.toFixed(2);
      const scoreCol=entry.s.score>0?'var(--grn)':entry.s.score<0?'#f87171':'var(--txt)';
      h+='<div style="display:flex;align-items:center;gap:10px;padding:9px 0;'+(i?'border-top:1px solid var(--bdr);':'')+'background:'+(entry.isMe?'transparent':'transparent')+';">'
        +'<div style="width:32px;text-align:center;font-family:var(--font);font-size:13px;font-weight:900;color:'+(i<3?'var(--txt)':'var(--mut)')+';flex-shrink:0;">'+pos+'</div>'
        +'<div style="flex:1;min-width:0;">'
          +'<div style="font-size:16px;font-weight:700;color:var(--txt);">'+_lgEsc(entry.m.display_name||'Member')+(entry.m.user_id===l.created_by?' <span style="display:inline-flex;align-items:center;vertical-align:middle;color:var(--mut);margin-left:3px;" title="League Admin">'+SVG_ADMIN_KEY+'</span>':'')+(entry.isMe?' <span style="font-size:11px;color:var(--txt);font-weight:800;letter-spacing:.04em;">YOU</span>':'')+'</div>'
          +'<div style="font-size:12px;color:var(--mut);">'+entry.s.settled+' settled'+(l.scoring==='wins'?' · '+entry.s.wins+' win'+(entry.s.wins!==1?'s':''):'')+(entry.todayCount?' · '+entry.todayCount+' today':'')+'</div>'
        +'</div>'
        +'<div style="font-family:var(--font);font-size:20px;font-weight:900;color:'+scoreCol+';flex-shrink:0;">'+scoreDisp+'</div>'
      +'</div>';
    });
  }
  if(tab==='board') h+='</div>'; }

  // Pick history
  if(tab==='history'){
    const histPicks=isAdmin
      ?allPicks.slice().sort(function(a,b){return b.pick_date<a.pick_date?-1:b.pick_date>a.pick_date?1:0;})
      :allPicks.filter(function(p){return p.user_id===uid;}).sort(function(a,b){return b.pick_date<a.pick_date?-1:b.pick_date>a.pick_date?1:0;});
    if(histPicks.length){
      h+='<div class="blk">'
        +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">'
          +'<div class="bttl" style="border:none;padding:0;margin:0;">Pick History</div>'
        +'</div>';
      // Group by date
      const byDate={};
      histPicks.forEach(function(p){
        const d=p.pick_date||'Unknown';
        if(!byDate[d])byDate[d]=[];
        byDate[d].push(p);
      });
      Object.keys(byDate).sort(function(a,b){return b<a?-1:b>a?1:0;}).forEach(function(date,di){
        const dateLabel=(function(){try{const p=date.slice(0,10).split('-');return p[2]+'/'+p[1]+'/'+p[0];}catch(e){return date;}})();
        h+='<div style="'+(di?'margin-top:10px;border-top:1px solid var(--bdr);padding-top:10px;':'')+'">'
          +'<div style="font-size:12px;font-weight:700;color:var(--mut);letter-spacing:.04em;margin-bottom:6px;">'+dateLabel+'</div>'
          +'<div style="display:flex;flex-direction:column;gap:5px;">';
        byDate[date].forEach(function(p){
          const res=p.result||'pending';
          const resCol=res==='win'?'var(--grn)':res==='loss'?'#f87171':'var(--mut)';
          const resBg=res==='win'?'rgba(30,58,95,.08)':res==='loss'?'rgba(248,113,113,.1)':'rgba(255,255,255,.04)';
          const canEdit=((p.user_id===uid&&_lgPickOpen(p))||isAdmin);
          // Find member display name for admin view
          const memberName=isAdmin?(function(){const mb=members.find(function(m){return m.user_id===p.user_id;});return mb?mb.display_name:'';})():'';
          h+='<div style="display:flex;align-items:center;gap:10px;padding:8px 11px;border-radius:8px;background:var(--bg);border:1px solid var(--bdr);">'
            +'<div style="flex:1;min-width:0;">'
              +'<div style="font-size:16px;font-weight:700;color:var(--txt);">'+_lgEsc(p.horse)+(isAdmin&&memberName?' <span style="font-size:11px;color:var(--mut);font-weight:500;">'+_lgEsc(memberName)+'</span>':'')+'</div>'
              +'<div style="font-size:12px;color:var(--mut);">'+_lgEsc(clock24(p.race_time,p.course)+(p.course?' · '+p.course:''))+(p.odds?' · <span style="color:var(--gld);font-weight:700;">'+_lgEsc(p.odds_display||p.odds)+'</span>':'')+(res==='win'&&p.returns?' · <span style="color:var(--grn);">+'+Number(p.returns).toFixed(2)+'</span>':'')+'</div>'
            +'</div>'
            +'<div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">'
              +(canEdit?'<div id="lg-odds-edit-'+p.id+'">'
                +'<button onclick="lgShowOddsEdit(\''+p.id+'\',\''+_lgJs(p.odds_display||p.odds||'')+'\')" style="display:flex;align-items:center;gap:3px;padding:3px 8px;border-radius:6px;border:1px solid var(--bdr);background:var(--sur2);color:var(--mut);font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;">'
                  +'<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>'
                  +(p.odds?'Edit':'Add Odds')
                +'</button>'
              +'</div>':'')
              +'<span style="font-family:var(--font);font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 7px;border-radius:5px;background:'+resBg+';border:1px solid '+(res==='win'?'rgba(22,163,74,.25)':res==='loss'?'rgba(248,113,113,.25)':'var(--bdr)')+';color:'+resCol+';">'+res+'</span>'
            +'</div>'
          +'</div>'
          +(((Date.now()-new Date(p.pick_date).getTime())<2*24*60*60*1000)?'<div id="lg-react-'+p.id+'" style="display:flex;gap:5px;padding:4px 0 2px 2px;">'+_lgReactionBar(p.id,l.id)+'</div>':'');
        });
        h+='</div></div>';
      });
      h+='</div>';
    }
  }

  // Activity feed tab
  if(tab==='feed'){
    h+='<div class="blk">'
      +'<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">'
        +'<div class="bttl" style="border:none;padding:0;margin:0;">Activity</div>'
        +'<button onclick="lgRefreshFeed(\''+l.id+'\')" style="background:none;border:none;color:var(--mut);font-size:11px;cursor:pointer;padding:2px 6px;border-radius:5px;border:1px solid var(--bdr);">Refresh</button>'
      +'</div>'
      +'<div id="lg-feed-'+l.id+'">'+lgRenderFeed(l.id)+'</div>'
    +'</div>';
  }

  // Footer action — community and archived leagues show no actions; private active leagues show role-based option.
  // Admins with other members get "End League" (soft-close, keeps everyone's history) rather than a
  // permanent delete — hard delete is reserved for when the admin is still the only member.
  const _isArchived=_lgIsEnded(l);
  if(!_isArchived&&!_isCommunity){
    const _soloAdmin=isAdmin&&members.length<=1;
    h+='<div style="text-align:center;margin-top:4px;display:flex;gap:16px;justify-content:center;">'
      +(!isAdmin?'<button onclick="lgLeaveLeague(\''+l.id+'\')" style="font-size:11px;color:var(--mut);background:none;border:none;cursor:pointer;text-decoration:underline;">Leave league</button>':'')
      +(isAdmin&&_soloAdmin?'<button onclick="lgDeleteLeague(\''+l.id+'\')" style="font-size:11px;color:#f87171;background:none;border:none;cursor:pointer;text-decoration:underline;">Delete league</button>':'')
      +(isAdmin&&!_soloAdmin?'<button onclick="lgEndLeague(\''+l.id+'\')" style="font-size:11px;color:#f87171;background:none;border:none;cursor:pointer;text-decoration:underline;">End league</button>':'')
    +'</div>';
  }

  el.innerHTML=h;
}

// ─── Screen 3: Create ─────────────────────────────────────────────────────────
function _lgOpenModal(title, bodyHtml){
  const old=document.getElementById('_lg-modal-ov');if(old)old.remove();
  const ov=document.createElement('div');
  ov.id='_lg-modal-ov';
  ov.style.cssText='position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.7);display:flex;flex-direction:column;justify-content:flex-end;opacity:0;transition:opacity .2s;';
  ov.innerHTML=
    '<div id="_lg-modal-sheet" style="background:var(--sur);border-radius:20px 20px 0 0;padding-bottom:env(safe-area-inset-bottom,0px);max-height:92vh;display:flex;flex-direction:column;transform:translateY(50px);transition:transform .28s cubic-bezier(.2,.8,.4,1),opacity .28s;opacity:0;">'
      +'<div style="display:flex;justify-content:center;padding:10px 0 0;flex-shrink:0;"><div style="width:36px;height:4px;border-radius:2px;background:var(--bdr);"></div></div>'
      +'<div style="padding:16px 18px 14px;border-bottom:1px solid var(--bdr);flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:10px;">'
        +'<div style="font-family:var(--font);font-size:20px;font-weight:900;letter-spacing:.03em;text-transform:uppercase;color:var(--txt);">'+title+'</div>'
        +'<button onclick="_lgCloseModal()" style="flex-shrink:0;width:28px;height:28px;border-radius:50%;border:1px solid var(--bdr);background:rgba(128,128,128,.08);color:var(--mut);font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;line-height:1;">✕</button>'
      +'</div>'
      +'<div style="overflow-y:auto;flex:1;padding:18px 18px 8px;">'+bodyHtml+'</div>'
    +'</div>';
  ov.addEventListener('click',function(e){if(e.target===ov)_lgCloseModal();});
  document.body.appendChild(ov);
  requestAnimationFrame(function(){
    ov.style.opacity='1';
    const sh=document.getElementById('_lg-modal-sheet');
    if(sh){sh.style.transform='translateY(0)';sh.style.opacity='1';}
  });
}
function _lgCloseModal(){
  const ov=document.getElementById('_lg-modal-ov');
  if(!ov)return;
  ov.style.opacity='0';
  const sh=document.getElementById('_lg-modal-sheet');
  if(sh){sh.style.transform='translateY(40px)';sh.style.opacity='0';}
  setTimeout(function(){ov.remove();},280);
}

function lgShowCreate(){
  if(document.body.classList.contains('ui-new')){
    _lgCreateDraft={name:'',dname:'',end:''};
    _lgScoring='stakes';
    _lgOnePick=false;
    _lgPickDays=new Set(_LG_ALL_DAYS);
    _lgCreateScreen='form';
    _lgView='create';
    lgRender();
    return;
  }
  const dayBtnStyle='flex:1;padding:8px 2px;border-radius:8px;border:1px solid var(--bdr);background:var(--bg);color:var(--mut);font-family:var(--font);font-size:12px;font-weight:700;cursor:pointer;transition:all .15s;';
  _lgOpenModal('Create League',
    '<div class="fg"><label>League Name</label><input id="lg-new-name" maxlength="60" type="text" placeholder="e.g. Friday Night Punters" autocomplete="off" style="width:100%;box-sizing:border-box;"></div>'
    +'<div class="fg"><label>Your Display Name</label><input id="lg-new-dname" maxlength="40" type="text" placeholder="e.g. Dan" autocomplete="off" style="width:100%;box-sizing:border-box;"></div>'
    +'<div class="fg"><label>End Date <span style="color:var(--mut);font-weight:400;">(optional)</span></label><input id="lg-new-end" type="date" style="width:100%;box-sizing:border-box;"></div>'
    +'<div class="fg"><label>Pick Days <span style="color:var(--mut);font-weight:400;">— which days are picks expected?</span></label>'
      +'<div style="display:flex;gap:5px;margin-top:6px;">'
        +'<button id="lgd-mon" onclick="lgToggleDay(\'mon\')" style="'+dayBtnStyle+'">Mon</button>'
        +'<button id="lgd-tue" onclick="lgToggleDay(\'tue\')" style="'+dayBtnStyle+'">Tue</button>'
        +'<button id="lgd-wed" onclick="lgToggleDay(\'wed\')" style="'+dayBtnStyle+'">Wed</button>'
        +'<button id="lgd-thu" onclick="lgToggleDay(\'thu\')" style="'+dayBtnStyle+'">Thu</button>'
        +'<button id="lgd-fri" onclick="lgToggleDay(\'fri\')" style="'+dayBtnStyle+'">Fri</button>'
        +'<button id="lgd-sat" onclick="lgToggleDay(\'sat\')" style="'+dayBtnStyle+'">Sat</button>'
        +'<button id="lgd-sun" onclick="lgToggleDay(\'sun\')" style="'+dayBtnStyle+'">Sun</button>'
      +'</div>'
      +'<div style="display:flex;gap:6px;margin-top:8px;">'
        +'<button onclick="lgPresetDays(\'all\')" style="padding:4px 10px;border-radius:6px;border:1px solid var(--bdr);background:var(--bg);color:var(--mut);font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;">All Week</button>'
        +'<button onclick="lgPresetDays(\'weekend\')" style="padding:4px 10px;border-radius:6px;border:1px solid var(--bdr);background:var(--bg);color:var(--mut);font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;">Weekend</button>'
        +'<button onclick="lgPresetDays(\'sat\')" style="padding:4px 10px;border-radius:6px;border:1px solid var(--bdr);background:var(--bg);color:var(--mut);font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;">Sat Only</button>'
        +'<button onclick="lgPresetDays(\'none\')" style="padding:4px 10px;border-radius:6px;border:1px solid var(--bdr);background:var(--bg);color:var(--mut);font-family:var(--font);font-size:11px;font-weight:700;cursor:pointer;">Clear</button>'
      +'</div>'
    +'</div>'
    +'<div class="fg"><label>Scoring Method</label>'
      +'<div class="rc-view-tog" style="width:100%;margin-top:4px;">'
        +'<button id="lg-sc-stakes" onclick="lgPickScoring(\'stakes\')" class="rc-view-btn on" style="flex:1;">£1 Stakes</button>'
        +'<button id="lg-sc-wins" onclick="lgPickScoring(\'wins\')" class="rc-view-btn off" style="flex:1;">Win Count</button>'
      +'</div>'
      +'<div style="font-size:11px;color:var(--mut);margin-top:6px;" id="lg-sc-desc">Win at 5/1 = +5pts, loss = −1pt. Rewards value hunting.</div>'
    +'</div>'
    +(function(){
        // Only show Community toggle for the app owner
        if(SUPA_USER_ID!==COMMUNITY_OWNER_ID)return'';
        return'<div class="fg"><label style="display:flex;align-items:center;gap:8px;cursor:pointer;">'
          +'<input type="checkbox" id="lg-new-community" style="width:16px;height:16px;accent-color:var(--navy);">'
          +'<span>Community League <span style="color:var(--mut);font-weight:400;font-size:11px;">— all users auto-join</span></span>'
        +'</label></div>';
      })()
    +'<button id="lg-create-btn" onclick="lgCreateSubmit()" style="width:100%;padding:12px;border-radius:10px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:13px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;margin-top:8px;">Create League</button>'
    +'<div id="lg-create-err" style="color:var(--red);font-size:11px;margin-top:8px;text-align:center;"></div>'
  );
  // Default to all days selected
  lgPresetDays('all');
}
function lgRenderCreate(el){
  if(document.body.classList.contains('ui-new')){_nuLgRenderCreate(el);return;}
}

const _LG_ALL_DAYS=['mon','tue','wed','thu','fri','sat','sun'];
let _lgPickDays=new Set(_LG_ALL_DAYS);

function lgToggleDay(day){
  if(_lgPickDays.has(day))_lgPickDays.delete(day);else _lgPickDays.add(day);
  _lgRefreshDayBtns();
}
function lgPresetDays(preset){
  if(preset==='all')_lgPickDays=new Set(_LG_ALL_DAYS);
  else if(preset==='weekend')_lgPickDays=new Set(['sat','sun']);
  else if(preset==='sat')_lgPickDays=new Set(['sat']);
  else _lgPickDays=new Set();
  _lgRefreshDayBtns();
}
function _lgRefreshDayBtns(){
  // ui-new has no per-button inline styling to patch — the whole Create
  // screen just re-renders from state, same as every other ui-new control.
  if(document.body.classList.contains('ui-new')){lgRender();return;}
  _LG_ALL_DAYS.forEach(function(d){
    const btn=document.getElementById('lgd-'+d);
    if(!btn)return;
    const on=_lgPickDays.has(d);
    btn.style.background=on?'var(--navy)':'var(--bg)';
    btn.style.color=on?'#fff':'var(--mut)';
    btn.style.borderColor=on?'var(--navy)':'var(--bdr)';
  });
}

let _lgScoring='stakes';
let _lgOnePick=false; // new league: one pick a day, or as many as they like
function lgPickScoring(s){
  _lgScoring=s;
  if(document.body.classList.contains('ui-new')){lgRender();return;}
  const sb=document.getElementById('lg-sc-stakes');
  const wb=document.getElementById('lg-sc-wins');
  const desc=document.getElementById('lg-sc-desc');
  if(sb){sb.className='rc-view-btn '+(s==='stakes'?'on':'off');}
  if(wb){wb.className='rc-view-btn '+(s==='wins'?'on':'off');}
  if(desc)desc.textContent=s==='stakes'?'Win at 5/1 = +5pts, loss = −1pt. Rewards value hunting.':'Simply counts your winning picks.';
}

// ─── ui-new Create League screen (redesign/designs/NewLeague.html) ─────────
function _nuLgFreqKey(){
  const days=Array.from(_lgPickDays).sort().join(',');
  if(days===_LG_ALL_DAYS.slice().sort().join(','))return'all';
  if(days===['sat','sun'].sort().join(','))return'weekend';
  if(days==='sat')return'sat';
  return'custom';
}
function _nuLgScoreOptHTML(key,label,sub){
  const on=_lgScoring===key;
  return'<button type="button" class="nu-lg-score-opt'+(on?' on':'')+'" onclick="lgPickScoring(\''+key+'\')">'
    +'<span class="nu-lg-score-opt-label">'+label+'</span>'
    +'<span class="nu-lg-score-opt-sub">'+sub+'</span>'
  +'</button>';
}
function _nuLgDayChipsHTML(){
  const freq=_nuLgFreqKey();
  const freqDefs=[{k:'all',label:'Every day'},{k:'weekend',label:'Weekends'},{k:'sat',label:'Saturdays'},{k:'custom',label:'Choose days'}];
  let h='<div style="display:flex;flex-wrap:wrap;gap:8px;">'
    +freqDefs.map(function(f){
      const on=freq===f.k;
      // "Choose days" is a read-out of custom state, not a preset — it has
      // nothing of its own to apply, so it carries no click handler.
      const click=f.k==='custom'?'':' onclick="lgPresetDays(\''+f.k+'\')"';
      return'<button type="button" class="nu-auth-chip'+(on?' on':'')+'"'+click+'>'+f.label+'</button>';
    }).join('')
  +'</div>';
  h+='<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;">'
    +_LG_ALL_DAYS.map(function(d){
      const on=_lgPickDays.has(d);
      const label=d.charAt(0).toUpperCase()+d.slice(1);
      return'<button type="button" id="lgd-'+d+'" class="nu-auth-chip'+(on?' on':'')+'" onclick="lgToggleDay(\''+d+'\')">'+label+'</button>';
    }).join('')
  +'</div>';
  return h;
}
function _lgShowCreateErr(msg){
  const el=document.getElementById('lg-create-err');
  if(!el)return;
  if(!msg){el.style.display='none';el.innerHTML='';return;}
  if(document.body.classList.contains('ui-new')){
    el.style.display='flex';
    el.innerHTML='<span class="nu-auth-err-mark">!</span><span>'+_lgEsc(msg)+'</span>';
  }else{
    el.textContent=msg;
  }
}
function _nuLgCreateFormHTML(){
  const showCommunity=SUPA_USER_ID===COMMUNITY_OWNER_ID;
  return'<div class="nu-lg-detail-top">'
      +'<button class="nu-lg-back" onclick="lgBack()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>Leagues</button>'
    +'</div>'
    +'<h1 class="nu-list-title" style="font-size:50px;margin:4px 0 18px;">Start a league</h1>'
    +'<div style="display:flex;flex-direction:column;gap:20px;">'
      +'<div class="nu-auth-field"><label class="nu-auth-label" for="lg-new-name">League name</label>'
        +'<input id="lg-new-name" maxlength="60" class="nu-auth-input" type="text" placeholder="e.g. Friday Night Punters" autocomplete="off" value="'+_lgEsc(_lgCreateDraft.name)+'" oninput="_lgCreateDraft.name=this.value"></div>'
      +'<div><div class="nu-auth-label" style="margin-bottom:8px;">How do you win?</div>'
        +'<div style="display:flex;flex-direction:column;gap:8px;">'
          +_nuLgScoreOptHTML('stakes','£1 level stakes','A pretend £1 on every pick. Bigger prices win you more.')
          +_nuLgScoreOptHTML('wins','Most winners','One point for each winner, whatever the price.')
        +'</div>'
      +'</div>'
      +'<div><div class="nu-auth-label" style="margin-bottom:8px;">Pick days</div>'+_nuLgDayChipsHTML()+'</div>'
      +'<div><div class="nu-auth-label" style="margin-bottom:8px;">How many picks a day?</div><div style="display:flex;flex-wrap:wrap;gap:8px;">'
        +[[false,'As many as you like'],[true,'Just one']].map(function(o){const on=_lgOnePick===o[0];return'<button type="button" class="nu-auth-chip'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="_lgOnePick='+o[0]+';lgRender()">'+o[1]+'</button>';}).join('')
      +'</div></div>'
      +'<div class="nu-auth-field"><label class="nu-auth-label" for="lg-new-end">Ends on <span style="font-weight:400;color:var(--nu-quiet);">(optional)</span></label>'
        +'<input id="lg-new-end" class="nu-auth-input" type="date" value="'+_lgEsc(_lgCreateDraft.end)+'" oninput="_lgCreateDraft.end=this.value"></div>'
      +'<div class="nu-auth-field"><label class="nu-auth-label" for="lg-new-dname">Your name in this league</label>'
        +'<input id="lg-new-dname" maxlength="40" class="nu-auth-input" type="text" placeholder="e.g. Dan" autocomplete="off" value="'+_lgEsc(_lgCreateDraft.dname)+'" oninput="_lgCreateDraft.dname=this.value"></div>'
      +(showCommunity?'<label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#fff;font-size:14px;"><input type="checkbox" id="lg-new-community" style="width:16px;height:16px;accent-color:var(--nu-accent);"><span>Community League <span style="color:var(--nu-quiet);font-weight:400;font-size:12px;">— all users auto-join</span></span></label>':'')
      +'<button id="lg-create-btn" class="nu-btn nu-btn-solid-accent" onclick="lgCreateSubmit()">Start the league</button>'
      +'<div id="lg-create-err" class="nu-auth-err" style="display:none;"></div>'
    +'</div>';
}
function _nuLgCreateDoneHTML(){
  const l=_lgCurrent||{};
  const name=_lgEsc(l.name||'');
  return'<h1 class="nu-list-title" style="font-size:50px;margin:4px 0 18px;">'+name+'<br>is on</h1>'
    +'<div style="display:flex;flex-direction:column;gap:18px;">'
      +'<div class="nu-auth-ticket-accent">'
        +'<div style="font-size:15px;font-weight:600;">Send this code to friends</div>'
        +'<div class="nu-auth-ticket-title" style="font-size:64px;letter-spacing:.12em;margin-top:10px;">'+(l.invite_code||'')+'</div>'
        +'<div class="nu-auth-ticket-divider"></div>'
        +'<div style="font-size:15px;font-weight:500;">'+_nuLgDetailSubtitle(l,_lgMembers[l.id])+'</div>'
      +'</div>'
      +'<button class="nu-btn nu-btn-solid-accent" onclick="lgShareWhatsApp(\''+_lgJs(l.name)+'\',\''+(l.invite_code||'')+'\')">Invite on WhatsApp</button>'
      +'<button class="nu-btn nu-btn-outline-light" onclick="lgCopyInviteLink(\''+(l.invite_code||'')+'\')">Copy invite link</button>'
      +'<button onclick="_nuLgCreateGoToLeague()" style="width:100%;min-height:44px;background:none;border:none;color:var(--nu-accent);font-family:var(--font);font-weight:600;font-size:15px;cursor:pointer;">Go to the league</button>'
    +'</div>';
}
function _nuLgCreateGoToLeague(){
  if(skShouldOffer()){skOpen(true);return;}
  _lgView=_lgCurrent?'detail':'list';
  lgRender();
}
function _nuLgRenderCreate(el){
  el.innerHTML=_lgCreateScreen==='done'?_nuLgCreateDoneHTML():_nuLgCreateFormHTML();
}

function _lgSetBtnLoading(btnId, loading, label){
  const btn=document.getElementById(btnId);
  if(!btn)return;
  if(loading){
    btn.disabled=true;
    btn.style.opacity='0.7';
    btn.style.cursor='not-allowed';
    btn.innerHTML='<span style="display:inline-flex;align-items:center;gap:6px;"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="animation:lg-spin .7s linear infinite;"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>'+label+'</span>';
  }else{
    btn.disabled=false;
    btn.style.opacity='';
    btn.style.cursor='pointer';
    btn.textContent=label;
  }
}

async function lgCreateSubmit(){
  const isUiNew=document.body.classList.contains('ui-new');
  const name=_lgTidyName((document.getElementById('lg-new-name')||{}).value,60);
  const dname=_lgTidyName((document.getElementById('lg-new-dname')||{}).value,40);
  const endDate=(document.getElementById('lg-new-end')||{value:''}).value.trim()||null;
  const createLabel=isUiNew?'Start the league':'Create League';
  if(!name){_lgShowCreateErr('Please enter a league name.');return;}
  if(!dname){_lgShowCreateErr('Please enter your display name.');return;}
  _lgSetBtnLoading('lg-create-btn', true, isUiNew?'Starting…':'Creating…');
  _lgShowCreateErr('');
  const uid=_lgUid();
  const leagueId=_lgGid();
  const code=_lgCode();
  try{
    const pickDays=_lgPickDays.size?_LG_ALL_DAYS.filter(function(d){return _lgPickDays.has(d);}).join(','):null;
    const isCommunityChk=document.getElementById('lg-new-community');
    const isCommunity=isCommunityChk?isCommunityChk.checked:false;
    await _lgFetch('leagues',{method:'POST',body:JSON.stringify({id:leagueId,name,created_by:uid,invite_code:code,scoring:_lgScoring,end_date:endDate,pick_days:pickDays,is_community:isCommunity,one_pick_a_day:isUiNew&&_lgOnePick})});
    try{await _lgAddMe(leagueId,dname);}
    catch(e){
      // Don't leave a league behind with nobody in it
      try{await _lgFetch('leagues?id=eq.'+encodeURIComponent(leagueId),{method:'DELETE'});}catch(e2){}
      throw e;
    }
    await lgLoad();
    const l=_lgMyLeagues.find(function(x){return x.id===leagueId;});
    if(l)_lgCurrent=l;
    if(isUiNew){
      _lgCreateScreen='done';
      lgRender();
    }else{
      if(l)_lgView='detail';
      _lgCloseModal();
      lgRender();
    }
  }catch(e){
    _lgSetBtnLoading('lg-create-btn', false, createLabel);
    console.warn('[Leagues] create',e);
    _lgShowCreateErr(/no_reserved_display_names/.test((e&&e.message)||'')?'That name is taken. Use a different one for yourself.':'We couldn’t start your league. Check your connection and try again.');
  }
}

// ─── Screen 4: Join ───────────────────────────────────────────────────────────
// ui-new: a full page like "Start a league", for an invite code or, with
// _lgJoinLeagueId set, a community league. What's typed is kept in a draft so a
// background refresh can't wipe it.
let _lgJoinDraft={code:'',dname:''};
let _lgJoinLeagueId=null;
function _nuLgOpenJoin(code,leagueId){
  const name=_lgDefaultDisplayName();
  _lgJoinDraft={code:(code||'').toUpperCase(),dname:name==='Member'?'':name};
  _lgJoinLeagueId=leagueId||null;
  _lgView='join';
  const el=document.getElementById('lg-inner');
  if(el)el.innerHTML='';
  lgRender();
}
function lgRenderJoin(el){
  const l=_lgJoinLeagueId&&(_lgAllCommunity||[]).find(function(x){return x.id===_lgJoinLeagueId;});
  // Leagues refresh in the background: leave an open form alone, so the keyboard
  // doesn't close mid-word
  const key=(_lgJoinLeagueId||'code')+(l?'-ready':'');
  const open=el.querySelector('[data-join]');
  if(open&&open.dataset.join===key)return;
  const back='<div class="nu-lg-detail-top" data-join="'+_lgEsc(key)+'"><button class="nu-lg-back" onclick="lgBack()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>Leagues</button></div>';
  const name='<div class="nu-auth-field"><label class="nu-auth-label" for="lg-join-dname">Your name in this league</label>'
    +'<input id="lg-join-dname" maxlength="40" class="nu-auth-input" type="text" placeholder="e.g. Dan" autocomplete="off" value="'+_lgEsc(_lgJoinDraft.dname)+'" oninput="_lgJoinDraft.dname=this.value"></div>';
  const err='<div id="lg-join-err" class="nu-auth-err" role="alert" style="display:none;"></div>';
  el.innerHTML=back
    +'<h1 class="nu-list-title" style="font-size:50px;margin:4px 0 18px;">'+(l?'Join<br>'+_lgEsc(l.name):'Join a league')+'</h1>'
    +'<div style="display:flex;flex-direction:column;gap:20px;">'
      +(l
        ?'<div style="font-size:15px;line-height:1.45;color:var(--nu-quiet);">'+_nuLgDetailSubtitle(l,[])+' Open to everyone.</div>'
        :'<div class="nu-auth-field"><label class="nu-auth-label" for="lg-join-code">Invite code</label>'
          +'<input id="lg-join-code" class="nu-lg-join-code" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC123" aria-describedby="lg-join-hint" value="'+_lgEsc(_lgJoinDraft.code)+'" oninput="this.value=this.value.toUpperCase();_lgJoinDraft.code=this.value">'
          +'<div id="lg-join-hint" style="font-size:14px;color:var(--nu-quiet);">Six letters or numbers, from the person who runs it.</div></div>')
      +name+err
      +'<button id="lg-join-btn" class="nu-btn nu-btn-solid-accent" onclick="'+(l?'lgJoinCommunitySubmit(\''+l.id+'\')':'lgJoinSubmit()')+'">Join the league</button>'
    +'</div>';
}
// Shows a problem on whichever join form is open
function _lgShowJoinErr(id,msg){
  const el=document.getElementById(id);
  if(!el)return;
  if(!el.classList.contains('nu-auth-err')){el.textContent=msg;return;}
  el.style.display=msg?'flex':'none';
  el.innerHTML=msg?'<span class="nu-auth-err-mark">!</span><span>'+_lgEsc(msg)+'</span>':'';
}
function _lgJoinErrText(e){
  const msg=(e&&e.message)||String(e);
  if(/no league found/i.test(msg))return'No league found with that code. Check it with the person who sent it.';
  if(/already_member/i.test(msg))return'You\'re already in this league.';
  return'Couldn\'t join the league. Check your connection and try again.';
}
async function _lgOpenJoined(leagueId){
  await lgLoad();
  const joined=_lgMyLeagues.find(function(x){return x.id===leagueId;});
  if(joined){
    _lgCurrent=joined;_lgView='detail';
    try{localStorage.setItem('rp-lg-last-opened',joined.id);}catch(e){}
  }else _lgView='list';
  if(joined)await skLoad([_lgUid()]);
  _lgCloseModal();
  if(joined&&skShouldOffer())skOpen(true);
  else lgRender();
  if(joined)_lgToast('Joined '+joined.name);
}
// An invite link opened by someone already signed in
function lgOpenInvite(code){
  if(!code)return;
  if(typeof navTo==='function')navTo('leagues');
  lgShowJoin(code);
  // Already in it? Go to the league instead of asking
  const open=function(){
    const l=_lgMyLeagues.find(function(x){return(x.invite_code||'').toUpperCase()===code.toUpperCase();});
    if(l&&_lgView==='join'){_lgCurrent=l;_lgView='detail';lgRender();_lgToast('You\'re already in '+l.name);}
  };
  if(_lgLoaded)open();else lgLoad().then(open);
}

function lgShowJoin(code){
  if(document.body.classList.contains('ui-new')){_nuLgOpenJoin(code);return;}
  _lgOpenModal('Join a League',
    '<div class="fg"><label>Invite Code</label><input id="lg-join-code" type="text" placeholder="ABC123" autocomplete="off" style="width:100%;box-sizing:border-box;text-transform:uppercase;letter-spacing:.15em;font-size:16px;" maxlength="6" oninput="this.value=this.value.toUpperCase()"></div>'
    +'<div class="fg"><label>Your Display Name</label><input id="lg-join-dname" maxlength="40" type="text" placeholder="e.g. Dan" autocomplete="off" style="width:100%;box-sizing:border-box;"></div>'
    +'<button id="lg-join-btn" onclick="lgJoinSubmit()" style="width:100%;padding:12px;border-radius:10px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:13px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;margin-top:8px;">Join League</button>'
    +'<div id="lg-join-err" style="color:var(--red);font-size:11px;margin-top:8px;text-align:center;"></div>'
  );
}

async function lgJoinSubmit(){
  const code=(document.getElementById('lg-join-code')||{value:''}).value.trim().toUpperCase();
  const dname=_lgTidyName((document.getElementById('lg-join-dname')||{}).value,40);
  if(code.length!==6){_lgShowJoinErr('lg-join-err','Enter the 6-character invite code.');return;}
  if(!dname){_lgShowJoinErr('lg-join-err','Enter the name you want to use in this league.');return;}
  _lgSetBtnLoading('lg-join-btn', true, 'Joining…');
  _lgShowJoinErr('lg-join-err','');
  try{
    // Looking up a league by invite code (and inserting the membership row) has to go
    // through this RPC: a non-member can no longer SELECT a private league row directly
    // (see league_rls_tighten_policies), so the lookup is done server-side instead.
    const leagueId=await _lgFetch('rpc/lg_join_by_code',{method:'POST',body:JSON.stringify({p_code:code,p_display_name:dname})});
    await _lgOpenJoined(leagueId);
  }catch(e){
    _lgSetBtnLoading('lg-join-btn', false, 'Join the league');
    _lgShowJoinErr('lg-join-err',_lgJoinErrText(e));
  }
}

// ─── Join a community league directly (no invite code) ───────────────────────
function lgJoinCommunity(leagueId){
  const league=(_lgAllCommunity||[]).find(function(l){return l.id===leagueId;});
  if(!league)return;
  if(document.body.classList.contains('ui-new')){_nuLgOpenJoin('',leagueId);return;}
  const defaultName=_lgDefaultDisplayName();
  _lgOpenModal('Join '+_lgEsc(league.name),
    '<div class="fg"><label>Your Display Name</label><input id="lg-cjoin-dname" maxlength="40" type="text" placeholder="e.g. Dan" autocomplete="off" style="width:100%;box-sizing:border-box;" value="'+_lgEsc(defaultName)+'"></div>'
    +'<button id="lg-cjoin-btn" onclick="lgJoinCommunitySubmit(\''+leagueId+'\')" style="width:100%;padding:12px;border-radius:10px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:13px;font-weight:800;letter-spacing:.1em;text-transform:uppercase;cursor:pointer;margin-top:8px;">Join League</button>'
    +'<div id="lg-cjoin-err" style="color:var(--red);font-size:11px;margin-top:8px;text-align:center;"></div>'
  );
}
async function lgJoinCommunitySubmit(leagueId){
  const pre=document.getElementById('lg-cjoin-dname')?'lg-cjoin':'lg-join'; // classic popup or the new page
  const dname=_lgTidyName((document.getElementById(pre+'-dname')||{}).value,40);
  if(!dname){_lgShowJoinErr(pre+'-err','Enter the name you want to use in this league.');return;}
  _lgSetBtnLoading(pre+'-btn', true, 'Joining…');
  _lgShowJoinErr(pre+'-err','');
  try{
    const uid=_lgUid();
    const existing=await _lgFetch('league_members?league_id=eq.'+encodeURIComponent(leagueId)+'&user_id=eq.'+encodeURIComponent(uid));
    if(!existing.length){
      await _lgAddMe(leagueId,dname);
    }
    await _lgOpenJoined(leagueId);
  }catch(e){
    _lgSetBtnLoading(pre+'-btn', false, 'Join the league');
    _lgShowJoinErr(pre+'-err',_lgJoinErrText(e));
  }
}

// ─── Screen 5: Pick races ─────────────────────────────────────────────────────
function lgShowPick(){_lgView='pick';lgRender();}

function lgRenderPick(el){
  if(document.body.classList.contains('ui-new')){_nuLgRenderPick(el);return;}
  const l=_lgCurrent;
  // Use shared racecard cache
  const races=(window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[];
  const todayPicks=(_lgPicks[l.id]||[]).filter(function(p){return p.user_id===_lgUid()&&p.pick_date===_lgToday();});
  const pickedNames=todayPicks.map(function(p){return(p.horse||'').toLowerCase().trim();});

  let h=_lgBackBtn(_lgEsc(l.name));

  if(!races.length){
    h+='<div class="blk" style="text-align:center;padding:30px 16px;font-size:12px;color:var(--mut);">No races loaded yet.<br>Open the Races card first to fetch today\'s cards.</div>';
  }else{
    // Flatten meetings → races
    const flat=[];
    races.forEach(function(meeting){
      const course=meeting.course||meeting.venue||'';
      if(meeting.runners){
        flat.push({race:meeting,course});
      }else{
        (meeting.races||[]).forEach(function(r){flat.push({race:r,course});});
      }
    });
    // Filter to UK/IRE tracks only
    const filtered=flat.filter(function(item){return isHomeCourse(item.course);});

    filtered.sort(function(a,b){
      return(typeof timeToMins==='function'?timeToMins:function(t){return 0;})(a.race.off||a.race.time||'')
            -(typeof timeToMins==='function'?timeToMins:function(t){return 0;})(b.race.off||b.race.time||'');
    });

    if(!filtered.length){
      h+='<div class="blk" style="text-align:center;padding:30px 16px;font-size:12px;color:var(--mut);">No UK or Irish races available today.<br>Open the Races card to fetch today\'s cards.</div>';
    }

    filtered.forEach(function(item){
      const r=item.race;
      const time=r.off||r.off_time||r.time||'—';
      const raceName=r.race_name||r.name||r.title||'Race';
      const runners=(r.runners||r.horses||[]).filter(function(x){return !x.non_runner&&!x.isNonRunner;});
      if(!runners.length)return;
      // _lgRaceIsOff is just a clock check (has the scheduled time passed) —
      // it says nothing about whether the meeting was actually abandoned.
      // race_status, when the API provides it, is the real signal and takes
      // priority; a race is "not pickable" either way, but the label and
      // reason shown to the user must not conflate the two.
      const raceAbandoned=typeof _rcIsAbandoned==='function'&&_rcIsAbandoned(r);
      const raceOff=_lgRaceIsOff(time);
      const notPickable=raceOff||raceAbandoned;
      const statusBadge=raceAbandoned
        ?'<span style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 8px;border-radius:5px;background:rgba(220,38,38,.1);border:1px solid rgba(220,38,38,.35);color:var(--red);">Abandoned</span>'
        :'<span style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 8px;border-radius:5px;background:rgba(107,114,128,.1);border:1px solid rgba(107,114,128,.25);color:var(--mut);">Race Off</span>';
      h+='<div class="blk" style="padding:0;margin-bottom:10px;overflow:hidden;'+(notPickable?'opacity:.6;':'') +'">'
        +'<div onclick="this.nextElementSibling.style.display=this.nextElementSibling.style.display===\'none\'?\'block\':\'none\'" style="display:flex;align-items:center;gap:10px;padding:10px 14px;cursor:pointer;">'
          +'<span style="font-family:var(--font);font-size:18px;font-weight:900;color:'+(notPickable?'var(--mut)':'var(--txt)')+';flex-shrink:0;">'+time+'</span>'
          +'<div style="flex:1;min-width:0;">'
            +'<div style="font-size:15px;font-weight:700;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+item.course+'</div>'
            +'<div style="font-size:12px;color:var(--mut);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">'+raceName+'</div>'
          +'</div>'
          +(notPickable?statusBadge:'<span style="color:var(--mut);">›</span>')
        +'</div>'
        +'<div style="display:none;">'
        +runners.map(function(runner){
          const horse=(typeof stripCountrySuffix==='function'?stripCountrySuffix(runner.horse||runner.name||''):runner.horse||runner.name||'');
          const jock=(typeof fmtJockey==='function'?fmtJockey(runner.jockey||''):runner.jockey||'');
          const odds=runner.sp||runner.price||runner.odds||'';
          const isPicked=pickedNames.includes(horse.toLowerCase().trim());
          return'<div style="display:flex;align-items:center;gap:10px;padding:8px 14px;border-top:1px solid var(--bdr);">'
            +'<div style="flex:1;min-width:0;">'
              +'<div style="font-size:15px;font-weight:700;color:var(--txt);">'+horse+'</div>'
              +'<div style="font-size:12px;color:var(--mut);">'+(jock?'J: '+jock:'')+(odds?' · '+odds:'')+'</div>'
            +'</div>'
            +(isPicked
              ?'<span style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;padding:2px 8px;border-radius:5px;background:rgba(22,163,74,.1);border:1px solid rgba(22,163,74,.25);color:var(--grn);">Picked ✓</span>'
              :notPickable
                ?statusBadge
              :(function(){
                  const isStakes=l.scoring==='stakes';
                  const safeKey=_lgEsc(horse.replace(/\s/g,'_'));
                  const oddsId='lg-odds-'+safeKey;
                  const oddsHint=isStakes
                    ?'<div style="font-size:9px;color:#f59e0b;margin-top:3px;">Odds required for scoring</div>'
                    :'<div style="font-size:9px;color:var(--mut);margin-top:3px;">Optional — for reference</div>';
                  return'<div style="display:flex;flex-direction:column;align-items:flex-end;gap:2px;flex-shrink:0;">'
                    +'<div style="display:flex;align-items:center;gap:6px;">'
                      +'<input id="'+oddsId+'" type="text" inputmode="decimal" placeholder="'+(isStakes?'Odds*':'Odds')+'" value="'+_lgEsc(odds)+'" '
                        +'oninput="lgOddsInputChange(\''+safeKey+'\',\''+l.id+'\','+isStakes+')" '
                        +'style="width:68px;padding:5px 7px;font-size:12px;border-radius:7px;border:1px solid '+(isStakes?'rgba(245,158,11,.5)':'var(--bdr)')+';background:var(--inp);color:var(--txt);text-align:center;">'
                      +'<button id="lg-pick-btn-'+safeKey+'" onclick="lgConfirmPick(\''+l.id+'\',\''+horse.replace(/'/g,"\\'")+'\''+',\''+item.course.replace(/'/g,"\\'")+'\',\''+time+'\',\''+safeKey+'\')" '
                        +'style="padding:6px 14px;border-radius:7px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;white-space:nowrap;"'
                        +'>Pick</button>'
                    +'</div>'
                    +oddsHint
                  +'</div>';
                })()
            )
          +'</div>';
        }).join('')
        +'</div>'
      +'</div>';
    });
  }

  el.innerHTML=h;
}

// ─── Pick actions ─────────────────────────────────────────────────────────────
// Returns true if the race has already gone off (time is in the past today)
function _lgRaceIsOff(timeStr){
  if(!timeStr||timeStr==='—')return false;
  const nowMins=new Date().getHours()*60+new Date().getMinutes();
  const raceMins=(typeof timeToMins==='function')?timeToMins(timeStr):
    (function(t){const p=t.split(':');return p.length===2?(parseInt(p[0]||0)*60+parseInt(p[1]||0)):0;})(timeStr);
  return raceMins>0&&nowMins>=raceMins;
}

// Enable/disable Pick button as odds field changes (stakes leagues only)
function lgOddsInputChange(safeKey, leagueId, isStakes){
  const inp=document.getElementById('lg-odds-'+safeKey);
  if(!inp)return;
  const hasOdds=inp.value.trim().length>0;
  // Stakes leagues: amber border when empty. Win count: subtle reminder only.
  inp.style.borderColor=hasOdds?'var(--bdr)':(isStakes?'rgba(245,158,11,.6)':'rgba(245,158,11,.3)');
}

function lgConfirmPick(leagueId, horse, course, time, safeKey){
  // Hard guard — race must not have already gone off
  if(_lgRaceIsOff(time)){
    alert('This race has already gone off — picks are closed.');
    return;
  }
  const inp=document.getElementById('lg-odds-'+safeKey);
  const odds=inp?inp.value.trim():'';
  lgAddPickFromCard(leagueId, horse, course, time, odds);
}

// Inline odds editor for pending picks (own picks or admin editing any pick)
function lgShowOddsEdit(pickId, currentOdds){
  if(document.body.classList.contains('ui-new')){_nuPkPriceSheet(pickId);return;}
  const wrap=document.getElementById('lg-odds-edit-'+pickId);
  if(!wrap)return;
  wrap.innerHTML='<div style="display:flex;align-items:center;gap:5px;">'
    +'<input id="lg-odds-val-'+pickId+'" type="text" inputmode="text" autocomplete="off" placeholder="e.g. 5/2" value="'+_lgEsc(currentOdds||'')+'" style="width:75px;padding:4px 7px;font-size:12px;border-radius:7px;border:1px solid rgba(245,158,11,.5);background:var(--inp);color:var(--txt);text-align:center;" autofocus>'
    +'<button onclick="lgSaveOdds(\''+pickId+'\')" style="padding:4px 9px;border-radius:7px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;">Save</button>'
    +'<button onclick="lgCancelOddsEdit(\''+pickId+'\')" style="padding:4px 7px;border-radius:7px;border:1px solid var(--bdr);background:transparent;color:var(--mut);font-size:11px;cursor:pointer;">✕</button>'
  +'</div>';
  setTimeout(function(){const i=document.getElementById('lg-odds-val-'+pickId);if(i){i.focus();i.select();}},50);
}

function lgCancelOddsEdit(pickId){
  // Re-render to restore original state
  lgRender();
}

async function lgSaveOdds(pickId,typed){
  const inp=document.getElementById('lg-odds-val-'+pickId);
  if(!inp&&!typed)return;
  const oddsRaw=typed||inp.value.trim();
  if(!oddsRaw)return;
  const wrap=document.getElementById('lg-odds-edit-'+pickId);
  if(wrap)wrap.innerHTML='<span style="font-size:10px;color:var(--mut);">Saving…</span>';
  try{
    // DB odds column is numeric — convert fractions (5/2) to decimal (3.5) before saving
    const parsed=_lgParseOdds(oddsRaw);
    const dec=parsed?parsed.dec:_lgOddsToDecimal(oddsRaw);
    const oddsNum=dec>0?dec:parseFloat(oddsRaw)||null;
    // Find the pick to check if it's a settled win — if so recalculate returns
    let pick=null;
    Object.values(_lgPicks).forEach(function(arr){arr.forEach(function(p){if(p.id===pickId)pick=p;});});
    const dbPatch={odds:oddsNum,odds_display:oddsRaw};
    if(pick&&pick.result==='win'&&oddsNum>0)dbPatch.returns=oddsNum;
    await _lgFetch('league_picks?id=eq.'+encodeURIComponent(pickId),{method:'PATCH',body:JSON.stringify(dbPatch)});

    // Find all other picks for the same horse/date in the same league and apply the same odds
    const matchingIds=[];
    if(pick){
      const normHorse=function(s){return(s||'').replace(/\s*\([^)]+\)\s*$/,'').toLowerCase().trim();};
      const hn=normHorse(pick.horse);
      const lid=pick.league_id;
      (_lgPicks[lid]||[]).forEach(function(p){
        if(p.id!==pickId&&normHorse(p.horse)===hn&&p.pick_date===pick.pick_date&&!p.odds){
          matchingIds.push(p.id);
        }
      });
    }
    // Patch sibling picks in parallel (no odds yet only — don't overwrite intentional different odds)
    await Promise.all(matchingIds.map(function(sid){
      const sibPatch=Object.assign({},dbPatch);
      const sib=Object.values(_lgPicks).reduce(function(f,arr){return f||(arr.find(function(p){return p.id===sid;})||null);},null);
      if(sib&&sib.result==='win'&&oddsNum>0)sibPatch.returns=oddsNum;
      return _lgFetch('league_picks?id=eq.'+encodeURIComponent(sid),{method:'PATCH',body:JSON.stringify(sibPatch)});
    }));

    // Update local cache for this pick and all siblings
    const allIds=new Set([pickId].concat(matchingIds));
    const cachePatch=Object.assign({},dbPatch);
    Object.keys(_lgPicks).forEach(function(lid){
      _lgPicks[lid]=(_lgPicks[lid]||[]).map(function(p){
        if(!allIds.has(p.id))return p;
        const cp=Object.assign({},cachePatch);
        if(p.result==='win'&&oddsNum>0)cp.returns=oddsNum; else delete cp.returns;
        return Object.assign({},p,cp);
      });
    });
    Object.keys(_lgMyPicks).forEach(function(lid){
      _lgMyPicks[lid]=(_lgMyPicks[lid]||[]).map(function(p){
        if(!allIds.has(p.id))return p;
        const cp=Object.assign({},cachePatch);
        if(p.result==='win'&&oddsNum>0)cp.returns=oddsNum; else delete cp.returns;
        return Object.assign({},p,cp);
      });
    });
    const sibCount=matchingIds.length;
    if(typeof _lgToast==='function')_lgToast('Odds saved'+(sibCount?' · applied to '+sibCount+' other pick'+(sibCount>1?'s':''):'')+ ' ✓');
    lgRender();
    return true;
  }catch(e){
    if(wrap)wrap.innerHTML='<span style="font-size:10px;color:#f87171;">Error — tap to retry</span>';
  }
}

function _lgPickDayAllowed(league){
  if(!league||!league.pick_days)return true;
  const todayDow=['sun','mon','tue','wed','thu','fri','sat'][new Date().getDay()];
  return league.pick_days.split(',').includes(todayDow);
}

async function lgAddPickFromCard(leagueId, horse, course, time, odds){
  const _leagueObj=_lgMyLeagues.find(function(l){return l.id===leagueId;});
  if(!_lgPickDayAllowed(_leagueObj)){
    const _days=(_leagueObj&&_leagueObj.pick_days)?_lgFmtPickDays(_leagueObj.pick_days):'certain days';
    alert('Picks for "'+(_leagueObj?_leagueObj.name:'this league')+'" are only allowed on '+_days+'.');
    return;
  }
  if(_leagueObj&&_leagueObj.one_pick_a_day&&_lgMineToday(leagueId).length){
    alert('This league allows one pick a day. Remove your pick first to change it.');
    return;
  }
  const price=_lgParseOdds(odds);
  if(price===false){alert('Type the odds like 5/1, evens or 6.0.');return;}
  try{
    await _lgSavePick(leagueId,{horse,course,time},price);
    lgRender();
    return true;
  }catch(e){alert('Error adding pick: '+(e.message||e));}
}

// Called from racecard runner row (external entry point)
async function lgPickFromRacecard(horse, course, time, odds){
  if(!_lgMyLeagues.length){alert('You\'re not in any leagues yet.');return;}
  if(_lgIsOff(time,course)){_lgToast('That race has gone off');return;}
  const active=_lgMyLeagues.filter(function(l){return !_lgIsEnded(l);});
  if(!active.length){_lgToast('All your leagues have ended.');return;}
  if(document.body.classList.contains('ui-new')){
    // Start from the live price on the racecard, but not from a forecast
    const card=Array.from(document.querySelectorAll('.nu-runner-card')).find(function(c){return(c.dataset.horse||'').trim()===horse.toLowerCase().trim();});
    const own=card&&card.querySelector('[data-price]'),lbl=card&&card.querySelector('[data-price-lbl]');
    const live=own&&lbl&&lbl.textContent==='Price'?own.textContent:odds;
    _nuPkSheet({horse:horse,course:course,time:time,odds:_lgParseOdds(live)?live:''},active);
    return;
  }
  // Separate into allowed and restricted by pick_days
  const allowed=active.filter(function(l){return _lgPickDayAllowed(l);});
  const restricted=active.filter(function(l){return !_lgPickDayAllowed(l);});
  if(!allowed.length){
    const dayLabel=_lgFmtPickDays(restricted[0].pick_days);
    _lgToast('No leagues accept picks today — '+dayLabel+'.');
    return;
  }
  if(allowed.length===1&&!restricted.length){
    if(await lgAddPickFromCard(allowed[0].id,horse,course,time,odds))_lgToast('Picked '+horse+' for '+allowed[0].name);
    return;
  }
  // Show picker with all leagues, restricted ones greyed out
  _lgShowLeaguePicker(horse, course, time, odds, active);
}

function _lgShowLeaguePicker(horse, course, time, odds, leagues){
  // Remove any existing picker
  const old=document.getElementById('lg-picker-sheet');
  if(old)old.remove();

  const sheet=document.createElement('div');
  sheet.id='lg-picker-sheet';
  sheet.style.cssText='position:fixed;bottom:0;left:0;right:0;z-index:9100;background:var(--sur);border-top:1px solid var(--bdr);border-radius:18px 18px 0 0;padding:0 0 env(safe-area-inset-bottom,0px);box-shadow:0 -4px 24px rgba(0,0,0,.3);';

  let h='<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px 10px;">'
    +'<div>'
      +'<div style="font-family:var(--font);font-size:15px;font-weight:900;letter-spacing:.02em;color:var(--txt);">Pick for which league?</div>'
      +'<div style="font-size:11px;color:var(--mut);margin-top:1px;">'+horse+'</div>'
    +'</div>'
    +'<button onclick="document.getElementById(\'lg-picker-sheet\').remove()" style="background:none;border:none;color:var(--mut);font-size:20px;cursor:pointer;padding:4px 8px;line-height:1;">×</button>'
  +'</div>'
  +'<div style="height:1px;background:var(--bdr);margin:0 18px;"></div>';

  leagues.forEach(function(l){
    const myPicks=(_lgMyPicks[l.id]||[]).filter(function(p){return p.pick_date===_lgToday();});
    const alreadyPicked=myPicks.some(function(p){return(p.horse||'').toLowerCase().trim()===(horse||'').toLowerCase().trim();});
    const dayBlocked=!_lgPickDayAllowed(l);
    const disabled=alreadyPicked||dayBlocked;
    h+='<div onclick="'+(disabled?'':'_lgPickerSelect(\''+l.id+'\',\''+horse.replace(/'/g,"\\'")+'\''+',\''+course.replace(/'/g,"\\'")+'\',\''+time+'\',\''+odds+'\')')+'" '
      +'style="display:flex;align-items:center;gap:12px;padding:13px 18px;cursor:'+(disabled?'default':'pointer')+';'+(disabled?'opacity:.45;':'')+'border-top:1px solid var(--bdr);">'
      +'<div style="width:32px;height:32px;border-radius:8px;background:rgba(30,58,95,.08);border:1px solid rgba(30,58,95,.15);display:flex;align-items:center;justify-content:center;color:var(--navy-fg);flex-shrink:0;">'+SVG_TROPHY+'</div>'
      +'<div style="flex:1;">'
        +'<div style="font-family:var(--font);font-size:14px;font-weight:800;color:var(--txt);">'+_lgEsc(l.name)+'</div>'
        +'<div style="font-size:10px;color:var(--mut);">'+(dayBlocked?'Picks allowed: '+_lgFmtPickDays(l.pick_days):(l.scoring==='wins'?'Win count':'Stakes P&L')+' · '+(l.end_date?'Ends '+_lgFmtDate(l.end_date)+' · ':'')+myPicks.length+' pick'+(myPicks.length!==1?'s':'')+' today')+'</div>'
      +'</div>'
      +(alreadyPicked
        ?'<span style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:2px 7px;border-radius:5px;background:rgba(30,58,95,.08);border:1px solid rgba(30,58,95,.25);color:var(--navy-fg);">Picked ✓</span>'
        :dayBlocked?'<span style="font-family:var(--font);font-size:9px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;padding:2px 7px;border-radius:5px;background:rgba(220,38,38,.08);border:1px solid rgba(220,38,38,.25);color:var(--red);">Not today</span>'
        :'<span style="color:var(--mut);font-size:18px;">›</span>'
      )
    +'</div>';
  });

  h+='<div style="padding:12px 18px;"><button onclick="document.getElementById(\'lg-picker-sheet\').remove()" style="width:100%;padding:10px;border-radius:9px;border:1px solid var(--bdr);background:transparent;color:var(--mut);font-family:var(--font);font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;">Cancel</button></div>';

  sheet.innerHTML=h;

  // Backdrop
  const backdrop=document.createElement('div');
  backdrop.id='lg-picker-backdrop';
  backdrop.style.cssText='position:fixed;inset:0;z-index:9099;background:rgba(0,0,0,.4);';
  backdrop.onclick=function(){sheet.remove();backdrop.remove();};

  document.body.appendChild(backdrop);
  document.body.appendChild(sheet);
}

async function _lgPickerSelect(leagueId, horse, course, time, odds){
  const sheet=document.getElementById('lg-picker-sheet');
  const backdrop=document.getElementById('lg-picker-backdrop');
  if(sheet)sheet.remove();
  if(backdrop)backdrop.remove();
  const l=_lgMyLeagues.find(function(x){return x.id===leagueId;});
  if(await lgAddPickFromCard(leagueId, horse, course, time, odds))_lgToast('Picked '+horse+(l?' for '+l.name:''));
}

let _lgToastTimer=null;
function _lgToast(msg){
  let t=document.getElementById('lg-toast');
  if(!t){t=document.createElement('div');t.id='lg-toast';t.style.cssText='position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:var(--navy);color:#fff;padding:8px 18px;border-radius:20px;font-family:var(--font);font-size:12px;font-weight:800;letter-spacing:.06em;width:max-content;max-width:calc(100vw - 32px);box-sizing:border-box;text-align:center;z-index:9999;pointer-events:none;transition:opacity .3s;';document.body.appendChild(t);}
  t.textContent=msg;t.style.opacity='1';
  clearTimeout(_lgToastTimer);
  _lgToastTimer=setTimeout(function(){t.style.opacity='0';},Math.max(2500,msg.length*80));
}

async function lgRemovePick(pickId, leagueId){
  try{
    await _lgFetch('league_picks?id=eq.'+encodeURIComponent(pickId),{method:'DELETE'});
    if(_lgPicks[leagueId])_lgPicks[leagueId]=_lgPicks[leagueId].filter(function(p){return p.id!==pickId;});
    if(_lgMyPicks[leagueId])_lgMyPicks[leagueId]=_lgMyPicks[leagueId].filter(function(p){return p.id!==pickId;});
    lgRender();
  }catch(e){
    if(!/gone off/.test(e.message)){alert('Error removing pick.');return;}
    await lgLoadDetail(leagueId);lgRender();
    _lgToast('That race has gone off, so the pick is locked');
  }
}

// ─── Admin actions ────────────────────────────────────────────────────────────
async function lgDeleteLeague(id){
  if(!confirm('Delete this league and all picks? This cannot be undone.'))return;
  try{
    await _lgFetch('leagues?id=eq.'+encodeURIComponent(id),{method:'DELETE'});
    _lgMyLeagues=_lgMyLeagues.filter(function(l){return l.id!==id;});
    _lgCurrent=null;_lgView='list';
    lgRender();
  }catch(e){alert('Error deleting league.');}
}

// Soft-close a league with other members in it — locks picks and moves it to
// Archived, but keeps every member's history and standings intact (unlike
// lgDeleteLeague, which permanently destroys everyone's picks).
async function lgEndLeague(id){
  if(!confirm('End this league now? The leaderboard will be locked and no more picks can be added. This will not delete anyone’s picks or history.'))return;
  // _lgIsEnded() treats end_date as the last active day (today > end_date), so
  // closing "as of right now" means setting it to yesterday, not today.
  const d=new Date();d.setDate(d.getDate()-1);
  const endDate=d.toISOString().slice(0,10);
  try{
    await _lgFetch('leagues?id=eq.'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({end_date:endDate})});
    const l=_lgMyLeagues.find(function(x){return x.id===id;});
    if(l)l.end_date=endDate;
    if(_lgCurrent&&_lgCurrent.id===id)_lgCurrent.end_date=endDate;
    lgRender();
  }catch(e){alert('Error ending league.');}
}

async function lgLeaveLeague(id){
  if(!confirm('Leave this league?'))return;
  const uid=_lgUid();
  try{
    await _lgFetch('league_members?league_id=eq.'+encodeURIComponent(id)+'&user_id=eq.'+encodeURIComponent(uid),{method:'DELETE'});
    _lgMyLeagues=_lgMyLeagues.filter(function(l){return l.id!==id;});
    _lgCurrent=null;_lgView='list';
    lgRender();
  }catch(e){alert('Error leaving league.');}
}

// ─── Swipe-to-action on league list rows ─────────────────────────────────────
var _lgSwipe={id:null,x0:0,y0:0,dx:0,active:false,committed:false};

function _lgSwipeStart(id,e){
  if(_lgSwipe.id&&_lgSwipe.id!==id)_lgSwipeReset(_lgSwipe.id);
  const t=e.touches[0];
  _lgSwipe={id:id,x0:t.clientX,y0:t.clientY,dx:0,active:true,committed:false};
}
function _lgSwipeMove(id,e){
  if(!_lgSwipe.active||_lgSwipe.id!==id)return;
  const dx=e.touches[0].clientX-_lgSwipe.x0;
  const dy=e.touches[0].clientY-_lgSwipe.y0;
  if(Math.abs(dy)>Math.abs(dx)&&Math.abs(_lgSwipe.dx)<5)return; // vertical scroll
  if(dx>0){if(_lgSwipe.committed){_lgSwipe.committed=false;_lgSwipeReset(id);}return;}
  e.preventDefault();
  _lgSwipe.dx=dx;
  const el=document.getElementById('lg-row-inner-'+id);
  if(el)el.style.transform='translateX('+Math.max(dx,-96)+'px)';
}
function _lgSwipeEnd(id){
  if(!_lgSwipe.active||_lgSwipe.id!==id)return;
  _lgSwipe.active=false;
  if(_lgSwipe.dx<-44){
    _lgSwipe.committed=true;
    const el=document.getElementById('lg-row-inner-'+id);
    if(el){el.style.transition='transform .2s';el.style.transform='translateX(-88px)';}
  }else{
    _lgSwipeReset(id);
  }
}
function _lgSwipeReset(id){
  const el=document.getElementById('lg-row-inner-'+id);
  if(el){el.style.transition='transform .2s';el.style.transform='translateX(0)';}
  if(_lgSwipe.id===id)_lgSwipe={id:null,x0:0,y0:0,dx:0,active:false,committed:false};
}
function _lgRowClick(id){
  if(_lgSwipe.committed&&_lgSwipe.id===id){_lgSwipeReset(id);return;}
  lgOpenLeague(id);
}

// ─── Utility ──────────────────────────────────────────────────────────────────
function _lgToggleArchived(){ _lgShowArchived=!_lgShowArchived; lgRender(); }

function lgBack(){
  if(_lgView==='detail'){_lgCurrent=null;_lgView='list';}
  else{_lgView='list';}
  lgRender();
}

function lgCopyCode(code){
  if(navigator.clipboard){navigator.clipboard.writeText(code).then(function(){_lgToast('Code copied: '+code);});}
  else{_lgToast(code);}
}

// Built from wherever the app is running, so the link always opens this app
function _lgInviteUrl(code){return location.origin+location.pathname.replace(/index\.html$/,'')+'?join='+encodeURIComponent(code);}

function lgShareWhatsApp(leagueName, code){
  const appUrl=_lgInviteUrl(code);
  const msg='Join my Racing Puzzle league *'+leagueName+'*! 🏇\n\nTap the link to join instantly:\n'+appUrl;
  window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank');
}

function lgCopyInviteLink(code){
  const appUrl=_lgInviteUrl(code);
  if(navigator.clipboard){navigator.clipboard.writeText(appUrl).then(function(){_lgToast('Invite link copied');});}
  else{_lgToast(appUrl);}
}

// Handle ?join=CODE deep link — auto-open the join screen with code pre-filled
function lgHandleJoinLink(){
  const params=new URLSearchParams(window.location.search);
  const code=params.get('join');
  if(!code)return;
  // Clean the URL so refreshing doesn't retrigger
  window.history.replaceState({},'',window.location.pathname);
  // Wait for app to boot, then navigate to the leagues join screen with code pre-filled
  function _tryOpen(){
    if(typeof lgShowJoin==='function'&&typeof goTo==='function'){
      // Navigate to Leagues card first
      const lgIdx=(typeof CARDS!=='undefined'?CARDS.findIndex(function(c){return c.id==='leagues';}):5);
      if(lgIdx>=0)goTo(lgIdx,true);
      setTimeout(function(){
        lgShowJoin();
        setTimeout(function(){
          const inp=document.getElementById('lg-join-code');
          if(inp){inp.value=code.toUpperCase();}
        },200);
      },400);
    }else{
      setTimeout(_tryOpen,300);
    }
  }
  // Delay until after bootApp has run
  setTimeout(_tryOpen, 2000);
}

function _lgEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
// The same, for a word inside a button's onclick='...' text
function _lgJs(s){return _lgEsc(String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'"));}
function _lgFmtDate(d){if(!d)return'';try{const p=d.slice(0,10).split('-');return p[2]+'/'+p[1]+'/'+p[0];}catch(e){return d;}}
function _lgFmtPickDays(s){
  if(!s)return'';
  const days=s.split(',');
  const all=['mon','tue','wed','thu','fri','sat','sun'];
  if(days.length===7)return'All week';
  if(days.length===2&&days.includes('sat')&&days.includes('sun'))return'Weekends';
  if(days.length===1&&days[0]==='sat')return'Saturdays only';
  if(days.length===1&&days[0]==='sun')return'Sundays only';
  const labels={mon:'Mon',tue:'Tue',wed:'Wed',thu:'Thu',fri:'Fri',sat:'Sat',sun:'Sun'};
  return days.map(function(d){return labels[d]||'';}).filter(Boolean).join(', ')+' only';
}
function _lgIsEnded(l){if(!l||!l.end_date)return false;return _lgToday()>l.end_date;}

// ─── Result sync (called from results fetch) ──────────────────────────────────
// Pass in the results array (same format as window._todayResultsCache)
// to auto-settle pending picks
// The server settles picks (supabase/functions/push-alerts), whether or not
// anyone has the app open. This fetches what it has settled since we loaded.
async function lgSyncResults(){
  const waiting=_lgMyLeagues.filter(function(l){
    return(_lgPicks[l.id]||[]).some(function(p){return p.pick_date===_lgToday()&&(p.result||'pending')==='pending'&&_lgIsOff(p.race_time,p.course);});
  });
  if(!waiting.length)return;
  const was=JSON.stringify(waiting.map(function(l){return _lgPicks[l.id];}));
  await Promise.all(waiting.map(function(l){return lgLoadDetail(l.id);}));
  if(JSON.stringify(waiting.map(function(l){return _lgPicks[l.id];}))===was)return;
  waiting.forEach(function(l){
    _lgMyPicks[l.id]=(_lgMyPicks[l.id]||[]).map(function(p){return _lgPicks[l.id].find(function(x){return x.id===p.id;})||p;});
  });
  if(_lgView==='list'||_lgView==='detail')lgRender();
  if(CARDS[cur]&&CARDS[cur].id==='today')renderToday();
}

// ─── Activity feed ────────────────────────────────────────────────────────────
async function lgWriteActivity(leagueId, type, message, pickId, emoji){
  try{
    const uid=_lgUid();
    const members=_lgMembers[leagueId]||[];
    const me=members.find(function(m){return m.user_id===uid;});
    const displayName=me?me.display_name:'Member';
    await _lgFetch('league_activity',{
      method:'POST',
      headers:{'Prefer':'return=minimal'},
      body:JSON.stringify({
        id:_lgGid(),
        league_id:leagueId,
        user_id:uid,
        display_name:displayName,
        type,
        message,
        pick_id:pickId||null,
        emoji:emoji||null,
        created_at:new Date().toISOString(),
      }),
    });
  }catch(e){console.warn('lgWriteActivity',e);}
}

async function lgLoadActivity(leagueId){
  try{
    const rows=await _lgFetch('league_activity?league_id=eq.'+encodeURIComponent(leagueId)+'&order=created_at.desc&limit=30&select=*');
    _lgActivity=rows||[];
    _lgActivityLeague=leagueId;
  }catch(e){_lgActivity=[];}
}

function lgRenderFeed(leagueId){
  const _cutoff=Date.now()-7*24*60*60*1000;
  const items=(_lgActivityLeague===leagueId?_lgActivity:[]).filter(function(a){return new Date(a.created_at).getTime()>=_cutoff;});
  if(!items.length) return '<div style="font-size:13px;color:var(--mut);text-align:center;padding:20px 0;">No activity yet — make the first pick!</div>';
  if(document.body.classList.contains('ui-new'))return _nuLgRenderFeedItems(items);

  function timeAgo(ts){
    const diff=Math.floor((Date.now()-new Date(ts).getTime())/1000);
    if(diff<60)return 'just now';
    if(diff<3600)return Math.floor(diff/60)+'m ago';
    if(diff<86400)return Math.floor(diff/3600)+'h ago';
    return Math.floor(diff/86400)+'d ago';
  }

  return items.map(function(a,i){
    const isWin=a.type==='pick_won';
    const isLoss=a.type==='pick_lost';
    const isPick=a.type==='pick_made';
    const isReaction=a.type==='reaction';
    const isJoin=a.type==='member_joined';
    const icon=isWin?'✅':isLoss?'❌':isReaction?(a.emoji||'🔥'):isJoin?'👋':'🏇';
    const initials=((a.display_name||'?').slice(0,1)).toUpperCase();
    const avatarCol=_lgMemberColour(a.display_name||'');
    const isMe=a.user_id===_lgUid();
    const msgCol=isWin?'var(--grn)':isLoss?'#f87171':'var(--txt)';
    const rowBg=isWin?'rgba(16,185,129,.04)':isLoss?'rgba(248,113,113,.04)':'transparent';
    return'<div style="display:flex;align-items:flex-start;gap:12px;padding:11px 0;'+(i>0?'border-top:1px solid var(--bdr);':'')+';background:'+rowBg+'">'
      // Avatar circle with member colour
      +'<div style="width:36px;height:36px;border-radius:50%;background:'+avatarCol+';display:flex;align-items:center;justify-content:center;font-family:var(--font);font-weight:900;font-size:15px;color:#fff;flex-shrink:0;'+(isMe?'box-shadow:0 0 0 2px var(--navy);':'')+'">'+initials+'</div>'
      +'<div style="flex:1;min-width:0;padding-top:2px;">'
        // Event icon + message
        +'<div style="font-size:14px;color:'+msgCol+';line-height:1.45;">'+icon+' '+_lgEsc(a.message||'')+'</div>'
        +'<div style="font-size:11px;color:var(--mut);margin-top:4px;">'+timeAgo(a.created_at)+'</div>'
      +'</div>'
    +'</div>';
  }).join('');
}

// ─── Reactions ────────────────────────────────────────────────────────────────
const LG_EMOJIS = ['💰','💥','🎯','🔥','🏆','👍','😬'];
// Which picks currently have their full emoji picker expanded — by default a
// pick only shows the reactions it already has (usually none), not all 7
// possible emojis ghosted at low opacity; tapping the + reveals the rest.
let _lgReactOpen={};

async function lgLoadReactions(leagueId){
  try{
    // Load reactions for all picks in this league
    const rows=await _lgFetch('league_reactions?league_id=eq.'+encodeURIComponent(leagueId)+'&select=*');
    _lgReactions={};
    (rows||[]).forEach(function(r){
      if(!_lgReactions[r.pick_id])_lgReactions[r.pick_id]={};
      if(!_lgReactions[r.pick_id][r.emoji])_lgReactions[r.pick_id][r.emoji]=[];
      _lgReactions[r.pick_id][r.emoji].push({user_id:r.user_id,display_name:r.display_name});
    });
  }catch(e){console.warn('lgLoadReactions',e);}
}

async function lgReact(pickId, emoji, leagueId){
  const uid=_lgUid();
  if(!_lgReactions[pickId])_lgReactions[pickId]={};
  if(!_lgReactions[pickId][emoji])_lgReactions[pickId][emoji]=[];

  const existing=_lgReactions[pickId][emoji].find(function(r){return r.user_id===uid;});
  if(existing){
    // Toggle off — remove
    _lgReactions[pickId][emoji]=_lgReactions[pickId][emoji].filter(function(r){return r.user_id!==uid;});
    try{
      await _lgFetch('league_reactions?pick_id=eq.'+encodeURIComponent(pickId)+'&user_id=eq.'+encodeURIComponent(uid)+'&emoji=eq.'+encodeURIComponent(emoji),{method:'DELETE',headers:{'Prefer':'return=minimal'}});
    }catch(e){console.warn('lgReact delete',e);}
  } else {
    // Add reaction
    const members=_lgMembers[leagueId]||[];
    const me=members.find(function(m){return m.user_id===uid;});
    const displayName=me?me.display_name:'Member';
    _lgReactions[pickId][emoji].push({user_id:uid,display_name:displayName});
    try{
      await _lgFetch('league_reactions',{
        method:'POST',
        headers:{'Prefer':'return=minimal'},
        body:JSON.stringify({id:_lgGid(),pick_id:pickId,league_id:leagueId,user_id:uid,display_name:displayName,emoji,created_at:new Date().toISOString()}),
      });
      // Write to activity feed
      const pick=(_lgPicks[leagueId]||[]).find(function(p){return p.id===pickId;});
      if(pick){
        const pickMember=members.find(function(m){return m.user_id===pick.user_id;});
        const pickName=pickMember?pickMember.display_name:'Member';
        const msg=displayName+' reacted '+emoji+' to '+pickName+'\'s pick — '+pick.horse;
        lgWriteActivity(leagueId,'reaction',msg,pickId,emoji);
      }
    }catch(e){console.warn('lgReact add',e);}
  }
  // Re-render just the reaction bar for this pick
  const bar=document.getElementById('lg-react-'+pickId);
  if(bar)bar.innerHTML=_lgReactionBar(pickId,leagueId);
}

function _lgMemberColour(name){
  // Deterministic colour from name for avatar
  const cols=['#6366f1','#ec4899','#f59e0b','var(--navy)','#3b82f6','#ef4444','#8b5cf6','#14b8a6'];
  let h=0;for(let i=0;i<(name||'').length;i++)h=(h*31+name.charCodeAt(i))&0xffff;
  return cols[h%cols.length];
}

function _lgToggleReactPicker(pickId, leagueId){
  _lgReactOpen[pickId]=!_lgReactOpen[pickId];
  const bar=document.getElementById('lg-react-'+pickId);
  if(bar)bar.innerHTML=_lgReactionBar(pickId,leagueId);
}

function _lgReactionBar(pickId, leagueId){
  const uid=_lgUid();
  const reactions=_lgReactions[pickId]||{};
  const open=!!_lgReactOpen[pickId];
  // Only show emojis someone's actually used, unless the picker's expanded —
  // avoids ghosting all 7 possible reactions under every single pick by default.
  const emojis=open?LG_EMOJIS:LG_EMOJIS.filter(function(e){return(reactions[e]||[]).length>0;});
  return'<div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin-top:4px;">'
    +emojis.map(function(emoji){
      const users=reactions[emoji]||[];
      const iMine=users.some(function(r){return r.user_id===uid;});
      const count=users.length;
      const names=users.map(function(r){return r.display_name||'Member';}).join(', ');
      const active=count>0;
      return'<button onclick="lgReact(\''+pickId+'\',\''+emoji+'\',\''+leagueId+'\')" '
        +'title="'+_lgEsc(names||emoji)+'" '
        +'style="display:inline-flex;align-items:center;gap:3px;padding:3px 8px;border-radius:20px;'
        +'border:1px solid '+(iMine?'rgba(16,185,129,.6)':active?'rgba(255,255,255,.15)':'rgba(255,255,255,.06)')+';'
        +'background:'+(iMine?'rgba(30,58,95,.1)':active?'rgba(255,255,255,.05)':'transparent')+';'
        +'cursor:pointer;font-size:'+(active?'14':'13')+'px;opacity:'+(active?'1':'.4')+';transition:opacity .15s,transform .1s;'
        +'line-height:1;">'
        +emoji
        +(count?'<span style="font-size:11px;font-weight:700;color:'+(iMine?'var(--navy)':'var(--txt)')+';">'+count+'</span>':'')
      +'</button>';
    }).join('')
    +'<button onclick="_lgToggleReactPicker(\''+pickId+'\',\''+leagueId+'\')" class="nu-lg-plus" aria-label="'+(open?'Hide reactions':'Add a reaction')+'" title="'+(open?'Hide':'Add a reaction')+'" '
      +'style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;border:1px solid rgba(255,255,255,.12);background:transparent;color:var(--mut);cursor:pointer;font-size:13px;line-height:1;opacity:.6;">'
      +(open?'×':'+')
    +'</button>'
  +'</div>';
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
function lgInit(){
  // Only hit Supabase on first open — avoids re-fetching on every swipe
  if(!_lgLoaded){lgRetry();return;}
  lgRender();
}
function lgRetry(){
  _lgFailed=false;
  lgRender();
  return lgLoad().then(function(){
    if(typeof renderToday==='function'&&CARDS[cur]&&CARDS[cur].id==='today')renderToday();
  });
}
// Back from the background after a load that failed
document.addEventListener('visibilitychange',function(){
  if(document.visibilityState==='visible'&&_lgFailed&&window._rpBooted)lgRetry();
});

// ─── New design: making a pick ───────────────────────────────────────────────
// A page laid out like Races (course, then race time, then runners), and one
// sheet for the price. The racecard's League pick button opens the same sheet.

// What someone typed as a price: {dec, text}, null if blank, false if it isn't one
function _lgParseOdds(raw){
  const s=String(raw==null?'':raw).trim().toLowerCase().replace(/\s+/g,'');
  if(!s)return null;
  if(/^(evens?|evs|1\/1)$/.test(s))return{dec:2,text:'Evens'};
  const f=s.match(/^(\d+(?:\.\d+)?)[\/-](\d+(?:\.\d+)?)$/);
  if(f)return f[1]>0&&f[2]>0?{dec:Math.round((f[1]/f[2]+1)*100)/100,text:f[1]+'/'+f[2]}:false;
  return /^\d+(\.\d+)?$/.test(s)&&+s>1?{dec:+s,text:s}:false;
}
function _lgIsOff(time,course){
  const m=timeToMins(time,course),d=new Date();
  return m!==9999&&d.getHours()*60+d.getMinutes()>=m;
}
function _lgSameHorse(a,b){
  const n=function(s){return stripCountrySuffix(s||'').toLowerCase().trim();};
  return n(a)===n(b);
}
function _lgMineToday(leagueId){
  const uid=_lgUid(),t=_lgToday();
  return(_lgPicks[leagueId]||_lgMyPicks[leagueId]||[]).filter(function(p){return p.user_id===uid&&p.pick_date===t;});
}
// Locked once the race goes off. The database enforces it too (league_pick_guard).
function _lgPickOpen(p){return p.pick_date===_lgToday()&&(p.result||'pending')==='pending'&&!_lgIsOff(p.race_time,p.course);}
// Where someone stands in a league today. off = why they can't pick this horse;
// swap = the pick it would replace in a one-a-day league.
function _lgPickState(l,horse){
  const mine=_lgMineToday(l.id),open=mine.filter(_lgPickOpen);
  const st={mine:mine,open:open,off:'',swap:null};
  if(!_lgPickDayAllowed(l)){const s=_nuLgPickDaysPhrase(l);st.off=s.charAt(0).toUpperCase()+s.slice(1);}
  else if(horse&&mine.some(function(p){return _lgSameHorse(p.horse,horse);}))st.off='Already your pick';
  else if(l.one_pick_a_day&&mine.length){
    if(open.length)st.swap=open[0];
    else st.off='Your pick today has already run';
  }
  else if(!horse&&_nuPkShut()){st.off=_nuPkShutText();st.shut=true;}
  return st;
}
function _lgNeedsPrice(l,p){return l.scoring!=='wins'&&!p.odds&&_lgPickOpen(p);}

// Saves a new pick, or changes an existing one in place. Throws if it fails.
async function _lgSavePick(leagueId,pk,price,swap){
  const body={horse:pk.horse,course:pk.course,race_time:pk.time,odds:price?price.dec:null,odds_display:price?price.text:null};
  let id;
  if(swap){
    id=swap.id;
    Object.assign(body,{result:'pending',returns:0,source:null});
    const rows=await _lgFetch('league_picks?id=eq.'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify(body)});
    if(!rows.length)throw new Error('That pick is no longer there');
    [_lgPicks,_lgMyPicks].forEach(function(store){(store[leagueId]||[]).forEach(function(p){if(p.id===id)Object.assign(p,body);});});
  }else{
    const pick=Object.assign({id:_lgGid(),league_id:leagueId,user_id:_lgUid(),pick_date:_lgToday(),result:'pending',returns:0},body);
    id=pick.id;
    await _lgFetch('league_picks',{method:'POST',body:JSON.stringify(pick)});
    [_lgPicks,_lgMyPicks].forEach(function(store){(store[leagueId]=store[leagueId]||[]).push(pick);});
  }
  const me=(_lgMembers[leagueId]||[]).find(function(m){return m.user_id===_lgUid();});
  lgWriteActivity(leagueId,'pick_made',(me?me.display_name:'Member')+(swap?' changed their pick to ':' picked ')+pk.horse+(pk.time?' · '+pk.time:'')+(pk.course?' · '+pk.course:''),id,null);
}

// ── Choosing a horse ──
let _nuPk={day:'',course:null,times:{},runners:[],asked:false,failed:false};
// Today's cards, or null if they aren't loaded (yesterday's don't count)
function _nuPkCards(){
  const c=window._todayMeetingsCache,d=window._todayMeetingsCacheDate;
  return c&&(!d||d===_lgToday())?c:null;
}
// Why nobody can pick today: 'none' (no British or Irish racing), 'done' (it has all run) or ''
function _nuPkShut(){
  if(!_nuPkCards())return'';
  const all=_nuPkAll();
  return !all.length?'none':all.some(_nuPkMeetOpen)?'':'done';
}
function _nuPkShutText(){return{none:'No British or Irish racing today.',done:'No races left to pick from today.'}[_nuPkShut()]||'';}
// A British or Irish course
function _nuPkHome(course){return isHomeCourse(course);}
function _nuPkAll(){
  const c=_nuPkCards(),by={};
  ((c&&(c.racecards||c.races))||[]).forEach(function(m){
    const course=m.course||m.venue||'';
    if(!_nuPkHome(course))return;
    (by[course]=by[course]||[]).push.apply(by[course],m.runners?[m]:(m.races||[]));
  });
  return Object.keys(by).sort().map(function(course){
    return{course:course,races:by[course].slice().sort(function(a,b){return timeToMins(_rcRaceTime(a),course)-timeToMins(_rcRaceTime(b),course);})};
  });
}
function _nuPkMeetOpen(m){return m.races.some(function(r){return _nuPkOpen(r,m.course);});}
function _nuPkMeetings(){return _nuPkAll().filter(_nuPkMeetOpen);}
function _nuPkOpen(r,course){return !_rcIsAbandoned(r)&&!_lgIsOff(_rcRaceTime(r),course);}
function _nuPkLoad(){
  _nuPk.asked=true;_nuPk.failed=false;
  loadTodayMeetings().catch(function(){}).then(function(){
    _nuPk.failed=!_nuPkCards();
    if(_lgView==='pick')lgRender();
  });
}
function _nuPkGo(course,time){
  _nuPk.course=course;
  if(time)_nuPk.times[course]=time;
  lgRender();
}

function _nuLgRenderPick(el){
  const l=_lgCurrent,today=_lgToday();
  if(_nuPk.day!==today)_nuPk={day:today,course:null,times:{},runners:[],asked:false,failed:false};
  const head='<button class="nu-lg-back" onclick="_lgView=\'detail\';lgRender()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>'+_lgEsc(l.name)+'</button>'
    +'<h1 class="nu-pk-title">Make your pick</h1>';
  const msg=function(t,btn){el.innerHTML=head+'<div class="nu-empty-txt">'+t+'</div>'+(btn||'');};
  if(!_lgPickDayAllowed(l)){msg('No picks today. This league has '+_nuLgPickDaysPhrase(l)+'.');return;}
  if(!_nuPkCards()){
    if(_nuPk.failed){msg('Couldn\u2019t load today\u2019s races.','<button class="nu-btn nu-btn-solid-accent" onclick="_nuPkLoad();lgRender()">Try again</button>');return;}
    if(!_nuPk.asked)_nuPkLoad();
    msg('Loading today\u2019s races\u2026');return;
  }
  const meetings=_nuPkMeetings();
  if(!meetings.length){msg(_nuPkShutText());return;}
  const flat=[];
  meetings.forEach(function(m){m.races.forEach(function(r){if(_nuPkOpen(r,m.course))flat.push({r:r,course:m.course});});});
  flat.sort(function(a,b){return timeToMins(_rcRaceTime(a.r),a.course)-timeToMins(_rcRaceTime(b.r),b.course);});
  if(_nuPk.course===null)_nuPk.course=flat[0].course; // the next race's course
  const m=meetings.find(function(x){return x.course===_nuPk.course;});
  const tab=function(key,label){
    const on=m?m.course===key:!key;
    return'<button class="nu-meet-tab'+(on?' on':'')+'" aria-pressed="'+on+'" data-course="'+_lgEsc(key)+'" onclick="_nuPkGo(this.dataset.course)">'+_lgEsc(label)+'</button>';
  };
  const oldTabs=el.querySelector('.nu-meet-tabs'),x=oldTabs?oldTabs.scrollLeft:0;
  el.innerHTML=head+'<div class="nu-meet-tabs" role="group" aria-label="Course">'+tab('','All')
      +meetings.map(function(k){return tab(k.course,k.course.replace(/\s*\((AW|IRE|GB)\)\s*$/i,''));}).join('')+'</div>'
    +(m?_nuPkMeetingHtml(l,m):'<div class="nu-pk-all">'+flat.map(function(e){
      const t=_rcRaceTime(e.r),n=_nuPkRunners(e.r).length;
      return'<button class="nu-race-row nu-race-link" data-course="'+_lgEsc(e.course)+'" data-time="'+_lgEsc(t)+'" onclick="_nuPkGo(this.dataset.course,this.dataset.time)"><span class="nu-race-time">'+_lgEsc(t)+'</span><span style="flex:1;min-width:0;"><span class="nu-race-course">'+_lgEsc(e.course)+'</span><span class="nu-race-name">'+_lgEsc(e.r.race_name||e.r.name||'Race')+(n?', '+n+' run':'')+'</span></span></button>';
    }).join('')+'</div>');
  const tabs=el.querySelector('.nu-meet-tabs');
  tabs.scrollLeft=x;
  el.querySelectorAll('.nu-meet-tab.on,.nu-time.on').forEach(function(b){
    const p=b.parentElement,l0=b.offsetLeft-p.offsetLeft;
    if(l0<p.scrollLeft||l0+b.offsetWidth>p.scrollLeft+p.clientWidth)p.scrollLeft=l0-(p.clientWidth-b.offsetWidth)/2;
  });
}
function _nuPkRunners(r){return(r.runners||r.horses||[]).filter(function(h){return !_rcIsRunnerNR(h);});}
function _nuPkMeetingHtml(l,m){
  const open=m.races.filter(function(r){return _nuPkOpen(r,m.course);});
  const race=open.find(function(r){return _rcRaceTime(r)===_nuPk.times[m.course];})||open[0];
  const time=_rcRaceTime(race),mine=_lgMineToday(l.id);
  _nuPk.runners=_nuPkRunners(race).map(function(r){return{horse:stripCountrySuffix(r.horse||r.name||'—'),course:m.course,time:time,odds:r.sp||r.price||r.odds||''};});
  return'<div class="nu-time-strip" role="group" aria-label="Race times at '+_lgEsc(m.course)+'">'+open.map(function(r){
      const t=_rcRaceTime(r),on=r===race;
      const lbl=mine.some(function(p){return timeToMins(p.race_time,m.course)===timeToMins(t,m.course)&&_rcValNormCourse(p.course)===_rcValNormCourse(m.course);})?'Pick':'';
      return'<button class="nu-time'+(on?' on':'')+'" aria-pressed="'+on+'" data-time="'+_lgEsc(t)+'" onclick="_nuPkGo(_nuPk.course,this.dataset.time)"><span class="nu-time-t">'+_lgEsc(t)+'</span>'+(lbl?'<span class="nu-time-l">'+lbl+'</span>':'')+'</button>';
    }).join('')+'</div>'
    +'<div class="nu-race-head"><div class="nu-race-head-main"><h2 class="nu-race-head-name">'+_lgEsc(race.race_name||race.name||'Race')+'</h2><div class="nu-race-head-sub">'
      +_lgEsc([_rcOffIn(time,m.course).replace(/^in /,'Off in ').replace(/^s/,'S'),_rcFactsText(race)].filter(Boolean).join('. '))+'</div></div></div>'
    +'<div class="nu-pk-card">'+(_nuPk.runners.length?_nuPkRunners(race).map(function(r,i){
      const h=_nuPk.runners[i],picked=mine.some(function(p){return _lgSameHorse(p.horse,h.horse);});
      const or=r.ofr||r['or']||r.official_rating||'';
      const col=function(v,t){return'<span class="nu-pk-num"><span>'+_lgEsc(String(v||'—'))+'</span>'+t+'</span>';};
      return'<button class="nu-pk-run"'+(picked?' disabled':'')+' onclick="_nuPkTap('+i+')"><span class="nu-pk-no">'+_lgEsc(String(r.number||''))+'</span>'
        +'<span class="nu-setup-txt"><span class="nu-setup-name">'+_lgEsc(h.horse)+'</span><span class="nu-setup-hint">'+_lgEsc([fmtJockey(r.jockey||''),r.trainer].filter(Boolean).join(', '))+'</span></span>'
        +(picked?'<span class="nu-pk-mine">Your pick</span>':col(_rcMyRating(h.horse).mr,'Mine')+col(or==='-'?'':or,'Off.'))+'</button>';
    }).join(''):'<div class="nu-setup-hint" style="padding:16px 0;">No runners listed yet.</div>')+'</div>';
}
function _nuPkTap(i){
  const h=_nuPk.runners[i];
  if(h)_nuPkSheet(h,[_lgCurrent],true);
}

// ── The sheet: which leagues, and the price ──
let _nuPks=null;
function _nuPkSheet(pk,leagues,fromPage){
  if(_lgIsOff(pk.time,pk.course)){_lgToast('That race has gone off');if(fromPage)lgRender();return;}
  const rows=leagues.map(function(l){
    const st=_lgPickState(l,pk.horse);
    return{l:l,st:st,on:!st.off};
  });
  if(!rows.some(function(r){return r.on;})){_lgToast(rows.length===1?rows[0].st.off:'You can\u2019t pick this horse in any league today');return;}
  // With several leagues, start on the ones still waiting for a pick
  const waiting=rows.filter(function(r){return r.on&&!r.st.mine.length;});
  if(waiting.length)rows.forEach(function(r){r.on=waiting.includes(r);});
  _nuPks={pk:pk,rows:rows,page:!!fromPage,busy:false,from:document.activeElement};
  const one=rows.length===1?rows[0]:null,price=_lgParseOdds(pk.odds);
  const tick='<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 7"/></svg>';
  let mid='';
  if(one&&one.st.swap)mid='<div class="nu-pk-swap">'+_nuPkSwapRow('Now',one.st.swap.horse,clock24(one.st.swap.race_time,one.st.swap.course),one.st.swap.course,one.st.swap.odds_display||one.st.swap.odds||'')+_nuPkSwapRow('New',pk.horse,pk.time,pk.course,'')+'</div>';
  else if(one&&one.st.mine.length)mid='<div class="nu-pk-note">You\u2019ve also picked '+_lgEsc(_nuPkList(one.st.mine))+' today. This adds another.</div>';
  else if(!one)mid='<div><div class="nu-qr-lbl" style="padding-bottom:8px;">Which leagues?</div>'+rows.map(function(r,i){
      const s=r.st,sub=s.off||(s.swap?'Swaps out '+s.swap.horse:s.mine.length?'You\u2019ve also picked '+_nuPkList(s.mine):'No pick yet');
      return'<button type="button" class="nu-pk-lg" id="nu-pk-lg-'+i+'" aria-pressed="'+r.on+'"'+(s.off?' disabled':'')+' onclick="_nuPkToggle('+i+')"><span class="nu-pk-box">'+tick+'</span><span class="nu-setup-txt"><span class="nu-setup-name">'+_lgEsc(r.l.name)+'</span><span class="nu-setup-hint">'+_lgEsc((r.l.scoring==='wins'?'Most winners. ':'£1 stakes. ')+sub)+'</span></span></button>';
    }).join('')+'</div>';
  _nuPkMount(_nuPkHdr(one?(one.st.swap?'Change your pick for ':'Your pick for ')+one.l.name:'League pick',pk.horse,pk.time,pk.course)
    +mid+_nuPkPriceHtml(price?price.text:'')
    +'<div class="nu-pk-btns"><button type="button" id="nu-pk-go" class="nu-btn nu-btn-dark" onclick="_nuPkSave()"></button>'
      +'<button type="button" id="nu-pk-later" class="nu-btn nu-btn-outline" onclick="_nuPkSave({later:1})">Add the price later</button>'
      +(one&&!one.st.swap&&one.st.open.length===1?'<button type="button" class="nu-btn nu-btn-outline" onclick="_nuPkSave({swap:1})">Swap for '+_lgEsc(one.st.open[0].horse)+'</button>':'')
    +'</div>',_nuPkSave);
  _nuPkSync();
}
function _nuPkList(picks){
  const n=picks.map(function(p){return p.horse;});
  return n.length<2?n.join(''):n.slice(0,-1).join(', ')+' and '+n[n.length-1];
}
function _nuPkSwapRow(lbl,horse,time,course,price){
  return'<div><span class="nu-setup-txt"><span class="nu-setup-hint">'+lbl+'</span><span class="nu-pk-horse">'+_lgEsc(horse)+'</span><span class="nu-setup-hint">'+_lgEsc([time,course].filter(Boolean).join(' '))+'</span></span><span class="nu-pk-horse">'+_lgEsc(String(price))+'</span></div>';
}
function _nuPkHdr(lbl,horse,time,course){
  return'<div class="nu-qr-hdr"><div><div class="nu-qr-lbl">'+_lgEsc(lbl)+'</div><h2 id="nu-pk-name">'+_lgEsc(horse)+'</h2><div class="nu-pk-where">'+_lgEsc([time,course].filter(Boolean).join(' '))+'</div></div>'
    +'<button type="button" class="nu-qr-x" aria-label="Close" onclick="_nuPkClose()"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
}
function _nuPkPriceHtml(v){
  return'<div><label class="nu-qr-lbl" for="nu-pk-price">Price you can get now</label><input id="nu-pk-price" class="nu-pk-price" type="text" autocomplete="off" autocapitalize="off" maxlength="9" value="'+_lgEsc(String(v))+'" oninput="_nuPkSync()"><div id="nu-pk-hint" class="nu-pk-note" aria-live="polite"></div></div>';
}
function _nuPkMount(html,onEnter){
  const old=document.getElementById('nu-pk-sheet');if(old)old.remove();
  const m=document.createElement('div');
  m.id='nu-pk-sheet';m.className='nu-qr';
  m.innerHTML='<div class="nu-qr-sheet" role="dialog" aria-modal="true" aria-labelledby="nu-pk-name">'+html+'</div>';
  m.addEventListener('click',function(e){if(e.target===m)_nuPkClose();});
  m.addEventListener('keydown',function(e){
    if(e.key==='Escape')_nuPkClose();
    if(e.key==='Enter'&&e.target.tagName==='INPUT')onEnter();
  });
  document.body.appendChild(m);
  m.querySelector('.nu-qr-x').focus({preventScroll:true});
}
function _nuPkClose(){
  const m=document.getElementById('nu-pk-sheet');if(m)m.remove();
  if(_nuPks&&_nuPks.from&&_nuPks.from.focus)_nuPks.from.focus({preventScroll:true});
  _nuPks=null;
}
function _nuPkToggle(i){
  const r=_nuPks.rows[i];r.on=!r.on;
  document.getElementById('nu-pk-lg-'+i).setAttribute('aria-pressed',r.on);
  _nuPkSync();
}
function _nuPkSync(err){
  const p=_lgParseOdds(document.getElementById('nu-pk-price').value),hint=document.getElementById('nu-pk-hint');
  const on=_nuPks.rows?_nuPks.rows.filter(function(r){return r.on;}):[];
  const stakes=_nuPks.rows?on.some(function(r){return r.l.scoring!=='wins';}):_nuPks.stakes;
  hint.classList.toggle('err',!!err);
  hint.textContent=err||(p===false?'Type it like 5/1, evens or 6.0'
    :p?'£1 wins you '+fp(p.dec-1)+(on.length>1?' in each £1 stakes league':'')+'.'
    :'Type it like 5/1, evens or 6.0. A winner with no price scores nothing.');
  if(!err&&!stakes&&p!==false)hint.textContent='Optional. '+(on.length>1?'These leagues only count':'This league only counts')+' winners.';
  const later=document.getElementById('nu-pk-later'),go=document.getElementById('nu-pk-go');
  if(later)later.style.display=stakes&&p===null?'':'none';
  if(_nuPks.rows){
    const one=_nuPks.rows.length===1?_nuPks.rows[0]:null;
    go.textContent=_nuPks.busy?'Saving\u2026':one?(one.st.swap?'Swap to '+_nuPks.pk.horse:'Make this my pick'):on.length?'Pick for '+on.length+' league'+(on.length===1?'':'s'):'Choose a league';
    go.disabled=_nuPks.busy||!on.length;
  }
}
async function _nuPkSave(o){
  o=o||{};
  const s=_nuPks;if(!s||s.busy)return;
  const p=_lgParseOdds(document.getElementById('nu-pk-price').value),on=s.rows.filter(function(r){return r.on;});
  if(!on.length)return;
  if(p===false){_nuPkSync('That isn\u2019t a price. Type it like 5/1, evens or 6.0');return;}
  if(!p&&!o.later&&!o.swap&&on.some(function(r){return r.l.scoring!=='wins';})){_nuPkSync('Put the price in, or tap Add the price later.');return;}
  if(_lgIsOff(s.pk.time,s.pk.course)){_nuPkSync('That race has just gone off, so it\u2019s too late to pick.');return;}
  s.busy=true;_nuPkSync();
  const failed=[];
  for(const r of on){
    try{await _lgSavePick(r.l.id,s.pk,p,o.swap?r.st.open[0]:r.st.swap);}
    catch(e){console.warn('pick',e);failed.push(r);}
  }
  s.busy=false;
  const saved=on.length-failed.length;
  if(saved){renderToday();_vsLeagueSync();}
  if(failed.length){
    if(_nuPks!==s){_lgToast('Couldn\u2019t save your pick');return;}
    // Leave only what still needs saving ticked
    s.rows.forEach(function(r,i){
      const done=on.includes(r)&&!failed.includes(r),b=document.getElementById('nu-pk-lg-'+i);
      if(done){r.on=false;r.st.off='saved';if(b){b.disabled=true;b.setAttribute('aria-pressed','false');b.querySelector('.nu-setup-hint').textContent='Picked';}}
    });
    _nuPkSync('Couldn\u2019t save your pick for '+failed.map(function(r){return r.l.name;}).join(' or ')+'. Check your connection and try again.');
    return;
  }
  if(_nuPks===s)_nuPkClose();
  if(s.page){_lgView='detail';_lgDetailTab='today';}
  lgRender();
  _lgToast('Picked '+s.pk.horse+(on.length>1?' in '+on.length+' leagues':''));
}

// ── Adding or changing the price on a pick you've made ──
function _nuPkPriceSheet(pickId){
  let pick=null,l=null;
  _lgMyLeagues.forEach(function(x){(_lgPicks[x.id]||_lgMyPicks[x.id]||[]).forEach(function(p){if(p.id===pickId){pick=p;l=x;}});});
  if(!pick)return;
  _nuPks={rows:null,stakes:l.scoring!=='wins',busy:false,from:document.activeElement};
  const go=function(){_nuPkPriceSave(pickId);};
  _nuPkMount(_nuPkHdr(l.name,pick.horse,clock24(pick.race_time,pick.course),pick.course)+_nuPkPriceHtml(pick.odds_display||pick.odds||'')
    +'<button type="button" id="nu-pk-go" class="nu-btn nu-btn-dark">Save price</button>',go);
  document.querySelector('label[for="nu-pk-price"]').textContent='Price';
  document.getElementById('nu-pk-go').onclick=go;
  _nuPkSync();
}
async function _nuPkPriceSave(pickId){
  const s=_nuPks;if(!s||s.busy)return;
  const p=_lgParseOdds(document.getElementById('nu-pk-price').value);
  if(!p){_nuPkSync('Type it like 5/1, evens or 6.0');return;}
  s.busy=true;
  const ok=await lgSaveOdds(pickId,p.text);
  s.busy=false;
  if(!ok){if(_nuPks===s)_nuPkSync('Couldn\u2019t save the price. Check your connection and try again.');return;}
  if(_nuPks===s)_nuPkClose();
  renderToday();
}

async function _nuLgSetOnePick(leagueId,on){
  _nuLgCloseSheet();
  try{
    const rows=await _lgFetch('leagues?id=eq.'+encodeURIComponent(leagueId),{method:'PATCH',body:JSON.stringify({one_pick_a_day:on})});
    if(!rows.length)throw new Error('not saved');
    _lgMyLeagues.concat(_lgCurrent||[]).forEach(function(l){if(l.id===leagueId)l.one_pick_a_day=on;});
    lgRender();
    _lgToast(on?'One pick a day from now on':'As many picks as you like');
  }catch(e){_lgToast('Couldn\u2019t save that. Try again.');}
}
