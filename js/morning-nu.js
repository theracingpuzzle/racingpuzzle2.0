// ═══════════════════════════════════════════════════════════════
// morning-nu.js — the Morning Read (new design): today's cards matched against
// your own results, laid out like a front page. Set sentences and your figures,
// nothing is sent anywhere. It points at things and never says to back one.
// ═══════════════════════════════════════════════════════════════

const MR_MIN=10;         // bets before anything is a story
const MR_EARLY=30;       // under this a story says how it's going lately (_mrForm)
const MR_REST=3;         // days a story takes a back seat after it's been in
let _mr=null;            // {day, stories, races, ...} the read on screen
let _mrPage=null;        // {from, y, list}

const _MR_NUM=['no','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
function _mrN(n){return _MR_NUM[n]||String(n);}
function _mrCap(s){return s.charAt(0).toUpperCase()+s.slice(1);}
function _mrPl(n,w){return _mrN(n)+' '+w+(n===1?'':'s');}
function _mrJoin(a){return a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];}
function _mrGbp(v){const n=Math.abs(v);return'£'+(n<10?n.toFixed(2).replace(/\.00$/,''):Math.round(n));}
function _mrClean(name){return String(name||'').replace(/\s*\([^)]*\)/g,'').trim();}
function _mrSurname(name){
  const w=_mrClean(name).replace(/,?\s+(jnr|jr|snr|sr)\.?$/i,'').split(/\s+/);
  return w[w.length-1]||'';
}

// ── Today's races ──
function _mrRaces(){
  const out=[];
  _nuPkAll().forEach(function(m){
    m.races.forEach(function(r){
      if(_rcIsAbandoned(r))return;
      const f=raceFactsOf(r)||{},t=_rcRaceTime(r);
      out.push({src:r,course:_mrClean(m.course),raw:m.course,t:t,m:timeToMins(t,m.course),name:String(r.race_name||r.name||''),d:f.d,c:f.c,f:f.f,h:f.h,going:r.going||'',
        run:(r.runners||r.horses||[]).filter(function(x){return!_rcIsRunnerNR(x);})});
    });
  });
  return out.filter(function(r){return r.m<1440;}).sort(function(a,b){return a.m-b.m;});
}
function _mrWhere(races){return[...new Set(races.map(function(r){return r.course;}))];}

// ── Your record ──
// Real money, or your own virtual bets while there aren't enough of those
function _mrBets(){
  const before=function(l){return l.filter(function(b){return _nuStSettled(b)&&b.date&&b.date<td();});};
  const real=before(D.bets||[]);
  if(real.length>=MR_MIN)return{bets:real,virt:false};
  const virt=before(vBets());
  return virt.length>=MR_MIN?{bets:virt,virt:true}:{bets:real,virt:false};
}
// How it's gone, and how far from what the prices expected (z: 1 is unusual, 2 is a lot)
function _mrRec(bets){
  const a=_nuStAgainst(bets);
  const spread=Math.sqrt(bets.reduce(function(s,b){const o=parseFloat(b.odds);return o>1?s+(1/o)*(1-1/o):s;},0));
  return{n:a.n,won:a.won,said:a.said,p:_nuStSum(bets),z:spread?(a.won-a.said)/spread:0};
}
// Worth a story: money and winners both point the same way
function _mrGood(r){return r.n>=MR_MIN&&r.p>0&&r.z>=.5;}
function _mrBad(r){return r.n>=MR_MIN&&r.p<0&&r.z<=-.5;}

const _MR_TRIPS=[['under a mile',0,8],['a mile to 1m4f',8,13],['1m5f to 2m2f',13,19],['2m3f to 2m5f',19,22],['2m6f and over',22,99]];
function _mrTripOf(f){f=Math.round((+f||0)*2)/2;return f>0?_MR_TRIPS.findIndex(function(t){return f>=t[1]&&f<t[2];}):-1;}
const _MR_DISC={
  aw:['race','on the all weather','Go steady on the all weather','on the all weather'],
  flat:['Flat race','on turf','Go steady on the Flat','on the Flat'],
  hurdle:['hurdle race','','Go steady over hurdles','over hurdles'],
  chase:['chase','','Go steady over fences','over fences'],
  bumper:['bumper','','Go steady in bumpers','in bumpers']};

// Everything your record has to say about today, strongest first
function _mrStatStories(races,bets){
  const out=[];
  const add=function(kind,id,weight,mine,today,make){
    if(!today.length)return;
    const r=_mrRec(mine),good=_mrGood(r);
    if(!good&&!_mrBad(r))return;
    out.push(Object.assign({key:kind+':'+id,kind:kind,good:good,rec:r,bets:mine,today:today,score:Math.min(3,Math.abs(r.z))*weight*(good?1.3:1)},make(r,good)));
  };
  const groups=function(get){const m={};bets.forEach(function(b){const k=get(b);if(k!=null&&k!=='')(m[k]=m[k]||[]).push(b);});return m;};

  ['jockey','trainer'].forEach(function(kind){
    const by=groups(function(b){return personKey(b[kind]);});
    const rec=Object.keys(by).map(function(k){return{k:k,r:_mrRec(by[k])};}).filter(function(x){return x.r.n>=3;}).sort(function(a,b){return b.r.p-a.r.p;});
    const best=rec.length>1?rec[0].k:'';
    Object.keys(by).forEach(function(k){
      const today=[];
      races.forEach(function(r){r.run.forEach(function(x){if(personKey(x[kind])===k)today.push({r:r,horse:stripCountrySuffix(x.horse||x.name||'')});});});
      if(!today.length)return;
      const said=_mrClean(by[k][by[k].length-1][kind]),who=_mrSurname(said),n=today.length,at=_mrWhere(today.map(function(x){return x.r;}));
      const where=at.length===1?' at '+at[0]:' today',does=kind==='jockey'?' rides '+_mrN(n):' runs '+_mrN(n);
      add(kind,k,kind==='jockey'?1.25:1.15,by[k],today,function(r,good){
        const f=today[0],l=today[n-1];
        return{who:who,head:n>1?mwSay(kind,MW_STAT[kind+'N'],{who:who,n:_mrN(n),N:_mrCap(_mrN(n)),where:where}):who+does+where,
          money:good&&k===best?said+' is your best '+kind+', '+_mrMoney(r)+'.':'You’re '+_mrMoney(r)+' on '+said+(kind==='jockey'?'’s rides.':'’s runners.'),
          text:(n===1?f.horse+' goes at '+f.r.t+'.':(kind==='jockey'?'The rides':'The runners')+' go from '+f.horse+' at '+f.r.t+' to '+l.horse+' at '+l.r.t+'.'),
          link:n===1?'See the race':'See all '+_mrN(n)};
      });
    });
  });

  const byC=groups(function(b){return _rcValNormCourse(b.track);});
  Object.keys(byC).forEach(function(k){
    const today=races.filter(function(r){return _rcValNormCourse(r.raw)===k;});
    if(!today.length)return;
    const name=today[0].course;
    add('course',k,1.1,byC[k],today.map(function(r){return{r:r};}),function(r,good){return{who:name,head:mwSay('course',good?MW_STAT.courseGood:MW_STAT.courseBad,{who:name}),
      money:'You’re '+_mrMoney(r)+' there.',text:_mrCap(_mrPl(today.length,'race'))+' today, from '+today[0].t+'.',link:'See the races'};});
  });

  Object.keys(_MR_DISC).forEach(function(k){
    const w=_MR_DISC[k],today=races.filter(function(r){return r.d===k;}),n=today.length,at=_mrWhere(today);
    if(!n)return;
    const top=at.map(function(c){return{c:c,r:today.filter(function(r){return r.course===c;})};}).sort(function(a,b){return b.r.length-a.r.length;})[0];
    add('disc',k,1,bets.filter(function(b){return _stFact(b,'d')===k;}),today.map(function(r){return{r:r};}),function(r,good){return{who:w[3],
      money:'You’re '+_mrMoney(r)+' '+w[3]+'.',head:good?_mrCap(_mrPl(n,w[0]))+(w[1]?' '+w[1]:'')+(!w[1]?(at.length===1?' at '+at[0]:' today'):''):mwSay('bad',MW_STAT.bad,{who:w[3]}),
      text:good?(at.length>1&&top.r.length>1&&n>2?top.c+' has '+_mrN(top.r.length)+' of them, from '+top.r[0].t+'.':n===1?'It’s the '+today[0].t+' at '+today[0].course+'.':'The first is at '+today[0].t+(at.length>1?', '+today[0].course:'')+'.')
        :_mrCap(_mrN(n))+' of today’s '+races.length+' races '+(n===1?'is a '+w[0]:'are '+(k==='aw'?'on the all weather':k==='flat'?'on the Flat':k+'s'))+'.',
      link:n===1?'See the race':'See all '+_mrN(n)};});
  });

  ['1','2','3','4','5','6','7'].forEach(function(k){
    const today=races.filter(function(r){return r.c===k;}),n=today.length;
    add('class',k,.6,bets.filter(function(b){return _stFact(b,'c')===k;}),today.map(function(r){return{r:r};}),function(r,good){return{who:'in Class '+k,
      head:good?_mrCap(_mrN(n))+' Class '+k+' race'+(n===1?'':'s'):mwSay('bad',MW_STAT.bad,{who:'in Class '+k}),money:'You’re '+_mrMoney(r)+' at that level.',text:_mrCap(_mrN(n))+' of today’s '+races.length+' races '+(n===1?'is':'are')+' Class '+k+'.',link:n===1?'See the race':'See all '+_mrN(n)};});
  });
  _MR_TRIPS.forEach(function(t,i){
    const today=races.filter(function(r){return _mrTripOf(r.f)===i;}),n=today.length;
    add('trip',i,.5,bets.filter(function(b){return _mrTripOf(_stFact(b,'f'))===i;}),today.map(function(r){return{r:r};}),function(r,good){return{who:'at '+t[0],
      head:good?_mrCap(_mrPl(n,'race'))+' at a trip you like':mwSay('bad',MW_STAT.bad,{who:'at '+t[0]}),money:'You’re '+_mrMoney(r)+' at '+t[0]+'.',text:_mrCap(_mrN(n))+' of today’s '+races.length+' races '+(n===1?'is':'are')+' '+t[0]+'.',link:n===1?'See the race':'See all '+_mrN(n)};});
  });
  return out;
}
function _mrMoney(r){return(r.p>0?'up ':'down ')+_mrGbp(r.p);}

// ── The race of the day ──
// One race worth getting stuck into: a big one, one of your horses, or where
// the most of your own angles meet. Chosen once a day, with the two beside it:
// D.settings.morning.r holds each one's race, what it's good for and its headline.
function _mrPat(r){const m=r.name.match(/\b(Group|Grade)\s*([123])\b/i)||r.name.match(/\((G|Gr)\s?([123])\)/i);return m?{s:+m[2],w:(/^g(r|rade)?$/i.test(m[1])&&r.d!=='flat'&&r.d!=='aw'?'Grade ':'Group ')+m[2]}:/\blisted\b/i.test(r.name)?{s:4,w:'Listed'}:null;}
function _mrFix(races){return getFixtureForDate(td()).find(function(f){return races.some(function(r){return f.course.includes(r.course);});});}
function _mrAngles(r,bets){
  const out=[],seen=_mrSaved().seen;
  // key: the same as its story's, so an angle that's led lately gives way
  const look=function(key,mine,w,at,kind,f,before){
    const c=_mrRec(mine),good=_mrGood(c),d=seen[key],old=!!d&&d<td()&&Date.parse(td())-Date.parse(d)<=MR_REST*864e5;
    if(!good&&!_mrBad(c))return;
    out.push({good:good,n:c.n,rec:c,at:at,before:before||'',score:Math.min(3,Math.abs(c.z))*w*(good?1:.35)*(old?.5:1),hook:good&&!old?kind:'',f:f||{}});
  };
  const wl=new Map(getWL().filter(function(e){return e.horse&&e.betReadiness!=='cold'&&!_evNew(e);}).map(function(e){return[stripCountrySuffix(e.horse).toLowerCase(),e];}));
  r.run.forEach(function(x){
    const h=stripCountrySuffix(x.horse||x.name||''),e=wl.get(h.toLowerCase());
    if(!e)return;
    const mine=+orNumber(e.myRating),off=+orNumber(x.ofr||x['or']||x.official_rating);
    out.push({good:true,n:0,score:2.2,t:'You track '+h+'.'+(mine&&off&&mine>off?' You have it '+(mine-off)+' better than its official mark.':''),hook:'tracked',f:{horse:h}});
  });
  if(bets.length>=MR_MIN){
    ['jockey','trainer'].forEach(function(kind){
      const done=new Set();
      r.run.forEach(function(x){
        const k=personKey(x[kind]);
        if(!k||done.has(k))return;
        done.add(k);
        const mine=bets.filter(function(b){return personKey(b[kind])===k;});
        if(mine.length<MR_MIN)return;
        const who=_mrClean(x[kind]);
        look(kind+':'+k,mine,1.25,kind==='jockey'?'on those rides':'with that yard',kind,{who:_mrSurname(who)},who+(kind==='jockey'?' rides ':' runs ')+stripCountrySuffix(x.horse||x.name||'')+'. ');
      });
    });
    const D1=_MR_DISC[r.d],ti=_mrTripOf(r.f);
    if(D1)look('disc:'+r.d,bets.filter(function(b){return _stFact(b,'d')===r.d;}),.9,D1[3],'disc');
    look('course:'+_rcValNormCourse(r.raw),bets.filter(function(b){return _rcValNormCourse(b.track)===_rcValNormCourse(r.raw);}),.9,'at '+r.course,'course');
    if(ti>=0)look('trip:'+ti,bets.filter(function(b){return _mrTripOf(_stFact(b,'f'))===ti;}),.7,'at '+_MR_TRIPS[ti][0],'trip');
    if(r.c)look('class:'+r.c,bets.filter(function(b){return _stFact(b,'c')===r.c;}),.6,'in Class '+r.c,'cls');
  }
  // Clear of the rest on official ratings, where weight doesn't even it out
  if(!r.h){
    const by=r.run.map(function(x){return{h:stripCountrySuffix(x.horse||x.name||''),o:+orNumber(x.ofr||x['or']||x.official_rating)};}).filter(function(x){return x.o;}).sort(function(a,b){return b.o-a.o;});
    if(by.length>2&&by.length>=r.run.length*.6&&by[0].o-by[1].o>=3)out.push({good:true,n:0,score:.4,t:by[0].h+' is '+(by[0].o-by[1].o)+' clear of the rest on official ratings. Is that enough?',hook:'rated',f:{horse:by[0].h}});
  }
  out.sort(function(a,b){return b.score-a.score;});
  // Each in its own words: no two the same on the page
  let g=0,w=0;
  const spin=function(list,i){return list[(list.indexOf(mwPick('angle',list))+i)%list.length];};
  out.forEach(function(x){
    if(x.t)return;
    const f={won:x.rec.won,n:x.rec.n,said:_nuStSaid(x.rec.said),at:x.at};
    x.t=x.before+spin(x.good?MW_GOOD:MW_BAD,x.good?g++:w++).replace(/\{(\w+)\}/g,function(_,k){return f[k];}).replace(/^1 winners/,'1 winner').replace(/^0 winners/,'No winners');
  });
  return out;
}
// What a race is good for: your money, only where your record says so; a league
// pick, where it's wide open; or practice
function _mrMode(x){
  const good=x.a.filter(function(a){return a.good&&a.n>=MR_MIN;}),bad=x.a.some(function(a){return!a.good&&a.rec.z<=-1;});
  return good.length>=2&&good.some(function(a){return a.n>=MR_EARLY;})&&!bad?'real':x.r.run.length>=12?'league':'practice';
}
// 16.5 furlongs is 2m½f
function _mrTrip(f){
  const h=Math.round((+f||0)*2)/2,m=Math.floor(h/8),r=h-m*8,w=Math.floor(r);
  return h<=0?'':(m?m+'m':'')+(r?(w||'')+(r>w?'½':'')+'f':'');
}
function _mrRaceStory(x,taken,was){
  const r=x.r,n=r.run.length,N=_mrCap(_mrN(n)),trip=_mrTrip(r.f),pat=x.p&&x.p.s<4;
  const kind0=(x.p?x.p.w+' ':r.c?'Class '+r.c+' ':'')+(r.h?'handicap'+({hurdle:' hurdle',chase:' chase'}[r.d]||''):{hurdle:'hurdle',chase:'chase',bumper:'bumper'}[r.d]||'race');
  const top=x.a.find(function(a){return a.hook;}),mine=x.a.find(function(a){return a.hook==='tracked';});
  let hook=mine?mine:pat?{hook:'pattern'}:top&&top.score>=.8?top:x.fix?{hook:'fixture'}:n>=14?{hook:'big'}:top?top:n<=6?{hook:'small'}:{hook:'any'};
  const mode=was?was.m:_mrMode(x);
  // Practice isn't somewhere your record counts, so the headline doesn't say it does
  if(mode==='practice'&&!mine&&!pat)hook=n<=6?{hook:'small'}:{hook:'any'};
  // The same kind of headline all day, whatever comes out of the race
  if(was&&was.h!==hook.hook)hook=x.a.find(function(a){return a.hook===was.h;})||(['fixture','any','pattern'].includes(was.h)?{hook:was.h}:hook);
  const f=Object.assign({course:r.course,time:r.t,n:_mrN(n),N:N,n_cap:N,trip:trip||'a trip to be confirmed',what:x.p?x.p.w:'',kind:(/^[aeiou]/i.test(kind0)?'an ':'a ')+kind0},hook.f||{});
  const many=n>=12?'many':n<=7?'few':'some';
  // No two headlines the same on one page
  let head='';
  for(let i=0;i<9&&(!head||taken.includes(head));i++)head=mwSay('head'+hook.hook+(i?String.fromCharCode(96+i):''),MW_HEAD[hook.hook].filter(function(h){return!/\{trip\}/.test(h)||trip;}),f);
  return{key:'race:'+r.raw+r.t,race:r,mode:mode,hook:hook.hook,head:_mrCap(head),angles:x.a.slice(0,3),trip:trip,today:[{r:r}],
    text:mwSay('open',MW_OPEN,f)+(x.fix?' It’s part of the '+x.fix.name+'.':''),
    colour:[mwTrack(r.raw,r.d,r.f),mwGround(r.going,r.d==='aw')].filter(Boolean).join(' '),
    brief:r.t+(trip?' over '+trip:'')+', '+_mrN(n)+' runners.',
    short:r.t+(trip?' over '+trip:'')+', '+_mrN(n)+' runners. '+mwPick('mode'+mode,MW_MODE[mode].s),
    ask:mwSay('ask',MW_ASK[many],f)};
}
// The lead, then up to two more that are good for something else. kept: today's,
// if they've been chosen. They stay all day, run or not.
function _mrLead(races,bets,kept){
  const can=races.filter(function(r){return r.run.length>1;}),fix=_mrFix(races);
  const look=function(r){
    const p=_mrPat(r),a=_mrAngles(r,bets),n=r.run.length,here=!!fix&&fix.course.includes(r.course);
    return{r:r,p:p,a:a,fix:here?fix:null,score:(p?[0,4,3.2,2.6,2][p.s]:{1:1.6,2:1.2,3:.7,4:.3}[r.c]||0)+(here?1.2:0)+Math.min(5,a.slice(0,4).reduce(function(s,x){return s+x.score;},0))+(n<5?-1.5:n<=14?.5:0)};
  };
  const same=(kept||[]).map(function(k){return{k:k,r:can.find(function(r){return'race:'+r.raw+r.t===k.k;})};}).filter(function(x){return x.r;}); // one called off drops out
  if(same.length){
    const heads=[];
    return same.map(function(x){const s=_mrRaceStory(look(x.r),heads,x.k);heads.push(s.head);return s;});
  }
  const left0=can.filter(function(r){return!_lgIsOff(r.t,r.raw);}),open=left0.length?left0:can;
  if(!open.length)return[];
  const all=open.map(look);
  all.forEach(function(x){if(_mrMode(x)==='real')x.score+=1;});
  all.sort(function(a,b){return b.score-a.score||a.r.m-b.r.m;});
  const x=all[0];
  const out=[_mrRaceStory(x,[])],used=new Set([out[0].mode]),left=all.filter(function(y){return y!==x&&y.r.run.length>=5;});
  ['real','league','practice'].forEach(function(m){
    if(used.has(m)||out.length>2)return;
    const y=left.filter(function(z){return _mrMode(z)===m;}).sort(function(a,b){return m==='league'?b.r.run.length-a.r.run.length||b.score-a.score:b.score-a.score;})[0];
    if(y)out.push(_mrRaceStory(y,out.map(function(s){return s.head;})));
  });
  return out;
}

// ── The racing itself, for everyone ──
function _mrNews(races){
  const out=[],pat=_mrPat,fix=_mrFix(races);
  if(fix){
    const at=races.filter(function(r){return fix.course.includes(r.course);});
    out.push({key:'news:fixture',head:fix.name,text:_mrCap(_mrPl(at.length,'race'))+' at '+_mrJoin(_mrWhere(at))+', from '+at[0].t+'.',today:at.map(function(r){return{r:r};}),link:'See the races'});
  }
  const big=races.map(function(r){return{r:r,p:pat(r)};}).filter(function(x){return x.p;}).sort(function(a,b){return a.p.s-b.p.s||b.r.run.length-a.r.run.length;})[0];
  const best=big?big.r:races.filter(function(r){return/^[2-4]$/.test(r.c||'');}).sort(function(a,b){return a.c-b.c||b.run.length-a.run.length;})[0];
  if(best)out.push({key:'news:big',head:(big?big.p.w+' race':'The best race today is')+' at '+best.course,text:best.t+', '+best.name.replace(/[.\s]+$/,'')+'. '+(best.run.length?_mrCap(_mrPl(best.run.length,'runner'))+'.':''),today:[{r:best}],link:'See the race',big:!!big});
  const by={};
  races.forEach(function(r){r.run.forEach(function(x){const k=personKey(x.jockey);if(k&&!/non.?runner/.test(k))(by[k]=by[k]||[]).push({r:r,horse:stripCountrySuffix(x.horse||''),name:_mrClean(x.jockey)});});});
  const busy=Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return b.length-a.length;})[0];
  if(busy&&busy.length>=4){const at=_mrWhere(busy.map(function(x){return x.r;}));out.push({key:'news:busy',head:_mrSurname(busy[0].name)+' has '+_mrN(busy.length)+' rides',text:busy[0].name+' is the busiest jockey today, from '+busy[0].horse+' at '+busy[0].r.t+' to '+busy[busy.length-1].horse+' at '+busy[busy.length-1].r.t+(at.length===1?', all at '+at[0]:'')+'.',today:busy,link:'See all '+_mrN(busy.length)});}
  const field=races.slice().sort(function(a,b){return b.run.length-a.run.length;})[0];
  if(field&&field.run.length>=12)out.push({key:'news:field',head:_mrCap(_mrN(field.run.length))+' run in the '+field.t,text:'The biggest field of the day is at '+field.course+'.',today:[{r:field}],link:'See the race'});
  return out;
}
function _mrTracker(races){
  // One added today is a new addition, not a horse you were waiting for
  const on=getWL().filter(function(e){return e.horse&&e.betReadiness!=='cold';}),wl=on.filter(function(e){return!_evNew(e);});
  if(!wl.length)return null;
  const names=new Map(wl.map(function(e){return[stripCountrySuffix(e.horse).toLowerCase(),e];})),today=[];
  races.forEach(function(r){r.run.forEach(function(x){const h=stripCountrySuffix(x.horse||x.name||'');if(names.has(h.toLowerCase()))today.push({r:r,horse:h});});});
  if(!today.length){
    const left=wl.length>=5?_frLeft(_frFive()).length:0;
    return{key:'tracker',quiet:true,head:mwPick('quiet',MW_STAT.quiet),text:(on.length>wl.length?'None of the horses you were already tracking run today.':'None of your tracked horses run today.')+(left?' A good morning to look at this week’s '+(left===1?'last one':_mrN(left))+'.':''),go:left?'frOpen()':'navTo(\'tracker\')',link:left?'Open this week’s five':'Open your tracker'};
  }
  const say=today.slice(0,3).map(function(x){return x.horse+' ('+x.r.t+' '+x.r.course+')';});
  if(today.length>3)say.push(_mrN(today.length-3)+' more');
  return{key:'tracker',head:today.length===1?today[0].horse+' runs today':_mrCap(_mrN(today.length))+' of your horses run',text:_mrJoin(say)+'.',today:today,link:today.length===1?'See the race':'See all '+_mrN(today.length)};
}

// ── Picking the page ──
// The day's choice is kept, so it doesn't change each time you look. A story
// in the last few days gives way to a fresh one.
function _mrSaved(){const m=D.settings&&D.settings.morning;return m&&typeof m==='object'&&m.seen?m:{d:'',k:[],seen:{}};}
function _mrBuild(){
  if(!window._todayMeetingsCache||window._todayMeetingsCacheDate!==td())return null;
  const races=_mrRaces();
  if(!races.length)return null;
  const mine=_mrBets(),all=mine.bets.length>=MR_MIN?_mrStatStories(races,mine.bets):[],saved=_mrSaved(),today=td();
  const age=function(k){const d=saved.seen[k];return d&&d<today?Math.round((Date.parse(today)-Date.parse(d))/864e5):99;};
  all.forEach(function(s){if(age(s.key)<=MR_REST)s.score*=.35;});
  all.sort(function(a,b){return b.score-a.score||a.key.localeCompare(b.key);});
  const kept=saved.d===today?saved.k:[],pick=[],n={},led=_mrLead(races,mine.bets,saved.d===today?saved.r:null),race=led[0],most=5-led.length;
  const take=function(s){if(!s||pick.length>=most||pick.includes(s)||(n[s.kind]||0)>=({jockey:2,disc:3}[s.kind]||1))return;n[s.kind]=(n[s.kind]||0)+1;pick.push(s);};
  kept.forEach(function(k){take(all.find(function(s){return s.key===k;}));});
  all.forEach(take);
  // A group that's only good because of the lead's jockey or trainer: say so
  const lead=pick[0];
  if(lead&&lead.good&&(lead.kind==='jockey'||lead.kind==='trainer'))pick.slice(1).forEach(function(s){
    if(!s.good||s.kind==='jockey'||s.kind==='trainer')return;
    const rest=_mrRec(s.bets.filter(function(b){return!lead.bets.includes(b);}));
    if(rest.n>=MR_MIN&&rest.n<s.rec.n&&rest.z<.5)s.text+=' But without '+lead.who+' you’re '+rest.won+' from '+rest.n+', '+(rest.z>-.5?'about what the prices said.':'fewer than the prices said.');
  });
  const track=_mrTracker(races),news=_mrNews(races).filter(function(s){return!(s.today.length===1&&led.some(function(x){return x.race===s.today[0].r;}));});
  const stories=pick.slice();
  // Horses of yours come high up; the news fills any gaps
  if(track&&!track.quiet)stories.splice(Math.min(1,stories.length),0,track);
  news.filter(function(s){return s.big||s.key==='news:fixture';}).slice(0,1).forEach(function(s){if(stories.length<6-led.length)stories.push(s);});
  news.forEach(function(s){if(stories.length<(track&&track.quiet?5:6)-led.length&&!stories.includes(s)&&!(s.key==='news:busy'&&pick.some(function(p){return p.key==='jockey:'+personKey(s.today[0].name);})))stories.push(s);});
  if(track&&track.quiet&&stories.length<6-led.length)stories.push(track);
  if(!stories.length&&!race)return null;
  if(saved.d!==today||led.length&&!(saved.r||[]).length){
    const seen={};
    Object.keys(saved.seen).forEach(function(k){if(Date.parse(today)-Date.parse(saved.seen[k])<8*864e5)seen[k]=saved.seen[k];});
    pick.forEach(function(s){seen[s.key]=today;});
    D.settings.morning={d:today,k:pick.map(function(s){return s.key;}),r:led.map(function(s){return{k:s.key,m:s.mode,h:s.hook};}),seen:seen};
    save();
  }
  stories.unshift.apply(stories,led);
  return{day:today,races:races,stories:stories.slice(0,6),bets:mine.bets.length,virt:mine.virt,stats:pick.length};
}
// Racing's done: until midnight it's the Evening Read (evening-nu.js)
function _mrOver(r){return r.races.every(function(x){return _lgIsOff(x.t,x.raw);});}
function _mrTitle(){return _mr&&_mrOver(_mr)?'The Evening Read':'The Morning Read';}

// ── On Today ──
function mrRender(){
  const el=document.getElementById('t-nu-morning');
  if(!el||_mrPage)return; // the page is open: leave what it's showing alone
  _mr=document.body.classList.contains('ui-new')&&!_todaySelectMode?_mrBuild():null;
  if(!_mr){el.style.display='none';el.innerHTML='';return;}
  if(_mrOver(_mr)){el.style.display='';el.innerHTML=_evCardHTML();_evFetch();return;}
  const s=_mr.stories,a=s[0],more=s.slice(1).map(function(x){return x.head;});
  el.style.display='';
  el.innerHTML='<button type="button" class="nu-mr-in" onclick="mrOpen()"><span class="k"><span>The Morning Read</span><span>'+(s.length===1?'1 story':s.length+' stories')+'</span></span>'
    +'<strong>'+_rcEsc(a.head)+'</strong><span class="s">'+(a.race?a.race.t+' '+_rcEsc(a.race.course)+', '+(a.trip?_rcEsc(a.trip)+', ':'')+a.race.run.length+' run. ':a.rec?a.rec.won+' from '+a.rec.n+' for you. ':'')+(more.length?'Also today: '+_rcEsc(more.slice(0,2).map(function(h){return/[?.]$/.test(h)?h:h+'.';}).join(' ')):'')+'</span></button>';
}

// ── The page ──
function mrOpen(){
  if(!_mr)return;
  mrShut();
  const el=document.createElement('div');
  el.id='nu-mr';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',_mrTitle());
  el.addEventListener('keydown',function(e){if(e.key==='Escape')_mrPage&&_mrPage.list!=null?mrBack():mrClose();});
  document.body.appendChild(el);
  _mrAllRun=false;_mrPage={from:document.activeElement,y:0,list:null};
  _mrDraw();
}
function mrShut(){const el=document.getElementById('nu-mr');if(el)el.remove();}
function mrClose(){const p=_mrPage;mrShut();_mrPage=null;const b=p&&p.from&&p.from.isConnected?p.from:document.querySelector('.nu-mr-in');if(b)b.focus({preventScroll:true});}
function mrBack(){const y=_mrPage.y;_mrPage.list=null;_mrDraw();document.getElementById('nu-mr').scrollTop=y;}
function mrGo(i){
  const s=_mr&&_mr.stories[i];
  if(!s)return;
  if(s.go){const go=s.go;mrClose();if(go==='frOpen()'){navTo('tracker');frOpen();}else navTo('tracker');return;}
  if(s.today.length===1)return mrRace(i,0);
  _mrPage.y=document.getElementById('nu-mr').scrollTop;_mrPage.list=i;_mrDraw();
  document.getElementById('nu-mr').scrollTop=0;
}
// What the Races page needs to show only this story's races, and find its way back
function _mrReadOf(i){
  const s=_mr.stories[i];
  return{title:s.head,key:s.key,list:s.today.map(function(x){return{course:x.r.raw,t:x.r.t,horse:x.horse||''};})};
}
function mrReturn(){
  const key=_rcRead&&_rcRead.key;
  navTo('today');mrRender();
  if(!_mr)return;
  mrOpen();
  const i=_mr.stories.findIndex(function(s){return s.key===key;});
  if(i>-1&&_mr.stories[i].today.length>1){_mrPage.list=i;_mrPage.y=_evY;_mrDraw();}
  else document.getElementById('nu-mr').scrollTop=_evY;
}
function mrRace(i,j){
  const x=_mr.stories[i].today[j],read=_mrReadOf(i);
  _evLeave();mrShut();_mrPage=null;
  _rcSeeRace(x.r.raw,x.r.t,x.horse||'',read);
}
function _mrFig(s,big){
  const r=s.rec;
  if(!r)return'';
  const said='Prices said '+_nuStSaid(r.said);
  if(!big)return'<div class="n">'+r.won+' from '+r.n+'<small>'+said+'. '+_mrCap(_mrMoney(r))+'</small></div>';
  // A box a bet while they fit, then a bar
  const pic=r.n<=16?'<div class="d">'+Array.from({length:r.n},function(_,i){return'<i'+(i<r.won?' class="w"':'')+'></i>';}).join('')+'</div>'
    :'<div class="b"><i style="width:'+(r.won/r.n*100).toFixed(1)+'%"></i><u style="left:'+(r.said/r.n*100).toFixed(1)+'%"></u></div>';
  return'<div class="fig" aria-hidden="true">'+pic+'</div><div class="l"><span><b>'+_nuStWinners(r.won)+' from '+r.n+'</b></span><span>'+said+'</span></div>';
}
// The race of the day: when and where, your angles, who runs, and what to do with it
let _mrAllRun=false;
function _mrKick(s){return s.mode?'<div class="kick '+s.mode+'">'+MW_MODE[s.mode].t+'</div>':'';}
function _mrRaceHTML(s){
  const r=s.race,run=r.run.map(function(x){return{h:stripCountrySuffix(x.horse||x.name||''),j:_mrClean(x.jockey)};}),show=_mrAllRun||run.length<=9?run:run.slice(0,8);
  return _mrKick(s)+'<h2>'+_rcEsc(s.head)+'</h2><div class="at">'+[[r.t,r.course],[s.trip||'\u2013','Trip'],[r.run.length,'Runners']].map(function(x){return'<div><b>'+_rcEsc(String(x[0]))+'</b><span>'+_rcEsc(x[1])+'</span></div>';}).join('')+'</div>'
    +'<p>'+_rcEsc(s.text)+'</p>'+(s.colour?'<p>'+_rcEsc(s.colour)+'</p>':'')
    +(s.angles.length?'<h4>Where to start</h4><ul>'+s.angles.map(function(a){return'<li>'+_rcEsc(a.t)+'</li>';}).join('')+'</ul>':'')
    +'<h4>The runners</h4><div class="who">'+show.map(function(x){return'<div><b>'+_rcEsc(x.h)+'</b>'+(x.j?'<span>'+_rcEsc(x.j)+'</span>':'')+'</div>';}).join('')+'</div>'
    +(show.length<run.length?'<button type="button" class="go" onclick="_mrAllRun=true;_mrRedraw()">And '+_mrN(run.length-show.length)+' more</button>':'')
    +(_lgIsOff(r.t,r.raw)?'<div class="do one"><button type="button" class="nu-btn nu-btn-dark" onclick="mrRace(0,0)">See the result</button></div>':'<p>'+_rcEsc(mwPick('mode'+s.mode,MW_MODE[s.mode].s))+'</p><p class="ask">'+_rcEsc(s.ask)+'</p><div class="do"><button type="button" class="nu-btn nu-btn-dark" onclick="mrDo(\'ko\',0)">Start a Knockout</button><button type="button" class="nu-btn nu-mr-alt" onclick="mrDo(\'value\',0)">'+(canSeeModel()?'See the value':'See the race card')+'</button></div>');
}
function _mrRedraw(){const el=document.getElementById('nu-mr'),y=el.scrollTop;_mrDraw();el.scrollTop=y;}
// Opens the race, then the Knockout or the Puzzler's chart once the page has it
function mrDo(what,i){
  const s=_mr.stories[i],r=s.race,read=_mrReadOf(i);
  _evLeave();mrShut();_mrPage=null;
  _rcSeeRace(r.raw,r.t,'',read);
  if(what==='value'&&!canSeeModel())return;
  const until=Date.now()+8000;
  (function go(){
    const b=document.querySelector(what==='ko'?'#sw-rc-ui .nu-race-head-btn[onclick*="rcKoOpen"]':'#sw-rc-ui .nu-pz-btn');
    if(b&&_rcMeet){if(what==='ko')b.click();else{if(b.getAttribute('aria-expanded')!=='true')b.click();b.scrollIntoView({block:'start'});}return;}
    if(Date.now()<until&&CARDS[cur].id==='cards')setTimeout(go,100);
  })();
}
// A line about how it's going lately. Under MR_EARLY bets only: with more, the
// record speaks for itself. A streak is only called one when the last few say so.
function _mrForm(s){
  if(!s.rec||s.rec.n>=MR_EARLY)return'';
  const last=s.bets.slice().sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:timeToMins(a.time,a.track)-timeToMins(b.time,b.track);}).slice(-5);
  const won=last.filter(function(b){return _statWon(b);}).length,recent=Date.parse(td())-Date.parse(last[last.length-1].date)<=14*864e5;
  const k=s.good?(won>=3&&recent?'hot':won===2&&recent?'going':'early'):won===0&&recent?'cold':'early';
  return' '+mwSay('form'+k,MW_FORM[k],{won:_mrN(won),W:_mrCap(_mrN(won)),n:s.rec.n});
}
function _mrStory(i,tag){
  const s=_mr.stories[i];
  if(s.race){
    const off=_lgIsOff(s.race.t,s.race.raw),ko=s.mode==='practice'&&!off,link=off?'See the result':ko?'Start a Knockout':'See the race';
    return _mrKick(s)+'<h3>'+_rcEsc(s.head)+'</h3><div class="n">'+_rcEsc(s.race.course)+'</div><p>'+_rcEsc(off?s.brief:s.short)+'</p><button type="button" class="go" onclick="'+(ko?'mrDo(\'ko\','+i+')':'mrGo('+i+')')+'" aria-label="'+link+', '+_rcEsc(s.race.t+' '+s.race.course)+'">'+link+'</button>';
  }
  const early=_mrForm(s);
  return'<'+tag+'>'+_rcEsc(s.head)+'</'+tag+'>'+_mrFig(s,i===0)+'<p>'+_rcEsc((i===0&&s.money?s.money+' ':'')+s.text+early)+'</p><button type="button" class="go" onclick="mrGo('+i+')" aria-label="'+_rcEsc(s.link+'. '+s.head)+'">'+_rcEsc(s.link)+'</button>';
}
function _mrDraw(){
  const el=document.getElementById('nu-mr');
  if(!el||!_mr)return;
  const back=function(f,t){return'<button type="button" class="nu-prc-link" onclick="'+f+'()">‹ '+t+'</button>';},n=_mr.stories.length;
  if(_mrPage.list!=null){
    const s=_mr.stories[_mrPage.list],one=_mrWhere(s.today.map(function(x){return x.r;})).length===1;
    const over=_mrOver(_mr),rec=s.rec?_nuStWinners(s.rec.won)+' from '+s.rec.n+', prices said '+_nuStSaid(s.rec.said)+'. '+_mrCap(_mrMoney(s.rec))+'.':'',sub=over?_evListSub(s):rec;
    el.innerHTML=back('mrBack',_mrTitle())+'<h1 class="nu-mr-h">'+_rcEsc(s.head)+'</h1>'+(sub?'<div class="nu-mr-sub">'+_rcEsc(sub)+'</div>':'')+(over&&rec?'<div class="nu-mr-sub">Before today: '+_rcEsc(rec.charAt(0).toLowerCase()+rec.slice(1))+'</div>':'')
      +'<div class="nu-mr-l">'+s.today.map(function(x,j){
        const off=_lgIsOff(x.r.t,x.r.raw),n=x.r.run.length,facts=[_mrTrip(x.r.f),x.r.c?'Class '+x.r.c:'',n?n+(off?' ran':' runners'):''].filter(Boolean).join(', ');
        return'<button type="button" onclick="mrRace('+_mrPage.list+','+j+')">'+(off&&_evRowHTML(x,one&&!x.horse)||'<b>'+_rcEsc(x.r.t)+'</b><span><strong>'+_rcEsc(x.horse||(one?x.r.name:x.r.course)||x.r.course)+'</strong><small>'+_rcEsc(x.horse?x.r.course:facts)+(off?'. Result to come':'')+'</small></span>')+_RC_CHEV+'</button>';
      }).join('')+'</div>';
    el.querySelector('button').focus({preventScroll:true});
    return;
  }
  if(_mrOver(_mr)){el.innerHTML=back('mrClose','Today')+_evPageHTML();el.querySelector('button').focus({preventScroll:true});return;}
  const where=_mrWhere(_mr.races),day=new Date(_mr.day+'T12:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
  const half=function(s){return s.rec||s.race;},pair=n>=3&&half(_mr.stories[1])&&half(_mr.stories[2]);
  let h=back('mrClose','Today')+'<article class="nu-mr-p"><div class="mast"><h1>The Morning Read</h1><div><span>'+day+'</span><span>'+_mr.races.length+' races, '+where.length+' meeting'+(where.length===1?'':'s')+'</span></div></div>'
    +'<section class="lead">'+(_mr.stories[0].race?_mrRaceHTML(_mr.stories[0]):_mrStory(0,'h2'))+'</section>';
  if(pair)h+='<div class="two"><section>'+_mrStory(1,'h3')+'</section><section>'+_mrStory(2,'h3')+'</section></div>';
  for(let i=pair?3:1;i<n;i++)h+='<section class="wide">'+_mrStory(i,'h3')+'</section>';
  h+='<section class="ground"><h3>Today’s ground</h3><dl>'+where.map(function(c){
      const r=_mr.races.find(function(x){return x.course===c;});
      return'<div><dt>'+_rcEsc(c)+'</dt><dd>'+_rcEsc(r.going||'Not given yet')+'</dd><dd>'+_rcEsc(r.t)+'</dd></div>';
    }).join('')+'</dl></section>'
    +'<p class="end">'+(_mr.stats?'From your '+_mr.bets+' settled '+(_mr.virt?'virtual ':'')+'bets up to yesterday. These are things to look at, not tips.'
      :'Once you’ve settled '+MR_MIN+' bets, this page starts to match the day’s racing to what you do well at.')+'</p></article>';
  el.innerHTML=h;
  el.querySelector('button').focus({preventScroll:true});
}
