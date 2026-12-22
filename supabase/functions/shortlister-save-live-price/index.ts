import { createClient } from "jsr:@supabase/supabase-js@2";

// Saves a per-runner live price typed on the app's racecard (mirroring the
// Shortlister artifact's own live-price input), which then overrides the
// forecast price in EV calculations until cleared. Owner-gated like the rest
// of the shortlister functions.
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
    return json({ error: "forbidden" }, 403);
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* no body */ }
  if (!body.race_id || body.cloth == null) return json({ error: "race_id and cloth required" }, 400);

  const { data, error } = await db.rpc("shortlister_save_live_price", {
    p_race_id: body.race_id,
    p_cloth: body.cloth,
    p_price: body.price ?? null,
  });

  if (error) return json({ error: error.message }, 500);
  return json(data);
});
