import {neededAssets,keepsStyleURL} from "./book-assets.js";
import {photoSrc} from "./book-config.js";
import {dialog,run} from "./book-ui.js";
const options={stickers:"الستيكرات",gifts:"صور النقوط وعملات الزينة",signatures:"التواقيع",memories:"صفحات الذكريات المصوّرة"};
export function downloadOptions(load){
 const body=dialog("تنزيل الدفتر",'<p>اختار شو تحب يظهر بملف الدفتر. الملف بيفتح بالمتصفح حتى بدون إنترنت.</p><fieldset class="download-options"><legend>محتوى الملف</legend>'+Object.entries(options).map(([key,label])=>'<label><input type="checkbox" data-include="'+key+'" checked> '+label+'</label>').join("")+'</fieldset><div class="dialog-actions"><button class="primary" id="download-file">نزّل ملف الدفتر</button></div><p role="status" class="download-status"></p>');
 const status=body.querySelector(".download-status"),fields=body.querySelector("fieldset");
 body.querySelector("#download-file").onclick=run(async()=>{
  const include=Object.fromEntries([...fields.querySelectorAll("input")].map(i=>[i.dataset.include,i.checked]));
  fields.disabled=true;status.textContent="عم نجهّز الدفتر…";
  try{await downloadCopy(await load(),msg=>status.textContent=msg,include);status.textContent="الملف جاهز. بتلاقيه بتنزيلات المتصفح.";}
  catch(e){status.textContent=e.message;}
  finally{fields.disabled=false;}
 });
}
// Builds one self-contained HTML file of a saved copy: page markup, styles, fonts, photos, data and the
// bundled reader all travel inside it, so it opens by itself with no server and no internet.
async function dataURL(url){
 const res=await fetch(url);if(!res.ok)throw Error("تعذّر تجهيز ملف: "+url);
 const blob=await res.blob();
 return await new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=bad;r.readAsDataURL(blob);});
}
export async function downloadCopy(data,onProgress=()=>{},include={}){
 const copy=structuredClone(data);
 const category={sticker:"stickers",souvenir:"gifts",gift:"gifts",ink:"signatures"};
 for(const page of copy.pages){
  page.items=page.items.filter(item=>include[category[item.type]]!==false);
  if(include.gifts===false)page.gift=null;
 }
 if(include.memories===false)copy.settings.memories=[];
 const need=neededAssets(copy);
 const cache=new Map();
 const embed=url=>{if(!cache.has(url))cache.set(url,dataURL(url));return cache.get(url);};
 onProgress("بجهّز الصفحات…");
 // 1) stylesheets, with the pictures and fonts this copy uses folded in
 const page=await (await fetch("/book.html")).text();
 const readerHead=new DOMParser().parseFromString(page.slice(0,page.indexOf("</head>")+7),"text/html").head;
 const sheets=[...readerHead.querySelectorAll('link[rel="stylesheet"]')].map(l=>new URL(l.getAttribute("href"),location.origin+"/book.html").href);
 let css="";
 for(const href of sheets){
  let text=await (await fetch(href)).text();
  const found=[...new Set([...text.matchAll(/url\("?(\/[^")]+)"?\)/g)].map(m=>m[1]))];
  for(const path of found){
   const value=keepsStyleURL(path,need)?await embed(path):"data:,";
   text=text.split('url("'+path+'")').join('url("'+value+'")').split("url("+path+")").join('url("'+value+'")');
  }
  css+=text+"\n";
 }
 onProgress("بجهّز الصور…");
 // 2) photos in the data, and the coins, notes and stickers the pages draw
 const swap=async u=>u&&u.startsWith("/")?await embed(photoSrc(u)):u;
 copy.settings.photo=await swap(copy.settings.photo);
 for(const m of copy.settings.memories||[])for(const p of m.photos||[])p.url=await swap(p.url);
 const assets={};
 for(const u of need.urls)if(u.startsWith("/assets/"))assets[u]=await embed(u);
 onProgress("بجمع الدفتر بملف واحد…");
 // 3) the page itself and the bundled reader
 const icon=readerHead.querySelector('link[rel="icon"]').getAttribute("href");
 const head=page.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<link rel="(?:stylesheet|preload|modulepreload)"[^>]*>/g,"").replace(/<script[^>]*><\/script>/g,"").replace(/<link rel="icon"[^>]*>/,'<link rel="icon" href="'+await embed(icon)+'">');
 const body=page.match(/<body[^>]*>([\s\S]*)<\/body>/)[1];
 const reader=(await (await fetch("/archive-viewer.js")).text()).replace(/<\/script/gi,"<\\/script");
 const json=s=>JSON.stringify(s).replace(/</g,"\\u003c");
 const html='<!doctype html>\n<html lang="ar" dir="rtl"><head>'+head+'<style>'+css.replace(/<\/style/gi,"<\\/style")+'</style></head>\n<body>'+body+
  '<script>window.__BOOK_ARCHIVE__='+json(copy)+';window.__BOOK_ASSETS__='+json(assets)+';</script>\n<script>'+reader+'</script></body></html>';
 const blob=new Blob([html],{type:"text/html"});
 const name=(data.settings.coverTitle||"دفتر التخرج").replace(/[^\p{L}\p{N} _-]/gu,"").trim()||"دفتر التخرج";
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name+".html";
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 onProgress("");
 return blob.size;
}
