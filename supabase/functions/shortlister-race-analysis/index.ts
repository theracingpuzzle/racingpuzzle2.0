import { createClient } from "jsr:@supabase/supabase-js@2";

// Full per-race analysis (every runner, not just value-flagged ones) for the
// chart + blended race view on the app's own Races card — matched by
// course + off time against shortlister.races, same tolerance as the other
// shortlister matching. Owner-gated like the rest of the shortlister functions.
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
  if (!jwt) return json({ matched: false });

  const authClient = createClient(Deno.env.get("SUPABASE_URL")!, PUBLISHABLE_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser(jwt);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET_KEY);
  // Owners, or accounts the model has been shared with (shortlister.model_followers)
  const allowed = async (id: string) =>
    OWNER_USER_IDS.includes(id) ||
    (await db.rpc("shortlister_is_model_viewer", { p_user_id: id })).data === true;
  if (userErr || !userData?.user || !(await allowed(userData.user.id))) {
    return json({ matched: false });
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* no body */ }
  if (!body.course) return json({ matched: false });

  const { data, error } = await db.rpc("shortlister_race_analysis", {
    p_course: body.course,
    p_off_at: body.off_at || null,
    // Horse names the live racecard currently shows as non-runners — lets
    // the RPC flag shortlister.runners before computing anything, so a
    // withdrawal announced after the card was built gets excluded from the
    // market re-blend instead of sitting there stale. See migration
    // shortlister_race_analysis_flags_live_non_runners.
    p_nr_horses: Array.isArray(body.nr_horses) ? body.nr_horses : null,
  });

  if (error) return json({ error: error.message }, 500);
  return json(data);
});
