/* AMIN v2.3 — configure these two values from your Supabase project settings. Never use a service_role key here. */
const SUPABASE_URL = "https://jvbbqakeaylfyqstuetd.supabase.co"; // https://YOUR-PROJECT.supabase.co
const SUPABASE_ANON_KEY = "sb_publishable_5IzoGr5yC_KH-1SeNNuLdA_gwN0-4ds"; // public anon key; protect tables with RLS
const APP_VERSION = "3.9.1";
const SESSION_KEY = "amin_session";
const ADMIN_FN = SUPABASE_URL + "/functions/v1/admin-users";
const $ = (s)=>document.querySelector(s);
const pages=[["home","الرئيسية"],["tasks","المهام"],["remember","ذكرني"],["ideas","الأفكار"],["calendar","التقويم"],["users","الإيميلات"],["prefs","الإعدادات"],["dev","التطوير"]];
const STATUS_AR={active:"نشط",paused:"متوقف مؤقتًا",completed:"مكتمل",new:"جديدة",in_progress:"قيد التنفيذ",waiting:"بانتظار الرد",cancelled:"ملغاة",needs_response:"تحتاج ردًا",scheduled:"مجدولة",inbox:"واردة",review:"قيد الدراسة",converted:"تم تحويلها"};
const PRIORITY_AR={critical:"حرجة",high:"عالية",medium:"متوسطة",low:"منخفضة"};
const PRIORITY_WEIGHT={critical:0,high:1,medium:2,low:3};
/* ---------- v3.0.0 module registry ---------- */
window.AMIN={pages:{},plugins:[],hooks:{},ai:null};
const ALL_TABLES=["projects","tasks","followups","ideas","activity_logs","subtasks","reminders","notes","documents","attachments","events","time_entries","goals","decisions","memory_entries","agents","project_templates","task_dependencies","plugins","agent_runs","note_links","attachment_versions","audit_logs"];
function emptyCache(){const o={};for(const t of ALL_TABLES)o[t]=[];o.settings=null;return o;}

/* ---------- عرض التفاصيل بشكل بشري ---------- */
const FIELD_AR={status:"الحالة",note:"ملاحظة",provider:"المزود",model:"الموديل",priority:"الأولوية",title:"العنوان",due_date:"تاريخ الاستحقاق",action:"العملية",entity_type:"النوع",completed_at:"تاريخ الإكمال",tags:"الوسوم",importance:"الأهمية",seconds:"الثواني",kind:"النوع",email:"البريد",agent:"الوكيل",steps:"الخطوات",score:"الدرجة",reason:"السبب",amount:"المبلغ",count:"العدد",table:"الجدول",file:"الملف",progress:"التقدم",target:"المستهدف",unit:"الوحدة",location:"المكان",starts_at:"وقت البداية",ends_at:"وقت النهاية",recurrence:"التكرار",all_day:"طوال اليوم",enabled:"مفعّل",slug:"المعرّف",role:"الدور",size_bytes:"الحجم",mime_type:"النوع",file_name:"اسم الملف",current_version:"الإصدار",object_path:"مسار التخزين",bucket:"المخزن"};
const ACTION_AR={update:"تحديث",insert:"إضافة",delete:"حذف",create:"إنشاء",login:"تسجيل دخول",logout:"تسجيل خروج"};
const VALUE_AR={done:"تم",error:"فشل",partial:"جزئي",running:"جارٍ",open:"مفتوح",closed:"مغلق",review:"مراجعة",completed:"مكتملة",new:"جديدة",in_progress:"قيد التنفيذ",cancelled:"ملغاة",active:"نشط",paused:"متوقف",pending:"معلّق",security:"الأمان",tasks:"المهام",projects:"المشاريع",notes:"الملاحظات",events:"المواعيد",goals:"الأهداف",documents:"المستندات",agents:"الوكلاء",plugins:"الإضافات",ai_provider_keys:"مفاتيح الذكاء الاصطناعي"};
function arVal(v){
 if(v===null||v===undefined||v==="")return "—";
 if(typeof v==="boolean")return v?"نعم":"لا";
 const s=String(v);
 if(ACTION_AR[s])return ACTION_AR[s];
 if(VALUE_AR[s])return VALUE_AR[s];
 if(/^\d{4}-\d{2}-\d{2}T/.test(s))return new Date(s).toLocaleString("ar-EG");
 if(/^\d{4}-\d{2}-\d{2}$/.test(s))return new Date(s+"T00:00").toLocaleDateString("ar-EG");
 return s;
}
function humanize(o){
 if(o===null||o===undefined)return "—";
 if(typeof o!=="object")return arVal(o);
 if(Array.isArray(o))return o.map(humanize).filter(Boolean).join("، ")||"—";
 const keys=Object.keys(o);
 const hasPair=("old" in o)&&("new" in o);
 const rest=keys.filter(k=>k!=="old"&&k!=="new");
 const parts=[];
 if(hasPair){
  const head=`من ${arVal(o.old)} إلى ${arVal(o.new)}`;
  if(rest.length===1)parts.push(`${FIELD_AR[rest[0]]||rest[0]}: ${head}`);
  else parts.push(head);
 }
 for(const k of rest){
  if(hasPair&&rest.length===1)continue;
  const v=o[k];
  parts.push(`${FIELD_AR[k]||k}: ${typeof v==="object"?humanize(v):arVal(v)}`);
 }
 return parts.join(" · ")||"—";
}
AMIN.humanize=humanize;AMIN.arVal=arVal;

function regPage(id,title,fn){AMIN.pages[id]={title,render:fn};if(!pages.some(p=>p[0]===id))pages.push([id,title]);}
let isOwner=false, authMode="login";
let token=null, refreshToken=null, user=null, current="home", cache=emptyCache(), lastSync=null, taskFilters={status:"all",priority:"all",sort:"priority"}, calMonth=new Date(), deferredInstall=null;

function authStore(){try{return JSON.parse(sessionStorage.getItem(SESSION_KEY)||"null")}catch{return null}}
function saveSession(d){const s={token:d.access_token,refresh_token:d.refresh_token||refreshToken,expires_at:d.expires_at,user:d.user||user};sessionStorage.setItem(SESSION_KEY,JSON.stringify(s));token=s.token;refreshToken=s.refresh_token;user=s.user}
function clearSession(){sessionStorage.removeItem(SESSION_KEY);token=null;refreshToken=null;user=null}
function toast(t){const e=$("#toast");e.textContent=t;e.classList.add("show");setTimeout(()=>e.classList.remove("show"),2600)}
function apiReady(){return SUPABASE_URL.startsWith("https://")&&SUPABASE_ANON_KEY.length>20}
function label(map,v){return map[v]||v||"—"}

async function refreshSession(){
 const s=authStore();
 if(!s||!s.refresh_token||!apiReady())return false;
 try{
  const r=await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:JSON.stringify({refresh_token:s.refresh_token})});
  if(!r.ok)return false;
  const d=await r.json();
  if(!d.access_token)return false;
  saveSession(d);
  return true;
 }catch{return false}
}
async function ensureSession(){
 const s=authStore();
 if(!s)return false;
 if(s.expires_at&&s.expires_at*1000>Date.now()+60000){token=s.token;user=s.user;return true}
 if(await refreshSession())return true;
 clearSession();showLogin("انتهت الجلسة، سجّل الدخول من جديد");return false;
}
function showLogin(msg){
 $("#app").classList.add("hidden");$("#auth").classList.remove("hidden");
 if(msg)$("#auth-msg").textContent=msg;
}

const cleanForm=e=>{const o=Object.fromEntries(new FormData(e.target));for(const k of ["due_date","next_date"]){if(k in o&&!o[k])o[k]=null}return o};
async function request(path,method="GET",body=null,retry=true){
 if(body&&typeof body==="object"){for(const k of ["due_date","next_date"]){if(k in body&&body[k]==="")body[k]=null}}
 if(!token&&!(await ensureSession()))throw new Error("انتهت الجلسة، سجّل الدخول من جديد");
 const r=await fetch(`${SUPABASE_URL}/rest/v1/${path}`,{method,headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json",Prefer:"return=representation"},body:body?JSON.stringify(body):undefined});
 if(r.status===401&&retry){
  if(await refreshSession())return request(path,method,body,false);
  clearSession();showLogin("انتهت الجلسة، سجّل الدخول من جديد");
  throw new Error("انتهت الجلسة، سجّل الدخول من جديد");
 }
 if(!r.ok)throw new Error((await r.text()).slice(0,180));
 return r.status===204?[]:r.json();
}
async function logActivity(action,entity_type,entity_id=null){
 try{await request("activity_logs","POST",{owner_id:user.id,action,entity_type,entity_id});}catch(e){console.warn("activity log failed",e.message)}
}

async function login(){
 const email=$("#email").value.trim(),password=$("#password").value;
 if(!apiReady()){$("#auth-msg").textContent="لم يتم إعداد Supabase بعد. راجع README وأضف بيانات مشروعك.";return}
 $("#login").disabled=true;
 try{
  const r=await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:JSON.stringify({email,password})});
  const d=await r.json();
  if(!r.ok){
   const code=String(d.error_code||"");
   if(code==="user_banned"||/banned/i.test(String(d.msg||"")))throw Error("هذا الحساب معطّل من مالك النظام. راجع المالك لإعادة تفعيله.");
   throw Error(d.error_description||d.msg||d.message||"بيانات الدخول غير صحيحة");
  }
  saveSession(d);$("#password").value="";await enter();
 }catch(e){$("#auth-msg").textContent=e.message}
 finally{$("#login").disabled=false}
}

let signupMode=false;
function setAuthMode(mode){
 authMode=mode;signupMode=mode==="signup";
 const el=(id)=>document.getElementById(id);
 const show=(id,on)=>{const n=el(id);if(n)n.classList.toggle("hidden",!on)};
 const t=el("auth-title");
 t.textContent=mode==="signup"?"إنشاء حساب جديد":mode==="forgot"?"استعادة كلمة السر":mode==="recovery"?"اختر كلمة سر جديدة":"تسجيل الدخول";
 show("email-wrap",mode!=="recovery");
 show("pw-wrap",mode!=="forgot");
 show("password2-wrap",mode==="signup"||mode==="recovery");
 show("login",mode==="login");
 show("signup",mode==="signup");
 show("send-reset",mode==="forgot");
 show("save-password",mode==="recovery");
 show("forgot",mode==="login");
 show("toggle-signup",mode==="login"||mode==="signup");
 show("back-login",mode==="forgot"||mode==="recovery");
 el("toggle-signup").textContent=mode==="signup"?"لديك حساب؟ تسجيل الدخول":"ليس لديك حساب؟ إنشاء حساب جديد";
 el("password").setAttribute("autocomplete",mode==="login"?"current-password":"new-password");
 const msg=el("auth-msg");msg.className="message";msg.textContent="";
 if(mode==="recovery")msg.textContent="اختر كلمة سر جديدة لحسابك، وبعدها هتدخل على طول.";
 if(mode==="forgot")msg.textContent="اكتب بريدك الإلكتروني، وهنبعتلك رابط لإعادة تعيين كلمة السر.";
}
function setSignupMode(on){setAuthMode(on?"signup":"login")}
async function signup(){
 const email=$("#email").value.trim(),password=$("#password").value,password2=$("#password2").value;
 if(!apiReady()){$("#auth-msg").textContent="لم يتم إعداد Supabase بعد. راجع README وأضف بيانات مشروعك.";return}
 if(!email||!password){$("#auth-msg").textContent="أدخل البريد الإلكتروني وكلمة المرور.";return}
 if(password.length<6){$("#auth-msg").textContent="كلمة المرور يجب أن تكون 6 أحرف على الأقل.";return}
 if(password!==password2){$("#auth-msg").textContent="كلمتا المرور غير متطابقتين.";return}
 $("#signup").disabled=true;
 try{
  const r=await fetch(`${SUPABASE_URL}/auth/v1/signup`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:JSON.stringify({email,password})});
  const d=await r.json();
  if(!r.ok)throw Error(d.error_description||d.msg||d.message||"تعذر إنشاء الحساب");
  if(d.access_token){saveSession(d);$("#password").value="";$("#password2").value="";await enter();}
  else{$("#auth-msg").textContent="تم إنشاء الحساب. سجّل الدخول الآن بنفس البريد وكلمة المرور.";setSignupMode(false);}
 }catch(e){$("#auth-msg").textContent=e.message}
 finally{$("#signup").disabled=false}
}

const _tg=$("#toggle-signup");if(_tg)_tg.onclick=()=>setSignupMode(!signupMode);
const _su=$("#signup");if(_su)_su.onclick=()=>signup();
const _p2=$("#password2");if(_p2)_p2.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();signup()}});
async function enter(){
 const s=authStore();
 if(!s)return;
 if(s.expires_at&&s.expires_at*1000<=Date.now()+60000){if(!(await refreshSession())){clearSession();return showLogin("انتهت الجلسة، سجّل الدخول من جديد")}}
 token=authStore().token;user=authStore().user;
 $("#auth").classList.add("hidden");$("#app").classList.remove("hidden");
 await loadOwnerFlag();
 buildNav();await refresh();
}
/* ---------- v2.5.0: owner console and password recovery ---------- */
async function adminCall(body){
 if(!token&&!(await ensureSession()))throw Error("انتهت الجلسة، سجّل الدخول من جديد");
 const r=await fetch(ADMIN_FN,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(body)});
 let d={};try{d=await r.json()}catch{}
 if(!r.ok)throw Error(d.error||"تعذر تنفيذ الطلب");
 return d;
}
async function loadOwnerFlag(){
 try{const d=await adminCall({action:"whoami"});isOwner=!!d.owner}catch{isOwner=false}
}
async function sendReset(){
 const email=$("#email").value.trim(),msg=$("#auth-msg");
 if(!email){msg.className="message";msg.textContent="اكتب بريدك الإلكتروني الأول.";return}
 const btn=$("#send-reset");btn.disabled=true;msg.className="message";msg.textContent="جارٍ الإرسال…";
 try{
  const redirect=location.origin+"/";
  const r=await fetch(`${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(redirect)}`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:JSON.stringify({email})});
  if(!r.ok){const d=await r.json().catch(()=>({}));throw Error(d.msg||d.error_description||d.message||"تعذر إرسال رابط الاستعادة")}
  msg.className="message ok";
  msg.textContent="لو البريد ده مسجل، هيوصلك رابط إعادة تعيين كلمة السر خلال دقيقة. راجع الوارد والسبام كمان.";
 }catch(e){msg.className="message";msg.textContent=e.message}
 finally{btn.disabled=false}
}
function recoveryFailed(msg){history.replaceState(null,"",location.pathname);setAuthMode("login");$("#auth-msg").className="message";$("#auth-msg").textContent=msg}
async function handleRecoveryLink(){
 const hash=location.hash&&location.hash.length>1?location.hash.slice(1):"";
 const hp=new URLSearchParams(hash),qp=new URLSearchParams(location.search);
 const type=hp.get("type")||qp.get("type")||"";
 if(hp.get("access_token")&&(type==="recovery"||type==="invite"||type==="magiclink")){
  saveSession({access_token:hp.get("access_token"),refresh_token:hp.get("refresh_token"),expires_at:Math.floor(Date.now()/1000)+Number(hp.get("expires_in")||3600),user:null});
  history.replaceState(null,"",location.pathname);setAuthMode("recovery");return true;
 }
 if(qp.get("code")){
  try{
   const verifier=localStorage.getItem("amin_pkce")||"";
   const r=await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=pkce`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:JSON.stringify({auth_code:qp.get("code"),code_verifier:verifier})});
   const d=await r.json();
   if(!r.ok)throw Error(d.msg||d.error_description||"الرابط غير صالح");
   saveSession(d);history.replaceState(null,"",location.pathname);setAuthMode("recovery");return true;
  }catch(e){recoveryFailed("الرابط انتهت صلاحيته أو اتفتح قبل كده. اطلب رابط جديد من «نسيت كلمة السر».");return true}
 }
 const tokenHash=qp.get("token_hash"),legacyToken=qp.get("token");
 if((tokenHash||legacyToken)&&type==="recovery"){
  try{
   const q=tokenHash?`token_hash=${encodeURIComponent(tokenHash)}&type=recovery`:`token=${encodeURIComponent(legacyToken)}&type=recovery`;
   const r=await fetch(`${SUPABASE_URL}/auth/v1/verify?${q}`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},body:"{}"});
   const d=await r.json();
   if(!r.ok)throw Error(d.msg||d.error_description||"الرابط غير صالح");
   saveSession(d);history.replaceState(null,"",location.pathname);setAuthMode("recovery");return true;
  }catch(e){recoveryFailed("الرابط انتهت صلاحيته. اطلب رابط جديد من «نسيت كلمة السر».");return true}
 }
 return false;
}
async function saveRecoveredPassword(){
 const msg=$("#auth-msg"),p=$("#password").value,p2=$("#password2").value;
 if(p.length<6){msg.className="message";msg.textContent="كلمة السر لازم 6 أحرف على الأقل.";return}
 if(p!==p2){msg.className="message";msg.textContent="كلمتا السر غير متطابقتين.";return}
 const btn=$("#save-password");btn.disabled=true;msg.className="message";msg.textContent="جارٍ الحفظ…";
 try{
  if(!token&&!(await ensureSession()))throw Error("انتهت صلاحية رابط الاستعادة، اطلب رابط جديد.");
  const r=await fetch(`${SUPABASE_URL}/auth/v1/user`,{method:"PUT",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({password:p})});
  const d=await r.json();
  if(!r.ok)throw Error(d.msg||d.error_description||d.message||"تعذر حفظ كلمة السر");
  const cur=authStore()||{};saveSession({...cur,user:(d&&d.id)?d:cur.user});
  $("#password").value="";$("#password2").value="";
  msg.className="message ok";msg.textContent="تم تغيير كلمة السر. جارٍ الدخول…";
  await enter();
 }catch(e){msg.className="message";msg.textContent=e.message}
 finally{btn.disabled=false}
}
function fmtDate(v){if(!v)return "—";try{return new Date(v).toLocaleDateString("ar-EG",{year:"numeric",month:"long",day:"numeric"})}catch{return String(v).slice(0,10)}}
function renderUsers(c){
 c.innerHTML=`<div class="section-head"><h2>حسابات النظام</h2><button id="users-refresh" type="button">تحديث</button></div><p class="muted">كل من أنشأ حسابًا في AMIN. التعطيل يمنع الدخول والوصول للبيانات فورًا، وإعادة التفعيل ترجّعه زي ما كان.</p><div id="users-list" class="panel">جارٍ التحميل…</div>`;
 const rb=$("#users-refresh");if(rb)rb.onclick=()=>renderUsers(c);
 adminCall({action:"list"}).then(d=>{
  const rows=(d.users||[]).slice().sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)));
  const myEmail=String((user&&user.email)||"").toLowerCase();
  const active=rows.filter(u=>!u.disabled).length;
  const box=$("#users-list");if(!box)return;
  box.innerHTML=`<div class="users-summary"><span class="pill">${rows.length} حساب</span><span class="pill ok-pill">${active} نشط</span><span class="pill off-pill">${rows.length-active} معطّل</span></div>
   <div class="user-list">${rows.map(u=>{
    const email=String(u.email||""),self=email.toLowerCase()===myEmail;
    return `<article class="user-row ${u.disabled?"is-off":""}" data-search="${esc(email)}">
     <div class="user-main"><b>${esc(email)}</b><small>سجّل ${esc(fmtDate(u.created_at))}${u.last_sign_in_at?" · آخر دخول "+esc(fmtDate(u.last_sign_in_at)):""}</small></div>
     <div class="user-side"><span class="pill ${u.disabled?"off-pill":"ok-pill"}">${u.disabled?"معطّل":"نشط"}</span>${self?'<span class="pill">أنت</span>':`<button type="button" class="${u.disabled?"reactivate-btn":"deactivate-btn"}" data-user-act="${u.disabled?"enable":"disable"}" data-user-id="${esc(u.id)}" data-user-email="${esc(email)}">${u.disabled?"إعادة تفعيل":"تعطيل"}</button>`}</div>
    </article>`}).join("")||empty("لا توجد حسابات بعد")}</div>`;
 }).catch(e=>{const box=$("#users-list");if(box)box.innerHTML=`<div class="panel">تعذر تحميل الحسابات: ${esc(e.message)}</div>`});
}
function buildNav(){
 const order=(window.AMIN_NAV||pages.map(p=>p[0]));
 const navPages=order.filter(id=>id!=="users"||isOwner).map(id=>pages.find(p=>p[0]===id)).filter(Boolean);
 const html=navPages.map(([id,n])=>`<button class="nav-btn ${id===current?"active":""}" data-page="${id}">${n}</button>`).join("");
 $("#side-nav").innerHTML=html;
 $("#mobile-nav").innerHTML=html+`<button class="nav-btn" id="mobile-logout">خروج</button>`;
 const ml=$("#mobile-logout");if(ml)ml.onclick=()=>$("#logout").click();
 document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{current=b.dataset.page;buildNav();render()});
}
async function refresh(){
 if(!navigator.onLine){offline(true);render();return}
 try{
  await Promise.all(ALL_TABLES.map(async t=>{const lim=t==="agent_runs"?200:1000;try{cache[t]=await request(`${t}?select=*&order=created_at.desc&limit=${lim}`)}catch(e){cache[t]=cache[t]||[]}}));
  try{cache.settings=(await request("user_settings?select=*&limit=1"))[0]||null}catch(e){cache.settings=null}
  if(AMIN.hooks.afterLoad)await AMIN.hooks.afterLoad();
  lastSync=new Date();
  $("#sync-status").textContent="متصل — البيانات محدثة";
  $("#sync-time").textContent="آخر مزامنة: "+lastSync.toLocaleString("ar-EG");
  offline(false);render();
 }catch(e){
  $("#sync-status").textContent="تعذر تحديث البيانات";
  toast("فشل الاتصال بقاعدة البيانات: "+e.message);
 }
}
function offline(v){$("#offline").classList.toggle("hidden",!v)}
function stat(labelText,n){return `<article class="stat" data-search="${esc(labelText)}"><span>${labelText}</span><strong>${n}</strong><span>محسوب من قاعدة البيانات</span></article>`}
function empty(msg="لا توجد بيانات بعد"){return `<div class="empty">${msg}</div>`}
/* ---------- v2.4.0: quick add sheet and inline editors ---------- */
function openSheet(title,html){const s=$("#sheet");$("#sheet-title").textContent=title;$("#sheet-body").innerHTML=html;s.classList.remove("hidden");document.body.classList.add("sheet-open")}
function closeSheet(){const s=$("#sheet");if(!s)return;s.classList.add("hidden");$("#sheet-body").innerHTML="";document.body.classList.remove("sheet-open")}
const EDIT_SPEC={
 projects:[["name","اسم المشروع","text",true],["status","الحالة","select",[["active","نشط"],["paused","متوقف مؤقتًا"],["completed","مكتمل"]]],["due_date","الموعد","date"],["description","الوصف","textarea"]],
 tasks:[["title","عنوان المهمة","text",true],["status","الحالة","select",[["new","جديدة"],["in_progress","قيد التنفيذ"],["waiting","بانتظار"],["completed","مكتملة"],["cancelled","ملغاة"]]],["priority","الأولوية","select",[["critical","حرجة"],["high","عالية"],["medium","متوسطة"],["low","منخفضة"]]],["project_id","المشروع","project"],["due_date","الاستحقاق","date"],["description","التفاصيل","textarea"]],
 followups:[["subject","موضوع المتابعة","text",true],["contact_name","جهة المتابعة","text"],["status","الحالة","select",[["waiting","بانتظار الرد"],["needs_response","تحتاج ردًا مني"],["scheduled","مجدولة"],["completed","مكتملة"]]],["next_date","الموعد القادم","date"]],
 ideas:[["title","عنوان الفكرة","text",true],["status","الحالة","select",[["inbox","واردة"],["review","قيد الدراسة"],["converted","تم تحويلها"]]],["description","التفاصيل","textarea"]]
};
const KIND_AR={projects:"مشروع",tasks:"مهمة",followups:"متابعة",ideas:"فكرة"};
const KIND_SINGLE={projects:"project",tasks:"task",followups:"followup",ideas:"idea"};
const KIND_PAGE={project:"projects",task:"tasks",followup:"followups",idea:"ideas"};
function editorField(f,value){
 const [k,labelText,type,extra]=f,id="ed-"+k;
 if(type==="select")return `<label class="ed-field"><span>${esc(labelText)}</span><select id="${id}" name="${k}">${extra.map(([v,t])=>`<option value="${esc(v)}" ${String(value)===v?"selected":""}>${esc(t)}</option>`).join("")}</select></label>`;
 if(type==="project")return `<label class="ed-field"><span>${esc(labelText)}</span><select id="${id}" name="${k}"><option value="">بدون مشروع</option>${cache.projects.map(p=>`<option value="${esc(p.id)}" ${String(value)===p.id?"selected":""}>${esc(p.name)}</option>`).join("")}</select></label>`;
 if(type==="date")return `<label class="ed-field"><span>${esc(labelText)}</span><input id="${id}" name="${k}" type="date" title="يوم/شهر/سنة" aria-label="يوم/شهر/سنة" value="${esc(value||"")}"><small class="date-hint">بصيغة يوم/شهر/سنة</small></label>`;
 if(type==="textarea")return `<label class="ed-field wide"><span>${esc(labelText)}</span><textarea id="${id}" name="${k}" rows="3">${esc(value||"")}</textarea></label>`;
 return `<label class="ed-field wide"><span>${esc(labelText)}</span><input id="${id}" name="${k}" type="text" value="${esc(value||"")}" ${extra?"required":""}></label>`;
}
function openEditor(kind,id){
 const row=id?cache[kind].find(x=>String(x.id)===String(id)):null;
 if(id&&!row)return toast("لم يتم العثور على السجل، حدّث الصفحة");
 openSheet((row?"تعديل ":"إضافة ")+KIND_AR[kind],`<form id="editor-form" class="ed-form">${EDIT_SPEC[kind].map(f=>editorField(f,row?row[f[0]]:"")).join("")}<div class="ed-actions"><button type="submit">حفظ</button><button type="button" class="ghost-btn" id="ed-cancel">إلغاء</button></div></form>`);
 $("#ed-cancel").onclick=closeSheet;
 $("#editor-form").onsubmit=async e=>{
  e.preventDefault();
  const form=e.target;if(!form.reportValidity())return;
  const data=cleanForm(e);
  for(const k of Object.keys(data)){if(data[k]==="")delete data[k]}
  if(kind==="tasks"&&!data.project_id)data.project_id=null;
  const btn=form.querySelector('button[type="submit"]');btn.disabled=true;
  try{
   if(row){
    await request(`${kind}?id=eq.${encodeURIComponent(row.id)}`,"PATCH",{...data,updated_at:new Date().toISOString()});
    await logActivity("تعديل "+KIND_AR[kind],KIND_SINGLE[kind],row.id);
   }else{
    const defaults={projects:{status:"active"},tasks:{status:"new",priority:"medium"},followups:{status:"waiting"},ideas:{status:"inbox"}}[kind];
    await request(kind,"POST",{...defaults,...data,owner_id:user.id});
    await logActivity("إضافة "+KIND_AR[kind],KIND_SINGLE[kind]);
   }
   closeSheet();toast(row?"تم التحديث":"تمت الإضافة");await refresh();
  }catch(x){toast(x.message)}
  finally{btn.disabled=false}
 };
 const first=$("#editor-form input,#editor-form textarea,#editor-form select");if(first)setTimeout(()=>first.focus(),90);
}
function quickAddTarget(kind){
 closeSheet();current=kind;buildNav();render();
 setTimeout(()=>{
  const form=$("#content form");if(!form)return;
  form.scrollIntoView({behavior:"smooth",block:"center"});
  const first=form.querySelector("input,textarea,select");if(first)first.focus();
  form.classList.add("form-flash");setTimeout(()=>form.classList.remove("form-flash"),1600);
 },90);
}
function openQuickAdd(){
 openSheet("إضافة جديدة",`<div class="qa-grid">${[["projects","مشروع","اسم وموعد وحالة"],["tasks","مهمة","أولوية واستحقاق"],["followups","متابعة","جهة وموعد"],["ideas","فكرة","احفظها الآن"]].map(([k,t,d])=>`<button type="button" class="qa-item" data-qa="${k}"><b>${esc(t)}</b><small>${esc(d)}</small></button>`).join("")}</div>`);
 $("#sheet-body").querySelectorAll("[data-qa]").forEach(b=>b.onclick=()=>quickAddTarget(b.dataset.qa));
}


function render(){
 const searchBox=$("#global-search");if(searchBox)searchBox.value="";
 const title=pages.find(x=>x[0]===current)?.[1]||"AMIN";
 $("#page-title").textContent=title;
 const c=$("#content");
 const custom=AMIN.pages[current];
 if(custom){try{custom.render(c)}catch(e){c.innerHTML=`<div class="panel">تعذر عرض الصفحة: ${esc(e.message)}</div>`}return}
 if(current==="overview"){
  const open=cache.tasks.filter(x=>x.status!=="completed"&&x.status!=="cancelled");
  const late=open.filter(x=>x.due_date&&new Date(x.due_date)<new Date(new Date().toDateString()));
  c.innerHTML=`<div class="quick-bar"><button type="button" id="overview-add" class="qa-main">+ إضافة جديد</button><span class="muted">مشروع · مهمة · متابعة · فكرة</span></div><div class="grid">${stat("إجمالي المشاريع",cache.projects.length)}${stat("المهام المفتوحة",open.length)}${stat("المهام المتأخرة",late.length)}${stat("المتابعات",cache.followups.length)}</div>${deadlinePanel()}<div class="section-head"><h2>المشاريع النشطة</h2></div>${projectCards(cache.projects.filter(x=>x.status!=="completed"))}<div class="section-head"><h2>المهام القادمة</h2></div>${taskTable(sortedTasks(open).slice(0,6))}`;
  const oa=$("#overview-add");if(oa)oa.onclick=openQuickAdd;
 }
 else if(current==="projects"){
  c.innerHTML=`<div class="section-head"><h2>إدارة المشاريع</h2><button id="export-projects" type="button">تصدير CSV</button></div><div class="panel"><form id="new-project" class="form-grid"><input name="name" placeholder="اسم المشروع" required><select name="status"><option value="active">نشط</option><option value="paused">متوقف مؤقتًا</option><option value="completed">مكتمل</option></select><input name="due_date" type="date" title="يوم/شهر/سنة" aria-label="يوم/شهر/سنة"><textarea name="description" placeholder="وصف المشروع"></textarea><p class="muted date-hint">التاريخ بصيغة يوم/شهر/سنة (مثال: 25/12/2026)</p><button>إضافة مشروع</button></form></div><div class="section-head"><h2>كل المشاريع</h2></div>${projectCards(cache.projects)}`;
  $("#new-project").onsubmit=async e=>{e.preventDefault();const d=cleanForm(e);try{await request("projects","POST",{...d,owner_id:user.id});await logActivity("إنشاء مشروع","project");toast("تمت إضافة المشروع");await refresh()}catch(x){toast(x.message)}};
  $("#export-projects").onclick=()=>downloadCSV("AMIN-projects.csv",cache.projects);
 }
 else if(current==="tasks"){
  c.innerHTML=`<div class="section-head"><h2>إدارة المهام</h2><button id="export-tasks" type="button">تصدير CSV</button></div><div class="panel"><form id="new-task" class="form-grid"><input name="title" placeholder="عنوان المهمة" required><select name="priority"><option value="medium">متوسطة</option><option value="high">عالية</option><option value="critical">حرجة</option><option value="low">منخفضة</option></select><select name="project_id"><option value="">بدون مشروع</option>${cache.projects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select><input name="due_date" type="date" title="يوم/شهر/سنة" aria-label="يوم/شهر/سنة"><textarea name="description" placeholder="تفاصيل (خاصة)"></textarea><p class="muted date-hint">التاريخ بصيغة يوم/شهر/سنة (مثال: 25/12/2026)</p><button>إضافة مهمة</button></form></div><div class="toolbar"><select id="task-status-filter"><option value="all">كل الحالات</option><option value="new">جديدة</option><option value="in_progress">قيد التنفيذ</option><option value="waiting">بانتظار</option><option value="completed">مكتملة</option><option value="cancelled">ملغاة</option></select><select id="task-priority-filter"><option value="all">كل الأولويات</option><option value="critical">حرجة</option><option value="high">عالية</option><option value="medium">متوسطة</option><option value="low">منخفضة</option></select><select id="task-sort"><option value="priority">ترتيب: الأولوية ثم الاستحقاق</option><option value="due">ترتيب: الاستحقاق</option><option value="created">ترتيب: الأحدث</option></select></div><div class="section-head"><h2>قائمة المهام</h2></div><div id="task-list">${taskTable(filteredTasks())}</div>`;
  $("#task-status-filter").value=taskFilters.status;$("#task-priority-filter").value=taskFilters.priority;$("#task-sort").value=taskFilters.sort;
  $("#task-status-filter").onchange=e=>{taskFilters.status=e.target.value;$("#task-list").innerHTML=taskTable(filteredTasks())};
  $("#task-priority-filter").onchange=e=>{taskFilters.priority=e.target.value;$("#task-list").innerHTML=taskTable(filteredTasks())};
  $("#task-sort").onchange=e=>{taskFilters.sort=e.target.value;$("#task-list").innerHTML=taskTable(filteredTasks())};
  $("#export-tasks").onclick=()=>downloadCSV("AMIN-tasks.csv",cache.tasks);
  $("#new-task").onsubmit=async e=>{e.preventDefault();const d=cleanForm(e);if(!d.project_id)delete d.project_id;try{await request("tasks","POST",{...d,status:"new",owner_id:user.id});await logActivity("إنشاء مهمة","task");toast("تمت إضافة المهمة");await refresh()}catch(x){toast(x.message)}};
 }
 else if(current==="followups"){
  const due=cache.followups.filter(f=>f.next_date&&f.status!=="completed"&&new Date(f.next_date)<=new Date(new Date().toDateString()));
  c.innerHTML=`<div class="panel"><form id="new-follow" class="form-grid"><input name="subject" placeholder="موضوع المتابعة" required><input name="contact_name" placeholder="جهة المتابعة"><input name="next_date" type="date" title="يوم/شهر/سنة" aria-label="يوم/شهر/سنة"><select name="status"><option value="waiting">بانتظار الرد</option><option value="needs_response">تحتاج ردًا مني</option><option value="scheduled">مجدولة</option><option value="completed">مكتملة</option></select><p class="muted date-hint">التاريخ بصيغة يوم/شهر/سنة (مثال: 25/12/2026)</p><button>إضافة متابعة</button></form></div>${due.length?`<div class="panel"><b>${due.length} متابعة مستحقة أو متأخرة</b></div>`:""}${recordTable(cache.followups,"followup",["subject","contact_name","status","next_date"])}`;
  $("#new-follow").onsubmit=async e=>{e.preventDefault();try{await request("followups","POST",{...cleanForm(e),owner_id:user.id});await logActivity("إضافة متابعة","followup");await refresh();toast("تمت الإضافة")}catch(x){toast(x.message)}};
 }
 else if(current==="ideas"){ renderIdeas(c) }
 else if(current==="users"){ renderUsers(c) }
 else if(current==="activity"){
  c.innerHTML=`<div class="section-head"><h2>آخر العمليات المسجلة</h2></div>${simpleTable(cache.activity_logs,["action","entity_type","created_at"])}`;
 }
 else if(current==="week"){
  const since=new Date(Date.now()-7*86400000);
  const added=cache.tasks.filter(t=>new Date(t.created_at)>=since).length;
  const done=cache.tasks.filter(t=>t.status==="completed"&&t.updated_at&&new Date(t.updated_at)>=since).length;
  const open=cache.tasks.filter(t=>t.status!=="completed"&&t.status!=="cancelled");
  const late=open.filter(t=>t.due_date&&new Date(t.due_date)<new Date(new Date().toDateString()));
  const nextWeek=open.filter(t=>t.due_date&&new Date(t.due_date)>=new Date(new Date().toDateString())&&new Date(t.due_date)<=new Date(Date.now()+7*86400000));
  const upcoming=cache.followups.filter(f=>f.next_date&&f.status!=="completed"&&new Date(f.next_date)<=new Date(Date.now()+7*86400000));
  c.innerHTML=`<div class="grid">${stat("مهام أضيفت خلال 7 أيام",added)}${stat("مهام أُغلقت خلال 7 أيام",done)}${stat("مشاريع نشطة",cache.projects.filter(p=>p.status==="active").length)}${stat("مهام متأخرة",late.length)}</div><div class="panel"><h2>حصيلة الأسبوع</h2><ul class="week-list"><li>مهام مفتوحة الآن: <b>${open.length}</b></li><li>مهام مستحقة خلال الأسبوع القادم: <b>${nextWeek.length}</b></li><li>متابعات قادمة خلال 7 أيام: <b>${upcoming.length}</b></li><li>أولوية الأسبوع القادم: <b>${nextWeek.filter(t=>t.priority==="critical"||t.priority==="high").length}</b> مهمة حرجة أو عالية</li></ul><p class="muted">كل الأرقام محسوبة من سجلات قاعدة البيانات الحالية. لا يتم عرض أسماء المهام في الملخص القابل للتصدير.</p><button id="export-week">تصدير ملخص نصي</button></div>`;
  $("#export-week").onclick=()=>{
   const text=`AMIN — حصيلة آخر 7 أيام\nمهام أضيفت: ${added}\nمهام أُغلقت: ${done}\nمشاريع نشطة: ${cache.projects.filter(p=>p.status==="active").length}\nمهام مفتوحة: ${open.length}\nمهام متأخرة: ${late.length}\nمهام مستحقة خلال الأسبوع القادم: ${nextWeek.length}`;
   const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));a.download="AMIN-weekly-summary.txt";a.click();URL.revokeObjectURL(a.href);
  };
 }
 else if(current==="settings"){
  c.innerHTML=`<div class="panel"><span class="pill">API MANAGER</span><h2>إعدادات الذكاء الاصطناعي</h2><p class="muted">أدخل مفتاح OpenAI API ليستخدمه مساعد AMIN AI. لا تضع المفتاح في ملفات المشروع أو ترسله في المحادثة.</p><form id="api-key-form" class="form-grid"><select name="provider"><option value="openai">OpenAI API</option></select><input name="api_key" type="password" autocomplete="off" placeholder="sk-... مفتاح API" required><button>حفظ المفتاح بشكل مشفر</button></form><div class="toolbar"><button id="test-ai-key" type="button">اختبار الاتصال</button><button id="delete-ai-key" type="button" style="background:#51242d">حذف المفتاح المحفوظ</button></div><p id="api-key-status" class="muted">حالة المفتاح: لا يتم عرض المفتاح المحفوظ.</p><small>المفتاح يُشفّر على الخادم (AES-GCM) داخل Supabase Edge Functions ولا يعود إلى المتصفح.</small></div><div class="panel"><h3>حدود الاستخدام والتكلفة</h3><p class="muted">الاستهلاك والفوترة يتبعان حساب API المرتبط بالمفتاح. راجع لوحة OpenAI Usage وBilling لمراقبة الاستهلاك ووضع حدود الإنفاق.</p><a href="https://platform.openai.com/usage" target="_blank" rel="noreferrer">فتح صفحة الاستخدام</a> · <a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noreferrer">الفوترة</a></div><div class="panel"><h3>تثبيت التطبيق</h3><p class="muted">ثبّت AMIN على شاشة الهاتف الرئيسية ليعمل كتطبيق مستقل.</p><button id="install-app" type="button">تثبيت AMIN على هذا الجهاز</button><p id="install-note" class="muted"></p></div>`;
  $("#api-key-form").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),key=f.get("api_key");try{const r=await fetch(`${SUPABASE_URL}/functions/v1/save-ai-key`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({provider:"openai",api_key:key})});const d=await r.json();if(!r.ok)throw Error(d.error||"تعذر حفظ المفتاح");$("#api-key-status").textContent="تم حفظ مفتاح OpenAI مشفرًا على الخادم.";$("#api-key-status").className="message ok";e.target.reset()}catch(x){$("#api-key-status").textContent=x.message;$("#api-key-status").className="message"}};
  $("#test-ai-key").onclick=async()=>{try{const r=await fetch(`${SUPABASE_URL}/functions/v1/amin-ai`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({message:"اكتب: الاتصال يعمل."})});const d=await r.json();if(!r.ok)throw Error(d.error||"فشل الاختبار");$("#api-key-status").textContent="نجح الاتصال بمزود الذكاء الاصطناعي.";$("#api-key-status").className="message ok"}catch(x){$("#api-key-status").textContent=x.message;$("#api-key-status").className="message"}};
  $("#delete-ai-key").onclick=async()=>{if(!confirm("هل تريد حذف مفتاح API المحفوظ؟"))return;try{const r=await fetch(`${SUPABASE_URL}/functions/v1/delete-ai-key`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`}});if(!r.ok)throw Error("تعذر حذف المفتاح");$("#api-key-status").textContent="تم حذف المفتاح.";$("#api-key-status").className="message ok"}catch(x){$("#api-key-status").textContent=x.message}};
  $("#install-app").onclick=async()=>{
   if(deferredInstall){deferredInstall.prompt();deferredInstall=null;return}
   $("#install-note").textContent="على iPhone: افتح التطبيق في Safari ثم مشاركة ← إضافة إلى الشاشة الرئيسية. على أندرويد: قائمة المتصفح ← تثبيت التطبيق.";
  };
 }
 else if(current==="ai"){
  c.innerHTML=`<div class="panel"><span class="pill">AMIN INTELLIGENCE</span><h2>المساعد الذكي</h2><p class="muted">اسأل AMIN AI عن تنظيم العمل أو تحليل البيانات المتاحة.</p><textarea id="ai-prompt" style="width:100%;min-height:120px;background:#10101a;color:white;border:1px solid var(--line);border-radius:12px;padding:13px" placeholder="اكتب سؤالك هنا..."></textarea><button id="ask-ai" style="margin-top:12px">إرسال إلى AMIN AI</button><div id="ai-answer" class="panel" style="white-space:pre-wrap;line-height:1.8">ستظهر الإجابة هنا.</div></div>`;
  $("#ask-ai").onclick=async()=>{
   const message=$("#ai-prompt").value.trim();if(!message)return;
   $("#ask-ai").disabled=true;$("#ai-answer").textContent="جارٍ التحليل...";
   try{
    const r=await fetch(`${SUPABASE_URL}/functions/v1/amin-ai`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({message,context:{projects:cache.projects.map(p=>({name:p.name,status:p.status,due_date:p.due_date})),tasks:cache.tasks.map(t=>({title:t.title,status:t.status,priority:t.priority,due_date:t.due_date})),followups:cache.followups.map(f=>({subject:f.subject,status:f.status,next_date:f.next_date})),ideas:cache.ideas.map(i=>({title:i.title,status:i.status}))}})});
    const d=await r.json();if(!r.ok)throw Error(d.error||"فشل الطلب");
    $("#ai-answer").textContent=d.answer||"لم تصل إجابة";
   }catch(x){$("#ai-answer").textContent=x.message}
   finally{$("#ask-ai").disabled=false}
  };
 }
 else if(current==="calendar"){renderCalendar(c) }
 else if(current==="backup"){
  c.innerHTML=`<div class="panel"><h2>نسخ بيانات AMIN احتياطيًا</h2><p class="muted">يتم تنزيل نسخة JSON من البيانات التي استطاع حسابك قراءتها حاليًا. احفظ الملف في مكان آمن ولا تشاركه لأنه قد يحتوي على معلومات خاصة.</p><button id="backup-download">تنزيل نسخة احتياطية JSON</button></div><div class="panel"><h2>استعادة من نسخة احتياطية</h2><p class="muted">الاستعادة تدمج فقط: لا تحذف أي شيء موجود. تُرفض السجلات المكررة، وتُعاد بيانات النسخة إلى حسابك الحالي فقط.</p><input id="backup-file" type="file" accept="application/json,.json"><div id="backup-preview"></div></div>`;
  $("#backup-download").onclick=()=>{
   const payload={product:"AMIN",version:APP_VERSION,exported_at:new Date().toISOString(),owner:user.id,data:{projects:cache.projects,tasks:cache.tasks,followups:cache.followups,ideas:cache.ideas,activity_logs:cache.activity_logs}};
   const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
   const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download=`AMIN-backup-${new Date().toISOString().slice(0,10)}.json`;link.click();URL.revokeObjectURL(url);toast("تم إنشاء ملف النسخة الاحتياطية");
  };
  $("#backup-file").onchange=async e=>{
   const file=e.target.files[0];if(!file)return;
   const box=$("#backup-preview");
   try{
    const parsed=JSON.parse(await file.text());
    const plan=planRestore(parsed);
    box.innerHTML=`<div class="panel"><b>ملخص النسخة</b><ul class="week-list">${Object.entries(plan).map(([t,v])=>`<li>${TABLE_AR[t]}: ${v.accepted} صالح، ${v.duplicate} مكرر، ${v.invalid} غير صالح</li>`).join("")}</ul><button id="run-restore">دمج السجلات الصالحة الآن</button></div>`;
    $("#run-restore").onclick=async()=>{
     if(!confirm("سيتم دمج السجلات الصالحة في حسابك الحالي بدون حذف أي بيانات موجودة. متابعة؟"))return;
     $("#run-restore").disabled=true;
     try{
      const res=await runRestore(parsed);
      box.innerHTML=`<div class="panel"><b>تمت الاستعادة</b><ul class="week-list">${Object.entries(res).map(([t,v])=>`<li>${TABLE_AR[t]}: أُضيف ${v.inserted}، تُخطّي ${v.skipped}</li>`).join("")}</ul></div>`;
      await logActivity("استعادة نسخة احتياطية","backup");
      await refresh();
     }catch(x){box.innerHTML=`<div class="panel">تعذرت الاستعادة: ${esc(x.message)}</div>`}
    };
   }catch(x){box.innerHTML=`<div class="panel">تعذر قراءة الملف: ${esc(x.message)}</div>`}
  };
 }
}

/* ---------- restore helpers ---------- */
const TABLE_AR={projects:"المشاريع",tasks:"المهام",followups:"المتابعات",ideas:"الأفكار"};
const COL_AR={subject:"الموضوع",contact_name:"الجهة",status:"الحالة",next_date:"الموعد",title:"العنوان",name:"الاسم",due_date:"الموعد",created_at:"أُنشئ",action:"العملية",entity_type:"النوع"};
const ALLOWED={projects:{status:["active","paused","completed"]},tasks:{status:["new","in_progress","waiting","completed","cancelled"],priority:["critical","high","medium","low"]},followups:{status:["waiting","needs_response","scheduled","completed"]},ideas:{status:["inbox","review","converted"]}};
const FIELDS={projects:["name","description","status","due_date","created_at","updated_at"],tasks:["title","description","status","priority","due_date","created_at","updated_at"],followups:["subject","contact_name","next_date","status","created_at","updated_at"],ideas:["title","description","status","created_at","updated_at"]};
function validISODate(v){const s=String(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+"T00:00:00Z");return !isNaN(d.getTime())&&d.toISOString().slice(0,10)===s}
function naturalKey(t,r){if(t==="projects")return `${(r.name||"").trim()}|${r.created_at||""}`;if(t==="tasks")return `${(r.title||"").trim()}|${r.created_at||""}`;if(t==="followups")return `${(r.subject||"").trim()}|${r.next_date||""}`;return `${(r.title||"").trim()}|${r.created_at||""}`}
function existingKeys(t){const set=new Set();for(const r of cache[t]||[]){set.add("id:"+r.id);set.add("nk:"+naturalKey(t,r))}return set}
function normalizeRow(t,r,keys){
 if(!r||typeof r!=="object")return null;
 const out={owner_id:user.id};
 for(const f of FIELDS[t]){if(r[f]!==undefined&&r[f]!==null&&r[f]!=="")out[f]=r[f]}
 const titleField=t==="projects"?"name":t==="followups"?"subject":"title";
 if(!out[titleField]||!String(out[titleField]).trim())return null;
 out[titleField]=String(out[titleField]).trim().slice(0,300);
 if(out.description!==undefined)out.description=String(out.description).slice(0,4000);
 for(const [field,allowed] of Object.entries(ALLOWED[t]||{})){if(out[field]&&!allowed.includes(out[field]))delete out[field]}
 for(const f of ["due_date","next_date"]){if(out[f]&&!validISODate(out[f]))delete out[f]}
 for(const f of ["created_at","updated_at"]){if(out[f]&&isNaN(Date.parse(out[f])))delete out[f]}
 if(t==="tasks"&&r.project_id&&cache.projects.some(p=>p.id===r.project_id))out.project_id=r.project_id;
 if(keys.has("id:"+r.id)||keys.has("nk:"+naturalKey(t,r)))return "dup";
 return out;
}
function validateBackup(payload){
 if(!payload||typeof payload!=="object")throw new Error("ملف غير صالح");
 if(payload.product!=="AMIN")throw new Error("هذا الملف ليس نسخة احتياطية من AMIN");
 if(!payload.data||typeof payload.data!=="object")throw new Error("لا توجد بيانات داخل الملف");
 return payload;
}
function planRestore(payload){
 validateBackup(payload);
 const plan={};
 for(const t of Object.keys(TABLE_AR)){
  const keys=existingKeys(t);const rows=Array.isArray(payload.data[t])?payload.data[t]:[];
  let accepted=0,duplicate=0,invalid=0;
  for(const r of rows){const n=normalizeRow(t,r,keys);if(n==="dup")duplicate++;else if(!n)invalid++;else{accepted++;keys.add("id:"+(r.id||""));keys.add("nk:"+naturalKey(t,r))}}
  plan[t]={accepted,duplicate,invalid,rows};
 }
 return plan;
}
async function runRestore(payload){
 const plan=planRestore(payload);const res={};
 for(const t of Object.keys(TABLE_AR)){
  const keys=existingKeys(t);const toInsert=[];
  for(const r of plan[t].rows){const n=normalizeRow(t,r,keys);if(n&&n!=="dup"){toInsert.push(n);keys.add("nk:"+naturalKey(t,r));keys.add("id:"+(r.id||""))}}
  let inserted=0;
  if(toInsert.length){
   const chunk=toInsert.slice(0,200);
   await request(t,"POST",chunk);
   inserted=chunk.length;
  }
  res[t]={inserted,skipped:plan[t].rows.length-inserted};
 }
 return res;
}

/* ---------- calendar ---------- */
function calendarItems(){
 const rows=[
  ...cache.tasks.filter(x=>x.due_date).map(x=>({date:x.due_date,title:x.title,type:"مهمة",status:x.status})),
  ...cache.projects.filter(x=>x.due_date).map(x=>({date:x.due_date,title:x.name,type:"مشروع",status:x.status})),
  ...cache.followups.filter(x=>x.next_date).map(x=>({date:x.next_date,title:x.subject,type:"متابعة",status:x.status})),
  ...(cache.events||[]).filter(x=>x.starts_at).map(x=>({date:String(x.starts_at).slice(0,10),title:x.title,type:"موعد",status:x.status||"scheduled"}))
 ];
 return rows.sort((a,b)=>a.date.localeCompare(b.date));
}
function ymd(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`}
function renderCalendar(c){
 const items=calendarItems();const byDate={};for(const it of items){(byDate[it.date]=byDate[it.date]||[]).push(it)}
 const y=calMonth.getFullYear(),m=calMonth.getMonth();
 const first=new Date(y,m,1),startDow=first.getDay(),days=new Date(y,m+1,0).getDate();
 const today=ymd(new Date());
 const heads=["أحد","إثنين","ثلاثاء","أربعاء","خميس","جمعة","سبت"];
 let cells="";
 for(let i=0;i<startDow;i++)cells+=`<div class="cal-cell empty-cell"></div>`;
 for(let d=1;d<=days;d++){
  const key=`${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  const list=byDate[key]||[];
  const kinds=[...new Set(list.map(x=>x.type))];
  const dots=kinds.map(t=>`<i class="cal-dot dot-${t==="موعد"?"event":t==="مهمة"?"task":t==="متابعة"?"follow":"other"}"></i>`).join("");
  cells+=`<button type="button" class="cal-cell ${key===today?"today":""} ${list.length?"has-items":""}" data-cal-day="${key}"><span>${d}</span>${list.length?`<small>${list.length}</small><span class="cal-dots">${dots}</span>`:""}</button>`;
 }
 c.innerHTML=`<div class="section-head"><h2>التقويم</h2></div><div class="panel"><div class="cal-head"><button type="button" id="cal-prev">‹</button><b>${first.toLocaleDateString("ar-EG",{month:"long",year:"numeric"})}</b><button type="button" id="cal-next">›</button></div><div class="cal-grid">${heads.map(h=>`<div class="cal-head-cell">${h}</div>`).join("")}${cells}</div><p class="muted">الأرقام الصغيرة تعني عدد العناصر في اليوم. النقط الملوّنة: <i class="cal-dot dot-task"></i> مهمة · <i class="cal-dot dot-event"></i> موعد · <i class="cal-dot dot-follow"></i> متابعة. اضغط على اليوم لعرض التفاصيل.</p></div><div id="cal-day"></div>`;
 $("#cal-prev").onclick=()=>{calMonth=new Date(y,m-1,1);renderCalendar(c)};
 $("#cal-next").onclick=()=>{calMonth=new Date(y,m+1,1);renderCalendar(c)};
 c.querySelectorAll("[data-cal-day]").forEach(b=>b.onclick=()=>{
  const key=b.dataset.calDay,list=byDate[key]||[];
  $("#cal-day").innerHTML=`<div class="panel"><b>${key}</b>${list.length?`<ul class="week-list">${list.map(x=>`<li>${esc(x.type)} — ${esc(x.title)} <span class="pill">${esc(label(STATUS_AR,x.status))}</span></li>`).join("")}</ul>`:`<p class="muted">لا مواعيد في هذا اليوم</p>`}</div>`;
 });
}

function renderIdeas(c){
 const list=[...(cache.ideas||[])].sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 const card=i=>`<article class="idea-card">
   <div class="idea-top"><span class="pill">${esc(label(STATUS_AR,i.status))}</span><small>${esc(relTime(i.created_at))}</small></div>
   <b>${esc(i.title)}</b>
   ${i.description?`<p>${esc(i.description)}</p>`:""}
   <div class="toolbar">
    <button type="button" class="ghost-btn tiny" data-idea-dev="${esc(i.id)}">✨ طوّرها بالـAI</button>
    <button type="button" class="ghost-btn tiny" data-idea-edit="${esc(i.id)}">تعديل</button>
    <button type="button" class="danger-btn tiny" data-idea-del="${esc(i.id)}">حذف</button>
   </div>
  </article>`;
 c.innerHTML=`<div class="section-head"><h2>الأفكار</h2><span class="pill">${list.length} فكرة</span></div>
  <p class="muted">اكتب الفكرة زي ما جت في بالك، وبعدها دوس «طوّرها بالـAI» وهو يحوّلها لخطوات تنفذها وتقدر تضيفها مهام بضغطة.</p>
  <div class="panel"><form id="new-idea" class="form-grid">
   <input name="title" placeholder="عنوان الفكرة" required maxlength="200">
   <select name="status"><option value="inbox">واردة</option><option value="review">قيد الدراسة</option><option value="converted">تم تحويلها</option></select>
   <textarea name="description" placeholder="تفاصيل الفكرة (اختياري)"></textarea>
   <button type="submit">حفظ الفكرة</button></form></div>
  <div id="idea-list">${list.length?`<div class="idea-grid">${list.map(card).join("")}</div>`:`<div class="empty">لسه مفيش أفكار — اكتب أول فكرة فوق</div>`}</div>`;
 $("#new-idea").onsubmit=async e=>{
  e.preventDefault();
  try{await request("ideas","POST",{...cleanForm(e),owner_id:user.id});await logActivity("إضافة فكرة","idea");await refresh();toast("تم حفظ الفكرة");renderIdeas(c)}catch(x){toast(x.message)}
 };
 const box=$("#idea-list");
 box.querySelectorAll("[data-idea-del]").forEach(b=>b.onclick=async()=>{
  if(!confirm("تأكيد حذف الفكرة؟"))return;
  try{await request(`ideas?id=eq.${b.dataset.ideaDel}`,"DELETE");await refresh();toast("تم الحذف");renderIdeas(c)}catch(x){toast(x.message)}
 });
 box.querySelectorAll("[data-idea-edit]").forEach(b=>b.onclick=()=>{
  const i=(cache.ideas||[]).find(x=>x.id===b.dataset.ideaEdit);if(!i)return;
  openSheet("تعديل الفكرة",`<form id="idea-edit" class="form-grid">
   <input name="title" value="${esc(i.title)}" required><select name="status">${[["inbox","واردة"],["review","قيد الدراسة"],["converted","تم تحويلها"]].map(([k,t])=>`<option value="${k}" ${i.status===k?"selected":""}>${t}</option>`).join("")}</select>
   <textarea name="description">${esc(i.description||"")}</textarea><button type="submit">حفظ</button></form>`);
  $("#idea-edit").onsubmit=async e=>{
   e.preventDefault();
   try{await patchRow("ideas",i.id,{...cleanForm(e)},i.rev);closeSheet();await refresh();toast("تم التعديل");renderIdeas(c)}catch(x){toast(x.message)}
  };
 });
 box.querySelectorAll("[data-idea-dev]").forEach(b=>b.onclick=()=>developIdea(b.dataset.ideaDev,c));
}
async function developIdea(id,host){
 const idea=(cache.ideas||[]).find(x=>x.id===id);if(!idea)return;
 openSheet("المساعد بيطوّر الفكرة",`<div id="idea-out" class="muted">جارٍ التفكير…</div>`);
 const out=$("#idea-out");
 try{
  const res=await aiCall({action:"chat",json:true,max_tokens:900,message:`أنت مساعد تنفيذي عملي. الفكرة: "${idea.title}"\nالتفاصيل: ${idea.description||"لا يوجد"}\nحوّلها لخطة تنفيذ قصيرة. أعد JSON فقط بالشكل: {"summary":"سطرين","steps":["خطوة قابلة للتنفيذ","..."],"risks":["خطر محتمل"]} بحيث الخطوات من 3 لـ6 وكل خطوة تبدأ بفعل.`});
  const raw=String(res.answer||res.text||res.content||"");
  const j=aiJSON(raw);
  if(!j||!Array.isArray(j.steps)||!j.steps.length)throw new Error("المساعد مرجّعش خطة واضحة، جرّب تاني");
  const steps=j.steps.slice(0,6).map(x=>typeof x==="string"?x:String(x.title||x.step||"")).filter(Boolean);
  out.innerHTML=`${j.summary?`<p>${esc(j.summary)}</p>`:""}
   <h4>خطوات التنفيذ</h4><ol class="week-list">${steps.map(x=>`<li>${esc(x)}</li>`).join("")}</ol>
   ${Array.isArray(j.risks)&&j.risks.length?`<h4>خاطر تستاهل الانتباه</h4><ul class="week-list">${j.risks.slice(0,3).map(x=>`<li>${esc(String(x))}</li>`).join("")}</ul>`:""}
   <div class="toolbar"><button type="button" id="idea-to-tasks">حوّلها لمهام</button><button type="button" class="ghost-btn" id="idea-dev-close">إغلاق</button></div>`;
  $("#idea-dev-close").onclick=()=>closeSheet();
  $("#idea-to-tasks").onclick=async e=>{
   e.target.disabled=true;e.target.textContent="جارٍ الإضافة…";
   try{
    for(const st of steps){await insertRow("tasks",{owner_id:user.id,title:`${String(idea.title).slice(0,60)} — ${st}`.slice(0,200),status:"new",priority:"medium",description:`من فكرة: ${idea.title}`})}
    await patchRow("ideas",idea.id,{status:"converted"},idea.rev);
    await refresh();closeSheet();toast(`تمت إضافة ${steps.length} مهمة`);if(host)renderIdeas(host);
   }catch(x){toast(x.message);e.target.disabled=false;e.target.textContent="حوّلها لمهام"}
  };
 }catch(e){out.innerHTML=`<p class="message">${esc(e.message)}</p>`}
}
function applyPageSearch(value){
 const q=String(value||"").trim().toLocaleLowerCase("ar");
 document.querySelectorAll("#content [data-search]").forEach(el=>{el.classList.toggle("search-hidden",!!q&&!el.dataset.search.toLocaleLowerCase("ar").includes(q))});
 document.querySelectorAll("#content tr").forEach(el=>{const hay=el.innerText.toLocaleLowerCase("ar");el.classList.toggle("search-hidden",!!q&&!hay.includes(q))});
}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function projectCards(arr){
 if(!arr.length)return empty("لا توجد مشاريع بعد — اضغط + إضافة جديد لتبدأ");
 return `<div class="project-grid">${arr.map(p=>`<article class="project-card" data-search="${esc([p.name,p.description,p.status].join(" "))}"><span class="pill">${esc(label(STATUS_AR,p.status))}</span><h3>${esc(p.name)}</h3><p>${esc(p.description||"لا يوجد وصف")}</p><small>الموعد: ${esc(p.due_date||"غير محدد")}</small><div class="toolbar"><button type="button" data-edit-project="${esc(p.id)}">تعديل</button><button type="button" class="danger-btn" data-delete-project="${esc(p.id)}">حذف</button></div></article>`).join("")}</div>`;
}
function sortedTasks(arr){
 const copy=[...arr];
 if(taskFilters.sort==="created")return copy.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 if(taskFilters.sort==="due")return copy.sort((a,b)=>(a.due_date||"9999-12-31").localeCompare(b.due_date||"9999-12-31"));
 return copy.sort((a,b)=>{const w=(PRIORITY_WEIGHT[a.priority]??9)-(PRIORITY_WEIGHT[b.priority]??9);return w!==0?w:(a.due_date||"9999-12-31").localeCompare(b.due_date||"9999-12-31")});
}
function filteredTasks(){
 return sortedTasks(cache.tasks.filter(t=>(taskFilters.status==="all"||t.status===taskFilters.status)&&(taskFilters.priority==="all"||t.priority===taskFilters.priority)));
}
function taskTable(arr){
 if(!arr.length)return empty("لا توجد مهام هنا بعد — اضغط + إضافة جديد لتبدأ");
 return `<div class="panel table-wrap"><table><thead><tr><th>المهمة</th><th>الحالة</th><th>الأولوية</th><th>الاستحقاق</th><th>إجراءات</th></tr></thead><tbody>${arr.map(t=>`<tr data-search="${esc([t.title,t.description,t.status,t.priority].join(" "))}"><td data-label="المهمة">${esc(t.title)}</td><td data-label="الحالة">${esc(label(STATUS_AR,t.status))}</td><td data-label="الأولوية">${esc(label(PRIORITY_AR,t.priority))}</td><td data-label="الاستحقاق">${esc(t.due_date||"—")}</td><td><div class="toolbar">${t.status==="completed"?"مكتملة":`<button data-done="${esc(t.id)}">إكمال</button>`}<button data-edit-task="${esc(t.id)}" type="button">تعديل</button><button data-delete-task="${esc(t.id)}" class="danger-btn" type="button">حذف</button></div></td></tr>`).join("")}</tbody></table></div>`;
}
function recordTable(arr,kind,cols,withConvert=false){
 if(!arr.length)return empty();
 const actions=r=>`<div class="toolbar"><button type="button" data-edit-record="${esc(r.id)}" data-kind="${kind}">تعديل</button>${withConvert?`<button type="button" data-convert="${esc(r.id)}">تحويل</button>`:""}<button type="button" class="danger-btn" data-delete-record="${esc(r.id)}" data-kind="${kind}">حذف</button></div>`;
 return `<div class="panel table-wrap"><table><thead><tr>${cols.map(x=>`<th>${esc(x)}</th>`).join("")}<th>إجراءات</th></tr></thead><tbody>${arr.map(o=>`<tr data-search="${esc(cols.map(c=>o[c]).join(" "))}">${cols.map(c=>`<td data-label="${esc(COL_AR[c]||c)}">${esc(c==="status"?label(STATUS_AR,o[c]):(o[c]||"—"))}</td>`).join("")}<td>${actions(o)}</td></tr>`).join("")}</tbody></table></div>`;
}
function simpleTable(arr,cols){
 if(!arr.length)return empty();
 return `<div class="panel table-wrap"><table><thead><tr>${cols.map(x=>`<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${arr.map(o=>`<tr>${cols.map(x=>`<td data-label="${esc(COL_AR[x]||x)}">${esc(o[x]||"—")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function deadlinePanel(){
 const today=new Date();today.setHours(0,0,0,0);
 const items=[...cache.tasks.filter(t=>t.due_date&&t.status!=="completed"&&t.status!=="cancelled").map(t=>({title:t.title,date:t.due_date,type:"مهمة"})),...cache.projects.filter(p=>p.due_date&&p.status!=="completed").map(p=>({title:p.name,date:p.due_date,type:"مشروع"})),...cache.followups.filter(f=>f.next_date&&f.status!=="completed").map(f=>({title:f.subject,date:f.next_date,type:"متابعة"}))].map(x=>({...x,delta:Math.ceil((new Date(x.date+"T00:00:00")-today)/86400000)})).filter(x=>x.delta<=7).sort((a,b)=>a.delta-b.delta);
 return `<div class="panel"><div class="section-head"><h2>مركز المواعيد والتنبيهات</h2><span class="pill">${items.length} عناصر خلال 7 أيام أو متأخرة</span></div>${items.length?`<div class="deadline-list">${items.map(x=>`<div class="deadline-item" data-search="${esc(x.title+" "+x.type)}"><b>${esc(x.title)}</b><span>${esc(x.type)} · ${esc(x.date)}</span><strong class="${x.delta<0?"late":"soon"}">${x.delta<0?`متأخر ${Math.abs(x.delta)} يوم`:x.delta===0?"اليوم":`خلال ${x.delta} يوم`}</strong></div>`).join("")}</div>`:empty("لا توجد مواعيد متأخرة أو مستحقة خلال الأيام السبعة القادمة")}</div>`;
}
function downloadCSV(filename,rows){
 if(!rows.length)return toast("لا توجد بيانات للتصدير");
 const cols=[...new Set(rows.flatMap(r=>Object.keys(r)))];
 const quote=v=>{let x=String(v??"");if(/^[\s]*[=+@\-]/.test(x))x="'"+x;return '"'+x.replace(/"/g,'""')+'"'};
 const csv="\uFEFF"+[cols.map(quote).join(","),...rows.map(r=>cols.map(k=>quote(r[k])).join(","))].join("\r\n");
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
 const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 toast("تم تجهيز ملف CSV");
}

$("#global-search").addEventListener("input",e=>applyPageSearch(e.target.value));
const _fab=$("#fab");if(_fab)_fab.onclick=openQuickAdd;
const _sc=$("#sheet-close");if(_sc)_sc.onclick=closeSheet;
const _sh=$("#sheet");if(_sh)_sh.addEventListener("click",e=>{if(e.target.id==="sheet")closeSheet()});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeSheet()});
const _bt=$("#build-tag");if(_bt)_bt.textContent="v"+APP_VERSION;
const _av=$("#auth-version");if(_av)_av.textContent="v"+APP_VERSION;
$("#refresh-data").onclick=()=>refresh();

document.addEventListener("click",async e=>{
 const done=e.target.closest("[data-done]"), editTask=e.target.closest("[data-edit-task]"), delTask=e.target.closest("[data-delete-task]"),
  editProject=e.target.closest("[data-edit-project]"), delProject=e.target.closest("[data-delete-project]"),
  editRecord=e.target.closest("[data-edit-record]"), delRecord=e.target.closest("[data-delete-record]"), convert=e.target.closest("[data-convert]"),
  userAct=e.target.closest("[data-user-act]");
 try{
  if(userAct){
   const id=userAct.dataset.userId,mail=userAct.dataset.userEmail,act=userAct.dataset.userAct;
   const q=act==="disable"?`تعطيل حساب ${mail}؟ مش هيقدر يدخل ولا يوصل لبياناته لحد ما ترجّعه.`:`إعادة تفعيل ${mail}؟`;
   if(!confirm(q))return;
   userAct.disabled=true;
   try{await adminCall({action:act,user_id:id});toast(act==="disable"?"تم تعطيل الحساب":"تمت إعادة التفعيل");renderUsers($("#content"))}
   catch(x){toast(x.message);userAct.disabled=false}
   return;
  }
  if(done){
   const t=cache.tasks.find(x=>String(x.id)===done.dataset.done);
   await request(`tasks?id=eq.${encodeURIComponent(done.dataset.done)}`,"PATCH",{status:"completed",updated_at:new Date().toISOString()});
   await logActivity("إكمال مهمة","task",done.dataset.done);
   toast("أُغلقت المهمة بنجاح");await refresh();
  }
  if(editTask){openEditor("tasks",editTask.dataset.editTask);return}
  if(delTask){
   if(!confirm("حذف المهمة نهائيًا؟"))return;
   await request(`tasks?id=eq.${encodeURIComponent(delTask.dataset.deleteTask)}`,"DELETE");
   await logActivity("حذف مهمة","task",delTask.dataset.deleteTask);toast("تم حذف المهمة");await refresh();
  }
  if(editProject){openEditor("projects",editProject.dataset.editProject);return}
  if(delProject){
   if(!confirm("حذف المشروع؟ المهام المرتبطة به ستبقى بدون مشروع."))return;
   await request(`projects?id=eq.${encodeURIComponent(delProject.dataset.deleteProject)}`,"DELETE");
   await logActivity("حذف مشروع","project",delProject.dataset.deleteProject);toast("تم حذف المشروع");await refresh();
  }
  if(editRecord){openEditor(editRecord.dataset.kind==="followup"?"followups":"ideas",editRecord.dataset.editRecord);return}
  if(delRecord){
   const table=delRecord.dataset.kind==="followup"?"followups":"ideas";
   if(!confirm("حذف هذا السجل نهائيًا؟"))return;
   await request(`${table}?id=eq.${encodeURIComponent(delRecord.dataset.deleteRecord)}`,"DELETE");
   await logActivity("حذف سجل",delRecord.dataset.kind==="followup"?"followup":"idea",delRecord.dataset.deleteRecord);
   toast("تم الحذف");await refresh();
  }
  if(convert){
   const idea=cache.ideas.find(x=>String(x.id)===convert.dataset.convert);if(!idea)return;
   const target=prompt("تحويل الفكرة إلى: اكتب 1 لمهمة أو 2 لمشروع","1");if(target===null)return;
   if(target==="1"){
    await request("tasks","POST",{owner_id:user.id,title:idea.title,description:idea.description||null,status:"new",priority:"medium"});
    await logActivity("تحويل فكرة إلى مهمة","idea",idea.id);
   }else if(target==="2"){
    await request("projects","POST",{owner_id:user.id,name:idea.title,description:idea.description||null,status:"active"});
    await logActivity("تحويل فكرة إلى مشروع","idea",idea.id);
   }else{return toast("اختيار غير صحيح")}
   await request(`ideas?id=eq.${encodeURIComponent(idea.id)}`,"PATCH",{status:"converted",updated_at:new Date().toISOString()});
   toast("تم التحويل");await refresh();
  }
 }catch(x){toast("تعذر تنفيذ العملية: "+x.message)}
});

$("#login").onclick=login;
$("#forgot").onclick=()=>setAuthMode("forgot");
$("#send-reset").onclick=sendReset;
$("#save-password").onclick=saveRecoveredPassword;
$("#back-login").onclick=()=>setAuthMode("login");
$("#password").addEventListener("keydown",e=>{if(e.key==="Enter")login()});
$("#logout").onclick=async()=>{
 try{await fetch(`${SUPABASE_URL}/auth/v1/logout`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`}})}catch{}
 clearSession();isOwner=false;current="overview";cache=emptyCache();
 $("#app").classList.add("hidden");$("#auth").classList.remove("hidden");setAuthMode("login");
};
window.addEventListener("online",()=>{offline(false);refresh()});
window.addEventListener("offline",()=>{offline(true);$("#sync-status").textContent="غير متصل — لا تُعرض بيانات قديمة على أنها محدثة"});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e});
if("serviceWorker"in navigator){
 const hadController=!!navigator.serviceWorker.controller;
 navigator.serviceWorker.addEventListener("controllerchange",()=>{
  if(!hadController)return;
  if(sessionStorage.getItem("amin_sw_reloaded"))return;
  sessionStorage.setItem("amin_sw_reloaded","1");
  location.reload();
 });
 window.addEventListener("load",()=>{
  navigator.serviceWorker.register("/sw.js").then(reg=>{if(reg.update)reg.update()}).catch(console.error);
 });
}
(async()=>{ if(await handleRecoveryLink())return; if(authStore())enter(); })();

/* ---------- v3.0.0 core helpers shared by modules ---------- */
function nowISO(){return new Date().toISOString()}
function ymdOf(d){const x=d instanceof Date?d:new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}-${String(x.getDate()).padStart(2,"0")}`}
function todayYMD(){return ymdOf(new Date())}
function daysUntil(dateStr){if(!dateStr)return null;const d=new Date(String(dateStr).slice(0,10)+"T00:00:00");const t=new Date();t.setHours(0,0,0,0);return Math.round((d-t)/86400000)}
function fmtShort(v){if(!v)return "—";const d=new Date(v);if(isNaN(d))return String(v).slice(0,10);return d.toLocaleDateString("ar-EG",{day:"numeric",month:"short"})}
function fmtDateTime(v){if(!v)return "—";const d=new Date(v);if(isNaN(d))return String(v);return d.toLocaleString("ar-EG",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}
function fmtTime(v){if(!v)return "—";const d=new Date(v);if(isNaN(d))return "—";return d.toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"})}
function relTime(v){if(!v)return "—";const s=Math.round((Date.now()-new Date(v))/1000);if(s<60)return "الآن";if(s<3600)return `قبل ${Math.round(s/60)} دقيقة`;if(s<86400)return `قبل ${Math.round(s/3600)} ساعة`;return `قبل ${Math.round(s/86400)} يوم`}
function clamp(n,a,b){return Math.max(a,Math.min(b,n))}
function pct(n,d){return d?Math.round((n/d)*100):0}
function uid(){return (crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2))}
async function insertRow(table,row){const r=await request(table,"POST",row);return Array.isArray(r)?r[0]:r}
async function patchRow(table,id,patch,rev){
 const q=rev?`${table}?id=eq.${encodeURIComponent(id)}&rev=eq.${rev}`:`${table}?id=eq.${encodeURIComponent(id)}`;
 const rows=await request(q,"PATCH",{...patch,updated_at:nowISO()});
 if(rev&&Array.isArray(rows)&&rows.length===0)return {conflict:true};
 return {ok:true,row:Array.isArray(rows)?rows[0]:rows};
}
async function deleteRow(table,id){return request(`${table}?id=eq.${encodeURIComponent(id)}`,"DELETE")}
async function apiCall(fn,body){
 if(!token&&!(await ensureSession()))throw new Error("انتهت الجلسة، سجّل الدخول من جديد");
 let r;
 try{r=await fetch(`${SUPABASE_URL}/functions/v1/${fn}`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify(body||{})})}
 catch(e){throw new Error("تعذر الاتصال بالخدمة، جرب تاني")}
 let d={};try{d=await r.json()}catch(e){}
 if(!r.ok)throw new Error(d.error||"تعذر الاتصال بالخدمة، جرب تاني");
 return d;
}
async function aiCall(body){return apiCall("amin-ai",body)}
function aiJSON(text){
 const s=String(text||"").trim().replace(/^```(?:json)?/i,"").replace(/```$/,"").trim();
 try{return JSON.parse(s)}catch(e){}
 const a=s.indexOf("{"),b=s.lastIndexOf("}");
 if(a>=0&&b>a){try{return JSON.parse(s.slice(a,b+1))}catch(e){}}
 return null;
}
function mdToHtml(md){
 const esc2=t=>esc(t);
 function inline(t){
  return esc2(t).replace(/`([^`]+)`/g,"<code>$1</code>").replace(/\*\*([^*]+)\*\*/g,"<b>$1</b>").replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g,'<a href="$2" target="_blank" rel="noreferrer">$1</a>');
 }
 const lines=String(md||"").split(/\r?\n/);
 let out=[],inList=false,inCode=false;
 for(const line of lines){
  if(/^```/.test(line.trim())){inCode=!inCode;out.push(inCode?"<pre class=\"md-code\">":"</pre>");continue}
  if(inCode){out.push(esc2(line));continue}
  if(/^\s*[-*]\s+/.test(line)){if(!inList){out.push("<ul>");inList=true}out.push(`<li>${inline(line.replace(/^\s*[-*]\s+/,""))}</li>`);continue}
  if(inList){out.push("</ul>");inList=false}
  const h=line.match(/^(#{1,4})\s+(.*)$/);
  if(h){out.push(`<h${h[1].length+2}>${inline(h[2])}</h${h[1].length+2}>`);continue}
  if(!line.trim()){out.push("");continue}
  out.push(`<p>${inline(line)}</p>`);
 }
 if(inList)out.push("</ul>");
 if(inCode)out.push("</pre>");
 return out.join("\n");
}
async function saveSettings(patch){
 const cur=cache.settings;
 if(cur){await patchRow("user_settings",cur.id||cur.owner_id,patch);cache.settings={...cur,...patch};return cache.settings}
 const row=await insertRow("user_settings",{owner_id:user.id,...patch});
 cache.settings=row;return row;
}
async function apiAudit(action,table,record,details){
 try{await request("rpc/api_audit","POST",{p_action:action,p_table:table||null,p_record:record||null,p_details:details||{}})}catch(e){console.warn("audit failed",e.message)}
}
function badge(text,cls){return `<span class="pill ${cls||""}">${esc(text)}</span>`}
function progressBar(value,max){
 const p=clamp(pct(value,max),0,100);
 return `<div class="pbar"><span style="width:${p}%"></span></div><small class="muted">${p}%</small>`;
}
function tabBar(id,items,active){
 return `<div class="tabs" id="${id}">${items.map(([k,t])=>`<button type="button" class="tab ${k===active?"active":""}" data-tab="${k}">${esc(t)}</button>`).join("")}</div>`;
}
function taskById(id){return cache.tasks.find(t=>String(t.id)===String(id))}
function projectById(id){return cache.projects.find(p=>String(p.id)===String(id))}
function openTasks(){return cache.tasks.filter(t=>t.status!=="completed"&&t.status!=="cancelled")}
function isOverdue(t){return !!(t.due_date&&t.status!=="completed"&&t.status!=="cancelled"&&daysUntil(t.due_date)<0)}
