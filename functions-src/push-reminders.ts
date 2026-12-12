import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-cron-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };
function response(data: unknown, status = 200) { return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } }); }

const TZ = "Africa/Cairo";
function dayInTz(d = new Date()) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const g = (t: string) => p.find(x => x.type === t)?.value || "";
  return `${g("year")}-${g("month")}-${g("day")}`;
}
function hourInTz(d = new Date()) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(d));
}

type Item = { key: string; title: string; body: string; url: string; tag: string };

function buildItems(tasks: any[], events: any[], followups: any[], now = new Date()): Item[] {
  const today = dayInTz(now);
  const out: Item[] = [];
  const open = (t: any) => t.status !== "completed" && t.status !== "cancelled" && t.status !== "done";
  const overdue = tasks.filter(t => open(t) && t.due_date && t.due_date < today);
  const dueToday = tasks.filter(t => open(t) && t.due_date === today);
  if (overdue.length) {
    const first = overdue[0];
    out.push({
      key: `tasks-overdue:${today}`,
      title: `عندك ${overdue.length} مهمة متأخرة`,
      body: overdue.length === 1 ? first.title : `${first.title} وغيرها ${overdue.length - 1}`,
      url: "/?page=tasks",
      tag: "amin-overdue",
    });
  }
  if (dueToday.length) {
    const first = dueToday[0];
    out.push({
      key: `tasks-today:${today}`,
      title: dueToday.length === 1 ? "مهمة مستحقة النهاردة" : `${dueToday.length} مهام مستحقة النهاردة`,
      body: dueToday.length === 1 ? first.title : `${first.title} وغيرها ${dueToday.length - 1}`,
      url: "/?page=tasks",
      tag: "amin-today",
    });
  }
  const soon = events.filter(e => {
    if (!e.starts_at || e.all_day) return false;
    const t = new Date(e.starts_at).getTime();
    const diff = t - now.getTime();
    return diff > -5 * 60 * 1000 && diff <= 60 * 60 * 1000;
  });
  for (const e of soon.slice(0, 2)) {
    const mins = Math.round((new Date(e.starts_at).getTime() - now.getTime()) / 60000);
    const when = mins <= 0 ? "دلوقتي" : `بعد ${mins} دقيقة`;
    out.push({
      key: `event:${e.id}:${today}:${hourInTz(now)}`,
      title: `موعد ${when}`,
      body: String(e.title || "موعد"),
      url: "/?page=calendar",
      tag: "amin-event-" + e.id,
    });
  }
  const fu = followups.filter(f => f.next_date && f.next_date <= today && f.status !== "completed" && f.status !== "done");
  if (fu.length) {
    out.push({
      key: `followups:${today}`,
      title: fu.length === 1 ? "متابعة مستحقة" : `${fu.length} متابعات مستحقة`,
      body: fu.length === 1 ? String(fu[0].subject || "") : `${fu[0].subject} وغيرها ${fu.length - 1}`,
      url: "/?page=followups",
      tag: "amin-followups",
    });
  }
  return out.slice(0, 3);
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const pub = Deno.env.get("VAPID_PUBLIC") || "";
    const priv = Deno.env.get("VAPID_PRIVATE") || "";
    if (!pub || !priv) return response({ error: "مفاتيح الإشعارات غير مضبوطة على الخادم" }, 500);
    webpush.setVapidDetails("mailto:amin-platform@users.noreply.github.com", pub, priv);

    // وضع الاختبار: يبعت إشعار لصاحب الجلسة بس
    if (body.action === "test") {
      const h = req.headers.get("Authorization") || "";
      if (!h.startsWith("Bearer ")) return response({ error: "يلزم تسجيل الدخول" }, 401);
      const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: h } } });
      const { data: u, error: ue } = await userClient.auth.getUser();
      if (ue || !u.user) return response({ error: "جلسة غير صالحة" }, 401);
      const { data: subs } = await admin.from("push_subscriptions").select("*").eq("owner_id", u.user.id);
      if (!subs || !subs.length) return response({ error: "مفيش اشتراك إشعارات مسجل على الجهاز ده" }, 400);
      let sent = 0; const fails: string[] = [];
      for (const s of subs) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: "AMIN", body: "إشعار تجريبي — الإشعارات شغالة", url: "/", tag: "amin-test" }));
          sent++;
        } catch (e) { fails.push(String((e as Error).message).slice(0, 120)); if ((e as any)?.statusCode === 404 || (e as any)?.statusCode === 410) await admin.from("push_subscriptions").delete().eq("id", s.id); }
      }
      return response({ ok: sent > 0, sent, fails });
    }

    const secret = req.headers.get("x-cron-secret") || "";
    const expected = Deno.env.get("CRON_SECRET") || "";
    if (!expected || secret !== expected) return response({ error: "unauthorized" }, 401);

    const { data: subs } = await admin.from("push_subscriptions").select("*");
    if (!subs || !subs.length) return response({ ok: true, owners: 0, sent: 0, note: "لا اشتراكات" });

    const byOwner = new Map<string, any[]>();
    for (const s of subs) {
      const list = byOwner.get(s.owner_id) || [];
      list.push(s); byOwner.set(s.owner_id, list);
    }
    const now = new Date();
    const today = dayInTz(now);
    let sent = 0, skipped = 0; const errors: string[] = [];

    for (const [owner, list] of byOwner) {
      const [{ data: tasks }, { data: events }, { data: followups }] = await Promise.all([
        admin.from("tasks").select("id,title,status,due_date").eq("owner_id", owner).limit(500),
        admin.from("events").select("id,title,starts_at,all_day").eq("owner_id", owner).gte("starts_at", new Date(now.getTime() - 3600 * 1000).toISOString()).lte("starts_at", new Date(now.getTime() + 2 * 3600 * 1000).toISOString()).limit(50),
        admin.from("followups").select("id,subject,status,next_date").eq("owner_id", owner).limit(200),
      ]);
      const items = buildItems(tasks || [], events || [], followups || [], now);
      for (const it of items) {
        const { data: seen } = await admin.from("push_log").select("id").eq("owner_id", owner).eq("dedup_key", it.key).limit(1);
        if (seen && seen.length) { skipped++; continue; }
        let okAny = false;
        for (const s of list) {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: it.title, body: it.body, url: it.url, tag: it.tag }));
            okAny = true; sent++;
          } catch (e) {
            const code = (e as any)?.statusCode;
            if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
            else errors.push(String((e as Error).message).slice(0, 100));
          }
        }
        if (okAny) await admin.from("push_log").insert({ owner_id: owner, dedup_key: it.key, sent_on: today });
      }
    }
    return response({ ok: true, owners: byOwner.size, sent, skipped, errors: errors.slice(0, 5) });
  } catch (e) {
    return response({ error: String((e as Error).message || e) }, 500);
  }
});
