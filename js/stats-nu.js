// ─── UI-NEW: STATS ───
// Real money or Virtual, then a strip of months. "All" is the overview: the
// running profit, where it comes from, and rows that open for Coach, reviews
// and the checklist. A month (or "See all bets") lists the bets day by day.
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

window._nuStCut = 'source';
window._nuStSig = 'price';
window._nuStQOpen = null; // 'own' | 'tip' | null
let _nuStScopePick='';    // 'real' | 'virt' | 'picks' (js/picks.js), '' until chosen
let _nuStMonth='all';     // 'all' or YYYY-MM
let _nuStTab='bets';      // which list: bets | win | place | loss | gaps | from
let _nuStAllBets=false;   // All: the bets instead of the overview
let _nuStQuery='';
let _nuStShown=30;
let _nuStAllRows=false;
let _nuStOpen='';         // which row is open: coach | eye | prep

function _nuSetStCut(c){ window._nuStCut=c; _nuStAllRows=false; _nuRenderStats(); }
function _nuSetStSig(s){ window._nuStSig=s; _nuRenderStats(); }
function _nuToggleStQ(which){ window._nuStQOpen = window._nuStQOpen===which?null:which; _nuRenderStats(); }
function _nuStPickScope(s){ _nuStScopePick=s; _nuStMonth='all'; _nuStShowBets(false); }
function _nuStPickMonth(m){ _nuStMonth=m; _nuStShowBets(false); }
function _nuStShowBets(on,tab){ _nuStAllBets=on; _nuStTab=tab||'bets'; _nuStQuery=''; _nuStShown=30; _nuRenderStats(true); }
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
function _nuStUpDown(v,cap){return Math.abs(v)<.005?(cap?'Level':'level'):(v>0?(cap?'Up ':'up '):(cap?'Down ':'down '))+fp(Math.abs(v));}

// Real money, unless there are only virtual bets to show
function _nuStScope(){
  return _nuStScopePick||(!(D.bets||[]).length&&(getVBank().bets||[]).length?'virt':'real');
}
function _nuStBets(){
  const bets=_nuStScope()==='virt'?getVBank().bets||[]:D.bets||[];
  return window._ownStudyOnly?bets.filter(function(b){return b.source==='Own Form Study';}):bets;
}
function _nuStPeriodBets(){
  const all=_nuStBets();
  return _nuStMonth==='all'?all:all.filter(function(b){return(b.date||'').slice(0,7)===_nuStMonth;});
}

function _nuStMonthsHTML(bets){
  const months=[...new Set(bets.map(function(b){return(b.date||'').slice(0,7);}).filter(function(m){return m.length===7;}))].sort().reverse();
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
  const settled=all.filter(_nuStSettled),waiting=all.filter(_nuStWaiting),scope=_nuStScope(),own=!!window._ownStudyOnly;
  const odds=settled.map(function(b){return parseFloat(b.odds)||0;}).filter(Boolean);
  const avg=odds.length?odds.reduce(function(a,b){return a+b;},0)/odds.length:0;
  const bank=scope==='virt'?getVBank():D.bank||{};
  let html=_nuStHeadlineHTML(settled)+_nuStLineHTML(settled);
  if(settled.length)html+='<div class="nu-st-facts">'+(avg?'Average odds '+_rcFrac(avg)+'. ':'')+(own||!bank.start?'':'Bank '+fp(bank.current)+', from '+_nuStCash(bank.start)+'.')+'</div>';
  if(waiting.length)html+='<button class="nu-st-row" onclick="_nuStShowBets(true)"><span class="nu-st-row-main"><strong>'+waiting.length+' waiting for a result</strong><span>'+_nuStCash(_nuStStaked(waiting))+' staked</span></span>'+_RC_CHEV+'</button>';
  const gaps=settled.filter(_nuStHasGaps).length;
  if(gaps)html+='<button class="nu-st-row" onclick="_nuStShowBets(true,\'gaps\')"><span class="nu-st-row-main"><strong>'+gaps+' bet'+(gaps===1?' has':'s have')+' details missing</strong><span>Fill them in so your stats count them properly</span></span>'+_RC_CHEV+'</button>';
  if(!settled.length)return html;

  html+=_nuStFromHTML(settled);

  const src=_nuCutRows(settled,'source').map(function(r){return Object.assign({k:r.label},r);});
  const coach=_computeCoachInsights(scope,own,settled,scope==='real'?settled:[],settled,avg,src);
  const best=src.filter(function(r){return r.n>=3&&r.p>0;}).sort(function(a,b){return b.p-a.p;})[0];
  const streak=(coach.alerts.join(' ').match(/\d+ losses in a row/)||[])[0];
  html+='<div class="nu-st-rows">'
    +_nuStRowHTML('coach','Coach',settled.length<5?'Too early to say':streak||(best&&!own?_rcEsc(best.k)+' is your best source':'See what’s working'),function(){return'<div class="nu-st-coach-card">'+_nuStCoachHTML(coach,settled.length)+'</div>';});
  if(scope==='real'&&!own){
    const v=(getVBank().bets||[]).filter(_nuStSettled);
    if(settled.length>=3&&v.length>=3)html+='<div class="nu-st-row"><span class="nu-st-row-main"><strong>You against '+(_vIsModelDominated(v)?'the model':'your virtual bets')+'</strong><span>Your return '+_nuStPct(_nuStRoi(settled))+', '+(_vIsModelDominated(v)?'the model':'virtual')+' '+_nuStPct(_nuStRoi(v))+'</span></span></div>';
  }
  if((D.reviews||[]).some(function(r){return r.result&&!['nr','missed','pending'].includes(r.result);}))
    html+=_nuStRowHTML('eye','How good is your eye?','From your race reviews',_nuStEyeHTML);
  if(!(D.settings&&D.settings.checklistEnabled===false)&&settled.some(function(b){return b.checklistAnswers&&Object.keys(b.checklistAnswers).length;}))
    html+=_nuStRowHTML('prep','Does preparation pay?','From your checklists',function(){return _nuStDisciplineHTML(settled);});
  html+='<button class="nu-st-row" onclick="_nuStShowBets(true)"><span class="nu-st-row-main"><strong>See all '+all.length+' bets</strong><span>Search and edit</span></span>'+_RC_CHEV+'</button></div>';
  return html;
}

function _nuRenderStats(toTop){
  const root=document.getElementById('st-nu-root');
  if(!root)return;
  const box=root.closest('.cin'),y=box?box.scrollTop:0;
  const old=root.querySelector('.nu-st-months'),x=old?old.scrollLeft:0;
  const tabsOld=root.querySelector('.nu-st-tabs'),tx=tabsOld?tabsOld.scrollLeft:0;
  const scope=_nuStScope(),all=_nuStBets();
  if(_nuStMonth!=='all'&&!all.some(function(b){return(b.date||'').slice(0,7)===_nuStMonth;}))_nuStMonth='all';
  const list=_nuStMonth!=='all'||_nuStAllBets;
  let html='<div class="nu-seg">'+_nuSeg('Real money',scope==='real',"_nuStPickScope('real')")+_nuSeg('Virtual',scope==='virt',"_nuStPickScope('virt')")+_nuSeg('My picks',scope==='picks',"_nuStPickScope('picks')")+'</div>';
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
    +'<button class="nu-btn nu-btn-outline-white" onclick="openBetFlow(\''+(virt?'virt':'real')+'\')">Log one by hand</button></div></div>';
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
const _NU_ST_CUTS=[['source','Source'],['track','Track'],['jockey','Jockey'],['trainer','Trainer'],['odds','Odds'],['type','Bet type'],['confidence','Confidence']];
function _nuCutRows(disciplineSet,cut){
  if(cut==='confidence'){
    const rows=[];
    for(let c=5;c>=1;c--){
      const cb=disciplineSet.filter(function(b){return _statConf(b)===c;});
      if(!cb.length)continue;
      const labels=['—','Speculative','Interested','Solid','Strong','Best Bet'];
      const staked=cb.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
      const p=cb.reduce(function(a,b){return a+(pnl(b)||0);},0);
      const w=cb.filter(function(b){return _statInFrame(b);}).length;
      rows.push({label:c+' — '+labels[c],n:cb.length,sr:w/cb.length*100,p,roi:staked>0?p/staked*100:0});
    }
    return rows;
  }
  if(cut==='type'){
    const types=[['win','Win'],['ew','Each Way'],['place','Place']];
    return types.map(function(t){
      const tb=disciplineSet.filter(function(b){return b.betType===t[0];});
      if(!tb.length)return null;
      const staked=tb.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
      const p=tb.reduce(function(a,b){return a+(pnl(b)||0);},0);
      const w=tb.filter(function(b){return _statInFrame(b);}).length;
      return{label:t[1],n:tb.length,sr:tb.length?w/tb.length*100:0,p,roi:staked>0?p/staked*100:0};
    }).filter(Boolean).sort(function(a,b){return b.roi-a.roi;});
  }
  if(cut==='odds'){
    return [['Under 2/1',0,3],['2/1 to 4/1',3,5.001],['Over 4/1 to 8/1',5.001,9.001],['Over 8/1',9.001,Infinity]].map(function(o){
      const ob=disciplineSet.filter(function(b){const d=parseFloat(b.odds)||0;return d>0&&d>=o[1]&&d<o[2];});
      return ob.length?{label:o[0],n:ob.length,p:_nuStSum(ob),roi:_nuStRoi(ob)}:null;
    }).filter(Boolean);
  }
  const key=cut==='source'?'source':cut==='jockey'?'jockey':cut==='trainer'?'trainer':'track';
  const map={};
  disciplineSet.forEach(function(b){
    const k=(b[key]||(cut==='source'?'Unknown':'')).trim();if(!k)return;
    if(!map[k])map[k]={p:0,n:0,staked:0,w:0};
    map[k].p+=(pnl(b)||0);map[k].n++;map[k].staked+=(parseFloat(b.stake)||0);
    if(_statInFrame(b))map[k].w++;
  });
  return Object.entries(map).map(function(e){
    const k=e[0],v=e[1];
    return{label:k,n:v.n,sr:v.n?v.w/v.n*100:0,p:v.p,roi:v.staked>0?v.p/v.staked*100:0};
  }).sort(function(a,b){return b.roi-a.roi;});
}
// Profit as bars, biggest first. Under ten bets is drawn hollow: too few to judge.
function _nuStFromHTML(settled){
  const own=!!window._ownStudyOnly;
  const cuts=own?_NU_ST_CUTS.filter(function(c){return c[0]!=='source';}):_NU_ST_CUTS;
  const cur=cuts.some(function(c){return c[0]===window._nuStCut;})?window._nuStCut:cuts[0][0];
  const canOwn=own||(settled.some(function(b){return b.source==='Own Form Study';})&&settled.some(function(b){return b.source!=='Own Form Study';}));
  let html='<div class="nu-st-from-h"><h2 class="nu-list-title">Where your profit comes from</h2></div>'
    +'<div class="nu-ftabs nu-st-tabs" role="group" aria-label="Group by">'+cuts.map(function(c){
      return '<button class="nu-ftab'+(cur===c[0]?' on':'')+'" aria-pressed="'+(cur===c[0])+'" onclick="_nuSetStCut(\''+c[0]+'\')">'+c[1]+'</button>';
    }).join('')+'</div>';
  const rows=_nuCutRows(settled,cur).sort(function(a,b){return b.p-a.p;});
  if(!rows.length)html+='<div class="nu-empty-txt">None of these bets have this filled in.</div>';
  const max=Math.max.apply(null,rows.map(function(r){return Math.abs(r.p);}).concat([.01]));
  const some=rows.length>7&&!_nuStAllRows;
  // Best four and worst two, so the losers aren't hidden
  const show=some?rows.slice(0,4).concat(rows.slice(-2)):rows;
  html+=show.map(function(r){
    const few=r.n<10;
    return '<div class="nu-st-bar'+(few?' few':'')+(r.p<0?' down':'')+'"><div class="nu-st-bar-top"><span class="nu-st-bar-n">'+_rcEsc(r.label)+'</span><span class="nu-st-bar-s">'+r.n+' bet'+(r.n===1?'':'s')+', '+_nuStPct(r.roi)+'</span><span class="nu-st-bar-v">'+fmt(r.p)+'</span></div>'
      +'<div class="nu-st-bar-track"><div style="width:'+Math.max(3,Math.abs(r.p)/max*100).toFixed(1)+'%"></div></div></div>';
  }).join('');
  if(some)html+='<button class="nu-st-link" onclick="_nuStAllRows=true;_nuRenderStats()">Show all '+rows.length+'</button>';
  if(show.some(function(r){return r.n<10;}))html+='<div class="nu-st-note">Hollow bars have fewer than 10 bets, too few to judge.</div>';
  if(canOwn)html+='<button class="nu-st-link" onclick="toggleOwnStudy()">'+(own?'Showing own study only. Show every bet':'Show own study only')+'</button>';
  return html;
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

// ── Discipline ──
const _NU_ST_BANDS=[
  {label:'High Discipline',min:75,max:100},
  {label:'Solid Process',min:50,max:74},
  {label:'Below Par',min:25,max:49},
  {label:'Rushed / Low',min:0,max:24}
];
function _nuStDisciplineHTML(disciplineSet){
  const ckOn=!(D.settings&&D.settings.checklistEnabled===false);
  const ckBets=ckOn?disciplineSet.filter(function(b){return b.checklistAnswers&&Object.keys(b.checklistAnswers).length>0;}):[];
  if(!ckOn||!ckBets.length){
    return '<div class="nu-st-sub">No checklist bets yet.</div>';
  }
  let html='<div class="nu-st-sub">Return by checklist score</div>';
  const bandData=_NU_ST_BANDS.map(function(band){
    const bb=ckBets.filter(function(b){const s=b.checklistScore||0;return s>=band.min&&s<=band.max;});
    const staked=bb.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
    const p=bb.reduce(function(a,b){return a+(pnl(b)||0);},0);
    return Object.assign({},band,{n:bb.length,p,roi:staked>0?p/staked*100:0});
  });
  if(ckBets.length<3){
    html+='<div class="nu-st-sub">Log more checklist bets to unlock score-band analysis.</div>';
  } else {
    const best=bandData.filter(function(b){return b.n;}).sort(function(a,b){return b.roi-a.roi;})[0];
    html+='<div class="nu-st-band-grid">'+bandData.filter(function(b){return b.n;}).map(function(b){
      return '<div class="nu-st-band-card'+(best&&b.label===best.label?' top':'')+'">'
        +'<div class="nu-st-band-val">'+(b.roi>=0?'+':'')+Math.round(b.roi)+'%</div>'
        +'<div class="nu-st-band-lbl">'+b.min+'–'+b.max+'</div>'
        +'<div class="nu-st-band-sub">'+b.n+' bet'+(b.n!==1?'s':'')+'</div>'
      +'</div>';
    }).join('')+'</div>';
  }

  // Average score trend
  const monthScores={};
  ckBets.forEach(function(b){
    const m=b.date?b.date.slice(0,7):'?';
    if(!monthScores[m])monthScores[m]={total:0,n:0};
    monthScores[m].total+=(b.checklistScore||0);monthScores[m].n++;
  });
  const mArr=Object.entries(monthScores).sort(function(a,b){return a[0].localeCompare(b[0]);}).slice(-6);
  if(mArr.length>=2){
    html+='<div class="nu-st-h" style="margin-top:22px;">Average score</div>';
    html+='<div class="nu-st-trend-row">'+mArr.map(function(e){
      const avg=Math.round(e[1].total/e[1].n);
      const h=Math.max(4,avg/100*58);
      const lbl=e[0]==='?'?'?':new Date(parseInt(e[0].slice(0,4),10),parseInt(e[0].slice(5,7),10)-1,1).toLocaleDateString('en-GB',{month:'short'});
      return '<div class="nu-st-trend-col"><div class="nu-st-trend-val">'+avg+'</div><div class="nu-st-trend-bar" style="height:'+h+'px;"></div><div class="nu-st-trend-lbl">'+lbl+'</div></div>';
    }).join('')+'</div>';
  }

  html+='<div class="nu-st-h" style="margin-top:26px;">What makes the difference</div>'+_nuStSignalsHTML(ckBets);
  html+='<div class="nu-st-h" style="margin-top:26px;">Every checklist question</div>'+_nuStQuestionsHTML(disciplineSet);
  return html;
}

const _NU_ST_SIGNALS={
  price:{label:'Price',bands:[['Value',function(b){return b.checklistAnswers.price==='Value';}],['Fair',function(b){return b.checklistAnswers.price==='Fair';}],['Marginal',function(b){return b.checklistAnswers.price==='Marginal';}],['Forced',function(b){return b.checklistAnswers.price==='Forced';}]]},
  reason:{label:'Reason',bands:[['Planned',function(b){return b.checklistAnswers.why==='Planned';}],['Spotted it',function(b){return b.checklistAnswers.why==='Spotted it';}],['Tipster',function(b){return b.checklistAnswers.why==='Tipster';}],['Impulse',function(b){return b.checklistAnswers.why==='Impulse';}]]},
  timing:{label:'Timing',bands:[['2h+ before',function(b){return b.checklistAnswers['time-of-day']==='2h+ before';}],['1–2h before',function(b){return b.checklistAnswers['time-of-day']==='1–2h before';}],['20–60 mins',function(b){return b.checklistAnswers['time-of-day']==='20–60 mins';}],['Under 20 mins',function(b){return b.checklistAnswers['time-of-day']==='Under 20 mins / race starting';}]]},
  replay:{label:'Replay',bands:[['Watched a replay',function(b){return b.checklistAnswers.video==='yes';}],['Didn’t watch',function(b){return b.checklistAnswers.video==='no';}]]},
  research:{label:'Research',bands:[['Deep study',function(b){return b.checklistAnswers['research-time']==='Deep study';}],['30+ mins',function(b){return b.checklistAnswers['research-time']==='30+ mins';}],['10–15 mins',function(b){return b.checklistAnswers['research-time']==='10–15 mins';}],['Quick glance',function(b){return b.checklistAnswers['research-time']==='Quick glance';}]]}
};
function _nuStSignalsHTML(ckBets){
  const keys=Object.keys(_NU_ST_SIGNALS);
  const cur=_NU_ST_SIGNALS[window._nuStSig]?window._nuStSig:keys[0];
  let html='<div class="nu-fpill-row">'+keys.map(function(k){return _nuPill(_NU_ST_SIGNALS[k].label,cur===k,"_nuSetStSig('"+k+"')");}).join('')+'</div>';
  const bands=_NU_ST_SIGNALS[cur].bands.map(function(b){
    const bb=ckBets.filter(b[1]);
    if(!bb.length)return null;
    const staked=bb.reduce(function(a,x){return a+(parseFloat(x.stake)||0);},0);
    const p=bb.reduce(function(a,x){return a+(pnl(x)||0);},0);
    const w=bb.filter(function(x){return _statInFrame(x);}).length;
    return{label:b[0],n:bb.length,sr:w/bb.length*100,p,roi:staked>0?p/staked*100:0};
  }).filter(Boolean);
  if(!bands.length){html+='<div class="nu-st-sub">Not enough data for this check yet.</div>';return html;}
  const maxAbs=Math.max.apply(null,bands.map(function(b){return Math.abs(b.roi);}).concat([1]));
  html+=bands.map(function(b){
    const neg=b.roi<0;
    const w=Math.min(50,Math.abs(b.roi)/maxAbs*50);
    return '<div class="nu-st-signal-row">'
      +'<div class="nu-st-signal-top"><span>'+b.label+'</span><span>'+(b.roi>=0?'+':'')+Math.round(b.roi)+'%</span></div>'
      +'<div class="nu-st-signal-track"><div class="nu-st-signal-fill" style="left:'+(neg?(50-w):50)+'%;width:'+w+'%;background:'+(neg?'var(--nu-neg)':'var(--nu-accent)')+';"></div><div class="nu-st-signal-mid"></div></div>'
    +'</div>';
  }).join('');
  if(bands.length>=2){
    const sorted=bands.slice().sort(function(a,b){return b.roi-a.roi;});
    const best=sorted[0],worst=sorted[sorted.length-1];
    if(best.label!==worst.label&&(best.roi-worst.roi)>=5){
      html+='<div class="nu-st-signal-note"><strong>'+best.label+'</strong> outperforms <strong>'+worst.label+'</strong> by <strong>'+Math.round(best.roi-worst.roi)+'% ROI</strong></div>';
    }
  }
  return html;
}

function _nuStQTableHTML(rows){
  if(!rows.length)return '<div class="nu-st-sub">Not enough data yet.</div>';
  return '<table class="nu-st-cut-table"><thead><tr><th>Answer</th><th>Bets</th><th>Strike</th><th>Return</th></tr></thead><tbody>'
    +rows.map(function(r){
      const col=r.roi>=0?'var(--nu-accent)':'var(--nu-neg)';
      return '<tr><td>'+r.label+'</td><td>'+r.n+'</td><td>'+r.sr.toFixed(0)+'%</td><td style="color:'+col+';font-weight:700;">'+(r.roi>=0?'+':'')+Math.round(r.roi)+'%</td></tr>';
    }).join('')
  +'</tbody></table>';
}
function _nuQStat(bb){
  if(!bb.length)return null;
  const staked=bb.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
  const p=bb.reduce(function(a,b){return a+(pnl(b)||0);},0);
  const w=bb.filter(function(b){return _statInFrame(b);}).length;
  return{n:bb.length,sr:w/bb.length*100,roi:staked>0?p/staked*100:0};
}
function _nuStQuestionsHTML(disciplineSet){
  const ckBets=disciplineSet.filter(function(b){return b.checklistAnswers&&Object.keys(b.checklistAnswers).length>0;});
  const tipBets=disciplineSet.filter(function(b){return b.checklistAnswers&&Object.keys(b.checklistAnswers).some(function(k){return k.indexOf('tip-')===0;});});
  let html='';
  html+='<button class="nu-st-q-toggle" onclick="_nuToggleStQ(\'own\')"><span><span class="nu-st-q-toggle-name">Own study</span><span class="nu-st-q-toggle-sub">Return for each answer you gave</span></span><span class="nu-st-q-toggle-act">'+(window._nuStQOpen==='own'?'Close':'Open')+'</span></button>';
  if(window._nuStQOpen==='own'){
    html+='<div class="nu-st-q-panel">';
    if(ckBets.length<3){html+='<div class="nu-st-sub">Log more bets via the checklist to unlock this.</div>';}
    else{
      const qs=[
        {key:'research-time',opts:['Quick glance','10–15 mins','30+ mins','Deep study']},
        {key:'form-distance',opts:['yes','no'],labels:{yes:'Checked form & distance',no:'Didn’t check'}},
        {key:'video',opts:['yes','no'],labels:{yes:'Watched replay',no:'No replay'}},
        {key:'price',opts:['Value','Fair','Marginal','Forced']},
        {key:'why',opts:['Planned','Spotted it','Tipster','Impulse']},
        {key:'time-of-day',opts:['2h+ before','1–2h before','20–60 mins','Under 20 mins / race starting']}
      ];
      qs.forEach(function(q){
        const rows=q.opts.map(function(opt){
          const bb=ckBets.filter(function(b){return b.checklistAnswers[q.key]===opt;});
          const s=_nuQStat(bb);
          if(!s)return null;
          return{label:(q.labels&&q.labels[opt])||opt,n:s.n,sr:s.sr,roi:s.roi};
        }).filter(Boolean);
        if(!rows.length)return;
        html+='<div class="nu-st-sub" style="margin-top:12px;font-weight:600;">'+q.key.replace(/-/g,' ').replace(/\b\w/g,function(c){return c.toUpperCase();})+'</div>'+_nuStQTableHTML(rows);
      });
    }
    html+='</div>';
  }
  html+='<button class="nu-st-q-toggle" onclick="_nuToggleStQ(\'tip\')"><span><span class="nu-st-q-toggle-name">Tips</span><span class="nu-st-q-toggle-sub">Return for each answer you gave</span></span><span class="nu-st-q-toggle-act">'+(window._nuStQOpen==='tip'?'Close':'Open')+'</span></button>';
  if(window._nuStQOpen==='tip'){
    html+='<div class="nu-st-q-panel">';
    if(tipBets.length<3){html+='<div class="nu-st-sub">Log tip bets via the Tip checklist to unlock this.</div>';}
    else{
      const tipQs=[
        {id:'tip-source-record',label:'Respected source record'},
        {id:'tip-form-check',label:'Checked form independently'},
        {id:'tip-reason',label:'Understood the angle'},
        {id:'tip-price',label:'Price was acceptable'},
        {id:'tip-field',label:'Checked the whole field'},
        {id:'tip-conviction',label:'Had own conviction'},
        {id:'tip-chasing',label:'Not chasing a loss'},
        {id:'tip-stake',label:'Same stake as own picks'}
      ];
      const rows=tipQs.map(function(q){
        const yes=tipBets.filter(function(b){return b.checklistAnswers[q.id]==='yes';});
        const s=_nuQStat(yes);
        if(!s)return null;
        return{label:q.label,n:s.n,sr:s.sr,roi:s.roi};
      }).filter(Boolean);
      html+=_nuStQTableHTML(rows);
    }
    html+='</div>';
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
function _nuStHasGaps(b){return _nuBetGaps(b,_nuStScope()==='virt').length>0;}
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
  if(waiting.length)html+='<div class="nu-st-day"><span>Waiting for a result</span><span>'+_nuStCash(_nuStStaked(waiting))+' staked</span></div>'+waiting.sort(newest).map(_nuStBetRowHTML).join('');
  const days={};
  rest.sort(newest).forEach(function(b){(days[b.date||'']=days[b.date||'']||[]).push(b);});
  const keys=Object.keys(days);
  let shown=0,i=0;
  for(;i<keys.length&&shown<_nuStShown;i++){
    const set=days[keys[i]],v=_nuStSum(set),year=keys[i].slice(0,4)===td().slice(0,4);
    const name=keys[i]?new Date(keys[i]+'T12:00').toLocaleDateString('en-GB',year?{weekday:'long',day:'numeric',month:'long'}:{day:'numeric',month:'long',year:'numeric'}):'No date';
    // A filtered list would give a day's total that isn't the day's total
    html+='<div class="nu-st-day"><span>'+name+'</span>'+(tab==='bets'&&!q?'<span class="'+(v>.004?'up':'')+'">'+_nuStUpDown(v,true)+'</span>':'')+'</div>'+set.map(_nuStBetRowHTML).join('');
    shown+=set.length;
  }
  if(i<keys.length)html+='<button class="nu-btn nu-btn-outline" style="margin-top:14px;" onclick="_nuStMore()">Show more ('+(rest.length-shown)+' older)</button>';
  return html;
}

function _nuStBetRowHTML(b){
  const virt=_nuStScope()==='virt',v=pnl(b),good=b.result==='win'||b.result==='place';
  const res=({win:'Won',place:'Placed',loss:'Lost',unplaced:'Lost',void:'Void',nr:'Void'})[b.result]||'Waiting';
  const shown=String(b.oddsDisplay||'').trim();
  const odds=/^\d+(\.\d+)?$/.test(shown)||!shown?(parseFloat(b.odds)?_rcFrac(parseFloat(b.odds)):''):shown;
  const stake=parseFloat(b.stake)||0;
  const how=b.betType==='ew'?_nuStCash(stake/2)+' each way':_nuStCash(stake)+(b.betType==='place'?' to place':'');
  const sub=[b.track,how+(odds?' at '+odds:''),isModelPlacedBet(b,virt)?'model':''].filter(Boolean).join(', ');
  const gaps=_nuBetGaps(b,virt);
  return '<button class="nu-bl-row" onclick="_nuBlOpenFromRoot(\''+b.id+'\','+virt+')">'
    +'<span class="nu-bl-row-res'+(good?' good':'')+'">'+res+'</span>'
    +'<span class="nu-bl-row-info"><span class="nu-bl-row-horse">'+_rcEsc(b.horse||'')+'</span><span class="nu-bl-row-sub">'+_rcEsc(sub)+'</span>'+(gaps.length?'<span class="nu-bl-row-gap">Missing '+_nuListWords(gaps)+'</span>':'')+'</span>'
    +'<span class="nu-bl-row-pl'+(v>0?' good':'')+'">'+(v===null?'Update':v===0?'£0.00':fmt(v))+'</span>'
  +'</button>';
}
function _nuBlOpenFromRoot(id,isVirt){
  if(isVirt)openVEM(id);else openEM(id);
}
