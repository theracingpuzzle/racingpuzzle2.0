// ═══════════════════════════════════════════════════════════════
// morning-words.js — how the Morning Read sounds. Several ways to say each
// thing, a different one each day, so it reads like someone wrote it this
// morning. Only say what's true of every day it could be used on: facts come in
// as {}, and what's said about a course is about the track, never the weather.
// ═══════════════════════════════════════════════════════════════

// The nth way of saying something: moves on one every day, and starts from a
// different place for each kind of line
function mwPick(salt,list){
  let h=0;for(const c of salt)h=(h*31+c.charCodeAt(0))%9973;
  return list[(Math.floor(Date.parse(td()+'T12:00Z')/864e5)+h)%list.length];
}
function mwSay(salt,list,f){return mwPick(salt,list).replace(/\{(\w+)\}/g,function(_,k){return f[k]==null?'':f[k];});}

const MW_HEAD={
  tracked:['{horse} goes for you at {course}','The day you’ve waited for: {horse} runs','{horse} is back, and you were watching','Remember {horse}? {course} today'],
  pattern:['Who wins the {what} at {course}?','{course} has the big one today','A {what} to get your teeth into','Bring your best: it’s the {what} at {course}'],
  jockey:['Can {who} win you another at {course}?','{who} again? {course} may tell us','Follow {who} to {course}?','{who} has been good to you. One more?'],
  trainer:['Can {who} win you another at {course}?','{who} sends one to {course}','What has {who} got for us at {course}?'],
  disc:['Your kind of race at {course}','This one is right up your street','{course} has one made for you','Home ground for you at {course}'],
  course:['{course} has been good to you','Back to a happy hunting ground','{course}, where you tend to get it right'],
  trip:['The right trip for you at {course}','{trip}: the distance you read best','You know this trip. Do you know this race?'],
  cls:['Your level of race at {course}','You’ve got the measure of races like this','{course} has one pitched at your level'],
  rated:['Can anything beat {horse}?','{horse} sets the standard. Who can match it?','Is it {horse} and the rest at {course}?'],
  fixture:['{course} takes centre stage','All eyes on {course}','It’s {course}’s day'],
  big:['{N} line up at {course}. Who’s your one?','A cavalry charge at {course}','{N} runners, one winner','Pick the bones out of this one at {course}'],
  small:['Only {n} runners, but which one?','Small field, big question at {course}','{N} of them, and nowhere to hide'],
  any:['What wins the {time} at {course}?','The {time} at {course} is worth your time','Got a view on the {time} at {course}?','Cup of tea and the {time} at {course}','Start with the {time} at {course}']};

// The Evening Read: {horse} won the {time} at {course}
const MW_EVE=['{horse} wins the {time}','{horse} takes it at {course}','It was {horse} in the {time}','{horse} comes home first at {course}','The {time} went to {horse}'];

// {N} runners, {time}, {kind} "a Class 4 handicap", {trip}, {course}
const MW_OPEN=['{N} go to post at {time} in {kind} over {trip}.','It’s {kind} over {trip}, {n} runners, off at {time}.','Put {time} in the diary: {n} line up for {kind} over {trip}.','{time} at {course}, {trip}, {n} runners. It’s {kind}, and there’s plenty to unpick.','If you only study one race today, try the {time}. It’s {kind} over {trip} with {n} runners.','Kettle on. {N} are due off at {time}, and it’s {kind} over {trip}.','{n_cap} runners, {trip}, off at {time}. On paper it’s {kind}. Off paper, it’s a puzzle.'];

const MW_GROUND={
  aw:['The surface is {going}, so no ground excuses for anyone.','It’s {going}, and that rarely changes its mind.','{going} going, so you can take the all weather form at its word.'],
  heavy:['The ground is {going}, and stamina will count for a lot.','It’s {going} out there. Look for one who’s won in the mud.','{going} ground sorts out the stayers quickly.'],
  soft:['The ground is {going}. Who has form in it?','It’s {going}, so check who has handled it before.','{going} ground won’t suit them all. That’s your first cut.'],
  good:['The ground is {going}, which gives most of them their chance.','It’s {going}, so few can blame the ground.','{going} ground keeps it fair.'],
  fast:['The ground is {going}. Speed should count.','It’s {going}, so watch for any who want it softer.']};
function mwGround(going,aw){
  const g=String(going||'').trim();if(!g)return'';
  const k=aw||/^(standard|slow|fast)/i.test(g)?'aw':/heavy/i.test(g)?'heavy':/soft|yielding/i.test(g)&&!/^good(?! to (soft|yielding))/i.test(g)?'soft':/firm/i.test(g)?'fast':'good';
  return mwSay('ground',MW_GROUND[k],{going:g});
}

// One thing worth knowing about each track. A word before the bar says which races
// it's true of: aw, chase, jumps, or mile (the all weather up to a mile).
const MW_TRACK={
  aintree:'Aintree is flat, fast and left-handed, and the run-in from the last goes on a while.',ascot:'Ascot climbs all the way up the straight, so they need to get home.',
  ayr:'Ayr is one of the fairer tracks in the country, wide and left-handed.',bangor:'Bangor is all turns, so a handy pitch helps.',bath:'Bath sits high on a hill and has no watering, and the straight climbs.',
  beverley:'Beverley has a stiff uphill finish that catches out the ones who go too soon.',brighton:'Brighton goes downhill, uphill and round the bend, and not every horse likes it.',carlisle:'Carlisle is undulating with a long, stiff pull to the line.',
  cartmel:'Cartmel is tight and quirky, with one of the longest run-ins of all.',catterick:'Catterick is sharp and downhill, so a slow start is hard to make up.',cheltenham:'Cheltenham’s hill has changed more results than any jockey.',
  chelmsford:'Chelmsford is a wide oval with sweeping bends, so there’s time to make a move.',chepstow:'Chepstow’s long straight goes up and down like a rollercoaster.',chester:'Chester is on the turn almost all the way, so look at the draw first.',
  doncaster:'Doncaster is big, flat and fair, with a long straight and few excuses.',epsom:'Epsom’s hill and camber ask questions no other track does.',exeter:'Exeter is high, undulating and a proper test of jumping and stamina.',
  fakenham:'Fakenham is small and sharp, and front-runners love it.','ffos las':'Ffos Las is wide, flat and galloping, so the best horse usually gets its chance.',fontwell:'chase|Fontwell’s chase course is a figure of eight, and some horses never work it out.',
  goodwood:'Goodwood is beautiful, downhill and full of hard-luck stories.',hamilton:'Hamilton dips and then climbs hard to the line.',haydock:'Haydock is flat and left-handed, and when it’s wet it’s hard work.',
  hereford:'Hereford is almost a square, sharp and right-handed.',hexham:'Hexham climbs steeply to the finish, and tired horses show it.',huntingdon:'Huntingdon is flat and fast, and suits a horse who travels.',
  kelso:'Kelso has a long run-in for a small track, so don’t cheer too early.',kempton:'Kempton is flat, right-handed and rewards speed.',leicester:'Leicester’s last few furlongs climb, so stamina matters.',
  lingfield:'aw|Lingfield’s all weather track turns downhill for home, and races change shape fast there.',ludlow:'Ludlow is sharp and fast, and crosses a few roads on the way round.',  'market rasen':'jumps|Market Rasen is tight and right-handed, so jumping fluently is worth lengths.',musselburgh:'Musselburgh is sharp and flat by the sea, and being up with the pace helps.',newbury:'Newbury is wide and galloping, and good horses tend to win there.',
  newcastle:'mile|Newcastle’s straight mile gives them all a clear run and nowhere to hide.',newmarket:'Newmarket is wide open, and it’s easy to end up in the wrong group.','newton abbot':'Newton Abbot is flat and tight with a short run-in, so be near the front.',
  nottingham:'Nottingham is flat, fair and left-handed.',perth:'Perth is flat and right-handed, and good jumping is rewarded.',plumpton:'Plumpton is tiny, twisty and downhill, and some horses love nowhere else.',pontefract:'Pontefract’s last three furlongs are all uphill.',
  redcar:'Redcar is dead flat with a long straight mile.',ripon:'Ripon has ripples in the straight that can unbalance a big horse.',salisbury:'Salisbury climbs for most of the last half mile.',sandown:'chase|Sandown’s railway fences come in a hurry, and then there’s the hill.',
  sedgefield:'Sedgefield is undulating with sharp bends and a dip before the finish.',southwell:'Southwell suits a horse who can sit handy and keep galloping.',stratford:'Stratford is flat, tight and quick.',taunton:'Taunton is sharp and right-handed, so a good position is half the battle.',
  thirsk:'Thirsk is flat and sharp, and quick starters do well.',uttoxeter:'Uttoxeter has long easy bends, and staying races there find out the doubtful ones.',warwick:'chase|Warwick’s back straight fences come thick and fast, so a good jumper gains ground.',
  wetherby:'chase|Wetherby’s fences are big and fair, so jumping counts.',wincanton:'chase|Wincanton is right-handed and quick, with the last fences coming fast.',windsor:'Windsor is a figure of eight, so they’re always on the turn.',wolverhampton:'Wolverhampton is tight, so a wide draw can cost you.',
  worcester:'Worcester is flat with long straights, and few excuses.',yarmouth:'Yarmouth is flat, straight and close enough to the sea to feel the wind.',york:'York is wide, flat and quick, and good horses win there.',
  ballinrobe:'Ballinrobe is tight and undulating.',bellewstown:'Bellewstown sits on a hill, and it’s sharp all the way.',clonmel:'Clonmel climbs and falls, and it finds out the ones who don’t stay.',cork:'Cork is flat and galloping, so it’s a fair test.',
  curragh:'The Curragh is wide with a stiff uphill finish.','down royal':'Down Royal is square and right-handed, with room to gallop.',downpatrick:'Downpatrick is the switchback of Irish racing, and it takes some getting used to.',dundalk:'Dundalk is Ireland’s all weather track, a wide oval with a fair straight.',
  fairyhouse:'Fairyhouse is a big, galloping right-handed track.',galway:'chase|Galway’s last fences come close together, and then it’s all uphill.','gowran park':'Gowran Park is undulating with a stiff finish.',killarney:'Killarney is flat, and the best view in racing.',
  kilbeggan:'Kilbeggan is tight and undulating, and jumping only.',laytown:'Laytown is run on the beach, once a year.',leopardstown:'Leopardstown is left-handed with a climb to the line, and it takes a proper horse.',limerick:'Limerick is undulating and right-handed, and it can be a slog in winter.',
  listowel:'Listowel is flat and tight, and the ground often tells.',naas:'Naas climbs all the way up the straight.',navan:'Navan’s uphill finish is as tough as any in Ireland.',punchestown:'jumps|Punchestown is a big right-handed track that rewards bold jumping.',
  roscommon:'Roscommon is right-handed with a climb to the finish.',sligo:'Sligo is small, sharp and climbs to the line.',thurles:'Thurles drains so well that it often races when others can’t.',tipperary:'Tipperary is flat and sharp.',tramore:'Tramore is tiny, twisty and hilly, and it has its specialists.',wexford:'Wexford is tight and undulating.'};
function mwTrack(course,d,f){
  const k=_rcValNormCourse(course).replace(/^the /,'').replace(/-/g,' ').replace(/ (city|park|on dee)$/,function(m){return m===' park'?m:'';}).trim();
  const s=(MW_TRACK[k]||MW_TRACK[k.replace(/ (park|bridge|down|downs)$/,'')]||'').split('|');
  if(s.length<2)return s[0];
  return{aw:d==='aw',chase:d==='chase',jumps:d==='chase'||d==='hurdle',mile:d==='aw'&&f<=8}[s[0]]?s[1]:'';
}

// An angle: {won} from {n} {at}, prices {said}. good or not
const MW_GOOD=['You’re {won} from {n} {at}, when the prices said {said}.','{won} winners from {n} {at}. The prices expected {said}.','Your own record says yes: {won} from {n} {at}, against the {said} you’d expect.','You read these well. It’s {won} from {n} {at}, and {said} was par.'];
const MW_BAD=['You’re {won} from {n} {at}, when the prices said {said}. What makes this one different?','A word of warning: {won} from {n} {at}, when {said} was par.','{won} from {n} {at} isn’t great. The prices expected {said}, so go in with your eyes open.','This is where it’s gone wrong before: {won} from {n} {at}, against {said} expected.'];
const MW_ASK={
  many:['{N} is a lot to weigh up. Knock them out two at a time and see who’s left.','Don’t stare at {n} names. Take them two at a time.','Somebody has to win it. Two at a time, who’s left standing?'],
  few:['Only {n} to get through. Who comes out on top?','{N} runners won’t take you long. Who’s your one?','Two minutes, {n} horses, one answer.'],
  some:['Take them two at a time and see who you land on.','Forget the favourite for a minute. Who would you pick?','Before you look at a price, who do you like?']};

// How it's going lately, for a record that's still young
const MW_FORM={
  hot:['{W} of the last five have won. That’s a hot streak.','You’re on a run here: {won} of your last five.','Right time, right place. {W} winners from the last five.','While it’s hot, it’s hot: {won} of the last five.'],
  going:['You’ve got a feel for it at the moment.','It’s going your way right now.','The timing’s been good lately.','You’re seeing these well just now.'],
  cold:['None of the last five have won, so it may be one to sit out.','It’s gone quiet: nothing from the last five.','The last five all got beaten. No harm in waiting.'],
  early:['It’s {n} bets so far, so there’s more to learn.','Early days, but worth watching.','Only {n} bets in. Let’s see how it goes.']};

// What to use it for
const MW_MODE={
  real:{t:'Worth a real look',s:['Your own record holds up here. If the price isn’t right, though, leave it alone.','You’ve earned an opinion on this one. Make the price earn your money.','This is your sort of race. Know why you’re backing it, or don’t.']},
  league:{t:'One for the league',s:['Big field, big prices. Save it for your league, not your bank.','Take a swing with a league pick. It costs you nothing but pride.','Hard to be sure of anything here, so make it a league pick and annoy your mates.']},
  practice:{t:'Knockout practice',s:['No bet needed. See how you pick when nothing’s riding on it.','Not enough to go on for a bet, so practise for free.','Pick one, write nothing down but the name, and see what it teaches you.']}};

const MW_STAT={
  jockeyN:['{who} rides {n}{where}','{N} rides for {who}{where}','Busy day for {who}: {n}{where}'],trainerN:['{who} runs {n}{where}','{N} runners for {who}{where}','{who} means business with {n}{where}'],
  courseGood:['{who} has been good to you','You like it at {who}','Back to {who}, where you do well'],courseBad:['{who} hasn’t been kind','{who} owes you one','Tread carefully at {who}'],
  bad:['Go steady {who}','Think twice {who}','Your weak spot: {who}'],
  quiet:['Quiet day for your tracker','Your horses have the day off','Nothing of yours out today']};
