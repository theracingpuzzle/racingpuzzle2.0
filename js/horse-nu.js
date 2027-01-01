// ─── A HORSE'S PAGE: the card, its graph (new design) ──────────────────────
// The front says how you rate it against the handicapper. The back is its
// record, worked out from the runs in Your evidence (rvEvidenceHTML in
// review-nu.js), so there's nothing to fill in.

// ── The record ─────────────────────────────────────────────────────────────
// One entry per day it ran, oldest first. Non-runners, missed targets and races
// you only watched aren't runs of its own.
function hpRuns(e){
  return rvRuns(e).filter(function(r){return r.date;}).reverse().filter(function(r){
    return r.result!=='nr'&&r.result!=='missed'&&(r.position||['win','place','unplaced','loss'].includes(r.result));
  }).map(function(r){
    const n=parseInt(r.position)||0,won=r.result==='win'||n===1;
    return{won:won,top3:won||(n?n<=3:r.result==='place'),show:won?'1':n?String(n):String(r.position||'').trim().toUpperCase().slice(0,2)||(r.result==='place'?'P':'–'),
      ground:_hpGround(r.going||r.groundConditions||r.goingConfirmed),trip:_distToFurlongs(r.distance)};
  });
}
const HP_GROUND=[['fast','Good to Firm or firmer','fast ground'],['good','Good','good ground'],['soft','Good to Soft or softer','softer ground'],['aw','All-weather','the all-weather']];
function _hpGround(g){
  g=_ckGoing(g);
  if(/^(standard|slow|fast)/.test(g))return'aw';
  if(/^(firm|hard|good to firm)/.test(g))return'fast';
  if(g==='good')return'good';
  return/^(good to (soft|yielding)|yielding|soft|heavy)/.test(g)?'soft':'';
}
function _hpTrip(f){
  const m=Math.floor(f/8),r=Math.round((f-m*8)*2)/2;
  return[m?m+'m':'',r?r+'f':''].filter(Boolean).join(' ');
}
function _hpGroups(runs,key,list){
  return list.map(function(g){return{id:g[0],label:g[1],on:g[2],runs:runs.filter(function(r){return r[key]===g[0];})};}).filter(function(g){return g.runs.length;});
}
function _hpWins(runs){return runs.filter(function(r){return r.won;}).length;}
function _hpFrom(runs){return _hpWins(runs)+' from '+runs.length;}
function _hpCount(n,one){return n+' '+one+(n===1?'':'s');}
// The headline on the back, with the numbers behind it. Two wins on one sort of
// ground and none on another is as much as this few runs can say.
function _hpSays(runs,ground){
  const wins=_hpWins(runs),top=runs.filter(function(r){return r.top3;}).length;
  if(runs.length===1)return[wins?'Won its only run':'One run so far','This builds up as you review more of its races.'];
  if(!wins)return['No wins from '+_hpCount(runs.length,'run'),top?'In the first three '+(top===1?'once':top===2?'twice':top+' times')+'.':'Not in the first three yet.'];
  const best=ground.slice().sort(function(a,b){return _hpWins(b.runs)-_hpWins(a.runs)||a.runs.length-b.runs.length;})[0];
  const known=ground.reduce(function(n,g){return n+g.runs.length;},0),n=best?_hpWins(best.runs):0,rest=best?known-best.runs.length:0;
  if(n>1&&n===wins&&rest>1)return[best.id==='soft'?'Wins with cut in the ground':'Wins on '+best.on,(n===2?'Both wins':'All '+n+' wins')+' came there, from '+_hpCount(best.runs.length,'run')+'. None from '+rest+' on anything else.'];
  return[_hpCount(wins,'win')+' from '+runs.length,n>1?'Best on '+best.on+': '+_hpCount(n,'win')+' from '+best.runs.length+'.':'In the first three '+(top===1?'once':top===2?'twice':top+' times')+'.'];
}
function _hpPips(runs){
  return'<span class="nu-hp-pips">'+runs.map(function(r){return'<b class="'+(r.won?'won':r.top3?'placed':'')+'">'+esc(r.show)+'</b>';}).join('')+'</span>';
}

// ── The card ───────────────────────────────────────────────────────────────
function _hpGap(e){
  const or=parseFloat(e.currentRating)||0,mr=parseFloat(e.myRating)||0;
  if(!mr)return or?'You haven’t rated it yet':'No ratings yet';
  if(!or)return'No official rating yet';
  const d=Math.round(mr-or);
  return d?Math.abs(d)+' lb '+(d>0?'ahead of':'below')+' the handicapper':'Level with the handicapper';
}
function _hpTarget(e){
  return(e.targets||[]).filter(function(t){return!t.date||t.date>=td();}).sort(function(a,b){return(a.date||'9').localeCompare(b.date||'9');})[0]||null;
}
function _hpTargetText(t){return[t.race,t.track].filter(Boolean).join(', ')+(t.date?', '+_rvShortDay(t.date):'');}
// Today's race for a horse, off the cards: {say, next}. next is set until it's off
let _hpIdx={src:null,by:{}};
function hpToday(e){
  const c=window._todayMeetingsCacheDate===td()&&window._todayMeetingsCache;
  if(!c)return null;
  if(_hpIdx.src!==c){
    _hpIdx={src:c,by:{}};
    (c.racecards||c.races||[]).forEach(function(r){if(!_rcIsAbandoned(r))(r.runners||r.horses||[]).forEach(function(h){if(!_rcIsRunnerNR(h)&&!/^nr$/i.test(h.status||''))_hpIdx.by[_rcTmwKey(h.horse||h.name)]=r;});});
  }
  const r=_hpIdx.by[_rcTmwKey(e.horse)];
  if(!r)return null;
  const course=r.course||r.venue||'',t=_rcRaceTime(r),at=t+' '+course.replace(/\s*\((AW|IRE|GB)\)\s*$/i,''),res=_rcResultFor(r,course);
  const h=res&&(res.runners||[]).find(function(x){return _rcTmwKey(x.horse||x.name)===_rcTmwKey(e.horse);}),n=h&&parseInt(h.position||h.place);
  if(h)return{say:n===1?'Won today':n?ordinal(n)+' today':'Ran today',next:''};
  return _lgIsOff(t,course)?{say:'Ran today',next:''}:{say:'Runs today',next:at+', today'};
}
function _hpNext(e){
  const now=hpToday(e),t=_hpTarget(e);
  if(now&&now.next)return now.next;
  const r=_frRunsTmw(e)&&_coTmw.races.find(function(x){return(x.runners||[]).some(function(h){return _frKey(h.horse||h.name)===_frKey(e.horse);});});
  return r?_rcRaceTime(r)+' '+String(r.course||r.venue||'').replace(/\s*\([^)]*\)\s*$/,'')+', tomorrow':t&&t.date?_hpTargetText(t):'No entry seen yet';
}
// "Good to Soft or Soft, 2m 4f, Class 5"
function _hpWants(e){
  const any=function(l){return l.length<2?l.join(''):l.slice(0,-1).join(', ')+' or '+l[l.length-1];};
  const ground=(e.goingPrefs||[]).filter(function(g){return!_WLE_GOING_JUNK.includes(String(g).toLowerCase());}).map(function(g){return String(g).replace(/ To /g,' to ');});
  const trips=String(e.distancePref||'').split(',').map(function(x){x=x.trim();const plus=/\+$/.test(x);return/-/.test(x)?x:(_rvTrip(x.replace('+',''))||x)+(plus?' or more':'');}).filter(Boolean);
  const t=_hpTarget(e),race=t&&!t.date?[t.race,/^any$/i.test(t.track||'')?'':t.track].filter(Boolean).join(', '):'';
  return{line:[any(ground),any(trips),race?'':e.classPref==='Group'?'Group, Grade or Listed':e.classPref].filter(Boolean).join(', '),race:race};
}
function _hpFrontHTML(e,runs){
  const why=rvSplit(e.reasonNote),grp=(_WLC_REASONS.find(function(r){return r.value===(e.reason||'eye-catcher');})||{}).label,tags=[grp].concat(why.tags).filter(Boolean);
  const all=rvRuns(e).filter(function(r){return r.result!=='nr'&&r.result!=='missed'&&r.result!=='watched'&&(r.position||r.result);}),last=all[0],want=_hpWants(e),then=last&&(last.or||_rvMineThen(e,last));
  const line=function(k,v){return v?'<span class="nu-hp-line"><span>'+k+'</span><span>'+esc(v)+'</span></span>':'';},mine=last?_rvMineThen(e,last):'';
  return'<span class="nu-hp-front">'
    +'<span class="nu-hp-top"><span class="mine"><b>'+(parseFloat(e.myRating)||'—')+'</b>My rating</span>'
      +'<span class="silk">'+(e.silkUrl?'<img src="'+esc(e.silkUrl)+'" alt="" onerror="this.remove()">':'')+'</span>'
      +'<span class="or"><b>'+(parseFloat(e.currentRating)||'—')+'</b>Official</span></span>'
    +'<span class="nu-hp-gap">'+_hpGap(e)+(then&&parseFloat(e.myRating)?'<small>Last run: '+[last.or?'ran off '+last.or:'',mine?'you had it '+mine:'you hadn’t rated it yet'].filter(Boolean).join(', ')+'</small>':'')+'</span>'
    +'<span class="nu-hp-foot"><span class="nu-hp-name">'+esc(e.horse||'')+'</span>'
      +'<span class="nu-hp-sub">'+[e.age?esc(e.age)+'yo':'',esc(e.trainer||'')].filter(Boolean).join(', ')+'</span>'
      +'<span class="nu-hp-tags">'+tags.map(function(x){return'<i>'+esc(x)+'</i>';}).join('')+'</span>'
      +(why.words?'<span class="nu-hp-case">'+esc(why.words)+'</span>':'')
      +line('Wants',want.line)+line('Target',want.race)
      +line('Last run',last?[_rvFinish(_rvFromReview(last))||'Ran',last.course,_rvShortDay(last.date)].filter(Boolean).join(', '):'')
      +line('Next',_hpNext(e))
    +'</span></span>';
}
// What the card can't say yet, by name. Nothing once it has the four that matter
function _hpMissingHTML(e){
  if(e.betReadiness==='cold')return'';
  const miss=[!String(e.reasonNote||'').trim()&&'why you’re tracking it',!parseFloat(e.myRating)&&'your rating',!(e.goingPrefs||[]).length&&'the ground it wants',!String(e.distancePref||'').trim()&&'the trip it wants'].filter(Boolean);
  return miss.length?'<button type="button" class="nu-hp-miss" onclick="openWLForm(\''+e.id+'\')"><span>Still to add: '+_nuListWords(miss)+'</span>'+_RC_CHEV+'</button>':'';
}
function _hpBackHTML(e,runs){
  const ground=_hpGroups(runs,'ground',HP_GROUND);
  const trips=_hpGroups(runs,'trip',[...new Set(runs.map(function(r){return r.trip;}).filter(Boolean))].sort(function(a,b){return a-b;}).map(function(f){return[f,_hpTrip(f)];}));
  const says=runs.length?_hpSays(runs,ground):['No runs yet','Its record builds up here as it runs.'];
  const list=function(gs){return gs.map(function(g){return'<span class="nu-hp-rec"><span><b>'+g.label+'</b><span>'+_hpFrom(g.runs)+'</span></span>'+_hpPips(g.runs)+'</span>';}).join('');};
  const intel=(e.intelEntries||[]).slice().sort(function(a,b){return(b.date||'').localeCompare(a.date||'');})[0];
  // What you've put in yourself. Trip and going only until its runs can show them.
  const known=[['Best trip',!trips.length&&e.distancePref],['Going',!ground.length&&(e.goingPrefs||[]).filter(function(g){return!_WLE_GOING_JUNK.includes(String(g).toLowerCase());}).join(', ')],
    ['Track',e.trackPref],['Style',e.runStyle],['Trainer intel',intel&&intel.text],['First spotted',e.raceDate?_wlpFmt(e.raceDate):'']].filter(function(r){return r[1];});
  return'<span class="nu-hp-back"><span class="nu-hp-who">'+esc(e.horse||'')+'</span><span class="nu-hp-says">'+says[0]+'</span><span class="nu-hp-why">'+says[1]+'</span>'
    +list(ground)
    +(trips.length?'<span class="nu-hp-part">Trip</span>'+list(trips):'')
    +(known.length||rvSplit(e.reasonNote).words.length>110?'<span class="nu-hp-part">What you know</span>'
      +(rvSplit(e.reasonNote).words.length>110?'<span class="nu-hp-why">'+esc(rvSplit(e.reasonNote).words)+'</span>':'') // cut short on the front
      +known.map(function(r){return'<span class="nu-hp-line"><span>'+r[0]+'</span><span>'+esc(r[1])+'</span></span>';}).join(''):'')
  +'</span>';
}

// ── The graph: the official mark in white, yours in gold, as on the card ───
function _hpGraphHTML(e){
  const line=function(list,k,now){
    const by={};
    (list||[]).forEach(function(p){const v=parseFloat(p[k]);if(v&&/^\d{4}-\d\d-\d\d/.test(p.date||''))by[p.date.slice(0,10)]=v;});
    return{pts:Object.keys(by).sort().map(function(d){return{d:d,v:by[d]};}),now:parseFloat(now)||0};
  };
  const or=line(e.orHistory,'or',e.currentRating),mr=line(e.mrHistory,'mr',e.myRating);
  const days=or.pts.concat(mr.pts).map(function(p){return p.d;}).sort();
  if(or.pts.length<2&&mr.pts.length<2)return'';
  const first=days[0],end=days[days.length-1];
  // Both run to the last date known, so they finish where the card says they are
  [or,mr].forEach(function(s){
    if(!s.pts.length)return;
    const l=s.pts[s.pts.length-1],v=s.now||l.v;
    if(l.d===end)l.v=v;else s.pts.push({d:end,v:v});
  });
  const ms=function(d){return Date.parse(d+'T12:00:00Z');},span=ms(end)-ms(first)||1;
  const vals=or.pts.concat(mr.pts).map(function(p){return p.v;}),lo=Math.min.apply(null,vals),hi=Math.max.apply(null,vals);
  const x=function(d){return 8+(ms(d)-ms(first))/span*254;},y=function(v){return hi===lo?70:22+(hi-v)/(hi-lo)*96;};
  const draw=function(s,c){
    if(!s.pts.length)return'';
    const l=s.pts[s.pts.length-1];
    return(s.pts.length>1?'<polyline points="'+s.pts.map(function(p){return x(p.d).toFixed(1)+','+y(p.v).toFixed(1);}).join(' ')+'" fill="none" stroke="'+c+'" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>':'')
      +'<circle cx="'+x(l.d).toFixed(1)+'" cy="'+y(l.v).toFixed(1)+'" r="6" fill="'+c+'"/>';
  };
  const GOLD='#ffb938',ends=[[mr,'Mine',GOLD],[or,'Official','#fff']].filter(function(s){return s[0].pts.length;})
    .map(function(s){const v=s[0].pts[s[0].pts.length-1].v;return{t:s[1]+' '+v,c:s[2],v:v,y:y(v)+5};}).sort(function(a,b){return b.v-a.v;});
  if(ends[1]&&ends[1].y-ends[0].y<19){const mid=(ends[0].y+ends[1].y)/2;ends[0].y=mid-9.5;ends[1].y=mid+9.5;}
  // How far the mark has moved from its lowest or highest point, whichever came later
  let title='Your rating and the official one',turn=null;
  if(or.pts.length>1){
    const last=or.pts[or.pts.length-1],before=or.pts.slice(0,-1);
    const low=before.reduce(function(a,p){return p.v<=a.v?p:a;}),high=before.reduce(function(a,p){return p.v>=a.v?p:a;});
    turn=last.v>low.v&&(last.v>=high.v||low.d>high.d)?low:last.v<high.v?high:null;
    const when=function(d){return new Date(d+'T12:00').toLocaleDateString('en-GB',d.slice(0,4)===td().slice(0,4)?{month:'long'}:{month:'long',year:'numeric'});};
    title=turn?'Official '+(last.v>turn.v?'up ':'down ')+Math.abs(last.v-turn.v)+' lb since '+when(turn.d):'Official mark steady at '+last.v;
  }
  // Did you have it there first?
  const saw=mr.pts.find(function(m){
    const then=or.pts.filter(function(p){return p.d<=m.d;}).pop();
    return then&&then.v<=m.v-3&&or.pts.some(function(p){return p.d>m.d&&p.v>=m.v;});
  });
  const g=mr.now&&or.now?Math.round(mr.now-or.now):null;
  const sub=saw?'You had it at '+saw.v+' before the handicapper did.':g===null?'':g?'You have it '+Math.abs(g)+' lb '+(g>0?'higher':'lower')+'.':'You have it level now.';
  const lbl=function(p){const top=y(p.v)<100;return'<text x="'+Math.max(0,x(p.d)-8).toFixed(1)+'" y="'+(top?y(p.v)-11:y(p.v)+20).toFixed(1)+'" fill="#fff" font-size="14" font-weight="700">'+p.v+'</text>';};
  const near=turn&&(x(turn.d)-x(or.pts[0].d)<34);
  return'<div class="nu-wlp-sec"><h2 class="nu-list-title" style="font-size:30px;">'+title+'</h2>'
    +(sub?'<div class="nu-hp-gsub">'+sub+'</div>':'')
    +'<svg class="nu-hp-graph" role="img" aria-label="'+title+'. '+sub+'" viewBox="0 0 356 166" width="100%">'
      +'<path d="M0 144H270" stroke="#35507a" stroke-width="1.5"/>'+draw(or,'#fff')+draw(mr,GOLD)
      +(turn?lbl(turn):'')+(or.pts.length>1&&!near?lbl(or.pts[0]):'')
      +ends.map(function(l){return'<text x="277" y="'+l.y.toFixed(1)+'" fill="'+l.c+'" font-size="15" font-weight="700">'+l.t+'</text>';}).join('')
      +'<text x="0" y="162" fill="#b4c4db" font-size="13">'+_rvShortDay(first)+'</text><text x="270" y="162" text-anchor="end" fill="#b4c4db" font-size="13">'+(end===first?'':_rvShortDay(end))+'</text>'
    +'</svg></div>';
}

// ── The page ───────────────────────────────────────────────────────────────
function _nuWlProfileHTML(e){
  const back=_nuWlProfileBack,runs=hpRuns(e);
  const src={today:'Today',races:'Races',racecard:'Races',racecards:'Races',results:'Races'}[window._wlProfileSource]||'Tracker';
  return'<div class="nu-wlp">'
    +'<div class="nu-wlp-topbar"><button class="nu-wlp-back" onclick="_nuWlCloseProfile()">‹ '+src+'</button><button class="nu-wlp-edit" onclick="openWLForm(\''+e.id+'\')">Edit</button></div>'
    +'<button class="nu-hp-card" onclick="_nuWlFlip()">'+(back?_hpBackHTML(e,runs):_hpFrontHTML(e,runs))
      +'<span class="nu-hp-turn">'+(back?'Turn back to the front':'Turn over for its record')+'</span></button>'
    +_hpMissingHTML(e)
    +'<div class="nu-wlp-readiness"><h2 class="nu-hp-ask">How ready is it?</h2><div class="nu-wlp-stages">'
      +_NU_WL_STAGE_ORDER.map(function(id){
        const s=BR_STAGES.find(function(x){return x.id===id;}),on=(e.betReadiness||'watching')===id;
        return'<button class="nu-wlp-stage-btn'+(on?' on':'')+'" aria-pressed="'+on+'" onclick="_nuWlSetReadiness(\''+e.id+'\',\''+id+'\')">'+s.label+'</button>';
      }).join('')+'</div></div>'
    +rvEvidenceHTML(e)+_hpGraphHTML(e)
  +'</div>';
}
