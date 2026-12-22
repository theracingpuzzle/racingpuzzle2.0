import { createClient } from "jsr:@supabase/supabase-js@2";

// Deletes the signed-in user's account: all their data, then their login.
// Called from authDeleteAccount() in js/legal.js. It only ever deletes the
// caller — the user id comes from their verified session, never the request.
//
// The data goes in one transaction in public.delete_user_data(), which also
// hands any league they created to its longest-standing remaining member.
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

  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Please sign in again, then retry." }, 401);

  const authClient = createClient(Deno.env.get("SUPABASE_URL")!, PUBLISHABLE_KEY, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser(jwt);
  if (userErr || !userData?.user) return json({ error: "Please sign in again, then retry." }, 401);
  const userId = userData.user.id;

  const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { error: dataErr } = await db.rpc("delete_user_data", { p_user_id: userId });
  if (dataErr) {
    console.error("delete_user_data failed:", dataErr.message);
    return json({ error: "Your account could not be deleted. Nothing was removed." }, 500);
  }

  const { error: authErr } = await db.auth.admin.deleteUser(userId);
  if (authErr) {
    console.error("deleteUser failed:", authErr.message);
    return json({ error: "Your data was removed but your login was not. Please try again." }, 500);
  }

  return json({ success: true });
});

