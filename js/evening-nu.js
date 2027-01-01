// ═══════════════════════════════════════════════════════════════
// evening-nu.js — the Evening Read: once the last race has gone, the Morning
// Read's own stories come back with what happened, and your day. Only facts from
// today's results and your bets, and never a nudge to win anything back.
// ═══════════════════════════════════════════════════════════════
let _evAsked=0;

// Results may not be loaded if the app was opened tonight
function _evFetch(){
  if(_rcResults().length||Date.now()-_evAsked<180000)return;
  _evAsked=Date.now();
  fetchTodayResults().then(function(){if(_rcResults().length){mrRender();if(_mrPage&&_mrPage.list==null)_mrRedraw();}}).catch(function(){});
}
// How a race finished, or null while there's no result
function _evRes(r){
  const res=_rcResultFor(r.src,r.raw);
  if(!res)return null;
  const run=(res.runners||[]).map(function(x){
    const p=String(x.position||x.place||'');
    return{h:stripCountrySuffix(x.horse||x.name||''),key:_rcTmwKey(x.horse||x.name),n:/^\d+$/.test(p)?+p:0,p:p,sp:String(x.sp||'').replace(/^(\d+\/\d+)\s*[FJC]+\d?$/i,'$1'),j:_mrClean(x.jockey),t:_mrClean(x.trainer),by:parseFloat(x.ovr_btn||x.btn)||0};
  });
  return{res:res,run:run,won:run.filter(function(x){return x.n===1;})};
}
function _evOf(x){const e=_evRes(x.r);return e?e.run.find(function(h){return h.key===_rcTmwKey(x.horse);})||null:null;}
function _evPlace(h){return h.n?h.n===1?'won':ordinal(h.n):h.p&&h.p!=='-'?_rcFinishText(h.p):'finished out of the places';}
function _evWon(e){return _mrJoin(e.won.map(function(x){return x.h;}))+(e.won.length>1?' dead-heated':' won')+(e.won.length===1&&e.won[0].sp?' at '+e.won[0].sp:'');}
// For the list of a story's races
function _evWord(x){
  if(x.horse){const h=_evOf(x);return h&&(h.n||h.p&&h.p!=='-')?_mrCap(_evPlace(h))+(h.sp?' at '+h.sp:''):'';}
  const e=_evRes(x.r);
  return e&&e.won.length?_evWon(e):'';
}

// ── Your day ──
function _evDay(){
  const on=function(l){return l.filter(function(b){return b.date===td()&&_nuStSettled(b);});};
  const real=on(D.bets||[]),virt=real.length?[]:on(vBets()),bets=real.length?real:virt;
  if(!bets.length)return null;
  const by=bets.slice().sort(function(a,b){return(pnl(b)||0)-(pnl(a)||0);}),a=_nuStAgainst(bets);
  return{bets:bets,virt:!real.length,sum:_nuStSum(bets),won:bets.filter(_statWon).length,said:a.n?_nuStSaid(a.said):'',best:by[0],
    wait:(real.length?D.bets:vBets()).filter(function(b){return b.date===td()&&_nuStWaiting(b);}).length};
}
function _evDaySay(d){return d.sum?_nuStUpDown(d.sum,true):'All square';}
function _evDayHTML(d){
  const b=d.best,n=d.bets.length;
  return'<section class="wide"><h3>Your day: '+_rcEsc(_evDaySay(d).toLowerCase())+'</h3><div class="n">'+_nuStWinners(d.won)+' from '+n+(d.said?'<small>Prices said '+d.said+(d.virt?'. Virtual bets':'')+'</small>':'')+'</div>'
    +'<p>'+_rcEsc((pnl(b)>0?'Your best was '+stripCountrySuffix(b.horse)+(b.time?' in the '+clock24(b.time,b.track):'')+', up '+fp(pnl(b))+'.':'None of them came off.')+(d.wait?' '+_mrCap(_mrPl(d.wait,'bet'))+' still waiting for a result.':''))+'</p>'
    +'<button type="button" class="go" onclick="evDay()">See your day</button></section>';
}
function evDay(){
  const virt=_evDay().virt;
  mrClose();navTo('stats');_nuStPickScope(virt?'virt':'real');_nuStOpenDay(td());
}

// ── How each story got on ──
function _evYours(e){
  return _rcYoursInResult(e.res).map(function(y){
    const h=e.run.find(function(x){return x.key===_rcTmwKey(y.horse);}),say=_rcStakeText(y)||(y.wl?'You track it':'');
    return h&&say?y.horse+' '+(h.n===1?'won':h.n?'was '+ordinal(h.n):_rcFinishText(h.p))+'. '+say+'.':'';
  }).filter(Boolean);
}
// Where your Knockout or shortlist landed in this race
function _evPick(r,e){
  const c=_rcValNormCourse(r.raw),p=(_pk&&_pk.rows||[]).find(function(x){const k=String(x.id).split('|');return k[0]===td()&&_rcValNormCourse(k[1])===c&&timeToMins(k[2],r.raw)===r.m&&(x.horses||[]).length===1;});
  const h=p&&e.run.find(function(x){return x.key===_rcTmwKey(p.horses[0]);});
  return h?'You landed on '+h.h+', '+(h.n===1?'and it won.':h.n?'and it was '+ordinal(h.n)+'.':'which '+_rcFinishText(h.p)+'.'):'';
}
function _evLeadHTML(s){
  const r=s.race,e=_evRes(r);
  if(!e||!e.won.length)return'<h2>'+_rcEsc(r.t+' at '+r.course)+'</h2><p>The result isn’t in yet.</p>';
  const w=e.won[0],two=e.run.find(function(x){return x.n===2;}),three=e.run.find(function(x){return x.n===3;}),yours=_evYours(e),pick=_evPick(r,e);
  const by=two&&two.by>0?formatBeatenDistance(two.by).replace(/^(nose|head|neck)$/,'a $1').replace('short-head','a short head').replace(/ ?1\/4/,'¼').replace(/ ?1\/2/,'½').replace(/ ?3\/4/,'¾'):'';
  return'<h2>'+_rcEsc(_evHead(s,e))+'</h2><div class="at">'+[[r.t,r.course],[w.sp||'–','Winner’s price'],[e.run.length,'Ran']].map(function(x){return'<div><b>'+_rcEsc(String(x[0]))+'</b><span>'+_rcEsc(x[1])+'</span></div>';}).join('')+'</div>'
    +'<p>'+_rcEsc(_evWon(e)+(w.j&&e.won.length===1?', ridden by '+w.j+(w.t?' for '+w.t:''):'')+'.'+(two&&e.won.length===1?' '+two.h+' was second'+(by?', beaten '+by:'')+(three?', with '+three.h+' third':'')+'.':''))+'</p>'
    +(pick?'<p>'+_rcEsc(pick)+'</p>':'')
    +(yours.length?'<h4>Yours in the race</h4><ul>'+yours.map(function(t){return'<li>'+_rcEsc(t)+'</li>';}).join('')+'</ul>':'')
    +'<div class="do one"><button type="button" class="nu-btn nu-btn-dark" onclick="mrRace('+_mr.stories.indexOf(s)+',0)">See the result</button></div>';
}
function _evHead(s,e){return mwSay('evehead',MW_EVE,{horse:_mrJoin(e.won.map(function(x){return x.h;})),time:s.race.t,course:s.race.course});}
// {h, n, text, link}, or null for one with nothing to look back on
function _evStory(s){
  if(s.key==='news:fixture'||s.quiet)return null;
  const one=s.race||(s.today.length===1&&!s.today[0].horse&&s.kind==null?s.today[0].r:null);
  if(one){
    const e=_evRes(one);
    return{h:one.t+' at '+one.course,text:e&&e.won.length?_evWon(e)+'. '+(_evPick(one,e)||_evYours(e)[0]||''):'The result isn’t in yet.',link:e?'See the result':'See the race'};
  }
  if(s.today[0].horse){
    const ran=s.today.map(function(x){return{x:x,h:_evOf(x)};}).filter(function(y){return y.h;}),n=ran.length;
    const won=ran.filter(function(y){return y.h.n===1;}),near=ran.filter(function(y){return y.h.n>1;}).sort(function(a,b){return a.h.n-b.h.n;})[0];
    if(s.key==='tracker')return{h:n===1?ran[0].h.h+' '+(ran[0].h.n===1?'won':'ran'):'How your horses ran',text:n?_mrJoin(ran.slice(0,4).map(function(y){return y.h.h+' '+(y.h.n>1?'was ':'')+_evPlace(y.h);}))+(n>4?', and '+_mrN(n-4)+' more':'')+'.':'The results aren’t in yet.',link:n===1?'See the result':'See them all'};
    const who=s.who||_mrSurname(s.today[0].name);
    return{h:!n?s.head:won.length?_mrCap(_nuStWinners(won.length).replace(/^\d+/,function(d){return _mrN(+d);}))+' for '+who:'No winners for '+who,
      text:!n?'The results aren’t in yet.':(won.length?_mrJoin(won.map(function(y){return y.h.h+(y.h.sp?' at '+y.h.sp:'');}))+', from '+_mrPl(n,s.kind==='trainer'?'runner':'ride')+'.':'From '+_mrPl(n,s.kind==='trainer'?'runner':'ride')+'.'+(near?' '+near.h.h+' came closest, '+ordinal(near.h.n)+'.':'')),link:n===1?'See the result':'See all '+_mrN(s.today.length)};
  }
  // A course, a kind of race, a class or a trip: what you did there
  const day=_evDay(),mine=day?day.bets.filter(function(b){return s.today.some(function(x){return _rcValNormCourse(x.r.raw)===_rcValNormCourse(b.track)&&timeToMins(b.time,b.track)===x.r.m;});}):[];
  const sum=_nuStSum(mine),won=mine.filter(_statWon).length;
  return{h:s.head,text:mine.length?'You had '+_mrPl(mine.length,'bet')+' '+(s.kind==='course'?'there':s.who||'there')+', '+(won?_mrPl(won,'winner'):'no winners')+(Math.abs(sum)<.005?', all square.':', '+(sum>0?'up ':'down ')+fp(Math.abs(sum))+'.'):'You had no bets '+(s.kind==='course'?'there':s.who||'there')+' today.',link:s.today.length===1?'See the result':'See all '+_mrN(s.today.length)};
}
// Horses of yours that ran and haven't had their review
function _evToReview(){
  const out=[];
  _rcResults().filter(_rcHasResult).forEach(function(res){
    _rcYoursInResult(res).forEach(function(y){if(y.wl&&y.wl.betReadiness!=='cold'&&!_rcReviewed(y.wl.id))out.push({h:y.horse,id:String(y.wl.id),key:_rcResKey(res)});});
  });
  return out;
}
function evReview(key,id){mrClose();_rcReviewResult(key,id);}

// ── On the page ──
function _evCardHTML(){
  const s=_mr.stories[0],e=s.race&&_evRes(s.race),d=_evDay(),head=e&&e.won.length?_evHead(s,e):d?_evDaySay(d)+' on the day':'How today’s races went';
  return'<button type="button" class="nu-mr-in" onclick="mrOpen()"><span class="k"><span>The Evening Read</span><span>Today’s racing is done</span></span><strong>'+_rcEsc(head)+'</strong><span class="s">'
    +_rcEsc((e&&e.won.length?_evWon(e)+'. ':'')+(d?'You had '+_nuStWinners(d.won).toLowerCase()+' from '+d.bets.length+', '+(d.sum?_nuStUpDown(d.sum):'all square')+(d.virt?' (virtual)':'')+'.':'See how this morning’s stories got on.'))+'</span></button>';
}
function _evPageHTML(){
  const day=new Date(_mr.day+'T12:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}),d=_evDay(),todo=_evToReview(),a=_mr.stories[0];
  const rest=_mr.stories.map(function(s,i){return{s:s,i:i};}).slice(a.race?1:0).map(function(x){return{e:_evStory(x.s),i:x.i};}).filter(function(x){return x.e;});
  return'<article class="nu-mr-p"><div class="mast"><h1>The Evening Read</h1><div><span>'+day+'</span><span>'+_mrPl(_mr.races.length,'race').replace(/^./,function(c){return c.toUpperCase();})+' run</span></div></div>'
    +(a.race?'<section class="lead">'+_evLeadHTML(a)+'</section>':'')+(d?_evDayHTML(d):'')
    +(rest.length?'<section class="ground"><h4 style="margin:0;">How this morning’s stories got on</h4></section>':'')
    +rest.map(function(x,k){return'<section class="wide"'+(k?'':' style="border-top:0;"')+'><h3>'+_rcEsc(x.e.h)+'</h3><p>'+_rcEsc(x.e.text.trim())+'</p><button type="button" class="go" onclick="mrGo('+x.i+')" aria-label="'+_rcEsc(x.e.link+'. '+x.e.h)+'">'+_rcEsc(x.e.link)+'</button></section>';}).join('')
    +(todo.length?'<section class="wide"><h3>While it’s fresh</h3><p>'+_rcEsc(_mrJoin(todo.slice(0,3).map(function(x){return x.h;}).concat(todo.length>3?[_mrN(todo.length-3)+' more']:[]))+' ran today and '+(todo.length===1?'needs':'need')+' a review.')+'</p><button type="button" class="go" data-k="'+_rcEsc(todo[0].key)+'" data-i="'+_rcEsc(todo[0].id)+'" onclick="evReview(this.dataset.k,this.dataset.i)">Review '+_rcEsc(todo[0].h)+'</button></section>':'')
    +'<p class="end">The Morning Read is back tomorrow with the new cards.</p></article>';
}
