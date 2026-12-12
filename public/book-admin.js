import {$,esc,dialog,close,run,cover,applyScene,sceneGradient,api as request,scopedURL,jpeg,toast,imageChooser,fontPicker} from "./book-ui.js";
import {numberAR,coverDesigns,sceneMaterials,scenePalette,namePlaces,foils,memoryStyles,photoSrc} from "./book-config.js";
import {renderMemory} from "./book-memory.js";
const backgrounds=[["عاجي دافئ","#f4ece0"],["وردي غباري","#efdcd9"],["مريمية","#dfe5d6"],["ضباب أزرق","#dce5ea"],["لافندر","#e6e0ec"],["رملي ذهبي","#ecdcc0"],["فحمي","#2b2a2e"],["كحلي ليلي","#172440"],["عنّابي ملكي","#3a1620"]];
const fabrics=[["خمري","#692736"],["كحلي","#1f3047"],["زمردي","#1f4a3f"],["زيتي","#4a4f33"],["بنّي جملي","#7a5236"],["وردي غباري","#a9787a"],["بيج كتان","#bfae92"],["فحمي","#2c2a2e"],["أسود","#17161a"]];
const shortStyles={tape:"لزقة",frame:"برواز",polaroid:"بولارويد",print:"مطبوعة"};
const foilSwatch={gold:"linear-gradient(135deg,#8a6420,#f3dc98,#a97a2c)",silver:"linear-gradient(135deg,#7d8189,#f4f5f7,#9a9ea6)",rose:"linear-gradient(135deg,#9a5b4f,#f6cbbb,#b3735f)",ivory:"linear-gradient(135deg,#d9ccb2,#fffaf0,#e2d6bd)"};
const scenes=Object.entries(sceneMaterials),designs=Object.entries(coverDesigns);
export function adminPanel(book,refresh,ownerKey=null,startTab="look"){
 const api=(path,data,blob=false)=>request(path,data,blob,book.slug,ownerKey);
 let draft={...book.settings}, pendingPhoto=null,photoURL="",photoName="";
 const header=ownerKey===null?'<div class="tabs"><button data-tab="look">شكل الدفتر</button><button data-tab="memories">ذكرياتي</button><button data-tab="pages">الصفحات</button><button data-tab="gifts">وصولات النقوط</button></div><div id="tab"></div>':'<div class="tabs"><button data-tab="look">شكل الدفتر</button><button data-tab="memories">ذكرياتي</button></div><div id="tab"></div>';
 dialog("تخصيص "+book.settings.coverTitle,header,true);
 draft.memories=structuredClone(draft.memories||[]);
 $("#panel").addEventListener("close",()=>{generation++;if(photoURL)URL.revokeObjectURL(photoURL);},{once:true});
 function updatePreview(){if($("#mini-cover")){for(const example of document.querySelectorAll('#tab [data-sample="cover"] .font-example'))example.textContent=draft.coverCaption?.trim()||"دفتر تخرّجي";for(const example of document.querySelectorAll('#tab [data-sample="name"] .font-example'))example.textContent=draft.graduateName?.trim()||"اسم الخرّيج";const mini=$("#mini-name");if(mini){const shown=draft.graduateName?.trim()&&["landing","plate"].includes(draft.namePlace);mini.hidden=!shown;mini.textContent=draft.graduateName||"";mini.className="name-font-"+(draft.nameFont||"nastaliq");}for(const e of document.querySelectorAll("[data-design] .hardbook"))cover(e,{...draft,design:e.closest("[data-design]").dataset.design});cover($("#mini-cover"),draft);$("#mini-title").textContent=draft.title;$("#mini-intro").textContent=draft.intro;applyScene($("#mini-cover").closest(".mini-stage"),draft);const chip=$("#tab button[data-scene=plain]");if(chip)chip.style.setProperty("--scene-gradient",sceneGradient(draft.background));}}
 function swatches(key,colors){return '<div class="swatches" data-group="'+key+'">'+colors.map(([name,val])=>'<button type="button" class="swatch" data-key="'+key+'" data-val="'+val+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(draft[key]===val)+'" style="background:'+(key==="background"?sceneGradient(val):val)+'"></button>').join("")+'<input aria-label="لون مخصص" type="color" data-color="'+key+'" value="'+esc(draft[key])+'"></div>';}
 const designCard=([val,name])=>'<button data-design="'+val+'" aria-pressed="'+(draft.design===val)+'"><span class="bound-volume"><span class="binding-depth" aria-hidden="true"></span><span class="book-ribbon" aria-hidden="true"></span><span class="hardbook" aria-hidden="true"></span></span><span>'+name+'</span></button>';
 let expanded=false;
 function tones(){
 const selectedTone=draft.sceneTones?.[draft.scene]??0;
 return '<div class="swatches scene-tones">'+scenePalette(draft).map(([name,color],i)=>'<button type="button" class="swatch" data-tone="'+i+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(selectedTone===i)+'" style="background:'+color+'"></button>').join("")+'</div>';
 }
 function chips(field,options,extra=()=>""){return '<div class="choice-chips" role="radiogroup">'+Object.entries(options).map(([k,v])=>'<label class="choice-chip"><input type="radio" name="'+field+'" data-field="'+field+'" value="'+k+'" '+((draft[field]||"")===k?"checked":"")+'>'+extra(k)+'<span>'+v+'</span></label>').join("")+'</div>';}
 let section="cover";
 const sections=[["cover","الغلاف"],["writing","الكتابة والاسم"],["scene","الخلفية"],["words","النصوص"],["gifts","النقوط"]];
 function fontDrop(field,selected,sample,legend){
  return '<details class="font-drop"><summary><span class="fd-label">'+legend+'</span><span class="font-example fd-current" data-font="'+selected+'">'+esc(sample)+'</span><span class="fd-change">غيّر الخط</span></summary>'+fontPicker(field,selected,sample,legend)+'</details>';
 }
 const card=(title,hint,body)=>'<section class="look-card"><h3>'+title+'</h3>'+(hint?'<p class="look-hint">'+hint+'</p>':'')+body+'</section>';
 const range=(field,min,max,value,label)=>'<label class="range-row"><span>'+label+'</span><input type="range" data-field="'+field+'" min="'+min+'" max="'+max+'" step="0.5" value="'+value+'"></label>';
 function look(){
 const featured=new Set(["full","fullFrame","leather","linenFoil","linenMount","printBoard",draft.design]);
 const panes={
  cover:card("تصميم الغلاف","",'<div class="cover-catalog">'+designs.filter(([k])=>featured.has(k)).map(designCard).join("")+'</div><details id="more-covers" '+(expanded?'open':'')+'><summary>باقي التصاميم</summary><div class="cover-catalog">'+designs.filter(([k])=>!featured.has(k)).map(designCard).join("")+'</div></details>')
   +card("صورة الغلاف","",imageChooser("photo","اختَر صورة الغلاف",photoName))
   +card("لون القماش","",swatches("cloth",fabrics))
   +card("لون الختم","لون الكتابة الذهبية اللامعة على الغلاف.",chips("foil",foils,k=>'<i class="foil-dot" style="background:'+foilSwatch[k]+'"></i>')),
  writing:card("عبارة الغلاف","اختيارية، بتنكتب على الغلاف نفسه.",'<input data-field="coverCaption" maxlength="50" aria-label="عبارة الغلاف" placeholder="مثلاً: دفعة ٢٠٢٦" value="'+esc(draft.coverCaption)+'"><div data-sample="cover">'+fontDrop("coverFont",draft.coverFont||"naskh",draft.coverCaption||"دفتر تخرّجي","الخط")+'</div>'+range("coverSize",5,11,draft.coverSize,"الحجم"))
   +card("اسم صاحب الدفتر","",'<input data-field="graduateName" maxlength="50" aria-label="اسم صاحب الدفتر" placeholder="مثلاً أُسيد الشبول" value="'+esc(draft.graduateName)+'"><p class="sub-label">وين يطلع؟</p>'+chips("namePlace",namePlaces)+'<div data-sample="name">'+fontDrop("nameFont",draft.nameFont||"nastaliq",draft.graduateName||"اسم الخرّيج","الخط")+'</div>'+range("nameSize",4,11,draft.nameSize||6,"الحجم"))
   +card("اسم الدفتر","بيطلع بأعلى الصفحة وبأول صفحة داخل الدفتر.",'<input data-field="coverTitle" maxlength="35" aria-label="اسم الدفتر" value="'+esc(draft.coverTitle)+'">'),
  scene:card("خلفية الصفحة","",'<div class="scene-catalog">'+scenes.map(([val,name])=>'<button data-scene="'+val+'" aria-pressed="'+((draft.scene||"plain")===val)+'"><span class="scene-thumb" aria-hidden="true"></span>'+name+'</button>').join("")+'</div>')
   +card("تدرّج لوني","اختار لون، والخلفية بتصير تدرّج ناعم منه.",swatches("background",backgrounds))
   +card("لون جملة الترحيب","",tones()),
  words:card("الصفحة الرئيسية","",'<label>العنوان<input data-field="title" maxlength="64" value="'+esc(draft.title)+'"></label><label>فقرة الترحيب<textarea data-field="intro" rows="3" maxlength="350">'+esc(draft.intro)+'</textarea></label>')
   +card("الإهداء داخل الدفتر","إذا تركته فاضي، بتطلع فقرة الترحيب مكانه.",'<textarea data-field="dedication" rows="3" maxlength="350" aria-label="نص الإهداء">'+esc(draft.dedication||"")+'</textarea>'),
  gifts:card("النقوط","",'<label class="gift-switch"><input type="checkbox" id="gift-enabled" role="switch" '+(draft.giftsEnabled!==false?"checked":"")+'>استقبال النقوط عبر كليك</label><p class="look-hint">لما تطفّي النقوط، بقدر الضيف يزيّن صفحته بصور العملات.</p><div id="alias-label" '+(draft.giftsEnabled===false?"hidden":"")+'><label>اسم كليك لاستقبال النقوط<input data-field="alias" maxlength="70" value="'+esc(draft.alias)+'" placeholder="اسمك المستعار على كليك"></label>'
    +'<label>اسمك مثل ما بيطلع على وصل كليك<textarea id="receipt-names" rows="2" maxlength="250" placeholder="كل اسم بسطر، مثلاً:&#10;OSAID ALSHBOUL&#10;أسيد الشبول">'+esc((draft.receiptNames||[]).join("\n"))+'</textarea></label><p class="look-hint">اكتب اسمك بالعربي والإنجليزي إذا البنك بيطلعه بالطريقتين. هالأسماء ما بتظهر للزوّار.</p>'
    +'<label class="gift-switch"><input type="checkbox" id="auto-approve" role="switch" '+(draft.autoApprove!==false?"checked":"")+'>اعتمد النقوط تلقائيًا لما الوصل واضح</label><p class="look-hint">بينعتمد لحاله إذا الوصل فيه اسمك والمبلغ ورقم عملية جديد. غير هيك بيستناك توافق عليه وتكتب المبلغ.</p></div>')
 };
 const nav='<nav class="look-nav" aria-label="أقسام شكل الدفتر">'+sections.map(([k,v])=>'<button type="button" data-section="'+k+'" aria-pressed="'+(k===section)+'">'+v+'</button>').join("")+'</nav>';
 $("#tab").innerHTML=nav+'<div class="customize-grid"><div class="look-panes">'+sections.map(([k])=>'<div class="look-pane" data-pane="'+k+'" '+(k===section?'':'hidden')+'>'+panes[k]+'</div>').join("")+'</div><div class="mini-stage"><span class="bound-volume"><span class="binding-depth" aria-hidden="true"></span><span class="book-ribbon" aria-hidden="true"></span><span id="mini-cover" class="hardbook"></span></span><div class="preview-copy"><p id="mini-name" hidden></p><p id="mini-title"></p><small id="mini-intro"></small></div></div></div><div class="dialog-actions sticky-actions"><button id="save-settings" class="primary">احفظ التغييرات</button><button id="discard" class="soft">إلغاء</button></div>';
 $("#tab").querySelectorAll("[data-section]").forEach(b=>b.onclick=()=>{section=b.dataset.section;$("#tab").querySelectorAll("[data-section]").forEach(x=>x.setAttribute("aria-pressed",x===b));$("#tab").querySelectorAll("[data-pane]").forEach(p=>p.hidden=p.dataset.pane!==section);});
 $("#tab").querySelectorAll(".font-drop input[type=radio]").forEach(r=>r.addEventListener("change",()=>{const d=r.closest(".font-drop");d.querySelector(".fd-current").dataset.font=r.value;d.open=false;}));
 $("#more-covers").ontoggle=e=>{if(e.target.isConnected)expanded=e.target.open;};
 updatePreview();
 $("#tab").querySelectorAll("button[data-scene]").forEach(b=>b.onclick=()=>{draft.scene=b.dataset.scene;look();});
 $("#tab").querySelectorAll("[data-design]").forEach(b=>b.onclick=()=>{draft.design=b.dataset.design;look();});
 $("#tab").querySelectorAll("[data-key]").forEach(b=>b.onclick=()=>{draft[b.dataset.key]=b.dataset.val;if(b.dataset.key==="background")draft.scene="plain";look();});
 $("#tab").querySelectorAll("[data-color]").forEach(b=>b.oninput=()=>{draft[b.dataset.color]=b.value;if(b.dataset.color==="background"){draft.scene="plain";$("#tab").querySelectorAll("button[data-scene]").forEach(x=>x.setAttribute("aria-pressed",x.dataset.scene==="plain"));}if(b.dataset.color==="background"){const box=$("#tab .scene-tones");const palette=scenePalette(draft);box.querySelectorAll("button").forEach((btn,i)=>{btn.title=btn.ariaLabel=palette[i][0];btn.style.background=palette[i][1];btn.setAttribute("aria-pressed",i===(draft.sceneTones?.plain??0));});}updatePreview();b.parentNode.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x.dataset.val===b.value));});
 $("#tab").querySelectorAll("[data-field]").forEach(b=>b.oninput=()=>{draft[b.dataset.field]=b.type==="range"?Number(b.value):b.value;updatePreview();});
 $("#tab").querySelectorAll("[data-sample] input[type=radio]").forEach(b=>b.onchange=()=>{draft[b.dataset.field]=b.value;updatePreview();});
 $("#gift-enabled").onchange=e=>{draft.giftsEnabled=e.target.checked;$("#alias-label").hidden=!e.target.checked;};
 $("#receipt-names").oninput=e=>{draft.receiptNames=e.target.value.split("\n").map(v=>v.trim()).filter(Boolean).slice(0,4);};
 $("#auto-approve").onchange=e=>{draft.autoApprove=e.target.checked;};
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
  $("#tab").innerHTML='<label class="memory-switch"><input type="checkbox" id="memories-on" '+(draft.memoriesEnabled!==false?"checked":"")+'>أظهر صفحات ذكرياتي بالدفتر</label><small>صفحات الذكريات بتطلع بعد الإهداء وقبل صفحات الزوّار. لما تطفّيها بتختفي من الدفتر بس ما بتنمسح.</small><div class="memory-editor"><div class="memory-list">'+list.map((m,i)=>memoryCard(m,i,list)).join("")+'<button type="button" class="soft" id="add-memory" '+(list.length>=12?'disabled':'')+'>＋ أضف صفحة ذكرى</button></div><div class="memory-preview"><div class="paper" id="memory-preview"></div><small>معاينة صفحة الذكرى</small></div></div><div class="dialog-actions sticky-actions"><button id="save-settings" class="primary">احفظ التغييرات</button><button id="discard" class="soft">إلغاء</button></div>';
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
 const version=++generation;document.querySelectorAll("[data-tab]").forEach(b=>b.classList.toggle("active",b.dataset.tab===which));
 if(which==="look"){look();return;}
 if(which==="memories"){memories();return;}
 $("#tab").textContent="جارٍ التحميل…";const data=await api("admin");if(generation!==version||!$("#panel").open||!$("#tab"))return;
 if(which==="pages"){
 const pageRow=p=>{
   const preview=p.excerpt?'<small>'+esc(p.excerpt)+'</small>':'';
   const status=p.deleted?"محذوفة":p.hidden?"مخفية":p.published?"منشورة":"مسودة";
   const actions=p.deleted?'<button class="soft" data-act="restore">استرجع الصفحة</button>':
     (p.published?'<button class="soft" data-act="moderate">'+(p.hidden?'أظهر الصفحة':'أخفِ الصفحة')+'</button>':'')+'<button class="plain danger" data-act="delete">احذف الصفحة</button>';
   return '<section class="manage-page" data-page="'+p.id+'"><div><strong>'+esc(p.name)+'</strong><span>'+status+'</span>'+preview+'</div><div class="page-actions">'+actions+'</div></section>';
 };
 const active=data.pages.filter(p=>!p.deleted),removed=data.pages.filter(p=>p.deleted);
 $("#tab").innerHTML=(active.map(pageRow).join("")||'<p>لسّه ما في صفحات بهالدفتر.</p>')+
   (removed.length?'<details class="trash" '+(showTrash?'open':'')+'><summary>الصفحات المحذوفة ('+numberAR(removed.length)+')</summary>'+removed.map(pageRow).join("")+'</details>':'');
 $("#tab").querySelectorAll("[data-act]").forEach(b=>b.onclick=run(async()=>{
   const row=b.closest("[data-page]"),p=data.pages.find(x=>x.id===row.dataset.page),action=b.dataset.act;
   showTrash=$(".trash")?.open||false;
   if(action==="delete"){
     const actions=row.querySelector(".page-actions");
     actions.innerHTML='<span>تحذف هالصفحة من الدفتر؟</span><button class="primary" data-confirm>نعم، احذفها</button><button class="soft" data-keep>تراجع</button>';
     actions.querySelector("[data-keep]").onclick=run(()=>tab(which));
     actions.querySelector("[data-confirm]").onclick=run(async()=>{await api("delete",{id:p.id});await refresh();await tab(which);toast("انحذفت الصفحة.");});return;
   }
   await api(action,{id:p.id,hidden:!p.hidden});await refresh();await tab(which);
 }));return;}
 const jd=f=>numberAR(+(f/1000).toFixed(3))+" د.أ";
 const toFils=v=>{const t=String(v||"").trim().replace(/[٠-٩]/g,c=>String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[٫,]/,".");if(!/^\d+(\.\d{1,3})?$/.test(t))throw Error("أدخل قيمة صحيحة لحدّ ثلاثة منازل عشرية.");return Math.round(Number(t)*1000);};
 const myNames=(draft.receiptNames||[]).filter(Boolean);
 const facts=g=>'<ul class="gift-facts">'+
  '<li><span>الاسم على الوصل</span>'+(g.receiptName?'<b class="ok">مطابق ✓ <bdi>'+esc(g.receiptName)+'</bdi></b>':myNames.length?'<b class="warn">ما انقرأ أو مش مطابق</b>':'<b class="warn">ما في اسم بالإعدادات تنقارن فيه</b>')+'</li>'+
  '<li><span>المبلغ بالوصل</span>'+(g.receiptFils?'<b>'+jd(g.receiptFils)+'</b>':'<b class="warn">ما انقرأ</b>')+'</li>'+
  '<li><span>رقم العملية</span>'+(g.refKey||g.confirmed?'<b><bdi>'+esc(g.confirmed||g.refKey)+'</bdi></b>':'<b class="warn">ما انقرأ</b>')+'</li>'+
  (g.receiptDate?'<li><span>التاريخ</span><b>'+esc(g.receiptDate)+'</b></li>':'')+'</ul>';
 const receipt=g=>'<details><summary>عرض صورة الوصل</summary><img loading="lazy" src="'+esc(scopedURL("image/receipt/"+g.page,book.slug).href)+'" alt="وصل التحويل"></details>';
 const order={pending:0,approved:1,rejected:2};
 const gifts=[...data.gifts].sort((a,b)=>order[a.status]-order[b.status]);
 const pendingCount=gifts.filter(g=>g.status==="pending").length,total=gifts.filter(g=>g.status==="approved").reduce((t,g)=>t+(g.fils||0),0);
 const autoTip=draft.autoApprove===false?'<p class="look-hint gift-tip">الاعتماد التلقائي مطفّى، فكل وصل بيستنى موافقتك.</p>'
  :!myNames.length?'<p class="look-hint gift-tip">عشان الوصل ينقبل لحاله: اكتب اسمك مثل ما بيطلع على وصل كليك من «شكل الدفتر» ثم «النقوط». بدون اسمك هناك، كل وصل بيستنى موافقتك.</p><button type="button" class="soft gift-tip-go" data-gift-settings>اكتب اسمك هلّأ</button>':'';
 const refTip=pendingCount?'<p class="look-hint gift-tip">رقم العملية هو الرقم المرجعي للتحويل المكتوب على الوصل (Reference). بنحفظه عشان نفس التحويل ما ينحسب لصفحتين. إذا ما انقرأ، افتح صورة الوصل وانسخه منها.</p>':'';
 $("#tab").innerHTML=(gifts.length?'<p class="gift-summary">'+(pendingCount?'<b>'+numberAR(pendingCount)+'</b> بانتظار موافقتك · ':'')+'مجموع المعتمد <b>'+jd(total)+'</b></p>'+autoTip+refTip:'')+(gifts.map(g=>'<section class="admin-row gift-row" data-gift="'+g.page+'"><div class="gift-head"><strong>'+esc(g.name)+'</strong><span class="gift-status '+g.status+'">'+status[g.status]+(g.status==="approved"&&g.auto?' · تلقائي':'')+'</span>'+(g.status==="approved"&&g.fils?'<b class="gift-amount">'+jd(g.fils)+'</b>':'')+'</div>'+facts(g)+receipt(g)+
  (g.status==="pending"?'<div class="gift-decide"><label>المبلغ الواصل بالدينار<input data-amount inputmode="decimal" placeholder="0.500" value="'+(g.receiptFils?(g.receiptFils/1000):"")+'"></label><label>رقم العملية<input data-ref dir="ltr" placeholder="Reference من صورة الوصل" value="'+esc(g.refKey||g.reference||"")+'"></label><div class="dialog-actions"><button data-review="approved" class="primary">وافق على النقوط</button><button data-review="rejected" class="soft">ارفض</button></div></div>'
   :data.canEdit?'<details class="gift-edit"><summary>تعديل (أدمن)</summary><label>المبلغ بالدينار<input data-amount inputmode="decimal" value="'+(g.fils?(g.fils/1000):g.receiptFils?(g.receiptFils/1000):"")+'"></label><label>رقم العملية<input data-ref dir="ltr" value="'+esc(g.confirmed||g.refKey||g.reference||"")+'"></label><div class="dialog-actions"><button data-edit="approved" class="primary">احفظ كمعتمد</button><button data-edit="pending" class="soft">رجّعه للمراجعة</button><button data-edit="rejected" class="soft">ارفضه</button></div></details>':'')+
  '</section>').join("")||"لسّا ما وصلتك وصولات نقوط."+(draft.giftsEnabled!==false?autoTip:""));
 const panel=$("#tab");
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
     draft.giftsEnabled=result.enabled;describeIntake();
     await refresh();
   }catch(error){toggle.checked=data.giftsEnabled;note.textContent=error.message;}
   finally{toggle.disabled=false;}
 };
 panel.querySelector("[data-gift-settings]")?.addEventListener("click",run(async()=>{section="gifts";await tab("look");for(const el of [document.querySelector('.tabs [data-tab="look"]'),$("#tab").querySelector('[data-section="gifts"]')])el?.scrollIntoView({block:"nearest",inline:"nearest"});}));
 $("#tab").querySelectorAll("[data-gift]").forEach(row=>{
  const id=row.dataset.gift;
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
 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=run(()=>tab(b.dataset.tab)));tab(ownerKey===null?startTab:"look");
}
