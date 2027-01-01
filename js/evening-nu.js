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
    return{h:stripCountrySuffix(x.horse||x.name||''),key:_rcTmwKey(x.horse||x.name),n:/^\d+$/.test(p)?+p:0,p:p,sp:String(x.sp||'').replace(/\s*[FJC]+\d*$/i,''),j:_mrClean(x.jockey),t:_mrClean(x.trainer),by:parseFloat(x.ovr_btn||x.btn)||0,silk:_rcSilkSrc(x)};
  });
  return{res:res,run:run,won:run.filter(function(x){return x.n===1;})};
}
function _evOf(x){const e=_evRes(x.r);return e?e.run.find(function(h){return h.key===_rcTmwKey(x.horse);})||null:null;}
function _evPlace(h){return h.n?h.n===1?'won':ordinal(h.n):h.p&&h.p!=='-'?_rcFinishText(h.p):'finished out of the places';}
function _evWon(e){return _mrJoin(e.won.map(function(x){return x.h;}))+(e.won.length>1?' dead-heated':' won')+(e.won.length===1&&e.won[0].sp?' at '+e.won[0].sp:'');}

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
// How you were on a horse today, every way at once: a bet, Knockout, a league, the tracker
function _evNew(w){return!!w.createdAt&&w.createdAt>=new Date(td()+'T00:00').getTime();}
function _evWays(r,h){
  const c=_rcValNormCourse(r.raw),here=function(course,time){return!course||_rcValNormCourse(course)===c&&(!time||timeToMins(time,r.raw)===r.m);};
  const bet=function(l){return l.filter(function(b){return b.date===td()&&!['void','nr'].includes(b.result)&&_rcTmwKey(b.horse)===h.key&&here(b.track,b.time);});};
  const real=bet(D.bets||[]),virt=real.length?[]:bet(vBets()),t=getWL().find(function(w){return _rcTmwKey(w.horse)===h.key&&w.betReadiness!=='cold';});
  const ko=_evPicks().find(function(p){return here(p.course,p.race_time)&&_rcTmwKey(p.horses[0])===h.key;});
  const lg=_evLeague().filter(function(p){return here(p.course,p.race_time)&&_rcTmwKey(p.horse)===h.key;}).map(function(p){return p.league;});
  return{bets:real.length?real:virt,virt:!!virt.length,ko:ko?ko.kind:'',lg:[...new Set(lg)],track:t?_evNew(t)?'new':'old':''};
}
function _evOn(w){return w.bets.length||w.ko||w.lg.length||w.track==='old';}
function _evPicks(){return _pkStats(_pkStore().rows.filter(function(p){return p.race_date===td();})).picks;}
function _evLeague(){
  const out=[];
  _lgMyLeagues.forEach(function(l){(_lgMyPicks[l.id]||[]).forEach(function(p){if(p.pick_date===td()&&p.horse&&!_lgCalledOff(p))out.push(Object.assign({},p,{league:l.name}));});});
  return out;
}
// "You backed it, landed on it in Knockout and picked it in Saturday Club. The bet made £45."
function _evWaysSay(w){
  const a=[];
  if(w.bets.length)a.push('backed it'+(w.virt?' with a virtual bet':''));
  if(w.ko)a.push('landed on it '+(w.ko==='shortlist'?'from a shortlist':'in Knockout'));
  if(w.lg.length)a.push('picked it in '+(w.lg.length>2?_mrN(w.lg.length)+' leagues':_mrJoin(w.lg)));
  const done=w.bets.filter(_nuStSettled),v=_nuStSum(done);
  return[a.length?'You '+_mrJoin(a)+'.':'',done.length?Math.abs(v)<.005?'The bet came out level.':'The bet '+(v>0?'made ':'lost ')+fp(Math.abs(v)).replace(/\.00$/,'')+'.':w.bets.length?'The bet is still to settle.':'',
    w.track==='old'?a.length?'You track it too.':'You track it.':w.track?'It’s new to your tracker today.':''].filter(Boolean).join(' ');
}
// Every runner of yours that has a result: {r, h, w}
function _evMine(){
  const out=[];
  _mr.races.forEach(function(r){const e=_evRes(r);if(e&&e.won.length)e.run.forEach(function(h){const w=_evWays(r,h);if(_evOn(w)||w.track)out.push({r:r,h:h,w:w});});});
  return out;
}
function _evRow(t,a,b){return'<div><dt>'+_rcEsc(t)+'</dt><dd>'+_rcEsc(a)+'</dd>'+(b?'<dd>'+_rcEsc(b)+'</dd>':'')+'</div>';}
function _evFrom(l){const n=l.filter(function(x){return x.h.n===1;}).length;return _nuStWinners(n)+' from '+l.length;}
function _evDayHTML(d,mine){
  const rows=[],ko=mine.filter(function(x){return x.w.ko;}),lg=mine.filter(function(x){return x.w.lg.length;}),old=mine.filter(function(x){return x.w.track==='old';}),fresh=getWL().filter(function(w){return w.horse&&w.betReadiness!=='cold'&&_evNew(w);});
  if(d)rows.push(_evRow(d.virt?'Virtual bets':'Bets',_nuStWinners(d.won)+' from '+d.bets.length+(d.said?', prices said '+d.said:'')));
  if(ko.length)rows.push(_evRow('Knockout',_evFrom(ko)));
  if(lg.length)rows.push(_evRow('Leagues',_evFrom(lg)));
  if(old.length)rows.push(_evRow('Tracker',_evFrom(old)));
  if(!rows.length&&!fresh.length)return'';
  const won=mine.filter(function(x){return x.h.n===1&&_evOn(x.w);}).map(function(x){return{x:x,n:x.w.bets.length*2+!!x.w.ko+!!x.w.lg.length+(x.w.track==='old')};}).sort(function(a,b){return b.n-a.n||a.x.r.m-b.x.r.m;}).map(function(y){return y.x;});
  return'<section class="wide"><h3>Your day'+(d?': '+_rcEsc(_evDaySay(d).toLowerCase()):'')+'</h3>'+(rows.length?'<dl>'+rows.join('')+'</dl>':'')
    +(d&&d.wait?'<p>'+_mrCap(_mrPl(d.wait,'bet'))+' still waiting for a result.</p>':'')
    +(won.length?'<h4>'+(won.length===1?'The winner':'Winners')+' you were on</h4><ul>'+won.slice(0,5).map(function(x){return'<li><b>'+_rcEsc(x.h.h+(x.h.sp?', '+x.h.sp:''))+'.</b> '+_rcEsc(_evWaysSay(x.w))+'</li>';}).join('')+(won.length>5?'<li>And '+_mrN(won.length-5)+' more.</li>':'')+'</ul>':'')
    +(fresh.length?'<p>'+_rcEsc('New to your tracker today: '+_mrJoin(fresh.slice(0,4).map(function(w){return stripCountrySuffix(w.horse);}).concat(fresh.length>4?[_mrN(fresh.length-4)+' more']:[])))+'.</p>':'')
    +(d?'<button type="button" class="go" onclick="evDay()">See your day</button>':'')+'</section>';
}
// Leaving for your day or a review, and coming back to the same spot
let _evY=0,_evAgain=false;
function _evLeave(){const el=document.getElementById('nu-mr');_evY=_mrPage&&_mrPage.list!=null?_mrPage.y:el?el.scrollTop:0;}
function evResults(){_evLeave();mrClose();_rcFromRead=true;navTo('results');rcSwRenderUI();}
function evDay(){
  const virt=_evDay().virt;
  _evLeave();mrClose();navTo('stats');_nuStPickScope(virt?'virt':'real');_nuStOpenDay(td(),true);
}
function evBack(){
  _nuStDay='';_nuStFromRead=false;
  navTo('today');mrRender();
  if(!_mr)return;
  mrOpen();document.getElementById('nu-mr').scrollTop=_evY;
}
// A review opened from here has closed (rvClose)
function evReviewed(){if(!_evAgain)return;_evAgain=false;if(CARDS[cur].id==='today')evBack();}

// ── The day's racing, whoever you were on ──
const _EV_TIMES=['','','double','treble','four-timer','five-timer'];
// Jockeys or trainers with the most winners: {head, text}, or null if nobody had two
function _evTop(list,kind){
  const by={};
  list.forEach(function(x){x.e.run.forEach(function(h){const k=personKey(h[kind]);if(!k)return;const p=by[k]=by[k]||{name:h[kind],ran:0,won:[]};p.ran++;if(h.n===1)p.won.push({h:h,r:x.r});});});
  const all=Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return b.won.length-a.won.length||a.ran-b.ran;}),n=all.length?all[0].won.length:0,top=all.filter(function(p){return p.won.length===n;});
  if(n<2)return null;
  const p=top[0],did=_EV_TIMES[n]?'a '+_EV_TIMES[n]:_mrN(n)+' winners',j=kind==='j',at=_mrWhere(p.won.map(function(w){return w.r;}));
  if(top.length===1)return{head:_mrSurname(p.name)+(j?' rides ':' lands ')+did,text:p.name+' won with '+_mrJoin(p.won.map(function(w){return w.h.h+(w.h.sp?' ('+w.h.sp+')':'');}))+', from '+_mrPl(p.ran,j?'ride':'runner')+(at.length===1?', all at '+at[0]:'')+'.'};
  if(top.length<4)return{head:_mrCap(_mrN(n))+' each for '+_mrJoin(top.map(function(x){return _mrSurname(x.name);})),text:_mrJoin(top.map(function(x){return x.name+' (from '+x.ran+')';}))+' had the most winners of any '+(j?'jockey':'trainer')+'.'};
  return{head:_mrCap(_mrN(top.length))+(j?' jockeys':' trainers')+' on '+did,text:'Nobody had more than '+_mrN(n)+'. '+p.name+' did it from '+(p.ran===n?'just ':'')+_mrPl(p.ran,j?'ride':'runner')+'.'};
}
function _evLen(by){return formatBeatenDistance(by).replace(/^(nose|head|neck)$/,'a $1').replace('short-head','a short head').replace(/ ?1\/4/,'¼').replace(/ ?1\/2/,'½').replace(/ ?3\/4/,'¾');}
function _evDec(h){const o=_lgParseOdds(h.sp);return o?o.dec:0;}
// The favourite, and whether it (or one it shared it with) won. null without the prices to tell
function _evFav(e){
  const p=e.run.map(function(h){return{h:h,o:_evDec(h)};}).filter(function(y){return y.o>1;}).sort(function(a,b){return a.o-b.o;});
  return p.length<2||p.length<e.run.length*.6?null:{h:p[0].h,o:p[0].o,won:p.some(function(y){return y.o===p[0].o&&y.h.n===1;})};
}
function _evRacingHTML(){
  const home=_mr.races.filter(function(r){return isHomeCourse(r.raw);}),all=home.length?home:_mr.races,list=all.map(function(r){return{r:r,e:_evRes(r)};}).filter(function(x){return x.e&&x.e.won.length;}),left=all.length-list.length;
  if(list.length<3)return'';
  const dec=_evDec,at=function(x){return x.r.t+' '+x.r.course;},rows=[];
  const win=list.map(function(x){const w=x.e.won[0],two=x.e.run.find(function(h){return h.n===2;});return{x:x,w:w,o:dec(w),by:x.e.won.length===1&&two?two.by:0};});
  // The big races first, apart from the one that leads the page
  list.map(function(x){return{x:x,p:_mrPat(x.r)};}).filter(function(y){return y.p&&!(_mr.stories[0].race===y.x.r);}).sort(function(a,b){return a.p.s-b.p.s||a.x.r.m-b.x.r.m;}).slice(0,3).forEach(function(y){rows.push(_evRow(y.p.w,_evWon(y.x.e)+', '+at(y.x)));});
  const big=win.slice().sort(function(a,b){return b.o-a.o;})[0],easy=win.slice().sort(function(a,b){return b.by-a.by;})[0];
  if(big.o>1)rows.push(_evRow('Biggest price',big.w.h+' at '+big.w.sp+', '+at(big.x)));
  let favs=0,got=0,shock=null;
  list.forEach(function(x){
    const f=_evFav(x.e);
    if(!f)return;
    favs++;
    if(f.won)got++;
    else if(f.o<2&&(!shock||f.o<shock.o))shock={o:f.o,h:f.h,x:x};
  });
  if(favs>2)rows.push(_evRow('Favourites','Won '+got+' of '+favs+' races'));
  if(shock)rows.push(_evRow('Turned over',shock.h.h+' at '+shock.h.sp+', '+at(shock.x)));
  if(easy.by>=5)rows.push(_evRow('Easiest win',easy.w.h+' by '+_evLen(easy.by)+', '+at(easy.x)));
  const j=_evTop(list,'j'),t=_evTop(list,'t'),box=function(x){return'<section><h3>'+_rcEsc(x.head)+'</h3><p>'+_rcEsc(x.text)+'</p></section>';};
  return'<section class="ground"><h4 style="margin:0 0 10px;">Who had a good day</h4></section>'+(j&&t?'<div class="two" style="border-top:0;">'+box(j)+box(t)+'</div>':j||t?box(j||t):'')
    +'<section class="wide"><h3>Around the tracks</h3><dl>'+rows.join('')+'</dl>'+(left?'<p>'+_mrCap(_mrPl(left,'result'))+(left===1?' isn’t':' aren’t')+' in yet.</p>':'')+'<button type="button" class="go" onclick="evResults()">See all the results</button></section>';
}
// The next festival in the next two weeks
function _evNext(){
  for(let i=1;i<15;i++){
    const d=new Date(_mr.day+'T12:00');d.setDate(d.getDate()+i);
    const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),f=getFixtureForDate(k)[0];
    if(f&&f.dates[0]===k)return' Next big one: '+f.name+(f.name.includes(f.course)?'':' at '+f.course)+', '+(i===1?'tomorrow':d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}))+'.';
  }
  return'';
}

// ── How each story got on ──
function _evYours(r,e){
  return e.run.map(function(h){return{h:h,w:_evWays(r,h)};}).filter(function(x){return _evOn(x.w)||x.w.track;}).sort(function(a,b){return(a.h.n||99)-(b.h.n||99);})
    .map(function(x){return x.h.h+' '+(x.h.n===1?'won':x.h.n?'was '+ordinal(x.h.n):_rcFinishText(x.h.p))+'. '+_evWaysSay(x.w);});
}
function _evLeadHTML(s){
  const r=s.race,e=_evRes(r);
  if(!e||!e.won.length)return'<h2>'+_rcEsc(r.t+' at '+r.course)+'</h2><p>The result isn’t in yet.</p>';
  const w=e.won[0],two=e.run.find(function(x){return x.n===2;}),three=e.run.find(function(x){return x.n===3;}),yours=_evYours(r,e);
  const by=two&&two.by>0?_evLen(two.by):'';
  return'<h2>'+_rcEsc(_evHead(s,e))+'</h2><div class="at">'+[[r.t,r.course],[w.sp||'–','Winner’s price'],[e.run.length,'Ran']].map(function(x){return'<div><b>'+_rcEsc(String(x[0]))+'</b><span>'+_rcEsc(x[1])+'</span></div>';}).join('')+'</div>'
    +'<p>'+_rcEsc(_evWon(e)+(w.j&&e.won.length===1?', ridden by '+w.j+(w.t?' for '+w.t:''):'')+'.'+(two&&e.won.length===1?' '+two.h+' was second'+(by?', beaten '+by:'')+(three?', with '+three.h+' third':'')+'.':''))+'</p>'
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
    return{h:one.t+' at '+one.course,text:e&&e.won.length?_evWon(e)+'. '+(_evYours(one,e)[0]||''):'The result isn’t in yet.',link:e?'See the result':'See the race'};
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
    _rcYoursInResult(res).forEach(function(y){if(y.wl&&y.wl.betReadiness!=='cold'&&!_rcReviewed(y.wl.id))out.push({h:y.horse,fresh:_evNew(y.wl),id:String(y.wl.id),key:_rcResKey(res)});});
  });
  return out.sort(function(a,b){return a.fresh-b.fresh;});
}
function evReview(key,id){_evLeave();mrClose();_evAgain=true;_rcReviewResult(key,id);}
function _evTodoSay(todo){
  const say=function(l){return _mrJoin(l.slice(0,3).map(function(x){return x.h;}).concat(l.length>3?[_mrN(l.length-3)+' more']:[]));},old=todo.filter(function(x){return!x.fresh;}),now=todo.filter(function(x){return x.fresh;});
  return(old.length?say(old)+' ran today and '+(old.length===1?'needs':'need')+' a review. ':'')+(now.length?'You added '+say(now)+' today. Write down what you saw.':'');
}

// ── A story's races ──
// "Your bet and Knockout pick", or '' where you had nothing on it
function _evYourWord(w){
  const a=[w.bets.length?w.virt?'virtual bet':'bet':'',w.ko?'Knockout pick':'',w.lg.length?'league pick':''].filter(Boolean);
  return a.length?'Your '+_mrJoin(a):w.track==='old'?'You track it':'';
}
// A race that's been run: who won, or how the story's horse did, and yours in it
function _evRowHTML(x,one){
  const e=_evRes(x.r),h=e&&(x.horse?_evOf(x):e.won[0]);
  if(!h)return'';
  const mine=x.horse?[]:e.run.map(function(k){return{k:k,t:_evYourWord(_evWays(x.r,k))};}).filter(function(y){return y.t;}).sort(function(a,b){return(a.k.n||99)-(b.k.n||99);});
  const say=x.horse?_evYourWord(_evWays(x.r,h)):mine.slice(0,2).map(function(y){return y.k.n===1?y.t:(y.t==='You track it'?'You track '+y.k.h+', ':y.t+' '+y.k.h+' ')+(y.k.n?'was '+ordinal(y.k.n):_rcFinishText(y.k.p));}).join('. ');
  const where=[one?_mrTrip(x.r.f):x.r.course,x.horse?h.sp:e.run.length+' ran'].filter(Boolean).join(', ');
  return'<b>'+_rcEsc(x.r.t)+'</b>'+(h.silk?'<img src="'+h.silk+'" alt="" loading="lazy" onerror="this.remove()">':'')
    +'<span><strong>'+_rcEsc(x.horse?h.h:_mrJoin(e.won.map(function(w){return w.h;})))+'</strong><small>'+_rcEsc(where)+'</small>'+(say?'<em>'+_rcEsc(say)+'</em>':'')+'</span>'
    +'<i'+(x.horse&&h.n===1?' class="w"':'')+'>'+_rcEsc(x.horse?h.n===1?'Won':h.n?ordinal(h.n):h.p&&h.p!=='-'?h.p:'–':h.sp||'')+'</i>';
}
// Under the title once it's all over: your day there, then the favourites
function _evListSub(s){
  const st=_evStory(s),f=s.today[0].horse?[]:s.today.map(function(x){const e=_evRes(x.r);return e&&e.won.length?_evFav(e):null;}).filter(Boolean),won=f.filter(function(x){return x.won;}).length;
  return(st?(s.who&&s.today[0].horse&&st.h!==s.head?st.h+'. ':'')+st.text.trim():'')+(f.length>2?' Favourites won '+(won?_mrN(won):'none')+' of the '+_mrN(f.length)+'.':'');
}

// ── On the page ──
function _evCardHTML(){
  const s=_mr.stories[0],e=s.race&&_evRes(s.race),d=_evDay(),head=e&&e.won.length?_evHead(s,e):d?_evDaySay(d)+' on the day':'How today’s races went';
  return'<button type="button" class="nu-mr-in" onclick="mrOpen()"><span class="k"><span>The Evening Read</span><span>Today’s racing is done</span></span><strong>'+_rcEsc(head)+'</strong><span class="s">'
    +_rcEsc((e&&e.won.length?_evWon(e)+'. ':'')+(d?'You had '+_nuStWinners(d.won).toLowerCase()+' from '+d.bets.length+', '+(d.sum?_nuStUpDown(d.sum):'all square')+(d.virt?' (virtual)':'')+'.':_evCardSay()))+'</span></button>';
}
// With no bets: your Knockout picks, or who had the day
function _evCardSay(){
  const ko=_evMine().filter(function(x){return x.w.ko;});
  return ko.length?'You landed on '+_nuStWinners(ko.filter(function(x){return x.h.n===1;}).length).toLowerCase()+' from '+ko.length+' in Knockout.':'See who had a good day, and how this morning’s stories got on.';
}
function _evPageHTML(){
  const day=new Date(_mr.day+'T12:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}),d=_evDay(),todo=_evToReview(),a=_mr.stories[0];
  const rest=_mr.stories.map(function(s,i){return{s:s,i:i};}).slice(a.race?1:0).map(function(x){return{e:_evStory(x.s),i:x.i};}).filter(function(x){return x.e;});
  return'<article class="nu-mr-p"><div class="mast"><h1>The Evening Read</h1><div><span>'+day+'</span><span>'+_mrPl(_mr.races.length,'race').replace(/^./,function(c){return c.toUpperCase();})+' run</span></div></div>'
    +(a.race?'<section class="lead">'+_evLeadHTML(a)+'</section>':'')+_evRacingHTML()+_evDayHTML(d,_evMine())
    +(rest.length?'<section class="ground"><h4 style="margin:0;">How this morning’s stories got on</h4></section>':'')
    +rest.map(function(x,k){return'<section class="wide"'+(k?'':' style="border-top:0;"')+'><h3>'+_rcEsc(x.e.h)+'</h3><p>'+_rcEsc(x.e.text.trim())+'</p><button type="button" class="go" onclick="mrGo('+x.i+')" aria-label="'+_rcEsc(x.e.link+'. '+x.e.h)+'">'+_rcEsc(x.e.link)+'</button></section>';}).join('')
    +(todo.length?'<section class="wide"><h3>While it’s fresh</h3><p>'+_rcEsc(_evTodoSay(todo).trim())+'</p><button type="button" class="go" data-k="'+_rcEsc(todo[0].key)+'" data-i="'+_rcEsc(todo[0].id)+'" onclick="evReview(this.dataset.k,this.dataset.i)">Review '+_rcEsc(todo[0].h)+'</button></section>':'')
    +'<p class="end">The Morning Read is back tomorrow with the new cards.'+_rcEsc(_evNext())+'</p></article>';
}
