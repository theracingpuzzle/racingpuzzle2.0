// ── Keep the tracker fresh (28 Dec 2026) ───────────────────────────────────
// Your horses in three groups, and five a week to look at again.
//   Active:  running, ran lately, has a target, rated above its mark, or kept
//   Resting: everything else. Comes back by itself when it's declared or runs
//   Let go:  bet readiness Cold, the same as "Drop it" on a review
// e.trackStatus is 'keep' or 'rest' once you've chosen; e.checkedAt is the day.
const FR_LATELY=60;   // days since a run that still count as active
const FR_AGAIN=90;    // days before a kept horse can come round again

function _frDays(d){return d?Math.round((new Date(td()+'T12:00:00')-new Date(d+'T12:00:00'))/86400000):9999;}
function _frDate(d){return new Date(d+'T12:00:00').toLocaleDateString('en-GB',Object.assign({day:'numeric',month:'long'},d.slice(0,4)===td().slice(0,4)?{}:{year:'numeric'}));}
function _frKey(n){return stripCountrySuffix(n||'').toLowerCase();}
// Everything the groups need to know, read once per draw
function _frFacts(){
  const runs={},wait={},out={runs:runs,today:new Set(),tmw:new Set()};
  (D.reviews||[]).forEach(function(r){if(r.date&&r.result!=='nr'&&r.result!=='missed')(runs[r.profileId]=runs[r.profileId]||[]).push(r);});
  Object.keys(runs).forEach(function(k){runs[k].sort(function(a,b){return b.date.localeCompare(a.date);});});
  (D.pendingReviews||[]).forEach(function(p){if(p.date&&p.result!=='nr'&&p.date<=td()&&p.date>(wait[p.profileId]||''))wait[p.profileId]=p.date;});
  out.last=function(e){const r=(runs[e.id]||[])[0],w=wait[e.id]||'';return r&&r.date>w?r.date:w;};
  const add=function(set,races){(races||[]).forEach(function(race){(race.runners||race.horses||[]).forEach(function(h){if(!_rcIsRunnerNR(h))set.add(_frKey(h.horse||h.name));});});};
  const c=window._todayMeetingsCacheDate===td()&&window._todayMeetingsCache||{};
  add(out.today,c.racecards||c.races);
  if(_frDays(_coTmw.day)===-1)add(out.tmw,_coTmw.races);
  return out;
}
function _frRunsTmw(e){return _frDays(_coTmw.day)===-1&&_coTmw.races.some(function(r){return(r.runners||[]).some(function(h){return!_rcIsRunnerNR(h)&&_frKey(h.horse||h.name)===_frKey(e.horse);});});}
function _frRuns(e,f){const k=_frKey(e.horse);return f.today.has(k)?'today':f.tmw.has(k)?'tomorrow':'';}
function _frGap(e){const m=parseFloat(e.myRating)||0,o=orNumber(e.currentRating)||0;return m&&o?m-o:null;}
function _frGroup(e,f){
  if(e.betReadiness==='cold')return'gone';
  if(_frRuns(e,f)||(e.targets||[]).some(function(t){return t.date&&t.date>=td();}))return'active';
  const last=f.last(e);
  if(e.trackStatus==='rest')return last>(e.checkedAt||'')&&_frDays(last)<=FR_LATELY?'active':'rest';
  if(e.trackStatus==='keep')return'active';
  const top=(f.runs[e.id]||[])[0],added=e.createdAt?Math.floor((Date.now()-e.createdAt)/86400000):9999;
  return _frDays(last)<=FR_LATELY||added<=FR_LATELY||(_frGap(e)||0)>0||(top&&top.verdict==='upgrade')?'active':'rest';
}
// Its runs since you started tracking it, not counting the one you saw it in
function _frSince(e,f){
  const from=e.createdAt?new Date(e.createdAt).toISOString().slice(0,10):'';
  return(f.runs[e.id]||[]).filter(function(r){return r.source!=='first-sighting'&&r.date>from;});
}
const _frWon=function(r){return r.result==='win'||parseInt(r.position)===1;};

// Why a horse should be looked at, and how soon. null when it can wait.
function _frWhy(e,f){
  if(!e.horse||e.betReadiness==='cold'||_frRuns(e,f))return null;
  const last=f.last(e),since=_frSince(e,f),gap=_frGap(e),mr=parseFloat(e.myRating)||0,months=_frDays(last);
  const thin=8-_frDetail(e,f).n;
  // Kept without much written down: it comes round again sooner
  if(e.checkedAt&&(_frDays(e.checkedAt)<(thin>3?FR_AGAIN/3:FR_AGAIN)||(e.trackStatus==='rest'&&last<=e.checkedAt)))return null;
  const n=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine'][since.length]||since.length;
  let score,why;
  if(since.length>=3&&!since.some(_frWon)&&!(gap>0)){score=100+since.length;why=n+' runs since you added it, no win yet';}
  else if(!mr){score=85;why='No rating from you yet';}
  else if(gap!==null&&gap<0){score=80-Math.max(gap,-15);why='You rate it '+Math.abs(gap)+' below its official mark';}
  else if(since.length>=3&&!since.some(_frWon)){score=62;why=n+' runs since you added it, no win yet';}
  else if(last&&months>FR_LATELY){score=60;why='Last ran '+_frDate(last);}
  else if(!e.reasonNote){score=40;why='You haven’t said why you’re tracking it';}
  else{score=20;why='Not checked yet';}
  // Two-year-olds have most still to show, so they come later
  if(+e.age===2)score-=30;
  score+=thin*2; // the less you've written, the sooner it's asked
  return{score:score,why:why,last:last};
}
function _frPick(n,not,f){
  return getWL().filter(function(e){return!not.includes(e.id);}).map(function(e){return{id:e.id,w:_frWhy(e,f)};}).filter(function(x){return x.w;})
    .sort(function(a,b){return b.w.score-a.w.score||(a.w.last||'').localeCompare(b.w.last||'')||(a.id<b.id?-1:1);}).slice(0,n).map(function(x){return x.id;});
}

// ── How much you know about it ──
// Eight things worth having on every horse. The page asks for what's missing.
function _frDetail(e,f){
  const runs=f.runs[e.id]||[],noted=runs.filter(function(r){return String(r.notes||'').trim();}).length;
  const list=[
    ['why it’s on your list',!!String(e.reasonNote||'').trim()],
    ['your rating',parseFloat(e.myRating)>0],
    ['what you saw last time',!runs.length||!!String(runs[0].notes||'').trim()],
    ['notes on two runs',noted>=2],
    ['what you know about the yard or its breeding',!!_frKnown(e)||(e.intelEntries||[]).length>0],
    ['ground',(e.goingPrefs||[]).length>0],
    ['trip',!!String(e.distancePref||'').trim()],
    ['how it’s ridden',!!e.runStyle],
  ];
  return{n:list.filter(function(x){return x[1];}).length,of:list.length,missing:list.filter(function(x){return!x[1];}).map(function(x){return x[0];})};
}
// ── What would make this a better profile ──
// Reads its runs, your notes and your settings against each other, and says what
// to add, change or question next. Each one is {p: how much it matters, t: what
// to say, go: [where, value, button]}.
function _frGoing(g){
  g=String(g||'').toLowerCase().replace(/\s*[\/(].*$/,'').trim();
  if(!g)return'';
  if(/yielding/.test(g))return/soft/.test(g)?'Soft':'Good to Soft';
  if(g==='slow')return'Standard to Slow';
  return _WLC_GOING.find(function(x){return x.toLowerCase()===g;})||'';
}
function _frTrips(){return _WLC_DIST_GROUPS.reduce(function(a,g){return a.concat(g.opts);},[]);}
// The furlongs a trip setting covers: "5-6f" is 5 to 6, "3m+" anything from there
function _frSpan(t){
  const x=String(t||'').toLowerCase().replace(/\s+/g,''),m=x.match(/^(\d+)-(\d+)f$/);
  if(m)return[+m[1],+m[2]];
  const f=_distToFurlongs(x.replace('+',''));
  return f?[f,/\+$/.test(x)?99:f]:null;
}
function _frTripFor(f){
  let best='',off=.76;
  _frTrips().forEach(function(t){const s=_frSpan(t);if(!s||s[0]!==s[1]&&s[1]!==99)return;const d=f>=s[0]&&f<=s[1]?0:Math.min(Math.abs(f-s[0]),Math.abs(f-s[1]));if(d<off){off=d;best=t;}});
  return best;
}
function _frAdvice(e,f){
  const out=[],add=function(p,t,go){out.push({p:p,t:t,go:go});};
  const runs=(f.runs[e.id]||[]).map(function(r){return{r:r,pos:_frWon(r)?1:parseInt(r.position)||0,g:_frGoing(r.going||r.groundConditions),f:_distToFurlongs(r.distance)||0,note:String(r.notes||'').trim()};});
  const last=runs[0],where=function(x){return(x.pos===1?'won':'was '+ordinal(x.pos))+(x.r.course?' at '+x.r.course:'')+' on '+_frDate(x.r.date);};
  // Its best run: a win or a place, the best finish, then the latest
  const good=runs.filter(function(x){return x.pos&&x.pos<=3;}).sort(function(a,b){return a.pos-b.pos;}),best=good[0];
  const ground=(e.goingPrefs||[]).map(_frGoing).filter(Boolean),trips=String(e.distancePref||'').split(',').map(function(t){return t.trim();}).filter(Boolean),spans=trips.map(_frSpan).filter(Boolean);
  const mr=parseFloat(e.myRating)||0,or=orNumber(e.currentRating)||0;
  const said=runs.map(function(x){return x.note;}).concat(e.reasonNote||'',_frKnown(e)).join(' ').toLowerCase();

  if(last&&!last.note)add(100,'You’ve written nothing about its last run'+(last.pos?', when it '+where(last):'')+'. Watch it and answer the four questions.',['watch','','Write it']);
  if(!String(e.reasonNote||'').trim())add(90,best?'Say why it’s on your list. Is it still because it '+where(best)+'?':'Say why it’s on your list. One line is enough.',['why','','Add it']);
  if(!mr)add(88,'Give it a rating'+(or?'. Its official mark is '+or:'')+'.',['rate','','Rate it']);

  // Has the handicapper moved since you last rated it?
  const mine=(e.mrHistory||[]).filter(function(x){return x&&x.date;}).slice(-1)[0],ors=(e.orHistory||[]).filter(function(x){return x&&x.date&&orNumber(x.or);});
  if(mr&&mine&&ors.length>1){
    const then=ors.filter(function(x){return x.date<=mine.date;}).pop(),move=then?or-orNumber(then.or):0;
    if(Math.abs(move)>=3)add(82,'Its mark has gone '+(move>0?'up ':'down ')+Math.abs(move)+' to '+or+' since you rated it on '+_frDate(mine.date.slice(0,10))+'. Is '+mr+' still right?',['rate','','Check it']);
  }

  // Ground: what it has run well on, and what it hasn't
  const wants=[...new Set(good.map(function(x){return x.g;}).filter(function(g){return g&&!ground.includes(g);}))];
  if(wants.length){const x=good.find(function(y){return y.g===wants[0];});add(76,'It '+where(x)+' on '+x.g+', but that isn’t in the ground it likes.',['going',x.g,'Add '+x.g]);}
  else if(!ground.length)add(60,'What ground does it want?'+(runs.length?' Nothing in its runs settles it, so go by how it moves.':''),['going','','Pick it']);
  ground.filter(function(g,i){return ground.indexOf(g)===i;}).forEach(function(g){
    const l=runs.filter(function(x){return x.g===g&&x.pos;}),top=l.length?Math.min.apply(null,l.map(function(x){return x.pos;})):0;
    if(l.length>=2&&top>5&&ground.length>1)add(70,'You have it liking '+g+', but '+ordinal(top)+' is its best from '+l.length+' runs on it.',['going',g,'Take '+g+' off']);
  });

  // Trip, the same way, then your own words against it
  const covered=function(x){return spans.some(function(s){return x>=s[0]-.5&&x<=s[1]+.5;});};
  const miss=good.find(function(x){return x.f&&!covered(x.f)&&_frTripFor(x.f);});
  if(miss){const t=_frTripFor(miss.f);add(74,'It '+where(miss)+' over '+_hpTrip(miss.f)+(trips.length?', but that isn’t in its best trips.':'. Is that its trip?'),['dist',t,'Add '+t]);}
  else if(!trips.length)add(58,'What trip does it want?'+(last&&last.f?' It ran over '+_hpTrip(last.f)+' last time.':''),['dist','','Pick it']);
  const far=/\b(needs?|wants?|over|try|step(ped)? up)\b[^.\n]{0,18}\b(further|longer|up in trip)\b|needs further/.test(said),near=/\b(needs?|wants?)\b[^.\n]{0,12}\bshorter\b|\bdrop(ped)? (back|down) in trip/.test(said);
  const ran=runs.map(function(x){return x.f;}).filter(Boolean),most=ran.length?Math.max.apply(null,ran):0,least=ran.length?Math.min.apply(null,ran):0;
  if(far!==near&&spans.length&&ran.length){
    if(far&&Math.max.apply(null,spans.map(function(s){return s[1];}))<=most)add(78,'You said it needs further, but '+_hpTrip(most)+' is the furthest it’s run and you’ve set nothing longer.',['dist','','Change it']);
    if(near&&Math.min.apply(null,spans.map(function(s){return s[0];}))>=least)add(78,'You said it needs shorter, but '+_hpTrip(least)+' is the shortest it’s run and you’ve set nothing shorter.',['dist','','Change it']);
  }
  const soft=/softer ground|wants? (it )?(soft|cut|give)|needs? (soft|cut|give)/.test(said),wet=ground.some(function(g){return/soft|heavy/i.test(g);});
  if(soft&&ground.length&&!wet)add(77,'You said it wants softer ground, but none is set.',['going','','Change it']);

  // How it's ridden, with a clue from your notes where there is one
  if(!e.runStyle){
    const hint=/\b(led|made all|made (most|the running)|front.?run)/.test(said)?'Front Runner':/\b(held up|hold.?up|dropped in|came from (behind|off the pace)|from the rear)\b/.test(said)?'Hold Up':/\bprominent|tracked the (pace|leader)/.test(said)?'Prominent':'';
    add(hint?72:56,hint?'Your notes read like it’s '+({'Front Runner':'a front runner','Hold Up':'held up',Prominent:'ridden prominently'})[hint]+', but that isn’t set.':'How is it ridden? Watch where it sits after the first two furlongs.',['style',hint,hint?'Set '+hint:'Pick it']);
  }
  // The class of its best run
  if(!e.classPref&&best){
    const l=_rvwLevelOf(best.r),c=/^(Group|Grade|Listed)/.test(l)?'Group':/^[1-7]$/.test(l)?'Class '+l:'',nm=c==='Group'?'Group, Grade or Listed company':c;
    if(c)add(48,'Its best run came in '+nm+': it '+where(best)+'. Is that its level?',['cls',c,c==='Group'?'Set that level':'Set '+c]);
  }
  if(!_frKnown(e)&&!(e.intelEntries||[]).length)add(52,'What do you know that the form doesn’t show? The yard, its breeding, a plan you’ve heard.',['know','','Add it']);
  if(runs.length>1&&runs.filter(function(x){return x.note;}).length===1&&last.note)add(50,'You have notes on one run. Watch another to see if it did the same thing'+(best&&!best.note?': it '+where(best)+'.':'.'),['runs','','See its runs']);
  if(mr&&or&&mr<=or&&!/\bback (it )?(when|if|at|off)\b/.test(said))add(46,'You have it '+(mr===or?'level with':or-mr+' below')+' its mark. What would have to change for you to back it?',['know','','Write it']);
  if(!(e.targets||[]).some(function(t){return!t.date||t.date>=td();})&&mr>or)add(54,'You rate it above its mark. Which race would you like to see it in?',['target','','Add a race']);
  return out.sort(function(a,b){return b.p-a.p;});
}
let _frMore=false; // every suggestion on show, not just the first three
// plain: no buttons, for the horse's page where the whole box goes to Edit
function _frDetailHTML(e,f,plain){
  const d=_frDetail(e,f),l=_frAdvice(e,f),show=plain?l.slice(0,2):_frMore?l:l.slice(0,3);let bars='';
  for(let i=0;i<d.of;i++)bars+='<i'+(i<d.n?' class="on"':'')+'></i>';
  return'<b>Detail, '+d.n+' of '+d.of+'</b><div class="nu-fr-bars" aria-hidden="true">'+bars+'</div>'
    +(l.length?'<strong>To make it better</strong>'+show.map(function(x){
      return'<div class="nu-fr-tip"><span>'+esc(x.t)+'</span>'+(plain?'':'<button type="button" onclick="frGo(\''+x.go[0]+'\',\''+jsq(x.go[1])+'\')">'+esc(x.go[2])+'</button>')+'</div>';
    }).join('')+(plain||l.length<=3?'':'<button type="button" class="more" onclick="_frMore=!_frMore;_frTipsAgain()">'+(_frMore?'Show fewer':'Show '+(l.length-3)+' more')+'</button>')
    :'<span>Nothing missing. You know this one well.</span>');
}
function _frTipsAgain(){if(document.getElementById('wle-detail'))_wleDetail();else if(_fr)_frPage(true);}
// Does what a suggestion says: sets it there and then, or takes you to the box
function frGo(kind,val){
  const edit=document.querySelector('.nu-wle-modal:not(.nu-fr-modal) #wle-detail')?document.getElementById('wl-modal'):null;
  const to=function(sel,focus){const t=document.querySelector(sel);if(!t)return;t.scrollIntoView({block:'center'});if(focus!==false&&t.focus)t.focus({preventScroll:true});};
  if(edit){
    const fold=function(id){if(document.getElementById(id).style.display==='none')_nuWlEditToggle(id);};
    const grp={going:'going',dist:'dist',style:'style',cls:'class'}[kind];
    if(grp){
      const chips=[...edit.querySelectorAll('[data-wle-group="'+grp+'"]')],b=val&&chips.find(function(c){return _wleNorm(c.dataset.value)===_wleNorm(val);});
      if(b){b.click();_lgToast((b.classList.contains('on')?'Set ':'Taken off ')+b.textContent);return;}
      fold('wle-cond');to('#wl-modal [data-wle-group="'+grp+'"]',false);return;
    }
    if(kind==='target'){fold('wle-targets');to('#wle-targets',false);return;}
    if(kind==='runs'){_lgToast('Save this first, then see its runs on its page');return;}
    to({watch:'#wle-asks textarea',know:'#wle-know textarea',why:'#wlf-reason-note',rate:'#wlf-myrating'}[kind]);
    return;
  }
  if(!_fr)return;
  if(_FR_WANT[kind]){
    if(val){_frWant(kind,val);_lgToast((_FR_WANT[kind].get(_rvEntry(_fr.id)).some(function(x){return _wleNorm(x)===_wleNorm(val);})?'Set ':'Taken off ')+val);return;}
    _fr.open=kind;_frPage(true);to('#fr-modal .nu-fr-want [aria-expanded="true"]');return;
  }
  if(kind==='watch')to('#fr-asks textarea');
  else if(kind==='know')to('#fr-know textarea');
  else if(kind==='why'||kind==='rate'){_fr.nudge=true;frKeep();}
  else frProfile();
}

// ── This week's five ──
// {wk, ids, done:{id:'keep'|'rest'|'gone'}} in D.settings, so every phone has
// the same five. Weeks start on Monday; any left over lead the next five.
function _frWeek(){const d=new Date(td()+'T12:00:00');d.setDate(d.getDate()-(d.getDay()+6)%7);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function _frFive(f){
  const s=D.settings&&D.settings.trackerFive,here=new Set(getWL().map(function(e){return e.id;}));
  const ids=((s&&s.ids)||[]).filter(function(id){return here.has(id);}),done=(s&&s.done)||{};
  if(s&&s.wk===_frWeek()&&ids.length)return{wk:s.wk,ids:ids,done:done};
  const left=ids.filter(function(id){return!done[id]&&(_rvEntry(id)||{}).betReadiness!=='cold';});
  return{wk:_frWeek(),ids:left.concat(_frPick(5-left.length,left,f||_frFacts())),done:{}};
}
function _frKeepFive(five){D.settings.trackerFive={wk:five.wk,ids:five.ids,done:five.done};}
function _frLeft(five){return five.ids.filter(function(id){return!five.done[id];});}
function _frBars(five){
  const n=five.ids.length-_frLeft(five).length;
  return'<div class="nu-fr-bars" role="img" aria-label="'+n+' of '+five.ids.length+' done">'+five.ids.map(function(x,i){return'<i'+(i<n?' class="on"':'')+'></i>';}).join('')+'</div>';
}
function _frCounts(five){
  const n=function(k){return five.ids.filter(function(id){return five.done[id]===k;}).length;};
  return[[n('keep'),'kept'],[n('rest'),'resting'],[n('gone'),'let go']];
}

function _frCardHTML(f){
  if(getWL().length<10)return'';
  const five=_frFive(f),left=_frLeft(five);
  if(!five.ids.length)return'';
  const n=['','one','two','three','four','five'][five.ids.length]||five.ids.length;
  if(!left.length){
    const more=_frPick(5,five.ids,f).length;
    return'<div class="nu-fr-card"><div class="nu-fr-h"><h2>This week’s '+n+'</h2><span>All done</span></div>'+_frBars(five)
      +'<p>'+_frCounts(five).filter(function(c){return c[0];}).map(function(c){return c[0]+' '+c[1];}).join(', ')+'.'+(more?'':' Every horse is up to date.')+'</p>'
      +(more?'<button type="button" onclick="frNextFive()">Start the next '+(more===1?'one':more<5?more:'five')+'</button>':'')+'</div>';
  }
  const e=_rvEntry(left[0]),w=_frWhy(e,f);
  return'<div class="nu-fr-card"><div class="nu-fr-h"><h2>This week’s '+n+'</h2><span>'+(five.ids.length-left.length)+' done</span></div>'+_frBars(five)
    +'<p>Next is <b>'+esc(e.horse)+'</b>.'+(w?' '+esc(w.why)+'.':'')+'</p>'
    +'<button type="button" onclick="frOpen()">Check '+esc(e.horse)+'</button></div>';
}

let _nuWlTab='active';
function _frTabsHTML(f){
  const n={active:0,rest:0,gone:0};
  getWL().forEach(function(e){n[_frGroup(e,f)]++;});
  return'<div class="nu-fr-tabs" role="group" aria-label="Which horses">'+[['active','Active'],['rest','Resting'],['gone','Let go']].map(function(t){
    return'<button type="button" aria-pressed="'+(_nuWlTab===t[0])+'" onclick="_nuWlTab=\''+t[0]+'\';_nuRenderWatchlist()">'+t[1]+' '+n[t[0]]+'</button>';
  }).join('')+'</div>';
}
const _FR_EMPTY={active:'Nothing active. Resting horses come back here when they’re declared to run.',rest:'No horses resting.',gone:'You haven’t let any go. They’re kept here with their history, so you can bring one back.'};
// On a horse's own page when it isn't active
function _frBannerHTML(e){
  const f=_frFacts(),g=_frGroup(e,f);
  if(g==='active')return'';
  return'<div class="nu-fr-ban"><span>'+(g==='gone'?'You let this one go. No alerts.':'Resting. It’ll come back when it’s declared to run.')+'</span><button type="button" onclick="frBack(\''+e.id+'\')">'+(g==='gone'?'Bring it back':'Make active')+'</button></div>';
}
function frBack(id){
  const e=_rvEntry(id);if(!e)return;
  if(e.betReadiness==='cold')e.betReadiness='watching';
  e.trackStatus='keep';e.checkedAt=td();e.updatedAt=Date.now();
  save();_nuRenderWatchlist();_lgToast(e.horse+' is active again');
}

// Tomorrow's declarations wake resting horses up; asked for once per visit
let _frAsked=0;
function _frWake(){
  if(Date.now()-_frAsked<1800000)return;
  _frAsked=Date.now();
  const was=_coTmw.at;
  coachCards().then(function(){
    const inp=document.getElementById('nu-wl-search');
    if(_coTmw.at!==was&&_nuWlScreen==='list'&&CARDS[cur].id==='watch'&&document.activeElement!==inp)_nuRenderWatchlist();
  }).catch(function(){});
}

// ── The same prompts on a horse's Edit page ──
// Nothing is kept there until Save changes, so the answers wait in the boxes.
function _wleRun(e){return(_frFacts().runs[e.id]||[])[0];}
function _wleStudyHTML(e){
  const run=_wleRun(e),ans=run?_frAnswers(run.notes):null;
  return'<div class="nu-wle-study">'+(run
      ?'<h2>Its last run</h2><p>'+esc(_frRunText(run))+'</p>'
        +(ans.rest.join('').trim()?'<div class="nu-fr-said"><small>You said</small>'+esc(ans.rest.join('\n').trim())+'</div>':'')
        +'<a class="nu-fr-play" href="'+esc(_frReplay(e,run))+'" target="_blank" rel="noopener"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M7 4l13 8-13 8z"/></svg>Find the replay</a>'
        +'<div id="wle-asks">'+_FR_ASK.map(function(q,i){return _frBox(q[1],q[2],ans.a[i],'_wleDetail()');}).join('')+'</div>'
      :'')
    +'<div id="wle-know">'+_frBox('What do you know about it?','The yard, its breeding, a plan you’ve heard…',_frKnown({intelEntries:_wlDossier.intel}),'_wleDetail()')+'</div></div>';
}
function _wleAnswers(){return[...document.querySelectorAll('#wle-asks textarea')].map(function(t){return t.value;});}
// The horse as the form has it now
function _wleDetail(){
  const box=document.getElementById('wle-detail'),m=document.getElementById('wl-modal');
  if(!box||!m)return;
  const e=_rvEntry(m.dataset.profileId)||{},f=_frFacts(),runs=(f.runs[e.id]||[]).slice(),a=_wleAnswers(),val=function(id){return(document.getElementById(id)||{value:''}).value;};
  if(runs[0]&&a.length)runs[0]=Object.assign({},runs[0],{notes:_frNote(_frAnswers(runs[0].notes).rest,a)});
  const style=m.querySelector('[data-rs].on'),all={};all[e.id]=runs;
  box.innerHTML=_frDetailHTML(Object.assign({},e,{reasonNote:val('wlf-reason-note'),myRating:val('wlf-myrating'),goingPrefs:_wlDossier.goingPrefs,distancePref:(_wlDossier.distPrefs||[]).join(', '),
    runStyle:style?style.dataset.rs:'',classPref:val('wlf-classpref'),currentRating:val('wlf-rating'),targets:_wlDossier.targets,trainerIntel:'',intelEntries:_frWithKnown(_wlDossier.intel,m.querySelector('#wle-know textarea').value)}),{runs:all});
}
function _wleBind(m){
  _frMore=false;
  _wleDetail();
  m.addEventListener('input',_wleDetail);
  m.addEventListener('click',function(){setTimeout(_wleDetail,0);});
  m.querySelectorAll('.nu-fr-q textarea').forEach(function(t){t.style.height='auto';t.style.height=t.scrollHeight+4+'px';});
}
// Called just before the horse itself is saved
function _wleKeep(id){
  const know=document.querySelector('#wle-know textarea'),run=_wleRun({id:id}),a=_wleAnswers();
  if(know)_wlDossier.intel=_frWithKnown(_wlDossier.intel,know.value);
  if(run&&a.length){
    const was=_frAnswers(run.notes);
    if(was.a.join('|')!==a.join('|'))run.notes=_frNote(was.rest,a);
  }
}
// On the horse's own page: what's still missing, one tap from adding it
function _frDetailBtn(e){
  if(e.betReadiness==='cold')return'';
  const f=_frFacts(),n=_frAdvice(e,f).length;
  return'<button type="button" class="nu-fr-detail" onclick="openWLForm(\''+e.id+'\')">'+_frDetailHTML(e,f,true)+(n?'<u>'+(n>2?'See all '+n+' on Edit':'Add it on Edit')+'</u>':'')+'</button>';
}

// ── The page: one horse, four things to study, one decision ─────────────
let _fr=null; // {id, seen:{}, all}
const _frDrafts={};
function frOpen(id){
  const f=_frFacts(),five=_frFive(f),left=_frLeft(five);
  id=id||left[0];
  if(!id)return;
  _frKeepFive(five);save();
  _frMore=false;
  _fr={id:id,seen:(_frDrafts[id]=_frDrafts[id]||{}),all:false,open:'',run:'',nudge:false};
  _frPage();
}
function frNextFive(){
  const f=_frFacts(),five=_frFive(f),ids=_frPick(5,five.ids,f);
  if(!ids.length)return;
  _frKeepFive({wk:_frWeek(),ids:ids,done:{}});save();
  frOpen(ids[0]);
}
function frClose(){
  const m=document.getElementById('fr-modal');if(m)m.remove();
  _frSheetClose();_fr=null;_nuRenderWatchlist();
}
function _frShell(right,body,foot){
  let m=document.getElementById('fr-modal');
  if(!m){
    m=document.createElement('div');m.id='fr-modal';m.className='wlf-modal nu-wlc-modal nu-wle-modal nu-rv-modal nu-fr-modal';
    m.setAttribute('role','dialog');m.setAttribute('aria-label','Check a horse');document.body.appendChild(m);
  }
  m.innerHTML='<div class="nu-lbo-screen"><div class="nu-lbo-wrap"><div class="nu-lbo-topbar"><button class="nu-auth-back" type="button" onclick="frClose()">'+_NU_BF_BACK+'Tracker</button><span class="nu-fr-n">'+right+'</span></div>'+body+'</div><div class="nu-wle-save">'+foot+'</div></div>';
}
function _frStep(k,n,title,body){
  const on=!!_fr.seen[k];
  return'<section class="nu-fr-step"><button type="button" class="nu-fr-tick'+(on?' on':'')+'" aria-pressed="'+on+'" aria-label="'+title+', '+(on?'done':'not done')+'" onclick="_frSeen(\''+k+'\')">'
    +(on?'<svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>':n)+'</button><div><h2>'+title+'</h2>'+body+'</div></section>';
}
function _frSeen(k,on){_fr.seen[k]=on||!_fr.seen[k];_frPage(true);}
function _frRunText(r){
  const fin=_rvFinish(_rvFromReview(r));
  return[(fin||'Ran')+(r.course?' at '+r.course:''),_frDate(r.date),r.distance?formatDist(r.distance)||r.distance:'',r.going||r.groundConditions||''].filter(Boolean).join(', ');
}
// The app has no replays, so this looks for that exact race
function _frReplay(e,r){
  return'https://www.google.com/search?q='+encodeURIComponent([r.course,r.raceName&&r.raceName!==r.distance?r.raceName:'',_frDate(r.date)+(r.date.slice(0,4)===td().slice(0,4)?' '+r.date.slice(0,4):''),stripCountrySuffix(e.horse),'race replay'].filter(Boolean).join(' '));
}
// Everything you've written about it, newest first, said once
function _frSaid(e,f){
  const out=[],had=new Set(),add=function(when,text,date){
    const t=String(text||'').trim(),k=t.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    if(!k||had.has(k))return;
    had.add(k);out.push({when:when,text:t,date:date||''});
  };
  // The last run's answers are already in their boxes above
  (f.runs[e.id]||[]).forEach(function(r,i){add(_frDate(r.date)+(r.course?', '+r.course:''),i?r.notes:_frAnswers(r.notes).rest.join('\n'),r.date);});
  (e.observations||[]).forEach(function(o){add(o.date?_frDate(o.date)+(o.track?', '+o.track:''):'Your note',o.notes,o.date);});
  out.sort(function(a,b){return b.date.localeCompare(a.date);});
  const said=out.splice(0);had.clear();
  add('Why you’re tracking it',e.reasonNote);
  said.forEach(function(s){add(s.when,s.text,s.date);});
  (e.intelEntries||[]).forEach(function(x){if(x&&x.mine)return; // that's the box below
    add('Stable news'+(x&&x.date&&/^\d{4}-/.test(x.date)?', '+_frDate(x.date.slice(0,10)):''),x&&(x.text||x.note||x.notes)||(typeof x==='string'?x:''));});
  add('What it wants',e.conditionsNotes);
  return out;
}
function _frNums(e,f){
  const since=_frSince(e,f),wins=since.filter(_frWon).length,gap=_frGap(e),out=[];
  out.push(since.length?[wins+' from '+since.length,'since added']:['No runs','since added']);
  const ors=(e.orHistory||[]).map(function(x){return orNumber(x.or);}).filter(Boolean),now=orNumber(e.currentRating)||ors[ors.length-1],move=ors.length&&now?now-ors[0]:0;
  out.push([move?(move>0?'Up ':'Down ')+Math.abs(move):now?'Level':'None','official rating']);
  if(gap!==null)out.push([gap>0?'+'+gap:String(gap).replace('-','−'),'you against it']);
  const placed=(f.runs[e.id]||[]).filter(function(r){return parseInt(r.position)>0&&(r.going||r.groundConditions);}).sort(function(a,b){return parseInt(a.position)-parseInt(b.position);});
  if(placed.length>1)out.push([placed[0].going||placed[0].groundConditions,'best run on, '+ordinal(parseInt(placed[0].position))]);
  return out;
}
// Watching a run: four questions, kept with that run's comment, a line each
const _FR_ASK=[['How it travelled','How did it travel?','Easily, keen, off the bridle early…'],['In running','Any trouble in running?','Boxed in, wide, slow away, a bad jump…'],['At the finish','What did it do at the finish?','Closing, one pace, stopped, eased…'],['Next time','What would suit it better?','Further, softer, a stronger pace, a stiffer track…']];
// Splits a comment into what was there before and the answers under it
function _frAnswers(note){
  const out={rest:[],a:['','','','']};let at=-1;
  String(note||'').split('\n').forEach(function(l){
    const k=_FR_ASK.findIndex(function(q){return l.indexOf(q[0]+': ')===0;});
    if(k>-1){at=k;out.a[k]=l.slice(_FR_ASK[k][0].length+2);}
    else if(at>-1)out.a[at]+='\n'+l;
    else out.rest.push(l);
  });
  return out;
}
function _frNote(rest,a){
  // A full stop keeps the tapped words apart from the answers (rvSplit)
  const had=a.some(function(t){return t.trim();});
  return[rest.join('\n').trim().replace(/([A-Za-z0-9])$/,had?'$1.':'$1')].concat(a.map(function(t,i){return t.trim()?_FR_ASK[i][0]+': '+t.trim():'';})).filter(Boolean).join('\n');
}
// Saved as you type, and the count at the top follows without a redraw
let _frSaveT=null;
function _frTyped(){
  clearTimeout(_frSaveT);_frSaveT=setTimeout(save,800);
  const e=_rvEntry(_fr.id),box=document.getElementById('fr-detail');
  if(e&&box)box.innerHTML=_frDetailHTML(e,_frFacts());
}
function _frAnswer(k,v){
  const r=(D.reviews||[]).find(function(x){return x.id===_fr.run;});if(!r)return;
  const n=_frAnswers(r.notes);n.a[k]=v;r.notes=_frNote(n.rest,n.a);
  _rvEntry(_fr.id).updatedAt=Date.now();
  _frTyped();
}
// "What do you know about it?" is one entry of your own among the trainer intel,
// so the horse's Edit page shows and keeps the same words
function _frKnown(e){
  const l=e.intelEntries||[],m=l.find(function(x){return x&&x.mine;});
  return String(m?m.text:l.length?'':e.trainerIntel||'').trim();
}
function _frWithKnown(list,v){
  const old=(list||[]).find(function(x){return x&&x.mine;}),rest=(list||[]).filter(function(x){return!(x&&x.mine);}),t=String(v||'').trim();
  return t?rest.concat([{id:old?old.id:gid(),date:old&&old.text===t?old.date:td(),source:'My notes',text:t,mine:true}]):rest;
}
function _frKnow(v){
  const e=_rvEntry(_fr.id);
  e.intelEntries=_frWithKnown(e.intelEntries,v);
  e.trainerIntel=e.intelEntries.length?e.intelEntries[e.intelEntries.length-1].text:'';
  e.updatedAt=Date.now();_frTyped();
}
function _frBox(label,hint,val,fn){
  return'<label class="nu-fr-q"><span>'+label+'</span><textarea rows="'+Math.min(6,Math.max(1,Math.ceil(val.length/34)))+'" placeholder="'+hint+'" oninput="'+fn+';this.style.height=\'auto\';this.style.height=this.scrollHeight+4+\'px\'">'+esc(val)+'</textarea></label>';
}
// What it wants: a row each, opening into choices
const _FR_WANT={
  going:{t:'Ground it likes',many:true,opts:function(){return _WLC_GOING;},get:function(e){return e.goingPrefs||[];},set:function(e,l){e.goingPrefs=l;}},
  dist:{t:'Best trip',many:true,opts:function(){return _WLC_DIST_GROUPS.reduce(function(a,g){return a.concat(g.opts);},[]);},get:function(e){return String(e.distancePref||'').split(',').map(function(x){return x.trim();}).filter(Boolean);},set:function(e,l){e.distancePref=l.join(', ');}},
  style:{t:'How it’s ridden',opts:function(){return _WLC_STYLES;},get:function(e){return e.runStyle?[e.runStyle]:[];},set:function(e,l){e.runStyle=l[0]||'';}},
  cls:{t:'Best class',opts:function(){return _WLE_CLASSES.slice(1).map(function(c){return c[0];});},get:function(e){return e.classPref?[e.classPref]:[];},set:function(e,l){e.classPref=l[0]||'';}},
};
function _frWantHTML(e){
  const same=function(a,b){return _wleNorm(a)===_wleNorm(b);};
  return'<div class="nu-fr-want">'+Object.keys(_FR_WANT).map(function(k){
    const w=_FR_WANT[k],on=w.get(e),open=_fr.open===k,opts=w.opts();
    return'<button type="button" aria-expanded="'+open+'" onclick="_fr.open=_fr.open===\''+k+'\'?\'\':\''+k+'\';_frPage(true)"><span>'+w.t+'</span><b class="'+(on.length?'':'add')+'">'+(on.length?esc(on.map(function(v){return k==='cls'?(_WLE_CLASSES.find(function(c){return c[0]===v;})||[0,v])[1]:v;}).join(', ')):'Add')+'</b></button>'
      +(open?'<div class="nu-fr-opts">'+opts.concat(on.filter(function(v){return!opts.some(function(o){return same(o,v);});})).map(function(o){
        return'<button type="button" aria-pressed="'+on.some(function(v){return same(v,o);})+'" onclick="_frWant(\''+k+'\',\''+jsq(o)+'\')">'+esc(k==='cls'?(_WLE_CLASSES.find(function(c){return c[0]===o;})||[0,o])[1]:o)+'</button>';
      }).join('')+'</div>':'');
  }).join('')+'</div>';
}
function _frWant(k,v){
  const e=_rvEntry(_fr.id),w=_FR_WANT[k];let l=w.get(e).slice();
  const at=l.findIndex(function(x){return _wleNorm(x)===_wleNorm(v);});
  if(at>-1)l.splice(at,1);else if(w.many)l.push(v);else l=[v];
  w.set(e,l);e.updatedAt=Date.now();save();
  if(!w.many)_fr.open='';
  _frPage(true);
}
function _frPage(stay){
  const e=_rvEntry(_fr.id);if(!e){frClose();return;}
  const f=_frFacts(),five=_frFive(f),run=(f.runs[e.id]||[])[0],or=orNumber(e.currentRating),said=_frSaid(e,f),w=_frWhy(e,f);
  const m=document.getElementById('fr-modal'),sc=m&&m.querySelector('.nu-lbo-screen'),top=stay&&sc?sc.scrollTop:0;
  const added=e.createdAt?'Added '+_frDate(new Date(e.createdAt).toISOString().slice(0,10)):'';
  const show=_fr.all?said:said.slice(0,3),ans=run?_frAnswers(run.notes).a:[];
  _fr.run=run?run.id:'';
  _frShell((five.ids.indexOf(e.id)+1)+' of '+five.ids.length,
    '<div class="nu-rv-hd nu-fr-hd"><div><h1>'+esc(e.horse)+'</h1><p>'+[esc(e.trainer||''),+e.age?e.age+'yo':'',added].filter(Boolean).join(', ')+'</p></div><div><b>'+(parseFloat(e.myRating)||'—')+'</b><p>'+(or?'Official '+or:'Your rating')+'</p></div></div>'
    +'<div id="fr-detail" class="nu-fr-detail">'+_frDetailHTML(e,f)+'</div>'
    +(w?'<p class="nu-fr-why">'+esc(w.why)+'.</p>':'')
    +_frStep('watch',1,'Watch its last run',run
      ?'<p>'+esc(_frRunText(run))+'</p><a class="nu-fr-play" href="'+esc(_frReplay(e,run))+'" target="_blank" rel="noopener" onclick="setTimeout(function(){_frSeen(\'watch\',true)},300)"><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"><path d="M7 4l13 8-13 8z"/></svg>Find the replay</a>'
        +'<div id="fr-asks">'+_FR_ASK.map(function(q,i){return _frBox(q[1],q[2],ans[i],'_frAnswer('+i+',this.value)');}).join('')+'</div>'
      :'<p>No run saved for this one yet.</p>')
    +_frStep('read',2,'Read what you said',(said.length
      ?show.map(function(s){return'<div class="nu-fr-said"><small>'+esc(s.when)+'</small>'+esc(s.text)+'</div>';}).join('')
        +(said.length>show.length?'<button type="button" class="nu-rv-link" onclick="_fr.all=true;_frPage(true)">Show '+(said.length-show.length)+' more</button>':'')
      :'<p>You haven’t written anything about it yet.</p>')
      +'<div id="fr-know">'+_frBox('What do you know about it?','The yard, its breeding, a plan you’ve heard…',_frKnown(e),'_frKnow(this.value)')+'</div>')
    +_frStep('want',3,'What does it want?','<p>Still right after watching it?</p>'+_frWantHTML(e))
    +_frStep('nums',4,'Look at the numbers','<div class="nu-fr-nums">'+_frNums(e,f).map(function(x){return'<div><b>'+esc(x[0])+'</b><span>'+esc(x[1])+'</span></div>';}).join('')+'</div>')
    +'<div class="nu-rv-links"><button type="button" class="nu-rv-link" onclick="frProfile()">Open its full page</button>'+(_frLeft(five).filter(function(x){return x!==e.id;}).length?'<button type="button" class="nu-rv-link" onclick="frSkip()">Come back to it</button>':'')+'</div>',
    '<div class="nu-fr-ask" role="status">'+(_fr.nudge?'Write what you saw first, or tap Keep again.':'Do you still believe in it?')+'</div><div class="nu-fr-3"><button type="button" class="yes" onclick="frKeep()">Keep</button><button type="button" onclick="frDecide(\'rest\')">Rest</button><button type="button" onclick="frDecide(\'gone\')">Let go</button></div>');
  document.querySelectorAll('#fr-modal textarea').forEach(function(t){t.style.height='auto';t.style.height=t.scrollHeight+4+'px';});
  document.querySelector('#fr-modal .nu-lbo-screen').scrollTop=top;
}
function frProfile(){const id=_fr.id;frClose();_nuWlOpenProfile(id);}
function frSkip(){
  const five=_frFive(),l=_frLeft(five),at=five.ids.indexOf(_fr.id);
  frOpen(l.find(function(id){return five.ids.indexOf(id)>at;})||l.find(function(id){return id!==_fr.id;}));
}
function frDecide(k){
  const e=_rvEntry(_fr.id);if(!e)return;
  if(k==='gone')e.betReadiness='cold';
  else if(e.betReadiness==='cold')e.betReadiness='watching';
  e.trackStatus=k==='gone'?'':k;
  e.checkedAt=td();e.updatedAt=Date.now();
  const five=_frFive();five.done[e.id]=k;_frKeepFive(five);
  save();
  const l=_frLeft(five),at=five.ids.indexOf(e.id);
  if(l.length)frOpen(l.find(function(id){return five.ids.indexOf(id)>at;})||l[0]);
  else _frEnd();
}

// ── Keep asks why ──
const _FR_WHY=['Finished strongly','Travelled well','Hampered','Well handicapped','Needs further','Needs shorter','Softer ground','Better ground'];
let _frK=null;
function frKeep(){
  const e=_rvEntry(_fr.id),n=rvSplit(e.reasonNote),base=parseFloat(e.myRating)||0;
  // Keeping one with nothing on its last run: asked once, not insisted on
  const run=(D.reviews||[]).find(function(x){return x.id===_fr.run;});
  if(run&&!String(run.notes||'').trim()&&!_fr.nudge){
    _fr.nudge=true;_frPage(true);
    const t=document.querySelector('#fr-asks textarea');
    if(t){t.scrollIntoView({block:'center'});t.focus({preventScroll:true});}
    return;
  }
  _frK={tags:n.tags,words:n.words,base:base,mr:base};
  _frSheet();
}
function _frSheet(focus){
  const e=_rvEntry(_fr.id),or=orNumber(e.currentRating);
  let m=document.getElementById('fr-sheet');
  if(!m){
    m=document.createElement('div');m.id='fr-sheet';m.className='nu-qr nu-rv-modal';document.body.appendChild(m);
    m.addEventListener('click',function(x){if(x.target===m)_frSheetClose();});
    m.addEventListener('keydown',function(x){if(x.key==='Escape')_frSheetClose();});
  }
  const words=_FR_WHY.concat(_frK.tags.filter(function(t){return!_FR_WHY.includes(t);}));
  m.innerHTML='<div class="nu-qr-sheet nu-fr-sheet" role="dialog" aria-modal="true" aria-label="Why keep it?"><div class="nu-qr-hdr"><h2>Why keep it?</h2><button type="button" class="nu-qr-x" aria-label="Close" onclick="_frSheetClose()"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'
    +'<div>'+_rvChips(words,_frK.tags,'_frTag')+'</div>'
    +'<textarea class="nu-rv-words" rows="2" aria-label="Your own words" placeholder="Anything else? Write it here" oninput="_frK.words=this.value;_frCan()">'+esc(_frK.words)+'</textarea>'
    +_rvLbl('Your rating',or?'Official '+or:'')+_rvRateHTML(_frK,or,'_frRate')+'</div>'
    +'<button type="button" id="fr-keep" class="nu-btn nu-btn-solid-accent" onclick="_frKeepSave()"></button></div>';
  _frCan();
  const b=focus&&m.querySelector('[data-f="'+focus+'"]');if(b)b.focus({preventScroll:true});
}
function _frSheetClose(){const m=document.getElementById('fr-sheet');if(m)m.remove();}
function _frTag(w){const i=_frK.tags.indexOf(w);if(i>-1)_frK.tags.splice(i,1);else _frK.tags.push(w);_frK.words=document.querySelector('#fr-sheet textarea').value;_frSheet('t'+w);}
function _frRate(el,n,typed){_rvStep(el,_frK,orNumber(_rvEntry(_fr.id).currentRating),n,typed);}
function _frCan(){
  const b=document.getElementById('fr-keep'),ok=_frK.tags.length||_frK.words.trim(),five=_frFive();
  b.setAttribute('aria-disabled',String(!ok));
  b.textContent=!ok?'Pick a reason':_frLeft(five).some(function(id){return id!==_fr.id;})?'Keep and next':'Keep it';
}
function _frKeepSave(){
  const e=_rvEntry(_fr.id),k=_frK;
  if(!k.tags.length&&!k.words.trim())return;
  e.reasonNote=rvJoin(k.tags,k.words);
  if(k.mr&&k.mr!==k.base){
    e.myRating=String(k.mr);
    (e.mrHistory=e.mrHistory||[]).push({mr:e.myRating,date:td(),source:'manual'});
  }
  _frSheetClose();
  frDecide('keep');
}

// ── All done, and the next five ──
function _frEnd(){
  _fr=null;
  const f=_frFacts(),five=_frFive(f),next=_frPick(5,five.ids,f),name={keep:'Kept',rest:'Resting',gone:'Let go'};
  const row=function(id,sub,go){const e=_rvEntry(id);return e?'<button type="button" onclick="'+go+'"><span><b>'+esc(e.horse)+'</b><small>'+esc(sub)+'</small></span><strong>'+(parseFloat(e.myRating)||'—')+'</strong></button>':'';};
  _frShell('','<div class="nu-rv-hd nu-fr-done"><h1>That’s your '+(five.ids.length===5?'five':five.ids.length===1?'last one':'week')+'</h1>'+_frBars(five)
      +'<div>'+_frCounts(five).map(function(c){return'<div><b>'+c[0]+'</b>'+c[1]+'</div>';}).join('')+'</div></div>'
    +(next.length?'<h2 class="nu-fr-t">Your next '+(next.length===5?'five':next.length===1?'one':next.length)+'</h2><p class="nu-fr-p">Ready now, or they’ll wait until Monday.</p><div class="nu-fr-rows">'+next.map(function(id){return row(id,_frWhy(_rvEntry(id),f).why,'frNextFive()');}).join('')+'</div>'
      :'<p class="nu-fr-p">Every horse is up to date. They’ll come round again in about three months.</p>')
    +'<h2 class="nu-fr-t">Changed your mind?</h2><div class="nu-fr-rows">'+five.ids.map(function(id){return row(id,name[five.done[id]]+'. Tap to change',"frOpen('"+id+"')");}).join('')+'</div>',
    next.length?'<div class="nu-fr-3 two"><button type="button" onclick="frClose()">That’ll do</button><button type="button" class="yes" onclick="frNextFive()">Start the next '+(next.length===5?'five':next.length)+'</button></div>'
      :'<button type="button" class="nu-btn nu-btn-solid-accent" onclick="frClose()">Done</button>');
}
