/* AMIN v3 — المحور التاسع: الأمان والنسخ الاحتياطي والمزامنة (البنود 41-45) */
(function(){
const S={tab:"rls",logFilter:"",busy:false};
const AUTH=`${SUPABASE_URL}/auth/v1`;
const hdr=()=>({apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"});

/* ---------- TOTP (لاختبار المصادقة الثنائية) ---------- */
function b32decode(s){
 const alpha="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";let bits=0,val=0,out=[];
 for(const ch of String(s).toUpperCase().replace(/=+$/,"")){
  const i=alpha.indexOf(ch);if(i<0)continue;
  val=(val<<5)|i;bits+=5;
  if(bits>=8){out.push((val>>>(bits-8))&0xff);bits-=8}
 }
 return new Uint8Array(out);
}
async function totp(secret,step=30,digits=6){
 const key=await crypto.subtle.importKey("raw",b32decode(secret),{name:"HMAC",hash:"SHA-1"},false,["sign"]);
 const counter=Math.floor(Date.now()/1000/step);
 const buf=new ArrayBuffer(8);const dv=new DataView(buf);dv.setUint32(4,counter);
 const sig=new Uint8Array(await crypto.subtle.sign("HMAC",key,buf));
 const off=sig[sig.length-1]&0x0f;
 const code=((sig[off]&0x7f)<<24|sig[off+1]<<16|sig[off+2]<<8|sig[off+3])%Math.pow(10,digits);
 return String(code).padStart(digits,"0");
}

/* ---------- 41: فحص الحماية RLS ---------- */
async function rlsChecks(){
 const checks=[];
 const tryGet=async(path,expect)=>{
  try{
   const r=await fetch(`${SUPABASE_URL}/rest/v1/${path}`,{headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`}});
   const body=await r.json().catch(()=>null);
   const blocked=!r.ok;
   return {path,blocked,status:r.status,detail:blocked?(body&&body.message||"مرفوض"):"مسموح",ok:expect==="block"?blocked:!blocked};
  }catch(e){return {path,blocked:true,status:0,detail:String(e.message),ok:false}}
 };
 checks.push(await tryGet("ai_provider_keys?select=*&limit=1","block"));
 checks.push(await tryGet("app_owners?select=*&limit=1","block"));
 checks.push(await tryGet("profiles?select=*&limit=5","allow"));
 checks.push(await tryGet("audit_logs?select=id&limit=1","allow"));
 checks.push(await tryGet("tasks?select=id&limit=1","allow"));
 // منع الكتابة على صف مش بتاعنا
 let writeBlocked=true,writeDetail="مرفوض";
 try{
  const r=await fetch(`${SUPABASE_URL}/rest/v1/tasks`,{method:"POST",headers:{...hdr(),Prefer:"return=minimal"},body:JSON.stringify({owner_id:"00000000-0000-0000-0000-000000000000",title:"rls-probe"})});
  const b=await r.json().catch(()=>({}));
  writeBlocked=!r.ok;writeDetail=r.ok?"تمت الكتابة (خطر!)":(b.message||"مرفوض");
  if(r.ok){/* نظف لو حصل */}
 }catch(e){writeDetail=String(e.message)}
 checks.push({path:"كتابة صف بملكية مختلفة",blocked:writeBlocked,status:0,detail:writeDetail,ok:writeBlocked});
 return checks;
}

/* ---------- 42: المصادقة الثنائية ---------- */
async function mfaState(){
 const r=await fetch(`${AUTH}/user`,{headers:hdr()});
 const u=await r.json().catch(()=>({}));
 const factors=(u.factors||[]).filter(f=>f.status==="verified");
 return {factors,email:u.email};
}
async function mfaEnroll(){
 const r=await fetch(`${AUTH}/factors`,{method:"POST",headers:hdr(),body:JSON.stringify({factor_type:"totp",friendly_name:"AMIN "+new Date().toISOString().slice(0,10)})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.message||d.error_description||"تعذر بدء التسجيل");
 return d;
}
async function mfaChallenge(factorId){
 const r=await fetch(`${AUTH}/factors/${factorId}/challenge`,{method:"POST",headers:hdr(),body:"{}"});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.message||"تعذر بدء التحقق");
 return d;
}
async function mfaVerify(factorId,challengeId,code){
 const r=await fetch(`${AUTH}/factors/${factorId}/verify`,{method:"POST",headers:hdr(),body:JSON.stringify({challenge_id:challengeId,code})});
 const d=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(d.message||d.error_description||"الكود غير صحيح");
 return d;
}

/* ---------- 43: سجل التدقيق ---------- */
function auditRows(){
 const q=S.logFilter.toLowerCase();
 return [...(cache.audit_logs||[])]
  .filter(a=>!q||JSON.stringify(a).toLowerCase().includes(q))
  .sort((a,b)=>String(b.created_at||b.ts).localeCompare(String(a.created_at||a.ts)));
}
function csvExport(rows){
 const cols=["created_at","action","entity_type","entity_id","details"];
 const esc2=v=>`"${String(v==null?"":(typeof v==="object"?JSON.stringify(v):v)).replace(/"/g,'""')}"`;
 return "\uFEFF"+[cols.join(","),...rows.map(r=>cols.map(c=>esc2(r[c])).join(","))].join("\n");
}

/* ---------- 44: نسخ احتياطي متقدم ---------- */
const BACKUP_TABLES=["projects","tasks","subtasks","followups","ideas","notes","note_links","documents","attachments","attachment_versions","events","time_entries","goals","decisions","memory_entries","agents","agent_runs","task_dependencies","project_templates","audit_logs","activity_logs"];
function fullBackup(){
 const data={};
 for(const t of BACKUP_TABLES)data[t]=cache[t]||[];
 return {product:"AMIN",version:APP_VERSION,kind:"full-backup",exported_at:new Date().toISOString(),owner:user.id,tables:BACKUP_TABLES,counts:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,v.length])),data};
}
function download(name,text,type){
 const blob=new Blob([text],{type:type||"application/json;charset=utf-8"});
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}

/* ---------- 45: المزامنة ---------- */
function syncInfo(){
 const counts=BACKUP_TABLES.slice(0,8).map(t=>[t,(cache[t]||[]).length]);
 return {online:navigator.onLine,lastSync:lastSync,counts,queue:(AMIN.pendingWrites||[]).length};
}

/* ---------- الصفحة ---------- */
function renderSecurity(c){
 c.innerHTML=`<div class="section-head"><h2>الأمان والبيانات</h2></div>
  ${tabBar("sec-tabs",[["rls","فحص الحماية"],["mfa","مصادقة ثنائية"],["audit","سجل التدقيق"],["backup","نسخ احتياطي"],["sync","المزامنة"],["notify","الإشعارات"]],S.tab)}
  <div id="sec-body"></div>`;
 c.querySelectorAll("#sec-tabs [data-tab]").forEach(b=>b.onclick=()=>{S.tab=b.dataset.tab;renderSecurity(c)});
 const body=$("#sec-body");
 if(S.tab==="notify"){body.innerHTML=AMIN.notify.panel();AMIN.notify.mountPanel(body);return}
 if(S.tab==="rls"){
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>فحص سياسات الوصول</h3><button id="rls-run">شغّل الفحص</button></div>
   <p class="muted small-note">الفحص بيحاول قراءة/كتابة جداول حساسة بنفس صلاحيات المستخدم الحالي — أي وصول غير متوقع بيظهر هنا فورًا.</p>
   <div id="rls-out"></div></div>`;
  $("#rls-run").onclick=async()=>{
   const out=$("#rls-out");out.innerHTML="جارٍ الفحص…";
   const res=await rlsChecks();
   out.innerHTML=`<div class="table-wrap"><table><thead><tr><th>الفحص</th><th>المتوقع</th><th>النتيجة</th></tr></thead><tbody>
    ${res.map(r=>`<tr><td data-label="الفحص">${esc(r.path)}</td><td data-label="المتوقع">${r.ok?"✅ مطابق":"⚠️ مشكلة"}</td><td data-label="التفاصيل">${esc(r.detail)}</td></tr>`).join("")}
   </tbody></table></div><p class="${res.every(r=>r.ok)?"message ok":"message"}">${res.every(r=>r.ok)?"كل الفحوصات مطابقة لسياسات RLS.":"فيه فحص مش مطابق — راجع التفاصيل."}</p>`;
  };
 }else if(S.tab==="mfa"){
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>المصادقة الثنائية (TOTP)</h3><button id="mfa-start">تفعيل</button></div>
   <div id="mfa-out" class="muted">جارٍ قراءة الحالة…</div></div>`;
  (async()=>{
   try{
    const st=await mfaState();
    $("#mfa-out").innerHTML=st.factors.length?`<p class="message ok">المصادقة الثنائية مفعّلة (${st.factors.length} عامل).</p><ul class="week-list">${st.factors.map(f=>`<li>${esc(f.friendly_name||f.factor_type)} — ${esc(f.status)}</li>`).join("")}</ul>`:`<p>مفيش عامل مصادقة ثنائية على الحساب (${esc(st.email||"")}). اضغط «تفعيل» لبدء التسجيل بتطبيق مصادقة.</p>`;
   }catch(e){$("#mfa-out").innerHTML=`<p class="message">${esc(e.message)}</p>`}
  })();
  $("#mfa-start").onclick=async()=>{
   const out=$("#mfa-out");out.innerHTML="جارٍ بدء التسجيل…";
   try{
    const f=await mfaEnroll();
    const secret=f.totp&&f.totp.secret;
    const uri=f.totp&&f.totp.uri;
    out.innerHTML=`<div class="panel"><p>امسح الكود بتطبيق المصادقة أو انسخ السر:</p>
     ${f.totp&&f.totp.qr_code?`<img src="${esc(f.totp.qr_code)}" alt="QR" style="max-width:200px;background:#fff;padding:8px;border-radius:10px">`:""}
     <p><code>${esc(secret||"")}</code></p><p class="muted small-note">${esc(uri||"")}</p>
     <form id="mfa-verify" class="inline-form"><input id="mfa-code" placeholder="الكود المكوّن من 6 أرقام" inputmode="numeric"><button>تأكيد</button></form>
     <div id="mfa-msg"></div></div>`;
    $("#mfa-verify").onsubmit=async e=>{
     e.preventDefault();
     try{
      const ch=await mfaChallenge(f.id);
      await mfaVerify(f.id,ch.id,$("#mfa-code").value.trim());
      $("#mfa-msg").innerHTML=`<p class="message ok">تم تفعيل المصادقة الثنائية.</p>`;
     }catch(x){$("#mfa-msg").innerHTML=`<p class="message">${esc(x.message)}</p>`}
    };
   }catch(x){out.innerHTML=`<p class="message">${esc(x.message)}</p>`}
  };
 }else if(S.tab==="audit"){
  const rows=auditRows();
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>سجل التدقيق (${rows.length})</h3><div class="toolbar"><button class="ghost-btn tiny" id="aud-csv">تصدير CSV</button></div></div>
   <form id="aud-form" class="inline-form"><input id="aud-q" placeholder="ابحث في السجل…" value="${esc(S.logFilter)}"><button>بحث</button></form>
   ${rows.length?`<div class="table-wrap"><table><thead><tr><th>الوقت</th><th>العملية</th><th>النوع</th><th>التفاصيل</th></tr></thead><tbody>
   ${rows.slice(0,120).map(a=>`<tr><td data-label="الوقت">${esc(relTime(a.created_at||a.ts))}</td><td data-label="العملية">${esc(arVal(a.action||""))}</td><td data-label="النوع">${esc(arVal(a.table_name||a.entity_type||""))}</td><td data-label="التفاصيل">${esc(humanize(a.details||""))}</td></tr>`).join("")}
   </tbody></table></div>`:`<div class="empty">لا سجلات.</div>`}</div>`;
  $("#aud-form").onsubmit=e=>{e.preventDefault();S.logFilter=$("#aud-q").value.trim();renderSecurity(c)};
  $("#aud-csv").onclick=()=>{download(`amin-audit-${new Date().toISOString().slice(0,10)}.csv`,csvExport(rows),"text/csv;charset=utf-8");toast("تم تصدير CSV")};
 }else if(S.tab==="backup"){
  const bk=fullBackup();
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>نسخة كاملة</h3></div>
   <p class="muted">${Object.entries(bk.counts).map(([k,v])=>`${k}: ${v}`).join(" · ")}</p>
   <div class="toolbar"><button id="bk-json">تنزيل JSON كامل</button><button class="ghost-btn tiny" id="bk-sql">تنزيل CSV للسجلات</button></div></div>
   <div class="panel"><div class="section-head"><h3>استعادة</h3></div>
   <p class="muted small-note">الاستعادة بتضيف الصفوف الناقصة فقط (نفس الـid مش هيتكرر) في جدول واحد تختاره.</p>
   <form id="bk-restore" class="inline-form"><input type="file" id="bk-file" accept="application/json"><select id="bk-table">${BACKUP_TABLES.map(t=>`<option>${t}</option>`).join("")}</select><button>استعادة</button></form>
   <div id="bk-msg"></div></div>`;
  $("#bk-json").onclick=()=>{download(`amin-backup-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(bk,null,2));toast("تم تنزيل النسخة")};
  $("#bk-sql").onclick=()=>{download(`amin-logs-${new Date().toISOString().slice(0,10)}.csv`,csvExport(auditRows()),"text/csv;charset=utf-8")};
  $("#bk-restore").onsubmit=async e=>{
   e.preventDefault();
   const f=$("#bk-file").files[0];if(!f)return;
   const table=$("#bk-table").value;
   const msg=$("#bk-msg");msg.innerHTML="جارٍ الاستعادة…";
   try{
    const json=JSON.parse(await f.text());
    const rows=(json.data&&json.data[table])||json[table];
    if(!Array.isArray(rows))throw new Error("الملف مافيهوش بيانات للجدول "+table);
    const have=new Set((cache[table]||[]).map(r=>r.id));
    const add=rows.filter(r=>r.id&&!have.has(r.id)).map(r=>({...r,owner_id:user.id}));
    let done=0;
    for(const r of add){try{await insertRow(table,r);done++}catch(_){}}
    await refresh();msg.innerHTML=`<p class="message ok">تمت إضافة ${done} صف من ${add.length} (المتبقي موجود بالفعل).</p>`;
   }catch(x){msg.innerHTML=`<p class="message">${esc(x.message)}</p>`}
  };
 }else{
  const s=syncInfo();
  body.innerHTML=`<div class="panel"><div class="section-head"><h3>حالة المزامنة</h3><button id="sync-now">مزامنة الآن</button></div>
   <p>الاتصال: <b>${s.online?"متصل":"غير متصل"}</b></p>
   <p>آخر مزامنة: <b>${s.lastSync?esc(s.lastSync.toLocaleString("ar-EG")):"—"}</b></p>
   <p>طلبات معلّقة: <b>${s.queue}</b></p>
   <div class="table-wrap"><table><thead><tr><th>الجدول</th><th>عدد الصفوف</th></tr></thead><tbody>${s.counts.map(([t,n])=>`<tr><td data-label="الجدول">${esc(t)}</td><td data-label="الصفوف">${n}</td></tr>`).join("")}</tbody></table></div>
   <p class="muted small-note">كل كتابة بتتم بتحقق إصدار (rev) — لو حد عدّل نفس الصف من جهاز تاني، الحفظ بيرجع تعارض وبيظهر تنبيه بدل ما يكتب فوقه.</p></div>`;
  $("#sync-now").onclick=async()=>{await refresh();toast("تمت المزامنة");renderSecurity(c)};
 }
}

regPage("security","الأمان والبيانات",renderSecurity);
})();
