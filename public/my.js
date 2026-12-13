import "./perf.js";
import {$,api,close,cover,applyScene,dialog,esc,icons,run,toast,visitorURL} from "./book-ui.js";
import {showLinks} from "./book-links.js";
import {adminPanel} from "./book-admin.js";
import {copiesPanel,downloadBook} from "./book-copies.js";
import {numberAR} from "./book-config.js";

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
  const pending=book.pendingGifts?'<button class="gift-badge" data-gifts>'+numberAR(book.pendingGifts)+' '+(book.pendingGifts===1?'نقوط بانتظارك':'نقوط بانتظارك')+'</button>':'';
  card.innerHTML='<a class="card-stage mini-stage" aria-label="'+esc("افتح "+s.coverTitle)+'" href="'+esc(url)+'"><span class="bound-volume"><span class="binding-depth" aria-hidden="true"></span><span class="book-ribbon" aria-hidden="true"></span><span class="hardbook"></span></span></a>'+
   '<div class="card-info"><h2>'+esc(s.coverTitle)+'</h2><p>'+pagesLabel(book.pageCount)+'</p>'+pending+
   '<div class="card-actions"><button class="primary" data-custom>خصّص وراجع</button><a href="'+esc(url)+'">افتح الدفتر</a><button class="soft" data-download>تنزيل الدفتر</button><button class="plain" data-copies>نسخ محفوظة</button><button class="plain danger" data-delete>احذف</button></div>'+
   '<div class="share-line"><bdi>'+esc(book.slug)+'</bdi><button class="plain" data-share>رابط الزوّار و QR</button></div></div>';
  const stage=card.querySelector(".card-stage");applyScene(stage,s);cover(stage.querySelector(".hardbook"),s);
  const open=tab=>adminPanel({slug:book.slug,settings:s},refresh,null,tab);
  card.querySelector("[data-download]").onclick=run(()=>downloadBook(book.slug));
  card.querySelector("[data-custom]").onclick=()=>open("look");
  card.querySelector("[data-gifts]")?.addEventListener("click",()=>open("gifts"));
  card.querySelector("[data-copies]").onclick=run(()=>copiesPanel(book.slug));
  card.querySelector("[data-share]").onclick=()=>showLinks(book.slug,null,s);
  card.querySelector("[data-delete]").onclick=()=>{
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
