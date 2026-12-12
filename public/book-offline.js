import {$,dialog,esc,scopedURL,currentBook} from "./book-ui.js";
import {neededAssets,keepsStyleURL} from "./book-assets.js";
import {photoSrc} from "./book-config.js";
// Hosted saved copy: store it on this device so it opens without internet (and if the server is off).
function styleURLs(){
 const out=new Set();
 for(const sheet of document.styleSheets){
  let rules;try{rules=sheet.cssRules;}catch{continue;}
  for(const rule of rules)for(const m of rule.cssText.matchAll(/url\("?([^")]+)"?\)/g))if(m[1].startsWith("/"))out.add(m[1]);
 }
 return out;
}
function homeScreenTags(settings){
 const add=(tag,attrs)=>{const n=document.createElement(tag);Object.assign(n,attrs);document.head.append(n);};
 add("meta",{name:"apple-mobile-web-app-capable",content:"yes"});
 add("meta",{name:"mobile-web-app-capable",content:"yes"});
 add("meta",{name:"apple-mobile-web-app-title",content:settings.coverTitle});
 const img=new Image();img.onload=()=>{
  const c=document.createElement("canvas");c.width=c.height=180;const x=c.getContext("2d");
  x.fillStyle=settings.cloth||"#692736";x.fillRect(0,0,180,180);
  const k=Math.max(150/img.width,150/img.height);x.drawImage(img,90-img.width*k/2,90-img.height*k/2,img.width*k,img.height*k);
  add("link",{rel:"apple-touch-icon",href:c.toDataURL("image/png")});
 };img.src=photoSrc(settings.photo,320);
}
export async function keepOffline(data,onStatus){
 homeScreenTags(data.settings);
 if(!("serviceWorker" in navigator)||location.protocol==="file:")return;
 try{
  const reg=await navigator.serviceWorker.register("/archive-sw.js");
  const worker=reg.active||reg.installing||reg.waiting;
  await navigator.serviceWorker.ready;
  const need=neededAssets(data);
  const urls=new Set([location.href,document.querySelector('link[rel="icon"]').href,scopedURL("archive/"+data.id,currentBook).href,...need.urls]);
  for(const e of performance.getEntriesByType("resource"))if(e.name.startsWith(location.origin)&&!e.name.includes("/api/book/state"))urls.add(e.name);
  for(const u of styleURLs())if(keepsStyleURL(u,need))urls.add(new URL(u,location.origin).href);
  const channel=new MessageChannel();
  const done=new Promise(r=>{channel.port1.onmessage=e=>r(e.data);});
  const addresses=new Set([...urls].map(u=>new URL(u,location.href).href));
  (navigator.serviceWorker.controller||reg.active||worker).postMessage({type:"keep",urls:[...addresses]},[channel.port2]);
  const result=await done;
  channel.port1.close();
  if(result?.stored>0&&result.stored===result.total){
   try{localStorage.setItem("grad-archive-complete:"+data.id,String(Date.now()));}catch{}
  }
  onStatus?.(result);
 }catch{onStatus?.(null);}
}
export function saveHelp(title){
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent);
 dialog("خلّي الدفتر معك دايماً",'<p>هالنسخة انحفظت على جهازك، وبتفتح حتى بدون إنترنت.</p><p>لتلاقيها بسرعة زي التطبيق:</p><ol class="save-steps">'+(ios
  ?'<li>اكبس زر المشاركة <b>⎋</b> تحت بالمتصفح.</li><li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b>.</li><li>بيطلع «'+esc(title)+'» أيقونة على تلفونك.</li>'
  :'<li>اكبس قائمة المتصفح <b>⋮</b> فوق.</li><li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b> أو «تثبيت».</li><li>بيطلع «'+esc(title)+'» أيقونة على تلفونك.</li>')+'</ol>');
}
