/* AMIN v3 — المحور العاشر: المنصة والتخصيص (البنود 46-50) */
(function(){
const P={tab:"ui"};
const PREFS_KEY="amin_prefs_v1";
const DEFAULT_PREFS={accent:"#a78bfa",density:"comfort",font:15,hidden:[]};
const ACCENTS=[["#a78bfa","بنفسجي"],["#55d6a0","أخضر"],["#f4bd63","ذهبي"],["#7cc4ff","أزرق"],["#ff8fab","وردي"]];

function prefs(){try{return {...DEFAULT_PREFS,...JSON.parse(localStorage.getItem(PREFS_KEY)||"{}")}}catch(_){return {...DEFAULT_PREFS}}}
function savePrefs(p){localStorage.setItem(PREFS_KEY,JSON.stringify(p));applyPrefs()}
function applyPrefs(){
 const p=prefs();
 document.documentElement.style.setProperty("--purple",p.accent);
 document.documentElement.style.setProperty("--purple2",p.accent);
 document.documentElement.style.fontSize=(p.font||15)+"px";
 document.body.classList.toggle("compact",p.density==="compact");
 document.querySelectorAll(".nav-btn").forEach(b=>{
  const t=b.textContent.trim();
  b.style.display=(p.hidden||[]).includes(t)?"none":"";
 });
}
window.AMIN_APPLY_PREFS=applyPrefs;

/* ---------- 47: بنية الإضافات ---------- */
const BUILTIN_PLUGINS=[
 {slug:"focus-helper",name:"مساعد التركيز",desc:"يضيف عدّاد بومودورو سريع في صفحة التركيز",kind:"builtin"},
 {slug:"weekly-review",name:"مراجعة أسبوعية",desc:"يقترح مراجعة أسبوعية من المهام المكتملة والقرارات",kind:"builtin"},
 {slug:"export-helper",name:"مساعد التصدير",desc:"أزرار تصدير سريعة CSV لأي جدول",kind:"builtin"}
];
function pluginRows(){
 const saved=cache.plugins||[];
 return BUILTIN_PLUGINS.map(p=>{
  const row=saved.find(r=>r.slug===p.slug);
  return {...p,id:row?row.id:null,enabled:row?!!row.enabled:false};
 });
}
async function togglePlugin(p){
 try{
  if(p.id)await patchRow("plugins",p.id,{enabled:!p.enabled});
  else await insertRow("plugins",{owner_id:user.id,slug:p.slug,name:p.name,enabled:true,config:{kind:p.kind}});
  await refresh();toast("تم التحديث");renderPlatform(document.querySelector("#view")||document.body);
 }catch(e){toast(e.message)}
}

/* ---------- 48: التكاملات ---------- */
const INTEGRATIONS=[
 {key:"openai",name:"OpenAI",desc:"نماذج GPT للتحليل والأوامر",need:"مفتاح API"},
 {key:"gemini",name:"Google Gemini",desc:"نماذج Gemini (خطة مجانية)",need:"مفتاح API"},
 {key:"openrouter",name:"OpenRouter",desc:"نماذج متعددة بمفتاح واحد",need:"مفتاح API"},
 {key:"supabase",name:"Supabase",desc:"قاعدة البيانات والتخزين والمصادقة",need:"متصل بالفعل"},
 {key:"storage",name:"التخزين السحابي",desc:"bucket amin-files للملفات",need:"جاهز"},
 {key:"rpc",name:"API داخلي",desc:"RPCs محمية بسياسات RLS",need:"جاهز"}
];

/* ---------- الصفحة ---------- */
function renderPlatform(c){
 const p=prefs();
 c.innerHTML=`<div class="section-head"><h2>المنصة والتخصيص</h2></div>
  ${tabBar("pl-tabs",[["ui","الواجهة"],["plugins","الإضافات"],["integ","التكاملات"],["api","API داخلي"],["os","نظام التشغيل"]],P.tab)}
  <div id="pl-body"></div>`;
 c.querySelectorAll("#pl-tabs [data-tab]").forEach(b=>b.onclick=()=>{P.tab=b.dataset.tab;renderPlatform(c)});
 const body=$("#pl-body");
 if(P.tab==="ui"){
  const navs=[...new Set([...document.querySelectorAll(".nav-btn")].map(b=>b.textContent.trim()))].filter(Boolean);
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>الألوان</h3></div>
    <div class="toolbar">${ACCENTS.map(([v,n])=>`<button class="ghost-btn tiny" data-acc="${v}" style="border:2px solid ${v}">${n}</button>`).join("")}</div>
    <div class="section-head"><h3>الكثافة وحجم الخط</h3></div>
    <div class="toolbar"><select id="pf-density"><option value="comfort" ${p.density==="comfort"?"selected":""}>مريح</option><option value="compact" ${p.density==="compact"?"selected":""}>مضغوط</option></select>
     <input id="pf-font" type="range" min="13" max="18" value="${p.font}"><span class="muted">${p.font}px</span></div>
    <div class="section-head"><h3>إخفاء عناصر من القائمة</h3></div>
    <div class="toolbar" style="flex-wrap:wrap">${navs.map(n=>`<label class="pill" style="cursor:pointer"><input type="checkbox" data-hide="${esc(n)}" ${(p.hidden||[]).includes(n)?"checked":""}> ${esc(n)}</label>`).join("")}</div>
    <p class="muted small-note">التفضيلات محفوظة على هذا الجهاز.</p></div>`;
  body.querySelectorAll("[data-acc]").forEach(b=>b.onclick=()=>{const q=prefs();q.accent=b.dataset.acc;savePrefs(q);renderPlatform(c)});
  $("#pf-density").onchange=e=>{const q=prefs();q.density=e.target.value;savePrefs(q)};
  $("#pf-font").oninput=e=>{const q=prefs();q.font=Number(e.target.value);savePrefs(q);e.target.nextElementSibling.textContent=e.target.value+"px"};
  body.querySelectorAll("[data-hide]").forEach(x=>x.onchange=()=>{
   const q=prefs();const n=x.dataset.hide;
   q.hidden=x.checked?[...new Set([...(q.hidden||[]),n])]:(q.hidden||[]).filter(v=>v!==n);
   savePrefs(q);
  });
 }else if(P.tab==="plugins"){
  const rows=pluginRows();
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>الإضافات المتاحة</h3><span class="muted">${rows.filter(r=>r.enabled).length} مفعّلة</span></div>
   <div class="project-grid">${rows.map(r=>`<article class="project-card"><h3>${esc(r.name)}</h3><p class="muted">${esc(r.desc)}</p>
    <div class="toolbar" style="margin:8px 0 0">${badge(r.enabled?"مفعل":"موقوف",r.enabled?"ok-pill":"")}<button class="ghost-btn tiny" data-plug="${esc(r.slug)}">${r.enabled?"إيقاف":"تفعيل"}</button></div></article>`).join("")}</div>
   <p class="muted small-note">كل إضافة وحدة JS مستقلة بتتسجل في <code>window.AMIN_PLUGINS</code>، والتفعيل بيتحكم منه من جدول plugins — نفس البنية تقدر تضيف عليها إضافات خارجية.</p></div>`;
  body.querySelectorAll("[data-plug]").forEach(b=>b.onclick=()=>togglePlugin(rows.find(r=>r.slug===b.dataset.plug)));
 }else if(P.tab==="integ"){
  (async()=>{
   let provs=[];
   try{const d=await aiCall({action:"providers"});provs=d.providers||[]}catch(_){}
   body.innerHTML=`<div class="panel"><div class="project-grid">${INTEGRATIONS.map(i=>{
    const pr=provs.find(x=>x.provider===i.key);
    const state=i.key==="supabase"||i.key==="storage"||i.key==="rpc"?"جاهز":(pr?(pr.is_active?"متصل · "+(pr.model||"افتراضي"):"محفوظ غير مفعّل"):"غير متصل");
    const ok=state!=="غير متصل";
    return `<article class="project-card"><h3>${esc(i.name)}</h3><p class="muted">${esc(i.desc)}</p><div class="toolbar" style="margin:8px 0 0">${badge(state,ok?"ok-pill":"")}</div></article>`;
   }).join("")}</div>
   <p class="muted small-note">مفاتيح المزودين بتتحفظ مشفّرة على السيرفر ومابترجعش للمتصفح. أضف/بدّل المفتاح من «إعدادات API» أو من صفحة AMIN AI.</p></div>`;
  })();
 }else if(P.tab==="api"){
  const base=`${SUPABASE_URL}/rest/v1`;
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>API داخلي (RPC)</h3></div>
   <p class="muted">الوصول محمي بجلسة المستخدم وسياسات RLS — مفيش مفتاح سري في المتصفح.</p>
   <div class="table-wrap"><table><thead><tr><th>الدالة</th><th>الوظيفة</th></tr></thead><tbody>
    <tr><td data-label="الدالة">rpc/api_overview</td><td data-label="الوظيفة">ملخص أعداد المشاريع والمهام والمتابعات</td></tr>
    <tr><td data-label="الدالة">rpc/api_tasks</td><td data-label="الوظيفة">قائمة المهام مع فلترة بالحالة</td></tr>
    <tr><td data-label="الدالة">rpc/api_search</td><td data-label="الوظيفة">بحث نصي شامل</td></tr>
    <tr><td data-label="الدالة">rpc/api_match_embeddings</td><td data-label="الوظيفة">بحث دلالي بالمعنى</td></tr>
   </tbody></table></div>
   <h4>مثال استدعاء</h4>
   <pre class="file-text">curl -s "${base}/rpc/api_overview" \\
  -H "apikey: &lt;SUPABASE_ANON_KEY&gt;" \\
  -H "Authorization: Bearer &lt;ACCESS_TOKEN&gt;" \\
  -H "Content-Type: application/json" -d '{}'</pre>
   <div class="toolbar"><button class="ghost-btn tiny" id="api-test">اختبار api_overview</button></div>
   <div id="api-out" class="muted"></div></div>`;
  $("#api-test").onclick=async()=>{
   const out=$("#api-out");out.textContent="جارٍ الاختبار…";
   try{const r=await request("rpc/api_overview","POST",{});out.innerHTML=`<p class="message ok">رد ناجح:</p><pre class="file-text">${esc(JSON.stringify(r,null,2).slice(0,600))}</pre>`}
   catch(e){out.innerHTML=`<p class="message">${esc(e.message)}</p>`}
  };
 }else{
  const t=cache.tasks||[];
  const open=t.filter(x=>x.status!=="completed");
  const overdue=open.filter(x=>x.due_date&&new Date(x.due_date)<new Date());
  const decisions=(cache.decisions||[]).filter(d=>d.status==="open");
  const todayEvents=(cache.events||[]).filter(e=>e.starts_at&&new Date(e.starts_at).toDateString()===new Date().toDateString());
  const goals=(cache.goals||[]).slice(0,3);
  const done=t.filter(x=>x.status==="completed").length;
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>نظام التشغيل الشخصي</h3><span class="muted">${new Date().toLocaleDateString("ar-EG",{weekday:"long",day:"numeric",month:"long"})}</span></div>
   <div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
    ${[["مهام مفتوحة",open.length],["متأخرة",overdue.length],["مواعيد النهاردة",todayEvents.length],["قرارات مفتوحة",decisions.length]].map(([l,v])=>`<article class="stat"><span>${l}</span><strong>${v}</strong><span>محسوب من القاعدة</span></article>`).join("")}
   </div>
   <div class="section-head"><h4>أولويات النهاردة</h4></div>
   ${overdue.length?`<ul class="week-list">${overdue.slice(0,4).map(x=>`<li>⚠️ ${esc(x.title)} — متأخرة</li>`).join("")}</ul>`:`<p class="muted">مفيش مهام متأخرة.</p>`}
   <div class="section-head"><h4>أهداف السنة</h4></div>
   ${goals.length?`<ul class="week-list">${goals.map(g=>`<li>${esc(g.title)} — ${esc(g.progress||0)}/${esc(g.target||"—")}</li>`).join("")}</ul>`:`<p class="muted">لا أهداف مسجلة.</p>`}
   <p class="muted small-note">نسبة الإنجاز الكلية: ${t.length?Math.round(done/t.length*100):0}% (${done}/${t.length})</p></div>`;
 }
}

regPage("platform","المنصة",renderPlatform);
document.addEventListener("DOMContentLoaded",applyPrefs);
setTimeout(applyPrefs,800);
})();
