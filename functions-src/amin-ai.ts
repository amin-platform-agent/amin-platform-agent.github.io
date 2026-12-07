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
  if (body.context) list.push({ role: "system", content: "بيانات AMIN الحالية (JSON): " + JSON.stringify(body.context).slice(0, 5000) });
  if (Array.isArray(body.history)) for (const m of body.history.slice(-10)) list.push({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content || "").slice(0, 4000) });
  const message = String(body.message || "").trim();
  if (message) list.push({ role: "user", content: message.slice(0, 12000) });
  return list;
}
const NOT_CHAT = ["tts","image","imagen","embedding","embed","aqa","audio","live","vision","customtools","learnlm","lyria","gemma","nano-banana","antigravity","deep-research","robotics","transcribe","computer-use","veo","chirp"];
function rankChat(models: any[]) {
  const chat = (models || []).filter((m: any) => { const id = String(m.id || "").toLowerCase(); return id && !NOT_CHAT.some((x: string) => id.includes(x)); });
  const score = (id: string) => {
    const s = id.toLowerCase();
    const ver = s.match(/gemini-(\d+(?:\.\d+)?)-/);
    const v = ver ? parseFloat(ver[1]) : 0;
    if (s.includes("flash") && s.includes("lite")) return 3 - v / 100;
    if (s === "gemini-flash-latest") return 4;
    if (s.match(/gemini-\d+(\.\d+)?-flash/)) return 10 - v + (s.includes("lite") ? 0.5 : 0);
    if (s.includes("flash")) return 12;
    if (s.includes("pro")) return 20;
    return 30;
  };
  return chat.slice().sort((a: any, b: any) => score(String(a.id)) - score(String(b.id)));
}

async function listModels(provider: string, apiKey: string, baseUrl: string, fetchImpl: any = fetch) {
  try {
    if (provider === "gemini") {
      const r = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
      const out = await r.json();
      if (!r.ok) return { ok: false, status: r.status, error: out.error?.message || "تعذر قراءة قائمة الموديلات", models: [] as any[] };
      const models = rankChat((out.models || []).filter((m: any) => (m.supportedGenerationMethods || []).includes("generateContent")).map((m: any) => ({ id: String(m.name || "").replace(/^models\//, ""), name: m.displayName || m.name })));
      return { ok: true, status: 200, models };
    }
    const base = provider === "custom" ? String(baseUrl || "").replace(/\/+$/, "") : BASE[provider];
    if (!base) return { ok: false, status: 400, error: "أضف رابط الخدمة", models: [] as any[] };
    const r = await fetchImpl(`${base}/models`, { headers: { Authorization: `Bearer ${apiKey}` } });
    const out = await r.json();
    if (!r.ok) return { ok: false, status: r.status, error: out.error?.message || "تعذر قراءة قائمة الموديلات", models: [] as any[] };
    const models = rankChat((out.data || out.models || []).map((m: any) => ({ id: m.id || m.name, name: m.name || m.id })));
    return { ok: true, status: 200, models };
  } catch (e) { return { ok: false, status: 0, error: (e as Error).message, models: [] as any[] } }
}

async function geminiChat(model: string, apiKey: string, payload: any, fetchImpl: any = fetch, sleepImpl: any = (ms: number) => new Promise(r => setTimeout(r, ms))) {
  const candidates: string[] = [model].filter(Boolean);
  const listedSet: string[] = [];
  try { const listed = await listModels("gemini", apiKey, "", fetchImpl); for (const mm of (listed.models || [])) { const id = String(mm.id); listedSet.push(id); if (!candidates.includes(id)) candidates.push(id); } } catch (_) {}
  const plan = candidates.slice(0, 2);
  const started = Date.now();
  const BUDGET_MS = 14000;
  const RETRY_STATUS = [429, 500, 502, 503, 504];
  let lastErr: any = { status: 400, msg: "الموديل غير متاح" };
  let busy = false;
  let timedOut = false;
  outer: for (let idx = 0; idx < plan.length; idx++) {
    const m = plan[idx];
    let modelIssue = false;
    const maxAttempts = listedSet.includes(m) ? 2 : 1;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (Date.now() - started > BUDGET_MS) { busy = true; break; }
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      let r: any;
      const ctl: any = typeof AbortController !== "undefined" ? new AbortController() : null;
      const perAttempt = listedSet.includes(m) ? Math.max(2500, Math.min(9000, BUDGET_MS - (Date.now() - started) - 2000)) : 1200;
      const timer: any = ctl ? setTimeout(() => { try { ctl.abort(); } catch (_) {} }, perAttempt) : null;
      try {
        r = await fetchImpl(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), ...(ctl ? { signal: ctl.signal } : {}) });
      } catch (e) {
        if (timer) clearTimeout(timer);
        if ((e as Error).name === "AbortError") { timedOut = true; lastErr = { status: 0, msg: "timeout" }; continue outer; }
        return { ok: false, busy: false, status: 0, error: "تعذر الاتصال بمزود الذكاء الاصطناعي، جرب تاني", tried: plan };
      }
      if (timer) clearTimeout(timer);
      const out = await r.json();
      if (r.ok) {
        const text = (out.candidates || []).flatMap((c: any) => (c.content?.parts || []).map((p: any) => p.text || "")).join("\n").trim();
        return { ok: true, answer: text, model: m, usage: out.usageMetadata || null, tried: plan };
      }
      lastErr = { status: r.status, msg: out.error?.message || "رفض Gemini الطلب" };
      if (RETRY_STATUS.includes(r.status)) {
        busy = true;
        if (attempt === 0) { await sleepImpl(idx === 0 ? 400 : 900); continue; }
        break;
      }
      busy = false;
      modelIssue = true;
      break;
    }
    if (busy) continue;
    if (!modelIssue) break;
    const msg = String(lastErr.msg);
    const _ml = msg.toLowerCase();
    const _modelIssue = lastErr.status === 404 || /not found|not supported|does not support|unsupported|invalid model|not available|no longer|deprecated|retired|multiturn|not enabled|not allowed/.test(_ml);
    const rec = msg.match(/use models\/([a-z0-9.\-]+)/i);
    if (rec && rec[1] && !plan.includes(rec[1]) && plan.length < 3) plan.splice(idx + 1, 0, rec[1]);
    if (!_modelIssue && !rec) break;
  }
  if (busy) return { ok: false, busy: true, status: lastErr.status, error: "جوجل مشغولة دلوقتي، جرب بعد لحظات", tried: plan };
  if (timedOut) return { ok: false, busy: false, status: 504, error: "المزود بطيء في الرد، جرب تاني", tried: plan };
  return { ok: false, busy: false, status: lastErr.status, error: lastErr.msg, tried: plan };
}
async function geminiChatJson(model: string, apiKey: string, payload: any, fetchImpl: any = fetch) {
  let listed: string[] = [];
  try { const l = await listModels("gemini", apiKey, "", fetchImpl); listed = (l.models || []).map((m: any) => String(m.id)); } catch (_) {}
  const lites = listed.filter((id: string) => /flash-lite/.test(id));
  const plan: string[] = [];
  for (const m of [lites[0], lites[1], listed[0], model]) { if (m && !plan.includes(m)) plan.push(m); if (plan.length === 2) break; }
  let lastErr: any = { status: 400, msg: "\u0627\u0644\u0645\u0648\u062f\u064a\u0644 \u063a\u064a\u0631 \u0645\u062a\u0627\u062d" };
  for (const m of plan) {
    const ctl: any = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer: any = ctl ? setTimeout(() => { try { ctl.abort(); } catch (_) {} }, 24000) : null;
    try {
      const r: any = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), ...(ctl ? { signal: ctl.signal } : {}) });
      if (timer) clearTimeout(timer);
      const out = await r.json();
      if (r.ok) {
        const text = (out.candidates || []).flatMap((c: any) => (c.content?.parts || []).map((p: any) => p.text || "")).join("\n").trim();
        if (text) return { ok: true, answer: text, model: m, usage: out.usageMetadata || null, tried: plan };
        lastErr = { status: 200, msg: "\u0631\u062f \u0641\u0627\u0631\u063a \u0645\u0646 \u0627\u0644\u0645\u0632\u0648\u062f" };
        continue;
      }
      lastErr = { status: r.status, msg: out.error?.message || "\u0631\u0641\u0636 Gemini \u0627\u0644\u0637\u0644\u0628" };
      if ([404, 429, 500, 503].includes(r.status)) continue;
      break;
    } catch (e) {
      if (timer) clearTimeout(timer);
      if ((e as Error).name === "AbortError") { lastErr = { status: 0, msg: "timeout" }; continue; }
      return { ok: false, busy: false, status: 0, error: "\u062a\u0639\u0630\u0631 \u0627\u0644\u0627\u062a\u0635\u0627\u0644 \u0628\u0645\u0632\u0648\u062f \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064a\u060c \u062c\u0631\u0628 \u062a\u0627\u0646\u064a", tried: plan };
    }
  }
  if (lastErr.msg === "timeout") return { ok: false, busy: false, status: 504, error: "\u0627\u0644\u0645\u0632\u0648\u062f \u0628\u0637\u064a\u0621 \u0641\u064a \u0627\u0644\u0631\u062f\u060c \u062c\u0631\u0628 \u062a\u0627\u0646\u064a", tried: plan };
  const ml = String(lastErr.msg).toLowerCase();
  if ([429, 500, 503].includes(lastErr.status) || /high demand|overloaded|unavailable/.test(ml)) return { ok: false, busy: true, status: 503, error: "\u062c\u0648\u062c\u0644 \u0645\u0634\u063a\u0648\u0644\u0629 \u062f\u0644\u0648\u0642\u062a\u064a\u060c \u062c\u0631\u0628 \u0628\u0639\u062f \u0644\u062d\u0637\u0627\u062a", tried: plan };
  return { ok: false, busy: false, status: lastErr.status, error: lastErr.msg, tried: plan };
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
    const payload = { systemInstruction: { parts: [{ text: sys }] }, contents, generationConfig: { temperature, maxOutputTokens: maxTokens, ...(json ? { responseMimeType: "application/json" } : {}) } };
    const g: any = json ? await geminiChatJson(model, apiKey, payload) : await geminiChat(model, apiKey, payload);
    if (g.ok) return response({ answer: g.answer, provider: "gemini", model: g.model, usage: g.usage });
    return response({ error: g.busy ? g.error : g.error + " (الموديل المطلوب: " + model + ")", provider: "gemini", busy: !!g.busy, tried: g.tried }, g.busy ? 503 : g.status);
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
  if (pick.provider === "gemini") {
    const gm = String(body.model || "gemini-embedding-001");
    const vectors: any[] = [];
    for (const t of inputs.slice(0, 8)) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gm)}:embedContent?key=${encodeURIComponent(apiKey)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "models/" + gm, content: { parts: [{ text: t }] } }) });
      const out = await r.json();
      if (!r.ok) return response({ error: out.error?.message || "تعذر توليد التضمينات", provider: "gemini", model: gm }, r.status);
      vectors.push(out.embedding?.values || []);
    }
    return response({ vectors, model: gm, dims: vectors[0]?.length || 0, provider: "gemini" });
  }
  const base = pick.provider === "custom" ? String(pick.base_url || "").replace(/\/+$/, "") : BASE[pick.provider];
  if (!base) return response({ error: "أضف رابط الخدمة (Base URL) لهذا المزود في الإعدادات" }, 400);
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
    if (action === "selftest") {
      const RAW = [
        { name: "models/gemini-2.5-flash-preview-tts", displayName: "TTS", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-flash-image", displayName: "Image", supportedGenerationMethods: ["generateContent"] },
        { name: "models/text-embedding-004", displayName: "Embedding", supportedGenerationMethods: ["embedContent"] },
        { name: "models/imagen-3.0-generate-002", displayName: "Imagen", supportedGenerationMethods: ["predict"] },
        { name: "models/gemini-2.0-flash-live-001", displayName: "Live", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-pro", displayName: "Pro", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-2.5-flash", displayName: "2.5 Flash", supportedGenerationMethods: ["generateContent"] },
        { name: "models/gemini-flash-latest", displayName: "Flash latest", supportedGenerationMethods: ["generateContent"] }
      ];
      const mkFetch = (responder: any) => async (url: string) => {
        if (String(url).includes("/v1beta/models?key=")) return { ok: true, status: 200, json: async () => ({ models: RAW }) } as any;
        const m = decodeURIComponent(String(url).split("/models/")[1].split(":generateContent")[0]);
        return responder(m);
      };
      const okBody = (t: string) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: t }] } }], usageMetadata: { totalTokenCount: 7 } }) }) as any;
      const errBody = (status: number, message: string) => ({ ok: false, status, json: async () => ({ error: { message } }) }) as any;
      const noSleep = async () => {};
      const listed = await listModels("gemini", "fake-key", "", mkFetch(() => okBody("x")));
      const order = (listed.models || []).map((m: any) => String(m.id));
      const bad = order.filter((id: string) => /tts|image|imagen|embed|live|vision|learnlm|aqa|audio/.test(id));
      const callsA: string[] = [];
      const gA: any = await geminiChat("gemini-2.5-flash-preview-tts", "k", { contents: [] }, mkFetch((m: string) => { callsA.push(m); return callsA.length < 2 ? errBody(404, "models/" + m + " is not found for API version v1beta") : okBody("pong"); }), noSleep);
      const fallbackPass = gA.ok === true && gA.model === order[0] && gA.answer === "pong" && callsA.length === 2;
      const callsB: string[] = [];
      const gB: any = await geminiChat("gemini-2.5-flash", "k", { contents: [] }, mkFetch((m: string) => { callsB.push(m); return callsB.length < 2 ? errBody(503, "This model is currently experiencing high demand.") : okBody("ok2"); }), noSleep);
      const retryPass = gB.ok === true && gB.answer === "ok2" && callsB.length === 2 && callsB.every((c: string) => c === "gemini-2.5-flash");
      const callsC: string[] = [];
      const gC: any = await geminiChat("gemini-2.5-flash", "k", { contents: [] }, mkFetch((m: string) => { callsC.push(m); return errBody(503, "high demand"); }), noSleep);
      const busyPass = gC.ok === false && gC.busy === true && gC.error === "جوجل مشغولة دلوقتي، جرب بعد لحظات" && callsC.length === 4;
      const netFetch = async (url: string) => { if (String(url).includes("/v1beta/models?key=")) return { ok: true, status: 200, json: async () => ({ models: RAW }) } as any; throw new Error("network down"); };
      const gD: any = await geminiChat("gemini-2.5-flash", "k", { contents: [] }, netFetch, noSleep);
      const netPass = gD.ok === false && gD.busy === false && String(gD.error).includes("تعذر الاتصال");
      const callsE: string[] = [];
      const gE: any = await geminiChat("gemini-2.0-flash", "k", { contents: [] }, mkFetch((m: string) => {
        callsE.push(m);
        if (callsE.length === 1) return errBody(404, "models/" + m + " is not found for API version v1beta");
        if (m !== "gemini-3.5-flash-lite") return errBody(400, "This model models/" + m + " is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite for the latest features.");
        return okBody("rec-ok");
      }), noSleep);
      const recPass = gE.ok === true && gE.model === "gemini-3.5-flash-lite" && gE.answer === "rec-ok" && callsE.includes("gemini-3.5-flash-lite");
      const pass = bad.length === 0 && fallbackPass && retryPass && busyPass && netPass && recPass;
      if (body.checkOuter) throw new Error("اختبار الاستثناء العلوي");
      return response({ pass, order, bad, fallbackPass, retryPass, busyPass, netPass, recPass, callsA, callsB, callsC: callsC.length, callsE, winnerA: gA.model, winnerB: gB.model, winnerE: gE.model, busyError: gC.error, netError: gD.error });
    }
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
    if (action === "models") {
      const wanted = String(body.provider || "");
      const row = wanted ? keys.find((k: any) => k.provider === wanted) : (keys.find((k: any) => k.is_active) || keys[0]);
      if (!row) return response({ error: "لا يوجد مزود محفوظ" }, 400);
      const apiKey = await decrypt(row);
      const res = await listModels(row.provider, apiKey, row.base_url || "");
      return response({ provider: row.provider, ...res }, res.ok ? 200 : (res.status || 400));
    }
    if (action === "probe") {
      const row = keys.find((k: any) => k.provider === "gemini") || keys[0];
      if (!row) return response({ error: "لا يوجد مزود محفوظ" }, 400);
      const apiKey = await decrypt(row);
      const m = String(body.model || row.model || "gemini-flash-latest");
      const t0 = Date.now();
      const ctl: any = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer: any = ctl ? setTimeout(() => { try { ctl.abort(); } catch (_) {} }, 6000) : null;
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(apiKey)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "قل: تم" }] }] }), ...(ctl ? { signal: ctl.signal } : {}) });
        const out = await r.json().catch(() => ({}));
        if (timer) clearTimeout(timer);
        const text = (out.candidates || []).flatMap((c: any) => (c.content?.parts || []).map((p: any) => p.text || "")).join("").slice(0, 60);
        return response({ model: m, status: r.status, ms: Date.now() - t0, text, error: out.error?.message ? String(out.error.message).slice(0, 180) : null });
      } catch (e) {
        if (timer) clearTimeout(timer);
        return response({ model: m, status: 0, ms: Date.now() - t0, aborted: (e as Error).name === "AbortError", error: String((e as Error).message).slice(0, 120) });
      }
    }
    const pick = body.provider ? keys.find((k: any) => k.provider === body.provider) : (keys.find((k: any) => k.is_active) || keys[0]);
    if (!pick) return response({ error: "هذا المزود غير محفوظ في حسابك" }, 400);
    const apiKey = await decrypt(pick);
    const started = Date.now();
    const res = action === "embed" ? await embed(pick, apiKey, body) : await chat(pick, apiKey, body);
    try {
      const payload = await res.clone().json();
      if (payload.error) { try { await admin.from("audit_logs").insert({ owner_id: user.id, action: "ai_provider_error", table_name: "ai_provider_keys", actor_id: user.id, actor_email: user.email || null, details: { provider: pick.provider, model: String(pick.model || DEFAULTS[pick.provider] || ""), status: res.status, error: String(payload.error).slice(0, 500) } }); } catch (_) { /* logging must never break the reply */ } }
      await admin.from("ai_interactions").insert({ owner_id: user.id, provider: pick.provider, model: String(pick.model || DEFAULTS[pick.provider] || ""), prompt_length: String(body.message || "").length, response_length: String(payload.answer || "").length });
    } catch (_) { /* logging must never break the reply */ }
    return res;
  } catch (e) {
    return response({ error: (e as Error).message || "تعذر تنفيذ طلب AMIN AI" }, 400);
  }
});
