import {defaults,stickers,currencyLabels,denominations,numberAR,moneyParts} from "./book-config.js";
import {$,esc,icons,theme,api,currentBook,dialog,close,toast,run,jpeg,signature,imageChooser,fontPicker,scopedURL,assetURL} from "./book-ui.js";
import {elementHandles} from "./book-handles.js";
import {stickerArt} from "./book-stickers.js";
import {captureLanding,moveCover,turnLeaf,riffleLeaves} from "./book-motion.js";
import {renderMemory} from "./book-memory.js";
import {createZoom} from "./book-zoom.js";
import {keepOffline,saveHelp} from "./book-offline.js";
import {openPrint} from "./book-print.js";
import {readReceipt,receiptQuery} from "./book-receipt.js";
const state={settings:{...defaults},pages:[],admin:false};
const ownerKey=new URLSearchParams(location.hash.slice(1)).get("owner");
// A saved copy (book.html?archive=<id>, or a downloaded file carrying window.__BOOK_ARCHIVE__) is read-only:
// same book, same motion, no writing tools, and it never asks the live server for changes.
const archiveId=new URLSearchParams(location.search).get("archive");
const archived=!!(archiveId||window.__BOOK_ARCHIVE__);
const ownerReader=ownerKey!==null||archived;
let archiveData=window.__BOOK_ARCHIVE__||null;
async function readArchive(){
 if(!archiveData){
  if(!/^[a-f0-9-]{36}$/.test(archiveId||""))throw Error("رابط النسخة غير صالح.");
  const res=await fetch(scopedURL("archive/"+archiveId,currentBook));
  if(!res.ok)throw Error("ما قدرنا نفتح هالنسخة. تأكد من الرابط أو من الاتصال أول مرة.");
  archiveData=await res.json();
 }
 return {settings:archiveData.settings,admin:false,pages:archiveData.pages.map(p=>({...p,mine:false}))};
}
const readState=()=>archived?readArchive():api("state",undefined,false,currentBook,ownerKey);
window.addEventListener("hashchange",()=>{
 if(new URLSearchParams(location.hash.slice(1)).get("owner")!==ownerKey)location.reload();
});
let returnDraftId=null;
let editing=null,selected=null,at=0,reading=false,turning=false,drag=null,ready=false;
const id=()=>crypto.randomUUID();
const fresh=(type,x=50,y=50)=>({id:id(),type,x,y,size:1,angle:0});
const savedPages=()=>state.pages.filter(p=>p.published&&!p.hidden);
const visibleItems=items=>state.settings.giftsEnabled===false?items:items.filter(i=>i.type!=="souvenir");
// Reading order: title page, dedication, the owner's memory pages, guests' pages, then a page for you.
// On wide screens two facing pages show together (right = even index, left = odd index).
const narrow=matchMedia("(max-width:720px)");
const spreadMode=()=>true;   // phones browse the open spread too; a tap lifts one page (book-zoom.js)
const phone=()=>narrow.matches;
function sequence(){
 const seq=[{kind:"title"},{kind:"dedication"}];
 if(state.settings.memoriesEnabled!==false)for(const memory of state.settings.memories||[])seq.push({kind:"memory",memory});
 for(const page of savedPages())seq.push({kind:"page",page});
 if(!ownerReader)seq.push({kind:"invite"});else if(!savedPages().length)seq.push({kind:"empty"});
 return seq;
}
const firstIndex=()=>spreadMode()?1:0;
const lastIndex=()=>{const n=sequence().length-1;return spreadMode()&&n%2===0?n+1:n;};
function settle(){at=Math.max(firstIndex(),Math.min(at,lastIndex()));if(spreadMode()&&at%2===0)at+=1;}
const visibleEntries=()=>{const seq=sequence(),focus=zoom.side();if(editing)return [];if(focus)return [seq[focus==="facing"?at-1:at]].filter(Boolean);return [seq[at],seq[at-1]].filter(Boolean);};
const zoom=createZoom({stage:document.querySelector("#spread-stage"),spread:document.querySelector("#spread"),onChange:()=>{if(reading)bars();}});
const pageAt=()=>visibleEntries().find(e=>e.kind==="page"&&e.page.mine)?.page;
const indexOfPage=id=>sequence().findIndex(e=>e.kind==="page"&&e.page.id===id);
function archiveBadge(){
 if(!archived||!archiveData)return;
 const when=new Date(archiveData.created).toLocaleDateString("ar-JO",{day:"numeric",month:"long",year:"numeric"});
 const badge=$("#archive-badge");badge.hidden=false;badge.textContent="نسخة محفوظة · "+when;
 document.body.classList.add("is-archive");
 const printBtn=$("#archive-print");printBtn.hidden=false;
 printBtn.onclick=()=>openPrint({settings:state.settings,render:(el,entry,i)=>drawEntry(el,entry,i),
  entries:sequence().map((entry,index)=>({entry,index})).filter(e=>e.entry.kind!=="invite"&&e.entry.kind!=="empty")});
 if(archiveId&&!archiveBadge.started){
  archiveBadge.started=true;
  const save=$("#archive-save");save.onclick=()=>saveHelp(archiveData.settings.coverTitle);
  const kept=()=>{badge.textContent="نسخة محفوظة · "+when+" · موجودة على جهازك";badge.classList.add("kept");save.hidden=false;};
  let already=false;try{already=!!localStorage.getItem("grad-archive-complete:"+archiveData.id);}catch{}
  if(already)kept();
  if(navigator.onLine!==false)keepOffline(archiveData,result=>{
   if(result?.stored>0&&result.stored===result.total)kept();
   else if(!already)badge.textContent="نسخة محفوظة · حمّل الصفحة من جديد لتكمّل الحفظ بدون نت";
  });
  const download=$("#archive-download");download.hidden=false;
  download.onclick=run(async()=>{
   const {downloadOptions}=await import("./book-export.js");
   downloadOptions(()=>archiveData);
  });
 }
}
async function refresh(){const s=await readState();Object.assign(state,s);theme(s.settings);archiveBadge();$("#write").hidden=ownerReader;$("main").hidden=false;$("#book-error").textContent="";if(reading&&!editing)settle();ready=true;}
const atLeastReady=async()=>{if(!ready)await refresh();};
function withGift(p){
 const visible=p.gift?.status==="approved"||(p.mine&&p.gift?.status==="pending");
 const items=p.items.filter(i=>i.type!=="gift"||visible);if(visible&&!items.some(i=>i.type==="gift"))items.push({...fresh("gift",73,73)});
 return items;
}
function currencyPicture(value){
 const note=Number(value)>=1000;
 const src=assetURL('/assets/currency/'+value+'.webp'+(note?'?v=circulated':''));
 return '<span class="currency-photo '+(note?'banknote':'coin')+'"><img draggable="false" src="'+src+'" alt="'+currencyLabels[value]+'"></span>';
}
function giftStack(fils){
 const parts=moneyParts(fils);
 function pile(entries,kind){
   const pieces=entries.flatMap(({value,count})=>Array(Math.min(count,3)).fill(value));
   if(!pieces.length)return "";
   return '<span class="money-pile '+kind+'" aria-hidden="true">'+pieces.map((value,i)=>{
     const position=pieces.length===1?0:i/(pieces.length-1)-.5;
     const spread=kind==="notes"?38:105;
     return '<span class="pile-layer" style="--shift:'+position*spread+'%;--rise:'+(-Math.abs(position)*12)+'%;--tilt:'+position*16+'deg">'+currencyPicture(value)+'</span>';
   }).join("")+'</span>';
 }
 const description=parts.map(({value,count})=>currencyLabels[value]+" × "+numberAR(count)).join("، ");
 return '<span class="money-stack" role="img" aria-label="نقوط معتمد، '+description+'">'+pile(parts.filter(p=>p.value>=1000),"notes")+pile(parts.filter(p=>p.value<1000),"coins")+'</span>';
}
function renderItem(item,page){
 const e=document.createElement("div");e.className="placed "+item.type;e.dataset.id=item.id;e.style.left=item.x+"%";e.style.top=item.y+"%";e.style.setProperty("--angle",item.angle+"deg");e.style.setProperty("--scale",item.size);
 if(item.type==="text"){e.textContent=item.value;e.style.color=item.color;e.classList.add("font-"+item.font);}
 if(item.type==="sticker")e.innerHTML=stickerArt(item.value);
 if(item.type==="souvenir"&&Object.hasOwn(currencyLabels,item.value))e.innerHTML=currencyPicture(item.value);
 if(item.type==="ink"){const pts=item.lines.map(line=>'<polyline points="'+line.map(p=>p[0]+","+p[1]).join(" ")+'" />').join("");e.innerHTML='<svg viewBox="0 0 400 180" fill="none" stroke="#27234b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-label="توقيع بخط اليد">'+pts+'</svg>';}
 if(item.type==="gift"&&page.mine&&page.gift?.status==="pending"){e.classList.add("pending-gift");e.innerHTML="<strong>وصل النقوط قيد المراجعة</strong><small>بتظهر العملات بعد اعتماد الوصل.</small>";}
 if(item.type==="gift"&&page.gift?.status==="approved"){
 e.innerHTML=giftStack(page.gift.fils);}
 return e;
}
function dedication(el,title,copy){el.innerHTML='<div class="dedication"><span class="deco" aria-hidden="true">✧</span><strong>'+esc(title)+'</strong><small>'+esc(copy)+'</small></div>';}
function drawPaper(el,p,n,edit=false){
 el.replaceChildren();el.classList.toggle("editable",edit);el.classList.remove("has-invite");
 const items=visibleItems(edit?p.items:withGift(p));
 if(!items.length){const m=document.createElement("div");m.className="blank-hint";m.textContent=edit?"اكبس على الورقة واكتب أو زيّنها.":"صفحة ذكرى";el.append(m);}
 for(const item of items){const node=renderItem(item,p);if(edit){node.tabIndex=0;node.role="button";node.ariaLabel="تحديد "+({text:"النص",sticker:"الستيكر",souvenir:"عملة الزينة",ink:"التوقيع",gift:"النقوط"}[item.type]);node.classList.toggle("selected",item.id===selected);}el.append(node);}
 const num=document.createElement("span");num.className="pagenum";num.textContent=[p.name,numberAR(n)].filter(Boolean).join("  —  ");el.append(num);
}
function transformLabel(item){$("#transform-value").textContent=numberAR(Math.round(item.size*100))+"٪ · "+numberAR(item.angle)+"°";}
// The page being written stays on its own side of the spread, as it will be once saved:
// even positions are right-hand pages (#facing), odd ones left-hand pages (#leaf).
const editSide=()=>editing&&at%2===0?"facing":"leaf";
const editPaper=()=>$("#"+editSide());
const sideHandles={leaf:elementHandles($("#leaf"),transformLabel,persist),facing:elementHandles($("#facing"),transformLabel,persist)};
const handles={position:()=>sideHandles[editSide()].position()};
function selection(id){
 selected=id;$("#pick-item").value=id||"";const item=editing?.items.find(i=>i.id===id);$("#item-tools").hidden=!item;$("#change").hidden=item?.type!=="text";$("#remove").hidden=item?.type==="gift";
 if(item)transformLabel(item);
 const paper=editPaper();
 paper.querySelectorAll(".placed").forEach(e=>e.classList.toggle("selected",e.dataset.id===id));
 sideHandles[editSide()==="leaf"?"facing":"leaf"].select(null,null);
 sideHandles[editSide()].select(item,paper.querySelector(".placed.selected"));
}
function titlePage(el){
 const s=state.settings,name=(s.graduateName||"").trim();
 el.innerHTML='<div class="title-page"><span class="deco" aria-hidden="true">✧</span><strong class="tp-title font-'+esc(s.coverFont||"naskh")+'">'+esc(s.coverTitle)+'</strong>'+(name?'<span class="tp-rule" aria-hidden="true"></span><span class="tp-name name-font-'+esc(s.nameFont||"nastaliq")+'" dir="auto">'+esc(name)+'</span>':'')+'<span class="tp-sub">'+(archived?"نسخة محفوظة للذكرى":ownerReader?"إهداءات أحبابك بالصفحات الجاية":"قلّب الصفحة واترك ذكراك")+'</span></div>';
}
function drawEntry(el,entry,index){
 el.replaceChildren();el.classList.remove("editable","has-invite");
 const number=index>=2?numberAR(index-1):"";
 if(!entry){el.innerHTML='<div class="end-page" aria-hidden="true">✧</div>';return;}
 if(entry.kind==="title")return titlePage(el);
 if(entry.kind==="dedication")return dedication(el,"إهداء",state.settings.dedication||state.settings.intro);
 if(entry.kind==="memory")return renderMemory(el,entry.memory,number);
 if(entry.kind==="page")return drawPaper(el,entry.page,index-1);
 if(entry.kind==="empty")return dedication(el,"إهداءات التخرّج","أول ما يوصلك إهداء، بتلاقيه هون.");
 const draft=returnDraftId&&myPages().some(p=>p.id===returnDraftId);
 el.classList.add("has-invite");
 el.innerHTML='<div class="dedication invite-page"><span class="deco" aria-hidden="true">✎</span><strong>'+(draft?"مسودتك بتستناك":"صفحتك هون")+'</strong><small>'+(draft?"كمّل الذكرى اللي بلّشت فيها.":"اكتب كلمة، وقّع، وزيّنها بستيكرات.")+'</small><span class="invite-cta">'+(draft?"كمّل مسودتك":"اكبس هون وابدأ")+'</span></div>';
}
function openInvite(){const draft=myPages().find(p=>p.id===returnDraftId);returnDraftId=null;begin(draft);}
function bars(){
 const seq=sequence(),mine=pageAt(),focus=zoom.side();
 $("#editor").hidden=!editing;$("#edit").hidden=!!editing||!mine;$("#add").hidden=ownerReader||!!editing;$("#delete-edit").hidden=!editing||!(editing.revision||editing.name.trim()||editing.items.length);$("#delete-page").hidden=!!editing||!mine;$("#my-pages").hidden=ownerReader||!!editing||!myPages().length;
 $("#zoom-out").hidden=!focus||!!editing;
 const base=editing&&at%2===0?at+1:at;
 $("#prev").disabled=focus?(base<=firstIndex()&&focus==="facing"):base<=firstIndex();
 $("#next").disabled=focus?(base>=lastIndex()&&focus==="leaf"):base>=lastIndex();
 $("#reader-privacy").hidden=!ownerReader||archived;
 const numbered=i=>i>=2&&i<seq.length&&seq[i].kind!=="invite"&&seq[i].kind!=="empty";
 const sides=focus?[focus==="facing"?at-1:at]:[at-1,at];
 const shown=sides.filter(numbered).map(i=>numberAR(i-1));
 const total=seq.filter((e,i)=>numbered(i)).length;
 $("#page-label").textContent=editing?"تزيين صفحتك":at<=1&&!shown.length?"أول الدفتر":shown.length?"صفحة "+shown.join(" و")+" من "+numberAR(total):"آخر الدفتر";
 $("#page-count").textContent=shown.length?shown.at(-1)+" من "+numberAR(total):sides.some(i=>i<=1)?"البداية":"النهاية";
}
function paint(){
 $("#reader").hidden=!reading;$("#landing").hidden=reading;document.body.classList.toggle("is-reading",reading);document.body.classList.toggle("is-editing",!!editing);if(!reading)return;
 if(!editing)settle();
 const seq=sequence(),spread=spreadMode();
 // RTL book: the pages still to come lie under the left page, the ones already read under the right.
 // Each half shows that stack as real sheets peeking out past the top page (outward and a touch down),
 // and the boards keep an even margin ("squares") round the whole page block.
 {const n=Math.max(1,seq.length-1),f=Math.min(1,Math.max(0,1-at/n)),ph=phone(),T=ph?6:16,lt=Math.round((1+(T-2)*f)*2)/2,rt=T-lt,sp=$("#spread");
  sp.style.setProperty("--lt",lt+"px");sp.style.setProperty("--rt",rt+"px");
  const sheets=(w,dir)=>{const step=ph?1.2:1.6,k=Math.max(1,Math.round(w/step)),out=[];for(let i=1;i<=k;i++){const x=(dir*w*i/k).toFixed(2),y=(w*.3*i/k).toFixed(2);out.push(x+"px "+y+"px 0 0 "+(i%2?"#e7d9bb":"#f6eedb"));}out.push((dir*(w+.6)).toFixed(2)+"px "+(w*.3+.6).toFixed(2)+"px 1px 0 #6d533a55");return out.join(",");};
  $("#leaf").style.boxShadow=sheets(lt,-1);$("#facing").style.boxShadow=sheets(rt,1);}
 bars();
 if(editing&&editSide()==="facing"){
   // what follows on the left; never the invite, since this page is the one it invited
   const next=seq[at+1];
   drawPaper($("#facing"),editing,at-1,true);
   drawEntry($("#leaf"),next&&next.kind!=="invite"?next:null,at+1);
 }else if(editing){
   drawEntry($("#facing"),seq[at-1],at-1);
   drawPaper($("#leaf"),editing,at-1,true);
 }else{
   if(spread)drawEntry($("#facing"),seq[at-1],at-1);
   drawEntry($("#leaf"),seq[at],at);
 }
 const available=visibleItems(editing?.items||[]);
 if(!available.some(i=>i.id===selected))selected=null;
 $("#transform-bar").hidden=!available.length;
 if(editing){
   $("#pick-item").replaceChildren(new Option("اختار عنصر",""),...available.map((i,n)=>new Option(numberAR(n+1)+" · "+(i.type==="text"?i.value.slice(0,32):i.type==="sticker"?stickers[i.value]:i.type==="souvenir"?currencyLabels[i.value]:i.type==="ink"?"توقيع":"نقوط"),i.id)));
 }
 selection(selected);
}
narrow.addEventListener("change",()=>{if(!phone()&&zoom.side())zoom.set(null,null,{instant:true});if(reading&&!turning)paint();});
const draftPrefix="grad-draft:"+currentBook+":";
function localDrafts(){
 const drafts=[];
 try{
   if(currentBook==="book"){
     const old=JSON.parse(localStorage.getItem("grad-draft")||"null");
     if(old?.id){if(!localStorage.getItem(draftPrefix+old.id))localStorage.setItem(draftPrefix+old.id,JSON.stringify(old));localStorage.removeItem("grad-draft");}
   }
   for(const key of Object.keys(localStorage)){
     if(!key.startsWith(draftPrefix))continue;
     try{const d=JSON.parse(localStorage.getItem(key));if(d?.id && Array.isArray(d.items))drafts.push(d);}catch{}
   }
 }catch{}
 return drafts;
}
function forgetDraft(pageId){try{localStorage.removeItem(draftPrefix+pageId);}catch{}}
function persist(){
 if(!editing)return;
 editing.name=$("#author").value;
 if(!editing.name.trim()&&!editing.items.length&&!editing.revision){forgetDraft(editing.id);return;}
 try{localStorage.setItem(draftPrefix+editing.id,JSON.stringify(editing));}catch{}
}
function myPages(){
 const pages=new Map(state.pages.filter(p=>p.mine).map(p=>[p.id,p]));
 for(const draft of localDrafts()){
   const server=pages.get(draft.id);
   if((!server&&!draft.revision)||(server&&server.revision===draft.revision)){
     pages.set(draft.id,{...draft,gift:server?.gift??draft.gift,local:true});
   }
 }
 return [...pages.values()].reverse();
}
function choosePage(){
 const pages=myPages();
 dialog("صفحاتي",pages.map((p,i)=>{
   const excerpt=p.items.find(x=>x.type==="text")?.value||p.name||"صفحة بدون اسم";
   return '<button class="draft-choice" data-draft="'+i+'"><strong>'+esc(excerpt.slice(0,65))+'</strong><br><small>'+esc(p.name)+' · '+(p.local?"مسودة على هالجهاز":p.published?(p.hidden?"مخفية":"ظاهرة لزوّار الدفتر"):"مسودة")+'</small></button>';
 }).join(""));
 $("#panel-body").querySelectorAll("[data-draft]").forEach(b=>b.onclick=()=>{close();begin(pages[Number(b.dataset.draft)]);});
}
function writeIndex(pageId){const position=indexOfPage(pageId);return position>=0?position:Math.max(2,sequence().findIndex(e=>e.kind==="invite"));}
function begin(source,opts){
 if(ownerReader||source&&!source.mine)return;
 if(phone())return zoom.set(writeIndex(source?.id)%2===0?"facing":"leaf",()=>beginCore(source),opts);
 beginCore(source);
}
function beginCore(source){
 editing=source?structuredClone(myPages().find(p=>p.id===source.id)||source):{id:id(),name:"",items:[],mine:true,revision:0,published:false,gift:null};
 at=writeIndex(editing.id);
 editing.items=withGift(editing);selected=editing.items.at(-1)?.id??null;reading=true;$("#author").value=editing.name;paint();
}
// "Write a memory" from the cover: the book opens and riffles through the pages people already wrote
// (several leaves in the air at once, like thumbing a book), then stops on a blank page.
// Under ~3s, a tap skips it, and it is skipped for reduced motion.
function riffleTarget(){const seq=sequence();return Math.max(2,seq.findIndex(e=>e.kind==="invite"));}
function paperFor(entry,index){const el=document.createElement("div");el.className="paper";el.dataset.kind=entry?.kind||"";try{if(entry)drawEntry(el,entry,index);}catch{}return el;}
async function riffle(){
 const seq=sequence(),target=riffleTarget(),T=target%2?target:target+1;
 if(T<=at||matchMedia("(prefers-reduced-motion: reduce)").matches)return begin();
 let seen=false;try{seen=localStorage.getItem("grad-riffle-seen")==="1";localStorage.setItem("grad-riffle-seen","1");}catch{}
 // One leaf per spread turned. With many pages, keep the first few and the last few.
 let spreads=[];for(let s=at;s<T;s+=2)spreads.push(s);
 const keep=seen?4:6;
 if(spreads.length>keep)spreads=[...spreads.slice(0,Math.ceil(keep/2)),...spreads.slice(-Math.floor(keep/2))];
 const leaves=spreads.map((s,k)=>{const next=k<spreads.length-1?spreads[k+1]:T;return {front:paperFor(seq[s],s),back:paperFor(seq[next-1],next-1)};});
 const cover=$("#facing").cloneNode(true);cover.removeAttribute("id");
 let skip=false;const stopIt=()=>{skip=true;};
 document.addEventListener("pointerdown",stopIt,{capture:true,once:true});
 $("#reader").inert=true;document.body.classList.add("riffling","turned");
 at=T;paint();
 try{
  await riffleLeaves(leaves,cover,{gaps:seen?[260,210,180]:[380,320,270,240,220],durations:seen?[700,660,640]:[860,800,760,720,700],shouldStop:()=>skip});
 }finally{document.removeEventListener("pointerdown",stopIt,{capture:true});$("#reader").inert=false;document.body.classList.remove("riffling");}
 returnDraftId=null;begin();
}
async function enter(edit=false){
 if(turning||reading)return;
 turning=true;
 try{
  await atLeastReady();const landing=captureLanding();reading=true;at=firstIndex();
  if(edit&&riffleTarget()>firstIndex()+1&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
   paint();window.scrollTo(0,0);await moveCover(landing);await riffle();return;
  }
  // On a phone the book opens straight to one big page, with the facing page peeking in (book-zoom.js).
  if(edit)begin(undefined,{instant:true});else if(phone()){const seq=sequence();zoom.set(seq[at-1]?"facing":"leaf",()=>paint(),{instant:true});}else paint();window.scrollTo(0,0);
  await moveCover(landing);
 }finally{turning=false;}
}
async function leave(){
 if(!reading||turning)return;
 turning=true;
 try{
  if(editing)persist();window.scrollTo(0,0);
  // Close from where the book is on screen now (still zoomed on a phone), so it never snaps to the
  // small spread first; the zoom is cleared once the cover has landed.
  // measure the cover where it will be once the zoom is gone (the zoomed layout moves the header)
  const zoomed=document.body.classList.contains("zoomed");document.body.classList.remove("zoomed","is-reading");
  $("#reader").hidden=true;$("#landing").hidden=false;
  const landing=captureLanding();$("#reader").hidden=false;$("#landing").hidden=true;
  document.body.classList.toggle("zoomed",zoomed);document.body.classList.add("is-reading");
  await moveCover(landing,true);
  if(zoom.side())zoom.set(null,null,{instant:true});
  editing=null;selected=null;reading=false;paint();
 }finally{turning=false;}
}
function parkEditor(){
 if(!editing)return;
 persist();
 if(indexOfPage(editing.id)<0)returnDraftId=(editing.revision||editing.items.length||editing.name.trim())?editing.id:null;
 editing=null;selected=null;
}
async function jump(dir,newPage=false){
 if(turning||!reading)return;
 document.body.classList.add("turned");
 const seq=sequence(),step=spreadMode()?2:1;
 const base=editing&&spreadMode()&&at%2===0?at+1:at;
 const target=newPage?seq.findIndex(e=>e.kind==="invite"):base+dir*step;
 if(newPage?target<0:(target<firstIndex()||target>lastIndex()))return false;
 // The invite is already open on this spread: write right there, with no page to turn first.
 if(newPage&&!editing&&(target===at||target===at-1)){returnDraftId=null;begin();return true;}
 if(newPage&&phone()){parkEditor();returnDraftId=null;begin();return true;}
 turning=true;
 $("#reader").inert=true;
 try{await turnLeaf(newPage?1:dir,()=>{
   parkEditor();
   if(newPage){returnDraftId=null;begin();return;}
   at=target;paint();
 });}finally{turning=false;$("#reader").inert=false;}
 return true;
}
// One page at a time while zoomed. Inside the open spread the book just slides to the other page;
// to reach the next spread the leaf curls over the spine (same paper turn as on a computer) while
// the book slides to the page that lands.
async function step(dir){
 const focus=zoom.side();
 if(!focus||editing)return jump(dir);
 if(turning)return;
 const ti=(focus==="facing"?at-1:at)+dir;
 if(ti<0||ti>lastIndex())return;
 const spreadOf=i=>i%2?i:i+1,side=ti%2?"leaf":"facing";
 document.body.classList.add("turned");
 if(spreadOf(ti)===at){zoom.set(side);return;}
 turning=true;$("#reader").inert=true;
 try{
  const slide=new Promise(r=>setTimeout(r,260)).then(()=>zoom.set(side,null,{duration:640}));
  await Promise.all([turnLeaf(dir,()=>{at=spreadOf(ti);paint();},900),slide]);
 }finally{turning=false;$("#reader").inert=false;}
}
function addItem(item){if(editing.items.length>=45){toast("وصلت للحد، ٤٥ عنصر بالصفحة.");return;}editing.items.push(item);selected=item.id;persist();paint();}
function textBox(x=50,y=42,item=null){
 dialog(item?"عدّل النص":"اكتب ذكرى",'<label>كلمتك<textarea id="message" maxlength="450" rows="3" placeholder="أكثر موقف بتذكّره…">'+esc(item?.value||"")+'</textarea></label><div id="text-fonts">'+fontPicker("font",item?.font||"naskh",item?.value?.slice(0,16)||"مبروك يا بطل","اختار شكل الخط",true)+'</div><label>لون الحبر<input type="color" id="ink-color" value="'+(item?.color||"#502739")+'"></label><div class="dialog-actions"><button class="primary" id="apply-text">ثبّت النص</button></div>');
 $("#message").focus();const sample=()=>{const t=$("#message").value.trim().slice(0,16)||"مبروك يا بطل";$("#text-fonts").querySelectorAll(".font-example").forEach(e=>{e.textContent=t;e.style.color=$("#ink-color").value;});};$("#message").oninput=$("#ink-color").oninput=sample;sample();$("#apply-text").onclick=()=>{const value=$("#message").value.trim();if(!value){$(".msg").textContent="اكتب كلمتك أول.";return;}const fields={value,font:$("#text-fonts input:checked")?.value||"naskh",color:$("#ink-color").value};if(item){Object.assign(item,fields);persist();paint();}else addItem({...fresh("text",x,y),...fields});close();};
}
async function storePage(publish){
 editing.name=$("#author").value.trim();const res=await api("page",{id:editing.id,items:visibleItems(editing.items),name:editing.name,revision:editing.revision,published:publish});
 editing.revision=res.revision;editing.published=publish||editing.published;persist();
}
async function gift(){
 const live=await readState();state.settings=live.settings;const remote=live.pages.find(p=>p.id===editing.id);if(remote){editing.gift=remote.gift;editing.items=withGift(editing);paint();}
 if(live.settings.giftsEnabled===false){paint();currencyDialog();return;}
 const alias=live.settings.alias,status=editing.gift?.status;
 if(status==="approved"){selection(editing.items.find(i=>i.type==="gift")?.id);toast("نقوطك معتمد. اسحبه أو غيّر حجمه.");return;}
 if(status==="pending"||!alias){dialog("النقوط",'<p>'+(status==="pending"?"وصلُك بانتظار موافقة صاحب الدفتر. أول ما يوافق ويأكد المبلغ، بتظهر العملات على صفحتك.":"صاحب الدفتر لسه ما أضاف اسم كليك.")+'</p>');return;}
 dialog("نقوط التخرّج",'<p>حوّل على اسم كليك، وبعدها ارفع صورة الوصل. بتظهر العملة على صفحتك بعد التأكيد.</p><div class="inline"><bdi>'+esc(alias)+'</bdi><button class="soft" id="copy-alias">انسخ الاسم</button></div>'+(status==="rejected"?"<p>الوصل السابق ما تم اعتماده. بتقدر ترفعه من جديد.</p>":"")+''+imageChooser("receipt","اختَر صورة الوصل (سكرين شوت)")+'<div id="receipt-read" class="receipt-read" aria-live="polite"></div><small class="receipt-privacy">بنقرأ المبلغ ورقم العملية من الصورة على تلفونك. أرقام الحسابات والآيبان ما بتنبعت.</small><div class="dialog-actions"><button id="submit-gift" class="primary" disabled>أرسل الوصل</button></div>');
 let found=null,img=null,scan;
 $("#panel").addEventListener("close",()=>scan?.abort(),{once:true});
 $("#receipt").onchange=run(async e=>{
  scan?.abort();scan=new AbortController();
  const signal=scan.signal;
  const file=e.target.files[0];$("#receipt-name").textContent=file?.name||"";found=null;img=null;
  const box=$("#receipt-read"),send=$("#submit-gift");send.disabled=true;if(!file){box.innerHTML="";return;}
  const input=e.target,current=()=>!signal.aborted&&box.isConnected&&input.files[0]===file;
  $(".msg").textContent="";box.textContent="عم نجهّز الصورة…";
  const photo=await jpeg(file);
  if(!current())return;
  img=photo;send.disabled=false;send.textContent="أرسل للمراجعة الآن";
  box.innerHTML='<p class="reading">عم نقرأ الوصل… <span></span></p>';
  const progress=box.querySelector("span");let result=null;
  try{result=await readReceipt(file,p=>{if(current())progress.textContent=numberAR(p)+"٪";},signal);}catch{}
  if(!current())return;
  found=result;if(!input.disabled)send.textContent="أرسل الوصل";
  const row=(label,value)=>'<li><span>'+label+'</span>'+(value?'<b>'+value+'</b>':'<b class="warn">ما انقرأ</b>')+'</li>';
  box.innerHTML=found?'<ul class="gift-facts">'+row("المبلغ",found.fils?numberAR(found.fils/1000)+" د.أ":"")+row("رقم العملية",found.ref?'<bdi>'+esc(found.ref)+'</bdi>':"")+row("التاريخ",found.date)+'</ul><p class="look-hint">'+(found.fils&&found.ref?"إذا الوصل باسم صاحب الدفتر، بينعتمد على طول.":"ما قدرنا نقرأ كل شي. ابعته عادي، وصاحب الدفتر بيأكده.")+'</p>':'<p class="look-hint">ما قدرنا نقرأ الوصل تلقائيًا. ابعته عادي، وصاحب الدفتر بيأكد المبلغ.</p>';
 });
 $("#copy-alias").onclick=run(async()=>{await navigator.clipboard.writeText(alias);$("#copy-alias").textContent="تم النسخ";});
  $("#submit-gift").onclick=run(async e=>{const photo=img,page=editing;
  const input=$("#receipt"),send=e.currentTarget,feedback=$(".msg");
  input.disabled=true;send.textContent="جارٍ إرسال الوصل…";feedback.textContent="";
  try{
  const query=new URLSearchParams(receiptQuery(found)).toString();
  if(!editing.revision)await storePage(false);
  const result=await api("receipt/"+page.id+(query?"?"+query:""),photo,true);
  if(editing!==page){toast("وصلت صورة الوصل.");return;}
  editing.gift=result.status==="approved"?{status:"approved",fils:result.fils}:{status:"pending"};editing.items=withGift(editing);selected=editing.items.find(i=>i.type==="gift")?.id;persist();paint();close();
  toast(result.status==="approved"?"انعتمد نقوطك على طول. احفظ صفحتك وبتطلع العملات عليها.":"وصلت صورة الوصل وهي بانتظار المراجعة. احفظ صفحتك حتى تظهر بالدفتر.");
  }finally{input.disabled=false;send.textContent="أرسل الوصل";}
 });
}
function currencyDialog(){
 const values=denominations.flatMap(value=>value===1000?["1000","1000-coin"]:[String(value)]);
 dialog("النقوط علينا، والذكرى منك",'<p>اختار عملة للزينة ولزّقها على صفحتك.</p><div class="decoration-tray currency-tray">'+values.map(v=>'<button data-currency="'+v+'">'+currencyPicture(v)+'<span>'+currencyLabels[v]+'</span></button>').join("")+'</div>');
 $("#panel-body").querySelectorAll("[data-currency]").forEach(b=>b.onclick=()=>{addItem({...fresh("souvenir"),value:b.dataset.currency});close();});
}
function stickerDialog(){
 dialog("زيّن صفحتك",'<div class="decoration-tray">'+Object.entries(stickers).map(([key,label])=>'<button data-sticker="'+key+'">'+stickerArt(key)+'<span>'+label+'</span></button>').join("")+'</div>');
 $("#panel-body").querySelectorAll("[data-sticker]").forEach(b=>b.onclick=()=>{addItem({...fresh("sticker"),value:b.dataset.sticker});close();});
}
icons();$("#panel-close").onclick=close;$("#panel").onclick=e=>{if(e.target===e.currentTarget){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();}};
$("#open").onclick=$("#open-cover").onclick=run(()=>enter());$("#write").onclick=run(()=>enter(true));$("#home").onclick=$("#close-book").onclick=leave;$("#next").onclick=()=>step(1);$("#prev").onclick=()=>step(-1);$("#zoom-out").onclick=()=>zoom.set(null);$("#add").onclick=()=>jump(1,true);$("#edit").onclick=()=>begin(pageAt());$("#author").oninput=persist;
$("#my-pages").onclick=choosePage;
$("#cancel-edit").onclick=()=>{if(phone())zoom.set(null,()=>{parkEditor();paint();});else{parkEditor();paint();}};
$("#save-page").onclick=run(async()=>{
 const reader=$("#reader");reader.inert=true;
 try{
   await storePage(true);const pageId=editing.id;await refresh();
   editing=null;selected=null;if(returnDraftId===pageId)returnDraftId=null;forgetDraft(pageId);
   at=Math.max(firstIndex(),indexOfPage(pageId));
   if(phone()){const idx=at;zoom.set(idx%2===0?"facing":"leaf",()=>paint());}else paint();toast("انحفظت صفحتك. بتقدر تضيف صفحة كمان.");
 }finally{reader.inert=false;}
});
function confirmDelete(p){
 if(!p?.mine)return;
 dialog("احذف صفحتي",'<p>بدك تحذف صفحة «'+esc(p.name||"بدون اسم")+'» من الدفتر؟</p><div class="dialog-actions"><button class="primary" id="confirm-delete">احذف الصفحة</button><button class="soft" id="keep-page">خلّيها</button></div>');
 $("#keep-page").onclick=close;
 $("#confirm-delete").onclick=run(async()=>{if(p.revision)await api("delete",{id:p.id});forgetDraft(p.id);if(editing?.id===p.id){editing=null;selected=null;}await refresh();paint();close();toast("انحذفت صفحتك.");});
}
$("#delete-page").onclick=()=>confirmDelete(pageAt());
$("#delete-edit").onclick=()=>confirmDelete(editing);
document.querySelectorAll("[data-action]").forEach(b=>b.onclick=run(async()=>{switch(b.dataset.action){case "text":{const count=editing.items.filter(i=>i.type==="text").length;textBox([50,48,52][count%3],[32,55,74,20,44,65][count%6]);break;}case "sticker":stickerDialog();break;case "ink":signature(lines=>addItem({...fresh("ink",55,66),lines}));break;case "gift":await gift();break;}}));
$("#pick-item").onchange=e=>selection(e.target.value||null);
for(const [selector,fn] of Object.entries({"#smaller":i=>i.size=Math.max(.5,i.size-.15),"#larger":i=>i.size=Math.min(2.5,i.size+.15),"#rotate-back":i=>i.angle=i.angle<=-165?180:i.angle-15,"#rotate":i=>i.angle=i.angle>=165?-180:i.angle+15,"#remove":i=>{editing.items=editing.items.filter(x=>x.id!==i.id);selected=null;}}))$(selector).onclick=()=>{const i=editing?.items.find(x=>x.id===selected);if(!i)return;fn(i);persist();paint();};
$("#change").onclick=()=>{const i=editing?.items.find(x=>x.id===selected);if(i)textBox(i.x,i.y,i);};
const leaf=$("#leaf"),facing=$("#facing");
// Writing works on whichever page is being written (editPaper); the other page ignores taps meanwhile.
const writingOn=el=>!!editing&&el===editPaper();
function paperDown(el,e){if(e.target.closest(".corner-handle")||e.button!==0||drag||turning)return;const r=el.getBoundingClientRect(),node=e.target.closest(".placed");let i=null;if(editing){i=editing.items.find(it=>it.id===node?.dataset.id);selection(i?.id||null);}drag={pointer:e.pointerId,i,node,r,startX:e.clientX,startY:e.clientY,x:i?.x,y:i?.y,moved:false};el.setPointerCapture(e.pointerId);}
leaf.onpointerdown=e=>{if(editing&&!writingOn(leaf))return;paperDown(leaf,e);};
const paperMove=e=>{if(!drag||drag.pointer!==e.pointerId)return;const {i,r,node}=drag,dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;if(Math.hypot(dx,dy)>5)drag.moved=true;if(i&&drag.moved){i.x=Math.max(6,Math.min(94,drag.x+100*dx/r.width));i.y=Math.max(7,Math.min(93,drag.y+100*dy/r.height));node.style.left=i.x+"%";node.style.top=i.y+"%";handles.position();}};
leaf.onpointermove=paperMove;
function paperUp(el,e){
 if(!drag||drag.pointer!==e.pointerId)return;
 const d=drag;drag=null;
 if(editing&&d.i){persist();return;}
 const dx=e.clientX-d.startX;
 if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(e.clientY-d.startY)){if(!(editing&&phone()))step(dx>0?1:-1);return;}
 if(d.moved)return;
 const x=(e.clientX-d.r.left)/d.r.width;
 if(editing)textBox(Math.max(12,Math.min(88,x*100)),Math.max(10,Math.min(90,(e.clientY-d.r.top)*100/d.r.height)));
 else if(el.classList.contains("has-invite"))openInvite();
 else if(phone()&&zoom.side()!=="leaf")zoom.set("leaf");
 else if(x<.22)step(1);
 else if(x>.78)step(-1);
}
leaf.onpointerup=e=>paperUp(leaf,e);
leaf.onpointercancel=()=>{drag=null;};
leaf.onkeydown=facing.onkeydown=e=>{const n=e.target.closest(".placed");if(!n||!editing)return;const item=editing.items.find(x=>x.id===n.dataset.id);selection(n.dataset.id);const shifts={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]};if(shifts[e.key]){e.preventDefault();item.x=Math.max(5,Math.min(95,item.x+shifts[e.key][0]));item.y=Math.max(5,Math.min(95,item.y+shifts[e.key][1]));persist();paint();editPaper().querySelector('[data-id="'+item.id+'"]')?.focus();}};
document.addEventListener("keydown",e=>{if(!reading||e.defaultPrevented||e.target.closest("input,textarea,select,[contenteditable=true]")||$("#panel").open||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();step(e.key==="ArrowLeft"?1:-1);}if(e.key==="Escape"&&zoom.side()&&!editing)zoom.set(null);});
let facingStart;
facing.onpointerdown=e=>{if(writingOn(facing))return paperDown(facing,e);if(!editing&&!turning){facingStart=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);}};
facing.onpointermove=paperMove;
facing.onpointerup=e=>{if(drag)return paperUp(facing,e);if(facingStart==null)return;const delta=e.clientX-facingStart;facingStart=null;const r=e.currentTarget.getBoundingClientRect();if(Math.abs(delta)>35)step(delta>0?1:-1);else if(e.currentTarget.classList.contains("has-invite"))openInvite();else if(phone()&&zoom.side()!=="facing")zoom.set("facing");else if(e.clientX>r.right-r.width*.25)step(-1);else if(phone()&&e.clientX<r.left+r.width*.22)step(1);};
facing.onpointercancel=()=>{facingStart=null;drag=null;};
let checkingGift=false;
async function refreshPendingGift(){
 if(checkingGift||document.hidden||!ready||turning||$("#reader").inert)return;
 if(editing?editing.gift?.status!=="pending":!state.pages.some(p=>p.mine&&p.gift?.status==="pending"))return;
 const current=editing;checkingGift=true;
 try{
   const live=await readState();if(editing!==current||$("#reader").inert)return;
   state.pages=live.pages;
   if(current){
     const gift=live.pages.find(p=>p.id===current.id)?.gift;
     if(!gift||gift.status===current.gift?.status)return;
     current.gift=gift;current.items=withGift(current);persist();
     toast(gift.status==="approved"?"تم اعتماد النقوط وظهرت العملة على صفحتك.":"راجع حالة وصل النقوط.");
   }
   if(!drag&&!turning)paint();
 }catch{}finally{checkingGift=false;}
}
if(!archived){
 setInterval(refreshPendingGift,15000);
 window.addEventListener("focus",refreshPendingGift);
 window.addEventListener("focus",()=>{if(ready&&!editing&&!$("#panel").open)refresh().then(paint).catch(()=>{});});
}
async function openBook(){
 const status=$("#book-error");
 status.textContent="عم نفتح الدفتر…";
 try{await refresh();}
 catch(error){
  status.textContent=error.message+" ";
  const retry=document.createElement("button");retry.className="soft";retry.textContent="جرّب مرة ثانية";
  retry.onclick=openBook;status.append(retry);
 }
}
if(location.hash==="#admin")location.replace("/admin.html");else openBook();
