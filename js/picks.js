// ═══════════════════════════════════════════════════════════════
// picks.js — how your Knockout and shortlist picks got on (Stats, My picks)
// A pick is kept while the race is still to run, and follows what's on screen:
// change your mind and it changes, start again and it goes. The server fills in
// the result (supabase/functions/push-alerts), so nothing here settles anything.
// Table: race_picks. Kept on the phone too, so it opens at once and a pick made
// with no signal is sent later.
// ═══════════════════════════════════════════════════════════════

let _pk=null;          // {uid, rows:[...], dirty:{id:true}}; dirty rows still need sending
let _pkTimer=null,_pkBusy=null,_pkFailed=false,_pkShown=30,_pkAsked=0;

function _pkStore(){
  const uid=SUPA_USER_ID||'';
  if(_pk&&_pk.uid===uid)return _pk;
  let s=null;
  try{s=JSON.parse(localStorage.getItem('rp-picks-'+uid)||'null');}catch(e){}
  _pk={uid:uid,rows:(s&&s.rows)||[],dirty:(s&&s.dirty)||{}};
  return _pk;
}
function _pkKeep(){
  try{localStorage.setItem('rp-picks-'+_pk.uid,JSON.stringify({rows:_pk.rows,dirty:_pk.dirty}));}catch(e){}
}
function _pkId(kind){return [_rcSlDay(_rcSlRace),_rcSlCourse,_rcRaceTime(_rcSlRace),kind].join('|');}

// Called on every change. horses: the raw runners picked, or none to forget it
function pkSet(kind,horses,beat){
  if(!_rcSlRace||!SUPA_USER_ID)return;
  const time=_rcRaceTime(_rcSlRace),s=_pkStore(),id=_pkId(kind);
  if(!/^\d{2}:\d{2}$/.test(time)||(!_rcSlAhead(_rcSlRace)&&_lgIsOff(time,_rcSlCourse)))return; // what stood at the off is what counts
  // Made the night before, the course can be written another way ("Lingfield"
  // for "Lingfield (AW)") or the time can move: it's the same race if the horse is in it
  const day=_rcSlDay(_rcSlRace),field=_rcSlAll.map(_rcSlName),same=function(r){
    return r.id===id||(r.race_date===day&&r.kind===kind&&_rcValNormCourse(r.course)===_rcValNormCourse(_rcSlCourse)&&r.horses.some(function(h){return field.includes(h);}));
  };
  const old=s.rows.find(same);
  if(!horses.length&&!old)return;
  s.rows.filter(same).forEach(function(r){if(r.id!==id)s.dirty[r.id]=true;});
  s.rows=s.rows.filter(function(r){return !same(r);});
  if(horses.length){
    const names=horses.map(_rcSlName),r=horses[0];
    if(old&&old.horses.join('|')===names.join('|')&&old.beat===(beat||null)){s.rows.push(old);return;}
    // The price typed in if there is one, or the forecast (_pkPrices catches one typed later)
    const p=names.length===1?_lgParseOdds(_rcSlPrice(r)):null;
    s.rows.push({id:id,race_date:day,course:_rcSlCourse,race_time:time,race_name:_rcSlRace.race_name||_rcSlRace.name||'',
      kind:kind,horses:names,beat:beat||null,odds:p&&p.dec>1?p.dec:null,odds_display:p&&p.dec>1?p.text:null,
      picked_at:new Date().toISOString(),status:'pending',position:null,won:null,winner:null,field:null});
  }
  s.dirty[id]=true;
  _pkKeep();
  clearTimeout(_pkTimer);
  _pkTimer=setTimeout(_pkSend,1200);
  pkBadge();
}
// The one horse you landed on in a race, from Knockout or a shortlist
function pkFor(day,course,time){
  const r=_pkStats(_pkStore().rows.filter(function(x){return x.race_date===day&&x.race_time===time&&_rcValNormCourse(x.course)===_rcValNormCourse(course);})).picks[0];
  return r?r.horses[0]:'';
}
// ── Races that need a pick ─────────────────────────────────────
// At the top of My picks: your pick has come out, or you never made one. Only
// for a day you've picked on, so it isn't a to-do list for anyone who doesn't
// play Knockout on every race. The number on the Stats button is the picks that
// have come out; a race you haven't got to isn't worth nagging about.
let _pkNeedOpen=false,_pkGo=[],_pkFrom=false; // _pkFrom: the Knockout on screen was opened from My picks
// Each race: {day,course,time,field:[names still running],go:function}
function _pkNeeds(races){
  const out=[],none=[],days={};
  races.forEach(function(x){
    const rows=days[x.day]=days[x.day]||_pkStore().rows.filter(function(r){return r.race_date===x.day&&r.horses.length===1;});
    if(!rows.length)return;
    const field=new Set(x.field.map(_rcHorseKey)),runs=function(r){return field.has(_rcHorseKey(r.horses[0]));};
    // The time can move after you've picked, so a horse in the race counts too
    const mine=rows.filter(function(r){return _rcValNormCourse(r.course)===_rcValNormCourse(x.course)&&(r.race_time===x.time||runs(r));})
      .sort(function(a,b){return String(a.picked_at)<String(b.picked_at)?1:-1;})[0];
    if(!mine)none.push(x);
    else if(!runs(mine))out.push(Object.assign({gone:mine.horses[0]},x));
  });
  return{out:out,none:none};
}
function _pkAllNeeds(){return SUPA_USER_ID?_pkNeeds(_rcToPick().concat(_rcTmwToPick())):{out:[],none:[]};}
function _pkCountHTML(n){return n?'<span class="nu-count"><span aria-hidden="true">'+n+'</span><span class="nu-vs-sr">, '+n+' non-runner'+(n===1?'':'s')+' to replace</span></span>':'';}
// The number on the Stats button, and My picks if it's on screen
function pkBadge(){
  const b=document.getElementById('bn-stats');
  if(!b||!document.body.classList.contains('ui-new'))return;
  const n=_pkAllNeeds().out.length,old=b.querySelector('.nu-count');
  if(old)old.remove();
  if(n)b.insertAdjacentHTML('beforeend',_pkCountHTML(n));
  if(CARDS[cur]&&CARDS[cur].id==='stats'&&_nuStScope()==='picks')_nuRenderStats();
}
// Tomorrow's cards are normally fetched when you open Races; picks made on them
// need watching before that
let _pkAheadAt=0;
async function _pkAhead(){
  if(Date.now()-_pkAheadAt<600000||!_pkStore().rows.some(function(r){return r.race_date>td();}))return;
  _pkAheadAt=Date.now();
  if(!_rcTomorrowData)await _rcCheckTomorrowPreview();
  await _rcTmwLoadForm();
  pkBadge();
}
function _pkNeedHTML(){
  const n=_pkAllNeeds(),k=n.none.length;
  _pkGo=n.out.concat(n.none);
  if(!_pkGo.length)return'';
  const row=function(x,i){
    return '<button class="nu-race-row nu-race-link" onclick="pkGoTo('+i+')"><span class="nu-race-time">'+x.time+'</span>'
      +'<span class="nu-race-main"><span class="nu-race-course">'+_rcEsc(x.course)+(x.day>td()?'<span class="nu-race-facts"> '+_rcNextDayLbl()+'</span>':'')+'</span>'
      +'<span class="nu-race-name">'+(x.gone?_rcEsc(x.gone)+' is out':x.field.length+' run')+'</span></span>'
      +'<span class="nu-pk-again">'+(x.gone?'Pick again':'Pick')+'</span></button>';
  };
  return '<section class="nu-pk-needs">'
    +(n.out.length?'<h2 class="nu-ko-h2">Your pick is a non-runner</h2>'+n.out.map(row).join(''):'')
    +(k?'<button class="nu-run-line" aria-expanded="'+_pkNeedOpen+'" onclick="_pkNeedOpen=!_pkNeedOpen;_nuRenderStats()"><span>'+k+' race'+(k===1?'':'s')+' without a pick</span><span class="nu-run-go">'+(_pkNeedOpen?'Hide':'Show')+'</span></button>'
      +(_pkNeedOpen?n.none.map(function(x,i){return row(x,n.out.length+i);}).join(''):''):'')
  +'</section>';
}
async function pkGoTo(i){
  const x=_pkGo[i];
  if(!x)return;
  if(CARDS[cur].id!=='cards')navTo('races');
  // Races may not have been opened yet today
  for(let n=0;n<100&&!rcSwCurrentRaces.length;n++)await new Promise(function(r){setTimeout(r,100);});
  for(let n=0;n<50&&document.getElementById('sw-rc-ui').innerHTML==='';n++)await new Promise(function(r){setTimeout(r,100);});
  if(CARDS[cur].id!=='cards')return; // gone somewhere else while it loaded
  const day=x.day>td()?'tomorrow':'today';
  if(_rcDay!==day)_rcGoDay(day);
  x.go();
  _pkFrom=true;
}
// On a finished Knockout: straight to the next one that day. Non-runners first,
// then the rest of this meeting, then the other courses
function _pkNextHTML(){
  const n=_pkNeeds(_rcTmwOn?_rcTmwToPick():_rcToPick()),here=_rcValNormCourse(_rcSlCourse);
  const x=n.out[0]||n.none.find(function(r){return _rcValNormCourse(r.course)===here;})||n.none[0];
  if(!x)return'';
  _pkGo=[x];
  return '<button class="nu-sl-keep-btn nu-sl-again" onclick="const f=_pkFrom;_pkGo[0].go();_pkFrom=f;">Next: '+x.time+' '+_rcEsc(x.course.replace(/\s*\((AW|IRE|GB)\)\s*$/i,''))+'</button>'
    +'<div class="nu-pk-left">'+(x.gone?_rcEsc(x.gone)+' is a non-runner':(n.none.length===1?'The last race':n.none.length+' races')+' without a pick')+'</div>';
}

async function _pkSend(){
  const s=_pkStore(),ids=Object.keys(s.dirty);
  if(!ids.length||!s.uid)return;
  const put=s.rows.filter(function(r){return s.dirty[r.id];}),gone=ids.filter(function(id){return !put.some(function(r){return r.id===id;});});
  const was=put.map(function(r){return JSON.stringify(r);});
  try{
    if(put.length)await _supa('POST','race_picks',put.map(function(r){return Object.assign({user_id:s.uid},r);}));
    for(const id of gone)await _supa('DELETE','race_picks',null,'user_id=eq.'+s.uid+'&id=eq.'+encodeURIComponent(id));
  }catch(e){console.warn('picks',e.message);return;} // still dirty, so it goes next time
  // Changed again while it was sending: leave that one to be sent
  put.forEach(function(r,i){const now=s.rows.find(function(x){return x.id===r.id;});if(now&&JSON.stringify(now)===was[i])delete s.dirty[r.id];});
  gone.forEach(function(id){if(!s.rows.some(function(r){return r.id===id;}))delete s.dirty[id];});
  _pkKeep();
}
// Sends anything waiting, then fetches the lot
function pkLoad(){
  if(_pkBusy)return _pkBusy;
  const s=_pkStore();
  if(!s.uid)return Promise.resolve();
  _pkBusy=(async function(){
    await _pkSend();
    try{
      const all=[];
      for(let from=0;;from+=1000){
        const resp=await fetch(SUPA_URL+'/rest/v1/race_picks?user_id=eq.'+s.uid+'&order=race_date.desc,race_time.desc,id&limit=1000&offset='+from,{headers:{apikey:SUPA_ANON,Authorization:'Bearer '+_rpToken()}});
        if(!resp.ok)throw new Error(resp.status);
        const page=await resp.json();
        all.push.apply(all,page);
        if(page.length<1000)break;
      }
      const mine=s.rows.filter(function(r){return s.dirty[r.id];});
      s.rows=all.filter(function(r){return !s.dirty[r.id];}).map(function(r){delete r.user_id;if(r.odds!=null)r.odds=+r.odds;return r;}).concat(mine);
      _pkFailed=false;
      _pkKeep();
      await _pkPrices(s);
    }catch(e){_pkFailed=true;}
    _pkBusy=null;
    pkBadge();
    _pkAhead();
  })();
  return _pkBusy;
}

// Prices from the day's cards: what was typed in, or the forecast. Fills a pick
// saved without one, and moves a pick off its forecast once a price is typed.
// Only the price is sent, so it can't undo a result the server has just put in.
const _pkPricedDays={};
async function _pkPrices(s){
  if(!SUPA_USER_ID)return;
  const today=td(),recent=_rcDayPlus(-3),days=[...new Set(s.rows.filter(function(r){
    return r.horses.length===1&&!s.dirty[r.id]&&!_pkPricedDays[r.race_date]&&(r.race_date>=recent||!(r.odds>1));
  }).map(function(r){return r.race_date;}))];
  for(const day of days){
    try{
      const card=await _rcFetchDayPreview(day),by={};
      if(!card||!card.races)continue;
      card.races.forEach(function(race){(race.runners||[]).forEach(function(x){by[_rcTmwKey(x.horse)]=x;});});
      for(const r of s.rows.filter(function(x){return x.race_date===day&&x.horses.length===1&&!s.dirty[x.id];})){
        const x=by[_rcTmwKey(r.horses[0])];
        if(!x)continue;
        const live=_lgParseOdds(x.live_price),fc=_lgParseOdds(x.forecast),p=live||fc;
        if(!p||!(p.dec>1)||p.dec===r.odds||(r.odds>1&&!(fc&&fc.dec===r.odds)))continue; // a price it already had stays
        const resp=await fetch(SUPA_URL+'/rest/v1/race_picks?user_id=eq.'+s.uid+'&id=eq.'+encodeURIComponent(r.id),{method:'PATCH',
          headers:{apikey:SUPA_ANON,Authorization:'Bearer '+_rpToken(),'Content-Type':'application/json'},body:JSON.stringify({odds:p.dec,odds_display:p.text})});
        if(!resp.ok)throw new Error(resp.status);
        r.odds=p.dec;r.odds_display=p.text;
      }
      if(day<today)_pkPricedDays[day]=true;
    }catch(e){console.warn('pick prices',e.message);} // tries again next time
  }
  _pkKeep();
}

// ── Working it out ─────────────────────────────────────────────

const _pkWhen=function(r){return r.race_date+' '+r.race_time;};
function _pkFigure(r){
  const p=String(r.position||'').toUpperCase();
  if(/^\d+$/.test(p))return +p>9?'0':p;
  return p==='RO'?'O':p.charAt(0)||'-';
}
function _pkStats(rows){
  // One horse a race: if a Knockout and a shortlist both ended in a pick, the later one
  const by={};
  rows.filter(function(r){return r.horses.length===1;}).forEach(function(r){
    const k=_pkWhen(r)+_rcValNormCourse(r.course);
    if(!by[k]||String(by[k].picked_at)<String(r.picked_at))by[k]=r;
  });
  const picks=Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return _pkWhen(a)<_pkWhen(b)?1:-1;});
  const done=picks.filter(function(r){return r.status==='done';}),priced=done.filter(function(r){return r.odds>1;});
  const lists=rows.filter(function(r){return r.kind==='shortlist'&&r.status==='done';});
  const cut=function(l){return{n:l.length,w:l.filter(function(r){return r.won;}).length};};
  return{
    picks:picks,done:done,won:cut(done).w,placed:done.filter(function(r){return r.position==='2'||r.position==='3';}).length,
    priced:priced.length,profit:priced.reduce(function(a,r){return a+(r.won?r.odds-1:-1);},0),
    form:done.slice(0,9).reverse(),
    small:cut(done.filter(function(r){return r.field&&r.field<=8;})),big:cut(done.filter(function(r){return r.field>8;})),
    ko:cut(done.filter(function(r){return r.kind==='knockout';})),sl:cut(done.filter(function(r){return r.kind==='shortlist';})),
    lists:cut(lists)
  };
}

// ── The page ───────────────────────────────────────────────────

const _PK_ENOUGH=10; // results before it says what you're good at

function _pkPageHTML(){
  // Show what's on the phone, then the latest when it arrives
  if(Date.now()-_pkAsked>60000){
    _pkAsked=Date.now();
    pkLoad().then(function(){if(_nuStScope()==='picks')_nuRenderStats();});
  }
  const s=_pkStats(_pkStore().rows),need=_pkNeedHTML();
  const note=_pkFailed?'<div class="nu-pk-note2">Couldn’t refresh your picks. Showing what’s saved on this phone.</div>':'';
  if(!s.picks.length&&!s.lists.n){
    if(_pkBusy)return '<div class="nu-empty-txt" style="border-top:none;">Getting your picks…</div>';
    return note+'<div class="nu-empty-card" style="margin-top:14px;"><div class="nu-empty-card-title">No picks yet</div>'
      +'<div class="nu-empty-card-body">Finish a Knockout. Once the race is run, you’ll see how your pick got on here.</div>'
      +'<button class="nu-btn nu-btn-solid-accent" onclick="navTo(\'races\')">Find a race</button></div>';
  }
  return note+need+_pkTicketHTML(s)+_pkGoodHTML(s)+_pkListHTML(s.picks);
}
function _pkTicketHTML(s){
  const n=s.done.length,named=_lgDefaultDisplayName(),name=named==='Member'?'You':named,pct=n?Math.round(100*s.won/n)+'%':'';
  const stat=function(v,l){return '<div><div class="nu-vs-pick-n">'+v+'</div><div class="nu-vs-pick-l">'+l+'</div></div>';};
  return '<div class="nu-vs-pick"><div class="nu-vs-pick-top"><div style="min-width:0;"><div class="nu-vs-tag">How you’re running</div>'
      +'<div class="nu-vs-pick-name" style="font-size:'+_vsFit(name,Math.min(window.innerWidth,480)-34-36-12-(pct?110:0),56)+'px;">'+_rcEsc(name)+'</div></div>'
      +(pct?'<div style="text-align:right;flex-shrink:0;"><div class="nu-vs-pick-price">'+pct+'</div><div class="nu-vs-pick-l" style="font-weight:600;margin-top:5px;">Winners</div></div>':'')+'</div>'
    +(n?'<div class="nu-pk-formlbl">Your form, newest last</div><div class="nu-pk-form" role="img" aria-label="'+s.form.map(function(r){return r.won?'won':_pkFigure(r);}).join(', ')+'">'
        +s.form.map(function(r){return '<span'+(r.won?' class="won"':'')+'>'+_pkFigure(r)+'</span>';}).join('')+'</div>'
      :'<div class="nu-pk-formlbl" style="font-weight:500;font-size:16px;">Your form figures start with your first result.</div>')
    +'<div class="nu-ticket-divider"></div>'
    +'<div class="nu-vs-pick-stats" style="margin-bottom:0;">'+stat(n,n===1?'Result':'Results')+stat(s.won,'Won')+stat(s.placed,'2nd or 3rd')+(s.priced?stat(fmt(s.profit),s.priced<n?'£1 on '+s.priced+' priced':'£1 on each'):'')+'</div>'
  +'</div>';
}
function _pkGoodHTML(s){
  const n=s.done.length;
  let h=s.lists.n?'<div class="nu-pk-line">After cutting the field, the winner was one you kept in <b>'+s.lists.w+' of '+s.lists.n+'</b> race'+(s.lists.n===1?'':'s')+'.</div>':'';
  if(n<_PK_ENOUGH)return h+(n?'<div class="nu-pk-line quiet">After '+_PK_ENOUGH+' results you’ll see what you’re best at. You’re on '+n+'.</div>':'');
  const a=s.small,b=s.big,ra=a.n?a.w/a.n:0,rb=b.n?b.w/b.n:0;
  if(a.n>2&&b.n>2&&Math.abs(ra-rb)>=.1)h+='<div class="nu-pk-line">You’re best in '+(ra>rb?'small fields: <b>'+a.w+' from '+a.n+'</b> with up to 8 runners, <b>'+b.w+' from '+b.n+'</b> in bigger ones':'big fields: <b>'+b.w+' from '+b.n+'</b> with 9 or more, <b>'+a.w+' from '+a.n+'</b> in smaller ones')+'.</div>';
  const bar=function(l,c){return c.n?'<div class="nu-pk-bar"><span>'+l+'</span><span class="nu-pk-track" aria-hidden="true"><span style="width:'+Math.round(100*c.w/c.n)+'%;"></span></span><span><b>'+c.w+'</b> from '+c.n+'</span></div>':'';};
  return h+'<h2 class="nu-ko-h2">Where you’re good</h2>'+bar('Up to 8 runners',a)+bar('9 or more',b)+bar('Knockout',s.ko)+bar('Cut to one',s.sl);
}
function _pkListHTML(picks){
  if(!picks.length)return'';
  const today=td();
  const row=function(r){
    const p=String(r.position||'').toUpperCase();
    const badge=r.status==='pending'?(r.race_date===td()&&_rcCalledOff(r.course,r.race_time)?'Off':r.race_time):r.status==='done'?(/^\d+$/.test(p)?ordinal(p):p):r.status==='void'?'NR':'–';
    const how=r.kind==='knockout'?'Knockout'+(r.beat?', beat '+r.beat:''):'Cut to one';
    const day=r.race_date===today?'Today':new Date(r.race_date+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'});
    const extra=r.status==='void'?'Didn’t run, so it doesn’t count':r.status==='none'?'No result came through':how;
    const cash=r.status==='done'&&r.odds>1?fmt(r.won?r.odds-1:-1):r.status==='pending'&&r.odds_display?_rcEsc(r.odds_display):'';
    return '<div class="nu-pk-row"><span class="nu-pk-badge'+(r.won?' won':'')+'">'+_rcEsc(badge)+'</span><span class="nu-pk-main"><strong>'+_rcEsc(r.horses[0])+'</strong><span>'+extra+'. '+_rcEsc(r.course)+', '+day+'</span></span>'+(cash?'<span class="nu-pk-cash">'+cash+'</span>':'')+'</div>';
  };
  return '<h2 class="nu-ko-h2">Your picks</h2><div class="nu-ko-past">'+picks.slice(0,_pkShown).map(row).join('')+'</div>'
    +(picks.length>_pkShown?'<button class="nu-st-link" onclick="_pkShown+=30;_nuRenderStats()">Show more</button>':'');
}
