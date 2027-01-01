// ─── DASHBOARD ─── cmd dashboard, history, stats, edit modal, tab router

// ─── STAT HELPERS ───
// A bet counts as a "win" for stats only if it actually settled as a win
// (finishPosition is a separate post-race analysis field and must never
// override the real settlement result, or losing bets get counted as strikes).
function _statWon(b){
  return b.result==='win';
}
// A bet counts as "placed" for stats only if it actually settled as a place
// (e.g. an EW bet that cashed on the place part) — not just because the
// horse physically finished 2nd/3rd on a bet type that didn't pay out on that.
function _statPlaced(b){
  return b.result==='place';
}
// Win or placed — used for strike rate calculations.
function _statInFrame(b){return _statWon(b)||_statPlaced(b);}

// A bet's confidence level is supposed to imply its stake tier (CONF_PTS x
// point value) — but bets inserted directly rather than logged through the
// form (the shortlister model's own virtual bets, staked by quarter-Kelly)
// never set confidence at all. Defaulting every one of those to the same
// bucket made the By-Confidence breakdown misleading: every model bet
// landed in "3 — Solid" regardless of how differently they were actually
// staked. Derive an effective level from the stake itself instead, using
// the same points scale real bets are built on, so a bet with no recorded
// confidence still lands where its stake size actually implies.
function _statConf(b){
  if(b.conf!=null&&b.conf>0)return b.conf;
  const pv=getPointValue();
  const stake=parseFloat(b.stake)||0;
  if(!pv||!stake)return 3;
  let best=3,bestDiff=Infinity;
  CONF_PTS.forEach(function(pts,i){
    const diff=Math.abs(stake-pts*pv);
    if(diff<bestDiff){bestDiff=diff;best=i+1;}
  });
  return best;
}

// ─── CMD DASHBOARD ───
function renderDash(){} // Dashboard removed - stats is now the default tab

function setStatsTab(tab, btn){
  document.getElementById('cp-stats').style.display  = tab==='stats'  ? 'block' : 'none';
  document.getElementById('cp-betlog').style.display = tab==='betlog' ? 'block' : 'none';
  document.querySelectorAll('#stats-tab-bar .stats-tile').forEach(function(b){
    b.classList.toggle('on', b===btn);
  });
  if(tab==='betlog') renderHist();
}

// Since the shortlister model launched, "virtual" bets are effectively the
// model's own picks (source='Model'), not Dan paper-trading his own real
// strategy — so a real-vs-virtual gap means "model vs you", not "are you
// second-guessing yourself", and needs different wording. Checked by count
// rather than assumed, since a handful of pre-model manual virtual bets
// still exist from mid-2026.
// Virtual bets split into the model's picks and any you logged yourself
function _vIsModelBet(b){return /^model$/i.test((b.source||'').trim())||!!b.shortlisterRaceId;}
function _vSplit(vset){return{model:vset.filter(_vIsModelBet),own:vset.filter(function(b){return !_vIsModelBet(b);})};}
function _vIsModelDominated(vset){
  if(!vset.length)return false;
  return _vSplit(vset).model.length/vset.length>=0.7;
}

function renderCompare(set){
  const dc=document.getElementById('d-compare');
  const dcblk=document.getElementById('d-compare-blk');
  if(dc){
    // Real stats — calculated fresh from the real settled bets passed in
    const rStaked=set.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
    const rRets=set.reduce((a,b)=>a+(parseFloat(b.returns)||0),0);
    const p=rRets-rStaked;
    const roi=rStaked>0?(p/rStaked*100):0;
    const rW=set.filter(b=>_statInFrame(b)).length;
    const sr=set.length>0?(rW/set.length*100):0;
    // Real bank change — recalculate live same way updHdr() does
    const bankStart=D.bank&&D.bank.start!=null?D.bank.start:0;
    const realBankChange=set.reduce((a,b)=>a+(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0),0);

    // Virtual stats
    const vb=getVBank();
    const vset=vb.bets.filter(b=>b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr');
    const vStaked=vset.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
    const vRets=vset.reduce((a,b)=>a+(parseFloat(b.returns)||0),0);
    const vP=vRets-vStaked;
    const vROI=vStaked>0?(vP/vStaked*100):0;
    const vW=vset.filter(b=>_statInFrame(b)).length;
    const vSR=vset.length>0?(vW/vset.length*100):0;
    const vBankChange=vset.reduce((a,b)=>a+(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0),0);

    if(!set.length&&!vset.length){
      dc.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Log real and virtual bets to see the comparison.</div>';
      if(dcblk)dcblk.style.display='none';
    } else {
      if(dcblk)dcblk.style.display='block';
      // Grid: metric | real | virtual
      const rows=[
        ['P&L',fmt(p),fmt(vP),p,vP],
        ['ROI',Math.round(roi)+'%',Math.round(vROI)+'%',roi,vROI],
        ['Strike Rate',Math.round(sr)+'%',Math.round(vSR)+'%',sr,vSR],
        ['Bank Change',fmt(realBankChange),fmt(vBankChange),realBankChange,vBankChange],
        ['Bets Settled',set.length+'',''+vset.length,0,0],
      ];
      let insight='';
      if(set.length>=3&&vset.length>=3){
        const diff=vROI-roi;
        if(_vIsModelDominated(vset)){
          if(diff>8)insight='The Puzzler is beating your real bets by '+diff.toFixed(0)+'% ROI — worth checking what it\'s backing that you\'re not.';
          else if(diff<-8)insight='Your real bets are beating the Puzzler by '+Math.abs(diff).toFixed(0)+'% ROI — your own judgement is finding things it can\'t.';
          else insight='You and the Puzzler are closely matched on ROI.';
        } else {
          if(diff>8)insight='Virtual ROI is beating real by '+diff.toFixed(0)+'% — you may be second-guessing yourself in real betting.';
          else if(diff<-8)insight='Real ROI is beating virtual by '+Math.abs(diff).toFixed(0)+'% — real stakes are sharpening your decisions.';
          else insight='Real and virtual performance are closely aligned — your process is consistent.';
        }
      }
      dc.innerHTML='<div style="display:grid;grid-template-columns:auto 1fr 1fr;gap:0;border:1px solid var(--bdr);border-radius:9px;overflow:hidden;">'
        +'<div style="background:var(--sur2);padding:8px 12px;font-family:var(--font);font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);border-bottom:1px solid var(--bdr);"></div>'
        +'<div style="background:rgba(96,165,250,.08);padding:8px 12px;font-family:var(--font);font-size:12px;font-weight:700;color:var(--blu);text-align:center;border-bottom:1px solid var(--bdr);border-left:1px solid var(--bdr);">Real</div>'
        +'<div style="background:rgba(251,146,60,.12);padding:8px 12px;font-family:var(--font);font-size:12px;font-weight:700;color:#fb923c;text-align:center;border-bottom:1px solid var(--bdr);border-left:1px solid var(--bdr);">Virtual</div>'
        +rows.map(function(r){
          const rWin=r.length>3&&r[3]>r[4],vWin=r.length>3&&r[4]>r[3];
          return'<div style="background:var(--sur2);padding:8px 12px;font-family:var(--font);font-size:13px;color:var(--mut);border-bottom:1px solid var(--bdr);">'+r[0]+'</div>'
            +'<div style="padding:8px 12px;font-family:var(--font);font-size:15px;font-weight:600;text-align:center;border-bottom:1px solid var(--bdr);border-left:1px solid var(--bdr);color:'+(r.length>3?(r[3]>=0?'var(--blu)':'var(--red)'):'var(--txt)')+';">'
              +r[1]
            +'</div>'
            +'<div style="padding:8px 12px;font-family:var(--font);font-size:15px;font-weight:600;text-align:center;border-bottom:1px solid var(--bdr);border-left:1px solid var(--bdr);color:'+(r.length>3?(r[4]>=0?'#fb923c':'var(--red)'):'var(--txt)')+';">'
              +r[2]
            +'</div>';
        }).join('')
        +'</div>'
        +(insight?'<div style="margin-top:10px;padding:9px 12px;background:rgba(232,228,220,.07);border:1px solid rgba(232,228,220,.15);border-radius:8px;font-size:15px;color:var(--txt);line-height:1.6;">'+insight+'</div>':'');
    }
  }
  }

// ─── STATS / HISTORY VIEW TOGGLE ───
// History lives in the Stats card's own Bet Log tab (the profile overlay's
// old "Bet History" tab — which only ever redirected here — has been removed)
let _statsHistView='stats';
function setStatsHistView(view){ _statsHistView='stats'; renderStats(); }

// ─── HISTORY ───
let histMode='real';
let _histVisible=20;
let _vHistVisible=20;
function setHistMode(m){
  histMode=m;
  document.getElementById('hist-real-section').style.display=m==='real'?'block':'none';
  document.getElementById('hist-virt-section').style.display=m==='virt'?'block':'none';
  const tr=document.getElementById('hist-tog-real'),tv=document.getElementById('hist-tog-virt');
  if(tr){tr.style.background=m==='real'?'var(--blu)':'transparent';tr.style.color=m==='real'?'white':'var(--mut)';}
  if(tv){tv.style.background=m==='virt'?'#fb923c':'transparent';tv.style.color=m==='virt'?'#141414':'var(--mut)';}
  if(m==='virt')renderVirtHist();else renderHist();
}
function renderVirtHist(){
  const vb=getVBank(),bets=vb.bets||[];
  const rf=(document.getElementById('hvfr')||{value:''}).value;
  const sf=(document.getElementById('hvfs')||{value:''}).value.toLowerCase();

  // Pending
  const pending=bets.filter(function(b){return !b.result||b.result==='pending';}).sort(function(a,b2){return (b2.createdAt||0)-(a.createdAt||0);});
  const pBlk=document.getElementById('hist-vpending-blk');
  const pEl=document.getElementById('hist-vpending');
  if(pBlk)pBlk.style.display=pending.length?'block':'none';
  if(pEl&&pending.length){
    var pHtml='';
    for(var pi=0;pi<pending.length;pi++){
      var pb=pending[pi];
      var pos=pb.oddsDisplay||(pb.odds||'—');
      pHtml+='<div class="mb pending" data-id="'+pb.id+'" data-virt="1" style="cursor:pointer;border-left-color:#fb923c;">'
        +'<div class="mbl"><div class="mh">'+pb.horse+'</div>'
        +'<div class="mm">'+fdate(pb.date)+' · '+(pb.track||'—')+' · <span style="font-family:var(--font);">'+pos+'</span> · '+fp(pb.stake)+' · '+_betPts(pb)+'</div></div>'
        +'<div class="mbr"><span class="bdg bpend">pending</span>'
        +'<div style="font-size:12px;color:var(--mut);margin-top:3px;font-family:var(--font);">tap to update</div></div></div>';
    }
    pEl.innerHTML=pHtml;
    pEl.querySelectorAll('[data-id]').forEach(function(el){el.addEventListener('click',function(){openVEM(el.getAttribute('data-id'));});});
  }

  // All bets filtered
  var filtered=bets.slice().sort(function(a,b2){return (b2.createdAt||0)-(a.createdAt||0);});
  if(rf)filtered=filtered.filter(function(b){return b.result===rf;});
  if(sf)filtered=filtered.filter(function(b){return (b.horse||'').toLowerCase().indexOf(sf)>-1||(b.track||'').toLowerCase().indexOf(sf)>-1;});
  var cnt=document.getElementById('hvcnt');if(cnt)cnt.textContent=filtered.length+' bet'+(filtered.length!==1?'s':'');
  var listEl=document.getElementById('hist-virt-list');if(!listEl)return;
  if(!filtered.length){
    var isFiltered2=rf||sf;
    listEl.innerHTML=isFiltered2
      ?'<div class="es">No virtual bets match your filters.</div>'
      :'<div style="text-align:center;padding:32px 16px;">'
        +'<div style="font-size:36px;margin-bottom:12px;">🧪</div>'
        +'<div style="font-family:var(--font);font-size:18px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:var(--txt);margin-bottom:8px;">No virtual bets yet</div>'
        +'<div style="font-size:15px;color:var(--mut);line-height:1.65;margin-bottom:18px;">Use the Virtual card to paper-trade selections without risking real money. Great for testing new approaches.</div>'
        +'<button onclick="navTo(\'today\')" style="padding:10px 22px;border-radius:10px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:14px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;">Log a Virtual Bet →</button>'
        +'</div>';
    return;
  }
  var bg={win:'bw1',place:'bp1',loss:'bl1',pending:'bpend',void:'bnr',nr:'bnr'};
  var visible=filtered.slice(0,_vHistVisible);
  var html='';
  for(var li=0;li<visible.length;li++){
    var b=visible[li];
    var p2=(b.result&&b.result!=='pending'&&b.result!=='nr')?(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0):null;
    var os=b.oddsDisplay||(b.odds||'—');
    html+='<div class="mb '+(b.result||'pending')+'" data-id="'+b.id+'" data-virt="1" style="cursor:pointer;border-left-color:#fb923c;">'
      +'<div class="mbl"><div class="mh">'+b.horse+'</div>'
      +'<div class="mm">'+fdate(b.date)+' · '+(b.track||'—')+' · <span style="font-family:var(--font);">'+os+'</span></div>'
      +'<div class="mm" style="margin-top:2px;">'+fp(b.stake)+' · '+(b.betType||'win').toUpperCase()+(b.source?' · '+(b.source==='Model'?'Puzzler':b.source.split(' ')[0]):'')+' · '+_betPts(b)+'</div></div>'
      +'<div class="mbr"><span class="bdg '+(bg[b.result]||'bpend')+'">'+(b.result||'pend')+'</span>'
      +'<div class="mp '+(p2===null?'':p2>=0?'pos':'neg')+'" style="margin-top:3px;">'+(p2===null?'—':fmt(p2))+'</div></div></div>';
  }
  if(filtered.length>_vHistVisible)html+='<button class="btn bout bsm" onclick="_vHistVisible+=20;renderVirtHist()" style="width:100%;margin-top:10px;">Show more ('+(filtered.length-_vHistVisible)+' older)</button>';
  listEl.innerHTML=html;
  listEl.querySelectorAll('[data-id]').forEach(function(el){el.addEventListener('click',function(){openVEM(el.getAttribute('data-id'));});});
}
function clrVHF(){const f=document.getElementById('hvfs');const r=document.getElementById('hvfr');if(f)f.value='';if(r)r.value='';_vHistVisible=20;renderVirtHist();}
function renderHist(){
  // Pending section — action required
  const pendingEl=document.getElementById('hist-pending');
  const pendingBlk=document.getElementById('hist-pending-blk');
  const pending=D.bets.filter(b=>!b.result||b.result==='pending').sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  if(pendingBlk)pendingBlk.style.display=pending.length?'block':'none';
  if(pendingEl){
    pendingEl.innerHTML=pending.length?pending.map(b=>{
      const os=b.oddsDisplay||(b.odds||'—');
      return'<div class="mb pending" onclick="openEM(\''+b.id+'\')" style="cursor:pointer;">'
        +'<div class="mbl"><div class="mh">'+b.horse+'</div><div class="mm">'+fdate(b.date)+' · '+b.track+' · <span style="font-family:var(--font);">'+os+'</span> · '+fp(b.stake)+' · '+_betPts(b)+'</div></div>'
        +'<div class="mbr"><span class="bdg bpend">pending</span><div style="font-size:12px;color:var(--mut);margin-top:3px;font-family:var(--font);">tap to update</div></div></div>';
    }).join(''):'';
  }
  // Filtered list
  const rf=(document.getElementById('hfr')||{value:''}).value;
  const sf=(document.getElementById('hfs')||{value:''}).value.toLowerCase();
  let bets=[...D.bets].sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  if(rf==='needs-review')bets=bets.filter(b=>b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr'&&!b.postNotes);
  else if(rf)bets=bets.filter(b=>b.result===rf);
  if(sf)bets=bets.filter(b=>(b.horse||'').toLowerCase().includes(sf)||(b.track||'').toLowerCase().includes(sf));
  const total=bets.length;
  const cnt=document.getElementById('hcnt');if(cnt)cnt.textContent=total+' bet'+(total!==1?'s':'');
  const listEl=document.getElementById('hist-list');if(!listEl)return;
  if(!total){
    const isFiltered=rf||sf;

    listEl.innerHTML=isFiltered
      ?'<div class="es">No bets match your filters.</div>'
      :'<div style="text-align:center;padding:32px 16px;">'
        +'<div style="font-size:36px;margin-bottom:12px;">📋</div>'
        +'<div style="font-family:var(--font);font-size:18px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:var(--txt);margin-bottom:8px;">No bets logged yet</div>'
        +'<div style="font-size:15px;color:var(--mut);line-height:1.65;margin-bottom:18px;">Head to Today to log your first real bet. Every bet you log appears here so you can review and settle results.</div>'
        +'<button onclick="navTo(\'today\')" style="padding:10px 22px;border-radius:10px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:14px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;">Log a Bet →</button>'
        +'</div>';
    return;
  }
  const visible=bets.slice(0,_histVisible);
  const bg={win:'bw1',place:'bp1',loss:'bl1',pending:'bpend',void:'bnr',nr:'bnr'};
  listEl.innerHTML=visible.map(b=>{
    const p2=pnl(b),os=b.oddsDisplay||(b.odds||'—');
    return'<div class="mb '+(b.result||'pending')+'" onclick="openEM(\''+b.id+'\')" style="cursor:pointer;">'
      +'<div class="mbl">'
        +'<div class="mh">'+b.horse+'</div>'
        +'<div class="mm">'+fdate(b.date)+' · '+b.track+' · <span style="font-family:var(--font);">'+os+'</span></div>'
        +'<div class="mm" style="margin-top:2px;">'+fp(b.stake)+' · '+(b.betType||'win').toUpperCase()+(b.source?' · '+(b.source==='Model'?'Puzzler':b.source.split(' ')[0]):'')+' · '+_betPts(b)+'</div>'
      +'</div>'
      +'<div class="mbr">'
        +'<span class="bdg '+(bg[b.result]||'bpend')+'">'+(b.result||'pend')+'</span>'
        +'<div class="mp '+(p2===null?'':p2>=0?'pos':'neg')+'" style="margin-top:3px;">'+(p2===null?'—':fmt(p2))+'</div>'
      +'</div></div>';
  }).join('')+(total>_histVisible?'<button class="btn bout bsm" onclick="_histVisible+=20;renderHist()" style="width:100%;margin-top:10px;">Show more ('+(total-_histVisible)+' older)</button>':'');
  if(document.body.classList.contains('ui-new')&&typeof _nuRenderStats==='function')_nuRenderStats();
}
function clrHF(){const hfr=document.getElementById('hfr');const hfs=document.getElementById('hfs');if(hfr)hfr.value='';if(hfs)hfs.value='';_histVisible=20;renderHist();}

// ─── STATS ───
let _statsCache = null; // { key, html }

function _statsCacheKey(){
  const scope = window._statsScope||'both';
  const own   = window._ownStudyOnly?'1':'0';
  const mon   = window._statsMonth||'all';
  const rBets = D.bets||[];
  const vBets = (D.vBank&&D.vBank.bets)||[];
  const rSum  = rBets.reduce((a,b)=>a+(parseFloat(b.returns)||0)+(parseFloat(b.stake)||0),0).toFixed(2);
  const vSum  = vBets.reduce((a,b)=>a+(parseFloat(b.returns)||0)+(parseFloat(b.stake)||0),0).toFixed(2);
  // Count + money sum alone miss an edit that changes a bet's
  // classification without changing its money — e.g. fixing a blank
  // source to "JD" after the bet was already logged. Fingerprint the
  // fields the breakdowns below actually group by, so that kind of edit
  // invalidates the cache too instead of showing stale groupings.
  const fp=function(bets){return bets.map(function(b){return(b.source||'')+':'+(b.result||'')+':'+(b.conf||'')+':'+(b.jockey||'')+':'+(b.trainer||'');}).join('|');};
  return scope+'|'+own+'|'+mon+'|'+rBets.length+'|'+vBets.length+'|'+rSum+'|'+vSum+'|'+fp(rBets)+'|'+fp(vBets);
}

function _buildMonthBar(){
  const bar=document.getElementById('st-month-bar');
  if(!bar)return;
  const scope=window._statsScope||'both';
  const rBets=D.bets||[];
  const vBets=(D.vBank&&D.vBank.bets)||[];
  const allBets=scope==='real'?rBets:scope==='virt'?vBets:[...rBets,...vBets];
  // Collect unique YYYY-MM values from settled bets
  const months={};
  allBets.forEach(function(b){
    const d=b.date||b.bet_date||'';
    if(d&&d.length>=7){const m=d.slice(0,7);months[m]=(months[m]||0)+1;}
  });
  const sorted=Object.keys(months).sort().reverse();
  if(!sorted.length){bar.style.display='none';return;}
  bar.style.display='flex';
  const cur=window._statsMonth||'all';
  const btnBase='flex-shrink:0;padding:4px 11px;border-radius:20px;border:1px solid var(--bdr);font-size:11px;font-weight:700;letter-spacing:.04em;cursor:pointer;white-space:nowrap;font-family:var(--font);transition:background .12s;';
  const activeSt='background:var(--navy);color:#fff;border-color:var(--navy);';
  const inactiveSt='background:var(--sur2);color:var(--mut);';
  let html='<button onclick="setStatsMonth(\'all\')" style="'+btnBase+(cur==='all'?activeSt:inactiveSt)+'">All time</button>';
  sorted.forEach(function(m){
    const [y,mo]=m.split('-');
    const lbl=new Date(parseInt(y),parseInt(mo)-1,1).toLocaleDateString('en-GB',{month:'short',year:'2-digit'});
    html+='<button onclick="setStatsMonth(\''+m+'\')" style="'+btnBase+(cur===m?activeSt:inactiveSt)+'">'+lbl+'</button>';
  });
  bar.innerHTML=html;
}

function setStatsMonth(month){
  window._statsMonth=month;
  invalidateStatsCache();
  _buildMonthBar();
  renderStats();
}

function invalidateStatsCache(){ _statsCache=null; }

function toggleOwnStudy(){
  window._ownStudyOnly=!window._ownStudyOnly;
  const btn=document.getElementById('st-tog-own');
  if(btn){btn.textContent='Own Study: '+(window._ownStudyOnly?'On':'Off');btn.style.background=window._ownStudyOnly?'var(--navy)':'';btn.style.color=window._ownStudyOnly?'#fff':'';btn.style.borderColor=window._ownStudyOnly?'var(--navy)':'';}
  renderStats();
}

function setStatsScope(scope){
  window._statsScope=scope;
  // Colour overrides for Real (blue) and Virtual (orange) active states;
  // Both uses the default navy from .rc-view-btn.on
  const colMap={real:'var(--blu)',virt:'#fb923c'};
  const txtMap={real:'white',virt:'#141414'};
  ['real','virt','both'].forEach(function(s){
    const el=document.getElementById('st-tog-'+s);if(!el)return;
    const active=s===scope;
    el.classList.toggle('on', active);
    el.classList.toggle('off', !active);
    // Override background/color for real and virt active states
    if(active&&colMap[s]){
      el.style.background=colMap[s];
      el.style.color=txtMap[s]||'white';
    } else {
      el.style.background='';
      el.style.color='';
    }
  });
  renderStats();
}

const _STATS_ELS=['st-summary','st-coach','st-src-table','st-conf-table','st-type-table','st-monthly','st-trk','st-ck-impact','st-ck-signals','st-ck-table','st-ck-tip','st-jockey','st-trainer','dc-compare','st-profiler-perf'];

// Coach's Take — reads the same numbers as the tables elsewhere on Stats,
// but tells the story: what's working, what's not, and what's worth
// watching. Shared by the classic #st-coach render inside renderStats()
// and the ui-new Overview section (_nuStCoachHTML in stats-nu.js), so both
// surfaces always say the same thing. srcArr is passed in rather than
// recomputed here because callers also need it for the By Source table.
function _computeCoachInsights(scope,ownStudyOnly,disciplineSet,realBets,statBets,avg,srcArr){
  const alerts=[],working=[],notworking=[],explore=[];
  // Looking at the model's bets: talk about the model, not you
  const mdl=scope==='virt'&&_vIsModelDominated(statBets),your=mdl?'the Puzzler\'s':'your';
  // Virtual vs Real comparison — only in 'both' mode and NOT own study
  if(scope==='both'&&!ownStudyOnly){
    const v2=_vSplit(getVBank().bets.filter(b=>b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr'));
    const roiOf=function(l){
      const st=l.reduce((a,b)=>a+(parseFloat(b.stake)||0),0),ret=l.reduce((a,b)=>a+(parseFloat(b.returns)||0),0);
      return st>0?((ret-st)/st*100):0;
    };
    const rROI=roiOf(realBets);
    if(v2.model.length>=3&&realBets.length>=3){
      const vROI=roiOf(v2.model),diff=vROI-rROI;
      if(diff>8)notworking.push('The Puzzler\'s picks are beating your own bets ('+Math.round(vROI)+'% vs '+Math.round(rROI)+'% ROI). Worth a look at what it\'s backing that you\'re not.');
      else if(diff<-8)working.push('Your own bets are beating the Puzzler ('+Math.round(rROI)+'% vs '+Math.round(vROI)+'% ROI). Your judgement is adding something it can\'t see.');
    }
    if(v2.own.length>=3&&realBets.length>=3){
      const vROI=roiOf(v2.own),diff=vROI-rROI;
      if(diff>8)notworking.push('Your virtual ROI ('+Math.round(vROI)+'%) is beating your real-money ROI ('+Math.round(rROI)+'%) by '+diff.toFixed(0)+'%. Something changes between picking a bet and actually staking it — worth noticing what you do differently once real money is on it.');
      else if(diff<-8)working.push('Real-money bets are outperforming the virtual ones you log yourself ('+Math.round(rROI)+'% vs '+Math.round(vROI)+'% ROI). Having something at stake is sharpening your decisions, not clouding them.');
    }
  }
  // Best/worst source — only when NOT in own study mode (all bets are own study then)
  if(!ownStudyOnly&&!mdl&&srcArr.length>1){
    const sorted=srcArr.slice().sort((a,b)=>b.roi-a.roi);
    const best=sorted[0],worst=sorted[sorted.length-1];
    if(best.roi>0&&best.n>=2)working.push('<strong>'+best.k+'</strong> is carrying you — '+Math.round(best.roi)+'% ROI from '+best.n+' bets. Whatever process sits behind that source, it\'s working.');
    if(worst.roi<-10&&worst.n>=2)notworking.push('<strong>'+worst.k+'</strong> is dragging you down — '+Math.round(worst.roi)+'% ROI from '+worst.n+' bets. Worth asking whether it\'s adding anything you couldn\'t work out yourself.');
  }
  // Confidence calibration
  const highConf=disciplineSet.filter(b=>_statConf(b)>=4),lowConf=disciplineSet.filter(b=>_statConf(b)<=2);
  if(!mdl&&highConf.length>=3&&lowConf.length>=3){
    const hcStaked=highConf.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
    const lcStaked=lowConf.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
    const hcROI=hcStaked>0?highConf.reduce((a,b)=>a+(pnl(b)||0),0)/hcStaked*100:0;
    const lcROI=lcStaked>0?lowConf.reduce((a,b)=>a+(pnl(b)||0),0)/lcStaked*100:0;
    if(hcROI>lcROI+10)working.push('Your high-confidence bets (4-5) are beating your low-confidence ones by '+(hcROI-lcROI).toFixed(0)+'% ROI. When you\'re sure, you\'re usually right — stake like it.');
    else if(lcROI>hcROI+10)explore.push('Your lower-confidence bets are actually outperforming your high-confidence ones by '+(lcROI-hcROI).toFixed(0)+'% ROI so far. Small pattern, but worth watching — are you overthinking the ones you\'re most sure about?');
  }
  // ── Checklist habits — which ones actually move your ROI ──
  const ckBetsAll=disciplineSet.filter(b=>b.checklistAnswers&&Object.keys(b.checklistAnswers).length>0);
  function _ckStat(bb){
    if(bb.length<3)return null;
    const st=bb.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
    const pl=bb.reduce((a,b)=>a+(pnl(b)||0),0);
    return{n:bb.length,p:pl,roi:st>0?pl/st*100:0};
  }
  function ckHabit(habit,goodLabel,badLabel,g,b2){
    if(!g||!b2)return;
    const diff=g.roi-b2.roi;
    if(diff>=12){
      if(g.n>=b2.n)working.push(habit+' is paying off — '+goodLabel+' bets return '+Math.round(g.roi)+'% ROI vs '+Math.round(b2.roi)+'% when you don\'t ('+g.n+' vs '+b2.n+' bets). Keep making time for it.');
      else notworking.push('Skipping '+habit.toLowerCase()+' is costing you — '+badLabel+' bets return '+Math.round(b2.roi)+'% ROI against '+Math.round(g.roi)+'% when you do it ('+b2.n+' vs '+g.n+' bets). Make it the default, not the exception.');
    } else if(diff<=-12){
      explore.push('Counter to what you\'d expect, '+badLabel+' bets are outperforming '+goodLabel+' ones on '+habit.toLowerCase()+' ('+Math.round(b2.roi)+'% vs '+Math.round(g.roi)+'% ROI, '+b2.n+' vs '+g.n+' bets). Small sample — worth watching rather than acting on yet.');
    }
  }
  ckHabit('Checking form & distance','checking','skipping',
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['form-distance']==='yes')),
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['form-distance']==='no')));
  ckHabit('Watching the replay','watched','unwatched',
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['video']==='yes')),
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['video']==='no')));
  ckHabit('Working the ratings on handicaps','worked-ratings','skipped-ratings',
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['ratings']==='Yes — ratings worked')),
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['ratings']==='No')));
  ckHabit('Deep research over a quick glance','deep-study','quick-glance',
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['research-time']==='Deep study')),
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['research-time']==='Quick glance')));
  ckHabit('Only backing value prices','value-priced','forced',
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['price']==='Value')),
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['price']==='Forced')));
  ckHabit('Betting to a plan rather than on impulse','planned','impulse',
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['why']==='Planned')),
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['why']==='Impulse')));
  ckHabit('Getting in early rather than at the last minute','2h+ before','under-20-mins',
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['time-of-day']==='2h+ before')),
    _ckStat(ckBetsAll.filter(b=>b.checklistAnswers['time-of-day']==='Under 20 mins / race starting')));
  // ── Jockey / trainer / racecourse — same best/worst-by-ROI lens as the
  // source and checklist habits above, just on a different field. ──
  function _topBottomByField(key){
    const map={};
    disciplineSet.forEach(function(b){
      const k=(b[key]||'').trim();if(!k)return;
      if(!map[k])map[k]={p:0,n:0,staked:0};
      map[k].p+=(pnl(b)||0);map[k].n++;map[k].staked+=(parseFloat(b.stake)||0);
    });
    return Object.entries(map).filter(function(e){return e[1].n>=3;})
      .map(function(e){var k=e[0],v=e[1];return{k,roi:v.staked>0?v.p/v.staked*100:0,p:v.p,n:v.n};})
      .sort(function(a,b){return b.roi-a.roi;});
  }
  function _fieldInsight(label,rows){
    if(rows.length<2)return;
    const best=rows[0],worst=rows[rows.length-1];
    if(best.roi>15)working.push('<strong>'+best.k+'</strong> is '+your+' best '+label+' — '+Math.round(best.roi)+'% ROI from '+best.n+' bets.');
    if(worst.roi<-15&&worst.k!==best.k)notworking.push('Bets involving <strong>'+worst.k+'</strong> ('+label+') are costing '+(mdl?'the Puzzler':'you')+' — '+Math.round(worst.roi)+'% ROI from '+worst.n+' bets.');
  }
  _fieldInsight('jockey',_topBottomByField('jockey'));
  _fieldInsight('trainer',_topBottomByField('trainer'));
  _fieldInsight('racecourse',_topBottomByField('track'));
  // Flat/Chase/Hurdle/NH Flat — only populated on model bets so far (see
  // migration bets_add_race_type_from_shortlister), classified from the
  // linked shortlister race's name. Silently produces nothing once your
  // own real bets dominate the set, same graceful empty as every other
  // field here when there's not enough data yet.
  _fieldInsight('discipline',_topBottomByField('raceType'));
  // ── Time of year — calendar month across all years, not month-by-month
  // P&L (that's the chart below). Early days with less history, so this
  // stays a pattern to watch rather than a working/not-working verdict. ──
  (function(){
    const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
    const map={};
    disciplineSet.forEach(function(b){
      const m=(b.date||'').slice(5,7);if(!m)return;
      if(!map[m])map[m]={p:0,n:0,staked:0};
      map[m].p+=(pnl(b)||0);map[m].n++;map[m].staked+=(parseFloat(b.stake)||0);
    });
    const rows=Object.entries(map).filter(function(e){return e[1].n>=3;})
      .map(function(e){var m=e[0],v=e[1];return{name:MONTHS[parseInt(m,10)-1],roi:v.staked>0?v.p/v.staked*100:0,n:v.n};})
      .sort(function(a,b){return b.roi-a.roi;});
    if(rows.length<2)return;
    const best=rows[0],worst=rows[rows.length-1];
    if(best.roi>20)explore.push(best.name+' has been '+your+' strongest month so far — '+Math.round(best.roi)+'% ROI from '+best.n+' bets. Could be seasonal (going, field sizes, the jumps/flat calendar) or just a hot streak — worth watching if it repeats next year.');
    if(worst.roi<-20&&worst.name!==best.name)explore.push(worst.name+' has been '+your+' weakest month so far — '+Math.round(worst.roi)+'% ROI from '+worst.n+' bets.');
  })();
  // Avg odds — a style note, not yet a verdict
  if(mdl){if(avg>0)explore.push('The Puzzler\'s average odds are '+_rcFrac(avg)+'.');}
  else if(avg>8)explore.push('Your average odds are '+_rcFrac(avg)+'. At that price you need a strike rate north of 12% to turn a profit — worth checking your form study backs that up.');
  else if(avg>0&&avg<2.5)explore.push('Average odds of '+_rcFrac(avg)+' — you\'re mostly backing short-priced horses. That needs a strike rate above 40% to show a profit.');
  // ── Right now — time-sensitive flags, shown above the three sections ──
  // Your own bets only: the model's losing runs aren't yours to chase
  const mineOf=function(l){return scope==='real'?l.slice():l.filter(function(b){return !((scope==='virt'||b._virt)&&_vIsModelBet(b));});};
  const recentScoped=mineOf(statBets).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).slice(0,10);
  let consLosses=0;for(const b of recentScoped){if(b.result==='loss')consLosses++;else if(b.result&&b.result!=='pending')break;}
  if(consLosses>=3)alerts.push('Heads up — you\'re <strong style="color:var(--red);">'+consLosses+' losses in a row</strong> right now. This is exactly when chasing feels most tempting. Worth sitting the next one out, or dropping stakes until it breaks.');
  const today=mineOf(disciplineSet).filter(b=>b.date===td()).length;
  if(today>=4)alerts.push(today+' bets settled already today. Volume tends to be the enemy, not the edge — make sure each one still earns its place before adding more.');
  return{alerts,working,notworking,explore};
}

function renderStats(){
  const ck=_statsCacheKey();
  if(_statsCache&&_statsCache.key===ck){
    _STATS_ELS.forEach(id=>{const el=document.getElementById(id);if(el&&_statsCache.els[id]!==undefined)el.innerHTML=_statsCache.els[id];});
    if(document.body.classList.contains('ui-new')&&typeof _nuRenderStats==='function')_nuRenderStats();
    return;
  }
  const scope=window._statsScope||'both';
  const _monthFilter=window._statsMonth||'all';
  const _matchMonth=function(b){if(_monthFilter==='all')return true;const d=b.date||b.bet_date||'';return d.slice(0,7)===_monthFilter;};
  const vbBets=getVBank().bets.filter(function(b){return b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr'&&_matchMonth(b);});
  const realBets=D.bets.filter(function(b){return b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr'&&_matchMonth(b);});
  // 'set' = bets used for all breakdowns (source, confidence, track etc.)
  const set=scope==='real'?realBets:scope==='virt'?vbBets:[...realBets,...vbBets.map(function(b){return Object.assign({},b,{_virt:true});})];
  const ownStudyOnly=window._ownStudyOnly||false;
  const OWN_SOURCES=['Own Form Study'];
  // Headline metrics use the scope-matched bets, filtered by own study if active
  const _allStatBets=scope==='virt'?vbBets:scope==='real'?realBets:[...realBets,...vbBets];
  const statBets=ownStudyOnly?_allStatBets.filter(b=>OWN_SOURCES.includes(b.source||'')):_allStatBets;
  _buildMonthBar();
  const disciplineSet=ownStudyOnly?set.filter(b=>OWN_SOURCES.includes(b.source||'')):set;
  const wins=statBets.filter(b=>_statWon(b));
  const places=statBets.filter(b=>_statPlaced(b));
  const staked=statBets.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
  const rets=statBets.reduce((a,b)=>a+(parseFloat(b.returns)||0),0);
  const p=rets-staked,roi=staked>0?(p/staked*100):0;
  const sr=statBets.length>0?((wins.length+places.length)/statBets.length*100):0;
  const avg=disciplineSet.length>0?disciplineSet.reduce((a,b)=>a+(parseFloat(b.odds)||0),0)/disciplineSet.length:0;

  // If the selected scope has no bets, show empty state
  if(!set.length){
    const statsEmpty='<div style="text-align:center;padding:32px 16px;">'
      +'<div style="font-size:36px;margin-bottom:12px;">📊</div>'
      +'<div style="font-family:var(--font);font-size:18px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:var(--txt);margin-bottom:8px;">No settled bets yet</div>'
      +'<div style="font-size:15px;color:var(--mut);line-height:1.65;margin-bottom:18px;">Log your first bet on the Today card and mark it as a win, place or loss to see your stats here.</div>'
      +'<button onclick="navTo(\'today\')" style="padding:10px 22px;border-radius:10px;border:none;background:var(--navy);color:#fff;font-family:var(--font);font-size:14px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;cursor:pointer;">Go to Today →</button>'
      +'</div>';
    const sumEl=document.getElementById('st-summary');if(sumEl)sumEl.innerHTML='';
    ['st-coach','st-src-table','st-conf-table','st-type-table','st-monthly','st-trk','st-ck-impact','st-ck-signals','st-ck-table','st-ck-tip','st-jockey','st-trainer'].forEach(id=>{
      const el=document.getElementById(id);
      if(el)el.innerHTML=id==='st-coach'?statsEmpty:'<div style="color:var(--mut);font-style:italic;font-size:15px;padding:8px 0;">Nothing to show yet.</div>';
    });
    const dc=document.getElementById('d-compare');
    const dcblk=document.getElementById('d-compare-blk');
    if(dc)dc.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Log real and virtual bets to see the comparison.</div>';
    if(dcblk)dcblk.style.display='none';
    if(document.body.classList.contains('ui-new')&&typeof _nuRenderStats==='function')_nuRenderStats();
    return;
  }

  // ── Summary block ──
  const summaryEl=document.getElementById('st-summary');
  if(summaryEl){
    const _vb=getVBank();
    const _isPending=function(b){return(!b.result||b.result==='pending')&&_matchMonth(b);};
    const pendingCount=scope==='virt'
      ?_vb.bets.filter(_isPending).length
      :scope==='real'
        ?D.bets.filter(_isPending).length
        :[...D.bets,..._vb.bets].filter(_isPending).length;
    const pendingStake=(scope==='virt'
      ?_vb.bets.filter(_isPending)
      :scope==='real'
        ?D.bets.filter(_isPending)
        :[...D.bets,..._vb.bets].filter(_isPending)
    ).reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
    // Bank: for 'both' show combined start/current across real+virtual
    const _rb=(D.bank.start||0)+bankMoved();
    const bankStart=scope==='virt'?(_vb.start||0):scope==='real'?_rb:(_rb+(_vb.start||0));
    const bankCurrent=scope==='virt'?(_vb.current||0):scope==='real'?(D.bank.current||0):((D.bank.current||0)+(_vb.current||0));
    const bankChange=bankCurrent-bankStart;
    const pCol=p>=0?'#34d399':'#f87171';
    const roiCol=roi>=0?'#34d399':'#f87171';
    const bankCol=bankChange>=0?'#34d399':'#f87171';

    const metric=function(label,value,sub,col){
      return'<div style="flex:1;min-width:0;padding:14px 8px;text-align:center;border-right:1px solid var(--bdr);last-child:border-right:none;">'
        +'<div style="font-family:var(--font);font-size:26px;font-weight:700;letter-spacing:-.5px;color:'+(col||'var(--txt)')+';">'+value+'</div>'
        +'<div style="font-size:11px;font-family:var(--font);font-weight:600;letter-spacing:.07em;text-transform:uppercase;color:var(--mut);margin-top:2px;">'+label+'</div>'
        +(sub?'<div style="font-size:11px;color:var(--mut);margin-top:1px;">'+sub+'</div>':'')
      +'</div>';
    };

    // ── Best performer helper — respects own study filter ──
    function bestOf(key){
      const map={};
      disciplineSet.forEach(function(b){
        const k=(b[key]||'').trim();if(!k||k==='Unknown')return;
        if(!map[k])map[k]={p:0,n:0,staked:0,w:0};
        map[k].p+=(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0);
        map[k].n++;
        map[k].staked+=(parseFloat(b.stake)||0);
        if(_statInFrame(b))map[k].w++;
      });
      const rows=Object.entries(map)
        .filter(function(_ref){return _ref[1].n>=2;})
        .map(function(_ref){var k=_ref[0],v=_ref[1];return{k,roi:v.staked>0?v.p/v.staked*100:0,p:v.p,n:v.n,sr:v.w/v.n*100};})
        .sort(function(a,b){return b.roi-a.roi;});
      return rows[0]||null;
    }

    const bestJockey=bestOf('jockey');
    const bestTrainer=bestOf('trainer');
    const bestSource=bestOf('source');
    const bestTrack=(function(){
      const map={};
      disciplineSet.forEach(function(b){const k=(b.track||'').trim();if(!k)return;if(!map[k])map[k]={p:0,n:0};map[k].p+=(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0);map[k].n++;});
      const rows=Object.entries(map).filter(function(_ref){return _ref[1].n>=2;}).map(function(_ref){var k=_ref[0],v=_ref[1];return{k,p:v.p,n:v.n};}).sort(function(a,b){return b.p-a.p;});
      return rows[0]||null;
    })();

    const perfCard=function(label,item,valueKey){
      if(!item)return'<div style="flex:1 1 45%;min-width:0;padding:11px 10px;border-right:1px solid var(--bdr);border-bottom:1px solid var(--bdr);opacity:.35;text-align:center;box-sizing:border-box;"><div style="font-size:12px;font-weight:700;color:var(--mut);font-family:var(--font);letter-spacing:.06em;text-transform:uppercase;margin-bottom:4px;">'+label+'</div><div style="font-size:13px;color:var(--mut);">No data</div></div>';
      const val=valueKey==='p'?fmt(item.p):(item.roi>=0?'+':'')+Math.round(item.roi)+'%';
      const col=((valueKey==='p'?item.p:item.roi)>=0)?'#10b981':'#f87171';
      return'<div style="flex:1 1 45%;min-width:0;padding:11px 10px;border-right:1px solid var(--bdr);border-bottom:1px solid var(--bdr);overflow:hidden;box-sizing:border-box;">'
        +'<div style="font-size:11px;font-weight:700;color:var(--mut);font-family:var(--font);letter-spacing:.06em;text-transform:uppercase;margin-bottom:3px;">'+label+'</div>'
        +'<div style="font-size:14px;font-weight:700;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:2px;" title="'+item.k+'">'+item.k+'</div>'
        +'<div style="font-size:13px;font-weight:800;color:'+col+';">'+val+'</div>'
        +'<div style="font-size:11px;color:var(--mut);">'+item.n+' bets · '+item.sr.toFixed(0)+'% SR</div>'
      +'</div>';
    };

    summaryEl.innerHTML='<div style="border:1px solid var(--bdr);border-radius:12px;overflow:hidden;margin-bottom:14px;">'
      // Row 1 — headline numbers
      +'<div style="display:flex;border-bottom:1px solid var(--bdr);">'
        +metric('P&L',fmt(p),'from £'+Math.round(staked)+' staked',pCol)
        +metric('ROI',(roi>=0?'+':'')+Math.round(roi)+'%',statBets.length+' settled bets',roiCol)
        +metric('Strike Rate',Math.round(sr)+'%',wins.length+' wins',sr>=25?'#10b981':sr>=15?'#f59e0b':'var(--txt)')
      +'</div>'
      // Row 2 — bank / odds / pending
      +'<div style="display:flex;border-bottom:1px solid var(--bdr);">'
        +metric('Bank',fmt(bankChange),'vs '+fmt(bankStart)+' start',bankCol)
        +metric('Avg Odds',avg>0?_rcFrac(avg):'—','fractional',null)
        +metric('Pending',pendingCount,pendingStake>0?fmt(pendingStake)+' staked':'awaiting results',pendingCount>0?'#f59e0b':null)
      +'</div>'
      // Row 3 — best performers header
      +'<div style="padding:8px 12px 6px;border-bottom:1px solid var(--bdr);">'
        +'<div style="font-size:11px;font-weight:700;color:var(--mut);font-family:var(--font);letter-spacing:.08em;text-transform:uppercase;">Best Performers (min. 2 bets, by ROI)</div>'
      +'</div>'
      // Row 4 — best jockey / trainer / source / track (wraps to 2×2 on mobile)
      +'<div style="display:flex;flex-wrap:wrap;">'
        +perfCard('Jockey',bestJockey,'roi')
        +perfCard('Trainer',bestTrainer,'roi')
        +(!ownStudyOnly?perfCard('Source',bestSource,'roi'):'')
        +(bestTrack?'<div style="flex:1 1 45%;min-width:0;padding:11px 10px;overflow:hidden;border-bottom:1px solid var(--bdr);box-sizing:border-box;">'
          +'<div style="font-size:11px;font-weight:700;color:var(--mut);font-family:var(--font);letter-spacing:.06em;text-transform:uppercase;margin-bottom:3px;">Racecourse</div>'
          +'<div style="font-size:14px;font-weight:700;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:2px;" title="'+bestTrack.k+'">'+bestTrack.k+'</div>'
          +'<div style="font-size:13px;font-weight:800;color:'+(bestTrack.p>=0?'#10b981':'#f87171')+';">'+fmt(bestTrack.p)+'</div>'
          +'<div style="font-size:11px;color:var(--mut);">'+bestTrack.n+' bets</div>'
        +'</div>':'<div style="flex:1 1 45%;min-width:0;padding:11px 10px;opacity:.35;text-align:center;border-bottom:1px solid var(--bdr);box-sizing:border-box;"><div style="font-size:11px;font-weight:700;color:var(--mut);font-family:var(--font);letter-spacing:.06em;text-transform:uppercase;margin-bottom:4px;">Racecourse</div><div style="font-size:13px;color:var(--mut);">No data</div></div>')
      +'</div>'
    +'</div>';
  }

  // ── Coach's Take — reads the same numbers as the tables below, but tells
  // the story: what's working, what's not, and what's worth watching.
  // Computed by _computeCoachInsights() below so the ui-new Overview
  // section (_nuStCoachHTML) can reuse the exact same analysis. srcArr is
  // computed here (not inside it) because the By Source leaderboard further
  // down needs the same data. ──
  const srcMap={};disciplineSet.forEach(b=>{const k=srcName(b.source||'Unknown');if(!srcMap[k])srcMap[k]={p:0,n:0,staked:0,wins:0};srcMap[k].p+=(pnl(b)||0);srcMap[k].n++;srcMap[k].staked+=(parseFloat(b.stake)||0);if(_statInFrame(b))srcMap[k].wins++;});
  const srcArr=Object.entries(srcMap).map(([k,v])=>({k,roi:v.staked>0?v.p/v.staked*100:0,p:v.p,n:v.n,sr:v.n>0?(v.wins/v.n*100):0}));
  const _coach=_computeCoachInsights(scope,ownStudyOnly,disciplineSet,realBets,statBets,avg,srcArr);
  const alerts=_coach.alerts,working=_coach.working,notworking=_coach.notworking,explore=_coach.explore;

  const coachEl=document.getElementById('st-coach');
  if(coachEl){
    const _ck='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#4ade80" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:1px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>';
    const _wn='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:1px;"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
    const _ex='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:1px;"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>';
    const _al='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:1px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    function section(title,icon,items,emptyMsg){
      return'<div style="margin-bottom:16px;">'
        +'<div style="font-family:var(--font);font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin-bottom:8px;">'+title+'</div>'
        +(items.length?items.map(function(msg){
          return'<div style="display:flex;align-items:flex-start;gap:9px;padding:7px 0;border-bottom:1px solid var(--bdr);line-height:1.6;font-size:15px;">'+icon+'<span>'+msg+'</span></div>';
        }).join(''):'<div style="color:var(--mut);font-style:italic;font-size:14px;padding:4px 0;">'+emptyMsg+'</div>')
        +'</div>';
    }
    if(statBets.length<5){
      coachEl.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Still early days — log a few more settled bets and I\'ll start spotting real patterns for you here.</div>';
    } else {
      coachEl.innerHTML=
        (alerts.length?'<div style="margin-bottom:14px;">'+alerts.map(function(msg){
          return'<div style="display:flex;align-items:flex-start;gap:9px;padding:9px 11px;background:rgba(245,158,11,.1);border:1px solid rgba(245,158,11,.25);border-radius:8px;margin-bottom:8px;line-height:1.6;font-size:15px;">'+_al+'<span>'+msg+'</span></div>';
        }).join('')+'</div>':'')
        +section('What\'s working',_ck,working,'Nothing stands out yet — keep logging and I\'ll flag what\'s earning its keep.')
        +section('What\'s not working',_wn,notworking,'No red flags right now.')
        +section('Angles to explore',_ex,explore,'Nothing unusual to flag yet.');
    }
  }
  // ── Source leaderboard ──
  const srcEl=document.getElementById('st-src-table');
  if(srcEl){
    const rows=srcArr.sort((a,b)=>b.roi-a.roi);
    if(!rows.length){srcEl.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Not enough data.</div>';}
    else{srcEl.style.maxHeight='220px';srcEl.style.overflowY='auto';srcEl.innerHTML='<table style="width:100%;font-size:15px;border-collapse:collapse;">'
      +'<thead><tr>'
      +'<th style="text-align:left;font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);">Source</th>'
      +'<th style="font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);text-align:right;">Bets</th>'
      +'<th style="font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);text-align:right;">SR%</th>'
      +'<th style="font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);text-align:right;">P&L</th>'
      +'<th style="font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);text-align:right;">ROI</th>'
      +'</tr></thead><tbody>'
      +rows.map(r=>'<tr>'
        +'<td style="padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);">'+r.k+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);color:var(--mut);">'+r.n+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);">'+r.sr.toFixed(0)+'%</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);color:'+(r.p>=0?'var(--grn)':'var(--red)')+';">'+fmt(r.p)+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);color:'+(r.roi>=0?'var(--grn)':'var(--red)')+';">'+Math.round(r.roi)+'%</td>'
        +'</tr>').join('')
      +'</tbody></table>';}
  }

  // ── Checklist score vs outcome ──
  const ckEl=document.getElementById('st-ck-table');
  if(ckEl){
    const ckBets=disciplineSet.filter(function(b){return b.checklistAnswers&&Object.keys(b.checklistAnswers).length>0;});
    if(ckBets.length<3){
      ckEl.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Log more bets via the checklist to unlock these insights.</div>';
    } else {
      // Helper: ROI row for a subset of bets
      function ckSubStats(bb){
        if(!bb.length)return null;
        const st=bb.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
        const p=bb.reduce(function(a,b){return a+(pnl(b)||0);},0);
        const w=bb.filter(function(b){return _statInFrame(b);}).length;
        return{n:bb.length,sr:bb.length>0?(w/bb.length*100):0,p,roi:st>0?(p/st*100):0};
      }
      function ckRow(label,bb,isGood){
        const s=ckSubStats(bb);
        if(!s)return'<tr><td style="padding:6px 0;border-bottom:1px solid var(--bdr);font-size:14px;color:var(--mut);">'+label+'</td><td colspan="3" style="text-align:center;font-size:13px;font-style:italic;color:var(--mut);padding:6px 0;border-bottom:1px solid var(--bdr);">no data</td></tr>';
        const roiCol=s.roi>=0?'var(--grn)':'var(--red)';
        const dot=isGood===true?'<span style="color:var(--grn);margin-right:4px;">●</span>':isGood===false?'<span style="color:var(--red);margin-right:4px;">●</span>':'';
        return'<tr><td style="padding:6px 0;border-bottom:1px solid var(--bdr);font-size:14px;">'+dot+label+'</td>'
          +'<td style="font-family:var(--font);text-align:right;padding:6px 0;border-bottom:1px solid var(--bdr);color:var(--mut);font-size:13px;">'+s.n+'</td>'
          +'<td style="font-family:var(--font);text-align:right;padding:6px 0;border-bottom:1px solid var(--bdr);font-size:13px;">'+s.sr.toFixed(0)+'%</td>'
          +'<td style="font-family:var(--font);text-align:right;padding:6px 0;border-bottom:1px solid var(--bdr);color:'+roiCol+';font-size:13px;">'+Math.round(s.roi)+'%</td>'
          +'</tr>';
      }
      const thead='<table style="width:100%;font-size:14px;border-collapse:collapse;margin-bottom:16px;">'
        +'<thead><tr>'
        +'<th style="text-align:left;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 6px;border-bottom:1px solid var(--bdr);"></th>'
        +'<th style="font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 6px;border-bottom:1px solid var(--bdr);text-align:right;">Bets</th>'
        +'<th style="font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 6px;border-bottom:1px solid var(--bdr);text-align:right;">SR%</th>'
        +'<th style="font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 6px;border-bottom:1px solid var(--bdr);text-align:right;">ROI</th>'
        +'</tr></thead><tbody>';
      function ckSection(title,rows){
        return'<div style="font-family:var(--font);font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin:14px 0 4px;">'+title+'</div>'
          +thead+rows+'</tbody></table>';
      }
      let html='';
      // 1. Research time (multi-choice)
      const rtBets=ckBets.filter(function(b){return b.checklistAnswers['research-time']!=null;});
      if(rtBets.length>=3){
        html+=ckSection('Research Time',
          ['Quick glance','10–15 mins','30+ mins','Deep study'].map(function(lbl,i){
            return ckRow(lbl,rtBets.filter(function(b){return b.checklistAnswers['research-time']===lbl;}),i===0?false:i>=2?true:null);
          }).join('')
        );
      }
      // 2. Checked form & distance
      const fdBets=ckBets.filter(function(b){return b.checklistAnswers['form-distance'];});
      if(fdBets.length>=3){
        html+=ckSection('Checked Form & Distance',
          ckRow('Yes',fdBets.filter(function(b){return b.checklistAnswers['form-distance']==='yes';}),true)
          +ckRow('No',fdBets.filter(function(b){return b.checklistAnswers['form-distance']==='no';}),false)
        );
      }
      // 3. Watched video
      const vidBets=ckBets.filter(function(b){return b.checklistAnswers['video'];});
      if(vidBets.length>=3){
        html+=ckSection('Watched Replay',
          ckRow('Yes',vidBets.filter(function(b){return b.checklistAnswers['video']==='yes';}),true)
          +ckRow('No',vidBets.filter(function(b){return b.checklistAnswers['video']==='no';}),false)
        );
      }
      // 3b. Handicap ratings — only handicap races (exclude N/A)
      const ratingsBets=ckBets.filter(function(b){return b.checklistAnswers['ratings']&&b.checklistAnswers['ratings']!=='N/A — not a handicap';});
      if(ratingsBets.length>=3){
        html+=ckSection('Handicap Ratings (handicaps only)',
          ckRow('Yes — worked ratings',ratingsBets.filter(function(b){return b.checklistAnswers['ratings']==='Yes — ratings worked';}),true)
          +ckRow('No',ratingsBets.filter(function(b){return b.checklistAnswers['ratings']==='No';}),false)
        );
      }
      // 4. Price assessment
      const priceBets=ckBets.filter(function(b){return b.checklistAnswers['price'];});
      if(priceBets.length>=3){
        html+=ckSection('Price Assessment',
          ['Value','Fair','Marginal','Forced'].map(function(lbl,i){
            return ckRow(lbl,priceBets.filter(function(b){return b.checklistAnswers['price']===lbl;}),i===0?true:i>=2?false:null);
          }).join('')
        );
      }
      // 5. Why reached for device
      const whyBets=ckBets.filter(function(b){return b.checklistAnswers['why'];});
      if(whyBets.length>=3){
        html+=ckSection('Why You Placed the Bet',
          ['Planned','Spotted it','Tipster','Impulse'].map(function(lbl,i){
            return ckRow(lbl,whyBets.filter(function(b){return b.checklistAnswers['why']===lbl;}),i===0?true:i===3?false:null);
          }).join('')
        );
      }
      // 6. Time before race
      const todBets=ckBets.filter(function(b){return b.checklistAnswers['time-of-day'];});
      if(todBets.length>=3){
        html+=ckSection('How Far in Advance',
          ['2h+ before','1–2h before','20–60 mins','Under 20 mins / race starting'].map(function(lbl,i){
            return ckRow(lbl,todBets.filter(function(b){return b.checklistAnswers['time-of-day']===lbl;}),i===0?true:i>=3?false:null);
          }).join('')
        );
      }
      ckEl.innerHTML=html||'<div style="color:var(--mut);font-style:italic;font-size:15px;">Keep logging bets to unlock per-question insights.</div>';
    }
  }
  const confEl=document.getElementById('st-conf-table');
  if(confEl){
    const confRows=[];
    for(let c=1;c<=5;c++){
      const cb=disciplineSet.filter(b=>_statConf(b)===c);
      if(!cb.length)continue;
      const cW=cb.filter(b=>_statInFrame(b)).length;
      const cSt=cb.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
      const cP=cb.reduce((a,b)=>a+(pnl(b)||0),0);
      const cROI=cSt>0?(cP/cSt*100):0;
      const confLabels=['—','Speculative','Interested','Solid','Strong','Best Bet'];
      confRows.push({c,lbl:confLabels[c],n:cb.length,sr:(cW/cb.length*100),p:cP,roi:cROI});
    }
    confEl.innerHTML=confRows.length?'<table style="width:100%;font-size:15px;border-collapse:collapse;">'
      +'<thead><tr>'
      +'<th style="text-align:left;font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);">Level</th>'
      +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);">Bets</th>'
      +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);">SR%</th>'
      +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);">P&L</th>'
      +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);letter-spacing:.08em;text-transform:uppercase;padding:0 0 8px;border-bottom:1px solid var(--bdr);">ROI</th>'
      +'</tr></thead><tbody>'
      +confRows.map(r=>'<tr><td style="padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);">'
        +'<span style="font-family:var(--font);font-size:13px;color:var(--gld);">'+r.c+'</span> '+r.lbl+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);color:var(--mut);">'+r.n+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);">'+r.sr.toFixed(0)+'%</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);color:'+(r.p>=0?'var(--grn)':'var(--red)')+';">'+fmt(r.p)+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:8px 0;border-bottom:1px solid rgba(28,50,80,.5);color:'+(r.roi>=0?'var(--grn)':'var(--red)')+';">'+Math.round(r.roi)+'%</td></tr>').join('')
      +'</tbody></table>'
      :'<div style="color:var(--mut);font-style:italic;font-size:15px;">Not enough data.</div>';
  }

  // ── Bet type ROI ──
  const typeEl=document.getElementById('st-type-table');
  if(typeEl){
    const types=['win','ew','place'];const typeLabels={win:'Win',ew:'Each Way',place:'Place'};
    typeEl.innerHTML=types.map(t=>{
      const tb=disciplineSet.filter(b=>b.betType===t);if(!tb.length)return'';
      const tp=tb.reduce((a,b)=>a+(pnl(b)||0),0);
      const ts=tb.reduce((a,b)=>a+(parseFloat(b.stake)||0),0);
      const roi=ts>0?(tp/ts*100):0;
      return'<div class="srow"><span class="srl">'+typeLabels[t]+'<span style="font-family:var(--font);font-size:12px;color:var(--mut);margin-left:6px;">x'+tb.length+'</span></span>'
        +'<span class="srv" style="display:flex;gap:12px;align-items:center;">'
        +'<span style="color:var(--mut);font-size:13px;">ROI '+Math.round(roi)+'%</span>'
        +'<span style="color:'+(tp>=0?'var(--grn)':'var(--red)')+';">'+fmt(tp)+'</span></span></div>';
    }).join('')||'<div style="color:var(--mut);font-style:italic;font-size:15px;">Not enough data.</div>';
  }

  // ── Track / Course table ──
  (function(){
    const el=document.getElementById('st-trk');if(!el)return;
    const map={};
    disciplineSet.forEach(function(b){
      const k=(b.track||'Unknown').trim();
      if(!map[k])map[k]={n:0,wins:0,places:0,p:0,staked:0};
      map[k].n++;
      map[k].staked+=(parseFloat(b.stake)||0);
      map[k].p+=(pnl(b)||0);
      if(_statWon(b))map[k].wins++;
      else if(_statPlaced(b))map[k].places++;
    });
    const rows=Object.entries(map)
      .map(function([k,v]){return{k,n:v.n,wins:v.wins,places:v.places,p:v.p,staked:v.staked,sr:v.n>0?((v.wins+v.places)/v.n*100):0};})
      .sort(function(a,b){return b.n-a.n;});
    if(!rows.length){el.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Not enough data.</div>';return;}
    const TH='text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);';
    el.style.maxHeight='280px';el.style.overflowY='auto';
    el.innerHTML='<table style="width:100%;font-size:14px;border-collapse:collapse;">'
      +'<thead><tr>'
      +'<th style="text-align:left;'+TH+'">Course</th>'
      +'<th style="'+TH+'">Bets</th>'
      +'<th style="'+TH+'">W</th>'
      +'<th style="'+TH+'">P</th>'
      +'<th style="'+TH+'">SR%</th>'
      +'<th style="'+TH+'">P&L</th>'
      +'</tr></thead><tbody>'
      +rows.map(function(r){
        const bd='padding:7px 0;border-bottom:1px solid rgba(28,50,80,.4);';
        const srCol=r.sr>=20?'var(--grn)':r.sr>=10?'var(--gld)':r.n>=4?'var(--red)':'var(--mut)';
        return'<tr>'
          +'<td style="'+bd+'">'+r.k+'</td>'
          +'<td style="font-family:var(--font);text-align:right;'+bd+'color:var(--mut);">'+r.n+'</td>'
          +'<td style="font-family:var(--font);text-align:right;'+bd+'color:#4ade80;font-weight:700;">'+r.wins+'</td>'
          +'<td style="font-family:var(--font);text-align:right;'+bd+'color:#fbbf24;font-weight:700;">'+r.places+'</td>'
          +'<td style="font-family:var(--font);text-align:right;'+bd+'color:'+srCol+';font-weight:700;">'+r.sr.toFixed(0)+'%</td>'
          +'<td style="font-family:var(--font);text-align:right;'+bd+'color:'+(r.p>=0?'var(--grn)':'var(--red)')+';">'+fmt(r.p)+'</td>'
        +'</tr>';
      }).join('')
      +'</tbody></table>';
  })();

  // ── Jockey + Trainer tables (combined real + virtual) ──
  const allBets=disciplineSet;
  function personTable(id, key){
    const el=document.getElementById(id);if(!el)return;
    const map={};
    allBets.forEach(b=>{
      const k=(b[key]||'').trim();if(!k)return;
      if(!map[k])map[k]={p:0,n:0,staked:0,w:0};
      const p2=(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0);
      map[k].p+=p2;map[k].n++;map[k].staked+=(parseFloat(b.stake)||0);
      const isWin=_statWon(b);
      const isPlace=_statPlaced(b);
      if(isWin||isPlace)map[k].w++;
    });
    const rows=Object.entries(map).filter(([,v])=>v.n>=1)
      .map(([k,v])=>({k,roi:v.staked>0?v.p/v.staked*100:0,p:v.p,n:v.n,sr:v.w/v.n*100}))
      .sort((a,b)=>b.roi-a.roi);
    if(!rows.length){el.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">No data yet — add jockey/trainer when logging bets.</div>';return;}
    el.style.maxHeight='220px';el.style.overflowY='auto';
    el.innerHTML='<table style="width:100%;font-size:14px;border-collapse:collapse;">'
      +'<thead><tr>'
      +'<th style="text-align:left;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">Name</th>'
      +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">Bets</th>'
      +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">SR%</th>'
      +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">P&L</th>'
      +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">ROI</th>'
      +'</tr></thead><tbody>'
      +rows.map(r=>'<tr>'
        +'<td style="padding:7px 0;border-bottom:1px solid rgba(28,50,80,.4);">'+r.k+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:7px 0;border-bottom:1px solid rgba(28,50,80,.4);color:var(--mut);">'+r.n+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:7px 0;border-bottom:1px solid rgba(28,50,80,.4);">'+r.sr.toFixed(0)+'%</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:7px 0;border-bottom:1px solid rgba(28,50,80,.4);color:'+(r.p>=0?'var(--grn)':'var(--red)')+';">'+fmt(r.p)+'</td>'
        +'<td style="font-family:var(--font);text-align:right;padding:7px 0;border-bottom:1px solid rgba(28,50,80,.4);color:'+(r.roi>=0?'var(--grn)':'var(--red)')+';">'+Math.round(r.roi)+'%</td>'
        +'</tr>').join('')
      +'</tbody></table>';
  }
  personTable('st-jockey','jockey');
  personTable('st-trainer','trainer');
  const monthEl=document.getElementById('st-monthly');
  if(monthEl){
    const months={};disciplineSet.forEach(b=>{const m=b.date?b.date.slice(0,7):'?';months[m]=(months[m]||0)+(pnl(b)||0);});
    const mArr=Object.entries(months).sort((a,b)=>a[0].localeCompare(b[0])).slice(-12);
    if(!mArr.length){monthEl.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Not enough data.</div>';}
    else{
      const maxV=Math.max(...mArr.map(([,v])=>Math.abs(v)),1);
      monthEl.innerHTML='<div style="display:flex;align-items:flex-end;gap:6px;height:120px;padding-bottom:22px;">'
        +mArr.map(([m,v])=>{
          const h=Math.max(4,(Math.abs(v)/maxV*72));
          const isPos=v>=0;
          const valLabel=fmt(v).replace('+','');
          return'<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;cursor:default;height:100%;" title="'+m+': '+fmt(v)+'">'
            +'<div style="font-family:var(--font);font-size:8px;font-weight:700;color:'+(isPos?'var(--grn)':'var(--red)')+';margin-bottom:3px;white-space:nowrap;text-align:center;">'+(isPos?'+':'')+valLabel+'</div>'
            +'<div style="width:100%;height:'+h+'px;background:'+(isPos?'var(--grn)':'var(--red)')+';border-radius:3px 3px 0 0;min-width:8px;"></div>'
            +'<div style="font-family:var(--font);font-size:8px;color:var(--mut);transform:rotate(-45deg);white-space:nowrap;margin-top:5px;">'+m.slice(5)+'</div>'
          +'</div>';
        }).join('')
      +'</div>';
    }
  }
  // Real vs Virtual comparison — only shown in Both mode and NOT own study
  const dcblk2=document.getElementById('d-compare-blk');
  if(dcblk2) dcblk2.style.display=(scope==='both'&&!ownStudyOnly)?'block':'none';
  if(scope==='both'&&!ownStudyOnly){
    renderCompare(
      D.bets.filter(b=>b.result&&b.result!=='pending'&&b.result!=='void'&&b.result!=='nr')
    );
  }
  // By Source block — hidden in own study mode
  const srcBlk=document.getElementById('st-src-table');
  if(srcBlk){
    const srcParent=srcBlk.closest('.blk');
    if(srcParent) srcParent.style.display=ownStudyOnly?'none':'block';
  }

  // Checklist analysis — hide all four blocks if checklist is disabled or no data
  const _ckOn=!(D.settings&&D.settings.checklistEnabled===false);
  const _hasCk=_ckOn&&disciplineSet.some(function(b){return b.checklistAnswers&&Object.keys(b.checklistAnswers).length>0;});
  ['st-ck-impact','st-ck-signals','st-ck-table','st-ck-tip'].forEach(function(id){
    const blk=document.getElementById(id);
    if(blk&&blk.closest('.blk'))blk.closest('.blk').style.display=_hasCk?'block':'none';
  });
  if(_hasCk){renderCkImpact(disciplineSet);renderCkSignals(disciplineSet);renderCkTip();}

  // Profiler performance
  _renderProfilerStats();

  // Store rendered output in cache
  const cacheEls={};
  _STATS_ELS.forEach(id=>{const el=document.getElementById(id);if(el)cacheEls[id]=el.innerHTML;});
  _statsCache={key:_statsCacheKey(),els:cacheEls};

  if(document.body.classList.contains('ui-new')&&typeof _nuRenderStats==='function')_nuRenderStats();
}

// ─── PROFILER PERFORMANCE ───────────────────────────────────────────────────
window._stInfoTexts=[];
function _stInfoToggle(btnEl,idx){
  const text=window._stInfoTexts[idx]||'';
  let tip=btnEl.nextElementSibling;
  if(tip&&tip.classList.contains('st-perf-tip')){
    tip.style.display=tip.style.display==='none'?'block':'none';
    return;
  }
  tip=document.createElement('div');
  tip.className='st-perf-tip';
  tip.style.cssText='font-size:11px;color:var(--mut);background:var(--sur2);border:1px solid var(--bdr);border-radius:6px;padding:6px 9px;margin-top:5px;line-height:1.5;';
  tip.textContent=text;
  btnEl.parentNode.insertBefore(tip,btnEl.nextSibling);
}

function _renderProfilerStats(){
  const el=document.getElementById('st-profiler-perf');
  if(!el)return;
  window._stInfoTexts=[];

  const reviews=D.reviews||[];
  const profiles=getWL?getWL():(D.watchlist||[]);

  const settled=reviews.filter(r=>r.result&&r.result!=='nr'&&r.result!=='missed'&&r.result!=='pending');
  if(!settled.length){
    el.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:13px;padding:4px 0;">Add race reviews to your horse profiles to see performance stats here.</div>';
    return;
  }

  const total=settled.length;
  const wins=settled.filter(r=>_statWon(r));
  const places=settled.filter(r=>_statPlaced(r));
  const strikeRate=wins.length/total*100;
  const placeRate=(wins.length+places.length)/total*100;

  // Level stakes P&L (only reviews with odds)
  function toDecimal(odds){
    if(!odds)return null;
    const s=String(odds).trim();
    if(s.includes('/')){const[n,d]=[parseFloat(s),parseFloat(s.split('/')[1])];const a=parseFloat(s.split('/')[0]);if(isNaN(a)||isNaN(d)||d===0)return null;return a/d+1;}
    const f=parseFloat(s);return isNaN(f)?null:f;
  }
  const withOdds=settled.filter(r=>r.odds);
  const lsStaked=withOdds.length;
  const lsReturns=wins.filter(r=>r.odds).reduce((sum,r)=>{const d=toDecimal(r.odds);return d?sum+d:sum;},0);
  const lsPnL=lsStaked>0?lsReturns-lsStaked:null;
  const lsROI=lsStaked>0?(lsPnL/lsStaked*100):null;

  // Edge accuracy — MR vs OR from current profile (best approximation)
  const edgeRuns=[],noEdgeRuns=[];
  settled.forEach(r=>{
    const p=profiles.find(x=>x.id===r.profileId||(x.horse&&r.horse&&x.horse.toLowerCase()===r.horse.toLowerCase()));
    if(!p)return;
    const mr=parseFloat(p.myRating),or=parseFloat(p.currentRating);
    if(isNaN(mr)||isNaN(or))return;
    (mr>or?edgeRuns:noEdgeRuns).push(r);
  });
  const edgeWR=edgeRuns.length>0?(edgeRuns.filter(r=>_statWon(r)).length/edgeRuns.length*100):null;
  const noEdgeWR=noEdgeRuns.length>0?(noEdgeRuns.filter(r=>_statWon(r)).length/noEdgeRuns.length*100):null;

  // Average MR edge on winners
  const winEdges=[];
  wins.forEach(r=>{
    const p=profiles.find(x=>x.id===r.profileId||(x.horse&&r.horse&&x.horse.toLowerCase()===r.horse.toLowerCase()));
    if(!p)return;
    const mr=parseFloat(p.myRating),or=parseFloat(p.currentRating);
    if(!isNaN(mr)&&!isNaN(or))winEdges.push(mr-or);
  });
  const avgWinEdge=winEdges.length>0?(winEdges.reduce((a,b)=>a+b,0)/winEdges.length):null;

  // Verdict tracking — Upgrade verdicts and improvement on next run
  const upgradeRvws=reviews.filter(r=>r.verdict&&r.verdict.toLowerCase().includes('upgrade'));
  let upgradeImproved=0;
  upgradeRvws.forEach(r=>{
    const adj=parseInt(r.mrAdjustment)||0;
    if(adj>0)upgradeImproved++;
  });
  const upgradeAcc=upgradeRvws.length>0?(upgradeImproved/upgradeRvws.length*100):null;

  function pct(v,dec){return v===null?'—':v.toFixed(dec!==undefined?dec:1)+'%';}
  function num(v,pre,dec){return v===null?'—':(pre||'')+(v>=0?'+':'')+v.toFixed(dec!==undefined?dec:2);}

  function infoBtn(id,text){
    const idx=window._stInfoTexts.push(text)-1;
    return'<button onclick="event.stopPropagation();_stInfoToggle(this,'+idx+')" style="background:none;border:none;color:var(--mut);cursor:pointer;font-size:12px;padding:0 0 0 4px;vertical-align:middle;line-height:1;opacity:.7;">ⓘ</button>';
  }

  function statRow(label,value,info,col){
    return'<div style="display:flex;align-items:center;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--bdr);">'
      +'<div style="font-size:13px;color:var(--mut);">'+label+infoBtn('',info)+'</div>'
      +'<div style="font-size:15px;font-weight:700;color:'+(col||'var(--txt)')+';">'+value+'</div>'
    +'</div>';
  }

  function subLabel(text){
    return'<div style="font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mut);margin:14px 0 2px;">'+text+'</div>';
  }

  const pnlCol=lsPnL===null?'var(--txt)':lsPnL>=0?'var(--grn)':'var(--red)';
  const roiCol=lsROI===null?'var(--txt)':lsROI>=0?'var(--grn)':'var(--red)';

  let html='<div style="font-size:12px;color:var(--mut);margin-bottom:10px;">Based on '+total+' settled race reviews across your profiles.</div>';

  html+=subLabel('Overall');
  html+=statRow('Strike Rate',pct(strikeRate),
    'Win rate across all settled race reviews. Excludes NR / missed runs. A typical well-selected profile list sits at 15–25%.','var(--gld)');
  html+=statRow('Place Rate',pct(placeRate),
    'Win + place results as a percentage of settled runs. Useful to see how often you are at least in the frame.');

  html+=subLabel('Level Stakes (£1 per run)');
  if(lsStaked===0){
    html+='<div style="color:var(--mut);font-size:12px;font-style:italic;padding:6px 0;">Log SP odds on race reviews to see level stakes P&L.</div>';
  } else {
    html+=statRow('P&L ('+lsStaked+' runs)',num(lsPnL,'£'),
      'Simulated profit/loss if you had backed every reviewed horse at £1 to win at the SP logged on each review. Positive = the field selection generates value.',pnlCol);
    html+=statRow('ROI',pct(lsROI),
      'Return on investment = P&L ÷ total staked × 100. Anything above 0% means your selections beat the market.',roiCol);
  }

  html+=subLabel('Handicapping Accuracy');
  if(edgeRuns.length===0&&noEdgeRuns.length===0){
    html+='<div style="color:var(--mut);font-size:12px;font-style:italic;padding:6px 0;">Set My Rating and Current OR on profiles to see edge accuracy.</div>';
  } else {
    if(edgeRuns.length>0)html+=statRow(
      'Win rate — MR > OR ('+edgeRuns.length+' runs)',pct(edgeWR),
      'Horses where your My Rating exceeded the official OR. A higher win rate here vs "no edge" confirms your handicapping is adding signal.','var(--grn)');
    if(noEdgeRuns.length>0)html+=statRow(
      'Win rate — MR ≤ OR ('+noEdgeRuns.length+' runs)',pct(noEdgeWR),
      'Horses where you gave the official rating or less. Ideally this win rate is lower than the "MR > OR" rate above, confirming your edge is real.');
    if(avgWinEdge!==null)html+=statRow(
      'Avg MR edge on winners',avgWinEdge>=0?'+'+avgWinEdge.toFixed(1):avgWinEdge.toFixed(1)+' pts',
      'Average difference between your My Rating and the official OR on races that resulted in a win. Positive means your winners tend to be ones where you rated them above the market.');
  }

  if(upgradeRvws.length>0){
    html+=subLabel('Verdict Tracking');
    html+=statRow(
      'Upgrade verdicts → +MR adj ('+upgradeRvws.length+')',pct(upgradeAcc),
      'Of races where you marked the verdict as an Upgrade, how many also had a positive MR adjustment? Tracks whether your upgrade calls align with a genuine step up in your rating.');
  }

  el.innerHTML=html;
}

// ─── CHECKLIST IMPACT (score bands + compliance + trend) ───
function renderCkImpact(set){
  const el=document.getElementById('st-ck-impact');
  if(!el)return;

  const allBetsWithCk=set.filter(function(b){return b.checklistAnswers&&Object.keys(b.checklistAnswers).length>0;});
  const allBets=set;
  const totalBets=allBets.length;
  const ckBets=allBetsWithCk.length;
  const compliancePct=totalBets>0?Math.round(ckBets/totalBets*100):0;

  if(totalBets===0){el.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">No bets yet.</div>';return;}

  // ── Compliance banner ──
  const compCol=compliancePct>=80?'var(--grn)':compliancePct>=50?'var(--gld)':'var(--red)';
  let html='<div style="display:flex;gap:10px;margin-bottom:16px;">'
    +'<div style="flex:1;background:var(--sur2);border:1px solid var(--bdr);border-radius:10px;padding:12px 14px;text-align:center;">'
      +'<div style="font-family:var(--font);font-size:24px;font-weight:700;color:'+compCol+';">'+compliancePct+'%</div>'
      +'<div style="font-family:var(--font);font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);margin-top:3px;">Checklist Used</div>'
    +'</div>';

  // Average score for checklist bets
  if(ckBets>0){
    const avgScore=Math.round(allBetsWithCk.reduce(function(a,b){return a+(b.checklistScore||0);},0)/ckBets);
    const scoreCol=avgScore>=75?'var(--grn)':avgScore>=50?'var(--gld)':'var(--red)';
    html+='<div style="flex:1;background:var(--sur2);border:1px solid var(--bdr);border-radius:10px;padding:12px 14px;text-align:center;">'
      +'<div style="font-family:var(--font);font-size:24px;font-weight:700;color:'+scoreCol+';">'+avgScore+'</div>'
      +'<div style="font-family:var(--font);font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);margin-top:3px;">Avg Score</div>'
    +'</div>';
  }
  html+='</div>';

  // ── Score bands ──
  const bands=[
    {label:'High Discipline',min:75,max:100,col:'#22c55e'},
    {label:'Solid Process',  min:50,max:74, col:'#84cc16'},
    {label:'Below Par',      min:25,max:49, col:'#f97316'},
    {label:'Rushed / Low',   min:0, max:24, col:'#ef4444'},
  ];

  const bandData=bands.map(function(band){
    const bb=allBetsWithCk.filter(function(b){
      const s=b.checklistScore||0;
      return s>=band.min&&s<=band.max;
    });
    const n=bb.length;
    const wins=bb.filter(function(b){return _statInFrame(b);}).length;
    const staked=bb.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
    const pl=bb.reduce(function(a,b){return a+(pnl(b)||0);},0);
    const roi=staked>0?(pl/staked*100):0;
    const sr=n>0?(wins/n*100):0;
    return Object.assign({},band,{n,wins,staked,pl,roi,sr});
  });

  const maxAbs=Math.max.apply(null,bandData.map(function(b){return Math.abs(b.pl);}),1);

  if(ckBets<3){
    html+='<div style="color:var(--mut);font-style:italic;font-size:15px;">Log more checklist bets to unlock score band analysis.</div>';
    el.innerHTML=html;return;
  }

  html+='<div style="font-family:var(--font);font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin-bottom:8px;">Score Band Performance</div>';
  html+=bandData.map(function(b){
    if(!b.n)return'';
    const barW=Math.abs(b.pl)/maxAbs*100;
    const barCol=b.pl>=0?'var(--grn)':'var(--red)';
    return'<div style="margin-bottom:12px;">'
      +'<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;">'
        +'<span style="font-size:14px;font-weight:700;color:'+b.col+';">'+b.label+'</span>'
        +'<span style="font-family:var(--font);font-size:12px;color:var(--mut);">'+b.min+'–'+b.max+' score · '+b.n+' bet'+(b.n!==1?'s':'')+'</span>'
      +'</div>'
      +'<div style="display:grid;grid-template-columns:70px 1fr 60px 60px;gap:0;align-items:center;font-family:var(--font);font-size:13px;margin-bottom:3px;">'
        +'<div style="color:var(--mut);font-size:11px;text-transform:uppercase;letter-spacing:.06em;">P&amp;L</div>'
        +'<div style="background:var(--sur2);border-radius:3px;height:8px;overflow:hidden;">'
          +'<div style="width:'+barW.toFixed(1)+'%;height:100%;background:'+barCol+';border-radius:3px;transition:width .4s;"></div>'
        +'</div>'
        +'<div style="text-align:right;color:'+barCol+';">'+fmt(b.pl)+'</div>'
        +'<div style="text-align:right;color:var(--mut);">ROI '+b.roi.toFixed(0)+'%</div>'
      +'</div>'
      +'<div style="font-size:12px;color:var(--mut);">SR: '+b.sr.toFixed(0)+'%</div>'
    +'</div>';
  }).join('');

  // ── Month-by-month average score trend ──
  const monthScores={};
  allBetsWithCk.forEach(function(b){
    const m=b.date?b.date.slice(0,7):'?';
    if(!monthScores[m])monthScores[m]={total:0,n:0};
    monthScores[m].total+=(b.checklistScore||0);
    monthScores[m].n++;
  });
  const mArr=Object.entries(monthScores).sort(function(a,b){return a[0].localeCompare(b[0]);}).slice(-6);
  if(mArr.length>=2){
    const maxScore=100;
    html+='<div style="font-family:var(--font);font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--mut);margin:16px 0 8px;">Avg Discipline Score by Month</div>';
    html+='<div style="display:flex;align-items:flex-end;gap:6px;height:60px;padding-bottom:20px;">';
    html+=mArr.map(function(e){
      const avg=Math.round(e[1].total/e[1].n);
      const h=Math.max(4,(avg/maxScore*50));
      const col=avg>=75?'#22c55e':avg>=50?'#84cc16':'#f97316';
      return'<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;" title="'+e[0]+': avg '+avg+'">'
        +'<div style="font-family:var(--font);font-size:8px;color:var(--mut);">'+avg+'</div>'
        +'<div style="width:100%;height:'+h+'px;background:'+col+';border-radius:3px 3px 0 0;min-width:8px;"></div>'
        +'<div style="font-family:var(--font);font-size:8px;color:var(--mut);transform:rotate(-45deg);white-space:nowrap;margin-top:4px;">'+e[0].slice(5)+'</div>'
      +'</div>';
    }).join('');
    html+='</div>';
    // Trend signal
    const first=Math.round(mArr[0][1].total/mArr[0][1].n);
    const last=Math.round(mArr[mArr.length-1][1].total/mArr[mArr.length-1][1].n);
    const diff=last-first;
    if(Math.abs(diff)>=5){
      html+='<div style="font-size:14px;color:'+(diff>0?'var(--grn)':'var(--red)')+';margin-top:4px;">'
        +(diff>0?'▲ Discipline improving (+'+diff+' pts over period)':'▼ Discipline declining ('+diff+' pts over period)')
      +'</div>';
    }
  }

  el.innerHTML=html;
}

// ─── KEY DISCIPLINE SIGNALS ───
// Prominent visual cards for the questions most directly linked to discipline:
// time before race, video replays, research depth, price assessment, impulse check.
function renderCkSignals(set){
  const el=document.getElementById('st-ck-signals');
  if(!el)return;
  const ckBets=set.filter(function(b){return b.checklistAnswers&&Object.keys(b.checklistAnswers).length>0;});
  if(ckBets.length<3){
    el.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Log more checklist bets to unlock these signals.</div>';
    return;
  }

  // Helper — stats for a subset
  function ss(bb){
    if(!bb||!bb.length)return null;
    const st=bb.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
    const p=bb.reduce(function(a,b){return a+(pnl(b)||0);},0);
    const w=bb.filter(function(b){return _statInFrame(b);}).length;
    return{n:bb.length,sr:w/bb.length*100,pl:p,roi:st>0?(p/st*100):0};
  }

  // Helper — render a single signal card with rows of bands
  function signalCard(title, icon, rows){
    // rows: [{label, bets, col}]
    const stats=rows.map(function(r){return{label:r.label,col:r.col,s:ss(r.bets)};}).filter(function(r){return r.s&&r.s.n>0;});
    if(!stats.length)return'';
    const maxAbs=Math.max.apply(null,stats.map(function(r){return Math.abs(r.s.pl);}),0.01);
    return'<div style="background:var(--sur2);border:1px solid var(--bdr);border-radius:12px;padding:14px;margin-bottom:12px;">'
      +'<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">'
        +'<span style="font-size:18px;">'+icon+'</span>'
        +'<span style="font-family:var(--font);font-size:14px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--txt);">'+title+'</span>'
      +'</div>'
      +stats.map(function(r){
        const barW=Math.abs(r.s.pl)/maxAbs*100;
        const barCol=r.s.pl>=0?'var(--grn)':'var(--red)';
        const roiCol=r.s.roi>=0?'var(--grn)':'var(--red)';
        return'<div style="margin-bottom:10px;">'
          +'<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:3px;">'
            +'<span style="font-size:14px;font-weight:700;color:'+r.col+';">'+r.label+'</span>'
            +'<span style="font-family:var(--font);font-size:12px;color:var(--mut);">'+r.s.n+' bet'+(r.s.n!==1?'s':'')+' · SR '+r.s.sr.toFixed(0)+'%</span>'
          +'</div>'
          +'<div style="display:flex;align-items:center;gap:8px;">'
            +'<div style="flex:1;background:var(--sur);border-radius:3px;height:7px;overflow:hidden;">'
              +'<div style="width:'+barW.toFixed(1)+'%;height:100%;background:'+barCol+';border-radius:3px;transition:width .5s;"></div>'
            +'</div>'
            +'<span style="font-family:var(--font);font-size:13px;color:'+barCol+';min-width:52px;text-align:right;">'+fmt(r.s.pl)+'</span>'
            +'<span style="font-family:var(--font);font-size:13px;color:'+roiCol+';min-width:52px;text-align:right;">'+Math.round(r.s.roi)+'%</span>'
          +'</div>'
        +'</div>';
      }).join('')
      // Insight line — compare best vs worst band
      +(function(){
        if(stats.length<2)return'';
        const best=stats.slice().sort(function(a,b){return b.s.roi-a.s.roi;})[0];
        const worst=stats.slice().sort(function(a,b){return a.s.roi-b.s.roi;})[0];
        if(best.label===worst.label)return'';
        const diff=best.s.roi-worst.s.roi;
        if(Math.abs(diff)<5)return'';
        return'<div style="margin-top:8px;padding:7px 10px;background:rgba(232,228,220,.06);border-radius:7px;font-size:13px;color:var(--txt);line-height:1.5;">'
          +'<strong style="color:'+best.col+';">'+best.label+'</strong> outperforms <strong style="color:'+worst.col+';">'+worst.label+'</strong> by <strong>'+diff.toFixed(0)+'% ROI</strong>'
        +'</div>';
      })()
    +'</div>';
  }

  let html='';

  // ── 1. Time before race ──
  const timeBets=ckBets.filter(function(b){return b.checklistAnswers['time-of-day']!=null;});
  html+=signalCard('Time Before Race','⏱️',[
    {label:'2h+ before',       bets:timeBets.filter(function(b){return b.checklistAnswers['time-of-day']==='2h+ before';}),             col:'#22c55e'},
    {label:'1–2h before',      bets:timeBets.filter(function(b){return b.checklistAnswers['time-of-day']==='1–2h before';}),            col:'#84cc16'},
    {label:'20–60 mins',       bets:timeBets.filter(function(b){return b.checklistAnswers['time-of-day']==='20–60 mins';}),             col:'#f97316'},
    {label:'Under 20 mins',    bets:timeBets.filter(function(b){return b.checklistAnswers['time-of-day']==='Under 20 mins / race starting';}), col:'#ef4444'},
  ]);

  // ── 2. Video replay ──
  const vidBets=ckBets.filter(function(b){return b.checklistAnswers['video']!=null;});
  html+=signalCard('Video Replay Watched','🎬',[
    {label:'Watched a replay', bets:vidBets.filter(function(b){return b.checklistAnswers['video']==='yes';}), col:'#22c55e'},
    {label:'No replay watched',bets:vidBets.filter(function(b){return b.checklistAnswers['video']==='no';}),  col:'#ef4444'},
  ]);

  // ── 3. Research depth ──
  const rtBets=ckBets.filter(function(b){return b.checklistAnswers['research-time']!=null;});
  html+=signalCard('Research Depth','🔍',[
    {label:'Deep study',   bets:rtBets.filter(function(b){return b.checklistAnswers['research-time']==='Deep study';}),   col:'#22c55e'},
    {label:'30+ mins',     bets:rtBets.filter(function(b){return b.checklistAnswers['research-time']==='30+ mins';}),     col:'#84cc16'},
    {label:'10–15 mins',   bets:rtBets.filter(function(b){return b.checklistAnswers['research-time']==='10–15 mins';}),   col:'#f97316'},
    {label:'Quick glance', bets:rtBets.filter(function(b){return b.checklistAnswers['research-time']==='Quick glance';}), col:'#ef4444'},
  ]);

  // ── 4. Price assessment ──
  const priceBets=ckBets.filter(function(b){return b.checklistAnswers['price']!=null;});
  html+=signalCard('Price Assessment','💰',[
    {label:'Value',    bets:priceBets.filter(function(b){return b.checklistAnswers['price']==='Value';}),    col:'#22c55e'},
    {label:'Fair',     bets:priceBets.filter(function(b){return b.checklistAnswers['price']==='Fair';}),     col:'#84cc16'},
    {label:'Marginal', bets:priceBets.filter(function(b){return b.checklistAnswers['price']==='Marginal';}), col:'#f97316'},
    {label:'Forced',   bets:priceBets.filter(function(b){return b.checklistAnswers['price']==='Forced';}),   col:'#ef4444'},
  ]);

  // ── 5. Impulse check ──
  const whyBets=ckBets.filter(function(b){return b.checklistAnswers['why']!=null;});
  html+=signalCard('Why You Placed the Bet','🧠',[
    {label:'Planned',   bets:whyBets.filter(function(b){return b.checklistAnswers['why']==='Planned';}),   col:'#22c55e'},
    {label:'Spotted it',bets:whyBets.filter(function(b){return b.checklistAnswers['why']==='Spotted it';}),col:'#84cc16'},
    {label:'Tipster',   bets:whyBets.filter(function(b){return b.checklistAnswers['why']==='Tipster';}),   col:'#f97316'},
    {label:'Impulse',   bets:whyBets.filter(function(b){return b.checklistAnswers['why']==='Impulse';}),   col:'#ef4444'},
  ]);

  el.innerHTML=html||'<div style="color:var(--mut);font-style:italic;font-size:15px;">No checklist data yet.</div>';
}

// ─── TIP CHECKLIST PER-QUESTION ANALYSIS ───
function renderCkTip(){
  const el=document.getElementById('st-ck-tip');
  if(!el)return;

  // Tip bets = bets where source is NOT "Own Form Study" and checklist answers have tip- keys
  const scope=window._statsScope||'both';
  const vbBets=getVBank().bets;
  const allBets=scope==='real'?D.bets:scope==='virt'?vbBets:[...D.bets,...vbBets];
  const tipBets=allBets.filter(function(b){
    return b.checklistAnswers&&Object.keys(b.checklistAnswers).some(function(k){return k.startsWith('tip-');});
  });

  if(tipBets.length<3){
    el.innerHTML='<div style="color:var(--mut);font-style:italic;font-size:15px;">Log tip bets via the Tip checklist to unlock this analysis.</div>';
    return;
  }

  function tipStats(bb){
    if(!bb.length)return null;
    const st=bb.reduce(function(a,b){return a+(parseFloat(b.stake)||0);},0);
    const p=bb.reduce(function(a,b){return a+(pnl(b)||0);},0);
    const w=bb.filter(function(b){return _statInFrame(b);}).length;
    return{n:bb.length,sr:bb.length>0?(w/bb.length*100):0,p,roi:st>0?(p/st*100):0};
  }

  const tipQuestions=[
    {id:'tip-source-record',label:"Respected source record"},
    {id:'tip-form-check',   label:"Checked form independently"},
    {id:'tip-reason',       label:"Understood the angle"},
    {id:'tip-price',        label:"Price was acceptable"},
    {id:'tip-field',        label:"Checked the whole field"},
    {id:'tip-conviction',   label:"Had own conviction"},
    {id:'tip-chasing',      label:"Not chasing a loss"},
    {id:'tip-stake',        label:"Same stake as own picks"},
  ];

  const thead='<table style="width:100%;font-size:14px;border-collapse:collapse;">'
    +'<thead><tr>'
    +'<th style="text-align:left;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">Check</th>'
    +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">Yes</th>'
    +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">SR%</th>'
    +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">ROI</th>'
    +'<th style="text-align:right;font-family:var(--font);font-size:11px;color:var(--mut);text-transform:uppercase;letter-spacing:.07em;padding:0 0 7px;border-bottom:1px solid var(--bdr);">No ROI</th>'
    +'</tr></thead><tbody>';

  const rows=tipQuestions.map(function(q){
    const answered=tipBets.filter(function(b){return b.checklistAnswers[q.id]!=null;});
    if(!answered.length)return'';
    const yes=answered.filter(function(b){return b.checklistAnswers[q.id]==='yes';});
    const no=answered.filter(function(b){return b.checklistAnswers[q.id]==='no';});
    const ys=tipStats(yes),ns=tipStats(no);
    return'<tr>'
      +'<td style="padding:7px 0 7px;border-bottom:1px solid var(--bdr);font-size:13px;max-width:130px;line-height:1.3;">'+q.label+'</td>'
      +'<td style="font-family:var(--font);text-align:right;padding:7px 0;border-bottom:1px solid var(--bdr);color:var(--mut);">'+(ys?ys.n:'—')+'</td>'
      +'<td style="font-family:var(--font);text-align:right;padding:7px 0;border-bottom:1px solid var(--bdr);">'+(ys?ys.sr.toFixed(0)+'%':'—')+'</td>'
      +'<td style="font-family:var(--font);text-align:right;padding:7px 0;border-bottom:1px solid var(--bdr);color:'+(ys?(ys.roi>=0?'var(--grn)':'var(--red)'):'var(--mut)')+';">'+(ys?Math.round(ys.roi)+'%':'—')+'</td>'
      +'<td style="font-family:var(--font);text-align:right;padding:7px 0;border-bottom:1px solid var(--bdr);color:'+(ns?(ns.roi>=0?'var(--grn)':'var(--red)'):'var(--mut)')+';">'+(ns?Math.round(ns.roi)+'%':'—')+'</td>'
    +'</tr>';
  }).join('');

  el.innerHTML=thead+rows+'</tbody></table>'
    +'<div style="font-size:13px;color:var(--mut);margin-top:8px;line-height:1.6;">Each row compares ROI when you answered Yes vs No on that check. A big gap means that discipline check matters.</div>';
}

// ─── CMD TAB ROUTER ───
function cTab(id,btn){document.querySelectorAll('.cpane').forEach(p=>p.classList.remove('on'));document.querySelectorAll('.ctab').forEach(b=>b.classList.remove('on'));document.getElementById('cp-'+id).classList.add('on');btn.classList.add('on');if(id==='hist')renderHist();if(id==='stats')renderStats();if(id==='rules')renderCmdRules();if(id==='set'){loadApiKeyField();loadStartBankField();loadRacingCredsFields();loadAILimitField();renderSettingsSources();loadDisplayNameField();}
  if(id==='cards'){rcInit();}}

// ─── EDIT MODAL ───
function openEM(id){
  const b=D.bets.find(x=>x.id===id);if(!b)return;
  _openModal(b,'real');
}
function openVEM(id){
  const vb=getVBank();const b=vb.bets.find(x=>x.id===id);if(!b)return;
  _openModal(b,'virt');
}
function _openModal(b,type){
  if(document.body.classList.contains('ui-new')){_nuOpenBetEdit(b,type);return;}
  const isPending=!b.result||b.result==='pending';
  document.getElementById('emid').value=b.id;
  document.getElementById('emtype').value=type;
  const lbl=document.getElementById('em-type-lbl');
  if(lbl){lbl.textContent=type==='virt'?'Virtual Bet':'Real Bet';lbl.style.color=type==='virt'?'#fb923c':'var(--mut)';}
  document.getElementById('emttl').textContent=b.horse;
  const os=b.oddsDisplay||(b.odds||'—');
  document.getElementById('emsub').textContent=fdate(b.date)+(b.track?' · '+b.track:'')+(b.time?' · '+clock24(b.time,b.track):'')+' · '+os+' · '+fp(b.stake);
  const ff=document.getElementById('em-full-fields');
  if(ff)ff.style.display='block';
  document.getElementById('em-horse').value=b.horse||'';
  document.getElementById('em-track').value=b.track||'';
  document.getElementById('em-time').value=clock24(b.time,b.track);
  document.getElementById('em-odds').value=b.oddsDisplay||b.odds||'';
  document.getElementById('em-stake').value=b.stake||'';
  document.getElementById('em-type-sel').value=b.betType||'win';
  document.getElementById('em-jockey').value=b.jockey||'';
  document.getElementById('em-trainer').value=b.trainer||'';
  populateSourceDropdowns();
  const srcSel=document.getElementById('em-source'),src=b.source||'Own Form Study';
  srcSel.value=src;
  // A source since removed from Settings would leave this blank and be wiped on save
  if(srcSel.value!==src){srcSel.add(new Option(src,src));srcSel.value=src;}
  document.getElementById('em-prenotes').value=b.notes||'';
  document.getElementById('emres').value=b.result||'pending';
  document.getElementById('emret').value=b.returns||'';
  document.getElementById('emnotes').value=b.postNotes||'';
  const fpEl=document.getElementById('em-finish-pos');if(fpEl)fpEl.value=b.finishPosition||'';
  _mdlShowBetExplanation(b,type);
  const scr=document.getElementById('emod');scr.style.display='block';scr.scrollTop=0;
}

// "Why The Model Picked This" — only for virtual bets the shortlister model
// placed itself (source='Model'), linked back to its own ratings/chances via
// shortlister_race_id/shortlister_cloth already stored on the bet row.
async function _mdlShowBetExplanation(b,type){
  const sec=document.getElementById('em-model-explain');
  if(!sec)return;
  const isModelBet=type==='virt'&&/model/i.test(b.source||'')&&b.shortlisterRaceId&&b.shortlisterCloth!=null;
  // Only accounts with the model can see its reasons; others get its bets alone
  if(!isModelBet||!MODEL_OWNER_IDS.includes(SUPA_USER_ID)){sec.style.display='none';return;}
  sec.style.display='block';
  const bodyEl=document.getElementById('em-model-explain-body');
  if(bodyEl)bodyEl.textContent='Loading…';
  try{
    const hdrs={'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'};
    const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-bet-explanation',{method:'POST',headers:hdrs,
      body:JSON.stringify({race_id:b.shortlisterRaceId,cloth:b.shortlisterCloth})});
    const data=await resp.json().catch(function(){return{found:false};});
    // The modal may have been closed/reopened on a different bet while this
    // was in flight — bail if we're no longer looking at the same one.
    if(document.getElementById('emid').value!==b.id)return;
    if(bodyEl)bodyEl.innerHTML=_mdlBetExplanationHtml(b,data);
  }catch(e){
    if(bodyEl)bodyEl.textContent='Could not load — try again.';
  }
}

function _mdlBetExplanationHtml(b,data){
  if(!data||!data.found)return'<div style="color:var(--mut);font-size:13px;">No explanation data found for this bet.</div>';
  const pct=function(v){return v==null?'—':Math.round(v*100)+'%';};
  const evPct=b.ev!=null?Math.round(b.ev*100):null;
  const evColor=(b.ev!=null&&typeof _rcEvColor3==='function')?_rcEvColor3(b.ev):'var(--txt)';
  // Fair price = what the price would need to be for the model's own chance
  // to break even (1/chance) — the actual yardstick for "was this worth
  // backing": if the price on offer is bigger than fair, there's value.
  const fairDec=data.model_chance?1/data.model_chance:null;
  const fairFrac=(fairDec!=null&&typeof _rcFrac==='function')?_rcFrac(fairDec):null;
  const backedAt=b.oddsDisplay||b.odds||'—';

  // Plain-English verdict first. The model backs bets for two different
  // reasons (see shortlister.contenders): either the market is genuinely
  // underpricing it (value_flag=true), or it's simply the model's own
  // top-rated runner in the race, backed as long as the price isn't too
  // far below what the model thinks is fair (value_flag=false, EV can even
  // be slightly negative). Without spelling out which one applies, a
  // negative-EV pick reads like a bug rather than a deliberate rule.
  let verdict;
  if(data.value_flag){
    verdict='The market was underpricing this — backed for <strong>value</strong>.';
  }else if(evPct!=null&&evPct<0){
    verdict='Not a value pick — this is the Puzzler\'s own <strong>top-rated runner</strong> in the race, backed as a banker since the price wasn\'t too far below fair.';
  }else{
    verdict='The Puzzler\'s own <strong>top-rated runner</strong> in the race.';
  }

  if(document.body.classList.contains('ui-new')){
    const row=function(l,x){return x?'<div class="nu-em-why-row"><span>'+l+'</span><strong>'+x+'</strong></div>':'';};
    return '<p>'+verdict+'</p>'
      +row('Puzzler’s chance',pct(data.model_chance))+row('Market’s chance',pct(data.market_chance))+row('Fair price',fairFrac)
      +row('Expected return',evPct!=null?(evPct>=0?'+':'')+evPct+'%':'')
      +row('Official rating',data.official_rating)+row('Best RPR',data.rpr_best)+row('Last RPR',data.rpr_last)+row('Topspeed',data.topspeed);
  }

  const chip=function(label,val,color){
    return '<div style="flex:1 1 72px;min-width:72px;text-align:center;padding:7px 4px;border-radius:8px;background:var(--sur2);border:1px solid var(--bdr);">'
      +'<div style="font-size:9px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--mut);margin-bottom:2px;">'+label+'</div>'
      +'<div style="font-family:var(--font);font-size:15px;font-weight:800;color:'+(color||'var(--txt)')+';">'+val+'</div>'
    +'</div>';
  };
  const chips='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">'
    +chip('Puzzler',pct(data.model_chance))
    +chip('Market',pct(data.market_chance))
    +(fairFrac?chip('Fair Price',fairFrac):'')
    +chip('Backed At',backedAt)
    +(evPct!=null?chip('EV',(evPct>=0?'+':'')+evPct+'%',evColor):'')
  +'</div>';

  const ratingParts=[
    data.official_rating!=null?'OR '+data.official_rating:null,
    data.rpr_best!=null?'RPR '+data.rpr_best+' (best)':null,
    data.rpr_last!=null?'RPR '+data.rpr_last+' (last)':null,
    data.topspeed!=null?'Topspeed '+data.topspeed:null,
  ].filter(Boolean);

  return '<div style="font-size:13px;color:var(--txt);line-height:1.5;">'+verdict+'</div>'
    +chips
    +(ratingParts.length?'<div style="margin-top:10px;color:var(--mut);font-size:12px;">'+ratingParts.join(' · ')+'</div>':'');
}
// ── Edit a bet, new design ──
// Drawn into #emod with the classic form's ids, so saveEM, delBetEM,
// onEditResChange and _mdlShowBetExplanation work on either. Laid out like the
// slip you log a bet on (_nuRenderLogbetOverlay): the money in one yellow card,
// then the result, with everything else behind "Change" and "Add detail".
function _nuOpenBetEdit(b,type){
  const virt=type==='virt',scr=document.getElementById('emod');
  const v=function(x){return _rcEsc(x==null?'':x);};
  const field=function(id,label,value,attrs){return'<div class="nu-auth-field"><label class="nu-auth-label" for="'+id+'">'+label+'</label><input id="'+id+'" class="nu-auth-input" type="text" autocomplete="off" value="'+v(value)+'" '+(attrs||'')+'></div>';};
  const money=function(id,label,value,attrs){return'<div class="nu-auth-field"><label class="nu-auth-label" for="'+id+'">'+label+'</label><div class="nu-lbo-money"><input id="'+id+'" class="nu-auth-input" type="number" inputmode="decimal" min="0" value="'+v(value)+'" '+attrs+'></div></div>';};
  const area=function(id,label,value){return'<div class="nu-auth-field"><label class="nu-auth-label" for="'+id+'">'+label+'</label><textarea id="'+id+'" class="nu-auth-textarea" placeholder="Optional">'+v(value)+'</textarea></div>';};
  const chips=function(id,label,opts,sel){return'<div role="group" aria-label="'+label+'"><div class="nu-auth-label">'+label+'</div><div class="nu-lbo-chiprow">'+opts.map(function(o){
    return'<button type="button" class="nu-auth-chip'+(o[0]===sel?' on':'')+'" aria-pressed="'+(o[0]===sel)+'" data-for="'+id+'" data-value="'+v(o[0])+'" onclick="_nuEmPick(this)">'+v(o[1])+'</button>';
  }).join('')+'</div><input type="hidden" id="'+id+'" value="'+v(sel)+'"></div>';};
  const src=b.source||'Own Form Study';
  const saved=((D.settings&&D.settings.sources)||[]).map(function(s){return typeof s==='object'?s.label:s;});
  const sources=[...new Set(['Own Form Study'].concat(canSeeModel()?['Model']:[],saved.filter(function(s){return s!=='The Puzzler'&&!/^own form study$/i.test(s);}),src))].filter(Boolean);
  const day=b.date?new Date(b.date+'T12:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}):'';
  const gaps=_nuBetGaps(b,virt),odds=String(b.oddsDisplay||b.odds||'');
  const frac=/^\d+(\.\d+)?$/.test(odds)&&fo(odds)>1?_rcFrac(fo(odds)):'';
  scr.classList.add('nu-betform');
  scr.innerHTML='<input type="hidden" id="emid" value="'+v(b.id)+'"><input type="hidden" id="emtype" value="'+type+'">'
    +'<div class="nu-lbo-screen nu-slip"><div class="nu-lbo-wrap">'
      +'<div class="nu-lbo-topbar"><button class="nu-auth-back" onclick="closeEM()" aria-label="Cancel, close without saving">'+_NU_BF_BACK+'Cancel</button>'
        +'<span class="nu-lbo-badge '+(virt?'virt':'real')+'">'+(virt?'Virtual':'Real money')+'</span></div>'
      +'<div class="nu-slip-head">'+betSilkImg(b)+'<div><h1>'+v(b.horse||'Bet')+'</h1><p class="nu-lbo-sub">'+v([[clock24(b.time,b.track),b.track].filter(Boolean).join(' '),day].filter(Boolean).join(', '))+'</p></div>'
        +'<button type="button" id="nu-em-change" class="nu-slip-change" aria-expanded="false" aria-controls="nu-em-race" aria-label="Change race details" onclick="_nuLboToggle(this,\'nu-em-race\')">Change</button></div>'
      +(gaps.length?'<div class="nu-em-gap">Your stats need the '+_nuListWords(gaps)+' for this bet.</div>':'')
      +'<div id="nu-em-race" class="nu-lbo-fold" style="display:none;">'+field('em-horse','Horse',b.horse)
        +'<div class="nu-lbo-grid2">'+field('em-track','Track',b.track)+field('em-time','Time',clock24(b.time,b.track))+field('em-jockey','Jockey',b.jockey)+field('em-trainer','Trainer',b.trainer)+'</div></div>'
      +'<div class="nu-slip-card">'
        +'<div class="nu-lbo-grid2">'+field('em-odds','Price taken'+(frac?' <span>about '+frac+'</span>':''),gaps.includes('odds')?'':odds,'placeholder="5/1" oninput="onEditResChange();_nuEmSync()"')
          +money('em-stake','Stake',b.stake||'','step="0.5" oninput="onEditResChange();_nuEmSync()"')+'</div>'
        +'<div><div role="group" aria-label="Bet type" class="nu-slip-seg">'+[['win','Win'],['ew','Each way'],['place','Place']].map(function(o){
          const on=o[0]===(b.betType||'win');
          return'<button type="button" class="nu-slip-seg-btn'+(on?' on':'')+'" aria-pressed="'+on+'" data-for="em-type-sel" data-value="'+o[0]+'" onclick="_nuEmPick(this)">'+o[1]+'</button>';
        }).join('')+'</div><input type="hidden" id="em-type-sel" value="'+v(b.betType||'win')+'"></div>'
        +'<div class="nu-slip-ret"><span id="nu-em-profit"></span><strong id="nu-em-ret"></strong></div>'
      +'</div>'
      +'<div class="nu-em-res">'+chips('emres','How did it go?',[['pending','Not run yet'],['win','Won'],['place','Placed'],['loss','Lost'],['void','Void'],['nr','Non-runner']],b.result==='unplaced'?'loss':b.result||'pending')+'</div>'
      +'<div id="nu-em-settled" class="nu-lbo-grid2">'+money('emret','Returns',b.returns||'','step="0.01" placeholder="0.00" oninput="_nuEmSync()"')
        +field('em-finish-pos','Finished',b.finishPosition||'','inputmode="numeric" placeholder="2"').replace('type="text"','type="number" min="1"')+'</div>'
      +'<button type="button" id="nu-em-more-btn" class="nu-slip-more" aria-expanded="false" aria-controls="nu-em-more" onclick="_nuLboToggle(this,\'nu-em-more\')"><span><b>Add detail</b><span id="nu-em-more-sum"></span></span><span aria-hidden="true" class="nu-slip-chev">›</span></button>'
      +'<div id="nu-em-more" class="nu-lbo-fold" style="display:none;">'
        +'<div id="em-model-explain" style="display:none;"><div class="nu-auth-label">Why the Puzzler picked this</div><div id="em-model-explain-body"></div></div>'
        +chips('em-source','Whose pick is it?',sources.map(function(s){return[s,s==='Own Form Study'?'Mine':srcName(s)];}),src)
        +area('em-prenotes','Why this horse?',b.notes)
        +area('emnotes','What happened?',b.postNotes)
      +'</div>'
      +'<button class="nu-em-delete" onclick="delBetEM()">Delete this bet</button>'
    +'</div></div>'
    +'<div class="nu-bf-foot"><div class="nu-bf-foot-in"><div id="nu-em-err" role="alert"></div><button class="nu-btn nu-btn-solid-accent" onclick="_nuEmSave()">Save changes</button></div></div>';
  gaps.forEach(function(g){
    const el=document.getElementById('em-'+g);
    if(el.type==='hidden')el.parentElement.classList.add('nu-em-need');else el.classList.add('nu-em-need');
  });
  // Missing details that are folded away: open the part they're in
  if(gaps.some(function(g){return['track','jockey','trainer'].includes(g);}))document.getElementById('nu-em-change').click();
  if(gaps.includes('source'))document.getElementById('nu-em-more-btn').click();
  scr.querySelectorAll('#nu-em-more textarea').forEach(function(t){t.addEventListener('input',_nuEmSum);});
  _mdlShowBetExplanation(b,type);
  _nuEmSync();
  scr.style.display='block';scr.scrollTop=0;
}
function _nuEmPick(btn){
  const id=btn.dataset.for;
  document.getElementById(id).value=btn.dataset.value;
  btn.parentElement.querySelectorAll('button').forEach(function(c){c.classList.toggle('on',c===btn);c.setAttribute('aria-pressed',c===btn);});
  if(id!=='em-source')onEditResChange();
  _nuEmSync();
}
function _nuEmSync(){
  const g=function(id){return document.getElementById(id).value;};
  const res=g('emres'),ran=['win','place','loss'].includes(res),stake=parseFloat(g('em-stake'))||0;
  document.getElementById('nu-em-settled').style.display=ran?'':'none';
  // Placing pays nothing on a win bet, so it isn't offered there
  document.querySelector('#emod [data-for="emres"][data-value="place"]').style.display=g('em-type-sel')==='win'&&res!=='place'?'none':'';
  // The card's bottom line: what it would pay, then what it did
  const bt=g('em-type-sel'),ret=parseFloat(g('emret'))||0,p=ret-stake,od=fo(g('em-odds').trim());
  const back=res==='void'||res==='nr';
  document.getElementById('nu-em-profit').textContent=ran?'Returned, '+(p<0?'down '+fp(-p):p>0?'up '+fp(p):'level')+(bt==='ew'&&stake?', '+fp(stake/2)+' each way':'')
    :back?'Stake back':bt==='place'?'Returns if it places':'Returns if it wins';
  document.getElementById('nu-em-ret').textContent=_nuLboCash(ran?ret:back?stake:stake>0&&od>1?calcReturns(bt==='place'?'place':'win',stake,od,bt,''):0);
  _nuEmSum();
  document.querySelector('#nu-em-err').textContent='';
}
// What's inside "Add detail", so it needn't be opened to check
function _nuEmSum(){
  const g=function(id){return document.getElementById(id).value.trim();};
  const src=g('em-source'),bits=[src==='Own Form Study'?'Mine':srcName(src)];
  if(document.getElementById('em-model-explain').style.display!=='none')bits.push('why it was picked');
  if(g('em-prenotes'))bits.push('reason added');
  if(g('emnotes'))bits.push('review added');
  if(bits.length<2)bits.push('no notes yet');
  document.getElementById('nu-em-more-sum').textContent=bits.join(' · ');
}
function _nuEmSave(){
  const g=function(id){return document.getElementById(id).value.trim();};
  const stop=function(msg,id){
    document.querySelector('#nu-em-err').textContent=msg;
    if(id==='em-horse'&&document.getElementById('nu-em-race').style.display==='none')document.getElementById('nu-em-change').click();
    document.getElementById(id).focus();
  };
  if(!(parseFloat(g('em-stake'))>0))return stop('Enter your stake.','em-stake');
  if(!g('em-horse'))return stop('Enter a horse name.','em-horse');
  if(['win','place'].includes(g('emres'))&&!(parseFloat(g('emret'))>0)&&!(fo(g('em-odds'))>1))return stop('Enter the odds, or what it returned.','em-odds');
  saveEM();
}

function closeEM(){
  document.getElementById('emod').style.display='none';
}
function saveEM(){
  const id=document.getElementById('emid').value;
  const isVirt=document.getElementById('emtype').value==='virt';
  const odRaw=document.getElementById('em-odds').value.trim();
  const od=fo(odRaw);
  const newStake=parseFloat(document.getElementById('em-stake').value)||0;
  const bt=document.getElementById('em-type-sel').value;
  const newRes=document.getElementById('emres').value;
  const newRet=parseFloat(document.getElementById('emret').value)||calcReturns(newRes,newStake||1,od||2,bt,'');
  const postNotes=document.getElementById('emnotes').value.trim();
  const horse=document.getElementById('em-horse').value.trim();
  const track=document.getElementById('em-track').value.trim();
  const time=document.getElementById('em-time').value.trim();
  const jockey=document.getElementById('em-jockey').value.trim();
  const trainer=document.getElementById('em-trainer').value.trim();
  const source=document.getElementById('em-source').value;
  const preNotes=document.getElementById('em-prenotes').value.trim();
  if(isVirt){
    const vb=getVBank();const b=vb.bets.find(x=>x.id===id);if(!b)return;
    const oldPending=!b.result||b.result==='pending';
    const oldStake=parseFloat(b.stake)||0;
    const oldReturnsV=parseFloat(b.returns)||0;
    // Step 1: fully reverse the current bank impact of this bet
    if(oldPending){
      // Pending: stake was deducted at logging, no returns applied — unless
      // this is a model bet, which was never pre-deducted (see _vbWasPreDeducted)
      if(_vbWasPreDeducted(b)) vb.current=parseFloat((vb.current+oldStake).toFixed(2));
    } else if(b.result!=='nr'&&b.result!=='void'){
      // Settled: stake was deducted, returns were added
      vb.current=parseFloat((vb.current+oldStake-oldReturnsV).toFixed(2));
    }
    // Step 2: update bet fields
    if(horse)b.horse=horse;b.track=track;b.time=time;if(od>=1){b.odds=od;b.oddsDisplay=odRaw;}
    if(newStake>0)b.stake=newStake;b.betType=bt;b.jockey=jockey;b.trainer=trainer;b.source=source;b.notes=preNotes;
    b.result=newRes;b.returns=newRet;b.postNotes=postNotes;
    const _fpElV=document.getElementById('em-finish-pos');
    if(_fpElV)b.finishPosition=_fpElV.value?parseInt(_fpElV.value)||null:null;
    const finalStake=parseFloat(b.stake)||0;
    // Step 3: apply new bank impact
    if(!newRes||newRes==='pending'){
      // Still pending: deduct stake — unless this is a model bet (never pre-deducted)
      if(_vbWasPreDeducted(b)) vb.current=parseFloat((vb.current-finalStake).toFixed(2));
    } else if(newRes!=='nr'&&newRes!=='void'){
      // Settled win/place/loss: deduct stake, add returns
      vb.current=parseFloat((vb.current-finalStake+newRet).toFixed(2));
    }
    // NR/void: returns = stake so net bank impact is zero (nothing to do)
    updHdr();save();closeEM();renderToday();renderVBMini();
    renderStats();renderHist();
    return;
  }
  const idx=D.bets.findIndex(x=>x.id===id);if(idx===-1)return;
  const b=D.bets[idx];
  const oldResult=b.result,oldReturns=b.returns;
  if(horse)b.horse=horse;b.track=track;b.time=time;if(od>=1){b.odds=od;b.oddsDisplay=odRaw;}
  if(newStake>0)b.stake=newStake;b.betType=bt;b.jockey=jockey;b.trainer=trainer;b.source=source;b.notes=preNotes;
  b.result=newRes;b.returns=newRet;b.postNotes=postNotes;
  const _fpEl=document.getElementById('em-finish-pos');
  if(_fpEl)b.finishPosition=_fpEl.value?parseInt(_fpEl.value)||null:null;
  applyBankDelta(b,oldResult,oldReturns);
  updHdr();save();closeEM();renderToday();
  renderStats();renderHist();
}
function delBetEM(){
  if(!confirm('Delete this bet permanently?'))return;
  const id=document.getElementById('emid').value;
  const isVirt=document.getElementById('emtype').value==='virt';
  if(isVirt){
    const vb=getVBank();
    const bet=vb.bets.find(x=>x.id===id);
    if(bet){
      const isPending=!bet.result||bet.result==='pending';
      const outlay=ewOutlay(bet);
      if(isPending){
        // Stake was pre-deducted on log — restore it. Unless this is a
        // model bet, which was never pre-deducted (see _vbWasPreDeducted).
        if(_vbWasPreDeducted(bet)) vb.current=parseFloat(((vb.current||0)+outlay).toFixed(2));
      } else if(bet.result!=='nr'&&bet.result!=='void'){
        // Settled — reverse the P&L
        const betPnl=(parseFloat(bet.returns)||0)-outlay;
        vb.current=parseFloat(((vb.current||0)-betPnl).toFixed(2));
      }
    }
    vb.bets=vb.bets.filter(x=>x.id!==id);
  } else {
    const bet=D.bets.find(x=>x.id===id);
    if(bet){
      const isPending=!bet.result||bet.result==='pending';
      if(isPending&&bet.betBanked){
        // Stake was pre-deducted — restore it
        const outlay=ewOutlay(bet);
        D.bank.current=parseFloat(((D.bank.current||0)+outlay).toFixed(2));
      } else if(bet.betBanked&&bet.result&&bet.result!=='pending'&&bet.result!=='nr'&&bet.result!=='void'){
        // Settled — reverse the P&L
        const outlay=ewOutlay(bet);
        const betPnl=(parseFloat(bet.returns)||0)-outlay;
        D.bank.current=parseFloat(((D.bank.current||0)-betPnl).toFixed(2));
      }
    }
    D.bets=D.bets.filter(x=>x.id!==id);
  }
  updHdr();save();closeEM();renderVBMini();
  renderStats();renderHist();
}

