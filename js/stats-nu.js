// ─── UI-NEW: STATS ───
// redesign/designs/Stats.html, redesign/STATS-STAGE.md
// One continuous scroll inside #st-nu-root, grouped into three labelled
// sections (Overview / Breakdown / Discipline) — the real app only has
// Stats/Bet Log as actual tabs, so these are headings, not tab panes.
// #bl-nu-root is the merged real+virtual Bet Log (its own top-level tab).
// Hooked from renderStats()/renderHist() in dashboard.js, which call
// _nuRenderStats()/_nuRenderBetLog() whenever document.body has 'ui-new'.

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

function _nuSetStCut(c){ window._nuStCut=c; _nuRenderStats(); }
function _nuSetStSig(s){ window._nuStSig=s; _nuRenderStats(); }
function _nuToggleStQ(which){ window._nuStQOpen = window._nuStQOpen===which?null:which; _nuRenderStats(); }

function _nuStControlsHTML(){
  const scope=window._statsScope||'both';
  const own=window._ownStudyOnly||false;
  let html='<div class="nu-st-controls">'
    +'<div class="nu-seg nu-st-scope-seg">'
      +_nuSeg('Both',scope==='both',"setStatsScope('both')")
      +_nuSeg('Real',scope==='real',"setStatsScope('real')")
      +_nuSeg('Virtual',scope==='virt',"setStatsScope('virt')")
    +'</div>'
    +_nuPill('Own study',own,'toggleOwnStudy()')
  +'</div>';
  html+=_nuStMonthBarHTML();
  return html;
}
function _nuStMonthBarHTML(){
  const scope=window._statsScope||'both';
  const rBets=D.bets||[],vBets=(D.vBank&&D.vBank.bets)||[];
  const allBets=scope==='real'?rBets:scope==='virt'?vBets:[...rBets,...vBets];
  const months={};
  allBets.forEach(function(b){const d=b.date||b.bet_date||'';if(d&&d.length>=7)months[d.slice(0,7)]=1;});
  const sorted=Object.keys(months).sort().reverse();
  const cur=window._statsMonth||'all';
  let html='<div class="nu-st-monthbar">'+_nuPill('All time',cur==='all',"setStatsMonth('all')");
  sorted.forEach(function(m){
    const parts=m.split('-'),y=parts[0],mo=parts[1];
    const lbl=new Date(parseInt(y,10),parseInt(mo,10)-1,1).toLocaleDateString('en-GB',{month:'short',year:'2-digit'});
    html+=_nuPill(lbl,cur===m,"setStatsMonth('"+m+"')");
  });
  html+='</div>';
  return html;
}

function _nuStEmptyHTML(){
  return '<div class="nu-empty-card"><div class="nu-empty-card-title">No settled bets yet</div>'
    +'<div class="nu-empty-card-body">Log your first bet on the Today card and mark it as a win, place or loss to see your stats here.</div>'
    +'<button class="nu-btn nu-btn-solid-accent" onclick="navTo(\'today\')">Go to Today</button></div>';
}

function _nuRenderStats(){
  const root=document.getElementById('st-nu-root');
  if(!root)return;
  const scope=window._statsScope||'both';
  const ownStudyOnly=window._ownStudyOnly||false;
  const _monthFilter=window._statsMonth||'all';
  const _matchMonth=function(b){if(_monthFilter==='all')return true;const d=b.date||b.bet_date||'';return d.slice(0,7)===_monthFilter;};
  const vbBets=getVBank().bets.filter(function(b){return b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr'&&_matchMonth(b);});
  const realBets=D.bets.filter(function(b){return b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr'&&_matchMonth(b);});
  const set=scope==='real'?realBets:scope==='virt'?vbBets:[...realBets,...vbBets.map(function(b){return Object.assign({},b,{_virt:true});})];
  const OWN_SOURCES=['Own Form Study'];
  const _allStatBets=scope==='virt'?vbBets:scope==='real'?realBets:[...realBets,...vbBets];
  const statBets=ownStudyOnly?_allStatBets.filter(function(b){return OWN_SOURCES.includes(b.source||'');}):_allStatBets;
  const disciplineSet=ownStudyOnly?set.filter(function(b){return OWN_SOURCES.includes(b.source||'');}):set;

  if(!set.length){
    root.innerHTML=_nuStControlsHTML()+_nuStEmptyHTML();
    return;
  }

  const wins=statBets.filter(function(b){return _statWon(b);});
  const places=statBets.filter(function(b){return _statPlaced(b);});
  const staked=statBets.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
  const rets=statBets.reduce(function(a,b){return a+(parseFloat(b.returns)||0);},0);
  const p=rets-staked,roi=staked>0?(p/staked*100):0;
  const sr=statBets.length>0?((wins.length+places.length)/statBets.length*100):0;
  const avg=disciplineSet.length>0?disciplineSet.reduce(function(a,b){return a+(parseFloat(b.odds)||0);},0)/disciplineSet.length:0;

  const _vb=getVBank();
  const _isPending=function(b){return(!b.result||b.result==='pending')&&_matchMonth(b);};
  const pendingCount=scope==='virt'?_vb.bets.filter(_isPending).length:scope==='real'?D.bets.filter(_isPending).length:[...D.bets,..._vb.bets].filter(_isPending).length;
  const pendingStake=(scope==='virt'?_vb.bets.filter(_isPending):scope==='real'?D.bets.filter(_isPending):[...D.bets,..._vb.bets].filter(_isPending)).reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
  const bankStart=scope==='virt'?(_vb.start||0):scope==='real'?(D.bank.start||0):((D.bank.start||0)+(_vb.start||0));
  const bankCurrent=scope==='virt'?(_vb.current||0):scope==='real'?(D.bank.current||0):((D.bank.current||0)+(_vb.current||0));
  const bankChange=bankCurrent-bankStart;

  const srcMap={};disciplineSet.forEach(function(b){const k=b.source||'Unknown';if(!srcMap[k])srcMap[k]={p:0,n:0,staked:0,wins:0};srcMap[k].p+=(pnl(b)||0);srcMap[k].n++;srcMap[k].staked+=(parseFloat(b.stake)||0);if(_statInFrame(b))srcMap[k].wins++;});
  const srcArr=Object.entries(srcMap).map(function(e){const k=e[0],v=e[1];return{k,roi:v.staked>0?v.p/v.staked*100:0,p:v.p,n:v.n,sr:v.n>0?(v.wins/v.n*100):0};});
  const coach=_computeCoachInsights(scope,ownStudyOnly,disciplineSet,realBets,statBets,avg,srcArr);

  let html=_nuStControlsHTML();
  html+='<div class="nu-st-section">'+_nuStOverviewHTML({p,roi,sr,staked,statBets,wins,bankChange,bankStart,avg,pendingCount,pendingStake,scope,ownStudyOnly,realBets,vbBets,disciplineSet,coach})+'</div>';
  html+='<div class="nu-st-section">'+_nuStBreakdownHTML(disciplineSet,ownStudyOnly)+'</div>';
  html+='<div class="nu-st-section">'+_nuStDisciplineHTML(disciplineSet)+'</div>';
  root.innerHTML=html;
}

// ── Overview ──
function _nuStOverviewHTML(d){
  const label=d.scope==='both'?'Real and virtual':d.scope==='real'?'Real bets':'Virtual bets';
  let html='<div class="nu-tcard nu-tcard-hero">'
    +'<div class="nu-st-hero-top">'
      +'<div><div class="nu-st-hero-lbl">'+label+'</div><div class="nu-st-hero-pnl">'+fmt(d.p)+'</div></div>'
      +'<div class="nu-st-hero-right"><div class="nu-st-hero-roi">'+(d.roi>=0?'+':'')+Math.round(d.roi)+'%</div>'
      +'<div class="nu-st-hero-roi-lbl">return on stakes</div></div>'
    +'</div>'
    +'<div class="nu-st-hero-sub">'+d.statBets.length+' settled bets, '+fp(d.staked)+' staked</div>'
  +'</div>';

  html+='<div class="nu-st-metrics-grid">'
    +'<div class="nu-st-metric"><div class="nu-st-metric-val">'+Math.round(d.sr)+'%</div><div class="nu-st-metric-lbl">Strike rate</div><div class="nu-st-metric-sub">'+d.wins.length+' wins</div></div>'
    +'<div class="nu-st-metric"><div class="nu-st-metric-val" style="color:'+(d.bankChange>=0?'var(--nu-accent)':'var(--nu-neg)')+';">'+fmt(d.bankChange)+'</div><div class="nu-st-metric-lbl">Bank</div><div class="nu-st-metric-sub">from '+fp(d.bankStart)+'</div></div>'
    +'<div class="nu-st-metric"><div class="nu-st-metric-val">'+(d.avg>0?_rcFrac(d.avg):'—')+'</div><div class="nu-st-metric-lbl">Average odds</div><div class="nu-st-metric-sub">across settled bets</div></div>'
    +'<div class="nu-st-metric"><div class="nu-st-metric-val">'+d.pendingCount+'</div><div class="nu-st-metric-lbl">Waiting</div><div class="nu-st-metric-sub">'+(d.pendingStake>0?fp(d.pendingStake)+' staked':'none right now')+'</div></div>'
  +'</div>';

  html+='<div class="nu-st-h" style="margin-top:22px;">Month by month</div>'+_nuStMonthlyHTML(d.disciplineSet);
  html+='<div class="nu-st-coach-card" style="margin-top:22px;">'+_nuStCoachHTML(d.coach,d.statBets.length)+'</div>';

  if(d.scope==='both'&&!d.ownStudyOnly&&d.realBets.length>=3&&d.vbBets.length>=3){
    html+=_nuStVsModelHTML(d.realBets,d.vbBets);
  }
  return html;
}

function _nuStMonthlyHTML(disciplineSet){
  const months={};
  disciplineSet.forEach(function(b){const m=b.date?b.date.slice(0,7):'?';months[m]=(months[m]||0)+(pnl(b)||0);});
  const mArr=Object.entries(months).sort(function(a,b){return a[0].localeCompare(b[0]);}).slice(-12);
  if(!mArr.length)return '<div class="nu-st-sub">Not enough data yet.</div>';
  const maxV=Math.max.apply(null,mArr.map(function(e){return Math.abs(e[1]);}).concat([1]));
  let html='<div class="nu-st-month-row">';
  mArr.forEach(function(e){
    const m=e[0],v=e[1];
    const upH=v>0?Math.max(4,(v/maxV*66)):0;
    const downH=v<0?Math.max(4,(-v/maxV*42)):0;
    const lbl=m==='?'?'?':new Date(parseInt(m.slice(0,4),10),parseInt(m.slice(5,7),10)-1,1).toLocaleDateString('en-GB',{month:'short'});
    html+='<div class="nu-st-month-col">'
      +'<div class="nu-st-month-up">'+(v>0?'<div class="nu-st-month-up-val">+'+Math.round(v)+'</div>':'')+'<div class="nu-st-month-up-bar" style="height:'+upH+'px;"></div></div>'
      +'<div class="nu-st-month-zero"></div>'
      +'<div class="nu-st-month-down"><div class="nu-st-month-down-bar" style="height:'+downH+'px;"></div>'+(v<0?'<div class="nu-st-month-down-val">'+Math.round(v)+'</div>':'')+'</div>'
      +'<div class="nu-st-month-lbl">'+lbl+'</div>'
    +'</div>';
  });
  html+='</div>';
  return html;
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

function _nuStVsModelHTML(realBets,vbBets){
  const rSt=realBets.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
  const rRet=realBets.reduce(function(a,b){return a+(parseFloat(b.returns)||0);},0);
  const rROI=rSt>0?((rRet-rSt)/rSt*100):0;
  const vSt=vbBets.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
  const vRet=vbBets.reduce(function(a,b){return a+(parseFloat(b.returns)||0);},0);
  const vROI=vSt>0?((vRet-vSt)/vSt*100):0;
  const modelDominated=typeof _vIsModelDominated==='function'&&_vIsModelDominated(vbBets);
  return '<div class="nu-st-h" style="margin-top:22px;">You against the model</div>'
    +'<div class="nu-st-vs-row">'
      +'<div class="nu-st-vs-col"><div class="nu-st-vs-val">'+(rROI>=0?'+':'')+Math.round(rROI)+'%</div><div class="nu-st-vs-lbl">Your real bets</div></div>'
      +'<div class="nu-st-vs-col neg"><div class="nu-st-vs-val">'+(vROI>=0?'+':'')+Math.round(vROI)+'%</div><div class="nu-st-vs-lbl">Virtual bets'+(modelDominated?', mostly the model':'')+'</div></div>'
    +'</div>';
}

// ── Breakdown ──
const _NU_ST_CUTS=[['source','Source'],['confidence','Confidence'],['type','Bet type'],['jockey','Jockey'],['trainer','Trainer'],['track','Track']];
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
const _NU_ST_CUT_NOTES={
  source:'Your own work earns the most when it’s your best-performing source.',
  confidence:'The more confident you are, the better you tend to do.',
  type:'Win bets usually carry most of the profit.',
  jockey:'Best and worst jockeys by ROI.',
  trainer:'Best and worst trainers by ROI.',
  track:'Best and worst racecourses by ROI.'
};
function _nuStBreakdownHTML(disciplineSet,ownStudyOnly){
  const cuts=ownStudyOnly?_NU_ST_CUTS.filter(function(c){return c[0]!=='source';}):_NU_ST_CUTS;
  const cur=cuts.some(function(c){return c[0]===window._nuStCut;})?window._nuStCut:cuts[0][0];
  let html='<div class="nu-st-h">Where your profit comes from</div>'
    +'<div class="nu-fpill-row">'
      +cuts.map(function(c){return _nuPill(c[1],cur===c[0],"_nuSetStCut('"+c[0]+"')");}).join('')
    +'</div>';
  const rows=_nuCutRows(disciplineSet,cur);
  if(!rows.length){
    html+='<div class="nu-st-sub">Not enough data for this yet.</div>';
  } else {
    html+='<table class="nu-st-cut-table"><thead><tr><th>'+(cuts.find(function(c){return c[0]===cur;})||[])[1]+'</th><th>Bets</th><th>Strike</th><th>Profit</th><th>Return</th></tr></thead><tbody>'
      +rows.map(function(r){
        const col=r.roi>=0?'var(--nu-accent)':'var(--nu-neg)';
        return '<tr><td>'+r.label+'</td><td>'+r.n+'</td><td>'+r.sr.toFixed(0)+'%</td>'
          +'<td style="color:'+col+';font-weight:700;">'+fmt(r.p)+'</td><td>'+(r.roi>=0?'+':'')+Math.round(r.roi)+'%</td></tr>';
      }).join('')
    +'</tbody></table>'
    +'<div class="nu-st-cut-note">'+(_NU_ST_CUT_NOTES[cur]||'')+'</div>';
  }
  html+='<div class="nu-st-h" style="margin-top:26px;">How good is your eye?</div>'+_nuStEyeHTML();
  return html;
}

// "How good is your eye?" — horse-profile review accuracy, same calc as
// _renderProfilerStats() in dashboard.js but its own ui-new markup.
function _nuStEyeHTML(){
  const reviews=D.reviews||[];
  const profiles=typeof getWL==='function'?getWL():(D.watchlist||[]);
  const settled=reviews.filter(function(r){return r.result&&r.result!=='nr'&&r.result!=='missed'&&r.result!=='pending';});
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
    return '<div class="nu-st-h">Does preparation pay?</div><div class="nu-st-sub">Log more checklist bets to unlock discipline insights.</div>';
  }
  let html='<div class="nu-st-h">Does preparation pay?</div><div class="nu-st-sub">Return by checklist score</div>';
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
// BET LOG (merged real + virtual)
// ═══════════════════════════════════════════════════════════

window._nuBlScope='both';
window._nuBlRes='all';
window._nuBlQuery='';
window._nuBlVisible=20;

function _nuSetBlScope(s){window._nuBlScope=s;window._nuBlVisible=20;_nuRenderBetLog();}
function _nuSetBlRes(r){window._nuBlRes=r;window._nuBlVisible=20;_nuRenderBetLog();}
function _nuBlSearch(el){window._nuBlQuery=el.value;window._nuBlVisible=20;_nuRenderBetLog();}

function _nuBlAllBets(){
  const real=D.bets.map(function(b){return Object.assign({},b,{_virt:false});});
  const virt=getVBank().bets.map(function(b){return Object.assign({},b,{_virt:true});});
  const scope=window._nuBlScope||'both';
  return scope==='real'?real:scope==='virt'?virt:real.concat(virt);
}
function _nuBlResAbbr(b){
  if(!b.result||b.result==='pending')return{txt:'Wait',col:'var(--nu-quiet)'};
  if(b.result==='win')return{txt:'Win',col:'var(--nu-accent)'};
  if(b.result==='place')return{txt:'Place',col:'var(--nu-accent)'};
  if(b.result==='loss')return{txt:'Lost',col:'var(--nu-neg)'};
  if(b.result==='void'||b.result==='nr')return{txt:'Void',col:'var(--nu-quiet)'};
  return{txt:b.result,col:'var(--nu-quiet)'};
}
function _nuBlSubLine(b){
  const os=b.oddsDisplay||(b.odds||'—');
  return fdate(b.date)+' · '+(b.track||'—')+' · '+os+' · '+fp(b.stake)+(b._virt?' · virtual':'');
}

function _nuRenderBetLog(){
  const root=document.getElementById('bl-nu-root');
  if(!root)return;
  const scope=window._nuBlScope||'both';
  const all=_nuBlAllBets();

  let html='<div class="nu-bl-controls"><div class="nu-seg nu-st-scope-seg">'
    +_nuSeg('Both',scope==='both',"_nuSetBlScope('both')")
    +_nuSeg('Real',scope==='real',"_nuSetBlScope('real')")
    +_nuSeg('Virtual',scope==='virt',"_nuSetBlScope('virt')")
  +'</div></div>';

  const waiting=all.filter(function(b){return !b.result||b.result==='pending';}).sort(function(a,b){return (b.createdAt||0)-(a.createdAt||0);});
  if(waiting.length){
    html+='<div class="nu-bl-waiting-card"><div class="nu-st-coach-h" style="font-size:24px;">Waiting for a result</div>'
      +waiting.map(function(b){
        return '<button class="nu-bl-waiting-row" onclick="_nuBlOpenFromRoot(\''+b.id+'\','+!!b._virt+')">'
          +'<span><span class="nu-bl-waiting-name">'+b.horse+'</span><span class="nu-bl-waiting-sub">'+_nuBlSubLine(b)+'</span></span>'
          +'<span class="nu-bl-waiting-act">Update</span></button>';
      }).join('')
    +'</div>';
  }

  const rf=window._nuBlRes||'all';
  const sf=(window._nuBlQuery||'').toLowerCase();
  let settled=all.filter(function(b){return b.result&&b.result!=='pending';}).sort(function(a,b){return (b.createdAt||0)-(a.createdAt||0);});
  if(rf==='needs-review')settled=settled.filter(function(b){return b.result!=='void'&&b.result!=='nr'&&!b.postNotes;});
  else if(rf!=='all')settled=settled.filter(function(b){return b.result===rf;});
  if(sf)settled=settled.filter(function(b){return (b.horse||'').toLowerCase().indexOf(sf)>-1||(b.track||'').toLowerCase().indexOf(sf)>-1;});

  html+='<div class="nu-bl-hdr" style="margin-top:22px;"><h2 class="nu-st-h" style="margin:0;">All bets</h2><span class="nu-bl-count">'+settled.length+' settled</span></div>';
  html+='<input class="nu-bl-search" type="search" placeholder="Horse or track…" value="'+(window._nuBlQuery||'').replace(/"/g,'&quot;')+'" oninput="_nuBlSearch(this)">';
  html+='<div class="nu-fpill-row">'
    +[['all','All'],['win','Won'],['place','Placed'],['loss','Lost'],['void','Void'],['needs-review','Needs review']].map(function(o){
      return _nuPill(o[1],rf===o[0],"_nuSetBlRes('"+o[0]+"')");
    }).join('')
  +'</div>';

  html+='<div class="nu-bl-list">';
  if(!settled.length){
    html+='<div class="nu-bl-empty">'+(rf!=='all'||sf?'No bets match. Try another filter.':'No settled bets yet.')+'</div>';
  } else {
    const visible=settled.slice(0,window._nuBlVisible);
    visible.forEach(function(b){
      const abbr=_nuBlResAbbr(b);
      const p2=pnl(b);
      html+='<button class="nu-bl-row" onclick="_nuBlOpenFromRoot(\''+b.id+'\','+!!b._virt+')">'
        +'<span class="nu-bl-row-res" style="color:'+abbr.col+';">'+abbr.txt+'</span>'
        +'<span class="nu-bl-row-info"><span class="nu-bl-row-horse">'+b.horse+'</span><span class="nu-bl-row-sub">'+_nuBlSubLine(b)+'</span></span>'
        +'<span class="nu-bl-row-pl" style="color:'+(p2===null?'#fff':p2>=0?'var(--nu-accent)':'var(--nu-neg)')+';">'+(p2===null?'—':fmt(p2))+'</span>'
      +'</button>';
    });
    if(settled.length>window._nuBlVisible){
      html+='<button class="nu-btn nu-btn-outline" style="margin-top:12px;" onclick="window._nuBlVisible+=20;_nuRenderBetLog()">Show more ('+(settled.length-window._nuBlVisible)+' older)</button>';
    }
  }
  html+='</div>';

  root.innerHTML=html;
}
function _nuBlOpenFromRoot(id,isVirt){
  if(isVirt)openVEM(id);else openEM(id);
}
