// ─── UTILS ─── formatting, odds, returns

function fmt(n){const v=parseFloat(n)||0;return(v>=0?'+':'-')+'£'+Math.abs(v).toFixed(2);}
// An official rating as a number, or '' when there isn't one. Racecards show a
// dash for horses with no rating in that race.
function orNumber(v){const s=String(v==null?'':v).trim();return /^\d{1,3}$/.test(s)&&+s>0?String(+s):'';}
// Adds ordinal suffix to a position number: 1→1st, 2→2nd, 3→3rd, 4→4th etc.
// Handles numeric strings and passes through non-numeric values (e.g. "PU", "F", "—") unchanged.
function ordinal(pos){
  if(!pos&&pos!==0)return pos;
  const s=String(pos).trim();
  const n=parseInt(s,10);
  if(isNaN(n)||String(n)!==s)return s; // non-numeric — return as-is
  const mod100=n%100;
  const mod10=n%10;
  if(mod100>=11&&mod100<=13)return n+'th';
  if(mod10===1)return n+'st';
  if(mod10===2)return n+'nd';
  if(mod10===3)return n+'rd';
  return n+'th';
}
// Ensures a space between jockey name and apprentice claim e.g. "J.Smith(5)" → "J.Smith (5)"
function fmtJockey(j){return(j||'—').replace(/([a-zA-Z])\(/g,'$1 (');}
// Converts a decimal beaten-distance (racing API 'btn' convention, in lengths) into
// racing shorthand below 1 length, and "N 1/4/1/2/3/4 lengths" at and above it.
// Non-numeric input (already-formatted text, "dist", etc.) passes through unchanged.
// Normalises free-text beaten-distance input (fractions like "1/2", mixed
// numbers like "1 3/4" or the same with a missing space "13/4", a trailing
// "l"/"lengths" suffix, leading-dot or trailing-.0 decimals, and the special
// terms Head/Neck/Short Head/Nose) into the plain decimal string
// formatBeatenDistance() expects — however it's typed, it's stored one way.
function _bdFmtNum(f){
  if(f===Math.trunc(f))return String(f);
  return String(Math.round(f*100)/100);
}
function normBeatenDistance(raw){
  if(raw==null)return'';
  let s=String(raw).trim();
  if(!s)return'';
  const low=s.toLowerCase();
  const SPECIAL={'head':0.2,'neck':0.3,'short head':0.1,'short-head':0.1,'shorthead':0.1,'nose':0.05,'dead-heat':0,'dead heat':0};
  if(SPECIAL[low]!=null)return _bdFmtNum(SPECIAL[low]);
  // strip a trailing lengths/length/'l' suffix, e.g. "2l", "2 lengths"
  s=s.replace(/\s*(lengths?|l)\s*$/i,'').trim();
  // mixed number with space: "1 3/4"
  let m=s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if(m){
    const whole=parseInt(m[1],10),num=parseInt(m[2],10),den=parseInt(m[3],10);
    return den?_bdFmtNum(whole+num/den):s;
  }
  // plain fraction, with or without a missing space (e.g. "1/2", "13/4")
  m=s.match(/^(\d+)\/(\d+)$/);
  if(m){
    const num=parseInt(m[1],10),den=parseInt(m[2],10);
    if(!den)return s;
    if(num<den)return _bdFmtNum(num/den);
    // looks like a missing-space mixed number (e.g. "13/4" meaning "1 3/4")
    const whole=Math.floor(num/10),fracNum=num%10;
    if(whole&&fracNum<den)return _bdFmtNum(whole+fracNum/den);
    return _bdFmtNum(num/den);
  }
  const f=parseFloat(s);
  return isNaN(f)?s:_bdFmtNum(f);
}
function formatBeatenDistance(v){
  if(v===null||v===undefined||v==='')return '';
  const n=parseFloat(v);
  if(isNaN(n))return v;
  if(n===0)return 'dead-heat';
  if(n===0.05)return 'nose';
  if(n===0.1)return 'short-head';
  if(n===0.2)return 'head';
  if(n===0.3)return 'neck';
  const whole=Math.floor(n);
  const frac=Math.round((n-whole)*4)/4;
  const fracLbl=frac===0.75?'3/4':frac===0.5?'1/2':frac===0.25?'1/4':'';
  const numLbl=whole>0?(whole+(fracLbl?' '+fracLbl:'')):fracLbl;
  return (numLbl||String(n))+' '+(n>1?'lengths':'length');
}
function fp(n){return'£'+(parseFloat(n)||0).toFixed(2);}
// Converts a stored YYYY-MM-DD date string to DD-MM-YYYY for display
function fdate(d){if(!d)return d;const p=String(d).split('-');return p.length===3?p[2]+'-'+p[1]+'-'+p[0]:d;}

function fo(s){if(!s)return 0;s=String(s).trim().toUpperCase().replace(/\s/g,'');if(s==='EVS'||s==='EVENS'||s==='1/1')return 2;const m=s.match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/);if(m){const n=parseFloat(m[1]),d=parseFloat(m[2]);return d>0?parseFloat((n/d+1).toFixed(4)):0;}const n=parseFloat(s);return isNaN(n)?0:n;}
function dOdds(s){return s?s:'—';}

// Snaps a decimal odds value to the nearest realistic bookmaker fraction,
// e.g. 4.33 → "10/3". Shared by racecards.js (_rcFrac) and model.js
// (_mdlFrac) — both used to keep their own copy of this exact table.
const _RC_FR=[[1,5],[2,9],[1,4],[2,7],[1,3],[4,11],[2,5],[4,9],[1,2],[8,15],[4,7],[8,13],[4,6],[8,11],[4,5],[5,6],[10,11],[1,1],[11,10],[6,5],[5,4],[11,8],[6,4],[13,8],[7,4],[15,8],[2,1],[9,4],[5,2],[11,4],[3,1],[10,3],[7,2],[4,1],[9,2],[5,1],[11,2],[6,1],[13,2],[7,1],[15,2],[8,1],[9,1],[10,1],[11,1],[12,1],[14,1],[16,1],[20,1],[25,1],[33,1],[40,1],[50,1],[66,1],[100,1]];
function _rcFrac(dec){
  if(dec==null||isNaN(dec))return'—';
  let best=_RC_FR[0];
  _RC_FR.forEach(function(f){if(Math.abs(1+f[0]/f[1]-dec)<Math.abs(1+best[0]/best[1]-dec))best=f;});
  return best[0]===best[1]?'evens':best[0]+'/'+best[1];
}

// Result codes for a horse that ran but didn't finish (or was disqualified) —
// the bet is a loser. Anything not listed, including NR and void codes, returns
// false so an unfamiliar code leaves a bet pending rather than guessing.
const _NON_FINISH_CODES=new Set(['PU','P','F','UR','U','BD','B','RO','SU','S','CO','C','REF','R','RR','LFT','L','DSQ','D','DNF']);
function isNonFinisher(pos){
  return _NON_FINISH_CODES.has(String(pos==null?'':pos).trim().toUpperCase());
}
function pnl(b){if(!b.result||b.result==='pending')return null;if(b.result==='void'||b.result==='nr')return 0;const outlay=parseFloat(b.stake)||0;return(parseFloat(b.returns)||0)-outlay;}

function flash(id){const el=document.getElementById(id);if(!el)return;el.classList.add('show');setTimeout(()=>el.classList.remove('show'),3500);}

function decToFrac(dec){
  dec=parseFloat(dec);if(!dec||dec<1.01)return'—';
  const n=dec-1;
  // find common fractions
  const fracs=[[1,10],[2,10],[3,10],[4,10],[1,5],[2,9],[1,4],[3,10],[2,7],[1,3],[2,5],[1,2],[4,7],[8,13],[4,6],[8,11],[4,5],[5,6],[10,11],[1,1],[6,5],[5,4],[11,8],[6,4],[13,8],[7,4],[15,8],[2,1],[9,4],[5,2],[11,4],[3,1],[10,3],[7,2],[4,1],[9,2],[5,1],[11,2],[6,1],[7,1],[8,1],[9,1],[10,1],[11,1],[12,1],[14,1],[16,1],[20,1],[25,1],[33,1],[40,1],[50,1],[66,1],[100,1]];
  let best=null,bestDiff=999;
  for(const[a,b]of fracs){const d=a/b+1;const diff=Math.abs(d-dec);if(diff<bestDiff){bestDiff=diff;best=[a,b];}}
  if(best&&bestDiff<0.06)return best[0]+'/'+best[1];
  // fallback: snap to nearest clean fraction using common denominators only
  const cleanDens=[1,2,4,5,8,10];
  let fb=null,fbErr=999;
  for(const d of cleanDens){const num=Math.round(n*d);if(num<=0)continue;const err=Math.abs(n-num/d);if(err<fbErr){fbErr=err;fb=num+'/'+d;}}
  // simplify
  if(fb){const[a,b]=fb.split('/').map(Number);const gcd=(x,y)=>y?gcd(y,x%y):x;const g=gcd(a,b);const sn=a/g,sd=b/g;if(sn===1&&sd===1)return'Evs';return sn+'/'+sd;}
  return Math.round(n)+'/1';
}

function calcReturns(result,stake,odDec,betType,ewTerms){
  // For EW bets stake = total outlay (both legs); per-leg = stake/2
  stake=parseFloat(stake)||0; odDec=parseFloat(odDec)||0;
  if(!stake||!odDec)return 0;
  if(result==='win'){
    if(betType==='ew'){
      const leg=stake/2;
      let frac=0.25;const m=(ewTerms||'').match(/1\/(\d+)/);if(m)frac=1/parseInt(m[1]);
      return parseFloat((leg*odDec + leg*(frac*(odDec-1)+1)).toFixed(2));
    }
    return parseFloat((stake*odDec).toFixed(2));
  }
  if(result==='place'){
    if(betType==='ew'){
      const leg=stake/2;
      let frac=0.25;const m=(ewTerms||'').match(/1\/(\d+)/);if(m)frac=1/parseInt(m[1]);
      return parseFloat((leg*(frac*(odDec-1)+1)).toFixed(2));
    }
    if(betType==='place')return parseFloat((stake*odDec).toFixed(2));
    return 0;
  }
  if(result==='loss')return 0;
  if(result==='void'||result==='nr')return stake;
  return 0;
}

function ewOutlay(bet){
  // stake is now stored as total outlay for EW — no multiplier needed
  return parseFloat(bet.stake)||0;
}
// Virtual bets logged through the app (Log a Virtual Bet, racecard "R"/"V"
// buttons) have their stake pulled out of the virtual bank immediately on
// logging, before the result is known — every pending-bet bank calculation
// below assumes that already happened. The shortlister model's own bets
// are inserted directly into public.bets by a DB function and never go
// through that logging flow, so their stake is never pre-deducted — the
// bank only moves once, at settlement. Treating them the same as a
// manually-logged pending bet double-counts the stake and leaves the
// virtual bank short by however much is currently staked on model bets.
function _vbWasPreDeducted(b){return !/model/i.test(b.source||'');}
// On screen the model is "the Puzzler" (30 Dec 2026). Bets and settings still
// store 'Model', so nothing saved had to change: show a source with srcName.
function srcName(s){return s==='Model'?'The Puzzler':s;}
function pzNote(t){return String(t||'').replace(/\bthe model\b/g,'the Puzzler').replace(/\bThe model\b/g,'The Puzzler').replace(/^Model\b/,'The Puzzler');}
// A bet the shortlister model placed itself. Those are always virtual and carry
// a link to its race analysis. Source alone isn't enough: "Model" can also be
// picked as the source of a bet you log yourself, and that's still your bet.
function isModelPlacedBet(b,isVirtual){return !!(isVirtual&&b.shortlisterRaceId);}
function applyBankDelta(bet,oldResult,oldReturns){
  // Accounting model:
  //   betBanked=true  + pending   → stake was pre-deducted on log (new model)
  //   betBanked=true  + settled   → full P&L applied
  //   betBanked=false + pending   → nothing deducted yet (legacy bets before this change)
  //   betBanked=false + settled   → shouldn't happen in practice
  if(!D.bank||typeof D.bank!=='object')D.bank={start:0,current:0};
  const oldPending=!oldResult||oldResult==='pending';

  // ── Reverse previous bank impact ──
  if(bet.betBanked&&!oldPending){
    // Was settled: reverse the P&L that was applied at settlement
    const oldOutlay=ewOutlay(bet);
    const oldPnl=(parseFloat(oldReturns)||0)-oldOutlay;
    D.bank.current=parseFloat(((D.bank.current||0)-oldPnl).toFixed(2));
  } else if(bet.betBanked&&oldPending){
    // Was pending with stake pre-deducted: restore the stake
    const outlay=ewOutlay(bet);
    D.bank.current=parseFloat(((D.bank.current||0)+outlay).toFixed(2));
  }

  // ── Apply new bank impact ──
  const newPending=!bet.result||bet.result==='pending';
  if(newPending){
    // Pre-deduct stake immediately
    const outlay=ewOutlay(bet);
    D.bank.current=parseFloat(((D.bank.current||0)-outlay).toFixed(2));
    bet.betBanked=true; // flag: stake is out
  } else if(bet.result!=='nr'&&bet.result!=='void'){
    // Settled win/place/loss: apply full P&L (stake+returns netted)
    const outlay=ewOutlay(bet);
    const newPnl=(parseFloat(bet.returns)||0)-outlay;
    D.bank.current=parseFloat(((D.bank.current||0)+newPnl).toFixed(2));
    bet.betBanked=true;
  }
  // NR / void: no bank movement; betBanked unchanged
}

function calcStakeGuide(mode){
  const isVirt=mode==='virt';
  const ids=isVirt
    ?{conf:'vbconf',odds:'vbo',stake:'vbs',type:'vbtype',guide:'vb-stake-guide',content:'vb-stake-guide-content'}
    :{conf:'lbconf',odds:'lbo',stake:'lbs',type:'lbtype',guide:'lb-stake-guide',content:'lb-stake-guide-content'};
  const accentCol=isVirt?'#fb923c':'var(--gld)';
  const conf=parseInt((document.getElementById(ids.conf)||{value:'3'}).value)||3;
  const oddsRaw=(document.getElementById(ids.odds)||{value:''}).value.trim();
  const betType=(document.getElementById(ids.type)||{value:'win'}).value;
  const stakeEl=document.getElementById(ids.stake);
  const guideEl=document.getElementById(ids.guide);
  const contentEl=document.getElementById(ids.content);
  if(!guideEl||!contentEl||!stakeEl)return;
  const pv=getPointValue();
  const pts=CONF_PTS[conf-1]||2;
  const isEW=betType==='ew';
  const suggested=parseFloat((pts*pv).toFixed(2));
  const dec=fo(oddsRaw);
  const current=parseFloat(stakeEl.value)||0;
  let html='';
  if(!pv||pv<=0){
    html='<div style="font-size:12px;color:var(--gld);">⚠️ Set your point value in Command → Settings → Staking Plan.</div>';
    contentEl.innerHTML=html;guideEl.style.display='block';return;
  }
  html+='<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">'
    +'<span style="font-family:monospace;font-size:18px;font-weight:700;color:'+accentCol+';">'+fp(suggested)+'</span>'
    +'<span style="font-size:11px;color:var(--mut);">'+pts+'pt × '+fp(pv)+'/pt</span>'
    +'</div>';
  if(isEW){
    html+='<div style="font-size:11px;color:var(--mut);margin-bottom:6px;">EW total stake: <strong style="color:var(--txt);">'+fp(suggested)+'</strong> ('+fp(suggested/2)+' each leg)</div>';
  }
  if(current){
    const overLimit=pv>0&&current>(CONF_PTS[4]*pv*1.5);
    html+='<div style="font-size:12px;color:'+(overLimit?'var(--red)':'var(--mut)')+';">Your stake: '+fp(current)+' = '+(pv>0?(current/pv).toFixed(2):'-')+'pts'+(overLimit?' ⚠️ exceeds 1.5× max points':'')+'</div>';
  }else{
    html+='<div style="font-size:11px;color:var(--mut);">Tap to use '+fp(suggested)+'</div>';
  }
  if(dec>=1.01)html+='<div style="font-size:11px;color:var(--mut);margin-top:4px;">Break-even: <strong style="color:var(--txt);">'+(100/dec).toFixed(1)+'%</strong> win rate at these odds</div>';
  contentEl.innerHTML=html;
  guideEl.style.display='block';
  guideEl.style.cursor='pointer';
  guideEl.title='Tap to use £'+suggested.toFixed(2);
  guideEl.onclick=function(){stakeEl.value=suggested.toFixed(2);calcStakeGuide(mode);};
}

function renderBetLimit(){
  const el=document.getElementById('tbetlimit');if(!el)return;
  // Real-only count against the daily limit still drives the warning on
  // the Log Bet form itself (renderLogBetCard, js/betting.js) — that's a
  // real-money discipline guardrail and stays real-only on purpose. This
  // strip is just a same-day activity summary, so it counts both: showing
  // only the real count made it read "0 of 5" most days now the model
  // places most of what happens here.
  const todayStr=td();
  const realTodayCount=(D.bets||[]).filter(b=>b.date===todayStr).length;
  const virtTodayCount=((D.vBank&&D.vBank.bets)||[]).filter(b=>b.date===todayStr).length;
  // Last 5 bets (real + virtual) merged and sorted by most recent
  const realBets=(D.bets||[]).map(function(b){return Object.assign({},b,{_isVirt:false});});
  const virtBets=((D.vBank&&D.vBank.bets)||[]).map(function(b){return Object.assign({},b,{_isVirt:true});});
  const last5=[].concat(realBets,virtBets).sort(function(a,b){return(b.createdAt||0)-(a.createdAt||0);}).slice(0,5);

  if(document.body.classList.contains('ui-new')){
    // W/L/P result chips instead of real/virtual dots (today.png) — same
    // last5 array, just a different read on it.
    const chips=Array.from({length:5},function(_,i){
      const b=last5[i]||null;
      if(!b)return '<span class="nu-last5-chip" style="background:rgba(255,255,255,.06);color:var(--nu-quiet);"></span>';
      let letter,bg,fg;
      if(b.result==='win'){letter='W';bg='var(--nu-accent)';fg='var(--nu-card-fg)';}
      else if(b.result==='place'){letter='P';bg='#fff';fg='var(--nu-card-fg)';}
      else if(b.result==='loss'){letter='L';bg='var(--nu-raised)';fg='#fff';}
      else {letter='–';bg='rgba(255,255,255,.08)';fg='var(--nu-quiet)';}
      return '<span class="nu-last5-chip" title="'+(b.horse||'').replace(/"/g,'&quot;')+'" style="background:'+bg+';color:'+fg+';">'+letter+'</span>';
    }).join('');
    el.innerHTML='<div class="nu-last5-row"><span class="nu-last5-lbl">Last five</span>'+chips+'</div>';
    return;
  }

  const dots=Array.from({length:5},function(_,i){
    const b=last5[i]||null;
    const col=b?(b._isVirt?'#ea580c':'#3b82f6'):'rgba(255,255,255,.08)';
    const title=b?(b.horse||'')+(b._isVirt?' · Virtual':' · Real'):'';
    return'<span title="'+title+'" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:'+col+';flex-shrink:0;"></span>';
  }).join('');
  // Single slim strip: dots · legend · spacer · bets today
  el.innerHTML=
    '<div style="display:flex;align-items:center;gap:5px;padding:5px 2px;">'
      +'<span style="font-family:var(--font);font-size:8px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);">Last 5</span>'
      +dots
      +'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#3b82f6;margin-left:6px;"></span>'
      +'<span style="font-size:9px;color:var(--mut);">Real</span>'
      +'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#ea580c;margin-left:4px;"></span>'
      +'<span style="font-size:9px;color:var(--mut);">Virtual</span>'
      +'<span style="flex:1;"></span>'
      +'<span style="font-size:11px;color:var(--mut);font-weight:600;">'+realTodayCount+' real · '+virtTodayCount+' virtual today</span>'
    +'</div>';
}

function calcLiveStake(){calcStakeGuide('real');renderBetSummary('real');}

function renderBetSummary(mode){
  const isVirt=mode==='virt';
  const el=document.getElementById(isVirt?'vb-bet-summary':'lb-bet-summary');
  if(!el)return;
  const accentCol=isVirt?'#fb923c':'#60a5fa';
  const stake=parseFloat(document.getElementById(isVirt?'vbs':'lbs').value)||0;
  const odRaw=(document.getElementById(isVirt?'vbo':'lbo').value||'').trim();
  const bt=(document.getElementById(isVirt?'vbtype':'lbtype')||{value:'win'}).value;
  const conf=parseInt((document.getElementById(isVirt?'vbconf':'lbconf')||{value:'3'}).value)||3;
  if(!stake&&!odRaw){el.style.display='none';return;}
  const od=fo(odRaw);
  const typeLabel={win:'Win',ew:'Each Way',place:'Place'};
  const confLabel=['','Speculative','Interested','Solid','Strong','Best Bet'];
  const mutCol='rgba(232,228,220,.4)';
  let potRet='';
  if(od>=1&&stake){
    const r=calcReturns('win',stake,od,bt,'');
    if(r)potRet='→ <strong style="color:'+accentCol+';">£'+r.toFixed(2)+'</strong> '+(bt==='ew'?'if win':'potential return');
  }
  const parts=[];
  if(stake)parts.push('<span style="font-size:17px;font-weight:800;color:var(--txt);">£'+stake.toFixed(2)+'</span>');
  if(bt)parts.push('<span style="font-size:14px;font-weight:700;color:'+accentCol+';">'+typeLabel[bt]+'</span>');
  if(odRaw)parts.push('<span style="font-size:13px;color:var(--txt);">@ <strong>'+odRaw+'</strong></span>');
  if(conf)parts.push('<span style="font-size:11px;color:'+mutCol+';">'+confLabel[conf]+'</span>');
  el.style.display='block';
  el.innerHTML='<div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:'+(potRet?'5':'0')+'px;">'+parts.join('<span style="color:'+mutCol+';padding:0 1px;">·</span>')+'</div>'+(potRet?'<div style="font-size:12px;color:'+mutCol+';">'+potRet+'</div>':'');
}

// One key for a trainer or jockey however the feed writes them: "Mr W. P. Mullins"
// is "W. P. Mullins", and a jockey's claim ("J. Smith (5)") doesn't count.
function personKey(name){
  return String(name||'').replace(/\([^)]*\)/g,' ').toLowerCase().replace(/[^a-z\u00c0-\u024f' ]+/g,' ').replace(/^\s*(mr|mrs|miss|ms|dr)\s+/,'').replace(/\s+/g,' ').trim();
}
