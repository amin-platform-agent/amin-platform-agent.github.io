/* AMIN v3.9 — صفحة «ذكرني» */
(function(){
const R={q:"",busy:false};
const KINDS=[["fact","معلومة"],["preference","تفضيل"],["date","تاريخ مهم"],["other","حاجة تانية"]];

function rows(){
 const q=R.q.trim().toLowerCase();
 return (cache.memory_entries||[])
  .filter(m=>!m.archived)
  .filter(m=>!q||String(m.key||"").toLowerCase().includes(q)||String(m.value||"").toLowerCase().includes(q))
  .sort((a,b)=>String(b.updated_at||b.created_at).localeCompare(String(a.updated_at||a.created_at)));
}
function kindLabel(k){const f=KINDS.find(x=>x[0]===k);return f?f[1]:"حاجة"}
function render(c){
 const list=rows();
 c.innerHTML=`<div class="section-head"><h2>ذكرني</h2><span class="pill">${list.length} حاجة محفوظة</span></div>
  <p class="muted">أي حاجة عايز تفتكرها: رقم، موعد، فكرة مؤجلة، تفضيل، أو حاجة قلت لنفسك متنساهاش. المساعد الذكي كمان بيشوف الحاجات دي ويفكّرك بيها.</p>
  <div class="panel"><form id="rem-form" class="form-grid">
   <input name="key" placeholder="اكتب الحاجة اللي عايز تفتكرها (عنوان قصير)" required maxlength="200">
   <select name="kind">${KINDS.map(([k,t])=>`<option value="${k}">${t}</option>`).join("")}</select>
   <textarea name="value" placeholder="تفاصيل إضافية (اختياري)"></textarea>
   <button type="submit">احفظها</button>
  </form></div>
  <div class="toolbar"><input id="rem-q" placeholder="دوّر في اللي حفظته…" value="${esc(R.q)}"></div>
  <div id="rem-list"></div>`;
 const f=$("#rem-form");
 f.onsubmit=async e=>{
  e.preventDefault();
  const data=new FormData(f);
  const key=String(data.get("key")||"").trim();
  if(!key)return;
  try{
   await insertRow("memory_entries",{owner_id:user.id,kind:String(data.get("kind")),key:key.slice(0,200),value:String(data.get("value")||""),archived:false});
   await refresh();toast("تم الحفظ في «ذكرني»");render(c);
  }catch(x){toast(x.message)}
 };
 const q=$("#rem-q");
 q.oninput=()=>{R.q=q.value;const box=$("#rem-list");if(box)box.innerHTML=listHtml()};
 paint();
 function listHtml(){
  const l=rows();
  if(!l.length)return `<div class="empty">${R.q?"مفيش نتائج للبحث":"لسه مفيش حاجة محفوظة — اكتب أول حاجة فوق"}</div>`;
  return `<div class="rem-grid">${l.map(m=>`<article class="rem-card">
    <div class="rem-top"><span class="pill">${esc(kindLabel(m.kind))}</span><small>${esc(relTime(m.updated_at||m.created_at))}</small></div>
    <b>${esc(m.key)}</b>
    ${m.value?`<p>${esc(m.value)}</p>`:""}
    <div class="toolbar"><button type="button" class="ghost-btn tiny" data-rem-edit="${esc(m.id)}">تعديل</button><button type="button" class="ghost-btn tiny" data-rem-arch="${esc(m.id)}">أرشفة</button><button type="button" class="danger-btn tiny" data-rem-del="${esc(m.id)}">حذف</button></div>
   </article>`).join("")}</div>`;
 }
 function paint(){
  const box=$("#rem-list");if(!box)return;
  box.innerHTML=listHtml();
  box.querySelectorAll("[data-rem-edit]").forEach(b=>b.onclick=()=>edit(b.dataset.remEdit));
  box.querySelectorAll("[data-rem-arch]").forEach(b=>b.onclick=async()=>{
   const m=(cache.memory_entries||[]).find(x=>x.id===b.dataset.remArch);if(!m)return;
   try{await patchRow("memory_entries",m.id,{archived:true},m.rev);await refresh();toast("تمت الأرشفة");render(c)}catch(x){toast(x.message)}
  });
  box.querySelectorAll("[data-rem-del]").forEach(b=>b.onclick=async()=>{
   const m=(cache.memory_entries||[]).find(x=>x.id===b.dataset.remDel);if(!m)return;
   if(!confirm("تأكيد حذف الحاجة دي؟"))return;
   try{await request(`memory_entries?id=eq.${m.id}`,"DELETE");await refresh();toast("تم الحذف");render(c)}catch(x){toast(x.message)}
  });
 }
 function edit(id){
  const m=(cache.memory_entries||[]).find(x=>x.id===id);if(!m)return;
  openSheet("تعديل",`<form id="rem-edit" class="form-grid">
   <input name="key" value="${esc(m.key)}" required maxlength="200">
   <select name="kind">${KINDS.map(([k,t])=>`<option value="${k}" ${m.kind===k?"selected":""}>${t}</option>`).join("")}</select>
   <textarea name="value">${esc(m.value||"")}</textarea>
   <button type="submit">حفظ</button></form>`);
  $("#rem-edit").onsubmit=async e=>{
   e.preventDefault();
   const d=new FormData(e.target);
   try{await patchRow("memory_entries",m.id,{key:String(d.get("key")).slice(0,200),kind:String(d.get("kind")),value:String(d.get("value")||"")},m.rev);closeSheet();await refresh();toast("تم التعديل");render(c)}catch(x){toast(x.message)}
  };
 }
}
function style(){
 if(document.getElementById("rem-style"))return;
 const s=document.createElement("style");
 s.id="rem-style";
 s.textContent=`
 .rem-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
 .rem-card{background:linear-gradient(145deg,#191927,#101019);border:1px solid var(--line);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:8px}
 .rem-top{display:flex;justify-content:space-between;align-items:center}
 .rem-card b{font-size:15px;line-height:1.6}
 .rem-card p{margin:0;color:var(--muted);font-size:13px;line-height:1.8;white-space:pre-wrap}
 .rem-card .toolbar{margin:6px 0 0}
 @media(max-width:900px){.rem-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:650px){.rem-grid{grid-template-columns:1fr}}
 `;
 document.head.appendChild(s);
}
document.addEventListener("DOMContentLoaded",style);
regPage("remember","ذكرني",render);
})();
