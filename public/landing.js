import {cover} from "./book-ui.js";
import {stickerArt} from "./book-stickers.js";
import {buildLeaf} from "./book-motion.js";
import {isSlowNetwork,isLowPerf,isReducedMotion,createFrameMonitor} from "./perf.js";
{
const clamp=v=>Math.max(0,Math.min(1,v));
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const mix=(a,b,t)=>a+(b-a)*t;
const motionPreference=matchMedia("(prefers-reduced-motion: reduce)");
const stacked=matchMedia("(max-width:900px),(orientation:portrait) and (max-width:1100px)");
const $=s=>document.querySelector(s);
const name="أُسيد الشبول";
const base={photo:"/assets/graduate.webp",coverCaption:"دفعة ٢٠٢٦",graduateName:name,namePlace:"coverBottom",nameFont:"nastaliq",nameSize:7,coverFont:"naskh",coverSize:7,foil:"gold",cloth:"#1b2740",design:"full"};
const looks=[
 {design:"full",cloth:"#692736",foil:"gold",scene:"/assets/materials/shemagh-coffee.webp",sceneM:"",backdrop:"radial-gradient(70% 65% at 25% 45%,#8c3648,transparent 70%),radial-gradient(55% 50% at 80% 25%,#593524,transparent 68%),linear-gradient(145deg,#3d121c,#1e090e)",title:"صورة كاملة",text:"صورة الخرّيج على الغلاف كامل، واسمه بختم ذهبي لامع. والخلفية: شماغ ودلّة قهوة."},
 {design:"leather",cloth:"#1f3047",foil:"silver",scene:"/assets/materials/jordan-flag.webp",sceneM:"/assets/materials/jordan-flag-m.webp",backdrop:"radial-gradient(65% 60% at 28% 35%,#2b4a6e,transparent 70%),radial-gradient(55% 55% at 78% 75%,#1c4230,transparent 72%),linear-gradient(150deg,#162336,#0d131d)",title:"جلد ونافذة صورة",text:"جلد محبّب بخياطة على الأطراف، والصورة بنافذة محفورة. والخلفية: علم الأردن."},
 {design:"linenFoil",cloth:"#1f4a3f",foil:"gold",scene:"/assets/materials/petra-stone.webp",sceneM:"",backdrop:"radial-gradient(70% 65% at 75% 30%,#a35c44,transparent 70%),radial-gradient(60% 55% at 22% 72%,#26594c,transparent 72%),linear-gradient(150deg,#3d231b,#1d1414)",title:"كتان بختم ذهبي",text:"بدون صورة: قماش كتان وقبعة تخرّج محفورة بالذهب. والخلفية: حجر البترا."},
 {design:"fullFrame",cloth:"#3a1620",foil:"rose",scene:"/assets/materials/kufiya-olive.webp",sceneM:"",backdrop:"radial-gradient(65% 60% at 24% 40%,#4c5d3a,transparent 70%),radial-gradient(55% 55% at 78% 70%,#6b2a3b,transparent 72%),linear-gradient(150deg,#2a211d,#170c10)",title:"صورة بإطار",text:"صورة كاملة بإطار رفيع بلون روز جولد. والخلفية: كوفية فلسطينية وغصن زيتون."},
 {design:"linenMount",cloth:"#17161a",foil:"ivory",scene:"/assets/materials/grad-night.webp",sceneM:"",backdrop:"radial-gradient(60% 55% at 72% 24%,#4a3e28,transparent 66%),radial-gradient(65% 60% at 26% 72%,#2a2838,transparent 70%),linear-gradient(155deg,#17161f,#0b0a0e)",title:"صورة على كتان",text:"صورة مثبّتة على كتان أسود، بختم عاجي. والخلفية: ليلة التخرّج."}
];
const heroKeys=[0,.42,1];
const writeKeys=[.15,.40,.68,.94];

// ---- one modelled hardback: boards with thickness, page block, rounded spine, ribbon ----
function buildBook(el,{pages=false}={}){
 el.innerHTML=
  '<div class="bk"><div class="bk-in cloth"></div><div class="bk-out face cloth"></div><div class="edge-l cloth-edge"></div><div class="edge-t cloth-edge"></div><div class="edge-b cloth-edge"></div></div>'+
  '<div class="tb"><div class="tb-top paper page-shade" data-role="inner"></div><div class="tb-fore lines-v"></div><div class="tb-gut"></div><div class="tb-head lines-h"></div><div class="tb-tail lines-h"></div></div>'+
  '<div class="ribbon"></div>'+
  (pages?'<div class="lf"><div class="face front paper page-shade" data-role="leaf-front"></div><div class="face back paper page-shade" data-role="leaf-back"></div></div>':'')+
  '<div class="spine"></div>'+
  '<div class="fb"><div class="fb-front face"><span class="hardbook"></span></div><div class="fb-in face cloth"></div><div class="edge-l cloth-edge"></div><div class="edge-t cloth-edge"></div><div class="edge-b cloth-edge"></div></div>';
 return {el,cover:el.querySelector(".hardbook"),spine:el.querySelector(".spine"),part:r=>el.querySelector('[data-role="'+r+'"]')};
}
// Spine strips on a flattened half-ellipse (or 1 lightweight flat cloth bar on low-perf devices).
function shapeSpine(book,bw){
 const low=isLowPerf();
 if(book.spineWidth===bw&&book.spineLow===low)return;
 book.spineWidth=bw;
 book.spineLow=low;
 const T=bw*.15;
 if(low){
  book.spine.innerHTML='<i class="spine-flat" style="width:'+T+'px;left:0;transform:translate3d(.5px,0,0) rotateY(90deg)"></i>';
  return;
 }
 const R=T/2,k=.42,N=9,pts=[];
 for(let j=0;j<=N;j++){const a=-Math.PI/2+Math.PI*j/N;pts.push([k*R*Math.cos(a),-R-R*Math.sin(a)]);}
 let html='<i class="cloth spine-back" style="width:'+T+'px;left:0;transform:translate3d(.5px,0,0) rotateY(90deg)"></i>';
 for(let j=0;j<N;j++){
  const [x0,z0]=pts[j],[x1,z1]=pts[j+1],dx=x1-x0,dz=z1-z0,L=Math.hypot(dx,dz)+3;
  const beta=Math.atan2(-dz,dx),nx=Math.sin(beta),nz=Math.cos(beta);
  const light=.58+.5*Math.max(0,.7*nz+.3*nx);
  html+='<i class="cloth" style="width:'+L+'px;left:'+(-L/2)+'px;transform:translate3d('+((x0+x1)/2)+'px,0,'+((z0+z1)/2)+'px) rotateY('+beta+'rad);filter:brightness('+light.toFixed(2)+')"></i>';
 }
 book.spine.innerHTML=html;
}
function dress(book,look){
 cover(book.cover,{...base,...look});
 book.el.style.setProperty("--cloth",look.cloth);
}

// ---- hero book with its pages ----
const hero=$("#hero"),heroBook=buildBook($("#hero-book"),{pages:true}),heroFloor=$("#hero-floor");
dress(heroBook,base);
heroBook.part("leaf-front").innerHTML='<div class="title-page"><span class="deco">✧</span><strong class="tp-title font-naskh">دفتر تخرّجي</strong><span class="tp-rule"></span><span class="tp-name name-font-nastaliq">'+name+'</span><span class="tp-sub">قلّب الصفحة واترك ذكراك</span></div>';
heroBook.part("leaf-back").innerHTML='<div class="dedication"><span class="deco">✧</span><strong>إهداء</strong><small>لأمي وأبوي، ولكل حدا كان سند بهالطريق… هالدفتر إلكم.</small></div>';
const placed=(cls,x,y,angle,inner,scale=1,style="")=>'<div class="placed '+cls+'" style="left:'+x+'%;top:'+y+'%;--angle:'+angle+'deg;--scale:'+scale+';'+style+'">'+inner+'</div>';
const note=(v,shift,tilt)=>'<span class="pile-layer" style="--shift:'+shift+'%;--rise:-4%;--tilt:'+tilt+'deg"><span class="currency-photo banknote"><img draggable="false" loading="lazy" decoding="async" src="/assets/currency/'+v+'.webp" alt=""></span></span>';
const samplePage=
 placed("text font-free",50,22,-2,"ألف مبروك يا أُسيد!\nفخورين فيك وبتعبك،\nوالجاي أحلى",1,"color:#5a2433")+
 placed("sticker",20,48,-10,stickerArt("cap"),1.1)+
 placed("sticker",81,50,8,stickerArt("rose3d"),.62)+
 placed("ink",31,70,-4,'<svg viewBox="0 0 400 180" fill="none" stroke="#27234b" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M40 120c20-50 45-80 60-70 14 9-16 62-4 66 14 4 30-58 48-52 16 6-8 50 6 52 18 2 22-40 40-38 16 2 4 34 22 34 22 0 40-30 70-30"/><path d="M70 150c80-12 170-14 260-24"/></svg>',1.3)+
 placed("gift",71,76,3,'<span class="money-stack"><span class="money-pile notes">'+note("20000",-18,-7)+note("10000",18,6)+'</span></span>',1.35)+
 '<span class="pagenum">محمد  —  ٣</span>';

// ---- looks: scenes, steps, dots, book ----
const scenes=$("#scenes"),steps=$("#look-steps"),dots=$("#look-dots"),looksSec=$("#looks");
let lookBook=null;
const lookFloor=$("#look-floor");
scenes.innerHTML=looks.map(()=>"<i></i>").join("");
const layers=[...scenes.children];
const saveData=()=>navigator.connection?.saveData===true;
// The five scene pictures are big, so they are fetched only when the "looks" section comes close (or skipped on Save-Data).
let scenesNear=false;
let shown=-1;
function paintScenes(){
 if(!scenesNear)return;
 const lite=saveData(),active=Math.max(0,shown);
 for(let i=Math.max(0,active-1);i<=Math.min(looks.length-1,active+1);i++){
  const look=looks[i];
  if(lite){
   if(layers[i].dataset.src!=="grad"){layers[i].dataset.src="grad";layers[i].style.backgroundImage=look.backdrop;layers[i].style.backgroundPosition="center";}
   continue;
  }
  const url=stacked.matches&&look.sceneM||look.scene;
  if(layers[i].dataset.src!==url){layers[i].dataset.src=url;layers[i].style.backgroundImage='url("'+url+'")';}
  layers[i].style.backgroundPosition=stacked.matches&&!look.sceneM?"left top":"center";
 }
}
steps.innerHTML=looks.map(()=>'<li><button type="button"><strong></strong><span></span></button></li>').join("");
const stepItems=[...steps.children];
stepItems.forEach((li,i)=>{
 const btn=li.firstElementChild;
 btn.querySelector("strong").textContent=looks[i].title;
 btn.querySelector("span").textContent=looks[i].text;
 btn.addEventListener("click",()=>goToLook(i));
});
dots.innerHTML=looks.map(()=>'<button type="button"><i aria-hidden="true"></i></button>').join("");
const dotBtns=[...dots.children];
dotBtns.forEach((btn,i)=>{
 btn.setAttribute("aria-label",looks[i].title);
 btn.addEventListener("click",()=>goToLook(i));
});
const staticLook=$("#static-look");
looks.forEach((look,i)=>staticLook.add(new Option(look.title,String(i))));
staticLook.onchange=()=>{showLook(Number(staticLook.value));request();};
const nearbyLooks=new IntersectionObserver(es=>{
 if(!es.some(e=>e.isIntersecting))return;
 nearbyLooks.disconnect();scenesNear=true;
 lookBook=buildBook($("#look-book"));layout();showLook(Number(staticLook.value));request();
},{rootMargin:isSlowNetwork()?"25% 0px":"120% 0px"});
nearbyLooks.observe(looksSec);
function markLookNav(i){
 stepItems.forEach((li,k)=>{
  const on=k===i;
  li.classList.toggle("on",on);
  const btn=li.firstElementChild;
  if(on)btn.setAttribute("aria-current","step");else btn.removeAttribute("aria-current");
 });
 dotBtns.forEach((btn,k)=>{
  if(k===i)btn.setAttribute("aria-current","step");else btn.removeAttribute("aria-current");
 });
}
function showLook(i){
 markLookNav(i);
 if(!lookBook||i===shown)return;
 shown=i;dress(lookBook,looks[i]);paintScenes();
}
function goToLook(i){
 staticLook.value=String(i);
 if(isReducedMotion()){showLook(i);request();return;}
 scrollToKeyframe(looksSec,(i+.5)/looks.length);
}

// ---- sizes: the hero book is modelled at its largest (zoomed-in) size and only ever scaled down, so text stays sharp ----
let heroBW=400,closedS=.7,openS=.6,lookBW=300;
let curl=null,curlProgress=-1;
const leaf=heroBook.el.querySelector(".lf");
function curlPage(turn){
 if(isLowPerf()){
  if(curl){curl.mesh.remove();curl=null;}
  curlProgress=-1;
  if(leaf.style.visibility!=="")leaf.style.visibility="";
  return;
 }
 if(turn===curlProgress)return;
 curlProgress=turn;
 const midway=turn>0&&turn<1;
 if(midway&&!curl){
  curl=buildLeaf(heroBook.part("leaf-front"),heroBook.part("leaf-back"),leaf.offsetWidth,leaf.offsetHeight,stacked.matches?6:12);
  curl.mesh.classList.add("hero-curl");
  heroBook.el.append(curl.mesh);
 }
 leaf.style.visibility=midway?"hidden":"";
 if(curl){curl.mesh.hidden=!midway;if(midway)curl.pose(turn);}
}
function layout(){
 const vw=innerWidth,vh=innerHeight,small=stacked.matches;
 heroBW=Math.round(small?Math.min(vw*.9,vh*.62*.74):Math.min(vh*.8*.74,vw*.42));
 const closedW=small?Math.min(vw*.56,vh*.34*.74,300):Math.min(vw*.24,vh*.58*.74,340);
 closedS=closedW/heroBW;
 openS=Math.min(closedS*1.08,(small?vw*.92:vw*.56)/(2*heroBW*1.02));
 lookBW=Math.round(small?Math.min(vw*.52,vh*.42*.74,320):Math.min(vw*.24,vh*.6*.74,360));
 if(heroBook.spineWidth!==heroBW){curl?.mesh.remove();curl=null;curlProgress=-1;}
 heroBook.el.style.setProperty("--bw",heroBW+"px");shapeSpine(heroBook,heroBW);
 if(lookBook){lookBook.el.style.setProperty("--bw",lookBW+"px");shapeSpine(lookBook,lookBW);paintScenes();}
 request();
}
const progress=r=>clamp(-r.top/(r.height-innerHeight));
const onScreen=r=>r.bottom>-40&&r.top<innerHeight+40;
// Each scroll frame sets many CSS variables; a write is skipped when the value did not change,
// because every write makes the browser restyle the whole 3D book under that element.
const written=new WeakMap();
function put(el,name,value){let m=written.get(el);if(!m)written.set(el,m=new Map());if(m.get(name)!==value){m.set(name,value);el.style.setProperty(name,value);}}

let lowPerfApplied=isLowPerf(),lastFrameTime=0;
function applyLowPerf(){
 lowPerfApplied=true;
 if(curl){curl.mesh.remove();curl=null;curlProgress=-1;}
 if(leaf.style.visibility!=="")leaf.style.visibility="";
 hero.classList.remove("in-view");looksSec.classList.remove("in-view");
 shapeSpine(heroBook,heroBW);
 if(lookBook)shapeSpine(lookBook,lookBW);
 if(shelfBooks.length)shelfLayout();
}
const frameMonitor=createFrameMonitor(applyLowPerf);
let heroIn=false,looksIn=false;
function frame(now=performance.now()){
 ticking=false;
 if(!lowPerfApplied&&!isReducedMotion()){
  if(lastFrameTime&&now-lastFrameTime>500)frameMonitor.reset();
  frameMonitor.tick(now);
  lastFrameTime=now;
 }
 const small=stacked.matches;
 // read every position first, then write: reading after a write would force an extra layout each frame
 const heroR=hero.getBoundingClientRect(),looksR=looksSec.getBoundingClientRect(),writeR=write.getBoundingClientRect(),stage=heroBook.el.parentElement.getBoundingClientRect();
 const hVis=onScreen(heroR),lVis=onScreen(looksR),wVis=onScreen(writeR);
 if(hVis!==heroIn){heroIn=hVis;if(!lowPerfApplied)hero.classList.toggle("in-view",hVis);}
 if(lVis!==looksIn){looksIn=lVis;if(!lowPerfApplied)looksSec.classList.toggle("in-view",lVis);}
 if(hVis)heroFrame(small,heroR,stage);
 if(lookBook&&lVis)looksFrame(looksR);
 if(wVis)writeFrame(writeR);
}
function heroFrame(small,heroR,stage){
 // 1. hero: turn to face us, open the board, turn the first leaf, then move in on the guest's page
 const p=isReducedMotion()?0:progress(heroR);
 const settle=ease(clamp(p/.14)),open=ease(clamp((p-.1)/.28)),turn=ease(clamp((p-.42)/.24)),dive=ease(clamp((p-.7)/.26));
 if(open>0&&!heroBook.part("inner").firstChild)heroBook.part("inner").innerHTML=samplePage;
 const s=mix(mix(closedS,openS,open),1,dive);
 const toCenter=innerWidth/2-(stage.left+stage.width/2);
 const tx=-.5*heroBW*s*open*(1-dive)+toCenter*dive;
 const ry=mix(-34,-4,settle)+4*open, rx=mix(-12,0,settle)+9*open*(1-dive);
 const B=heroBook.el;
 const rise=small?((innerHeight+64)/2-stage.top-stage.height/2)*open:0;
 put(B,"--s",s.toFixed(4));put(B,"--tx",tx.toFixed(1)+"px");put(B,"--ty",rise.toFixed(1)+"px");
 put(B,"--ry",ry.toFixed(2)+"deg");put(B,"--rx",rx.toFixed(2)+"deg");
 put(B,"--open",(180*open).toFixed(2)+"deg");put(B,"--turn",(180*turn).toFixed(2)+"deg");
 const drop=Math.pow(Math.sin(open*Math.PI/2),2),lift=Math.pow(Math.sin(turn*Math.PI/2),2);
 put(B,"--drop",drop.toFixed(4));
 put(B,"--lz","calc(var(--b) * -1 + .6px - (var(--T) - var(--b) * 2 - .6px) * "+lift.toFixed(4)+")");
 const spineHidden=open>.55?"hidden":"";if(heroBook.spine.style.visibility!==spineHidden)heroBook.spine.style.visibility=spineHidden;
 put(B,"--leaf-light",Math.sin(turn*Math.PI).toFixed(3));
 curlPage(turn);
 const bh=heroBW/.74;
 put(heroFloor,"--fw",(heroBW*s*(1.05+open*.95)).toFixed(1)+"px");
 put(heroFloor,"--fx",(tx+heroBW*s*.5*open*(1-dive)).toFixed(1)+"px");
 put(heroFloor,"--fy",(bh*s*.5-heroBW*s*.08+rise).toFixed(1)+"px");
 put(heroFloor,"--fo",(1-dive*.6).toFixed(2));
 put(hero,"--fade",clamp(p/.12).toFixed(3));
}
function looksFrame(looksR){
 // 2. looks: hold, spin to show the spine, swap the cloth, land; the next scene fades in over the last
 const reduced=isReducedMotion(),n=looks.length;
 const q=reduced?(Number(staticLook.value)+.5)/n:progress(looksR),pos=Math.min(n-.001,q*n),i=Math.floor(pos),f=pos-i;
 let spin=0;
 if(f>.74&&i<n-1)spin=90*ease((f-.74)/.26);
 else if(f<.26&&i>0)spin=-90*(1-ease(f/.26));
 showLook(i);
 const L=lookBook.el;
 put(L,"--ry",(-24+spin).toFixed(2)+"deg");put(L,"--rx","8deg");
 put(L,"--ty",(-6*Math.sin(Math.abs(spin)*Math.PI/180)).toFixed(2)+"px");
 put(lookFloor,"--fw",(lookBW*1.25)+"px");put(lookFloor,"--fy",(lookBW/.74*.5-lookBW*.06).toFixed(1)+"px");
 layers.forEach((l,k)=>{
  const enter=k===0?clamp(q/.05):clamp((pos-(k-.16))/.32);
  const o=enter.toFixed(3);if(l.style.opacity!==o)l.style.opacity=o;if(l.style.zIndex!==String(k))l.style.zIndex=String(k);
  put(l,"--z",(1+.06*(1-enter)).toFixed(3));
 });
 put(scenes,"--top-fade",(100-clamp(q/.05)*100).toFixed(1)+"%");
}
// ---- 3. a guest writes their page: each part appears as you scroll ----
const write=$("#write"),wdPage=$("#wd-page"),wdSteps=[...$("#wd-steps").children],tools=[...document.querySelectorAll(".phone-tools i")];
let wdParts;
const wdAt=[.06,.27,.33,.5,.76];
let wdStep=-1;
function markWriteNav(step){
 wdSteps.forEach((li,k)=>{
  const on=k===step;
  li.classList.toggle("on",on);
  const btn=li.firstElementChild;
  if(btn){if(on)btn.setAttribute("aria-current","step");else btn.removeAttribute("aria-current");}
 });
 tools.forEach((t,k)=>t.classList.toggle("on",k===step));
}
wdSteps.forEach((li,k)=>{
 li.firstElementChild?.addEventListener("click",()=>{
  if(isReducedMotion()){wdStep=k;markWriteNav(k);return;}
  scrollToKeyframe(write,writeKeys[k]);
 });
});
function writeFrame(writeR){
 if(!wdParts){wdPage.innerHTML=samplePage;wdParts=[...wdPage.querySelectorAll(".placed")];}
 const reduced=isReducedMotion(),w=reduced?1:progress(writeR);
 wdParts.forEach((el,k)=>el.classList.toggle("on",w>=wdAt[k]));
 put(wdParts[3],"--draw",reduced?"1":clamp((w-.5)/.18).toFixed(3));
 if(reduced){if(wdStep<0){wdStep=0;markWriteNav(0);}return;}
 const step=w<.25?0:w<.48?1:w<.74?2:3;
 if(step!==wdStep){wdStep=step;markWriteNav(step);}
}

// ---- gentle settle-on-pause: nudges to nearest clean resting keyframe once user stops scrolling ----
const hasScrollEnd="onscrollend" in window;
let touchActive=false,pointerActive=false,settling=false,pendingAfterTouch=false;
let settleTimer=0,settlingTimer=0;
const isTouching=()=>touchActive||pointerActive;
function cancelSettle(){
 clearTimeout(settleTimer);settleTimer=0;
 pendingAfterTouch=false;
 if(settling){settling=false;clearTimeout(settlingTimer);settlingTimer=0;}
}
function keyframeY(sec,k){
 const r=sec.getBoundingClientRect();
 const travel=Math.max(0,r.height-innerHeight);
 const maxScroll=Math.max(0,document.documentElement.scrollHeight-innerHeight);
 return Math.max(0,Math.min(maxScroll,Math.round(scrollY+r.top+travel*clamp(k))));
}
function scrollToKeyframe(sec,k){
 cancelSettle();
 const targetY=keyframeY(sec,k);
 if(Math.abs(targetY-scrollY)<2)return;
 settling=true;
 clearTimeout(settlingTimer);
 settlingTimer=setTimeout(()=>{settling=false;settlingTimer=0;},600);
 window.scrollTo({top:targetY,behavior:isReducedMotion()?"auto":"smooth"});
}
function nearestKey(val,keys){
 let best=keys[0],bestD=Math.abs(val-keys[0]);
 for(let i=1;i<keys.length;i++){
  const d=Math.abs(val-keys[i]);
  if(d<bestD){bestD=d;best=keys[i];}
 }
 return {key:best,dist:bestD};
}
const inStickyBand=r=>r.top<=1&&r.bottom>=innerHeight-1&&r.height>innerHeight+2;
function trySettle(){
 settleTimer=0;
 if(settling||isTouching()||isReducedMotion()||document.hidden)return;
 const heroR=hero.getBoundingClientRect();
 if(inStickyBand(heroR)){
  const p=progress(heroR),{key,dist}=nearestKey(p,heroKeys);
  if(dist>.03&&dist<=.35)scrollToKeyframe(hero,key);
  return;
 }
 const looksR=looksSec.getBoundingClientRect();
 if(inStickyBand(looksR)){
  const q=progress(looksR),n=looks.length,pos=Math.min(n-.001,q*n),i=Math.floor(pos),f=pos-i;
  if(Math.abs(f-.5)>.08)scrollToKeyframe(looksSec,(i+.5)/n);
  return;
 }
 const writeR=write.getBoundingClientRect();
 if(inStickyBand(writeR)){
  const w=progress(writeR),{key,dist}=nearestKey(w,writeKeys);
  if(dist>.04&&dist<=.25)scrollToKeyframe(write,key);
 }
}
function scheduleSettle(){
 clearTimeout(settleTimer);
 if(isReducedMotion()||settling||isTouching())return;
 settleTimer=setTimeout(()=>{pendingAfterTouch=false;trySettle();},180);
}
function onScroll(){
 request();
 if(isReducedMotion())return;
 if(settling){
  clearTimeout(settlingTimer);
  settlingTimer=setTimeout(()=>{settling=false;settlingTimer=0;},hasScrollEnd?350:220);
  return;
 }
 if(pendingAfterTouch){clearTimeout(settleTimer);settleTimer=0;pendingAfterTouch=false;}
 if(!hasScrollEnd){
  if(isTouching()){pendingAfterTouch=true;clearTimeout(settleTimer);settleTimer=0;}
  else scheduleSettle();
 }
}
function onScrollEnd(){
 frameMonitor.reset();lastFrameTime=0;
 if(settling){settling=false;clearTimeout(settlingTimer);settlingTimer=0;return;}
 if(isReducedMotion())return;
 if(isTouching()){pendingAfterTouch=true;return;}
 trySettle();
}

// ---- 5. a shelf of saved books ----
let shelfBooks=[];
function buildShelf(){shelfBooks=looks.slice(0,4).map((l,i)=>{
 const slot=document.createElement("div");slot.className="shelf-slot";slot.innerHTML='<div class="book3d"></div>';$("#shelf").append(slot);
 const b=buildBook(slot.firstChild);dress(b,{...l,graduateName:["أُسيد الشبول","سارة أحمد","محمد علي","ليان خالد"][i]});
 b.el.style.setProperty("--ry",[-26,-18,-22,-14][i]+"deg");b.el.style.setProperty("--rx","-8deg");
 return b;
});shelfLayout();}
const shelfObserver=new IntersectionObserver(entries=>{
 if(entries.some(e=>e.isIntersecting)){shelfObserver.disconnect();buildShelf();}
},{rootMargin:isSlowNetwork()?"120px":"400px"});
shelfObserver.observe($("#shelf"));
function shelfLayout(){
 if(!shelfBooks.length)return;
 const w=$("#shelf").clientWidth||600,bw=Math.round(Math.max(64,Math.min(120,(w-60)/4/1.18)));
 shelfBooks.forEach(b=>{b.el.style.setProperty("--bw",bw+"px");shapeSpine(b,bw);});
}
// ---- reveal bands as they enter ----
const seen=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");seen.unobserve(e.target);}}),{threshold:.18});
document.querySelectorAll(".reveal").forEach(el=>seen.observe(el));

let ticking=false;
function request(){if(!ticking){ticking=true;requestAnimationFrame(frame);}}
addEventListener("scroll",onScroll,{passive:true});
if(hasScrollEnd)addEventListener("scrollend",onScrollEnd,{passive:true});
addEventListener("wheel",cancelSettle,{passive:true});
addEventListener("keydown",cancelSettle,{passive:true});
addEventListener("touchstart",()=>{touchActive=true;cancelSettle();},{passive:true});
addEventListener("touchend",e=>{touchActive=e.touches.length>0;if(!isTouching()&&pendingAfterTouch)scheduleSettle();},{passive:true});
addEventListener("touchcancel",e=>{touchActive=e.touches.length>0;if(!isTouching()&&pendingAfterTouch)scheduleSettle();},{passive:true});
addEventListener("pointerdown",e=>{if(e.pointerType!=="touch")pointerActive=true;cancelSettle();},{passive:true});
addEventListener("pointerup",()=>{pointerActive=false;if(!isTouching()&&pendingAfterTouch)scheduleSettle();},{passive:true});
addEventListener("pointercancel",()=>{pointerActive=false;if(!isTouching()&&pendingAfterTouch)scheduleSettle();},{passive:true});
addEventListener("blur",()=>{touchActive=false;pointerActive=false;cancelSettle();});
document.addEventListener("visibilitychange",()=>{frameMonitor.reset();lastFrameTime=0;if(document.hidden)cancelSettle();});
motionPreference.addEventListener("change",()=>{if(isReducedMotion())cancelSettle();lowPerfApplied=isLowPerf();layout();shelfLayout();});
navigator.connection?.addEventListener?.("change",paintScenes);
addEventListener("resize",()=>{layout();shelfLayout();});stacked.addEventListener("change",layout);
showLook(0);
document.fonts.ready.then(()=>{layout();shelfLayout();});layout();shelfLayout();
}
