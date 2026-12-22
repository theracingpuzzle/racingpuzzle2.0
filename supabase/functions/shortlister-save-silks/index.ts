import { createClient } from "jsr:@supabase/supabase-js@2";

// Saves resolved runner silk colours onto shortlister.runners so Racing
// Puzzle's racecards read a persisted colour back next time instead of
// recomputing a client-side placeholder every render. Called from
// racecards.js (rcSwEnhanceWithAnalysis) whenever a matched race has
// runners missing a colour. Owner-gated like the rest of the shortlister
// functions — see shortlister_save_silks (migration shortlister_save_silks_fn)
// for the real/fallback overwrite rule.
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
  try { body = await req.json(); } catch { /* no body */ }
  if (!body.course) return json({ error: "course required" }, 400);
  if (body.source !== "real" && body.source !== "fallback") return json({ error: "source must be real or fallback" }, 400);
  if (!Array.isArray(body.runners) || !body.runners.length) return json({ error: "runners required" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET_KEY);
  const { data, error } = await db.rpc("shortlister_save_silks", {
    p_course: body.course,
    p_off_at: body.off_at || null,
    p_source: body.source,
    p_runners: body.runners,
  });

  if (error) return json({ error: error.message }, 500);
  return json(data);
});
