// ─── INSIDE A LEAGUE (new design): Today, Table, Results and a player's page ──
// Reads what leagues.js has loaded (_lgMembers, _lgPicks) and draws
// it. Every pick since the league began is there (lgLoadDetail).
// Everything worked out about money comes from _lgCalcScore: the saved `returns`
// includes the stake, so never show that.

let _lgPeriod='all';     // the table: 'all' or 'month'
let _lgPlayer=null;      // whose page is open
let _lgDaysShown=14;     // how many days of results
let _lgDayOpen={};       // long days opened up
let _lgPlayerAll=false;

function _lgPlural(n,w){return n+' '+w+(n===1?'':'s');}
function _lgAnd(names){return names.length<2?names.join(''):names.slice(0,-1).join(', ')+' and '+names[names.length-1];}
function _lgNameOf(members,userId){const m=members.find(function(x){return x.user_id===userId;});return m&&m.display_name||'Member';}
function _lgSettled(p){return p.result==='win'||p.result==='loss';}
// With the year once it isn't this one
function _lgDayWord(d,short){
  const o=short?{day:'numeric',month:'short'}:{weekday:'long',day:'numeric',month:'long'};
  if(d.slice(0,4)!==_lgToday().slice(0,4))o.year=short?'2-digit':'numeric';
  return new Date(d.slice(0,10)+'T12:00:00').toLocaleDateString('en-GB',o);
}

// ── One pick ──
// Its price can be put right by its owner until the off, and by whoever runs
// the league at any time
function _lgCanPrice(l,p){return !p.hidden&&(l.created_by===_lgUid()||(p.user_id===_lgUid()&&_lgPickOpen(p)));}
function _lgPriceWord(p){return p.odds?String(p.odds_display||p.odds):'';}
// What it made, or what it is
function _lgMade(l,p){
  if(p.result==='void')return'Void';
  if(p.result==='loss')return l.scoring==='wins'?'Lost':fmt(-1);
  if(p.result==='win')return l.scoring==='wins'||!p.odds?'Won':fmt(_lgCalcScore([p],l.scoring).score);
  return'';
}
function _lgWhere(p){return[clock24(p.race_time,p.course),p.course].filter(Boolean).join(' ');}
function _lgState(p){
  if(_lgCalledOff(p))return'Abandoned';
  if(p.result==='win')return'Won';
  if(p.result==='loss')return'Lost';
  if(p.result==='void')return'Didn\u2019t run';
  if(p.pick_date<_lgToday())return'No result found';
  if(!_lgPickOpen(p))return'Waiting for the result';
  const n=new Date(),m=timeToMins(p.race_time,p.course)-n.getHours()*60-n.getMinutes();
  return m>0&&m<=60?'Off in '+m+' min':'Still to run';
}
// The figure on the right of a pick: a button where the price can be changed
function _lgFigure(l,p,today){
  const made=_lgMade(l,p),price=_lgPriceWord(p),big=made||price,can=_lgCanPrice(l,p);
  const gone=_lgCalledOff(p),dim=p.result==='loss'||p.result==='void'||gone?' dim':'';
  const ask=can&&!gone&&!price&&p.result!=='loss'&&p.result!=='void'&&l.scoring!=='wins';
  const sub=today?_lgState(p):'';
  const inner=(big?'<b class="'+dim.trim()+'">'+_lgEsc(big)+'</b>':'')+(ask?'<em>Add price</em>':'')+(sub?'<small>'+sub+'</small>':'');
  return can&&!gone&&(price||ask)
    ?'<button type="button" class="nu-lgp-fig edit" onclick="lgShowOddsEdit(\''+p.id+'\')" aria-label="'+(price?'Change the price, '+_lgEsc(price):'Add a price')+' for '+_lgEsc(p.horse)+(made?'. '+_lgEsc(made):'')+'">'+inner+'</button>'
    :'<span class="nu-lgp-fig">'+inner+'</span>';
}

// ── Second or third ──
// A beaten pick that was 2nd or 3rd says so. The pick itself only knows it lost,
// so the place comes from today's results, else from the day's race record
const _lgPos={},_lgPosQ=[];
let _lgPosBusy=false;
function _lgPlaceOf(p){
  if(p.result!=='loss'||!p.horse)return 0;
  const key=_rcTmwKey(p.horse),d=p.pick_date,today=d===_lgToday();
  if(today){
    const race=_rcResults().find(function(x){return _rcValNormCourse(x.course||x.venue||'')===_rcValNormCourse(p.course||'')&&Math.abs(timeToMins(_rcResTime(x),p.course)-timeToMins(p.race_time,p.course))<=5;});
    const me=race&&(race.runners||[]).find(function(x){return _rcTmwKey(x.horse||x.name)===key;});
    if(me&&parseInt(me.position)>0)return parseInt(me.position);
  }
  const k=_lgPos[d];
  if(k&&k.by[key])return k.by[key];
  if((!k||today&&Date.now()-k.at>180000)&&d>=_rcDayPlus(-RC_PAST_DAYS)&&!_lgPosQ.includes(d)){_lgPosQ.push(d);setTimeout(_lgPosLoad,0);}
  return 0;
}
async function _lgPosLoad(){
  if(_lgPosBusy)return;
  _lgPosBusy=true;
  let found=false;
  while(_lgPosQ.length){
    const d=_lgPosQ[0],by={};
    try{
      const data=await _rcFetchDayPreview(d);
      ((data&&data.races)||[]).forEach(function(x){(x.runners||[]).forEach(function(h){if(+h.finish_pos)by[_rcTmwKey(h.horse)]=+h.finish_pos;});});
    }catch(e){} // the pick still says it lost
    if(Object.keys(by).length)found=true;
    _lgPos[d]={at:Date.now(),by:by};
    _lgPosQ.shift();
  }
  _lgPosBusy=false;
  if(!found||!['detail','player'].includes(_lgView)||CARDS[cur].id!=='leagues'||document.querySelector('.nu-ll-sheet,#nu-pk-sheet')||/INPUT/.test((document.activeElement||{}).tagName||''))return;
  const box=_rcScroller(),y=box.scrollTop;
  lgRender();
  box.scrollTop=y;
}
function _lgPlTag(p){const n=_lgPlaceOf(p);return n===2||n===3?' <i class="nu-lg-pl">'+ordinal(n)+'</i>':'';}
// "Zaffiro [3rd] 13:15 Southwell" for the rows that say it all on one line
function _lgHorseAnd(p,rest){rest=rest.filter(Boolean).join(', ');const t=_lgPlTag(p);return _lgEsc(p.horse)+t+(rest?(t?' ':', ')+_lgEsc(rest):'');}

// ── The order ──
// Level players share a place, and anyone with no results yet goes last with no
// place (0). picks: only the ones that count
function _lgOrder(l,members,picks){
  const by={};
  picks.forEach(function(p){(by[p.user_id]=by[p.user_id]||[]).push(p);});
  const rows=members.map(function(m){
    const mine=by[m.user_id]||[],s=_lgCalcScore(mine,l.scoring);
    return{m:m,s:s,v:l.scoring==='wins'?s.wins:s.score,form:_nuLgForm(mine),isMe:m.user_id===_lgUid()};
  }).sort(function(a,b){return!a.s.settled-!b.s.settled||b.v-a.v||b.s.wins-a.s.wins||a.s.settled-b.s.settled;});
  rows.forEach(function(r){
    const ranked=rows.filter(function(x){return x.s.settled;});
    r.place=r.s.settled?1+ranked.filter(function(x){return x.v>r.v;}).length:0;
    r.level=!!r.place&&ranked.some(function(x){return x!==r&&x.v===r.v;});
  });
  return rows;
}
// The last day with a result, and where everyone stood before it
function _lgBefore(l,members,picks){
  const days=picks.filter(_lgSettled).map(function(p){return p.pick_date;}).sort(),last=days[days.length-1];
  const old=picks.filter(function(p){return p.pick_date<last;});
  if(!last||!old.some(_lgSettled))return null;
  const place={};
  _lgOrder(l,members,old).forEach(function(r){place[r.m.user_id]=r.place;});
  return{day:last,place:place};
}

// ── Table ──
// "A winner at 7/2 or bigger": the shortest usual price that covers it
const _LG_PRICES=['1/5','1/4','1/3','2/5','1/2','4/7','4/6','4/5','Evens','6/5','5/4','6/4','7/4','2/1','9/4','5/2','3/1','7/2','4/1','9/2','5/1','6/1','7/1','8/1','9/1','10/1','12/1','14/1','16/1','20/1','25/1','33/1','40/1','50/1','66/1','100/1'];
function _lgPriceFor(profit){
  return _LG_PRICES.find(function(t){const f=t.split('/');return(t==='Evens'?1:f[0]/f[1])>=profit-0.001;})||'';
}
function _lgCatch(rows){
  const me=rows.find(function(r){return r.isMe;}),top=rows[0];
  if(!me||me.place===1||!top||!top.place)return'';
  // Not started yet: count from nothing
  if(top.v<=me.v)return'';
  const n=Math.round((top.v-me.v)*100)/100,who=_lgEsc(top.m.display_name||'the leader');
  if(_lgCurrent.scoring==='wins')return _lgPlural(n,'more winner')+' would catch '+who+'.';
  const at=_lgPriceFor(n);
  return fp(n)+' to catch '+who+'.'+(at?' A winner at '+at+' or bigger would do it.':'');
}
function _nuLgTableTab(l,members,picks,ended){
  const month=_lgToday().slice(0,7),inMonth=picks.filter(function(p){return p.pick_date.slice(0,7)===month;});
  const both=!ended&&inMonth.some(_lgSettled)&&picks.some(function(p){return _lgSettled(p)&&p.pick_date.slice(0,7)!==month;});
  const use=both&&_lgPeriod==='month'?inMonth:picks;
  const rows=_lgOrder(l,members,use),was=ended?null:_lgBefore(l,members,use);
  let h='';
  if(both)h+='<div class="nu-lgp-chips" role="group" aria-label="Which picks count">'+[['all','Overall'],['month','This month']].map(function(c){
    return'<button type="button" aria-pressed="'+(_lgPeriod===c[0])+'" onclick="_lgPeriod=\''+c[0]+'\';lgRender()">'+c[1]+'</button>';}).join('')+'</div>';
  h+=rows.map(function(r){
    const silk=skFor(r.m.user_id,42),old=was&&was.place[r.m.user_id],up=old&&r.place?old-r.place:0;
    return'<button type="button" class="nu-lg-row nu-lgp-tr'+(r.isMe?' me':'')+'" onclick="lgOpenPlayer(\''+r.m.user_id+'\')">'
      +'<span class="nu-lg-row-pos">'+(r.place?r.place+(r.level?'<span aria-hidden="true">=</span>':''):'<span aria-hidden="true">\u2013</span>')+'</span>'
      +(was?'<span class="nu-lgp-mv"><span aria-hidden="true">'+(up>0?'\u25b2':up<0?'\u25bc':old&&r.place?'\u2013':'')+(up?'<i>'+Math.abs(up)+'</i>':'')+'</span><span class="nu-sr">'+(up?(up>0?'up ':'down ')+Math.abs(up)+', ':old&&r.place?'no change, ':'')+'</span></span>':'')
      +silk
      +'<span class="nu-lg-row-info"><span class="nu-lg-row-name">'+_lgEsc(r.m.display_name||'Member')+(r.isMe?' (you)':'')+'</span>'
        +'<span class="nu-lg-row-sub">'+(r.s.settled?_lgPlural(r.s.wins,'winner')+' from '+r.s.settled:'No results yet')+'</span>'+_nuLgFormHtml(r.form)+'</span>'
      +'<span class="nu-lg-row-score">'+(!r.place?'':l.scoring==='wins'?r.s.wins:fmt(r.s.score))+'</span>'
      +'<svg class="nu-lgp-go" width="9" height="16" viewBox="0 0 9 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5L8 8l-6.5 6.5"/></svg></button>';
  }).join('');
  const notes=[];
  if(!ended&&use===picks){const c=_lgCatch(rows);if(c)notes.push(c);}
  if(was&&rows.some(function(r){const o=was.place[r.m.user_id];return o&&r.place&&o!==r.place;}))notes.push('Arrows show who moved on '+_lgDayWord(was.day)+'.');
  if(notes.length)h+='<div class="nu-lg-would">'+notes.join(' ')+'</div>';
  if(!_skMine())h+=skCard();
  if(rows.some(function(r){return r.s.settled;}))h+='<button type="button" class="nu-btn nu-btn-outline nu-lgp-share" onclick="lgShareTable(\''+l.id+'\')">Share the table</button>';
  if(!l.is_community&&!ended)h+=_nuLgInviteCard(l);
  return h;
}

// ── Today ──
// What a win would do for you, from the table as it stands
function _lgIfWins(l,members,picks,p){
  if(members.length<2||(l.scoring!=='wins'&&!p.odds))return'';
  const now=_lgOrder(l,members,picks).find(function(r){return r.isMe;});
  const then=_lgOrder(l,members,picks.map(function(x){return x.id===p.id?Object.assign({},x,{result:'win'}):x;})).find(function(r){return r.isMe;});
  if(!now||!then)return'';
  if(then.place===1)return then.level?'A win takes you level at the top':now.place===1&&!now.level?'A win keeps you top of the table':'A win takes you top of the table';
  return!now.place||then.place<now.place?'A win takes you up to '+ordinal(then.place):l.scoring==='wins'?'':'A win takes you to '+fmt(then.s.score);
}
function _lgMyTicket(l,members,picks,mine,st,ended){
  const silk=function(){return skFor(_lgUid(),50);};
  if(!mine.length){
    if(st.off)return'<div class="nu-lgp-msg">'+st.off+(st.shut?'':'.')+'</div>';
    const first=_nuNextRaceOffTime();
    return'<div class="nu-lgp-tk"><div class="r">'+silk()+'<div class="t"><strong>No pick yet</strong><span>'+(first?'Next race is '+first:'Pick from today\u2019s races')+'</span></div></div>'
      +'<button type="button" class="nu-btn nu-btn-dark" onclick="lgShowPick()">Make your pick</button></div>';
  }
  const open=mine.filter(function(p){return _lgPickOpen(p)&&!_lgCalledOff(p);});
  let h='<div class="nu-lgp-tk">'+mine.map(function(p,i){
    const live=_lgPickOpen(p);
    return'<div class="r'+(i?' next':'')+'">'+silk()+'<div class="t">'+(i?'':'<small>Your pick'+(mine.length>1?'s':'')+'</small>')+'<strong>'+_lgEsc(p.horse)+_lgPlTag(p)+'</strong><span>'+_lgEsc(_lgWhere(p))+'</span>'
      +(live&&!ended?(st.swap&&st.swap.id===p.id?'<button type="button" class="act" onclick="lgShowPick()">Change horse</button>':'<button type="button" class="act" onclick="lgRemovePick(\''+p.id+'\',\''+l.id+'\')" aria-label="Remove '+_lgEsc(p.horse)+'">Remove</button>'):'')
      +'</div>'+_lgFigure(l,p,true)+'</div>';
  }).join('');
  const need=open.filter(function(p){return _lgNeedsPrice(l,p);});
  const say=!need.length&&open.length===1?_lgIfWins(l,members,picks,open[0]):'';
  if(need.length)h+='<div class="say">'+_lgNeedsPriceTxt(need)+'</div><button type="button" class="nu-btn nu-btn-dark" onclick="lgPrices(\''+l.id+'\')">'+(need.length>1?'Add the prices':'Add the price')+'</button>';
  return h+(say?'<div class="say">'+say+'</div>':'')+_lgGoneSay(mine)+'</div>'
    +(!st.off&&!st.swap?'<button type="button" class="nu-btn nu-btn-outline nu-lgp-more" onclick="lgShowPick()">Add another pick</button>':'');
}
function _lgGoneSay(mine){return mine.some(_lgCalledOff)?'<div class="say">Abandoned races don\u2019t count for or against you.</div>':'';}
// ── More than one pick each ──
// A day where someone has two or more picks. Two players: race by race, as
// they're racing each other. More than that: a card for each player.
let _lgManyOpen={};      // whose picks are opened up today
let _lgEditing=false;    // Remove showing beside your own picks
function _lgIsMany(list){const n={};return list.some(function(p){return(n[p.user_id]=(n[p.user_id]||0)+1)>1;});}
function _lgByTime(a,b){return timeToMins(a.race_time,a.course)-timeToMins(b.race_time,b.course);}
function _lgOf(list,u){return list.filter(function(p){return p.user_id===u;}).sort(_lgByTime);}
function _lgDone(p){return _lgSettled(p)||p.result==='void'||_lgCalledOff(p);}
function _lgIsTwo(members,list){return members.length===2&&list.every(function(p){return members.some(function(m){return m.user_id===p.user_id;});});}
// A player's day: the figure, and it in words
function _lgDaySum(l,mine){
  const s=_lgCalcScore(mine,l.scoring),left=mine.filter(function(p){return!_lgDone(p)&&p.pick_date===_lgToday();}).length,gone=mine.filter(_lgCalledOff).length;
  return{v:l.scoring==='wins'?s.wins:s.score,fig:!s.settled?'':l.scoring==='wins'?_lgPlural(s.wins,'win'):Math.abs(s.score)<.005?'£0':fmt(s.score),
    won:s.wins?_lgPlural(s.wins,'winner'):'No winners',settled:s.settled,left:left,
    say:!mine.length?'No picks yet':!s.settled?_lgPlural(mine.length,'pick')+(gone&&gone===mine.length?(gone>1?', all abandoned':', abandoned'):gone?', '+gone+' abandoned':left?', none finished':''):(s.wins?_lgPlural(s.wins,'winner'):'No winners')+' from '+s.settled+(left?', '+left+' to come':'')+(gone?', '+gone+' abandoned':'')};
}
function _lgYouOr(members,u){return u===_lgUid()?'You':_lgEsc(_lgNameOf(members,u));}
function _lgManyWord(p){return _lgCalledOff(p)?'Abandoned':p.result==='void'?'Didn\u2019t run':_lgSettled(p)?_lgEsc(_lgPriceWord(p)):_lgState(p);}
function _lgRemoveBtn(l,p){return _lgEditing&&p.user_id===_lgUid()&&_lgPickOpen(p)?'<button type="button" class="act" onclick="lgRemovePick(\''+p.id+'\',\''+l.id+'\')" aria-label="Remove '+_lgEsc(p.horse)+'">Remove</button>':'';}
// One player's picks, a line each
function _lgLines(l,list){
  const courses=new Set(list.map(function(p){return p.course;})).size>1;
  return list.map(function(p){
    const w=_lgManyWord(p);
    return'<div class="nu-lgp-ln"><span class="tm">'+_lgEsc(clock24(p.race_time,p.course)||'')+'</span><div class="h"><strong>'+_lgEsc(p.horse)+_lgPlTag(p)+'</strong>'+(w?' <small>'+w+'</small>':'')+(courses&&p.course?'<small class="c">'+_lgEsc(p.course)+'</small>':'')+_lgRemoveBtn(l,p)+'</div>'+_lgFigure(l,p,false)+'</div>';
  }).join('');
}
// Race by race, whoever picked in it. Still to come first
function _lgRaces(l,members,list){
  const by={},uid=_lgUid();
  list.slice().sort(_lgByTime).forEach(function(p){const k=_lgWhere(p).toLowerCase();(by[k]=by[k]||[]).push(p);});
  const races=Object.keys(by).map(function(k){return by[k].sort(function(a,b){return(b.user_id===uid)-(a.user_id===uid);});});
  const over=function(r){return r.every(_lgDone);};
  return races.filter(function(r){return!over(r);}).concat(races.filter(over)).map(function(r){
    const a=r[0],b=r[1],same=r.length===2&&a.user_id!==b.user_id&&_lgSameHorse(a.horse,b.horse);
    const wait=r.find(function(p){return!_lgDone(p);}),off=r.every(_lgCalledOff);
    // One line for the two of you, unless your prices make it worth different amounts
    const one=same&&(_lgPriceWord(a)===_lgPriceWord(b)&&!!a.odds||a.result==='loss'&&b.result==='loss'||l.scoring==='wins');
    return'<div class="nu-lgp-race"><div class="x"><span>'+_lgEsc(_lgWhere(a))+'</span>'+'<span>'+[same?'Both on it':'',wait?_lgState(wait):off?'Abandoned':''].filter(Boolean).join('. ')+'</span>'+'</div>'+(one?[a]:r).map(function(p){
      const who=one?r:[p],w=!_lgDone(p)||off||one&&_lgPriceWord(a)!==_lgPriceWord(b)?'':_lgManyWord(p);
      const names=who.map(function(x){return _lgYouOr(members,x.user_id);}).join(' and ');
      return'<div class="nu-lgp-ln"><span class="s">'+who.map(function(x){return skFor(x.user_id,28);}).join('')+'</span><div class="h">'+(_skOk?'<span class="nu-sr">'+names+': </span>':'<small class="c">'+names+'</small>')+'<strong>'+_lgEsc(p.horse)+_lgPlTag(p)+'</strong>'+(w?' <small>'+w+'</small>':'')+_lgRemoveBtn(l,p)+'</div>'+_lgFigure(l,p,false)+'</div>';
    }).join('')+'</div>';
  }).join('');
}
function _lgManyHead(l,members,u,mine,n){
  const s=_lgDaySum(l,mine);
  return'<div class="nu-lgp-mh">'+skFor(u,n)+'<div class="t"><strong>'+_lgYouOr(members,u)+'</strong><span>'+s.say+'</span></div>'+(s.fig?'<b>'+s.fig+'</b>':'')+'</div>';
}
function _lgManyToday(l,members,list,st){
  const uid=_lgUid(),mine=_lgOf(list,uid),open=mine.filter(_lgPickOpen);
  if(!open.length)_lgEditing=false;
  const need=open.filter(function(p){return _lgNeedsPrice(l,p);}),on=open.filter(function(p){return!_lgCalledOff(p);}),say=!need.length&&on.length===1?_lgIfWins(l,members,_lgPicks[l.id]||[],on[0]):'';
  const tell=(need.length?'<div class="say">'+_lgNeedsPriceTxt(need)+'</div><button type="button" class="nu-btn nu-btn-dark" onclick="lgPrices(\''+l.id+'\')">'+(need.length>1?'Add the prices':'Add the price')+'</button>':'')+(say?'<div class="say">'+say+'</div>':'')+_lgGoneSay(mine);
  const edit=open.length?'<button type="button" class="nu-lgp-all" aria-pressed="'+_lgEditing+'" onclick="_lgEditing=!_lgEditing;lgRender()">'+(_lgEditing?'Done':'Remove a pick')+'</button>':'';
  const more=mine.length&&!st.off?'<button type="button" class="nu-btn nu-btn-outline nu-lgp-more" onclick="lgShowPick()">Add another pick</button>':'';
  const none=mine.length?'':_lgMyTicket(l,members,_lgPicks[l.id]||[],[],st,false);
  const others=members.map(function(m){return m.user_id;}).filter(function(u){return u!==uid;});
  if(_lgIsTwo(members,list)){
    return none+'<div class="nu-lgp-many">'+'<div class="two">'+[uid].concat(others).map(function(u){
      const s=_lgDaySum(l,_lgOf(list,u));
      return'<div>'+skFor(u,40)+'<div><b>'+(s.fig||'\u2013')+'</b><span>'+_lgYouOr(members,u)+'</span></div></div>';
    }).join('')+'</div>'+tell+edit+'</div>'+_lgRaces(l,members,list)+more;
  }
  const rest=others.filter(function(u){return _lgOf(list,u).length;}).map(function(u){return{u:u,p:_lgOf(list,u)};})
    .sort(function(a,b){return _lgDaySum(l,b.p).v-_lgDaySum(l,a.p).v||_lgNameOf(members,a.u).localeCompare(_lgNameOf(members,b.u));});
  return none+(mine.length?'<div class="nu-lgp-many">'+_lgManyHead(l,members,uid,mine,46)+_lgLines(l,mine)+tell+edit+'</div>'+more:'')
    +(rest.length?'<h2 class="nu-lgp-h">Everyone else, best day first</h2>':'')+rest.map(function(o){
      const on=!!_lgManyOpen[o.u],one=o.p.length===1;
      return'<div class="nu-lgp-many">'+_lgManyHead(l,members,o.u,o.p,40)+(on||one?_lgLines(l,o.p):'')
        +(one?'':'<button type="button" class="nu-lgp-all" aria-expanded="'+on+'" onclick="_lgManyOpen[\''+_lgJs(o.u)+'\']='+!on+';lgRender()">'+(on?'Hide picks':'Show '+o.p.length+' picks')+'</button>')+'</div>';
    }).join('');
}
// The same for a day that's over, inside its card
function _lgManyDay(l,members,day){
  const on=!!_lgDayOpen[day.d],two=_lgIsTwo(members,day.list),who=[...new Set(day.list.map(function(p){return p.user_id;}))];
  const rows=who.map(function(u){return{u:u,p:_lgOf(day.list,u)};}).sort(function(a,b){return _lgDaySum(l,b.p).v-_lgDaySum(l,a.p).v;});
  return rows.map(function(o){return _lgManyHead(l,members,o.u,o.p,34)+(on&&!two?_lgLines(l,o.p):'');}).join('')
    +(on&&two?_lgRaces(l,members,day.list):'')
    +'<button type="button" class="nu-lgp-all" aria-expanded="'+on+'" onclick="_lgDayOpen[\''+day.d+'\']='+!on+';lgRender()">'+(on?'Hide picks':'Show all '+day.list.length+' picks')+'</button>';
}

function _nuLgTodayTab(l,members,picks,ended){
  const uid=_lgUid(),st=_lgPickState(l),today=picks.filter(function(p){return p.pick_date===_lgToday();});
  const byTime=function(a,b){return timeToMins(a.race_time,a.course)-timeToMins(b.race_time,b.course);};
  if(ended)return'<div class="nu-lgp-msg">This league has finished. The final table is under Table.</div>';
  if(l.one_meeting)return _lmTodayTab(l,members,st);
  const inIt=today.filter(function(p){return members.some(function(m){return m.user_id===p.user_id;});}),many=_lgIsMany(inIt);
  let h=many?_lgManyToday(l,members,inIt,st):_lgMyTicket(l,members,picks,today.filter(function(p){return p.user_id===uid;}).sort(byTime),st,ended);
  const others=many?[]:today.filter(function(p){return p.user_id!==uid&&members.some(function(m){return m.user_id===p.user_id;});}).sort(byTime);
  if(others.length)h+='<h2 class="nu-lgp-h">Everyone else, by race time</h2>'+others.map(function(p){
    return'<div class="nu-lgp-row"><div class="r">'+skFor(p.user_id,38)+'<div class="t"><strong>'+_lgEsc(_lgNameOf(members,p.user_id))+'</strong><span>'+_lgHorseAnd(p,[_lgWhere(p)])+'</span></div>'+_lgFigure(l,p,true)+'</div>'+'</div>';
  }).join('');
  const none=members.filter(function(m){return m.user_id!==uid&&!today.some(function(p){return p.user_id===m.user_id;});});
  const shut=_nuPkShut();
  if(none.length&&_lgPickDayAllowed(l)&&shut!=='none'){
    const names=none.map(function(m){return _lgEsc(m.display_name||'Member');});
    const who=names.length>4?_lgAnd(names.slice(0,3).concat((names.length-3)+' more')):_lgAnd(names);
    h+='<h2 class="nu-lgp-h">'+(shut?'Didn\u2019t pick today':'Still to pick')+'</h2><div class="nu-lgp-wait"><span class="s">'+(_skOk?none.slice(0,3).map(function(m){return skFor(m.user_id,32);}).join(''):'')+'</span><span class="t">'+who+'</span>'
      +(!shut&&!l.is_community?'<button type="button" onclick="lgNudge(\''+l.id+'\')">Nudge</button>':'')+'</div>';
  }
  if(members.length<2&&!l.is_community)h+=_nuLgInviteCard(l);
  return h;
}
// A WhatsApp message ready to send. Nothing goes until you press send there
function lgNudge(leagueId){
  const l=_lgMyLeagues.find(function(x){return x.id===leagueId;});if(!l)return;
  const picked=(_lgPicks[leagueId]||[]).filter(function(p){return p.pick_date===_lgToday();}).map(function(p){return p.user_id;});
  const names=(_lgMembers[leagueId]||[]).filter(function(m){return m.user_id!==_lgUid()&&!picked.includes(m.user_id);}).map(function(m){return m.display_name||'Member';});
  const next=_nuNextRaceOffTime();
  const msg=_lgAnd(names)+(names.length?', we':'We')+' still need your pick in *'+l.name+'* today. 🏇'+(next?' The next race is '+next+'.':'')+'\n'+location.origin+location.pathname.replace(/index\.html$/,'');
  window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank');
}

// ── Results ──
// Days that are over, newest first. Today joins them once it's all settled
function _lgDays(l,members,picks){
  const today=_lgToday(),by={};
  picks.forEach(function(p){(by[p.pick_date]=by[p.pick_date]||[]).push(p);});
  const days=Object.keys(by).filter(function(d){return d<today||(by[d].every(function(p){return(p.result||'pending')!=='pending';})&&(_nuPkShut()==='done'));}).sort();
  let best=0,prev=null,run=0,leader=null;
  const total={};
  return days.map(function(d){
    const list=by[d],who=[...new Set(list.map(function(p){return p.user_id;}))];
    const tot=who.map(function(u){const s=_lgCalcScore(list.filter(function(p){return p.user_id===u;}),l.scoring);return{u:u,v:l.scoring==='wins'?s.wins:s.score,w:s.wins};});
    const winners=tot.filter(function(t){return t.w;}),top=winners.length?Math.max.apply(null,winners.map(function(t){return t.v;})):0;
    const won=top>0?winners.filter(function(t){return t.v===top;}).map(function(t){return t.u;}):[];
    const day={d:d,list:list,won:won,anyWin:winners.length>0,players:who.length,note:''};
    // One line worth saying, the best of these
    const big=list.filter(function(p){return p.result==='win'&&p.odds;}).sort(function(a,b){return b.odds-a.odds;})[0];
    const record=big&&best>0&&+big.odds>best;
    if(big)best=Math.max(best,+big.odds);
    if(list.some(_lgSettled)){
      run=won.length===1&&won[0]===prev?run+1:1;prev=won.length===1?won[0]:null;
    }
    tot.forEach(function(t){total[t.u]=Math.round(((total[t.u]||0)+t.v)*100)/100;});
    const inIt=Object.keys(total).filter(function(u){return members.some(function(m){return m.user_id===u;});}),high=Math.max.apply(null,inIt.map(function(u){return total[u];}).concat(0));
    const tops=high>0?inIt.filter(function(u){return total[u]===high;}):[],first=tops.length===1?tops[0]:null;
    const name=function(u){return u===_lgUid()?'you':_lgNameOf(members,u);},cap=function(s){return s.charAt(0).toUpperCase()+s.slice(1);};
    if(record)day.note='Biggest winner so far, '+_lgPriceWord(big)+(won.includes(big.user_id)?'':' for '+name(big.user_id));
    else if(run>1&&prev)day.note='That\u2019s '+(['','','two','three','four','five','six'][run]||run)+' days in a row';
    else if(first&&leader&&first!==leader)day.note=won.length===1&&won[0]===first?'And went top of the table':cap(name(first))+' went top of the table';
    if(first)leader=first;
    return day;
  }).reverse();
}
function _lgDayTitle(day,members){
  if(!day.won.length)return day.anyWin?'Honours even':day.list.some(_lgSettled)?'No winners':'No results';
  const me=_lgUid(),names=day.won.map(function(u){return u===me?'You':_lgNameOf(members,u);}).sort(function(a){return a==='You'?-1:0;});
  if(day.players===1)return names[0]==='You'?'A winner for you':'A winner for '+names[0];
  if(names.length>2)return _lgPlural(names.length,'player')+' shared the day';
  return names.length>1?_lgAnd(names)+' shared the day':names[0]+' won the day';
}
function _nuLgResultsTab(l,members,picks){
  const days=_lgDays(l,members,picks);
  if(!days.length)return'<div class="nu-lgp-msg">No results yet. Each day\u2019s picks land here once racing is over.</div>';
  let h=days.slice(0,_lgDaysShown).map(function(day){
    const val=function(p){return p.result==='win'?_lgCalcScore([p],l.scoring).score+1000:p.result==='loss'?-1:p.result==='void'?-2:-3;};
    const list=day.list.slice().sort(function(a,b){return val(b)-val(a)||timeToMins(a.race_time,a.course)-timeToMins(b.race_time,b.course);});
    const open=_lgDayOpen[day.d]||list.length<=8;
    const many=_lgIsMany(day.list);
    return'<div class="nu-lgp-day"><div class="hd">'+(day.won.length===1?skFor(day.won[0],46):'')+'<div><small>'+_lgDayWord(day.d)+'</small><h2>'+_lgEsc(_lgDayTitle(day,members))+'</h2>'+(day.note?'<p>'+_lgEsc(day.note)+'</p>':'')+'</div></div>'
      +(many?_lgManyDay(l,members,day):list.slice(0,open?999:6).map(function(p){
        const odd=p.result==='void'||!_lgSettled(p)?_lgState(p):'';
        return'<div class="nu-lgp-row"><div class="r">'+skFor(p.user_id,30)+'<div class="t"><strong>'+_lgEsc(_lgNameOf(members,p.user_id))+(p.user_id===_lgUid()?' (you)':'')+'</strong><span>'+_lgHorseAnd(p,[_lgWhere(p),_lgPriceWord(p)])+(odd?'. '+odd:'')+'</span></div>'+_lgFigure(l,p,false)+'</div></div>';
      }).join(''))
      +(open||many?'':'<button type="button" class="nu-lgp-all" onclick="_lgDayOpen[\''+day.d+'\']=true;lgRender()">Show all '+list.length+'</button>')+'</div>';
  }).join('');
  if(days.length>_lgDaysShown)h+='<button type="button" class="nu-btn nu-btn-outline nu-lgp-share" onclick="_lgDaysShown+=14;lgRender()">Show earlier days</button>';
  return h;
}

// ── A player ──
function lgOpenPlayer(userId){
  _lgPlayer=userId;_lgPlayerAll=false;_lgView='player';lgRender();_skTop();
}
function lgPlayerBack(){_lgView='detail';_lgPlayer=null;lgRender();_skTop();}
// Days you both had a result, and who did better on each
function _lgHeadToHead(l,picks,a,b){
  const day=function(u){const o={};picks.forEach(function(p){if(p.user_id===u&&_lgSettled(p))(o[p.pick_date]=o[p.pick_date]||[]).push(p);});return o;};
  const x=day(a),y=day(b),out={better:0,worse:0,level:0,days:0},v=function(list){const s=_lgCalcScore(list,l.scoring);return l.scoring==='wins'?s.wins:s.score;};
  Object.keys(x).forEach(function(d){if(!y[d])return;const n=v(x[d])-v(y[d]);out.days++;out[n>0?'better':n<0?'worse':'level']++;});
  return out;
}
function lgRenderPlayer(el){
  const l=_lgCurrent,members=l&&_lgMembers[l.id]||[],m=members.find(function(x){return x.user_id===_lgPlayer;});
  if(!m){_lgView=l?'detail':'list';lgRender();return;}
  const uid=_lgUid(),isMe=m.user_id===uid,all=_lgPicks[l.id]||[],row=_lgOrder(l,members,all).find(function(r){return r.m===m;}),s=row.s;
  const mine=all.filter(function(p){return p.user_id===m.user_id;}).sort(function(a,b){return a.pick_date<b.pick_date?1:a.pick_date>b.pick_date?-1:timeToMins(b.race_time,b.course)-timeToMins(a.race_time,a.course);});
  const best=mine.filter(function(p){return p.result==='win'&&p.odds;}).sort(function(a,b){return b.odds-a.odds;})[0];
  const silk=_skAll[m.user_id],stat=function(v,t){return'<div><b>'+v+'</b><span>'+t+'</span></div>';};
  let h='<div class="nu-lg-detail-top"><button class="nu-lg-back" onclick="lgPlayerBack()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'+_lgEsc(l.name)+'</button></div>'
    +'<div class="nu-lgp-who">'+skFor(m.user_id,96)+'<div><h1>'+_lgEsc(m.display_name||'Member')+'</h1><p>'+(s.settled?(row.level?'Joint ':'')+ordinal(row.place)+' of '+members.length:'No results yet')+'</p>'+(silk?'<small>'+skWords(silk)+'</small>':'')+'</div></div>';
  if(s.settled)h+='<div class="nu-lgp-stats">'
    +(l.scoring==='wins'?stat(s.settled,s.settled===1?'Pick':'Picks'):stat(fmt(s.score),s.score<0?'Loss':'Profit'))
    +stat(l.scoring==='wins'?s.wins:s.wins+' from '+s.settled,'Winners')
    +stat(Math.round(s.wins/s.settled*100)+'%','Strike rate')
    +stat(best?_lgEsc(_lgPriceWord(best)):'\u2013','Best winner')+'</div>';
  if(isMe)h+=skCard();
  else{
    const v=_lgHeadToHead(l,all,uid,m.user_id);
    if(v.days)h+='<div class="nu-lgp-vs">'+skFor(uid,34)+'<div><strong>You against '+_lgEsc(m.display_name||'Member')+'</strong><span>'+[['Better',v.better],['worse',v.worse],['level',v.level]].filter(function(x){return x[1];}).map(function(x,i){return(i?x[0].toLowerCase():x[0].charAt(0).toUpperCase()+x[0].slice(1))+' on '+(i?x[1]:_lgPlural(x[1],'day'));}).join(', ')+'</span></div></div>';
  }
  if(mine.length){
    h+='<h2 class="nu-lgp-h">Picks</h2>'+mine.slice(0,_lgPlayerAll?999:10).map(function(p){
      return'<div class="nu-lgp-row"><div class="r"><span class="d">'+(p.pick_date===_lgToday()?'Today':_lgDayWord(p.pick_date,true))+'</span><div class="t"><strong>'+_lgEsc(p.horse)+_lgPlTag(p)+'</strong><span>'+_lgEsc([_lgWhere(p),_lgMade(l,p)?_lgPriceWord(p):''].filter(Boolean).join(', '))+(_lgSettled(p)?'':'. '+_lgState(p))+'</span></div>'+_lgFigure(l,p,false)+'</div></div>';
    }).join('')+(mine.length>10&&!_lgPlayerAll?'<button type="button" class="nu-lgp-all dark" onclick="_lgPlayerAll=true;lgRender()">Show all '+mine.length+'</button>':'');
  }
  el.innerHTML=h;
}

// ── The page ──
// Opens on Today when there's something to do or see there
function _nuLgFirstTab(l){return!_lgIsEnded(l)&&_lgPickDayAllowed(l)&&_nuPkShut()!=='none'?'today':'board';}
function _nuLgRenderDetail(el){
  const l=_lgCurrent,members=_lgMembers[l.id],picks=_lgPicks[l.id],admin=l.created_by===_lgUid(),ended=_lgIsEnded(l);
  // The classic design's two tabs that became Results
  const tab=_lgDetailTab==='today'||_lgDetailTab==='board'?_lgDetailTab:'results';
  let h='<div class="nu-lg-detail-top">'
    +'<button class="nu-lg-back" onclick="lgBack()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Leagues</button>'
    +(!ended?'<button class="nu-lg-leave" onclick="lgShowOptions()">'+(admin?'League options':'League rules')+'</button>':'')
  +'</div>'
  +'<h1 class="nu-lg-detail-title">'+(_lgSwitchList().length>1?'<button type="button" class="nu-ll-name" aria-haspopup="dialog" onclick="lgSwitch()">'+_lgEsc(l.name.trim().replace(/\S+$/,''))+'<span class="end">'+_lgEsc(l.name.trim().match(/\S*$/)[0])+'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></span><span class="nu-sr">Switch league</span></button>':_lgEsc(l.name))+'</h1>'
  +'<div class="nu-lg-detail-sub">'+_nuLgDetailSubtitle(l,members)+(ended?' Competition ended.':'')+'</div>'
  +'<div class="nu-seg nu-lgp-tabs">'+[['today','Today'],['board','Table'],['results','Results']].map(function(t){
    return'<button type="button" class="nu-seg-btn'+(tab===t[0]?' on':'')+'" aria-pressed="'+(tab===t[0])+'" onclick="lgDetailTab(\''+t[0]+'\')">'+t[1]+'</button>';}).join('')+'</div>';
  if(!members||!picks)h+='<div class="nu-lgp-msg">Loading\u2026</div>';
  else h+=tab==='today'?_nuLgTodayTab(l,members,picks,ended):tab==='board'?_nuLgTableTab(l,members,picks,ended):_nuLgResultsTab(l,members,picks);
  el.innerHTML=h;
}

// ── Your leagues: the ones that need you first, then the rest ──
function _lgNeedsPriceTxt(list){return list.length>1?list.length+' picks need a price':_lgEsc(list[0].horse)+' needs a price';}
// The next day after today you can pick on, in words
function _lgNextPickDay(l){
  const d=new Date(_lgToday()+'T12:00:00'),days=['sun','mon','tue','wed','thu','fri','sat'];
  for(let i=1;i<8;i++){
    d.setDate(d.getDate()+1);
    if(l.end_date&&_lgIso(d)>l.end_date.slice(0,10))return'No pick days left';
    if(!l.pick_days||l.pick_days.split(',').includes(days[d.getDay()]))return'Next picks '+(i===1?'tomorrow':d.toLocaleDateString('en-GB',{weekday:'long'}));
  }
  return'';
}
function _lgIso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
// Where you are in a league today. need: 'pick', 'price' or ''. at: when it's
// needed by, in minutes. say is safe to put in the page
function _lgWhereYouAre(l){
  if(_lgIsEnded(l))return{need:'',say:'Ended '+_nuLgFmtDateLong(l.end_date)};
  const meet=l.one_meeting&&_lmWhere(l);
  if(meet)return meet;
  const off=function(p){return timeToMins(p.race_time,p.course);};
  const all=_lgMineToday(l.id),mine=all.filter(function(p){return!_lgCalledOff(p);}).sort(function(a,b){return off(a)-off(b);}),open=mine.filter(_lgPickOpen);
  const bare=open.filter(function(p){return _lgNeedsPrice(l,p);});
  if(bare.length)return{need:'price',at:off(bare[0]),say:_lgNeedsPriceTxt(bare)+'. '+(bare.length>1?'First':'It')+'\u2019s off at '+_lgEsc(clock24(bare[0].race_time,bare[0].course))};
  if(!mine.length){
    if(!_lgPickDayAllowed(l))return{need:'',say:_lgNextPickDay(l)};
    const shut=_nuPkShut();
    const gone=!all.length?'':all.length>1?'Your races were abandoned':_lgEsc(all[0].horse)+'\u2019s race was abandoned';
    if(shut&&gone)return{need:'',say:gone};
    if(shut)return{need:'',say:shut==='none'?'No racing today':'You didn\u2019t pick today'};
    const next=_nuNextRaceOffTime();
    return{need:'pick',at:next?timeToMins(next):0,say:(gone||'No pick yet')+'.'+(next?' Next race is '+_lgEsc(next):'')};
  }
  if(open.length){
    const p=open[0],st=_lgState(p);
    return{need:'',say:_lgEsc(p.horse)+', '+(/^Off in/.test(st)?st.replace('Off','off'):_lgEsc(_lgWhere(p)))+(open.length>1?', then '+(open.length-1)+' more':'')};
  }
  const wait=mine.filter(function(p){return(p.result||'pending')==='pending';});
  if(wait.length)return{need:'',say:'Waiting for '+(wait.length>1?wait.length+' results':_lgEsc(wait[0].horse)+'\u2019s result')};
  const won=mine.filter(function(p){return p.result==='win';}).length;
  if(mine.length>1)return{need:'',say:(won?_lgPlural(won,'winner'):'No winners')+' from '+mine.length+' picks today'};
  return{need:'',say:_lgEsc(mine[0].horse)+(won?' won today':mine[0].result==='void'?' didn\u2019t run':' lost today')};
}
function _lgRowBits(l){
  const st=_lgComputeStanding(l);
  return{pos:st?ordinal(st.pos):'\u2013',score:_nuLgFmtScore(l,_lgCalcScore(_lgMyPicks[l.id]||[],l.scoring))};
}
function _nuLgListRow(l,dim){
  const r=_lgRowBits(l);
  return'<button type="button" class="nu-lg-row nu-ll-row'+(dim?' dimmed':'')+'" onclick="lgOpenLeague(\''+l.id+'\')"><span class="nu-lg-row-pos">'+r.pos+'</span><span class="nu-lg-row-info"><span class="nu-lg-row-name">'+_lgEsc(l.name)+'</span><span class="nu-lg-row-sub">'+_lgWhereYouAre(l).say+'</span></span><span class="nu-lg-row-score">'+r.score+'</span></button>';
}
function _nuLgListHtml(active){
  const all=active.map(function(l){return{l:l,w:_lgWhereYouAre(l)};});
  const need=all.filter(function(x){return x.w.need;}).sort(function(a,b){return a.w.at-b.w.at;}),rest=all.filter(function(x){return!x.w.need;});
  return(need.length?'<h2 class="nu-list-title nu-ll-h">Needs you</h2>'+need.map(function(x){
      const l=x.l,r=_lgRowBits(l),price=x.w.need==='price';
      return'<div class="nu-ll-need"><button type="button" class="top" onclick="lgOpenLeague(\''+l.id+'\')"><span class="num">'+r.pos+'</span><span class="t"><strong>'+_lgEsc(l.name)+'</strong><span>'+x.w.say+'</span></span><span class="num">'+r.score+'</span></button>'
        +'<button type="button" class="nu-btn nu-btn-dark" onclick="'+(price?'lgPrices':'_nuLgGoPick')+'(\''+l.id+'\')">'+(price?(/^\d/.test(x.w.say)?'Add the prices':'Add the price'):'Make your pick')+'</button></div>';
    }).join(''):'')
    +(rest.length?(need.length?'<h2 class="nu-list-title nu-ll-h">All set</h2>':'')+'<div class="nu-ll-rest">'+rest.map(function(x){return _nuLgListRow(x.l);}).join('')+'</div>':'');
}

// ── A sheet up from the bottom, for the two below ──
function _lgSheet(id,title,body){
  _lgSheetShut();
  const m=document.createElement('div');
  m.id=id;m.className='nu-qr nu-ll-sheet';m._from=document.activeElement;
  m.innerHTML='<div class="nu-qr-sheet" role="dialog" aria-modal="true" aria-labelledby="'+id+'-h"><div class="nu-qr-hdr"><h2 id="'+id+'-h">'+title+'</h2><button type="button" class="nu-qr-x" aria-label="Close" onclick="_lgSheetShut()"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'+body+'</div>';
  m.addEventListener('click',function(e){if(e.target===m)_lgSheetShut();});
  m.addEventListener('keydown',function(e){if(e.key==='Escape')_lgSheetShut();});
  document.body.appendChild(m);
  m.querySelector('.nu-qr-x').focus({preventScroll:true});
  return m;
}
function _lgSheetShut(){
  const m=document.querySelector('.nu-ll-sheet');if(!m)return;
  m.remove();
  if(m._from&&m._from.isConnected)m._from.focus({preventScroll:true});
}

// ── Straight from one league to another, on the same tab ──
function _lgSwitchList(){
  return _lgMyLeagues.filter(function(l){return!_lgIsEnded(l)||(_lgCurrent&&l.id===_lgCurrent.id);});
}
function lgSwitch(){
  const cur=_lgCurrent&&_lgCurrent.id;
  _lgSheet('nu-ll-switch','Switch league',_lgSwitchList().map(function(l){
    const on=l.id===cur;
    return'<button type="button" class="nu-ll-opt"'+(on?' aria-current="true"':'')+' onclick="lgSwitchTo(\''+l.id+'\')"><span class="num">'+_lgRowBits(l).pos+'</span><span class="t"><strong>'+_lgEsc(l.name)+'</strong><span>'+_lgWhereYouAre(l).say+'</span></span>'
      +(on?'<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.5 5.5L20 7"/></svg>':'')+'</button>';
  }).join(''));
}
function lgSwitchTo(id){
  _lgSheetShut();
  if(_lgCurrent&&_lgCurrent.id===id)return;
  lgOpenLeague(id,_lgDetailTab);
  _rcScroller().scrollTop=0;
}

// ── Every pick of yours with no price, on one sheet ──
async function lgPrices(leagueId){
  const l=_lgMyLeagues.find(function(x){return x.id===leagueId;});if(!l)return;
  const list=_lgMineToday(leagueId).filter(function(p){return _lgNeedsPrice(l,p);}).sort(function(a,b){return timeToMins(a.race_time,a.course)-timeToMins(b.race_time,b.course);});
  if(!list.length){lgRender();return;} // they've gone off since
  const m=_lgSheet('nu-ll-prices',list.length>1?'Add the prices':'Add the price','<div class="nu-pk-note">'+_lgEsc(l.name)+'. The price you can get now.</div>'
    +list.map(function(p){
      return'<div class="nu-ll-price" data-id="'+p.id+'" data-horse="'+_lgEsc(p.horse)+'"><label for="nu-llp-'+p.id+'"><strong>'+_lgEsc(p.horse)+'</strong><span>'+_lgEsc(_lgWhere(p))+'</span></label><input id="nu-llp-'+p.id+'" type="text" autocomplete="off" autocapitalize="off" maxlength="9" placeholder="Price" oninput="this.dataset.typed=1;_lgPricesSync()"></div>';
    }).join('')
    +'<div class="nu-pk-note" id="nu-llp-say" role="status"></div><button type="button" class="nu-btn nu-btn-dark" id="nu-llp-go" onclick="_lgPricesSave()"></button>');
  _lgPricesSync();
  const fill=function(){m.querySelectorAll('.nu-ll-price').forEach(function(r){_nuPkPut(r.querySelector('input'),r.dataset.horse);});if(m.isConnected)_lgPricesSync();};
  fill();
  if(list.some(function(p){return!_nuPkStartPrice(p.horse);})){await _nuPkPrices();fill();}
}
function _lgPricesRows(){
  return[...document.querySelectorAll('#nu-ll-prices .nu-ll-price')].map(function(r){const i=r.querySelector('input');return{r:r,i:i,p:_lgParseOdds(i.value)};});
}
function _lgPricesSync(err){
  const rows=_lgPricesRows(),say=document.getElementById('nu-llp-say'),go=document.getElementById('nu-llp-go');
  if(!say)return;
  let fc=0;
  rows.forEach(function(x){
    const f=!!x.p&&x.i.dataset.fc===x.i.value;if(f)fc++;
    x.r.classList.toggle('fc',f);x.i.toggleAttribute('aria-invalid',x.p===false);
  });
  const n=rows.filter(function(x){return x.p;}).length,bad=rows.some(function(x){return x.p===false;});
  say.classList.toggle('err',!!err);
  say.textContent=err||(bad?'Type it like 5/1, evens or 6.0':fc?(rows.length>1?'Prices with a dashed edge are forecasts. Change them':'This is the forecast. Change it')+' to the price you can get.':'');
  go.disabled=!n||bad;
  go.textContent=n>1?'Save '+n+' prices':'Save the price';
}
let _lgPricesBusy=false;
async function _lgPricesSave(){
  if(_lgPricesBusy)return;
  const rows=_lgPricesRows().filter(function(x){return x.p;}),go=document.getElementById('nu-llp-go');
  if(!rows.length)return;
  _lgPricesBusy=true;go.disabled=true;go.textContent='Saving\u2026';
  const failed=[];let done=0;
  for(const x of rows){
    if(await lgSaveOdds(x.r.dataset.id,x.p.text)){done++;x.r.remove();}else failed.push(x.r.dataset.horse);
  }
  _lgPricesBusy=false;
  if(done){lgRender();renderToday();}
  if(!document.getElementById('nu-ll-prices')){if(failed.length)_lgToast('Couldn\u2019t save every price');return;}
  if(failed.length){_lgPricesSync('Couldn\u2019t save the price for '+_lgAnd(failed)+'. Its race may have gone off, or check your connection.');return;}
  if(!_lgPricesRows().length)_lgSheetShut();else _lgPricesSync();
  _lgToast(done>1?done+' prices saved':'Price saved');
}
