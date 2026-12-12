/* AMIN v3.9 — الهيكل الجديد: الرئيسية + مركز التطوير */
(function(){
const PRIMARY=["home","tasks","remember","ideas","calendar","users","prefs","dev"];
window.AMIN_NAV=PRIMARY;

const CATALOG=[
 {id:"tasks",t:"المهام",d:"أضف مهمة، تابعها، وحدّد لها تذكير",g:"✅"},
 {id:"remember",t:"ذكرني",d:"حاجات عايز تفتكرها في أي وقت",g:"🧠"},
 {id:"ideas",t:"الأفكار",d:"اكتب فكرتك والمساعد يساعدك تحوّلها لخطوات",g:"💡"},
 {id:"calendar",t:"التقويم",d:"أيام فيها مهام أو مواعيد أو تذكيرات واضحة بالعين",g:"📅"},
 {id:"prefs",t:"الإعدادات",d:"لون الموقع، حجم الخط، بريدك، كلمة السر، صورتك",g:"⚙️"},
 {id:"dev",t:"التطوير",d:"كل الأدوات الباقية: مشاريع، تقارير، وكلاء، ملفات وأكثر",g:"🧩"}
];
const DEV=[
 {id:"overview",t:"نظرة عامة",d:"لوحة الأرقام والمواعيد القريبة"},
 {id:"projects",t:"المشاريع",d:"كل مشروع بموعده وحالته"},
 {id:"followups",t:"المتابعات",d:"مين مستني رد ومين محتاج متابعة"},
 {id:"activity",t:"سجل النشاط",d:"آخر العمليات على بياناتك"},
 {id:"week",t:"الأسبوع",d:"ملخص آخر ٧ أيام"},
 {id:"kanban",t:"كانبان",d:"أعمدة سحب وإفلات للمهام"},
 {id:"gantt",t:"جانت",d:"خط زمني للمشاريع والمهام"},
 {id:"templates",t:"قوالب المشاريع",d:"ابدأ مشروع من قالب جاهز"},
 {id:"plan",t:"خطة اليوم",d:"ترتيب المهام على ساعات يومك"},
 {id:"focus",t:"تركيز",d:"بومودورو مربوط بمهمة"},
 {id:"time",t:"تتبع الوقت",d:"الوقت المستغرق مقابل المتوقع"},
 {id:"insights",t:"الإنتاجية",d:"أرقامك واتجاهك خلال الفترة"},
 {id:"knowledge",t:"مركز المعرفة",d:"ملاحظات ومستندات وروابط"},
 {id:"search",t:"البحث",d:"بحث نصي في كل الأنواع"},
 {id:"files",t:"مدير الملفات",d:"رفع، معاينة، وتحليل مستندات بالـAI"},
 {id:"calpro",t:"التقويم الذكي",d:"عرض يوم/أسبوع/شهر وكشف التعارض"},
 {id:"reports",t:"التقارير وKPIs",d:"مؤشرات وتحليل تاريخي"},
 {id:"agents",t:"الوكلاء",d:"وكلاء متخصصون ومنسّق متعدد"},
 {id:"ai",t:"AMIN AI",d:"المساعد الذكي وتحليل بياناتك"},
 {id:"settings",t:"إعدادات AI",d:"مفاتيح المزودين واختيار الموديل"},
 {id:"security",t:"الأمان والبيانات",d:"فحص الحماية، MFA، سجل التدقيق، النسخ"},
 {id:"platform",t:"المنصة",d:"بلجنات، تكاملات، API داخلي، تخصيص"},
 {id:"backup",t:"النسخ الاحتياطي",d:"تنزيل واستعادة نسخة JSON"},
 {id:"users",t:"الإيميلات",d:"كل الحسابات المسجلة وتعطيل أي حساب"}
];
function cards(list){
 return `<div class="amin-cards">${list.map(c=>`<button type="button" class="amin-card" data-goto="${esc(c.id)}"><span class="amin-ico">${c.g||"•"}</span><b>${esc(c.t)}</b><small>${esc(c.d)}</small></button>`).join("")}</div>`;
}
function wire(host){
 host.querySelectorAll("[data-goto]").forEach(b=>b.onclick=()=>{current=b.dataset.goto;buildNav();render()});
}
function stats(){
 const open=(cache.tasks||[]).filter(t=>t.status!=="completed"&&t.status!=="cancelled").length;
 const late=(cache.tasks||[]).filter(t=>t.status!=="completed"&&t.status!=="cancelled"&&t.due_date&&t.due_date<new Date().toISOString().slice(0,10)).length;
 const ideas=(cache.ideas||[]).filter(i=>i.status!=="converted").length;
 const mem=(cache.memory_entries||[]).filter(m=>!m.archived).length;
 return [["مهام مفتوحة",open],["متأخرة",late],["أفكار",ideas],["حاجات في «ذكرني»",mem]];
}
function renderHome(c){
 const s=stats();
 const name=(user&&(user.user_metadata&&user.user_metadata.full_name||user.email))||"";
 c.innerHTML=`<section class="hero">
  <p class="eyebrow">AMIN · PERSONAL INTELLIGENCE</p>
  <h2>مركزك الشخصي في مكان واحد</h2>
  <p class="hero-sub">AMIN بيجمع مهامك وأفكارك وحاجاتك اللي عايز تفتكرها ومواعيدك في مكان واحد، ومساعد ذكي بيساعدك تفكر وتنفّذ. اختار الصفحة اللي محتاجها من تحت.</p>
  <div class="hero-stats">${s.map(([t,v])=>`<div class="hero-stat"><strong>${v}</strong><span>${esc(t)}</span></div>`).join("")}</div>
 </section>
 <div class="section-head"><h2>الصفحات</h2></div>
 ${cards(CATALOG)}
 ${deadlinePanel?deadlinePanel():""}`;
 wire(c);
}
function renderDev(c){
 c.innerHTML=`<div class="section-head"><h2>مركز التطوير</h2></div>
  <p class="muted">كل الأدوات الإضافية في AMIN. الصفحات الأساسية موجودة في القائمة الجانبية، والباقي هنا.</p>
  ${cards(DEV)}`;
 wire(c);
}
function style(){
 if(document.getElementById("amin-shell-style"))return;
 const s=document.createElement("style");
 s.id="amin-shell-style";
 s.textContent=`
 .hero{background:linear-gradient(140deg,#241a3f,#12121d 60%);border:1px solid var(--line);border-radius:20px;padding:26px;margin-bottom:8px;position:relative;overflow:hidden}
 .hero:after{content:"";position:absolute;inset:auto -60px -120px auto;width:260px;height:260px;background:radial-gradient(circle,#8b5cf655,transparent 65%)}
 .hero h2{margin:8px 0 8px;font-size:26px}
 .hero-sub{color:var(--muted);line-height:1.9;max-width:62ch;margin:0}
 .hero-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:20px}
 .hero-stat{background:#101019cc;border:1px solid var(--line);border-radius:14px;padding:12px 14px}
 .hero-stat strong{display:block;font-size:24px}
 .hero-stat span{color:var(--muted);font-size:12px}
 .amin-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
 .amin-card{display:flex;flex-direction:column;align-items:flex-start;gap:6px;text-align:right;background:linear-gradient(145deg,#191927,#101019);border:1px solid var(--line);border-radius:16px;padding:18px;color:var(--text)}
 .amin-card:hover{border-color:#51416e;transform:translateY(-2px)}
 .amin-card b{font-size:15px}
 .amin-card small{color:var(--muted);font-size:12px;line-height:1.7;font-weight:400}
 .amin-ico{font-size:20px;line-height:1}
 @media(max-width:900px){.amin-cards{grid-template-columns:repeat(2,minmax(0,1fr))}.hero-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:650px){.amin-cards{grid-template-columns:1fr}.hero{padding:18px}.hero h2{font-size:21px}.hero-stat strong{font-size:20px}}
 `;
 document.head.appendChild(s);
}
document.addEventListener("DOMContentLoaded",()=>{style();AMIN.notify&&AMIN.notify.paintBell&&AMIN.notify.paintBell()});
regPage("home","الرئيسية",renderHome);
regPage("dev","التطوير",renderDev);
AMIN.shell={PRIMARY,CATALOG,DEV,cards};
})();
