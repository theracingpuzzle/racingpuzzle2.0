// Decides which alerts are due. No network or database here, so it can be tested.
//  - Morning, 8am to noon: your horses running today, and any league needing a pick.
//  - Up to 30 minutes before a race: a horse you track, backed or picked is in it.
//  - After the race, for up to 3 hours: how a horse you track, backed or picked got on.
// The model's own bets never cause an alert.
export type Race = { course: string; time: string; mins: number; horses: string[]; pickable: boolean };
export type Result = { course: string; mins: number | null; ran: { horse: string; pos: string; sp: string }[] };
export type Alert = { id: string; user_id: string; title: string; body: string; tag: string; go: string; ttl: number };
type Row = Record<string, any>;

export function london(now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, mins: +p.hour * 60 + +p.minute, dow: p.weekday.toLowerCase().slice(0, 3) };
}
export const horseKey = (s: unknown) => String(s ?? "").replace(/\s*\([A-Z]{2,3}\)\s*$/, "").replace(/[’‘`]/g, "'").trim().toLowerCase();
const horseName = (s: unknown) => String(s ?? "").replace(/\s*\([A-Z]{2,3}\)\s*$/, "").trim();
const clock = (m: number) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

// The feed prints 2:50 for 14:50. The full date settles it when the two agree;
// otherwise anything before 9:30 is the afternoon. Same rule as raceTo24 in state.js.
function offMins(r: Row): number | null {
  const p = String(r.off || r.off_time || "").trim().match(/^(\d{1,2})[:.](\d{2})/);
  if (!p) return null;
  let m = +p[1] * 60 + +p[2];
  const at = new Date(r.off_dt || NaN);
  if (!isNaN(+at)) { const uk = london(at).mins; if (uk % 720 === m % 720) return uk; }
  if (m < 570 && !/^0\d/.test(p[1]) && !/sha.tin/i.test(r.course || "")) m += 720;
  return m;
}
const out = (h: Row) => !!h.non_runner || /^(nr|non[-_ ]runner)$/i.test(String(h.number ?? "")) || /^(nr|non[-_ ]runner)$/i.test(String(h.status ?? "")) || /^non[-_ ]runner$/i.test(String(h.jockey ?? ""));
export function tidyCards(list: Row[]): Race[] {
  const races: Race[] = [];
  for (const r of list || []) {
    const mins = offMins(r);
    if (mins === null || r.race_status === "abandoned") continue;
    races.push({ course: String(r.course || "").trim(), time: clock(mins), mins, pickable: !r.region || /^(gb|ire)$/i.test(r.region), horses: (r.runners || []).filter((h: Row) => !out(h)).map((h: Row) => horseName(h.horse)) });
  }
  return races.sort((a, b) => a.mins - b.mins);
}

// Races with a result in: at least one horse has a finishing position
export function tidyResults(list: Row[]): Result[] {
  return (list || []).map((r) => ({
    course: String(r.course || "").trim(), mins: offMins(r),
    ran: (r.runners || r.horses || []).map((h: Row) => ({ horse: horseName(h.horse || h.name), pos: String(h.position ?? h.place ?? "").trim().toUpperCase(), sp: String(h.sp ?? h.starting_price ?? "").trim() })),
  })).filter((r) => r.ran.some((h) => /^\d+$/.test(h.pos)));
}
const course = (c: string) => c.toLowerCase().replace(/\s*\([^)]*\)\s*$/, "").trim();
// Matched on the horses, never the race name: a meeting can use one name twice
function resultFor(r: Race, results: Result[]): Result | undefined {
  const card = new Set(r.horses.map(horseKey));
  return results.find((x) => course(x.course) === course(r.course) && x.ran.filter((h) => card.has(horseKey(h.horse))).length * 2 > x.ran.length);
}
const FATE: Record<string, string> = { PU: "was pulled up", P: "was pulled up", F: "fell", UR: "unseated its rider", U: "unseated its rider", BD: "was brought down", B: "was brought down", RO: "ran out", SU: "slipped up", S: "slipped up", CO: "was carried out", C: "was carried out", REF: "refused", R: "refused", RR: "refused to race", LFT: "was left at the start", L: "was left at the start", DSQ: "was disqualified", D: "was disqualified", DNF: "didn’t finish" };
function fate(pos: string): string {
  if (!/^\d+$/.test(pos)) return FATE[pos] || "";
  const n = +pos, e = n % 100;
  return n === 1 ? "won" : `was ${n}${e > 10 && e < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
}
const WAIT = 180; // minutes after the off to keep looking for a result

const words = (a: string[]) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

export function plan(d: { now: Date; races: Race[]; users: string[]; horses: Row[]; bets: Row[]; members: Row[]; leagues: Row[]; picks: Row[]; results?: Result[] }): Alert[] {
  const t = london(d.now), alerts: Alert[] = [], today = (x: Row, k: string) => String(x[k]).slice(0, 10) === t.date;
  for (const u of d.users) {
    const mine = (l: Row[]) => l.filter((x) => x.user_id === u);
    const tracked = new Set(mine(d.horses).map((x) => horseKey(x.horse)));
    const backed = new Set(mine(d.bets).filter((b) => today(b, "bet_date") && !b.shortlister_race_id && (b.result ?? "pending") === "pending").map((b) => horseKey(b.horse)));
    const picks = mine(d.picks), picked = new Set(picks.filter((p) => today(p, "pick_date")).map((p) => horseKey(p.horse)));
    const yours = d.races.map((r) => ({ r, h: r.horses.filter((h) => { const k = horseKey(h); return tracked.has(k) || backed.has(k) || picked.has(k); }) })).filter((x) => x.h.length);
    const id = (kind: string) => `a-${kind}-${t.date}-${u.slice(-12)}`;

    if (t.mins >= 480 && t.mins < 720) {
      const run = yours.flatMap(({ r, h }) => r.mins > t.mins ? h.filter((x) => tracked.has(horseKey(x))).map((x) => `${r.time} ${x}, ${r.course}`) : []);
      const last = d.races.filter((r) => r.pickable && r.mins > t.mins); // league picks are British and Irish only
      const need = !last.length ? [] : mine(d.members).map((m) => ({ m, l: d.leagues.find((l) => l.id === m.league_id) })).filter(({ m, l }) => {
        if (!l || (l.end_date && l.end_date < t.date) || (l.pick_days && !l.pick_days.split(",").includes(t.dow))) return false;
        const theirs = picks.filter((p) => p.league_id === l.id);
        if (theirs.some((p) => today(p, "pick_date"))) return false;
        // Stop asking once someone hasn't played for a fortnight
        const since = london(new Date(+d.now - 14 * 86400000)).date;
        return theirs.some((p) => String(p.pick_date) >= since) || String(m.joined_at || "").slice(0, 10) >= since;
      }).map(({ l }) => l!.name);
      const pick = need.length ? `No pick yet in ${need.length > 2 ? need.length + " leagues" : words(need)}.` : "";
      if (run.length) {
        alerts.push({ id: id("morning"), user_id: u, tag: "rp-morning", go: `?go=today&d=${t.date}`, ttl: 4 * 3600,
          title: run.length === 1 ? "One of your horses runs today" : `${run.length} of your horses run today`,
          body: [...run.slice(0, 5), run.length > 5 ? `and ${run.length - 5} more` : "", pick].filter(Boolean).join("\n") });
      } else if (pick) {
        alerts.push({ id: id("morning"), user_id: u, tag: "rp-morning", go: `?go=leagues&d=${t.date}`, ttl: 4 * 3600,
          title: "Time to make your pick", body: `${pick} The next race is at ${last[0].time}.` });
      }
    }

    // A bet the app has already settled still counts here
    const bet = new Set(mine(d.bets).filter((b) => today(b, "bet_date") && !b.shortlister_race_id && !/^(void|nr)$/.test(b.result ?? "")).map((b) => horseKey(b.horse)));
    for (const { key, r, h } of ranFor(d, u, t)) {
      const res = d.results && resultFor(r, d.results);
      if (!res) continue;
      const did = h.map((x) => ({ x, f: res.ran.find((y) => horseKey(y.horse) === horseKey(x)) })).filter((y) => y.f && fate(y.f.pos))
        .sort((a, b) => (+a.f!.pos || 99) - (+b.f!.pos || 99)).map(({ x, f }) => ({ x, k: horseKey(x), did: fate(f!.pos), sp: f!.sp }));
      if (!did.length) continue; // not in the result: a non-runner, or it isn't complete yet
      const one = did.length === 1 ? did[0] : null, mineToo = (s: Set<string>, what: string) => {
        const l = did.filter((y) => s.has(y.k)).map((y) => y.x);
        return !l.length ? "" : one ? `You’d ${what} it.` : `You’d ${what} ${words(l)}.`;
      };
      alerts.push({ id: `${id("ran")}-${key}`, user_id: u, tag: `rp-ran-${key}`,
        go: `?go=race&d=${t.date}&course=${encodeURIComponent(r.course)}&time=${encodeURIComponent(r.time)}`, ttl: 4 * 3600,
        title: one ? `${one.x} ${one.did}` : `${words(did.slice(0, 2).map((y) => `${y.x} ${y.did}`))}`,
        body: [`${r.time} ${r.course}${one && /\d/.test(one.sp) ? `, at ${one.sp}` : ""}.`, did.length > 2 ? words(did.slice(2).map((y) => `${y.x} ${y.did}`)) + "." : "", mineToo(bet, "backed"), mineToo(picked, "picked")].filter(Boolean).join(" ") });
    }

    for (const { r, h } of yours) {
      const left = r.mins - t.mins;
      if (left <= 0 || left > 30) continue;
      const bet = h.filter((x) => backed.has(horseKey(x)));
      alerts.push({ id: `${id("soon")}-${(r.course + r.time).toLowerCase().replace(/[^a-z0-9]/g, "")}`, user_id: u,
        tag: `rp-soon-${(r.course + r.time).toLowerCase().replace(/[^a-z0-9]/g, "")}`,
        go: `?go=race&d=${t.date}&course=${encodeURIComponent(r.course)}&time=${encodeURIComponent(r.time)}`, ttl: left * 60,
        title: h.length === 1 ? `${h[0]} runs at ${r.time}` : `${h.length} of yours in the ${r.time}`,
        body: [h.length > 1 ? words(h) + "." : "", `${r.course}, off in ${left} minute${left === 1 ? "" : "s"}.`, bet.length ? (h.length === 1 ? "You’ve backed it." : `You’ve backed ${words(bet)}.`) : ""].filter(Boolean).join(" ") });
    }
  }
  return alerts;
}

const raceKey = (r: Race) => (r.course + r.time).toLowerCase().replace(/[^a-z0-9]/g, "");
// Races that have gone off in the last 3 hours with one of this person's horses in
function ranFor(d: { races: Race[]; horses: Row[]; bets: Row[]; picks: Row[] }, u: string, t: { date: string; mins: number }) {
  const own = (l: Row[], k: string) => l.filter((x) => x.user_id === u && (!k || String(x[k]).slice(0, 10) === t.date));
  const keys = new Set([...own(d.horses, ""), ...own(d.bets, "bet_date").filter((b) => !b.shortlister_race_id && !/^(void|nr)$/.test(b.result ?? "")), ...own(d.picks, "pick_date")].map((x) => horseKey(x.horse)));
  return d.races.filter((r) => r.mins < t.mins && t.mins - r.mins <= WAIT).map((r) => ({ r, key: raceKey(r), h: r.horses.filter((h) => keys.has(horseKey(h))) })).filter((x) => x.h.length);
}
// Whether anyone is still owed a result, so the feed is only read when it's needed
export function owed(d: { now: Date; races: Race[]; users: string[]; horses: Row[]; bets: Row[]; picks: Row[] }, sent: Set<string>): boolean {
  const t = london(d.now);
  return d.users.some((u) => ranFor(d, u, t).some((x) => !sent.has(`a-ran-${t.date}-${u.slice(-12)}-${x.key}`)));
}

// ── Knockout and shortlist picks (table race_picks) ──
// Starting price as decimal odds: "5/1F", "Evens", "11/4J", "6.0"
export function decimal(sp: string): number | null {
  const f = sp.match(/^(\d+)\/(\d+)/);
  const n = f ? 1 + +f[1] / +f[2] : /^(evens|evs|evn)/i.test(sp) ? 2 : /^\d+(\.\d+)?$/.test(sp) ? +sp : 0;
  return n > 1 && isFinite(n) ? Math.round(n * 100) / 100 : null;
}
// Which picks are waiting on a race that has gone off. After 3 hours, only try once an hour.
export function picksDue(rows: Row[], now: Date): Row[] {
  const t = london(now), mins = (r: Row) => +r.race_time.slice(0, 2) * 60 + +r.race_time.slice(3);
  return rows.filter((r) => String(r.race_date).slice(0, 10) === t.date && mins(r) < t.mins && (t.mins - mins(r) <= WAIT || t.mins % 60 < 5));
}
// What to write for one pick, or null to keep waiting
export function settlePick(p: Row, results: Result[]): Row | null {
  const names = new Set<string>(p.horses.map(horseKey)), at = +p.race_time.slice(0, 2) * 60 + +p.race_time.slice(3);
  const there = results.filter((x) => course(x.course) === course(p.course));
  const res = there.find((x) => x.ran.some((h) => names.has(horseKey(h.horse)))) || there.find((x) => x.mins === at);
  if (!res) return null;
  const first = res.ran.filter((h) => h.pos === "1");
  if (!first.length) return null;
  const mine = res.ran.filter((h) => names.has(horseKey(h.horse)) && !/^NR$/.test(h.pos));
  if (!mine.length) return { status: "void" }; // the race was run without it
  const field = res.ran.filter((h) => h.pos && h.pos !== "NR").length;
  const won = mine.some((h) => h.pos === "1"), out: Row = { status: "done", won, winner: first[0].horse.slice(0, 120), field };
  if (p.horses.length > 1) return out;
  if (!mine[0].pos) return null; // not complete yet
  out.position = mine[0].pos.slice(0, 10);
  const dec = p.odds == null ? decimal(mine[0].sp) : null;
  if (dec) { out.odds = dec; out.odds_display = mine[0].sp.slice(0, 20); }
  return out;
}

// ── League picks (table league_picks) ──
// Their times come as "2:30", "6.30" or "14:30"
function pickMins(p: Row): number | null { return offMins({ off: p.race_time, course: p.course }); }
export function leagueDue(rows: Row[], now: Date): Row[] {
  const t = london(now);
  return rows.filter((p) => {
    const m = pickMins(p);
    return String(p.pick_date).slice(0, 10) === t.date && m !== null && m < t.mins && (t.mins - m <= WAIT || t.mins % 60 < 5);
  });
}
// What to write, or null to keep waiting. A pick with no price gets the starting price.
export function settleLeaguePick(p: Row, results: Result[]): Row | null {
  const s = settlePick({ horses: [p.horse], course: String(p.course || ""), race_time: clock(pickMins(p)!), odds: p.odds }, results);
  if (!s) return null;
  if (s.status === "void") return { result: "void", returns: 0 };
  const price = +(p.odds ?? s.odds ?? 0);
  return { result: s.won ? "win" : "loss", returns: s.won ? price : 0, ...(s.odds ? { odds: s.odds, odds_display: s.odds_display } : {}) };
}
export function leagueNews(name: string, horse: string, change: Row, scoring: string): string {
  const up = change.returns - 1;
  return change.result === "void" ? `${name}'s pick ${horse} didn't run`
    : change.result === "win" ? `${name}'s pick ${horse} WON${scoring !== "wins" && up > 0 ? ` · +£${up.toFixed(2)}` : ""}` : `${name}'s pick ${horse} lost`;
}
