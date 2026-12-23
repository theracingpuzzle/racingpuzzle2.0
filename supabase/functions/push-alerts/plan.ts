// Decides which alerts are due. No network or database here, so it can be tested.
//  - Morning, 8am to noon: your horses running today, and any league needing a pick.
//  - Up to 30 minutes before a race: a horse you track, backed or picked is in it.
// The model's own bets never cause an alert.
export type Race = { course: string; time: string; mins: number; horses: string[]; pickable: boolean };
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

const words = (a: string[]) => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

export function plan(d: { now: Date; races: Race[]; users: string[]; horses: Row[]; bets: Row[]; members: Row[]; leagues: Row[]; picks: Row[] }): Alert[] {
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
