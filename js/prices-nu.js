// ═══════════════════════════════════════════════════════════════
// prices-nu.js — every price in a race on one screen (new design, accounts
// with the Puzzler only). Starts at last night's forecast; + and − move a price
// one step, or type it. Saves the same live price as an opened runner's box.
// ═══════════════════════════════════════════════════════════════

const PRC_LADDER=('1/20 1/16 1/14 1/12 1/10 1/9 1/8 1/7 1/6 2/11 1/5 2/9 1/4 2/7 3/10 1/3 4/11 2/5 4/9 1/2 8/15 4/7 8/13 4/6 8/11 4/5 5/6 10/11 Evens '
  +'11/10 6/5 5/4 11/8 6/4 13/8 7/4 15/8 2/1 9/4 5/2 11/4 3/1 10/3 7/2 4/1 9/2 5/1 11/2 6/1 13/2 7/1 15/2 8/1 17/2 9/1 10/1 11/1 12/1 14/1 16/1 18/1 20/1 22/1 '
  +'25/1 28/1 33/1 40/1 50/1 66/1 80/1 100/1 125/1 150/1 200/1 250/1 300/1 500/1').split(' ');
function _prcDec(p){
  const f=String(p||'').match(/^(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/); // exact, where _lgParseOdds rounds
  if(f)return +f[2]?f[1]/f[2]+1:0;
  const o=_lgParseOdds(p);return o?o.dec:0;
}
// The next price up (1) or down (-1), from any price, on the ladder or not
function _prcStep(p,way){
  const d=_prcDec(p);
  if(!d)return'';
  const l=way>0?PRC_LADDER:PRC_LADDER.slice().reverse();
  return l.find(function(x){return way>0?_prcDec(x)>d+.0001:_prcDec(x)<d-.0001;})||'';
}

// {day, races, at, back, y}. races: today's still to run, or all of tomorrow's
let _prc=null;
const _prcTouched=new Set(); // races to work out again on the way out

async function prcOpen(raceId,day){
  prcShut();
  const el=document.createElement('div');
  el.id='nu-prc';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Prices');
  document.body.appendChild(el);
  const mine=_prc={day:day,races:[],at:0,state:'loading',from:document.activeElement,seen:{}};
  _prcRender();
  let data=null;
  try{data=await _rcFetchDayPreview(day);}catch(e){}
  if(_prc!==mine)return;
  if(!data){mine.state='failed';mine.want=raceId;_prcRender();return;}
  data.races.forEach(raceTo24);
  if(day===td())_prcMarkOut(data.races);
  mine.races=data.races.filter(function(r){return r.race_id===raceId||!(day===td()&&(_lgIsOff(r.off_time,r.venue)||_rcCalledOff(r.venue,r.off_time)));})
    .sort(function(a,b){return a.venue===b.venue?timeToMins(a.off_time,a.venue)-timeToMins(b.off_time,b.venue):data.races.indexOf(a)-data.races.indexOf(b);});
  mine.at=Math.max(0,mine.races.findIndex(function(r){return r.race_id===raceId;}));
  mine.state='';
  _prcRender();
}
// Horses that have come out since the card was loaded
function _prcMarkOut(races){
  _rcMeetings().forEach(function(m){m.races.forEach(function(f){
    const r=races.find(function(x){return _rcValNormCourse(x.venue)===_rcValNormCourse(m.course)&&Math.abs(timeToMins(x.off_time,x.venue)-timeToMins(_rcRaceTime(f),m.course))<=5;});
    if(r)_rcMarkOut(r.runners||[],f.runners||f.horses||[]);
  });});
}
function _prcRace(){return _prc&&_prc.races[_prc.at];}
function _prcRun(){const r=_prcRace();return r?(r.runners||[]).filter(function(x){return !x.non_runner;}):[];}

function _prcRender(){
  const el=document.getElementById('nu-prc');
  if(!el||!_prc)return;
  // One abandoned while this is open is skipped too
  if(_prc.day===td())_prc.races=_prc.races.filter(function(x,i){return i<=_prc.at||!_rcCalledOff(x.venue,x.off_time);});
  const r=_prcRace(),next=_prc.races[_prc.at+1];
  const nav='<div class="nu-prc-nav"><button class="nu-prc-link" onclick="prcClose()">‹ '+(_prc.day===td()?'Race':'Back')+'</button>'
    +(next?'<button class="nu-prc-link" onclick="prcNext()">Next: '+_rcEsc(next.off_time+(next.venue===r.venue?'':' '+next.venue))+' ›</button>':'')+'</div><h1 class="nu-prc-h">Prices</h1>';
  if(!r){
    el.innerHTML=nav+'<div class="nu-prc-sub" role="status">'+(_prc.state==='loading'?'Getting the prices…':'Couldn’t get the prices.')+'</div>'
      +(_prc.state==='loading'?'':'<button class="nu-prc-all" onclick="prcOpen(_prc.want,_prc.day)">Try again</button>');
    return;
  }
  el.innerHTML=nav+'<div class="nu-prc-sub"><span id="nu-prc-count"></span></div>'
    +'<div class="nu-prc-list">'+_prcRun().map(function(x){
      const n=_rcEsc(stripCountrySuffix(x.horse||''));
      return '<div class="nu-prc-row" data-c="'+x.cloth+'"><span class="nu-prc-no">'+x.cloth+'</span><span class="nu-prc-who"><b>'+n+'</b><span class="nu-prc-say" role="status"></span></span>'
        +'<button class="nu-prc-step" data-way="-1" aria-label="'+n+' shorter" onclick="prcStep('+x.cloth+',-1)">−</button>'
        +'<input class="nu-prc-in" type="text" aria-label="'+n+' price" autocomplete="off" autocapitalize="off" autocorrect="off" enterkeyhint="done" onfocus="this.select()" onkeydown="if(event.key===\'Enter\')this.blur()" onchange="prcType('+x.cloth+',this)">'
        +'<button class="nu-prc-step" data-way="1" aria-label="'+n+' bigger" onclick="prcStep('+x.cloth+',1)">+</button></div>';
    }).join('')+'</div>'
    +'<div class="nu-prc-foot"><button class="nu-prc-all" id="nu-prc-all" onclick="prcRest()"></button></div>';
  _prcRun().forEach(function(x){_prcPaint(x);});
  _prcCount();
  el.scrollTop=0;
}
// One horse's row as it stands, without redrawing the others
function _prcPaint(x){
  const row=document.querySelector('#nu-prc .nu-prc-row[data-c="'+x.cloth+'"]');
  if(!row||!_prcRun().includes(x))return;
  const inp=row.querySelector('.nu-prc-in'),shown=x.live_price||x.forecast||'';
  if(document.activeElement!==inp||x._st==='bad')inp.value=shown;
  inp.classList.toggle('set',!!x.live_price);
  inp.placeholder='Price';
  row.querySelectorAll('.nu-prc-step').forEach(function(b){b.disabled=!_prcStep(shown,+b.dataset.way);});
  const a=_prcDec(x.live_price),f=_prcDec(x.forecast);
  row.querySelector('.nu-prc-say').innerHTML=x._st==='fail'?'Couldn’t save. <button class="nu-prc-again" onclick="prcAgain('+x.cloth+')">Try again</button>'
    :x._st==='bad'?'Type it like 9/2'
    :!x.live_price?(x.forecast?'Forecast':'No forecast')
    :!f?'No forecast':Math.abs(a-f)<.001?'No change':(a>f?'Out from ':'In from ')+_rcEsc(x.forecast);
}
function _prcCount(){
  const r=_prcRace(),run=_prcRun(),done=run.filter(function(x){return x.live_price;}).length,rest=run.filter(function(x){return !x.live_price&&x.forecast;}).length;
  const c=document.getElementById('nu-prc-count'),b=document.getElementById('nu-prc-all'),next=_prc.races[_prc.at+1];
  if(c)c.textContent=r.off_time+' '+r.venue+'. '+(done===run.length?'All '+run.length+' done.':done+' of '+run.length+' done.');
  if(!b)return;
  b.textContent=rest?(done?'The other '+rest+' haven’t moved':'None of them have moved'):next?'Next race':'Done';
  b.onclick=rest?prcRest:next?prcNext:prcClose;
}
function _prcFind(cloth){return _prcRun().find(function(x){return x.cloth===cloth;});}
// Taps come in quick succession, so it saves once they stop
function _prcSet(x,price){
  x.live_price=price;x._st='';
  _prcPaint(x);_prcCount();
  const race=_prcRace().race_id;
  x._race=race;
  clearTimeout(x._t);
  x._t=setTimeout(function(){_prcSend(x);},600);
}
function prcStep(cloth,way){
  const x=_prcFind(cloth),p=x&&_prcStep(x.live_price||x.forecast,way);
  if(p)_prcSet(x,p);
}
function prcType(cloth,inp){
  const x=_prcFind(cloth),raw=inp.value.trim().replace(/^(\d+)\s+(\d+)$/,'$1/$2'); // 9 2 is quicker than finding the slash
  if(!x)return;
  if(!raw){inp.blur();if(x.live_price)_prcSet(x,'');else _prcPaint(x);return;}
  const o=_lgParseOdds(raw);
  if(!o||o.dec<=1){x._st='bad';_prcPaint(x);return;}
  _prcSet(x,o.text);
}
// A step off the forecast and back again still counts: you've looked
function prcRest(){_prcRun().filter(function(x){return !x.live_price&&x.forecast;}).forEach(function(x){_prcSet(x,x.forecast);});}
function prcAgain(cloth){const x=_prcFind(cloth);if(x){x._st='';_prcPaint(x);_prcSend(x);}}

// One save at a time for each horse, so an older price can't land last
async function _prcSend(x){
  clearTimeout(x._t);x._t=0;
  if(x._busy){x._more=true;return x._busy;}
  const go=async function(){
    do{
      x._more=false;
      const p=x.live_price||'';
      try{
        const resp=await fetch(SUPA_URL+'/functions/v1/shortlister-save-live-price',{method:'POST',headers:{'apikey':SUPA_ANON,'Authorization':'Bearer '+_rpToken(),'Content-Type':'application/json'},
          body:JSON.stringify({race_id:x._race,cloth:x.cloth,price:p})});
        const data=await resp.json().catch(function(){return{};});
        if(!resp.ok||data.error)throw new Error(data.error||resp.status);
        _prcTouched.add(x._race);
      }catch(e){if(!x._more)x._st='fail';}
    }while(x._more);
  };
  x._busy=go();
  await x._busy;
  x._busy=null;
  if(x._st==='fail'){
    _prcPaint(x);
    if(!_prc||!_prcRun().includes(x))showSupaBanner('Couldn’t save '+stripCountrySuffix(x.horse||'')+'’s price','error'); // you've moved on
  }
}
// Everything still waiting goes now. all: every race, not just this one
function _prcFlush(){
  const wait=[];
  if(_prc)_prc.races.forEach(function(r){(r.runners||[]).forEach(function(x){if(x._t)wait.push(_prcSend(x));else if(x._busy)wait.push(x._busy);});});
  return Promise.all(wait);
}
function _prcTyped(){const a=document.activeElement;if(a&&a.classList&&a.classList.contains('nu-prc-in'))a.blur();} // blur saves what's typed
function prcNext(){
  _prcTyped();
  if(!_prc||!_prc.races[_prc.at+1])return;
  _prcFlush();
  _prc.at++;
  _prcRender();
}
function prcShut(){const el=document.getElementById('nu-prc');if(el)el.remove();}
async function prcClose(){
  if(!_prc)return;
  _prcTyped();
  const mine=_prc,sent=_prcFlush();
  prcShut();
  _prc=null;
  if(mine.from&&mine.from.isConnected)mine.from.focus({preventScroll:true});
  await sent;
  if(!_prcTouched.size)return;
  const ids=[..._prcTouched];_prcTouched.clear();
  if(mine.day!==td()){
    await Promise.all(ids.map(_rcFetchTomorrowChances));
    if(!_rcTmwOn)_rcRenderTomorrow();
  }else ids.forEach(rcSwRefreshRaceChances);
  window.dispatchEvent(new CustomEvent('shortlister:live-price-saved'));
}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&_prc)prcClose();});
