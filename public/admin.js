import "./perf.js";
import {$,api,close,cover,applyScene,dialog,esc,icons,run,toast,visitorURL} from "./book-ui.js";
import {showLinks} from "./book-links.js";
import {adminPanel} from "./book-admin.js";
import {copiesPanel,downloadBook} from "./book-copies.js";
import {storagePanel} from "./book-storage.js";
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
    const slugLabel=book.slug||"book";
    const pagesText=book.pageCount===0?"لسّا ما في صفحات":book.pageCount===1?"صفحة واحدة":book.pageCount===2?"صفحتان":numberAR(book.pageCount)+" "+(book.pageCount>=3&&book.pageCount<=10?"صفحات":"صفحة");
    const card=document.createElement("article");
    card.className="book-card";
    card.innerHTML='<a class="card-stage mini-stage" title="افتح الدفتر" aria-label="'+esc("افتح "+s.coverTitle)+'" href="'+esc(url)+'"><span class="bound-volume"><span class="binding-depth" aria-hidden="true"></span><span class="book-ribbon" aria-hidden="true"></span><span class="hardbook"></span></span></a>'+
      '<div class="card-info">'+
        '<div class="card-head">'+
          '<div class="card-title-wrap"><h2>'+esc(s.coverTitle)+'</h2>'+
            (book.ownerEmail?'<small class="owner-email" dir="ltr">'+esc(book.ownerEmail)+'</small>':'')+
            '<p class="card-meta"><span>'+pagesText+'</span><span class="card-meta-dot" aria-hidden="true">·</span><bdi class="card-slug" dir="ltr">'+esc(slugLabel)+'</bdi></p>'+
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
        '<div class="card-actions">'+
          '<button type="button" class="primary" data-custom>'+ICON_EDIT+'<span>إدارة الدفتر</span></button>'+
          '<button type="button" class="soft" data-copy>'+ICON_QR+'<span>الرابط و QR</span></button>'+
        '</div>'+
      '</div>';
    const stage=card.querySelector(".card-stage");
    applyScene(stage,s);
    cover(stage.querySelector(".hardbook"),s);
    const more=card.querySelector(".card-more");
    more.addEventListener("toggle",()=>{
      card.classList.toggle("is-menu-open",more.open);
      if(more.open)closeCardMenus(more);
    });
    card.querySelector("[data-custom]").onclick=()=>adminPanel(book,refresh);
    card.querySelector("[data-download]").onclick=run(()=>{closeCardMenus();return downloadBook(book.slug);});
    card.querySelector("[data-copies]").onclick=run(()=>{closeCardMenus();return copiesPanel(book.slug);});
    card.querySelector("[data-copy]").onclick=run(async()=>{
      const result=await api("links",{action:"status"},false,book.slug);
      showLinks(book.slug,{...result,manageOwnerLink:true},s);
    });
    card.querySelector("[data-delete]").onclick=()=>{
      closeCardMenus();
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
    try{const fields=Object.fromEntries(new FormData(form));const created=await api("books",{...fields,forCustomer:true});await refresh();showLinks(created.slug,{ownerKey:created.ownerKey,hasOwnerLink:!!created.ownerKey,claimed:false,manageOwnerLink:true},{coverTitle:fields.name});}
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
