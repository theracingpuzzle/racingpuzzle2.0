import { createClient } from "jsr:@supabase/supabase-js@2";

// Read-only stats for the model's virtual bets (shortlister.model_bets),
// filterable by course, flat/jumps/hurdle/chase, handicap and model version.
// Thin wrapper around public.shortlister_model_stats(), itself a wrapper
// around shortlister.model_stats() — see that function for the actual
// aggregation (bank-over-time, strike rate, level-stakes P&L at price taken
// and at SP, model-vs-market % + log loss on winners, calibration).
//
// shortlister is NOT on PostgREST's exposed-schema list (that's what keeps it
// private, per spec) — supabase-js .from()/.rpc() calls go through PostgREST,
// which rejects any schema outside that list even with the service_role key.
// So the actual gateway is this public-schema RPC, which is itself locked to
// service_role only (see migration shortlister_public_rpc_wrappers).
//
// Locked to Dan's accounts the same way as shortlister-sync-results: this is
// a multi-user Supabase project, so the explicit user-id check below is what
// actually keeps this to these accounts.
const OWNER_USER_IDS = [
  "2f0b52af-4219-4508-b10d-f4ecf91b558c",
  "0c3b4d3d-5380-4cfe-9485-e4cafa1ca03f",
];

// Supabase's new API keys, falling back to the legacy ones if they aren't set.
// Deployed with verify_jwt:false — the getUser() check below does the auth.
const SECRET_KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUBLISHABLE_KEY = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default ?? Deno.env.get("SUPABASE_ANON_KEY")!;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "missing bearer token" }, 401);

  const authClient = createClient(Deno.env.get("SUPABASE_URL")!, PUBLISHABLE_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser(jwt);
  if (userErr || !userData?.user || !OWNER_USER_IDS.includes(userData.user.id)) {
    return json({ error: "forbidden" }, 403);
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* no body -> no filters */ }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET_KEY);

  const { data, error } = await db.rpc("shortlister_model_stats", {
    p_course: body.course || null,
    p_code: body.code || null,            // 'flat' | 'jumps' | 'hurdle' | 'chase'
    p_handicap: body.handicap ?? null,    // true | false | null (null = both)
    p_model_version: body.model_version || null,
  });

  if (error) return json({ error: error.message }, 500);
  return json(data);
});
