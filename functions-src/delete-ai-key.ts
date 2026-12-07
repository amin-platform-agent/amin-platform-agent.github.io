import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function response(data: unknown, status = 200) { return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } }); }
async function auth(req: Request) {
  const h = req.headers.get("Authorization") || "";
  if (!h.startsWith("Bearer ")) throw new Error("يلزم تسجيل الدخول");
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: h } } });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("جلسة غير صالحة");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  return { user: data.user, admin };
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { user, admin } = await auth(req);
    let provider = "openai";
    try { const b = await req.json(); if (b && b.provider) provider = String(b.provider); } catch (_) { /* body optional */ }
    const { error } = await admin.from("ai_provider_keys").delete().eq("owner_id", user.id).eq("provider", provider);
    if (error) throw error;
    const { data: rest } = await admin.from("ai_provider_keys").select("provider").eq("owner_id", user.id).limit(1);
    if (rest && rest.length) await admin.from("ai_provider_keys").update({ is_active: true }).eq("owner_id", user.id).eq("provider", rest[0].provider);
    return response({ ok: true, provider });
  } catch (e) { return response({ error: (e as Error).message || "تعذر حذف المفتاح" }, 400); }
});
