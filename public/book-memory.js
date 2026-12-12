import {esc} from "./book-ui.js";
import {photoSrc} from "./book-config.js";

// Fixed slots per photo count, so every memory page looks composed without dragging.
const slots={
 1:[{x:50,y:38,w:60,r:-2}],
 2:[{x:33,y:30,w:46,r:-5},{x:66,y:52,w:46,r:4}],
 3:[{x:31,y:25,w:40,r:-6},{x:69,y:29,w:38,r:5},{x:46,y:57,w:42,r:-2}],
 4:[{x:30,y:23,w:37,r:-4},{x:70,y:24,w:37,r:3},{x:31,y:55,w:37,r:3},{x:69,y:56,w:37,r:-4}]
};
const straight={print:true};

export function renderMemory(el,memory,number){
 el.replaceChildren();
 const photos=(memory.photos||[]).slice(0,4), layout=slots[photos.length]||[];
 const page=document.createElement("div");
 page.className="memory-page";page.dataset.count=photos.length;
 page.innerHTML='<span class="memory-tag" aria-hidden="true">✧ ذكرياتي</span>'+photos.map((p,i)=>{
   const slot=layout[i], angle=straight[p.style]?0:slot.r;
   const tall=photos.length===1;
   return '<figure class="memory-photo style-'+esc(p.style||"tape")+(tall?' tall':'')+'" style="left:'+slot.x+'%;top:'+slot.y+'%;width:'+slot.w+'%;--r:'+angle+'deg">'+
     '<span class="memory-image" role="img" aria-label="'+esc(p.caption||"صورة من ذكريات صاحب الدفتر")+'" style="background-image:url(&quot;'+esc(photoSrc(p.url))+'&quot;)"></span>'+
     (p.style==="polaroid"&&p.caption?'<figcaption class="font-free">'+esc(p.caption)+'</figcaption>':'')+'</figure>';
 }).join("")+(memory.quote?'<blockquote class="memory-quote font-'+esc(memory.quoteFont||"naskh")+(photos.length?'':' alone')+(memory.quote.length>140?' long':'')+'" dir="auto">'+esc(memory.quote)+'</blockquote>':'');
 el.append(page);
 if(number){const n=document.createElement("span");n.className="pagenum";n.textContent=number;el.append(n);}
}
