import "./perf.js";
import {$,api,close,cover,applyScene,dialog,esc,icons,run,toast,visitorURL} from "./book-ui.js";
import {showLinks} from "./book-links.js";
import {adminPanel} from "./book-admin.js";
import {copiesPanel,downloadBook} from "./book-copies.js";
import {storagePanel} from "./book-storage.js";
import {numberAR} from "./book-config.js";

async function refresh(){
  const {books}=await api("books");
  const shelf=$("#books");
  shelf.replaceChildren();
  const deleted=$("#deleted-list");
  deleted.replaceChildren();
  $("#deleted-books").hidden=!books.some(b=>b.deletedAt);
  for(const book of books){
    if(book.deletedAt){
      const row=document.createElement("div");
      row.className="manage-page";
      row.innerHTML='<div><strong>'+esc(book.settings.coverTitle)+'</strong><small dir="auto">'+esc(book.slug)+'</small></div><button class="soft">استرجع الدفتر</button>';
      row.querySelector("button").onclick=run(async()=>{
        await api("restore-book",{revision:book.settings.revision},false,book.slug);
        await refresh();toast("رجع الدفتر بنفس روابطه.");
      });
      deleted.append(row);continue;
    }
    const s=book.settings, url=visitorURL(book.slug);
    const card=document.createElement("article");
    card.className="book-card";
    card.innerHTML='<a class="card-stage mini-stage" aria-label="'+esc("افتح "+s.coverTitle)+'" href="'+esc(url)+'"><span class="bound-volume"><span class="binding-depth" aria-hidden="true"></span><span class="book-ribbon" aria-hidden="true"></span><span class="hardbook"></span></span></a>'+
      '<div class="card-info"><h2>'+esc(s.coverTitle)+'</h2>'+(book.ownerEmail?'<small class="owner-email" dir="ltr">'+esc(book.ownerEmail)+'</small>':'')+'<p>'+(book.pageCount===1?'صفحة واحدة':book.pageCount===2?'صفحتان':numberAR(book.pageCount)+' '+(book.pageCount>=3&&book.pageCount<=10?'صفحات':'صفحة'))+'</p>'+
      '<div class="card-actions"><button class="primary" data-custom>إدارة الدفتر</button><a href="'+esc(url)+'">افتح الدفتر</a><button class="soft" data-download>تنزيل الدفتر</button><button class="plain" data-copies>نسخ محفوظة</button><button class="plain danger" data-delete>احذف الدفتر</button></div>'+
      '<div class="share-line"><bdi>'+esc(new URL(url).searchParams.get("book")||"book")+'</bdi><button class="plain" data-copy>روابط الدفتر و QR</button></div></div>';
    const stage=card.querySelector(".card-stage");
    applyScene(stage,s);
    cover(stage.querySelector(".hardbook"),s);
    card.querySelector("[data-custom]").onclick=()=>adminPanel(book,refresh);
    card.querySelector("[data-download]").onclick=run(()=>downloadBook(book.slug));
    card.querySelector("[data-copies]").onclick=run(()=>copiesPanel(book.slug));
    card.querySelector("[data-copy]").onclick=run(async()=>{
      const result=await api("links",{},false,book.slug);showLinks(book.slug,result.ownerKey,s);
    });
    card.querySelector("[data-delete]").onclick=()=>{
      dialog("حذف دفتر «"+s.coverTitle+"»",'<p>رح يتوقّف رابط الزوّار ورابط صاحب الدفتر. بتقدر تسترجعه مع صفحاته من الدفاتر المحذوفة.</p><bdi>'+esc(book.slug)+'</bdi><div class="dialog-actions"><button id="keep-book" class="soft">تراجع</button><button id="confirm-delete-book" class="primary">احذف الدفتر</button></div>');
      $("#keep-book").onclick=close;
      $("#keep-book").focus();
      $("#confirm-delete-book").onclick=run(async()=>{
        await api("delete-book",{revision:s.revision},false,book.slug);
        await refresh();close();toast("انتقل الدفتر للدفاتر المحذوفة.");
      });
    };
    shelf.append(card);
  }
  $("#status").textContent=shelf.childElementCount?"":"ما عندك دفاتر نشطة.";$("#create").hidden=false;$("#storage").hidden=false;
}
$("#panel-close").onclick=close;
$("#create").onclick=()=>{
  dialog("دفتر جديد",'<form id="new-book"><label>اسم الدفتر<input name="name" required maxlength="35" placeholder="مثلاً دفتر تخرّج سارة"></label><label>اسم الرابط (اختياري)<input name="slug" maxlength="60" placeholder="مثلاً sara-2026" autocapitalize="none" spellcheck="false"></label><small>إذا تركته فاضي، بنعمل رابط خاص للدفتر تلقائيًا.</small><div class="dialog-actions"><button class="primary" type="submit">أنشئ الدفتر</button></div></form>');
  const form=$("#new-book"),button=form.querySelector("button");
  form.onsubmit=run(async e=>{
    e.preventDefault();if(button.disabled)return;button.disabled=true;
    try{const fields=Object.fromEntries(new FormData(form));const created=await api("books",fields);await refresh();showLinks(created.slug,created.ownerKey,{coverTitle:fields.name});}
    finally{button.disabled=false;}
  });
  form.elements.name.focus();
};
$("#storage").onclick=run(async()=>{
  dialog("مزامنة الدفاتر",'<div id="storage-panel"></div>');
  const body=$("#storage-panel");await storagePanel(body,()=>body.isConnected&&$("#panel").open);
});
icons();
refresh().catch(e=>{$("#status").innerHTML=esc(e.message)+' <a href="/login.html?next=/admin.html">سجّل دخول بحساب الأدمن</a>';});
