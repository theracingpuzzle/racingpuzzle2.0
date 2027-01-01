// ═══════════════════════════════════════════════════════════════
// meeting-nu.js — leagues that play one meeting a day (leagues.one_meeting)
// The day's first pick sets the course. Everyone then picks race by race, and
// Today lists every race with the picks side by side. New design only.
// ═══════════════════════════════════════════════════════════════

// ── Hidden picks (leagues.hide_picks) ──
// The database says who has picked in which race but not the horse, so these
// stand in for them until the real pick can be read
async function _lmHidden(leagueId){
  const l=_lgMyLeagues.concat(_lgCurrent||[]).find(function(x){return x.id===leagueId;});
  if(!l||!l.hide_picks)return[];
  const rows=await _lgFetch('rpc/league_hidden_picks',{method:'POST',body:JSON.stringify({p_league:leagueId})}).catch(function(e){console.warn('hidden picks',e);return null;});
  // Couldn't ask: keep what we knew, or it looks as if nobody has picked
  if(!rows)return(_lgPicks[leagueId]||[]).filter(function(p){return p.hidden;});
  return(rows||[]).map(function(r,i){
    return{id:'hidden-'+i,league_id:leagueId,user_id:r.user_id,pick_date:r.pick_date,course:r.course,race_time:r.race_time,created_at:r.created_at,horse:'Hidden pick',hidden:true,result:'pending',returns:0,odds:null,odds_display:null};
  });
}

// ── The day's meeting ──
const _lmSameCourse=function(a,b){return _rcValNormCourse(a)===_rcValNormCourse(b);};
function _lmTodays(l){return(_lgPicks[l.id]||_lgMyPicks[l.id]||[]).filter(function(p){return p.pick_date===_lgToday();});}
// Whoever picked first today chose it. A pick on an abandoned race frees it up again
function _lmFirst(l){
  return _lmTodays(l).filter(function(p){return !_lgCalledOff(p)&&p.course;}).sort(function(a,b){return String(a.created_at||'9').localeCompare(String(b.created_at||'9'));})[0]||null;
}
function _lmCourse(l){const p=_lmFirst(l);return p?p.course:'';}
function _lmMeeting(course){return _nuPkAll().find(function(m){return _lmSameCourse(m.course,course);})||null;}
function _lmPickIn(l,uid,course,time){
  return _lmTodays(l).find(function(p){return p.user_id===uid&&_lmSameCourse(p.course,course)&&timeToMins(p.race_time,p.course)===timeToMins(time,course);})||null;
}
// Once everyone can see the picks in a race, nobody can change horse in it
function _lmLocked(l,course,time){
  const m=_lgMembers[l.id]||[];
  return !!l.hide_picks&&m.length>1&&m.every(function(x){return _lmPickIn(l,x.user_id,course,time);});
}
function _lmOpenRaces(m){return m.races.filter(function(r){return _nuPkOpen(r,m.course);});}
function _lmToPick(l,m){return _lmOpenRaces(m).filter(function(r){return !_lmPickIn(l,_lgUid(),m.course,_rcRaceTime(r));});}
function _lmShort(course){return String(course||'').replace(/\s*\((AW|IRE|GB)\)\s*$/i,'');}

// For the leagues list: null leaves it to the usual words
function _lmWhere(l){
  if(!_lgPickDayAllowed(l)||!_nuPkCards())return null;
  const course=_lmCourse(l),m=course&&_lmMeeting(course);
  if(!m)return null;
  const todo=_lmToPick(l,m);
  if(!todo.length)return null;
  const n=_lmTodays(l).filter(function(p){return p.user_id===_lgUid()&&_lmSameCourse(p.course,course);}).length,t=_rcRaceTime(todo[0]);
  return{need:'pick',at:timeToMins(t,m.course),say:_lgEsc(_lmShort(m.course))+', '+(n?n+' of '+m.races.length+' picked':'no picks yet')+'. Next is '+_lgEsc(t)};
}

// ── Today ──
let _lmTimer=null;
// Picks turn up as people make them and as races go off. Until there's a meeting
// it looks every 10 seconds, since someone else may be choosing it right now
function _lmOn(l){return _lgCurrent&&_lgCurrent.id===l.id&&(_lgView==='pick'||_lgView==='detail'&&_lgDetailTab==='today');}
function _lmKeepFresh(l){
  clearTimeout(_lmTimer);
  _lmTimer=setTimeout(function(){_lmCheck(l);},_lmCourse(l)?60000:10000);
}
async function _lmCheck(l){
  clearTimeout(_lmTimer);
  if(!_lmOn(l))return;
  const had=_lmCourse(l);
  // On the picking pages only a change of meeting matters
  if(document.visibilityState==='visible'&&!document.querySelector('#nu-pk-sheet')&&!_lm.busy&&(_lgView==='pick'?!had:!/INPUT/.test((document.activeElement||{}).tagName||''))){
    await lgLoadDetail(l.id);
    if(!_lmOn(l)||_lm.busy)return;
    const now=_lmCourse(l),first=_lmFirst(l);
    if(!had&&now&&first.user_id!==_lgUid())_lgToast((_lgNameOf(_lgMembers[l.id]||[],first.user_id)||'Someone')+' chose '+_lmShort(now)+' for today');
    // Already picking there: leave what they've typed alone
    const there=_lgView==='pick'&&_lm.league===l.id&&_lmSameCourse(_lm.course,now);
    if(_lgView==='detail'||!had&&now&&!there){const s=_rcScroller(),y=s.scrollTop;lgRender();if(_lgView==='detail')s.scrollTop=y;}
  }
  if(_lmOn(l)&&(_lgView==='detail'||!_lmCourse(l)))_lmKeepFresh(l);
}
function _lmCheckNow(){if(_lgCurrent&&_lgCurrent.one_meeting&&document.body.classList.contains('ui-new'))_lmCheck(_lgCurrent);}
document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&window._rpBooted&&_lgLoaded)_lmCheckNow();});
function _lmCell(l,p,race,course,mine){
  const time=_rcRaceTime(race),open=_nuPkOpen(race,course);
  const cell=function(cls,top,sub,act){
    const inner='<strong>'+top+'</strong>'+(sub?'<span>'+sub+'</span>':'');
    return act?'<button type="button" class="nu-lm-p '+cls+'" onclick="'+act+'">'+inner+'</button>':'<div class="nu-lm-p '+cls+'">'+inner+'</div>';
  };
  const go='lmOpen(\''+_lgJs(course)+'\',\''+_lgJs(time)+'\')';
  if(!p)return _rcIsAbandoned(race)?cell('q','\u2013',''):mine&&open?cell('go','Pick a horse','',go):cell('q',open?'Not picked yet':'No pick','');
  if(p.hidden)return cell('q','Picked','Hidden for now');
  const price=_lgEsc(_lgPriceWord(p)),horse=_lgEsc(p.horse),act=_lgCanPrice(l,p)?'lgShowOddsEdit(\''+p.id+'\')':'';
  if(_lgCalledOff(p))return cell('q',horse,'Abandoned');
  if(p.result==='void')return cell('q',horse,'Didn\u2019t run');
  if(p.result==='win')return cell('w',horse,l.scoring!=='wins'&&!p.odds?(act?'Add price':'No price'):l.scoring==='wins'?price:_lgMade(l,p),act);
  if(p.result==='loss')return cell('q',horse+_lgPlTag(p),(price?price+', ':'')+'lost');
  if(!open)return cell('',horse,(price?price+', ':'')+'waiting',act);
  return cell('',horse,price||(l.scoring==='wins'?'':mine?'Add price':'No price yet'),mine?go:act);
}
// More than one other player: a line for each
function _lmOthers(l,others,race,course){
  const time=_rcRaceTime(race),open=_nuPkOpen(race,course),all=others.map(function(m){return{m:m,p:_lmPickIn(l,m.user_id,course,time)};}).filter(function(x){return x.p;});
  const seen=all.filter(function(x){return !x.p.hidden;});
  if(!seen.length)return'<div class="nu-lm-p q"><strong>'+(all.length?all.length+' of '+others.length+' picked':open?'None yet':'No picks')+'</strong></div>';
  return'<div class="nu-lm-p all">'+seen.map(function(x){
    const s=_lgCalledOff(x.p)?'Abandoned':_lgSettled(x.p)||x.p.result==='void'?_lgMade(l,x.p):_lgPriceWord(x.p);
    return'<span class="'+(x.p.result==='win'?'won':'')+'">'+_lgEsc(x.m.display_name||'Member')+': <b>'+_lgEsc(x.p.horse)+'</b>'+(s?' '+_lgEsc(s):'')+'</span>';
  }).join('')+(all.length>seen.length?'<span>'+(all.length-seen.length)+' more hidden</span>':'')+'</div>';
}
function _lmTodayTab(l,members,st){
  const uid=_lgUid(),others=members.filter(function(m){return m.user_id!==uid;}),first=_lmFirst(l),today=_lmTodays(l);
  _lmKeepFresh(l);
  if(!_nuPkCards()){
    if(!_nuPk.asked||_nuPk.day!==_lgToday()){_nuPk.day=_lgToday();_nuPkLoad();}
    return'<div class="nu-lgp-msg">'+(_nuPk.failed?'Couldn\u2019t load today\u2019s races. Tap Today to try again.':'Loading today\u2019s races\u2026')+'</div>';
  }
  const m=first&&_lmMeeting(first.course);
  if(!m){
    const off=today.filter(_lgCalledOff),shut=_nuPkShut();
    if(!off.length&&(!_lgPickDayAllowed(l)||shut))return'<div class="nu-lgp-msg">'+(_lgPickDayAllowed(l)?_nuPkShutText():_lgEsc(st.off)+'.')+'</div>';
    return'<div class="nu-lgp-tk nu-lm"><div class="nu-lm-t">'+(off.length?_lgEsc(_lmShort(off[0].course))+' is off':'No meeting yet')+'</div><div class="nu-lm-sub">'
      +(off.length?'The picks there don\u2019t count. '+(shut?'There are no races left to pick from today.':'Pick at another course and that\u2019s today\u2019s meeting.'):'The first pick of the day sets the course for everyone.')+'</div>'
      +(shut?'':'<button type="button" class="nu-btn nu-btn-dark" onclick="lgShowPick()">Choose a meeting</button>')+'</div>';
  }
  const course=m.course,total=m.races.length,open=_lmOpenRaces(m),todo=_lmToPick(l,m),next=open[0];
  const at=today.filter(function(p){return _lmSameCourse(p.course,course);}),begun=at.some(_lgSettled)||open.length<total;
  const gone=m.races.every(_rcIsAbandoned);
  const sub=(gone?'Abandoned.':begun?(total-open.length)+' of '+total+' gone.'+(next?' Next off '+_rcRaceTime(next)+'.':''):_lgPlural(total,'race')+', first off '+_rcRaceTime(m.races[0])+'.')
    +(begun?'':first.user_id===uid?' You chose it.':' '+(_lgNameOf(members,first.user_id)||'Someone')+' chose it.');
  const side=function(u,name){
    const mine=_lgOf(at,u),s=_lgDaySum(l,mine);
    return'<div>'+skFor(u,40)+'<div><b>'+(begun?s.fig||(l.scoring==='wins'?'0':'\u00a30'):mine.length+' of '+total)+'</b><span>'+_lgEsc(name)+(begun&&s.settled&&l.scoring!=='wins'?', '+s.won.toLowerCase():'')+'</span></div></div>';
  };
  const two=others.length===1;
  let best='';
  if(others.length>1){
    const top=others.map(function(o){return{o:o,s:_lgDaySum(l,_lgOf(at,o.user_id))};}).sort(function(a,b){return b.s.v-a.s.v;});
    best=begun&&top.some(function(x){return x.s.settled;})?side(top.find(function(x){return x.s.settled;}).o.user_id,(top.find(function(x){return x.s.settled;}).o.display_name||'Member')+', best of the rest')
      :'<div><div><b>'+others.filter(function(o){return _lgOf(at,o.user_id).length;}).length+' of '+others.length+'</b><span>others have started</span></div></div>';
  }
  const mineN=_lgOf(at,uid).length;
  return'<div class="nu-lgp-tk nu-lm"><div class="nu-lm-t">'+_lgEsc(_lmShort(course))+'</div><div class="nu-lm-sub">'+_lgEsc(sub)+'</div>'
    +'<div class="nu-lgp-many"><div class="two">'+side(uid,'You')+(two?side(others[0].user_id,others[0].display_name||'Member'):best)+'</div></div>'
    +(todo.length?'<button type="button" class="nu-btn nu-btn-dark" onclick="lmOpen(\''+_lgJs(course)+'\',\''+_lgJs(_rcRaceTime(todo[0]))+'\')">'+(mineN?'Carry on picking':'Start picking')+'</button>':'')+'</div>'
    +'<div class="nu-lm-h"><span></span><span>You</span><span>'+(two?_lgEsc(others[0].display_name||'Member'):others.length?'Everyone else':'')+'</span></div>'
    +m.races.map(function(r){
      const t=_rcRaceTime(r);
      return'<div class="nu-lm-r'+(r===(todo[0]||next)?' on':'')+'"><span class="nu-lm-tm">'+_lgEsc(t)+'</span>'+_lmCell(l,_lmPickIn(l,uid,course,t),r,course,true)
        +(two?_lmCell(l,_lmPickIn(l,others[0].user_id,course,t),r,course,false):others.length?_lmOthers(l,others,r,course):'<span></span>')+'</div>';
    }).join('')
    +(todo.length||!open.length?'':'<div class="nu-lgp-msg">That\u2019s all your picks in. Tap one to change it'+(l.hide_picks&&others.length?', until everyone has picked in that race':'')+'.</div>');
}

// ── Picking, race by race ──
let _lm={league:'',day:'',course:'',time:'',horse:'',typed:'',busy:false,err:''};
function lmOpen(course,time){
  const l=_lgCurrent;if(!l)return;
  const mine=_lmPickIn(l,_lgUid(),course,time);
  if(mine&&_lmLocked(l,course,time)){_lgToast('Everyone has picked in that race, so only the price can change');_nuPkPriceSheet(mine.id);return;}
  _lm={league:l.id,day:_lgToday(),course:course,time:time,horse:mine?mine.horse:'',typed:mine?_lgPriceWord(mine):'',busy:false,err:''};
  _lgView='pick';lgRender();_skTop();
}
function _lmRace(){const m=_lmMeeting(_lm.course);return m&&m.races.find(function(r){return timeToMins(_rcRaceTime(r),m.course)===timeToMins(_lm.time,m.course);});}
function _lmRunners(){const r=_lmRace();return r?_nuPkRunners(r):[];}
// The next race still wanting a pick: later ones first, then any missed earlier
function _lmNext(l){
  const m=_lmMeeting(_lm.course);if(!m)return null;
  const todo=_lmToPick(l,m).filter(function(r){return timeToMins(_rcRaceTime(r),m.course)!==timeToMins(_lm.time,m.course);});
  return todo.find(function(r){return timeToMins(_rcRaceTime(r),m.course)>timeToMins(_lm.time,m.course);})||todo[0]||null;
}
function lmBack(){_lgView='detail';_lgDetailTab='today';lgRender();_skTop();}
function lmChoose(course){
  const m=_lmMeeting(course),r=m&&_lmOpenRaces(m)[0];
  if(r)lmOpen(m.course,_rcRaceTime(r));
}
// "Make your pick" for one of these leagues
function _lmRenderPick(el){
  const l=_lgCurrent,here=_lm.league===l.id&&_lm.day===_lgToday()&&_lm.course,set=_lmCourse(l);
  const back=function(t,on){return'<button type="button" class="nu-lg-back" onclick="'+on+'"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'+_lgEsc(t)+'</button>';};
  const say=function(t){el.innerHTML=back(l.name,'lmBack()')+'<h1 class="nu-pk-title">Make your picks</h1><div class="nu-empty-txt">'+t+'</div>';};
  if(!_nuPkCards()){
    if(!_nuPk.asked||_nuPk.day!==_lgToday()){_nuPk.day=_lgToday();_nuPkLoad();}
    say(_nuPk.failed?'Couldn\u2019t load today\u2019s races.':'Loading today\u2019s races\u2026');return;
  }
  if(!_lgPickDayAllowed(l)){say('No picks today. This league has '+_nuLgPickDaysPhrase(l)+'.');return;}
  // Straight to the next race wanting a pick, once there's a meeting
  if(set&&(!here||!_lmSameCourse(_lm.course,set))){
    const m=_lmMeeting(set),r=m&&(_lmToPick(l,m)[0]||_lmOpenRaces(m)[0]);
    if(r){_lm.league='';lmOpen(m.course,_rcRaceTime(r));return;}
    say('The races at '+_lgEsc(_lmShort(set))+' have all gone off.');return;
  }
  if(!here){
    const list=_nuPkMeetings();
    if(!list.length){say(_nuPkShutText());return;}
    el.innerHTML=back(l.name,'lmBack()')+'<h1 class="nu-pk-title">Choose a meeting</h1><div class="nu-lm-note">Your first pick there makes it today\u2019s meeting for everyone.</div><div class="nu-pk-all">'+list.map(function(m){
      const o=_lmOpenRaces(m);
      return'<button type="button" class="nu-race-row nu-race-link" data-course="'+_lgEsc(m.course)+'" onclick="lmChoose(this.dataset.course)"><span class="nu-race-time">'+_lgEsc(_rcRaceTime(o[0]))+'</span><span style="flex:1;min-width:0;text-align:left;"><span class="nu-race-name" style="display:block;color:#fff;font-size:17px;font-weight:700;">'+_lgEsc(_lmShort(m.course))+'</span><span class="nu-race-course" style="display:block;font-size:14px;">'+_lgPlural(o.length,'race')+(o.length<m.races.length?' left':'')+'</span></span></button>';
    }).join('')+'</div>';
    return;
  }
  const m=_lmMeeting(_lm.course),race=_lmRace();
  if(!race){_lm.league='';say('That race isn\u2019t on today\u2019s card any more.');return;}
  const c=m.course,uid=_lgUid(),open=_nuPkOpen(race,c),n=m.races.indexOf(race)+1,next=_lmNext(l),runners=_lmRunners();
  const others=(_lgMembers[l.id]||[]).filter(function(x){return x.user_id!==uid;}),mine=_lmPickIn(l,uid,c,_lm.time);
  const theirs=others.map(function(o){return{o:o,p:_lmPickIn(l,o.user_id,c,_lm.time)};}).filter(function(x){return x.p;});
  // Back from the Knockout: its winner is ready to go
  if(!_lm.horse){
    const ko=mine?mine.horse:pkFor(_lgToday(),c,_rcRaceTime(race));
    if(ko&&runners.some(function(r){return _lgSameHorse(_rcSlName(r),ko);})){_lm.horse=ko;if(mine)_lm.typed=_lgPriceWord(mine);}
  }
  let note='';
  if(others.length===1)note=!theirs.length?_lgEsc(others[0].display_name||'Member')+' hasn\u2019t picked in this race yet.':theirs[0].p.hidden?_lgEsc(others[0].display_name||'Member')+' has picked in this race. You\u2019ll see it once you have.':_lgEsc(others[0].display_name||'Member')+' picked '+_lgEsc(theirs[0].p.horse)+'.';
  else if(others.length)note=theirs.length?theirs.length+' of the other '+others.length+' have picked in this race.':'Nobody else has picked in this race yet.';
  const head=back(l.name,'lmBack()')+'<div class="nu-lm-top"><h1 class="nu-pk-title">'+_lgEsc(_rcRaceTime(race)+' '+_lmShort(c))+'</h1><span>'+n+' of '+m.races.length+'</span></div>'
    +'<div class="nu-lm-dots" aria-hidden="true">'+m.races.map(function(r){return'<i class="'+(r===race?'c':_lmPickIn(l,uid,c,_rcRaceTime(r))?'d':'')+'"></i>';}).join('')+'</div>';
  if(!open){el.innerHTML=head+'<div class="nu-empty-txt">'+(_rcIsAbandoned(race)?'This race has been abandoned.':'This race has gone off.')+'</div>'+(next?'<button type="button" class="nu-btn nu-btn-solid-accent" onclick="lmSkip()">Go to '+_lgEsc(_rcRaceTime(next))+'</button>':'');return;}
  el.innerHTML=head
    +'<div class="nu-lm-top mid"><span>'+_lgEsc(race.race_name||race.name||'Race')+'<br>'+_lgEsc(_rcCardFacts(race))+'</span>'+(runners.length>1?'<button type="button" class="nu-btn nu-lm-ko" onclick="lmKnockout()">Knockout</button>':'')+'</div>'
    +(runners.length?'<div class="nu-pk-card nu-lm-card">'+runners.map(function(r,i){
      const name=_rcSlName(r),on=_lgSameHorse(name,_lm.horse),p=_nuPkStartPrice(name),silk=_rcSilkSrc(r);
      const row='<button type="button" class="nu-lm-run" aria-pressed="'+on+'" onclick="lmTap('+i+')">'+(silk?'<img src="'+silk+'" alt="" loading="lazy" onerror="this.outerHTML=\'<span class=&quot;nu-pk-no&quot;>'+_lgEsc(String(r.number||'').replace(/\D/g,''))+'</span>\'">':'<span class="nu-pk-no">'+_lgEsc(String(r.number||''))+'</span>')
        +'<span class="t"><strong>'+_lgEsc(name)+'</strong><span>'+_lgEsc([fmtJockey(r.jockey||''),r.trainer].filter(Boolean).join(', '))+'</span></span><b>'+_lgEsc(p?p.text:'')+'</b></button>';
      if(!on)return row;
      const wins=l.scoring==='wins';
      return'<div class="nu-lm-sel">'+row+'<div class="nu-lm-say">'+_lgEsc(rcSay(r,runners))+'</div><div class="nu-lm-go"><input id="nu-lm-price" type="text" autocomplete="off" autocapitalize="off" enterkeyhint="done" maxlength="9" aria-label="Price you can get now" placeholder="'+(wins?'Price':'9/2')+'" value="'+_lgEsc(_lm.typed||(p?p.text:''))+'" oninput="_lm.typed=this.value;_lm.err=\'\'">'
        +'<button type="button" class="nu-btn nu-btn-dark" id="nu-lm-save" onclick="lmSave()">'+(_lm.busy?'Saving\u2026':next?'Pick and go to '+_lgEsc(_rcRaceTime(next)):mine?'Save':'Pick and finish')+'</button></div>'
        +'<div class="nu-lm-hint" role="status">'+_lgEsc(_lm.err||(!_lm.typed&&p&&p.fc?'That\u2019s the forecast. Change it to the price you can get.':''))+'</div></div>';
    }).join('')+'</div>':'<div class="nu-empty-txt">No runners listed yet.</div>')
    +'<div class="nu-lm-note">'+note+(next?' <button type="button" onclick="lmSkip()">Skip this race</button>':'')+'</div>';
  // Prices arrive a moment after the card
  if(_tdPrices.day!==td()&&!_lm.asked){_lm.asked=true;_nuPkPrices().then(function(){if(_lgView==='pick'&&!_lm.typed&&(document.activeElement||{}).id!=='nu-lm-price')lgRender();});}
}
function lmTap(i){
  const r=_lmRunners()[i];if(!r||_lm.busy)return;
  const s=_rcScroller(),y=s.scrollTop,name=_rcSlName(r);
  if(_lgSameHorse(name,_lm.horse))return;
  _lm.horse=name;_lm.typed='';_lm.err='';_lm.bare=false;
  lgRender();s.scrollTop=y;
  const b=document.getElementById('nu-lm-save');if(b)b.scrollIntoView({block:'nearest'});
}
function lmSkip(){
  const n=_lmNext(_lgCurrent);
  if(n)lmOpen(_lm.course,_rcRaceTime(n));else lmBack();
}
function lmKnockout(){
  const c=_lm.course,t=_lm.time;
  _rcSeeRace(c,t,'');
  setTimeout(function(){
    const key=Object.keys(rcSwRacesByMeeting).find(function(k){return _lmSameCourse(k,c);}),i=key?rcSwRacesByMeeting[key].findIndex(function(r){return timeToMins(_rcRaceTime(r),key)===timeToMins(t,key);}):-1;
    if(i>-1)rcKoOpen(key,i);
  },150);
}
async function lmSave(){
  const l=_lgCurrent,s=_lm;if(!l||s.busy||!s.horse)return;
  const box=document.getElementById('nu-lm-price'),p=_lgParseOdds(box?box.value:'');
  const fail=function(t){s.busy=false;s.err=t;s.typed=box?box.value:s.typed;if(_lm===s&&_lgView==='pick')lgRender();else _lgToast(t);};
  if(p===false){fail('That isn\u2019t a price. Type it like 5/1, evens or 6.0');return;}
  if(!p&&l.scoring!=='wins'&&!s.bare){s.bare=true;fail('A winner with no price scores nothing. Tap again to pick without one.');return;}
  if(_lgIsOff(s.time,s.course)){fail('That race has just gone off, so it\u2019s too late to pick.');return;}
  s.busy=true;document.getElementById('nu-lm-save').textContent='Saving\u2026';
  try{
    await _lgSavePick(l.id,{horse:s.horse,course:s.course,time:s.time},p,_lmPickIn(l,_lgUid(),s.course,s.time));
  }catch(e){
    if(e.meeting){_lgToast(e.message);_lm.league='';if(_lgView==='pick')lmBack();return;}
    const why=/already have a pick/.test(e.message)?'You already have a pick in that race.':/are locked/.test(e.message)?'Everyone has picked in that race, so the picks are locked.':/gone off/.test(e.message)?'That race has gone off, so it\u2019s too late to pick.':'';
    fail(why||'Couldn\u2019t save your pick. Check your connection and try again.');return;
  }
  s.busy=false;
  if(l.hide_picks)await lgLoadDetail(l.id); // theirs can be read now
  renderToday();
  _lgToast('Picked '+s.horse);
  if(_lm!==s||_lgView!=='pick')return;
  const n=_lmNext(l);
  if(n)lmOpen(s.course,_rcRaceTime(n));else lmBack();
}
