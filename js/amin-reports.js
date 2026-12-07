/* AMIN v3 — المحور السابع: التقارير والتحليلات (البنود 31-35) */
(function(){
const R={tab:"kpi",hist:8};
const DAY=86400000;
const pct=(a,b)=>b?Math.round((a/b)*100):0;
const daysBetween=(a,b)=>Math.round((new Date(b)-new Date(a))/DAY);
const fmtDate=d=>d?new Date(d).toLocaleDateString("ar-EG",{day:"2-digit",month:"2-digit",year:"numeric"}):"—";

function kpis(){
 const tasks=cache.tasks||[];
 const DONE=new Set(["completed","done"]);const done=tasks.filter(t=>DONE.has(t.status));
 const open=tasks.filter(t=>!DONE.has(t.status)&&t.status!=="cancelled");
 const overdue=open.filter(t=>t.due_date&&new Date(t.due_date)<new Date());
 const withDue=done.filter(t=>t.due_date&&t.completed_at);
 const onTime=withDue.filter(t=>new Date(t.completed_at)<=new Date(t.due_date+"T23:59:59"));
 const durations=done.filter(t=>t.completed_at).map(t=>daysBetween(t.created_at,t.completed_at)).filter(n=>n>=0);
 const secs=(cache.time_entries||[]).reduce((s,e)=>s+Number(e.seconds||0),0);
 const projects=cache.projects||[];
 const activeProjects=projects.filter(p=>p.status==="active");
 return {
  total:tasks.length,done:done.length,open:open.length,overdue:overdue.length,
  completion:pct(done.length,tasks.length),
  onTime:pct(onTime.length,withDue.length),
  avgDays:durations.length?(durations.reduce((a,b)=>a+b,0)/durations.length):0,
  hours:Math.round(secs/3600*10)/10,
  projects:projects.length,activeProjects:activeProjects.length,
  followups:(cache.followups||[]).filter(f=>!["converted","cancelled","done"].includes(f.status)).length,
  decisions:(cache.decisions||[]).filter(d=>d.status==="open").length,
  goals:(cache.goals||[]).length
 };
}
function bar(label,value,max,unit){
 const p=max?Math.min(100,Math.round((value/max)*100)):0;
 return `<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;font-size:12px"><span>${esc(label)}</span><b>${esc(value)}${unit?esc(unit):""}</b></div><div style="height:8px;background:#22222f;border-radius:6px;overflow:hidden;margin-top:5px"><div style="width:${p}%;height:100%;background:linear-gradient(90deg,#7654d6,#a78bfa)"></div></div></div>`;
}

/* ---------- تحليل تاريخي ---------- */
function historyWeeks(n){
 const now=new Date();now.setHours(0,0,0,0);
 const out=[];
 for(let k=n-1;k>=0;k--){
  const end=new Date(now.getTime()-k*7*DAY+DAY);
  const start=new Date(end.getTime()-7*DAY);
  const doneIn=cache.tasks.filter(t=>t.completed_at&&new Date(t.completed_at)>=start&&new Date(t.completed_at)<end).length;
  const createdIn=cache.tasks.filter(t=>new Date(t.created_at)>=start&&new Date(t.created_at)<end).length;
  const lbl=d=>`${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`;
  out.push({label:lbl(start),start,end,doneIn,createdIn});
 }
 return out;
}

/* ---------- توقع التأخير ---------- */
function riskList(){
 const open=(cache.tasks||[]).filter(t=>!["completed","done","cancelled"].includes(t.status));
 const deps=cache.task_dependencies||[];
 return open.map(t=>{
  let score=0;const why=[];
  if(t.due_date){
   const d=daysBetween(new Date(),t.due_date);
   if(d<0){score+=50;why.push(`متأخرة ${Math.abs(d)} يوم`)}
   else if(d<=2){score+=30;why.push("الموعد خلال يومين")}
   else if(d<=7){score+=15;why.push("الموعد خلال أسبوع")}
  }else{score+=8;why.push("بدون تاريخ استحقاق")}
  if(t.priority==="high"||t.priority==="urgent"){score+=20;why.push("أولوية عالية")}
  const blockers=deps.filter(x=>x.task_id===t.id);
  if(blockers.length){score+=10*blockers.length;why.push(`${blockers.length} تبعية`)}
  if(t.status==="blocked"){score+=15;why.push("متوقفة")}
  if(t.estimate_minutes&&t.estimate_minutes>240){score+=5;why.push("تقدير طويل")}
  return {task:t,score:Math.min(100,score),why};
 }).sort((a,b)=>b.score-a.score);
}

/* ---------- تقرير للطباعة ---------- */
function reportHtml(){
 const k=kpis();
 const hist=historyWeeks(R.hist);
 const risks=riskList().slice(0,10);
 const rows=hist.map(h=>`<tr><td>${h.label}</td><td>${h.doneIn}</td><td>${h.createdIn}</td></tr>`).join("");
 return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير AMIN — ${new Date().toLocaleDateString("ar-EG")}</title>
 <style>body{font-family:system-ui,sans-serif;padding:28px;color:#111}h1{font-size:22px}h2{font-size:16px;margin-top:24px;border-bottom:1px solid #ddd;padding-bottom:6px}table{width:100%;border-collapse:collapse;font-size:13px}td,th{border:1px solid #ddd;padding:7px;text-align:right}.kpi{display:inline-block;border:1px solid #ddd;border-radius:10px;padding:10px 14px;margin:6px}</style></head><body>
 <h1>تقرير AMIN</h1><p>تاريخ التقرير: ${new Date().toLocaleString("ar-EG")} · صاحب الحساب: ${esc(user.email||"")}</p>
 <h2>المؤشرات</h2>
 <div><span class="kpi">المهام: ${k.total}</span><span class="kpi">مكتملة: ${k.done}</span><span class="kpi">مفتوحة: ${k.open}</span><span class="kpi">متأخرة: ${k.overdue}</span><span class="kpi">نسبة الإنجاز: ${k.completion}%</span><span class="kpi">الالتزام بالمواعيد: ${k.onTime}%</span><span class="kpi">متوسط الإنجاز: ${k.avgDays.toFixed(1)} يوم</span><span class="kpi">ساعات مسجلة: ${k.hours}</span></div>
 <h2>الاتجاه الأسبوعي (آخر ${R.hist} أسابيع)</h2><table><tr><th>الأسبوع</th><th>مكتملة</th><th>جديدة</th></tr>${rows}</table>
 <h2>أعلى مهام في خطر التأخير</h2><table><tr><th>المهمة</th><th>الخطر</th><th>الأسباب</th></tr>${risks.map(r=>`<tr><td>${esc(r.task.title)}</td><td>${r.score}%</td><td>${esc(r.why.join("، "))}</td></tr>`).join("")||`<tr><td colspan="3">لا مهام مفتوحة</td></tr>`}</table>
 <p style="margin-top:26px;font-size:11px;color:#666">تم توليد التقرير من AMIN — للطباعة استخدم Ctrl/Cmd+P واختر «حفظ كـPDF».</p>
 </body></html>`;
}
function openReport(){
 const html=reportHtml();
 const w=window.open("","_blank");
 if(!w){toast("المتصفح منع فتح النافذة — اسمح بالنوافذ المنبثقة");return}
 w.document.write(html);w.document.close();
 setTimeout(()=>{try{w.print()}catch(_){}},600);
}
function downloadReport(){
 const blob=new Blob([reportHtml()],{type:"text/html;charset=utf-8"});
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`amin-report-${new Date().toISOString().slice(0,10)}.html`;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}

/* ---------- مركز القرارات ---------- */
const DEC_STATUS={open:"مفتوح",decided:"تم القرار",review:"تحت المراجعة",closed:"مغلق"};
function renderDecisions(){
 const list=[...(cache.decisions||[])].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 return `<div class="section-head"><h3>مركز القرارات</h3><button id="dec-new">+ قرار</button></div>
  ${list.length?`<div class="deadline-list">${list.map(d=>`<div class="deadline-item"><b>${esc(d.title)}</b><span>${esc(DEC_STATUS[d.status]||d.status||"مفتوح")} · ${esc(fmtDate(d.created_at))}${d.review_at?" · مراجعة "+esc(fmtDate(d.review_at)):""}</span><div class="toolbar" style="margin:0"><button class="ghost-btn tiny" data-dec="${esc(d.id)}">فتح</button></div></div>`).join("")}</div>`:`<div class="empty">لا قرارات مسجلة بعد.</div>`}`;
}
function decisionForm(d,after){
 openSheet(d?"قرار: "+d.title:"قرار جديد",`<form id="dec-form" class="ed-form">
  <label class="ed-field wide"><span>العنوان</span><input name="title" required value="${esc(d?d.title:"")}"></label>
  <label class="ed-field wide"><span>المشكلة</span><textarea name="problem" rows="3">${esc(d?d.problem||"":"")}</textarea></label>
  <label class="ed-field wide"><span>البدائل (سطر لكل بديل)</span><textarea name="options" rows="3">${esc(d?(d.options||""):"")}</textarea></label>
  <label class="ed-field wide"><span>القرار</span><textarea name="decision" rows="3">${esc(d?d.decision||"":"")}</textarea></label>
  <label class="ed-field wide"><span>المبررات</span><textarea name="rationale" rows="2">${esc(d?d.rationale||"":"")}</textarea></label>
  <label class="ed-field"><span>الحالة</span><select name="status">${Object.entries(DEC_STATUS).map(([v,t])=>`<option value="${v}" ${d&&d.status===v?"selected":""}>${t}</option>`).join("")}</select></label>
  <label class="ed-field"><span>تاريخ المراجعة</span><input name="review_at" type="date" value="${esc(d&&d.review_at?d.review_at:"")}"></label>
  <div class="ed-actions"><button type="submit">حفظ</button><button type="button" class="ghost-btn" id="dec-cancel">إغلاق</button>${d?`<button type="button" class="danger-btn" id="dec-del">حذف</button>`:""}</div>
 </form><div id="dec-warn"></div>`);
 $("#dec-cancel").onclick=()=>$("#sheet").classList.add("hidden");
 $("#dec-form").onsubmit=async e=>{
  e.preventDefault();const f=new FormData(e.target);
  const payload={owner_id:user.id,title:String(f.get("title")).trim(),problem:String(f.get("problem")||""),options:String(f.get("options")||""),decision:String(f.get("decision")||""),rationale:String(f.get("rationale")||""),status:f.get("status"),review_at:f.get("review_at")||null};
  if(payload.status==="decided"&&!payload.decided_at)payload.decided_at=new Date().toISOString();
  try{
   if(d)await patchRow("decisions",d.id,payload);else await insertRow("decisions",payload);
   await refresh();toast("تم الحفظ");$("#sheet").classList.add("hidden");if(after)after();
  }catch(x){$("#dec-warn").innerHTML=`<p class="message">${esc(x.message)}</p>`}
 };
 if(d)$("#dec-del").onclick=async()=>{
  if(!confirm("حذف القرار؟"))return;
  try{await deleteRow("decisions",d.id);await refresh();$("#sheet").classList.add("hidden");if(after)after()}catch(x){toast(x.message)}
 };
}

/* ---------- الصفحة ---------- */
function renderReports(c){
 const k=kpis();
 const hist=historyWeeks(R.hist);
 const risks=riskList();
 const maxHist=Math.max(1,...hist.map(h=>Math.max(h.doneIn,h.createdIn)));
 c.innerHTML=`<div class="section-head"><h2>التقارير والتحليلات</h2><div class="toolbar"><button id="rep-print">تقرير للطباعة/PDF</button><button class="ghost-btn tiny" id="rep-dl">تنزيل HTML</button></div></div>
  ${tabBar("rp-tabs",[["kpi","المؤشرات"],["hist","التحليل التاريخي"],["risk","توقع التأخير"],["dec","القرارات"]],R.tab)}
  <div id="rp-body"></div>`;
 c.querySelectorAll("#rp-tabs [data-tab]").forEach(b=>b.onclick=()=>{R.tab=b.dataset.tab;renderReports(c)});
 $("#rep-print").onclick=openReport;
 $("#rep-dl").onclick=downloadReport;
 const body=$("#rp-body");
 if(R.tab==="kpi"){
  body.innerHTML=`<div class="panel">
   <div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
    ${[["المهام الكلية",k.total],["مكتملة",k.done],["مفتوحة",k.open],["متأخرة",k.overdue]].map(([l,v])=>`<article class="stat"><span>${l}</span><strong>${v}</strong><span>محسوب من القاعدة</span></article>`).join("")}
   </div>
   ${bar("نسبة الإنجاز",k.completion,100,"%")}
   ${bar("الالتزام بالمواعيد",k.onTime,100,"%")}
   ${bar("متوسط زمن الإنجاز",Number(k.avgDays.toFixed(1)),14," يوم")}
   ${bar("ساعات مسجّلة",k.hours,Math.max(10,k.hours)," س")}
   <p class="muted small-note">مشاريع نشطة: ${k.activeProjects}/${k.projects} · متابعات مفتوحة: ${k.followups} · قرارات مفتوحة: ${k.decisions} · أهداف: ${k.goals}</p>
  </div>`;
 }else if(R.tab==="hist"){
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>آخر ${R.hist} أسابيع</h3><span class="muted">مكتملة / جديدة</span></div>
   <div class="table-wrap"><table><thead><tr><th>الأسبوع</th><th>مكتملة</th><th>جديدة</th><th>الاتجاه</th></tr></thead><tbody>
   ${hist.map(h=>`<tr><td data-label="الأسبوع">${h.label}</td><td data-label="مكتملة">${h.doneIn}</td><td data-label="جديدة">${h.createdIn}</td><td data-label="الاتجاه"><div style="height:10px;background:#22222f;border-radius:6px;overflow:hidden"><div style="width:${Math.round(h.doneIn/maxHist*100)}%;height:100%;background:#55d6a0"></div></div></td></tr>`).join("")}
   </tbody></table></div></div>`;
 }else if(R.tab==="risk"){
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>مهام مفتوحة بترتيب خطر التأخير</h3><span class="muted">${risks.length} مهمة</span></div>
   ${risks.length?`<div class="deadline-list">${risks.map(r=>`<div class="deadline-item"><b>${esc(r.task.title)}</b><span>${esc(r.why.join(" · "))}${r.task.due_date?" · الاستحقاق "+esc(fmtDate(r.task.due_date)):""}</span><strong style="color:${r.score>=60?"#ff737d":r.score>=35?"#f4bd63":"#55d6a0"}">${r.score}%</strong></div>`).join("")}</div>`:`<div class="empty">مفيش مهام مفتوحة.</div>`}</div>`;
 }else{
  body.innerHTML=`<div class="panel">${renderDecisions()}</div>`;
  $("#dec-new").onclick=()=>decisionForm(null,()=>renderReports(c));
  body.querySelectorAll("[data-dec]").forEach(b=>b.onclick=()=>{
   const d=(cache.decisions||[]).find(x=>x.id===b.dataset.dec);
   if(d)decisionForm(d,()=>renderReports(c));
  });
 }
}

regPage("reports","التقارير وKPIs",renderReports);
})();
