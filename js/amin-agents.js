/* AMIN v3 — المحور الثامن: الوكلاء المتعددون (البنود 36-40) */
(function(){
const A={tab:"agents",busy:false};
const PRESETS=[
 {slug:"project",name:"وكيل المشاريع",role:"يدير المشاريع ويقترح الخطوات والمخاطر",system_prompt:"أنت وكيل مشاريع داخل نظام AMIN. مهمتك تحليل المشاريع والمهام وإعطاء خطة عملية قصيرة: الخطوة التالية، المخاطر، وتوزيع الأولويات. اكتب بالعربي وباختصار شديد."},
 {slug:"research",name:"وكيل البحث",role:"يجمع المعلومات ويقارن البدائل",system_prompt:"أنت وكيل بحث داخل نظام AMIN. مهمتك تفكيك السؤال، عرض ما تعرفه من بيانات المستخدم، وتحديد ما يحتاج بحث خارجي، ثم تقديم خلاصة منظمة بالعربي."},
 {slug:"task",name:"وكيل المهام",role:"يفكك الأهداف لمهام قابلة للتنفيذ",system_prompt:"أنت وكيل مهام داخل نظام AMIN. مهمتك تفكيك الهدف إلى مهام صغيرة قابلة للتنفيذ مع أولوية وتقدير وقت لكل مهمة، بصيغة قائمة مرقمة بالعربي."},
 {slug:"document",name:"وكيل المستندات",role:"يلخص المستندات ويستخرج القرارات",system_prompt:"أنت وكيل مستندات داخل نظام AMIN. مهمتك تلخيص المستندات، استخراج القرارات والمهام والمواعيد، وذكر ما ينقص. اكتب بالعربي."}
];
const slugName=s=>(cache.agents.find(a=>a.slug===s)||{}).name||s;
const runs=()=>[...(cache.agent_runs||[])].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));

function contextSnapshot(){
 const t=cache.tasks||[],p=cache.projects||[];
 return [
  `المشاريع النشطة: ${p.filter(x=>x.status==="active").map(x=>x.name).slice(0,8).join("، ")||"لا يوجد"}`,
  `مهام مفتوحة: ${t.filter(x=>x.status!=="completed").length} — متأخرة: ${t.filter(x=>x.due_date&&x.status!=="completed"&&new Date(x.due_date)<new Date()).length}`,
  `أقرب مهام: ${t.filter(x=>x.status!=="completed").slice(0,8).map(x=>x.title).join(" | ")||"—"}`,
  `ملاحظات: ${(cache.notes||[]).length} · مستندات: ${(cache.documents||[]).length} · قرارات مفتوحة: ${(cache.decisions||[]).filter(d=>d.status==="open").length}`,
  `أهداف: ${(cache.goals||[]).map(g=>`${g.title} (${g.progress||0}/${g.target||"—"})`).slice(0,5).join(" | ")||"—"}`
 ].join("\n");
}

async function ensurePresets(){
 const have=new Set((cache.agents||[]).map(a=>a.slug));
 const missing=PRESETS.filter(p=>!have.has(p.slug));
 if(!missing.length)return 0;
 for(const p of missing)await insertRow("agents",{owner_id:user.id,slug:p.slug,name:p.name,role:p.role,system_prompt:p.system_prompt,enabled:true});
 await refresh();
 return missing.length;
}

async function runAgent(slug,request){
 const agent=cache.agents.find(a=>a.slug===slug);
 if(!agent)throw new Error("الوكيل غير موجود");
 const prompt=`${agent.system_prompt}\n\nبيانات المستخدم الحالية:\n${contextSnapshot()}\n\nالطلب:\n${request}`;
 const runId=crypto.randomUUID();
 await insertRow("agent_runs",{id:runId,owner_id:user.id,agent_slug:slug,input:request,status:"running"});
 try{
  const res=await aiCall({action:"chat",message:prompt});
  const text=String(res.answer||res.text||res.content||"").trim();
  await request_(`agent_runs?id=eq.${runId}`,"PATCH",{status:"done",output:text});
  await refresh();
  return text;
 }catch(e){
  await request_(`agent_runs?id=eq.${runId}`,"PATCH",{status:"error",output:String(e.message)});
  await refresh();
  throw e;
 }
}
function request_(path,method,body){
 return fetch(`${SUPABASE_URL}/rest/v1/${path}`,{method,headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json",Prefer:"return=representation"},body:body?JSON.stringify(body):undefined}).then(async r=>{
  if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(e.message||"فشل الطلب")}
  return r.json().catch(()=>null);
 });
}

/* ---------- المنسّق ---------- */
async function orchestrate(goal){
 const steps=[];
 const plan=await aiCall({action:"chat",message:`أنت منسّق وكلاء في AMIN. قسّم الهدف إلى 2-4 خطوات، كل خطوة ينفذها وكيل واحد من: project (مشاريع)، research (بحث)، task (مهام)، document (مستندات).\nبيانات المستخدم:\n${contextSnapshot()}\nالهدف: ${goal}\nأعد JSON فقط بالشكل {"steps":[{"agent":"project","instruction":"..."}]}`});
 const raw=String(plan.answer||plan.text||plan.content||"");
 const m=raw.match(/\{[\s\S]*\}/);
 if(!m)throw new Error("المنسّق مرجّعش خطة صالحة");
 const parsed=JSON.parse(m[0]);
 const list=(parsed.steps||[]).filter(s=>s&&s.agent&&s.instruction).slice(0,4);
 if(!list.length)throw new Error("الخطة فاضية");
 const results=[];
 for(const s of list){
  try{const out=await runAgent(s.agent,s.instruction);results.push({agent:s.agent,instruction:s.instruction,output:out})}
  catch(e){results.push({agent:s.agent,instruction:s.instruction,error:String(e.message)})}
 }
 const summary=results.map(r=>`### ${slugName(r.agent)}\n${r.error?"خطأ: "+r.error:r.output}`).join("\n\n");
 const runId=crypto.randomUUID();
 await insertRow("agent_runs",{id:runId,owner_id:user.id,agent_slug:"orchestrator",input:goal,status:results.some(r=>r.error)?"partial":"done",output:summary});
 await refresh();
 return summary;
}

/* ---------- الواجهة ---------- */
async function sweepStaleRuns(){
 const stale=(cache.agent_runs||[]).filter(r=>r.status==="running" && (Date.now()-new Date(r.created_at).getTime())>10*60*1000);
 for(const r of stale){ try{ await request_(`agent_runs?id=eq.${r.id}`,"PATCH",{status:"error",output:"توقف التشغيل (الصفحة اتقفلت قبل ما يخلص)"}) }catch(_){} }
 return stale.length;
}
function renderAgents(c){
 sweepStaleRuns().then(n=>{ if(n) refresh().then(()=>renderAgents(c)) });
 const list=cache.agents||[];
 const hist=runs();
 c.innerHTML=`<div class="section-head"><h2>الوكلاء</h2><div class="toolbar"><button id="ag-seed">تهيئة الوكلاء الأربعة</button><button class="ghost-btn tiny" id="ag-refresh">↻</button></div></div>
  ${tabBar("ag-tabs",[["agents","الوكلاء"],["orch","المنسّق"],["runs","سجل التشغيل"]],A.tab)}
  <div id="ag-body"></div>`;
 c.querySelectorAll("#ag-tabs [data-tab]").forEach(b=>b.onclick=()=>{A.tab=b.dataset.tab;renderAgents(c)});
 $("#ag-seed").onclick=async()=>{const n=await ensurePresets();toast(n?`تمت تهيئة ${n} وكيل`:"الوكلاء موجودين");renderAgents(c)};
 $("#ag-refresh").onclick=()=>refresh().then(()=>renderAgents(c));
 const body=$("#ag-body");
 if(A.tab==="agents"){
  body.innerHTML=list.length?`<div class="project-grid">${list.map(a=>`<article class="project-card">
    <h3>${esc(a.name)}</h3><p class="muted">${esc(a.role||"")}</p>
    <div class="toolbar" style="margin:10px 0 0">${badge(a.enabled?"مفعل":"موقوف",a.enabled?"ok-pill":"")}
      <button class="ghost-btn tiny" data-run="${esc(a.slug)}">تشغيل</button>
      <button class="ghost-btn tiny" data-toggle="${esc(a.id)}">${a.enabled?"إيقاف":"تفعيل"}</button></div>
   </article>`).join("")}</div>`:`<div class="empty">مفيش وكلاء بعد — اضغط «تهيئة الوكلاء الأربعة».</div>`;
  body.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=async()=>{
   const a=list.find(x=>x.id===b.dataset.toggle);
   try{await patchRow("agents",a.id,{enabled:!a.enabled});await refresh();renderAgents(c)}catch(x){toast(x.message)}
  });
  body.querySelectorAll("[data-run]").forEach(b=>b.onclick=()=>runSheet(b.dataset.run,c));
 }else if(A.tab==="orch"){
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>منسّق متعدد الوكلاء</h3></div>
   <p class="muted small-note">اكتب هدف كبير، المنسّق هيقسّمه لخطوات ويوزّعها على الوكلاء بالترتيب ويرجّع خلاصة موحّدة.</p>
   <form id="orch-form" class="ed-form"><label class="ed-field wide"><span>الهدف</span><textarea name="goal" rows="3" placeholder="مثال: جهّز خطة إطلاق المنتج الشهر الجاي"></textarea></label>
   <div class="ed-actions"><button type="submit">شغّل المنسّق</button></div></form>
   <div id="orch-out" class="muted">${A.lastOrch?`<div class="panel"><h4>آخر خلاصة</h4><pre class="file-text">${esc(A.lastOrch)}</pre></div>`:""}</div></div>`;
  $("#orch-form").onsubmit=async e=>{
   e.preventDefault();const goal=new FormData(e.target).get("goal").trim();if(!goal)return;
   const out=$("#orch-out");out.innerHTML="جارٍ التخطيط والتشغيل…";
   try{const s=await orchestrate(goal);A.lastOrch=s;const box=$("#orch-out");if(box)box.innerHTML=`<div class="panel"><h4>الخلاصة</h4><pre class="file-text">${esc(s)}</pre></div>`}
   catch(x){const box=$("#orch-out");if(box)box.innerHTML=`<p class="message">${esc(x.message)}</p>`}
  };
 }else{
  body.innerHTML=hist.length?`<div class="deadline-list">${hist.slice(0,25).map(r=>`<div class="deadline-item"><b>${esc(slugName(r.agent_slug)==="orchestrator"?"المنسّق":slugName(r.agent_slug))}</b><span>${esc(arVal(r.status))} · ${esc(relTime(r.created_at))} · ${esc((r.input||"").slice(0,60))}</span><button class="ghost-btn tiny" data-rrun="${esc(r.id)}">التفاصيل</button></div>`).join("")}</div>`:`<div class="empty">لا تشغيلات بعد.</div>`;
  body.querySelectorAll("[data-rrun]").forEach(b=>b.onclick=()=>{
   const r=hist.find(x=>x.id===b.dataset.rrun);
   openSheet("تفاصيل التشغيل",`<p><b>الوكيل:</b> ${esc(slugName(r.agent_slug))}</p><p><b>الحالة:</b> ${esc(arVal(r.status))}</p><h4>الطلب</h4><pre class="file-text">${esc(r.input||"")}</pre><h4>النتيجة</h4><pre class="file-text">${esc(r.output||"—")}</pre>`);
   $("#sheet-close").onclick=()=>$("#sheet").classList.add("hidden");
  });
 }
}

function runSheet(slug,c){
 const agent=cache.agents.find(a=>a.slug===slug);
 openSheet(`تشغيل ${agent?agent.name:slug}`,`<form id="run-form" class="ed-form">
  <label class="ed-field wide"><span>الطلب</span><textarea name="req" rows="4" placeholder="اكتب اللي عايز الوكيل يعمله"></textarea></label>
  <div class="ed-actions"><button type="submit">تشغيل</button><button type="button" class="ghost-btn" id="run-close">إغلاق</button></div></form>
  <div id="run-out" class="muted"></div>`);
 $("#run-close").onclick=()=>$("#sheet").classList.add("hidden");
 $("#run-form").onsubmit=async e=>{
  e.preventDefault();const req=new FormData(e.target).get("req").trim();if(!req)return;
  const out=$("#run-out");out.innerHTML="جارٍ التشغيل…";
  try{const text=await runAgent(slug,req);out.innerHTML=`<div class="panel"><pre class="file-text">${esc(text)}</pre></div>`}
  catch(x){out.innerHTML=`<p class="message">${esc(x.message)}</p>`}
 };
}

regPage("agents","الوكلاء",renderAgents);
})();
