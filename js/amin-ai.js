/* AMIN v3 — المحور الأول: AMIN AI (البند 1-5) + إدارة مزودي النماذج (البند 2) */
(function(){
const AI={tab:"chat",history:[],busy:false,provider:"",lastAnalysis:null,cmdResult:null};
const PROVIDERS=[["openai","OpenAI","gpt-4o-mini"],["gemini","Google Gemini","gemini-2.0-flash"],["openrouter","OpenRouter","llama-3.3-70b:free"],["custom","مزود متوافق (رابط)",""]];

function providerLabel(p){const m=PROVIDERS.find(x=>x[0]===p);return m?m[1]:p}
function activeProvider(){return AI.provider||""}

function buildContext(){
 const open=openTasks();
 const overdue=open.filter(isOverdue);
 const soon=open.filter(t=>t.due_date&&daysUntil(t.due_date)>=0&&daysUntil(t.due_date)<=7);
 const nextEvents=cache.events.filter(e=>new Date(e.starts_at)>=new Date(Date.now()-86400000)).sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at))).slice(0,10);
 return {
  today:todayYMD(),
  counts:{projects:cache.projects.length,active_projects:cache.projects.filter(p=>p.status==="active").length,open_tasks:open.length,overdue:overdue.length,due_7d:soon.length,followups:cache.followups.length,ideas:cache.ideas.length,notes:cache.notes.length,documents:cache.documents.length,events:cache.events.length,goals:cache.goals.length},
  projects:cache.projects.slice(0,40).map(p=>({name:p.name,status:p.status,due:p.due_date})),
  open_tasks:open.slice(0,60).map(t=>({title:t.title,status:t.status,priority:t.priority,due:t.due_date,project:(projectById(t.project_id)||{}).name||null})),
  overdue:overdue.slice(0,30).map(t=>({title:t.title,due:t.due_date,days_late:Math.abs(daysUntil(t.due_date)),project:(projectById(t.project_id)||{}).name||null})),
  upcoming_events:nextEvents.map(e=>({title:e.title,starts:e.starts_at,kind:e.kind})),
  followups:cache.followups.filter(f=>f.status!=="completed").slice(0,20).map(f=>({subject:f.subject,next:f.next_date,status:f.status})),
  goals:cache.goals.slice(0,20).map(g=>({title:g.title,level:g.level,progress:g.progress,target:g.target})),
  memory:cache.memory_entries.filter(m=>!m.archived).slice(0,40).map(m=>({kind:m.kind,key:m.key,value:m.value}))
 };
}
function localFacts(){
 const open=openTasks();
 const overdue=open.filter(isOverdue).sort((a,b)=>String(a.due_date).localeCompare(String(b.due_date)));
 const stalled=cache.projects.filter(p=>p.status==="active"&&!open.some(t=>t.project_id===p.id)&&!cache.tasks.some(t=>t.project_id===p.id));
 const conflicts=[];
 const byDay={};
 for(const t of open.filter(x=>x.due_date)){const k=t.due_date;(byDay[k]=byDay[k]||[]).push(t)}
 for(const [d,list] of Object.entries(byDay)){
  const critical=list.filter(t=>t.priority==="critical"||t.priority==="high");
  if(critical.length>=3)conflicts.push({date:d,reason:`${critical.length} مهام حرجة/عالية في نفس اليوم`,titles:critical.map(t=>t.title)});
 }
 for(const e of cache.events){const same=cache.events.filter(x=>x.id!==e.id&&x.starts_at===e.starts_at);if(same.length&&String(e.id)<String(same[0].id))conflicts.push({date:String(e.starts_at).slice(0,10),reason:"موعدان في نفس الوقت",titles:[e.title,same[0].title]})}
 return {overdue,stalled,conflicts,open};
}
function providerStrip(){
 return `<div class="ai-provider-strip"><span class="muted">المزود الحالي:</span><b>${esc(providerLabel(activeProvider())||"—")}</b><select id="ai-provider-pick"><option value="">تلقائي (المزود النشط)</option>${PROVIDERS.map(([k,n])=>`<option value="${k}" ${AI.provider===k?"selected":""}>${esc(n)}</option>`).join("")}</select><button type="button" class="ghost-btn" id="ai-go-settings">إدارة المفاتيح</button></div>`;
}

function renderAI(c){
 c.innerHTML=`<div class="panel"><span class="pill">AMIN INTELLIGENCE</span><h2>المساعد الذكي</h2>
  <p class="muted">يسأل عن بياناتك الحقيقية في AMIN (مشاريع، مهام، متابعات، أفكار، مواعيد، ذاكرة) بعد التحقق من صلاحيات حسابك عبر RLS.</p>
  ${providerStrip()}
  ${tabBar("ai-tabs",[["chat","محادثة"],["analysis","تحليل ذكي"],["commands","أوامر"],["memory","الذاكرة"]],AI.tab)}
  <div id="ai-body"></div></div>`;
 const pick=$("#ai-provider-pick");if(pick)pick.onchange=e=>{AI.provider=e.target.value;toast(AI.provider?`سيُستخدم ${providerLabel(AI.provider)}`:"سيُستخدم المزود النشط")};
 const gs=$("#ai-go-settings");if(gs)gs.onclick=()=>{current="settings";buildNav();render()};
 c.querySelectorAll("#ai-tabs [data-tab]").forEach(b=>b.onclick=()=>{AI.tab=b.dataset.tab;renderAI(c)});
 if(AI.tab==="chat")renderChat();
 else if(AI.tab==="analysis")renderAnalysis();
 else if(AI.tab==="commands")renderCommands();
 else renderMemory();
}

/* ---------- 1 + 5: محادثة ---------- */
function renderChat(){
 const body=$("#ai-body");if(!body)return;
 body.innerHTML=`<div class="ai-chat" id="ai-chat">${AI.history.length?AI.history.map(m=>`<div class="bubble ${m.role==="user"?"me":"ai"}"><div class="bubble-body">${m.role==="user"?esc(m.content):mdToHtml(m.content)}</div><small class="muted">${esc(m.time||"")}</small></div>`).join(""):`<div class="empty">اسأل مثلًا: «ما المهام المتأخرة؟» أو «رتّب أولوياتي هذا الأسبوع» أو «اكتب لي ملخص حالة المشاريع».</div>`}</div>
  <div class="ai-input-row"><textarea id="ai-prompt" placeholder="اكتب سؤالك عن بياناتك…"></textarea><button id="ask-ai">إرسال</button></div>
  <p class="muted small-note">تُرسل البيانات المختصرة إلى مزود النموذج المختار. لا تُرسل مفاتيحك إلى المتصفح أبدًا.</p>`;
 $("#ask-ai").onclick=sendChat;
 $("#ai-prompt").addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();sendChat()}});
}
async function sendChat(){
 const box=$("#ai-prompt"),msg=box.value.trim();if(!msg||AI.busy)return;
 AI.busy=true;AI.history.push({role:"user",content:msg,time:new Date().toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"})});
 box.value="";renderChat();
 const chat=$("#ai-chat");if(chat)chat.insertAdjacentHTML("beforeend",`<div class="bubble ai"><div class="bubble-body muted">جارٍ التفكير…</div></div>`);
 try{
  const remember=/(^|\s)(تذكر|افتكر|خزن|سجل معلومة)/.test(msg);
  const d=await aiCall({action:"chat",message:msg,context:buildContext(),history:AI.history.slice(-8).map(m=>({role:m.role,content:m.content})),provider:activeProvider()||undefined});
  AI.history.push({role:"assistant",content:d.answer||"لم تصل إجابة",time:new Date().toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"})});
  if(remember){
   const text=msg.replace(/^(تذكر|افتكر)\s*/,"").trim();
   if(text){await insertRow("memory_entries",{owner_id:user.id,kind:"preference",key:text.slice(0,120),value:text,source:"chat"});await refresh();toast("أُضيفت إلى الذاكرة طويلة المدى")}
  }
 }catch(e){AI.history.push({role:"assistant",content:"تعذر إكمال الطلب: "+e.message,time:""})}
 finally{AI.busy=false;renderChat();const chat2=$("#ai-chat");if(chat2)chat2.scrollTop=chat2.scrollHeight}
}

/* ---------- 4: تحليل ذكي ---------- */
function renderAnalysis(){
 const body=$("#ai-body");if(!body)return;
 const f=localFacts();
 const rows=[
  ["مهام متأخرة",f.overdue.length,"critical"],
  ["مشاريع نشطة بلا مهام",f.stalled.length,"warn"],
  ["تعارضات مكتشفة",f.conflicts.length,"warn"],
  ["مهام مفتوحة",f.open.length,""]
 ];
 body.innerHTML=`<div class="grid grid-4">${rows.map(([t,n,cls])=>`<article class="stat"><span>${esc(t)}</span><strong>${n}</strong><small class="muted">محسوب من بياناتك الآن</small></article>`).join("")}</div>
  <div class="toolbar"><button id="run-analysis">تشغيل التحليل الذكي</button><span class="muted">يُبنى على الأرقام الفعلية أعلاه ثم يضيف النموذج تفسيرًا واقتراحات.</span></div>
  <div id="analysis-out">${AI.lastAnalysis?analysisHtml(AI.lastAnalysis):""}</div>`;
 $("#run-analysis").onclick=async()=>{
  const out=$("#analysis-out");out.innerHTML=`<div class="panel muted">جارٍ التحليل…</div>`;
  try{
   const d=await aiCall({action:"chat",json:true,provider:activeProvider()||undefined,
    system:"أنت محلل بيانات داخل AMIN. اعتمد فقط على الأرقام المرفقة. أعد JSON بالشكل: {\"summary\":string,\"risks\":[{\"title\":string,\"detail\":string,\"severity\":\"high|medium|low\"}],\"suggestions\":[string],\"priorities\":[string]} بالعربية.",
    message:"حلّل الوضع الحالي واقترح خطوات.",context:{facts:{overdue:f.overdue.map(t=>({title:t.title,days_late:Math.abs(daysUntil(t.due_date))})),stalled:f.stalled.map(p=>p.name),conflicts:f.conflicts,open_count:f.open.length,counts:buildContext().counts}}});
   const parsed=aiJSON(d.answer);
   if(!parsed)throw new Error("لم يصل تحليل بصيغة صالحة");
   AI.lastAnalysis={...parsed,facts:f,at:new Date().toISOString()};
   out.innerHTML=analysisHtml(AI.lastAnalysis);
   await logActivity("تحليل ذكي للبيانات","ai");
  }catch(e){out.innerHTML=`<div class="panel">تعذر التحليل: ${esc(e.message)}</div>`}
 };
}
function analysisHtml(a){
 return `<div class="panel"><div class="section-head"><h3>ملخص الوضع</h3><small class="muted">${esc(relTime(a.at))}</small></div><p>${esc(a.summary||"")}</p></div>
  ${(a.risks||[]).length?`<div class="panel"><h3>مخاطر</h3><div class="risk-list">${a.risks.map(r=>`<div class="risk-item sev-${esc(r.severity||"medium")}"><b>${esc(r.title||"")}</b><span>${esc(r.detail||"")}</span></div>`).join("")}</div></div>`:""}
  ${(a.suggestions||[]).length?`<div class="panel"><h3>اقتراحات</h3><ul class="week-list">${a.suggestions.map(s=>`<li>${esc(s)}</li>`).join("")}</ul></div>`:""}
  ${(a.priorities||[]).length?`<div class="panel"><h3>أولويات اليوم</h3><ol class="week-list">${a.priorities.map(s=>`<li>${esc(s)}</li>`).join("")}</ol></div>`:""}`;
}

/* ---------- 5: أوامر باللغة الطبيعية ---------- */
const ACTIONS=[
 ["create_task","إنشاء مهمة","title, priority?, due_date?, project?"],
 ["create_project","إنشاء مشروع","name, due_date?, description?"],
 ["create_note","إنشاء ملاحظة","title, body?"],
 ["create_event","إضافة موعد","title, starts_at, ends_at?"],
 ["complete_task","إكمال مهمة","title"],
 ["add_goal","إضافة هدف","title, level?, target?"],
 ["add_memory","حفظ معلومة","key, value"],
 ["show_overdue","عرض المتأخرات",""],
 ["weekly_report","تجهيز تقرير الأسبوع",""]
];
function renderCommands(){
 const body=$("#ai-body");if(!body)return;
 body.innerHTML=`<div class="panel"><h3>نفّذ أمرًا بالعربية</h3><p class="muted">مثال: «أضف مهمة مراجعة التقرير بكرة أولوية عالية» أو «اعرض المهام المتأخرة» أو «جهز تقرير الأسبوع». تُعرض العمليات قبل تنفيذها وتحتاج تأكيدك.</p>
  <div class="ai-input-row"><textarea id="cmd-input" placeholder="اكتب الأمر…"></textarea><button id="cmd-parse">تحليل الأمر</button></div>
  <p class="muted small-note">الأوامر المدعومة: ${ACTIONS.map(a=>a[1]).join(" · ")}</p></div>
  <div id="cmd-out">${AI.cmdResult?cmdHtml(AI.cmdResult):""}</div>`;
 $("#cmd-parse").onclick=parseCommand;
}
function cmdHtml(res){
 if(res.executed)return `<div class="panel"><h3>تم التنفيذ</h3><ul class="week-list">${res.results.map(r=>`<li>${esc(r)}</li>`).join("")}</ul></div>`;
 return `<div class="panel"><h3>مراجعة قبل التنفيذ</h3>${res.actions.length?`<div class="cmd-list">${res.actions.map((a,i)=>`<div class="cmd-item"><b>${esc(actionLabel(a.type))}</b><span>${esc(JSON.stringify(a.args||{}))}</span></div>`).join("")}</div><div class="toolbar"><button id="cmd-run">تأكيد التنفيذ</button><button id="cmd-cancel" class="ghost-btn">إلغاء</button></div>`:`<p class="muted">لم أفهم أمرًا قابلًا للتنفيذ.</p>`}${res.note?`<p class="muted">${esc(res.note)}</p>`:""}</div>`;
}
function actionLabel(t){const a=ACTIONS.find(x=>x[0]===t);return a?a[1]:t}
async function parseCommand(){
 const input=$("#cmd-input"),text=input.value.trim();if(!text)return;
 const out=$("#cmd-out");out.innerHTML=`<div class="panel muted">جارٍ التحليل…</div>`;
 try{
  const d=await aiCall({action:"chat",json:true,provider:activeProvider()||undefined,
   system:`أنت محوّل أوامر داخل AMIN. أعد JSON فقط: {"actions":[{"type":string,"args":object}]}. الأنواع المسموحة: ${ACTIONS.map(a=>a[0]+"("+a[2]+")").join(", ")}. التواريخ بصيغة YYYY-MM-DD. اليوم ${todayYMD()}. لا تخترع أنواعًا غير مسموحة.`,
   message:text,context:{projects:cache.projects.map(p=>p.name),open_tasks:openTasks().slice(0,30).map(t=>t.title)}});
  const parsed=aiJSON(d.answer)||{actions:[]};
  const actions=(parsed.actions||[]).filter(a=>ACTIONS.some(x=>x[0]===a.type));
  AI.cmdResult={actions,note:parsed.note||""};
  out.innerHTML=cmdHtml(AI.cmdResult);
  const run=$("#cmd-run");if(run)run.onclick=()=>executeCommands(AI.cmdResult.actions);
  const cancel=$("#cmd-cancel");if(cancel)cancel.onclick=()=>{AI.cmdResult=null;out.innerHTML=""};
 }catch(e){out.innerHTML=`<div class="panel">تعذر التحليل: ${esc(e.message)}</div>`}
}
async function executeCommands(actions){
 const results=[];
 for(const a of actions){
  try{
   const g=a.args||{};
   if(a.type==="create_task"){
    const proj=cache.projects.find(p=>String(p.name||"").trim()===String(g.project||"").trim());
    await insertRow("tasks",{owner_id:user.id,title:String(g.title||"مهمة جديدة").slice(0,300),priority:["critical","high","medium","low"].includes(g.priority)?g.priority:"medium",due_date:/^\d{4}-\d{2}-\d{2}$/.test(g.due_date||"")?g.due_date:null,project_id:proj?proj.id:null,status:"new"});
    results.push(`مهمة أُضيفت: ${g.title}`);
   }else if(a.type==="create_project"){
    await insertRow("projects",{owner_id:user.id,name:String(g.name||"مشروع جديد").slice(0,300),status:"active",due_date:/^\d{4}-\d{2}-\d{2}$/.test(g.due_date||"")?g.due_date:null,description:g.description||null});
    results.push(`مشروع أُنشئ: ${g.name}`);
   }else if(a.type==="create_note"){
    await insertRow("notes",{owner_id:user.id,title:String(g.title||"ملاحظة").slice(0,300),body:String(g.body||"")});
    results.push(`ملاحظة أُنشئت: ${g.title}`);
   }else if(a.type==="create_event"){
    const s=g.starts_at?new Date(g.starts_at):null;
    if(!s||isNaN(s))throw new Error("تاريخ الموعد غير صالح");
    await insertRow("events",{owner_id:user.id,title:String(g.title||"موعد").slice(0,300),starts_at:s.toISOString(),ends_at:g.ends_at?new Date(g.ends_at).toISOString():null,kind:"meeting"});
    results.push(`موعد أُضيف: ${g.title}`);
   }else if(a.type==="complete_task"){
    const t=cache.tasks.find(x=>String(x.title||"").trim()===String(g.title||"").trim());
    if(!t)throw new Error(`لم أجد مهمة باسم ${g.title}`);
    await patchRow("tasks",t.id,{status:"completed",completed_at:nowISO()},t.rev);
    results.push(`مهمة أُكملت: ${t.title}`);
   }else if(a.type==="add_goal"){
    await insertRow("goals",{owner_id:user.id,title:String(g.title||"هدف").slice(0,300),level:["yearly","monthly","weekly"].includes(g.level)?g.level:"yearly",target:Number(g.target)||null,progress:0});
    results.push(`هدف أُضيف: ${g.title}`);
   }else if(a.type==="add_memory"){
    await insertRow("memory_entries",{owner_id:user.id,kind:"fact",key:String(g.key||"").slice(0,200)||String(g.value||"").slice(0,200),value:String(g.value||g.key||"")});
    results.push(`حُفظت معلومة: ${g.key||g.value}`);
   }else if(a.type==="show_overdue"){
    const od=openTasks().filter(isOverdue);
    results.push(od.length?`متأخرات (${od.length}): ${od.slice(0,10).map(t=>t.title).join("، ")}`:"لا توجد مهام متأخرة");
   }else if(a.type==="weekly_report"){
    const since=Date.now()-7*86400000;
    const done=cache.tasks.filter(t=>t.status==="completed"&&new Date(t.updated_at||t.created_at).getTime()>=since).length;
    results.push(`تقرير الأسبوع: ${done} مهمة أُغلقت، ${openTasks().length} مفتوحة، ${openTasks().filter(isOverdue).length} متأخرة`);
   }
   await logActivity("أمر طبيعي: "+actionLabel(a.type),"ai");
  }catch(e){results.push(`فشل (${actionLabel(a.type)}): ${e.message}`)}
 }
 AI.cmdResult={actions,results,executed:true};
 await refresh();
 const out=$("#cmd-out");if(out)out.innerHTML=cmdHtml(AI.cmdResult);
 toast("تم تنفيذ الأوامر");
}

/* ---------- 3: الذاكرة طويلة المدى ---------- */
function renderMemory(){
 const body=$("#ai-body");if(!body)return;
 const rows=[...cache.memory_entries].sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at)));
 body.innerHTML=`<div class="panel"><h3>ذاكرة AMIN</h3><p class="muted">تفضيلاتك ومعلومات مشاريعك وقراراتك. تُرسل مع كل محادثة كسياق، ويمكنك تعديلها أو حذفها أو أرشفتها في أي وقت.</p>
  <form id="mem-form" class="form-grid"><input name="key" placeholder="العنوان (مثال: موعد اجتماع المتابعة)" required><input name="value" placeholder="القيمة"><select name="kind"><option value="preference">تفضيل</option><option value="fact">معلومة</option><option value="project">مشروع</option><option value="decision">قرار</option></select><button>إضافة</button></form></div>
  <div class="panel table-wrap">${rows.length?`<table><thead><tr><th>العنوان</th><th>القيمة</th><th>النوع</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>${rows.map(m=>`<tr><td>${esc(m.key)}</td><td>${esc((m.value||"").slice(0,120))}</td><td>${badge(memKind(m.kind))}</td><td>${m.archived?badge("مؤرشفة","off-pill"):badge("نشطة","ok-pill")}</td><td><div class="toolbar"><button type="button" data-mem-edit="${esc(m.id)}">تعديل</button><button type="button" class="ghost-btn" data-mem-arch="${esc(m.id)}">${m.archived?"تنشيط":"أرشفة"}</button><button type="button" class="danger-btn" data-mem-del="${esc(m.id)}">حذف</button></div></td></tr>`).join("")}</tbody></table>`:`<div class="empty">لا توجد ذاكرة محفوظة بعد.</div>`}</div>`;
 $("#mem-form").onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target);
  await insertRow("memory_entries",{owner_id:user.id,kind:String(f.get("kind")),key:String(f.get("key")).slice(0,200),value:String(f.get("value")||"")});
  await logActivity("إضافة ذاكرة","memory");await refresh();renderMemory();toast("تمت الإضافة");
 };
 body.querySelectorAll("[data-mem-edit]").forEach(b=>b.onclick=async()=>{
  const m=cache.memory_entries.find(x=>x.id===b.dataset.memEdit);if(!m)return;
  const key=prompt("العنوان:",m.key);if(key===null)return;
  const value=prompt("القيمة:",m.value||"");if(value===null)return;
  const r=await patchRow("memory_entries",m.id,{key,value},m.rev);
  if(r.conflict)toast("تغيّر السجل من جهاز آخر، أعد التحميل");
  await refresh();renderMemory();toast("تم التعديل");
 });
 body.querySelectorAll("[data-mem-arch]").forEach(b=>b.onclick=async()=>{
  const m=cache.memory_entries.find(x=>x.id===b.dataset.memArch);if(!m)return;
  await patchRow("memory_entries",m.id,{archived:!m.archived},m.rev);await refresh();renderMemory();
 });
 body.querySelectorAll("[data-mem-del]").forEach(b=>b.onclick=async()=>{
  if(!confirm("حذف هذه المعلومة من الذاكرة نهائيًا؟"))return;
  await deleteRow("memory_entries",b.dataset.memDel);await refresh();renderMemory();toast("تم الحذف");
 });
}
function memKind(k){return {preference:"تفضيل",fact:"معلومة",project:"مشروع",decision:"قرار"}[k]||k}

/* ---------- 2: إعدادات المزودين ---------- */
function renderSettings(c){
 const active=cache.aiKeysActive||"openai";
 c.innerHTML=`<div class="panel"><span class="pill">AI PROVIDERS</span><h2>مزودو الذكاء الاصطناعي</h2>
  <p class="muted">مفتاح واحد نشط في كل مرة. المفتاح يُشفَّر على الخادم (AES-GCM) ولا يعود إلى المتصفح. اختر المزود ثم احفظ مفتاحه — يُختبر المفتاح قبل الحفظ.</p>
  <div id="prov-list" class="prov-list">جارٍ التحميل…</div></div>
  <div class="panel"><h3>إضافة / تحديث مفتاح</h3>
   <form id="prov-form" class="form-grid">
    <select name="provider" id="prov-select">${PROVIDERS.map(([k,n])=>`<option value="${k}">${esc(n)}</option>`).join("")}</select>
    <div class="model-row"><select name="model" id="prov-model"><option value="">الموديل (تلقائي)</option></select><button type="button" class="ghost-btn" id="prov-refresh">تحديث القائمة</button></div>
    <input name="base_url" id="prov-base" class="hidden" placeholder="https://your-endpoint/v1">
    <input name="api_key" type="password" autocomplete="off" placeholder="المفتاح" required>
    <button>حفظ المفتاح</button>
   </form>
   <p id="prov-msg" class="muted"></p>
   <small>مزود مخصص = أي خدمة متوافقة مع OpenAI (مثل خدمة محلية تفتح رابطًا عامًا). لا تضع المفتاح في ملفات المشروع.</small></div>
  <div class="panel"><h3>تثبيت التطبيق</h3><p class="muted">ثبّت AMIN على شاشة الهاتف الرئيسية ليعمل كتطبيق مستقل.</p><button id="install-app" type="button">تثبيت AMIN على هذا الجهاز</button><p id="install-note" class="muted"></p></div>`;
 loadProviders();
 loadModels($("#prov-select").value);
 $("#prov-refresh").onclick=()=>loadModels($("#prov-select").value);
 $("#prov-select").onchange=e=>{const custom=e.target.value==="custom";$("#prov-base").classList.toggle("hidden",!custom);loadModels(e.target.value)};
 $("#prov-form").onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target);const msg=$("#prov-msg");
  const btn=e.target.querySelector('button[type="submit"],button');btn.disabled=true;msg.className="muted";msg.textContent="جارٍ التحقق من المفتاح…";
  try{
   const d=await apiCall("save-ai-key",{provider:f.get("provider"),api_key:f.get("api_key"),base_url:f.get("base_url")||"",model:f.get("model")||""});
   msg.className="message ok";msg.textContent=(d.detail||"تم الحفظ")+` — المزود النشط الآن: ${providerLabel(d.provider)} (${d.model})`;
   e.target.reset();$("#prov-base").classList.add("hidden");loadProviders();await apiAudit("حفظ مفتاح مزود AI","ai_provider_keys",null,{provider:f.get("provider")});
  }catch(x){msg.className="message";msg.textContent=x.message}
  finally{btn.disabled=false}
 };
 $("#install-app").onclick=()=>{
  if(deferredInstall){deferredInstall.prompt();deferredInstall=null;return}
  $("#install-note").textContent="على iPhone: افتح التطبيق في Safari ثم مشاركة ← إضافة إلى الشاشة الرئيسية. على أندرويد: قائمة المتصفح ← تثبيت التطبيق.";
 };
}
async function loadModels(prov){
 const sel=$("#prov-model");if(!sel)return;const msg=$("#prov-msg");
 const cur=sel.value;sel.innerHTML='<option value="">جارٍ تحميل الموديلات…</option>';
 try{
  const d=await aiCall({action:"models",provider:prov||""});const list=Array.isArray(d.models)?d.models:[];
  sel.innerHTML='<option value="">الموديل (تلقائي — أول موديل مناسب)</option>'+list.map(m=>`<option value="${esc(m.id)}">${esc(m.name||m.id)} — ${esc(m.id)}</option>`).join("");
  if(cur&&list.some(m=>String(m.id)===cur))sel.value=cur;
  else if(list.length){const f=list.find(m=>String(m.id).includes("flash"))||list[0];sel.value=f.id}
  if(msg){msg.className=list.length?"muted":"message";msg.textContent=list.length?`تم تحميل ${list.length} موديل من ${providerLabel(d.provider)}`:"تعذر تحميل الموديلات: "+(d.error||"لا توجد موديلات متاحة")}
 }catch(x){
  sel.innerHTML='<option value="">الموديل (تلقائي)</option>';
  if(msg){msg.className="message";msg.textContent="تعذر تحميل الموديلات: "+x.message}
 }
}
async function loadProviders(){
 const box=$("#prov-list");if(!box)return;
 try{
  const d=await aiCall({action:"providers"});
  const rows=d.providers||[];
  cache.aiKeys=rows;
  const act=(rows.find(r=>r.is_active)||{}).provider||"";
  cache.aiKeysActive=act;
  box.innerHTML=rows.length?rows.map(r=>`<article class="prov-card ${r.is_active?"active":""}"><div><b>${esc(providerLabel(r.provider))}</b><small class="muted">${esc(r.model||"—")}${r.base_url?" · "+esc(r.base_url):""}</small></div><div class="toolbar">${r.is_active?badge("نشط","ok-pill"):`<button type="button" class="ghost-btn" data-prov-act="${esc(r.provider)}">تنشيط</button>`}<button type="button" class="danger-btn" data-prov-del="${esc(r.provider)}">حذف</button></div></article>`).join(""):`<div class="empty">لا يوجد مزود محفوظ بعد.</div>`;
  box.querySelectorAll("[data-prov-del]").forEach(b=>b.onclick=async()=>{
   if(!confirm("حذف مفتاح هذا المزود؟"))return;
   try{await apiCall("delete-ai-key",{provider:b.dataset.provDel});await apiAudit("حذف مفتاح مزود AI","ai_provider_keys",null,{provider:b.dataset.provDel});loadProviders();toast("تم الحذف")}catch(e){toast(e.message)}
  });
  box.querySelectorAll("[data-prov-act]").forEach(b=>b.onclick=async()=>{
   try{await aiCall({action:"activate",provider:b.dataset.provAct});loadProviders();toast("تم تنشيط المزود")}catch(e){toast(e.message)}
  });
 }catch(e){box.innerHTML=`<div class="panel">تعذر تحميل المزودين: ${esc(e.message)}</div>`}
}

regPage("ai","AMIN AI",renderAI);
regPage("settings","إعدادات AI",renderSettings);
AMIN.ai={aiCall,buildContext,localFacts,setTab:t=>{AI.tab=t}};
})();
