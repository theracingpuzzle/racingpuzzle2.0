// ─── WHY YOU'RE TRACKING A HORSE (new design) ──────────────────────────────
// One question with set answers, as tiles: adding, keeping and editing a horse
// all use them. They're saved as the words e.reasonNote starts with (rvSplit in
// review-nu.js), with anything you typed after them.
const WHY=[
  ['How it ran',['Finished strongly','No clear run','Won easily','Turn of foot','Not knocked about','Slow start or bad draw']],
  ['What’s to come',['Will improve','Well handicapped','Big race type']],
  ['What you’ve heard',['Tipped up','Stable likes it']],
];
const WHY_ALL=WHY.reduce(function(a,g){return a.concat(g[1]);},[]);
WHY_ALL.forEach(function(w){_RV_WORDS[w.toLowerCase()]=w;});
// Words from before 2 January 2027 that say the same as one of these
const _WHY_WAS={Hampered:'No clear run',Unlucky:'No clear run','Slowly away':'Slow start or bad draw','Easy race':'Not knocked about','Stable confident':'Stable likes it'};
// What it wants is asked on its own, under the reasons
const WHY_TRIP=[['Needs further','Further'],['Needs shorter','Shorter']];
const _WHY_WANTS=['Needs further','Needs shorter','Better ground','Softer ground'];

// Reading the reasons out of what you've written. First match in this order wins
// a place, four at most. Only ever a suggestion, until you've said it's right.
const _WHY_READ=[
  ['Well handicapped',/off (this|any) mark|handicap(per)? (blot|winner|plan|mark of)|well handicapped|handicapped to win|workable mark|well in under|lenient|another handicap|future in handicaps/],
  ['No clear run',/squeez|boxed in|no room|a gap|for room|find room|never (really )?got a run|hampered|in the clear|trouble in running|unlucky|shuffled back/],
  ['Finished strongly',/finish(ed|ing)? (off )?(the race )?(really |very |so |quite )*(strong|best|well|quick|fast)|flew home|rattled home|stay(ed|ing|s) on|ran on|kept coming|coming home|strong late run|hit the line|closing/],
  ['Won easily',/hands and heels|dotted up|hacked up|dominated|cruised|won easily|comfortabl|snug|stretched? (away|clear)|stormed clear|handsomely|went away/],
  ['Turn of foot',/turn of (foot|pace)|quicken|sectional|40mph|burst of speed|electric/],
  ['Will improve',/\bgreen|learn|inexperience|will improve|improve (further|plenty|tons|from)|improving|come on (plenty )?(for|from)|come forward|(shaped with|showed|plenty of) promise|promising/],
  ['Not knocked about',/not (really )?knocked|not asked?|easy race|eased (slightly|down)|without being push/],
  ['Slow start or bad draw',/slow(ly)? (start|away|into)|slower start|tardy|dwelt|bad draw|draw wasn/],
  ['Big race type',/group (1|2|3|one|two|three)|listed|royal (ascot|meeting)|guineas|\bderby|\bebor|coventry|serious performer|pretty smart|could be smart/],
  ['Tipped up',/verdict|weekly column|tipped|winning post|gallop gossip|newmarket gallop|highlighted/],
  ['Stable likes it',/trainer (thinks|suggest|has|said)|jockey think|highly regarded|high regard|love this filly|always liked|thrived/],
];
// The five old groups, where one says something a tile does
const _WHY_GROUP={'future-target':'Big race type','tip-source':'Tipped up','trainer-intel':'Stable likes it'};

const _WHY_ASKED=Date.UTC(2027,0,1,22,24); // when the tiles came in
function _whyMap(tags){return[...new Set(tags.map(function(t){return _WHY_WAS[t]||t;}))];}
// {tags, words, guess}: what you chose, or what your notes suggest
function whyOf(e){
  const n=rvSplit(e.reasonNote),tags=_whyMap(n.tags);
  n.words=n.words.replace(/^Added from shortlist\.?$/,''); // the app's, from before 2 January 2027
  if(tags.some(function(t){return!_WHY_WANTS.includes(t);}))return{tags:tags,words:n.words,guess:false};
  if((e.createdAt||0)>_WHY_ASKED)return{tags:tags,words:n.words,guess:false}; // asked when it was added: nothing's put in for you
  const runs=(D.reviews||[]).filter(function(r){return r.profileId===e.id&&String(r.notes||'').trim();}).sort(function(a,b){return(a.date||'').localeCompare(b.date||'');});
  const intel=(e.intelEntries||[]).map(function(x){return x&&(x.text||x.note)||'';}).join(' ')||e.trainerIntel||'';
  // Why you first noticed it: your reason, what you'd heard and the first run you wrote up
  const said=[e.reasonNote,intel,runs[0]&&runs[0].notes].join(' ').toLowerCase().replace(/’/g,"'")
    .replace(/\b(didn't|did not|wasn't|not|never|without) (really |that |ever )?(build on|stay on|quicken|improve|finish strong|impress)[^.,\n]*/g,' ');
  const got=_WHY_READ.filter(function(x){return x[1].test(said);}).map(function(x){return x[0];}),g=_WHY_GROUP[e.reason];
  if(g&&!got.includes(g))got.unshift(g);
  return{tags:tags.concat(WHY_ALL.filter(function(w){return got.slice(0,4).includes(w);})),words:n.words,guess:got.length>0};
}
// "Finished strongly, no clear run, well handicapped"
function whySay(tags){return rvJoin(tags.filter(function(t){return!_WHY_WANTS.includes(t);}),'');}
// The classic design still sorts by its five groups
function whyGroup(tags,was){
  return tags.includes('Tipped up')?'tip-source':tags.includes('Stable likes it')?'trainer-intel':tags.includes('Big race type')?'future-target':was||'eye-catcher';
}

// The tiles. fn is called with the word tapped. ran: false leaves out how it ran
function whyTilesHTML(on,fn,ran){
  const mine=_whyMap(on),extra=mine.filter(function(t){return!WHY_ALL.includes(t)&&!_WHY_WANTS.includes(t);});
  return'<div class="nu-why">'+WHY.filter(function(g,i){return i||ran!==false||g[1].some(function(w){return mine.includes(w);});}).concat(extra.length?[['You also said',extra]]:[]).map(function(g){
    return'<div role="group" aria-label="'+g[0]+'"><h3>'+g[0]+'</h3><div class="nu-tiles">'+g[1].map(function(w){return whyTile(w,w,mine.includes(w),fn);}).join('')+'</div></div>';
  }).join('')+'</div>';
}
function whyTile(v,label,on,fn){return'<button type="button" aria-pressed="'+!!on+'" data-f="t'+esc(v)+'" data-v="'+esc(v)+'" onclick="'+fn+'(this.dataset.v,this)">'+esc(label)+'</button>';}
function whyFlip(tags,w){const t=_whyMap(tags),i=t.indexOf(w);if(i>-1)t.splice(i,1);else t.push(w);return t;}
// "My own words" stays out of the way until it's asked for
function whyWordsHTML(words,oninput){
  return words?'<textarea class="nu-rv-words" rows="2" maxlength="300" aria-label="Your own words" oninput="'+oninput+'">'+esc(words)+'</textarea>'
    :'<button type="button" class="nu-rv-link nu-why-own" onclick="_whyOwn(this)">Add my own words</button><textarea class="nu-rv-words" rows="2" maxlength="300" aria-label="Your own words" hidden oninput="'+oninput+'"></textarea>';
}
function _whyOwn(b){const t=b.nextElementSibling;t.hidden=false;b.remove();t.focus();}

// On the horse's page, where the reasons came from your notes
function whyCheckHTML(e){
  if(e.betReadiness==='cold'||!whyOf(e).guess)return'';
  return'<div class="nu-why-chk"><span>Those reasons came from your notes. Are they right?</span><div><button type="button" onclick="whyAgree(\''+e.id+'\')">Yes</button><button type="button" onclick="openWLForm(\''+e.id+'\')">Change them</button></div></div>';
}
function whyAgree(id){
  const e=_rvEntry(id);if(!e)return;
  const w=whyOf(e);
  e.reasonNote=rvJoin(w.tags,w.words);e.updatedAt=Date.now();
  save();_nuRenderWatchlist();_lgToast('Saved');
}

// ── Following, Ready to back or Let go ──────────────────────────────────────
// One choice in place of the five stages and "do you still believe in it?".
// Interesting and On Radar count as following, and are kept as they were.
const TK_STATUS=[['follow','Following'],['ready','Ready to back'],['gone','Let go']];
function tkStatus(e){return e.betReadiness==='cold'?'gone':e.betReadiness==='ready'?'ready':'follow';}
function tkStatusLabel(e){return TK_STATUS.find(function(s){return s[0]===tkStatus(e);})[1];}
function tkSetStatus(e,k){
  const was=tkStatus(e);
  if(k==='gone')e.betReadiness='cold';
  else if(k==='ready')e.betReadiness='ready';
  else if(was!=='follow')e.betReadiness='watching';
  e.trackStatus=k==='gone'?'':'keep';e.checkedAt=td();e.updatedAt=Date.now();
}
function tkStatusHTML(e){
  const on=tkStatus(e),say={follow:'You’ll hear when it runs. It rests by itself once it’s been off for two months.',ready:'You’ll hear when it runs, and Today says you’re ready to back it.',gone:'No alerts and nothing to review. Its history is kept.'}[on];
  return'<div class="nu-tks"><div role="group" aria-label="Are you still tracking it?">'+TK_STATUS.map(function(s){
    return'<button type="button" aria-pressed="'+(s[0]===on)+'" onclick="tkPick(\''+e.id+'\',\''+s[0]+'\')">'+s[1]+'</button>';
  }).join('')+'</div><p>'+say+'</p></div>';
}
function tkPick(id,k){
  const e=_rvEntry(id);if(!e)return;
  tkSetStatus(e,k);save();_nuRenderWatchlist();
}

// ── Edit: ratings, why, what it wants, its race. The rest is under More ─────
let _wle=null; // {tags, words, guess, trips}
const _WLE_GROUND=[['Quick',['Good to Firm','Firm']],['Good',['Good']],['Soft',['Soft','Good to Soft','Heavy']],['All weather',['Standard','Standard to Slow']]];
function _wleGroundHas(l){return _wlDossier.goingPrefs.filter(function(g){const n=_frGoing(g);return n&&l.includes(n);});}
function _wleWantsHTML(){
  const w=_wle,dists=_wlDossier.distPrefs,all=_WLC_DIST_GROUPS.reduce(function(a,g){return a.concat(g.opts);},[]).filter(function(d){return!/-/.test(d);});
  const open=w.trips||!dists.length,jumps=(document.getElementById('wlf-surface')||{}).value==='jumps';
  const trips=open?all.filter(function(d){return _wleHas(dists,d)||(jumps?_WLC_JUMP_TRIPS.includes(d):!['2m4f','2m6f','3m+'].includes(d));}).concat(dists.filter(function(d){return!_wleHas(all,d);})):dists;
  return'<div role="group" aria-label="Trip"><h3>Trip</h3><div class="nu-tiles'+(open?' four':'')+'">'+trips.map(function(d){return whyTile(d,formatDist(d)||d,_wleHas(dists,d),'_wleTrip');}).join('')
      +(open?'':'<button type="button" class="else" onclick="_wle.trips=true;_wleWants()">Another trip</button>')+'</div>'
    +'<div class="nu-tiles" style="margin-top:8px;">'+WHY_TRIP.map(function(x){return whyTile(x[0],x[1]+' than it’s run',w.tags.includes(x[0]),'_wleTag');}).join('')+'</div></div>'
    +'<div role="group" aria-label="Ground"><h3>Ground</h3><div class="nu-tiles">'+_WLE_GROUND.filter(function(g){return!jumps||g[0]!=='All weather'||_wleGroundHas(g[1]).length;}).map(function(g){return whyTile(g[0],g[0],_wleGroundHas(g[1]).length,'_wleGround');}).join('')+'</div></div>';
}
function _wleWants(){const b=document.getElementById('wle-wants');if(b)b.innerHTML=_wleWantsHTML();}
function _wleTrip(d){
  const on=_wleHas(_wlDossier.distPrefs,d);
  _wlDossier.distPrefs=_wlDossier.distPrefs.filter(function(x){return _wleNorm(x)!==_wleNorm(d);});
  if(!on)_wlDossier.distPrefs.push(d);
  _wle.trips=true;_wleWants();_wleFocus('#wle-wants',d);
}
// A tile off takes every kind of that ground off; on adds the usual one
function _wleGround(k){
  const g=_WLE_GROUND.find(function(x){return x[0]===k;}),had=_wleGroundHas(g[1]);
  _wlDossier.goingPrefs=had.length?_wlDossier.goingPrefs.filter(function(x){return!had.includes(x);}):_wlDossier.goingPrefs.concat(g[1][0]);
  _wleWants();_wleFocus('#wle-wants',k);
}
function _wleTag(w){
  _wle.tags=whyFlip(_wle.tags,w);
  // It can't want both
  const other={'Needs further':'Needs shorter','Needs shorter':'Needs further'}[w];
  if(other&&_wle.tags.includes(w))_wle.tags=_wle.tags.filter(function(t){return t!==other;});
  _wleWhy();_wleWants();_wleFocus('#wl-modal',w);
}
function _wleFocus(sel,v){const b=[...document.querySelectorAll(sel+' [data-v]')].find(function(x){return x.dataset.v===v;});if(b)b.focus({preventScroll:true});}
function _wleWhy(){
  const box=document.getElementById('wle-why'),note=document.getElementById('wlf-reason-note');
  if(box)box.innerHTML=whyTilesHTML(_wle.tags,'_wleTag');
  if(note)note.value=rvJoin(_wle.tags,_wle.words);
}
// A reason put in from outside (a screenshot) goes with your own words
function _wleNoteSet(v){const n=rvSplit(v);_wle.tags=[...new Set(_wle.tags.concat(_whyMap(n.tags)))];if(n.words)_wle.words=[_wle.words,n.words].filter(Boolean).join('\n');const t=document.getElementById('wle-words');if(t)t.value=_wle.words;_wleWhy();}

function _nuWlEditHTML(e){
  const w=whyOf(e);
  _wle={tags:w.tags,words:w.words,guess:w.guess,trips:false};
  const chip=function(group,value,label,on,extra){return'<button type="button" class="nu-auth-chip'+(on?' on':'')+'" aria-pressed="'+!!on+'" data-wle-group="'+group+'" data-value="'+esc(value)+'"'+(extra||'')+'>'+esc(label)+'</button>';};
  const single=function(group,opts,cur){return'<div class="nu-lbo-chiprow">'+opts.map(function(o){return chip(group,o[0],o[1],o[0]===(cur||''));}).join('')+'</div>';};
  const field=function(id,label,val,attrs){return'<div class="nu-auth-field"><label class="nu-auth-label" for="'+id+'">'+label+'</label><input id="'+id+'" class="nu-auth-input" autocomplete="off" '+(attrs||'type="text"')+' value="'+esc(val||'')+'"></div>';};
  const area=function(id,label,val,ph,on){return'<div class="nu-auth-field"><label class="nu-auth-label" for="'+id+'">'+label+'</label><textarea id="'+id+'" class="nu-auth-textarea" placeholder="'+ph+'"'+(on?' oninput="'+on+'"':'')+'>'+esc(val||'')+'</textarea></div>';};
  const block=function(label,html){return'<div><div class="nu-auth-label" style="margin-bottom:8px;">'+label+'</div>'+html+'</div>';};
  const keep=function(id,val){return'<input type="hidden" id="'+id+'" value="'+esc(val||'')+'">';};
  const section=function(id,title,summary,html){
    return'<div class="nu-wle-sec"><button type="button" class="nu-lg-finished-row" onclick="_nuWlEditToggle(\''+id+'\')" aria-expanded="false" aria-controls="'+id+'" id="'+id+'-btn">'
        +'<span>'+title+'</span><span class="nu-lg-finished-count" id="'+id+'-sum" data-sum="'+esc(summary)+'">'+esc(summary)+'</span></button>'
      +'<div id="'+id+'" class="nu-wle-sec-body" style="display:none;">'+html+'</div></div>';
  };
  const ai=e.aiAssessment,ahead=_wlDossier.targets.filter(function(t){return!targetOver(t);}).sort(function(a,b){return(a.date||'9').localeCompare(b.date||'9');});
  const intel=_wlDossier.intel.filter(function(x){return!x.mine;}).length;
  const report=ai||canCoach()?'<div>'+block('Puzzle report',(ai?'<div class="nu-wle-ai" id="wle-ai-saved">'+_nuWlReportHTML(ai)+'</div>':'<div class="nu-wle-hint">An AI view of this horse’s form, best conditions and race targets.</div>')
      +(canCoach()?'<button type="button" id="wlf-ai-btn" class="nu-btn nu-btn-outline-accent2" style="margin-top:10px;" onclick="wlAIAssess()">'+(ai?'Update report':'Create report')+'</button>':'')
      +'<div id="wlf-ai-result" class="nu-wle-ai" style="display:none;"></div>')+'</div>':'';
  return'<div class="nu-lbo-screen"><div class="nu-lbo-wrap">'
    +'<div class="nu-lbo-topbar"><button class="nu-auth-back accent" type="button" onclick="_nuWlCancelCreate()">'+_NU_BF_BACK+'Cancel</button></div>'
    +'<h1 class="nu-lbo-title">'+esc(e.horse||'Horse')+'</h1>'
    +'<div class="nu-lbo-grid2">'
      +'<div><label class="nu-auth-label" for="wlf-myrating">My rating</label><input id="wlf-myrating" class="nu-wlc-rating mine" type="number" inputmode="numeric" placeholder="—" value="'+esc(e.myRating||'')+'"></div>'
      +'<div><label class="nu-auth-label" for="wlf-rating">Official</label><input id="wlf-rating" class="nu-wlc-rating" type="number" inputmode="numeric" placeholder="—" value="'+esc(e.currentRating||'')+'"></div>'
    +'</div>'
    +'<section><h2 class="nu-why-h">Why are you tracking it?</h2>'+(w.guess?'<p class="nu-wle-hint">Ticked from your notes. Change any that are wrong.</p>':'')+'<div id="wle-why">'+whyTilesHTML(w.tags,'_wleTag')+'</div></section>'
    +'<textarea id="wlf-reason-note" hidden>'+esc(rvJoin(w.tags,w.words))+'</textarea>'
    +'<section><h2 class="nu-why-h">What does it want?</h2><div id="wle-wants" class="nu-why"></div></section>'
    +'<div>'
    +section('wle-targets','Target race',ahead.length?ahead[0].race+(ahead.length>1?' and '+(ahead.length-1)+' more':''):'Add','<div id="wlf-targets-list"></div><button type="button" class="nu-btn nu-btn-outline-accent2" onclick="fsAdd(\'\',\''+e.id+'\',true)">Pick a festival race</button><button type="button" class="nu-rv-link" onclick="wlAddTargetRow()">Type in another race</button>')
    +section('wle-more','More','Notes, trainer, age',
      (canCoach()?'<button type="button" id="wlf-scan-btn" class="nu-btn nu-btn-outline-accent2" onclick="wlScanScreenshot()">Fill in from a screenshot</button>':'')
      +'<div id="wlf-scan-notice" class="nu-wle-hint" style="display:none;"></div>'
      +area('wle-words','Your own words',w.words,'Only if the reasons don’t cover it','_wle.words=this.value;_wleWhy()')
      +'<div id="wle-know">'+area('wle-known','What do you know about it?',_frKnown({intelEntries:_wlDossier.intel}),'The yard, its breeding, a plan you’ve heard')+'</div>'
      +field('wlf-horse','Horse name',e.horse)
      +'<div class="nu-lbo-grid2">'+field('wlf-trainer','Trainer',e.trainer)+field('wlf-age','Age',horseAge(e)||'','type="number" inputmode="numeric" min="2" max="20"')+'</div>'
      +'<label class="nu-wle-un"><input type="checkbox" id="wlf-unraced"'+(e.unraced?' checked':'')+'>Hasn’t raced yet</label>'
      +block('Discipline',single('surface',_WLC_SURFACES,e.surface))+keep('wlf-surface',e.surface)
      +block('How it’s ridden','<div class="nu-lbo-chiprow">'+_WLC_STYLES.map(function(s){return chip('style',s,s,e.runStyle===s,' data-rs="'+s+'"');}).join('')+'</div>')
      +block('Class',single('class',_WLE_CLASSES.concat(e.classPref&&!_WLE_CLASSES.some(function(r){return r[0]===e.classPref;})?[[e.classPref,e.classPref]]:[]),e.classPref))+keep('wlf-classpref',e.classPref)
      +block('Trainer intel'+(intel?', '+intel:''),'<div id="wlf-intel-list"></div>'
        +'<button type="button" id="wle-intel-add" class="nu-btn nu-btn-outline-accent2" onclick="wlAddIntelEntry()">Add intel</button>'
        +'<div id="wlf-intel-new" style="display:none;flex-direction:column;gap:14px;">'
          +'<div class="nu-lbo-grid2">'+field('wlf-intel-new-date','Date',td(),'type="date"')+field('wlf-intel-new-src','Source','','type="text" placeholder="e.g. Interview"')+'</div>'
          +area('wlf-intel-new-text','What did you hear?','','')
          +'<div class="nu-lbo-grid2"><button type="button" class="nu-btn nu-btn-outline-accent2" onclick="wlCancelIntelEntry()">Cancel</button><button type="button" class="nu-btn nu-btn-solid-accent" onclick="wlSaveIntelEntry()">Add</button></div>'
        +'</div>')
      +report
      +'<button type="button" class="nu-wle-delete" onclick="delWLEntry(\''+e.id+'\')">Delete this horse</button>')
    +'</div>'
    // No longer asked, and kept as they are
    +keep('wlf-reason',e.reason||'eye-catcher')+keep('wlf-race-type',e.raceType)+keep('wlf-fieldsize',e.fieldSizePref)+keep('wlf-track',e.trackPref)
  +'</div>'
  +'<div class="nu-wle-save"><button type="button" class="nu-btn nu-btn-solid-accent" onclick="_nuWlEditSave(\''+e.id+'\')">Save</button></div></div>';
}
