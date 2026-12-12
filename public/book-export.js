import {neededAssets,keepsStyleURL} from "./book-assets.js";
import {photoSrc} from "./book-config.js";
// Builds one self-contained HTML file of a saved copy: page markup, styles, fonts, photos, data and the
// bundled reader all travel inside it, so it opens by itself with no server and no internet.
async function dataURL(url){
 const res=await fetch(url);if(!res.ok)throw Error("تعذّر تجهيز ملف: "+url);
 const blob=await res.blob();
 return await new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=bad;r.readAsDataURL(blob);});
}
export async function downloadCopy(data,onProgress=()=>{}){
 const need=neededAssets(data);
 const cache=new Map();
 const embed=url=>{if(!cache.has(url))cache.set(url,dataURL(url));return cache.get(url);};
 onProgress("بجهّز الصفحات…");
 // 1) stylesheets, with the pictures and fonts this copy uses folded in
 const sheets=[...document.querySelectorAll('link[rel="stylesheet"]')].map(l=>new URL(l.href).pathname);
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
 const copy=structuredClone(data);
 const swap=async u=>u&&u.startsWith("/")?await embed(photoSrc(u)):u;
 copy.settings.photo=await swap(copy.settings.photo);
 for(const m of copy.settings.memories||[])for(const p of m.photos||[])p.url=await swap(p.url);
 const assets={};
 for(const u of need.urls)if(u.startsWith("/assets/"))assets[u]=await embed(u);
 onProgress("بجمع الدفتر بملف واحد…");
 // 3) the page itself and the bundled reader
 const page=await (await fetch("/book.html")).text();
 const icon=document.querySelector('link[rel="icon"]').href;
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
