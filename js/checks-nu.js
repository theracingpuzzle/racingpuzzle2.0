// ── Checks on a bet (new design) ───────────────────────────────────────────
// The ticket on the bet form. Some checks fill themselves in from the Tracker
// and the racecard; the rest are buttons you tap. Answers are kept on the bet in
// checklistAnswers: tracker, rating and ground ('yes'/'no'), trip ('suits'/'against'
// when the Tracker knew, 'yes'/'no' when tapped), time-of-day (the old labels), betno, after (logged once the race had gone off), and one
// 'yes'/'no' for each button. Stats reads them back to show which ones pay.

const CK_TAPS={
  own:[{id:'trip',t:'Trip checked'},{id:'video',t:'Watched a replay'}],
  tip:[{id:'tip-price',t:'Price still there'},{id:'tip-own',t:'I’d back it anyway'}],
};
const CK_WHY=['Well handicapped','Suited by trip','Suited by ground','Trainer in form','Class drop','Finished strongly','Big price'];
CK_WHY.forEach(function(w){_RV_WORDS[w.toLowerCase()]=w;});
const CK_FEW=10;    // bets before a record is shown
const CK_ENOUGH=30; // answers before "no difference" is said

// Your buttons: the usual ones, or your own list once you've changed it.
// Questions added in the old editor come across as buttons.
function ckList(type){
  const mine=D.settings&&D.settings.checks;
  if(mine&&Array.isArray(mine[type]))return mine[type];
  const usual=(type==='own'?CKS_OWN:CKS_TIP).map(function(c){return c.id;});
  const added=((type==='own'?D.cksOwn:D.cksTip)||[]).filter(function(c){return c.t&&c.t!=='New check'&&!usual.includes(c.id)&&(c.type||'yes-no')==='yes-no';})
    .map(function(c){return{id:'my-'+c.t.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,40),t:c.t};});
  return CK_TAPS[type].concat(added);
}
function ckSetList(type,list){
  D.settings.checks=Object.assign({},D.settings.checks);
  D.settings.checks[type]=list;
  save();
}

// ── What the app can see for itself ────────────────────────────────────────
function _ckName(s){return stripCountrySuffix(s||'').toLowerCase().trim();}
function _ckFind(races,horse,course){
  const h=_ckName(horse),c=_rcValNormCourse(course||'');
  for(const race of races||[]){
    if(c&&_rcValNormCourse(race.course||race.venue||'')!==c)continue;
    const r=(race.runners||race.horses||[]).find(function(x){return _ckName(x.horse||x.name)===h;});
    if(r)return{race:race,runner:r};
  }
  return null;
}
function _ckOffTs(date,time,course){
  const m=timeToMins(time,course);
  if(m===9999||!date)return null;
  const d=new Date(date+'T00:00:00');d.setMinutes(m);
  return d.getTime();
}
function _ckBand(mins){return mins<0?'After start':mins>=120?'2h+ before':mins>=60?'1–2h before':mins>=20?'20–60 mins':'Under 20 mins / race starting';}
function _ckGoing(g){return String(g||'').split(/[,(]/)[0].toLowerCase().replace(/\s+/g,' ').trim();}

// The checks that need no tapping, for one horse in one race
function ckFacts(s){
  const m=_ckCards(),hit=_ckFind(m,s.horse,s.course)||{},race=hit.race||{},run=hit.runner||{};
  const e=_rcTracked(s.horse),off=_ckOffTs(td(),s.time||(hit.race?_rcRaceTime(race):''),s.course),now=Date.now();
  const res=ckResult(s),after=!!res||(off!==null&&now>=off+60000),out=[];
  const tracked=!!e&&(off===null||!e.createdAt||e.createdAt<=off);
  out.push({id:'tracker',ok:tracked,v:tracked?'yes':'no',t:tracked?'In your Tracker':e?'Tracked after the race':'Not in your Tracker',
    sub:tracked&&e.createdAt?'Since '+new Date(e.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'}):e?'':'You haven’t followed this one'});
  const or=parseFloat(run.ofr||run['or']||run.official_rating||(e&&e.currentRating))||0,mr=parseFloat(_rcMyRating(s.horse).mr)||0;
  if(or)out.push({id:'rating',ok:mr>or,v:mr?(mr>or?'yes':'no'):'none',
    t:!mr?'Not rated yet':mr>or?'Rated above its mark':'Not rated above its mark',sub:mr?'Yours '+mr+', official '+or:'Official '+or});
  const dist=formatDist(race.distance_f||race.distance_round||race.distance||race.dist||'');
  const today=_distToFurlongs(dist.toLowerCase()),likes=((e&&e.distancePref)||'').split(',').map(function(x){return _distToFurlongs(x.trim().toLowerCase());}).filter(Boolean);
  if(today&&likes.length){
    const ok=likes.some(function(f){return Math.abs(f-today)<=1;});
    out.push({id:'trip',ok:ok,v:ok?'suits':'against',t:ok?'Trip suits':'Not its usual trip',sub:'Likes '+e.distancePref+', today '+dist});
  }
  const ground=_ckGoing(race.going),wants=[...new Set(((e&&e.goingPrefs)||[]).join('/').split('/').map(_ckGoing).filter(function(g){return g&&!_WLE_GOING_JUNK.includes(g);}))];
  if(ground&&wants.length){
    const ok=wants.includes(ground);
    out.push({id:'ground',ok:ok,v:ok?'yes':'no',t:ok?'Ground suits':'Not its usual ground',sub:'Likes '+wants.join(', ')+'. Today '+ground});
  }
  if(!after&&off!==null){
    const mins=Math.max(0,Math.floor((off-now)/60000)),h=Math.floor(mins/60);
    out.push({id:'time',ok:mins>=20,v:_ckBand(mins),t:(h?h+'h ':'')+(mins%60)+(h?'m':' minute'+(mins===1?'':'s'))+' to the off',sub:mins>=20?'Time to think it over':'Close to the off'});
  }
  return{list:out,after:after,res:res,entry:e};
}
function _ckCards(){
  if(rcSwCurrentRaces.length)return rcSwCurrentRaces;
  const c=window._todayMeetingsCacheDate===td()&&window._todayMeetingsCache||{};
  return c.racecards||c.races||[];
}
// Today's finish for this horse, once the result is in
function ckResult(s){
  const r=s.horse&&_wlFindResult(s.horse,s.course);
  return r?{pos:r.position,field:r.field}:null;
}
// Win, place or lose for the kind of bet, on the usual each way terms
function ckOutcome(res,type){
  const n=parseInt(res.pos)||0,f=res.field||0,places=f<=4?1:f<=7?2:f<=12?3:4;
  return{result:n===1?'win':n&&n<=places&&type!=='win'?'place':'loss',terms:f>=8&&f<=12?'1/5':'1/4'};
}

// ── Your record with a check ───────────────────────────────────────────────
// true, false, or null when the bet can't say
function _ckTrackIndex(){
  const m={};
  getWL().forEach(function(e){const k=_ckName(e.horse),t=e.createdAt||0;if(!(k in m)||t<m[k])m[k]=t;});
  return m;
}
function ckAnswer(b,id,idx){
  const a=b.checklistAnswers||{};
  if(id==='tracker'){
    if(a.tracker)return a.tracker==='yes';
    const t=(idx||_ckTrackIndex())[_ckName(b.horse)],off=_ckOffTs(b.date,b.time,b.track);
    return t!==undefined&&t<=Math.min(b.createdAt||Infinity,off===null?Infinity:off);
  }
  if(id==='time'){
    if(ckLate(b))return null;
    if(a['time-of-day'])return!/^Under/.test(a['time-of-day']);
    const off=_ckOffTs(b.date,b.time,b.track);
    return off===null||!b.createdAt?null:off-b.createdAt>=20*60000;
  }
  if(id==='conf')return _statConf(b)?_statConf(b)>=3:null;
  if(id==='trip'&&/suits|against/.test(a.trip))return a.trip==='suits';
  return a[id]==='yes'?true:a[id]==='no'||a[id]==='none'?false:null;
}
function ckLate(b){
  const a=b.checklistAnswers||{};
  if(a.after||a['time-of-day']==='After start')return true;
  const off=_ckOffTs(b.date,b.time,b.track);
  return off!==null&&!!b.createdAt&&b.createdAt>=off+60000;
}
function _ckReal(){return(D.bets||[]).filter(function(b){return _nuStSettled(b)&&!['void','nr'].includes(b.result);});}
function ckRecord(id,ok,bets,idx){
  const set=bets.filter(function(b){return ckAnswer(b,id,idx)===ok&&!(_ckTapped(id)&&['yes','no'].includes((b.checklistAnswers||{})[id])&&ckLate(b));});
  return{n:set.length,p:_nuStSum(set),roi:_nuStRoi(set)};
}
// Buttons can be remembered kindly once you know the result, so those answers are left out
function _ckTapped(id){return!['tracker','rating','ground','time','conf'].includes(id);}
const _CK_SAY={
  tracker:['Horses in your Tracker','Horses not in your Tracker'],
  rating:['Horses you rate above their mark','Horses you don’t rate above their mark'],
  trip:['Bets where the trip suits','Bets where the trip doesn’t suit'],
  ground:['Bets where the ground suits','Bets where the ground doesn’t suit'],
  time:['Bets logged 20 minutes or more before the off','Bets logged in the last 20 minutes'],
};

// ── The ticket on the form ─────────────────────────────────────────────────
let _ck=null; // {key, tip, facts, taps:{id:true}, open}
function _ckForm(){
  const v=function(id){return((document.getElementById('lbo-f-'+id)||{}).value||'').trim();};
  return{horse:v('horse'),course:v('track'),time:v('time'),tip:v('source')!=='Own Form Study'};
}
function ckStart(){_ck=null;ckDraw();}
function _ckTick(on,ok){
  return'<svg aria-hidden="true" class="nu-ck-i'+(on?ok?' yes':' no':'')+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">'+(on?ok?'<path d="M7 12.5l3.5 3.5L17 9"/>':'<path d="M8 8l8 8M16 8l-8 8"/>':'')+'</svg>';
}
function ckDraw(){
  const box=document.getElementById('lbo-checks');if(!box)return;
  const s=_ckForm(),key=[s.horse,s.course,s.time].join('|').toLowerCase();
  if(!s.horse||!_ckEnabled()){_ck=null;box.innerHTML='';return;}
  if(!_ck||_ck.key!==key)_ck={key:key,taps:{},open:false};
  const f=ckFacts(s);
  _ck.tip=s.tip;_ck.facts=f;
  const facts=f.list.filter(function(x){return!s.tip||x.id==='tracker';});
  const taps=ckList(s.tip?'tip':'own').filter(function(t){return!facts.some(function(x){return x.id===t.id;});});
  const bets=_ckReal(),idx=_ckTrackIndex();
  const rows=facts.map(function(x){return Object.assign({rec:ckRecord(x.id,x.ok,bets,idx)},x);})
    .concat(taps.map(function(t){const on=!!_ck.taps[t.id];return{id:t.id,tap:true,ok:on,t:t.t,sub:on?'Done':'Not done',rec:ckRecord(t.id,on,bets,idx)};}));
  const done=rows.filter(function(r){return r.ok;}).length;
  // The check your own results say most about
  const best=rows.filter(function(r){return!r.tap&&r.rec.n>=CK_FEW;}).sort(function(a,b){return Math.abs(b.rec.p)-Math.abs(a.rec.p);})[0];
  const lead=best||rows.find(function(r){return!r.tap&&!r.ok;})||rows[0];
  const say=best?_CK_SAY[best.id][best.ok?0:1]+' are '+_nuStUpDown(best.rec.p)+' from '+best.rec.n+' bets.':lead?lead.sub:'';
  const last=f.entry&&!s.tip&&(D.reviews||[]).filter(function(r){return r.profileId===f.entry.id&&r.notes&&r.date!==td();}).sort(function(a,b){return(b.date||'').localeCompare(a.date||'');})[0];
  box.innerHTML='<section class="nu-ck" aria-label="Checks">'
    +'<div class="nu-ck-top"><h2>'+done+' of '+rows.length+' checks</h2><span>'+rows.map(function(r){return _ckTick(!r.tap||r.ok,r.ok);}).join('')+'</span></div>'
    +'<div class="nu-ck-say"><strong>'+_rcEsc(lead?lead.t:'')+'</strong>'+(say?'<p>'+_rcEsc(say)+'</p>':'')+'</div>'
    +(taps.length?(f.after?'<div class="nu-ck-q">Did you do these before the race?</div>':'')
      +'<div class="nu-ck-taps">'+taps.map(function(t){
        const on=!!_ck.taps[t.id];
        return'<button type="button" class="nu-ck-tap'+(on?' on':'')+'" aria-pressed="'+on+'" data-ck="'+_rcEsc(t.id)+'" onclick="ckTap(this.dataset.ck)">'+_ckTick(on,true)+_rcEsc(t.t)+'</button>';
      }).join('')+'</div>':'')
    +(last?'<p class="nu-ck-last">Your last review: '+_rcEsc(last.notes.length>110?last.notes.slice(0,107).trim()+'…':last.notes)+'</p>':'')
    +'<button type="button" class="nu-ck-all" aria-expanded="'+_ck.open+'" onclick="ckAll()">'+(_ck.open?'Hide the list':'See your record on each')+'</button>'
    +(_ck.open?'<div class="nu-ck-rows">'+rows.map(function(r){
        const few=r.rec.n<CK_FEW;
        return'<div>'+_ckTick(!r.tap||r.ok,r.ok)+'<span><strong>'+_rcEsc(r.t)+'</strong>'+(r.sub?'<span>'+_rcEsc(r.sub)+'</span>':'')+'</span><em'+(few?' class="few"':'')+'>'+(few?'Too few bets':_rcEsc(_nuStUpDown(r.rec.p,true))+'<small>'+r.rec.n+' bets</small>')+'</em></div>';
      }).join('')+'</div>':'')
  +'</section>';
}
function ckTap(id){
  if(_ck.taps[id])delete _ck.taps[id];else _ck.taps[id]=true;
  ckDraw();
  const b=document.querySelector('[data-ck="'+CSS.escape(id)+'"]');if(b)b.focus({preventScroll:true});
}
function ckAll(){_ck.open=!_ck.open;ckDraw();const b=document.querySelector('.nu-ck-all');if(b)b.focus({preventScroll:true});}

// What gets saved with the bet
function ckCollect(){
  const s=_ckForm();
  if(!s.horse||!_ckEnabled())return{score:0,answers:{}};
  ckDraw(); // the clock may have moved on since the form opened
  const a={},f=_ck.facts;let ok=0,n=0;
  f.list.forEach(function(x){a[x.id==='time'?'time-of-day':x.id]=x.v;n++;if(x.ok)ok++;});
  if(f.after){a.after=true;a['time-of-day']='After start';}
  ckList(s.tip?'tip':'own').forEach(function(t){
    if(t.id in a)return;
    a[t.id]=_ck.taps[t.id]?'yes':'no';n++;if(_ck.taps[t.id])ok++;
  });
  a.betno=(D.bets||[]).filter(function(b){return b.date===td();}).length+1;
  return{score:n?Math.round(ok/n*100):0,answers:a};
}

// ── Already run: fill in the result ────────────────────────────────────────
let _ckRan=null; // {pos, field, mine} — mine once you've chosen a result yourself
function ckRan(fresh){
  const el=document.getElementById('lbo-ran');if(!el)return;
  if(fresh){const r=ckResult(_ckForm());_ckRan=r?Object.assign({mine:false},r):null;}
  const fold=document.getElementById('lbo-already');
  if(!_ckRan){
    if(fresh&&fold.style.display==='none'){fold.style.display='';document.getElementById('lbo-settle').style.display='none';_ckSetRes('pending');}
    el.innerHTML='';return;
  }
  if(!_ckRan.mine){
    fold.style.display='none';
    document.getElementById('lbo-settle').style.display='none';
    _ckSetRes(ckOutcome(_ckRan,document.getElementById('lbo-f-type').value).result);
  }
  _ckRanDraw();
}
function _ckSetRes(v){
  document.getElementById('lbo-f-result').value=v;
  document.querySelectorAll('[data-lbo-group="result"]').forEach(function(b){b.classList.toggle('on',b.dataset.value===v);});
  _lboResChange();
}
function ckTerms(){return _ckRan?ckOutcome(_ckRan,'ew').terms:'';}
function _ckRanDraw(){
  const el=document.getElementById('lbo-ran');
  if(!el||!_ckRan||_ckRan.mine)return;
  const res=document.getElementById('lbo-f-result').value,back=parseFloat(document.getElementById('lbo-f-returns').value)||0,n=parseInt(_ckRan.pos);
  const how={win:'Won',place:'Placed',loss:'Lost'}[res]||'';
  el.innerHTML='<div class="nu-ck-ran"><span><strong>'+how+(back?', '+fp(back)+' back':'')+'</strong><span>'+(n?'Finished '+ordinal(n)+(_ckRan.field?' of '+_ckRan.field:''):'Didn’t finish')+'. Result added for you</span></span><button type="button" onclick="ckRanEdit()">Change</button></div>';
}
function ckRanEdit(){
  _ckRan.mine=true;
  document.getElementById('lbo-ran').innerHTML='';
  document.getElementById('lbo-already').style.display='';
  const s=document.getElementById('lbo-settle');s.style.display='';
  document.querySelector('#lbo-already .nu-st-link').setAttribute('aria-expanded','true');
}

// ── Someone else's tip ─────────────────────────────────────────────────────
function ckNewSource(btn){
  const box=document.getElementById('lbo-newsrc'),open=box.style.display==='none';
  box.style.display=open?'':'none';btn.setAttribute('aria-expanded',open);
  if(open)document.getElementById('lbo-newsrc-in').focus();
}
function ckAddSource(){
  const inp=document.getElementById('lbo-newsrc-in'),name=inp.value.trim();
  if(!name){inp.focus();return;}
  D.settings.sources=D.settings.sources||[];
  const row=document.querySelector('#lbo-src .nu-lbo-chiprow');
  let b=[...row.querySelectorAll('[data-lbo-group]')].find(function(x){return x.dataset.value.toLowerCase()===name.toLowerCase();});
  if(!b){
    D.settings.sources.push({label:name,type:'tip'});save();
    b=document.createElement('button');b.type='button';b.className='nu-auth-chip';b.dataset.lboGroup='source';b.dataset.value=name;b.textContent=name;
    b.onclick=function(){_nuLboSetChip('source',name);};
    row.insertBefore(b,row.lastElementChild);
  }
  inp.value='';document.getElementById('lbo-newsrc').style.display='none';
  _nuLboSetChip('source',b.dataset.value);
}

// ── Stats: which checks pay ────────────────────────────────────────────────
function ckPaysHTML(settled){
  const bets=settled.filter(function(b){return!['void','nr'].includes(b.result);}),idx=_ckTrackIndex();
  const groups=[
    ['tracker','In your Tracker','Yes','No'],
    ['conf','How confident you were','3 or more','1 or 2'],
    ['time','Time before the off','20 minutes or more','Under 20 minutes'],
    ['rating','Rated above its mark','Yes','No'],
    ['trip','Trip','Suits, or you’d checked','Doesn’t suit, or not checked'],
    ['ground','Ground','Suits','Doesn’t suit'],
  ];
  const seen=groups.map(function(g){return g[0];});
  ['own','tip'].forEach(function(t){ckList(t).forEach(function(c){if(!seen.includes(c.id)){seen.push(c.id);groups.push([c.id,c.t,'Yes','No',true]);}});});
  const data=groups.map(function(g){return{g:g,yes:ckRecord(g[0],true,bets,idx),no:ckRecord(g[0],false,bets,idx)};});
  const show=data.filter(function(d){return d.yes.n+d.no.n;}),wait=data.filter(function(d){return!(d.yes.n+d.no.n);});
  const max=Math.max.apply(null,show.reduce(function(a,d){return a.concat(Math.abs(d.yes.p),Math.abs(d.no.p));},[.01]));
  const bar=function(label,r){
    return'<div class="nu-st-bar'+(r.n<CK_FEW?' few':'')+(r.p<0?' down':'')+'"><div class="nu-st-bar-top"><span class="nu-st-bar-n">'+label+'</span><span class="nu-st-bar-s">'+r.n+' bet'+(r.n===1?'':'s')+'</span><span class="nu-st-bar-v">'+(r.n?fmt(r.p):'')+'</span></div>'
      +'<div class="nu-st-bar-track">'+(r.n?'<div style="width:'+Math.max(3,Math.abs(r.p)/max*100).toFixed(1)+'%"></div>':'')+'</div></div>';
  };
  const kept=(D.settings&&D.settings.checksKept)||{};
  const flat=show.find(function(d){
    const n=d.yes.n+d.no.n;
    return d.g[4]&&n>=CK_ENOUGH+(kept[d.g[0]]||0)&&d.yes.n>=CK_FEW&&d.no.n>=CK_FEW&&Math.abs(d.yes.roi-d.no.roi)<5;
  });
  const late=bets.filter(ckLate).length;
  return show.map(function(d){return'<div class="nu-ck-pay"><h3>'+_rcEsc(d.g[1])+'</h3>'+bar(d.g[2],d.yes)+bar(d.g[3],d.no)+'</div>';}).join('')
    +(flat?'<div class="nu-ck nu-ck-flat"><h2>No difference so far</h2><p>“'+_rcEsc(flat.g[1])+'” hasn’t changed your return in '+(flat.yes.n+flat.no.n)+' bets. Stop asking about it?</p><div class="nu-lbo-grid2"><button type="button" class="nu-btn nu-btn-dark" data-ck="'+_rcEsc(flat.g[0])+'" onclick="ckDrop(this.dataset.ck)">Drop it</button><button type="button" class="nu-btn nu-ck-keep" data-ck="'+_rcEsc(flat.g[0])+'" onclick="ckKeep(this.dataset.ck,'+(flat.yes.n+flat.no.n)+')">Keep asking</button></div></div>':'')
    +(wait.length?'<p class="nu-st-note">Nothing yet for '+_rcEsc(_nuListWords(wait.map(function(d){return d.g[1];})))+'. These start with your next bets.</p>':'')
    +(late?'<p class="nu-st-note">'+late+' bet'+(late===1?' was':'s were')+' logged after the off. '+(late===1?'It isn’t':'They aren’t')+' counted for time before the off or the buttons you tap.</p>':'')
    +'<p class="nu-st-note">Hollow bars have fewer than 10 bets, too few to judge. One big winner can move any of these a lot.</p>';
}
function ckDrop(id){
  ['own','tip'].forEach(function(t){const l=ckList(t);if(l.some(function(c){return c.id===id;}))ckSetList(t,l.filter(function(c){return c.id!==id;}));});
  _lgToast('Dropped. You can add it back in your checklist settings');_nuRenderStats();
}
function ckKeep(id,n){
  D.settings.checksKept=Object.assign({},D.settings.checksKept);
  D.settings.checksKept[id]=n;save();_nuRenderStats();
}

// ── Settings: change the buttons ───────────────────────────────────────────
function ckEditHTML(){
  const icon=function(act,label,path){return'<button type="button" class="nu-pf-ic" aria-label="'+label+'" onclick="'+act+'">'+_obSvg(path,18,2.4)+'</button>';};
  const part=function(type,title,sub){
    const l=ckList(type);
    return'<section class="nu-pf-group"><h2>'+title+'</h2><p class="nu-pf-txt">'+sub+'</p>'+l.map(function(c,i){
      return'<div class="nu-ck-edit"><input class="nu-auth-input" maxlength="40" aria-label="Check '+(i+1)+'" value="'+_rcEsc(c.t)+'" onchange="ckRename(\''+type+'\','+i+',this.value)">'
        +(i?icon("ckMove('"+type+"',"+i+')','Move up check '+(i+1),'<path d="M5 15l7-7 7 7"/>'):'')
        +icon("ckRemove('"+type+"',"+i+')','Remove check '+(i+1),'<path d="M6 6l12 12M18 6L6 18"/>')+'</div>';
    }).join('')
    +'<form class="nu-ck-edit" onsubmit="ckAdd(\''+type+'\',this.elements[0].value);return false"><input class="nu-auth-input" maxlength="40" aria-label="New check" placeholder="Add your own"><button class="nu-btn nu-pf-line">Add</button></form>'
    +(CK_TAPS[type].some(function(c){return!l.some(function(x){return x.id===c.id;});})?'<button type="button" class="nu-st-link" onclick="ckUsual(\''+type+'\')">Put the usual ones back</button>':'')+'</section>';
  };
  return part('own','Your own picks','Buttons on the bet form. Tap the ones you’ve done.')+part('tip','Someone else’s tips','Shown instead when the pick isn’t yours.')
    +'<section class="nu-pf-group"><h2>Filled in for you</h2><p class="nu-pf-txt">In your Tracker, your rating against the official mark, trip, ground and time to the off. Trip only becomes a button when your Tracker doesn’t know it.</p></section>';
}
function _ckEdited(type,list){ckSetList(type,list);renderCmdRules();}
function ckAdd(type,t){
  t=t.trim();if(!t)return;
  const l=ckList(type);
  if(l.some(function(c){return c.t.toLowerCase()===t.toLowerCase();})){_lgToast('You already have that one');return;}
  _ckEdited(type,l.concat({id:'my-'+gid(),t:t}));
}
function ckRename(type,i,t){
  t=t.trim();
  if(t)ckSetList(type,ckList(type).map(function(c,j){return j===i?{id:c.id,t:t}:c;}));
  else renderCmdRules();
}
function ckMove(type,i){const l=ckList(type).slice();l.splice(i-1,0,l.splice(i,1)[0]);_ckEdited(type,l);}
function ckRemove(type,i){_ckEdited(type,ckList(type).filter(function(c,j){return j!==i;}));}
function ckUsual(type){
  const l=ckList(type);
  _ckEdited(type,CK_TAPS[type].filter(function(c){return!l.some(function(x){return x.id===c.id;});}).concat(l));
}
