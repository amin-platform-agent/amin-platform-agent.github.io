import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function response(data: unknown, status = 200) { return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } }); }
const DEFAULTS: Record<string, string> = { openai: "gpt-4o-mini", gemini: "gemini-2.0-flash", openrouter: "meta-llama/llama-3.3-70b-instruct:free", custom: "" };
const BASE: Record<string, string> = { openai: "https://api.openai.com/v1", openrouter: "https://openrouter.ai/api/v1" };
const SYSTEM = "أنت AMIN AI، مساعد إنتاجية شخصي داخل منصة AMIN. أجب بالعربية الواضحة والمختصرة. اعتمد فقط على البيانات المرفقة، وصرّح بنقص البيانات بدل اختراعها. عند طلب إجراءات أعد JSON فقط عند طلب ذلك.";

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
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["decrypt"]);
}
function unb64(s: string) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
async function decrypt(row: any) {
  const k = await cryptoKey();
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(row.iv) }, k, unb64(row.encrypted_key));
  return new TextDecoder().decode(plain);
}
function messagesOf(body: any) {
  const list: { role: string; content: string }[] = [];
  list.push({ role: "system", content: String(body.system || SYSTEM) });
  if (body.context) list.push({ role: "system", content: "بيانات AMIN الحالية (JSON): " + JSON.stringify(body.context).slice(0, 12000) });
  if (Array.isArray(body.history)) for (const m of body.history.slice(-10)) list.push({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 4000) });
  const message = String(body.message || "").trim();
  if (message) list.push({ role: "user", content: message.slice(0, 12000) });
  return list;
}
async function chat(pick: any, apiKey: string, body: any) {
  const model = String(pick.model || DEFAULTS[pick.provider] || "");
  const msgs = messagesOf(body);
  if (!msgs.some(m => m.role === "user")) throw new Error("اكتب سؤالًا أولًا");
  const json = !!body.json;
  const temperature = typeof body.temperature === "number" ? body.temperature : 0.3;
  const maxTokens = Math.min(Number(body.max_tokens) || 900, 2400);
  if (pick.provider === "gemini") {
    const sys = msgs.filter(m => m.role === "system").map(m => m.content).join("\n\n");
    const contents = msgs.filter(m => m.role !== "system").map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { temperature, maxOutputTokens: maxTokens, ...(json ? { responseMimeType: "application/json" } : {}) } }) });
    const out = await r.json();
    if (!r.ok) return response({ error: out.error?.message || "رفض Gemini الطلب", provider: "gemini" }, r.status);
    const text = (out.candidates || []).flatMap((c: any) => (c.content?.parts || []).map((p: any) => p.text || "")).join("\n").trim();
    return response({ answer: text, provider: "gemini", model, usage: out.usageMetadata || null });
  }
  const base = pick.provider === "custom" ? String(pick.base_url || "").replace(/\/+$/, "") : BASE[pick.provider];
  if (!base) return response({ error: "أضف رابط الخدمة (Base URL) لهذا المزود في الإعدادات" }, 400);
  const r = await fetch(`${base}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ model, messages: msgs, temperature, max_tokens: maxTokens, ...(json ? { response_format: { type: "json_object" } } : {}) }) });
  const out = await r.json();
  if (!r.ok) return response({ error: out.error?.message || `رفض ${pick.provider} الطلب`, provider: pick.provider }, r.status);
  const text = String(out.choices?.[0]?.message?.content || "").trim();
  return response({ answer: text, provider: pick.provider, model, usage: out.usage || null });
}
async function embed(pick: any, apiKey: string, body: any) {
  const inputs = (Array.isArray(body.input) ? body.input : [body.input]).map((t: any) => String(t || "").slice(0, 8000)).filter(Boolean).slice(0, 32);
  if (!inputs.length) return response({ error: "لا يوجد نص للتضمين" }, 400);
  const base = pick.provider === "custom" ? String(pick.base_url || "").replace(/\/+$/, "") : BASE[pick.provider];
  if (!base || pick.provider === "gemini") return response({ error: "البحث الدلالي يحتاج مفتاح OpenAI أو خدمة متوافقة مع OpenAI" }, 400);
  const model = pick.provider === "openai" ? "text-embedding-3-small" : (pick.model || "text-embedding-3-small");
  const r = await fetch(`${base}/embeddings`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ model, input: inputs }) });
  const out = await r.json();
  if (!r.ok) return response({ error: out.error?.message || "تعذر توليد التضمينات", provider: pick.provider }, r.status);
  const vectors = (out.data || []).map((d: any) => d.embedding);
  return response({ vectors, model, dims: vectors[0]?.length || 0 });
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { user, admin } = await auth(req);
    const body = await req.json();
    const action = String(body.action || "chat");
    const { data: keys, error } = await admin.from("ai_provider_keys").select("provider,encrypted_key,iv,base_url,model,is_active,updated_at").eq("owner_id", user.id).order("updated_at", { ascending: false });
    if (error) throw error;
    if (!keys || !keys.length) return response({ error: "أضف مفتاح مزود ذكاء اصطناعي أولًا من إعدادات AI" }, 400);
    if (action === "providers") return response({ providers: keys.map((k: any) => ({ provider: k.provider, model: k.model, base_url: k.base_url, is_active: k.is_active })) });
    if (action === "activate") {
      const wanted = String(body.provider || "");
      if (!keys.some((k: any) => k.provider === wanted)) return response({ error: "هذا المزود غير محفوظ" }, 400);
      await admin.from("ai_provider_keys").update({ is_active: false }).eq("owner_id", user.id);
      await admin.from("ai_provider_keys").update({ is_active: true }).eq("owner_id", user.id).eq("provider", wanted);
      return response({ ok: true, provider: wanted });
    }
    const pick = body.provider ? keys.find((k: any) => k.provider === body.provider) : (keys.find((k: any) => k.is_active) || keys[0]);
    if (!pick) return response({ error: "لا يوجد مزود مفعّل" }, 400);
    if (!pick) return response({ error: "هذا المزود غير محفوظ في حسابك" }, 400);
    const apiKey = await decrypt(pick);
    const started = Date.now();
    const res = action === "embed" ? await embed(pick, apiKey, body) : await chat(pick, apiKey, body);
    try {
      const payload = await res.clone().json();
      await admin.from("ai_interactions").insert({ owner_id: user.id, provider: pick.provider, model: String(pick.model || DEFAULTS[pick.provider] || ""), prompt_length: String(body.message || "").length, response_length: String(payload.answer || "").length });
    } catch (_) { /* logging must never break the reply */ }
    return res;
  } catch (e) {
    return response({ error: (e as Error).message || "تعذر تنفيذ طلب AMIN AI" }, 400);
  }
});
