// ─── YOUR SILKS (leagues, new design) ────────────────────────────────────────
// One set of silks per person, shown beside their name in every league.
// A set is saved as a short code, never as a picture or typed words:
//   star.blue.yellow-hoops.yellow.blue-quartered.blue.yellow
//   (body, sleeves, cap: each a pattern, its main colour and its second)
// skParse is the only way in: anything that isn't on the lists below is thrown
// away, and the database refuses it too (migrations/20261230_player_silks.sql,
// which must be changed whenever a pattern or colour is added here).

const SK_COLS={white:['White','#ffffff'],black:['Black','#1b1b1b'],grey:['Grey','#9aa1a9'],red:['Red','#d8232a'],maroon:['Maroon','#7a1630'],pink:['Pink','#f39ac0'],orange:['Orange','#f47b20'],yellow:['Yellow','#fde02f'],
  green:['Green','#0f9b57'],darkgreen:['Dark green','#0b4f2f'],lightblue:['Light blue','#8fc7ee'],blue:['Royal blue','#1457b6'],navy:['Navy','#12307a'],purple:['Purple','#6a2c91'],mauve:['Mauve','#b08bc4'],brown:['Brown','#7a4a24']};

// Shapes, on a 100 by 114 drawing. Paths, so the page and the shared picture
// (a canvas) draw the same thing.
function _skRect(x,y,w,h){return'M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z';}
function _skDot(x,y,r){return'M'+(x-r)+' '+y+'a'+r+' '+r+' 0 1 0 '+(2*r)+' 0a'+r+' '+r+' 0 1 0 -'+(2*r)+' 0Z';}
function _skStar(x,y,r){
  let d='';
  for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=i%2?r*.42:r;d+=(i?'L':'M')+(x+q*Math.cos(a)).toFixed(1)+' '+(y+q*Math.sin(a)).toFixed(1);}
  return d+'Z';
}
function _skDots(list,r){return list.map(function(p){return _skDot(p[0],p[1],r);}).join('');}
const _SK_BODY='M34 40Q50 48 66 40L74 46L74 108Q50 113 26 108L26 46Z';
const _SK_ARMS='M35 40L25 45Q14 60 7 88L21 93L27 74ZM65 40L75 45Q86 60 93 88L79 93L73 74Z';
const _SK_CAP='M29 26Q29 5 50 5Q71 5 71 26Z',_SK_PEAK='M27 26Q50 20 73 26Q74 32 66 31Q50 27 34 31Q26 32 27 26Z';
const SK_PATS={
  body:{
    plain:['Plain',''],
    star:['Star',_skStar(50,74,19)],
    hoops:['Hoops',[50,70,90].map(function(y){return _skRect(0,y,100,10);}).join('')],
    stripes:['Stripes',[29,46,63].map(function(x){return _skRect(x,30,8,90);}).join('')],
    spots:['Spots',_skDots([[36,54],[50,62],[64,54],[36,76],[50,84],[64,76],[36,98],[64,98]],5)],
    sash:['Sash','M24 44L36 38L78 98L70 112Z'],
    crossbelts:['Cross belts','M24 46L33 40L77 100L70 110ZM67 40L76 46L30 110L23 100Z'],
    chevron:['Chevron','M24 58L50 80L76 58L76 72L50 94L24 72Z'],
    diamond:['Diamond','M50 52L66 75L50 98L34 75Z'],
    halved:['Halved',_skRect(50,30,40,90)],
    quartered:['Quartered',_skRect(50,30,40,45)+_skRect(10,75,40,45)],
    check:['Check',(function(){let d='';for(let i=0;i<4;i++)for(let j=0;j<6;j++)if((i+j)%2)d+=_skRect(26+i*12,38+j*12.5,12,12.5);return d;})()]
  },
  arms:{
    plain:['Plain',''],
    hoops:['Hoops',[54,68,82].map(function(y){return _skRect(0,y,100,7);}).join('')],
    armlets:['Armlets',_skRect(0,62,100,10)],
    stars:['Stars',_skStar(18,68,7)+_skStar(82,68,7)],
    spots:['Spots',_skDots([[24,56],[17,70],[13,84],[76,56],[83,70],[87,84]],3.6)]
  },
  cap:{
    plain:['Plain',''],
    star:['Star',_skStar(50,16,8)],
    hoops:['Hoop',_skRect(20,12,60,6)],
    quartered:['Quartered','M50 5L71 26L58 26ZM50 5L29 26L42 26Z'],
    spots:['Spots',_skDots([[39,17],[50,12],[61,17]],3.4)]
  }
};
const _SK_PARTS=[['body','Body'],['arms','Sleeves'],['cap','Cap']];
const _SK_CLIP={body:_SK_BODY,arms:_SK_ARMS,cap:_SK_CAP};
const _SK_NONE='#64748b',_SK_LINE='#0a1428';

// ── Reading and writing the code ──
function skParse(code){
  const bits=String(code||'').split('-');
  if(bits.length!==3)return null;
  const out={};
  for(let i=0;i<3;i++){
    const k=_SK_PARTS[i][0],b=bits[i].split('.');
    if(b.length!==3||!Object.hasOwn(SK_PATS[k],b[0])||!Object.hasOwn(SK_COLS,b[1])||!Object.hasOwn(SK_COLS,b[2]))return null;
    out[k]=b;
  }
  return out;
}
function skCode(s){return _SK_PARTS.map(function(p){return s[p[0]].join('.');}).join('-');}
// Two sets that look alike: a plain part's second colour isn't seen
function _skLook(s){return _SK_PARTS.map(function(p){const b=s[p[0]];return b[0]==='plain'?'plain.'+b[1]:b.join('.');}).join('-');}

// The way a racecard would say it
function skWords(s){
  const c=function(k){return SK_COLS[k][0].toLowerCase();},b=s.body,a=s.arms,h=s.cap,m=c(b[1]),n=c(b[2]),out=[];
  out.push({plain:m,star:m+', '+n+' star',hoops:m+' and '+n+' hoops',stripes:m+' and '+n+' stripes',spots:m+', '+n+' spots',sash:m+', '+n+' sash',crossbelts:m+', '+n+' cross belts',
    chevron:m+', '+n+' chevron',diamond:m+', '+n+' diamond',halved:m+' and '+n+' halved',quartered:m+' and '+n+' quartered',check:m+' and '+n+' check'}[b[0]]);
  const am=c(a[1]),an=c(a[2]),hm=c(h[1]),hn=c(h[2]);
  if(a[0]!=='plain'||a[1]!==b[1]||['halved','quartered','check'].includes(b[0]))
    out.push({plain:am+' sleeves',hoops:am+' and '+an+' hooped sleeves',armlets:am+' sleeves, '+an+' armlets',stars:am+' sleeves, '+an+' stars',spots:am+' sleeves, '+an+' spots'}[a[0]]);
  out.push({plain:hm+' cap',star:hm+' cap, '+hn+' star',hoops:hm+' and '+hn+' hooped cap',quartered:hm+' and '+hn+' quartered cap',spots:hm+' cap, '+hn+' spots'}[h[0]]);
  const t=out.join(', ');
  return t.charAt(0).toUpperCase()+t.slice(1);
}

// ── Drawing ──
let _skN=0;
function _skFill(s,k,i){return s?SK_COLS[s[k][i]][1]:_SK_NONE;}
// s is null for someone with no silks yet: plain grey
function skSvg(s,w){
  const id='sk'+(++_skN),line=' fill="none" stroke="'+_SK_LINE+'" stroke-opacity=".6" stroke-width="2.2" stroke-linejoin="round"';
  const part=function(k){
    const d=s?SK_PATS[k][s[k][0]][1]:'';
    return'<path d="'+_SK_CLIP[k]+'" fill="'+_skFill(s,k,1)+'"/>'
      +(d?'<clipPath id="'+id+k+'"><path d="'+_SK_CLIP[k]+'"/></clipPath><path d="'+d+'" fill="'+_skFill(s,k,2)+'" clip-path="url(#'+id+k+')"/>':'')
      +'<path d="'+_SK_CLIP[k]+'"'+line+'/>';
  };
  return'<svg class="nu-silk" width="'+w+'" height="'+Math.round(w*1.14)+'" viewBox="0 0 100 114" aria-hidden="true" focusable="false">'
    +part('arms')+part('body')+part('cap')+'<path d="'+_SK_PEAK+'" fill="'+_skFill(s,'cap',1)+'"/><path d="'+_SK_PEAK+'"'+line+'/></svg>';
}
// The same on a canvas, for the picture of the table
function skCanvas(x,s,px,py,w){
  x.save();x.translate(px,py);x.scale(w/100,w/100);
  x.lineJoin='round';x.lineWidth=2.2;
  const edge=function(p){x.globalAlpha=.6;x.strokeStyle=_SK_LINE;x.stroke(p);x.globalAlpha=1;};
  ['arms','body','cap'].forEach(function(k){
    const p=new Path2D(_SK_CLIP[k]),d=s?SK_PATS[k][s[k][0]][1]:'';
    x.fillStyle=_skFill(s,k,1);x.fill(p);
    if(d){x.save();x.clip(p);x.fillStyle=_skFill(s,k,2);x.fill(new Path2D(d));x.restore();}
    edge(p);
  });
  const pk=new Path2D(_SK_PEAK);
  x.fillStyle=_skFill(s,'cap',1);x.fill(pk);edge(pk);
  x.restore();
}

// ── Everyone's silks ──
// Nothing is drawn until the first load has worked, so a failed one leaves the
// leagues as they were rather than turning everybody grey.
let _skAll={},_skOk=false;
async function skLoad(userIds){
  const ids=[...new Set(userIds)].filter(function(u){return _LG_ID_OK.test(u);});
  if(!ids.length)return;
  try{
    for(let i=0;i<ids.length;i+=100){
      const some=ids.slice(i,i+100),rows=await _lgFetch('player_silks?select=user_id,silk&user_id=in.('+some.join(',')+')');
      some.forEach(function(u){_skAll[u]=null;});
      rows.forEach(function(r){_skAll[r.user_id]=skParse(r.silk);});
    }
    _skOk=true;
  }catch(e){console.warn('silks',e.message);}
}
function _skMine(){return _skAll[_lgUid()]||null;}
// Beside a name. '' when there's nothing to show yet
function skFor(userId,w){return _skOk?skSvg(_skAll[userId]||null,w):'';}
// The strip under a table and the list: yours, and the way in to change them
function skCard(){
  if(!_skOk)return'';
  const s=_skMine();
  return'<button type="button" class="nu-sk-card" onclick="skOpen()">'+skSvg(s,46)
    +'<span class="t">'+(s?'Your silks':'Design your silks<small>They show beside your name in every league</small>')+'</span><span class="go">'+(s?'Change':'Start')+'</span></button>';
}

// ── The maker ──
let _skDraft=null,_skPart='body',_skFrom='list',_skOffer=false,_skBusy=false;
function _skSkipped(){try{return localStorage.getItem('rp-silks-skip')===_lgUid();}catch(e){return false;}}
// Just started or joined a league: offered once, then left to the strip
function skShouldOffer(){return document.body.classList.contains('ui-new')&&_skOk&&!_skMine()&&!_skSkipped();}
function skOpen(offer){
  const s=_skMine();
  _skFrom=_lgCurrent?'detail':'list';
  _skOffer=offer===true;_skPart='body';_skBusy=false;
  _skDraft=s?skParse(skCode(s)):_skRandom();
  _lgView='silks';
  lgRender();
  _skTop();
}
function _skTop(){const c=document.getElementById('lg-inner'),pg=c&&c.closest('.cin');if(pg)pg.scrollTop=0;}
// From Settings
async function skOpenFromProfile(){
  _pfClose();
  navTo('leagues');
  _lgCurrent=null;
  if(!(_lgUid() in _skAll))await skLoad([_lgUid()]);
  if(!_skOk){_lgToast('Your silks didn\u2019t load. Try again in a moment.');return;}
  skOpen();
}
function skLeave(){
  if(_skOffer)try{localStorage.setItem('rp-silks-skip',_lgUid());}catch(e){}
  _skDraft=null;
  _lgView=_skFrom==='detail'&&_lgCurrent?'detail':'list';
  lgRender();
  _skTop();
  _lmCheckNow(); // the day's meeting may have been chosen meanwhile
}
function _skPick(a){return a[Math.floor(Math.random()*a.length)];}
// Two or three colours used all over, so a random set still looks like silks
function _skRandom(){
  const cols=Object.keys(SK_COLS),light=['white','grey','pink','orange','yellow','lightblue','mauve'];
  const m=_skPick(cols),n=_skPick(cols.filter(function(c){return light.includes(c)!==light.includes(m);}));
  const pat=function(k){return _skPick(Object.keys(SK_PATS[k]));};
  const third=Math.random()<.3?_skPick(cols.filter(function(c){return c!==m&&c!==n;})):m;
  const two=function(a,b){return Math.random()<.5?[a,b]:[b,a];};
  return{body:[_skPick(Object.keys(SK_PATS.body).slice(1)),m,n],arms:[pat('arms')].concat(two(m,n)),cap:[pat('cap')].concat(third===m?two(m,n):[third,n])};
}
function skSurprise(){_skDraft=_skRandom();_skDraw('sk-surprise');}
function skPart(p){_skPart=p;_skDraw('sk-part-'+p);}
function skPattern(p){
  if(!Object.hasOwn(SK_PATS[_skPart],p))return;
  _skDraft[_skPart][0]=p;_skDraw('sk-pat-'+p);
}
// which: 1 main, 2 second. Picking the other one's colour swaps the two
function skColour(which,c){
  if(!Object.hasOwn(SK_COLS,c))return;
  const b=_skDraft[_skPart],other=3-which;
  if(b[other]===c)b[other]=b[which];
  b[which]=c;
  _skDraw('sk-c'+which+'-'+c);
}
// Someone in one of your leagues who'd look the same
function _skTwin(){
  const look=_skLook(_skDraft),me=_lgUid();
  for(const l of _lgMyLeagues){
    if(_lgIsEnded(l))continue;
    const m=(_lgMembers[l.id]||[]).find(function(x){return x.user_id!==me&&_skAll[x.user_id]&&_skLook(_skAll[x.user_id])===look;});
    if(m)return(m.display_name||'Someone')+' in '+l.name+' has the same silks.';
  }
  return'';
}
function _skDraw(focusId){
  const strip=document.getElementById('sk-pats'),left=strip&&focusId&&!/^sk-part/.test(focusId)?strip.scrollLeft:0;
  lgRender();
  const now=document.getElementById('sk-pats');if(now)now.scrollLeft=left;
  const f=focusId&&document.getElementById(focusId);if(f)f.focus({preventScroll:true});
}
function skRender(el){
  if(!_skDraft){_lgView='list';lgRender();return;}
  const s=_skDraft,cur=s[_skPart],twin=_skTwin(),kept=_skFrom==='detail'&&_lgCurrent;
  const colours=function(which,label){
    return'<div class="nu-sk-lab" id="sk-lab'+which+'">'+label+'</div><div class="nu-sk-cols" role="group" aria-labelledby="sk-lab'+which+'">'
      +Object.keys(SK_COLS).map(function(c){return'<button type="button" id="sk-c'+which+'-'+c+'" aria-label="'+SK_COLS[c][0]+'" aria-pressed="'+(cur[which]===c)+'" onclick="skColour('+which+',\''+c+'\')"><i style="background:'+SK_COLS[c][1]+'"></i></button>';}).join('')+'</div>';
  };
  const thumb=function(p){const t={body:s.body,arms:s.arms,cap:s.cap};t[_skPart]=[p,cur[1],cur[2]];return t;};
  el.innerHTML='<div class="nu-lg-detail-top"><button class="nu-lg-back" onclick="skLeave()"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'+(kept?_lgEsc(_lgCurrent.name):'Leagues')+'</button>'
      +(_skOffer?'<button class="nu-lg-leave" onclick="skLeave()">Skip</button>':'')+'</div>'
    +'<h1 class="nu-lg-detail-title">'+(_skMine()?'Your silks':'Design your silks')+'</h1>'
    +'<div class="nu-lg-detail-sub">They show beside your name in every league.</div>'
    +'<div class="nu-sk-show">'+skSvg(s,124)+'<div><p aria-live="polite">'+skWords(s)+'</p><button type="button" id="sk-surprise" onclick="skSurprise()">Surprise me</button></div></div>'
    +'<div class="nu-sk-twin" role="status">'+_lgEsc(twin)+'</div>'
    +'<div class="nu-seg">'+_SK_PARTS.map(function(p){return'<button type="button" id="sk-part-'+p[0]+'" class="nu-seg-btn'+(_skPart===p[0]?' on':'')+'" aria-pressed="'+(_skPart===p[0])+'" onclick="skPart(\''+p[0]+'\')">'+p[1]+'</button>';}).join('')+'</div>'
    +'<div class="nu-sk-lab" id="sk-labp">Pattern</div><div class="nu-sk-pats" id="sk-pats" role="group" aria-labelledby="sk-labp">'
      +Object.keys(SK_PATS[_skPart]).map(function(p){return'<button type="button" id="sk-pat-'+p+'" aria-pressed="'+(cur[0]===p)+'" onclick="skPattern(\''+p+'\')">'+skSvg(thumb(p),44)+'<span>'+SK_PATS[_skPart][p][0]+'</span></button>';}).join('')+'</div>'
    +colours(1,cur[0]==='plain'?'Colour':'Main colour')+(cur[0]==='plain'?'':colours(2,'Second colour'))
    +'<div id="sk-err" class="nu-setup-err" role="alert"></div>'
    +'<button type="button" id="sk-save" class="nu-btn nu-btn-solid-accent" onclick="skSave()"'+(_skBusy?' disabled':'')+'>'+(_skBusy?'Saving\u2026':'Save my silks')+'</button>';
}
async function skSave(){
  if(_skBusy||!_skDraft)return;
  const code=skCode(_skDraft),uid=_lgUid();
  _skBusy=true;_skDraw();
  try{
    await _lgFetch('player_silks?on_conflict=user_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({user_id:uid,silk:code,updated_at:new Date().toISOString()})});
    _skAll[uid]=skParse(code);
    _skBusy=false;_skOffer=false;
    if(_lgView==='silks')skLeave();
    _lgToast('Silks saved');
  }catch(e){
    console.warn('silks',e.message);
    _skBusy=false;
    if(_lgView!=='silks')return;
    _skDraw('sk-save');
    const er=document.getElementById('sk-err');if(er)er.textContent='That didn\u2019t save. Check your connection and try again.';
  }
}
