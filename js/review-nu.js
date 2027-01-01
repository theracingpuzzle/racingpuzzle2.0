// ── Quick reviews (new design) ─────────────────────────────────────────────
// One page for every tracked horse with a run to review, new or old: how it
// ran is the only thing asked. What next, your rating and what you saw are there
// if you want them. The tapped words lead the note itself ("Hampered, needs
// further. My own words"), so the old design and the sync read them as text.

const RV_SEEN={
  upgrade:  ['Finished strongly','Travelled well','Suited by trip','Suited by ground','Unlucky','Won easily'],
  hold:     ['Ran its race','One pace','Slowly away','Needs further','Needs shorter','Unlucky'],
  downgrade:['Hampered','Pulled hard','Weakened','Wrong trip','Wrong ground','No excuse'],
};
const RV_VERDICTS=[['upgrade','Better'],['hold','As expected'],['downgrade','Worse']];
const RV_NEXT=[['watch','Keep'],['back','Back it'],['drop','Let go']];
// Reasons to track a horse. The first group only makes sense once it has run.
const RV_WHY=[
  ['How it ran',['Hampered','Finished strongly','Travelled well','Slowly away','Easy race']],
  ['What it wants',['Needs further','Needs shorter','Better ground','Softer ground','Lower mark','Stiffer track']],
  ['What you know',['Stable confident','Well bred','Well handicapped']],
];
// What a horse that didn't finish did, from its result code
const _RV_DIDNOT=['Pulled up','Fell','Unseated','Brought down','Ran out','Refused','Slipped up','Carried out','Refused to race','Left at the start','Did not finish','Disqualified'];
function _rvDidNot(pos){
  if(!isNonFinisher(pos))return'';
  const t=_rcFinishText(pos);
  return t.charAt(0).toUpperCase()+t.slice(1);
}
// Runs saved before 28 Dec 2026 kept the code but no result
function _rvResult(x){return x.result||(isNonFinisher(x.position)?'unplaced':'');}
const _RV_WORDS={};
_RV_DIDNOT.forEach(function(w){_RV_WORDS[w.toLowerCase()]=w;});
Object.values(RV_SEEN).concat(RV_WHY.map(function(g){return g[1];})).forEach(function(l){l.forEach(function(w){_RV_WORDS[w.toLowerCase()]=w;});});

// A note split into the tapped words it starts with and the rest
function rvSplit(note){
  const s=String(note||'').trim();
  const m=s.match(/^([^.]+)(?:\.\s+([\s\S]*)|\.)?$/);
  const tags=m?m[1].split(',').map(function(p){return _RV_WORDS[p.trim().toLowerCase()];}):[];
  return tags.length&&tags.every(Boolean)?{tags:tags,words:(m[2]||'').trim()}:{tags:[],words:s};
}
function rvJoin(tags,words){
  const t=tags.map(function(w,i){return i?w.charAt(0).toLowerCase()+w.slice(1):w;}).join(', ');
  const rest=String(words||'').trim();
  return t&&rest?t+'. '+rest:t||rest;
}
// Lower-cases the start so a saved note can follow "You said:"
function _rvLower(s){return s.charAt(0).toLowerCase()+s.slice(1);}

function _rvUi(){return document.body.classList.contains('ui-new');}
function _rvEntry(id){return getWL().find(function(e){return e.id===id;});}
function _rvDay(d){return d?new Date(d+'T00:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'}):'';}
// The day over its month, with the year only once it's long enough ago to need it
function _rvShortDay(d){
  if(!/^\d{4}-\d\d-\d\d$/.test(d||''))return'No date';
  return(+d.slice(8))+' '+_wlpFmt(d).split(' ')[1]+(Math.abs(_frDays(d))<200?'':' '+d.slice(0,4));
}
// Where it finished leads each run, with the day underneath
function _rvPosHTML(r){
  const it=_rvFromReview(r),n=parseInt(it.position)||0;
  const won=r.result==='win'||n===1,placed=!won&&(r.result==='place'||(!r.result&&n>0&&n<=3));
  const big=r.result==='nr'?'NR':r.result==='missed'?'':n?ordinal(n):it.position||({win:'Won',place:'Plcd',unplaced:'Unpl'})[r.result]||'';
  return'<div class="nu-ev-date"><b class="'+(won?'won':placed?'placed':'')+(big?'':' none')+'">'+(big?esc(String(big)):'–')+'</b>'+_rvShortDay(r.date)+'</div>';
}
function _rvFinish(it){
  if(it.position)return parseInt(it.position)>0?ordinal(it.position):_rvDidNot(it.position)||it.position;
  return({win:'Won',place:'Placed',unplaced:'Unplaced'})[it.result]||'';
}

// ── What's waiting ─────────────────────────────────────────────────────────
// Runs you haven't reviewed, newest first. Today's only count once there's a
// result; non-runners never do.
function rvDue(){
  const out=[],today=td();
  const add=function(it){if(!out.some(function(o){return o.profileId===it.profileId&&o.date===it.date;}))out.push(it);};
  (D.pendingReviews||[]).forEach(function(p){
    const e=_rvEntry(p.profileId);
    if(!e||e.betReadiness==='cold'||p.result==='nr'||!p.date||(p.date===today&&!_rvResult(p))||p.date>today)return;
    if((D.reviews||[]).some(function(r){return r.profileId===p.profileId&&r.date===p.date;}))return;
    const it=_rvFromPending(p,e);
    if(!_rvBefore(it))add(it); // tracked after it ran: nothing to judge it against
  });
  getWL().forEach(function(e){
    if(e.betReadiness==='cold')return; // let go: nothing more to do
    (e.targets||[]).forEach(function(t){
      if(t.date&&t.date<today&&!_targetReviewed(e.id,t.date,t.race))
        add({profileId:e.id,horse:e.horse,date:t.date,course:t.track||'',raceName:t.race||'',target:true});
    });
  });
  return out.sort(function(a,b){return b.date.localeCompare(a.date)||timeToMins(a.time||'',a.course)-timeToMins(b.time||'',b.course);});
}
function _rvFromPending(p,e){
  return{pendingId:p.id,profileId:p.profileId,horse:e.horse||p.horse,date:p.date,course:p.course||'',time:p.time||'',raceName:p.raceName||'',
    distance:p.raceDist||'',going:p.raceGoing||'',raceClass:_rvwClassFrom(p.raceName,p.raceClass,p.course),raceKind:_rvwKindFrom(p.raceName),result:_rvResult(p),position:p.position||'',beaten:p.beatenDistance||'',odds:p.sp||'',jockey:p.jockey||'',or:p.or||'',trainer:p.trainer||''};
}
function _rvFromReview(r){
  const e=_rvEntry(r.profileId)||{};
  return{reviewId:r.id,source:r.source||'',time:r.time||'',jockey:r.jockey||'',or:r.or||'',trainer:r.trainer||'',profileId:r.profileId,horse:e.horse||'',date:r.date,course:r.course||'',raceName:r.raceName||'',
    distance:r.distance||'',going:r.going||r.groundConditions||'',raceClass:r.raceClass||'',raceKind:_rvwKindOf(r),result:_rvResult(r),position:r.position||'',beaten:r.beatenDistance||'',odds:r.odds||''};
}

// ── The page ───────────────────────────────────────────────────────────────
// One horse at a time, everything on one screen. Saving moves to the next one
// waiting, and the end is a list of what you've saved.
let _rv=null;          // {items, open, n}
const _rvDrafts={};    // answers not saved yet, so closing the page doesn't lose them

function rvOpenDue(){const due=rvDue();if(due.length)rvOpen(due);}
function rvOpenReview(id){
  const r=(D.reviews||[]).find(function(x){return x.id===id;});
  if(r)rvOpen([_rvFromReview(r)]);
}
// One horse's run, from a result. A note already there for that day is opened,
// never doubled up.
function rvOpenRun(it){
  const had=_wlReviewFor(it.profileId,it.date);
  rvOpen([had?Object.assign(_rvFromReview(had),{time:it.time}):it]);
}
function rvOpen(items){
  rvClose(true);
  _rv={items:items,open:0,n:12};
  items.forEach(function(it){it.key=it.reviewId||it.profileId+'|'+it.date;});
  const modal=document.createElement('div');
  modal.id='rv-modal';modal.className='wlf-modal nu-wlc-modal nu-wle-modal nu-rv-modal';
  modal.setAttribute('role','dialog');modal.setAttribute('aria-label','Review');
  document.body.appendChild(modal);
  _rvRender();
}
function rvClose(quiet){
  const m=document.getElementById('rv-modal');if(m)m.remove();
  if(quiet||!_rv)return;
  _rv=null;
  if(!_rvUi())return;
  _nuRenderWatchlist();
  _rcRedrawRaces();
  if((window._lastCheckedRaces||[]).length)checkWatchlistRunners(window._lastCheckedRaces);
  else rvTodayCard();
  evReviewed();
}

function _rvState(it){
  if(_rvDrafts[it.key])return _rvDrafts[it.key];
  const e=_rvEntry(it.profileId)||{},r=it.reviewId&&(D.reviews||[]).find(function(x){return x.id===it.reviewId;});
  const note=rvSplit(r&&_rvNoteOf(e,r));
  const base=parseFloat(e.myRating)||0;
  // Didn't finish: that's ticked already. Pulled up starts at Worse too; a fall is yours to judge
  const why=!(r&&(r.verdict||r.notes))&&_rvDidNot(it.position);
  if(why)note.tags=[why];
  return _rvDrafts[it.key]={verdict:RV_SEEN[r&&r.verdict]?r.verdict:why==='Pulled up'?'downgrade':'',tags:note.tags,words:note.words,own:!!note.words,base:base,mr:base,next:r&&r.backNextTime==='yes'?'back':''};
}
// Only a horse's latest run says what to do with it now
function _rvLatest(it){return!(D.reviews||[]).some(function(r){return r.profileId===it.profileId&&(r.date||'')>it.date;});}
// A run from before you tracked it, often the reason you do. You weren't expecting
// anything, so it's never asked whether it ran better or worse
function _rvBefore(it){
  const e=_rvEntry(it.profileId),off=_ckOffTs(it.date,it.time||'23:59',it.course);
  return it.source==='first-sighting'||!!(e&&e.createdAt&&off&&e.createdAt>off);
}
function _rvReady(s,it){return _rvBefore(it)?s.tags.length>0||!!s.words.trim()||s.mr!==s.base:!!s.verdict;}

function _rvBtns(group,list,cur){
  return'<div class="nu-rv-3">'+list.map(function(o){
    return'<button type="button" aria-pressed="'+(o[0]===cur)+'" data-f="'+group+o[0]+'" onclick="_rvPick(\''+group+'\',\''+o[0]+'\')">'+o[1]+'</button>';
  }).join('')+'</div>';
}
function _rvRateText(s,or){return!s.base?(s.mr?'New rating':or?'Starts at '+or:'Not rated'):s.mr!==s.base?'Was '+s.base:'No change';}
function _rvRateHTML(s,or,fn){
  const step=function(n){return'<button type="button" data-f="step'+n+'" aria-label="'+(n>0?'Raise':'Lower')+' my rating by '+Math.abs(n)+'" onclick="'+fn+'(this,'+n+')">'+(n>0?'+':'−')+Math.abs(n)+'</button>';};
  return'<div class="nu-rv-rate">'+step(-3)+step(-1)
    +'<span><input type="number" inputmode="numeric" min="1" max="200" aria-label="My rating" data-f="mr" placeholder="—" value="'+(s.mr||'')+'" onchange="'+fn+'(this,0,this.value)">'
      +'<small aria-live="polite">'+_rvRateText(s,or)+'</small></span>'
    +step(1)+step(3)+'</div>';
}
// Changes the numbers in place: a redraw here would swallow a tap on Save
function _rvStep(el,s,or,n,typed){
  if(n)s.mr=Math.min(200,Math.max(1,(s.mr||parseFloat(or)||0)+n));
  else{const v=parseInt(typed);s.mr=v>0&&v<=200?v:s.base;}
  const box=el.closest('.nu-rv-rate');
  box.querySelector('input').value=s.mr||'';
  box.querySelector('small').textContent=_rvRateText(s,or);
}
function _rvLbl(t,hint){return'<div class="nu-rv-lbl"><span>'+t+'</span>'+(hint?'<small>'+hint+'</small>':'')+'</div>';}
function _rvChips(words,on,fn){
  return'<div class="nu-rv-chips">'+words.map(function(w){
    return'<button type="button" aria-pressed="'+on.includes(w)+'" data-f="t'+w+'" onclick="'+fn+'(\''+w+'\')">'+w+'</button>';
  }).join('');
}

function _rvCardHTML(it,i){
  const s=_rvState(it),e=_rvEntry(it.profileId)||{},open=_rv.open===i;
  const finish=_rvFinish(it);
  const many=_rv.items.some(function(x){return x.date!==it.date;});
  const line=[(it.time?clock24(it.time,it.course)+' ':'')+it.course,many||_rv.items.length===1?_rvDay(it.date):'',
    it.beaten&&it.result!=='win'&&parseInt(it.position)!==1?'beaten '+formatBeatenDistance(normBeatenDistance(it.beaten)):''].filter(Boolean).join(', ');
  const head='<span class="nu-rv-top"><span>'+esc(it.horse)+'</span>'+(finish?'<span>'+esc(finish)+'</span>':'')+'</span>';
  const band='<div class="nu-rv-card'+(it.done?' done':'')+(open?' on':'')+'" data-i="'+i+'">';
  if(!open){
    return band+'<button type="button" class="nu-rv-open" data-f="open" onclick="_rvShow('+i+')">'+head
      +'<span class="nu-rv-line">'+esc(it.done||line)+'</span>'+(it.done?'':'<span class="nu-rv-line"><u>Review</u></span>')+'</button></div>';
  }
  const or=orNumber(e.currentRating);
  const say=_rvRunSay(Object.assign({},it,{beatenDistance:''}),null),first=_rvBefore(it);
  let h=band+'<div class="nu-rv-hd"><h1 class="nu-rv-top"><span>'+esc(it.horse)+'</span>'+(finish?'<span'+(finish.length>4?' class="words"':'')+'>'+esc(finish)+'</span>':'')+'</h1><div class="nu-rv-line">'+esc(line)+'</div>'
    +(say.race?'<div class="nu-rv-line">'+esc(say.race)+'</div>':'')+(say.ride?'<div class="nu-rv-line">'+esc(say.ride)+'</div>':'')
    +(e.reasonNote?'<div class="nu-rv-said">You said: '+esc(_rvLower(e.reasonNote))+'</div>':'')+'</div>'
    +(!finish?'<button type="button" class="nu-rv-link" onclick="_rvDetails()">Add where it finished</button>':'')
    +(first?'':_rvLbl('How did it run?')+_rvBtns('verdict',RV_VERDICTS,s.verdict));
  if(first||s.verdict){
    const words=(first?RV_WHY[0][1].concat('Unlucky','Won easily'):RV_SEEN[s.verdict]).filter(function(w){return w!=='Won easily'||it.result==='win'||parseInt(it.position)===1;});
    const see=_rvLbl(first?'What caught your eye?':'What did you see?',first?'Pick any':'If you want to')
      +_rvChips(words.concat(s.tags.filter(function(w){return!words.includes(w);})),s.tags,'_rvTag')+'</div>'
      +'<textarea class="nu-rv-words" rows="1" maxlength="300" aria-label="A short note" placeholder="A short note" data-f="words" oninput="_rvWords(this.value)">'+esc(s.words)+'</textarea>';
    const rate=_rvLbl('Your rating',or?'Official '+or:'')+_rvRateHTML(s,or,'_rvRate');
    h+=first?see+rate:(_rvLatest(it)?_rvLbl('What next?')+_rvBtns('next',RV_NEXT,s.next||(e.betReadiness==='ready'?'back':'watch')):'')+rate+see;
  }
  h+='<div class="nu-rv-links">'
    +(finish?'<button type="button" class="nu-rv-link" onclick="_rvDetails()">Change race details</button>':'')
    +(!it.reviewId&&finish?'<button type="button" class="nu-rv-link" onclick="_rvUnseen()">I didn’t see it</button>':'')
    +(it.reviewId?'<button type="button" class="nu-rv-link" onclick="_rvDelete()">Delete this run</button>':'')
  +'</div>';
  return h+'</div>';
}

function _rvSaveText(it,s){
  if(!it)return'Done';
  if(!_rvReady(s,it))return _rvBefore(it)?'Add what you saw':'Pick how it ran';
  return _rvNextIdx()>-1?'Save and next':_rvBefore(it)?'Save':'Save review';
}
// The next one waiting: after this one first, then any passed over earlier.
// Stops at the dozen on show, so a long backlog has an end.
function _rvNextIdx(){
  const l=_rv.items.slice(0,_rv.n),left=function(x,i){return!x.done&&i!==_rv.open;};
  const after=l.findIndex(function(x,i){return i>_rv.open&&left(x,i);});
  return after>-1?after:l.findIndex(left);
}
function _rvRender(focus){
  const modal=document.getElementById('rv-modal');if(!modal)return;
  const n=_rv.items.length,done=_rv.items.filter(function(it){return it.done;}).length;
  const it=_rv.items[_rv.open],s=it&&_rvState(it);
  const old=modal.querySelector('.nu-lbo-screen'),top=old?old.scrollTop:0;
  const go=function(by,label,d){
    const to=_rv.open+by,off=to<0||to>=n;
    return'<button type="button" aria-label="'+label+'"'+(off?' disabled':'')+' onclick="_rvShow('+to+')"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg></button>';
  };
  modal.innerHTML='<div class="nu-lbo-screen"><div class="nu-lbo-wrap">'
    +'<div class="nu-lbo-topbar"><button class="nu-auth-back" type="button" onclick="rvClose()"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>'+(it?'Not now':'Back')+'</button>'
      +(it&&n>1?'<div class="nu-rv-nav">'+go(-1,'Previous horse','M15 5l-7 7 7 7')+'<span>'+(_rv.open+1)+' of '+n+'</span>'+go(1,'Next horse','M9 5l7 7-7 7')+'</div>':'')+'</div>'
    +(it?_rvCardHTML(it,_rv.open)
      :'<h1 class="nu-lbo-title">'+(done===n?'All done':done+' of '+n+' done')+'</h1>'
        +_rv.items.slice(0,_rv.n).map(_rvCardHTML).join('')
        +(n>_rv.n?'<button type="button" class="nu-btn nu-btn-outline" onclick="_rv.n+=12;_rvRender()">Show older runs</button>':''))
  +'</div>'
  +'<div class="nu-wle-save"><button type="button" id="rv-save" class="nu-btn nu-btn-solid-accent" aria-disabled="'+!!(it&&!_rvReady(s,it))+'" onclick="'+(it?'_rvSave()':'rvClose()')+'">'+esc(_rvSaveText(it,s))+'</button></div></div>';
  modal.querySelector('.nu-lbo-screen').scrollTop=top;
  if(focus){
    const el=modal.querySelector('.nu-rv-card[data-i="'+_rv.open+'"] [data-f="'+focus+'"]');
    if(el)el.focus({preventScroll:true});
  }
}
function _rvCur(){const it=_rv.items[_rv.open];return{it:it,s:_rvState(it)};}
function _rvPick(group,v){
  const s=_rvCur().s;
  s[group]=s[group]===v&&group==='next'?'':v;
  _rvRender(group+v);
}
function _rvTag(w){
  const s=_rvCur().s,i=s.tags.indexOf(w);
  if(i>-1)s.tags.splice(i,1);else s.tags.push(w);
  _rvRender('t'+w);
}
function _rvDelete(){
  const it=_rvCur().it;
  if(!wlDeleteReview(it.reviewId,it.profileId,true))return;
  delete _rvDrafts[it.key];
  _rv.items.splice(_rv.items.indexOf(it),1);
  if(_rv.items.length)_rvNextUp();else rvClose();
}
function _rvOwn(){
  const s=_rvCur().s;
  s.own=!s.own||!!s.words.trim();
  _rvRender(s.own?'words':'own');
}
// Typing only updates the button, so the keyboard stays up
function _rvWords(v){
  const c=_rvCur(),b=document.getElementById('rv-save');
  c.s.words=v;
  b.textContent=_rvSaveText(c.it,c.s);b.setAttribute('aria-disabled',String(!_rvReady(c.s,c.it)));
}
function _rvRate(el,n,typed){
  const c=_rvCur();
  _rvStep(el,c.s,orNumber((_rvEntry(c.it.profileId)||{}).currentRating),n,typed);
  _rvWords(c.s.words); // a rating is enough on a run from before you tracked it
}
function _rvShow(i){
  if(i>=_rv.n)_rv.n=i+1;
  _rv.open=i;_rvRender();
  document.querySelector('#rv-modal .nu-lbo-screen').scrollTop=0;
}

// The race facts have their own form: position, course, trip and so on. It
// comes back here, saved or not.
let _rvBack=null; // {items, i}
function _rvDetails(){
  const it=_rvCur().it;
  _rvBack={items:_rv.items,i:_rv.open};
  rvClose(true);_rv=null;
  if(it.reviewId){openWLEditReview(it.reviewId,true);return;}
  if(it.pendingId){wlCompletePendingReview(it.pendingId,true);return;}
  openWLPostRaceReview(it.profileId,it.horse,it.course,it.time,it.raceName,it.distance,it.going,it.raceClass,it.result,it.position,it.beaten,it.odds,true);
  document.getElementById('rvw-date').value=it.date;
}
function _rvReturn(items,i){
  if(!items.length){rvClose();if(_rvUi())_nuRenderWatchlist();return;}
  rvOpen(items);
  let at=Math.min(i,items.length-1);
  if(items[at].done)at=items.findIndex(function(x){return!x.done;});
  _rvShow(at);
}
function rvDetailsCancel(){
  const m=document.getElementById('wl-review-modal');if(m)m.remove();
  const b=_rvBack;_rvBack=null;
  if(b)_rvReturn(b.items,b.i);
}
// After the details are saved, straight on to what you saw. Called with
// nothing when the run was deleted.
function rvAfterDetails(r){
  const b=_rvBack||{items:[{}],i:0};_rvBack=null;
  const items=b.items.slice();
  if(!r||r.result==='nr'||r.result==='missed')items.splice(b.i,1);
  else{
    const was=items[b.i];
    if(was.key&&_rvDrafts[was.key]&&was.key!==r.id){_rvDrafts[r.id]=_rvDrafts[was.key];delete _rvDrafts[was.key];}
    items[b.i]=Object.assign(_rvFromReview(r),{time:was.time});
  }
  _rvReturn(items,b.i);
}

// ── The price on a review ──
// The starting price when the result has one. Otherwise the price you typed on
// the card, the price you bet at, or the forecast, in that order.
function _rvOdds(s){
  s=String(s||'').trim();
  return /^ev/i.test(s)?'1/1':s.replace(/[A-Za-z]+$/,'').trim();
}
const _rvDayCards={}; // past days only: today's prices can still change
async function _rvPriceFor(horse,date){return(await _rvRunFacts(horse,date)).odds;}
// What's on record about one run, each '' when nothing has it
async function _rvRunFacts(horse,date){
  const name=function(n){return stripCountrySuffix(n||'').toLowerCase();},hn=name(horse);
  if(!hn||!date)return{};
  let res=null,resRace=null;
  if(date===td())_rcResults().forEach(function(r){(r.runners||[]).forEach(function(x){if(name(x.horse||x.name)===hn){res=x;resRace=r;}});});
  let run=null,runRace=null;
  if(SUPA_USER_ID){
    try{
      const day=_rvDayCards[date]||await _rcFetchDayPreview(date);
      if(day&&date<td())_rvDayCards[date]=day;
      ((day&&day.races)||[]).forEach(function(race){
        (race.runners||[]).forEach(function(x){if(!x.non_runner&&name(x.horse)===hn){run=x;runRace=race;}});
      });
    }catch(e){/* no signal: the box stays blank to type in */}
  }
  const bet=(D.bets||[]).find(function(b){return b.date===date&&name(b.horse)===hn&&(b.oddsDisplay||b.odds);});
  return{odds:_rvOdds((res&&res.sp)||(run&&run.live_price)||(bet&&(bet.oddsDisplay||bet.odds))||(run&&run.forecast)),
    jockey:_rvJockey((res&&res.jockey)||(run&&run.jockey)||(bet&&bet.jockey)),or:orNumber((res&&(res.ofr||res['or']))||(run&&run.official_rating))||'',
    trainer:String((res&&res.trainer)||(run&&run.trainer)||'').trim(),time:resRace?_rcRaceTime(resRace):runRace?clock24(runRace.off_time,runRace.venue):'',
    name:String((resRace||runRace||{}).race_name||'').trim()};
}
function _rvJockey(s){s=String(s||'').trim();return/^(—|-|non.?runner|nr)$/i.test(s)?'':s;}
// A review saved from the quick page never shows its price, jockey or rating, so fill them after
async function _rvKeepOdds(r){
  if(!_rvThin(r)||['nr','missed','watched'].includes(r.result))return false;
  const f=await _rvRunFacts((_rvEntry(r.profileId)||{}).horse,r.date);
  const now=(D.reviews||[]).find(function(x){return x.id===r.id;});
  let any=false;
  if(now)['odds','jockey','or','trainer','time'].forEach(function(k){if(f[k]&&!now[k]){now[k]=f[k];any=true;}});
  if(now&&f.name&&!_rvNamed(now)){now.raceName=f.name;any=true;}
  if(now&&_rvMark(now))any=true;
  if(any)save();
  return any;
}
// The mark it ran off belongs in its ratings log, on the day it ran
function _rvMark(r){
  const e=_rvEntry(r.profileId);
  const or=orNumber(r.or);
  if(!e||!or||!r.date)return false;
  // Flat and jumps ratings are separate scales
  if(e.surface&&r.raceName&&/hurdle|chase|bumper|national hunt|nh flat/i.test(r.raceName)!==(e.surface==='jumps'))return false;
  const was=JSON.stringify(e.orHistory||[]),h=(e.orHistory||[]).filter(function(p){return parseFloat(p.or);});
  if(h.some(function(p){return String(p.date||'').slice(0,10)===r.date;}))return false;
  e.orHistory=_wlTidyHistory(h.concat({or:or,date:r.date,auto:true}),'or');
  if(JSON.stringify(e.orHistory)===was)return false;
  e.currentRating=String(e.orHistory[e.orHistory.length-1].or);
  return true;
}
function _rvThin(r){return!(r.odds&&r.jockey&&r.or&&r.trainer&&r.time&&_rvNamed(r));}
// The race's own name: some old runs hold the trip there instead
function _rvNamed(r){const n=String(r.raceName||'').trim();return!!n&&n!==r.course&&!/^[\d.½\s]+(m|f|y)?[\d.½\s]*(f|y)?$/i.test(n);}
// Runs in the last fortnight are still on record, so what's missing is filled in
// the first time you open the horse
const _rvFilled=new Set();
async function _rvFillRuns(e){
  const from=_rcDayPlus(-14),due=(D.reviews||[]).filter(function(r){return r.profileId===e.id&&r.date>=from&&r.date<=td()&&!_rvFilled.has(r.id)&&_rvThin(r);});
  due.forEach(function(r){_rvFilled.add(r.id);});
  let any=false;
  for(const r of due)any=await _rvKeepOdds(r)||any;
  if(any&&document.querySelector('.nu-ev[data-id="'+e.id+'"]'))_nuRenderWatchlist();
}
// ── A run in words ──
function _rvTrip(s){return _distToFurlongs(formatDist(s))?formatDist(s).replace(/\b0\.5f/,'½f').replace('.5f','½f'):'';}
// Your rating when it ran. Only if you were tracking it by then: one given since
// isn't what you thought at the time
function _rvMineThen(e,r){
  const off=_ckOffTs(r.date,r.time||'23:59',r.course);
  if(!r.date||!e.createdAt||e.createdAt>off)return'';
  const h=(e.mrHistory||[]).filter(function(p){return p&&p.date&&p.date.slice(0,10)<=r.date&&p.reviewId!==r.id&&parseFloat(p.mr);});
  // one the app worked out isn't proof of what you thought
  return h.length&&!h[h.length-1].est?String(parseFloat(h[h.length-1].mr)):'';
}
// Without the time it starts with or what's in brackets at the end
function _rvShortName(s){s=String(s).trim();return s.replace(/^\d{1,2}[:.]\d\d\s+/,'').replace(/\s*\([^()]*\)\s*$/,'')||s;}
// {race, ride, price}: "Novices' Hurdle, Class 4, 3m, Good to Soft" and "Oscar Palmer (3) rode, off 113, at 13/2"
function _rvRunSay(r,e){
  const lvl=_rvwLevelOf(r),name=_rvNamed(r)?_rvShortName(r.raceName):_rvwKindOf(r)||'',p=_rvOdds(r.odds),price=p==='1/1'?'evens':p,mine=e?_rvMineThen(e,r):'',n=parseInt(r.position)||0;
  const cls=lvl&&lvl!=='No class'&&!name.toLowerCase().includes(_rvwLevelName(lvl).toLowerCase())?_rvwLevelName(lvl):'',last=function(s){return personKey(s).split(' ').pop();},same=e&&r.trainer&&last(r.trainer)===last(e.trainer),by=parseFloat(normBeatenDistance(r.beatenDistance))||0;
  const facts=[cls,_rvTrip(r.distance),String(r.going||'').replace(/ To /g,' to ')].filter(Boolean).join(', ');
  const ride=[r.jockey?r.jockey+' rode'+(r.trainer&&!same&&e&&e.trainer?' for '+r.trainer:''):'',r.or?'off '+r.or:'',mine?'you had it '+mine:'',price?'at '+price:'',n>1&&by?'beaten '+_evLen(by):''].filter(Boolean).join(', ');
  return{race:[name,facts].filter(Boolean).join(', '),facts:facts,ride:ride.charAt(0).toUpperCase()+ride.slice(1),price:price};
}
// ── One entry a race ──
// Everything known about a horse's runs, newest first and one for each day it ran.
// Two notes on one run are shown together; a run still to review is there too.
function rvRuns(e){
  const by={},out=[];
  (D.reviews||[]).forEach(function(r){if(r.profileId===e.id)(by[r.date||r.id]=by[r.date||r.id]||[]).push(r);});
  Object.keys(by).forEach(function(k){
    const l=by[k],main=l.length>1&&l[0].date?_wlReviewFor(e.id,k):l[0];
    if(l.length<2){out.push(main);return;}
    const notes=[];
    [main].concat(l.filter(function(r){return r!==main;})).forEach(function(r){const n=String(r.notes||'').trim();if(n&&!notes.some(function(x){return _rvSame(x,n);}))notes.push(n);});
    const c=Object.assign({},main,{notes:notes.join(' '),mrAdjustment:l.reduce(function(a,r){return a+(r.mrAdjustment||0);},0)});
    l.forEach(function(r){Object.keys(r).forEach(function(f){if(c[f]===''||c[f]==null)c[f]=r[f];});});
    out.push(c);
  });
  (D.pendingReviews||[]).forEach(function(p){
    if(p.profileId!==e.id||by[p.date]||p.result==='nr'||!_rvResult(p)||out.some(function(r){return r.date===p.date;}))return;
    out.push(Object.assign({id:'',wait:p.id,profileId:e.id,date:p.date,time:p.time,notes:'',verdict:'',mrAdjustment:0,trainer:''},_rvFromPending(p,e),{beatenDistance:p.beatenDistance||''}));
  });
  return out.sort(function(a,b){return(b.date||'').localeCompare(a.date||'')||(b.createdAt||0)-(a.createdAt||0);});
}
function _rvSame(a,b){const k=function(s){return String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,'');};return!!k(a)&&(k(a)===k(b));}
// Your note on a run, or '' where it only says again why you track it
function _rvNoteOf(e,r){return _rvSame(r.notes,e.reasonNote)?'':String(r.notes||'').trim();}

// The full form: fills the box while it's empty, and again if the date changes
async function _rvwFillOdds(modal,horse){
  const box=modal.querySelector('#rvw-odds'),date=modal.querySelector('#rvw-date');
  if(!box||!date)return;
  if(!modal._rvwOddsOn){
    modal._rvwOddsOn=true;
    box.addEventListener('input',function(){modal._rvwOddsAuto='';modal._rvwOddsTyped=true;});
    date.addEventListener('change',function(){
      if(modal._rvwOddsAuto&&box.value===modal._rvwOddsAuto)box.value='';
      _rvwFillOdds(modal,horse);
    });
  }
  if(box.value.trim()||modal._rvwOddsTyped)return;
  const on=date.value,p=await _rvPriceFor(horse,on);
  if(!p||!modal.isConnected||date.value!==on||box.value.trim()||modal._rvwOddsTyped)return;
  box.value=modal._rvwOddsAuto=p;
  _nuRvwSync();
}

function _rvNewReview(it){
  const r={id:gid(),profileId:it.profileId,date:it.date||td(),raceName:it.raceName||'',course:it.course,distance:_rvTrip(it.distance)?formatDist(it.distance):'',
    going:it.going||'',groundConditions:it.going||'',raceClass:it.raceClass||'',raceKind:it.raceKind||'',result:it.result||'',position:String(it.position||''),
    beatenDistance:normBeatenDistance(it.beaten||''),odds:_rvOdds(it.odds),jockey:_rvJockey(it.jockey),or:orNumber(it.or)||'',trainer:it.trainer||'',time:it.time||'',
    mrAdjustment:0,verdict:'',backNextTime:'',notes:'',source:'manual',createdAt:Date.now()};
  if(!D.reviews)D.reviews=[];
  D.reviews.push(r);_rvMark(r);
  D.pendingReviews=(D.pendingReviews||[]).filter(function(p){return!(p.profileId===it.profileId&&p.date===it.date);});
  it.reviewId=r.id;
  return r;
}
function _rvUnseen(){
  const it=_rvCur().it;
  const r=_rvNewReview(it);
  _wlInferFromReview(it.profileId,r);
  it.done='Result saved. You can add what you saw later.';
  delete _rvDrafts[it.key];
  save();_rvKeepOdds(r);_rvNextUp();
}
function _rvSave(){
  const c=_rvCur(),it=c.it,s=c.s,e=_rvEntry(it.profileId);
  if(!e)return;
  if(!_rvReady(s,it)){
    const card=document.querySelector('.nu-rv-card[data-i="'+_rv.open+'"]');
    const el=card.querySelector(_rvBefore(it)?'.nu-rv-chips button':'.nu-rv-3 button');
    el.scrollIntoView({block:'center'});el.focus({preventScroll:true});
    return;
  }
  const latest=_rvLatest(it);
  const r=(it.reviewId&&(D.reviews||[]).find(function(x){return x.id===it.reviewId;}))||_rvNewReview(it);
  r.notes=rvJoin(s.tags,s.words);
  r.verdict=s.verdict;
  r.needsReview=false;
  if(latest){
    if(s.next==='back')r.backNextTime='yes';
    else if(r.backNextTime==='yes')r.backNextTime='';
    const now=e.betReadiness||'watching';
    if(s.next==='back')e.betReadiness='ready';
    else if(s.next==='drop')e.betReadiness='cold';
    else if(s.next==='watch'&&(now==='ready'||now==='cold'))e.betReadiness='watching';
  }
  const move=s.base?s.mr-s.base:0;
  if(s.mr!==s.base){
    if(!e.mrHistory)e.mrHistory=[];
    const last=e.mrHistory.length?e.mrHistory[e.mrHistory.length-1].date||'':'';
    r.mrAdjustment=(r.mrAdjustment||0)+move;
    e.myRating=String(s.mr);
    // An old run re-rated now is a change you made today
    e.mrHistory.push({mr:e.myRating,date:latest?(r.date>last?r.date:last):td(),source:'review-adj',adj:move,race:r.raceName||'',reviewId:r.id});
  }
  e.needsReview=false;e.updatedAt=Date.now();
  _wlInferFromReview(e.id,r);
  it.done=(s.verdict?RV_VERDICTS.find(function(v){return v[0]===s.verdict;})[1]+'. ':'')+(r.notes?r.notes.replace(/\.$/,'')+'.':'')
    +(s.mr!==s.base?' Rating '+s.mr+(move?', '+(move>0?'up ':'down ')+Math.abs(move):''):'');
  delete _rvDrafts[it.key];
  save();_rvKeepOdds(r);
  _rvNextUp();
}
// Opens the next one waiting; a single review just closes
function _rvNextUp(){
  if(_rv.items.length===1){const h=_rv.items[0].horse;rvClose();_lgToast(h+' saved');return;}
  const i=_rvNextIdx();
  if(i<0){_rv.open=-1;_rvRender();document.querySelector('#rv-modal .nu-lbo-screen').scrollTop=0;return;}
  _rvShow(i);
}

// ── Today: the prompt ──────────────────────────────────────────────────────
// Runs from the last week. Older ones wait in the Tracker.
function rvRecent(){
  const from=new Date(td()+'T12:00:00');from.setDate(from.getDate()-7);
  const since=from.toISOString().slice(0,10);
  return rvDue().filter(function(d){return d.date>=since&&!d.target;});
}
function rvTodayCard(){
  const el=document.getElementById('t-nu-review');if(!el)return;
  const due=_rvUi()?rvRecent():[];
  el.style.display=due.length?'block':'none';
  if(!due.length){el.innerHTML='';return;}
  const known=due.every(function(d){return _rvFinish(d);});
  const say=due.slice(0,3).map(function(d,i){
    const n=parseInt(d.position);
    if(!known)return d.horse;
    return d.horse+(d.result==='win'||n===1?' won':n>0?' was '+ordinal(n):_rvDidNot(d.position)?' '+({Fell:'fell',Refused:'refused'}[_rvDidNot(d.position)]||(/^(Ran|Unseated|Slipped|Did|Refused)/.test(_rvDidNot(d.position))?'':'was ')+_rvLower(_rvDidNot(d.position))):d.position?' ('+d.position+')':' '+_rvFinish(d).toLowerCase());
  });
  const text=(say.length>1?say.slice(0,-1).join(', ')+(due.length>3?', ':' and ')+say[say.length-1]:say[0])+(due.length>3?' and '+(due.length-3)+' more':'')+'.';
  el.innerHTML='<div class="nu-rv-today"><h2>'+(known?due.length+' of yours ran':due.length+' to review')+'</h2><p>'+esc(text)+'</p>'
    +'<button type="button" class="nu-btn" onclick="rvOpenDue()">Review '+(due.length>1?'them':'it')+'</button></div>';
}

// ── The horse's page: what the reviews add up to ───────────────────────────
// The newest eight lines show to start with.
const RV_ROWS=8;
let _rvAllFor='';
function rvShowAll(id){
  _rvAllFor=id;_nuRenderWatchlist();
  const b=document.querySelectorAll('.nu-ev-row')[RV_ROWS],f=b&&b.querySelector('button');
  if(f)f.focus({preventScroll:true});
}
let _rvOpenNote=''; // a long note showing in full
function rvNoteMore(id){_rvOpenNote=_rvOpenNote===id?'':id;_nuRenderWatchlist();}
// Both ratings as they stood at the end of a day, and whether either moved that day
// (runs, if given, moves a mark read off a card up to three days early onto the run)
function _rvDayNo(s){return Date.parse(s+'T12:00:00Z')/864e5;}
function _rvSoon(d,runs){return runs.filter(function(r){return r.date&&_rvDayNo(r.date)>_rvDayNo(d)&&_rvDayNo(r.date)-_rvDayNo(d)<=3;}).sort(function(a,b){return a.date.localeCompare(b.date);})[0];}
function _rvRates(e,runs){
  const list=function(l,k){return(l||[]).filter(function(p){return parseFloat(p[k])&&/^\d{4}-\d\d-\d\d/.test(p.date||'');}).map(function(p){return{d:p.date.slice(0,10),v:parseFloat(p[k]),p:p};}).sort(function(a,b){return a.d.localeCompare(b.d);});};
  const mr=list(e.mrHistory,'mr'),or=list(e.orHistory,'or');
  if(runs){
    const on=new Set(runs.map(function(r){return r.date;})),went=runs.filter(function(r){return r.result!=='nr'&&r.result!=='missed';});
    or.forEach(function(x){if(!x.p.auto||on.has(x.d))return;const r=_rvSoon(x.d,went);if(r)x.d=r.date;});
  }
  const at=function(l,d){const u=l.filter(function(x){return x.d<=d;}),x=u[u.length-1],was=u.filter(function(y){return x&&y.d<x.d;}).pop();
    return x?{v:x.v,est:!!x.p.est,on:x.d===d,p:x.p,was:was?was.v:null,by:x.d===d&&was?x.v-was.v:0}:null;};
  return{days:[...new Set(mr.concat(or).map(function(x){return x.d;}))],at:function(d){return{mr:at(mr,d),or:at(or,d)};}};
}
function _rvRatesHTML(e,d,x){
  const one=function(r,mine){return'<span class="'+(mine?'mine':'')+(r&&!r.on?' same':'')+'"><b>'+(r?r.v:'–')+(mine&&r&&r.est?'<sup>*</sup>':'')+'</b>'+(r&&r.by?'<small>'+(r.by>0?'+':'−')+Math.abs(r.by)+'</small>':'')+'</span>';};
  const say=function(n,r){return n+' '+(r?r.v:'not known');};
  return'<button type="button" class="nu-ev-rates" onclick="hlOpen(\''+e.id+'\',\''+d+'\')" aria-label="'+say('Mine',x.mr)+', '+say('official',x.or)+'. Change the ratings on '+_rvShortDay(d)+'">'+one(x.mr,true)+one(x.or)+'</button>';
}
// A day a rating moved with no run beside it
function _rvRateSay(e,d,x,runs){
  const m=x.mr&&x.mr.on?x.mr:null,o=x.or&&x.or.on?x.or:null;
  if(m&&m.est&&m.was===null)return'<div class="nu-ev-race">Started tracking it</div>';
  const title=o&&m?'Both ratings changed':o?(o.was===null?'First official mark':'New official mark'):m.was===null?'Your first rating':'You changed your rating';
  const next=_rvSoon(d,runs); // only a non-runner by now: a run has the mark on its own line
  const sub=o&&o.p.auto?(next?'It didn’t run on '+_rvShortDay(next.date):'No run logged that day'):m&&!o&&m.p.reviewId?'From a review you did later':'';
  return'<div class="nu-ev-race">'+title+'</div>'+(sub?'<div class="nu-ev-meta">'+sub+'</div>':'')
    +(o&&o.p.auto&&!next?'<div class="nu-wlp-note-actions"><button onclick="rvAddOn(\''+e.id+'\',\''+d+'\')" aria-label="Add a run on '+_rvShortDay(d)+'">Add the run</button></div>':'');
}
function rvAddOn(id,d){
  const e=_rvEntry(id);if(!e)return;
  openWLPostRaceReview(id,e.horse,'','','');
  const el=document.getElementById('rvw-date');if(el)el.value=d;
}
// Its runs and its ratings are one list, newest first: each run has both ratings
// beside it, and a rating that moved on any other day has a line of its own
function rvEvidenceHTML(e){
  const runs=rvRuns(e),n={},rates=_rvRates(e,runs);
  runs.forEach(function(r){new Set(rvSplit(r.notes).tags).forEach(function(w){n[w]=(n[w]||0)+1;});});
  const often=Object.keys(n).filter(function(w){return n[w]>1&&w!=='Ran its race';}).sort(function(a,b){return n[b]-n[a];}).slice(0,3);
  _rvFillRuns(e);
  let h='<section class="nu-wlp-notes nu-ev" data-id="'+e.id+'"><h2 class="nu-list-title" style="font-size:30px;">Runs and ratings</h2>';
  if(often.length)h+='<div class="nu-ev-often"><span>Seen more than once</span>'+often.map(function(w){return'<div>'+w+', '+n[w]+' runs</div>';}).join('')+'</div>';
  h+='<div class="nu-ev-top"><button class="nu-wlp-add-note" onclick="openWLPostRaceReview(\''+e.id+'\',\''+jsq(e.horse)+'\',\'\',\'\',\'\')">Add a run</button><button class="nu-wlp-add-note" onclick="hlOpen(\''+e.id+'\',\'\')">Add a rating</button><span class="mine">Mine</span><span>Official</span></div>';
  // What you typed in "What do you know about it?", which belongs to no one run
  const mine=(e.intelEntries||[]).find(function(x){return x&&x.mine;}),known=_frKnown(e);
  if(known&&!_rvSame(known,e.reasonNote)&&!runs.some(function(r){return _rvSame(known,r.notes);}))h+='<div class="nu-ev-row nu-ev-own"><div class="nu-ev-date">'+(mine&&mine.date?_rvShortDay(mine.date):'')+'</div><div class="nu-ev-main"><div class="nu-ev-race">Your note</div><div class="nu-ev-said">'+esc(known)+'</div>'
    +'<div class="nu-wlp-note-actions"><button onclick="openWLForm(\''+e.id+'\')" aria-label="Edit your note">Edit</button></div></div></div>';
  const ran=new Set(runs.map(function(r){return r.date;})),all=runs.map(function(r){return{d:r.date||'',run:r};})
    .concat(rates.days.filter(function(d){return!ran.has(d);}).map(function(d){return{d:d};})).sort(function(a,b){return b.d.localeCompare(a.d);});
  const over=_rvAllFor===e.id?0:all.length-RV_ROWS,show=over>1?all.slice(0,RV_ROWS):all;
  h+=show.map(function(it){
    const r=it.run,x=rates.at(it.d);
    if(!r){
      return'<div class="nu-ev-row nu-ev-rate"><div class="nu-ev-date">'+_rvShortDay(it.d)+'</div><div class="nu-ev-main">'+_rvRateSay(e,it.d,x,runs)+'</div>'+_rvRatesHTML(e,it.d,x)+'</div>';
    }
    // The mark it ran off, where the run has one: a hurdler's can differ from its flat mark
    if(orNumber(r.or)&&(!x.or||x.or.v!==+orNumber(r.or)))x.or={v:+orNumber(r.or),on:true,by:0,was:null,p:{}};
    const note=_rvNoteOf(e,r),run=_rvRunSay(Object.assign({},r,{or:''}),null);
    const off=r.result==='nr'?'Non-runner':r.result==='missed'?'Missed its target':'';
    const verdict=(RV_VERDICTS.find(function(v){return v[0]===r.verdict;})||[])[1]||'';
    const open=r.wait?'rvOpenWait(\''+r.wait+'\')':off?'openWLEditReview(\''+r.id+'\',true)':'rvOpenReview(\''+r.id+'\')';
    const where=(r.course||r.raceName||'A run')+(r.time&&r.course?' '+clock24(r.time,r.course):'');
    const long=note.length>130,full=_rvOpenNote===(r.id||r.wait),done=note||off||verdict;
    const act=r.wait?(_rvBefore(r)?'Add what you saw':'How did it run?'):done?'Edit':'Add what you saw';
    return'<div class="nu-ev-row">'+_rvPosHTML(r)
      +'<div class="nu-ev-main"><div class="nu-ev-race">'+esc([where,off||(r.result==='watched'?'watched':'')].filter(Boolean).join(', '))+(verdict?'<i class="'+r.verdict+'">'+verdict+'</i>':'')+'</div>'
        +'<div class="nu-ev-meta">'+esc([r.course?run.race:run.facts,run.ride].filter(Boolean).map(function(x){return x.replace(/\.$/,'');}).join('. '))+'</div></div>'
      +(off?'<span class="nu-ev-rates"></span>':_rvRatesHTML(e,it.d,x))
      +'<div class="nu-ev-more2">'+(note?'<div class="nu-ev-said'+(long&&!full?' cut':'')+'">'+esc(note)+'</div>':'')
        +(r.backNextTime==='yes'?'<div class="nu-wlp-note-back">Back next time</div>':'')
        +'<div class="nu-wlp-note-actions"><button onclick="'+open+'"'+(r.wait?'':' aria-label="'+(done?'Edit':'Add what you saw in')+' the run on '+_wlpFmt(r.date)+'"')+'>'+act+'</button>'
          +(long?'<button onclick="rvNoteMore(\''+(r.id||r.wait)+'\')" aria-expanded="'+full+'">'+(full?'Show less':'Read it all')+'</button>':'')+'</div>'
      +'</div></div>';
  }).join('');
  if(over>1)h+='<button class="nu-ev-more" onclick="rvShowAll(\''+e.id+'\')">Show '+over+' more</button>';
  if(!runs.length)h+='<div class="nu-wlp-note-empty">It hasn’t run since you started tracking it. When it does, the result goes in here by itself.</div>';
  if(show.some(function(it){const m=rates.at(it.d).mr;return m&&m.est;}))h+='<p class="nu-hp-gsub nu-ev-foot">* Worked out from the day you added it and your reviews, as the app wasn’t keeping your ratings until 23 December. Tap one to put it right.</p>';
  return h+'</section>';
}
function rvOpenWait(id){
  const p=(D.pendingReviews||[]).find(function(x){return x.id===id;}),e=p&&_rvEntry(p.profileId);
  if(e)rvOpen([_rvFromPending(p,e)]);
}

// ── Reasons, as buttons above a note box (Add and Edit a horse) ─────────────
function rvReasonChipsHTML(id,note){
  const on=rvSplit(note).tags;
  return'<div class="nu-rv-why" data-for="'+id+'">'+RV_WHY.map(function(g){
    return'<div><div class="nu-auth-label" style="margin-bottom:8px;">'+g[0]+'</div><div class="nu-lbo-chiprow">'+g[1].map(function(w){
      return'<button type="button" class="nu-auth-chip'+(on.includes(w)?' on':'')+'" aria-pressed="'+on.includes(w)+'" data-w="'+w+'" onclick="_rvReasonTap(this)">'+w+'</button>';
    }).join('')+'</div></div>';
  }).join('')+'</div>';
}
function _rvReasonTap(b){
  const box=document.getElementById(b.closest('[data-for]').dataset.for),n=rvSplit(box.value),i=n.tags.indexOf(b.dataset.w);
  if(i>-1)n.tags.splice(i,1);else n.tags.push(b.dataset.w);
  box.value=rvJoin(n.tags,n.words);
  b.classList.toggle('on',i<0);b.setAttribute('aria-pressed',String(i<0));
}

// ── Track a horse without leaving the race ─────────────────────────────────
let _rvT=null;
function rvTrack(p,onDone){
  const had=_rcTracked(p.horse);
  if(had){_lgToast(had.horse+' is already in your Tracker');return;}
  rvTrackClose();
  const fs=p.firstSighting||{},quick=parseFloat((D.ratings||{})[p.horse.toLowerCase().trim()]&&D.ratings[p.horse.toLowerCase().trim()].mr)||0;
  _rvT={p:p,tags:[],words:'',reason:'eye-catcher',base:0,mr:quick,ran:!!fs.position,done:onDone};
  _rvT.from=document.activeElement;
  _rvTrackOpen();
}
// Back from "Add more detail", keeping what was picked there too
function _rvTrackReopen(more){if(!_rvT)return;_rvT.more=more;_rvTrackOpen();}
function _rvTrackOpen(){
  const el=document.createElement('div');
  el.id='rv-track';el.className='nu-qr';
  el.addEventListener('click',function(ev){if(ev.target===el)rvTrackClose();});
  el.addEventListener('keydown',function(ev){if(ev.key==='Escape')rvTrackClose();});
  document.body.appendChild(el);
  _rvTrackRender('close');
}
function rvTrackClose(){
  const el=document.getElementById('rv-track');if(!el)return;
  el.remove();
  const f=_rvT&&_rvT.from;
  if(f&&f.isConnected)f.focus({preventScroll:true});
}
function _rvTrackRender(focus){
  const t=_rvT,el=document.getElementById('rv-track'),or=orNumber(t.p.currentRating);
  const words=RV_WHY.slice(t.ran?0:1).reduce(function(a,g){return a.concat(g[1]);},[]);
  const old=el.firstElementChild,top=old?old.scrollTop:0;
  el.innerHTML='<div class="nu-qr-sheet nu-rv-sheet" role="dialog" aria-modal="true" aria-label="Track '+esc(t.p.horse)+'">'
    +'<div class="nu-qr-hdr"><h2>Track '+esc(t.p.horse)+'</h2><button type="button" class="nu-qr-x" data-f="close" aria-label="Close" onclick="rvTrackClose()"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg></button></div>'
    +'<div>'+_rvLbl(t.ran?'What caught your eye?':'Why this one?','Pick any')+_rvChips(words,t.tags,'_rvTrackTag')+'</div>'
      +'<textarea class="nu-rv-words" rows="1" data-f="words" aria-label="Your own words" placeholder="Or in your own words" oninput="_rvT.words=this.value">'+esc(t.words)+'</textarea></div>'
    +'<div>'+_rvLbl('Your rating',or?'Official '+or:'')+_rvRateHTML(t,or,'_rvTrackRate')+'</div>'
    +'<label class="nu-rv-group"><span>Group</span><select data-f="group" onchange="_rvT.reason=this.value">'+_WLC_REASONS.map(function(r){return'<option value="'+r.value+'"'+(r.value===t.reason?' selected':'')+'>'+r.label+'</option>';}).join('')+'</select></label>'
    +'<button type="button" class="nu-btn nu-btn-solid-accent" onclick="_rvTrackSave()">Track this horse</button>'
    +'<button type="button" class="nu-rv-link" onclick="_rvTrackMore()">Add more detail</button>'
  +'</div>';
  el.firstElementChild.scrollTop=top;
  const f=focus&&el.querySelector('[data-f="'+focus+'"]');
  if(f)f.focus({preventScroll:true});
}
function _rvTrackTag(w){
  const i=_rvT.tags.indexOf(w);
  if(i>-1)_rvT.tags.splice(i,1);else _rvT.tags.push(w);
  _rvTrackRender('t'+w);
}
function _rvTrackRate(el,n,typed){_rvStep(el,_rvT,orNumber(_rvT.p.currentRating),n,typed);}
function _rvTrackSave(){
  const t=_rvT,p=t.p;
  wlAddHorse(Object.assign({horse:p.horse,trainer:p.trainer,age:parseInt(p.age)||0,currentRating:orNumber(p.currentRating),myRating:t.mr?String(t.mr):'',
    reason:t.reason,reasonNote:rvJoin(t.tags,t.words),silkUrl:p.silkUrl||''}
    ,t.more?{goingPrefs:t.more.going,distancePref:t.more.dist.join(', '),surface:t.more.surface,runStyle:t.more.style}:{}),p.firstSighting);
  rvTrackClose();
  renderWatchlist();
  _rvTrackDone(p.horse);
}
function _rvTrackDone(horse){
  if(_rvT&&_rvT.done)_rvT.done();
  _rcRedrawRaces();
  _lgToast(horse+' is in your Tracker');
}
function _rvTrackMore(){
  const t=_rvT;
  rvTrackClose();
  openWLForm(null,Object.assign({},t.p,{myRating:t.mr||'',reason:t.reason,reasonNote:rvJoin(t.tags,t.words),quick:true,more:t.more}));
}
