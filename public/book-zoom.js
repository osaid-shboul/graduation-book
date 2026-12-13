// Phone reading: browse an open spread, tap a page to lift it into a single full-width page.
// Every change is a FLIP: measure the spread, switch layout, then animate from the old box to the new one,
// so text and drawings stay sharp (no scaled screenshots) and the motion can be interrupted.
import {isLowPerf,isReducedMotion,createFrameMonitor} from "./perf.js";

const ease="cubic-bezier(.2,.86,.24,1)";

export function createZoom({stage,spread,onChange=()=>{}}){
 const body=document.body;
 let running=[];
 const side=()=>body.classList.contains("zoomed")?body.dataset.focus:null;
 function stop(){for(const a of running)a.cancel();running=[];}
 async function set(next,mutate,{instant=false,duration:fixed=0,easing=ease}={}){
  stop();
  const before=spread.getBoundingClientRect(),stageBefore=stage.getBoundingClientRect();
  const wasZoomed=!!side();
  mutate?.();
  spread.style.translate="";body.classList.remove("page-dragging");clearFold();
  body.classList.toggle("zoomed",!!next);
  if(next)body.dataset.focus=next;else delete body.dataset.focus;
  onChange(side());
  const after=spread.getBoundingClientRect(),stageAfter=stage.getBoundingClientRect();
  if(next&&!wasZoomed)hintOnce(instant?1500:900);
  if(instant||isReducedMotion()||!after.width||!before.width)return;
  const dx=before.left-after.left,dy=before.top-after.top,k=before.width/after.width;
  if(Math.abs(dx)<.5&&Math.abs(dy)<.5&&Math.abs(k-1)<.002)return;
  const low=isLowPerf();
  const pan=wasZoomed&&!!next&&Math.abs(k-1)<.002;
  const baseDur=fixed||(pan?460:Math.round(560+Math.min(160,Math.abs(1-k)*120)));
  const duration=low?Math.min(220,baseDur):baseDur;
  running=[
   spread.animate([{transform:"translate3d("+dx+"px,"+dy+"px,0) scale("+k+")"},{transform:"none"}],{duration,easing})
  ];
  if(!low&&(Math.abs(stageBefore.height-stageAfter.height)>1||Math.abs(stageBefore.width-stageAfter.width)>1)){
   running.push(stage.animate([{height:stageBefore.height+"px",width:stageBefore.width+"px"},{height:stageAfter.height+"px",width:stageAfter.width+"px"}],{duration,easing}));
  }
  await Promise.all(running.map(a=>a.finished)).catch(()=>{});
 }
 // The open book follows the finger while zoomed; letting go either settles back or (past the
 // threshold the page handlers use) moves on. The FLIP in set() starts from wherever the finger left it.
 let drag=null,fold=null;
 // Past the end of the spread the page's free edge starts to lift, like the curl in a reading app.
 function clearFold(){fold?.remove();fold=null;}
 function showFold(over){
  const sideOf=over>0?"leaf":"facing",page=spread.querySelector(".paper."+sideOf);
  if(!page)return clearFold();
  if(!fold||fold.parentElement!==page){clearFold();fold=document.createElement("span");fold.className="zfold "+(over>0?"at-left":"at-right");fold.setAttribute("aria-hidden","true");page.append(fold);}
  const w=Math.min(page.clientWidth*.42,Math.abs(over)*1.6);
  fold.style.width=w+"px";fold.style.setProperty("--lift",Math.min(1,Math.abs(over)/60).toFixed(3));
 }
 // The first time someone lifts a page, the book nudges toward the page that peeks in, once.
 function hintOnce(delay){
  let seen=false;try{seen=localStorage.getItem("grad-swipe-hint")==="1";localStorage.setItem("grad-swipe-hint","1");}catch{}
  if(seen||isReducedMotion()||isLowPerf())return;
  setTimeout(()=>{
   if(!side()||drag?.live)return;
   const t=getComputedStyle(spread).translate,base=t==="none"?0:parseFloat(t)||0,dir=side()==="leaf"?-1:1;
   const at=v=>({translate:(base+dir*v)+"px 0"});
   spread.animate([at(0),at(34),at(0),at(14),at(0)],{duration:1100,easing:"cubic-bezier(.3,.7,.3,1)"});
  },delay);
 }
 stage.addEventListener("pointerdown",e=>{
  if(!side()||body.classList.contains("is-editing")||e.button!==0)return;
  const t=getComputedStyle(spread).translate,base=t==="none"?0:parseFloat(t)||0;
  const max=0,min=stage.clientWidth-spread.offsetWidth;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,base,min,max,live:false};
 });
 stage.addEventListener("pointermove",e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.live){if(Math.abs(dx)<6||Math.abs(dx)<Math.abs(dy))return;drag.live=true;stop();body.classList.add("page-dragging");}
  let x=drag.base+dx;
  if(x>drag.max)x=drag.max+(x-drag.max)*.35;            // past either end it resists, like a page held by the spine
  if(x<drag.min)x=drag.min+(x-drag.min)*.35;
  spread.style.translate=x+"px 0";
 });
 const end=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const was=drag.live;drag=null;
  if(!was)return;
  clearFold();
  // Page handlers run first (the event reaches them before the stage). If none of them moved on,
  // glide back to the page we were on.
  requestAnimationFrame(()=>{if(spread.style.translate&&side())set(side(),null,{duration:380});});
 };
 stage.addEventListener("pointerup",end);
 stage.addEventListener("pointercancel",e=>{if(drag?.id===e.pointerId){drag=null;clearFold();if(spread.style.translate&&side())set(side(),null,{duration:380});}});
 return {side,set};
}

// Single-page turn for the zoomed view: like a reading app, one page lifts from its free edge and
// turns over toward the spine (right edge), revealing the next page beneath it. Going back, the
// previous page swings down over the current one. `update` swaps the content and returns the new page.
const easeInOut=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function copyOf(page,r){
 const c=page.cloneNode(true);c.removeAttribute("id");for(const x of c.querySelectorAll("[id]"))x.removeAttribute("id");
 c.inert=true;c.classList.remove("has-invite","editable");c.classList.add("zturn-page");
 Object.assign(c.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
 return c;
}
export async function turnPage(dir,page,update,duration=720){
 const r=page.getBoundingClientRect();
 page.closest(".spread")?.style.removeProperty("translate");document.body.classList.remove("page-dragging");
 if(isReducedMotion()||!r.width){update();return;}
 const layer=document.createElement("div");layer.className="zturn";layer.inert=true;layer.setAttribute("aria-hidden","true");
 const current=copyOf(page,r);
 if(isLowPerf()){
  layer.append(current);document.body.append(layer);
  update();
  try{
   const anim=current.animate(
    [{transform:"translate3d(0,0,0)",opacity:1},{transform:"translate3d("+(dir>0?"18%":"-18%")+",0,0)",opacity:0}],
    {duration:220,easing:"cubic-bezier(.22,.8,.28,1)"}
   );
   await anim.finished.catch(()=>{});
  }finally{layer.remove();}
  return;
 }
 const shadow=document.createElement("div");shadow.className="zturn-shadow";
 Object.assign(shadow.style,{top:r.top+"px",height:r.height+"px",left:r.left+"px",width:r.width+"px",transformOrigin:"100% 50%"});
 layer.append(current);document.body.append(layer);
 let moving=current;
 const next=update();
 if(dir<0){                        // previous page comes down over the one we leave
   moving=copyOf(next,r);
   layer.append(shadow,moving);
 }else layer.insertBefore(shadow,current);
 const light=document.createElement("span");light.className="zturn-light";moving.append(light);
 moving.style.transformOrigin="100% 50%";
 const persp=r.width*3.4,start=performance.now(),monitor=createFrameMonitor();
 try{
  await new Promise(done=>{
   function frame(now){
    monitor.tick(now);
    const t=Math.min(1,(now-start)/duration),e=easeInOut(t);
    const a=(dir>0?e:1-e)*91;                       // 0 = flat on the page, 90 = edge-on at the spine
    const lift=Math.sin(a*Math.PI/180);
    moving.style.transform="perspective("+persp+"px) rotateY("+a.toFixed(2)+"deg)";
    light.style.opacity=lift.toFixed(3);
    const cover=Math.cos(a*Math.PI/180);           // how much of the page the turning leaf still covers
    const sx=Math.min(1,cover+0.18*lift);
    shadow.style.transform="scaleX("+sx.toFixed(4)+")";
    shadow.style.opacity=(0.85*lift).toFixed(3);
    if(t<1&&!document.hidden)requestAnimationFrame(frame);else done();
   }
   requestAnimationFrame(frame);
  });
 }finally{layer.remove();}
}
