/* AMIN v3 — المحور السادس: التقويم الموحّد والأهداف السنوية (البنود 26-30) */
(function(){
const C={view:"month",anchor:new Date(),show:["events","tasks","goals"]};
const DAY=86400000;
const WEEK_AR=["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const MONTH_AR=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
const REC_AR={none:"بدون تكرار",daily:"يومي",weekly:"أسبوعي",monthly:"شهري",yearly:"سنوي"};

const startOfDay=d=>{const x=new Date(d);x.setHours(0,0,0,0);return x};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const ymd=d=>{const x=new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`};
const sameDay=(a,b)=>ymd(a)===ymd(b);
function timeStr(d){const x=new Date(d);return `${String(x.getHours()).padStart(2,"0")}:${String(x.getMinutes()).padStart(2,"0")}`}
function rangeFor(view,anchor){
 const a=startOfDay(anchor);
 if(view==="day")return [a,addDays(a,1)];
 if(view==="week"){const s=addDays(a,-a.getDay());return [s,addDays(s,7)]}
 const s=new Date(a.getFullYear(),a.getMonth(),1);const e=new Date(a.getFullYear(),a.getMonth()+1,1);
 return [addDays(s,-s.getDay()),addDays(e,7-e.getDay())];
}

/* ---------- التكرار ---------- */
function occurrences(ev,from,to){
 const out=[];
 const s=new Date(ev.starts_at); if(isNaN(s))return out;
 const dur=ev.ends_at?Math.max(0,new Date(ev.ends_at)-s):0;
 const until=ev.recurrence_until?new Date(ev.recurrence_until+"T23:59:59"):null;
 const rec=ev.recurrence||"none";
 if(rec==="none"){ if(s>=from&&s<to)out.push({start:s,end:new Date(s.getTime()+dur),ev}); return out }
 let cur=new Date(s), guard=0;
 while(cur<to&&guard++<400){
  const stop=until&&cur>until;
  if(stop)break;
  if(cur>=from)out.push({start:new Date(cur),end:new Date(cur.getTime()+dur),ev});
  if(rec==="daily")cur=addDays(cur,1);
  else if(rec==="weekly")cur=addDays(cur,7);
  else if(rec==="monthly")cur=new Date(cur.getFullYear(),cur.getMonth()+1,cur.getDate(),cur.getHours(),cur.getMinutes());
  else if(rec==="yearly")cur=new Date(cur.getFullYear()+1,cur.getMonth(),cur.getDate(),cur.getHours(),cur.getMinutes());
  else break;
 }
 return out;
}

/* ---------- تجميع كل الأنواع في تقويم واحد ---------- */
function items(from,to){
 const out=[];
 if(C.show.includes("events"))for(const ev of cache.events)out.push(...occurrences(ev,from,to).map(o=>({...o,type:"event",title:ev.title,id:ev.id,kind:ev.kind,all_day:ev.all_day,location:ev.location})));
 if(C.show.includes("tasks"))for(const t of cache.tasks){
  if(!t.due_date)continue;
  const d=new Date(t.due_date); if(isNaN(d)||d<from||d>=to)continue;
  out.push({start:d,end:new Date(d.getTime()+3600000),type:"task",title:t.title,id:t.id,all_day:true,status:t.status});
 }
 if(C.show.includes("goals"))for(const g of cache.goals){
  if(!g.due_date)continue;
  const d=new Date(g.due_date); if(isNaN(d)||d<from||d>=to)continue;
  out.push({start:d,end:new Date(d.getTime()+3600000),type:"goal",title:g.title,id:g.id,all_day:true});
 }
 return out.sort((a,b)=>a.start-b.start);
}

function conflicts(list){
 const res=[];
 const timed=list.filter(i=>!i.all_day);
 for(let i=0;i<timed.length;i++)for(let j=i+1;j<timed.length;j++){
  const a=timed[i],b=timed[j];
  if(a.start<b.end&&b.start<a.end)res.push({a,b});
 }
 return res;
}

/* ---------- العرض ---------- */
function renderCal(c){
 const [from,to]=rangeFor(C.view,C.anchor);
 const list=items(from,to);
 const conf=conflicts(list);
 const head=C.view==="month"?`${MONTH_AR[C.anchor.getMonth()]} ${C.anchor.getFullYear()}`:C.view==="week"?`أسبوع ${ymd(from)} → ${ymd(addDays(to,-1))}`:`${WEEK_AR[C.anchor.getDay()]} ${ymd(C.anchor)}`;
 c.innerHTML=`<div class="section-head"><h2>التقويم الذكي</h2><div class="toolbar">
   <button class="ghost-btn tiny" id="cp-prev">‹</button><b>${esc(head)}</b><button class="ghost-btn tiny" id="cp-next">›</button>
   <button class="ghost-btn tiny" id="cp-today">اليوم</button><button id="cp-new">+ موعد</button></div></div>
  ${tabBar("cp-tabs",[["day","يوم"],["week","أسبوع"],["month","شهر"]],C.view)}
  <div class="toolbar">${[["events","المواعيد"],["tasks","المهام"],["goals","الأهداف"]].map(([k,t])=>`<label class="pill" style="cursor:pointer"><input type="checkbox" data-show="${k}" ${C.show.includes(k)?"checked":""}> ${t}</label>`).join("")}
   <span class="muted">${list.length} عنصر في المدى</span></div>
  ${conf.length?`<div class="panel" style="border-color:#ff737d55"><b>⚠️ تعارض في المواعيد: ${conf.length}</b><ul class="week-list">${conf.slice(0,5).map(x=>`<li>${esc(x.a.title)} (${timeStr(x.a.start)}–${timeStr(x.a.end)}) يتقاطع مع ${esc(x.b.title)} (${timeStr(x.b.start)}–${timeStr(x.b.end)})</li>`).join("")}</ul></div>`:""}
  <div id="cp-grid"></div>
  <div class="panel"><div class="section-head"><h3>الأهداف السنوية ${new Date().getFullYear()}</h3><button class="ghost-btn tiny" id="cp-goal">+ هدف</button></div><div id="cp-goals"></div></div>`;
 $("#cp-prev").onclick=()=>{C.anchor=C.view==="month"?new Date(C.anchor.getFullYear(),C.anchor.getMonth()-1,1):addDays(C.anchor,C.view==="week"?-7:-1);renderCal(c)};
 $("#cp-next").onclick=()=>{C.anchor=C.view==="month"?new Date(C.anchor.getFullYear(),C.anchor.getMonth()+1,1):addDays(C.anchor,C.view==="week"?7:1);renderCal(c)};
 $("#cp-today").onclick=()=>{C.anchor=new Date();renderCal(c)};
 c.querySelectorAll("#cp-tabs [data-tab]").forEach(b=>b.onclick=()=>{C.view=b.dataset.tab;renderCal(c)});
 c.querySelectorAll("[data-show]").forEach(x=>x.onchange=()=>{C.show=x.checked?[...new Set([...C.show,x.dataset.show])]:C.show.filter(k=>k!==x.dataset.show);renderCal(c)});
 $("#cp-new").onclick=()=>eventForm(null,()=>renderCal(c));
 $("#cp-goal").onclick=()=>goalForm(()=>renderCal(c));
 drawGrid(list,conf);
 drawGoals(c);
}

function itemChip(i){
 const t=i.type==="event"?(i.all_day?"طوال اليوم":timeStr(i.start)):i.type==="task"?"مهمة":"هدف";
 const cls=i.type==="event"?"ev":i.type==="task"?"tk":"gl";
 return `<div class="cp-chip ${cls}" ${i.type==="event"?`data-ev="${esc(i.id)}"`:""} title="${esc(i.title)}"><span>${esc(t)}</span> ${esc(i.title)}</div>`;
}

function drawGrid(list,conf){
 const grid=$("#cp-grid");
 const conflictIds=new Set();
 for(const p of conf){conflictIds.add(p.a.id+":"+p.a.start.getTime());conflictIds.add(p.b.id+":"+p.b.start.getTime())}
 const mark=i=>conflictIds.has(i.id+":"+i.start.getTime())?" cp-clash":"";
 if(C.view==="month"){
  const [from,to]=rangeFor("month",C.anchor);
  let html=`<div class="panel"><div class="cp-month-head">${WEEK_AR.map(d=>`<span>${d}</span>`).join("")}</div><div class="cp-month">`;
  for(let d=new Date(from);d<to;d=addDays(d,1)){
   const day=list.filter(i=>sameDay(i.start,d));
   html+=`<div class="cp-day ${sameDay(d,new Date())?"cp-today":""} ${d.getMonth()!==C.anchor.getMonth()?"cp-dim":""}"><b>${d.getDate()}</b>${day.slice(0,4).map(i=>`<div class="cp-mini${mark(i)}" title="${esc(i.title)}">${esc(i.title.slice(0,18))}</div>`).join("")}${day.length>4?`<small class="muted">+${day.length-4}</small>`:""}</div>`;
  }
  grid.innerHTML=html+"</div></div>";
 }else if(C.view==="week"){
  const [from]=rangeFor("week",C.anchor);
  let html=`<div class="panel"><div class="cp-week">`;
  for(let k=0;k<7;k++){
   const d=addDays(from,k);
   const day=list.filter(i=>sameDay(i.start,d));
   html+=`<div class="cp-wcol ${sameDay(d,new Date())?"cp-today":""}"><b>${WEEK_AR[k]} ${d.getDate()}</b>${day.length?day.map(i=>`<div class="cp-chip-mini${mark(i)}" ${i.type==="event"?`data-ev="${esc(i.id)}"`:""}>${esc(i.title)}</div>`).join(""):`<small class="muted">—</small>`}</div>`;
  }
  grid.innerHTML=html+"</div></div>";
 }else{
  const day=list.filter(i=>sameDay(i.start,C.anchor));
  grid.innerHTML=`<div class="panel"><div class="section-head"><h3>${esc(ymd(C.anchor))}</h3><span class="muted">${day.length} عنصر</span></div>${day.length?`<div class="deadline-list">${day.map(i=>`<div class="deadline-item"><b>${esc(i.title)}</b><span>${esc(i.type==="event"?(i.all_day?"طوال اليوم":timeStr(i.start)+" – "+timeStr(i.end)):i.type==="task"?"مهمة":"هدف")}${i.location?" · "+esc(i.location):""}</span>${i.type==="event"?`<button class="ghost-btn tiny" data-ev="${esc(i.id)}">تعديل</button>`:""}</div>`).join("")}</div>`:`<div class="empty">لا شيء في هذا اليوم.</div>`}</div>`;
 }
 grid.querySelectorAll("[data-ev]").forEach(b=>b.onclick=()=>{
  const ev=cache.events.find(e=>e.id===b.dataset.ev); if(!ev)return;
  eventForm(ev,()=>{const cc=$("#cp-grid");if(cc)renderCal(document.getElementById("view")||cc.parentElement)});
 });
}

function drawGoals(c){
 const year=new Date().getFullYear();
 const goals=cache.goals.filter(g=>!g.year||Number(g.year)===year);
 const box=$("#cp-goals");
 box.innerHTML=goals.length?`<div class="deadline-list">${goals.map(g=>{
  const pct=g.target?Math.min(100,Math.round((Number(g.progress||0)/Number(g.target))*100)):Number(g.progress||0);
  return `<div class="deadline-item"><b>${esc(g.title)}</b><span>${esc(g.level||"هدف")} · ${esc(g.progress||0)}/${esc(g.target||"—")} ${esc(g.unit||"")} · ${g.due_date?esc(g.due_date):"بدون تاريخ"}</span><div class="toolbar" style="margin:0"><input type="number" min="0" max="100" value="${pct}" data-gp="${esc(g.id)}" style="width:74px"><button class="ghost-btn tiny" data-gs="${esc(g.id)}">تحديث</button></div></div>`;
 }).join("")}</div>`:`<div class="empty">لا أهداف لهذه السنة — اضغط «+ هدف».</div>`;
 box.querySelectorAll("[data-gs]").forEach(b=>b.onclick=async()=>{
  const g=goals.find(x=>x.id===b.dataset.gs);const inp=box.querySelector(`[data-gp="${b.dataset.gs}"]`);
  const pct=Math.max(0,Math.min(100,Number(inp.value||0)));
  const progress=g.target?Math.round((pct/100)*Number(g.target)):pct;
  try{await patchRow("goals",g.id,{progress});await refresh();toast("تم تحديث التقدم");drawGoals(c)}catch(x){toast(x.message)}
 });
}

function eventForm(ev,after){
 openSheet(ev?"تعديل موعد":"موعد جديد",`<form id="ev-form" class="ed-form">
  <label class="ed-field wide"><span>العنوان</span><input name="title" required value="${esc(ev?ev.title:"")}"></label>
  <label class="ed-field"><span>يبدأ</span><input name="starts_at" type="datetime-local" required value="${ev?toLocalInput(ev.starts_at):""}"></label>
  <label class="ed-field"><span>ينتهي</span><input name="ends_at" type="datetime-local" value="${ev&&ev.ends_at?toLocalInput(ev.ends_at):""}"></label>
  <label class="ed-field"><span>النوع</span><select name="kind">${["meeting","task","personal","other"].map(k=>`<option value="${k}" ${ev&&ev.kind===k?"selected":""}>${({meeting:"اجتماع",task:"مهمة",personal:"شخصي",other:"أخرى"})[k]}</option>`).join("")}</select></label>
  <label class="ed-field"><span>المكان</span><input name="location" value="${esc(ev?ev.location||"":"")}"></label>
  <label class="ed-field"><span>التكرار</span><select name="recurrence">${Object.entries(REC_AR).map(([v,t])=>`<option value="${v}" ${ev&&ev.recurrence===v?"selected":""}>${t}</option>`).join("")}</select></label>
  <label class="ed-field"><span>حتى تاريخ</span><input name="recurrence_until" type="date" value="${esc(ev&&ev.recurrence_until?ev.recurrence_until:"")}"></label>
  <label class="ed-field wide"><span>الوصف</span><textarea name="description" rows="3">${esc(ev?ev.description||"":"")}</textarea></label>
  <div class="ed-actions"><button type="submit">حفظ</button><button type="button" class="ghost-btn" id="ev-cancel">إغلاق</button>${ev?`<button type="button" class="danger-btn" id="ev-del">حذف</button>`:""}</div>
 </form><div id="ev-warn"></div>`);
 $("#ev-cancel").onclick=()=>$("#sheet").classList.add("hidden");
 const f=$("#ev-form");
 f.onsubmit=async e=>{
  e.preventDefault();const d=new FormData(f);
  const starts=new Date(d.get("starts_at"));const ends=d.get("ends_at")?new Date(d.get("ends_at")):new Date(starts.getTime()+3600000);
  const payload={owner_id:user.id,title:String(d.get("title")).trim(),starts_at:starts.toISOString(),ends_at:ends.toISOString(),kind:d.get("kind"),location:String(d.get("location")||""),recurrence:d.get("recurrence")||"none",recurrence_until:d.get("recurrence_until")||null,description:String(d.get("description")||"")};
  if(ends<=starts){$("#ev-warn").innerHTML=`<p class="message">وقت النهاية لازم يكون بعد البداية.</p>`;return}
  const clash=cache.events.filter(x=>x.id!==(ev&&ev.id)&&x.starts_at&&new Date(x.starts_at)<ends&&new Date(x.ends_at||x.starts_at)>starts);
  if(clash.length)$("#ev-warn").innerHTML=`<p class="message">تنبيه: بيتعارض مع ${clash.map(c=>esc(c.title)).join("، ")} — لو حفظت هيتسجل عادي بس هيظهر في قائمة التعارضات.</p>`;
  try{
   if(ev)await patchRow("events",ev.id,payload);else await insertRow("events",payload);
   await refresh();toast("تم الحفظ");$("#sheet").classList.add("hidden");if(after)after();
  }catch(x){$("#ev-warn").innerHTML=`<p class="message">${esc(x.message)}</p>`}
 };
 if(ev)$("#ev-del").onclick=async()=>{
  if(!confirm("حذف الموعد؟"))return;
  try{await deleteRow("events",ev.id);await refresh();$("#sheet").classList.add("hidden");if(after)after()}catch(x){toast(x.message)}
 };
}
function toLocalInput(iso){const d=new Date(iso);const p=n=>String(n).padStart(2,"0");return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`}

function goalForm(after){
 openSheet("هدف سنوي جديد",`<form id="g-form" class="ed-form">
  <label class="ed-field wide"><span>الهدف</span><input name="title" required></label>
  <label class="ed-field"><span>المستوى</span><select name="level">${[["yearly","سنوي"],["quarterly","ربع سنوي"],["monthly","شهري"]].map(([v,t])=>`<option value="${v}">${t}</option>`).join("")}</select></label>
  <label class="ed-field"><span>السنة</span><input name="year" type="number" value="${new Date().getFullYear()}"></label>
  <label class="ed-field"><span>المستهدف</span><input name="target" type="number" min="1" value="100"></label>
  <label class="ed-field"><span>الوحدة</span><input name="unit" placeholder="مهمة/ساعة/عميل"></label>
  <label class="ed-field"><span>تاريخ الاستحقاق</span><input name="due_date" type="date"></label>
  <div class="ed-actions"><button type="submit">حفظ</button><button type="button" class="ghost-btn" id="g-cancel">إغلاق</button></div>
 </form><div id="g-warn"></div>`);
 $("#g-cancel").onclick=()=>$("#sheet").classList.add("hidden");
 $("#g-form").onsubmit=async e=>{
  e.preventDefault();const d=new FormData(e.target);
  try{
   await insertRow("goals",{owner_id:user.id,title:String(d.get("title")).trim(),level:d.get("level"),year:Number(d.get("year"))||new Date().getFullYear(),target:Number(d.get("target"))||100,unit:String(d.get("unit")||""),progress:0,due_date:d.get("due_date")||null});
   await refresh();toast("تم إضافة الهدف");$("#sheet").classList.add("hidden");if(after)after();
  }catch(x){$("#g-warn").innerHTML=`<p class="message">${esc(x.message)}</p>`}
 };
}

regPage("calpro","التقويم الذكي",renderCal);
})();
