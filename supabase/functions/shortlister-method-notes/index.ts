import { createClient } from "jsr:@supabase/supabase-js@2";

// Reads and saves the Model tab's method config: the plain-English "how the
// method works" blurb, and the weighting ("Adjust") sliders — both backed by
// shortlister.model_versions on whichever version is currently latest.
// GET-like by default (no body or {} body); pass {notes: "..."} to save the
// blurb, or {weights, softmax_k, market_mix_pct, value_threshold_pct} to save
// the weighting.
//
// Owner-gated the same way as the other shortlister functions.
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
  try { body = await req.json(); } catch { /* no body -> read */ }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET_KEY);

  if (typeof body.notes === "string") {
    const { data, error } = await db.rpc("shortlister_save_method_notes", { p_notes: body.notes });
    if (error) return json({ error: error.message }, 500);
    return json(data);
  }

  if (body.weights && typeof body.weights === "object") {
    const { data, error } = await db.rpc("shortlister_save_model_weights", {
      p_weights: body.weights,
      p_softmax_k: body.softmax_k,
      p_market_mix_pct: body.market_mix_pct,
      p_value_threshold_pct: body.value_threshold_pct,
    });
    if (error) return json({ error: error.message }, 500);
    return json(data);
  }

  const { data, error } = await db.rpc("shortlister_method_notes");
  if (error) return json({ error: error.message }, 500);
  return json(data);
});
