// ─── RACE SIMULATION ───
// A lightweight, visual "what if" race sim for real declared runners pulled from
// the Racing API. The model is deliberately simple (weighted-random progress per
// step, not real physics) — the Racing API gives no sectional/in-running data for
// either upcoming or past races, so there is no real "ghost" to recreate stride by
// stride. What this does instead: builds a believable, noisy race from each
// runner's rating, animates it, and — if the real result is already cached in this
// session (window._todayResultsCache) — shows how the sim's read compared to what
// actually happened.

let _simHorses = null;
let _simStep = 0;
let _simTotalSteps = 24;
let _simTimer = null;
let _simRunning = false;
let _simMeta = {isJumps:false, isAW:false}; // drives track styling — see simRenderTrack()
let _simPathLen = 0; // cached length of the course centerline — see _simLayoutTrack()

// Deterministic fallback colour for a runner with no real silk_url, so every
// horse still has a distinct, consistent identity across replays.
function _simSilkColor(name){
  if(typeof _silkColors==='function')return _silkColors(name||'');
  return {body:'#64748b',accent:'#ffffff'};
}

// Build a noisy, rating-weighted race. Returns horses sorted by finish order,
// each carrying a ._pct[] array (progress 0-100 at every animation step).
function simBuildRace(runners){
  const active = (runners||[]).filter(function(r){
    return !(r.non_runner||r.isNonRunner||(''+r.number).toUpperCase()==='NR');
  });
  const ratings = active.map(function(r){ return parseFloat(r.ofr||r.rpr||r.ts)||0; });
  const valid = ratings.filter(function(v){ return v>0; });
  const avg = valid.length ? valid.reduce(function(a,b){return a+b;},0)/valid.length : 80;
  const minR = valid.length ? Math.min.apply(null,valid) : avg-10;
  const maxR = valid.length ? Math.max.apply(null,valid) : avg+10;
  const range = Math.max(1, maxR-minR);

  const horses = active.map(function(r,i){
    const rating = ratings[i]||avg;
    // 0.55–1.0 so even a field's weakest horse still has a running chance
    const strength = 0.55 + 0.45*((rating-minR)/range);
    return {
      horse: r.horse||r.name||'', number: r.number||(i+1), draw: r.draw||'',
      jockey: r.jockey||'', silkUrl: r.silk_url||r.silk||'',
      rating: ratings[i]||null, _strength: strength, _progress: 0, _history: [0]
    };
  });

  for(let step=1; step<=_simTotalSteps; step++){
    const stretch = step > _simTotalSteps*0.75; // final quarter: class counts more, noise shrinks
    horses.forEach(function(h){
      // Sum of 3 uniforms approximates a bell curve — more realistic jostling than flat noise
      const noise = (Math.random()+Math.random()+Math.random()-1.5) * (stretch?0.35:0.55);
      const base = stretch ? (0.8+0.4*h._strength) : (0.85+0.25*h._strength);
      h._progress += Math.max(0.1, base+noise);
      h._history.push(h._progress);
    });
  }

  const maxProgress = Math.max.apply(null, horses.map(function(h){return h._progress;}));
  horses.forEach(function(h){
    // Capped at 94%, matching .sim-finish-post's position, so the winner's marker
    // center lands exactly on the post instead of clipping past the track's edge.
    h._pct = h._history.map(function(p){ return Math.min(94, (p/maxProgress)*94); });
  });
  horses.sort(function(a,b){ return b._progress-a._progress; });
  // Rough "beaten lengths" flavour — not a real measurement, just a believable gap
  const winnerProgress = horses[0]._progress;
  horses.forEach(function(h,i){
    h._beaten = i===0 ? 0 : Math.max(0.1, (winnerProgress-h._progress)/winnerProgress*28);
  });
  return horses;
}

function simOpen(idx){
  const entry=_rcSwFlatRaces[idx];
  if(!entry){return;}
  const race=entry.race, course=entry.course;
  const runners=race.runners||race.horses||[];
  const active=runners.filter(function(r){return !(r.non_runner||r.isNonRunner||(''+r.number).toUpperCase()==='NR');});
  if(active.length<2){ _simToast('Need at least 2 runners to simulate.'); return; }

  _simHorses=simBuildRace(runners);
  _simStep=0;
  _simRunning=false;
  if(_simTimer){clearTimeout(_simTimer);_simTimer=null;}

  // Flat/Jumps/All-Weather — drives the track surface and whether obstacles are drawn
  const rType=(race.type||'').trim();
  const rSurface=(race.surface||'').trim();
  const distF=parseFloat(race.distance_f);
  const simFurlongs=(distF&&distF>0) ? distF : 8; // sensible fallback when the API has no distance
  _simMeta={
    isJumps: rType==='Hurdle'||rType==='Chase',
    isAW: rSurface==='AW',
    furlongs: simFurlongs,
    // A rough pace estimate (~12.5s/furlong) purely for the elapsed-time HUD —
    // flavour, not a real sectional, since the API gives us no timing data.
    estSeconds: Math.max(10, Math.round(simFurlongs*12.5))
  };

  const time=race.off||race.off_time||race.time||'';
  const name=race.race_name||race.name||race.title||'Race';
  document.getElementById('sim-title').textContent=(course||'')+' '+time;
  document.getElementById('sim-sub').textContent=name+(rType?' · '+rType:'')+(_simMeta.isAW?' (AW)':'');

  simRenderTrack();
  const ov=document.getElementById('sim-overlay');
  ov.style.display='flex';

  setTimeout(simPlay, 350); // brief beat before the gate opens
}

function simClose(){
  if(_simTimer){clearTimeout(_simTimer);_simTimer=null;}
  _simRunning=false;
  const ov=document.getElementById('sim-overlay');
  if(ov)ov.style.display='none';
}

function _simToast(msg){
  if(typeof _lgToast==='function'){_lgToast(msg);return;}
  alert(msg);
}

// ── Course geometry ──
// The race no longer runs along one straight strip: it plays out on a world
// 3x wider than the visible viewport, shaped like a real back-straight-into-
// the-home-turn (SIM_TRACK_PTS), built fresh each race from the actual
// measured viewport so it scales correctly on any device. Every on-track
// element (rails, surface, poles, post, grandstand, horses) is positioned
// from one invisible centerline <path> via real SVG arc length, so pacing
// stays even through the bend exactly as it would on a real curved track —
// see _simLayoutTrack() and _simPointOnTrack().
const SIM_WORLD_SCALE = 3;
const SIM_CAMERA_LEAD = 0.32; // leader's position as a fraction across the viewport
const SIM_TRACK_PTS = [ // [xFrac, yFrac] shape of the centerline across the world strip
  [0.00, 0.74],
  [0.16, 0.705],
  [0.32, 0.615],
  [0.46, 0.515],
  [0.57, 0.46],
  [0.68, 0.44],
  [0.84, 0.435],
  [1.00, 0.435]
];

// A smooth curve through a list of [x,y] points — quadratic joins at each
// midpoint, using the real point as the control, cheap and good enough for
// a decorative course shape (no external curve-fitting library needed).
function _simSmoothPathD(pts){
  if(pts.length<2)return '';
  const mid=function(a,b){return [(a[0]+b[0])/2,(a[1]+b[1])/2];};
  let d='M '+pts[0][0].toFixed(1)+','+pts[0][1].toFixed(1)+' ';
  const m0=mid(pts[0],pts[1]);
  d+='L '+m0[0].toFixed(1)+','+m0[1].toFixed(1)+' ';
  for(let i=1;i<pts.length-1;i++){
    const m=mid(pts[i],pts[i+1]);
    d+='Q '+pts[i][0].toFixed(1)+','+pts[i][1].toFixed(1)+' '+m[0].toFixed(1)+','+m[1].toFixed(1)+' ';
  }
  const last=pts[pts.length-1];
  d+='L '+last[0].toFixed(1)+','+last[1].toFixed(1);
  return d;
}

// Offsets a point list sideways (perpendicular to the local direction of
// travel) by a fixed pixel amount — used to derive the two rail lines from
// the single centerline point list.
function _simOffsetPoints(pts, offsetPx){
  return pts.map(function(p,i){
    const prev=pts[Math.max(0,i-1)], next=pts[Math.min(pts.length-1,i+1)];
    let dx=next[0]-prev[0], dy=next[1]-prev[1];
    const len=Math.hypot(dx,dy)||1;
    dx/=len; dy/=len;
    const nx=-dy, ny=dx;
    return [p[0]+nx*offsetPx, p[1]+ny*offsetPx];
  });
}

// The single source of truth every on-track element is positioned from:
// a point at a given fraction (0-1) along the real course centerline,
// offset sideways by lateralPx (positive = toward the outside rail), plus
// a depth scale — points further round the bend (higher up, smaller y)
// read as further away, same as a real trackside camera.
function _simPointOnTrack(frac, lateralPx){
  const pathEl=document.getElementById('sim-centerline');
  if(!pathEl||!_simPathLen)return {x:0,y:0,scale:1};
  const L=Math.max(0, Math.min(_simPathLen, frac*_simPathLen));
  const p=pathEl.getPointAtLength(L);
  let x=p.x, y=p.y;
  if(lateralPx){
    const L2=Math.max(0, Math.min(_simPathLen, L+1));
    const p2=pathEl.getPointAtLength(L2);
    let dx=p2.x-p.x, dy=p2.y-p.y;
    const len=Math.hypot(dx,dy)||1;
    dx/=len; dy/=len;
    x+=(-dy)*lateralPx; y+=dx*lateralPx;
  }
  const yMin=_simMeta._yMin, yMax=_simMeta._yMax;
  const scale=(yMin!=null&&yMax!=null&&yMax>yMin)
    ? 0.74+0.26*((y-yMin)/(yMax-yMin))
    : 1;
  return {x:x, y:y, scale:Math.max(0.7,Math.min(1,scale))};
}

function _simPlace(id, pt, anchorBottom){
  const el=document.getElementById(id);
  if(!el)return;
  const yAnchor=anchorBottom?'100%':'50%';
  el.style.transform='translate(calc('+pt.x.toFixed(1)+'px - 50%), calc('+pt.y.toFixed(1)+'px - '+yAnchor+')) scale('+pt.scale.toFixed(2)+')';
}

// Builds the curved course SVG (surface + rails + centerline) from the
// real measured viewport, then positions every fixed on-track element
// (grandstand, winning post, furlong poles, jumps) and the horses' lanes
// off it. Runs once per race render; _simUpdateFrame() re-reads the same
// centerline every tick to move the horses and pan the camera.
function _simLayoutTrack(){
  const course=document.getElementById('sim-track');
  const world=document.getElementById('sim-world');
  const svg=document.getElementById('sim-track-svg');
  if(!course||!world||!svg)return;
  const viewportW=course.clientWidth||300;
  const viewportH=course.clientHeight||320;
  const worldW=viewportW*SIM_WORLD_SCALE;
  const worldH=viewportH;
  world.style.width=worldW+'px';
  svg.setAttribute('width', worldW);
  svg.setAttribute('height', worldH);
  svg.setAttribute('viewBox', '0 0 '+worldW+' '+worldH);

  const centerPts=SIM_TRACK_PTS.map(function(p){return [p[0]*worldW, p[1]*worldH];});
  const yVals=centerPts.map(function(p){return p[1];});
  _simMeta._yMin=Math.min.apply(null,yVals);
  _simMeta._yMax=Math.max.apply(null,yVals);

  const halfW=Math.max(34, Math.round(worldH*0.15));
  const outerPts=_simOffsetPoints(centerPts, halfW);
  const innerPts=_simOffsetPoints(centerPts, -halfW);
  const centerD=_simSmoothPathD(centerPts);
  const outerD=_simSmoothPathD(outerPts);
  const innerD=_simSmoothPathD(innerPts);
  // The filled surface is the outer rail curve, a straight cross-connector at
  // the finish end, the inner rail curve back, then Z closes with a straight
  // cross-connector at the start end — smoothing the whole loop as one list
  // (outer points then reversed inner points) pulls a stray curve through
  // those two far-apart end points instead of a clean straight join, so the
  // two rail curves are built separately and spliced with explicit "L"s.
  const innerRevD=_simSmoothPathD(innerPts.slice().reverse()).replace(/^M\s*/, 'L ');
  const surfaceD=outerD+' '+innerRevD+' Z';
  const surfaceFill=_simMeta.isAW?'#c99056':'#4f9a46';

  svg.innerHTML=
    '<path d="'+surfaceD+'" fill="'+surfaceFill+'" stroke="none"></path>'
    +'<path id="sim-centerline" d="'+centerD+'" fill="none" stroke="none"></path>'
    +'<path d="'+outerD+'" fill="none" stroke="#fff" stroke-width="3"></path>'
    +'<path d="'+outerD+'" fill="none" stroke="rgba(90,100,115,.5)" stroke-width="3" stroke-dasharray="2 11"></path>'
    +'<path d="'+innerD+'" fill="none" stroke="#fff" stroke-width="3"></path>'
    +'<path d="'+innerD+'" fill="none" stroke="rgba(90,100,115,.5)" stroke-width="3" stroke-dasharray="2 11"></path>';

  _simPathLen=document.getElementById('sim-centerline').getTotalLength();

  _simPlace('sim-grandstand', _simPointOnTrack(0.9, halfW+34), true);
  _simPlace('sim-finish-post', _simPointOnTrack(0.94, halfW+9), true);

  // Furlong poles, placed from the race's real distance
  const F=Math.max(2, Math.round(_simMeta.furlongs||8));
  const poleHtml=[];
  for(let k=1;k<F;k++){
    const frac=(94-(94/F)*k)/100;
    if(frac<0.04)continue;
    const pt=_simPointOnTrack(frac, halfW+8);
    poleHtml.push('<div class="sim-furlong-pole" id="sim-pole-'+k+'"><span class="sim-furlong-label">'+k+'</span></div>');
  }
  const polesEl=document.getElementById('sim-poles');
  if(polesEl){
    polesEl.innerHTML=poleHtml.join('');
    for(let k=1;k<F;k++){
      const frac=(94-(94/F)*k)/100;
      if(frac<0.04)continue;
      _simPlace('sim-pole-'+k, _simPointOnTrack(frac, halfW+8), true);
    }
  }

  // Jump obstacles only for Hurdle/Chase — NH Flat ("bumper") races have none
  const jumpsEl=document.getElementById('sim-jumps');
  if(jumpsEl){
    if(_simMeta.isJumps){
      const jumpFracs=[0.18,0.38,0.58,0.78];
      jumpsEl.innerHTML=jumpFracs.map(function(f,i){return '<div class="sim-jump" id="sim-jump-'+i+'"></div>';}).join('');
      jumpFracs.forEach(function(f,i){ _simPlace('sim-jump-'+i, _simPointOnTrack(f,0)); });
    } else {
      jumpsEl.innerHTML='';
    }
  }

  // Horses are spread across the track width as fixed lateral lanes
  _simHorses.forEach(function(h,i){
    h._lane=-halfW+((i+0.5)/_simHorses.length)*(2*halfW);
  });

  _simUpdateFrame(0);
}

// Moves every horse to its position for this step, pans the camera to keep
// the leader framed, and refreshes the HUD + live leaderboard. Shared by
// simPlay()'s tick loop and simSkip() so both paths stay in sync.
function _simUpdateFrame(step){
  if(!_simHorses)return;
  let leaderPct=0;
  _simHorses.forEach(function(h,i){
    const pct=h._pct[step]||0;
    if(pct>leaderPct)leaderPct=pct;
    _simPlace('sim-marker-'+i, _simPointOnTrack(pct/100, h._lane||0));
  });
  const course=document.getElementById('sim-track');
  const world=document.getElementById('sim-world');
  if(course&&world){
    const viewportW=course.clientWidth||300;
    const worldW=viewportW*SIM_WORLD_SCALE;
    const leadX=_simPointOnTrack(leaderPct/100, 0).x;
    const camX=Math.max(0, Math.min(worldW-viewportW, leadX-viewportW*SIM_CAMERA_LEAD));
    world.style.transform='translateX(-'+camX.toFixed(1)+'px)';
  }
  const hud=document.getElementById('sim-distance-hud');
  if(hud)hud.textContent=_simDistanceLabel(step);
  const timeHud=document.getElementById('sim-time-hud');
  if(timeHud)timeHud.textContent=_simTimeLabel(step);
  _simRenderLeaderboard(step);
}

// Live running order, overlaid on the scene itself (not a static post-race
// list) — re-sorted by current progress every tick.
function _simRenderLeaderboard(step){
  const panel=document.getElementById('sim-leaderboard');
  if(!panel||!_simHorses)return;
  const ranked=_simHorses.slice().sort(function(a,b){return (b._pct[step]||0)-(a._pct[step]||0);});
  panel.innerHTML=ranked.slice(0,5).map(function(h,i){
    const fc=_simSilkColor(h.horse);
    const swatch=h.silkUrl
      ? '<img src="'+h.silkUrl+'" alt="" class="sim-lb-swatch" onerror="this.outerHTML=\'<span class=&quot;sim-lb-swatch&quot; style=&quot;background:'+fc.body+';&quot;></span>\';">'
      : '<span class="sim-lb-swatch" style="background:'+fc.body+';"></span>';
    return '<div class="sim-lb-row">'
      +'<span class="sim-lb-pos">'+(i+1)+'</span>'
      +swatch
      +'<span class="sim-lb-num">'+(h.number||'')+'</span>'
      +'<span class="sim-lb-name">'+h.horse+'</span>'
    +'</div>';
  }).join('');
}

function simRenderTrack(){
  const body=document.getElementById('sim-body');
  const trees=new Array(20).fill(0).map(function(_,i){return i%2?'🌳':'🌲';}).join('');

  const markers=_simHorses.map(function(h,i){
    const fc=_simSilkColor(h.horse);
    // Real silk colours when the API has them; a deterministic fallback swatch
    // otherwise, so every runner still reads as a distinct, consistent "colours".
    const silk=h.silkUrl
      ? '<img src="'+h.silkUrl+'" alt="" class="sim-silk" onerror="this.outerHTML=\'<span class=&quot;sim-silk&quot; style=&quot;background:'+fc.body+';border-color:'+fc.accent+';&quot;></span>\';">'
      : '<span class="sim-silk" style="background:'+fc.body+';border-color:'+fc.accent+';"></span>';
    return '<div id="sim-marker-'+i+'" class="sim-horse-marker">'
      +'<span class="sim-horse-label">'+(h.number||(i+1))+'</span>'
      +'<span class="sim-silk-wrap">'+silk+'</span>'
      +'<span class="sim-horse-icon">🐎</span>'
    +'</div>';
  }).join('');

  const key=_simHorses.map(function(h){
    const fc=_simSilkColor(h.horse);
    const swatch=h.silkUrl
      ?'<img src="'+h.silkUrl+'" alt="" width="14" height="14" style="object-fit:contain;flex-shrink:0;" onerror="this.outerHTML=\'<span class=&quot;sim-key-swatch&quot; style=&quot;background:'+fc.body+';border-color:'+fc.accent+';&quot;></span>\';">'
      :'<span class="sim-key-swatch" style="background:'+fc.body+';border-color:'+fc.accent+';"></span>';
    return '<div class="sim-key-row">'+swatch+'<span class="sim-key-num">'+(h.number||'')+'</span><span class="sim-key-name">'+h.horse+'</span></div>';
  }).join('');

  body.innerHTML=
    '<div class="sim-stage">'
      +'<div class="sim-course" id="sim-track">'
        +'<div class="sim-hud-row">'
          +'<div class="sim-hud-box" id="sim-time-hud">0:00.0</div>'
          +'<div class="sim-hud-box sim-hud-box-accent" id="sim-distance-hud">'+_simDistanceLabel(0)+'</div>'
        +'</div>'
        +'<div class="sim-world" id="sim-world">'
          +'<svg class="sim-track-svg" id="sim-track-svg"></svg>'
          +'<div class="sim-scenery">'+trees+'</div>'
          +'<div class="sim-grandstand" id="sim-grandstand"></div>'
          +'<div id="sim-poles"></div>'
          +'<div id="sim-jumps"></div>'
          +'<div class="sim-finish-post" id="sim-finish-post"></div>'
          +'<div id="sim-runway">'+markers+'</div>'
        +'</div>'
        +'<div class="sim-leaderboard" id="sim-leaderboard"></div>'
      +'</div>'
    +'</div>'
    +'<div class="sim-key">'+key+'</div>'
    +'<div style="display:flex;gap:8px;margin-top:16px;">'
      +'<button id="sim-skip-btn" onclick="simSkip()" class="btn bout" style="flex:1;">Skip to result</button>'
    +'</div>'
    +'<div id="sim-result-panel" style="margin-top:16px;"></div>';

  _simLayoutTrack();
}

// Live "distance to go" readout, derived from the race's real distance_f and
// how far through the animation we are — not literal, but a believable read.
function _simDistanceLabel(step){
  const F=_simMeta.furlongs||8;
  if(step>=_simTotalSteps)return 'FINISH';
  const remaining=Math.max(0, F-(F*step/_simTotalSteps));
  if(remaining<0.5)return 'FINAL FURLONG';
  return Math.ceil(remaining-0.001)+'F TO GO';
}

// Elapsed-race-time readout — a rough pace estimate (_simMeta.estSeconds),
// not a real sectional, purely to echo the broadcast-style corner clock.
function _simTimeLabel(step){
  const elapsed=(_simMeta.estSeconds||100)*(step/_simTotalSteps);
  const m=Math.floor(elapsed/60);
  const s=elapsed-m*60;
  return m+':'+(s<10?'0':'')+s.toFixed(1);
}

function simPlay(){
  if(_simRunning)return;
  _simRunning=true;
  function tick(){
    if(_simStep>=_simTotalSteps){ simFinish(); return; }
    _simStep++;
    _simUpdateFrame(_simStep);
    _simTimer=setTimeout(tick, 320);
  }
  tick();
}

function simSkip(){
  if(_simTimer){clearTimeout(_simTimer);_simTimer=null;}
  _simStep=_simTotalSteps;
  _simHorses.forEach(function(h,i){
    const el=document.getElementById('sim-marker-'+i);
    if(el)el.style.transition='none';
  });
  const world=document.getElementById('sim-world');
  if(world)world.style.transition='none';
  _simUpdateFrame(_simTotalSteps);
  simFinish();
}

function simFinish(){
  _simRunning=false;
  const skipBtn=document.getElementById('sim-skip-btn');
  if(skipBtn){skipBtn.textContent='Race again';skipBtn.setAttribute('onclick','simReplay()');}

  const real=_simFindRealResult();
  const rows=_simHorses.map(function(h,i){
    const pos=i+1;
    const beaten=i===0?'':(h._beaten<1?'nose–¾L':h._beaten.toFixed(1)+'L');
    return '<div style="display:flex;align-items:center;gap:10px;padding:7px 0;'+(i?'border-top:1px solid var(--bdr);':'')+'">'
      +'<span style="width:22px;font-family:var(--font);font-weight:900;color:'+(pos===1?'#f59e0b':'var(--mut)')+';">'+pos+'</span>'
      +'<span style="flex:1;font-weight:700;color:var(--txt);">'+h.horse+'</span>'
      +'<span style="font-size:11px;color:var(--mut);">'+beaten+'</span>'
    +'</div>';
  }).join('');

  let compareHtml='';
  if(real){
    const simWinner=_simHorses[0].horse;
    const matched=_normSimHorse(simWinner)===_normSimHorse(real.winner);
    compareHtml='<div style="margin-top:14px;padding:10px 12px;border-radius:8px;background:'+(matched?'rgba(74,222,128,.08)':'rgba(96,165,250,.08)')+';border:1px solid '+(matched?'rgba(74,222,128,.3)':'rgba(96,165,250,.3)')+';font-size:12px;color:var(--txt);">'
      +(matched
        ? '✅ Your sim called it — <strong>'+real.winner+'</strong> actually won.'
        : '📋 In reality, <strong>'+real.winner+'</strong> won this one' + (real.sp?' at '+real.sp:'') + '.')
    +'</div>';
  }

  document.getElementById('sim-result-panel').innerHTML=
    '<div class="bttl" style="margin-bottom:4px;">Result</div>'+rows+compareHtml;
}

function simReplay(){
  const idx=_rcSwFlatRaces.findIndex(function(e){
    return e.race && (e.race.runners||e.race.horses||[]).some(function(r){return _simHorses&&_simHorses[0]&&r.horse===_simHorses[0].horse;});
  });
  // Rebuild from the same horse list rather than re-resolving idx (cheap and avoids edge cases)
  const runners=_simHorses.map(function(h){return {horse:h.horse,number:h.number,draw:h.draw,jockey:h.jockey,silk_url:h.silkUrl,ofr:h.rating};});
  _simHorses=simBuildRace(runners);
  _simStep=0;
  simRenderTrack();
  setTimeout(simPlay, 300);
}

function _normSimHorse(s){ return (s||'').replace(/\s*\([^)]+\)\s*$/,'').toLowerCase().trim(); }

// If this race has already run and its result is sitting in the session's
// results cache, surface the real winner for the "called it or not" comparison.
function _simFindRealResult(){
  try{
    const cache=(typeof rcSwResultsData!=='undefined'&&rcSwResultsData&&rcSwResultsData.length)?rcSwResultsData
      :(window._todayResultsCache||[]);
    const title=(document.getElementById('sim-title')||{}).textContent||'';
    for(const race of cache){
      const course=race.course||race.venue||'';
      const time=race.off||race.off_time||race.time||'';
      if(!title.includes(course)||!title.includes(time))continue;
      const runners=race.runners||race.horses||[];
      const winner=runners.find(function(r){ return String(r.position||r.place||'')==='1'; });
      if(winner)return{winner:winner.horse||winner.name||'',sp:winner.sp||winner.starting_price||''};
    }
  }catch(e){}
  return null;
}
