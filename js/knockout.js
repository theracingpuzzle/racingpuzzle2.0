// ═══════════════════════════════════════════════════════════════
// knockout.js — two horses side by side (new design only)
// Winner stays on, until every runner has had a go. In a big field you can cut it
// first, keep or pass on each horse (rcSl* in racecards.js, which also loads the
// race, runners and silks).
// ═══════════════════════════════════════════════════════════════

const _KO_CROWN='<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 18h16M4 15l-1-9 5 4 4-6 4 6 5-4-1 9z"></path></svg>';

// ── Shared pieces ──────────────────────────────────────────────

function _vsHead(title,right,undo){
  const back=_rcSlReturnCourse?'rcSlBackToRace()':'rcSwView=\'course\';rcSwRenderUI();';
  return '<div class="nu-sl-hdr-row">'
      +'<button class="nu-sl-back" onclick="'+back+'"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"></path></svg>Racecard</button>'
      +(undo?'<button class="nu-sl-undo" onclick="'+undo+'">Undo</button>':'<span></span>')
    +'</div>'
    +'<div class="nu-sl-title-row"><h1 class="nu-sl-title">'+title+'</h1><span class="nu-sl-progress">'+_rcEsc(right)+'</span></div>';
}
function _vsRaceLabel(){return [clock24(_rcRaceTime(_rcSlRace),_rcSlCourse),_rcSlCourse].filter(Boolean).join(' ');}

// Everything the comparison shows about one runner
function _vsFacts(r){
  const e=_rcSlEntry(r),nl=e.name.toLowerCase().trim();
  const prof=getWL().find(function(w){return(w.horse||'').toLowerCase().trim()===nl;});
  const silk=r.silk_1||(_rcResolveSilk(r)||{}).silk_1||'';
  return{
    name:e.name,no:e.no,price:_rcSlPrice(r),ev:_rcSlEv(r),
    mine:orNumber(prof&&prof.myRating),or:orNumber(e.or),form:e.form,wt:_rcSlWeight(r),
    draw:r.draw&&String(r.draw)!=='0'?String(r.draw):'',jockey:e.jockey,trainer:e.trainer,
    spot:_rcSpot(r._spot,true),rpr:orNumber(r._rpr),ts:orNumber(r._ts), // only on tomorrow's cards
    silk:_rcSilkSrc(r),bg:silk||'var(--nu-raised)',fg:silk?_rcReadableTextOn(silk):'#fff'
  };
}
// Bebas Neue is about .41em a letter: shrink a name whose longest word won't fit
function _vsNameSize(name){return _vsFit(name,(Math.min(window.innerWidth,480)-36)/2-28,34);}
function _vsFit(name,room,most){
  const longest=Math.max.apply(null,name.split(/\s+/).map(function(w){return w.length;}));
  return Math.max(18,Math.min(most,Math.floor(room/(longest*.42))));
}
function _vsSilk(src){return src?'<img class="nu-vs-silk" src="'+src+'" alt="" onerror="const p=this.closest(\'.has-silk\');if(p)p.classList.remove(\'has-silk\');this.remove()">':'';}
// A line on each (rcSay), under the buttons so they stay in reach
function _vsComments(a,b){
  const one=function(r){const t=rcSay(r,_rcSlAll);return t?'<div class="nu-vs-say"><b>'+_rcEsc(_rcSlName(r))+'</b>'+_rcEsc(t)+'</div>':'';};
  const t=one(a)+one(b);
  return t?'<div class="nu-vs-says">'+t+'</div>':'';
}
function _vsPlate(f,tag,priced){
  // The silks themselves where the feed has them, else a plate in their main colour
  return '<div class="nu-vs-plate'+(f.silk?' has-silk':'')+'" style="background:'+f.bg+';color:'+f.fg+';">'
    +'<div class="nu-vs-top"><div class="nu-vs-tag">'+tag+'</div>'+_vsSilk(f.silk)+'</div>'
    +'<div class="nu-vs-name" style="font-size:'+_vsNameSize(f.name)+'px;">'+_rcEsc(f.name)+'</div>'
    +(priced?'<div class="nu-vs-price">'+_rcEsc(f.price||'—')+'</div>':'')
  +'</div>';
}
// One ticket, two horses. A row is left out when neither horse has the figure.
function _vsTicket(a,b,tagA,tagB){
  const A=_vsFacts(a),B=_vsFacts(b);
  const ev=function(v){return v==null?'':(v>=0?'+':'−')+Math.abs(Math.round(v*100))+'%';};
  const row=function(lbl,x,y,win,small){
    if(!x&&!y)return'';
    const cell=function(v,on){return '<span class="nu-vs-val'+(small?' small':'')+(on?' best':'')+'">'+_rcEsc(v||'—')+(on?'<span class="nu-vs-sr"> (better)</span>':'')+'</span>';};
    return '<div class="nu-vs-row">'+cell(x,win===1)+'<span class="nu-vs-lbl">'+lbl+'</span>'+cell(y,win===2)+'</div>';
  };
  const best=function(x,y){return x==null||y==null||x===''||y===''||+x===+y?0:+x>+y?1:2;};
  const evWin=Math.max(A.ev==null?-1:A.ev,B.ev==null?-1:B.ev)>0?best(A.ev,B.ev):0;
  return '<div class="nu-vs"><div class="nu-vs-plates">'+_vsPlate(A,tagA||'No. '+_rcEsc(A.no),A.price||B.price)+_vsPlate(B,tagB||'No. '+_rcEsc(B.no),A.price||B.price)+'</div>'
    +'<div class="nu-vs-rows">'
      +row('My rating',A.mine,B.mine,best(A.mine,B.mine))+row('Official',A.or,B.or,0)
      +row('RPR',A.rpr,B.rpr,0)+row('Topspeed',A.ts,B.ts,0)
      +row('Value',ev(A.ev),ev(B.ev),evWin)+row('Form',A.form,B.form,0)
      +row('Spotlight',A.spot,B.spot,0,true)
      +row('Weight',A.wt,B.wt,0,true)+row('Draw',A.draw,B.draw,0,true)
      +row('Jockey',A.jockey,B.jockey,0,true)+row('Trainer',A.trainer,B.trainer,0,true)
    +'</div></div>';
}

// Swipe the ticket towards the horse you want: the same as tapping its button
// underneath. The other side fades as you go, and letting go early changes nothing.
const _VS_SWIPE=64;
function _vsBindSwipe(pick){
  const el=document.querySelector('#sw-rc-ui .nu-vs'),acts=el&&el.parentElement.querySelector('.nu-sl-actions');
  if(!el)return;
  const who=function(){return [...document.querySelectorAll('#sw-rc-ui .nu-vs-name')].map(function(n){return n.textContent;}).join('|');},was=who();
  let x0=0,y0=0,t0=0,on=false,way='',done=false;
  const lean=function(dx){
    el.style.transform=dx?'translateX('+Math.round(dx*.5)+'px) rotate('+(dx*.012).toFixed(2)+'deg)':'';
    const side=Math.abs(dx)<16?'':dx<0?'0':'1';
    [el,acts].forEach(function(n){if(n){if(side)n.dataset.lean=side;else delete n.dataset.lean;}});
  };
  const back=function(){on=false;el.classList.remove('dragging');lean(0);};
  el.addEventListener('touchstart',function(e){
    if(done)return;
    if(e.touches.length>1){back();return;}
    const t=e.touches[0];
    if(t.clientX<20)return; // the phone's own swipe back
    x0=t.clientX;y0=t.clientY;t0=e.timeStamp;way='';on=true;
  },{passive:true});
  el.addEventListener('touchmove',function(e){
    if(!on)return;
    const dx=e.touches[0].clientX-x0,dy=e.touches[0].clientY-y0;
    if(!way){
      if(Math.abs(dx)<10&&Math.abs(dy)<10)return;
      way=Math.abs(dx)>Math.abs(dy)?'x':'y';
      if(way==='y'){on=false;return;} // they're scrolling
      el.classList.add('dragging');
    }
    lean(dx);
  },{passive:true});
  el.addEventListener('touchend',function(e){
    if(!on)return;
    const dx=e.changedTouches[0].clientX-x0,flick=Math.abs(dx)>30&&Math.abs(dx)/Math.max(1,e.timeStamp-t0)>.5;
    if(way!=='x'||(Math.abs(dx)<_VS_SWIPE&&!flick)){back();return;}
    on=false;done=true;el.classList.remove('dragging');
    const side=dx<0?0:1;
    lean(side?90:-90);
    // Late colours or prices can redraw the ticket and the pick still stands,
    // but not if a button got there first
    setTimeout(function(){if(who()===was)pick(side);},160);
  },{passive:true});
  el.addEventListener('touchcancel',back,{passive:true});
}
const _VS_SWIPE_HINT='Or swipe towards the one you want';

// The yellow ticket a single horse ends up on
let _vsPicked=null;
function _vsPickTicket(r,label){
  _vsPicked=_rcSlEntry(r);
  const ahead=_rcSlAhead(_rcSlRace); // bets and league picks open on the day
  const tracked=getWL().some(function(w){return(w.horse||'').toLowerCase().trim()===_vsPicked.name.toLowerCase().trim();});
  const f=_vsFacts(r);
  const stats=[['My rating',f.mine],['Official',f.or],['Value',f.ev==null?'':(f.ev>=0?'+':'−')+Math.abs(Math.round(f.ev*100))+'%'],['Form',f.form]].filter(function(s){return s[1];});
  return '<div class="nu-vs-pick">'
    +'<div class="nu-vs-pick-top"><div style="min-width:0;"><div class="nu-vs-tag">'+label+'</div><div class="nu-vs-pick-name" style="font-size:'+_vsFit(f.name,Math.min(window.innerWidth,480)-34-36-12-String(f.price||'').length*22,56)+'px;">'+_rcEsc(f.name)+'</div></div><div class="nu-vs-pick-price">'+_rcEsc(f.price||'')+'</div></div>'
    +'<div class="nu-ticket-divider"></div>'
    +(stats.length?'<div class="nu-vs-pick-stats">'+stats.map(function(s){return'<div><div class="nu-vs-pick-n">'+_rcEsc(s[1])+'</div><div class="nu-vs-pick-l">'+s[0]+'</div></div>';}).join('')+'</div>':'')
    +'<div class="nu-vs-pick-btns"'+(ahead?' style="grid-template-columns:1fr;"':'')+'>'+(ahead?'':'<button class="nu-vs-b solid" onclick="vsBet()">Place bet</button>')
      +(_rvUi()?tkBtn(_vsPicked.name,'nu-vs-b',{trainer:_vsPicked.trainer,currentRating:orNumber(_vsPicked.or)}):'<button class="nu-vs-b" '+(tracked?'disabled':'onclick="vsTrack(this)"')+'>'+(tracked?'Tracked':'Track')+'</button>')+'</div>'
    +'<div id="nu-vs-league">'+_vsLeagueHtml(r)+'</div>'
  +'</div>'
  +(!ahead&&_lgIsOff(_rcRaceTime(_rcSlRace),_rcSlCourse)?'':'<div class="nu-sl-swipe-hint">Once it’s run, see how it did in Stats, My picks</div>');
}
// The league button: only while the race can still be picked in one of your
// leagues. Leagues are for British and Irish racing.
function _vsLeagueHtml(r){
  _vsPickedRaw=r;
  if(_rcSlAhead(_rcSlRace)||!_nuPkHome(_rcSlCourse)||!_nuPkOpen(_rcSlRace,_rcSlCourse))return'';
  const st=_lgMyLeagues.filter(function(l){return !_lgIsEnded(l);}).map(function(l){return _lgPickState(l,_rcSlName(r));});
  if(st.some(function(x){return !x.off;}))return '<button class="nu-vs-b nu-vs-lg" onclick="vsLeague()">Make it my league pick</button>';
  return st.some(function(x){return x.off==='Already your pick';})?'<button class="nu-vs-b nu-vs-lg" disabled>Your league pick today</button>':'';
}
let _vsPickedRaw=null;
function vsLeague(){
  if(!_vsPicked)return;
  // Only a real price from here: the sheet fills in a forecast itself, and says so
  const r=_vsPickedRaw,price=r.sp||r.price||r.odds||r._slLive||'';
  lgPickFromRacecard(_vsPicked.name,_rcSlCourse,_rcRaceTime(_rcSlRace),String(price));
}
// After a pick is saved from here
function _vsLeagueSync(){
  const el=document.getElementById('nu-vs-league');
  if(el&&_vsPickedRaw)el.innerHTML=_vsLeagueHtml(_vsPickedRaw);
}
function vsBet(){if(_vsPicked)_rcSlBetOn(_vsPicked);}
function vsTrack(btn){
  if(!_vsPicked)return;
  _rcSlTrack(_vsPicked);
  btn.textContent='Tracked';btn.disabled=true;
}
const _vsFoot=function(again){return '<div class="nu-sl-actions"><button class="nu-sl-pass-btn" onclick="'+again+'">Start again</button><button class="nu-sl-pass-btn" onclick="rcSlAnotherRace()">'+(_pkFrom?'My picks':'Another race')+'</button></div>';};

// ── Cutting the field first ────────────────────────────────────
// Keep or pass on each horse (racecards.js), then the ones kept play off. Only
// one kept is the pick already.
function _slPickHtml(){
  const s=_rcSlShortlist[0];
  return _vsHead('Your pick',_vsRaceLabel(),'rcSlUndo()')
    +_vsPickTicket(s._raw,['No. '+_rcEsc(s.no),_rcEsc(s.jockey)].filter(Boolean).join(', '))
    +_pkNextHTML()
    +_vsFoot('rcKoAgain()');
}
// The cut is done: straight into the Knockout with the ones kept
function rcKoFromCut(){
  _rcKoOn=true;
  _rcKoFrom='list';
  const g=_rcKoGame();
  if(g&&_rcKoPlay(g).leader)rcKoRender();else rcKoStart();
}

// ── Knockout ───────────────────────────────────────────────────
// Saved per race until the end of its day: {days:{date:{key:{queue:[names], won:{challenger:[leader,winner]}}}}.
// Where it has got to is worked out by playing the saved results back, so a
// horse that becomes a non-runner simply drops out: a result only counts
// while the horse it was against is still the leader.
const _RC_KO_KEY='rc-knockout-v1';
const _RC_KO_BIG=12;        // runners before it offers to cut the field
let _rcKoOn=false;          // Knockout, not the cut before it, is on screen
let _rcKoFrom='all';        // 'all' | 'list' (the ones kept) | 'cut' (about to choose them)
let _rcKoOrder='best';      // 'best' (favourite or top rated last) | 'card'

function _rcKoStore(){
  return _rcDayStore(_RC_KO_KEY,_rcSlDay(_rcSlRace));
}
function _rcKoGame(){return _rcKoStore().races[_rcSlRaceKey(_rcSlCourse,_rcSlRace)]||null;}
function _rcKoSave(g){
  const s=_rcKoStore(),key=_rcSlRaceKey(_rcSlCourse,_rcSlRace);
  if(g)s.races[key]=g;else delete s.races[key];
  _rcDayStoreSave(_RC_KO_KEY,s);
  const st=g&&_rcKoPlay(g);
  pkSet('knockout',st&&st.leader&&!st.next&&st.total?[st.by[st.leader]]:[],st?st.streak:0);
}

function rcKoOpen(course,raceIdx){
  if(!_rcSlLoadRace(course,raceIdx))return;
  _rcKoEnter();
  _rcScroller().scrollTop=0;
}
// Where this race was left: the game, half way through a cut, or the start page
function _rcKoEnter(){
  const g=_rcKoGame(),k=_rcSlShortlist.length,cut=_rcSlIdx>=_rcSlRunners.length&&_rcSlRunners.length>0;
  _rcKoFrom=k>1&&cut?'list':'all';
  _rcKoOn=!!g||!(cut?k===1:_rcSlIdx>0);
  if(!_rcKoOn){rcSlRenderCard();return;}
  _rcKoSettle();
  rcKoRender();
}
// A non-runner can leave a finished Knockout with a different winner: that's the pick now
function _rcKoSettle(){
  const g=_rcKoGame(),st=g&&_rcKoPlay(g);
  if(!st||!st.leader||st.next||!st.total)return;
  const pick=pkFor(_rcSlDay(_rcSlRace),_rcSlCourse,_rcRaceTime(_rcSlRace));
  if(pick&&!st.by[pick])_rcKoSave(g);
}
function _rcKoPlay(g){
  const by={};
  _rcSlAll.forEach(function(r){by[_rcSlName(r)]=r;});
  const q=g.queue.filter(function(n){return by[n];});
  const st={by:by,total:Math.max(0,q.length-1),done:0,leader:q[0]||null,streak:0,past:[],last:null,next:null,after:null};
  for(let i=1;i<q.length;i++){
    const c=q[i],w=g.won[c];
    if(!w||w[0]!==st.leader||(w[1]!==c&&w[1]!==st.leader)){st.next=c;st.after=q[i+1]||null;break;}
    st.done++;st.last=c;
    if(w[1]===c){st.past.unshift({name:st.leader,beat:st.streak,by:c});st.leader=c;st.streak=1;}
    else st.streak++;
  }
  return st;
}

// How the running order is decided: by price where most are priced, else by
// official rating
function _rcKoOrderBy(pool){
  const dec=function(r){const p=_rcSlPrice(r);return /^ev/i.test(p)?2:_lgOddsToDecimal(p)||0;};
  const rate=function(r){return +orNumber(_rcSlEntry(r).or)||0;};
  const most=function(f){return pool.filter(function(r){return f(r)>0;}).length*2>pool.length;};
  if(most(dec))return{label:'Biggest prices first',sub:'The favourite comes in last',val:function(r){return -(dec(r)||9999);}};
  if(most(rate))return{label:'Lowest rated first',sub:'The top rated comes in last',val:rate};
  return null;
}
// Prices still loading, and the order needs them
let _rcKoQueued=false; // Start was tapped while they were
function _rcKoWaiting(){
  if(!_rcSlPricing||_rcSlPricing!==_rcSlRace)return false;
  const by=_rcKoOrderBy(_rcKoPool(_rcKoFrom));
  return !by||!/prices/.test(by.label);
}
// They're in, or aren't coming. Start goes ahead only in the order it said it would
function _rcKoPriced(){
  const go=_rcKoQueued;_rcKoQueued=false;
  if(!_rcKoOn||_rcKoGame()||!document.querySelector('#sw-rc-ui .nu-sl-hdr-row'))return;
  const by=_rcKoOrderBy(_rcKoPool(_rcKoFrom));
  if(go&&by&&/prices/.test(by.label))rcKoStart();else rcKoRender();
}
function _rcKoPool(from){return from==='list'?_rcSlShortlist.map(function(k){return k._raw;}):_rcSlAll;}

function rcKoRender(){
  const el=_rcSlEl();
  if(!el)return;
  const g=_rcKoGame(),st=g&&_rcKoPlay(g);
  el.innerHTML=!st||!st.leader?_rcKoStartHtml():st.next?_rcKoMatchHtml(st):_rcKoWinnerHtml(st);
  if(st&&st.next)_vsBindSwipe(rcKoPick);
}

function _rcKoStartHtml(){
  const n=_rcSlAll.length,k=_rcSlIdx>=_rcSlRunners.length?_rcSlShortlist.length:0;
  if(k<2&&_rcKoFrom==='list')_rcKoFrom='all';
  const opt=function(name,val,cur,t,sub){return '<button class="nu-ko-opt'+(val===cur?' on':'')+'" aria-pressed="'+(val===cur)+'" onclick="rcKoSet(\''+name+'\',\''+val+'\')"><span><span class="nu-vs-strong">'+t+'</span><span class="nu-ko-sub">'+sub+'</span></span><span class="nu-ko-radio" aria-hidden="true"></span></button>';};
  const m=function(x){return x+(x===2?' horses, 1 match-up':' horses, '+(x-1)+' match-ups');};
  const by=_rcKoWaiting()?{label:'Biggest prices first',sub:'Getting the prices…'}:_rcKoOrderBy(_rcKoPool(_rcKoFrom));
  return _vsHead('Knockout',_vsRaceLabel(),'')
    +'<div class="nu-ko-intro">Winner stays on. Two horses at a time, and the next one has to beat your last winner.</div>'
    +'<div class="nu-ko-ask">Who’s in?</div>'
    +opt('from','all',_rcKoFrom,'The whole field',m(n))
    +(k>1?opt('from','list',_rcKoFrom,'Just the '+k+' you kept',m(k)):'')
    +(n>=_RC_KO_BIG||k>1?opt('from','cut',_rcKoFrom,k>1?'Cut the field again':'Cut the field first','Keep or pass on each horse, then the ones you kept play off'):'')
    +(by?'<div class="nu-ko-ask">Who goes first?</div>'
      +opt('order','best',_rcKoOrder,by.label,by.sub)
      +opt('order','card',_rcKoOrder,'Racecard order','Lowest number first'):'')
    +'<button class="nu-sl-keep-btn nu-sl-again" onclick="rcKoStart()"'+(_rcKoQueued?' disabled>Getting the prices…':'>Start')+'</button>';
}
function rcKoSet(what,val){
  _rcKoQueued=false;
  if(what==='from')_rcKoFrom=val;else _rcKoOrder=val;
  rcKoRender();
}
function rcKoStart(){
  if(_rcKoFrom==='cut'){_rcKoSave(null);_rcKoOn=false;rcSlStartAgain();_rcScroller().scrollTop=0;return;}
  if(_rcKoOrder==='best'&&_rcKoWaiting()){_rcKoQueued=true;rcKoRender();return;}
  let pool=_rcKoPool(_rcKoFrom).slice();
  const by=_rcKoOrder==='best'&&_rcKoOrderBy(pool);
  pool.sort(by?function(a,b){return by.val(a)-by.val(b);}:function(a,b){return (+_rcSlEntry(a).no||0)-(+_rcSlEntry(b).no||0);});
  _rcKoSave({queue:pool.map(_rcSlName),won:{}});
  rcKoRender();
  _rcScroller().scrollTop=0;
}

function _rcKoMatchHtml(st){
  const btn=function(side,name){return '<button class="nu-sl-keep-btn nu-ko-btn" onclick="rcKoPick('+side+')">'+_rcEsc(name)+'</button>';};
  const after=st.after?st.by[st.after]:null,price=after?_rcSlPrice(after):'';
  let dots='';
  for(let i=0;i<st.total;i++)dots+='<span class="nu-sl-dot" style="background:'+(i<st.done?'var(--nu-accent)':i===st.done?'#fff':'var(--nu-raised)')+';"></span>';
  const lead=st.streak?_KO_CROWN+(st.streak===1?'In front':st.streak+' in a row'):'First up';
  return _vsHead('Who stays on?','Match '+(st.done+1)+' of '+st.total,'rcKoUndo()')
    +'<div class="nu-sl-dots" aria-hidden="true">'+dots+'</div>'
    +_vsTicket(st.by[st.leader],st.by[st.next],lead,st.streak?'Challenger':'Up against')
    +'<div class="nu-sl-actions">'+btn(0,st.leader)+btn(1,st.next)+'</div>'
    +(st.done?'':'<div class="nu-sl-swipe-hint">'+_VS_SWIPE_HINT+'</div>')
    +'<div class="nu-sl-swipe-hint">'+(after?'Next up: '+_rcEsc(st.after)+(price?', '+_rcEsc(price):''):'Last match-up')+'</div>'
    +_vsComments(st.by[st.leader],st.by[st.next]);
}
// A second tap straight after the first would settle the next match before it's been seen
let _rcKoAt=-999;
function rcKoPick(side){
  if(performance.now()-_rcKoAt<350)return;
  const g=_rcKoGame(),st=g&&_rcKoPlay(g);
  if(!st||!st.next)return;
  _rcKoAt=performance.now();
  g.won[st.next]=[st.leader,side?st.next:st.leader];
  _rcKoSave(g);
  rcKoRender();
  _rcScroller().scrollTop=0;
}
// Takes back the last result; before the first one it goes back to the start page
function rcKoUndo(){
  const g=_rcKoGame(),st=g&&_rcKoPlay(g);
  if(st&&st.last){delete g.won[st.last];_rcKoSave(g);}
  else _rcKoSave(null);
  rcKoRender();
}
function rcKoAgain(){
  _rcKoSave(null);
  // One horse kept, or none, has nothing left to play off
  if(_rcSlShortlist.length<2){_rcSlIdx=0;_rcSlShortlist=[];_rcSlSave();}
  _rcKoOn=true;
  rcKoRender();
  _rcScroller().scrollTop=0;
}

function _rcKoWinnerHtml(st){
  const past=st.past.slice(0,4);
  return _vsHead('Your winner',_vsRaceLabel(),'rcKoUndo()')
    +_vsPickTicket(st.by[st.leader],_KO_CROWN+(st.streak===1?'Won the last match-up':st.streak?'Beat '+st.streak+' in a row':'The only one left'))
    +_pkNextHTML()
    +(past.length?'<h2 class="nu-ko-h2">In the lead before it</h2><div class="nu-ko-past">'+past.map(function(p){
      const price=st.by[p.name]?_rcSlPrice(st.by[p.name]):'';
      return '<div class="nu-ko-past-row"><div style="min-width:0;"><div class="nu-vs-strong">'+_rcEsc(p.name)+'</div><div class="nu-vs-quiet">'+(p.beat?'Beat '+p.beat+', then lost to ':'Lost to ')+_rcEsc(p.by)+'</div></div><span class="nu-ko-past-price">'+_rcEsc(price)+'</span></div>';
    }).join('')+'</div>':'')
    +_vsFoot('rcKoAgain()');
}
