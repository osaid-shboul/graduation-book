import {$,dialog,esc,run,scopedURL,toast,visitorURL} from "./book-ui.js";
export function showLinks(slug,ownerKey){
 const visitor=visitorURL(slug), qr=scopedURL("qr",slug);
 let form="";
 if(ownerKey){
   const owner=new URL("/owner.html",location.origin);owner.searchParams.set("book",slug);owner.hash=ownerKey;
   form='<label>رابط صاحب الدفتر الخاص<input data-url="owner" dir="ltr" readonly value="'+esc(owner.href)+'"></label><button class="soft" data-copy="owner">انسخ رابط صاحب الدفتر</button>';
 }
 dialog("روابط الدفتر",form+'<label>رابط الزوّار<input data-url="visitor" dir="ltr" readonly value="'+esc(visitor)+'"></label><button class="soft" data-copy="visitor">انسخ رابط الزوّار</button><figure class="qr-figure"><img width="156" height="156" src="'+esc(qr.href)+'" alt="رمز QR للزوّار"><figcaption><a download="graduation-qr.svg" href="'+esc(qr.href)+'">نزّل رمز الزوّار للطباعة</a></figcaption></figure>');
 $("#panel-body").querySelectorAll("[data-copy]").forEach(b=>b.onclick=run(async()=>{
   const input=$("#panel-body").querySelector('[data-url="'+b.dataset.copy+'"]');
   try{await navigator.clipboard.writeText(input.value);toast("تم نسخ الرابط.");}
   catch{input.select();toast("الرابط محدّد وجاهز للنسخ.");}
 }));
}
