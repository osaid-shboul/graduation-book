import {defaults,stickers,currencyLabels,denominations,numberAR,moneyParts,reactions,starterPrompts} from "./book-config.js";
import {$,esc,icons,theme,api,currentBook,dialog,close,toast,run,jpeg,signature,imageChooser,fontPicker,inkColorPicker,scopedURL,assetURL} from "./book-ui.js";
import {elementHandles} from "./book-handles.js";
import {stickerArt} from "./book-stickers.js";
import {captureLanding,moveCover,turnLeaf,riffleLeaves} from "./book-motion.js";
import {renderMemory} from "./book-memory.js";
import {createZoom} from "./book-zoom.js";
import {keepOffline,saveHelp} from "./book-offline.js";
import {openPrint} from "./book-print.js";
import {readReceipt,receiptQuery,releaseReceiptWorker} from "./book-receipt.js";
import {isLowPerf,isReducedMotion} from "./perf.js";
import {isSoundEnabled,toggleSound,syncSoundButton,playPageTurn,playCoverMove,playEnvelopeOpen,playSealStamp,playSaveChime} from "./book-feedback.js";
const state={settings:{...defaults},pages:[],admin:false,canManage:false};
const openedEnvelopes=new Set();
const ownerKey=new URLSearchParams(location.hash.slice(1)).get("owner");
// A saved copy (book.html?archive=<id>, or a downloaded file carrying window.__BOOK_ARCHIVE__) is read-only:
// same book, same motion, no writing tools, and it never asks the live server for changes.
const archiveId=new URLSearchParams(location.search).get("archive");
const archived=!!(archiveId||window.__BOOK_ARCHIVE__);
const ownerReader=ownerKey!==null||archived;
const canReact=()=>!archived&&(ownerReader||!!state.canManage||!!state.admin);
let archiveData=window.__BOOK_ARCHIVE__||null;
async function readArchive(){
 if(!archiveData){
  if(!/^[a-f0-9-]{36}$/.test(archiveId||""))throw Error("رابط النسخة غير صالح.");
  const res=await fetch(scopedURL("archive/"+archiveId,currentBook));
  if(!res.ok)throw Error("ما قدرنا نفتح هالنسخة. تأكد من الرابط أو من الاتصال أول مرة.");
  archiveData=await res.json();
 }
 return {settings:archiveData.settings,admin:false,canManage:false,pages:archiveData.pages.map(p=>({...p,mine:false}))};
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
let lastTouchedSide=null;
function visibleGuestEntries(){
 if(editing)return [];
 const seq=sequence(),focus=zoom.side();
 const indices=focus?[focus==="facing"?at-1:at]:[at-1,at];
 return indices.filter(i=>i>=0&&i<seq.length&&seq[i]?.kind==="page").map(i=>({index:i,page:seq[i].page,pageNumber:i-1}));
}
function preferredGuestEntry(){
 const entries=visibleGuestEntries();
 if(!entries.length)return null;
 if(entries.length===1)return entries[0];
 const mine=entries.find(e=>e.page.mine);
 if(mine)return mine;
 if(lastTouchedSide){
  const want=lastTouchedSide==="facing"?at-1:at;
  const match=entries.find(e=>e.index===want);
  if(match)return match;
 }
 return entries[0];
}
const zoom=createZoom({stage:document.querySelector("#spread-stage"),spread:document.querySelector("#spread"),onChange:()=>{if(reading)bars();}});
const pageAt=()=>visibleEntries().find(e=>e.kind==="page"&&e.page.mine)?.page;
const indexOfPage=id=>sequence().findIndex(e=>e.kind==="page"&&e.page.id===id);
function archiveBadge(){
 if(!archived||!archiveData)return;
 const when=new Date(archiveData.created).toLocaleDateString("ar-JO",{day:"numeric",month:"long",year:"numeric"});
 const badge=$("#archive-badge");badge.hidden=false;badge.textContent="نسخة محفوظة · "+when;
 document.body.classList.add("is-archive");
 const printBtn=$("#archive-print");printBtn.hidden=false;
 printBtn.onclick=()=>openPrint({settings:state.settings,render:(el,entry,i)=>drawEntry(el,entry,i,{forPrint:true}),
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
 return '<span class="currency-photo '+(note?'banknote':'coin')+'"><img draggable="false" decoding="async" src="'+src+'" alt="'+currencyLabels[value]+'"></span>';
}
function giftStack(fils,ariaPrefix="نقوط معتمد"){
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
 return '<span class="money-stack" role="img" aria-label="'+esc(ariaPrefix)+'، '+description+'">'+pile(parts.filter(p=>p.value>=1000),"notes")+pile(parts.filter(p=>p.value<1000),"coins")+'</span>';
}
function giftRevealHTML(item,page){
 if(item.type==="souvenir"&&item.value==="amount"&&Number.isSafeInteger(item.fils)&&item.fils>0){
  return giftStack(item.fils,"نقوط زينة، "+numberAR(item.fils/1000)+" د.أ")+'<span class="souvenir-amount-tag" aria-hidden="true">'+numberAR(item.fils/1000)+' د.أ</span>';
 }
 if(item.type==="gift"&&page.gift?.status==="approved"){
  return giftStack(page.gift.fils);
 }
 return "";
}
function renderItem(item,page,edit=false,opts={}){
 const e=document.createElement("div");e.className="placed "+item.type;e.dataset.id=item.id;e.style.left=item.x+"%";e.style.top=item.y+"%";e.style.setProperty("--angle",item.angle+"deg");e.style.setProperty("--scale",item.size);
 const isApprovedGift=item.type==="gift"&&page.gift?.status==="approved";
 const isAmountSouvenir=item.type==="souvenir"&&item.value==="amount"&&Number.isSafeInteger(item.fils)&&item.fils>0;
 const envKey=page.id+":"+item.id;
 const useEnvelope=!edit&&!opts.forPrint&&state.settings.giftEnvelope!==false&&(isApprovedGift||isAmountSouvenir)&&!openedEnvelopes.has(envKey);
 if(useEnvelope){
  e.classList.add("has-envelope");
  const btn=document.createElement("button");
  btn.type="button";
  btn.className="gift-envelope";
  btn.dataset.envelopeKey=envKey;
  btn.setAttribute("aria-label","اضغط لفتح ظرف النقوط");
  btn.innerHTML='<span class="env-back" aria-hidden="true"></span><span class="env-card" aria-hidden="true"></span><span class="env-pocket" aria-hidden="true"></span><span class="env-flap" aria-hidden="true"></span><span class="env-wax" aria-hidden="true">✦</span><span class="env-sparkles" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i><i>✧</i></span><span class="env-cta">اضغط لفتح النقوط ✨</span>';
  btn.onclick=ev=>{
   ev.stopPropagation();
   if(btn.dataset.opened)return;
   btn.dataset.opened="1";
   openedEnvelopes.add(envKey);
   playEnvelopeOpen();
   const instant=isReducedMotion();
   const swap=()=>{
    if(!e.isConnected)return;
    e.classList.remove("has-envelope");
    if(isAmountSouvenir)e.classList.add("souvenir-stack");
    e.innerHTML=giftRevealHTML(item,page);
    if(!instant){
     e.classList.add("gift-revealed");
     setTimeout(()=>e.classList.remove("gift-revealed"),650);
    }
   };
   if(instant)swap();
   else{btn.classList.add("opening");setTimeout(swap,440);}
  };
  e.append(btn);
  return e;
 }
 if(item.type==="text"){e.textContent=item.value;e.style.color=item.color;e.classList.add("font-"+item.font);}
 if(item.type==="sticker")e.innerHTML=stickerArt(item.value);
 if(isAmountSouvenir){
  e.classList.add("souvenir-stack");
  e.innerHTML=giftRevealHTML(item,page);
 }else if(item.type==="souvenir"&&Object.hasOwn(currencyLabels,item.value)){
  e.innerHTML=currencyPicture(item.value);
 }
 if(item.type==="ink"){const pts=item.lines.map(line=>'<polyline points="'+line.map(p=>p[0]+","+p[1]).join(" ")+'" />').join("");e.innerHTML='<svg viewBox="0 0 400 180" fill="none" stroke="#27234b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-label="توقيع بخط اليد">'+pts+'</svg>';}
 if(item.type==="gift"&&page.mine&&page.gift?.status==="pending"){e.classList.add("pending-gift");e.innerHTML="<strong>وصل النقوط قيد المراجعة</strong><small>بتظهر العملات بعد اعتماد الوصل.</small>";}
 if(isApprovedGift){
  e.innerHTML=giftRevealHTML(item,page);
 }
 return e;
}
function dedication(el,title,copy){el.innerHTML='<div class="dedication"><span class="deco" aria-hidden="true">✧</span><strong>'+esc(title)+'</strong><small>'+esc(copy)+'</small></div>';}
function drawPaper(el,p,n,edit=false,opts={}){
 el.replaceChildren();el.classList.toggle("editable",edit);el.classList.remove("has-invite");
 const items=visibleItems(edit?p.items:withGift(p));
 if(!items.length){const m=document.createElement("div");m.className="blank-hint";m.textContent=edit?"اكبس على الورقة واكتب أو زيّنها.":"صفحة ذكرى";el.append(m);}
 for(const item of items){const node=renderItem(item,p,edit,opts);if(edit){node.tabIndex=0;node.role="button";node.ariaLabel="تحديد "+({text:"النص",sticker:"الستيكر",souvenir:item.value==="amount"?"مبلغ النقوط":"عملة الزينة",ink:"التوقيع",gift:"النقوط"}[item.type]);node.classList.toggle("selected",item.id===selected);}el.append(node);}
 const reaction=p.reaction?.icon&&reactions[p.reaction.icon]?p.reaction:null;
 if(reaction){
  const spec=reactions[reaction.icon];
  const seal=document.createElement("div");
  seal.className="page-seal"+(edit?" seal-ghost":"");
  const interactive=!edit&&!opts.forPrint&&canReact();
  if(interactive){
   seal.dataset.canReact="1";
   seal.tabIndex=0;
   seal.setAttribute("role","button");
   seal.setAttribute("aria-label","تعديل ختم الخرّيج: "+spec.label);
   seal.title="تعديل ختم الخرّيج";
   seal.onclick=ev=>{
    ev.stopPropagation();
    if(phone()&&!zoom.side()){zoom.set(el===facing?"facing":"leaf");return;}
    openReactionDialog(p);
   };
   seal.onkeydown=ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();openReactionDialog(p);}};
  }
  const note=(reaction.note||"").trim();
  seal.innerHTML='<span class="wax-medallion" aria-label="'+esc("ختم الخرّيج: "+spec.label)+'" title="'+esc(spec.label)+'"><span class="wax-symbol" aria-hidden="true">'+esc(spec.symbol)+'</span></span>'+(note?'<span class="seal-note" dir="auto">'+esc(note)+'</span>':'');
  el.append(seal);
 }
 const num=document.createElement("span");num.className="pagenum";num.textContent=[p.name,numberAR(n)].filter(Boolean).join("  —  ");el.append(num);
}
// The page being written stays on its own side of the spread, as it will be once saved:
// even positions are right-hand pages (#facing), odd ones left-hand pages (#leaf).
const editSide=()=>editing&&at%2===0?"facing":"leaf";
const editPaper=()=>$("#"+editSide());
function deleteItem(item){if(!editing||!item||item.type==="gift")return;editing.items=editing.items.filter(x=>x.id!==item.id);if(selected===item.id)selected=null;persist();paint();}
function editTextItem(item){if(!editing||item?.type!=="text")return;textBox(item.x,item.y,item);}
const handleHooks={onCommit:persist,onDelete:deleteItem,onEdit:editTextItem};
const sideHandles={leaf:elementHandles($("#leaf"),handleHooks),facing:elementHandles($("#facing"),handleHooks)};
const handles={position:()=>sideHandles[editSide()].position()};
function selection(id){
 selected=id;const item=editing?.items.find(i=>i.id===id)||null;
 const paper=editPaper();
 paper.querySelectorAll(".placed").forEach(e=>e.classList.toggle("selected",e.dataset.id===id));
 sideHandles[editSide()==="leaf"?"facing":"leaf"].select(null,null);
 sideHandles[editSide()].select(item,paper.querySelector(".placed.selected"));
}
function titlePage(el){
 const s=state.settings,name=(s.graduateName||"").trim();
 el.innerHTML='<div class="title-page"><span class="deco" aria-hidden="true">✧</span><strong class="tp-title font-'+esc(s.coverFont||"naskh")+'">'+esc(s.coverTitle)+'</strong>'+(name?'<span class="tp-rule" aria-hidden="true"></span><span class="tp-name name-font-'+esc(s.nameFont||"nastaliq")+'" dir="auto">'+esc(name)+'</span>':'')+'<span class="tp-sub">'+(archived?"نسخة محفوظة للذكرى":ownerReader?"إهداءات أحبابك بالصفحات الجاية":"قلّب الصفحة واترك ذكراك")+'</span></div>';
}
function drawEntry(el,entry,index,opts={}){
 el.replaceChildren();el.classList.remove("editable","has-invite");
 const number=index>=2?numberAR(index-1):"";
 if(!entry){el.innerHTML='<div class="end-page" aria-hidden="true">✧</div>';return;}
 if(entry.kind==="title")return titlePage(el);
 if(entry.kind==="dedication")return dedication(el,"إهداء",state.settings.dedication||state.settings.intro);
 if(entry.kind==="memory")return renderMemory(el,entry.memory,number);
 if(entry.kind==="page")return drawPaper(el,entry.page,index-1,false,opts);
 if(entry.kind==="empty")return dedication(el,"إهداءات التخرّج","أول ما يوصلك إهداء، بتلاقيه هون.");
 const draft=returnDraftId&&myPages().some(p=>p.id===returnDraftId);
 el.classList.add("has-invite");
 el.innerHTML='<div class="dedication invite-page"><span class="deco" aria-hidden="true">✎</span><strong>'+(draft?"مسودتك بتستناك":"صفحتك هون")+'</strong><small>'+(draft?"كمّل الذكرى اللي بلّشت فيها.":"اكتب كلمة، وقّع، وزيّنها بستيكرات.")+'</small><span class="invite-cta">'+(draft?"كمّل مسودتك":"اكبس هون وابدأ")+'</span></div>';
}
function openInvite(){const draft=myPages().find(p=>p.id===returnDraftId);returnDraftId=null;begin(draft);}
function syncEditChrome(){
 const topBar=$(".reader-top"),topActions=$(".reader-top .reader-actions"),saveBar=$(".savebar");
 const save=$("#save-page"),cancel=$("#cancel-edit"),del=$("#delete-edit");
 if(!topBar||!topActions||!saveBar||!save||!cancel||!del)return;
 if(editing&&phone()){
  if(cancel.parentElement!==topBar)topBar.prepend(cancel);
  if(save.parentElement!==topActions)topActions.append(save);
 }else{
  if(save.parentElement!==saveBar)saveBar.insertBefore(save,del);
  if(cancel.parentElement!==saveBar)saveBar.insertBefore(cancel,del);
 }
}
function bars(){
 syncEditChrome();
 const seq=sequence(),mine=pageAt(),focus=zoom.side(),guests=visibleGuestEntries(),pref=preferredGuestEntry();
 $("#editor").hidden=!editing;$("#edit").hidden=!!editing||!mine;$("#add").hidden=ownerReader||!!editing;$("#delete-edit").hidden=!editing||!(editing.revision||editing.name.trim()||editing.items.length);$("#delete-page").hidden=!!editing||!mine;$("#my-pages").hidden=ownerReader||!!editing||!myPages().length;
 $("#index-btn").hidden=!!editing;
 $("#sound-toggle").hidden=!!editing;
 $("#share-page").hidden=!!editing||!guests.length;
 const reactBtn=$("#react-page");
 reactBtn.hidden=!!editing||!canReact()||!guests.length;
 reactBtn.classList.toggle("has-seal",Boolean(pref?.page?.reaction?.icon&&reactions[pref.page.reaction.icon]));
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
 $("#reader").hidden=!reading;$("#landing").hidden=reading;document.body.classList.toggle("is-reading",reading);document.body.classList.toggle("is-editing",!!editing);syncEditChrome();if(!reading)return;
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
 selection(selected);
}
narrow.addEventListener("change",()=>{syncEditChrome();if(!phone()&&zoom.side())zoom.set(null,null,{instant:true});if(reading&&!turning)paint();});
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
 hideActionToast();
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
 if(T<=at||isReducedMotion())return begin();
 let seen=false;try{seen=localStorage.getItem("grad-riffle-seen")==="1";localStorage.setItem("grad-riffle-seen","1");}catch{}
 // One leaf per spread turned. With many pages, keep the first few and the last few.
 let spreads=[];for(let s=at;s<T;s+=2)spreads.push(s);
 const keep=seen||isLowPerf()?4:6;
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
  if(edit&&riffleTarget()>firstIndex()+1&&!isReducedMotion()){
   paint();window.scrollTo(0,0);playCoverMove();await moveCover(landing);await riffle();return;
  }
  // On a phone the book opens straight to one big page, with the facing page peeking in (book-zoom.js).
  if(edit)begin(undefined,{instant:true});else if(phone()){const seq=sequence();zoom.set(seq[at-1]?"facing":"leaf",()=>paint(),{instant:true});}else paint();window.scrollTo(0,0);
  playCoverMove();
  await moveCover(landing);
 }finally{turning=false;}
}
async function leave(){
 if(!reading||turning)return;
 hideActionToast();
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
  playCoverMove();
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
 hideActionToast();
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
 playPageTurn();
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
 hideActionToast();
 const spreadOf=i=>i%2?i:i+1,side=ti%2?"leaf":"facing";
 document.body.classList.add("turned");
 if(spreadOf(ti)===at){playPageTurn();zoom.set(side);return;}
 turning=true;$("#reader").inert=true;
 playPageTurn();
 try{
  const slide=new Promise(r=>setTimeout(r,260)).then(()=>zoom.set(side,null,{duration:640}));
  await Promise.all([turnLeaf(dir,()=>{at=spreadOf(ti);paint();},900),slide]);
 }finally{turning=false;$("#reader").inert=false;}
}
function addItem(item){if(editing.items.length>=45){toast("وصلت للحد، ٤٥ عنصر بالصفحة.");return;}editing.items.push(item);selected=item.id;persist();paint();}
function textBox(x=50,y=42,item=null){
 const promptChips=Array.isArray(starterPrompts)&&starterPrompts.length
  ? '<div class="starter-prompts"><span class="starter-prompts-label">محتاج فكرة؟</span><div class="starter-chips" role="group" aria-label="أفكار جاهزة للكتابة">'+starterPrompts.map((p,i)=>'<button type="button" class="starter-chip" data-prompt="'+i+'" aria-pressed="false" title="'+esc(p)+'">'+esc(p)+'</button>').join("")+'</div></div>'
  : "";
 dialog(item?"عدّل النص":"اكتب ذكرى",'<label>كلمتك<textarea id="message" maxlength="450" rows="3" placeholder="أكثر موقف بتذكّره…">'+esc(item?.value||"")+'</textarea></label>'+promptChips+'<div id="text-fonts">'+fontPicker("font",item?.font||"naskh",item?.value?.slice(0,16)||"مبروك يا بطل","اختار شكل الخط",true)+'</div>'+inkColorPicker("ink-color",item?.color||"#502739")+'<div class="dialog-actions"><button class="primary" id="apply-text">ثبّت النص</button></div>');
 const msgInput=$("#message");
 msgInput.focus();
 const sample=()=>{const t=msgInput.value.trim().slice(0,16)||"مبروك يا بطل",color=$("#ink-color").value;$("#text-fonts").querySelectorAll(".font-example").forEach(e=>{e.textContent=t;e.style.color=color;});};
 let lastPrompt="";
 const chips=[...$("#panel-body").querySelectorAll(".starter-chip")];
 const syncChips=()=>chips.forEach(c=>c.setAttribute("aria-pressed",String(msgInput.value.trim()===starterPrompts[Number(c.dataset.prompt)].trim())));
 chips.forEach(c=>c.onclick=()=>{
  const promptText=starterPrompts[Number(c.dataset.prompt)]||"";
  if(!promptText)return;
  const cur=msgInput.value.trim();
  if(!cur||cur===lastPrompt.trim()){
   msgInput.value=promptText;
   lastPrompt=promptText;
  }else{
   msgInput.value=(msgInput.value.trimEnd()+"\n"+promptText).slice(0,450);
   lastPrompt="";
  }
  $(".msg").textContent="";
  syncChips();
  sample();
  msgInput.focus();
  msgInput.setSelectionRange(msgInput.value.length,msgInput.value.length);
 });
 msgInput.oninput=()=>{syncChips();sample();};
 $("#ink-color").addEventListener("input",sample);
 syncChips();
 sample();
 $("#apply-text").onclick=()=>{const value=msgInput.value.trim();if(!value){$(".msg").textContent="اكتب كلمتك أول.";return;}const fields={value,font:$("#text-fonts input:checked")?.value||"naskh",color:$("#ink-color").value};if(item){Object.assign(item,fields);persist();paint();}else addItem({...fresh("text",x,y),...fields});close();};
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
 dialog("نقوط التخرّج",'<p>حوّل على اسم كليك، وبعدها ارفع صورة الوصل. بتظهر العملة على صفحتك بعد التأكيد.</p><div class="inline"><bdi>'+esc(alias)+'</bdi><button class="soft" id="copy-alias">انسخ الاسم</button></div>'+(status==="rejected"?"<p>الوصل السابق ما تم اعتماده. بتقدر ترفعه من جديد.</p>":"")+''+imageChooser("receipt","اختَر صورة الوصل (سكرين شوت)")+'<div id="receipt-read" class="receipt-read" aria-live="polite"></div><small class="receipt-privacy">بنقرأ المبلغ واسم المستلم ورقم العملية من الصورة على تلفونك. أرقام الحسابات والآيبان ما بتنبعت.</small><div class="dialog-actions"><button id="submit-gift" class="primary" disabled>أرسل الوصل</button></div>');
 let found=null,img=null,scan;
 $("#panel").addEventListener("close",()=>{scan?.abort();releaseReceiptWorker?.();},{once:true});
 $("#receipt").onchange=run(async e=>{
  scan?.abort();scan=new AbortController();
  const signal=scan.signal;
  const file=e.target.files[0];$("#receipt-name").textContent=file?.name||"";found=null;img=null;
  const box=$("#receipt-read"),send=$("#submit-gift");
  send.disabled=true;send.textContent="أرسل الوصل";
  if(!file){box.innerHTML="";return;}
  const input=e.target,current=()=>!signal.aborted&&box.isConnected&&input.files[0]===file;
  $(".msg").textContent="";box.innerHTML='<p class="reading">عم نجهّز الصورة…</p>';send.textContent="عم نتحقق من الوصل…";
  let photo;
  try{photo=await jpeg(file);}catch(err){box.innerHTML="";send.textContent="أرسل الوصل";throw err;}
  if(!current())return;
  img=photo;
  send.disabled=true;send.textContent="عم نتحقق من الوصل…";
  box.innerHTML='<p class="reading"><span class="ocr-stage">عم نقرأ الوصل…</span> <span class="ocr-pct"></span></p>';
  const stageEl=box.querySelector(".ocr-stage"),pctEl=box.querySelector(".ocr-pct");
  let result=null;
  try{
   result=await readReceipt(file,(p,stage)=>{
    if(!current())return;
    if(stage)stageEl.textContent=stage;
    pctEl.textContent=typeof p==="number"&&p>0?numberAR(p)+"٪":"";
   },signal);
  }catch{}
  if(!current())return;
  found=result;
  if(!input.disabled){send.disabled=false;send.textContent="أرسل الوصل";}
  const row=(label,value)=>'<li><span>'+label+'</span>'+(value?'<b>'+value+'</b>':'<b class="warn">ما انقرأ</b>')+'</li>';
  box.innerHTML=found?'<ul class="gift-facts">'+row("اسم المستلم",found.names?.[0]?'<bdi>'+esc(found.names[0])+'</bdi>':"")+row("المبلغ",found.fils?numberAR(found.fils/1000)+" د.أ":"")+row("رقم العملية",found.ref?'<bdi>'+esc(found.ref)+'</bdi>':"")+row("التاريخ",found.date)+'</ul><p class="look-hint">'+(found.fils&&found.ref&&found.names?.length?"إذا الاسم على الوصل مطابق لصاحب الدفتر، بينعتمد على طول.":"تأكّد إن اسم صاحب الدفتر واضح بالوصل، وبعدها اكبس أرسل الوصل.")+'</p>':'<p class="look-hint">ما قدرنا نقرأ الوصل تلقائيًا. تأكّد من وضوح صورة الوصل أو جرّب لقطة شاشة أوضح.</p>';
 });
 $("#copy-alias").onclick=run(async()=>{await navigator.clipboard.writeText(alias);$("#copy-alias").textContent="تم النسخ";});
 $("#submit-gift").onclick=run(async e=>{
  const photo=img,page=editing;if(!photo)return;
  const input=$("#receipt"),send=e.currentTarget,feedback=$(".msg");
  input.disabled=true;send.textContent="جارٍ إرسال الوصل…";feedback.textContent="";
  try{
   const query=new URLSearchParams(receiptQuery(found)).toString();
   if(!editing.revision)await storePage(false);
   const result=await api("receipt/"+page.id+(query?"?"+query:""),photo,true);
   if(editing!==page){toast("وصلت صورة الوصل.");return;}
   editing.gift=result.status==="approved"?{status:"approved",fils:result.fils}:{status:"pending"};editing.items=withGift(editing);selected=editing.items.find(i=>i.type==="gift")?.id;persist();paint();close();
   toast(result.status==="approved"?"انعتمد نقوطك على طول. احفظ صفحتك وبتطلع العملات عليها.":"وصلت صورة الوصل وهي بانتظار المراجعة. احفظ صفحتك حتى تظهر بالدفتر.");
  }catch(err){
   feedback.textContent=err.message;
   feedback.scrollIntoView?.({block:"nearest",behavior:"smooth"});
  }finally{input.disabled=false;send.textContent="أرسل الوصل";}
 });
}
function parseJodToFils(raw){
 const normalized=String(raw??"").trim()
  .replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660))
  .replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0))
  .replace(/[\s\u066C]/g,"")
  .replace(/[\u066B,]/g,".");
 if(!normalized)return {fils:0,error:""};
 if(!/^\d*(?:\.\d{0,3})?$/.test(normalized)||normalized===".")return {fils:0,error:"اكتب رقم صحيح (مثلاً ١٠ أو ١٥٫٥)."};
 const jod=Number(normalized);
 if(!Number.isFinite(jod)||jod<=0)return {fils:0,error:"اكتب مبلغ أكبر من صفر."};
 if(jod>100000)return {fils:0,error:"الحد الأقصى ١٠٠٬٠٠٠ دينار."};
 const fils=Math.round(jod*1000);
 if(!Number.isSafeInteger(fils)||fils<1||fils>100000000)return {fils:0,error:"الحد الأقصى ١٠٠٬٠٠٠ دينار."};
 return {fils,error:""};
}
function currencyDialog(){
 const values=denominations.flatMap(value=>value===1000?["1000","1000-coin"]:[String(value)]);
 const quick=[5,10,20,50,100];
 dialog("النقوط علينا، والذكرى منك",
  '<div class="nugoot-amount-box">'+
   '<label for="souvenir-amount">اكتب مبلغ النقوط (د.أ)</label>'+
   '<input id="souvenir-amount" type="text" inputmode="decimal" dir="ltr" autocomplete="off" placeholder="مثلاً: 20 أو 15.5">'+
   '<div class="quick-amounts" role="group" aria-label="مبالغ سريعة">'+quick.map(n=>'<button type="button" data-quick="'+n+'" aria-pressed="false">'+numberAR(n)+' د.أ</button>').join("")+'</div>'+
   '<div id="amount-preview" class="amount-preview" aria-live="polite"><p class="amount-placeholder">اكتب المبلغ أو اختار من المبالغ السريعة لتشوف شكل العملات.</p></div>'+
   '<button type="button" id="add-amount" class="primary" disabled>أضف المبلغ للصفحة</button>'+
  '</div>'+
  '<div class="nugoot-divider"><span>أو اختار عملة منفردة</span></div>'+
  '<div class="decoration-tray currency-tray">'+values.map(v=>'<button type="button" data-currency="'+v+'">'+currencyPicture(v)+'<span>'+currencyLabels[v]+'</span></button>').join("")+'</div>'
 );
 const amountInput=$("#souvenir-amount"),preview=$("#amount-preview"),addBtn=$("#add-amount"),msg=$(".msg");
 const chips=[...$("#panel-body").querySelectorAll("[data-quick]")];
 let currentFils=0;
 function syncAmount(){
  const {fils,error}=parseJodToFils(amountInput.value);
  currentFils=fils;
  msg.textContent=error;
  addBtn.disabled=!fils;
  chips.forEach(c=>c.setAttribute("aria-pressed",String(fils===Number(c.dataset.quick)*1000)));
  if(fils>0){
   preview.innerHTML=giftStack(fils,"معاينة "+numberAR(fils/1000)+" د.أ")+'<span class="amount-preview-total">'+numberAR(fils/1000)+' د.أ</span>';
  }else{
   preview.innerHTML='<p class="amount-placeholder">اكتب المبلغ أو اختار من المبالغ السريعة لتشوف شكل العملات.</p>';
  }
 }
 amountInput.oninput=syncAmount;
 amountInput.onkeydown=e=>{if(e.key==="Enter"&&currentFils>0){e.preventDefault();addBtn.click();}};
 chips.forEach(c=>c.onclick=()=>{amountInput.value=c.dataset.quick;syncAmount();});
 addBtn.onclick=()=>{
  if(!currentFils){msg.textContent="اكتب مبلغ النقوط أول.";return;}
  addItem({...fresh("souvenir",73,73),value:"amount",fils:currentFils});
  close();
 };
 $("#panel-body").querySelectorAll("[data-currency]").forEach(b=>b.onclick=()=>{addItem({...fresh("souvenir"),value:b.dataset.currency});close();});
}
function stickerDialog(){
 dialog("زيّن صفحتك",'<div class="decoration-tray">'+Object.entries(stickers).map(([key,label])=>'<button data-sticker="'+key+'">'+stickerArt(key)+'<span>'+label+'</span></button>').join("")+'</div>');
 $("#panel-body").querySelectorAll("[data-sticker]").forEach(b=>b.onclick=()=>{addItem({...fresh("sticker"),value:b.dataset.sticker});close();});
}
let actionToastTimer=null;
function hideActionToast(){
 clearTimeout(actionToastTimer);actionToastTimer=null;
 const box=$("#action-toast");
 if(box){box.hidden=true;box.replaceChildren();}
}
function showSharePrompt(entry){
 hideActionToast();
 const box=$("#action-toast");
 if(!box||!entry){toast("انحفظت صفحتك! بتقدر تشاركها كستوري من زر «شارك».");return;}
 box.innerHTML='<span class="action-toast-text">انحفظت صفحتك! بدك تشاركها كستوري؟</span><button type="button" class="action-toast-btn" id="nudge-share">شارك كستوري</button><button type="button" class="action-toast-close" aria-label="إغلاق">×</button>';
 box.hidden=false;
 box.querySelector("#nudge-share").onclick=run(async()=>{hideActionToast();await shareCurrentPage(entry);});
 box.querySelector(".action-toast-close").onclick=hideActionToast;
 actionToastTimer=setTimeout(hideActionToast,8500);
}
function whatsappThankUrl(p){
 const guest=(p?.name||"").trim()||"صديقي";
 const title=(state.settings.coverTitle||"دفتر تخرّجي").trim();
 const hasGift=p?.gift?.status==="approved"&&Number(p.gift.fils)>0;
 const amountText=hasGift?numberAR(p.gift.fils/1000)+" د.أ":"";
 const text=hasGift
  ? `يسلموا إيديك يا ${guest} على ذكراك الحلوة ونقوطك (${amountText}) في «${title}»، الله يبارك فيك ويفرّحني فيك يا رب 🎓🤍`
  : `يسلموا إيديك يا ${guest} على كلمتك وذكراك الحلوة في «${title}»، أسعدتني كثير والله يوفقك يا رب 🎓🤍`;
 return "https://wa.me/?text="+encodeURIComponent(text);
}
async function shareCurrentPage(explicit=null){
 const target=explicit||preferredGuestEntry();
 if(!target)return;
 hideActionToast();
 const {sharePageStory}=await import("./book-share.js");
 await sharePageStory({page:target.page,settings:state.settings,pageNumber:target.pageNumber});
}
function openReactionDialog(initialPage=null){
 if(!canReact())return;
 hideActionToast();
 const candidates=visibleGuestEntries();
 if(!candidates.length)return;
 let active=candidates.find(c=>c.page.id===initialPage?.id)||preferredGuestEntry()||candidates[0];
 const keys=Object.keys(reactions);
 let chosen=active.page.reaction?.icon&&reactions[active.page.reaction.icon]?active.page.reaction.icon:keys[0];
 const switcher=candidates.length>1
  ? '<div class="seal-target-switch" role="tablist" aria-label="اختَر الصفحة">'+candidates.map((c,i)=>'<button type="button" role="tab" data-target="'+i+'" aria-selected="'+(c.page.id===active.page.id)+'">صفحة '+numberAR(c.pageNumber)+' · '+esc((c.page.name||"").trim()||"بدون اسم")+'</button>').join("")+'</div>'
  : '<p class="seal-target-meta">صفحة '+numberAR(active.pageNumber)+' · <b>'+esc((active.page.name||"").trim()||"بدون اسم")+'</b></p>';
 dialog("ختم الخرّيج",
  switcher+
  '<div class="seal-picker" role="radiogroup" aria-label="اختَر ختم الخرّيج">'+
   keys.map(k=>'<button type="button" class="seal-choice" role="radio" data-seal="'+k+'" aria-checked="'+(chosen===k)+'"><span class="wax-disc" aria-hidden="true">'+esc(reactions[k].symbol)+'</span><span class="seal-label">'+esc(reactions[k].label)+'</span></button>').join("")+
  '</div>'+
  '<label for="seal-note-input">ردّ قصير يظهر جنب الختم (اختياري)<input id="seal-note-input" type="text" maxlength="120" placeholder="مثلاً: يسعد قلبك يا غالي!" value="'+esc(active.page.reaction?.note||"")+'"></label>'+
  '<div class="dialog-actions">'+
   '<button type="button" class="primary" id="save-seal">ثبّت الختم</button>'+
   '<button type="button" class="soft" id="remove-seal"'+(active.page.reaction?.icon?'':' hidden')+'>إزالة الختم</button>'+
  '</div>'+
  '<div class="seal-wa-box">'+
   '<a id="seal-wa-thanks" class="wa-thanks-btn" target="_blank" rel="noopener" href="'+esc(whatsappThankUrl(active.page))+'"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg><span>شكر عبر واتساب</span></a>'+
  '</div>'
 );
 const body=$("#panel-body"),noteInput=$("#seal-note-input"),removeBtn=$("#remove-seal"),waLink=$("#seal-wa-thanks");
 const sealBtns=[...body.querySelectorAll(".seal-choice")];
 const syncSealChoices=()=>sealBtns.forEach(b=>b.setAttribute("aria-checked",String(b.dataset.seal===chosen)));
 const loadTarget=entry=>{
  active=entry;
  chosen=active.page.reaction?.icon&&reactions[active.page.reaction.icon]?active.page.reaction.icon:keys[0];
  syncSealChoices();
  noteInput.value=active.page.reaction?.note||"";
  removeBtn.hidden=!active.page.reaction?.icon;
  waLink.href=whatsappThankUrl(active.page);
  body.querySelectorAll("[data-target]").forEach((b,i)=>b.setAttribute("aria-selected",String(candidates[i].page.id===active.page.id)));
 };
 body.querySelectorAll("[data-target]").forEach(b=>b.onclick=()=>loadTarget(candidates[Number(b.dataset.target)]));
 sealBtns.forEach(b=>b.onclick=()=>{chosen=b.dataset.seal;syncSealChoices();});
 const applyReaction=async(icon,note,stamped)=>{
  const res=await api("react",{id:active.page.id,icon,note},false,currentBook,ownerKey);
  const stored=state.pages.find(x=>x.id===active.page.id);
  if(stored)stored.reaction=res.reaction||null;
  active.page.reaction=res.reaction||null;
  if(stamped)playSealStamp();
  paint();
  close();
  toast(stamped?"تم تثبيت ختم الخرّيج على الصفحة.":"تمت إزالة الختم عن الصفحة.");
 };
 $("#save-seal").onclick=run(()=>applyReaction(chosen,noteInput.value.trim(),true));
 removeBtn.onclick=run(()=>applyReaction("","",false));
}
function normalizeAr(s){
 return String(s||"").toLowerCase()
  .replace(/[\u064B-\u065F\u0670\u0640]/g,"")
  .replace(/[أإآٱ]/g,"ا")
  .replace(/ة/g,"ه")
  .replace(/ى/g,"ي")
  .replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660));
}
function openIndexDialog(){
 hideActionToast();
 const seq=sequence();
 const entries=[];
 const visibleSet=new Set(zoom.side()?[zoom.side()==="facing"?at-1:at]:[at-1,at]);
 seq.forEach((entry,idx)=>{
  if(entry.kind==="memory"){
   const quote=(entry.memory.quote||"").trim();
   const photos=entry.memory.photos||[];
   const excerpt=quote||(photos.length?"صور من الذكريات ("+numberAR(photos.length)+")":"صفحة ذكريات");
   entries.push({
    idx,pageNumber:idx-1,title:"ذكرياتي",excerpt,
    isMemory:true,isMine:false,hasGift:false,hasSeal:false,sealSymbol:"",
    search:normalizeAr("ذكرياتي "+quote+" "+photos.map(ph=>ph.caption||"").join(" "))
   });
  }else if(entry.kind==="page"){
   const p=entry.page;
   const title=(p.name||"").trim()||"بدون اسم";
   const texts=(p.items||[]).filter(i=>i.type==="text"&&i.value).map(i=>i.value.trim());
   const excerpt=texts.join(" · ")||(p.items?.some(i=>i.type==="ink")?"توقيع بخط اليد":p.items?.some(i=>i.type==="sticker")?"صفحة مزيّنة":"صفحة ذكرى");
   const hasGift=p.gift?.status==="approved"||(p.mine&&p.gift?.status==="pending")||(state.settings.giftsEnabled===false&&(p.items||[]).some(i=>i.type==="souvenir"));
   const hasSeal=Boolean(p.reaction?.icon&&reactions[p.reaction.icon]);
   const sealSymbol=hasSeal?reactions[p.reaction.icon].symbol:"";
   entries.push({
    idx,pageNumber:idx-1,title,excerpt,
    isMemory:false,isMine:Boolean(p.mine),hasGift,hasSeal,sealSymbol,
    search:normalizeAr(title+" "+texts.join(" ")+" "+(p.reaction?.note||""))
   });
  }
 });
 const hasMemories=entries.some(e=>e.isMemory);
 const hasMine=entries.some(e=>e.isMine);
 const hasSealed=entries.some(e=>e.hasSeal);
 const filters=[
  {id:"all",label:"الكل",count:entries.length},
  {id:"gift",label:"بنقوط",count:entries.filter(e=>e.hasGift).length}
 ];
 if(hasMemories)filters.push({id:"memory",label:"ذكرياتي",count:entries.filter(e=>e.isMemory).length});
 if(hasMine)filters.push({id:"mine",label:"صفحاتي",count:entries.filter(e=>e.isMine).length});
 if(hasSealed)filters.push({id:"seal",label:"بختم الخرّيج",count:entries.filter(e=>e.hasSeal).length});
 dialog("فهرس الدفتر",
  '<div class="index-controls">'+
   '<input type="search" id="index-search" autocomplete="off" placeholder="ابحث بالاسم أو الكلمة…">'+
   '<div class="index-filters" role="group" aria-label="تصفية الصفحات">'+
    filters.map(f=>'<button type="button" class="index-filter" data-filter="'+f.id+'" aria-pressed="'+(f.id==="all")+'">'+esc(f.label)+' <small>'+numberAR(f.count)+'</small></button>').join("")+
   '</div>'+
  '</div>'+
  '<div id="index-list" class="index-list" role="list"></div>'
 );
 let activeFilter="all";
 const searchInput=$("#index-search"),list=$("#index-list"),filterBtns=[...$("#panel-body").querySelectorAll(".index-filter")];
 function jumpToIndex(idx){
  close();
  const targetSpread=idx%2?idx:idx+1;
  const targetSide=idx%2?"leaf":"facing";
  document.body.classList.add("turned");
  const spreadChanged=at!==targetSpread;
  const sideChanged=!!zoom.side()&&zoom.side()!==targetSide;
  if(!spreadChanged&&!sideChanged)return;
  playPageTurn();
  if(!spreadChanged){
   zoom.set(targetSide);
   return;
  }
  const dir=targetSpread>at?1:-1;
  if(turning){at=targetSpread;if(zoom.side())zoom.set(targetSide,()=>paint());else paint();return;}
  turning=true;$("#reader").inert=true;
  const done=()=>{turning=false;$("#reader").inert=false;};
  if(zoom.side()){
   const slide=new Promise(r=>setTimeout(r,220)).then(()=>zoom.set(targetSide,null,{duration:560}));
   Promise.all([turnLeaf(dir,()=>{at=targetSpread;paint();},820),slide]).finally(done);
  }else{
   turnLeaf(dir,()=>{at=targetSpread;paint();},820).finally(done);
  }
 }
 function renderList(){
  const q=normalizeAr(searchInput.value.trim());
  const matched=entries.filter(e=>{
   if(activeFilter==="gift"&&!e.hasGift)return false;
   if(activeFilter==="memory"&&!e.isMemory)return false;
   if(activeFilter==="mine"&&!e.isMine)return false;
   if(activeFilter==="seal"&&!e.hasSeal)return false;
   if(q&&!e.search.includes(q))return false;
   return true;
  });
  if(!matched.length){
   list.innerHTML='<p class="index-empty">'+(entries.length?"ما في صفحات مطابقة لبحثك.":"لسه ما في صفحات بالدفتر.")+'</p>';
   return;
  }
  list.innerHTML=matched.map(e=>{
   const badges=[];
   if(e.isMemory)badges.push('<span class="idx-badge idx-memory">ذكرى</span>');
   if(e.hasGift)badges.push('<span class="idx-badge idx-gift">نقوط</span>');
   if(e.hasSeal)badges.push('<span class="idx-badge idx-seal">'+esc(e.sealSymbol)+' ختم</span>');
   if(e.isMine)badges.push('<span class="idx-badge idx-mine">صفحتي</span>');
   const current=visibleSet.has(e.idx);
   return '<button type="button" class="index-item'+(current?' is-current':'')+'" role="listitem" data-idx="'+e.idx+'">'+
    '<span class="index-num">'+numberAR(e.pageNumber)+'</span>'+
    '<span class="index-body">'+
     '<span class="index-head"><strong dir="auto">'+esc(e.title)+'</strong>'+(badges.length?'<span class="index-badges">'+badges.join("")+'</span>':'')+'</span>'+
     '<span class="index-excerpt" dir="auto">'+esc(e.excerpt.slice(0,95))+'</span>'+
    '</span>'+
   '</button>';
  }).join("");
  list.querySelectorAll("[data-idx]").forEach(b=>b.onclick=()=>jumpToIndex(Number(b.dataset.idx)));
 }
 filterBtns.forEach(b=>b.onclick=()=>{
  activeFilter=b.dataset.filter;
  filterBtns.forEach(x=>x.setAttribute("aria-pressed",String(x===b)));
  renderList();
 });
 searchInput.oninput=renderList;
 renderList();
 if(!phone())searchInput.focus();
}
icons();$("#panel-close").onclick=close;$("#panel").onclick=e=>{if(e.target===e.currentTarget){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();}};
const soundBtn=$("#sound-toggle");
if(soundBtn){
 syncSoundButton(soundBtn);
 soundBtn.onclick=()=>{
  const on=toggleSound();
  syncSoundButton(soundBtn);
  if(!on&&isReducedMotion()&&!isSoundEnabled())toast("الصوت متوقّف لأن خيار تقليل الحركة مفعّل على جهازك.");
 };
 matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change",()=>syncSoundButton(soundBtn));
}
$("#open").onclick=$("#open-cover").onclick=run(()=>enter());$("#write").onclick=run(()=>enter(true));$("#home").onclick=$("#close-book").onclick=leave;$("#next").onclick=()=>step(1);$("#prev").onclick=()=>step(-1);$("#zoom-out").onclick=()=>zoom.set(null);$("#add").onclick=()=>jump(1,true);$("#edit").onclick=()=>begin(pageAt());$("#author").oninput=persist;
$("#index-btn").onclick=openIndexDialog;
$("#share-page").onclick=run(()=>shareCurrentPage());
$("#react-page").onclick=()=>openReactionDialog();
$("#my-pages").onclick=choosePage;
$("#cancel-edit").onclick=()=>{if(phone())zoom.set(null,()=>{parkEditor();paint();});else{parkEditor();paint();}};
$("#save-page").onclick=run(async()=>{
 const reader=$("#reader");reader.inert=true;
 try{
   await storePage(true);const pageId=editing.id;await refresh();
   editing=null;selected=null;if(returnDraftId===pageId)returnDraftId=null;forgetDraft(pageId);
   const savedIdx=indexOfPage(pageId);
   at=Math.max(firstIndex(),savedIdx);
   if(phone()){const idx=at;zoom.set(idx%2===0?"facing":"leaf",()=>paint());}else paint();
   playSaveChime();
   const savedPage=state.pages.find(p=>p.id===pageId);
   showSharePrompt(savedIdx>=2&&savedPage?{index:savedIdx,page:savedPage,pageNumber:savedIdx-1}:null);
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
const leaf=$("#leaf"),facing=$("#facing");
// Writing works on whichever page is being written (editPaper); the other page ignores taps meanwhile.
const writingOn=el=>!!editing&&el===editPaper();
let lastTap={id:null,time:0};
function paperDown(el,e){lastTouchedSide=el===facing?"facing":"leaf";if(e.target.closest(".corner-handle,.gift-envelope,.page-seal[data-can-react]")||e.button!==0||drag||turning)return;const r=el.getBoundingClientRect(),node=e.target.closest(".placed");let i=null;if(editing){i=editing.items.find(it=>it.id===node?.dataset.id);selection(i?.id||null);}drag={pointer:e.pointerId,i,node,r,startX:e.clientX,startY:e.clientY,x:i?.x,y:i?.y,moved:false};el.setPointerCapture(e.pointerId);}
leaf.onpointerdown=e=>{if(editing&&!writingOn(leaf))return;paperDown(leaf,e);};
const paperMove=e=>{if(!drag||drag.pointer!==e.pointerId)return;const {i,r,node}=drag,dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;if(Math.hypot(dx,dy)>5)drag.moved=true;if(i&&drag.moved){i.x=Math.max(6,Math.min(94,drag.x+100*dx/r.width));i.y=Math.max(7,Math.min(93,drag.y+100*dy/r.height));node.style.left=i.x+"%";node.style.top=i.y+"%";handles.position();}};
leaf.onpointermove=paperMove;
function paperUp(el,e){
 if(!drag||drag.pointer!==e.pointerId)return;
 const d=drag;drag=null;
 if(editing&&d.i){
  if(d.moved){lastTap={id:null,time:0};persist();return;}
  const now=performance.now();
  if(d.i.type==="text"&&lastTap.id===d.i.id&&now-lastTap.time<360){lastTap={id:null,time:0};editTextItem(d.i);return;}
  lastTap={id:d.i.id,time:now};persist();return;
 }
 lastTap={id:null,time:0};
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
leaf.onkeydown=facing.onkeydown=e=>{
 const n=e.target.closest(".placed");if(!n||!editing)return;
 const item=editing.items.find(x=>x.id===n.dataset.id);if(!item)return;
 selection(n.dataset.id);
 if(e.key==="Delete"||e.key==="Backspace"){if(item.type!=="gift"){e.preventDefault();deleteItem(item);}return;}
 if(e.key==="Enter"){if(item.type==="text"){e.preventDefault();editTextItem(item);}return;}
 const shifts={ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]};
 if(shifts[e.key]){e.preventDefault();item.x=Math.max(5,Math.min(95,item.x+shifts[e.key][0]));item.y=Math.max(5,Math.min(95,item.y+shifts[e.key][1]));persist();paint();editPaper().querySelector('[data-id="'+item.id+'"]')?.focus();}
};
document.addEventListener("keydown",e=>{if(!reading||e.defaultPrevented||e.target.closest("input,textarea,select,[contenteditable=true]")||$("#panel").open||e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();step(e.key==="ArrowLeft"?1:-1);}if(e.key==="Escape"&&zoom.side()&&!editing)zoom.set(null);});
let facingStart;
facing.onpointerdown=e=>{lastTouchedSide="facing";if(e.target.closest(".gift-envelope,.page-seal[data-can-react]"))return;if(writingOn(facing))return paperDown(facing,e);if(!editing&&!turning){facingStart=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);}};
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
