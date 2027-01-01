// ── Guide, new design (body.ui-new) ── pages inside #nu-prof (profile-nu.js).
// Every line here describes something the app does today: change it with the app.
// The old Guide (help.js) still serves ?ui=old.
const _GD = [
  { id: 'start', name: 'New here? Start with this', sub: 'Track a horse, rate it, back it, review it.', title: 'Start here',
    say: 'Racing Puzzle helps you remember what you thought about a horse, and shows whether it’s making you money.',
    steps: [
      ['Set your banks', 'Go to Settings from your profile. Put in what you’re starting with, real or pretend, and your profit is worked out from there.'],
      ['Track a few horses', 'Tap Track on a result, or open a horse on its racecard and tap Track this horse. Three to five is plenty to start.'],
      ['Check Today', 'Horses you track show up on the day they run.'],
      ['Log your bets', 'Open a horse on its racecard and tap Log a bet. Use the virtual bank if you’re only testing.'],
      ['Write a review', 'After a horse runs, tap how it went and what you saw. It’s there next time it turns up.'],
    ], go: ['Open today’s races', 'races'] },
  { id: 'today', name: 'Today', sub: 'What’s running and what needs doing',
    say: 'Your page for the day: your horses, your bets and your league picks.',
    steps: [
      ['See which of yours run', 'Each one says if the going, trip or class suits it, from what you’ve put on its page.'],
      ['Compare the ratings', 'Your rating sits next to the official one, so you can see where you disagree.'],
      ['Keep up with your bets', 'Bets waiting for a result stay here until they’re settled.'],
      ['Turn alerts on', 'On an iPhone, add Racing Puzzle to your Home Screen first and open it from there: alerts don’t work in Safari. Then turn them on in Settings.'],
    ], go: ['Open Today', 'today'] },
  { id: 'races', name: 'Races', sub: 'Racecards, knockouts and results',
    say: 'Today’s racecards, results as they come in, and the last two weeks to look back on.',
    steps: [
      ['Pick a course', 'All lists every race in time order. Tap a course to go through its card.'],
      ['Open a horse', 'Tap a runner to rate it, log a bet or make it your league pick.'],
      ['Read the form', 'Its last few finishes, newest on the right. 0 is tenth or worse, P pulled up, F fell and U unseated. A dash is a new season, a slash a season missed.'],
      ['Play a knockout', 'Two horses at a time. Keep the one you like until there’s a winner. In a big field you can cut it first: keep or pass on each horse, then the ones you kept play off. It’s saved in Stats, under My picks.'],
      ['Know the prices', 'Prices in grey are forecasts, made before the betting opens. Check your bookmaker for the real one.'],
      ['Check the results', 'Tap Show results for today’s, or Yesterday to go back. Yours turn yellow if you had a bet or a league pick on them.'],
    ], go: ['Open Races', 'races'] },
  { id: 'leagues', name: 'Leagues', sub: 'Pick against your friends',
    say: 'Pick horses against your friends. No real money changes hands.',
    steps: [
      ['Start or join one', 'Start your own and share its invite code, or type in the code a friend sent you.'],
      ['Make your pick', 'Pick from inside the league, or open a horse on its racecard and tap League pick.'],
      ['Know how it’s scored', 'Some leagues count winners. Others put a pretend £1 on every pick, so bigger prices win you more.'],
      ['Put the price in', 'A £1 league needs the price of your pick. You can add it later.'],
      ['See how it’s going', 'Today has everyone’s picks, Table has the order, and Results has a card for each day. Tap a player for their record against you.'],
      ['Wear your silks', 'Design your own colours and they show beside your name in every league. Tap Your silks on the Leagues page.'],
    ], go: ['Open Leagues', 'leagues'] },
  { id: 'tracker', name: 'Tracker', sub: 'The horses you’re following',
    say: 'A page for every horse you want to follow, so you know what you thought last time.',
    steps: [
      ['Track a horse', 'Tap Track on a result or a racecard, or Add a horse here. It finds the last run for you. Tap why, and add a line on what you saw.'],
      ['Add to its card', 'On a horse’s page, tap Add for a run, a rating, its target or something you’ve heard.'],
      ['Say when you’d back it', 'Set the mark, ground, trip and price you want under Back it when. On the day, Today shows how much of it the race meets.'],
      ['Give it your rating', 'The gap between your rating and the official one is your edge.'],
      ['Active, Resting or Let go', 'Tap the word in the corner of a horse’s card to change it. An active horse rests by itself once it’s been off for two months, and comes back when it’s declared to run.'],
      ['Write a review', 'Runs you haven’t reviewed are listed at the top. Tap how it ran, pick something you saw and change your rating.'],
    ], go: ['Open Tracker', 'tracker'] },
  { id: 'stats', name: 'Stats', sub: 'What’s making you money',
    say: 'What your bets add up to, and where the profit comes from.',
    steps: [
      ['Choose what to look at', 'Switch between real money, virtual and the horses you picked, then see a month or everything.'],
      ['Find what works', 'Split your profit by source, track, jockey, trainer, odds, bet type or how sure you were.'],
      ['Don’t trust small numbers', 'The white line on a bar is how many winners the prices expected. Under 10 bets is too few to judge.'],
      ['Fill in the gaps', 'If a bet is missing its odds or source, Stats tells you. Tap it to put that right.'],
    ], go: ['Open Stats', 'stats'] },
  { id: 'betting', name: 'Betting', sub: 'Real and virtual banks, stakes, each way',
    say: 'Racing Puzzle keeps the record. You still place the bet with your bookmaker.',
    steps: [
      ['Real or virtual', 'Real is money you’ve bet. Virtual is pretend, for testing an idea before you risk anything. They’re kept apart.'],
      ['Work out your stake', 'Set what one point is worth in Settings. The surer you are, the more points it suggests.'],
      ['Betting each way', 'It’s two bets, one to win and one to place. £5 each way costs £10, so type £10 as your stake.'],
      ['Getting it settled', 'Open the app on the day and bets settle from the results. Each way places are worked out from the number of runners, so check them against your bookmaker.'],
      ['Settling it yourself', 'For an older bet, find it in Stats, tap it and choose how it did.'],
    ], go: ['See your bets', 'stats'] },
  { id: 'coach', name: 'Coach', sub: 'What it looks at before it answers',
    say: 'Coach is AI. It looks at how you bet and tells you straight. It isn’t a tipster.',
    steps: [
      ['What it looks at', 'Your banks, your results, your last few bets, the horses you track, your race reviews and today’s racing.'],
      ['Who sees it', 'Those details go to Claude, the AI that writes the answers, each time you ask.'],
      ['Ten questions a day', 'The count starts again at midnight. A question that fails doesn’t use one up.'],
      ['Take it as one opinion', 'It can get things wrong. Check anything that matters before you act on it.'],
    ], go: ['Open Coach', 'coach'] },
];
let _gdOn = 1;

_PF_PAGES.guide = function() {
  return _pfHead('Guide')
    + '<button class="nu-gd-start" onclick="_gdOpen(0)"><strong>' + _GD[0].name + '</strong><span>' + _GD[0].sub + '</span></button>'
    + '<div class="nu-pf-rows nu-pf-menu">' + _GD.slice(1).map(function(g, i) { return g.id === 'coach' && !canCoach() ? '' : _pfRow(g.name, '_gdOpen(' + (i + 1) + ')', '', g.sub); }).join('') + '</div>';
};
_PF_PAGES.topic = function() {
  const g = _GD[_gdOn], to = g.go[1];
  const turn = function(i, word) { return i < 0 || !_GD[i] || (_GD[i].id === 'coach' && !canCoach()) ? '<span></span>' : '<button class="nu-pf-link" onclick="_gdOpen(' + i + ')">' + word + ': ' + (_GD[i].title || _GD[i].name) + '</button>'; };
  return _pfHead(g.title || g.name) + '<p class="nu-gd-say">' + g.say + '</p>'
    + '<ol class="nu-gd-steps">' + g.steps.map(function(s) { return '<li><strong>' + s[0] + '</strong><span>' + s[1] + '</span></li>'; }).join('') + '</ol>'
    + '<button class="nu-btn nu-btn-solid-accent" onclick="' + (to === 'coach' ? "_pfGo('coach')" : "_pfThen(function(){navTo('" + to + "')})") + '">' + g.go[0] + '</button>'
    + '<div class="nu-gd-turn">' + turn(_gdOn - 1, 'Before') + turn(_gdOn + 1, 'Next') + '</div>';
};
function _gdOpen(i) { _gdOn = i; _pfGo('topic'); }
