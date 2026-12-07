/* AMIN v3 — المحور الرابع: المعرفة والبحث (البنود 16-20) */
(function(){
const K={tab:"notes",q:""};

function renderKnowledge(c){
 const notes=[...cache.notes].sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at)));
 const docs=cache.documents;
 c.innerHTML=`<div class="section-head"><h2>مركز المعرفة</h2><div class="toolbar"><button id="k-new">+ ملاحظة</button><span class="muted">${notes.length} ملاحظة · ${docs.length} مستند</span></div></div>
  ${tabBar("k-tabs",[["notes","الملاحظات"],["docs","المستندات"],["recent","أحدث ما عُدّل"]],K.tab)}
  <div id="k-body"></div>`;
 c.querySelectorAll("#k-tabs [data-tab]").forEach(b=>b.onclick=()=>{K.tab=b.dataset.tab;renderKnowledge(c)});
 $("#k-new").onclick=()=>openNote(null);
 const body=$("#k-body");
 if(K.tab==="notes"){
  body.innerHTML=notes.length?`<div class="note-grid">${notes.map(n=>`<article class="note-card" data-open-note="${esc(n.id)}"><div class="note-top"><b>${esc(n.title)}</b>${n.pinned?badge("مثبتة","ok-pill"):""}</div><p class="muted">${esc((n.body||"").replace(/[#*`>\-]/g," ").slice(0,110)||"بدون نص")}</p><div class="note-meta">${(n.tags||[]).slice(0,3).map(t=>badge(t)).join("")}${n.project_id?badge((projectById(n.project_id)||{}).name||"مشروع"):""}<small class="muted">${esc(relTime(n.updated_at||n.created_at))}</small></div></article>`).join("")}</div>`:`<div class="empty">لا ملاحظات بعد — اضغط «+ ملاحظة».</div>`;
  body.querySelectorAll("[data-open-note]").forEach(el=>el.onclick=()=>openNote(el.dataset.openNote));
 }else if(K.tab==="docs"){
  body.innerHTML=docs.length?`<div class="table-wrap"><table><thead><tr><th>المستند</th><th>الوسوم</th><th>الأهمية</th><th>المشروع</th><th>حُدّث</th></tr></thead><tbody>${docs.map(d=>`<tr><td>${esc(d.title)}</td><td>${(d.tags||[]).map(t=>badge(t)).join(" ")}</td><td>${esc(d.importance||3)}</td><td>${esc((projectById(d.project_id)||{}).name||"—")}</td><td>${esc(relTime(d.updated_at))}</td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">لا مستندات في مركز المعرفة بعد.</div>`;
 }else{
  const items=[...notes.map(n=>({t:n.title,at:n.updated_at,type:"ملاحظة"})),...docs.map(d=>({t:d.title,at:d.updated_at,type:"مستند"}))].sort((a,b)=>String(b.at).localeCompare(String(a.at))).slice(0,20);
  body.innerHTML=items.length?`<div class="deadline-list">${items.map(i=>`<div class="deadline-item"><b>${esc(i.t)}</b><span>${esc(i.type)} · ${esc(relTime(i.at))}</span></div>`).join("")}</div>`:`<div class="empty">لا يوجد بعد.</div>`;
 }
}
function openNote(id){
 const n=id?cache.notes.find(x=>String(x.id)===String(id)):null;
 const links=n?(cache.note_links||[]).filter(l=>(l.source_type==="note"&&l.source_id===n.id)||(l.target_type==="note"&&l.target_id===n.id)):[];
 openSheet(n?"تعديل ملاحظة":"ملاحظة جديدة",`
  <form id="note-form" class="ed-form">
   <label class="ed-field wide"><span>العنوان</span><input name="title" required value="${esc(n?n.title:"")}"></label>
   <div class="ed-field wide"><span>المحتوى (Markdown)</span>
    <div class="md-toolbar">${[["H2","## "],["B","**"],["I","*"],["•","- "],["جدول","| عمود | عمود |\\n|---|---|\\n|  |  |"],["اقتباس","> "],["رابط","[نص](https://)"],["صورة","![وصف](https://)"]].map(([l,s])=>`<button type="button" data-ins="${esc(s)}">${esc(l)}</button>`).join("")}</div>
    <textarea id="note-body" name="body" rows="9">${esc(n?n.body:"")}</textarea>
   </div>
   <label class="ed-field"><span>الوسوم (مفصولة بفاصلة)</span><input name="tags" value="${esc((n&&n.tags||[]).join(", "))}"></label>
   <label class="ed-field"><span>المشروع</span><select name="project_id"><option value="">بدون</option>${cache.projects.map(p=>`<option value="${esc(p.id)}" ${n&&n.project_id===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>
   <div class="ed-actions"><button type="submit">حفظ</button><button type="button" class="ghost-btn" id="note-preview">معاينة</button><button type="button" class="ghost-btn" id="note-close">إغلاق</button>${n?`<button type="button" class="danger-btn" id="note-del">حذف</button>`:""}</div>
  </form>
  <div id="note-preview-box" class="panel hidden"></div>
  ${n?`<div class="sub-block"><div class="section-head"><h3>الروابط</h3></div>
   ${links.length?`<ul class="week-list">${links.map(l=>`<li>${esc(linkLabel(l))} <button type="button" class="link-btn" data-link-del="${esc(l.id)}">إزالة</button></li>`).join("")}</ul>`:`<p class="muted">لا روابط.</p>`}
   <form id="link-form" class="inline-form"><select name="target"><option value="">اربط بمشروع/مهمة/فكرة/مستند…</option>${linkTargets().map(o=>`<option value="${esc(o.type)}|${esc(o.id)}">${esc(o.typeAr)}: ${esc(o.title)}</option>`).join("")}</select><button>ربط</button></form></div>`:""}`);
 const form=$("#note-form");
 form.querySelectorAll("[data-ins]").forEach(b=>b.onclick=()=>{
  const ta=$("#note-body"),ins=b.dataset.ins,pos=ta.selectionStart||ta.value.length;
  ta.value=ta.value.slice(0,pos)+ins+ta.value.slice(pos);ta.focus();ta.selectionStart=ta.selectionEnd=pos+ins.length;
 });
 $("#note-close").onclick=closeSheet;
 $("#note-preview").onclick=()=>{const box=$("#note-preview-box");box.classList.toggle("hidden");box.innerHTML=mdToHtml($("#note-body").value)};
 form.onsubmit=async e=>{
  e.preventDefault();const f=new FormData(form);
  const data={title:String(f.get("title")).slice(0,300),body:String(f.get("body")||""),tags:String(f.get("tags")||"").split(",").map(s=>s.trim()).filter(Boolean),project_id:f.get("project_id")||null};
  try{
   if(n){const r=await patchRow("notes",n.id,data,n.rev);if(r.conflict)toast("الملاحظة تغيّرت من جهاز آخر")}
   else await insertRow("notes",{owner_id:user.id,...data});
   await logActivity(n?"تعديل ملاحظة":"إنشاء ملاحظة","note",n?n.id:null);
   closeSheet();await refresh();render();toast("تم الحفظ");
  }catch(x){toast(x.message)}
 };
 const del=$("#note-del");if(del)del.onclick=async()=>{if(!confirm("حذف الملاحظة؟"))return;await deleteRow("notes",n.id);closeSheet();await refresh();render()};
 const lf=$("#link-form");if(lf)lf.onsubmit=async e=>{
  e.preventDefault();const v=new FormData(lf).get("target");if(!v)return;
  const [type,id]=v.split("|");
  try{await insertRow("note_links",{owner_id:user.id,source_type:"note",source_id:n.id,target_type:type,target_id:id});await refresh();openNote(n.id)}catch(x){toast(x.message)}
 };
 document.querySelectorAll("[data-link-del]").forEach(b=>b.onclick=async()=>{await deleteRow("note_links",b.dataset.linkDel);await refresh();openNote(n.id)});
}
function linkTargets(){
 return [
  ...cache.projects.map(p=>({type:"project",typeAr:"مشروع",id:p.id,title:p.name})),
  ...cache.tasks.slice(0,100).map(t=>({type:"task",typeAr:"مهمة",id:t.id,title:t.title})),
  ...cache.ideas.map(i=>({type:"idea",typeAr:"فكرة",id:i.id,title:i.title})),
  ...cache.documents.map(d=>({type:"document",typeAr:"مستند",id:d.id,title:d.title}))
 ];
}
function linkLabel(l){
 const [type,id]=l.source_type==="note"?[l.target_type,l.target_id]:[l.source_type,l.source_id];
 const map={project:()=>(projectById(id)||{}).name,task:()=>(taskById(id)||{}).title,idea:()=>(cache.ideas.find(x=>x.id===id)||{}).title,document:()=>(cache.documents.find(x=>x.id===id)||{}).title,note:()=>(cache.notes.find(x=>x.id===id)||{}).title};
 const name=(map[type]||(()=>id))()||id;
 const typeAr={project:"مشروع",task:"مهمة",idea:"فكرة",document:"مستند",note:"ملاحظة"}[type]||type;
 return `${typeAr}: ${name}`;
}

function renderSearch(c){
 c.innerHTML=`<div class="section-head"><h2>البحث</h2></div>
  <div class="panel"><form id="gs-form" class="inline-form"><input id="gs-q" placeholder="ابحث في كل الأنواع…" value="${esc(K.q)}"><button>بحث</button></form>
   <p class="muted small-note">بحث نصي فوري في المهام والمشاريع والملاحظات والمستندات والأفكار والمتابعات والمواعيد والذاكرة والأهداف والقرارات. البحث بالمعنى يحتاج مفتاح OpenAI؛ مع Google Gemini بيشتغل البحث النصي المرتّب بدلًا منه.</p></div>
  <div class="panel"><div class="section-head"><h3>بحث دلالي بالمعنى</h3><button class="ghost-btn tiny" id="sem-index">فهرسة المحتوى</button></div>
   <form id="sem-form" class="inline-form"><input id="sem-q" placeholder="اسأل بالمعنى…"><button>بحث دلالي</button></form>
   <div id="sem-out" class="muted small-note">عدد المقاطع المفهرسة: <span id="sem-count">…</span></div></div>
  <div id="gs-out"></div>`;
 $("#gs-form").onsubmit=e=>{e.preventDefault();K.q=$("#gs-q").value.trim();runSearch()};
 $("#sem-form").onsubmit=async e=>{
  e.preventDefault();const q=$("#sem-q").value.trim();if(!q)return;
  const out=$("#sem-out");out.innerHTML="جارٍ البحث الدلالي…";
  try{
   const emb=await aiCall({action:"embed",input:[q]});
   if(!emb.vectors||!emb.vectors.length)throw new Error("تعذر توليد تضمين للسؤال");
   const rows=await request("rpc/api_match_embeddings","POST",{p_query:emb.vectors[0],p_count:8});
   out.innerHTML=rows.length?`<div class="deadline-list">${rows.map(r=>`<div class="deadline-item"><b>${esc((r.content||"").slice(0,120))}</b><span>${esc(r.source_type)} · تشابه ${(r.score*100).toFixed(0)}%</span></div>`).join("")}</div>`:`<p class="muted">لا نتائج دلالية. فهرس المحتوى أولًا.</p>`;
  }catch(x){
   K.q=q; runSearch();
   out.innerHTML=`<p class="muted small-note">البحث بالمعنى غير مفعّل على المزود الحالي (${esc(x.message)}). النتائج اللي تحت من بحث نصي مرتّب في كل الأنواع.</p>`;
  }
 };
 $("#sem-index").onclick=async()=>{
  const out=$("#sem-out");out.innerHTML="جارٍ الفهرسة…";
  try{
   const sources=[...cache.notes.map(n=>({type:"note",id:n.id,text:`${n.title}\n${n.body||""}`})),...cache.documents.map(d=>({type:"document",id:d.id,text:`${d.title}\n${d.extracted_text||d.summary||""}`})),...cache.memory_entries.map(m=>({type:"memory",id:m.id,text:`${m.key}: ${m.value}`}))].filter(s=>s.text.trim().length>10);
   if(!sources.length)throw new Error("لا يوجد محتوى للفهرسة بعد");
   let done=0;
   for(const s of sources){
    const chunks=chunkText(s.text,1200);
    for(const [i,chunk] of chunks.entries()){
     const emb=await aiCall({action:"embed",input:[chunk]});
     if(!emb.vectors||!emb.vectors[0])continue;
     await request("embeddings?on_conflict=source_type,source_id,chunk_index","POST",{owner_id:user.id,source_type:s.type,source_id:s.id,chunk_index:i,content:chunk,embedding:emb.vectors[0],model:emb.model});
     done++;
    }
   }
   await refresh();
   out.innerHTML=`تمت فهرسة ${done} مقطع من ${sources.length} مصدر.`;
  }catch(x){out.innerHTML=`<p class="muted small-note">الفهرسة بالمعنى غير متاحة على المزود الحالي: ${esc(x.message)}. البحث النصي شغال عادي في نفس الصفحة.</p>`}
 };
 runSearch();
 request("embeddings?select=id&limit=1000").then(r=>{const el=$("#sem-count");if(el)el.textContent=r.length}).catch(()=>{});
}
function chunkText(t,size){const out=[];for(let i=0;i<t.length;i+=size)out.push(t.slice(i,i+size));return out.length?out:[t]}
function runSearch(){
 const out=$("#gs-out");if(!out)return;
 const q=K.q.toLowerCase();
 if(!q){out.innerHTML=`<div class="empty">اكتب كلمة للبحث.</div>`;return}
 const hit=v=>String(v||"").toLowerCase().includes(q);
 const res=[
  ...cache.tasks.filter(t=>hit(t.title)||hit(t.description)).map(t=>({type:"مهمة",title:t.title,sub:label(STATUS_AR,t.status),page:"tasks"})),
  ...cache.projects.filter(p=>hit(p.name)||hit(p.description)).map(p=>({type:"مشروع",title:p.name,sub:label(STATUS_AR,p.status),page:"projects"})),
  ...cache.notes.filter(n=>hit(n.title)||hit(n.body)||(n.tags||[]).some(hit)).map(n=>({type:"ملاحظة",title:n.title,sub:relTime(n.updated_at),page:"knowledge"})),
  ...cache.documents.filter(d=>hit(d.title)||hit(d.extracted_text)||hit(d.summary)).map(d=>({type:"مستند",title:d.title,sub:relTime(d.updated_at),page:"knowledge"})),
  ...cache.ideas.filter(i=>hit(i.title)||hit(i.description)).map(i=>({type:"فكرة",title:i.title,sub:label(STATUS_AR,i.status),page:"ideas"})),
  ...cache.followups.filter(f=>hit(f.subject)||hit(f.contact_name)).map(f=>({type:"متابعة",title:f.subject,sub:f.contact_name||"",page:"followups"})),
  ...cache.events.filter(e=>hit(e.title)||hit(e.description)).map(e=>({type:"موعد",title:e.title,sub:fmtDateTime(e.starts_at),page:"calendar"})),
  ...cache.memory_entries.filter(m=>hit(m.key)||hit(m.value)).map(m=>({type:"ذاكرة",title:m.key,sub:(m.value||"").slice(0,60),page:"ai"})),
  ...cache.goals.filter(g=>hit(g.title)).map(g=>({type:"هدف",title:g.title,sub:g.level,page:"goals"})),
  ...cache.decisions.filter(d=>hit(d.title)||hit(d.decision)||hit(d.problem)).map(d=>({type:"قرار",title:d.title,sub:d.status,page:"decisions"}))
 ];
 out.innerHTML=res.length?`<div class="panel"><div class="section-head"><h3>${res.length} نتيجة</h3></div><div class="deadline-list">${res.slice(0,60).map(r=>`<div class="deadline-item"><b>${esc(r.title)}</b><span>${esc(r.type)}${r.sub?" · "+esc(r.sub):""}</span><button type="button" class="ghost-btn tiny" data-goto="${esc(r.page)}">فتح</button></div>`).join("")}</div></div>`:`<div class="empty">لا نتائج لـ «${esc(K.q)}»</div>`;
 out.querySelectorAll("[data-goto]").forEach(b=>b.onclick=()=>{current=b.dataset.goto;buildNav();render()});
}

regPage("knowledge","مركز المعرفة",renderKnowledge);
regPage("search","البحث",renderSearch);
AMIN.knowledge={openNote,runSearch};
})();
