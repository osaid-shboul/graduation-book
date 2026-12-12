// Reads a CliQ receipt on the guest's own phone (Tesseract.js, Arabic + English).
// The picture itself is uploaded for the owner to see; from the text we keep only
// the amount, the reference, the date and name-like lines.
import {parseReceipt} from "./cliq-parse.js";
let loading;
function loadTesseract(){
 if(window.Tesseract)return Promise.resolve(window.Tesseract);
 loading??=new Promise((resolve,reject)=>{
  const s=document.createElement("script");
  s.src="/vendor/ocr/tesseract.min.js";s.onload=()=>resolve(window.Tesseract);s.onerror=()=>{loading=null;reject(Error("ocr"));};
  document.head.append(s);
 });
 return loading;
}
export async function readReceipt(blob,onProgress=()=>{},signal){
 const T=await loadTesseract();
 if(signal?.aborted)return null;
 // Everything is served from this site (vendor/ocr), so it works without third-party CDNs.
 const worker=await T.createWorker(["ara","eng"],1,{workerPath:"/vendor/ocr/worker.min.js",corePath:"/vendor/ocr/",langPath:"/vendor/ocr/lang",workerBlobURL:false,logger:m=>{if(m.status==="recognizing text")onProgress(Math.round(m.progress*100));}});
 let timer,stop;
 try{
  if(signal?.aborted)return null;
  const interrupted=new Promise((_,reject)=>{
   stop=()=>reject(Error("interrupted"));
   signal?.addEventListener("abort",stop,{once:true});
   timer=setTimeout(stop,60000);
  });
  const {data}=await Promise.race([worker.recognize(blob),interrupted]);
  return parseReceipt(data.text||"");
 }finally{clearTimeout(timer);if(stop)signal?.removeEventListener("abort",stop);worker.terminate().catch(()=>{});}
}
export function receiptQuery(found){
 if(!found)return {};
 const q={};
 if(found.ref)q.ref=found.ref;
 if(found.fils)q.fils=String(found.fils);
 if(found.date)q.date=found.date;
 if(found.names?.length)q.names=JSON.stringify(found.names);
 return q;
}
