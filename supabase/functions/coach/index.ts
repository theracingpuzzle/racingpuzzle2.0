import { createClient } from "jsr:@supabase/supabase-js@2";

// Everything that asks Claude: Coach, horse reports and filling in a horse from a
// screenshot. Every question costs money, so only one account can ask, and
// the check is made here on the signed-in session, not in the app.
// Deployed with verify_jwt:false: the getUser() check below does the auth.
//
// Needs the secret ANTHROPIC_API_KEY. Without it this answers 503 "not_ready".
const COACH_USER_ID = "0c3b4d3d-5380-4cfe-9485-e4cafa1ca03f";
const KINDS: Record<string, { model: string; max: number }> = {
  coach: { model: "claude-sonnet-4-6", max: 1000 },
  report: { model: "claude-sonnet-4-6", max: 600 },
  screenshot: { model: "claude-haiku-4-5-20251001", max: 512 },
};
const MAX_MESSAGES = 24;
const MAX_CHARS = 80_000;
const MAX_PICTURE = 7_000_000; // letters of base64, about 5MB
const PICTURES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// A message's content, rebuilt from only the parts that are allowed. Null if any
// of it isn't. Pictures are for screenshots only, one at a time.
// deno-lint-ignore no-explicit-any
function clean(content: any, kind: string) {
  if (typeof content === "string") return content;
  if (kind !== "screenshot" || !Array.isArray(content) || content.length !== 2) return null;
  const [pic, text] = content;
  const src = pic?.source;
  if (pic?.type !== "image" || src?.type !== "base64" || !PICTURES.includes(src.media_type)) return null;
  if (typeof src.data !== "string" || src.data.length > MAX_PICTURE) return null;
  if (text?.type !== "text" || typeof text.text !== "string" || text.text.length > MAX_CHARS) return null;
  return [
    { type: "image", source: { type: "base64", media_type: src.media_type, data: src.data } },
    { type: "text", text: text.text },
  ];
}

const PUBLISHABLE_KEY = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default ?? Deno.env.get("SUPABASE_ANON_KEY")!;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: { message: "Method not allowed" } }, 405);

  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: { message: "Please sign in again" } }, 401);
  const auth = createClient(Deno.env.get("SUPABASE_URL")!, PUBLISHABLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await auth.auth.getUser(jwt);
  if (error || !data?.user) return json({ error: { message: "Please sign in again" } }, 401);
  if (data.user.id !== COACH_USER_ID) return json({ error: { message: "This isn't on your account" } }, 403);

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: { message: "not_ready" } }, 503);

  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try { body = await req.json(); } catch { /* checked next */ }
  const kind = body?.kind ?? "coach";
  const use = Object.hasOwn(KINDS, kind) ? KINDS[kind] : null;
  // deno-lint-ignore no-explicit-any
  const messages = (Array.isArray(body?.messages) ? body.messages : []).map((m: any) => ({ role: m?.role, content: clean(m?.content, kind) }));
  const system = typeof body?.system === "string" ? body.system : "";
  const good = use && messages.length > 0 && messages.length <= MAX_MESSAGES &&
    // deno-lint-ignore no-explicit-any
    messages.every((m: any) => (m?.role === "user" || m?.role === "assistant") && m.content !== null);
  // deno-lint-ignore no-explicit-any
  const chars = system.length + (good ? messages.reduce((n: number, m: any) => n + (typeof m.content === "string" ? m.content.length : 0), 0) : 0);
  if (!good || chars > MAX_CHARS) return json({ error: { message: "That question couldn't be read" } }, 400);

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: use.model,
      max_tokens: Math.min(Math.max(Number(body.max_tokens) || use.max, 1), use.max),
      ...(system ? { system } : {}),
      messages,
    }),
  }).catch(() => null);
  if (!res || !res.ok) {
    console.error("claude answered", res?.status);
    return json({ error: { message: "Coach couldn't answer" } }, 502);
  }
  return json({ content: (await res.json()).content });
});
