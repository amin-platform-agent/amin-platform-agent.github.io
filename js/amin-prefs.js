/* AMIN v3.9 — صفحة «الإعدادات»: الشكل والحساب */
(function(){
const PREFS_KEY="amin_prefs_v1";
const DEFAULT_PREFS={accent:"#a78bfa",density:"comfort",font:15,hidden:[]};
const ACCENTS=[["#a78bfa","بنفسجي"],["#55d6a0","أخضر"],["#f4bd63","ذهبي"],["#7cc4ff","أزرق"],["#ff8fab","وردي"]];
function prefs(){try{return {...DEFAULT_PREFS,...JSON.parse(localStorage.getItem(PREFS_KEY)||"{}")}}catch(_){return {...DEFAULT_PREFS}}}
function savePrefs(p){localStorage.setItem(PREFS_KEY,JSON.stringify(p));if(window.AMIN_APPLY_PREFS)window.AMIN_APPLY_PREFS();else{
 document.documentElement.style.setProperty("--purple",p.accent);
 document.documentElement.style.setProperty("--purple2",p.accent);
 document.documentElement.style.fontSize=(p.font||15)+"px";
}}
function authHeaders(){return {apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"}}
function meta(){return (user&&user.user_metadata)||{}}
function applyProfile(){
 const m=meta();
 const name=String(m.full_name||"").trim();
 if(name){
  document.querySelectorAll(".user-chip span:last-child").forEach(s=>s.textContent=name);
  document.querySelectorAll(".side-brand small").forEach(s=>s.textContent=name);
 }
 const avatar=String(m.avatar_url||"").trim();
 if(avatar)document.querySelectorAll("img.avatar-photo").forEach(i=>i.src=avatar);
}
async function saveMeta(patch){
 const r=await fetch(`${SUPABASE_URL}/auth/v1/user`,{method:"PUT",headers:authHeaders(),body:JSON.stringify({data:{...meta(),...patch}})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.msg||d.message||d.error_description||"تعذر الحفظ");
 if(d&&d.user_metadata&&user)user.user_metadata=d.user_metadata;
 applyProfile();
 return d;
}
function render(c){
 const p=prefs();
 const m=meta();
 c.innerHTML=`<div class="section-head"><h2>الإعدادات</h2></div>
  <div class="panel"><div class="section-head"><h3>الشكل</h3></div>
   <div class="set-row"><div><b>لون الموقع</b><small>بيتغير فورًا وبيتحفظ على الجهاز ده</small></div>
    <div class="swatches">${ACCENTS.map(([hex,t])=>`<button type="button" class="swatch ${p.accent===hex?"on":""}" data-acc="${hex}" title="${t}" style="background:${hex}"></button>`).join("")}</div></div>
   <div class="set-row"><div><b>حجم الخط</b><small>من 13 لـ19</small></div>
    <div class="range-wrap"><input type="range" id="set-font" min="13" max="19" value="${p.font||15}"><span id="set-font-val">${p.font||15}px</span></div></div>
   <div class="set-row"><div><b>كثافة العرض</b><small>مريح أو مضغوط</small></div>
    <select id="set-density"><option value="comfort" ${p.density!=="compact"?"selected":""}>مريح</option><option value="compact" ${p.density==="compact"?"selected":""}>مضغوط</option></select></div>
  </div>

  <div class="panel"><div class="section-head"><h3>حسابك</h3></div>
   <div class="set-row"><div><b>الصورة الشخصية</b><small>بتظهر في الشريط العلوي</small></div>
    <div class="ava-wrap"><img class="avatar-photo set-ava" src="${esc(m.avatar_url||"/amin-profile.webp")}" alt="صورتك"><label class="ghost-btn tiny file-btn">تغيير الصورة<input type="file" id="set-ava" accept="image/*"></label></div></div>
   <div class="set-row"><div><b>الاسم الظاهر</b><small>الاسم اللي بيظهر في التطبيق</small></div>
    <div class="inline-set"><input id="set-name" value="${esc(m.full_name||"")}" placeholder="اسمك"><button type="button" id="save-name">حفظ</button></div></div>
   <div class="set-row"><div><b>البريد الإلكتروني</b><small>${esc((user&&user.email)||"")}</small></div>
    <div class="inline-set"><input id="set-email" type="email" placeholder="بريد جديد"><button type="button" id="save-email">تغيير</button></div></div>
   <div class="set-row"><div><b>كلمة السر</b><small>6 حروف على الأقل</small></div>
    <div class="inline-set"><input id="set-pass" type="password" placeholder="كلمة سر جديدة" autocomplete="new-password"><input id="set-pass2" type="password" placeholder="تأكيد" autocomplete="new-password"><button type="button" id="save-pass">تغيير</button></div></div>
   <p class="muted small-note" id="set-msg"></p>
  </div>`;
 const msg=t=>{const el=$("#set-msg");if(el)el.textContent=t};
 c.querySelectorAll("[data-acc]").forEach(b=>b.onclick=()=>{const q=prefs();q.accent=b.dataset.acc;savePrefs(q);render(c);toast("تم تغيير اللون")});
 const fr=$("#set-font");
 fr.oninput=()=>{const q=prefs();q.font=Number(fr.value);savePrefs(q);const v=$("#set-font-val");if(v)v.textContent=fr.value+"px"};
 fr.onchange=()=>toast("تم تغيير حجم الخط");
 $("#set-density").onchange=e=>{const q=prefs();q.density=e.target.value;savePrefs(q);toast("تم تغيير الكثافة")};
 $("#save-name").onclick=async()=>{
  const v=String($("#set-name").value||"").trim();
  if(!v)return msg("اكتب الاسم الأول");
  try{await saveMeta({full_name:v});msg("تم حفظ الاسم");toast("تم حفظ الاسم")}catch(e){msg(e.message)}
 };
 $("#save-email").onclick=async()=>{
  const v=String($("#set-email").value||"").trim();
  if(!v||!v.includes("@"))return msg("اكتب بريد صحيح");
  try{
   const r=await fetch(`${SUPABASE_URL}/auth/v1/user`,{method:"PUT",headers:authHeaders(),body:JSON.stringify({email:v})});
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(d.msg||d.message||"تعذر تغيير البريد");
   msg("اتبعتلك رسالة تأكيد على البريد الجديد — افتحها لتأكيد التغيير");
  }catch(e){msg(e.message)}
 };
 $("#save-pass").onclick=async()=>{
  const a=String($("#set-pass").value||""),b=String($("#set-pass2").value||"");
  if(a.length<6)return msg("كلمة السر لازم 6 حروف على الأقل");
  if(a!==b)return msg("كلمتين السر مش متطابقين");
  try{
   const r=await fetch(`${SUPABASE_URL}/auth/v1/user`,{method:"PUT",headers:authHeaders(),body:JSON.stringify({password:a})});
   const d=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(d.msg||d.message||"تعذر تغيير كلمة السر");
   $("#set-pass").value="";$("#set-pass2").value="";
   msg("تم تغيير كلمة السر");toast("تم تغيير كلمة السر");
  }catch(e){msg(e.message)}
 };
 $("#set-ava").onchange=async e=>{
  const f=e.target.files&&e.target.files[0];if(!f)return;
  if(!/^image\//.test(f.type))return msg("اختار صورة بس");
  if(f.size>3*1024*1024)return msg("الصورة كبيرة — خليها أقل من 3 ميجا");
  msg("جارٍ رفع الصورة…");
  try{
   const path=`${user.id}/avatar/${Date.now()}-${String(f.name||"avatar").replace(/[^\w.\-]+/g,"_").slice(-40)}`;
   const up=await fetch(`${SUPABASE_URL}/storage/v1/object/amin-files/${path.split("/").map(encodeURIComponent).join("/")}`,{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":f.type,"x-upsert":"true"},body:f});
   if(!up.ok)throw new Error("تعذر رفع الصورة");
   const sg=await fetch(`${SUPABASE_URL}/storage/v1/object/sign/amin-files/${path.split("/").map(encodeURIComponent).join("/")}`,{method:"POST",headers:{...authHeaders()},body:JSON.stringify({expiresIn:31536000})});
   const sd=await sg.json().catch(()=>({}));
   if(!sd.signedURL)throw new Error("تعذر تجهيز رابط الصورة");
   const url=`${SUPABASE_URL}/storage/v1${sd.signedURL.startsWith("/")?sd.signedURL:"/"+sd.signedURL}`;
   await saveMeta({avatar_url:url});
   document.querySelectorAll("img.avatar-photo").forEach(i=>i.src=url);
   const pv=c.querySelector(".set-ava");if(pv)pv.src=url;
   msg("تم تغيير الصورة");toast("تم تغيير الصورة");
  }catch(x){msg(x.message)}
 };
}
function style(){
 if(document.getElementById("set-style"))return;
 const s=document.createElement("style");
 s.id="set-style";
 s.textContent=`
 .set-row{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}
 .set-row:last-of-type{border-bottom:0}
 .set-row b{display:block;font-size:14px}
 .set-row small{color:var(--muted);font-size:12px}
 .swatches{display:flex;gap:9px}
 .swatch{width:30px;height:30px;border-radius:50%;border:2px solid transparent;padding:0}
 .swatch.on{border-color:#fff;box-shadow:0 0 0 3px #ffffff33}
 .range-wrap{display:flex;align-items:center;gap:10px}
 .range-wrap input{width:160px}
 .inline-set{display:flex;gap:8px;flex-wrap:wrap}
 .inline-set input{background:#10101a;border:1px solid var(--line);color:white;border-radius:10px;padding:10px 12px;min-width:170px}
 .ava-wrap{display:flex;align-items:center;gap:12px}
 .set-ava{width:52px;height:52px;border-radius:50%;object-fit:cover;border:1px solid #a78bfa}
 .file-btn{position:relative;overflow:hidden;display:inline-flex;align-items:center;padding:8px 14px;border-radius:10px;background:#221a38;color:#c9b7ff;cursor:pointer;font-size:12px}
 .file-btn input{position:absolute;inset:0;opacity:0;cursor:pointer}
 @media(max-width:650px){.set-row{flex-direction:column;align-items:flex-start}.inline-set input{min-width:0;flex:1}}
 `;
 document.head.appendChild(s);
}
document.addEventListener("DOMContentLoaded",()=>{style();setTimeout(applyProfile,900)});
regPage("prefs","الإعدادات",render);
AMIN.profile={apply:applyProfile,saveMeta};
})();
