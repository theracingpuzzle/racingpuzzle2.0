import { createClient } from "jsr:@supabase/supabase-js@2";

// Powers the "Why The Model Picked This" section in the bet edit modal
// (js/dashboard.js _openModal) for virtual bets the shortlister model
// placed — looks up the ratings/chances behind the pick by the
// shortlister_race_id/shortlister_cloth already stored on the bet row.
// Owner-gated like the rest of the shortlister functions.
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
  if (!jwt) return json({ found: false });

  const authClient = createClient(Deno.env.get("SUPABASE_URL")!, PUBLISHABLE_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser(jwt);
  if (userErr || !userData?.user || !OWNER_USER_IDS.includes(userData.user.id)) {
    return json({ found: false });
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* no body */ }
  if (!body.race_id || body.cloth == null) return json({ found: false });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET_KEY);
  const { data, error } = await db.rpc("shortlister_bet_explanation", {
    p_race_id: body.race_id,
    p_cloth: body.cloth,
  });

  if (error) return json({ error: error.message }, 500);
  return json(data || { found: false });
});
