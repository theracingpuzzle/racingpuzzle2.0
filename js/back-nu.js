// ─── BACK IT WHEN (new design) ─────────────────────────────────────────────
// When you'd back a horse you track: e.backWhen = {m, g, t, p}, each left out if
// it doesn't matter. Only ever what you chose, and only ever checked against the
// race it's in: m highest mark (handicaps only), g ground, t trip, p lowest price.

const BW_GROUND=[
  ['q','Good to firm or faster','good to firm or faster',['Good to Firm','Firm']],
  ['g','Good','good',['Good']],
  ['s','Good to soft','good to soft',['Good to Soft']],
  ['h','Soft or heavy','soft or heavy',['Soft','Heavy']],
  ['a','All-weather','all-weather',['Standard','Standard to Slow']],
];
// [key, label, least and most furlongs, trips kept in the horse's old list]
const BW_JUMPS=[['j20','Up to 2m 4f',0,21,['2m','2m2f','2m4f']],['j22','2m 5f to 7f',21,23.4,['2m6f']],['j24','3m or more',23.4,99,['3m+']]];
const BW_FLAT=[['f5','5f',0,5.5,['5f']],['f6','6f',5.5,6.5,['6f']],['f7','7f',6.5,7.5,['7f']],['f8','1m',7.5,8.5,['1m']],['f10','1m 1f to 3f',8.5,11.5,['1m1f','1m2f']],['f12','1m 4f or more',11.5,99,['1m4f','1m6f','2m']]];
const BW_TRIPS=BW_JUMPS.concat(BW_FLAT);

function bwOf(e){const b=e&&e.backWhen;return b&&(b.m||b.p||(b.g||[]).length||(b.t||[]).length)?b:null;}
function _bwOr(l){return l.length<2?l.join(''):l.slice(0,-1).join(', ')+' or '+l[l.length-1];}
function _bwGroundSay(b){return _bwOr(BW_GROUND.filter(function(x){return(b.g||[]).includes(x[0]);}).map(function(x){return x[2];}));}
function _bwTripSay(b){return _bwOr(BW_TRIPS.filter(function(x){return(b.t||[]).includes(x[0]);}).map(function(x,i){return i?x[1]:x[1].replace(/^Up/,'up');}));}
// "117 or lower, 3m or more, good or good to soft, 5/1 or bigger"
function bwSay(e){
  const b=bwOf(e);if(!b)return'';
  return[b.m?b.m+' or lower':'',_bwTripSay(b),_bwGroundSay(b),b.p?b.p+' or bigger':''].filter(Boolean).join(', ').replace(/^./,function(c){return c.toUpperCase();});
}

// ── Its race, and how many of them it meets ──
function _bwFind(races,e){
  const k=_rcHorseKey(e.horse);
  for(const race of races||[]){
    if(_rcIsAbandoned(race))continue;
    const r=(race.runners||race.horses||[]).find(function(x){return!_rcIsRunnerNR(x)&&!/^nr$/i.test(x.status||'')&&_rcHorseKey(x.horse||x.name)===k;});
    if(r)return{race:race,r:r};
  }
  return null;
}
// {race, r, day}: today's race while it's still to run, else tomorrow's. null for none
function bwRun(e){
  const c=window._todayMeetingsCacheDate===td()&&window._todayMeetingsCache,now=c&&_bwFind(c.racecards||c.races,e);
  if(now&&hpToday(e)&&hpToday(e).next)return Object.assign(now,{day:'today'});
  const tmw=_frDays(_coTmw.day)===-1&&_bwFind(_coTmw.races,e);
  return tmw?Object.assign(tmw,{day:'tomorrow'}):null;
}
function _bwGroundKey(s){
  s=String(s||'').toLowerCase().replace(/\s*[\/(].*$/,'').trim();
  return/standard|slow|fast|polytrack|tapeta|all.?weather/.test(s)?'a':/^(soft|heavy|yielding to soft|very soft)/.test(s)?'h':/soft|yielding/.test(s)?'s':/firm|hard/.test(s)?'q':/^good/.test(s)?'g':'';
}
// The price typed today, else the feed's, else the forecast: [price, where it's from]
function _bwPrice(x){
  const m=x.day==='today'&&_tdPrices.day===td()&&_tdPrices.by[_rcTmwKey(x.r.horse||x.r.name)]||{};
  const l=[[m.live,''],[x.r.sp,''],[m.forecast,' forecast']].map(function(p){return[_rvOdds(p[0]),p[1]];}).find(function(p){return _prcDec(p[0])>1;});
  return l||['',''];
}
// [{k, want, is, ok, no}]. ok is null where there's nothing to go on yet; no says what's wrong
function bwCheck(e,x){
  const b=bwOf(e),out=[];if(!b||!x)return out;
  const race=x.race,name=String(race.race_name||race.name||'');
  if(b.m&&/handicap|nursery/i.test(name)&&!/non.handicap/i.test(name)){
    const or=orNumber(x.r.ofr||x.r['or']||x.r.official_rating);
    out.push({k:'m',want:b.m+' or lower',is:or?'Off '+or:'No mark given',ok:or?or<=b.m:null,no:'Its mark is too high'});
  }
  if((b.t||[]).length){
    const d=formatDist(race.distance_f||race.distance_round||race.distance||race.dist||''),f=_distToFurlongs(d),on=BW_TRIPS.filter(function(t){return b.t.includes(t[0]);});
    const ok=f?on.some(function(t){return f>=t[2]&&f<t[3];}):null;
    out.push({k:'t',want:_bwTripSay(b).replace(/^./,function(c){return c.toUpperCase();}),is:d||'No trip given',ok:ok,no:f&&f<Math.min.apply(null,on.map(function(t){return t[2];}))?'The trip is too short':f&&f>=Math.max.apply(null,on.map(function(t){return t[3];}))?'The trip is too long':'The trip isn’t one you said'});
  }
  if((b.g||[]).length){
    const at=String(race.going||race.going_description||'').replace(/\s*\(.*$/,'').replace(/ To /g,' to ').trim(),k=_bwGroundKey(at),order='qgsh',i=order.indexOf(k),l=b.g.map(function(g){return order.indexOf(g);}).filter(function(n){return n>=0;});
    out.push({k:'g',want:_bwGroundSay(b).replace(/^./,function(c){return c.toUpperCase();}),is:at||'No going given',ok:k?b.g.includes(k):null,
      no:k==='a'?'It’s on the all-weather':!l.length?'It’s on turf':i<Math.min.apply(null,l)?'The ground is too quick':i>Math.max.apply(null,l)?'The ground is too soft':'The ground isn’t what you said'});
  }
  if(b.p){const p=_bwPrice(x),d=_prcDec(p[0]);out.push({k:'p',want:b.p+' or bigger',is:d?(p[0]==='1/1'?'Evens':p[0])+p[1]:'No price yet',ok:d?d>=_prcDec(b.p)-.001:null,no:'The price is too short'});}
  return out;
}
// "Meets all 4", "3 of 4. The price is too short", "3 of 4. No price yet"
function bwVerdict(l){
  if(!l.length)return'';
  const n=l.filter(function(c){return c.ok;}).length,bad=l.find(function(c){return c.ok===false;}),wait=l.find(function(c){return c.ok===null;});
  return n===l.length?(n===1?'Meets what you said':n===2?'Meets both':'Meets all '+n):n+' of '+l.length+'. '+(bad?bad.no:wait.is);
}
function bwRowsHTML(l){
  const mark={true:'<path d="M4 12l6 6L20 6" stroke-width="3.5"/>',false:'<path d="M6 6l12 12M18 6L6 18" stroke-width="3.5"/>',null:'<circle cx="12" cy="12" r="8.5" stroke-width="2.5" stroke-dasharray="4 4"/>'};
  return'<ul class="nu-bw-rows">'+l.map(function(c){return'<li><svg role="img" aria-label="'+(c.ok?'Yes':c.ok===false?'No':'Not known yet')+'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+mark[c.ok]+'</svg><span>'+esc(c.want)+'</span><small>'+esc(c.is)+'</small></li>';}).join('')+'</ul>';
}

// ── Saying when ──
// bwOpen({horse, jumps, hints, was}, what's set, done): done is given the new one.
let _bw=null; // {o, b, jumps, done, from}
function bwEdit(id,after){
  const e=_rvEntry(id);if(!e)return;
  bwOpen(bwAbout(e),e.backWhen,function(b){const now=_rvEntry(id);if(!now)return;bwPut(now,b);now.updatedAt=Date.now();save();if(after)after();else _nuRenderWatchlist();_lgToast('Saved');});
}
// What to show beside each question: its mark, and what it did last time
function bwAbout(e){
  const last=tkLastRun(e),pos=last&&parseInt(last.position),going=last&&String(last.going||last.groundConditions||'').replace(/\s*\(.*$/,''),f=last&&_distToFurlongs(formatDist(last.distance));
  const or=orNumber(e.currentRating),mr=parseFloat(e.myRating)||0;
  return{horse:e.horse,or:or,mr:mr,jumps:e.surface==='jumps'||!e.surface&&f>=16,price:last?_rvOdds(last.odds):'',
    hints:{m:or&&mr?'Now '+or+', you have it '+mr:or?'Now '+or:mr?'You have it '+mr:'',
      g:going?(pos?ordinal(pos)+' on ':'Ran on ')+going.toLowerCase()+' last time':'',t:last&&last.distance?(_rvTrip(last.distance)||last.distance)+' last time':'',p:last&&/\d/.test(_rvOdds(last.odds))?last.odds+' last time':''},
    was:bwOf(e)?'':_hpWants(e).line};
}
// Saves it, and keeps the ground and trips that Checks, Festivals and the classic design read in step
function bwPut(e,b){
  const had=bwOf(e)||{},g=b&&b.g||[],t=b&&b.t||[],all=function(list,on,i){return list.filter(function(x){return on.includes(x[0]);}).reduce(function(a,x){return a.concat(x[i]);},[]);};
  if(g.length||(had.g||[]).length)e.goingPrefs=all(BW_GROUND,g,3);
  if(t.length||(had.t||[]).length)e.distancePref=all(BW_TRIPS,t,4).join(', ');
  e.backWhen=bwOf({backWhen:b})?b:null;
}
function bwOpen(o,b,done){
  bwClose();
  b=Object.assign({g:[],t:[]},JSON.parse(JSON.stringify(b||{})));
  _bw={o:o,b:b,jumps:b.t.length?/^j/.test(b.t[0]):!!o.jumps,done:done,from:document.activeElement};
  const el=document.createElement('div');el.id='bw-modal';el.className='wlf-modal nu-wlc-modal nu-wle-modal';
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Back '+o.horse+' when');
  el.addEventListener('keydown',function(ev){if(ev.key==='Escape')bwClose();});
  document.body.appendChild(el);_bwDraw();
  el.querySelector('button').focus({preventScroll:true});
}
function bwClose(){const el=document.getElementById('bw-modal');if(!el)return;el.remove();const f=_bw&&_bw.from;_bw=null;if(f&&f.isConnected)f.focus({preventScroll:true});}
function _bwDraw(){
  const el=document.getElementById('bw-modal'),o=_bw.o,b=_bw.b,sc=el.querySelector('.nu-lbo-screen'),top=sc?sc.scrollTop:0,at=document.activeElement&&document.activeElement.dataset?document.activeElement.dataset.v:'';
  const q=function(k,t,html){return'<section aria-label="'+t+'"><div class="nu-bw-q"><h2>'+t+'</h2>'+(o.hints[k]?'<small>'+esc(o.hints[k])+'</small>':'')+'</div>'+html+'</section>';};
  const step=function(k,v,less,more){return'<div class="nu-bw-step"><button type="button" data-v="'+k+'-" aria-label="'+less+'" onclick="_bwStep(\''+k+'\',-1)">−</button><div aria-live="polite"><b'+(v?'':' class="any"')+'>'+(v||'Any')+'</b>'+(v?'<button type="button" data-v="'+k+'x" onclick="delete _bw.b.'+k+';_bwDraw()">Any will do</button>':'')+'</div><button type="button" data-v="'+k+'+" aria-label="'+more+'" onclick="_bwStep(\''+k+'\',1)">+</button></div>';};
  const tiles=function(k,l,cls){return'<div class="nu-tiles snug'+cls+'">'+l.map(function(x){return whyTile(x[0],x[1],b[k].includes(x[0]),'_bwTap'+k.toUpperCase());}).join('')+'</div>';};
  const ground=BW_GROUND.filter(function(x){return x[0]!=='a'||!_bw.jumps||b.g.includes('a');});
  el.innerHTML='<div class="nu-lbo-screen"><div class="nu-lbo-wrap"><div class="nu-lbo-topbar"><button class="nu-auth-back accent" type="button" onclick="bwClose()">'+_NU_BF_BACK+'Cancel</button></div>'
    +'<div><h1 class="nu-lbo-title">Back '+esc(o.horse)+' when</h1><p class="nu-bw-p">Fill in what matters to you. Leave the rest.</p>'
      +(o.was?'<p class="nu-bw-p">You had it wanting '+esc(o.was.replace(/\b(Good|Firm|Soft|Heavy|Standard|Slow|Yielding)\b/g,function(x){return x.toLowerCase();}))+'.</p>':'')+'</div>'
    +q('m','Its mark is no higher than',step('m',b.m,'Lower mark','Higher mark'))
    +q('g','The ground is',tiles('g',ground,''))
    +q('t','The trip is',tiles('t',_bw.jumps?BW_JUMPS:BW_FLAT,' three')+'<button type="button" class="nu-rv-link" data-v="sw" onclick="_bw.jumps=!_bw.jumps;_bw.b.t=[];_bwDraw()">'+(_bw.jumps?'Show Flat trips':'Show jumps trips')+'</button>')
    +q('p','The price is at least',step('p',b.p==='1/1'?'Evens':b.p,'Shorter price','Bigger price'))
    +'</div><div class="nu-wle-save"><button type="button" class="nu-btn nu-btn-solid-accent" data-v="save" onclick="_bwSave()">Save</button></div></div>';
  el.querySelector('.nu-lbo-screen').scrollTop=top;
  const f=at&&([...el.querySelectorAll('[data-v]')].find(function(x){return x.dataset.v===at;}));if(f)f.focus({preventScroll:true});
}
function _bwFlip(k,v){const l=_bw.b[k],i=l.indexOf(v);if(i>-1)l.splice(i,1);else l.push(v);_bwDraw();}
function _bwTapG(v){_bwFlip('g',v);}
function _bwTapT(v){_bwFlip('t',v);}
// The first tap starts from your rating, or the price it was last time
function _bwStep(k,n){
  const b=_bw.b,o=_bw.o;
  if(k==='m')b.m=b.m?Math.min(200,Math.max(1,b.m+n)):o.mr||o.or||100;
  else b.p=b.p?_prcStep(b.p,n)||b.p:_prcDec(o.price)>1?o.price:'4/1';
  _bwDraw();
}
function _bwSave(){
  const b=_bw.b,done=_bw.done,out={};
  if(b.m)out.m=b.m;if(b.g.length)out.g=BW_GROUND.map(function(x){return x[0];}).filter(function(x){return b.g.includes(x);});
  if(b.t.length)out.t=BW_TRIPS.map(function(x){return x[0];}).filter(function(x){return b.t.includes(x);});if(b.p)out.p=b.p;
  bwClose();done(Object.keys(out).length?out:null);
}
// The white strip along the bottom of a horse's card
function bwStripHTML(say,tap){
  return'<button type="button" class="nu-tt-back" onclick="'+tap+'"><span><small>Back it when</small>'+(say?esc(say):'Not said yet')+'</span><u>'+(say?'Change':'Set it')+'</u></button>';
}

// ── Your horses today ──
// Everything of yours still to run, checked. Ones only waiting on a price stay up
// top with what they meet; the rest drop to a line that says why.
function _bwToday(){
  return getWL().filter(function(e){return !tkGone(e);}).map(function(e){const x=bwRun(e);return x&&x.day==='today'?{e:e,x:x,l:bwCheck(e,x)}:null;}).filter(Boolean)
    .sort(function(a,b){return timeToMins(_rcRaceTime(a.x.race),a.x.race.course)-timeToMins(_rcRaceTime(b.x.race),b.x.race.course);});
}
function bwTodayLinkHTML(){
  const l=_bwToday();if(!l.length)return'';
  const all=l.filter(function(h){return h.l.length&&h.l.every(function(c){return c.ok;});}).length,said=l.filter(function(h){return bwOf(h.e);}).length;
  return'<button type="button" class="nu-bw-link" onclick="bwTodayOpen()"><span><b>Back it when</b><span>'+(said?(all?all+(all===1?' meets':' meet')+' everything you said':'None meets everything you said yet'):'Say when you’d back the '+(l.length===1?'one that runs':l.length+' that run')+' today')+'</span></span>'+_RC_CHEV+'</button>';
}
function bwTodayOpen(){
  bwTodayClose();
  const el=document.createElement('div');el.id='bw-today';el.className='wlf-modal nu-wlc-modal nu-rv-modal';
  el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Your horses today');
  el.addEventListener('keydown',function(ev){if(ev.key==='Escape')bwTodayClose();});
  document.body.appendChild(el);_bwTodayDraw();_tdLoadPrices();
  el.querySelector('button').focus({preventScroll:true});
}
function bwTodayClose(){const el=document.getElementById('bw-today');if(el)el.remove();}
function _bwTodayDraw(){
  const el=document.getElementById('bw-today');if(!el)return;
  const sc=el.querySelector('.nu-lbo-screen'),top=sc?sc.scrollTop:0,l=_bwToday(),n=function(h){return h.l.filter(function(c){return c.ok;}).length;};
  const near=function(h){return h.l.length&&!h.l.some(function(c){return c.ok===false&&c.k!=='p';});},full=function(h){return n(h)===h.l.length;};
  const up=l.filter(near).sort(function(a,b){return full(b)-full(a);}),out=l.filter(function(h){return h.l.length&&!near(h);}),none=l.filter(function(h){return!h.l.length;});
  const at=function(h){return _rcRaceTime(h.x.race)+' '+String(h.x.race.course||h.x.race.venue||'').replace(/\s*\((IRE|GB)\)\s*$/i,'');};
  const race=function(h){return'bwTodayClose();_todayOpenRacecard(\''+jsq(h.x.race.course||h.x.race.venue||'')+'\',\''+jsq(_rcRaceTime(h.x.race))+'\',\''+jsq(h.e.horse)+'\')';};
  el.innerHTML='<div class="nu-lbo-screen"><div class="nu-lbo-wrap"><div class="nu-lbo-topbar"><button class="nu-auth-back" type="button" onclick="bwTodayClose()">'+_NU_BF_BACK+'Today</button></div>'
    +'<div><h1 class="nu-lbo-title">Your horses today</h1><p class="nu-bw-p">'+(l.length?'Checked against what you said you’d want.':'None of yours is still to run today.')+'</p></div>'
    +up.map(function(h){return'<div class="nu-bw-card"><h2>'+esc(h.e.horse)+'</h2><p>'+esc(at(h))+'</p><strong>'+esc(bwVerdict(h.l))+'</strong>'+bwRowsHTML(h.l)+'<button type="button" onclick="'+race(h)+'">See the race</button></div>';}).join('')
    +(out.length||none.length?'<div class="nu-bw-out">'+out.map(function(h){const bad=h.l.find(function(c){return c.ok===false&&c.k!=='p';});return'<button type="button" onclick="'+race(h)+'"><span><b>'+esc(h.e.horse)+'</b>'+esc(at(h)+'. '+bad.no)+'</span><em>'+n(h)+' of '+h.l.length+'</em></button>';}).join('')
      +none.map(function(h){const set=bwOf(h.e);return'<button type="button" onclick="'+(set?race(h):'bwEdit(\''+h.e.id+'\',bwTodayDone)')+'"><span><b>'+esc(h.e.horse)+'</b>'+esc(at(h)+'. '+(set?'Not a handicap, so its mark doesn’t count':'You haven’t said when you’d back it'))+'</span>'+(set?'':'<em class="add">Add</em>')+'</button>';}).join('')+'</div>':'')
    +'</div></div>';
  el.querySelector('.nu-lbo-screen').scrollTop=top;
}
function bwTodayDone(){_bwTodayDraw();checkWatchlistRunners((window._todayMeetingsCache&&(window._todayMeetingsCache.racecards||window._todayMeetingsCache.races))||[]);}
