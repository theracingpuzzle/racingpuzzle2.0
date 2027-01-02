// ─── VALUE, IN THE NEW DESIGN ─────────────────────────────────────────────
// The Puzzler's figures for a race: the horse worth a look and why, then every
// runner's gap between the market and the Puzzler. What counts as value is
// decided in the database (shortlister.value_now), never here. `signs` is what
// backs a horse up; `record` is how horses like it have done at forecast prices.
const VG_DRIFT=1.25; // a price this much bigger than the forecast gets a warning: 29 of 456 won where the forecasts said 54 (5 Dec 2026 to 1 Jan 2027)
const _vgPicked={};
let _vgOpen=false; // starts closed so the horses come first; stays open from race to race once opened

function _vgRunners(raceId){
  const own=(window._rcChanceRunnersCache||{})[raceId];
  const tmw=own?null:((_rcTomorrowData&&_rcTomorrowData.races)||[]).find(function(r){return r.race_id===raceId;});
  return(own||(tmw&&tmw.runners)||[]).map(function(r){
    const pick=function(a,b){return a!=null?a:b;};
    const fc=r.forecast_price||r.forecast||'',live=r.live_price||'';
    return{cloth:r.cloth,horse:r.horse||'',value:!!r.value_flag,nr:!!r.non_runner,pos:r.finish_pos||null,
      pz:pick(r.live_model_chance,r.model_chance),mk:pick(r.live_market_chance,r.market_chance),
      ev:pick(r.live_ev,r.ev),only:pick(r.model_only,r._only),fair:+pick(r.fair_price_dec,r._fair)||0,
      fc:fc,live:live,price:live||fc,signs:r.signs||null,record:r.record||null,since:r.since||null};
  }).filter(function(r){return !r.nr&&r.pz!=null&&r.mk!=null;});
}
// Value first, best first; then the biggest gaps in the horse's favour
function _vgSort(l){return l.slice().sort(function(a,b){return(b.value-a.value)||(a.value?(b.ev||0)-(a.ev||0):(b.pz-b.mk)-(a.pz-a.mk));});}

function vgSays(raceId){
  const l=_vgRunners(raceId),v=_vgSort(l).filter(function(r){return r.value;});
  if(!v.length)return'Puzzler: nothing at a value price';
  if(l.some(function(r){return r.pos;}))return'Puzzler’s value: '+v.map(function(r){return r.horse;}).slice(0,2).join(' and ')+(v.length>2?' and '+(v.length-2)+' more':'');
  return v.length>2?v.length+' horses worth a look':'Worth a look: '+v.map(function(r){return r.horse+(r.price?' at '+r.price:'');}).join(' and ');
}
function _vgOrd(n){return n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');}
function _vgPlace(s,n){return(s[1]?'joint ':'')+(s[0]===1?'best':_vgOrd(s[0]))+(n?' of '+n:'');}
function _vgSigns(s){
  const line=function(name,x,say){return[!!x&&x[0]<=2,name+': '+(x?say(x):'none')];};
  const spot=+s.spot||0;
  return[line('Best rating',s.best,function(x){return _vgPlace(x,s.n);}),line('Last run’s rating',s.last,function(x){return _vgPlace(x,s.n);}),line('Topspeed',s.speed,function(x){return _vgPlace(x,s.n);}),
    [spot>=.6,'Spotlight: '+(spot>=1?'its pick':spot>=.6?'main danger':spot>0?'liked, not its pick':'not picked out')]]
    .sort(function(a,b){return b[0]-a[0];});
}
// Why a horse that isn't value isn't, in one line
function _vgWhyNot(r){
  if(r.only==null)return'';
  if(!((r.ev||0)>=.1))return'Not value at '+r.price+'.';
  const s=r.signs||{},d=_prcDec(r.price);
  if(s.hcp===false)return'It looks big, but this isn’t a handicap, and the Puzzler’s value has done badly outside them.';
  if(d>17||_prcDec(r.fc)>17)return'It looks big, but value over 16/1 hasn’t been winning.';
  if(!s.count)return'It looks big, but none of the signs back it up.';
  return'It only looks big because the price has gone out.';
}
// £1 on every horse the rule has picked since it began, at starting price. The
// races before then don't count: the rule was chosen by looking back at them.
function _vgSince(s){
  if(!s)return'';
  const pl=+s[2]||0;
  return'<div class="vg-pl">£1 on each since 2 January: '+(!s[0]?'no results yet.':'<b>'+(Math.abs(pl)<.005?'level':'£'+Math.abs(pl).toFixed(2)+(pl>0?' up':' down'))+'</b> at starting price, '+s[1]+' won from '+s[0]+'.')+'</div>';
}
function _vgCard(r,run){
  const now=_prcDec(r.live),was=_prcDec(r.fc),drift=now>1&&was>1&&now/was>=VG_DRIFT;
  const fair=PRC_LADDER.find(function(p){return _prcDec(p)>=r.fair-.005;});
  const moved=!r.live?'That’s the forecast price.':now===was||!(was>1)?'':now>was?'It was '+r.fc+' in the forecast.':'It’s come in from '+r.fc+' in the forecast.';
  const s=r.signs,signs=s?_vgSigns(s):[],n=signs.filter(function(x){return x[0];}).length;
  const tag=run?(r.pos?(r.pos===1?'Won':'Finished '+_vgOrd(r.pos)):'Didn’t finish'):r.value?'Worth a look':'';
  return'<div class="vg-card">'
    +(tag?'<div class="vg-tag">'+tag+'</div>':'')
    +'<div class="vg-hd"><h3>'+_rcEsc(r.horse)+'</h3><span class="vg-price'+(r.live?'':' fc')+'">'+_rcEsc(r.price||'—')+'</span></div>'
    +'<p>'+(r.only==null?'It has no ratings, so this is the market’s view.':fair?'The Puzzler makes it <b>'+fair+'</b>. ':'')+_rcEsc(moved)+'</p>'
    +(!r.value&&!run&&_vgWhyNot(r)?'<p>'+_rcEsc(_vgWhyNot(r))+'</p>':'')
    +(drift&&!run?'<div class="vg-warn"><b>Big drift from '+_rcEsc(r.fc)+'.</b> Horses that go out this far have won about half as often as their forecast price said.</div>':'')
    +(s?'<div class="vg-signs"><strong>'+(n?n+' of 4 signs back it up':'No signs back it up')+'</strong>'+signs.map(function(x){return'<div class="'+(x[0]?'y':'n')+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+(x[0]?'M4 12.5l5.5 5.5L20 6.5':'M6 12h12')+'"/></svg>'+_rcEsc(x[1])+'</div>';}).join('')+'</div>':'')
    +(r.value&&r.record&&r.record[0]?'<div class="vg-rec"><b>'+r.record[1]+' won from '+r.record[0]+'</b> like this since 5 December. Their forecast prices said '+Math.round(r.record[2])+'.'+_vgSince(r.since)+'</div>':'')
  +'</div>';
}
function vgHTML(raceId){
  const l=_vgSort(_vgRunners(raceId));
  if(!l.length)return'';
  const run=l.some(function(r){return r.pos;}),mine=_vgPicked[raceId];
  const on=l.find(function(r){return String(r.cloth)===String(mine);})||(l[0].value?l[0]:null);
  const top=Math.max.apply(null,l.map(function(r){return Math.max(r.pz,r.mk);}))*1.04,at=function(v){return(v/top*100).toFixed(1)+'%';};
  return(on?_vgCard(on,run):'<p class="vg-none">Nothing here is at a value price. Tap a horse to see how the Puzzler rates it.</p>')
    +'<div class="vg-key"><span><i class="mk"></i>Market</span><span><i class="pz"></i>Puzzler</span><span>Chance of winning</span></div>'
    +'<div class="vg-rows">'+l.map(function(r){
      return'<button type="button" class="vg-row'+(r.value?' val':'')+'" aria-pressed="'+(r===on)+'" onclick="vgPick(this,\''+_rcEsc(raceId)+'\',\''+_rcEsc(r.cloth)+'\')" aria-label="'+_rcEsc(r.horse+', '+r.price+', Puzzler '+_nuPct(r.pz)+', market '+_nuPct(r.mk))+'">'
        +'<span class="vg-who"><b>'+_rcEsc(r.horse)+'</b><span>'+_rcEsc(r.price||'')+'</span></span>'
        +'<span class="vg-line"><u style="left:'+at(Math.min(r.pz,r.mk))+';width:'+at(Math.abs(r.pz-r.mk))+'"></u><i class="mk" style="left:'+at(r.mk)+'"></i><i class="pz" style="left:'+at(r.pz)+'"></i></span>'
        +'<span class="vg-pct">'+_nuPct(r.mk)+'<b>'+_nuPct(r.pz)+'</b></span></button>';
    }).join('')+'</div>';
}
function vgPick(btn,raceId,cloth){
  _vgPicked[raceId]=cloth;
  const box=btn.closest('.vg');
  box.innerHTML=vgHTML(raceId);
  const card=box.querySelector('.vg-card');
  if(card&&card.getBoundingClientRect().top<60)card.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  const again=box.querySelector('.vg-row[aria-pressed=true]');if(again)again.focus({preventScroll:true});
}
// The line on the race page that opens it
function vgLineHTML(raceId){
  if(!_vgRunners(raceId).length)return'';
  return'<div class="nu-pz-line"><button type="button" class="nu-pz-btn" aria-expanded="'+_vgOpen+'" onclick="vgToggle(this)"><span data-pz-says="'+_rcEsc(raceId)+'">'+_rcEsc(vgSays(raceId))+'</span><span class="nu-pz-go">'+(_vgOpen?'Hide':'See why')+'</span></button>'
    +'<div class="vg" data-race-id="'+_rcEsc(raceId)+'"'+(_vgOpen?'':' hidden')+'>'+vgHTML(raceId)+'</div></div>';
}
function vgToggle(btn){
  _vgOpen=!_vgOpen;
  btn.setAttribute('aria-expanded',_vgOpen);
  btn.querySelector('.nu-pz-go').textContent=_vgOpen?'Hide':'See why';
  btn.nextElementSibling.hidden=!_vgOpen;
}
// A price typed in moves every runner
function vgRedraw(raceId){
  const id=CSS.escape(raceId);
  document.querySelectorAll('.vg[data-race-id="'+id+'"]').forEach(function(b){b.innerHTML=vgHTML(raceId);});
  document.querySelectorAll('[data-pz-says="'+id+'"]').forEach(function(s){s.textContent=vgSays(raceId);});
}
