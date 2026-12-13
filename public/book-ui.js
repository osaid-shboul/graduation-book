import {defaults,scenePalette,fonts,photoSrc,normalizeCoverDesign} from "./book-config.js";
export const $=s=>document.querySelector(s);
// In a downloaded copy every picture travels inside the file; this maps its original path to the embedded data.
export const assetURL=u=>(window.__BOOK_ASSETS__&&window.__BOOK_ASSETS__[u])||u;
export const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const paths={book:'<path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1zm0 0v14"/>',pen:'<path d="m5 15 11-11 4 4L9 19l-6 2 2-6zm9-9 4 4"/>',settings:'<path d="M3 6h5m6 0h7M3 17h11m5 0h2"/><circle cx="11" cy="6" r="3"/><circle cx="16" cy="17" r="3"/>',text:'<path d="M3 6V4h18v2M12 4v16m-5 0h10"/>',flower:'<path d="M12 10c-6-10-12 0-5 3-6 6 2 11 5 3 4 7 11 1 5-3 6-4-1-11-5-3Z"/><circle cx="12" cy="12" r="2"/>',coin:'<ellipse cx="12" cy="8" rx="8" ry="4"/><path d="M4 8v5c0 5 16 5 16 0V8M4 13v4c0 5 16 5 16 0v-4"/>',feather:'<path d="M3 21 16 8M6 17c-1-7 3-14 12-14 5 5-2 14-12 14zm4-6 5 0"/>'};
export function icons(root=document){root.querySelectorAll("[data-icon]").forEach(e=>e.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+(paths[e.dataset.icon]||"")+'</svg>');}
export function cover(el,s){
 const design=normalizeCoverDesign(s.design);
 el.className="hardbook "+design;const volume=el.closest(".bound-volume");if(volume)volume.style.setProperty("--cloth",s.cloth);
 el.style.setProperty("--cloth",s.cloth);el.dataset.font=s.coverFont||"naskh";el.dataset.nameFont=s.nameFont||"nastaliq";el.dataset.foil=s.foil||"gold";
 el.style.setProperty("--cover-size",(s.coverSize||8)+"cqw");el.style.setProperty("--name-size",(s.nameSize||6)+"cqw");
 const place=s.namePlace||"coverBottom",name=(s.graduateName||"").trim(),onCover=name&&(place==="coverTop"||place==="coverBottom");
 el.dataset.namePlace=onCover?place:"none";
 el.innerHTML='<span class="foil"></span><span class="cover-photo"></span><span class="cover-emblem" aria-hidden="true"></span>'+(s.coverCaption?'<span class="cover-title">'+esc(s.coverCaption)+'</span>':'')+(onCover?'<span class="cover-name" dir="auto">'+esc(name)+'</span>':'');
 el.querySelector(".cover-photo").style.backgroundImage='url("'+photoSrc(s.photo)+'")';
}
// Visual font chooser: each option is written in its own font so nobody needs to know font names.
export function fontPicker(field,selected,sample,legend,compact=false,group=field){
 return '<fieldset class="font-picker'+(compact?' compact':'')+'"><legend>'+esc(legend)+'</legend><div class="font-options">'+Object.entries(fonts).map(([key,name])=>
  '<label class="font-option" title="'+esc(name)+'"><input class="sr-only" type="radio" name="'+esc(group)+'" data-field="'+esc(field)+'" value="'+key+'" '+(key===selected?"checked":"")+'><span class="font-example" data-font="'+key+'" dir="auto">'+esc(sample)+'</span><span class="font-meta"><span class="font-name">'+name+'</span><span class="font-check" aria-hidden="true">✓</span></span></label>'
 ).join("")+'</div></fieldset>';
}
// Curated high-contrast inks tested on warm cream paper, paired with an inline custom HSL slider.
export const inkPalette=[
 ["عنّابي","#502739"],["كحلي","#1b2740"],["زمردي","#184a36"],["بنّي حبر","#3b2414"],["فحمي","#222026"],
 ["برقوقي","#53294d"],["بترولي","#1b4d5c"],["ذهبي داكن","#7a531d"],["قرمزي","#8b1e32"],["أردوازي","#3c4b5c"]
];
function hslToHex(h,s,l){
 h=((h%360)+360)%360;s/=100;l/=100;
 const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l);
 const f=n=>Math.round(255*(l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1)))).toString(16).padStart(2,"0");
 return "#"+f(0)+f(8)+f(4);
}
function hexToHsl(hex){
 const m=/^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex||"");
 if(!m)return {h:334,s:34,l:23};
 const r=parseInt(m[1],16)/255,g=parseInt(m[2],16)/255,b=parseInt(m[3],16)/255;
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;
 let h=0,s=0;
 if(d){
  s=d/(1-Math.abs(2*l-1));
  h=(max===r?((g-b)/d+(g<b?6:0)):max===g?((b-r)/d+2):((r-g)/d+4))*60;
 }
 return {h:Math.round(h)%360,s:Math.round(s*100),l:Math.round(l*100)};
}
export function inkColorPicker(id,selected="#502739"){
 const clean=/^#[a-f\d]{6}$/i.test(selected||"")?selected.toLowerCase():"#502739";
 const preset=inkPalette.find(([,hex])=>hex===clean);
 const hsl=hexToHsl(clean),l=Math.max(12,Math.min(58,hsl.l));
 const safeId=esc(id);
 return '<fieldset class="ink-picker" data-ink-picker="'+safeId+'"><legend>لون الحبر</legend>'+
  '<input type="hidden" id="'+safeId+'" value="'+clean+'">'+
  '<div class="ink-swatches" role="radiogroup" aria-label="اختار لون الحبر">'+
   inkPalette.map(([name,hex])=>'<button type="button" class="ink-swatch" role="radio" aria-checked="'+(hex===clean)+'" data-ink="'+hex+'" title="'+esc(name)+'" aria-label="'+esc(name)+'" style="--swatch:'+hex+'"><span class="ink-dot" aria-hidden="true">✓</span></button>').join("")+
  '</div>'+
  '<div class="ink-custom-row">'+
   '<button type="button" class="ink-custom-toggle" aria-expanded="false" data-active="'+(!preset)+'"><span class="ink-custom-wheel" aria-hidden="true" style="--custom-ink:'+clean+'"></span><span>لون مخصّص</span><span class="ink-custom-caret" aria-hidden="true">▾</span></button>'+
   '<span class="ink-selected-chip" aria-live="polite"><i class="ink-selected-dot" style="background:'+clean+'"></i><span class="ink-selected-label">'+(preset?esc(preset[0]):"لون مخصّص")+'</span></span>'+
  '</div>'+
  '<div class="ink-custom-panel" hidden style="--ink-hue:'+hsl.h+';--ink-live:'+clean+'">'+
   '<div class="ink-slider-group"><label class="ink-slider-label" for="'+safeId+'-hue"><span>درجة اللون</span></label><input class="ink-range ink-hue" id="'+safeId+'-hue" type="range" dir="ltr" min="0" max="360" step="1" value="'+hsl.h+'"></div>'+
   '<div class="ink-slider-group"><label class="ink-slider-label" for="'+safeId+'-light"><span>غمق اللون</span></label><input class="ink-range ink-light" id="'+safeId+'-light" type="range" dir="ltr" min="12" max="58" step="1" value="'+l+'"></div>'+
  '</div>'+
 '</fieldset>';
}
export function initInkColorPicker(root=document){
 root.querySelectorAll(".ink-picker:not([data-ready])").forEach(picker=>{
  picker.dataset.ready="1";
  const input=picker.querySelector('input[type="hidden"]');
  const swatches=[...picker.querySelectorAll(".ink-swatch")];
  const toggle=picker.querySelector(".ink-custom-toggle");
  const wheel=picker.querySelector(".ink-custom-wheel");
  const panel=picker.querySelector(".ink-custom-panel");
  const dot=picker.querySelector(".ink-selected-dot");
  const label=picker.querySelector(".ink-selected-label");
  const hue=picker.querySelector(".ink-hue");
  const light=picker.querySelector(".ink-light");
  if(!input||!panel||!hue||!light)return;
  const paintSliderVars=(h,hex)=>{
   panel.style.setProperty("--ink-hue",String(h));
   panel.style.setProperty("--ink-live",hex);
   wheel.style.setProperty("--custom-ink",hex);
   dot.style.background=hex;
  };
  const emit=()=>{input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));};
  const selectPreset=btn=>{
   const hex=btn.dataset.ink;
   input.value=hex;
   swatches.forEach(s=>s.setAttribute("aria-checked",String(s===btn)));
   toggle.dataset.active="false";
   label.textContent=btn.title||"لون الحبر";
   const hsl=hexToHsl(hex);
   hue.value=String(hsl.h);
   light.value=String(Math.max(12,Math.min(58,hsl.l)));
   paintSliderVars(hsl.h,hex);
   emit();
  };
  swatches.forEach((btn,idx)=>{
   btn.onclick=()=>selectPreset(btn);
   btn.onkeydown=e=>{
    const step=e.key==="ArrowLeft"||e.key==="ArrowDown"?1:e.key==="ArrowRight"||e.key==="ArrowUp"?-1:0;
    if(!step)return;
    e.preventDefault();
    const next=swatches[(idx+step+swatches.length)%swatches.length];
    next.focus();
    selectPreset(next);
   };
  });
  toggle.onclick=()=>{
   const open=panel.hidden;
   panel.hidden=!open;
   toggle.setAttribute("aria-expanded",String(open));
   if(open){
    const hsl=hexToHsl(input.value);
    hue.value=String(hsl.h);
    light.value=String(Math.max(12,Math.min(58,hsl.l)));
    paintSliderVars(hsl.h,input.value);
   }
  };
  const applyCustom=()=>{
   const h=Number(hue.value),l=Number(light.value);
   const hex=hslToHex(h,68,l);
   input.value=hex;
   swatches.forEach(s=>s.setAttribute("aria-checked","false"));
   toggle.dataset.active="true";
   label.textContent="لون مخصّص";
   paintSliderVars(h,hex);
   emit();
  };
  hue.oninput=light.oninput=applyCustom;
 });
}
// Soft "mesh" gradients: a lit corner, a tinted pool and a deep shade over the base colour.
const meshes={
 "#f4ece0":["#fffaf1","#efd9c4","#d8c3a5"],"#efdcd9":["#fff4f0","#e6c3c4","#c9a2a8"],
 "#dfe5d6":["#f8faef","#cbd8c0","#a9b99d"],"#dce5ea":["#f6fbfc","#c4d5e0","#a2b4c6"],
 "#e6e0ec":["#fbf8fd","#d7cce4","#b6abc9"],"#ecdcc0":["#fff7e6","#e4c99f","#c7a67b"],
 "#2b2a2e":["#4a4650","#35303a","#151417"],"#172440":["#2f4570","#1d2c4f","#0b1225"],
 "#3a1620":["#6a2f3c","#4a1d29","#1d0a10"]
};
export function sceneGradient(color){
 const c=color.toLowerCase();
 const [glow,tint,shade]=meshes[c]||["color-mix(in srgb,"+c+" 55%,white)","color-mix(in srgb,"+c+" 85%,#c49a8a)","color-mix(in srgb,"+c+" 72%,#2e2433)"];
 return "radial-gradient(120% 85% at 82% 12%,"+glow+" 0%,transparent 58%),radial-gradient(85% 70% at 8% 95%,"+tint+" 0%,transparent 62%),radial-gradient(60% 55% at 100% 100%,"+shade+" 0%,transparent 70%),linear-gradient(155deg,"+c+","+c+")";
}
export function applyScene(el,s){
 const palette=scenePalette(s);
 el.style.setProperty("--copy-ink",(palette[s.sceneTones?.[s.scene]]||palette[0])[1]);
 el.dataset.scene=s.scene||"plain";el.style.setProperty("--bg",s.background);
 el.style.setProperty("--scene-gradient",sceneGradient(s.background));
}
export function theme(s=defaults){applyScene(document.body,s);document.body.style.setProperty("--cloth",s.cloth);const rgb=s.background.match(/\w\w/g).map(h=>parseInt(h,16));const dark=rgb[0]*.299+rgb[1]*.587+rgb[2]*.114<132;document.body.classList.toggle("dark-bg",s.scene==="royal"||s.scene==="gradNight"||s.scene==="emeraldGold" || (dark && (!s.scene || s.scene==="plain")));$("#title").textContent=s.title;$("#intro").textContent=s.intro;$("#footer-title").textContent=s.coverTitle;document.title=s.coverTitle;cover($("#open-cover .hardbook"),s);
 const name=(s.graduateName||"").trim(),place=s.namePlace||"coverBottom";
 for(const [id,where] of [["#graduate-name","landing"],["#name-plate","plate"]]){const n=$(id);if(!n)continue;n.textContent=name;n.hidden=!name||place!==where;n.className=n.className.replace(/\bname-font-\S+/g,"").trim()+" name-font-"+(s.nameFont||"nastaliq");}
}
export const currentBook=(()=>{
 const m=location.pathname.match(/^\/[bo]\/([^/]+)\/?$/);
 if(m){try{return decodeURIComponent(m[1])||"book";}catch{return m[1];}}
 return new URLSearchParams(location.search).get("book")??"book";
})();
export function visitorURL(key){return new URL("/b/"+encodeURIComponent(key||"book"),location.origin).href;}
export function ownerURL(key,secret=""){return new URL("/o/"+encodeURIComponent(key||"book"),location.origin).href+(secret?"#"+secret:"");}
export function scopedURL(path,book){const url=new URL("/api/book/"+path,location.origin);url.searchParams.set("book",book);return url;}
export async function api(path,data,blob=false,book=currentBook,ownerKey=null){
 const headers=ownerKey===null?{}:{"X-Book-Owner":ownerKey};
 const options=data===undefined?{cache:"no-store",headers}:{method:"POST",headers:{...headers,"Content-Type":blob?"image/jpeg":"application/json"},body:blob?data:JSON.stringify(data)};
 let res,value;
 try{
  res=await fetch(scopedURL(path,book),options);
 }catch{throw Error("تعذّر الاتصال بالدفتر. تأكّد من الإنترنت وجرّب مرة ثانية.");}
 if(res.status===413)throw Error("الصورة أكبر من حدّ الرفع. جرّب لقطة شاشة أصغر.");
 try{value=await res.json();}catch{throw Error("ما وصل تأكيد من الخادم. جرّب مرة ثانية.");}
 if(!res.ok)throw Error(value.error||"تعذّر الحفظ.");
 return value;
}
let timer;
export function toast(message){$("#toast").textContent=message;clearTimeout(timer);timer=setTimeout(()=>$("#toast").textContent="",4500);}
export function dialog(title,html,wide=false){const node=$("#panel");node.classList.toggle("wide",wide);$("#panel-title").textContent=title;$("#panel-body").innerHTML=html+'<p class="msg" role="alert"></p>';initInkColorPicker($("#panel-body"));if(!node.open)node.showModal();return $("#panel-body");}
export const close=()=>$("#panel").close();
export function imageChooser(id,label,fileName=""){
  const icon='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3m-4 4 4-4 4 4M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>';
  return '<div class="image-chooser"><label for="'+id+'">'+icon+'<span>'+esc(label)+'</span><input type="file" id="'+id+'" accept="image/*"></label><bdi id="'+id+'-name" aria-live="polite">'+esc(fileName)+'</bdi></div>';
}
export function run(fn){return async e=>{const btn=e?.currentTarget;if(btn?.tagName==="BUTTON")btn.disabled=true;try{await fn(e);}catch(err){if($("#panel").open && $(".msg"))$(".msg").textContent=err.message;else toast(err.message);}finally{if(btn?.tagName==="BUTTON"&&btn.isConnected)btn.disabled=false;}};}
export async function jpeg(file){
  if(!file||file.size>18000000)throw Error("اختَر صورة حجمها أقل من ١٨ ميغابايت.");
  const url=URL.createObjectURL(file);try{
   const img=new Image();img.src=url;
   try{await img.decode();}catch{throw Error("المتصفح ما قدر يفتح هالصورة. جرّب لقطة شاشة بصيغة JPG أو PNG.");}
   const scale=Math.min(1,1450/Math.max(img.width,img.height));const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);const b=await new Promise(ok=>c.toBlob(ok,"image/jpeg",.82));if(!b)throw Error("تعذّر تجهيز الصورة.");return b;
  }finally{URL.revokeObjectURL(url);}
}
export function signature(finish){
 dialog("وقّع بخط إيدك",'<canvas class="signature" width="800" height="360" aria-label="مساحة رسم التوقيع"></canvas><div class="dialog-actions"><button class="primary" id="apply-ink">ثبّت التوقيع</button><button class="soft" id="clear-ink">امسح</button></div>');
 const c=$(".signature"),ctx=c.getContext("2d");let lines=[],current=null;
 const pos=e=>{const r=c.getBoundingClientRect();return [Math.round((e.clientX-r.left)*400/r.width),Math.round((e.clientY-r.top)*180/r.height)];};
 function draw(){ctx.clearRect(0,0,800,360);ctx.lineWidth=5;ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle="#29234d";for(const line of lines){ctx.beginPath();line.forEach(([x,y],i)=>i?ctx.lineTo(x*2,y*2):ctx.moveTo(x*2,y*2));if(line.length===1)ctx.lineTo(line[0][0]*2+.1,line[0][1]*2);ctx.stroke();}}
 c.onpointerdown=e=>{if(lines.length>=100)return;c.setPointerCapture(e.pointerId);current=[pos(e)];lines.push(current);draw();};c.onpointermove=e=>{if(current&&current.length<1000){current.push(pos(e));draw();}};c.onpointerup=c.onpointercancel=()=>current=null;
 $("#clear-ink").onclick=()=>{lines=[];draw();};$("#apply-ink").onclick=()=>{if(!lines.length){$(".msg").textContent="ارسم توقيعك أول.";return;}finish(lines);close();};
}
