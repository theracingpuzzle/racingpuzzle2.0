// ─── WHY YOU'RE TRACKING A HORSE (new design) ──────────────────────────────
// One question with set answers, as tiles: adding, keeping and editing a horse
// all use them, always in this order, two to a row. They're saved as the words
// e.reasonNote starts with (rvSplit in review-nu.js), then anything you typed.
const WHY_RAN=[
  'No clear run','Slow start or bad draw',   // better than the result
  'Wrong trip or ground','Not knocked about',
  'Finished strongly','Turn of foot',        // it impressed you
  'Won easily'];
const WHY_ALL=WHY_RAN.concat(['Big race type',
  'Will improve','Well handicapped',         // more to come
  'Tipped up','Stable likes it']);           // what you've heard
WHY_ALL.forEach(function(w){_RV_WORDS[w.toLowerCase()]=w;});
// Words from before 2 January 2027 that say the same as one of these
const _WHY_WAS={Hampered:'No clear run',Unlucky:'No clear run','Slowly away':'Slow start or bad draw','Easy race':'Not knocked about','Stable confident':'Stable likes it'};
// What it wanted, tapped in a review or an old Edit. Kept and shown, but not a reason by itself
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
function whySay(tags){return rvJoin(tags,'');}
// The classic design still sorts by its five groups
function whyGroup(tags,was){
  return tags.includes('Tipped up')?'tip-source':tags.includes('Stable likes it')?'trainer-intel':tags.includes('Big race type')?'future-target':was||'eye-catcher';
}

// The tiles. fn is called with the word tapped. Anything else you've said goes last
function whyTilesHTML(on,fn){
  const mine=_whyMap(on);
  return'<div class="nu-tiles snug" role="group" aria-label="Why you’re tracking it">'+WHY_ALL.concat(mine.filter(function(t){return!WHY_ALL.includes(t);})).map(function(w){return whyTile(w,w,mine.includes(w),fn);}).join('')+'</div>';
}
function whyTile(v,label,on,fn){return'<button type="button" aria-pressed="'+!!on+'" data-f="t'+esc(v)+'" data-v="'+esc(v)+'" onclick="'+fn+'(this.dataset.v,this)">'+esc(label)+'</button>';}
function whyFlip(tags,w){const t=_whyMap(tags),i=t.indexOf(w);if(i>-1)t.splice(i,1);else t.push(w);return t;}
// "My own words" stays out of the way until it's asked for
function whyWordsHTML(words,oninput){
  return words?'<textarea class="nu-rv-words" rows="2" maxlength="300" aria-label="Your own words" oninput="'+oninput+'">'+esc(words)+'</textarea>'
    :'<button type="button" class="nu-rv-link nu-why-own" onclick="_whyOwn(this)">Add my own words</button><textarea class="nu-rv-words" rows="2" maxlength="300" aria-label="Your own words" hidden oninput="'+oninput+'"></textarea>';
}
function _whyOwn(b){const t=b.nextElementSibling;t.hidden=false;b.remove();t.focus();}

// ── Active, Resting or Let go ───────────────────────────────────────────────
// One status. The app moves a horse between Active and Resting by how lately it
// ran (_frGroup in fresh-nu.js); you can change any of them yourself.
const TK_STATUS=[['active','Active','It’s run lately, or you’ve kept it here.'],['rest','Resting','Out of the way until it’s declared to run.'],['gone','Let go','No alerts and nothing to review. Its history is kept.']];
function tkStatus(e){return _frGroup(e,_frFacts());}
function tkGone(e){return e.betReadiness==='cold';}
function tkStatusLabel(e){const k=tkStatus(e);return TK_STATUS.find(function(s){return s[0]===k;})[1];}
function tkSetStatus(e,k){
  e.betReadiness=k==='gone'?'cold':e.betReadiness==='cold'||e.betReadiness==='ready'?'watching':e.betReadiness||'watching';
  e.trackStatus=k==='gone'?'':k==='rest'?'rest':'keep';e.checkedAt=td();e.updatedAt=Date.now();
}
// Changed on its card, and said back: one with a race coming up is always active
function tkPick(id,k){
  const e=_rvEntry(id);if(!e)return;
  tkStatusClose();tkSetStatus(e,k);save();_nuRenderWatchlist();
  const now=tkStatus(e);
  _lgToast(k==='rest'&&now==='active'?e.horse+' has a race coming up, so it stays active':e.horse+(k==='gone'?' has been let go':k==='rest'?' is resting':' is active'));
}
function tkStatusOpen(id){
  tkStatusClose();
  const e=_rvEntry(id);if(!e)return;
  const on=tkStatus(e),el=document.createElement('div');el.id='tk-status';el.className='nu-qr';
  el.innerHTML='<div class="nu-qr-sheet nu-wld-sheet" role="dialog" aria-modal="true" aria-label="'+esc(e.horse)+'"><div class="nu-qr-hdr"><h2>'+esc(e.horse)+'</h2>'+_tkX('tkStatusClose()')+'</div><div class="nu-tk-opts">'
    +TK_STATUS.map(function(s){return'<button type="button" aria-pressed="'+(s[0]===on)+'" onclick="tkPick(\''+e.id+'\',\''+s[0]+'\')"><b>'+s[1]+'</b>'+s[2]+'</button>';}).join('')+'</div></div>';
  el.addEventListener('click',function(ev){if(ev.target===el)tkStatusClose();});
  el.addEventListener('keydown',function(ev){if(ev.key==='Escape')tkStatusClose();});
  document.body.appendChild(el);el.querySelector('button').focus({preventScroll:true});
}
function tkStatusClose(){const el=document.getElementById('tk-status');if(el)el.remove();}

// ── Edit: the same card, with the same rows, and everything in it can change ──
let _wle=null; // {tags, words, guess, back, status, was}
function _wleTag(w){_wle.tags=whyFlip(_wle.tags,w);_wleWhy();const b=[...document.querySelectorAll('#wle-why [data-v]')].find(function(x){return x.dataset.v===w;});if(b)b.focus({preventScroll:true});}
function _wleWhy(){
  const box=document.getElementById('wle-why'),note=document.getElementById('wlf-reason-note');
  if(box)box.innerHTML=whyTilesHTML(_wle.tags,'_wleTag');
  if(note)note.value=rvJoin(_wle.tags,_wle.words);
}
// A reason put in from outside (a screenshot) goes with your own words
function _wleNoteSet(v){const n=rvSplit(v);_wle.tags=[...new Set(_wle.tags.concat(_whyMap(n.tags)))];if(n.words)_wle.words=[_wle.words,n.words].filter(Boolean).join('\n');const t=document.getElementById('wle-words');if(t)t.value=_wle.words;_wleWhy();}
function _wleBack(id){
  const e=Object.assign({},_rvEntry(id),{myRating:document.getElementById('wlf-myrating').value,currentRating:document.getElementById('wlf-rating').value,surface:document.getElementById('wlf-surface').value,backWhen:_wle.back});
  bwOpen(bwAbout(e),_wle.back,function(b){_wle.back=b;document.getElementById('wle-back').innerHTML=_wleBackHTML(id);});
}
function _wleBackHTML(id){return bwStripHTML(bwSay({backWhen:_wle.back}),'_wleBack(\''+id+'\')');}
function _wleStatus(k,b){_wle.status=k;b.parentNode.querySelectorAll('button').forEach(function(x){x.setAttribute('aria-pressed',String(x===b));});}

function _nuWlEditHTML(e){
  const w=whyOf(e),was=tkStatus(e);
  _wle={tags:w.tags,words:w.words,guess:w.guess,back:bwOf(e),status:was,was:was};
  const chip=function(group,value,label,on,extra){return'<button type="button" class="nu-auth-chip'+(on?' on':'')+'" aria-pressed="'+!!on+'" data-wle-group="'+group+'" data-value="'+esc(value)+'"'+(extra||'')+'>'+esc(label)+'</button>';};
  const single=function(group,opts,cur){return'<div class="nu-lbo-chiprow">'+opts.map(function(o){return chip(group,o[0],o[1],o[0]===(cur||''));}).join('')+'</div>';};
  const field=function(id,label,val,attrs){return'<div class="nu-auth-field"><label class="nu-auth-label" for="'+id+'">'+label+'</label><input id="'+id+'" class="nu-auth-input" autocomplete="off" '+(attrs||'type="text"')+' value="'+esc(val||'')+'"></div>';};
  const area=function(id,label,val,ph,on){return'<div class="nu-auth-field"><label class="nu-auth-label" for="'+id+'">'+label+'</label><textarea id="'+id+'" class="nu-auth-textarea" placeholder="'+ph+'"'+(on?' oninput="'+on+'"':'')+'>'+esc(val||'')+'</textarea></div>';};
  const block=function(label,html){return'<div><div class="nu-auth-label" style="margin-bottom:8px;">'+label+'</div>'+html+'</div>';};
  const keep=function(id,val){return'<input type="hidden" id="'+id+'" value="'+esc(val||'')+'">';};
  const ahead=_wlDossier.targets.filter(function(t){return!targetOver(t);}).sort(function(a,b){return(a.date||'9').localeCompare(b.date||'9');}),heard=tkHeard({intelEntries:_wlDossier.intel}),ai=e.aiAssessment;
  // A row of the card that opens
  const row=function(id,title,sub,word,html){
    return'<button type="button" class="nu-tt-row" onclick="_nuWlEditToggle(\''+id+'\')" aria-expanded="false" aria-controls="'+id+'" id="'+id+'-btn"><span>'+title+(sub?'<small>'+esc(sub)+'</small>':'')+'</span><u id="'+id+'-sum" data-sum="'+word+'">'+word+'</u></button>'
      +'<div id="'+id+'" class="nu-wle-sec-body nu-tt-open" style="display:none;">'+html+'</div>';
  };
  const report=ai||canCoach()?'<div>'+block('Puzzle report',(ai?'<div class="nu-wle-ai" id="wle-ai-saved">'+_nuWlReportHTML(ai)+'</div>':'<div class="nu-wle-hint">An AI view of this horse’s form, best conditions and race targets.</div>')
      +(canCoach()?'<button type="button" id="wlf-ai-btn" class="nu-btn nu-btn-outline-accent2" style="margin-top:10px;" onclick="wlAIAssess()">'+(ai?'Update report':'Create report')+'</button>':'')
      +'<div id="wlf-ai-result" class="nu-wle-ai" style="display:none;"></div>')+'</div>':'';
  return'<div class="nu-lbo-screen"><div class="nu-lbo-wrap">'
    +'<div class="nu-lbo-topbar"><button class="nu-auth-back accent" type="button" onclick="_nuWlCancelCreate()">'+_NU_BF_BACK+'Cancel</button></div>'
    +'<div class="nu-tt">'+ttHead(e,'',false)
      +ttRateRow('wlf-myrating',e.myRating,e.currentRating,'')
      +'<label class="nu-tt-row"><span>Official</span><input id="wlf-rating" class="nu-tt-num" type="number" inputmode="numeric" min="1" max="200" placeholder="—" value="'+esc(e.currentRating||'')+'" oninput="ttRateSync(\'wlf-myrating\',this.value)"></label>'
      +'<div class="nu-tt-why"><h2>Why this one?</h2>'+(w.guess?'<p class="nu-wle-hint">Ticked from your notes. Change any that are wrong.</p>':'')+'<div id="wle-why">'+whyTilesHTML(w.tags,'_wleTag')+'</div>'
        +'<textarea id="wle-words" class="nu-auth-textarea" rows="2" maxlength="1000" aria-label="In your own words" placeholder="In your own words, if you want" oninput="_wle.words=this.value;_wleWhy()">'+esc(w.words)+'</textarea></div>'
      +row('wle-targets','Target',ahead.length?ahead[0].race+(ahead.length>1?', and '+(ahead.length-1)+' more':''):'',ahead.length?'Change':'Add','<div id="wlf-targets-list"></div><button type="button" class="nu-btn nu-btn-outline-accent2" onclick="fsAdd(\'\',\''+e.id+'\',true)">Pick a festival race</button><button type="button" class="nu-rv-link" onclick="wlAddTargetRow()">Type in another race</button>')
      +row('wle-heard','Comment',heard?'“'+heard.text+'”':'',heard?'Change':'Add','<div id="wlf-intel-list"></div>'
        +'<button type="button" id="wle-intel-add" class="nu-btn nu-btn-outline-accent2" onclick="wlAddIntelEntry()">Add a comment</button>'
        +'<div id="wlf-intel-new" style="display:none;flex-direction:column;gap:14px;">'+area('wlf-intel-new-text','What did you hear?','','Back to 3m on good ground')
          +'<div class="nu-lbo-grid2">'+field('wlf-intel-new-src','Who said it','','type="text" placeholder="Trainer"')+field('wlf-intel-new-date','When',td(),'type="date"')+'</div>'
          +'<div class="nu-lbo-grid2"><button type="button" class="nu-btn nu-btn-outline-accent2" onclick="wlCancelIntelEntry()">Cancel</button><button type="button" class="nu-btn nu-btn-solid-accent" onclick="wlSaveIntelEntry()">Add</button></div></div>')
      +'<div id="wle-back">'+_wleBackHTML(e.id)+'</div></div>'
    +'<textarea id="wlf-reason-note" hidden>'+esc(rvJoin(w.tags,w.words))+'</textarea>'
    +'<div class="nu-tks" role="group" aria-label="Are you still tracking it?">'+TK_STATUS.map(function(s){return'<button type="button" aria-pressed="'+(s[0]===was)+'" onclick="_wleStatus(\''+s[0]+'\',this)">'+s[1]+'</button>';}).join('')+'</div>'
    +'<div class="nu-tt-more">'+row('wle-more','Name, trainer and notes','','More',
      (canCoach()?'<button type="button" id="wlf-scan-btn" class="nu-btn nu-btn-outline-accent2" onclick="wlScanScreenshot()">Fill in from a screenshot</button>':'')
      +'<div id="wlf-scan-notice" class="nu-wle-hint" style="display:none;"></div>'
      +area('wle-known','What do you know about it?',_frKnown({intelEntries:_wlDossier.intel}),'The yard, its breeding, a plan you’ve heard')
      +field('wlf-horse','Horse name',e.horse)
      +'<div class="nu-lbo-grid2">'+field('wlf-trainer','Trainer',e.trainer)+field('wlf-age','Age',horseAge(e)||'','type="number" inputmode="numeric" min="2" max="20"')+'</div>'
      +'<label class="nu-wle-un"><input type="checkbox" id="wlf-unraced"'+(e.unraced?' checked':'')+'>Hasn’t raced yet</label>'
      +block('Discipline',single('surface',_WLC_SURFACES,e.surface))+keep('wlf-surface',e.surface)
      +block('How it’s ridden','<div class="nu-lbo-chiprow">'+_WLC_STYLES.map(function(s){return chip('style',s,s,e.runStyle===s,' data-rs="'+s+'"');}).join('')+'</div>')
      +block('Class',single('class',_WLE_CLASSES.concat(e.classPref&&!_WLE_CLASSES.some(function(r){return r[0]===e.classPref;})?[[e.classPref,e.classPref]]:[]),e.classPref))+keep('wlf-classpref',e.classPref)
      +report)+'</div>'
    +'<button type="button" class="nu-wle-delete" onclick="delWLEntry(\''+e.id+'\')">Delete this horse</button>'
    // No longer asked, and kept as they are
    +keep('wlf-reason',e.reason||'eye-catcher')+keep('wlf-race-type',e.raceType)+keep('wlf-fieldsize',e.fieldSizePref)+keep('wlf-track',e.trackPref)
  +'</div>'
  +'<div class="nu-wle-save"><button type="button" class="nu-btn nu-btn-solid-accent" onclick="_nuWlEditSave(\''+e.id+'\')">Save</button></div></div>';
}
