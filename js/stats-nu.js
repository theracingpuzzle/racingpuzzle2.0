// ─── UI-NEW: STATS ───
// Real money or Virtual, then a strip of months. "All" is the overview: your
// winners against what the prices expected, then your days, and rows that open
// for Coach, reviews and which checks pay. A day opens a page of its own. A
// month (or "See all bets") lists the bets day by day.
// All drawn into #st-nu-root. renderStats()/renderHist() in dashboard.js call
// _nuRenderStats() whenever document.body has 'ui-new'.

// ── small shared builders ──
function _nuSeg(label,on,handler){
  return '<button class="nu-seg-btn'+(on?' on':'')+'" onclick="'+handler+'">'+label+'</button>';
}
function _nuPill(label,on,handler){
  return '<button class="nu-fpill'+(on?' on':'')+'" onclick="'+handler+'">'+label+'</button>';
}

// ═══════════════════════════════════════════════════════════
// STATS
// ═══════════════════════════════════════════════════════════

window._nuStCut = 'discipline';
let _nuStScopePick='';    // 'real' | 'virt' (yours) | 'model' | 'picks' (js/picks.js), '' until chosen
let _nuStMonth='all';     // 'all' or YYYY-MM
let _nuStTab='bets';      // which list: bets | win | place | loss | gaps | from
let _nuStAllBets=false;   // All: the bets instead of the overview
let _nuStQuery='';
let _nuStShown=30;
let _nuStAllRows=false;
let _nuStDay='';           // YYYY-MM-DD while that day's page is open
let _nuStDayY=0;          // where the overview was when you opened it
let _nuStAllDays=false;
let _nuStFromRead=false;  // that day was opened from the Evening Read
let _nuStOpen='';         // which row is open: coach | eye | prep

function _nuSetStCut(c){ window._nuStCut=c; _nuStAllRows=false; _nuRenderStats(); }
function _nuStPickScope(s){ _nuStScopePick=s; _nuStMonth='all'; _nuStShowBets(false); }
function _nuStPickMonth(m){ _nuStMonth=m; _nuStShowBets(false); }
function _nuStShowBets(on,tab){ _nuStAllBets=on; _nuStTab=tab||'bets'; _nuStQuery=''; _nuStShown=30; _nuStDay=''; _nuRenderStats(true); }
function _nuStOpenDay(d,read){
  _nuStFromRead=!!read;
  const box=document.getElementById('st-nu-root').closest('.cin');
  _nuStDayY=box?box.scrollTop:0;
  _nuStDay=d;_nuRenderStats(true);
}
function _nuStCloseDay(){
  _nuStDay='';_nuStFromRead=false;_nuRenderStats();
  const box=document.getElementById('st-nu-root').closest('.cin');
  if(box)box.scrollTop=_nuStDayY;
}
function _nuStPickTab(tab){ _nuStTab=tab; _nuStShown=30; _nuRenderStats(); }
function _nuStToggleRow(k){ _nuStOpen=_nuStOpen===k?'':k; _nuRenderStats(); }
function _nuStSearch(el){
  _nuStQuery=el.value;_nuStShown=30;
  // Only the list is redrawn, so the keyboard stays up
  document.getElementById('st-bet-list').innerHTML=_nuStBetListHTML(_nuStPeriodBets());
}
function _nuStMore(){
  _nuStShown+=30;
  document.getElementById('st-bet-list').innerHTML=_nuStBetListHTML(_nuStPeriodBets());
}

const _nuStSettled=function(b){return !!b.result&&!['pending','void','nr'].includes(b.result);};
const _nuStWaiting=function(b){return !b.result||b.result==='pending';};
const _nuStSum=function(bets){return bets.reduce(function(a,b){return a+(pnl(b)||0);},0);};
const _nuStStaked=function(bets){return bets.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);};
const _nuStRoi=function(bets){const s=_nuStStaked(bets);return s>0?_nuStSum(bets)/s*100:0;};
const _nuStPct=function(v){const r=Math.round(v);return(r>0?'+':'')+r+'%';};
const _nuStCash=function(v){return fp(v).replace(/\.00$/,'');};
// ── Against the prices ──
// Evens should win half the time, 3/1 a quarter. Add that up over the bets and
// it's how many winners the prices expected, about the number that breaks even.
// Bets with no odds saved can't be counted either way.
function _nuStAgainst(bets){
  const priced=bets.filter(function(b){return parseFloat(b.odds)>1;});
  return{n:priced.length,won:priced.filter(function(b){return b.betType==='place'?_statInFrame(b):_statWon(b);}).length,
    said:priced.reduce(function(a,b){return a+1/parseFloat(b.odds);},0)};
}
const _nuStSaid=function(v){return v<.5?'under 1':String(Math.round(v));};
const _nuStWinners=function(n){return(n||'No')+' winner'+(n===1?'':'s');};
const _nuStBetsN=function(n){return n+' bet'+(n===1?'':'s');};
function _nuStUpDown(v,cap){return Math.abs(v)<.005?(cap?'Level':'level'):(v>0?(cap?'Up ':'up '):(cap?'Down ':'down '))+fp(Math.abs(v));}

// Real money, unless there are only virtual bets to show
function _nuStScope(){
  const p=_nuStScopePick;
  if(p==='model'?vIsSplit():p==='virt'?!vIsSplit()||vBets().length:p)return p;
  return (D.bets||[]).length?'real':vBets().length?'virt':vIsSplit()?'model':'real';
}
function _nuStBets(){
  const scope=_nuStScope();
  if(scope==='model')return vBets(true);
  const bets=scope==='virt'?vBets():D.bets||[];
  return window._ownStudyOnly?bets.filter(function(b){return b.source==='Own Form Study';}):bets;
}
function _nuStPeriodBets(){
  const all=_nuStBets();
  return _nuStMonth==='all'?all:all.filter(function(b){return(b.date||'').slice(0,7)===_nuStMonth;});
}

function _nuStMonthsHTML(bets){
  const months=[...new Set(bets.map(function(b){return(b.date||'').slice(0,7);}).filter(function(m){return m.length===7;}))].sort().reverse();
  if(months.length<2&&_nuStMonth==='all')return''; // All and the one month would say the same
  const year=td().slice(0,4);
  const tile=function(key,label,set){
    const v=_nuStSum(set.filter(_nuStSettled)),on=_nuStMonth===key;
    const money=Math.abs(v)<.005?'level':(v>0?'+£':'-£')+(Math.abs(v)<100?Math.abs(v).toFixed(2):Math.round(Math.abs(v)));
    return '<button class="nu-time'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="_nuStPickMonth(\''+key+'\')"><span class="nu-time-t">'+label+'</span><span class="nu-time-l">'+(set.some(_nuStSettled)?money:'Waiting')+'</span></button>';
  };
  return '<div class="nu-time-strip nu-st-months" role="group" aria-label="Month">'+tile('all','All',bets)
    +months.map(function(m){
      const name=new Date(m+'-15T12:00').toLocaleDateString('en-GB',{month:'short'}).slice(0,3);
      return tile(m,name+(m.slice(0,4)===year?'':' '+m.slice(2,4)),bets.filter(function(b){return(b.date||'').slice(0,7)===m;}));
    }).join('')+'</div>';
}

function _nuStHeadlineHTML(settled){
  const v=_nuStSum(settled),n=settled.length;
  const wins=settled.filter(_statWon).length,places=settled.filter(_statPlaced).length;
  if(!n)return '<div class="nu-st-head"><div class="nu-st-head-v">No results yet</div></div>';
  return '<div class="nu-st-head"><div><div class="nu-st-head-v">'+_nuStUpDown(v,true)+'</div>'
      +'<div class="nu-st-head-s">'+wins+' winner'+(wins===1?'':'s')+(places?' and '+places+' placed':'')+' from '+n+' bet'+(n===1?'':'s')+'</div></div>'
    +'<div class="nu-st-head-r"><div class="nu-st-head-roi'+(v<0?' down':'')+'">'+_nuStPct(_nuStRoi(settled))+'</div><div class="nu-st-head-s">return on stakes</div></div></div>';
}

// The top of the overview. Under five results it's too soon to talk about prices
function _nuStTopHTML(settled){
  const a=_nuStAgainst(settled);
  if(a.n<5)return _nuStHeadlineHTML(settled);
  const v=_nuStSum(settled),pl=settled.filter(_statPlaced).length;
  return '<div class="nu-st-vs-h">'+_nuStWinners(a.won)+'.<br>The prices said '+_nuStSaid(a.said)+'.</div>'
    +'<div class="nu-st-vs-s"><span>'+_nuStUpDown(v,true)+' from '+_nuStBetsN(settled.length)+(pl?', '+pl+' placed':'')+'</span><span>'+_nuStPct(_nuStRoi(settled))+' on stakes</span></div>';
}

// Running profit, one point for each day you had a result
function _nuStLineHTML(settled){
  const days={};
  settled.forEach(function(b){if(b.date)days[b.date]=(days[b.date]||0)+(pnl(b)||0);});
  const keys=Object.keys(days).sort();
  if(keys.length<2)return'';
  let run=0;
  const pts=[0].concat(keys.map(function(k){return run+=days[k];}));
  const W=356,H=132,lo=Math.min.apply(null,pts),hi=Math.max.apply(null,pts),span=(hi-lo)||1;
  const X=function(i){return 5+i*(W-14)/(pts.length-1);},Y=function(v){return 8+(hi-v)*(H-16)/span;};
  const d='M'+pts.map(function(v,i){return X(i).toFixed(1)+' '+Y(v).toFixed(1);}).join(' L');
  const z=Y(0).toFixed(1),ex=X(pts.length-1).toFixed(1);
  let labels='',last=-99,seen='';
  keys.forEach(function(k,i){
    const m=k.slice(0,7),x=Math.max(16,Math.min(W-16,X(i+1)));
    if(m===seen)return;
    seen=m;
    if(x-last<44)return;
    last=x;
    labels+='<text x="'+x.toFixed(1)+'" y="'+(H+14)+'" text-anchor="middle">'+new Date(m+'-15T12:00').toLocaleDateString('en-GB',{month:'short'}).slice(0,3)+'</text>';
  });
  return '<svg class="nu-st-line" viewBox="0 0 '+W+' '+(H+19)+'" role="img" aria-label="Running profit. Now '+_nuStUpDown(run)+', lowest '+_nuStUpDown(lo)+', highest '+_nuStUpDown(hi)+'">'
    +'<path d="M5 '+z+'H'+(W-9)+'" class="zero"/><path d="'+d+' L'+ex+' '+z+' L5 '+z+'Z" class="fill"/><path d="'+d+'" class="run"/><circle cx="'+ex+'" cy="'+Y(run).toFixed(1)+'" r="5"/>'+labels+'</svg>';
}

// A row that opens to show more
function _nuStRowHTML(key,title,sub,body){
  const on=_nuStOpen===key;
  return '<button class="nu-st-row" aria-expanded="'+on+'" onclick="_nuStToggleRow(\''+key+'\')"><span class="nu-st-row-main"><strong>'+title+'</strong><span>'+sub+'</span></span>'
    +'<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"'+(on?' style="transform:rotate(90deg)"':'')+'><path d="M9 5l7 7-7 7"/></svg></button>'
    +(on?'<div class="nu-st-row-body">'+body()+'</div>':'');
}

function _nuStOverviewHTML(all){
  const settled=all.filter(_nuStSettled),waiting=all.filter(_nuStWaiting),scope=_nuStScope(),model=scope==='model',own=!!window._ownStudyOnly&&!model;
  const odds=settled.map(function(b){return parseFloat(b.odds)||0;}).filter(Boolean);
  const avg=odds.length?odds.reduce(function(a,b){return a+b;},0)/odds.length:0;
  const bank=scope==='real'?D.bank||{}:vBankOf(model);
  let html=_nuStTopHTML(settled);
  if(settled.length&&!own&&(bank.start||scope==='real'&&bankMoves().length))html+='<div class="nu-st-facts">Bank '+fp(bank.current).replace('£-','-£')+', '+(scope==='real'?bankFromSay():'from '+_nuStCash(bank.start))+'.</div>';
  if(waiting.length)html+='<button class="nu-st-row" onclick="_nuStShowBets(true)"><span class="nu-st-row-main"><strong>'+waiting.length+' waiting for a result</strong><span>'+_nuStCash(_nuStStaked(waiting))+' staked</span></span>'+_RC_CHEV+'</button>';
  const gaps=settled.filter(_nuStHasGaps).length;
  if(gaps)html+='<button class="nu-st-row" onclick="_nuStShowBets(true,\'gaps\')"><span class="nu-st-row-main"><strong>'+gaps+' bet'+(gaps===1?' has':'s have')+' details missing</strong><span>Fill them in so your stats count them properly</span></span>'+_RC_CHEV+'</button>';
  if(settled.length)html+=_nuStFromHTML(settled)+_nuStYearHTML(settled);
  html+=_nuStDaysHTML(all);
  if(!settled.length)return html;

  const src=_nuCutRows(settled,'source').map(function(r){return Object.assign({k:r.label},r);});
  const coach=_computeCoachInsights(model?'virt':scope,own,settled,scope==='real'?settled:[],settled,avg,src);
  const best=src.filter(function(r){return r.n>=3&&r.p>0;}).sort(function(a,b){return b.p-a.p;})[0];
  const streak=(coach.alerts.join(' ').match(/\d+ losses in a row/)||[])[0];
  html+='<div class="nu-st-rows">'
    +_nuStRowHTML('coach','Coach',settled.length<5?'Too early to say':streak||(best&&!own?_rcEsc(best.k)+' is your best source':'See what’s working'),function(){return'<div class="nu-st-coach-card">'+_nuStCoachHTML(coach,settled.length)+'</div>';});
  if(scope==='real'&&!own){
    [true,false].forEach(function(isM){
      const v=vBets(isM).filter(_nuStSettled);
      if(settled.length>=3&&v.length>=3)html+='<div class="nu-st-row"><span class="nu-st-row-main"><strong>You against '+(isM?'the Puzzler':'your virtual bets')+'</strong><span>Your return '+_nuStPct(_nuStRoi(settled))+', '+(isM?'the Puzzler':'virtual')+' '+_nuStPct(_nuStRoi(v))+'</span></span></div>';
    });
  }
  if(!model&&(D.reviews||[]).some(function(r){return r.result&&!['nr','missed','pending'].includes(r.result);}))
    html+=_nuStRowHTML('eye','How good is your eye?','From your race reviews',_nuStEyeHTML);
  if(!model&&_ckEnabled()&&settled.length>=5)html+=_nuStRowHTML('prep','What pays for you','Your record with each check',function(){return ckPaysHTML(settled);});
  html+='<button class="nu-st-row" onclick="_nuStShowBets(true)"><span class="nu-st-row-main"><strong>See all '+all.length+' bets</strong><span>Search and edit</span></span>'+_RC_CHEV+'</button></div>';
  return html;
}

// ── Your days ──
function _nuStDayName(d,long){
  const year=d.slice(0,4)===td().slice(0,4);
  return new Date(d+'T12:00').toLocaleDateString('en-GB',Object.assign(long?{weekday:'long',day:'numeric',month:'long'}:{weekday:'short',day:'numeric',month:'short'},year?{}:{year:'numeric'})).replace(/,/g,'').replace(/Sept\b/,'Sep');
}
// Profit after each race. Bets with no time saved go last, in the order you logged them.
function _nuStByRace(bets){
  const at={};
  bets.filter(_nuStSettled).forEach(function(b){const m=timeToMins(b.time,b.track);(at[m]=at[m]||[]).push(b);});
  let run=0;
  return Object.keys(at).map(Number).sort(function(a,b){return a-b;}).map(function(m){run+=_nuStSum(at[m]);return{m:m,v:run};});
}
function _nuStSparkHTML(bets){
  const pts=[0].concat(_nuStByRace(bets).map(function(p){return p.v;}));
  if(pts.length<3)return'';
  const lo=Math.min.apply(null,pts),hi=Math.max.apply(null,pts),y=function(v){return(4+(hi-v)/((hi-lo)||1)*24).toFixed(1);};
  return '<svg class="nu-st-spark'+(pts[pts.length-1]>0?' up':'')+'" aria-hidden="true" width="74" height="32" viewBox="0 0 74 32"><path d="M3 '+y(0)+'H71"/><polyline points="'+pts.map(function(v,i){return(3+i*68/(pts.length-1)).toFixed(1)+','+y(v);}).join(' ')+'"/></svg>';
}
function _nuStDaysHTML(all){
  const days={};
  all.forEach(function(b){if(b.date)(days[b.date]=days[b.date]||[]).push(b);});
  const keys=Object.keys(days).sort().reverse();
  if(!keys.length)return'';
  const sums=keys.map(function(k){const s=days[k].filter(_nuStSettled);return s.length?_nuStSum(s):null;}).filter(function(v){return v!==null;});
  const up=sums.filter(function(v){return v>.004;}).length,down=sums.filter(function(v){return v<-.004;}).length;
  const show=_nuStAllDays||keys.length<=8?keys:keys.slice(0,7);
  return '<div class="nu-st-from-h"><h2 class="nu-list-title">'+(_nuStScope()==='model'?'Day by day':'Your days')+'</h2></div>'
    +(sums.length>1?'<div class="nu-st-days-s">Up on '+up+', down on '+down+'.</div>'+(sums.length>2?_nuStLineHTML(all.filter(_nuStSettled)):''):'')
    +'<div class="nu-st-days">'+show.map(function(k){
      const bets=days[k],s=bets.filter(_nuStSettled),wait=bets.filter(_nuStWaiting).length,v=_nuStSum(s);
      const sub=[_nuStBetsN(bets.length),s.length?_nuStWinners(s.filter(_statWon).length).toLowerCase():'',wait&&s.length?wait+' waiting':'',_nuStMovedSay(_nuStDayMoves(k))].filter(Boolean).join(', ');
      return '<button class="nu-st-dayrow" onclick="_nuStOpenDay(\''+k+'\')"><span class="nu-st-row-main"><strong>'+(k===td()?'Today':_nuStDayName(k))+'</strong><span>'+sub+'</span></span>'
        +_nuStSparkHTML(bets)+'<span class="nu-st-dayrow-v'+(v>.004?' up':'')+(s.length?'':' wait')+'">'+(s.length?fmt(v):'Waiting')+'</span>'+_RC_CHEV+'</button>';
    }).join('')+'</div>'
    +(show.length<keys.length?'<button class="nu-st-link" onclick="_nuStAllDays=true;_nuRenderStats()">Show all '+keys.length+' days</button>':'');
}

// ── One day ──
// Money in and out on one day. Only real money has any
function _nuStDayMoves(day){return _nuStScope()==='real'&&!window._ownStudyOnly?bankMoves().filter(function(m){return m.d===day;}):[];}
function _nuStMovedSay(list){
  return[1,-1].map(function(k){const v=_bkSum(list.filter(function(m){return m.a*k>0;}));return v?_nuStCash(Math.abs(v))+(k>0?' paid in':' taken out'):'';}).filter(Boolean).join(', ');
}
// The bank it started with, before anything paid in that day, worked back from
// today's. null when it can't be known: the bank isn't what your bets make it.
function _nuStDayBank(day,all){
  const scope=_nuStScope();
  if(window._ownStudyOnly&&scope!=='model')return null;
  const bank=scope==='real'?D.bank||{}:vBankOf(scope==='model'),start=parseFloat(bank.start)||0,moves=scope==='real'?bankMoves():[];
  const settled=all.filter(_nuStSettled),out=scope==='real'?_nuStStaked(all.filter(_nuStWaiting)):0;
  if(!(start>0||moves.length)||Math.abs(start+_bkSum(moves)+_nuStSum(settled)-out-(parseFloat(bank.current)||0))>.05)return null;
  const was=_bkRound(start+_bkSum(moves.filter(function(m){return m.d<day;}))+_nuStSum(settled.filter(function(b){return(b.date||'')<day;})));
  return was>0||moves.some(function(m){return m.d===day;})?was:null;
}
// Profit is the gap between the line and the dashes: money paid in lifts both
function _nuStDayGraphHTML(bets,bank,moves){
  const race=_nuStByRace(bets),known=bank!==null;
  if(race.length<2)return'';
  const timed=race.every(function(p){return p.m<1440;});
  let won=0;
  const ev=race.map(function(p){const e={m:p.m,by:p.v-won};won=p.v;return e;});
  (known?moves:[]).forEach(function(k){ev.push({m:k.t&&timed?timeToMins(k.t):-1,by:k.a,move:k.a});});
  ev.sort(function(a,b){return a.m-b.m||(b.move?1:0)-(a.move?1:0);});
  const clocks=ev.filter(function(e){return e.m>=0;}),first=clocks[0].m,last=clocks[clocks.length-1].m;
  const money=function(v){v=Math.round((known?bank:0)+v);return known?(v<0?'-£':'£')+Math.abs(v):v?(v>0?'+£':'-£')+Math.abs(v):'£0';};
  const W=356;
  let v=0,put=0;
  const pts=ev.map(function(e,i){v+=e.by;if(e.move)put+=e.move;return{x:timed?(e.m<0?9:18+(e.m-first)/((last-first)||1)*(W-34)):18+i*(W-34)/(ev.length-1),v:v,put:put,move:e.move};});
  const vals=[0].concat(pts.map(function(p){return p.v;}),pts.map(function(p){return p.put;})),lo=Math.min.apply(null,vals),hi=Math.max.apply(null,vals);
  const y=function(v){return 26+(hi-v)/((hi-lo)||1)*138;};
  let d='M2 '+y(0).toFixed(1),prev=0,level='M2 '+y(0).toFixed(1);
  pts.forEach(function(p){
    d+=' L'+p.x.toFixed(1)+' '+y(prev).toFixed(1)+' L'+p.x.toFixed(1)+' '+y(p.v).toFixed(1);prev=p.v;
    if(p.move){level+=' H'+p.x.toFixed(1)+' M'+p.x.toFixed(1)+' '+y(p.put).toFixed(1);}
  });
  level+=' H'+(W-2);
  // The highest, the lowest, the best it got back to after that, and the end
  const end=pts[pts.length-1],most=Math.max.apply(null,pts.map(function(p){return p.v;})),least=Math.min.apply(null,pts.map(function(p){return p.v;}));
  const top=most>0?pts.find(function(p){return p.v===most;}):null,low=least<0?pts.find(function(p){return p.v===least;}):null;
  const later=low?pts.slice(pts.indexOf(low)+1):[],back=later.length?later.reduce(function(a,p){return p.v>a.v?p:a;}):null;
  const marks=pts.filter(function(p){return p.move;}).slice(0,3).map(function(p){return{p:p,under:p.move<0,move:p.move};});
  [[end,end.v<pts[Math.max(0,pts.length-2)].v],[top,false],[low,true],[back&&(back.v-lo)>(hi-lo)*.3?back:null,false]].forEach(function(m){
    if(!m[0]||marks.some(function(o){return o.p===m[0]||(Math.abs(o.p.x-m[0].x)<44&&Math.abs(y(o.p.v)-y(m[0].v))<40);}))return;
    marks.push({p:m[0],under:m[1]});
  });
  const svg=marks.map(function(m){
    const x=m.p.x,a=x<30?'start':x>W-34?'end':'middle';
    return '<circle cx="'+x.toFixed(1)+'" cy="'+y(m.p.v).toFixed(1)+'" r="5"'+(m.move?' class="in"':'')+'/><text class="v" x="'+(a==='start'?x-6:a==='end'?x+6:x).toFixed(1)+'" y="'+(y(m.p.v)+(m.under?21:-11)).toFixed(1)+'" text-anchor="'+a+'">'+(m.move?(m.move>0?'+':'-')+_nuStCash(Math.abs(m.move))+(m.move>0?' in':' out'):money(m.p.v))+'</text>';
  }).join('');
  const clock=function(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');};
  const whose=_nuStScope()==='model'?'The Puzzler’s ':'Your ';
  return '<div class="nu-st-dg-h">'+whose+(known?'bank':'profit')+', race by race'+(known?', from '+_nuStCash(bank).replace('£-','-£')+(moves.length?'. '+_nuStMovedSay(moves).replace(/^./,function(c){return c.toUpperCase();})+' during the day':''):'')+'</div>'
    +'<svg class="nu-st-dg" viewBox="0 0 '+W+' 212" role="img" aria-label="'+whose+(known?'bank':'profit')+' through the day. Highest '+money(Math.max(0,most))+', lowest '+money(Math.min(0,least))+', finished on '+money(end.v)+'">'
      +'<path class="zero" d="'+level+'"/><path class="run" d="'+d+'"/>'+svg
      +(timed?'<text x="2" y="207">'+clock(first)+'</text><text x="'+(W-2)+'" y="207" text-anchor="end">'+clock(last)+'</text>':'')+'</svg>';
}
function _nuStDayHTML(day,bets,all){
  const s=bets.filter(_nuStSettled),wait=bets.filter(_nuStWaiting),v=_nuStSum(s),a=_nuStAgainst(s),bank=_nuStDayBank(day,all),moves=_nuStDayMoves(day);
  const added=bank===null?0:_bkSum(moves.filter(function(m){return m.a>0;})),had=bank===null?0:Math.max(0,bank)+added,share=function(x){return had>0?', '+Math.round(x/had*100)+'% of '+(added?'that':'that bank'):'';};
  const live=bets.filter(function(b){return !['void','nr'].includes(b.result);});
  const stakes=live.map(function(b){return parseFloat(b.stake)||0;}).filter(Boolean).sort(function(x,y){return x-y;}),usual=stakes[Math.floor(stakes.length/2)]||0;
  const fact=function(n,t){return '<div><b>'+n+'</b>'+t+'</div>';};
  const order=bets.slice().sort(function(x,y){return timeToMins(x.time,x.track)-timeToMins(y.time,y.track)||(x.createdAt||0)-(y.createdAt||0);});
  return (_nuStFromRead&&day===td()?'<div class="nu-wlp-topbar"><button class="nu-wlp-back" onclick="evBack()">‹ The Evening Read</button><button class="nu-wlp-back" onclick="_nuStCloseDay()">All stats</button></div>':'<button class="nu-wlp-back" onclick="_nuStCloseDay()">‹ All stats</button>')
    +'<div class="nu-st-head" style="margin-top:6px;"><div><h2 class="nu-st-dayname">'+_nuStDayName(day,true)+'</h2><div class="nu-st-head-v">'+(s.length?_nuStUpDown(v,true):'No results yet')+'</div></div>'
      +(s.length?'<div class="nu-st-head-r"><div class="nu-st-head-roi'+(v<0?' down':'')+'">'+_nuStPct(_nuStRoi(s))+'</div><div class="nu-st-head-s">on stakes</div></div>':'')+'</div>'
    +_nuStDayGraphHTML(bets,bank,moves)
    +'<div class="nu-st-dfacts">'
      +(a.n?fact(a.won,(a.won===1?'winner':'winners')+', prices said '+_nuStSaid(a.said)):'')
      +fact(_nuStCash(_nuStStaked(live)),'staked'+(had>0?(added?', from '+_nuStCash(Math.round(had))+' with what you paid in':', from a '+_nuStCash(Math.round(bank))+' bank'):''))
      +(usual?fact(_nuStCash(usual),(stakes.length>1?'usual bet':'stake')+share(usual)):'')
    +'</div>'
    +'<div class="nu-st-from-h nu-st-dl"><h2 class="nu-list-title">'+_nuStBetsN(bets.length)+'</h2><span>'+(wait.length?wait.length+' waiting, '+_nuStCash(_nuStStaked(wait))+' staked':'In race order')+'</span></div>'
    +order.map(function(b){return{m:timeToMins(b.time,b.track),h:_nuStBetRowHTML(b,true)};})
      .concat(moves.map(function(k){return{m:k.t?timeToMins(k.t)-.5:-1,h:'<button class="nu-st-moved" onclick="_pfOpen(\'real\')"><span>'+(k.t||'')+'</span><span>'+(k.a>0?'Paid in':'Taken out')+(k.n?'<small>'+esc(k.n)+'</small>':'')+'</span><b>'+(k.a>0?'+':'-')+fp(Math.abs(k.a))+'</b></button>'};}))
      .sort(function(x,y){return x.m-y.m;}).map(function(x){return x.h;}).join('');
}

function _nuRenderStats(toTop){
  const root=document.getElementById('st-nu-root');
  if(!root)return;
  const box=root.closest('.cin'),y=box?box.scrollTop:0;
  const old=root.querySelector('.nu-st-months'),x=old?old.scrollLeft:0;
  const tabsOld=root.querySelector('.nu-st-tabs'),tx=tabsOld?tabsOld.scrollLeft:0;
  const scope=_nuStScope(),all=_nuStBets();
  all.forEach(raceFactsFor);
  if(_nuStMonth!=='all'&&!all.some(function(b){return(b.date||'').slice(0,7)===_nuStMonth;}))_nuStMonth='all';
  if(_nuStDay&&scope!=='picks'){
    const bets=all.filter(function(b){return b.date===_nuStDay;});
    if(bets.length){root.innerHTML=_nuStDayHTML(_nuStDay,bets,all);if(box)box.scrollTop=toTop===true?0:y;return;}
    _nuStDay='';
  }
  const list=_nuStMonth!=='all'||_nuStAllBets;
  const split=vIsSplit();
  let html='<div class="nu-seg">'+_nuSeg('Real money',scope==='real',"_nuStPickScope('real')")+(!split||vBets().length?_nuSeg(split?'My virtual':'Virtual',scope==='virt',"_nuStPickScope('virt')"):'')+(split?_nuSeg('The Puzzler',scope==='model',"_nuStPickScope('model')"):'')+_nuSeg('My picks'+_pkCountHTML(_pkAllNeeds().out.length),scope==='picks',"_nuStPickScope('picks')")+'</div>';
  if(scope==='picks'){root.innerHTML=html+_pkPageHTML();if(box)box.scrollTop=toTop===true?0:y;return;}
  if(!all.length)html+=window._ownStudyOnly?'<div class="nu-empty-txt">No own study bets here. <button class="nu-st-link" onclick="toggleOwnStudy()">Show every bet</button></div>':_nuStEmptyHTML();
  else html+=_nuStMonthsHTML(all)+(list?_nuStPeriodHTML():_nuStOverviewHTML(all));
  root.innerHTML=html;
  const strip=root.querySelector('.nu-st-months'),tabs=root.querySelector('.nu-st-tabs');
  if(strip){
    strip.scrollLeft=x;
    const on=strip.querySelector('.on'),l=on.offsetLeft-strip.offsetLeft;
    if(l<strip.scrollLeft)strip.scrollLeft=Math.max(0,l-24);
    else if(l+on.offsetWidth>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=l+on.offsetWidth-strip.clientWidth+24;
  }
  if(tabs&&tabsOld)tabs.scrollLeft=tx;
  if(box)box.scrollTop=toTop===true?0:y;
}

function _nuStEmptyHTML(){
  const virt=_nuStScope()==='virt';
  return '<div class="nu-empty-card" style="margin-top:14px;"><div class="nu-empty-card-title">No '+(virt?'virtual':'real money')+' bets yet</div>'
    +'<div class="nu-empty-card-body">'+(virt?'Virtual bets are practice, with pretend money. Log one and see how you’d have done.':'Log your bets and see where you make money, and where you don’t.')+'</div>'
    +'<div class="nu-st-start-btns"><button class="nu-btn nu-btn-solid-accent" onclick="navTo(\'races\')">Find a horse in today’s races</button>'
    +'<button class="nu-btn nu-btn-outline-white" onclick="openLogbetOverlay(\''+(virt?'virt':'real')+'\',{source:\'own\'})">Log one by hand</button></div></div>';
}

function _nuStCoachHTML(coach,statBetsN){
  if(statBetsN<5){
    return '<div class="nu-st-coach-h">Coach’s take</div><div class="nu-st-coach-empty">Still early days — log a few more settled bets and I’ll start spotting real patterns for you here.</div>';
  }
  function row(tag,items,emptyMsg){
    return '<div class="nu-st-coach-row"><div class="nu-st-coach-tag">'+tag+'</div>'
      +(items.length?'<div class="nu-st-coach-body">'+items.join('<br><br>')+'</div>':'<div class="nu-st-coach-body" style="opacity:.6;font-style:italic;">'+emptyMsg+'</div>')
    +'</div>';
  }
  let html='<div class="nu-st-coach-h">Coach’s take</div>';
  if(coach.alerts.length)coach.alerts.forEach(function(msg){html+='<div class="nu-st-coach-alert">'+msg+'</div>';});
  html+=row('Working',coach.working,'Nothing stands out yet — keep logging and I’ll flag what’s earning its keep.');
  html+=row('Not working',coach.notworking,'No red flags right now.');
  html+=row('Worth a look',coach.explore,'Nothing unusual to flag yet.');
  return html;
}

// ── Breakdown ──
// What kind of race a bet was in: bets.race_facts, filled in by the database
// (see its migration for the letters), or off today's racecard until it has been.
const _ST_DISC=[['aw','All weather','#199e70'],['chase','Chases','#c98500'],['hurdle','Hurdles','#3987e5'],['flat','Flat','#d55181'],['bumper','Bumpers','#a9b8d0']];
const _stFact=function(b,k){const f=b.raceFacts;return f&&f[k]!=null?f[k]:null;};
function _stFactsKey(b){return[b.date,String(b.track||'').toLowerCase().replace(/\([^)]*\)/g,'').trim(),b.time?timeToMins(b.time,b.track):''].join('|');}
function raceFactsFor(b){
  // Moved to another race since: what was saved is about the old one
  if(b.raceFacts&&b.raceFactsKey&&b.raceFactsKey!==_stFactsKey(b)){b.raceFacts=null;b.raceFactsKey='';}
  if(b.raceFacts)return b.raceFacts;
  if(b.date!==td()||!b.track||!b.time)return null;
  const c=window._todayMeetingsCache||{},key=_stFactsKey(b);
  const race=(c.racecards||c.races||[]).find(function(r){return _stFactsKey({date:b.date,track:r.course||r.course_name||'',time:_rcRaceTime(r)})===key;});
  if(!race)return null;
  b.raceFacts=raceFactsOf(race);b.raceFactsKey=key;
  return b.raceFacts;
}
// The same for a race off the racecard
function raceFactsOf(race){
  const name=String(race.race_name||race.name||''),type=String(race.type||race.race_type||'')+' '+name;
  const aw=/^aw$|all.?weather/i.test(String(race.surface||''))||/\(AW\)/i.test(race.course||'')||/^(standard|slow|fast)/i.test(race.going||'');
  const f=parseFloat(race.distance_f),cls=String(race.race_class||race.class||'').match(/[1-7]/);
  const facts={d:/bumper|n\.?h\.? flat|national hunt flat/i.test(type)?'bumper':/hurdle/i.test(type)?'hurdle':/chase/i.test(type)?'chase':aw?'aw':'flat',
    c:cls?cls[0]:/\b(group|grade) [123]\b|\blisted\b/i.test(name)?'1':'',h:/handicap|nursery|h'?cap/i.test(name),n:(race.runners||[]).length||null};
  if(f>0)facts.f=f;
  return facts;
}

const _NU_ST_CUTS=[['discipline','Discipline'],['trip','Distance'],['class','Class'],['handicap','Handicaps'],['odds','Odds'],['time','Time of day'],['track','Track'],['trainer','Trainer'],['jockey','Jockey'],['confidence','Confidence'],['type','Bet type'],['source','Source']];
function _nuStGroups(bets,cut){
  const pick=function(list){return list.map(function(g){return{label:g[0],bets:bets.filter(g[1])};});};
  if(cut==='confidence')return pick([[5,'Best Bet'],[4,'Strong'],[3,'Solid'],[2,'Interested'],[1,'Speculative']].map(function(c){return[c[0]+', '+c[1],function(b){return _statConf(b)===c[0];}];}));
  if(cut==='type')return pick([['win','Win'],['ew','Each way'],['place','Place']].map(function(t){return[t[1],function(b){return b.betType===t[0];}];}));
  if(cut==='odds')return pick([['Under 2/1',0,3],['2/1 to 4/1',3,5.001],['Over 4/1 to 8/1',5.001,9.001],['Over 8/1',9.001,Infinity]].map(function(o){
    return[o[0],function(b){const d=parseFloat(b.odds)||0;return d>0&&d>=o[1]&&d<o[2];}];
  }));
  if(cut==='discipline')return pick(_ST_DISC.map(function(o){return[o[1],function(b){return _stFact(b,'d')===o[0];}];}));
  // To the nearest half furlong, so 1m7f216y is two miles
  if(cut==='trip')return pick([['Under 1m',0,8],['1m to 1m4f',8,13],['1m5f to 2m2f',13,19],['2m3f to 2m5f',19,22],['2m6f and over',22,99]].map(function(o){
    return[o[0],function(b){const f=Math.round((_stFact(b,'f')||0)*2)/2;return f>0&&f>=o[1]&&f<o[2];}];
  }));
  if(cut==='class')return pick([1,2,3,4,5,6,7].map(function(c){return['Class '+c,function(b){return _stFact(b,'c')===String(c);}];}).concat([['No class, mostly Irish',function(b){return _stFact(b,'c')==='';}]]));
  if(cut==='handicap')return pick([['Handicaps',true],['Other races',false]].map(function(o){return[o[0],function(b){return _stFact(b,'h')===o[1];}];}));
  // By when the race was off, UK time
  if(cut==='time')return pick([['Before 13:00',0,780],['13:00 to 13:59',780,840],['14:00 to 14:59',840,900],['15:00 to 15:59',900,960],['16:00 to 16:59',960,1020],['17:00 to 18:59',1020,1140],['19:00 onwards',1140,1440]].map(function(o){
    return[o[0],function(b){const m=timeToMins(b.time,b.track);return m>=o[1]&&m<o[2];}];
  }));
  const map={};
  bets.forEach(function(b){
    const k=(b[cut]||(cut==='source'?'Unknown':'')).trim();
    if(!k)return;
    const id=cut==='trainer'||cut==='jockey'?personKey(k)||k:k;
    (map[id]=map[id]||[]).push(b);
  });
  // Two spellings of one person go under the one used most
  return Object.keys(map).map(function(id){
    const n={};map[id].forEach(function(b){const k=(b[cut]||(cut==='source'?'Unknown':'')).trim();n[k]=(n[k]||0)+1;});
    const label=Object.keys(n).sort(function(a,b){return n[b]-n[a];})[0];
    return{label:cut==='source'?srcName(label):label,bets:map[id]};
  });
}
function _nuCutRows(bets,cut){
  return _nuStGroups(bets,cut).filter(function(g){return g.bets.length;}).map(function(g){
    const n=g.bets.length;
    return{label:g.label,n:n,avg:_nuStStaked(g.bets)/n,sr:g.bets.filter(_statInFrame).length/n*100,p:_nuStSum(g.bets),roi:_nuStRoi(g.bets),vs:_nuStAgainst(g.bets)};
  });
}
// Your winners as a bar, with a line where the prices expected them to be.
function _nuStFromHTML(settled){
  const own=!!window._ownStudyOnly;
  // Everything from one source is one bar that says nothing
  const cuts=_NU_ST_CUTS.filter(function(c){return c[0]!=='source'||(!own&&_nuCutRows(settled,'source').length>1);});
  let cur=cuts.some(function(c){return c[0]===window._nuStCut;})?window._nuStCut:cuts[0][0];
  if(cur==='discipline'&&!settled.some(function(b){return _stFact(b,'d');}))cur='odds';
  const canOwn=own||(settled.some(function(b){return b.source==='Own Form Study';})&&settled.some(function(b){return b.source!=='Own Form Study';}));
  let html='<div class="nu-st-from-h"><h2 class="nu-list-title">'+(_nuStScope()==='model'?'Where it wins and loses':'Where you win and lose')+'</h2></div>'
    +'<div class="nu-ftabs nu-st-tabs" role="group" aria-label="Group by">'+cuts.map(function(c){
      return '<button class="nu-ftab'+(cur===c[0]?' on':'')+'" aria-pressed="'+(cur===c[0])+'" onclick="_nuSetStCut(\''+c[0]+'\')">'+c[1]+'</button>';
    }).join('')+'</div>';
  const rows=_nuCutRows(settled,cur);
  // Odds and confidence stay in order; the rest go best first
  if(!['odds','time','confidence','trip','class'].includes(cur))rows.sort(function(a,b){return b.p-a.p;});
  const race=['discipline','trip','class','handicap'].includes(cur),none=settled.length-rows.reduce(function(a,o){return a+o.n;},0);
  if(!rows.length)html+='<div class="nu-empty-txt">'+(race?'We don’t have the race details for these bets.':'None of these bets have this filled in.')+'</div>';
  const some=rows.length>7&&!_nuStAllRows;
  // Best four and worst two, so the losers aren't hidden
  const show=some?rows.slice(0,4).concat(rows.slice(-2)):rows;
  const max=Math.max.apply(null,show.map(function(r){return Math.max(r.vs.won,r.vs.said);}).concat([1]))*1.1;
  html+=show.map(function(r){
    const v=r.vs;
    return '<div class="nu-st-vs"><div class="nu-st-vs-top"><span>'+_rcEsc(r.label)+'</span><span class="'+(r.p>.004?'up':'')+'">'+fmt(r.p)+'</span></div>'
      +(v.n?'<div class="nu-st-vs-bar"><div style="width:'+(v.won/max*100).toFixed(1)+'%"></div><i style="left:'+(v.said/max*100).toFixed(1)+'%"></i></div>':'')
      +'<div class="nu-st-vs-sub">'+_nuStWinners(r.vs.n?v.won:0)+' from '+(v.n||r.n)+(v.n?', prices said '+_nuStSaid(v.said):', no odds saved')+(cur==='time'?', '+_nuStCash(Math.round(r.avg))+' a bet':'')+'</div></div>';
  }).join('');
  if(some)html+='<button class="nu-st-link" onclick="_nuStAllRows=true;_nuRenderStats()">Show all '+rows.length+'</button>';
  if(show.length)html+='<div class="nu-st-vs-key"><i></i><span>How many winners the prices expected. Match it and you about break even.'+(show.some(function(r){return r.n<10;})?' Under 10 bets is too few to judge.':'')+'</span></div>';
  if(race&&rows.length&&none)html+='<div class="nu-st-facts">'+(none===1?'1 bet isn’t':none+' bets aren’t')+' here, as we don’t have the race details.</div>';
  if(canOwn)html+='<button class="nu-st-link" onclick="toggleOwnStudy()">'+(own?'Showing own study only. Show every bet':'Show own study only')+'</button>';
  return html;
}

// ── Through the year ──
// Running profit for each kind of race, a point for every day so a line only
// moves on days you had a result, then each month in words.
let _stYear=null;
function _nuStYearHTML(settled){
  _stYear=null;
  const bets=settled.filter(function(b){return _stFact(b,'d')&&/^\d{4}-\d\d-\d\d$/.test(b.date||'');});
  const dates=[...new Set(bets.map(function(b){return b.date;}))].sort();
  const kinds=_ST_DISC.filter(function(o){return bets.some(function(b){return _stFact(b,'d')===o[0];});});
  if(dates.length<2||kinds.length<2)return'';
  const days=[''];
  for(let t=Date.parse(dates[0]+'T12:00Z'),end=Date.parse(dates[dates.length-1]+'T12:00Z');t<=end;t+=864e5)days.push(new Date(t).toISOString().slice(0,10));
  const sets=kinds.map(function(o){
    const by={};let run=0,n=0;
    bets.forEach(function(b){if(_stFact(b,'d')===o[0])(by[b.date]=by[b.date]||[]).push(b);});
    const v=[],c=[];
    days.forEach(function(d){if(by[d]){run+=_nuStSum(by[d]);n+=by[d].length;}v.push(run);c.push(n);});
    return{k:o[0],name:o[1],col:o[2],v:v,c:c};
  });
  const all=sets.reduce(function(a,o){return a.concat(o.v);},[0]),hi=Math.max.apply(null,all),lo=Math.min.apply(null,all),last=days.length-1;
  const W=356,H=190,L=44,R=88,top=10,X=function(i){return L+i*(W-L-R)/last;},Y=function(v){return top+(hi-v)*(H-top-6)/((hi-lo)||1);};
  // Two or three round amounts up the side
  const raw=(hi-lo)/4||1,mag=Math.pow(10,Math.floor(Math.log10(raw))),step=[1,2,5,10].map(function(m){return m*mag;}).find(function(m){return m>=raw;});
  let grid='';
  for(let g=Math.ceil(lo/step);g*step<=hi;g++){
    const v=g*step,y=Y(v).toFixed(1);
    grid+='<path class="'+(g===0?'zero':'grid')+'" d="M'+L+' '+y+'H'+(W-R)+'"/><text x="'+(L-6)+'" y="'+(+y+4)+'" text-anchor="end">'+(v<0?'-':v>0?'+':'')+'£'+String(Math.abs(+v.toFixed(2)))+'</text>';
  }
  const short=function(d,day){return new Date(d+'T12:00').toLocaleDateString('en-GB',day?{day:'numeric',month:'short'}:{month:'short'}).replace('Sept','Sep');};
  let xl='';
  if(days.length<=62)xl='<text x="'+L+'" y="'+(H+16)+'">'+short(days[1],true)+'</text><text x="'+(W-R)+'" y="'+(H+16)+'" text-anchor="end">'+short(days[last],true)+'</text>';
  else{
    let was=-99;
    days.forEach(function(d,i){if(!d||d.slice(8)!=='01'||X(i)-was<38||X(i)>W-R-10)return;was=X(i);xl+='<text x="'+X(i).toFixed(1)+'" y="'+(H+16)+'">'+short(d)+'</text>';});
  }
  // Names at the ends of the lines, kept apart
  const ends=sets.map(function(o){return{o:o,y:Y(o.v[last])};}).sort(function(a,b){return a.y-b.y;});
  ends.forEach(function(e,i){if(i&&e.y<ends[i-1].y+16)e.y=ends[i-1].y+16;});
  for(let i=ends.length-1,max=H;i>=0;i--){ends[i].y=Math.min(ends[i].y,max);max=ends[i].y-16;}
  const lines=sets.map(function(o){return '<path class="ln" stroke="'+o.col+'"'+(o.k==='flat'||o.k==='bumper'?' stroke-dasharray="6 4"':'')+' d="M'+o.v.map(function(v,i){return X(i).toFixed(1)+' '+Y(v).toFixed(1);}).join(' L')+'"/><circle cx="'+X(last)+'" cy="'+Y(o.v[last]).toFixed(1)+'" r="4.5" fill="'+o.col+'"/>';}).join('');
  const names=ends.map(function(e){return '<text class="nm" x="'+(W-R+10)+'" y="'+(e.y+4.5).toFixed(1)+'">'+e.o.name+'</text>';}).join('');
  _stYear={days:days,sets:sets,L:L,R:R,W:W,X:X};
  const months=[...new Set(dates.map(function(d){return d.slice(0,7);}))].reverse().slice(0,12);
  const line=function(r,word){return '<div><b>'+word+'</b> '+r.label+', '+_nuStUpDown(r.p)+'. '+_nuStWinners(r.vs.won)+' from '+r.n+(r.vs.n?', prices said '+_nuStSaid(r.vs.said):'')+'</div>';};
  return '<div class="nu-st-from-h"><h2 class="nu-list-title">Through the year</h2></div>'
    +'<div class="nu-st-facts">Running profit for each kind of race. Slide along it to see any day.</div>'
    +'<svg class="nu-st-yr" viewBox="0 0 '+W+' '+(H+22)+'" role="img" aria-label="Running profit by discipline. '+sets.map(function(o){return o.name+' '+_nuStUpDown(o.v[last]);}).join(', ')+'" onpointerdown="_nuStYearAt(this,event)" onpointermove="_nuStYearAt(this,event)" onpointerup="_nuStYearEnd(this)" onpointerleave="_nuStYearEnd(this)" onpointercancel="_nuStYearEnd(this)">'
      +grid+lines+names+xl+'<path class="at" d=""/><rect x="0" y="0" width="'+W+'" height="'+(H+22)+'" fill="transparent"/></svg>'
    +'<div id="nu-st-yr-key">'+_nuStYearKey(last)+'</div>'
    +months.map(function(m){
      // Under five bets isn't enough to call a kind of race your best or worst
      const rows=_nuCutRows(bets.filter(function(b){return b.date.slice(0,7)===m;}),'discipline').filter(function(r){return r.n>=5;}).sort(function(a,b){return b.p-a.p;});
      const name=new Date(m+'-15T12:00').toLocaleDateString('en-GB',{month:'long',year:'numeric'}),b=rows[0],w=rows[rows.length-1];
      return '<div class="nu-st-yr-m"><h3>'+name+'</h3>'+(!rows.length?'<div>Too few bets to say yet.</div>':(b.p>0?line(b,'Best:'):'<div>Nothing made a profit.</div>')+(w.p<0?line(w,'Worst:'):''))+'</div>';
    }).join('');
}
function _nuStYearKey(i){
  const y=_stYear,now=i===y.days.length-1;
  return '<div class="nu-st-yr-d">'+(now?'Now':i?new Date(y.days[i]+'T12:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}):'Before you started')+'</div>'
    +y.sets.map(function(o){return '<div class="nu-st-yr-r"><i style="background:'+o.col+'"></i><span>'+o.name+'</span><span>'+_nuStBetsN(o.c[i])+'</span><b>'+(Math.abs(o.v[i])<.005?'£0':fmt(o.v[i]))+'</b></div>';}).join('');
}
function _nuStYearAt(svg,e){
  const y=_stYear;if(!y||(e.type==='pointermove'&&e.pointerType!=='mouse'&&!e.pressure&&!e.buttons))return;
  const box=svg.getBoundingClientRect(),x=(e.clientX-box.left)*y.W/box.width,last=y.days.length-1;
  const i=Math.max(0,Math.min(last,Math.round((x-y.L)/(y.W-y.L-y.R)*last)));
  svg.querySelector('.at').setAttribute('d','M'+y.X(i).toFixed(1)+' 6V190');
  document.getElementById('nu-st-yr-key').innerHTML=_nuStYearKey(i);
}
function _nuStYearEnd(svg){
  if(!_stYear)return;
  svg.querySelector('.at').setAttribute('d','');
  document.getElementById('nu-st-yr-key').innerHTML=_nuStYearKey(_stYear.days.length-1);
}

// "How good is your eye?" — horse-profile review accuracy, same calc as
// _renderProfilerStats() in dashboard.js but its own ui-new markup.
function _nuStEyeHTML(){
  const reviews=D.reviews||[];
  const profiles=typeof getWL==='function'?getWL():(D.watchlist||[]);
  // Several notes on one run still count as one run
  const seen=new Set();
  const settled=reviews.filter(function(r){
    if(!r.result||['nr','missed','pending'].includes(r.result))return false;
    const key=r.profileId+'|'+r.date;
    if(r.date&&seen.has(key))return false;
    seen.add(key);
    return true;
  });
  if(!settled.length){
    return '<div class="nu-st-eye-sub">Add race reviews to your horse profiles to see performance stats here.</div>';
  }
  const total=settled.length;
  const wins=settled.filter(function(r){return _statWon(r);});
  const places=settled.filter(function(r){return _statPlaced(r);});
  const strikeRate=wins.length/total*100;
  const placeRate=(wins.length+places.length)/total*100;

  function toDecimal(odds){
    if(!odds)return null;
    const s=String(odds).trim();
    if(s.includes('/')){const parts=s.split('/');const a=parseFloat(parts[0]),dd=parseFloat(parts[1]);if(isNaN(a)||isNaN(dd)||dd===0)return null;return a/dd+1;}
    const f=parseFloat(s);return isNaN(f)?null:f;
  }
  const withOdds=settled.filter(function(r){return r.odds;});
  const lsStaked=withOdds.length;
  const lsReturns=wins.filter(function(r){return r.odds;}).reduce(function(sum,r){const d=toDecimal(r.odds);return d?sum+d:sum;},0);
  const lsPnL=lsStaked>0?lsReturns-lsStaked:null;
  const lsROI=lsStaked>0?(lsPnL/lsStaked*100):null;

  const edgeRuns=[],noEdgeRuns=[];
  settled.forEach(function(r){
    const prof=profiles.find(function(x){return x.id===r.profileId||(x.horse&&r.horse&&x.horse.toLowerCase()===r.horse.toLowerCase());});
    if(!prof)return;
    const mr=parseFloat(prof.myRating),or=parseFloat(prof.currentRating);
    if(isNaN(mr)||isNaN(or))return;
    (mr>or?edgeRuns:noEdgeRuns).push(r);
  });
  const edgeWR=edgeRuns.length>0?(edgeRuns.filter(function(r){return _statWon(r);}).length/edgeRuns.length*100):null;

  let html='<div class="nu-st-eye-sub">From '+total+' settled race reviews on your tracked horses</div>';
  if(edgeWR!=null){
    const noEdgeWR=noEdgeRuns.length>0?(noEdgeRuns.filter(function(r){return _statWon(r);}).length/noEdgeRuns.length*100):0;
    html+='<div class="nu-st-eye-hero">'
      +'<div><div class="nu-st-eye-hero-val">'+Math.round(edgeWR)+'%</div><div class="nu-st-eye-hero-lbl">win when you rate them above the official mark</div></div>'
      +'<div><div class="nu-st-eye-hero-val">'+Math.round(noEdgeWR)+'%</div><div class="nu-st-eye-hero-lbl">win when you don’t</div></div>'
    +'</div>';
  }
  html+='<div class="nu-st-eye-row"><div><div class="nu-st-eye-row-lbl">Strike rate</div><div class="nu-st-eye-row-sub">'+wins.length+' winners from '+total+'</div></div><div class="nu-st-eye-row-val">'+strikeRate.toFixed(0)+'%</div></div>';
  html+='<div class="nu-st-eye-row"><div><div class="nu-st-eye-row-lbl">Win or place</div><div class="nu-st-eye-row-sub">'+(wins.length+places.length)+' from '+total+'</div></div><div class="nu-st-eye-row-val">'+placeRate.toFixed(0)+'%</div></div>';
  if(lsStaked>0){
    html+='<div class="nu-st-eye-row"><div><div class="nu-st-eye-row-lbl">To £1 level stakes</div><div class="nu-st-eye-row-sub">'+lsROI.toFixed(0)+'% return at starting price</div></div><div class="nu-st-eye-row-val">'+fmt(lsPnL)+'</div></div>';
  }
  return html;
}

// ═══════════════════════════════════════════════════════════
// BETS, DAY BY DAY
// ═══════════════════════════════════════════════════════════
function _nuStPeriodHTML(){
  const bets=_nuStPeriodBets(),settled=bets.filter(_nuStSettled);
  const tabs=[['bets','Bets'],['win','Won'],['place','Placed'],['loss','Lost'],['gaps','Missing details'],['from','Breakdown']];
  const n={gaps:settled.filter(_nuStHasGaps).length};
  let html=_nuStHeadlineHTML(settled)
    +'<div class="nu-ftabs nu-st-tabs" role="group" aria-label="Show">'+tabs.filter(function(o){return o[0]!=='gaps'||n.gaps||_nuStTab==='gaps';}).map(function(o){
      return '<button class="nu-ftab'+(_nuStTab===o[0]?' on':'')+'" aria-pressed="'+(_nuStTab===o[0])+'" onclick="_nuStPickTab(\''+o[0]+'\')">'+o[1]+(n[o[0]]?' <span>'+n[o[0]]+'</span>':'')+'</button>';
    }).join('')+'</div>';
  if(_nuStTab==='from')return html+(settled.length?_nuStFromHTML(settled):'<div class="nu-empty-txt">No results yet.</div>');
  if(bets.length>10)html+='<input class="nu-bl-search" type="search" aria-label="Find a bet" placeholder="Horse or track" value="'+_rcEsc(_nuStQuery)+'" oninput="_nuStSearch(this)">';
  return html+'<div id="st-bet-list">'+_nuStBetListHTML(bets)+'</div>';
}
// What the stats are worked out from, and a finished bet of your own is missing.
// The model fills in its own bets, so those never count.
function _nuBetGaps(b,virt){
  if(!_nuStSettled(b)||isModelPlacedBet(b,virt))return[];
  const none=function(v){return['','—','-'].includes(String(v==null?'':v).trim());};
  return[['odds',!(parseFloat(b.odds)>1)],['stake',!(parseFloat(b.stake)>0)],['source',none(b.source)],['track',none(b.track)],['jockey',none(b.jockey)],['trainer',none(b.trainer)]]
    .filter(function(x){return x[1];}).map(function(x){return x[0];});
}
function _nuStHasGaps(b){return _nuBetGaps(b,_nuStScope()!=='real').length>0;}
function _nuListWords(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}

function _nuStBetListHTML(bets){
  const q=_nuStQuery.trim().toLowerCase(),tab=_nuStTab;
  const list=bets.filter(function(b){
    return(tab==='bets'||(tab==='gaps'?_nuStHasGaps(b):(b.result==='unplaced'?'loss':b.result)===tab))
      &&(!q||(b.horse||'').toLowerCase().includes(q)||(b.track||'').toLowerCase().includes(q));
  });
  if(!list.length)return '<div class="nu-empty-txt">'+(q?'No bets match that.':({win:'No winners here yet.',place:'Nothing placed here yet.',loss:'No losers here.',gaps:'Nothing missing. Every bet here counts in full.'})[tab]||'No bets here.')+'</div>';
  const waiting=list.filter(_nuStWaiting),rest=list.filter(function(b){return !_nuStWaiting(b);});
  const newest=function(a,b){return(b.date||'').localeCompare(a.date||'')||cmpTime(b.time||'',a.time||'')||(b.createdAt||0)-(a.createdAt||0);};
  let html='';
  if(waiting.length)html+='<div class="nu-st-day"><span>Waiting for a result</span><span>'+_nuStCash(_nuStStaked(waiting))+' staked</span></div>'+waiting.sort(newest).map(function(b){return _nuStBetRowHTML(b);}).join('');
  const days={};
  rest.sort(newest).forEach(function(b){(days[b.date||'']=days[b.date||'']||[]).push(b);});
  const keys=Object.keys(days);
  let shown=0,i=0;
  for(;i<keys.length&&shown<_nuStShown;i++){
    const set=days[keys[i]],v=_nuStSum(set),year=keys[i].slice(0,4)===td().slice(0,4);
    const name=keys[i]?new Date(keys[i]+'T12:00').toLocaleDateString('en-GB',year?{weekday:'long',day:'numeric',month:'long'}:{day:'numeric',month:'long',year:'numeric'}):'No date';
    // A filtered list would give a day's total that isn't the day's total
    html+='<div class="nu-st-day"><span>'+name+'</span>'+(tab==='bets'&&!q?'<span class="'+(v>.004?'up':'')+'">'+_nuStUpDown(v,true)+'</span>':'')+'</div>'+set.map(function(b){return _nuStBetRowHTML(b);}).join('');
    shown+=set.length;
  }
  if(i<keys.length)html+='<button class="nu-btn nu-btn-outline" style="margin-top:14px;" onclick="_nuStMore()">Show more ('+(rest.length-shown)+' older)</button>';
  return html;
}

// On a day's page every row starts with its time instead of the result
function _nuStBetRowHTML(b,byTime){
  const virt=_nuStScope()!=='real',v=pnl(b),good=b.result==='win'||b.result==='place';
  const res=({win:'Won',place:'Placed',loss:'Lost',unplaced:'Lost',void:'Void',nr:'Void'})[b.result]||'Waiting';
  const shown=String(b.oddsDisplay||'').trim();
  const odds=/^\d+(\.\d+)?$/.test(shown)||!shown?(parseFloat(b.odds)?_rcFrac(parseFloat(b.odds)):''):shown;
  const stake=parseFloat(b.stake)||0;
  const how=b.betType==='ew'?_nuStCash(stake/2)+' each way':_nuStCash(stake)+(b.betType==='place'?' to place':'');
  const sub=[byTime&&good&&b.result==='place'?'Placed':'',b.track,how+(odds?' at '+odds:'')].filter(Boolean).join(', ');
  const gaps=_nuBetGaps(b,virt);
  return '<button class="nu-bl-row" onclick="_nuBlOpenFromRoot(\''+b.id+'\','+virt+')">'
    +''+(byTime===true?'<span class="nu-st-dtime">'+(b.time?_rcEsc(clock24(b.time,b.track)):'')+'</span>':'<span class="nu-bl-row-res'+(good?' good':'')+'">'+res+'</span>')
    +'<span class="nu-bl-row-info"><span class="nu-bl-row-horse">'+betSilkImg(b)+_rcEsc(b.horse||'')+'</span><span class="nu-bl-row-sub">'+_rcEsc(sub)+'</span>'+(gaps.length?'<span class="nu-bl-row-gap">Missing '+_nuListWords(gaps)+'</span>':'')+'</span>'
    +'<span class="nu-bl-row-pl'+(v>0?' good':'')+'">'+(v===null?'Update':v===0?'£0.00':fmt(v))+'</span>'
  +'</button>';
}
function _nuBlOpenFromRoot(id,isVirt){
  if(isVirt)openVEM(id);else openEM(id);
}
