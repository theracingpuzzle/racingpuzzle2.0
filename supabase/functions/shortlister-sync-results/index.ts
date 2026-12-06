import { createClient } from "jsr:@supabase/supabase-js@2";

// Fetches the Racing API's free-tier results (results/today/free — the only
// results endpoint the Free plan exposes; it has no `sp` field, so SP stays
// null and is filled in later, by hand, same as Dan already does for his own
// real bets) and hands the GB/IRE races to public.shortlister_sync_results(),
// which does the course+time+horse matching, finish_pos/results writes, and
// model_bets settlement server-side in one call.
//
// shortlister is NOT on PostgREST's exposed-schema list (that's what keeps it
// private, per spec) — supabase-js .from()/.rpc() calls go through PostgREST,
// which rejects any schema outside that list even with the service_role key.
// So all the matching/writing logic lives in that public-schema RPC instead
// of here, and this function is now just: auth check, fetch, one RPC call.
const OWNER_USER_IDS = [
  "2f0b52af-4219-4508-b10d-f4ecf91b558c", // dan.hill7@hotmail.com
  "0c3b4d3d-5380-4cfe-9485-e4cafa1ca03f", // theracingpuzzle@gmail.com
];

// Lets the Supabase pg_cron scheduled job call this function without a user
// session (there isn't one to have — cron runs with nobody logged in). Not a
// secret in the "protects money" sense: it just distinguishes "our own
// scheduled job" from a random caller, the same role a webhook signing
// secret plays. Deployed with verify_jwt:false because of this — the
// function does its own auth entirely below, for both callers.
const CRON_SECRET = "5133603a680b4650caaa7ea8123f2449f361e2c8e40e7242";

const PROXY = "https://racing-proxy.theracingpuzzle.workers.dev";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function londonDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
}

async function fetchResultsFree(): Promise<any[]> {
  const all: any[] = [];
  let skip = 0;
  const LIMIT = 100;
  while (true) {
    const resp = await fetch(PROXY, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "racing", endpoint: "results/today/free", params: { limit: LIMIT, skip } }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(data.detail || data.error || `proxy ${resp.status}`);
    const page: any[] = data.results || [];
    if (!page.length) break;
    all.push(...page);
    if (page.length < LIMIT) break;
    skip += LIMIT;
    if (skip >= 1000) break;
  }
  return all;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  // ── Verify the caller is either the scheduled job or Dan himself ──────────
  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "missing bearer token" }, 401);

  const isCron = jwt === CRON_SECRET;
  if (!isCron) {
    const authClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await authClient.auth.getUser(jwt);
    if (userErr || !userData?.user || !OWNER_USER_IDS.includes(userData.user.id)) {
      return json({ error: "forbidden" }, 403);
    }
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* no body */ }
  const raceDate: string = body.race_date || londonDate(0);

  let apiRaces: any[];
  try {
    apiRaces = await fetchResultsFree();
  } catch (e) {
    return json({ error: `results fetch failed: ${String(e)}` }, 502);
  }
  apiRaces = apiRaces.filter((r) => ["GB", "IRE"].includes(String(r.region || "").toUpperCase()));

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await db.rpc("shortlister_sync_results", {
    p_race_date: raceDate,
    p_api_races: apiRaces,
  });

  if (error) return json({ error: error.message }, 500);
  return json(data);
});
