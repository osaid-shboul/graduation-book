import {$,dialog,esc,run,toast,api,visitorURL} from "./book-ui.js";
import {numberAR} from "./book-config.js";
// Saved copies: a frozen, read-only version of the book with its own link. The live book stays open.
export function copyURL(slug,id){const u=new URL(visitorURL(slug));u.searchParams.set("archive",id);return u.href;}
export async function downloadBook(slug,ownerKey=null){
 const {downloadOptions}=await import("./book-export.js");
 downloadOptions(()=>api("archives/current",undefined,false,slug,ownerKey));
}
export async function copiesPanel(slug,ownerKey=null){
 const call=(data)=>api("archives",data,false,slug,ownerKey);
 dialog("نسخ الدفتر المحفوظة",'<div id="copies-body">جارٍ التحميل…</div>');
 async function draw(){
  const {copies}=await call();
  const when=t=>new Date(t).toLocaleString("ar-JO",{day:"numeric",month:"long",year:"numeric",hour:"numeric",minute:"2-digit"});
  $("#copies-body").innerHTML='<p>النسخة المحفوظة صورة ثابتة من الدفتر بكل شكله وحركته، للقراءة بس. الدفتر الأصلي بضل مفتوح للزوّار، والنسخة ما بتتغيّر.</p>'+
   '<p class="look-hint">أي حدا معه رابط النسخة بقدر يفتحها. لما يفتحها مرة على تلفونه بتنحفظ عنده وبتفتح بعدين بدون إنترنت، وبقدر ينزّلها كملف أو يطبعها.</p>'+
   '<div class="dialog-actions"><button class="primary" id="new-copy">احفظ نسخة جديدة الآن</button></div>'+
   (copies.length?'<div class="copy-list">'+copies.map(c=>'<section class="copy-row" data-id="'+c.id+'"><div><strong>'+esc(when(c.created))+'</strong><small>'+numberAR(Math.max(1,Math.round(c.size/1024)))+' كيلوبايت من البيانات</small></div><div class="page-actions"><a class="soft" href="'+esc(copyURL(slug,c.id))+'" target="_blank" rel="noopener">افتح</a><button class="plain" data-copy-link>انسخ الرابط</button></div></section>').join("")+'</div>':'<p class="look-hint">لسّا ما في نسخ محفوظة.</p>');
  $("#new-copy").onclick=run(async()=>{const c=await call({});toast("انحفظت نسخة فيها "+numberAR(c.pageCount)+" صفحة زوّار.");await draw();});
  $("#copies-body").querySelectorAll("[data-copy-link]").forEach(b=>b.onclick=run(async()=>{
   const link=copyURL(slug,b.closest("[data-id]").dataset.id);
   try{await navigator.clipboard.writeText(link);toast("تم نسخ رابط النسخة.");}catch{prompt("رابط النسخة:",link);}
  }));
 }
 await draw();
}
