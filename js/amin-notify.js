/* AMIN v3.8 — إشعارات الموبايل (Web Push) */
(function(){
const VAPID_PUBLIC="BExdWabMmE2wOv9DmmA0ciJ_y1BGF0mKkylDTLiuWXxq-dfWKQXs9-2xQyFUE9QyPKPkfRmeN3KR2VMf_t-u_Fw";
const H=()=>({apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"});

function b64urlToU8(s){
 const pad="=".repeat((4-s.length%4)%4);
 const b=atob((s+pad).replace(/-/g,"+").replace(/_/g,"/"));
 const u=new Uint8Array(b.length);
 for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
 return u;
}
function supported(){return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window}
async function swReady(){
 if(!("serviceWorker" in navigator))return null;
 const existing=await navigator.serviceWorker.getRegistration();
 if(existing)return existing;
 try{await navigator.serviceWorker.register("/sw.js")}catch(e){}
 return await Promise.race([navigator.serviceWorker.ready,new Promise(r=>setTimeout(()=>r(null),8000))]);
}
async function currentSub(){
 try{const r=await swReady();if(!r)return null;return await r.pushManager.getSubscription()}catch(e){return null}
}
async function saveSub(sub){
 const j=sub.toJSON();
 const r=await fetch(`${SUPABASE_URL}/rest/v1/push_subscriptions?on_conflict=endpoint`,{method:"POST",headers:{...H(),Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({owner_id:user.id,endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,user_agent:String(navigator.userAgent).slice(0,180)})});
 if(!r.ok)throw new Error("تعذر حفظ اشتراك الإشعارات");
}
async function enable(){
 if(!supported())throw new Error("المتصفح ده مش بيدعم الإشعارات. على الآيفون لازم تضيف التطبيق للشاشة الرئيسية الأول");
 if(!VAPID_PUBLIC||VAPID_PUBLIC.indexOf("__")===0)throw new Error("مفتاح الإشعارات لسه مش مضبوط");
 const perm=await Notification.requestPermission();
 if(perm!=="granted")throw new Error(perm==="denied"?"الإشعارات مرفوضة من إعدادات المتصفح. افتح إعدادات الموقع في المتصفح واسمح بالإشعارات، وبعدها جرّب تاني":"من غير إذن الإشعارات مش هينفع أبعتلك تنبيه");
 const reg=await swReady();
 if(!reg)throw new Error("خدمة الخلفية مش جاهزة، جرّب تحديث الصفحة");
 const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64urlToU8(VAPID_PUBLIC)});
 await saveSub(sub);
 return sub;
}
async function disable(){
 const sub=await currentSub();
 if(sub){
  try{await fetch(`${SUPABASE_URL}/rest/v1/push_subscriptions?endpoint=eq.${encodeURIComponent(sub.endpoint)}`,{method:"DELETE",headers:H()})}catch(e){}
  try{await sub.unsubscribe()}catch(e){}
 }
}
async function sendTest(){
 const r=await fetch(`${SUPABASE_URL}/functions/v1/push-reminders`,{method:"POST",headers:{...H(),Authorization:`Bearer ${token}`},body:JSON.stringify({action:"test"})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.error||"تعذر إرسال الإشعار التجريبي");
 return d;
}
async function status(){
 if(!supported())return {on:false,supported:false,text:"المتصفح ده مش بيدعم الإشعارات"};
 const perm=(typeof Notification!=="undefined")?Notification.permission:"default";
 let sub=null;
 try{const reg=await navigator.serviceWorker.getRegistration();if(reg)sub=await reg.pushManager.getSubscription()}catch(e){}
 const on=!!sub&&perm==="granted";
 const text=on?"الإشعارات مفعّلة على الجهاز ده":(perm==="denied"?"الإشعارات مرفوضة من إعدادات المتصفح":"الإشعارات مش مفعّلة");
 return {on,supported:true,permission:perm,text};
}
async function toggle(){
 try{
  const st=await status();
  if(st.on){await disable();toast("تم إيقاف الإشعارات على الجهاز ده")}
  else{await enable();toast("تم تفعيل الإشعارات — هيوصلك تنبيه بالمواعيد والمهام")}
  paintBell();
  document.querySelectorAll("[data-push-refresh]").forEach(b=>b.click());
 }catch(x){toast(x.message)}
}
async function paintBell(){
 const b=document.querySelector("#push-btn");
 if(!b)return;
 const st=await status();
 b.classList.toggle("on",!!st.on);
 b.setAttribute("aria-pressed",st.on?"true":"false");
 b.title=st.text;
 b.textContent=st.on?"🔔":"🔕";
}
function panel(){
 return `<div class="panel" data-push-panel><div class="section-head"><h3>إشعارات الموبايل</h3><span class="pill" data-push-state>جارٍ الفحص…</span></div>
  <p class="muted small-note">تنبيه حقيقي يوصلك على الموبايل بالمهام المستحقة والمتأخرة والمواعيد القريبة، حتى لو التطبيق مقفول. على الآيفون لازم تضيف التطبيق للشاشة الرئيسية الأول (مشاركة ← إضافة إلى الشاشة الرئيسية).</p>
  <div class="toolbar"><button type="button" id="push-toggle">تفعيل / إيقاف</button><button type="button" class="ghost-btn" id="push-test">إرسال إشعار تجريبي</button></div>
  <p class="muted small-note" id="push-msg"></p></div>`;
}
async function mountPanel(host){
 const box=host.querySelector("[data-push-panel]");
 if(!box)return;
 const st=await status();
 box.querySelector("[data-push-state]").textContent=st.text;
 box.querySelector("#push-toggle").onclick=toggle;
 box.querySelector("#push-test").onclick=async e=>{
  const msg=box.querySelector("#push-msg");
  e.target.disabled=true;msg.textContent="جارٍ الإرسال…";
  try{const d=await sendTest();msg.textContent=d.ok?"اتبعت إشعار تجريبي — شوفه على الموبايل":"الخادم مردّش بإرسال";}
  catch(x){msg.textContent=x.message}
  e.target.disabled=false;
 };
}
document.addEventListener("DOMContentLoaded",()=>{
 const bell=document.querySelector("#push-btn");
 if(bell)bell.onclick=toggle;
 setTimeout(paintBell,1500);
});
window.addEventListener("message",e=>{if(e.data&&e.data.type==="amin-nav"&&e.data.url)location.href=e.data.url});
AMIN.notify={enable,disable,status,toggle,sendTest,panel,mountPanel,paintBell,supported};
})();
