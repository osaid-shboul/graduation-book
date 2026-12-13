import {$,esc,dialog,close,run,cover,applyScene,sceneGradient,api as request,scopedURL,jpeg,toast,imageChooser,fontPicker} from "./book-ui.js";
import {numberAR,coverDesigns,sceneMaterials,scenePalette,namePlaces,foils,memoryStyles,photoSrc,reactions} from "./book-config.js";
import {renderMemory} from "./book-memory.js";
import {isReducedMotion} from "./perf.js";

const backgrounds=[["عاجي دافئ","#f4ece0"],["وردي غباري","#efdcd9"],["مريمية","#dfe5d6"],["ضباب أزرق","#dce5ea"],["لافندر","#e6e0ec"],["رملي ذهبي","#ecdcc0"],["فحمي","#2b2a2e"],["كحلي ليلي","#172440"],["عنّابي ملكي","#3a1620"]];
const fabrics=[["خمري","#692736"],["كحلي","#1f3047"],["زمردي","#1f4a3f"],["زيتي","#4a4f33"],["بنّي جملي","#7a5236"],["وردي غباري","#a9787a"],["بيج كتان","#bfae92"],["فحمي","#2c2a2e"],["أسود","#17161a"]];
const shortStyles={tape:"لزقة",frame:"برواز",polaroid:"بولارويد",print:"مطبوعة"};
const foilSwatch={gold:"linear-gradient(135deg,#8a6420,#f3dc98,#a97a2c)",silver:"linear-gradient(135deg,#7d8189,#f4f5f7,#9a9ea6)",rose:"linear-gradient(135deg,#9a5b4f,#f6cbbb,#b3735f)",ivory:"linear-gradient(135deg,#d9ccb2,#fffaf0,#e2d6bd)"};
const scenes=Object.entries(sceneMaterials),designs=Object.entries(coverDesigns);

const tabIcons={
 look:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
 memories:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19"/></svg>',
 pages:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
 gifts:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 3v18l2.5-1.5L9 21l3-1.5L15 21l2.5-1.5L20 21V3l-2.5 1.5L15 3l-3 1.5L9 3 6.5 4.5z"/><path d="M8 9h8M8 13h6"/></svg>'
};

const waIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.5-5.3A8.5 8.5 0 1 1 21 11.5z"/><path d="M9.5 9.2c.2-.5.5-.5.8-.5h.5c.2 0 .4.1.5.4l.7 1.6c.1.2.1.4 0 .6l-.4.5c-.1.1-.2.3-.1.5.4.8 1.1 1.5 1.9 1.9.2.1.4 0 .5-.1l.6-.4c.2-.1.4-.1.6 0l1.5.7c.3.1.4.3.4.5v.5c0 .3-.1.6-.5.8-.5.3-1.4.4-2.5 0-1.4-.5-3-1.7-4-3.3-.6-1-.8-2-.5-2.7z"/></svg>';
const copyIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const csvIcon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6m-3 3 3 3 3-3"/></svg>';

function whatsappThankUrl(guestName,bookTitle,amountText=""){
 const name=String(guestName||"").trim()||"صديقي";
 const title=String(bookTitle||"").trim()||"دفتر تخرّجي";
 const text=amountText
  ?`يسلموا إيديك يا ${name} على ذكراك الحلوة ونقوطك (${amountText}) في «${title}»، الله يبارك فيك ويفرّحني فيك يا رب 🎓🤍`
  :`يسلموا إيديك يا ${name} على كلمتك وذكراك الحلوة في «${title}»، أسعدتني كثير والله يوفقك يا رب 🎓🤍`;
 return "https://wa.me/?text="+encodeURIComponent(text);
}

async function copyText(text){
 if(navigator.clipboard?.writeText){
  try{await navigator.clipboard.writeText(text);return true;}catch{}
 }
 const ta=document.createElement("textarea");
 ta.value=text;ta.setAttribute("readonly","");ta.style.cssText="position:fixed;opacity:0;pointer-events:none";
 document.body.append(ta);ta.select();
 let ok=false;try{ok=document.execCommand("copy");}catch{}
 ta.remove();
 return ok;
}

function csvCell(value,isNum=false){
 let s=String(value??"");
 if(isNum)return /^\d+(\.\d+)?$/.test(s)?s:'""';
 if(/^[=+\-@\t\r]/.test(s))s="'"+s;
 return '"'+s.replace(/"/g,'""')+'"';
}

function isDarkHex(hex){
 const m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex||""));
 if(!m)return false;
 return parseInt(m[1],16)*.299+parseInt(m[2],16)*.587+parseInt(m[3],16)*.114<150;
}

function hexToHsl(hex){
 const m=/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex||""));
 if(!m)return {h:345,s:45,l:32};
 const r=parseInt(m[1],16)/255,g=parseInt(m[2],16)/255,b=parseInt(m[3],16)/255;
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;
 let h=0,s=0;
 if(d!==0){
  s=d/(1-Math.abs(2*l-1));
  h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
  h=Math.round(h*60);if(h<0)h+=360;
 }
 return {h,s:Math.round(s*100),l:Math.round(l*100)};
}

function hslToHex(h,s,l){
 h=((Number(h)%360)+360)%360;
 s=Math.max(0,Math.min(100,Number(s)))/100;
 l=Math.max(0,Math.min(100,Number(l)))/100;
 const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs(((h/60)%2)-1)),m=l-c/2;
 let r=0,g=0,b=0;
 if(h<60)[r,g,b]=[c,x,0];
 else if(h<120)[r,g,b]=[x,c,0];
 else if(h<180)[r,g,b]=[0,c,x];
 else if(h<240)[r,g,b]=[0,x,c];
 else if(h<300)[r,g,b]=[x,0,c];
 else [r,g,b]=[c,0,x];
 const hex=v=>Math.round((v+m)*255).toString(16).padStart(2,"0");
 return "#"+hex(r)+hex(g)+hex(b);
}

export function adminPanel(book,refresh,ownerKey=null,startTab="look",opts={}){
 const api=(path,data,blob=false)=>request(path,data,blob,book.slug,ownerKey);
 let draft={...book.settings}, pendingPhoto=null,photoURL="",photoName="";
 const topTabs=ownerKey===null
  ?[["look","شكل الدفتر"],["memories","ذكرياتي"],["pages","الصفحات"],["gifts","وصولات النقوط"]]
  :[["look","شكل الدفتر"],["memories","ذكرياتي"]];
 const banner=opts?.isNew
  ?'<div class="new-book-banner" id="new-book-banner" role="status"><span class="new-book-icon" aria-hidden="true">✦</span><p>مبروك دفترك الجديد! خصّص الغلاف، الاسم، الخلفية، النصوص، والنقوط خطوة بخطوة، أو أضف صورك من تبويب «ذكرياتي».</p><button type="button" class="new-book-close" aria-label="إخفاء الرسالة">×</button></div>'
  :'';
 const header=banner+'<div class="tabs admin-tabs" role="tablist" aria-label="أقسام إدارة الدفتر">'+topTabs.map(([k,label])=>'<button type="button" role="tab" data-tab="'+k+'" aria-selected="false">'+tabIcons[k]+'<span>'+label+'</span></button>').join("")+'</div><div id="tab"></div>';
 dialog("تخصيص "+book.settings.coverTitle,header,true);
 $("#new-book-banner .new-book-close")?.addEventListener("click",()=>$("#new-book-banner")?.remove());
 draft.memories=structuredClone(draft.memories||[]);
 $("#panel").addEventListener("close",()=>{generation++;if(photoURL)URL.revokeObjectURL(photoURL);},{once:true});

 function scrollModalTop(target){
  const dlg=$("#panel");
  if(!dlg)return;
  const behavior=isReducedMotion()?"auto":"smooth";
  if(target&&target.scrollIntoView)target.scrollIntoView({block:"nearest",behavior});
  else dlg.scrollTo({top:0,behavior});
 }

 function updatePreview(){
  if($("#mini-cover")){
   for(const example of document.querySelectorAll('#tab [data-sample="cover"] .font-example'))example.textContent=draft.coverCaption?.trim()||"دفتر تخرّجي";
   for(const example of document.querySelectorAll('#tab [data-sample="name"] .font-example'))example.textContent=draft.graduateName?.trim()||"اسم الخرّيج";
   const mini=$("#mini-name");
   if(mini){
    const shown=draft.graduateName?.trim()&&["landing","plate"].includes(draft.namePlace);
    mini.hidden=!shown;mini.textContent=draft.graduateName||"";mini.className="name-font-"+(draft.nameFont||"nastaliq");
   }
   for(const e of document.querySelectorAll("[data-design] .hardbook"))cover(e,{...draft,design:e.closest("[data-design]").dataset.design});
   cover($("#mini-cover"),draft);
   $("#mini-title").textContent=draft.title;
   $("#mini-intro").textContent=draft.intro;
   applyScene($("#mini-cover").closest(".mini-stage"),draft);
   const chip=$("#tab button[data-scene=plain]");
   if(chip)chip.style.setProperty("--scene-gradient",sceneGradient(draft.background));
  }
 }

 const openCustom={cloth:false,background:false};
 function swatches(key,colors){
  const cur=String(draft[key]||"").toLowerCase();
  const isPreset=colors.some(([,val])=>val.toLowerCase()===cur);
  const hsl=hexToHsl(cur);
  const sat=hsl.s>=16?hsl.s:(key==="cloth"?46:38);
  const light=Math.max(10,Math.min(94,hsl.l));
  const customDotBg=isPreset
   ?"conic-gradient(from 0deg,#9b3b4e,#c88b3a,#5a8559,#3c6c8e,#6e4c85,#9b3b4e)"
   :(key==="background"?sceneGradient(cur):cur);
  return '<div class="swatch-picker" data-picker="'+key+'"><div class="swatches" role="radiogroup" aria-label="'+(key==="cloth"?"لون القماش":"لون الخلفية")+'" data-group="'+key+'">'
   +colors.map(([name,val])=>'<button type="button" class="swatch" data-key="'+key+'" data-val="'+val+'" data-dark="'+isDarkHex(val)+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(cur===val.toLowerCase())+'" style="background:'+(key==="background"?sceneGradient(val):val)+'"></button>').join("")
   +'<button type="button" class="swatch-custom-btn" data-custom-toggle="'+key+'" aria-expanded="'+Boolean(openCustom[key])+'" aria-pressed="'+(!isPreset)+'"><span class="swatch-custom-dot" data-custom-dot style="background:'+customDotBg+'"></span><span>لون مخصّص</span></button>'
   +'</div>'
   +'<div class="custom-color-panel" data-custom-panel="'+key+'" data-sat="'+hsl.s+'" data-default-sat="'+sat+'" style="--ch:'+hsl.h+';--cs:'+sat+'%" '+(openCustom[key]?'':'hidden')+'>'
   +'<div class="custom-color-head"><span class="custom-color-preview" data-custom-preview style="background:'+esc(cur)+'"></span><span class="custom-color-title">خصّص اللون بسحب المؤشّر</span><bdi class="custom-color-hex" data-custom-hex>'+esc(cur)+'</bdi></div>'
   +'<label class="hsl-row"><span>الدرجة</span><input type="range" dir="ltr" class="hsl-slider hsl-hue" data-hsl="h" min="0" max="360" step="1" value="'+hsl.h+'" aria-label="درجة اللون"></label>'
   +'<label class="hsl-row"><span>السطوع</span><input type="range" dir="ltr" class="hsl-slider hsl-light" data-hsl="l" min="10" max="94" step="1" value="'+light+'" aria-label="سطوع اللون"></label>'
   +'</div></div>';
 }

 const designCard=([val,name])=>'<button type="button" data-design="'+val+'" aria-pressed="'+(draft.design===val)+'"><span class="bound-volume"><span class="binding-depth" aria-hidden="true"></span><span class="book-ribbon" aria-hidden="true"></span><span class="hardbook" aria-hidden="true"></span></span><span>'+name+'</span></button>';
 let expanded=false;
 function tones(){
  const selectedTone=draft.sceneTones?.[draft.scene]??0;
  return '<div class="swatches scene-tones">'+scenePalette(draft).map(([name,color],i)=>'<button type="button" class="swatch" data-tone="'+i+'" data-dark="'+isDarkHex(color)+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(selectedTone===i)+'" style="background:'+color+'"></button>').join("")+'</div>';
 }
 function chips(field,options,extra=()=>""){return '<div class="choice-chips" role="radiogroup">'+Object.entries(options).map(([k,v])=>'<label class="choice-chip"><input type="radio" name="'+field+'" data-field="'+field+'" value="'+k+'" '+((draft[field]||"")===k?"checked":"")+'>'+extra(k)+'<span>'+v+'</span></label>').join("")+'</div>';}
 let section="cover";
 const sections=[["cover","الغلاف"],["writing","الكتابة والاسم"],["scene","الخلفية"],["words","النصوص"],["gifts","النقوط"]];
 const visited=new Set([section]);

 function fontDrop(field,selected,sample,legend){
  return '<details class="font-drop"><summary><span class="fd-label">'+legend+'</span><span class="font-example fd-current" data-font="'+selected+'">'+esc(sample)+'</span><span class="fd-change">غيّر الخط</span></summary>'+fontPicker(field,selected,sample,legend)+'</details>';
 }
 const card=(title,hint,body)=>'<section class="look-card"><h3>'+title+'</h3>'+(hint?'<p class="look-hint">'+hint+'</p>':'')+body+'</section>';
 const range=(field,min,max,value,label)=>'<label class="range-row"><span>'+label+'</span><input type="range" data-field="'+field+'" min="'+min+'" max="'+max+'" step="0.5" value="'+value+'"></label>';

 function look(){
  visited.add(section);
  const featured=new Set(["full","fullFrame","leather","linenFoil","linenMount","printBoard",draft.design]);
  const panes={
   cover:card("تصميم الغلاف","",'<div class="cover-catalog">'+designs.filter(([k])=>featured.has(k)).map(designCard).join("")+'</div><details id="more-covers" '+(expanded?'open':'')+'><summary>باقي التصاميم</summary><div class="cover-catalog">'+designs.filter(([k])=>!featured.has(k)).map(designCard).join("")+'</div></details>')
    +card("صورة الغلاف","",imageChooser("photo","اختَر صورة الغلاف",photoName))
    +card("لون القماش","",swatches("cloth",fabrics))
    +card("لون الختم","لون الكتابة الذهبية اللامعة على الغلاف.",chips("foil",foils,k=>'<i class="foil-dot" style="background:'+foilSwatch[k]+'"></i>')),
   writing:card("عبارة الغلاف","اختيارية، بتنكتب على الغلاف نفسه.",'<input data-field="coverCaption" maxlength="50" aria-label="عبارة الغلاف" placeholder="مثلاً: دفعة ٢٠٢٦" value="'+esc(draft.coverCaption)+'"><div data-sample="cover">'+fontDrop("coverFont",draft.coverFont||"naskh",draft.coverCaption||"دفتر تخرّجي","الخط")+'</div>'+range("coverSize",5,11,draft.coverSize,"الحجم"))
    +card("اسم صاحب الدفتر","",'<input data-field="graduateName" maxlength="50" aria-label="اسم صاحب الدفتر" placeholder="مثلاً أُسيد الشبول" value="'+esc(draft.graduateName)+'"><p class="sub-label">وين يطلع؟</p>'+chips("namePlace",namePlaces)+'<div data-sample="name">'+fontDrop("nameFont",draft.nameFont||"nastaliq",draft.graduateName||"اسم الخرّيج","الخط")+'</div>'+range("nameSize",4,11,draft.nameSize||6,"الحجم"))
    +card("اسم الدفتر","بيطلع بأعلى الصفحة وبأول صفحة داخل الدفتر.",'<input data-field="coverTitle" maxlength="35" aria-label="اسم الدفتر" value="'+esc(draft.coverTitle)+'">'),
   scene:card("خلفية الصفحة","",'<div class="scene-catalog">'+scenes.map(([val,name])=>'<button type="button" data-scene="'+val+'" aria-pressed="'+((draft.scene||"plain")===val)+'"><span class="scene-thumb" aria-hidden="true"></span>'+name+'</button>').join("")+'</div>')
    +card("تدرّج لوني","اختار لون، والخلفية بتصير تدرّج ناعم منه.",swatches("background",backgrounds))
    +card("لون جملة الترحيب","",tones()),
   words:card("الصفحة الرئيسية","",'<label>العنوان<input data-field="title" maxlength="64" value="'+esc(draft.title)+'"></label><label>فقرة الترحيب<textarea data-field="intro" rows="3" maxlength="350">'+esc(draft.intro)+'</textarea></label>')
    +card("الإهداء داخل الدفتر","إذا تركته فاضي، بتطلع فقرة الترحيب مكانه.",'<textarea data-field="dedication" rows="3" maxlength="350" aria-label="نص الإهداء">'+esc(draft.dedication||"")+'</textarea>'),
   gifts:card("النقوط","",'<label class="gift-switch"><input type="checkbox" id="gift-enabled" role="switch" '+(draft.giftsEnabled!==false?"checked":"")+'>استقبال النقوط عبر كليك</label><p class="look-hint">لما تطفّي النقوط، بقدر الضيف يزيّن صفحته بمبلغ أو صور العملات.</p><div id="alias-label" '+(draft.giftsEnabled===false?"hidden":"")+'><label>اسم كليك لاستقبال النقوط<input data-field="alias" maxlength="70" value="'+esc(draft.alias)+'" placeholder="اسمك المستعار على كليك"></label>'
    +'<div class="receipt-name-box"><label for="receipt-names"><span class="receipt-name-title"><span>اسمك مثل ما بيطلع على وصل كليك</span><span class="receipt-req-badge">مهم للتحقق</span></span><textarea id="receipt-names" rows="3" maxlength="250" placeholder="كل اسم بسطر، مثلاً:&#10;OSAID ALSHBOUL&#10;أسيد الشبول">'+esc((draft.receiptNames||[]).join("\n"))+'</textarea></label>'
    +'<p class="receipt-name-note"><strong>مهم جدًا:</strong> أي وصل كليك اسم المستفيد فيه ما بطابق الاسم أو اسم كليك المدخل هون رح ينرفض تلقائيًا وما رح يظهر بالدفتر ولا بقائمة الوصولات أصلاً. اكتب اسمك بالعربي والإنجليزي إذا البنك بطلعه بالطريقتين (كل اسم بسطر، وما بتظهر للزوّار).</p></div>'
    +'<label class="gift-switch"><input type="checkbox" id="auto-approve" role="switch" '+(draft.autoApprove!==false?"checked":"")+'>اعتمد النقوط تلقائيًا لما الوصل واضح</label><p class="look-hint">بعد مطابقة اسمك على الوصل، بينعتمد النقوط لحاله إذا المبلغ ورقم العملية واضحين؛ وإذا مش واضحين بيوصلك للمراجعة.</p></div>'
    +'<label class="gift-switch"><input type="checkbox" id="gift-envelope" role="switch" '+(draft.giftEnvelope!==false?"checked":"")+'>إظهار النقوط داخل ظرف تخرّج ينفتح باللمس</label><p class="look-hint">بتظهر هدية النقوط كظرف مختوم ينفتح بالضغط عليه لتظهر العملات بتأثير لطيف.</p>')
  };

  const nav='<nav class="look-nav" aria-label="أقسام شكل الدفتر">'+sections.map(([k,v],i)=>'<button type="button" data-section="'+k+'" aria-pressed="'+(k===section)+'" class="'+(visited.has(k)&&k!==section?'is-visited':'')+'"><span class="step-num">'+numberAR(i+1)+'</span><span class="step-label">'+v+'</span><span class="step-check" aria-hidden="true">✓</span></button>').join("")+'</nav>';
  const stepBar='<div class="look-step-bar" id="look-step-bar" aria-live="polite"><div class="look-step-text" id="look-step-text"></div><div class="look-step-track" aria-hidden="true"><span class="look-step-fill" id="look-step-fill"></span></div></div>';
  const stickyActions='<div class="dialog-actions sticky-actions look-actions"><div class="save-actions"><button type="button" id="save-settings" class="primary">احفظ التغييرات</button><button type="button" id="discard" class="soft">إلغاء</button></div><div class="step-nav-actions"><button type="button" id="look-prev" class="soft step-prev"><span aria-hidden="true">→</span><span>السابق</span></button><button type="button" id="look-next" class="step-next"><span id="look-next-label"></span><span aria-hidden="true">←</span></button></div></div>';

  $("#tab").innerHTML=nav+'<div class="customize-grid"><div class="look-panes">'+stepBar+sections.map(([k])=>'<div class="look-pane" data-pane="'+k+'" '+(k===section?'':'hidden')+'>'+panes[k]+'</div>').join("")+'</div><div class="mini-stage"><span class="bound-volume"><span class="binding-depth" aria-hidden="true"></span><span class="book-ribbon" aria-hidden="true"></span><span id="mini-cover" class="hardbook"></span></span><div class="preview-copy"><p id="mini-name" hidden></p><p id="mini-title"></p><small id="mini-intro"></small></div></div></div>'+stickyActions;

  function syncSectionUI(){
   visited.add(section);
   const idx=Math.max(0,sections.findIndex(([k])=>k===section));
   const [,curLabel]=sections[idx];
   $("#tab").querySelectorAll("[data-section]").forEach(btn=>{
    const key=btn.dataset.section;
    const active=key===section;
    btn.setAttribute("aria-pressed",String(active));
    btn.classList.toggle("is-visited",visited.has(key)&&!active);
   });
   $("#tab").querySelectorAll("[data-pane]").forEach(p=>{p.hidden=p.dataset.pane!==section;});
   const stepText=$("#look-step-text");
   if(stepText){
    stepText.textContent=idx<sections.length-1
     ?"القسم "+numberAR(idx+1)+" من "+numberAR(sections.length)+": "+curLabel+" · خصّص باقي الأقسام من الأعلى أو عبر زر التالي"
     :"القسم "+numberAR(idx+1)+" من "+numberAR(sections.length)+": "+curLabel+" · الخطوة الأخيرة هنا، وبعدها تقدر تضيف صورك من تبويب «ذكرياتي»";
   }
   const fill=$("#look-step-fill");
   if(fill)fill.style.width=((idx+1)/sections.length*100)+"%";
   const prevBtn=$("#look-prev"),nextLabel=$("#look-next-label");
   if(prevBtn)prevBtn.hidden=idx===0;
   if(nextLabel)nextLabel.textContent=idx<sections.length-1?"التالي: "+sections[idx+1][1]:"التالي: أضف ذكرياتك";
  }

  syncSectionUI();

  $("#tab").querySelectorAll("[data-section]").forEach(b=>b.onclick=()=>{
   section=b.dataset.section;
   syncSectionUI();
  });
  $("#look-prev").onclick=()=>{
   const idx=sections.findIndex(([k])=>k===section);
   if(idx>0){
    section=sections[idx-1][0];
    syncSectionUI();
    scrollModalTop($("#tab .look-nav"));
   }
  };
  $("#look-next").onclick=run(async()=>{
   const idx=sections.findIndex(([k])=>k===section);
   if(idx<sections.length-1){
    section=sections[idx+1][0];
    syncSectionUI();
    scrollModalTop($("#tab .look-nav"));
   }else{
    await tab("memories");
    scrollModalTop();
   }
  });

  $("#tab").querySelectorAll(".font-drop input[type=radio]").forEach(r=>r.addEventListener("change",()=>{const d=r.closest(".font-drop");d.querySelector(".fd-current").dataset.font=r.value;d.open=false;}));
  $("#more-covers").ontoggle=e=>{if(e.target.isConnected)expanded=e.target.open;};
  updatePreview();
  $("#tab").querySelectorAll("button[data-scene]").forEach(b=>b.onclick=()=>{draft.scene=b.dataset.scene;look();});
  $("#tab").querySelectorAll("[data-design]").forEach(b=>b.onclick=()=>{draft.design=b.dataset.design;look();});
  $("#tab").querySelectorAll("[data-key]").forEach(b=>b.onclick=()=>{
   const key=b.dataset.key;
   draft[key]=b.dataset.val;
   if(key==="background")draft.scene="plain";
   openCustom[key]=false;
   look();
  });

  $("#tab").querySelectorAll("[data-custom-toggle]").forEach(btn=>{
   btn.onclick=()=>{
    const key=btn.dataset.customToggle;
    openCustom[key]=!openCustom[key];
    btn.setAttribute("aria-expanded",String(openCustom[key]));
    const panel=$('#tab [data-custom-panel="'+key+'"]');
    if(panel)panel.hidden=!openCustom[key];
   };
  });

  $("#tab").querySelectorAll("[data-custom-panel]").forEach(panel=>{
   const key=panel.dataset.customPanel;
   const picker=panel.closest("[data-picker]");
   const hueInput=panel.querySelector('[data-hsl="h"]');
   const lightInput=panel.querySelector('[data-hsl="l"]');
   const previewDot=panel.querySelector("[data-custom-preview]");
   const hexOut=panel.querySelector("[data-custom-hex]");
   const toggleBtn=picker?.querySelector("[data-custom-toggle]");
   const toggleDot=toggleBtn?.querySelector("[data-custom-dot]");

   function applyCustom(changed){
    let sat=Number(panel.dataset.sat);
    const defaultSat=Number(panel.dataset.defaultSat)||(key==="cloth"?46:38);
    if(changed==="h"&&sat<18){sat=defaultSat;panel.dataset.sat=String(sat);}
    const h=Number(hueInput.value),l=Number(lightInput.value);
    const color=hslToHex(h,sat,l);
    draft[key]=color;
    panel.style.setProperty("--ch",String(h));
    panel.style.setProperty("--cs",sat+"%");
    if(previewDot)previewDot.style.background=color;
    if(hexOut)hexOut.textContent=color;
    if(toggleDot)toggleDot.style.background=key==="background"?sceneGradient(color):color;
    let matchedPreset=false;
    picker?.querySelectorAll("[data-key]").forEach(sw=>{
     const match=sw.dataset.val.toLowerCase()===color;
     if(match)matchedPreset=true;
     sw.setAttribute("aria-pressed",String(match));
    });
    if(toggleBtn)toggleBtn.setAttribute("aria-pressed",String(!matchedPreset));
    if(key==="background"){
     draft.scene="plain";
     $("#tab").querySelectorAll("button[data-scene]").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.scene==="plain")));
     const box=$("#tab .scene-tones");
     if(box){
      const palette=scenePalette(draft);
      box.querySelectorAll("button").forEach((btn,i)=>{
       if(!palette[i])return;
       btn.title=btn.ariaLabel=palette[i][0];
       btn.style.background=palette[i][1];
       btn.dataset.dark=String(isDarkHex(palette[i][1]));
       btn.setAttribute("aria-pressed",String(i===(draft.sceneTones?.plain??0)));
      });
     }
    }
    updatePreview();
   }

   hueInput.oninput=()=>applyCustom("h");
   lightInput.oninput=()=>applyCustom("l");
  });

  $("#tab").querySelectorAll("[data-field]").forEach(b=>b.oninput=()=>{draft[b.dataset.field]=b.type==="range"?Number(b.value):b.value;updatePreview();});
  $("#tab").querySelectorAll("[data-sample] input[type=radio]").forEach(b=>b.onchange=()=>{draft[b.dataset.field]=b.value;updatePreview();});
  $("#gift-enabled").onchange=e=>{draft.giftsEnabled=e.target.checked;$("#alias-label").hidden=!e.target.checked;};
  $("#receipt-names").oninput=e=>{draft.receiptNames=e.target.value.split("\n").map(v=>v.trim()).filter(Boolean).slice(0,4);};
  $("#auto-approve").onchange=e=>{draft.autoApprove=e.target.checked;};
  $("#gift-envelope").onchange=e=>{draft.giftEnvelope=e.target.checked;};
  $("#tab").querySelectorAll("[data-tone]").forEach(b=>b.onclick=()=>{draft.sceneTones={...draft.sceneTones,[draft.scene]:Number(b.dataset.tone)};look();});
  $("#photo").onchange=run(async e=>{const file=e.target.files[0];if(!file)return;pendingPhoto=await jpeg(file);photoName=file.name;$("#photo-name").textContent=photoName;if(photoURL)URL.revokeObjectURL(photoURL);photoURL=URL.createObjectURL(pendingPhoto);draft.photo=photoURL;updatePreview();});
  $("#discard").onclick=close;$("#save-settings").onclick=run(saveSettings);
 }

 async function saveSettings(){
  if(!draft.title.trim()||!draft.coverTitle.trim())throw Error("أدخل عنوان الرئيسية واسم الدفتر.");
  if(pendingPhoto){draft.photo=(await api("cover",pendingPhoto,true)).url;pendingPhoto=null;}
  await api("settings",draft);await refresh();close();toast("انحفظ تصميم الدفتر.");
 }

 let currentMemory=0;
 function memoryCard(m,i,list){
  const thumbs=m.photos.map((p,j)=>'<div class="memory-thumb" data-photo="'+j+'"><span class="thumb" style="background-image:url(&quot;'+esc(photoSrc(p.url,320))+'&quot;)"></span><div class="style-chips">'+Object.keys(memoryStyles).map(k=>'<button type="button" data-style="'+k+'" title="'+memoryStyles[k]+'" aria-pressed="'+(p.style===k)+'">'+shortStyles[k]+'</button>').join("")+'</div>'+(p.style==="polaroid"?'<input data-caption maxlength="40" placeholder="كلمة تحت الصورة" value="'+esc(p.caption||"")+'">':'')+'<button type="button" class="remove" data-remove>شيل الصورة</button></div>').join("");
  return '<section class="memory-card" data-memory="'+i+'" aria-current="'+(i===currentMemory)+'"><header><strong>صفحة ذكرى '+numberAR(i+1)+'</strong><span class="tools"><button type="button" data-move="-1" aria-label="انقلها لقدّام" '+(i?'':'disabled')+'>↑</button><button type="button" data-move="1" aria-label="انقلها لورا" '+(i<list.length-1?'':'disabled')+'>↓</button><button type="button" data-drop aria-label="احذف صفحة الذكرى">✕</button></span></header>'+
   '<label>مقولة أو كلمة<textarea data-quote maxlength="300" rows="2" placeholder="مثلاً: «تعبنا، سهرنا، وضحكنا… وهي آخرتها حلوة»">'+esc(m.quote)+'</textarea></label>'+
   '<details class="quote-font"><summary>خط المقولة</summary>'+fontPicker("quoteFont",m.quoteFont||"naskh",m.quote?.slice(0,18)||"ذكرياتي","خط المقولة",true,"quote-font-"+i)+'</details>'+
   '<div class="memory-thumbs">'+thumbs+'</div>'+(m.photos.length<4?imageChooser("memory-photo-"+i,"أضف صورة (لحد ٤)"):'')+'</section>';
 }
 function memoryPreview(){
  const box=$("#memory-preview");if(!box)return;const m=draft.memories[currentMemory];
  if(m)renderMemory(box,m,"");else box.innerHTML='<div class="dedication"><strong>ذكرياتي</strong><small>أضف صفحة ذكرى لتشوف شكلها هون.</small></div>';
 }
 function memories(){
  const list=draft.memories;currentMemory=Math.max(0,Math.min(currentMemory,list.length-1));
  $("#tab").innerHTML='<label class="memory-switch"><input type="checkbox" id="memories-on" '+(draft.memoriesEnabled!==false?"checked":"")+'>أظهر صفحات ذكرياتي بالدفتر</label><small>صفحات الذكريات بتطلع بعد الإهداء وقبل صفحات الزوّار. لما تطفّيها بتختفي من الدفتر بس ما بتنمسح.</small><div class="memory-editor"><div class="memory-list">'+list.map((m,i)=>memoryCard(m,i,list)).join("")+'<button type="button" class="soft" id="add-memory" '+(list.length>=12?'disabled':'')+'>＋ أضف صفحة ذكرى</button></div><div class="memory-preview"><div class="paper" id="memory-preview"></div><small>معاينة صفحة الذكرى</small></div></div><div class="dialog-actions sticky-actions"><button type="button" id="save-settings" class="primary">احفظ التغييرات</button><button type="button" id="discard" class="soft">إلغاء</button></div>';
  memoryPreview();
  $("#memories-on").onchange=e=>{draft.memoriesEnabled=e.target.checked;};
  $("#add-memory").onclick=()=>{list.push({id:crypto.randomUUID(),quote:"",quoteFont:"naskh",photos:[]});currentMemory=list.length-1;memories();$('[data-memory="'+currentMemory+'"] textarea')?.focus();};
  for(const card of $("#tab").querySelectorAll("[data-memory]")){
   const i=Number(card.dataset.memory),m=list[i];
   card.addEventListener("focusin",()=>{if(currentMemory===i)return;currentMemory=i;$("#tab").querySelectorAll("[data-memory]").forEach(c=>c.setAttribute("aria-current",c===card));memoryPreview();});
   card.addEventListener("pointerdown",()=>{if(currentMemory===i)return;currentMemory=i;$("#tab").querySelectorAll("[data-memory]").forEach(c=>c.setAttribute("aria-current",c===card));memoryPreview();});
   card.querySelectorAll("[data-move]").forEach(b=>b.onclick=()=>{const j=i+Number(b.dataset.move);[list[i],list[j]]=[list[j],list[i]];currentMemory=j;memories();});
   card.querySelector("[data-drop]").onclick=()=>{list.splice(i,1);memories();};
   card.querySelector("[data-quote]").oninput=e=>{m.quote=e.target.value;memoryPreview();};
   card.querySelectorAll(".quote-font input").forEach(r=>r.onchange=()=>{m.quoteFont=r.value;memoryPreview();});
   card.querySelectorAll("[data-photo]").forEach(t=>{
    const p=m.photos[Number(t.dataset.photo)];
    t.querySelectorAll("[data-style]").forEach(b=>b.onclick=()=>{p.style=b.dataset.style;memories();});
    t.querySelector("[data-remove]").onclick=()=>{m.photos.splice(Number(t.dataset.photo),1);memories();};
    const cap=t.querySelector("[data-caption]");if(cap)cap.oninput=()=>{p.caption=cap.value;memoryPreview();};
   });
   const chooser=card.querySelector("#memory-photo-"+i);
   if(chooser)chooser.onchange=run(async e=>{const file=e.target.files[0];if(!file)return;$("#memory-photo-"+i+"-name").textContent="جارٍ رفع الصورة…";const blob=await jpeg(file);const {url}=await api("cover",blob,true);m.photos.push({url,style:"tape",caption:""});currentMemory=i;memories();});
  }
  $("#discard").onclick=close;$("#save-settings").onclick=run(saveSettings);
 }

 const status={approved:"معتمد",pending:"بانتظار المراجعة",rejected:"مرفوض"};
 let generation=0,showTrash=false;
 async function tab(which){
  const version=++generation;
  document.querySelectorAll("[data-tab]").forEach(b=>{
   const active=b.dataset.tab===which;
   b.classList.toggle("active",active);
   b.setAttribute("aria-selected",String(active));
  });
  if(which==="look"){look();return;}
  if(which==="memories"){memories();return;}
  $("#tab").textContent="جارٍ التحميل…";const data=await api("admin");if(generation!==version||!$("#panel").open||!$("#tab"))return;
  if(which==="pages"){
   const pageRow=p=>{
    const preview=p.excerpt?'<small>'+esc(p.excerpt)+'</small>':'';
    const pageStatus=p.deleted?"محذوفة":p.hidden?"مخفية":p.published?"منشورة":"مسودة";
    const rx=p.reaction?.icon&&reactions[p.reaction.icon];
    const sealTitle=rx?(rx.label+(p.reaction.note?" — "+p.reaction.note:"")):"";
    const seal=rx?'<span class="seal-pill" title="'+esc(sealTitle)+'"><i aria-hidden="true">'+esc(rx.symbol)+'</i> مختومة</span>':'';
    const waLink=!p.deleted&&p.published
     ?'<a class="soft wa-btn" target="_blank" rel="noopener noreferrer" href="'+esc(whatsappThankUrl(p.name,book.settings.coverTitle))+'">'+waIcon+'شكر واتساب</a>'
     :'';
    const actions=p.deleted?'<button type="button" class="soft" data-act="restore">استرجع الصفحة</button>':
     waLink+(p.published?'<button type="button" class="soft" data-act="moderate">'+(p.hidden?'أظهر الصفحة':'أخفِ الصفحة')+'</button>':'')+'<button type="button" class="plain danger" data-act="delete">احذف الصفحة</button>';
    return '<section class="manage-page" data-page="'+p.id+'"><div><strong>'+esc(p.name)+'</strong><span>'+pageStatus+'</span>'+seal+preview+'</div><div class="page-actions">'+actions+'</div></section>';
   };
   const active=data.pages.filter(p=>!p.deleted),removed=data.pages.filter(p=>p.deleted);
   $("#tab").innerHTML=(active.map(pageRow).join("")||'<p>لسّه ما في صفحات بهالدفتر.</p>')+
    (removed.length?'<details class="trash" '+(showTrash?'open':'')+'><summary>الصفحات المحذوفة ('+numberAR(removed.length)+')</summary>'+removed.map(pageRow).join("")+'</details>':'');
   $("#tab").querySelectorAll("[data-act]").forEach(b=>b.onclick=run(async()=>{
    const row=b.closest("[data-page]"),p=data.pages.find(x=>x.id===row.dataset.page),action=b.dataset.act;
    showTrash=$(".trash")?.open||false;
    if(action==="delete"){
     const actions=row.querySelector(".page-actions");
     actions.innerHTML='<span>تحذف هالصفحة من الدفتر؟</span><button type="button" class="primary" data-confirm>نعم، احذفها</button><button type="button" class="soft" data-keep>تراجع</button>';
     actions.querySelector("[data-keep]").onclick=run(()=>tab(which));
     actions.querySelector("[data-confirm]").onclick=run(async()=>{await api("delete",{id:p.id});await refresh();await tab(which);toast("انحذفت الصفحة.");});return;
    }
    await api(action,{id:p.id,hidden:!p.hidden});await refresh();await tab(which);
   }));return;
  }

  const jd=f=>numberAR(+(f/1000).toFixed(3))+" د.أ";
  const toFils=v=>{const t=String(v||"").trim().replace(/[٠-٩]/g,c=>String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[٫,]/,".");if(!/^\d+(\.\d{1,3})?$/.test(t))throw Error("أدخل قيمة صحيحة لحدّ ثلاثة منازل عشرية.");return Math.round(Number(t)*1000);};
  const myNames=(draft.receiptNames||[]).filter(Boolean);
  const myAlias=(draft.alias||"").trim();
  const facts=g=>'<ul class="gift-facts">'+
   '<li><span>الاسم على الوصل</span>'+(g.receiptName?'<b class="ok">مطابق ✓ <bdi>'+esc(g.receiptName)+'</bdi></b>':myNames.length?'<b class="warn">ما انقرأ أو مش مطابق</b>':'<b class="warn">ما في اسم بالإعدادات تنقارن فيه</b>')+'</li>'+
   '<li><span>المبلغ بالوصل</span>'+(g.receiptFils?'<b>'+jd(g.receiptFils)+'</b>':'<b class="warn">ما انقرأ</b>')+'</li>'+
   '<li><span>رقم العملية</span>'+(g.refKey||g.confirmed?'<b><bdi>'+esc(g.confirmed||g.refKey)+'</bdi></b>':'<b class="warn">ما انقرأ</b>')+'</li>'+
   (g.receiptDate?'<li><span>التاريخ</span><b>'+esc(g.receiptDate)+'</b></li>':'')+'</ul>';
  const receipt=g=>'<details><summary>عرض صورة الوصل</summary><img loading="lazy" decoding="async" src="'+esc(scopedURL("image/receipt/"+g.page,book.slug).href)+'" alt="وصل التحويل"></details>';
  const order={pending:0,approved:1,rejected:2};
  const gifts=[...data.gifts].sort((a,b)=>order[a.status]-order[b.status]);
  const approvedGifts=gifts.filter(g=>g.status==="approved");
  const pendingCount=gifts.filter(g=>g.status==="pending").length,total=approvedGifts.reduce((t,g)=>t+(g.fils||0),0);

  const thankedKey="grad-thanked:"+book.slug;
  const readThanked=()=>{
   try{
    const raw=localStorage.getItem(thankedKey);
    const parsed=raw?JSON.parse(raw):[];
    return new Set(Array.isArray(parsed)?parsed.map(String):[]);
   }catch{return new Set();}
  };
  const writeThanked=set=>{
   try{localStorage.setItem(thankedKey,JSON.stringify([...set]));}catch{}
  };
  const thanked=readThanked();
  const thankedCount=()=>approvedGifts.filter(g=>thanked.has(String(g.page))).length;
  const thankedText=()=>"تم شكر "+numberAR(thankedCount())+" من "+numberAR(approvedGifts.length);

  const nameCard=myNames.length
   ?'<div class="cliq-name-card"'+(data.giftsEnabled===false?' hidden':'')+'><div class="cliq-name-card-head"><strong>التحقق التلقائي من اسم المستفيد على الوصل</strong><button type="button" class="soft gift-tip-go" data-gift-settings>تعديل الاسم</button></div><div class="cliq-name-chips">'+myNames.map(n=>'<bdi>'+esc(n)+'</bdi>').join("")+(myAlias?'<bdi class="is-alias">كليك: '+esc(myAlias)+'</bdi>':'')+'</div><p>أي وصل كليك اسم المستفيد فيه غير مطابق للاسم أو اسم كليك المدخل هون بينرفض تلقائيًا وما بيظهر بالدفتر ولا بهالقائمة أصلاً.</p></div>'
   :'<div class="cliq-name-card is-missing"'+(data.giftsEnabled===false?' hidden':'')+'><div class="cliq-name-card-head"><strong>تنبيه: أضف اسمك مثل ما بيطلع على وصل كليك</strong><button type="button" class="primary gift-tip-go" data-gift-settings>أضف اسمك هلّأ</button></div><p>أي وصل كليك اسم المستفيد فيه ما بطابق الاسم أو اسم كليك المدخل بالإعدادات بينرفض تلقائيًا وما بيظهر بالدفتر ولا بهالقائمة أصلاً. أضف اسمك بالعربي والإنجليزي من «شكل الدفتر» ← «النقوط».</p></div>';

  const autoTip=draft.autoApprove===false?'<p class="look-hint gift-tip">الاعتماد التلقائي مطفّى، فكل وصل مطابق لاسمك بيستنى موافقتك هون.</p>':'';
  const refTip=pendingCount?'<p class="look-hint gift-tip">رقم العملية هو الرقم المرجعي للتحويل المكتوب على الوصل (Reference). بنحفظه عشان نفس التحويل ما ينحسب لصفحتين. إذا ما انقرأ، افتح صورة الوصل وانسخه منها.</p>':'';
  const ledgerBar=approvedGifts.length
   ?'<div class="gift-ledger-bar" aria-label="كشف النقوط الخاص"><div class="gift-ledger-head"><strong>كشف النقوط الخاص</strong><small>خاص بك لتنظيم الشكر وتوثيق النقوط المعتمد</small></div><div class="gift-ledger-actions"><button type="button" id="copy-ledger" class="soft">'+copyIcon+'<span>نسخ قائمة الشكر</span></button><button type="button" id="export-ledger-csv" class="soft">'+csvIcon+'<span>تصدير Excel (CSV)</span></button></div></div>'
   :'';
  const thankedAll=approvedGifts.length>0&&thankedCount()===approvedGifts.length;

  $("#tab").innerHTML=nameCard+(gifts.length?'<p class="gift-summary">'+(pendingCount?'<b>'+numberAR(pendingCount)+'</b> بانتظار موافقتك · ':'')+'مجموع المعتمد <b>'+jd(total)+'</b>'+(approvedGifts.length?' · <span id="thanked-progress" class="thanked-progress'+(thankedAll?' is-complete':'')+'" aria-live="polite">'+thankedText()+'</span>':'')+'</p>'+ledgerBar+autoTip+refTip:'')+(gifts.map(g=>{
   const isApproved=g.status==="approved";
   const isThanked=isApproved&&thanked.has(String(g.page));
   const thanksRow=isApproved
    ?'<div class="gift-thanks-row"><a class="soft wa-btn" target="_blank" rel="noopener noreferrer" href="'+esc(whatsappThankUrl(g.name,book.settings.coverTitle,g.fils?jd(g.fils):""))+'">'+waIcon+'<span>شكر عبر واتساب</span></a><button type="button" class="thanked-btn" data-thanked aria-pressed="'+isThanked+'"><span class="thanked-check" aria-hidden="true">✓</span><span>تم شكره ✓</span></button></div>'
    :'';
   return '<section class="admin-row gift-row'+(isThanked?' is-thanked':'')+'" data-gift="'+g.page+'"><div class="gift-head"><strong>'+esc(g.name)+'</strong><span class="gift-status '+g.status+'">'+status[g.status]+(g.status==="approved"&&g.auto?' · تلقائي':'')+'</span>'+(isApproved&&g.fils?'<b class="gift-amount">'+jd(g.fils)+'</b>':'')+'</div>'+facts(g)+receipt(g)+thanksRow+
    (g.status==="pending"?'<div class="gift-decide"><label>المبلغ الواصل بالدينار<input data-amount inputmode="decimal" placeholder="0.500" value="'+(g.receiptFils?(g.receiptFils/1000):"")+'"></label><label>رقم العملية<input data-ref dir="ltr" placeholder="Reference من صورة الوصل" value="'+esc(g.refKey||g.reference||"")+'"></label><div class="dialog-actions"><button type="button" data-review="approved" class="primary">وافق على النقوط</button><button type="button" data-review="rejected" class="soft">ارفض</button></div></div>'
     :data.canEdit?'<details class="gift-edit"><summary>تعديل (أدمن)</summary><label>المبلغ بالدينار<input data-amount inputmode="decimal" value="'+(g.fils?(g.fils/1000):g.receiptFils?(g.receiptFils/1000):"")+'"></label><label>رقم العملية<input data-ref dir="ltr" value="'+esc(g.confirmed||g.refKey||g.reference||"")+'"></label><div class="dialog-actions"><button type="button" data-edit="approved" class="primary">احفظ كمعتمد</button><button type="button" data-edit="pending" class="soft">رجّعه للمراجعة</button><button type="button" data-edit="rejected" class="soft">ارفضه</button></div></details>':'')+
    '</section>';
  }).join("")||'<p class="gift-empty">لسّا ما وصلتك وصولات نقوط.</p>'+(data.giftsEnabled!==false?autoTip:""));

  const panel=$("#tab");
  panel.querySelector("#copy-ledger")?.addEventListener("click",run(async()=>{
   const title=(book.settings.coverTitle||"دفتر تخرّجي").trim();
   const lines=[
    `كشف نقوط «${title}»`,
    thankedText(),
    "────────────────"
   ];
   approvedGifts.forEach((g,i)=>{
    const ref=g.confirmed||g.refKey||g.reference||"—";
    const done=thanked.has(String(g.page));
    const amt=g.fils?jd(g.fils):"غير محدد";
    lines.push(`${numberAR(i+1)}. ${g.name} — ${amt} | رقم العملية: ${ref} | ${done?"تم الشكر ✓":"لم يُشكر بعد"}`);
   });
   lines.push("────────────────");
   lines.push(`المجموع المعتمد: ${jd(total)}`);
   const ok=await copyText(lines.join("\n"));
   toast(ok?"تم نسخ قائمة الشكر.":"تعذّر النسخ التلقائي على هذا المتصفح.");
  }));
  panel.querySelector("#export-ledger-csv")?.addEventListener("click",()=>{
   const rows=[
    ["اسم الضيف","المبلغ (د.أ)","رقم العملية","الحالة","تم الشكر"].map(v=>csvCell(v)).join(","),
    ...approvedGifts.map(g=>{
     const ref=g.confirmed||g.refKey||g.reference||"";
     const stateText=status[g.status]+(g.auto?" (تلقائي)":"");
     const done=thanked.has(String(g.page))?"نعم ✓":"لا";
     const amount=g.fils?(g.fils/1000).toFixed(3):"";
     return [csvCell(g.name),csvCell(amount,true),csvCell(ref),csvCell(stateText),csvCell(done)].join(",");
    }),
    [csvCell("المجموع"),csvCell((total/1000).toFixed(3),true),csvCell(""),csvCell(""),csvCell(thankedCount()+" / "+approvedGifts.length)].join(",")
   ];
   const blob=new Blob(["\uFEFF"+rows.join("\r\n")],{type:"text/csv;charset=utf-8"});
   const url=URL.createObjectURL(blob);
   const a=document.createElement("a");
   const safeSlug=String(book.slug||"book").replace(/[\\/:*?"<>|]/g,"-");
   a.href=url;a.download="كشف-نقوط-"+safeSlug+".csv";
   document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
   toast("تم تصدير كشف النقوط (CSV).");
  });
  panel.insertAdjacentHTML("afterbegin",'<div class="intake-bar"><label class="gift-switch"><input type="checkbox" id="intake-switch" role="switch">استقبال وصولات النقوط</label><button type="button" id="reload-receipts" class="soft">تحديث القائمة</button><small role="status" id="intake-status"></small></div>');
  const toggle=panel.querySelector("#intake-switch"),note=panel.querySelector("#intake-status");
  function describeIntake(){
   if(!data.giftsEnabled)note.textContent="الاستقبال مطفّى. بتقدر تراجع الوصولات السابقة.";
   else note.textContent=book.settings.alias?"مفتوح لاستقبال وصولات جديدة.":"الاستقبال شغّال. أضف اسم كليك من «شكل الدفتر» ثم «النقوط» حتى يقدر الزائر يرسل الوصل.";
  }
  toggle.checked=data.giftsEnabled;describeIntake();
  panel.querySelector("#reload-receipts").onclick=run(()=>tab(which));
  toggle.onchange=async()=>{
   const enabled=toggle.checked,revision=data.settingsRevision;
   toggle.disabled=true;note.textContent="جارٍ حفظ التغيير…";
   try{
    const result=await api("gift-intake",{enabled,revision});
    data.giftsEnabled=result.enabled;data.settingsRevision=result.revision;
    if(draft.revision===revision)draft.revision=result.revision;
    draft.giftsEnabled=result.enabled;
    panel.querySelector(".cliq-name-card")?.toggleAttribute("hidden",!result.enabled);
    describeIntake();
    await refresh();
   }catch(error){toggle.checked=data.giftsEnabled;note.textContent=error.message;}
   finally{toggle.disabled=false;}
  };
  panel.querySelector("[data-gift-settings]")?.addEventListener("click",run(async()=>{
   section="gifts";
   await tab("look");
   const target=$("#receipt-names");
   for(const el of [document.querySelector('.tabs [data-tab="look"]'),$("#tab").querySelector('[data-section="gifts"]'),target])el?.scrollIntoView({block:"nearest",inline:"nearest"});
   target?.focus();
  }));
  $("#tab").querySelectorAll("[data-gift]").forEach(row=>{
   const id=row.dataset.gift;
   const thankBtn=row.querySelector("[data-thanked]");
   if(thankBtn){
    thankBtn.onclick=()=>{
     const key=String(id);
     const nowThanked=!thanked.has(key);
     if(nowThanked)thanked.add(key);else thanked.delete(key);
     writeThanked(thanked);
     thankBtn.setAttribute("aria-pressed",String(nowThanked));
     row.classList.toggle("is-thanked",nowThanked);
     const prog=panel.querySelector("#thanked-progress");
     if(prog){
      prog.textContent=thankedText();
      prog.classList.toggle("is-complete",approvedGifts.length>0&&thankedCount()===approvedGifts.length);
     }
    };
   }
   row.querySelectorAll("[data-review]").forEach(b=>b.onclick=run(async()=>{
    const ok=b.dataset.review==="approved";
    await api("review",{id,status:b.dataset.review,reference:row.querySelector("[data-ref]").value,fils:ok?toFils(row.querySelector("[data-amount]").value):null});
    await refresh();await tab(which);toast(ok?"انعتمد النقوط.":"انرفض الوصل.");}));
   row.querySelectorAll("[data-edit]").forEach(b=>b.onclick=run(async()=>{
    const ok=b.dataset.edit==="approved";
    await api("gift-edit",{id,status:b.dataset.edit,reference:row.querySelector("[data-ref]").value,fils:ok?toFils(row.querySelector("[data-amount]").value):null});
    await refresh();await tab(which);toast("انحفظ التعديل.");}));
  });
 }

 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=run(()=>tab(b.dataset.tab)));
 tab(ownerKey===null?startTab:"look");
}
