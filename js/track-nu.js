// ─── TRACKING A HORSE, AND WHAT YOU HEAR ABOUT IT LATER (new design) ───────
// One sheet, however you got there: a result, a racecard, Knockout, a rating or
// Add a horse. It finds the horse's last run itself, so every way in makes the
// same card. Nothing in it is chosen for you.

// ── Its last run ──
// {fs, trainer, age, or, silk, kind}: today's results, else the last fortnight's
// record. null where nothing has it.
const TK_BACK=14;
function _tkFrom(race,r,course,day){
  const pos=String(r.position||r.place||''),n=parseInt(pos)||0,at=pos==='-'?'':pos,by=n>1?parseFloat(r.ovr_btn||r.btn)||0:0,name=race.race_name||race.name||'',type=String(race.type||'');
  const going=String(race.going||race.going_description||'').replace(/ To /g,' to ');
  return{trainer:r.trainer||'',age:parseInt(r.age)||'',or:orNumber(r.ofr||r['or']||r.official_rating)||'',silk:realSilk(r.silk_url||r.silk||''),
    kind:/hurdle|chase|nh|national/i.test(type)?'jumps':_nuWlSeenSurface({race:name,course:course,going:going})||(/flat/i.test(type)?'flat':''),
    fs:{date:day,course:course,race:name,dist:formatDist(race.distance_f||race.distance_round||race.distance||race.dist||''),going:going,
      cls:String(race.race_class||race.class||'').trim().replace(/^class\s*/i,''),result:n===1?'win':n>1&&n<4?'place':n>3||isNonFinisher(pos)?'unplaced':'',
      position:at,jockey:_rvJockey(r.jockey),or:orNumber(r.ofr||r['or']||r.official_rating)||'',trainer:r.trainer||'',time:clock24(_rcRaceTime(race)||'',course)||'',odds:_rvOdds(r.sp),beaten:by?String(by):''}};
}
const _tkDays={};
async function tkLatest(horse,day){
  const k=_rcHorseKey(horse),find=function(l){for(const race of l){const r=(race.runners||[]).find(function(x){return _rcHorseKey(x.horse||x.name)===k;});if(r)return[race,r];}return null;};
  const rich=async function(hit,d){
    const x=_tkFrom(hit[0],hit[1],hit[0].course||hit[0].venue||'',d);
    if(!x.fs.result)return null; // no result in yet
    if(!x.fs.odds)x.fs.odds=(await _rvRunFacts(horse,d).catch(function(){return{};})).odds||'';
    return x;
  };
  const now=find(_rcResults());
  if(now){const x=await rich(now,td());if(x)return x;}
  if(!SUPA_USER_ID)return null;
  for(let i=1;i<=TK_BACK;i++){
    const d=_rcDayPlus(-i);if(day&&d>day)continue;
    try{const races=_tkDays[d]=_tkDays[d]||_rcPastRaces(await _rcFetchDayPreview(d),d),hit=find(races);if(hit){const x=await rich(hit,d);if(x)return x;}}catch(e){/* no signal, or no record of that day */}
  }
  return null;
}
// Puts a run on a horse's page, unless that day is there already
function tkLink(e,fs){
  if(!fs||!fs.date||(D.reviews||[]).some(function(r){return r.profileId===e.id&&r.date===fs.date;}))return null;
  const rev={id:gid(),profileId:e.id,date:fs.date,course:fs.course||'',raceName:fs.race||'',distance:fs.dist||'',raceClass:_rvwClassFrom(fs.race,fs.cls,fs.course),raceKind:_rvwKindFrom(fs.race),
    raceGoing:fs.going||'',going:fs.going||'',groundConditions:fs.going||'',result:fs.result||'watched',position:fs.position||'',jockey:fs.jockey||'',or:fs.or||'',trainer:fs.trainer||'',time:fs.time||'',
    odds:fs.odds||'',beatenDistance:fs.beaten?normBeatenDistance(fs.beaten):'',notes:'',source:'first-sighting',createdAt:Date.now()};
  (D.reviews=D.reviews||[]).push(rev);
  return rev;
}
// A horse with no runs on its page gets its last one looked up, once a visit
const _tkLooked=new Set();
function tkFillRun(e){
  if(_tkLooked.has(e.id)||e.betReadiness==='cold'||(D.reviews||[]).some(function(r){return r.profileId===e.id;}))return;
  _tkLooked.add(e.id);
  tkLatest(e.horse).then(function(x){
    const now=_rvEntry(e.id);if(!x||!now||!tkLink(now,x.fs))return;
    _tkFacts(now,x);save();
    if(_nuWlScreen==='profile'&&_nuWlProfileId===e.id)_nuRenderWatchlist();
  });
}
// The facts its last run gives, where they're missing. Never what it wants: one run can't say that
function _tkFacts(e,x){
  if(!e.surface&&x.kind)e.surface=x.kind;
  if(!e.trainer)e.trainer=x.trainer||'';
  if(!e.age&&x.age)e.age=x.age;
  if(!e.silkUrl)e.silkUrl=x.silk||'';
  if(!orNumber(e.currentRating)&&x.or){e.currentRating=x.or;e.orHistory=_wlTidyHistory((e.orHistory||[]).concat({or:x.or,date:x.fs.date}),'or');}
}

// ── The button, wherever a horse is listed ──
// Track, Tracked or Track again. It looks the horse up when it's tapped and is put
// right after every save (tkSync), so an old page can't offer to add it twice.
function _tkBtnSay(horse){const e=_rcTracked(horse);return!e?['Track','Track '+horse,'']:tkGone(e)?['Track again',horse+' is one you let go. Track it again','']:['Tracked','Open '+horse+'’s page','on'];}
function tkBtn(horse,cls,from){
  const s=_tkBtnSay(horse);
  return'<button type="button" class="'+cls+' '+s[2]+'" data-tk="'+esc(horse)+'" data-from="'+esc(JSON.stringify(from||{}))+'" aria-label="'+esc(s[1])+'" onclick="event.stopPropagation();tkTap(this)">'+s[0]+'</button>';
}
function tkTap(b){
  const horse=b.dataset.tk,e=_rcTracked(horse);
  if(!e){let p={};try{p=JSON.parse(b.dataset.from);}catch(x){/* the name's enough */}tkOpen(Object.assign({horse:horse},p));return;}
  if(tkGone(e)){tkAgain(e);return;}
  window._wlProfileSource='racecards';openWLProfile(e.id);
}
function tkAgain(e){
  tkSetStatus(e,'active');save();_nuRenderWatchlist();_lgToast('You’re tracking '+e.horse+' again');
  tkLatest(e.horse).then(function(x){const now=_rvEntry(e.id);if(x&&now&&tkLink(now,x.fs)){save();_nuRenderWatchlist();}});
}
function tkSync(){
  document.querySelectorAll('[data-tk]').forEach(function(b){
    const s=_tkBtnSay(b.dataset.tk);
    if(b.textContent===s[0])return;
    b.textContent=s[0];b.setAttribute('aria-label',s[1]);b.classList.toggle('on',!!s[2]);
  });
}

// ── Tracking it: the card, filling itself in ──
let _tk=null; // {p, x: its last run, look, tags, saw, mr, back, plan, id, from}
function tkOpen(p){
  const had=_rcTracked(p.horse);
  if(had){if(tkGone(had))tkAgain(had);else _lgToast(had.horse+' is already in your Tracker');return;}
  tkClose();
  const own=parseFloat(p.myRating)||parseFloat(_rcMyRating(p.horse).mr)||0,n=rvSplit(p.reasonNote);
  const t=_tk={p:p,x:null,look:true,tags:_whyMap(n.tags),saw:n.words,mr:own||'',back:null,plan:_tkPlanNew(),from:document.activeElement,id:gid()};
  const el=document.createElement('div');
  el.id='tk-sheet';el.className='wlf-modal nu-wlc-modal nu-wle-modal';
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Track '+p.horse);
  el.addEventListener('keydown',function(ev){if(ev.key==='Escape')tkClose();});
  el.innerHTML='<div class="nu-lbo-screen"><div class="nu-lbo-wrap"><div class="nu-lbo-topbar"><button class="nu-auth-back accent" type="button" onclick="tkClose()">'+_NU_BF_BACK+'Cancel</button></div>'
    +'<div class="nu-tt"><div id="tk-head"></div>'+ttRateRow('tk-mr',t.mr,_tkOr(t),'_tk.mr=this.value;')+'<div id="tk-run" role="status"></div>'
      +'<div class="nu-tt-saw"><label for="tk-saw" id="tk-saw-lbl"></label><textarea id="tk-saw" class="nu-auth-textarea" rows="3" maxlength="600" placeholder="Flew home, just got going too late" aria-describedby="tk-saw-to" oninput="_tk.saw=this.value">'+esc(t.saw)+'</textarea><small id="tk-saw-to"></small></div>'
      +'<div class="nu-tt-why"><h2>Why this one?</h2><div id="tk-why"></div></div>'
      +'<div id="tk-plan"></div><div id="tk-back"></div></div>'
    +'</div><div class="nu-wle-save"><button type="button" class="nu-btn nu-btn-solid-accent" onclick="tkSave()">Track this horse</button></div></div>';
  document.body.appendChild(el);
  _tkTop();_tkWhy();_tkPlan();_tkBack();
  el.querySelector('button').focus({preventScroll:true});
  const seen=p.firstSighting&&p.firstSighting.position?{fs:p.firstSighting,trainer:p.trainer,age:p.age,or:orNumber(p.firstSighting.or),silk:p.silkUrl,kind:_nuWlSeenSurface(p.firstSighting)}:null;
  t.find=tkLatest(p.horse).catch(function(){return null;}).then(function(r){
    r=r||seen;t.x=r;t.look=false;
    if(_tk===t)_tkTop();
    return r;
  });
}
function tkClose(){const el=document.getElementById('tk-sheet');if(!el)return;el.remove();const f=_tk&&_tk.from;_tk=null;if(f&&f.isConnected)f.focus({preventScroll:true});}
function _tkOr(t){return orNumber(t.p.currentRating)||t.x&&t.x.or||'';}
// Only the parts its last run fills in, so nothing you're typing in moves
function _tkTop(){
  const t=_tk,x=t.x||{};
  document.getElementById('tk-head').innerHTML=ttHead({horse:t.p.horse,age:parseInt(t.p.age)||x.age||0,createdAt:Date.now(),trainer:t.p.trainer||x.trainer||'',silkUrl:t.p.silkUrl||x.silk||''});
  document.getElementById('tk-run').innerHTML=ttRow('Official','',_tkOr(t)||'—')
    +(t.look?ttRow('Last run','Looking for it…','—'):t.x?tkLastRow(t.x.fs):ttRow('Last run','None on record in the last two weeks. Its next one goes in by itself','—'));
  // The box is about the race it's just run, and says so
  const at=t.x&&String(t.x.fs.course||'').replace(/\s*\(.*$/,'');
  document.getElementById('tk-saw-lbl').textContent=at?'What did you see at '+at+'?':t.look?'What did you see?':'What have you noticed?';
  document.getElementById('tk-saw-to').textContent=at?'Saved on this run, so there’s nothing to add after.':t.look?'':'Saved with your reasons, as there’s no run to put it on.';
  ttRateSync('tk-mr',_tkOr(t));
}
function _tkWhy(){document.getElementById('tk-why').innerHTML=whyTilesHTML(_tk.tags,'_tkTag');}
function _tkTag(w,b){_tk.tags=whyFlip(_tk.tags,w);b.setAttribute('aria-pressed',String(_tk.tags.includes(w)));}
function _tkPlan(){
  const p=_tk.plan,row=function(k,label,html){return p[k]?'<div class="nu-tt-open">'+html+'</div>':'<button type="button" class="nu-tt-row" onclick="_tk.plan.'+k+'=true;_tkPlan();document.querySelector(\''+(k==='race'?'#tk-plan .nu-btn':'#tk-say')+'\').focus()"><span>'+label+'</span><u>Add</u></button>';};
  document.getElementById('tk-plan').innerHTML=row('race','Target',_tkFestHTML(p.t)+_tkRaceHTML(p,'_tk.plan'))+row('say','Comment',_tkSayHTML(p,'_tk.plan'));
}
// A festival race goes in the same boxes, with no date: the days move from year to year
function _tkFestHTML(t){
  const f=t.race&&!t.date&&festOf(t);
  return'<button type="button" class="nu-btn nu-btn-outline-accent2" onclick="_tkFest()">'+(f?'Pick another festival race':'Pick a festival race')+'</button>'+(f?'<p class="nu-wle-hint" role="status">'+esc(f.f.name)+', '+fixtureWhen(f.f)+'.</p>':'');
}
function _tkFest(){
  const t=_tk,x=t.x||{};
  fsPickFor({id:t.id,horse:t.p.horse,age:parseInt(t.p.age)||x.age||0,createdAt:Date.now(),surface:t.p.kind||x.kind||'',seen:x.fs?Object.assign({distance:x.fs.dist},x.fs):null,targets:t.plan.t.race?[t.plan.t]:[]},
    function(r){if(_tk!==t)return;Object.assign(t.plan.t,r,{date:''});_tkPlan();});
}
function _tkBack(){document.getElementById('tk-back').innerHTML=bwStripHTML(bwSay({backWhen:_tk.back}),'_tkBackSet()');}
function _tkBackSet(){
  const t=_tk,f=t.x&&t.x.fs,kind=t.p.kind||t.x&&t.x.kind||'';
  const o=bwAbout({id:t.id,horse:t.p.horse,myRating:t.mr,currentRating:_tkOr(t),surface:kind,backWhen:t.back,seen:f&&Object.assign({distance:f.dist},f)});
  bwOpen(o,t.back,function(b){if(_tk!==t)return;t.back=b;_tkBack();});
}
function tkSave(){
  const t=_tk,p=t.p;if(!t)return;
  if(_rcTracked(p.horse)){_lgToast(p.horse+' is already in your Tracker');tkClose();return;}
  const mr=Math.round(parseFloat(t.mr)||0),saw=t.saw.trim();
  const e=wlAddHorse({id:t.id,horse:p.horse,trainer:p.trainer||'',age:parseInt(p.age)||0,currentRating:t.x&&t.x.or?'':orNumber(p.currentRating),myRating:mr>0&&mr<=200?String(mr):'',silkUrl:p.silkUrl||'',surface:p.kind||'',
    reason:whyGroup(t.tags,''),reasonNote:rvJoin(t.tags,'')});
  _tkPlanKeep(e,t.plan);bwPut(e,t.back);
  // What you saw belongs to the run. With no run on record it stays with your reasons
  const link=function(x){
    const now=_rvEntry(e.id);if(!now)return;
    const rev=x&&tkLink(now,x.fs);
    if(rev){_tkFacts(now,x);if(saw&&!rev.notes)rev.notes=saw;}
    else if(saw&&!rvSplit(now.reasonNote).words)now.reasonNote=rvJoin(rvSplit(now.reasonNote).tags,saw);
    save();_nuRenderWatchlist();
  };
  _tkLooked.add(e.id);
  if(t.look){save();t.find.then(link);}else link(t.x);
  tkClose();
  const m=document.getElementById('wl-modal');if(m)m.remove();
  _nuRenderWatchlist();_rcRedrawRaces();
  _lgToast(p.horse+' is in your Tracker');
}
function _tkX(fn){return'<button type="button" class="nu-qr-x" aria-label="Close" onclick="'+fn+'"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';}

// ── Its target, and what you've heard ──
// Both are optional, and the same whether you're adding a horse or come back later.
const TK_WHO=['Trainer','Jockey','Racing Post','TV'];
function _tkPlanNew(){return{race:false,say:false,t:{race:'',track:'',date:'',condition:''},c:{text:'',source:'',date:td()}};}
function _tkBox(id,label,at,v,attrs){return'<div class="nu-auth-field"><label class="nu-auth-label" for="'+id+'">'+label+'</label><input id="'+id+'" class="nu-auth-input" autocomplete="off" '+attrs+' value="'+esc(v)+'" oninput="'+at+'=this.value"></div>';}
function _tkRaceHTML(p,at){
  return _tkBox('tk-race','Race, or the sort of race',at+'.t.race',p.t.race,'type="text" maxlength="90" placeholder="Class 3 chase, 3m"')
    +'<div class="nu-lbo-grid2">'+_tkBox('tk-track','Course',at+'.t.track',p.t.track,'type="text" maxlength="40" placeholder="Exeter"')+_tkBox('tk-date','Date',at+'.t.date',p.t.date,'type="date"')+'</div>'
    +_tkBox('tk-if','Only if',at+'.t.condition',p.t.condition,'type="text" maxlength="90" placeholder="Good ground"');
}
function _tkSayHTML(p,at){
  return _tkBox('tk-say','In a line',at+'.c.text',p.c.text,'type="text" maxlength="200" placeholder="Back to 3m on good ground"')
    +'<div class="nu-tiles four" role="group" aria-label="Who said it">'+TK_WHO.map(function(w){return'<button type="button" aria-pressed="'+(p.c.source===w)+'" onclick="'+at+'.c.source=\''+w+'\';document.getElementById(\'tk-src\').value=\''+w+'\';this.parentNode.querySelectorAll(\'button\').forEach(b=>b.setAttribute(\'aria-pressed\',String(b===this)))">'+w+'</button>';}).join('')+'</div>'
    +'<div class="nu-lbo-grid2">'+_tkBox('tk-src','Who said it',at+'.c.source',p.c.source,'type="text" maxlength="40"')+_tkBox('tk-when','When',at+'.c.date',p.c.date,'type="date"')+'</div>';
}
// Puts both on the horse: a race you're changing in its place, a comment as a new one
function _tkPlanKeep(e,p){
  const t=p.t,race=t.race.trim(),text=p.c.text.trim();
  if(race||t.track.trim()||t.date){
    const old=t.id&&(e.targets||[]).find(function(x){return x.id===t.id;}),v={race:race||'Next race',track:t.track.trim(),date:t.date,condition:t.condition.trim()};
    if(old)Object.assign(old,v);else(e.targets=e.targets||[]).push(Object.assign({id:gid()},v));
  }
  if(text&&!(e.intelEntries||[]).some(function(x){return _rvSame(x.text,text)&&x.date===p.c.date;})){
    e.intelEntries=(e.intelEntries||[]).concat({id:gid(),date:p.c.date||td(),source:p.c.source.trim(),text:text});e.trainerIntel=text;
  }
}
// Add, on a horse's page: a run, a rating, its target or something you've heard
function tkAdd(id){
  tkNextClose();
  const e=_rvEntry(id);if(!e)return;
  const has=(e.targets||[]).some(function(t){return t.race&&!targetOver(t);}),go=function(fn,t,s){return'<button type="button" onclick="tkNextClose();'+fn+'"><b>'+t+'</b>'+s+'</button>';};
  _tkSheet(id,'Add to '+esc(e.horse),'<div class="nu-tk-opts">'
    +go('openWLPostRaceReview(\''+id+'\',\''+jsq(e.horse)+'\',\'\',\'\',\'\')','A run','How it ran, and what you saw.')
    +go('hlOpen(\''+id+'\',\'\')','A rating','Yours or the official one, from any day.')
    +go('tkNext(\''+id+'\',\'race\')',has?'Change its target':'A target','Where you think it’s going next.')
    +go('tkNext(\''+id+'\',\'say\')','A comment','Something the trainer or anyone else said.')+'</div>');
}
let _tkN=null; // {id, plan, which, from}
function _tkSheet(id,title,body){
  const el=document.createElement('div');el.id='tk-next';el.className='nu-qr';
  _tkN=Object.assign({from:document.activeElement},_tkN,{id:id});
  el.innerHTML='<div class="nu-qr-sheet nu-wld-sheet nu-tk-sheet" role="dialog" aria-modal="true" aria-label="'+title+'"><div class="nu-qr-hdr"><h2>'+title+'</h2>'+_tkX('tkNextClose()')+'</div>'+body+'</div>';
  el.addEventListener('click',function(ev){if(ev.target===el)tkNextClose();});
  el.addEventListener('keydown',function(ev){if(ev.key==='Escape')tkNextClose();});
  document.body.appendChild(el);
  (el.querySelector('input')||el.querySelector('.nu-tk-opts button')||el.querySelector('button')).focus({preventScroll:true});
}
function tkNext(id,which){
  const e=_rvEntry(id);if(!e)return;
  tkNextClose();
  const p=_tkPlanNew(),old=(e.targets||[]).find(function(t){return t.race&&!targetOver(t)&&!(festOf(t)&&!t.date);});
  if(which==='race'&&old)p.t={id:old.id,race:old.race||'',track:old.track||'',date:old.date||'',condition:old.condition||''};
  _tkN={plan:p,from:document.activeElement};
  _tkSheet(id,which==='race'?'Its target':'What did you hear?',(which==='race'?_tkRaceHTML(p,'_tkN.plan')+'<button type="button" class="nu-rv-link" onclick="tkNextClose();fsAdd(\'\',\''+id+'\')">Pick a festival race instead</button>':_tkSayHTML(p,'_tkN.plan'))
    +'<button type="button" class="nu-btn nu-btn-solid-accent" onclick="tkNextSave()">Save</button>');
}
function tkNextClose(){const el=document.getElementById('tk-next');if(!el)return;el.remove();const f=_tkN&&_tkN.from;_tkN=null;if(f&&f.isConnected)f.focus({preventScroll:true});}
function tkNextSave(){
  const e=_rvEntry(_tkN.id),p=_tkN.plan;if(!e)return;
  if(!p.t.race.trim()&&!p.t.track.trim()&&!p.t.date&&!p.c.text.trim()){tkNextClose();return;}
  _tkPlanKeep(e,p);e.updatedAt=Date.now();save();tkNextClose();_nuRenderWatchlist();_lgToast('Saved');
}

// ── What the card says ──
function tkLastRun(e){return e.seen||rvRuns(e).find(function(r){return r.result!=='nr'&&r.result!=='missed'&&r.result!=='watched'&&(r.position||r.result);})||null;}
// Its last run as a row: where and over what, with where it finished in big
function tkLastRow(r){
  if(!r)return ttRow('Last run','None on record yet','—');
  const n=parseInt(r.position)||0,going=String(r.going||r.groundConditions||'').replace(/\s*\(.*$/,'').toLowerCase(),dist=r.distance||r.dist||'';
  return ttRow('Last run',[r.course,r.date===td()?'today':_rvShortDay(r.date)].filter(Boolean).join(', ')+[_rvTrip(dist)||'',going].filter(Boolean).join(', ').replace(/^(?=.)/,'. '),
    n?ordinal(n):String(r.position||'').trim().toUpperCase()||({win:'Won',place:'Plcd',unplaced:'Unpl'})[r.result]||'—');
}
// The latest thing anyone else said about it: {text, source, date}
function tkHeard(e){
  const x=(e.intelEntries||[]).filter(function(x){return x&&!x.mine&&x.source!=='My notes'&&String(x.text||x.note||'').trim();}).sort(function(a,b){return(b.date||'').localeCompare(a.date||'');})[0];
  return x?{text:String(x.text||x.note).trim().replace(/[“”"]/g,''),source:x.source||'',date:x.date||''}:null;
}
// {why, seen}: your reasons, and what you wrote about its latest run with a note
function tkStory(e){
  const w=whyOf(e),low=w.words.toLowerCase(),runs=rvRuns(e).filter(function(r){return r.result!=='nr'&&r.result!=='missed';});
  // A reason your own words say already isn't said twice
  const tags=whySay(w.tags.filter(function(t){return!low.includes(t.toLowerCase());})),why=[tags,w.words].filter(Boolean).join('. ');
  const r=runs.find(function(x){const n=_rvNoteOf(e,x);return n&&!_rvSame(n,w.words)&&!_rvSame(n,why);});
  return{why:why.replace(/\s*\n+\s*/g,' '),seen:r?(runs[0]!==r?_rvShortDay(r.date)+': ':'')+_rvNoteOf(e,r).replace(/([.!?,:;])?\s*\n+\s*/g,function(m,a){return(a||'.')+' ';}):'',guess:w.guess};
}
