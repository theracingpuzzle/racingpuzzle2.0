import { createClient } from "jsr:@supabase/supabase-js@2";

// Serves the day's value runners (course + off time + horse + EV/price) so
// the app's own Races/Racecard view can overlay a badge, matched client-side
// by course+time+horse against whatever the Racing API returns for that card.
//
// Owner-gated the same way as the other shortlister functions: this is a
// multi-user project, and seeing Dan's model's picks on a racecard is just
// as private as the Model stats tab, so the explicit user-id check is what
// actually restricts this.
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
  const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET_KEY);
  // Owners, or accounts the model has been shared with (shortlister.model_followers)
  const allowed = async (id: string) =>
    OWNER_USER_IDS.includes(id) ||
    (await db.rpc("shortlister_is_model_viewer", { p_user_id: id })).data === true;
  if (userErr || !userData?.user || !(await allowed(userData.user.id))) {
    // Not an error for most callers — every other account just gets nothing
    // to overlay. Keep that silent rather than surfacing 403s in the console
    // for every other user's racecard view.
    return json([]);
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* no body -> today */ }

  const { data, error } = await db.rpc("shortlister_value_runners", {
    p_race_date: body.race_date || null,
  });

  if (error) return json({ error: error.message }, 500);
  return json(data);
});
