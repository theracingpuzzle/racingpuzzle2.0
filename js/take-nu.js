// ═══════════════════════════════════════════════════════════════
// take-nu.js — Coach in Stats (new design). Goes through every measure the
// Breakdown has, plus how you bet, and says what stands out. Judged on winners
// against what the prices expected (_nuStAgainst), not on profit alone, so one
// big winner can't make something look good. Worked out here; nothing is sent.
// Anything added to _NU_ST_CUTS is picked up by itself: give it a line in _TK_SAY.
// ═══════════════════════════════════════════════════════════════
const TK_MIN=10;    // bets before a group is looked at
const TK_EARLY=30;  // under this it's called early
const _TK_SAY={
  discipline:function(l){return({Flat:'Flat turf races'})[l]||l;},trip:function(l){return'Races at '+l.charAt(0).toLowerCase()+l.slice(1);},class:function(l){return/^No/.test(l)?'Races with no class':l+' races';},
  handicap:function(l){return l;},field:function(l){return'Fields of '+l;},odds:function(l){return'Prices '+l.charAt(0).toLowerCase()+l.slice(1);},time:function(l){return'Races '+l.charAt(0).toLowerCase()+l.slice(1);},
  track:function(l){return l;},trainer:function(l){return l+'’s runners';},jockey:function(l){return l+'’s rides';},confidence:function(l){return'Confidence '+l;},type:function(l){return l+' bets';},source:function(l){return'From '+l;},
  ko:function(l){return l;}
};
// Was the bet on the horse you landed on in Knockout? null where you didn't play one
function _tkKo(b,picks){
  const p=picks.find(function(x){return x.race_date===b.date&&_rcValNormCourse(x.course)===_rcValNormCourse(b.track)&&timeToMins(x.race_time,x.course)===timeToMins(b.time,b.track);});
  return p?_rcTmwKey(p.horses[0])===_rcTmwKey(b.horse):null;
}
function _tkGroups(settled,cut,picks){
  if(cut!=='ko')return _nuStGroups(settled,cut);
  const on=settled.map(function(b){return{b:b,k:_tkKo(b,picks)};}),of=function(v){return on.filter(function(x){return x.k===v;}).map(function(x){return x.b;});};
  return[{label:'Bets on your Knockout pick',bets:of(true)},{label:'Bets against your Knockout pick',bets:of(false)}];
}
// Every measure: {cut, name, best, worst, state}
function _tkLook(settled,cuts,picks){
  return cuts.map(function(c){
    const g=_tkGroups(settled,c[0],picks).filter(function(x){return x.bets.length;}).map(function(x){return{cut:c[0],label:x.label,r:_mrRec(x.bets),pl:x.label==='Each way'?x.bets.filter(_statPlaced).length:0};}),big=g.filter(function(x){return x.r.n>=TK_MIN;});
    const good=big.filter(function(x){return x.r.z>=1&&x.r.p>0;}).sort(function(a,b){return b.r.z-a.r.z;})[0],bad=big.filter(function(x){return x.r.z<=-1&&x.r.p<0;}).sort(function(a,b){return a.r.z-b.r.z;})[0];
    return{cut:c[0],name:c[1],good:good,bad:bad,any:g.length>0,enough:big.length>0};
  });
}
function _tkLine(x){
  const r=x.r;
  return'<strong>'+_rcEsc(_TK_SAY[x.cut]?_TK_SAY[x.cut](x.label):x.label)+'.</strong> '+_nuStWinners(r.won)+(x.pl?' and '+x.pl+' placed':'')+' from '+r.n+', prices said '+_nuStSaid(r.said)+(x.pl?' winners':'')+'. '+_nuStUpDown(r.p,true)+'.'+(r.n<TK_EARLY?' Early days.':'');
}
// Bets in the order the races were run
function _tkOrder(settled){return settled.slice().sort(function(a,b){return String(a.date).localeCompare(String(b.date))||timeToMins(a.time,a.track)-timeToMins(b.time,b.track)||(a.createdAt||0)-(b.createdAt||0);});}
const _tkAvg=function(l){return l.length?_nuStStaked(l)/l.length:0;};
// How you bet, whatever you back: [text]
function _tkHabits(settled){
  const out=[],order=_tkOrder(settled),days={};
  order.forEach(function(b){(days[b.date]=days[b.date]||[]).push(b);});
  // Early in the day against later on
  const first=[],later=[];
  Object.keys(days).forEach(function(d){days[d].forEach(function(b,i){(i<5?first:later).push(b);});});
  if(first.length>=15&&later.length>=15){
    const a=_mrRec(first),z=_mrRec(later),say=function(r){return _nuStWinners(r.won).toLowerCase()+' from '+r.n+', prices said '+_nuStSaid(r.said)+', '+_nuStUpDown(r.p);};
    out.push('<strong>Your first five bets of a day:</strong> '+say(a)+'. <strong>After that:</strong> '+say(z)+'.');
  }
  // What you stake next, once the last one's result was known
  const lost=[],won=[];
  Object.keys(days).forEach(function(d){days[d].forEach(function(b,i){
    const was=days[d].slice(0,i).filter(function(x){return timeToMins(x.time,x.track)+5<=timeToMins(b.time,b.track);}).pop();
    // Only where the bet went on after that race: one placed in the morning says nothing
    const off=was&&_ckOffTs(was.date,was.time,was.track);
    if(was&&b.createdAt&&off&&b.createdAt>=off+240000&&!ckLate(b))(_statWon(was)?won:lost).push(b);
  });});
  if(lost.length>=TK_MIN&&won.length>=5){
    const l=_tkAvg(lost),w=_tkAvg(won),up=l>w*1.2,down=w>l*1.2;
    out.push('<strong>After a loser</strong> you stake '+fp(l)+' on average, and '+fp(w)+' after a winner. '+(up?'Stakes that go up after a loser are worth watching.':down?'You hold back after a loser.':'So a loser doesn’t change your stakes.'));
  }
  // Do the ones you're sure of get the money, and do they earn it?
  const hi=settled.filter(function(b){return _statConf(b)>=4;}),lo=settled.filter(function(b){const c=_statConf(b);return c>0&&c<=2;});
  if(hi.length>=TK_MIN&&lo.length>=TK_MIN){
    const a=_mrRec(hi),z=_mrRec(lo);
    out.push('<strong>When you’re sure (4 or 5)</strong> you stake '+fp(_tkAvg(hi))+' and have '+_nuStWinners(a.won).toLowerCase()+' from '+a.n+', prices said '+_nuStSaid(a.said)+'. <strong>When you’re not (1 or 2)</strong> it’s '+fp(_tkAvg(lo))+' and '+z.won+' from '+z.n+', prices said '+_nuStSaid(z.said)+'.');
  }
  return out;
}
// Your Knockout picks, bet on or not
function _tkPicks(){
  const k=_pkStats(_pkStore().rows),priced=k.done.filter(function(p){return p.odds>1;});
  if(priced.length<TK_MIN)return'';
  const won=priced.filter(function(p){return p.won;}).length,said=priced.reduce(function(a,p){return a+1/p.odds;},0);
  return'<strong>Your Knockout picks.</strong> '+_nuStWinners(won)+' from '+priced.length+', prices said '+_nuStSaid(said)+'. To £1 on each you’d be '+_nuStUpDown(k.profit)+'.';
}
// Each check with enough answers both ways, and whether it made a difference
function _tkChecks(settled){
  const idx=_ckTrackIndex(),seen=['tracker','rating','trip','ground','time'],name={};
  ['own','tip'].forEach(function(t){ckList(t).forEach(function(c){if(!seen.includes(c.id)){seen.push(c.id);name[c.id]=c.t;}});});
  const all=seen.map(function(id){
    const of=function(v){return _mrRec(settled.filter(function(b){return ckAnswer(b,id,idx)===v&&!(_ckTapped(id)&&ckLate(b));}));};
    return{id:id,t:name[id]||'',y:of(true),n:of(false)};
  });
  const ok=all.filter(function(x){return x.y.n>=TK_MIN&&x.n.n>=TK_MIN;});
  return{any:all.some(function(x){return x.id!=='tracker'&&x.id!=='time'&&x.y.n+x.n.n;}),list:ok.filter(function(x){return Math.abs(x.y.z-x.n.z)>=1;}).sort(function(a,b){return Math.abs(b.y.z-b.n.z)-Math.abs(a.y.z-a.n.z);}).map(function(x){
    const s=_CK_SAY[x.id]||['“'+x.t+'”','Without it'],say=function(r){return _nuStWinners(r.won).toLowerCase()+' from '+r.n+', prices said '+_nuStSaid(r.said);};
    return'<strong>'+_rcEsc(s[0])+':</strong> '+say(x.y)+'. <strong>'+_rcEsc(s[1])+':</strong> '+say(x.n)+'.';
  })};
}
// What matters today: a losing run, a lot of bets, the month's limit. Your real money or your own virtual only
function _tkNow(settled,scope){
  const out=[],order=_tkOrder(settled).reverse();let run=0;
  while(run<order.length&&['loss','unplaced'].includes(order[run].result))run++;
  if(run>=4)out.push(_mrCap(_mrN(run))+' losers in a row. A good time for a break, or smaller stakes.');
  const s=D.settings||{},lim=s.dailyLimit||5,today=settled.filter(function(b){return b.date===td();}).length;
  if(today>lim)out.push(_mrCap(_mrN(today))+' bets settled today. Your daily warning is set at '+_mrN(lim)+'.');
  if(scope==='real'){
    const l=bankLimit(),paid=_bkPaidThisMonth();
    if(l&&paid>=l*.8)out.push('You’ve paid in '+_nuStCash(paid)+' in '+_bkMonth()+', from your limit of '+_nuStCash(l)+'.');
  }
  return out;
}
function stTake(settled,scope){
  const model=scope==='model',own=!!window._ownStudyOnly&&!model,picks=model?[]:_pkStats(_pkStore().rows).picks;
  const cuts=_NU_ST_CUTS.filter(function(c){return!(c[0]==='source'&&(own||model))&&!(c[0]==='confidence'&&model);}).concat(model?[]:[['ko','Knockout pick']]);
  const look=_tkLook(settled,cuts,picks),by=function(k,d){return look.map(function(x){return x[k];}).filter(Boolean).sort(function(a,b){return d*(b.r.z-a.r.z);}).slice(0,4);};
  return{model:model,look:look,good:by('good',1),bad:by('bad',-1),habits:model?[]:_tkHabits(settled),ko:model?'':_tkPicks(),checks:model?null:_tkChecks(settled),now:model?[]:_tkNow(settled,scope)};
}
// The card near the top of Stats: the best and the worst thing it found, and the way in
function stTakeCard(t,n,open){
  const btn=function(w){return'<button type="button" class="nu-btn nu-btn-dark" aria-expanded="'+open+'" onclick="tkToggle()">'+w+'</button>';};
  if(open)return'<div class="nu-st-coach-card nu-tk-card" id="nu-tk-card">'+stTakeHTML(t,n)+btn('Close Coach')+'</div>';
  const half=function(x,tag){return x?'<div><span>'+tag+'</span><strong>'+_rcEsc(x.label)+'</strong><b>'+fmt(x.r.p)+'</b><small>'+_nuStWinners(x.r.won)+', prices said '+_nuStSaid(x.r.said)+'</small></div>':'';};
  const most=function(l,d){return l.slice().sort(function(a,b){return d*(b.r.p-a.r.p);})[0];};
  const pair=half(most(t.good,1),'Going best')+half(most(t.bad,-1),t.model?'Costing it':'Costing you most'),found=t.good.length+t.bad.length,run=t.now.find(function(m){return/losers/.test(m);});
  return'<div class="nu-st-coach-card nu-tk-card" id="nu-tk-card"><div class="nu-st-coach-h">'+(n<TK_MIN?'Coach is watching':found?'Coach has found '+_mrN(found)+' thing'+(found===1?'':'s'):'Coach’s take')+'</div>'
    +(run?'<div class="nu-st-coach-alert">'+run+'</div>':'')
    +(pair?'<div class="nu-tk-pair">'+pair+'</div>':'<div class="nu-st-coach-body">'+(n<TK_MIN?'It needs '+TK_MIN+' settled bets to start. You have '+n+'.':'It checked '+t.look.length+' measures and nothing stands out yet.')+'</div>')
    +(n<TK_MIN?'':btn(t.model?'See the Puzzler’s strengths':'See what Coach thinks'))+'</div>';
}
function tkToggle(){
  _nuStToggleRow('coach');
  const el=document.getElementById('nu-tk-card'),box=el&&el.closest('.cin');
  if(box&&el.getBoundingClientRect().top<box.getBoundingClientRect().top)el.scrollIntoView({block:'start'}); // closed from the bottom
  const b=el&&el.querySelector('button[aria-expanded]');if(b)b.focus({preventScroll:true});
}
function stTakeHTML(t,n){
  if(n<TK_MIN)return'<div class="nu-st-coach-h">Coach’s take</div><div class="nu-st-coach-body">It needs '+TK_MIN+' settled bets to start. You have '+n+'.</div><div style="height:10px;"></div>';
  const row=function(tag,items,none){return items.length||none?'<div class="nu-st-coach-row"><div class="nu-st-coach-tag">'+tag+'</div>'+(items.length?items.map(function(i){return'<div class="nu-st-coach-body">'+i+'</div>';}).join(''):'<div class="nu-st-coach-body">'+none+'</div>')+'</div>':'';};
  const verdict=function(x){return x.good&&x.bad?'Best '+x.good.label+', worst '+x.bad.label:x.good?'Best '+x.good.label:x.bad?'Worst '+x.bad.label:x.enough?'Nothing stands out':x.any?'Too few bets yet':'Nothing recorded';};
  const c=t.checks;
  return'<div class="nu-st-coach-h">Coach’s take</div>'+t.now.map(function(m){return'<div class="nu-st-coach-alert">'+m+'</div>';}).join('')
    +row(t.model?'Doing well':'Going well',t.good.map(_tkLine),'Nothing has beaten its prices by enough to call yet.')
    +row(t.model?'Costing it':'Costing you',t.bad.map(_tkLine),'Nothing is clearly behind its prices.')
    +row('How you bet',t.habits)+row('Knockout',t.ko?[t.ko]:[])+(c?row('Your checks',c.list):'')
    +'<div class="nu-st-coach-row"><div class="nu-st-coach-tag">Everything it looked at</div><div class="nu-tk-all">'+t.look.map(function(x){
      const in_='<b>'+x.name+'</b><span>'+_rcEsc(verdict(x))+'</span>';
      return x.cut==='ko'||!x.any?'<div>'+in_+'</div>':'<button type="button" onclick="tkShow(\''+x.cut+'\')">'+in_+_RC_CHEV+'</button>';
    }).join('')+(c?'<div><b>Your checks</b><span>'+(c.list.length?c.list.length+' made a difference':c.any?'Too few answers yet':_ckEnabled()?'None answered yet':'Switched off in Settings')+'</span></div>':'')+'</div></div>'
    +'<p class="nu-st-note">Under '+TK_EARLY+' bets is a hint, not proof. With this many measures, one or two will look good or bad by luck.</p>';
}
// Opens that measure in the Breakdown above
function tkShow(cut){
  _nuSetStCut(cut);
  const el=document.querySelector('#st-nu-root .nu-st-from-h');
  if(el)el.scrollIntoView({block:'start'});
}
