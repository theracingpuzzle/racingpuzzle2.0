// ─── FESTIVALS (new design) ────────────────────────────────────────────────
// The big meetings ahead, which of your horses are aimed at which race, and your
// one where two or more meet. A horse's race is an ordinary target with no day on
// it (e.targets: race and track), as days move from year to year: festOf(t) works
// out which festival it belongs to. Your one is kept in D.settings.festPicks.

// ── A horse's age ──
// Every horse is a year older on 1 January. What's saved is its age when it was
// added, unless it's run in a race only for two or three-year-olds, which settles it.
const _HA_TWO=/\bnursery\b|two[- ]year[- ]old|\b2yo\b|\b(coventry|albany|norfolk|queen mary|chesham|windsor castle|cheveley park|middle park|cornwallis|july|duchess of cambridge|lowther|gimcrack|mill reef|superlative|vintage|molecomb|richmond|acomb|railway|beresford|anglesey|dewhurst|moyglare stud|rockfel|oh so sharp|somerville|flying childers|champagne|horris hill|marygate|woodcote|national) stakes\b|fillies. mile|^(albany|coventry|norfolk|queen mary|chesham|molecomb)$/i;
const _HA_THREE=/\b(st james.?s? palace|commonwealth cup|britannia|jersey stakes|king edward vii|hampton court|ribblesdale|queen.?s vase|great voltigeur|st leger|silver bowl|2000 guineas|1000 guineas|heron stakes|dante stakes|musidora|melrose)\b|^(betfred )?(derby|oaks)\b/i;
function _haYear(e){return e.createdAt?new Date(e.createdAt).getFullYear():+td().slice(0,4);}
function horseAge(e,day){
  const y=+(day||td()).slice(0,4),runs=(D.reviews||[]).filter(function(r){return r.profileId===e.id&&r.date&&r.raceName;});
  const born=function(re,n){const l=runs.filter(function(r){return re.test(r.raceName)&&!/irish st leger/i.test(r.raceName);}).map(function(r){return+r.date.slice(0,4)-n;});return l.length?Math.max.apply(null,l):0;};
  const b=born(_HA_TWO,2)||born(_HA_THREE,3);
  if(b)return y-b;
  return+e.age?+e.age+y-_haYear(e):0;
}
// What to save so that it reads as the age typed today
function horseAgeSaved(e,typed){return typed?Math.max(1,typed-(+td().slice(0,4)-_haYear(e))):0;}

// ── The races ──
// Name|trip|ages|F for fillies and mares, H for a handicap. As run in 2026, or the
// 2027 list where it was out. A race that changes only needs changing here.
const FESTS=[
  {k:'dublin',name:'Dublin Racing Festival',course:'Leopardstown',of:['Irish Gold Cup','Irish Champion Hurdle'],jumps:true,races:`
Irish Gold Cup|3m|5+
Irish Champion Hurdle|2m|4+
Dublin Chase|2m1f|5+
Irish Arkle|2m1f|5+
Ladbrokes Novice Chase|2m5f|5+
Nathaniel Lacy Novice Hurdle|2m6f|5+
Tattersalls Novice Hurdle|2m|5+
Spring Juvenile Hurdle|2m|4`},
  {k:'cheltenham',name:'Cheltenham Festival',course:'Cheltenham',jumps:true,races:`
Supreme Novices’ Hurdle|2m|4+
Arkle Chase|2m|5+
Juvenile Handicap Hurdle|2m|4|H
Ultima Handicap Chase|3m1f|5+|H
Champion Hurdle|2m|4+
Festival Plate|2m4f|5+|H
National Hunt Chase|3m6f|5+|H
Turners Novices’ Hurdle|2m5f|4+
Brown Advisory Novices’ Chase|3m|5+
BetMGM Cup|2m5f|4+|H
Cross Country Chase|3m6f|5+|H
Champion Chase|2m|5+
Grand Annual|2m|5+|H
Champion Bumper|2m|4+
Mares’ Novices’ Hurdle|2m1f|4+|F
Jack Richards Novices’ Chase|2m4f|5+|H
Mares’ Hurdle|2m4f|4+|F
Stayers’ Hurdle|3m|4+
Ryanair Chase|2m4f|5+
Pertemps Final|3m|5+|H
Kim Muir|3m2f|5+|H
Triumph Hurdle|2m1f|4
County Hurdle|2m1f|5+|H
Mares’ Chase|2m4f|5+|F
Albert Bartlett|3m|4+
Cheltenham Gold Cup|3m2f|5+
Hunters’ Chase|3m2f|5+
Martin Pipe|2m4f|4+|H`},
  {k:'aintree',name:'Grand National Meeting',course:'Aintree',jumps:true,races:`
Manifesto Novices’ Chase|2m4f|5+
Juvenile Hurdle|2m1f|4
Aintree Bowl|3m1f|5+
Aintree Hurdle|2m4f|4+
Foxhunters’ Chase|2m5f|6+
Red Rum Chase|2m|5+|H
Top Novices’ Hurdle|2m1f|4+
Mildmay Novices’ Chase|3m1f|5+
Melling Chase|2m4f|5+
Topham Chase|2m5f|5+|H
Sefton Novices’ Hurdle|3m|4+
Mersey Novices’ Hurdle|2m4f|4+
Maghull Novices’ Chase|2m|5+
Liverpool Hurdle|3m|4+
Grand National|4m2f|7+|H`},
  {k:'punchestown',name:'Punchestown Festival',course:'Punchestown',jumps:true,races:`
Punchestown Champion Chase|2m|5+
Champion Novice Hurdle|2m|5+
Punchestown Gold Cup|3m|5+
Champion Novice Chase|3m|5+
Punchestown Bumper|2m|4+
Champion Stayers’ Hurdle|3m|4+
Ryanair Novice Chase|2m|5+
Punchestown Champion Hurdle|2m|4+
Mares’ Champion Hurdle|2m4f|4+|F
Champion Four Year Old Hurdle|2m|4`},
  {k:'guineas',name:'Guineas Festival',course:'Newmarket',races:`
2000 Guineas|1m|3
1000 Guineas|1m|3|F
Palace House Stakes|5f|3+
Jockey Club Stakes|1m4f|4+
Dahlia Stakes|1m1f|4+|F
Pretty Polly Stakes|1m2f|3|F
Newmarket Stakes|1m2f|3
King Charles II Stakes|7f|3`},
  {k:'chester',name:'May Festival',course:'Chester',races:`
Chester Cup|2m2f|4+|H
Chester Vase|1m4f|3
Cheshire Oaks|1m3f|3|F
Dee Stakes|1m2f|3
Ormonde Stakes|1m5f|4+
Huxley Stakes|1m2f|4+`},
  {k:'dante',name:'Dante Festival',course:'York',races:`
Dante Stakes|1m2f|3
Musidora Stakes|1m2f|3|F
Duke of York Stakes|6f|3+
Middleton Stakes|1m2f|4+|F
Yorkshire Cup|1m6f|4+
Marygate Stakes|5f|2|F`},
  {k:'derby',name:'Derby Festival',course:'Epsom',races:`
Derby|1m4f|3
Oaks|1m4f|3|F
Coronation Cup|1m4f|4+
Woodcote Stakes|6f|2
Princess Elizabeth Stakes|1m1f|3+|F
Epsom Dash|5f|3+|H`},
  {k:'ascot',name:'Royal Ascot',course:'Ascot',races:`
Queen Anne Stakes|1m|4+
Coventry Stakes|6f|2
King Charles III Stakes|5f|3+
St James’s Palace Stakes|1m|3
Ascot Stakes|2m4f|4+|H
Wolferton Stakes|1m2f|4+
Copper Horse Stakes|1m6f|4+|H
Queen Mary Stakes|5f|2|F
Queen’s Vase|1m6f|3
Duke of Cambridge Stakes|1m|4+|F
Prince of Wales’s Stakes|1m2f|4+
Royal Hunt Cup|1m|3+|H
Kensington Palace Stakes|1m|4+|FH
Windsor Castle Stakes|6f|2
Chesham Stakes|7f|2
King George V Stakes|1m4f|3|H
Ribblesdale Stakes|1m4f|3|F
Gold Cup|2m4f|4+
Britannia Stakes|1m|3|H
Hampton Court Stakes|1m2f|3
Buckingham Palace Stakes|7f|3+|H
Albany Stakes|6f|2|F
Commonwealth Cup|6f|3
Duke of Edinburgh Stakes|1m4f|3+|H
Coronation Stakes|1m|3|F
Sandringham Stakes|1m|3|FH
King Edward VII Stakes|1m4f|3
Palace of Holyroodhouse Stakes|5f|3|H
Norfolk Stakes|5f|2
Hardwicke Stakes|1m4f|4+
Queen Elizabeth II Jubilee Stakes|6f|4+
Jersey Stakes|7f|3
Wokingham Stakes|6f|3+|H
Golden Gates Stakes|1m2f|3|H
Queen Alexandra Stakes|2m6f|4+`},
  {k:'july',name:'July Festival',course:'Newmarket',races:`
July Cup|6f|3+
Falmouth Stakes|1m|3+|F
Princess of Wales’s Stakes|1m4f|3+
Bahrain Trophy|1m5f|3
July Stakes|6f|2
Duchess of Cambridge Stakes|6f|2|F
Superlative Stakes|7f|2
Bunbury Cup|7f|3+|H`},
  {k:'goodwood',name:'Glorious Goodwood',course:'Goodwood',races:`
Goodwood Cup|2m|3+
Sussex Stakes|1m|3+
Nassau Stakes|1m2f|3+|F
Lennox Stakes|7f|3+
Vintage Stakes|7f|2
Chesterfield Cup|1m2f|4+|H
Oak Tree Stakes|7f|3+|F
Molecomb Stakes|5f|2
Richmond Stakes|6f|2
Gordon Stakes|1m4f|3
King George Stakes|5f|3+
Golden Mile|1m|3+|H
Thoroughbred Stakes|1m|3
Lillie Langtry Stakes|1m6f|3+|F
Glorious Stakes|1m4f|4+
Stewards’ Cup|6f|3+|H`},
  {k:'ebor',name:'Ebor Festival',course:'York',races:`
International Stakes|1m2f|3+
Yorkshire Oaks|1m4f|3+|F
Nunthorpe Stakes|5f|2+
City of York Stakes|7f|3+
Great Voltigeur Stakes|1m4f|3
Lonsdale Cup|2m|3+
Strensall Stakes|1m1f|3+
Acomb Stakes|7f|2
Lowther Stakes|6f|2|F
Gimcrack Stakes|6f|2
Melrose Stakes|1m6f|3|H
Ebor|1m6f|3+|H`},
  {k:'irish',name:'Irish Champions Festival',course:'Leopardstown',also:['Curragh'],of:['Irish Champion Stakes','Matron Stakes','Irish St Leger'],races:`
Irish Champion Stakes|1m2f|3+
Matron Stakes|1m|3+|F
Solonaway Stakes|1m|3+
Irish St Leger|1m6f|3+
Flying Five Stakes|5f|3+
Moyglare Stud Stakes|7f|2|F
National Stakes|7f|2
Blandford Stakes|1m2f|3+|F`},
  {k:'leger',name:'St Leger Festival',course:'Doncaster',races:`
St Leger|1m6f|3
Doncaster Cup|2m2f|3+
Park Hill Stakes|1m6f|3+|F
Park Stakes|7f|3+
Sceptre Stakes|7f|3+|F
Champagne Stakes|7f|2
May Hill Stakes|1m|2|F
Flying Childers Stakes|5f|2
Portland Handicap|5f|3+|H`},
  {k:'ayr',name:'Ayr Gold Cup Festival',course:'Ayr',races:`
Ayr Gold Cup|6f|3+|H
Firth of Clyde Stakes|6f|2|F
Harry Rosebery Stakes|5f|2`},
  {k:'future',name:'Future Champions Festival',course:'Newmarket',races:`
Dewhurst Stakes|7f|2
Fillies’ Mile|1m|2|F
Autumn Stakes|1m|2
Cornwallis Stakes|5f|2
Challenge Stakes|7f|3+
Cesarewitch|2m2f|3+|H`},
  {k:'champions',name:'British Champions Day',course:'Ascot',races:`
Champion Stakes|1m2f|3+
Queen Elizabeth II Stakes|1m|3+
Champions Sprint|6f|3+
Long Distance Cup|2m|3+
Fillies and Mares Stakes|1m4f|3+|F
Balmoral Handicap|1m|3+|H`},
];
const _fsNorm=function(s){return String(s||'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').replace(/\b(stakes|the)\b/g,'').replace(/\s+/g,' ').trim();};
FESTS.forEach(function(f){
  f.races=f.races.trim().split('\n').map(function(l){const b=l.split('|'),m=b[2].match(/^(\d)(\+?)$/);return{name:b[0],trip:b[1],f:_distToFurlongs(b[1]),from:+m[1],to:m[2]?99:+m[1],fillies:/F/.test(b[3]||''),hcp:/H/.test(b[3]||''),key:_fsNorm(b[0])};});
  // Its days, off the calendar
  f.dates=FIXTURES.filter(function(x){return/^m20/.test(x.id)&&(f.of||[f.name]).includes(x.name)&&[f.course].concat(f.also||[]).includes(x.course);}).reduce(function(a,x){return a.concat(x.dates);},[]).sort();
});
function _fsEnd(f){return f.dates[f.dates.length-1]||'';}
function _fsAhead(){return FESTS.filter(function(f){return f.dates.length&&_fsEnd(f)>=td();}).sort(function(a,b){return a.dates[0].localeCompare(b.dates[0]);});}
function _fsGet(k){return FESTS.find(function(f){return f.k===k;});}
const _fsTrack=function(s){return String(s||'').toLowerCase().replace(/\s*\([^)]*\)\s*/g,'').trim();};
function _fsAt(f,track){return[f.course].concat(f.also||[]).some(function(c){return _fsTrack(c)===_fsTrack(track);});}
// "Turners", "Coral Eclipse": a race in the list by the name you gave it
function _fsRace(f,name){
  const n=_fsNorm(name);
  return n&&(f.races.find(function(r){return r.key===n;})||n.length>4&&f.races.find(function(r){return r.key.length>4&&(r.key.startsWith(n+' ')||n.startsWith(r.key+' ')||n.endsWith(' '+r.key));}))||null;
}
// The day a target was set, from its id (gid starts with the time)
function _fsMade(t){const ms=parseInt(String(t.id||'').slice(0,8),36);return ms>1.5e12&&ms<4e12?new Date(ms).toLocaleDateString('en-CA',{timeZone:'Europe/London'}):'';}
// Which festival a target is at: {f, race}, or null
function festOf(t){
  for(const f of FESTS){
    if(!f.dates.length||(t.track&&!/^any$/i.test(t.track)&&!_fsAt(f,t.track)))continue;
    const r=_fsRace(f,t.race);
    if(t.date?f.dates.includes(t.date)&&(r||t.track):r&&(_fsMade(t)||'0')<=_fsEnd(f))return{f:f,race:r||{name:t.race,key:_fsNorm(t.race),own:true}};
  }
  return null;
}
// Has the day, or the festival, gone?
function targetOver(t){const a=t.date?null:festOf(t);return t.date?t.date<td():!!a&&_fsEnd(a.f)<td();}
// Close enough to count as having a race coming up
function targetSoon(t){const a=t.date?null:festOf(t),d=t.date||a&&a.f.dates[0];return!!d&&!targetOver(t)&&-_frDays(d)<=FR_LATELY;}

// ── Your horses at one ──
// [{race, horses:[{e,t}]}], the clashes first
function _fsEntries(f){
  const by={};
  getWL().forEach(function(e){if(e.betReadiness==='cold')return;(e.targets||[]).forEach(function(t){
    const a=t.race&&festOf(t);if(!a||a.f!==f)return;
    const g=by[a.race.key]=by[a.race.key]||{race:a.race,horses:[]};
    if(!g.horses.some(function(h){return h.e===e;}))g.horses.push({e:e,t:t});
  });});
  const mr=function(h){return parseFloat(h.e.myRating)||0;};
  return Object.keys(by).map(function(k){by[k].horses.sort(function(a,b){return mr(b)-mr(a)||a.e.horse.localeCompare(b.e.horse);});return by[k];})
    .sort(function(a,b){return b.horses.length-a.horses.length||mr(b.horses[0])-mr(a.horses[0]);});
}
function _fsPicks(){return D.settings.festPicks||{};}
function _fsPickKey(f,race){return f.k+f.dates[0].slice(0,4)+':'+race.key;}
function _fsPicked(f,g){const id=_fsPicks()[_fsPickKey(f,g.race)];return g.horses.some(function(h){return h.e.id===id;})?id:'';}
function fsPick(k,race,id){
  const f=_fsGet(k),key=_fsPickKey(f,{key:race}),p=Object.assign({},_fsPicks());
  if(p[key]===id)delete p[key];else p[key]=id;
  D.settings.festPicks=p;save();_fsDraw();
}
// How it got on there, once it has run
function _fsRan(f,e){return f.dates[0]>td()?null:rvRuns(e).find(function(r){return f.dates.includes(r.date)&&_fsAt(f,r.course)&&r.result!=='nr'&&r.result!=='missed'&&(r.position||r.result);})||null;}

// ── What would suit it ──
function _fsFilly(e){return(D.reviews||[]).some(function(r){return r.profileId===e.id&&/fillies|mares|\b(1000 guineas|oaks|albany|queen mary|coronation stakes)\b/i.test(r.raceName||'');});}
function _fsCan(f,r,e){const a=horseAge(e,f.dates[0]);return(e.surface==='jumps')===!!f.jumps&&(!a||(a>=r.from&&a<=r.to))&&(!r.fillies||_fsFilly(e));}
// The furlongs a saved trip covers: "5-6f" is 5 to 6, "3m+" anything from there
function _fsSpan(x){
  const s=x.toLowerCase().replace(/\s+/g,''),m=s.match(/^(\d+)-(\d+)f$/);if(m)return[+m[1],+m[2]];
  const f=_distToFurlongs(s.replace('+',''));return f?[f,/\+$/.test(s)?99:f]:null;
}
// The trips you've said suit it, else the one it last ran over
function _fsTrips(e){
  let l=String(e.distancePref||'').split(',').map(function(x){return _fsSpan(x);}).filter(Boolean);
  const tags=rvSplit(e.reasonNote).tags;
  if(!l.length){const r=tkLastRun(e),s=r&&_fsSpan(formatDist(r.distance)||'');if(s)l=[s];}
  return l.map(function(s){return tags.includes('Needs further')?[s[0]+1,s[1]+2]:tags.includes('Needs shorter')?[Math.max(5,s[0]-2),s[1]-1]:s;});
}
function _fsSuits(r,trips){return trips.some(function(s){return r.f>=s[0]-.6&&r.f<=s[1]+.6;});}
// The best fit in the list. Handicaps for those rated for one, the rest for the good ones
function _fsBest(f,e){
  const mr=parseFloat(e.myRating)||0,floor=f.jumps?135:100;
  const can=f.races.filter(function(r){return _fsCan(f,r,e)&&(r.hcp?mr>=floor-18&&mr<=floor+8:mr>=floor);}),trips=can.length?_fsTrips(e):[];
  const l=can.filter(function(r){return _fsSuits(r,trips);});
  // Its own age or sex first, then a handicap only under the top level
  return l.sort(function(a,b){return(b.fillies-a.fillies)||((mr>=floor+4?a.hcp-b.hcp:b.hcp-a.hcp))||((b.to<99)-(a.to<99));})[0]||null;
}
function _fsIdeas(f){
  const on=new Set(_fsEntries(f).reduce(function(a,g){return a.concat(g.horses.map(function(h){return h.e.id;}));},[]));
  return getWL().filter(function(e){return e.betReadiness!=='cold'&&!on.has(e.id);}).map(function(e){return{e:e,r:_fsBest(f,e)};}).filter(function(x){return x.r;})
    .sort(function(a,b){return(parseFloat(b.e.myRating)||0)-(parseFloat(a.e.myRating)||0);}).slice(0,20);
}

// ── On the Tracker page ──
function festCardHTML(){
  const l=_fsAhead(),f=l[0];if(!f||!getWL().length)return'';
  const n=_fsEntries(f).reduce(function(a,g){return a+g.horses.length;},0);
  return'<button type="button" class="nu-fs-link" onclick="fsOpen()"><span><b>Festivals</b><span>'+esc(f.name)+(_fsOn(f)?' is on now':' '+_fsIn(f))+(n?', '+n+' of yours':'')+'</span></span>'+_RC_CHEV+'</button>';
}
function _fsOn(f){return f.dates[0]<=td();}
function _fsIn(f){const n=-_frDays(f.dates[0]);return n===1?'is tomorrow':'is in '+n+' days';}

// ── The pages ──
let _fs=null; // {k: which festival, or '', all: every idea}
let _fsReturn=null; // where Back on a horse's page goes, if it was opened from here
function fsOpen(k){_fs={k:k||'',all:false};_fsDraw();document.querySelector('#fs-modal .nu-lbo-screen').scrollTop=0;}
function fsClose(){const m=document.getElementById('fs-modal');if(m)m.remove();_fs=null;_nuRenderWatchlist();}
function fsHorse(id){_fsReturn={k:_fs.k};const m=document.getElementById('fs-modal');if(m)m.remove();_fs=null;_nuWlOpenProfile(id);}
function _fsDraw(){
  if(!_fs)return;
  let m=document.getElementById('fs-modal');
  const top=m?m.querySelector('.nu-lbo-screen').scrollTop:0,f=_fs.k&&_fsGet(_fs.k);
  if(!m){m=document.createElement('div');m.id='fs-modal';m.className='wlf-modal nu-wlc-modal nu-fs-modal';m.setAttribute('role','dialog');document.body.appendChild(m);}
  m.setAttribute('aria-label',f?f.name:'Festivals');
  m.innerHTML='<div class="nu-lbo-screen"><div class="nu-lbo-wrap"><div class="nu-lbo-topbar"><button class="nu-auth-back" type="button" onclick="'+(f?'fsOpen()':'fsClose()')+'">'+_NU_BF_BACK+(f?'Festivals':'Tracker')+'</button>'
    +(f&&_fsEnd(f)>=td()?'<button type="button" class="nu-fs-add" onclick="fsAdd(\''+f.k+'\')">Add a horse</button>':'')+'</div>'+(f?_fsOneHTML(f):_fsAllHTML())+'</div></div>';
  m.querySelector('.nu-lbo-screen').scrollTop=top;
}
function _fsNames(g){return g.race.name+': '+_nuListWords(g.horses.map(function(h){return h.e.horse;}));}
function _fsAllHTML(){
  const l=_fsAhead(),first=l[0];
  const gone=FESTS.filter(function(f){return f.dates.length&&_fsEnd(f)<td()&&_frDays(_fsEnd(f))<=60&&_fsEntries(f).length;}).sort(function(a,b){return _fsEnd(b).localeCompare(_fsEnd(a));});
  const row=function(f){const g=_fsEntries(f),n=g.reduce(function(a,x){return a+x.horses.length;},0),c=g.filter(function(x){return x.horses.length>1;}).length;
    return'<button type="button" class="nu-fs-row" onclick="fsOpen(\''+f.k+'\')"><span><b>'+esc(f.name)+'</b><span>'+fixtureWhen(f)+(n===1?'. '+esc(g[0].horses[0].e.horse)+', '+esc(g[0].race.name):c?'. '+c+(c===1?' race has':' races have')+' more than one of yours':'')+'</span></span><em>'+(n?n+(n===1?' horse':' horses'):'Add')+'</em></button>';};
  // Targets at no festival here
  const other=getWL().filter(function(e){return e.betReadiness!=='cold';}).reduce(function(a,e){return a.concat((e.targets||[]).filter(function(t){return t.race&&!targetOver(t)&&!festOf(t);}).map(function(t){return{e:e,t:t};}));},[]).sort(function(a,b){return(a.t.date||'9').localeCompare(b.t.date||'9');});
  let h='<h1 class="nu-lbo-title">Festivals</h1><p class="nu-fs-p">Give your best horses a race, then see who’s up against who.</p>';
  if(first){
    const g=_fsEntries(first);
    h+='<div class="nu-fs-card"><div class="t"><h2>'+esc(first.name)+'</h2><i>'+(_fsOn(first)?'On now':-_frDays(first.dates[0])+(-_frDays(first.dates[0])===1?' day':' days'))+'</i></div><p>'+fixtureWhen(first)+', '+esc(first.course)+(first.also?' and '+esc(first.also[0]):'')+'</p>'
      +(g.length?'<ul>'+g.slice(0,5).map(function(x){return'<li><b>'+esc(x.race.name)+'</b><span>'+esc(_nuListWords(x.horses.map(function(h){return h.e.horse;})))+'</span></li>';}).join('')+'</ul>':'<p>None of yours are aimed at it yet.</p>')
      +'<button type="button" onclick="fsOpen(\''+first.k+'\')">'+(g.length?'Open it':'Give a horse a race')+'</button></div>';
  }
  h+='<section><h2 class="nu-why-h">Further off</h2>'+l.slice(1).map(row).join('')+'</section>';
  if(other.length)h+='<section><h2 class="nu-why-h">Your other targets</h2>'+other.map(function(x){return'<button type="button" class="nu-fs-row" onclick="fsHorse(\''+x.e.id+'\')"><span><b>'+esc(x.t.race)+'</b><span>'+esc([x.e.horse,x.t.track,x.t.date?_rvShortDay(x.t.date):''].filter(Boolean).join(', '))+'</span></span>'+_RC_CHEV+'</button>';}).join('')+'</section>';
  if(gone.length)h+='<section><h2 class="nu-why-h">Just gone</h2>'+gone.map(row).join('')+'</section>';
  return h;
}
function _fsRowHTML(f,g,h,pick){
  const e=h.e,ran=_fsRan(f,e),on=_fsPicked(f,g)===e.id,w=_hpWants(e).line.replace(/\b(Good|Firm|Soft|Heavy|Standard|Slow|Yielding)\b/g,function(x){return x.toLowerCase();}),off=!g.race.own&&_fsTrips(e).length&&!_fsSuits(g.race,_fsTrips(e));
  const sub=ran?[_rvFinish(_rvFromReview(ran))||'Ran',ran.raceName&&!_fsRace(f,ran.raceName)?'in another race':''].filter(Boolean).join(', '):[w?'Wants '+w:'No trip or ground set',off?'so '+g.race.trip+' is a question':''].filter(Boolean).join(', ');
  return'<div class="h">'+(pick?'<button type="button" class="pk" role="radio" aria-checked="'+on+'" aria-label="'+esc(e.horse)+' is your one" onclick="fsPick(\''+f.k+'\',\''+jsq(g.race.key)+'\',\''+e.id+'\')"><i></i></button>':'')
    +'<button type="button" class="n" onclick="fsHorse(\''+e.id+'\')"><b>'+esc(e.horse)+'</b><span>'+esc(sub)+'</span></button><strong>'+(parseFloat(e.myRating)||'–')+'</strong><strong>'+(orNumber(e.currentRating)||'–')+'</strong></div>';
}
function _fsOneHTML(f){
  const g=_fsEntries(f),n=g.reduce(function(a,x){return a+x.horses.length;},0),clash=g.filter(function(x){return x.horses.length>1;}),over=_fsEnd(f)<td();
  let h='<h1 class="nu-lbo-title">'+esc(f.name)+'</h1><p class="nu-fs-p">'+fixtureWhen(f)+'. '+(n?_hpCount(n,'horse')+' in '+_hpCount(g.length,'race')+(clash.length?'. '+(clash.length===1?'One race has':clash.length+' races have')+' more than one of yours.':'.'):'None of yours are aimed at it yet.')+'</p>';
  // Did your one beat the others?
  const done=clash.map(function(x){const id=_fsPicked(f,x),pos=x.horses.map(function(h){const r=_fsRan(f,h.e);return{id:h.e.id,n:r&&parseInt(r.position)||0};}).filter(function(p){return p.n;});return id&&pos.length>1&&pos.some(function(p){return p.id===id;})?pos.sort(function(a,b){return a.n-b.n;})[0].id===id:null;}).filter(function(x){return x!==null;});
  if(done.length)h+='<p class="nu-fs-score"><b>'+done.filter(Boolean).length+' from '+done.length+'</b> Times your one beat your others</p>';
  h+=clash.map(function(x){
    const id=_fsPicked(f,x);
    return'<div class="nu-fs-card"><div class="t"><h2>'+esc(x.race.name)+'</h2><i>'+x.horses.length+' of yours</i></div><div class="hd"><span>'+(x.race.own?'':x.race.trip+'. ')+(id?'Your one is marked':over?'You didn’t pick one':'Which is your one?')+'</span><span>Mine</span><span>Official</span></div><div role="radiogroup" aria-label="Your one in the '+esc(x.race.name)+'">'
      +x.horses.map(function(h){return _fsRowHTML(f,x,h,true);}).join('')+'</div></div>';
  }).join('');
  const one=g.filter(function(x){return x.horses.length===1;});
  if(one.length)h+='<section><h2 class="nu-why-h">'+(clash.length?'On their own':'Your horses')+'</h2>'+one.map(function(x){return'<div class="nu-fs-solo"><h3>'+esc(x.race.name)+(x.race.own?'':', '+x.race.trip)+'</h3>'+_fsRowHTML(f,x,x.horses[0])+'</div>';}).join('')+'</section>';
  if(over)return h;
  const ideas=_fsIdeas(f),show=_fs.all?ideas:ideas.slice(0,5);
  if(ideas.length)h+='<section><h2 class="nu-why-h">Could go here</h2><p class="nu-fs-p" style="margin:0 0 8px;">No race yet, and the trip and age fit. Going by your ratings.</p>'+show.map(function(x){
      return'<div class="nu-fs-idea"><button type="button" class="n" onclick="fsHorse(\''+x.e.id+'\')"><b>'+esc(x.e.horse)+', '+(parseFloat(x.e.myRating)||'')+'</b><span>'+esc(x.r.name)+', '+x.r.trip+'</span></button><button type="button" class="go" onclick="fsSet(\''+f.k+'\',\''+x.e.id+'\',\''+jsq(x.r.key)+'\')">Add</button><button type="button" class="alt" onclick="fsAdd(\''+f.k+'\',\''+x.e.id+'\')">Other race</button></div>';
    }).join('')+(ideas.length>show.length?'<button type="button" class="nu-ev-more" onclick="_fs.all=true;_fsDraw()">Show '+(ideas.length-show.length)+' more</button>':'')+'</section>';
  return h+'<p class="nu-fs-p small">Trips and ages are from the latest running. Check the conditions before you bet ante-post.</p>';
}

// ── Giving a horse a race ──
// A sheet: the festival, the horse and the race, skipping what's known already.
// From Edit it only goes on the form, and is saved with the rest.
let _fsA=null; // {k, id, edit, q}, or {e, done} for a horse that isn't in the tracker yet
function fsAdd(k,id,edit){
  fsAddClose();
  _fsA={k:k||'',id:id||'',edit:!!edit,q:'',from:document.activeElement};
  const el=document.createElement('div');
  el.id='fs-add';el.className='nu-qr';
  el.addEventListener('click',function(ev){if(ev.target===el)fsAddClose();});
  el.addEventListener('keydown',function(ev){if(ev.key==='Escape')fsAddClose();});
  document.body.appendChild(el);_fsAddDraw();
}
// For one you're still adding: done is given the race, {race, track}
function fsPickFor(e,done){fsAdd('','');Object.assign(_fsA,{e:e,done:done});_fsAddDraw();}
function fsAddClose(){const el=document.getElementById('fs-add');if(!el)return;el.remove();const f=_fsA&&_fsA.from;_fsA=null;if(f&&f.isConnected)f.focus({preventScroll:true});}
function _fsAddDraw(){
  const a=_fsA,el=document.getElementById('fs-add'),f=a.k&&_fsGet(a.k),e=a.e||a.id&&_rvEntry(a.id);
  let t,b;
  const row=function(on,name,sub,right){return'<button type="button" class="nu-fs-row" onclick="'+on+'"><span><b>'+esc(name)+'</b><span>'+esc(sub)+'</span></span>'+(right?'<em>'+right+'</em>':'')+'</button>';};
  if(!f){
    t='Which festival?';
    b=_fsAhead().filter(function(x){return!e||!e.surface||(e.surface==='jumps')===!!x.jumps;}).map(function(x){return row('_fsA.k=\''+x.k+'\';_fsAddDraw()',x.name,fixtureWhen(x)+', '+x.course);}).join('');
  }else if(!e){
    t='Which horse?';
    const q=_wlcKey(a.q),l=getWL().filter(function(x){return x.betReadiness!=='cold'&&(!q||_wlcKey(x.horse).includes(q))&&(q||!x.surface||(x.surface==='jumps')===!!f.jumps);}).sort(function(x,y){return(parseFloat(y.myRating)||0)-(parseFloat(x.myRating)||0);});
    b='<input id="fs-q" class="nu-auth-input" type="search" aria-label="Find a horse" placeholder="Find a horse" value="'+esc(a.q)+'" oninput="_fsA.q=this.value;_fsAddDraw();const i=document.getElementById(\'fs-q\');i.focus();i.setSelectionRange(99,99)">'
      +l.slice(0,30).map(function(x){return row('_fsA.id=\''+x.id+'\';_fsAddDraw()',x.horse,[horseAge(x,f.dates[0])?horseAge(x,f.dates[0])+'yo by then':'',_hpWants(x).line].filter(Boolean).join(', '),parseFloat(x.myRating)||'');}).join('')
      +(l.length>30?'<p class="nu-fs-p">Type a name to see the rest.</p>':l.length?'':'<p class="nu-fs-p">No horse of yours matches that.</p>');
  }else{
    t='Which race?';
    const as=e.surface?e:Object.assign({},e,{surface:f.jumps?'jumps':'flat'}),trips=_fsTrips(e),can=f.races.filter(function(r){return _fsCan(f,r,as);}),fit=can.filter(function(r){return _fsSuits(r,trips);}),had=new Set((a.edit?_wlDossier.targets:e.targets||[]).map(function(x){const o=x.race&&festOf(x);return o&&o.f===f?o.race.key:'';}));
    const rest=can.filter(function(r){return!fit.includes(r);}),no=f.races.filter(function(r){return!can.includes(r);});
    const list=function(l){return l.map(function(r){return row('fsSet(\''+f.k+'\',\''+e.id+'\',\''+jsq(r.key)+'\')',r.name,[r.trip,r.to===99?r.from+'yo and up':r.from+'yo',r.fillies?'fillies and mares':'',r.hcp?'handicap':''].filter(Boolean).join(', '),had.has(r.key)?'Aimed at it':'');}).join('');};
    b=(fit.length?'<h3>'+(String(e.distancePref||'').trim()?'Its trip':'About the trip it last ran over')+'</h3>'+list(fit):'')+(rest.length?'<h3>'+(fit.length?'Other trips':'Races it can run in')+'</h3>'+list(rest):'')+(no.length?'<details><summary>Show the other '+no.length+'</summary><p class="nu-fs-p">Not for its age, as far as the app knows, or for fillies and mares.</p>'+list(no)+'</details>':'');
  }
  el.innerHTML='<div class="nu-qr-sheet nu-wld-sheet nu-fs-sheet" role="dialog" aria-modal="true" aria-label="'+t+'"><div class="nu-qr-hdr"><h2>'+t+'</h2><button type="button" class="nu-qr-x" aria-label="Close" onclick="fsAddClose()"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>'
    +'<p class="nu-fs-p">'+esc([e&&e.horse,f&&f.name].filter(Boolean).join(', '))+'</p>'+b+'</div>';
}
// Tapping the race it's already aimed at takes it off
function fsSet(k,id,key){
  const f=_fsGet(k),r=f.races.find(function(x){return x.key===key;}),e=_rvEntry(id),edit=_fsA&&_fsA.edit,done=_fsA&&_fsA.done,track=r&&f.also&&_FS_CURRAGH.includes(r.name)?'Curragh':f.course;
  if(done&&r){fsAddClose();done({race:r.name,track:track});return;}
  if(!e||!r)return;
  const list=edit?_wlDossier.targets:(e.targets=e.targets||[]),at=list.findIndex(function(t){const o=t.race&&festOf(t);return o&&o.f===f&&o.race.key===key;});
  let gone=null;
  if(at>-1)gone=list.splice(at,1)[0];else list.push({id:gid(),race:r.name,track:track,date:'',condition:''});
  fsAddClose();
  if(edit){_renderTargetsList();return;}
  if(gone&&gone.id)supaDeleteTargetsByIds([gone.id]).catch(function(){});
  e.updatedAt=Date.now();save();
  if(_fs)_fsDraw();else _nuRenderWatchlist();
  _lgToast(gone?e.horse+' is out of the '+r.name:e.horse+' is aimed at the '+r.name);
}
const _FS_CURRAGH=['Irish St Leger','Flying Five Stakes','Moyglare Stud Stakes','National Stakes','Blandford Stakes'];
