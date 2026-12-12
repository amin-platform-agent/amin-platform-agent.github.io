/* AMIN v3.8 — شريط الأوامر السريع (Ctrl/Cmd + K) */
(function(){
const C={open:false,items:[],idx:0,q:""};
let root=null;

function style(){
 if(document.getElementById("cmdk-style"))return;
 const s=document.createElement("style");
 s.id="cmdk-style";
 s.textContent=`
 .cmdk-back{position:fixed;inset:0;background:rgba(4,4,10,.62);backdrop-filter:blur(4px);z-index:80;display:flex;align-items:flex-start;justify-content:center;padding:12vh 16px 16px}
 .cmdk-card{width:min(620px,100%);background:#111120;border:1px solid rgba(255,255,255,.12);border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.55);overflow:hidden}
 .cmdk-in{width:100%;border:0;outline:0;background:transparent;color:#f3f3f7;font-size:1.05rem;padding:18px 18px;border-bottom:1px solid rgba(255,255,255,.08);font-family:inherit}
 .cmdk-list{max-height:52vh;overflow:auto;padding:6px}
 .cmdk-item{display:flex;gap:10px;align-items:center;width:100%;text-align:right;background:transparent;border:0;color:#e9e9f2;padding:11px 12px;border-radius:10px;cursor:pointer;font-family:inherit;font-size:.98rem}
 .cmdk-item small{color:#9a9ab0;margin-inline-start:auto;font-size:.8rem}
 .cmdk-item.sel{background:rgba(120,120,255,.18)}
 .cmdk-empty{color:#9a9ab0;padding:14px 16px;font-size:.9rem}
 .cmdk-foot{display:flex;gap:12px;justify-content:space-between;padding:8px 14px;border-top:1px solid rgba(255,255,255,.08);color:#8b8ba3;font-size:.75rem}
 `;
 document.head.appendChild(s);
}
function build(){
 style();
 root=document.createElement("div");
 root.className="cmdk-back";
 root.innerHTML=`<div class="cmdk-card" role="dialog" aria-modal="true" aria-label="شريط الأوامر">
  <input class="cmdk-in" id="cmdk-input" placeholder="اكتب أمر أو اسم صفحة… (مثال: مهمة، تقارير، إضافة)" autocomplete="off">
  <div class="cmdk-list" id="cmdk-list"></div>
  <div class="cmdk-foot"><span>↑↓ للتنقل · Enter للتنفيذ · Esc للإغلاق</span><span>Ctrl/Cmd + K</span></div>
 </div>`;
 document.body.appendChild(root);
 root.addEventListener("click",e=>{if(e.target===root)close()});
 root.querySelector("#cmdk-input").addEventListener("input",e=>{C.q=e.target.value;renderList()});
 root.querySelector("#cmdk-input").addEventListener("keydown",e=>{
  if(e.key==="ArrowDown"){e.preventDefault();C.idx=Math.min(C.idx+1,C.items.length-1);paint()}
  else if(e.key==="ArrowUp"){e.preventDefault();C.idx=Math.max(C.idx-1,0);paint()}
  else if(e.key==="Enter"){e.preventDefault();run(C.idx)}
  else if(e.key==="Escape"){e.preventDefault();close()}
 });
}
function baseCommands(){
 const out=[];
 const list=(typeof pages!=="undefined"?pages:[]);
 for(const [id,title] of list){out.push({label:`افتح ${title}`,hint:"صفحة",run:()=>{current=id;buildNav();render()}})}
 out.push({label:"إضافة مهمة",hint:"جديد",run:()=>quickAddTarget("tasks")});
 out.push({label:"إضافة مشروع",hint:"جديد",run:()=>quickAddTarget("projects")});
 out.push({label:"إضافة متابعة",hint:"جديد",run:()=>quickAddTarget("followups")});
 out.push({label:"إضافة فكرة",hint:"جديد",run:()=>quickAddTarget("ideas")});
 out.push({label:"تحديث البيانات",hint:"إجراء",run:()=>{refresh().then(()=>render())}});
 out.push({label:"خطة اليوم",hint:"صفحة",run:()=>{current="plan";buildNav();render()}});
 out.push({label:"وضع التركيز",hint:"صفحة",run:()=>{current="focus";buildNav();render()}});
 return out;
}
function searchCommands(q){
 const out=[];
 const hit=v=>String(v||"").toLowerCase().includes(q.toLowerCase());
 const tasks=(cache.tasks||[]).filter(t=>hit(t.title)).slice(0,5);
 for(const t of tasks)out.push({label:`مهمة: ${t.title}`,hint:"فتح",run:()=>{current="tasks";buildNav();render()}});
 const projects=(cache.projects||[]).filter(p=>hit(p.name)).slice(0,4);
 for(const p of projects)out.push({label:`مشروع: ${p.name}`,hint:"فتح",run:()=>{current="projects";buildNav();render()}});
 const notes=(cache.notes||[]).filter(n=>hit(n.title)).slice(0,4);
 for(const n of notes)out.push({label:`ملاحظة: ${n.title}`,hint:"فتح",run:()=>{current="knowledge";buildNav();render()}});
 out.push({label:`ابحث في كل حاجة عن "${q}"`,hint:"بحث",run:()=>{
  current="search";buildNav();render();
  setTimeout(()=>{const inp=document.querySelector("#gs-q");if(inp){inp.value=q;const f=document.querySelector("#gs-form");if(f)f.requestSubmit()}},80);
 }});
 return out;
}
function renderList(){
 const q=C.q.trim();
 const all=baseCommands();
 if(!q){C.items=all}
 else{
  const low=q.toLowerCase();
  const matches=all.filter(c=>c.label.toLowerCase().includes(low));
  C.items=[...matches,...searchCommands(q)];
 }
 C.idx=0;
 paint();
}
function paint(){
 const list=root.querySelector("#cmdk-list");
 if(!C.items.length){list.innerHTML=`<div class="cmdk-empty">مفيش نتائج</div>`;return}
 list.innerHTML=C.items.map((c,i)=>`<button type="button" class="cmdk-item${i===C.idx?" sel":""}" data-i="${i}"><span>${esc(c.label)}</span><small>${esc(c.hint||"")}</small></button>`).join("");
 list.querySelectorAll("[data-i]").forEach(b=>{b.onclick=()=>run(Number(b.dataset.i));b.onmouseenter=()=>{C.idx=Number(b.dataset.i);paint()}});
 const sel=list.querySelector(".sel");if(sel)sel.scrollIntoView({block:"nearest"});
}
function run(i){
 const c=C.items[i];
 if(!c)return;
 close();
 setTimeout(()=>{try{c.run()}catch(e){toast(e.message)}},10);
}
function open(){
 if(C.open)return;
 if(!root)build();
 C.open=true;C.q="";root.style.display="flex";
 root.querySelector("#cmdk-input").value="";
 renderList();
 setTimeout(()=>root.querySelector("#cmdk-input").focus(),30);
}
function close(){
 if(!root)return;
 C.open=false;root.style.display="none";
}
document.addEventListener("keydown",e=>{
 const k=e.key.toLowerCase();
 if((e.ctrlKey||e.metaKey)&&k==="k"){e.preventDefault();C.open?close():open();return}
 if(e.key==="Escape"&&C.open){e.preventDefault();close()}
});
document.addEventListener("DOMContentLoaded",()=>{
 const b=document.querySelector("#cmdk-btn");
 if(b)b.onclick=open;
});
AMIN.cmdk={open,close};
})();
