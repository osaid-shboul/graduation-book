import "./perf.js";
import {$,api,close,cover,applyScene,currentBook,icons,visitorURL,run} from "./book-ui.js";
import {adminPanel} from "./book-admin.js";
import {showLinks} from "./book-links.js";
import {copiesPanel,downloadBook} from "./book-copies.js";
const storeKey="grad-owner-key:"+currentBook;
const fromHash=location.hash.slice(1);
if(fromHash){
 try{sessionStorage.setItem(storeKey,fromHash);}catch{}
 try{history.replaceState(null,"",location.pathname+location.search);}catch{}
}
const key=fromHash||(()=>{try{return sessionStorage.getItem(storeKey)||"";}catch{return "";}})();
async function refresh(){
 if(!key)throw Error("افتح رابط التخصيص الكامل اللي وصلك من الأدمن.");
 const book=await api("owner",undefined,false,currentBook,key),s=book.settings;
 $("#owner-title").textContent=s.coverTitle;$("#status").textContent="";$("#owner-tools").hidden=false;
 const stage=$("#owner-stage");applyScene(stage,s);cover(stage.querySelector(".hardbook"),s);
 $("#custom").onclick=()=>adminPanel(book,refresh,key);
 $("#download-book").onclick=run(()=>downloadBook(currentBook,key));
 $("#share").onclick=()=>showLinks(currentBook,null,s);
 $("#copies").onclick=()=>copiesPanel(currentBook,key).catch(e=>alert(e.message));
 $("#visit").href=visitorURL(currentBook)+"#owner="+encodeURIComponent(key);
 $("#visit").textContent="اقرأ إهداءات الدفتر";
 // Link the book to the owner's Google account, so it shows under "دفاتري" with gift reviews.
 const link=$("#account-link");
 link.innerHTML="";
 if(book.mine){link.innerHTML='<p>هالدفتر مربوط بحسابك. <a href="/my.html">افتح دفاتري</a> لتراجع النقوط والصفحات.</p>';}
 else if(book.claimable){link.innerHTML='<button class="soft" id="claim">اربط الدفتر بحسابي</button>';$("#claim").onclick=async()=>{try{await api("claim",{},false,currentBook,key);try{sessionStorage.removeItem(storeKey);}catch{}location.href="/my.html";}catch(e){$("#status").textContent=e.message;}};}
 else if(!book.signedIn){const next="/o/"+encodeURIComponent(currentBook);link.innerHTML='<p><a href="/login.html?next='+encodeURIComponent(next)+'">سجّل دخول بحساب Google</a> عشان تدير دفترك وتوافق على النقوط من حسابك.</p>';}
}
$("#panel-close").onclick=close;icons();refresh().catch(e=>$("#status").textContent=e.message);
