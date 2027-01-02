// ─── RACING API ───
const RACING_CREDS_KEY='racing-puzzle-api';

function getRacingCreds(){
  try{
    // 1. Config constants — fastest, works on all devices instantly
    if(typeof RACING_API_USER!=='undefined'&&RACING_API_USER&&
       typeof RACING_API_PASS!=='undefined'&&RACING_API_PASS){
      return{username:RACING_API_USER,password:RACING_API_PASS};
    }
    // 2. localStorage cache
    const local=JSON.parse(localStorage.getItem(RACING_CREDS_KEY)||'{}');
    if(local.username&&local.password)return local;
    // 3. Supabase-synced D.settings
    const synced=typeof D!=='undefined'&&D.settings&&D.settings.racingCreds;
    if(synced){
      const parsed=typeof synced==='string'?JSON.parse(synced):synced;
      if(parsed.username&&parsed.password){
        localStorage.setItem(RACING_CREDS_KEY,JSON.stringify(parsed));
        return parsed;
      }
    }
    return {};
  }catch(e){return {};}
}

function saveRacingCreds(){
  const u=document.getElementById('racing-api-user').value.trim();
  const p=document.getElementById('racing-api-pass').value.trim();
  if(!u){alert('Enter your username (email).');return;}
  const existing=getRacingCreds();
  const finalPass=p||existing.password||'';
  if(!finalPass){alert('Enter your password.');return;}
  localStorage.setItem(RACING_CREDS_KEY,JSON.stringify({username:u,password:finalPass}));
  const st=document.getElementById('racing-api-status');
  if(st){st.textContent='✓ Saved';st.style.color='var(--grn)';}
  setTimeout(()=>{const el=document.getElementById('racing-api-status');if(el){el.textContent='';el.style.color='';}},3000);
}

// Everything asks for the free lists by name. On the Basic plan (1 Jan 2027)
// the fuller ones are used in their place: silks, a comment on each runner,
// starting prices and beaten distances. If the feed won't give one, the free
// list is used and the fuller one is tried again later.
const _RA_FULL={'racecards/free':'racecards/basic','results/today/free':'results/today'};
const _raWait={};
async function callRacingAPI(endpoint, params={}){
  const full=_RA_FULL[endpoint];
  if(full&&Date.now()>=(_raWait[full]||0)){
    try{return await _raCall(full,params);}
    catch(e){_raWait[full]=Date.now()+(e.status>=400&&e.status<500&&e.status!==429?30:2)*60000;}
  }
  return _raCall(endpoint,params);
}
async function _raCall(endpoint, params){
  // Credentials are stored as Cloudflare Worker secrets — never sent from the client
  const resp=await fetch('https://racing-proxy.theracingpuzzle.workers.dev',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({type:'racing',endpoint,params})
  });
  if(!resp.ok){const e=await resp.json().catch(()=>({}));const x=new Error(e.error||e.detail||'API error '+resp.status);x.status=resp.status;throw x;}
  const data=await resp.json();
  [data.racecards,data.results,data.races].forEach(function(l){if(Array.isArray(l))l.forEach(function(r){tidyRaceNames(raceTo24(r));});});
  return data;
}

// Fetches all pages from a paginated endpoint (API default limit=50, max=100).
// resultKey: the array key in the response ('results', 'racecards', 'races').
async function callRacingAPIAll(endpoint, params={}, resultKey){
  const all=[];
  let skip=0;
  const LIMIT=100;
  while(true){
    const data=await callRacingAPI(endpoint,{...params,limit:LIMIT,skip});
    const page=resultKey?data[resultKey]:(data.results||data.racecards||data.races||[]);
    if(!page||!page.length)break;
    all.push(...page);
    if(page.length<LIMIT)break; // last page
    skip+=LIMIT;
    if(skip>=1000)break; // safety cap — 1000 races covers any conceivable day
  }
  return endpoint==='results/today/free'?_todayOnly(all):all;
}

async function testRacingAPI(){
  const st=document.getElementById('racing-api-status');
  if(st){st.innerHTML='<div style="font-family:monospace;font-size:11px;color:var(--mut);">Testing…</div>';}
  const lines=['Credentials: stored server-side (Cloudflare Worker)','---'];
  const tests=[
    {label:'racecards/basic (silks and comments)',endpoint:'racecards/basic',params:{}},
    {label:'results/today (starting prices)',endpoint:'results/today',params:{}},
    {label:'racecards/free (today)',endpoint:'racecards/free',params:{}},
    {label:'results/today/free',endpoint:'results/today/free',params:{}},
    {label:'results/yesterday (needs paid plan)',endpoint:'results/yesterday',params:{}},
  ];
  for(const t of tests){
    try{
      const resp=await fetch('https://racing-proxy.theracingpuzzle.workers.dev',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({type:'racing',endpoint:t.endpoint,params:t.params})});
      const data=await resp.json().catch(()=>({}));
      if(resp.status===200){
        const cnt=(data.racecards||data.results||data.races||[]).length;
        const run=[].concat.apply([],(data.racecards||[]).map(function(x){return x.runners||[];})),has=function(k){return run.filter(function(h){return String(h[k]||'').trim();}).length;};
        lines.push('✓ '+t.label+' — '+cnt+' items'+(/basic/.test(t.endpoint)?', '+run.length+' runners: '+has('comment')+' with comments, '+has('silk_url')+' with silks':''));
        // Where the gaps are: a whole meeting, whole races, or horses here and there
        if(/basic/.test(t.endpoint)){
          const by={};
          (data.racecards||[]).forEach(function(x){
            const m=by[x.course]=by[x.course]||{n:0,c:0,none:0,all:0,r:0},rs=x.runners||[],c=rs.filter(function(h){return String(h.comment||'').trim();}).length;
            m.n+=rs.length;m.c+=c;m.r++;if(!c)m.none++;else if(c===rs.length)m.all++;
          });
          Object.keys(by).sort().forEach(function(k){const m=by[k];lines.push('• '+_rcEsc(k)+': '+m.c+' of '+m.n+' have comments. Races: '+m.all+' full, '+(m.r-m.all-m.none)+' part, '+m.none+' none');});
        }
      } else {
        lines.push('✗ '+t.label+' — '+resp.status+' '+(data.detail||data.error||''));
      }
    }catch(e){lines.push('✗ '+t.label+' — '+e.message);}
  }
  if(st){st.innerHTML=lines.map(l=>'<div style="font-size:10px;font-family:monospace;line-height:1.8;color:'+(l.startsWith('✓')?'var(--grn)':l.startsWith('✗')?'var(--red)':'var(--mut)')+';">'+l+'</div>').join('');}
}

async function searchHorse(query, targetEl, onSelect){
  if(!query||query.length<2)return;
  if(targetEl)targetEl.innerHTML='<div style="color:var(--mut);font-size:13px;padding:8px;">Searching today\'s cards…</div>';
  const q=query.toLowerCase();
  try{
    // Use today's racecards — available on all plans
    const today=new Date().toISOString().slice(0,10);
    const data=await callRacingAPI('racecards/free',{});
    
    // Flatten all runners across all races and find matches
    const matches=[];
    const races=(data.racecards||data.races||[]);
    races.forEach(function(race){
      const runners=race.runners||race.horses||[];
      runners.forEach(function(runner){
        const name=(runner.horse||runner.name||'').toLowerCase();
        if(name.includes(q)){
          matches.push({
            name: runner.horse||runner.name,
            trainer: runner.trainer||runner.trainerName||'',
            jockey: runner.jockey||runner.jockeyName||'',
            age: runner.age||'',
            rpr: runner.rpr||runner.officialRating||'',
            course: race.course||race.venue||'',
            raceTime: race.time||race.off||'',
            raceName: race.race_name||race.name||race.title||'',
            raceDate: today,
            going: race.going||''
          });
        }
      });
    });

    if(!matches.length){
      // No match in today's cards - show helpful message
      if(targetEl)targetEl.innerHTML='<div style="color:var(--mut);font-size:13px;padding:8px 0;">Not running today — enter details manually or check a future racecard date.</div>';
      return;
    }

    if(targetEl){
      targetEl.innerHTML=matches.map(function(m,i){
        return'<div class="mb" data-idx="'+i+'" style="cursor:pointer;margin-bottom:6px;">'
          +'<div class="mbl"><div class="mh" style="font-size:14px;">'+m.name+'</div>'
          +'<div class="mm">'+m.raceName+(m.course?' · '+m.course:'')+(m.raceTime?' · '+m.raceTime:'')+(m.trainer?' · '+m.trainer:'')+(m.jockey?' · '+m.jockey:'')+'</div></div>'
          +'<div class="mbr" style="font-family:monospace;font-size:10px;color:var(--mut);">Use →</div></div>';
      }).join('');
      targetEl.querySelectorAll('[data-idx]').forEach(function(el){
        const m=matches[parseInt(el.getAttribute('data-idx'))];
        el.addEventListener('click',function(){if(onSelect)onSelect(m);targetEl.innerHTML='';});
      });
    }
  }catch(e){
    if(targetEl)targetEl.innerHTML='<div style="color:var(--red);font-size:13px;padding:8px 0;">'+e.message+'</div>';
  }
}

function clearRacingCreds(){
  localStorage.removeItem(RACING_CREDS_KEY);
  const u=document.getElementById('racing-api-user');
  const p=document.getElementById('racing-api-pass');
  const st=document.getElementById('racing-api-status');
  if(u)u.value='';
  if(p)p.value='';
  if(st){st.textContent='Cleared — enter credentials and save';st.style.color='var(--gld)';}
}

function loadRacingCredsFields(){
  const c=getRacingCreds();
  const u=document.getElementById('racing-api-user');
  const st=document.getElementById('racing-api-status');
  if(u)u.value=c.username||'';
  // Never pre-fill password — show status instead
  if(st&&c.password){
    // Warn if password looks like bullets (corrupted from old bug)
    if(c.password.includes('•')){
      st.textContent='⚠️ Password corrupted — tap Clear & Reset';
      st.style.color='var(--red)';
    } else {
      st.textContent='✓ Password saved';
      st.style.color='var(--grn)';
    }
  }
}

