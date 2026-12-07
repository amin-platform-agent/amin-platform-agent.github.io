/* AMIN v3 — المحور الثالث: إدارة الوقت والإنتاجية (البنود 11-15) */
(function(){
const POMO={running:false,endsAt:0,remaining:0,taskId:null,mode:"work",seconds:25*60,breakSeconds:5*60,timer:null};
function prefs(){return (cache.settings&&cache.settings.pomodoro)||{}}
function dayStart(){return (prefs().day_start||"09:00")}
function dayEnd(){return (prefs().day_end||"21:00")}

/* ================= 11: مخطط يومي ذكي ================= */
function todayItems(){
 const today=todayYMD();
 const open=openTasks();
 const score=t=>{
  let s=0;
  if(isOverdue(t))s+=100+Math.min(30,Math.abs(daysUntil(t.due_date)));
  if(t.due_date===today)s+=60;
  else if(t.due_date&&daysUntil(t.due_date)===1)s+=30;
  s+={critical:40,high:25,medium:10,low:0}[t.priority||"medium"]||0;
  if(t.status==="in_progress")s+=15;
  return s;
 };
 return open.map(t=>({t,score:score(t)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).map(x=>x.t);
}
function buildPlan(){
 const [sh,sm]=dayStart().split(":").map(Number),[eh,em]=dayEnd().split(":").map(Number);
 let day=new Date();day.setHours(sh,sm,0,0);
 const end=new Date();end.setHours(eh,em,0,0);
 const busy=cache.events.filter(e=>ymdOf(new Date(e.starts_at))===todayYMD()).map(e=>({start:new Date(e.starts_at),end:new Date(e.ends_at||new Date(new Date(e.starts_at).getTime()+3600000)),title:e.title,kind:"event"}));
 const blocks=[];
 for(const t of todayItems()){
  const dur=Math.max(15,Math.min(180,t.estimate_minutes||45));
  let placed=false;
  for(let guard=0;guard<40&&!placed;guard++){
   const bEnd=new Date(day.getTime()+dur*60000);
   if(bEnd>end)break;
   const clash=busy.find(b=>day<b.end&&bEnd>b.start);
   if(clash){day=new Date(clash.end.getTime()+5*60000);continue}
   blocks.push({start:new Date(day),end:bEnd,task:t,dur});
   busy.push({start:new Date(day),end:bEnd,title:t.title,kind:"task",task:t});
   day=new Date(bEnd.getTime()+10*60000);
   placed=true;
  }
  if(!placed)break;
 }
 const all=[...busy].sort((a,b)=>a.start-b.start);
 return {blocks,all};
}
function renderPlan(c){
 const plan=buildPlan();
 const overdue=openTasks().filter(isOverdue);
 c.innerHTML=`<div class="section-head"><h2>مخطط اليوم</h2><div class="toolbar"><span class="muted">من ${esc(dayStart())} إلى ${esc(dayEnd())}</span><button id="plan-settings" class="ghost-btn">تعديل ساعات اليوم</button></div></div>
  ${alertPanel()}
  <div class="grid grid-4">
   <article class="stat"><span>بلوكات مجدولة</span><strong>${plan.blocks.length}</strong></article>
   <article class="stat"><span>مهام مرشحة اليوم</span><strong>${todayItems().length}</strong></article>
   <article class="stat"><span>متأخرات</span><strong>${overdue.length}</strong></article>
   <article class="stat"><span>مواعيد النهارده</span><strong>${cache.events.filter(e=>ymdOf(new Date(e.starts_at))===todayYMD()).length}</strong></article>
  </div>
  <div class="panel"><h3>الجدول المقترح</h3>
   ${plan.all.length?`<div class="day-plan">${plan.all.map(b=>`<div class="plan-row ${b.kind}"><b>${esc(fmtTime(b.start))} – ${esc(fmtTime(b.end))}</b><span>${esc(b.title)}</span>${b.kind==="task"?`<button type="button" class="ghost-btn tiny" data-start-pomo="${esc(b.task.id)}">ابدأ تركيز</button>`:`<small class="muted">موعد</small>`}</div>`).join("")}</div>`:`<p class="muted">لا مهام مستحقة اليوم — أضف استحقاقات أو أولويات لتظهر الخطة.</p>`}
   <p class="muted small-note">الترتيب مبني على: التأخير، الاستحقاق اليوم، الأولوية، والحالة. المدة من «الوقت المتوقع» للمهمة (افتراضي 45 دقيقة)، ويُتجاوز وقت المواعيد المسجلة.</p></div>`;
 $("#plan-settings").onclick=async()=>{
  const s=prompt("بداية اليوم (HH:MM)",dayStart());if(!s)return;
  const e=prompt("نهاية اليوم (HH:MM)",dayEnd());if(!e)return;
  await saveSettings({pomodoro:{...prefs(),day_start:s,day_end:e}});renderPlan(c);
 };
 c.querySelectorAll("[data-start-pomo]").forEach(b=>b.onclick=()=>{POMO.taskId=b.dataset.startPomo;current="focus";buildNav();render()});
 wireAlerts(c);
}

/* ================= 14: تنبيهات ================= */
function alerts(){
 const out=[];
 const a=(cache.settings&&cache.settings.alert_prefs)||{overdue:true,due_today:true,followups:true,events:true};
 for(const t of openTasks()){
  if(a.overdue!==false&&isOverdue(t))out.push({kind:"متأخرة",title:t.title,detail:`متأخرة ${Math.abs(daysUntil(t.due_date))} يوم`,page:"tasks"});
  if(a.due_today!==false&&t.due_date===todayYMD())out.push({kind:"اليوم",title:t.title,detail:"تستحق اليوم",page:"tasks"});
 }
 if(a.followups!==false)for(const f of cache.followups.filter(x=>x.status!=="completed"&&x.next_date&&daysUntil(x.next_date)<=0))out.push({kind:"متابعة",title:f.subject,detail:`موعدها ${f.next_date}`,page:"followups"});
 if(a.events!==false)for(const e of cache.events){const mins=(new Date(e.starts_at)-Date.now())/60000;if(mins>0&&mins<=120)out.push({kind:"موعد",title:e.title,detail:`بعد ${Math.round(mins)} دقيقة`,page:"calendar"})}
 return out;
}
function alertPanel(){
 const list=alerts();
 return `<div class="panel alert-panel"><div class="section-head"><h3>التنبيهات (${list.length})</h3><button class="ghost-btn tiny" id="alert-prefs">تخصيص</button></div>
  ${list.length?`<div class="deadline-list">${list.slice(0,8).map(x=>`<div class="deadline-item"><b>${esc(x.title)}</b><span>${esc(x.kind)} · ${esc(x.detail)}</span><button type="button" class="ghost-btn tiny" data-alert-go="${esc(x.page)}">فتح</button></div>`).join("")}</div>`:`<p class="muted">لا تنبيهات الآن.</p>`}</div>`;
}
function wireAlerts(c){
 const p=$("#alert-prefs");
 if(p)p.onclick=async()=>{
  const a=(cache.settings&&cache.settings.alert_prefs)||{overdue:true,due_today:true,followups:true,events:true};
  const v=prompt("الأنواع المطلوبة من: overdue,due_today,followups,events (أو «الكل» / «لا شيء»)",Object.entries(a).filter(([k,v])=>v).map(([k])=>k).join(","));
  if(v===null)return;
  const all=v.trim()==="الكل",none=v.trim()==="لا شيء";
  const parts=v.trim().split(",").map(s=>s.trim());
  const next={overdue:all||parts.includes("overdue"),due_today:all||parts.includes("due_today"),followups:all||parts.includes("followups"),events:all||parts.includes("events")};
  if(none){next.overdue=next.due_today=next.followups=next.events=false}
  await saveSettings({alert_prefs:next});render();
 };
 c.querySelectorAll("[data-alert-go]").forEach(b=>b.onclick=()=>{current=b.dataset.alertGo;buildNav();render()});
}

/* ================= 12: Pomodoro ================= */
function renderFocus(c){
 const tasks=openTasks();
 const p=prefs();
 c.innerHTML=`<div class="section-head"><h2>تركيز (بومودورو)</h2></div>
  <div class="panel focus-card">
   <div class="focus-ring ${POMO.mode}"><b id="pomo-clock">${fmtClock(POMO.remaining||Math.round((p.work||25)*60))}</b><small>${POMO.mode==="work"?"جلسة عمل":"راحة"}</small></div>
   <div class="focus-meta">
    <label class="ed-field"><span>المهمة</span><select id="pomo-task"><option value="">بدون مهمة</option>${tasks.map(t=>`<option value="${esc(t.id)}" ${POMO.taskId===t.id?"selected":""}>${esc(t.title)}</option>`).join("")}</select></label>
    <label class="ed-field"><span>مدة العمل (دقيقة)</span><input id="pomo-work" type="number" min="5" max="90" value="${Math.round(p.work||25)}"></label>
    <label class="ed-field"><span>الراحة (دقيقة)</span><input id="pomo-break" type="number" min="1" max="30" value="${Math.round(p.break||5)}"></label>
   </div>
   <div class="toolbar"><button id="pomo-start">${POMO.running?"إيقاف مؤقت":"ابدأ"}</button><button id="pomo-reset" class="ghost-btn">تصفير</button><button id="pomo-finish" class="ghost-btn">إنهاء وتسجيل</button></div>
   <p class="muted small-note">كل جلسة تُسجَّل في تتبع الوقت وتُربط بالمهمة والمشروع.</p>
  </div>
  <div class="panel"><h3>جلسات اليوم</h3>${sessionList()}</div>`;
 const ts=$("#pomo-task");if(ts)ts.onchange=e=>POMO.taskId=e.target.value||null;
 $("#pomo-start").onclick=()=>{
  const w=Math.max(1,Number($("#pomo-work").value)||25),b=Math.max(1,Number($("#pomo-break").value)||5);
  saveSettings({pomodoro:{...prefs(),work:w,break:b}});
  if(POMO.running){stopTicking();POMO.running=false;renderFocus(c);return}
  if(!POMO.remaining)POMO.remaining=(POMO.mode==="work"?w:b)*60;
  POMO.seconds=w*60;POMO.breakSeconds=b*60;
  POMO.running=true;POMO.endsAt=Date.now()+POMO.remaining*1000;
  startTicking(c);renderFocus(c);
 };
 $("#pomo-reset").onclick=()=>{stopTicking();POMO.running=false;POMO.mode="work";POMO.remaining=Math.round((prefs().work||25))*60;renderFocus(c)};
 $("#pomo-finish").onclick=async()=>{
  stopTicking();POMO.running=false;
  const work=Math.round((prefs().work||25)*60);
  const elapsed=Math.max(1,Math.round((work-Math.min(POMO.remaining,work))/60));
  await logSession(elapsed);
  POMO.remaining=work;POMO.mode="work";
  renderFocus(c);
 };
}
function fmtClock(s){const m=Math.floor(s/60),x=s%60;return `${String(m).padStart(2,"0")}:${String(x).padStart(2,"0")}`}
function startTicking(c){
 stopTicking();
 POMO.timer=setInterval(()=>{
  POMO.remaining=Math.max(0,Math.round((POMO.endsAt-Date.now())/1000));
  const el=document.getElementById("pomo-clock");
  if(el)el.textContent=fmtClock(POMO.remaining);
  if(POMO.remaining<=0){
   stopTicking();POMO.running=false;
   if(navigator.vibrate)navigator.vibrate([200,100,200]);
   if(POMO.mode==="work"){logSession(Math.round(POMO.seconds/60)).then(()=>{POMO.mode="break";POMO.remaining=POMO.breakSeconds;render()})}
   else{POMO.mode="work";POMO.remaining=POMO.seconds;render()}
  }
 },500);
}
function stopTicking(){if(POMO.timer){clearInterval(POMO.timer);POMO.timer=null}}
async function logSession(minutes){
 const t=POMO.taskId?taskById(POMO.taskId):null;
 await insertRow("time_entries",{owner_id:user.id,task_id:t?t.id:null,project_id:t?t.project_id:null,kind:"pomodoro",seconds:minutes*60,started_at:new Date(Date.now()-minutes*60000).toISOString(),ended_at:nowISO()});
 await logActivity("جلسة تركيز "+minutes+" دقيقة","time");
 await refresh();
}
function sessionList(){
 const today=cache.time_entries.filter(e=>ymdOf(new Date(e.started_at))===todayYMD());
 if(!today.length)return `<p class="muted">لا جلسات اليوم.</p>`;
 return `<div class="table-wrap"><table><thead><tr><th>المهمة</th><th>النوع</th><th>المدة</th><th>الوقت</th></tr></thead><tbody>${today.map(e=>`<tr><td>${esc((taskById(e.task_id)||{}).title||"—")}</td><td>${esc(e.kind==="pomodoro"?"تركيز":"يدوي")}</td><td>${Math.round(e.seconds/60)} د</td><td>${esc(fmtTime(e.started_at))}</td></tr>`).join("")}</tbody></table></div>`;
}

/* ================= 13: تتبع الوقت مقابل المتوقع ================= */
function renderTime(c){
 const byTask={};
 for(const e of cache.time_entries){const k=e.task_id||"none";(byTask[k]=byTask[k]||[]).push(e)}
 const rows=cache.tasks.map(t=>({t,logged:(byTask[t.id]||[]).reduce((a,b)=>a+b.seconds,0)/60,est:t.estimate_minutes||null})).filter(r=>r.logged>0||r.est);
 const totalLogged=cache.time_entries.reduce((a,e)=>a+e.seconds,0)/60;
 const totalEst=cache.tasks.reduce((a,t)=>a+(t.estimate_minutes||0),0);
 c.innerHTML=`<div class="section-head"><h2>تتبع الوقت</h2><button id="log-manual">+ تسجيل وقت يدوي</button></div>
  <div class="grid grid-4">
   <article class="stat"><span>وقت مسجّل</span><strong>${Math.round(totalLogged)} د</strong></article>
   <article class="stat"><span>وقت متوقع</span><strong>${totalEst} د</strong></article>
   <article class="stat"><span>الفرق</span><strong>${Math.round(totalLogged-totalEst)} د</strong></article>
   <article class="stat"><span>جلسات</span><strong>${cache.time_entries.length}</strong></article>
  </div>
  <div class="panel table-wrap">${rows.length?`<table><thead><tr><th>المهمة</th><th>المتوقع</th><th>المسجّل</th><th>الفرق</th><th>النسبة</th></tr></thead><tbody>${rows.map(r=>{const d=r.logged-(r.est||0);return `<tr><td>${esc(r.t.title)}</td><td>${r.est?r.est+" د":"—"}</td><td>${Math.round(r.logged)} د</td><td class="${d>0?"late":""}">${d>0?"+":""}${Math.round(d)} د</td><td>${r.est?pct(r.logged,r.est)+"%":"—"}</td></tr>`}).join("")}</tbody></table>`:`<div class="empty">لا يوجد وقت مسجل بعد. سجّل جلسة تركيز أو وقت يدوي.</div>`}</div>`;
 $("#log-manual").onclick=async()=>{
  const t=prompt("اسم المهمة (أو اتركه فارغًا):","")||"";
  const mins=Number(prompt("عدد الدقائق:","30"));
  if(!mins||mins<=0)return toast("عدد دقائق غير صالح");
  const task=cache.tasks.find(x=>x.title===t);
  await insertRow("time_entries",{owner_id:user.id,task_id:task?task.id:null,project_id:task?task.project_id:null,kind:"manual",seconds:Math.round(mins*60),started_at:nowISO(),ended_at:nowISO()});
  await refresh();renderTime(c);toast("تم التسجيل");
 };
}

/* ================= 15: تحليل الإنتاجية ================= */
function renderInsights(c){
 const days=[...Array(14)].map((_,i)=>ymdOf(new Date(Date.now()-(13-i)*86400000)));
 const doneByDay={},timeByDay={};
 for(const t of cache.tasks){if(t.status==="completed"&&t.completed_at){const d=ymdOf(new Date(t.completed_at));doneByDay[d]=(doneByDay[d]||0)+1}}
 for(const e of cache.time_entries){const d=ymdOf(new Date(e.started_at));timeByDay[d]=(timeByDay[d]||0)+e.seconds/60}
 const done7=days.slice(-7).reduce((a,d)=>a+(doneByDay[d]||0),0);
 const done30=cache.tasks.filter(t=>t.status==="completed"&&t.completed_at&&new Date(t.completed_at)>=new Date(Date.now()-30*86400000)).length;
 const open=openTasks().length;
 const maxDone=Math.max(1,...days.map(d=>doneByDay[d]||0));
 const maxTime=Math.max(1,...days.map(d=>Math.round(timeByDay[d]||0)));
 c.innerHTML=`<div class="section-head"><h2>تحليل الإنتاجية</h2><span class="muted">آخر 14 يوم</span></div>
  <div class="grid grid-4">
   <article class="stat"><span>أُغلقت هذا الأسبوع</span><strong>${done7}</strong></article>
   <article class="stat"><span>أُغلقت آخر 30 يوم</span><strong>${done30}</strong></article>
   <article class="stat"><span>مفتوحة الآن</span><strong>${open}</strong></article>
   <article class="stat"><span>معدل الإنجاز</span><strong>${pct(done7,done7+open)}%</strong></article>
  </div>
  <div class="panel"><h3>مهام أُغلقت يوميًا</h3><div class="bars">${days.map(d=>`<div class="bar-col" title="${d}: ${doneByDay[d]||0}"><span style="height:${((doneByDay[d]||0)/maxDone)*100}%"></span><small>${d.slice(8)}</small></div>`).join("")}</div></div>
  <div class="panel"><h3>دقائق العمل المسجلة</h3><div class="bars">${days.map(d=>`<div class="bar-col alt" title="${d}: ${Math.round(timeByDay[d]||0)} د"><span style="height:${((timeByDay[d]||0)/maxTime)*100}%"></span><small>${d.slice(8)}</small></div>`).join("")}</div></div>
  <div class="panel"><h3>ملخص</h3><ul class="week-list"><li>متوسط الإغلاق اليومي (14 يوم): <b>${(days.reduce((a,d)=>a+(doneByDay[d]||0),0)/14).toFixed(1)}</b></li><li>إجمالي وقت مسجّل (14 يوم): <b>${Math.round(days.reduce((a,d)=>a+(timeByDay[d]||0),0))}</b> دقيقة</li><li>متأخرات حالية: <b>${openTasks().filter(isOverdue).length}</b></li></ul></div>`;
}

regPage("plan","خطة اليوم",renderPlan);
regPage("focus","تركيز",renderFocus);
regPage("time","تتبع الوقت",renderTime);
regPage("insights","الإنتاجية",renderInsights);
AMIN.time={alerts,alertPanel,wireAlerts};
})();
