import {$,dialog,close,cover} from "./book-ui.js";
// Print the book on real paper: one book page per sheet, at a size print shops use for graduation books.
// The pages are drawn by the same renderer as the screen, so they look the same, only bigger.
const sizes={
 book:["٢٠×٢٤ سم · نفس شكل الدفتر",20,24],
 a5:["A5 · ١٤٫٨×٢١ سم",14.8,21],
 b5:["B5 · ١٧٫٦×٢٥ سم",17.6,25],
 square:["مربّع · ٢١×٢١ سم",21,21],
 a4:["A4 · ٢١×٢٩٫٧ سم",21,29.7]
};
const checks=[["cover","الغلاف كأول صفحة",true],["opening","صفحة العنوان والإهداء",true],["memories","صفحات الذكريات",true],["stickers","الستيكرات",true],["gifts","النقوط (صور العملات)",true],["numbers","أرقام الصفحات",true],["texture","لون الورق وملمسه",false]];
export function openPrint({entries,render,settings}){
 dialog("اطبع الدفتر",'<p class="look-hint">كل صفحة من الدفتر بتنطبع على ورقة لحالها. بعد ما تكبس «اطبع» بتقدر تختار طابعة، أو «حفظ PDF» وتبعته لمحل الطباعة.</p>'+
  '<fieldset class="print-box"><legend>حجم الورقة</legend>'+Object.entries(sizes).map(([k,[label]],i)=>'<label class="print-opt"><input type="radio" name="print-size" value="'+k+'" '+(i?"":"checked")+'>'+label+'</label>').join("")+'</fieldset>'+
  '<fieldset class="print-box"><legend>شو ينطبع</legend>'+checks.map(([k,label,on])=>'<label class="print-opt"><input type="checkbox" data-print="'+k+'" '+(on?"checked":"")+'>'+label+'</label>').join("")+'</fieldset>'+
  '<div class="dialog-actions"><button class="primary" id="do-print">اطبع</button><button class="soft" id="print-cancel">إلغاء</button></div>');
 $("#print-cancel").onclick=close;
 $("#do-print").onclick=()=>{
  const opt=Object.fromEntries([...document.querySelectorAll("[data-print]")].map(c=>[c.dataset.print,c.checked]));
  const [,w,h]=sizes[document.querySelector('input[name="print-size"]:checked').value];
  close();build(entries,render,settings,opt,w,h);
 };
}
function build(entries,render,settings,opt,w,h){
 document.querySelector("#print-root")?.remove();document.querySelector("#print-page")?.remove();
 const root=document.createElement("div");root.id="print-root";root.setAttribute("aria-hidden","true");
 root.classList.toggle("print-no-stickers",!opt.stickers);root.classList.toggle("print-no-gifts",!opt.gifts);
 root.classList.toggle("print-no-numbers",!opt.numbers);root.classList.toggle("print-plain",!opt.texture);
 const sheet=()=>{const s=document.createElement("section");s.className="print-sheet";root.append(s);return s;};
 if(opt.cover){const c=document.createElement("span");c.className="hardbook print-cover";sheet().append(c);cover(c,settings);}
 entries.forEach(({entry,index})=>{
  if(!opt.opening&&(entry.kind==="title"||entry.kind==="dedication"))return;
  if(!opt.memories&&entry.kind==="memory")return;
  const paper=document.createElement("div");paper.className="paper print-paper";sheet().append(paper);
  render(paper,entry,index);
 });
 const page=document.createElement("style");page.id="print-page";
 page.textContent="@page{size:"+w+"cm "+h+"cm;margin:0}#print-root .print-sheet{width:"+w+"cm;height:"+h+"cm}";
 document.head.append(page);document.body.append(root);
 const cleanup=()=>{root.remove();page.remove();removeEventListener("afterprint",cleanup);};
 addEventListener("afterprint",cleanup);
 // give photos and fonts a moment to be ready before the print dialog opens
 Promise.all([document.fonts.ready,...[...root.querySelectorAll("img")].map(i=>i.decode().catch(()=>{}))]).then(()=>setTimeout(()=>print(),150));
}
