/* AMIN v3 — المحور الثاني: المشاريع والمهام (البنود 6-10) */
(function(){
const COLS=[["new","جديدة"],["in_progress","قيد التنفيذ"],["waiting","بانتظار"],["completed","مكتملة"]];
const PRIO=["critical","high","medium","low"];
let ganttZoom="week";

/* ================= 6: Kanban ================= */
function renderKanban(c){
 const filter=(cache.settings&&cache.settings.ui_prefs&&cache.settings.ui_prefs.kanbanProject)||"";
 const tasks=openOrDone().filter(t=>!filter||t.project_id===filter);
 const byCol={};for(const [k] of COLS)byCol[k]=tasks.filter(t=>t.status===k||(k==="new"&&!COLS.some(x=>x[0]===t.status))).sort((a,b)=>(a.position||0)-(b.position||0)||String(a.created_at).localeCompare(String(b.created_at)));
 c.innerHTML=`<div class="section-head"><h2>لوحة كانبان</h2><div class="toolbar"><select id="kb-project"><option value="">كل المشاريع</option>${cache.projects.map(p=>`<option value="${esc(p.id)}" ${filter===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select><button id="kb-add">+ مهمة</button></div></div>
  <div class="kanban" id="kanban">${COLS.map(([k,label])=>`<div class="kb-col" data-col="${k}"><div class="kb-head"><b>${label}</b><span class="pill">${byCol[k].length}</span></div><div class="kb-body" data-drop="${k}">${byCol[k].map(card).join("")||'<div class="kb-empty">اسحب مهمة هنا</div>'}</div></div>`).join("")}</div>`;
 $("#kb-project").onchange=async e=>{await saveSettings({ui_prefs:{...((cache.settings&&cache.settings.ui_prefs)||{}),kanbanProject:e.target.value}});renderKanban(c)};
 $("#kb-add").onclick=()=>openTaskSheet(null);
 wire(c);
}
function openOrDone(){return cache.tasks}
function card(t){
 const proj=projectById(t.project_id);
 const late=isOverdue(t);
 const sub=cache.subtasks.filter(s=>s.task_id===t.id);
 const done=sub.filter(s=>s.is_completed).length;
 return `<article class="kb-card ${late?"late":""}" draggable="true" data-task="${esc(t.id)}">
  <div class="kb-card-top"><span class="prio prio-${esc(t.priority||"medium")}">${esc(label(PRIORITY_AR,t.priority))}</span>${t.due_date?`<small class="${late?"late":""}">${esc(fmtShort(t.due_date))}</small>`:""}</div>
  <b>${esc(t.title)}</b>
  ${proj?`<small class="muted">${esc(proj.name)}</small>`:""}
  ${sub.length?`<div class="kb-sub">${progressBar(done,sub.length)}</div>`:""}
  <div class="kb-move">${COLS.filter(([k])=>k!==t.status).map(([k,l])=>`<button type="button" data-move="${esc(t.id)}" data-to="${k}" title="نقل إلى ${l}">${l.slice(0,3)}</button>`).join("")}</div>
 </article>`;
}
function wire(c){
 const kb=$("#kanban");if(!kb)return;
 kb.querySelectorAll(".kb-card").forEach(el=>{
  el.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/plain",el.dataset.task);el.classList.add("dragging")});
  el.addEventListener("dragend",()=>el.classList.remove("dragging"));
  el.onclick=e=>{if(e.target.closest("[data-move]"))return;openTaskSheet(el.dataset.task)};
 });
 kb.querySelectorAll("[data-drop]").forEach(zone=>{
  zone.addEventListener("dragover",e=>{e.preventDefault();zone.classList.add("over")});
  zone.addEventListener("dragleave",()=>zone.classList.remove("over"));
  zone.addEventListener("drop",async e=>{e.preventDefault();zone.classList.remove("over");const id=e.dataTransfer.getData("text/plain");if(id)await moveTask(id,zone.dataset.drop)});
 });
 kb.querySelectorAll("[data-move]").forEach(b=>b.onclick=async e=>{e.stopPropagation();await moveTask(b.dataset.move,b.dataset.to)});
}
async function moveTask(id,to){
 const t=taskById(id);if(!t)return;
 const patch={status:to};
 if(to==="completed")patch.completed_at=nowISO();
 if(to!=="completed")patch.completed_at=null;
 const pos=cache.tasks.filter(x=>x.status===to).length;
 patch.position=pos;
 const r=await patchRow("tasks",id,patch,t.rev);
 if(r.conflict){toast("السجل تغيّر من جهاز آخر — أعد التحميل");await refresh();return}
 await logActivity("نقل مهمة إلى "+label(STATUS_AR,to),"task",id);
 await refresh();render();
}

/* ================= 7: Gantt ================= */
function renderGantt(c){
 const rows=cache.tasks.filter(t=>(t.start_date||t.due_date)&&t.status!=="cancelled").map(t=>{
  const s=t.start_date||t.due_date, e=t.due_date||t.start_date;
  return {...t,_s:s,_e:e< s?s:e};
 }).sort((a,b)=>a._s.localeCompare(b._s));
 if(!rows.length){c.innerHTML=`<div class="empty">أضف تواريخ بداية/استحقاق للمهام لعرض مخطط جانت.</div>`;return}
 const all=rows.flatMap(r=>[r._s,r._e]);
 const min=new Date(all.reduce((a,b)=>a<b?a:b)+"T00:00:00"),max=new Date(all.reduce((a,b)=>a>b?a:b)+"T00:00:00");
 const total=Math.max(1,Math.round((max-min)/86400000)+1);
 const todayIdx=Math.round((new Date(todayYMD()+"T00:00:00")-min)/86400000);
 const deps=cache.task_dependencies;
 const conflict=depConflict();
 c.innerHTML=`<div class="section-head"><h2>مخطط جانت</h2><div class="toolbar"><span class="muted">${total} يوم · من ${esc(fmtShort(ymdOf(min)))} إلى ${esc(fmtShort(ymdOf(max)))}</span></div></div>
  <div class="panel gantt-wrap"><div class="gantt">
   ${rows.map(r=>{
    const start=Math.round((new Date(r._s+"T00:00:00")-min)/86400000),len=Math.round((new Date(r._e+"T00:00:00")-new Date(r._s+"T00:00:00"))/86400000)+1;
    const late=isOverdue(r);
    const depOn=deps.filter(d=>d.task_id===r.id).map(d=>taskById(d.depends_on_id)).filter(Boolean);
    return `<div class="gantt-row"><div class="gantt-label" title="${esc(r.title)}"><span class="prio prio-${esc(r.priority||"medium")}"></span>${esc(r.title)}${depOn.length?`<small class="muted"> ⛓ ${depOn.length}</small>`:""}</div>
      <div class="gantt-track"><div class="gantt-bar ${late?"late":""} ${r.status==="completed"?"done":""}" style="inset-inline-start:${(start/total)*100}%;width:${Math.max(2,(len/total)*100)}%" title="${esc(r.title)} · ${esc(r._s)} → ${esc(r._e)}"></div></div></div>`;
   }).join("")}
   ${todayIdx>=0&&todayIdx<total?`<div class="gantt-today" style="inset-inline-start:${(todayIdx/total)*100}%"></div>`:""}
  </div></div>
  ${conflict.length?`<div class="panel"><h3>تعارضات الجدول</h3><div class="risk-list">${conflict.map(x=>`<div class="risk-item sev-high"><b>${esc(x.title)}</b><span>${esc(x.detail)}</span></div>`).join("")}</div></div>`:""}`;
}
function depConflict(){
 const out=[];
 for(const d of cache.task_dependencies){
  const t=taskById(d.task_id),p=taskById(d.depends_on_id);
  if(!t||!p)continue;
  const tStart=t.start_date||t.due_date,pEnd=p.due_date||p.start_date;
  if(tStart&&pEnd&&pEnd>tStart)out.push({title:t.title,detail:`تعتمد على «${p.title}» التي تنتهي ${pEnd} بعد بداية هذه المهمة ${tStart}`});
  if(p.status==="completed"&&t.status==="new")out.push({title:t.title,detail:`الاعتمادية «${p.title}» مكتملة — يمكن البدء فيها الآن`});
 }
 return out;
}

/* ================= 8: المهام الفرعية + 9: الاعتماديات ================= */
async function openTaskSheet(id){
 const t=id?taskById(id):null;
 const subs=t?cache.subtasks.filter(s=>s.task_id===t.id).sort((a,b)=>(a.position||0)-(b.position||0)):[];
 const deps=t?cache.task_dependencies.filter(d=>d.task_id===t.id):[];
 const done=subs.filter(s=>s.is_completed).length;
 openSheet(t?"تفاصيل المهمة":"مهمة جديدة",`
  <form id="ts-form" class="ed-form">
   <label class="ed-field wide"><span>العنوان</span><input name="title" required value="${esc(t?t.title:"")}"></label>
   <label class="ed-field"><span>الحالة</span><select name="status">${COLS.concat([["cancelled","ملغاة"]]).map(([k,l])=>`<option value="${k}" ${t&&t.status===k?"selected":""}>${l}</option>`).join("")}</select></label>
   <label class="ed-field"><span>الأولوية</span><select name="priority">${PRIO.map(k=>`<option value="${k}" ${t&&t.priority===k?"selected":""}>${label(PRIORITY_AR,k)}</option>`).join("")}</select></label>
   <label class="ed-field"><span>المشروع</span><select name="project_id"><option value="">بدون مشروع</option>${cache.projects.map(p=>`<option value="${esc(p.id)}" ${t&&t.project_id===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>
   <label class="ed-field"><span>البداية</span><input type="date" name="start_date" value="${esc(t&&t.start_date||"")}"></label>
   <label class="ed-field"><span>الاستحقاق</span><input type="date" name="due_date" value="${esc(t&&t.due_date||"")}"></label>
   <label class="ed-field"><span>الوقت المتوقع (دقيقة)</span><input type="number" name="estimate_minutes" min="0" value="${esc(t&&t.estimate_minutes||"")}"></label>
   <label class="ed-field"><span>التكرار</span><select name="recurrence">${[["none","بدون"],["daily","يومي"],["weekly","أسبوعي"],["monthly","شهري"]].map(([k,l])=>`<option value="${k}" ${t&&(t.recurrence||"none")===k?"selected":""}>${l}</option>`).join("")}</select></label>
   <label class="ed-field wide"><span>التفاصيل</span><textarea name="description" rows="2">${esc(t&&t.description||"")}</textarea></label>
   <div class="ed-actions"><button type="submit">حفظ</button><button type="button" class="ghost-btn" id="ts-cancel">إغلاق</button>${t?`<button type="button" class="danger-btn" id="ts-del">حذف</button>`:""}</div>
  </form>
  ${t?`<div class="sub-block"><div class="section-head"><h3>المهام الفرعية</h3><span class="pill">${done}/${subs.length}</span></div>
    ${subs.length?progressBar(done,subs.length):""}
    <div class="sub-list">${subs.map(s=>`<label class="sub-item"><input type="checkbox" data-sub-toggle="${esc(s.id)}" ${s.is_completed?"checked":""}><span>${esc(s.title)}</span><button type="button" class="danger-btn tiny" data-sub-del="${esc(s.id)}">×</button></label>`).join("")}</div>
    <form id="sub-form" class="inline-form"><input name="title" placeholder="مهمة فرعية جديدة" required><button>إضافة</button></form></div>
   <div class="sub-block"><div class="section-head"><h3>الاعتماديات</h3></div>
    ${deps.length?`<ul class="week-list">${deps.map(d=>{const p=taskById(d.depends_on_id);return `<li>تعتمد على: <b>${esc(p?p.title:"—")}</b> <button type="button" class="link-btn" data-dep-del="${esc(d.id)}">إزالة</button></li>`}).join("")}</ul>`:`<p class="muted">لا اعتماديات.</p>`}
    <form id="dep-form" class="inline-form"><select name="depends_on_id"><option value="">اختر مهمة تعتمد عليها…</option>${cache.tasks.filter(x=>x.id!==t.id).map(x=>`<option value="${esc(x.id)}">${esc(x.title)}</option>`).join("")}</select><button>إضافة اعتمادية</button></form>
    <div id="dep-msg" class="muted"></div></div>`:""}`);
 $("#ts-cancel").onclick=closeSheet;
 $("#ts-form").onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target);
  const data={title:String(f.get("title")),status:String(f.get("status")),priority:String(f.get("priority")),project_id:f.get("project_id")||null,start_date:f.get("start_date")||null,due_date:f.get("due_date")||null,estimate_minutes:f.get("estimate_minutes")?Number(f.get("estimate_minutes")):null,recurrence:String(f.get("recurrence")||"none"),description:f.get("description")||null};
  if(data.status==="completed"&&(!t||t.status!=="completed"))data.completed_at=nowISO();
  try{
   if(t){const r=await patchRow("tasks",t.id,data,t.rev);if(r.conflict){toast("تغيّر السجل من جهاز آخر");}}
   else await insertRow("tasks",{owner_id:user.id,...data,position:cache.tasks.filter(x=>x.status===data.status).length});
   await logActivity(t?"تعديل مهمة":"إنشاء مهمة","task",t?t.id:null);
   closeSheet();await refresh();render();toast("تم الحفظ");
  }catch(x){toast(x.message)}
 };
 const del=$("#ts-del");if(del)del.onclick=async()=>{if(!confirm("حذف المهمة نهائيًا؟"))return;await deleteRow("tasks",t.id);closeSheet();await refresh();render();toast("تم الحذف")};
 const sf=$("#sub-form");if(sf)sf.onsubmit=async e=>{
  e.preventDefault();const title=new FormData(e.target).get("title");
  await insertRow("subtasks",{owner_id:user.id,task_id:t.id,title:String(title).slice(0,300),position:subs.length});
  await refresh();openTaskSheet(t.id);
 };
 document.querySelectorAll("[data-sub-toggle]").forEach(b=>b.onchange=async()=>{
  const s=cache.subtasks.find(x=>x.id===b.dataset.subToggle);if(!s)return;
  await patchRow("subtasks",s.id,{is_completed:b.checked},s.rev);await refresh();openTaskSheet(t.id);
 });
 document.querySelectorAll("[data-sub-del]").forEach(b=>b.onclick=async()=>{await deleteRow("subtasks",b.dataset.subDel);await refresh();openTaskSheet(t.id)});
 document.querySelectorAll("[data-dep-del]").forEach(b=>b.onclick=async()=>{await deleteRow("task_dependencies",b.dataset.depDel);await refresh();openTaskSheet(t.id)});
 const df=$("#dep-form");if(df)df.onsubmit=async e=>{
  e.preventDefault();const dep=new FormData(e.target).get("depends_on_id");const msg=$("#dep-msg");
  if(!dep){msg.textContent="اختر مهمة.";return}
  if(wouldCycle(t.id,dep)){msg.textContent="لا يمكن: هذا ينشئ اعتمادية دائرية.";return}
  try{await insertRow("task_dependencies",{owner_id:user.id,task_id:t.id,depends_on_id:dep});await refresh();openTaskSheet(t.id)}catch(x){msg.textContent=x.message}
 };
}
function wouldCycle(taskId,depId){
 const graph={};
 for(const d of cache.task_dependencies){(graph[d.task_id]=graph[d.task_id]||[]).push(d.depends_on_id)}
 const seen=new Set();const stack=[depId];
 while(stack.length){
  const cur=stack.pop();if(cur===taskId)return true;
  if(seen.has(cur))continue;seen.add(cur);
  for(const n of graph[cur]||[])stack.push(n);
 }
 return false;
}

/* ================= 10: قوالب المشاريع ================= */
function renderTemplates(c){
 const tpls=cache.project_templates;
 c.innerHTML=`<div class="section-head"><h2>قوالب المشاريع</h2><span class="muted">قالب = مجموعة مهام بأولويات ومدد جاهزة</span></div>
  <div class="panel"><h3>قالب جديد من مشروع موجود</h3><form id="tpl-from-project" class="form-grid"><select name="project_id" required>${cache.projects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select><input name="name" placeholder="اسم القالب"><button>حفظ كقالب</button></form>
  <p class="muted">ينسخ مهام المشروع كقالب قابل لإعادة الاستخدام في أي وقت.</p></div>
  <div class="panel"><h3>قالب سريع</h3><form id="tpl-quick" class="form-grid"><input name="name" placeholder="اسم القالب" required><input name="tasks" placeholder="مهام مفصولة بفاصلة"><button>إنشاء قالب</button></form></div>
  <div class="panel"><h3>القوالب المحفوظة</h3>${tpls.length?`<div class="tpl-list">${tpls.map(t=>`<article class="tpl-card"><div><b>${esc(t.name)}</b><small class="muted">${(t.payload&&t.payload.tasks||[]).length} مهمة</small></div><div class="toolbar"><button type="button" data-tpl-use="${esc(t.id)}">إنشاء مشروع</button><button type="button" class="danger-btn" data-tpl-del="${esc(t.id)}">حذف</button></div></article>`).join("")}</div>`:`<div class="empty">لا قوالب بعد.</div>`}</div>`;
 $("#tpl-from-project").onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target);const pid=f.get("project_id");
  const p=projectById(pid);if(!p)return;
  const tasks=cache.tasks.filter(t=>t.project_id===pid).map(t=>({title:t.title,priority:t.priority,estimate_minutes:t.estimate_minutes||null,offset_days:t.due_date?Math.max(0,Math.round((new Date(t.due_date)-new Date(todayYMD()))/86400000)):null}));
  await insertRow("project_templates",{owner_id:user.id,name:String(f.get("name")||p.name).slice(0,200),description:p.description||null,payload:{tasks}});
  await refresh();renderTemplates(c);toast("تم حفظ القالب");
 };
 $("#tpl-quick").onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target);
  const tasks=String(f.get("tasks")||"").split(",").map(s=>s.trim()).filter(Boolean).map((t,i)=>({title:t,priority:"medium",offset_days:i*2}));
  await insertRow("project_templates",{owner_id:user.id,name:String(f.get("name")).slice(0,200),payload:{tasks}});
  await refresh();renderTemplates(c);toast("تم إنشاء القالب");
 };
 c.querySelectorAll("[data-tpl-del]").forEach(b=>b.onclick=async()=>{if(!confirm("حذف القالب؟"))return;await deleteRow("project_templates",b.dataset.tplDel);await refresh();renderTemplates(c)});
 c.querySelectorAll("[data-tpl-use]").forEach(b=>b.onclick=async()=>{
  const tpl=cache.project_templates.find(x=>x.id===b.dataset.tplUse);if(!tpl)return;
  const name=prompt("اسم المشروع الجديد:",tpl.name);if(!name)return;
  const proj=await insertRow("projects",{owner_id:user.id,name:name.slice(0,200),status:"active",description:tpl.description||null});
  const tasks=(tpl.payload&&tpl.payload.tasks)||[];
  for(const [i,t] of tasks.entries()){
   const due=t.offset_days!=null?ymdOf(new Date(Date.now()+t.offset_days*86400000)):null;
   await insertRow("tasks",{owner_id:user.id,project_id:proj.id,title:String(t.title||"مهمة").slice(0,300),priority:PRIO.includes(t.priority)?t.priority:"medium",estimate_minutes:t.estimate_minutes||null,due_date:due,status:"new",position:i});
  }
  await logActivity("إنشاء مشروع من قالب","project",proj.id);
  await refresh();current="kanban";buildNav();render();toast(`تم إنشاء «${name}» بـ${tasks.length} مهمة`);
 });
}

regPage("kanban","كانبان",renderKanban);
regPage("gantt","جانت",renderGantt);
regPage("templates","قوالب المشاريع",renderTemplates);
AMIN.tasks={openTaskSheet,depConflict,moveTask};
})();
