// ═══════════════════════════════════════════════════════════════
// start-league-nu.js — starting a league and changing its rules (new design).
// One screen to start: name, kind of league, go. The rest of the rules have
// sensible answers and sit behind Change. Options shows every rule of a league;
// only its creator can change them.
// ═══════════════════════════════════════════════════════════════

const _LN_IC=function(p){return'<svg aria-hidden="true" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';};
// Each kind is two columns on the league: one_pick_a_day and one_meeting
const _LN_KINDS=[
  {k:'one',t:'One pick a day',say:'One horse each, from any meeting.',ic:_LN_IC('<circle cx="12" cy="12" r="9"/><path d="M10 9l2.5-1.5v9"/>')},
  {k:'meeting',t:'One meeting a day',say:'Same course, race by race.',hide:' Picks stay hidden until you\u2019re all in.',ic:_LN_IC('<path d="M5 21V4l13 4-13 5M12 20h8M14 16h6"/>')},
  {k:'many',t:'As many as you like',say:'Any races, any number of horses.',ic:_LN_IC('<rect x="3" y="4" width="18" height="4.500" rx="1.500"/><rect x="3" y="10" width="18" height="4.500" rx="1.500"/><rect x="3" y="16" width="18" height="4.500" rx="1.500"/>')},
];
function _lnKindOf(l){return l.one_meeting?'meeting':l.one_pick_a_day?'one':'many';}
function _lnKind(k){return _LN_KINDS.find(function(x){return x.k===k;});}
function _lnBack(t,on){return'<button type="button" class="nu-lg-back" onclick="'+on+'"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'+_lgEsc(t)+'</button>';}
function _lnKindsHTML(now,on,hide){
  return'<div role="group" aria-label="Kind of league">'+_LN_KINDS.map(function(x){
    return'<button type="button" class="nu-ln-k" aria-pressed="'+(x.k===now)+'" onclick="'+on+'(\''+x.k+'\')">'+x.ic+'<span class="t"><strong>'+x.t+'</strong><span>'+x.say+(x.hide&&hide(x.k)?x.hide:'')+'</span></span><span class="r" aria-hidden="true"></span></button>';
  }).join('')+'</div>';
}
function _lnSeg(now,on){
  return'<div class="nu-ln-seg" role="group" aria-label="How do you win?">'+[['stakes','\u00a31 stakes'],['wins','Most winners']].map(function(o){return'<button type="button" aria-pressed="'+(now===o[0])+'" onclick="'+on+'(\''+o[0]+'\')">'+o[1]+'</button>';}).join('')+'</div>';
}
function _lnDaysHTML(set,on){
  const full={mon:'Monday',tue:'Tuesday',wed:'Wednesday',thu:'Thursday',fri:'Friday',sat:'Saturday',sun:'Sunday'};
  return'<div class="nu-ln-days" role="group" aria-label="Which days?">'+_LG_ALL_DAYS.map(function(d){return'<button type="button" aria-label="'+full[d]+'" aria-pressed="'+set.has(d)+'" onclick="'+on+'(\''+d+'\')">'+d.charAt(0).toUpperCase()+'</button>';}).join('')+'</div>';
}
// "Every day", "Weekends", "Saturdays" or "Mon, Wed and Fri"
function _lnDaysTxt(days){
  const on=_LG_ALL_DAYS.filter(function(d){return !days||days.includes(d);});
  if(on.length===7)return'Every day';
  if(on.join()==='sat,sun')return'Weekends';
  if(on.length===1)return{mon:'Mon',tue:'Tues',wed:'Wednes',thu:'Thurs',fri:'Fri',sat:'Satur',sun:'Sun'}[on[0]]+'days';
  return _lgAnd(on.map(function(d){return d.charAt(0).toUpperCase()+d.slice(1);}));
}
// A day can go as long as it isn't the last one
function _lnFlip(set,d){if(!set.has(d))set.add(d);else if(set.size>1)set.delete(d);else _lgToast('It needs at least one day');}
function _lnSwitch(t,say,on,act,busy){return'<button type="button" class="nu-lm-sw" role="switch" aria-checked="'+!!on+'"'+(busy?' disabled':'')+' onclick="'+act+'"><span class="t"><strong>'+t+'</strong><span>'+say+'</span></span><span class="tg" aria-hidden="true"></span></button>';}

// ── Start a league ──
function lnKind(k){
  _lgOnePick=k==='meeting'?'meeting':k==='one';
  if(!_lgCreateDraft.hideSet)_lgHide=k==='meeting';
  lgRender();
}
function lnDay(d){_lnFlip(_lgPickDays,d);lgRender();}
function lnHide(){_lgHide=!_lgHide;_lgCreateDraft.hideSet=true;lgRender();}
function lnScreen(s){_lgCreateScreen=s;lgRender();_skTop();}
function lnEnd(v){_lgCreateDraft.end=v;lgRender();}
function _lnFormHTML(){
  const d=_lgCreateDraft,kind=_lgOnePick==='meeting'?'meeting':_lgOnePick?'one':'many';
  const days=_lnDaysTxt(Array.from(_lgPickDays));
  return _lnBack('Leagues','lgBack()')+'<h1 class="nu-pk-title nu-ln-title">Start a league</h1>'
    +'<label class="nu-ln-l" for="lg-new-name">Name</label>'
    +'<input id="lg-new-name" class="nu-ln-in" maxlength="60" type="text" placeholder="e.g. Friday Night Punters" autocomplete="off" value="'+_lgEsc(d.name)+'" oninput="_lgCreateDraft.name=this.value">'
    +(d.askName
      ?'<label class="nu-ln-l next" for="lg-new-dname">Your name in this league</label><input id="lg-new-dname" class="nu-ln-in" maxlength="40" type="text" placeholder="e.g. Dan" autocomplete="off" value="'+_lgEsc(d.dname)+'" oninput="_lgCreateDraft.dname=this.value"><div style="height:20px;"></div>'
      :'<div class="nu-ln-me">'+skFor(_lgUid(),30)+'<span>You\u2019ll play as <b>'+_lgEsc(d.dname)+'</b></span><button type="button" class="nu-ln-ch" onclick="_lgCreateDraft.askName=true;lgRender();document.getElementById(\'lg-new-dname\').focus()">Change</button></div>')
    +'<div class="nu-ln-l">What kind of league?</div>'
    +_lnKindsHTML(kind,'lnKind',function(k){return k!==kind||_lgHide;})
    +'<div class="nu-ln-sum"><span>'+(_lgScoring==='wins'?'Most winners':'\u00a31 on every pick')+', '+_lgEsc(/^(Every day|Weekends)$/.test(days)?days.toLowerCase():days)
      +'<small>'+(d.end?'Ends '+_lgEsc(_nuLgFmtDateLong(d.end)):'No end date')+'. '+(_lgHide?'Picks hidden.':'Everyone sees the picks.')+'</small></span><button type="button" class="nu-ln-ch" aria-label="Change the rules" onclick="lnScreen(\'rules\')">Change</button></div>'
    +'<button id="lg-create-btn" class="nu-btn nu-btn-solid-accent nu-ln-go" onclick="lgCreateSubmit()">Start the league</button>'
    +'<div id="lg-create-err" class="nu-auth-err" role="alert" style="display:none;"></div>';
}
function _lnStakesTxt(s){return s==='wins'?'One point for each winner, whatever the price.':'A pretend \u00a31 on every pick, so bigger prices win you more.';}
function _lnRulesHTML(){
  const d=_lgCreateDraft;
  return _lnBack('Start a league','lnScreen(\'form\')')+'<h1 class="nu-pk-title nu-ln-title">The rules</h1>'
    +'<div class="nu-ln-l">How do you win?</div>'+_lnSeg(_lgScoring,'lgPickScoring')+'<p class="nu-ln-hint">'+_lnStakesTxt(_lgScoring)+' This can\u2019t change once someone has picked.</p>'
    +'<div class="nu-ln-l">Which days?</div>'+_lnDaysHTML(_lgPickDays,'lnDay')+'<p class="nu-ln-hint days">'+_lgEsc(_lnDaysTxt(Array.from(_lgPickDays)))+'</p>'
    +_lnSwitch('Hide picks','Nobody sees a pick until everyone is in, or the race goes off.',_lgHide,'lnHide()')
    +'<div class="nu-ln-row"><label class="t" for="lg-new-end">End date<small>Leave it off to play for as long as you like.</small></label>'+_lnDate('lg-new-end',d.end,'lnEnd(this.value)')+'</div>'
    +(d.end?'<button type="button" class="nu-ln-ch end" onclick="lnEnd(\'\')">Remove the end date</button>':'')
    +(SUPA_USER_ID===COMMUNITY_OWNER_ID?_lnSwitch('Everyone\u2019s league','Every user joins it automatically.',d.community,'_lgCreateDraft.community=!_lgCreateDraft.community;lgRender()'):'')
    +'<button type="button" class="nu-btn nu-btn-solid-accent nu-ln-go" onclick="lnScreen(\'form\')">Done</button>';
}
function _lnDate(id,v,act){return'<input id="'+id+'" class="nu-ln-date'+(v?'':' none')+'" type="date" min="'+_lgToday()+'" value="'+_lgEsc(v||'')+'" onchange="'+act+'">';}

// ── It's on: get them in ──
let _lnTimer=null;
function _lnDoneHTML(){
  const l=_lgCurrent||{},m=_lgMembers[l.id]||[],code=_lgEsc(l.invite_code||'');
  clearTimeout(_lnTimer);
  _lnTimer=setTimeout(async function look(){
    if(_lgView!=='create'||_lgCreateScreen!=='done'||!_lgCurrent)return;
    if(document.visibilityState==='visible'){const was=(_lgMembers[l.id]||[]).length;await lgLoadDetail(l.id);if(_lgView!=='create'||_lgCreateScreen!=='done')return;if((_lgMembers[l.id]||[]).length!==was){lgRender();return;}}
    _lnTimer=setTimeout(look,10000);
  },m.length?10000:50);
  return _lnBack('Leagues','lgBack()')+'<h1 class="nu-pk-title nu-ln-title">Now get them in</h1>'
    +'<div class="nu-ln-tk"><div class="n">'+_lgEsc(l.name||'')+'</div><p>'+_lnKind(_lnKindOf(l)).t+', '+(l.scoring==='wins'?'most winners':'\u00a31 stakes')+'</p><div class="code">'+code+'</div><p>They type this code, or tap your link.</p>'
      +'<button type="button" class="nu-btn nu-btn-dark" onclick="lnInvite()">Send the invite</button></div>'
    +'<button type="button" class="nu-btn nu-btn-outline nu-ln-out" onclick="lgCopyInviteLink(\''+code+'\')">Copy the link</button>'
    +'<h2 class="nu-ln-h">In the league</h2>'+m.map(function(x){return'<div class="nu-ln-row">'+skFor(x.user_id,36)+'<div class="t">'+_lgEsc(x.display_name||'Member')+'</div>'+(x.user_id===_lgUid()?'<span class="v f">You</span>':'')+'</div>';}).join('')
    +(m.length<2?'<div class="nu-ln-row wait"><span class="box" aria-hidden="true"></span><div class="t">Waiting for someone to join</div></div>':'')
    +'<button type="button" class="nu-ln-ch mid" onclick="_nuLgCreateGoToLeague()">Go to the league</button>';
}
// The phone's own share sheet where it has one, else WhatsApp
function lnInvite(){
  const l=_lgCurrent;if(!l)return;
  if(navigator.share)navigator.share({text:'Join my Racing Puzzle league '+l.name+'. Tap the link, or use the code '+l.invite_code,url:_lgInviteUrl(l.invite_code)}).catch(function(e){if(e.name!=='AbortError')lgShareWhatsApp(l.name,l.invite_code);});
  else lgShareWhatsApp(l.name,l.invite_code);
}
function _nuLgRenderCreate(el){
  el.innerHTML=_lgCreateScreen==='done'?_lnDoneHTML():_lgCreateScreen==='rules'?_lnRulesHTML():_lnFormHTML();
}

// ── League options ──
let _loOpen='',_loDraft=null,_loBusy=false; // the rule being changed
function lgShowOptions(){_loOpen='';_lgView='options';lgRender();_skTop();}
function loBack(){_lgView='detail';lgRender();_skTop();}
function loEdit(k){
  const l=_lgCurrent;
  _loOpen=_loOpen===k?'':k;
  _loDraft=k==='days'?new Set(l.pick_days?l.pick_days.split(','):_LG_ALL_DAYS):k==='name'?l.name:k==='end'?(l.end_date||'').slice(0,10):null;
  lgRender();
  if(_loOpen==='name')document.getElementById('lo-name').focus();
}
async function _loSave(body){
  const l=_lgCurrent;if(!l||_loBusy)return;
  _loBusy=true;
  try{
    const rows=await _lgFetch('leagues?id=eq.'+encodeURIComponent(l.id),{method:'PATCH',body:JSON.stringify(body)});
    if(!rows.length)throw new Error('not saved');
    _lgMyLeagues.concat(_lgCurrent||[]).forEach(function(x){if(x.id===l.id)Object.assign(x,body);});
    _loOpen='';
    if('hide_picks' in body)await lgLoadDetail(l.id);
  }catch(e){
    console.warn('league rules',e);
    _lgToast(/hidden picks still/.test(e.message)?'There are hidden picks still to run. Try again once those races have gone off.':'Couldn\u2019t save that. Check your connection and try again.');
  }
  _loBusy=false;
  if(_lgView==='options')lgRender();
}
function loName(){const v=_lgTidyName(_loDraft,60);if(!v){_lgToast('Give the league a name');return;}_loSave({name:v});}
function loKind(k){_loSave({one_meeting:k==='meeting',one_pick_a_day:k==='one'});}
function loDay(d){_lnFlip(_loDraft,d);lgRender();}
function loDays(){_loSave({pick_days:_LG_ALL_DAYS.filter(function(d){return _loDraft.has(d);}).join(',')});}
function loEnd(){
  if(_loDraft&&_loDraft<_lgToday()){_lgToast('Pick today or a day after it');return;}
  _loSave({end_date:_loDraft||null});
}
// Changing it would rewrite the table, so it has to be before the first pick
function loWin(s){if((_lgPicks[_lgCurrent.id]||[]).length){_lgToast('Someone has picked, so this can\u2019t change now');lgRender();return;}_loSave({scoring:s});}
function _nuLgRenderOptions(el){
  const l=_lgCurrent,admin=l.created_by===_lgUid(),m=_lgMembers[l.id]||[],picks=_lgPicks[l.id],kind=_lnKind(_lnKindOf(l));
  const row=function(k,t,say,v,body,fixed){
    const can=admin&&!fixed,on=can&&_loOpen===k,inner='<span class="t">'+t+(say?'<small>'+say+'</small>':'')+'</span><span class="v'+(can?'':' f')+'">'+_lgEsc(v)+'</span>';
    return(can?'<button type="button" class="nu-ln-row" aria-expanded="'+on+'" onclick="loEdit(\''+k+'\')">'+inner+'</button>':'<div class="nu-ln-row">'+inner+'</div>')+(on?'<div class="nu-ln-edit">'+body+'</div>':'');
  };
  const save=function(fn){return'<button type="button" class="nu-btn nu-btn-solid-accent nu-ln-go" onclick="'+fn+'()">Save</button>';};
  const hideSay='Nobody sees a pick until everyone is in, or the race goes off.';
  let end='';
  if(l.is_community)end='';
  else if(!admin)end='<button type="button" class="nu-ln-row red" onclick="lgLeaveLeague(\''+l.id+'\')">Leave league</button>';
  else if(!_lgIsEnded(l))end=m.length<2?'<button type="button" class="nu-ln-row red" onclick="lgDeleteLeague(\''+l.id+'\')">Delete league</button>':'<button type="button" class="nu-ln-row red" onclick="lgEndLeague(\''+l.id+'\')">End league</button>';
  el.innerHTML=_lnBack(l.name,'loBack()')+'<h1 class="nu-pk-title nu-ln-title">'+(admin?'League options':'League rules')+'</h1>'
    +(admin?'':'<p class="nu-ln-hint">Only '+_lgEsc((m.find(function(x){return x.user_id===l.created_by;})||{}).display_name||'whoever started it')+' can change these.</p>')
    +row('name','Name','',l.name,'<input id="lo-name" class="nu-ln-in" type="text" maxlength="60" autocomplete="off" aria-label="League name" value="'+_lgEsc(_loOpen==='name'?_loDraft:'')+'" oninput="_loDraft=this.value" onkeydown="if(event.key===\'Enter\')loName()">'+save('loName'))
    +row('kind','Kind of league',kind.say,kind.t,_lnKindsHTML(kind.k,'loKind',function(){return false;}))
    +(admin?_lnSwitch('Hide picks',hideSay,l.hide_picks,'_loSave({hide_picks:'+!l.hide_picks+'})'):row('hide','Hide picks',hideSay,l.hide_picks?'On':'Off'))
    +row('days','Days','',_lnDaysTxt(l.pick_days?l.pick_days.split(','):null),_loOpen==='days'?_lnDaysHTML(_loDraft,'loDay')+'<p class="nu-ln-hint days">'+_lgEsc(_lnDaysTxt(Array.from(_loDraft)))+'</p>'+save('loDays'):'')
    +row('end','End date',l.end_date?'':'You play for as long as you like.',l.end_date?_nuLgFmtDateLong(l.end_date):'None',_loOpen==='end'?'<div class="nu-ln-two">'+_lnDate('lo-end',_loDraft,'_loDraft=this.value;lgRender()')+(_loDraft?'<button type="button" class="nu-ln-ch" onclick="_loDraft=\'\';lgRender()">Remove</button>':'')+'</div>'+save('loEnd'):'')
    +row('win','How you win',!picks||picks.length?(admin?'Fixed now that picks have been made.':''):'Can\u2019t change once someone has picked.',l.scoring==='wins'?'Most winners':'\u00a31 stakes',_lnSeg(l.scoring,'loWin')+'<p class="nu-ln-hint">'+_lnStakesTxt(l.scoring)+'</p>',!picks||picks.length>0)
    +(l.is_community?'':'<h2 class="nu-ln-h">Invite code</h2><div class="nu-ln-row"><span class="t code">'+_lgEsc(l.invite_code||'')+'</span><button type="button" class="nu-ln-ch" onclick="lnInvite()">Send</button></div>')+end;
}
