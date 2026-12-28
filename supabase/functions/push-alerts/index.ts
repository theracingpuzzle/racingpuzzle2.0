import { createClient } from "jsr:@supabase/supabase-js@2";
import { type Device, newKey, publicKey, send } from "./webpush.ts";
import { type Alert, leagueDue, leagueNews, london, owed, picksDue, plan, type Race, type Result, settleLeaguePick, settlePick, tidyCards, tidyResults } from "./plan.ts";

// Sends alerts to phones with the app closed, marks Knockout and shortlist picks
// (table race_picks) and settles league picks. Run every 5 minutes by pg_cron.
//   (cron key)          work out what's due and send it
//   {action:"key"}      signed in: the public key a phone needs to sign up, or null
//                       if this account isn't in push_allowed
//   {action:"test"}     signed in: a test to your own phones, 12 seconds later
// The signing key is made here once and kept in Supabase Vault. Never put it, or
// the cron key, in this file: the repo is public. Deployed with verify_jwt:false
// because it does its own checks below.
const PROXY = "https://racing-proxy.theracingpuzzle.workers.dev";
const SITE = "https://theracingpuzzle.github.io";
const SECRET_KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, prefer",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET_KEY);

async function must<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}
async function all(make: (from: number, to: number) => PromiseLike<{ data: any; error: any }>): Promise<any[]> {
  const rows: any[] = [];
  for (let i = 0; ; i += 1000) {
    const page = await must(make(i, i + 999)) || [];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}
async function signingKey(): Promise<string> {
  return await must(db.rpc("push_vapid_get")) || await must(db.rpc("push_vapid_init", { p_key: await newKey() }));
}
async function deliver(devices: Device[], a: Pick<Alert, "title" | "body" | "tag" | "go" | "ttl">, key: string) {
  const tally: Record<string, number> = {};
  await Promise.all(devices.map(async (d) => {
    let status = 0;
    try { status = await send(d, { title: a.title, body: a.body, tag: a.tag, go: a.go }, a.ttl, key, SITE); } catch (e) { console.error("send", String(e)); }
    if (status === 404 || status === 410) await db.from("push_devices").delete().eq("endpoint", d.endpoint);
    else if (status !== 201) console.error("push service said", status, new URL(d.endpoint).host);
    tally[status] = (tally[status] || 0) + 1;
  }));
  return tally;
}
async function feed(endpoint: string, params: Record<string, unknown> = {}): Promise<any> {
  const resp = await fetch(PROXY, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "racing", endpoint, params }) });
  if (!resp.ok) throw new Error(`feed ${resp.status}`);
  return await resp.json();
}
async function todaysResults(date: string): Promise<Result[]> {
  try {
    const rows: any[] = [];
    for (let skip = 0; skip < 500; skip += 100) {
      const page = (await feed("results/today/free", { limit: 100, skip })).results || [];
      rows.push(...page);
      if (page.length < 100) break;
    }
    return tidyResults(rows.filter((r) => !r.date || String(r.date).slice(0, 10) === date));
  } catch (e) {
    console.error("results", String(e));
    return [];
  }
}
async function todaysRaces(date: string): Promise<Race[]> {
  const kept: any = await must(db.from("push_cards").select("fetched_at,races").eq("day", date).maybeSingle());
  if (kept && Date.now() - +new Date(kept.fetched_at) < 28 * 60000) return kept.races;
  try {
    const data = await feed("racecards/free");
    const races = tidyCards((data.racecards || []).filter((r: any) => !r.date || String(r.date).slice(0, 10) === date));
    if (!races.length) throw new Error("feed had no races for today");
    await must(db.from("push_cards").upsert({ day: date, fetched_at: new Date().toISOString(), races }));
    await db.from("push_cards").delete().lt("day", date);
    return races;
  } catch (e) {
    console.error("cards", String(e));
    return kept?.races || [];
  }
}

async function allowedUsers(): Promise<string[]> {
  return ((await must(db.from("push_allowed").select("user_id"))) as any[] || []).map((r) => r.user_id);
}

// Everyone's picks, whether or not they have alerts on
async function markPicks(now: Date, results: () => Promise<Result[]>) {
  const today = london(now).date;
  await must(db.from("race_picks").update({ status: "none" }).eq("status", "pending").lt("race_date", today));
  const waiting = picksDue(await all((a, b) => db.from("race_picks").select("user_id,id,race_date,course,race_time,horses,odds").eq("status", "pending").eq("race_date", today).order("user_id").order("id").range(a, b)), now);
  if (!waiting.length) return 0;
  const res = await results();
  let marked = 0;
  for (const p of waiting) {
    const change = settlePick(p, res);
    if (!change) continue;
    await must(db.from("race_picks").update(change).eq("user_id", p.user_id).eq("id", p.id).eq("status", "pending"));
    marked++;
  }
  return marked;
}

// Every league pick, the model's too: its own job skips one that didn't finish
async function settleLeagues(now: Date, results: () => Promise<Result[]>) {
  const waiting = leagueDue(await all((a, b) => db.from("league_picks").select("id,league_id,user_id,pick_date,horse,course,race_time,odds").eq("result", "pending").eq("pick_date", london(now).date).order("id").range(a, b)), now);
  if (!waiting.length) return 0;
  const res = await results();
  let settled = 0;
  for (const p of waiting) {
    const change = settleLeaguePick(p, res);
    if (!change) continue;
    const done: any = await must(db.from("league_picks").update(change).eq("id", p.id).eq("result", "pending").select("id"));
    if (!done?.length) continue; // settled a moment ago by something else
    settled++;
    const [who, l]: any[] = await Promise.all([
      must(db.from("league_members").select("display_name").eq("league_id", p.league_id).eq("user_id", p.user_id).limit(1).maybeSingle()),
      must(db.from("leagues").select("scoring").eq("id", p.league_id).maybeSingle()),
    ]);
    const name = who?.display_name || "Member";
    const { error } = await db.from("league_activity").upsert({
      id: `res_${p.id}`, league_id: p.league_id, user_id: p.user_id, display_name: name, pick_id: p.id, created_at: new Date().toISOString(),
      type: change.result === "win" ? "pick_won" : "pick_lost", message: leagueNews(name, p.horse, change, l?.scoring),
    }, { onConflict: "id", ignoreDuplicates: true });
    if (error) console.error("league news", error.message);
  }
  return settled;
}

async function run() {
  const now = new Date(), date = london(now).date;
  let got: Promise<Result[]> | undefined;
  const results = () => got ??= todaysResults(date); // the feed is read once a run at most
  let marked = 0, settled = 0;
  try { marked = await markPicks(now, results); } catch (e) { console.error("picks", String(e)); }
  try { settled = await settleLeagues(now, results); } catch (e) { console.error("leagues", String(e)); }
  return { marked, settled, ...await alerts(now, date, results) };
}

async function alerts(now: Date, date: string, getResults: () => Promise<Result[]>) {
  const allowed = await allowedUsers();
  if (!allowed.length) return { devices: 0 };
  const devices: any[] = await all((a, b) => db.from("push_devices").select("endpoint,user_id,p256dh,auth").in("user_id", allowed).eq("paused", false).order("endpoint").range(a, b));
  if (!devices.length) return { devices: 0 };
  const users = [...new Set(devices.map((d) => d.user_id as string))];
  const races = await todaysRaces(date);
  if (!races.length) return { devices: devices.length, races: 0 };
  const fortnight = london(new Date(+now - 14 * 86400000)).date;
  const [horses, bets, members, picks] = await Promise.all([
    all((a, b) => db.from("horse_profiles").select("user_id,horse").in("user_id", users).or("bet_readiness.is.null,bet_readiness.neq.cold").order("id").range(a, b)), // not the ones let go
    all((a, b) => db.from("bets").select("user_id,horse,bet_date,result,shortlister_race_id").in("user_id", users).eq("bet_date", date).order("id").range(a, b)),
    all((a, b) => db.from("league_members").select("user_id,league_id,joined_at").in("user_id", users).order("id").range(a, b)),
    all((a, b) => db.from("league_picks").select("user_id,league_id,pick_date,horse").in("user_id", users).gte("pick_date", fortnight).order("id").range(a, b)),
  ]);
  const ids = [...new Set(members.map((m) => m.league_id))];
  const leagues = ids.length ? await must(db.from("leagues").select("id,name,end_date,pick_days").in("id", ids)) as any[] : [];
  const already = new Set((await all((a, b) => db.from("push_sent").select("id").like("id", `a-ran-${date}-%`).order("id").range(a, b))).map((r) => r.id as string));
  const results = owed({ now, races, users, horses, bets, picks }, already) ? await getResults() : [];
  const due = plan({ now, races, users, horses, bets, members, leagues, picks, results }).filter((a) => !already.has(a.id));
  let sent = 0;
  const statuses: Record<string, number>[] = [];
  const key = due.length ? await signingKey() : "";
  for (const a of due) {
    // Claiming the id first means two runs can never send the same alert twice
    const { error } = await db.from("push_sent").insert({ id: a.id, user_id: a.user_id });
    if (error) { if (error.code !== "23505") console.error("claim", error.message); continue; }
    statuses.push(await deliver(devices.filter((d) => d.user_id === a.user_id), a, key));
    sent++;
  }
  return { devices: devices.length, races: races.length, results: results.length, due: due.length, sent, statuses };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { action } = await req.json().catch(() => ({} as any));
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "missing bearer token" }, 401);
    if (action === "key" || action === "test") {
      const { data } = await db.auth.getUser(token);
      if (!data?.user) return json({ error: "forbidden" }, 403);
      const allowed = (await allowedUsers()).includes(data.user.id);
      if (action === "key") return json({ key: allowed ? publicKey(await signingKey()) : null });
      if (!allowed) return json({ devices: 0 });
      const mine: any[] = await must(db.from("push_devices").select("endpoint,p256dh,auth").eq("user_id", data.user.id)) as any[];
      if (!mine.length) return json({ devices: 0 });
      // One test a minute each
      const { error } = await db.from("push_sent").insert({ id: `a-test-${data.user.id}-${Math.floor(Date.now() / 60000)}`, user_id: data.user.id });
      if (error) return json({ error: "wait a minute" }, 429);
      const key = await signingKey();
      // @ts-ignore EdgeRuntime is provided by Supabase
      EdgeRuntime.waitUntil(new Promise((r) => setTimeout(r, 12000)).then(() => deliver(mine, { title: "Alerts are working", body: "This came from the server, so you’ll get these with the app closed.", tag: "rp-test", go: "?go=today", ttl: 600 }, key)).then((t) => console.log("test", JSON.stringify(t))));
      return json({ devices: mine.length });
    }
    const ok = /^[0-9a-f]{64}$/.test(token) && await must(db.rpc("shortlister_check_cron_key", { p_key: token })) === true;
    if (!ok) return json({ error: "forbidden" }, 403);
    return json(await run());
  } catch (e) {
    console.error(String(e));
    return json({ error: "something went wrong" }, 500);
  }
});
