import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function response(data: unknown, status = 200) { return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } }); }
const BASE: Record<string, string> = { openai: "https://api.openai.com/v1", openrouter: "https://openrouter.ai/api/v1" };
const DEFAULTS: Record<string, string> = { openai: "gpt-4o-mini", gemini: "gemini-2.0-flash", openrouter: "meta-llama/llama-3.3-70b-instruct:free", custom: "" };
async function auth(req: Request) {
  const h = req.headers.get("Authorization") || "";
  if (!h.startsWith("Bearer ")) throw new Error("يلزم تسجيل الدخول");
  const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: h } } });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("جلسة غير صالحة");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  return { user: data.user, admin };
}
async function cryptoKey() {
  const secret = Deno.env.get("AMIN_ENCRYPTION_SECRET");
  if (!secret || secret.length < 32) throw new Error("إعداد AMIN_ENCRYPTION_SECRET مفقود أو قصير");
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"]);
}
function b64(bytes: Uint8Array) { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); }
async function verify(provider: string, key: string, baseUrl: string) {
  try {
    if (provider === "gemini") {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
      if (!r.ok) return { ok: false, detail: (await r.json()).error?.message || "المفتاح مرفوض" };
      return { ok: true, detail: "تم التحقق من مفتاح Gemini" };
    }
    const base = provider === "custom" ? baseUrl.replace(/\/+$/, "") : BASE[provider];
    if (!base) return { ok: false, detail: "أضف رابط الخدمة" };
    const r = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${key}` } });
    if (!r.ok) return { ok: false, detail: (await r.json().catch(() => ({}))).error?.message || "المفتاح مرفوض من المزود" };
    return { ok: true, detail: "تم التحقق من المفتاح" };
  } catch (e) { return { ok: false, detail: (e as Error).message }; }
}
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { user, admin } = await auth(req);
    const body = await req.json();
    const provider = String(body.provider || "openai");
    if (!["openai", "gemini", "openrouter", "custom"].includes(provider)) return response({ error: "مزود غير مدعوم" }, 400);
    const key = String(body.api_key || "").trim();
    const baseUrl = String(body.base_url || "").trim();
    const model = String(body.model || "").trim() || DEFAULTS[provider];
    if (!key || key.length < 12) return response({ error: "المفتاح قصير أو غير صالح" }, 400);
    if (provider === "custom" && !/^https:\/\//.test(baseUrl)) return response({ error: "رابط الخدمة يجب أن يبدأ بـ https://" }, 400);
    const check = await verify(provider, key, baseUrl);
    if (!check.ok) return response({ error: "تعذر التحقق من المفتاح: " + check.detail }, 400);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await cryptoKey();
    const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(key));
    const { error } = await admin.from("ai_provider_keys").upsert({ owner_id: user.id, provider, encrypted_key: b64(new Uint8Array(cipher)), iv: b64(iv), base_url: baseUrl || null, model, is_active: true, updated_at: new Date().toISOString() });
    if (error) throw error;
    await admin.from("ai_provider_keys").update({ is_active: false }).eq("owner_id", user.id).neq("provider", provider);
    return response({ ok: true, provider, model, detail: check.detail });
  } catch (e) { return response({ error: (e as Error).message || "تعذر حفظ المفتاح" }, 400); }
});
