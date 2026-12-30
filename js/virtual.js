// ─── VIRTUAL BETTING & FIXTURES ───

// ─── VIRTUAL BETTING ───
function getVBank(){
  if(!D.vBank||typeof D.vBank!=='object') D.vBank={start:500,current:500,bets:[]};
  if(!Array.isArray(D.vBank.bets)) D.vBank.bets=[];
  return D.vBank;
}

// Your virtual bets and the model's sit in the same list, but never share a
// bank or a total (30 Dec 2026). Only accounts the model bets for are split;
// for everyone else every virtual bet is their own.
// D.vBank.start is the model's bank once split, yours is D.settings.myVirtualStart.
function vIsSplit(){return getVBank().bets.some(function(b){return isModelPlacedBet(b,true);});}
function vBets(model){return getVBank().bets.filter(function(b){return isModelPlacedBet(b,true)===!!model;});}
// free: what's left once stakes on bets still waiting are taken out
function vBankOf(model){
  const start=!model&&vIsSplit()?parseFloat((D.settings||{}).myVirtualStart)||500:parseFloat(getVBank().start)||0,bets=vBets(model);
  const cash=function(v){return Math.round(v*100)/100;},stake=function(b){return parseFloat(b.stake)||0;};
  const now=start+bets.filter(function(b){return b.result&&!['pending','void','nr'].includes(b.result);}).reduce(function(a,b){return a+(parseFloat(b.returns)||0)-stake(b);},0);
  const free=now-bets.filter(function(b){return !b.result||b.result==='pending';}).reduce(function(a,b){return a+stake(b);},0);
  return{start:start,settled:cash(now),current:cash(model?now:free),free:cash(free),bets:bets};
}
function vSetStart(model,v){
  if(!model&&vIsSplit())(D.settings=D.settings||{}).myVirtualStart=v;
  else getVBank().start=v;
}

function setVBank(){/* removed panel */}

function calcVBStake(){
  // Suggest 2% of virtual bank
  const vb = getVBank();
  const stakeEl = document.getElementById('vbs');
  if(!stakeEl.value){
    stakeEl.value = (vb.current * 0.02).toFixed(2);
  }
  calcVBReturn();
}

function calcVBReturn(){
  const res = document.getElementById('vbres').value;
  const stake = parseFloat(document.getElementById('vbs').value)||0;
  const od = fo(document.getElementById('vbo').value);
  const bt = document.getElementById('vbtype').value;
  const el = document.getElementById('vb-calc');
  if(!stake||!od||res==='pending'){el.style.display='none';return;}
  const returns = calcReturns(res, stake, od, bt, '');
  const p = returns - stake;
  el.style.display='block';
  el.textContent = res==='loss'
    ? '↓ Would lose '+fp(stake)
    : res==='nr'
    ? '↩ Stake refunded: '+fp(stake)
    : '↑ Would return '+fp(returns)+' ('+fmt(p)+')';
  el.style.color = p>0?'#fb923c':p<0?'var(--red)':'var(--mut)';
}

function saveVB(){
  const horse=document.getElementById('vbh').value.trim();
  const track=document.getElementById('vbt').value.trim();
  const odRaw=document.getElementById('vbo').value.trim();
  const stake=parseFloat(document.getElementById('vbs').value)||0;
  const od=fo(odRaw);
  if(!horse){alert('Enter a horse name.');return;}
  if(!stake||stake<0.01){alert('Enter a stake.');return;}
  if(!od||od<1){alert('Enter valid odds e.g. 5/1 or EVS');return;}
  const vb=getVBank();
  if(stake>vb.current){alert('Stake exceeds virtual bank ('+fp(vb.current)+')');return;}
  const result=document.getElementById('vbres').value;
  const bt=document.getElementById('vbtype').value;
  const autoRet=calcReturns(result,stake,od,bt,'');
  const manualRet=parseFloat((document.getElementById('vbret')||{}).value)||0;
  const returns=manualRet||autoRet;
  const bet={
    id:gid(),date:td(),horse,track,
    time:document.getElementById('vbtime').value.trim(),
    jockey:(document.getElementById('vbjockey')||{value:''}).value.trim(),
    trainer:(document.getElementById('vbtrainer')||{value:''}).value.trim(),
    odds:od,oddsDisplay:odRaw,stake,betType:bt,
    conf:parseInt((document.getElementById('vbconf')||{value:'3'}).value)||3,
    source:(document.getElementById('vbsrc')||{value:'Own Form Study'}).value,
    notes:(document.getElementById('vbnotes')||{value:''}).value.trim(),
    checklistScore:cks.filter(Boolean).length,
    result,returns,createdAt:Date.now()
  };
  // Update virtual bank
  vb.current=parseFloat((vb.current-stake).toFixed(2));
  if(result!=='pending')vb.current=parseFloat((vb.current+returns).toFixed(2));
  vb.bets.push(bet);
  save();updHdr();refreshRacecardHighlights();
  ['vbh','vbt','vbtime','vbo','vbs','vbret','vbnotes','vbjockey','vbtrainer'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  const vbres=document.getElementById('vbres');if(vbres)vbres.value='pending';
  const vbconf=document.getElementById('vbconf');if(vbconf)vbconf.value='3';
  const vbcalc=document.getElementById('vb-calc');if(vbcalc)vbcalc.style.display='none';
  resetCks();
  const overlay=document.getElementById('logbet-overlay');
  if(overlay&&overlay.style.display!=='none'){closeLogbetOverlay();}
  else{flash('vbok');renderVBMini();renderVirtualCard();renderToday();if(mode==='cmd'){renderDash();renderHist();}}
}

function renderVirtualCard(){/* removed - virtual data shown in history/stats */}

function openVBEdit(id){
  const vb = getVBank();
  const b = vb.bets.find(x=>x.id===id);
  if(!b||b.result!=='pending')return;
  const res = prompt('Update result for '+b.horse+':\nwin / place / loss / nr', 'loss');
  if(!res)return;
  const oldReturns = b.returns||0;
  b.result = res.toLowerCase().trim();
  b.returns = calcReturns(b.result, b.stake, b.odds, b.betType, '');
  // Adjust bank: returns were 0 (pending), now apply actual returns
  vb.current = parseFloat((vb.current + b.returns - oldReturns).toFixed(2));
  save();
  renderVirtualCard();
}


// ─── VIRTUAL BETTING ───
function vPnl(b){if(!b.result||b.result==='pending')return null;if(b.result==='void'||b.result==='nr')return 0;return(parseFloat(b.returns)||0)-(parseFloat(b.stake)||0);}


function saveVBet(){/* removed panel */}

function saveVBank(){
  if(!D.vBank||typeof D.vBank!=='object')D.vBank={start:500,current:500};
  // vbk-start removed - starting bank managed via Settings
  // vbk-cur removed
  save();
  renderVirtual();
  updHdr();
}

function renderVirtual(){
  // Only updates swipe card virtual form
  renderVBMini();
}


// ─── FIXTURES ───
const FIXTURES=[
  // 2026 Flat
  {id:'guineas26',name:'Guineas Festival',course:'Newmarket',dates:['2026-05-02','2026-05-03'],colour:'#f59e0b',emoji:'🏆'},
  {id:'derby26',name:'Derby Festival',course:'Epsom',dates:['2026-06-05','2026-06-06'],colour:'#10b981',emoji:'🏆'},
  {id:'ascot26',name:'Royal Ascot',course:'Ascot',dates:['2026-06-16','2026-06-17','2026-06-18','2026-06-19','2026-06-20'],colour:'#f43f5e',emoji:'👑'},
  {id:'july26',name:'July Festival',course:'Newmarket',dates:['2026-07-09','2026-07-10','2026-07-11'],colour:'#f59e0b',emoji:'☀️'},
  {id:'goodwood26',name:'Glorious Goodwood',course:'Goodwood',dates:['2026-07-28','2026-07-29','2026-07-30','2026-07-31','2026-08-01'],colour:'#8b5cf6',emoji:'🌟'},
  {id:'ebor26',name:'Ebor Festival',course:'York',dates:['2026-08-19','2026-08-20','2026-08-21','2026-08-22'],colour:'#0ea5e9',emoji:'🎖️'},
  {id:'haydock26',name:'Sprint Cup Day',course:'Haydock',dates:['2026-09-05'],colour:'#84cc16',emoji:'⚡'},
  {id:'ayr26',name:'Ayr Gold Cup',course:'Ayr',dates:['2026-09-19'],colour:'#22d3ee',emoji:'🏅'},
  {id:'leger26',name:'St Leger Festival',course:'Doncaster',dates:['2026-09-09','2026-09-10','2026-09-11','2026-09-12'],colour:'#f59e0b',emoji:'🏆'},
  {id:'icw26',name:'Irish Champions Weekend',course:'Leopardstown/Curragh',dates:['2026-09-12','2026-09-13'],colour:'#34d399',emoji:'☘️'},
  {id:'arc26',name:"Prix de l'Arc de Triomphe",course:'Longchamp',dates:['2026-10-03','2026-10-04'],colour:'#f43f5e',emoji:'🇫🇷'},
  {id:'cesarewitch26',name:'Cesarewitch Weekend',course:'Newmarket',dates:['2026-10-10'],colour:'#f59e0b',emoji:'🏇'},
  {id:'champions26',name:'British Champions Day',course:'Ascot',dates:['2026-10-17'],colour:'#f43f5e',emoji:'🏆'},
  // 2026 NH — autumn / winter
  {id:'chelt-nov26',name:'Cheltenham November Meeting',course:'Cheltenham',dates:['2026-11-13','2026-11-14'],colour:'#34d399',emoji:'🏇'},
  {id:'betfair26',name:'Betfair Chase',course:'Haydock',dates:['2026-11-21'],colour:'#0ea5e9',emoji:'⚡'},
  {id:'ladbrokes26',name:'Ladbrokes Trophy',course:'Newbury',dates:['2026-11-28','2026-11-29'],colour:'#a78bfa',emoji:'🏆'},
  {id:'tingle26',name:'Tingle Creek Chase',course:'Sandown',dates:['2026-12-05'],colour:'#84cc16',emoji:'⚡'},
  {id:'chelt-dec26',name:'International Meeting',course:'Cheltenham',dates:['2026-12-11','2026-12-12'],colour:'#34d399',emoji:'🎄'},
  {id:'kgvi26',name:'King George VI Chase',course:'Kempton',dates:['2026-12-26'],colour:'#f43f5e',emoji:'👑'},
  {id:'welsh-nat26',name:'Welsh Grand National',course:'Chepstow',dates:['2026-12-27'],colour:'#fb923c',emoji:'🏔️'},
  {id:'leopard-xmas26',name:'Leopardstown Christmas Festival',course:'Leopardstown',dates:['2026-12-26','2026-12-27','2026-12-28','2026-12-29'],colour:'#a78bfa',emoji:'☘️'},
  // 2026 Jump — early year
  {id:'cheltenham26',name:'Cheltenham Festival',course:'Cheltenham',dates:['2026-03-10','2026-03-11','2026-03-12','2026-03-13'],colour:'#34d399',emoji:'🏆'},
  {id:'national26',name:'Grand National',course:'Aintree',dates:['2026-04-02','2026-04-03','2026-04-04'],colour:'#fb923c',emoji:'🐎'},
  {id:'punchestown26',name:'Punchestown Festival',course:'Punchestown',dates:['2026-04-28','2026-04-29','2026-04-30','2026-05-01','2026-05-02'],colour:'#a78bfa',emoji:'☘️'},
];
// Dan's 2027 diary, "Major Race Meetings": first day>last day|course|name.
// 2027 is made from this, so a new year needs its own list and year below.
const FIXTURES_2027=`
01-01|Cheltenham|New Year Meeting
01-23|Ascot|Clarence House Chase
01-30|Cheltenham|Festival Trials Day
01-30|Leopardstown|Irish Gold Cup
01-31|Leopardstown|Irish Champion Hurdle
02-13|Newbury|Super Saturday
02-20|Ascot|Ascot Chase
02-27|Kempton|Ladbrokes Trophy Day
03-13|Sandown|Imperial Cup Day
03-16>03-19|Cheltenham|Cheltenham Festival
03-26|Newcastle|All-Weather Championship Finals Day
03-27>03-29|Fairyhouse|Irish Grand National Meeting
04-03>04-04|Doncaster|Lincoln Meeting
04-08>04-10|Aintree|Grand National Meeting
04-17|Ayr|Scottish Grand National
04-24|Sandown|bet365 Gold Cup Day
04-27>05-01|Punchestown|Punchestown Festival
04-30>05-02|Newmarket|Guineas Festival
05-05>05-07|Chester|May Festival
05-08|Ascot|Victoria Cup
05-12>05-14|York|Dante Festival
05-15|Newbury|Lockinge and Ladies Day
05-22|Curragh|Irish 2000 Guineas
05-23|Curragh|Irish 1000 Guineas
05-23|Curragh|Tattersalls Gold Cup
06-04>06-05|Epsom|Derby Festival
06-15>06-19|Ascot|Royal Ascot
06-25>06-27|Curragh|Irish Derby Meeting
06-26|Newcastle|Northumberland Plate
07-03|Sandown|Eclipse Day
07-08>07-10|Newmarket|July Festival
07-10|York|John Smith’s Cup
07-17>07-18|Curragh|Irish Oaks Meeting
07-23>07-24|Ascot|King George Weekend
07-26>08-01|Galway|Galway Festival
07-27>07-31|Goodwood|Glorious Goodwood
08-07|Ascot|Shergar Cup Meeting
08-08|Curragh|Phoenix Stakes
08-18>08-21|York|Ebor Festival
09-02>09-04|Haydock|Sprint Cup Meeting
09-09>09-12|Doncaster|St Leger Festival
09-11|Leopardstown|Irish Champion Stakes
09-11|Leopardstown|Matron Stakes
09-12|Curragh|Irish St Leger
09-16>09-18|Ayr|Ayr Gold Cup Festival
09-20>09-26|Listowel|Harvest Festival
09-23>09-25|Newmarket|Cambridgeshire Meeting
10-08>10-09|Newmarket|Future Champions Festival
10-16|Ascot|British Champions Day
10-22>10-23|Cheltenham|Cheltenham Showcase
10-22>10-23|Doncaster|Futurity Trophy
11-06|Doncaster|November Handicap
11-12>11-14|Cheltenham|November Meeting
11-20|Haydock|Betfair Chase Day
11-20|Punchestown|Morgiana Hurdle
11-21|Punchestown|John Durkan Chase
11-27|Newbury|Coral Gold Cup Day
11-27|Newcastle|Fighting Fifth
11-28|Fairyhouse|Drinmore Chase and Hatton’s Grace Hurdle
12-03>12-04|Sandown|Tingle Creek Festival
12-04|Aintree|Becher Chase
12-10>12-11|Cheltenham|December Gold Cup Meeting
12-17>12-18|Ascot|Christmas Meeting
12-26>12-27|Kempton|King George VI Chase Meeting
12-26>12-29|Leopardstown and Limerick|Christmas Festivals
12-28|Chepstow|Welsh Grand National
`;
FIXTURES_2027.trim().split('\n').forEach(function(line){
  const b=line.split('|'),ends=b[0].split('>').map(function(d){return'2027-'+d;}),dates=[];
  for(let d=new Date(ends[0]+'T12:00:00Z');d<=new Date(ends[ends.length-1]+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+1))dates.push(d.toISOString().slice(0,10));
  FIXTURES.push({id:'m'+ends[0]+'-'+b[2].toLowerCase().replace(/[^a-z0-9]+/g,'-'),name:b[2],course:b[1],dates:dates,colour:'#f59e0b',emoji:'🏇'});
});
function getFixtureForDate(dateStr){
  return FIXTURES.filter(f=>f.dates.includes(dateStr));
}
// The ones on at any point in a month, first to start first
function fixturesInMonth(y,m){
  const k=y+'-'+String(m+1).padStart(2,'0');
  return FIXTURES.filter(function(f){return f.dates.some(function(d){return d.slice(0,7)===k;});}).sort(function(a,b){return a.dates[0].localeCompare(b.dates[0]);});
}
// "16 to 19 March", "27 April to 1 May", or with short months
function fixtureWhen(f,short){
  const a=f.dates[0],b=f.dates[f.dates.length-1],mo=short?'short':'long';
  const say=function(d,month){return new Date(d+'T12:00:00').toLocaleDateString('en-GB',month?{day:'numeric',month:mo}:{day:'numeric'});};
  if(a===b)return say(a,true);
  return say(a,a.slice(0,7)!==b.slice(0,7))+' to '+say(b,true);
}
function getFixtureById(id){return FIXTURES.find(f=>f.id===id)||null;}

function doHorseSearch(horseInputId, resultsId, mode){
  const q=document.getElementById(horseInputId).value.trim();
  if(!q){alert('Type a horse name first.');return;}
  const resultsEl=document.getElementById(resultsId);
  searchHorse(q, resultsEl, function(m){
    document.getElementById(horseInputId).value=m.name;
    if(mode==='real'){
      if(m.trainer){const t=document.getElementById('lbtrainer');if(t)t.value=m.trainer;}
      if(m.jockey){const j=document.getElementById('lbjockey');if(j)j.value=m.jockey;}
      if(m.course){const t=document.getElementById('lbt');if(t&&!t.value)t.value=m.course;}
      if(m.raceTime){const ti=document.getElementById('lbtime');if(ti&&!ti.value)ti.value=m.raceTime;}
      setTimeout(calcLiveStake,100);
    } else {
      if(m.trainer){const t=document.getElementById('vbtrainer');if(t)t.value=m.trainer;}
      if(m.jockey){const j=document.getElementById('vbjockey');if(j)j.value=m.jockey;}
      if(m.course){const t=document.getElementById('vbt');if(t&&!t.value)t.value=m.course;}
      if(m.raceTime){const ti=document.getElementById('vbtime');if(ti&&!ti.value)ti.value=m.raceTime;}
    }
  });
}

function doWLSearch(){
  const q=(document.getElementById('wlf-horse')||{value:''}).value.trim();
  if(!q){alert('Type a horse name first.');return;}
  const resultsEl=document.getElementById('wlf-search-results');
  searchHorse(q, resultsEl, function(m){
    const f=document.getElementById('wlf-horse');if(f)f.value=m.name;
    if(m.trainer){const tf=document.getElementById('wlf-trainer');if(tf)tf.value=m.trainer;}
    if(m.course){const cf=document.getElementById('wlf-track');if(cf&&!cf.value)cf.value=m.course;}
    if(m.raceDate){const df=document.getElementById('wlf-date');if(df&&!df.value)df.value=m.raceDate;}
    if(m.raceName){const rf=document.getElementById('wlf-race');if(rf&&!rf.value)rf.value=m.raceName;}
    if(m.going){const gf=document.getElementById('wlf-cond');if(gf&&!gf.value)gf.value=m.going;}
  });
}
