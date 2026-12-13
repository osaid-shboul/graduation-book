import "./perf.js";
import {$,api,close,cover,applyScene,dialog,esc,icons,run,toast,visitorURL} from "./book-ui.js";
import {showLinks} from "./book-links.js";
import {adminPanel} from "./book-admin.js";
import {copiesPanel,downloadBook} from "./book-copies.js";
import {numberAR} from "./book-config.js";

const ICON_MORE='<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';
const ICON_EDIT='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const ICON_QR='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.2"/><rect x="14" y="3" width="7" height="7" rx="1.2"/><rect x="3" y="14" width="7" height="7" rx="1.2"/><path d="M14 14h3v3h-3zM20 14v3M14 20h7"/></svg>';
const ICON_OPEN='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6a2 2 0 0 1 2-2h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4a2 2 0 0 1-2-2Z"/><path d="M22 6a2 2 0 0 0-2-2h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7a2 2 0 0 0 2-2Z"/></svg>';
const ICON_DOWNLOAD='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>';
const ICON_COPIES='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>';
const ICON_TRASH='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';

function closeCardMenus(except=null){
 document.querySelectorAll(".card-more[open]").forEach(m=>{
  if(m===except)return;
  m.open=false;
  m.closest(".book-card")?.classList.remove("is-menu-open");
 });
}
document.addEventListener("click",e=>{if(!e.target.closest(".card-more"))closeCardMenus();});
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeCardMenus();});

const pagesLabel=n=>n===0?"لسّا ما في صفحات":n===1?"صفحة واحدة":n===2?"صفحتان":numberAR(n)+" "+(n>=3&&n<=10?"صفحات":"صفحة");
async function refresh(){
 const me=await api("me");
 if(!me.user){location.replace("/login.html?next=/my.html");return;}
 $("#user").hidden=false;$("#user-name").textContent=me.user.name||me.user.email;
 if(me.user.picture){$("#user-pic").src=me.user.picture;$("#user-pic").hidden=false;}
 $("#admin-link").hidden=!me.user.admin;
 const shelf=$("#books"),deleted=$("#deleted-list");shelf.replaceChildren();deleted.replaceChildren();
 const live=me.books.filter(b=>!b.deletedAt);
 $("#deleted-books").hidden=live.length===me.books.length;
 for(const book of me.books){
  const s=book.settings;
  if(book.deletedAt){
   const row=document.createElement("div");row.className="manage-page";
   row.innerHTML='<div><strong>'+esc(s.coverTitle)+'</strong><small dir="auto">'+esc(book.slug)+'</small></div><button class="soft">استرجع الدفتر</button>';
   row.querySelector("button").onclick=run(async()=>{await api("restore-book",{revision:s.revision},false,book.slug);await refresh();toast("رجع الدفتر بنفس روابطه.");});
   deleted.append(row);continue;
  }
  const url=visitorURL(book.slug),card=document.createElement("article");card.className="book-card";
  const pending=book.pendingGifts?'<button type="button" class="gift-badge" data-gifts>'+numberAR(book.pendingGifts)+' نقوط بانتظارك</button>':'';
  card.innerHTML='<a class="card-stage mini-stage" title="افتح الدفتر" aria-label="'+esc("افتح "+s.coverTitle)+'" href="'+esc(url)+'"><span class="bound-volume"><span class="binding-depth" aria-hidden="true"></span><span class="book-ribbon" aria-hidden="true"></span><span class="hardbook"></span></span></a>'+
   '<div class="card-info">'+
    '<div class="card-head">'+
     '<div class="card-title-wrap"><h2>'+esc(s.coverTitle)+'</h2>'+
      '<p class="card-meta"><span>'+pagesLabel(book.pageCount)+'</span><span class="card-meta-dot" aria-hidden="true">·</span><bdi class="card-slug" dir="ltr">'+esc(book.slug)+'</bdi></p>'+
     '</div>'+
     '<details class="card-more"><summary aria-label="خيارات إضافية" title="المزيد">'+ICON_MORE+'</summary>'+
      '<div class="card-menu" role="menu">'+
       '<a role="menuitem" href="'+esc(url)+'">'+ICON_OPEN+'<span>افتح الدفتر</span></a>'+
       '<button type="button" role="menuitem" data-download>'+ICON_DOWNLOAD+'<span>تنزيل الدفتر</span></button>'+
       '<button type="button" role="menuitem" data-copies>'+ICON_COPIES+'<span>نسخ محفوظة</span></button>'+
       '<hr class="card-menu-sep">'+
       '<button type="button" role="menuitem" class="is-danger" data-delete>'+ICON_TRASH+'<span>حذف الدفتر</span></button>'+
      '</div>'+
     '</details>'+
    '</div>'+
    pending+
    '<div class="card-actions">'+
     '<button type="button" class="primary" data-custom>'+ICON_EDIT+'<span>خصّص وراجع</span></button>'+
     '<button type="button" class="soft" data-share>'+ICON_QR+'<span>الرابط و QR</span></button>'+
    '</div>'+
   '</div>';
  const stage=card.querySelector(".card-stage");applyScene(stage,s);cover(stage.querySelector(".hardbook"),s);
  const more=card.querySelector(".card-more");
  more.addEventListener("toggle",()=>{
   card.classList.toggle("is-menu-open",more.open);
   if(more.open)closeCardMenus(more);
  });
  const open=tab=>adminPanel({slug:book.slug,settings:s},refresh,null,tab);
  card.querySelector("[data-download]").onclick=run(()=>{closeCardMenus();return downloadBook(book.slug);});
  card.querySelector("[data-custom]").onclick=()=>open("look");
  card.querySelector("[data-gifts]")?.addEventListener("click",()=>open("gifts"));
  card.querySelector("[data-copies]").onclick=run(()=>{closeCardMenus();return copiesPanel(book.slug);});
  card.querySelector("[data-share]").onclick=()=>showLinks(book.slug,null,s);
  card.querySelector("[data-delete]").onclick=()=>{
   closeCardMenus();
   dialog("حذف «"+s.coverTitle+"»",'<p>رابط الزوّار رح يوقف. بتقدر تسترجع الدفتر مع صفحاته من «الدفاتر المحذوفة».</p><div class="dialog-actions"><button id="keep-book" class="soft">تراجع</button><button id="confirm-delete-book" class="primary">احذف الدفتر</button></div>');
   $("#keep-book").onclick=close;$("#keep-book").focus();
   $("#confirm-delete-book").onclick=run(async()=>{await api("delete-book",{revision:s.revision},false,book.slug);await refresh();close();toast("انتقل الدفتر للدفاتر المحذوفة.");});
  };
  shelf.append(card);
 }
 $("#status").textContent="";$("#create").hidden=!live.length;$("#empty").hidden=!!live.length;
}
function createBook(){
 dialog("دفتر جديد",'<form id="new-book"><label>اسم الدفتر<input name="name" required maxlength="35" placeholder="مثلاً دفتر تخرّج أُسيد"></label><label>اسم الخرّيج (اختياري)<input name="graduateName" maxlength="50" placeholder="بيطلع على الغلاف"></label><label>رابط الدفتر (اختياري)<input name="slug" maxlength="60" placeholder="مثلاً osaid-2026" autocapitalize="none" spellcheck="false" dir="ltr"></label><small>إذا تركت الرابط فاضي، بنعمل رابط خاص تلقائيًا.</small><div class="dialog-actions"><button class="primary" type="submit">اعمل الدفتر</button></div></form>');
 const form=$("#new-book"),button=form.querySelector("button");
 form.onsubmit=run(async e=>{
  e.preventDefault();if(button.disabled)return;button.disabled=true;
  try{const created=await api("books",Object.fromEntries(new FormData(form)));await refresh();close();toast("انعمل الدفتر. خصّصه وشارك رابطه.");
   const me=await api("me"),book=me.books.find(b=>b.slug===created.slug);if(book)adminPanel({slug:book.slug,settings:book.settings},refresh,null,"look",{isNew:true});}
  finally{button.disabled=false;}
 });
 form.elements.name.focus();
}
$("#create").onclick=createBook;$("#create-first").onclick=createBook;
$("#logout").onclick=run(async()=>{await api("auth/logout",{});location.replace("/");});
$("#panel-close").onclick=close;icons();
refresh().catch(e=>{$("#status").textContent=e.message;});
