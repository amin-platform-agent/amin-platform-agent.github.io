/* AMIN v3 — المحور الخامس: الملفات والمستندات (البنود 21-25) */
(function(){
const F={q:"",type:"all",busy:false};
const TEXTY=/^(text\/|application\/(json|xml|javascript|csv))/i;
const EXT_TEXT=/\.(txt|md|csv|json|log|html?|xml|yml|yaml|js|ts|py|sql)$/i;

function humanSize(n){n=Number(n||0);if(!n)return "—";const u=["B","KB","MB","GB"];let i=0;while(n>=1024&&i<u.length-1){n/=1024;i++}return `${n.toFixed(n<10&&i>0?1:0)} ${u[i]}`}

async function uploadFile(file,path){
 const r=await fetch(`${SUPABASE_URL}/storage/v1/object/amin-files/${path.split("/").map(encodeURIComponent).join("/")}`,{
  method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":file.type||"application/octet-stream","x-upsert":"true"},body:file});
 if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(e.message||e.error||"فشل رفع الملف")}
 return path;
}
async function signedUrl(path){
 const r=await fetch(`${SUPABASE_URL}/storage/v1/object/sign/amin-files/${path.split("/").map(encodeURIComponent).join("/")}`,{
  method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600})});
 const d=await r.json().catch(()=>({}));
 if(!d.signedURL)throw new Error(d.message||"تعذر إنشاء رابط المعاينة");
 const s=d.signedURL.startsWith("/")?d.signedURL:`/${d.signedURL}`;
 return `${SUPABASE_URL}/storage/v1${s}`;
}
async function downloadText(path){
 const url=await signedUrl(path);const r=await fetch(url);if(!r.ok)throw new Error("تعذر تنزيل الملف");
 return r.text();
}
function storagePath(att,name){
 const clean=String(name||"file").replace(/[^\w.\-\u0600-\u06FF]+/g,"_").slice(-80);
 return `${user.id}/${att||crypto.randomUUID()}/${Date.now()}-${clean}`;
}
function updAtt(id,patch){return request(`attachments?id=eq.${id}`,"PATCH",patch)}
function docOf(attId){return cache.documents.find(d=>d.attachment_id===attId)}
function versionsOf(attId){return (cache.attachment_versions||[]).filter(v=>v.attachment_id===attId).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)))}

function renderFiles(c){
 const all=cache.attachments.slice().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 const q=F.q.toLowerCase();
 const list=all.filter(a=>{
  const okType=F.type==="all"||(F.type==="image"?String(a.mime_type||"").startsWith("image/"):F.type==="pdf"?String(a.mime_type||"").includes("pdf"):F.type==="doc"?!String(a.mime_type||"").startsWith("image/")&&!String(a.mime_type||"").includes("pdf"):true);
  const okQ=!q||String(a.file_name||"").toLowerCase().includes(q)||(a.tags||[]).some(t=>String(t).toLowerCase().includes(q));
  return okType&&okQ;
 });
 c.innerHTML=`<div class="section-head"><h2>مدير الملفات</h2><div class="toolbar"><label class="btn-like">+ رفع ملف<input id="f-up" type="file" multiple style="display:none"></label><span class="muted">${all.length} ملف · ${cache.documents.length} مستند مفهرس</span></div></div>
  <div class="panel"><form id="f-filter" class="inline-form"><input id="f-q" placeholder="ابحث بالاسم أو الوسم…" value="${esc(F.q)}">
   <select id="f-type">${[["all","الكل"],["image","صور"],["pdf","PDF"],["doc","مستندات أخرى"]].map(([v,t])=>`<option value="${v}" ${F.type===v?"selected":""}>${t}</option>`).join("")}</select>
   <button>تصفية</button></form>
   <p class="muted small-note">الملفات محفوظة في مخزن خاص (bucket amin-files) ومحمية بسياسات صاحب الحساب؛ المعاينة برابط موقّع مؤقت.</p></div>
  <div class="panel">${list.length?`<div class="table-wrap"><table><thead><tr><th>الملف</th><th>النوع</th><th>الحجم</th><th>الإصدار</th><th>الوسوم</th><th>مشروع</th><th></th></tr></thead><tbody>${list.map(a=>`<tr>
   <td data-label="الملف">${esc(a.file_name)}</td><td data-label="النوع">${esc(String(a.mime_type||"—").split("/").pop())}</td><td data-label="الحجم">${humanSize(a.size_bytes)}</td>
   <td data-label="الإصدار">v${esc(a.current_version||1)}</td><td data-label="الوسوم">${(a.tags||[]).map(t=>badge(t)).join(" ")||"—"}</td>
   <td data-label="مشروع">${esc((projectById(a.project_id)||{}).name||"—")}</td>
   <td class="row-actions"><button class="ghost-btn tiny" data-prev="${esc(a.id)}">معاينة</button><button class="ghost-btn tiny" data-an="${esc(a.id)}">تحليل</button><button class="ghost-btn tiny" data-ver="${esc(a.id)}">إصدار جديد</button><button class="danger-btn tiny" data-del="${esc(a.id)}">حذف</button></td></tr>`).join("")}</tbody></table></div>`:`<div class="empty">لا ملفات بعد — ارفع أول ملف.</div>`}</div>
  <input id="f-replace" type="file" style="display:none">`;
 $("#f-up").onchange=async e=>{const files=[...e.target.files||[]];if(!files.length)return;await doUpload(files);e.target.value=""};
 $("#f-filter").onsubmit=e=>{e.preventDefault();F.q=$("#f-q").value.trim();F.type=$("#f-type").value;renderFiles(c)};
 c.querySelectorAll("[data-prev]").forEach(b=>b.onclick=()=>openPreview(b.dataset.prev));
 c.querySelectorAll("[data-an]").forEach(b=>b.onclick=()=>analyze(b.dataset.an));
 c.querySelectorAll("[data-ver]").forEach(b=>b.onclick=()=>{
  const inp=$("#f-replace");inp.onchange=async e=>{const f=(e.target.files||[])[0];if(!f)return;await addVersion(b.dataset.ver,f);inp.value=""};inp.click();
 });
 c.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{
  const a=cache.attachments.find(x=>x.id===b.dataset.del);if(!a)return;
  if(!confirm(`حذف «${a.file_name}»؟ سيُحذف الملف من المخزن نهائيًا.`))return;
  try{
   await fetch(`${SUPABASE_URL}/storage/v1/object/amin-files/${a.object_path.split("/").map(encodeURIComponent).join("/")}`,{method:"DELETE",headers:{apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`}});
   const d=docOf(a.id);if(d)await deleteRow("documents",d.id);
   await deleteRow("attachments",a.id);await refresh();toast("تم الحذف");
  }catch(x){toast(x.message)}
 });
}

async function doUpload(files){
 if(F.busy)return;F.busy=true;
 try{
  for(const f of files){
   const id=crypto.randomUUID();
   const path=storagePath(id,f.name);
   await uploadFile(f,path);
   await insertRow("attachments",{id,owner_id:user.id,bucket:"amin-files",object_path:path,file_name:f.name,mime_type:f.type||"application/octet-stream",size_bytes:f.size,current_version:1,tags:[],importance:3});
  }
  await refresh();toast(`تم رفع ${files.length} ملف`);render();
 }catch(x){toast(x.message)}
 F.busy=false;
}

async function addVersion(attId,file){
 try{
  const a=cache.attachments.find(x=>x.id===attId);if(!a)return;
  const path=storagePath(attId,file.name);
  await uploadFile(file,path);
  const next=Math.max(Number(a.current_version||1),...versionsOf(attId).map(v=>Number(v.version)||0))+1;
  await insertRow("attachment_versions",{owner_id:user.id,attachment_id:attId,version:next,object_path:path,size_bytes:file.size});
  await updAtt(attId,{object_path:path,file_name:file.name,mime_type:file.type||a.mime_type,size_bytes:file.size,current_version:next});
  await refresh();toast(`تم رفع الإصدار v${next}`);render();
 }catch(x){toast(x.message)}
}

async function openPreview(attId){
 const a=cache.attachments.find(x=>x.id===attId);if(!a)return;
 openSheet(a.file_name,`<div id="pv-box" class="muted">جارٍ تجهيز المعاينة…</div>
  <div class="sub-block"><div class="section-head"><h3>الإصدارات</h3></div><ul class="week-list" id="pv-vers"></ul></div>
  <div class="sub-block"><div class="section-head"><h3>الوسوم</h3></div><form id="pv-tags" class="inline-form"><input name="tags" value="${esc((a.tags||[]).join(", "))}" placeholder="وسم، وسم"><button>حفظ</button></form></div>`);
 $("#sheet-close").onclick=()=>$("#sheet").classList.add("hidden");
 const vers=versionsOf(attId);
 $("#pv-vers").innerHTML=vers.length?vers.map(v=>`<li>v${esc(v.version)} · ${humanSize(v.size_bytes)} · ${esc(relTime(v.created_at))}</li>`).join(""):`<li class="muted">v${esc(a.current_version||1)} — النسخة الحالية فقط.</li>`;
 $("#pv-tags").onsubmit=async e=>{e.preventDefault();const t=new FormData(e.target).get("tags");await updAtt(attId,{tags:String(t||"").split(",").map(s=>s.trim()).filter(Boolean)});await refresh();toast("تم حفظ الوسوم")};
 const box=$("#pv-box");
 try{
  const url=await signedUrl(a.object_path);
  const mime=String(a.mime_type||"");
  if(mime.startsWith("image/")) box.innerHTML=`<img src="${esc(url)}" alt="${esc(a.file_name)}" style="max-width:100%;border-radius:12px">`;
  else if(mime.includes("pdf")) box.innerHTML=`<iframe src="${esc(url)}" style="width:100%;height:70vh;border:0;border-radius:12px" title="${esc(a.file_name)}"></iframe>`;
  else if(TEXTY.test(mime)||EXT_TEXT.test(a.file_name)){const t=await downloadText(a.object_path);box.innerHTML=`<pre class="file-text">${esc(t.slice(0,20000))}</pre>`}
  else box.innerHTML=`<p>لا معاينة داخلية لهذا النوع.</p><p><a href="${esc(url)}" target="_blank" rel="noreferrer">تنزيل الملف</a></p>`;
 }catch(x){box.innerHTML=`<p class="message">${esc(x.message)}</p>`}
}

async function downloadBuffer(path){
 const url=await signedUrl(path);const r=await fetch(url);if(!r.ok)throw new Error("تعذر تنزيل الملف");
 return r.arrayBuffer();
}
function loadScript(src){
 return new Promise((res,rej)=>{
  const found=document.querySelector(`script[src="${src}"]`);
  if(found)return res();
  const s=document.createElement("script");s.src=src;s.async=true;
  s.onload=()=>res();s.onerror=()=>rej(new Error("تعذر تحميل أداة القراءة — اتأكد من النت"));
  document.head.appendChild(s);
 });
}
const PDFJS="https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/";
async function pdfText(buf){
 await loadScript(PDFJS+"pdf.min.js");
 const pdfjs=window.pdfjsLib;
 if(!pdfjs)throw new Error("أداة قراءة PDF مش متاحة");
 try{pdfjs.GlobalWorkerOptions.workerSrc=PDFJS+"pdf.worker.min.js"}catch(e){}
 const doc=await pdfjs.getDocument({data:new Uint8Array(buf)}).promise;
 const pages=Math.min(doc.numPages,25);
 let out=[];
 for(let i=1;i<=pages;i++){
  const page=await doc.getPage(i);
  const tc=await page.getTextContent();
  out.push(tc.items.map(x=>x.str||"").join(" "));
  if(out.join(" ").length>20000)break;
 }
 return out.join("\n").slice(0,20000).trim();
}
async function docxText(buf){
 await loadScript("https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js");
 if(!window.mammoth)throw new Error("أداة قراءة Word مش متاحة");
 const r=await window.mammoth.extractRawText({arrayBuffer:buf});
 return String(r&&r.value||"").slice(0,20000).trim();
}
async function extractText(a){
 const mime=String(a.mime_type||"");
 const name=String(a.file_name||"");
 if(TEXTY.test(mime)||EXT_TEXT.test(name)){const t=await downloadText(a.object_path);return t.slice(0,20000)}
 if(/pdf/i.test(mime)||/\.pdf$/i.test(name)){
  try{return await pdfText(await downloadBuffer(a.object_path))}
  catch(e){return ""}
 }
 if(/wordprocessingml|msword|docx/i.test(mime)||/\.docx$/i.test(name)){
  try{return await docxText(await downloadBuffer(a.object_path))}
  catch(e){return ""}
 }
 return "";
}

async function analyze(attId){
 const a=cache.attachments.find(x=>x.id===attId);if(!a)return;
 openSheet("تحليل المستند",`<div id="an-box" class="muted">جارٍ قراءة الملف…</div>`);
 $("#sheet-close").onclick=()=>$("#sheet").classList.add("hidden");
 const box=$("#an-box");
 try{
  const text=await extractText(a);
  const doc=docOf(attId);
  let summary=doc&&doc.summary?doc.summary:"";
  let tags=(doc&&doc.tags)||a.tags||[];
  let note="";
  if(text){
   const prompt=`حلّل هذا المستند وأعد JSON فقط بالشكل {"summary":"ملخص في 3 أسطر","tags":["وسم1","وسم2"],"importance":1-5}.\nاسم الملف: ${a.file_name}\nالنص:\n${text.slice(0,6000)}`;
   const res=await aiCall({action:"chat",message:prompt});
   const raw=String(res.answer||res.text||res.content||"");
   const m=raw.match(/\{[\s\S]*\}/);
   if(m){const j=JSON.parse(m[0]);summary=j.summary||summary;tags=Array.isArray(j.tags)?j.tags:tags;if(j.importance)var imp=Number(j.importance)}
   else summary=summary||raw.slice(0,500);
  }else{
   note="مش قدرت أستخرج نص من الملف ده. لو PDF سكانر (صورة) أو ملف Word قديم بصيغة .doc، حوّله لـ PDF فيه نص أو .docx وجرّب تاني.";
  }
  const payload={owner_id:user.id,attachment_id:attId,title:a.file_name,extracted_text:text||null,summary:summary||null,tags:tags,importance:(typeof imp!=="undefined"?imp:(doc?doc.importance:3)),project_id:a.project_id||null};
  if(doc)await patchRow("documents",doc.id,payload);else await insertRow("documents",payload);
  await updAtt(attId,{tags});
  await refresh();
  box.innerHTML=`<h4>${esc(a.file_name)}</h4><p>${esc(summary||"لا ملخص")}</p><p>${tags.map(t=>badge(t)).join(" ")}</p>${note?`<p class="muted small-note">${esc(note)}</p>`:""}`;
  toast("تم حفظ التحليل في المستندات");
 }catch(x){box.innerHTML=`<p class="message">${esc(x.message)}</p>`}
}

regPage("files","مدير الملفات",renderFiles);
})();
