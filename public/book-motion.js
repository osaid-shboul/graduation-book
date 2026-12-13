import {isLowPerf,isReducedMotion,createFrameMonitor} from "./perf.js";

const ease = t => t * t * (3 - 2 * t);
const limit = v => Math.max(0, Math.min(1, v));

function layer(className) {
  const node = document.createElement("div");
  node.className = className;
  node.inert = true;
  node.setAttribute("aria-hidden", "true");
  return node;
}
function snapshot(node) {
  const copy = node.cloneNode(true);
  copy.removeAttribute("id");
  for (const child of copy.querySelectorAll("[id]")) child.removeAttribute("id");
  copy.inert = true;
  return copy;
}
function frames(duration, render) {
  return new Promise(resolve => {
    const start = performance.now();
    const monitor = createFrameMonitor();
    function tick(now) {
      monitor.tick(now);
      const t = limit((now - start) / duration);
      render(t);
      if (t < 1 && !document.hidden) requestAnimationFrame(tick);
      else resolve();
    }
    tick(start);
  });
}
export function captureLanding() {
  const book = document.querySelector("#open-cover");
  const rect = book.getBoundingClientRect(), copy = document.querySelector(".hero-copy");
  return {rect, cover: snapshot(book.querySelector(".hardbook")), copy: snapshot(copy), copyRect: copy.getBoundingClientRect()};
}
export async function moveCover(landing, closing = false) {
  if (isReducedMotion()) return;
  const spread = document.querySelector("#spread"), leaf = document.querySelector("#leaf");
  if (isLowPerf()) {
    if (!spread?.animate) return;
    const anim = spread.animate(
      closing
        ? [{opacity: 1, transform: "scale(1)"}, {opacity: 0, transform: "scale(.96)"}]
        : [{opacity: 0, transform: "scale(.96)"}, {opacity: 1, transform: "scale(1)"}],
      {duration: closing ? 180 : 240, easing: "cubic-bezier(.2,.8,.2,1)"}
    );
    await anim.finished.catch(() => {});
    return;
  }
  const page = leaf.getBoundingClientRect(), from = landing.rect, sp=getComputedStyle(spread);
  const padT=parseFloat(sp.paddingTop)||0, padB=parseFloat(sp.paddingBottom)||0, padL=parseFloat(sp.paddingLeft)||0, padR=parseFloat(sp.paddingRight)||0;
  const target = {left:page.left-padL, top:page.top-padT, width:page.width+padL, height:page.height+padT+padB};
  const stage = layer("travelling-book bound-volume"), bed = layer("travel-bed"), board = layer("swing-board");
  const outside = layer("board-front"), inside = layer("board-back");
  const bedShade = layer("bed-shade"), insideShade = layer("board-shade");
  const innerPaper = snapshot(document.querySelector("#facing"));
  innerPaper.classList.add("motion-paper"); innerPaper.classList.remove("has-invite","editable");
  const resting = snapshot(leaf); resting.classList.add("motion-paper"); resting.classList.remove("has-invite","editable");
  // The moving book is the cover board, the same size as one half of the open spread's cloth, so the
  // pages sit inside the boards from the first frame (no loose page that only joins the cover at the end).
  const place=(paper,l,r)=>{paper.style.cssText+=";inset:auto;width:auto;height:auto;top:"+padT+"px;bottom:"+padB+"px;left:"+l+"px;right:"+r+"px";};
  place(resting,padL,0); place(innerPaper,0,padR);
  resting.style.borderRadius="2px 0 0 2px"; innerPaper.style.borderRadius="0 2px 2px 0";
  outside.append(landing.cover); inside.append(innerPaper,insideShade); board.append(outside,inside);bed.append(resting,bedShade); stage.append(layer("binding-depth"),layer("book-ribbon"),bed,board);
  for (const v of ["--lt","--rt"]) stage.style.setProperty(v, spread.style.getPropertyValue(v)||"0px");
  Object.assign(stage.style,{width:target.width+"px",height:target.height+"px",left:target.left+"px",top:target.top+"px"});
  const text = landing.copy, textRect = landing.copyRect;
  text.classList.add("travelling-copy");
  Object.assign(text.style,{left:textRect.left+"px",top:textRect.top+"px",width:textRect.width+"px",margin:0});
  document.body.append(stage,text); document.body.classList.add("in-book-motion");
  const reader=document.querySelector("#reader");
  let left=target.left,top=target.top;
  // Re-measure only if the viewport actually moves during the transition.
  const reposition=()=>{
    const live=leaf.getBoundingClientRect();
    left=live.left-padL;top=live.top-padT;
    stage.style.left=left+"px";stage.style.top=top+"px";
  };
  window.addEventListener("scroll",reposition,{passive:true});
  window.addEventListener("resize",reposition);
  const sx=from.width/target.width, sy=from.height/target.height;
  try {
    await frames(1180, raw => {
      const t = closing ? 1-raw : raw, travel = ease(limit(t/.82)), swing=ease(limit((t-.06)/.76));
      const remaining=1-travel;
      // follow the open spread if the page moves under us (scrollbar, scroll), so it lands exactly on it
      const sxNow=from.left+from.width/2-left-target.width/2, syNow=from.top+from.height/2-top-target.height/2;
      stage.style.transform="translate3d("+(sxNow*remaining).toFixed(2)+"px,"+(syNow*remaining).toFixed(2)+"px,0) scale("+(1+(sx-1)*remaining).toFixed(4)+","+(1+(sy-1)*remaining).toFixed(4)+")";
      stage.style.setProperty("--project",String(Math.max(0,1-travel*1.04)));
      board.style.transform="translate3d("+((padL-padR)*swing).toFixed(2)+"px,0,0) rotateY("+(179.97*swing).toFixed(2)+"deg)";
      insideShade.style.opacity=(.16*(1-swing)).toFixed(3);
      bedShade.style.opacity=(.33*Math.sin(Math.PI*swing)).toFixed(3);
      spread.style.opacity=String(ease(limit((t-.84)/.1)));
      stage.style.opacity=String(1-ease(limit((t-.94)/.06)));
      text.style.opacity=String(1-ease(limit(t/.32)));
      reader.style.setProperty("--controls",String(ease(limit((t-.66)/.34))));
    });
  } finally {
    window.removeEventListener("scroll",reposition);window.removeEventListener("resize",reposition);
    stage.remove();text.remove();spread.style.opacity="";document.body.classList.remove("in-book-motion");
    document.querySelector("#reader").style.removeProperty("--controls");
  }
}

// A paper leaf made of thin strips. Each strip follows the previous strip's tangent, so the
// leaf bends like paper (never a stiff board). Its two faces carry slices of the real pages,
// so handwriting, photos and ink follow the curve. `t` runs 0 (flat on the left) to 1 (flat on the right).
export function buildLeaf(front, back, w, h, maxStrips) {
  // Bound the number of copied elements when turning a page full of drawings or stickers.
  const faceElements=front.getElementsByTagName("*").length+back.getElementsByTagName("*").length;
  const light=isLowPerf()||(typeof navigator!=="undefined"&&navigator.hardwareConcurrency<=4);
  const count=Math.max(3,Math.min(light?5:maxStrips,maxStrips,Math.floor(500/Math.max(1,faceElements))));
  front=snapshot(front);back=snapshot(back);
  const mesh = layer("page-mesh"), width = w / count, strips = [], shades = [];
  for (let i = 0; i < count; i++) {
    const node = layer("leaf-strip"); node.style.width = (width + 1.5) + "px";
    for (const [face, source, offset] of [["front", front, w - (i + 1) * width], ["back", back, i * width]]) {
      const faceNode = layer("strip-face strip-" + face), page = source.cloneNode(true), shade = document.createElement("i");
      page.className = "paper motion-paper " + (source.dataset.kind || "");
      Object.assign(page.style, {width: w + "px", height: h + "px", left: -offset + "px"});
      shade.className = "strip-shade";
      faceNode.append(page, shade); node.append(faceNode); shades.push(shade);
    }
    mesh.append(node); strips.push(node);
  }
  function pose(t) {
    const arch = Math.sin(t * Math.PI); let x = 0, z = 0;
    for (let i = 0; i < count; i++) {
      const u = (i + .5) / count, angle = Math.PI * t + arch * (u - .42) * 1.18, y = -arch * (u * u) * h * .01;
      strips[i].style.transform = "translate3d(" + (x - width) + "px," + y + "px," + z + "px) rotateY(" + angle + "rad) skewY(" + (-arch * u * .023) + "rad)";
      // the fold darkens where the paper turns away from the light: one opacity on two tiny elements
      shades[2 * i].style.opacity = shades[2 * i + 1].style.opacity = (arch * (.07 + .25 * Math.pow(Math.sin(angle), 2))).toFixed(3);
      x -= Math.cos(angle) * width; z += Math.sin(angle) * width;
    }
    return {x, arch};
  }
  return {mesh, pose};
}

export async function turnLeaf(direction, update, duration=840) {
  const spread=document.querySelector("#spread"), left=document.querySelector("#leaf"), right=document.querySelector("#facing");
  if(isReducedMotion()){update();return;}
  if(isLowPerf()){
    const forward=direction>0, departing=forward?left:right;
    const copy=snapshot(departing);copy.className="paper motion-paper";
    const wrap=layer("quick-turn-layer");
    Object.assign(wrap.style,{left:departing.offsetLeft+"px",top:departing.offsetTop+"px",width:departing.offsetWidth+"px",height:departing.offsetHeight+"px"});
    wrap.append(copy);
    update();
    spread.append(wrap);
    try{
      const anim=wrap.animate(
        [{transform:"translate3d(0,0,0)",opacity:1},{transform:"translate3d("+(forward?"18%":"-18%")+",0,0)",opacity:0}],
        {duration:230,easing:"cubic-bezier(.22,.8,.28,1)"}
      );
      await anim.finished.catch(()=>{});
    }finally{wrap.remove();}
    return;
  }
  const frontBefore=snapshot(left), backBefore=snapshot(right);
  update();
  const forward=direction>0, w=left.offsetWidth, h=left.offsetHeight;
  const front=forward?frontBefore:snapshot(left), back=forward?snapshot(right):backBefore;
  const stationary=forward?backBefore:frontBefore;
  const fixed=layer("stationary-paper"), shadow=layer("leaf-shadow");
  const fixedTarget=forward?right:left;
  stationary.className="paper motion-paper";
  Object.assign(fixed.style,{left:fixedTarget.offsetLeft+"px",top:left.offsetTop+"px",width:fixedTarget.offsetWidth+"px",height:h+"px"});
  fixed.append(stationary);
  const leaf=buildLeaf(front,back,w,h,matchMedia("(max-width:720px)").matches?8:14);
  Object.assign(leaf.mesh.style,{left:(left.offsetLeft+w)+"px",top:left.offsetTop+"px",height:h+"px"});
  Object.assign(shadow.style,{left:(left.offsetLeft+w)+"px",width:w+"px",opacity:"0"});
  spread.append(fixed,shadow,leaf.mesh);
  try {
    await frames(duration,raw=>{
      const t=forward?ease(raw):1-ease(raw), {x,arch}=leaf.pose(t);
      shadow.style.opacity=(.36*arch).toFixed(3);
      shadow.style.transform="scaleX("+(Math.sign(x||1)*(Math.abs(x)+w*.13*arch)/w).toFixed(4)+")";
    });
  } finally {fixed.remove();leaf.mesh.remove();shadow.remove();}
}

// Riffle: several leaves in the air at once, like thumbing through a book, landing on the target spread.
// The caller has already painted the target spread underneath; `cover` is a copy of the page that was
// on the right, kept there until the first leaf lands on it. Each leaf is {front, back} paper elements.
export async function riffleLeaves(leaves, cover, {gaps, durations, shouldStop = () => false}) {
  const spread=document.querySelector("#spread"), left=document.querySelector("#leaf"), right=document.querySelector("#facing");
  if(isReducedMotion()||isLowPerf()||!leaves.length)return;
  const w=left.offsetWidth, h=left.offsetHeight, top=left.offsetTop, hinge=left.offsetLeft+w;
  const fixed=layer("stationary-paper");cover.className="paper motion-paper";
  Object.assign(fixed.style,{left:right.offsetLeft+"px",top:top+"px",width:right.offsetWidth+"px",height:h+"px"});
  fixed.append(cover);
  // The pages still waiting on the left: a copy of the first leaf's front keeps the left side looking unchanged.
  const waiting=layer("stationary-paper");const first=snapshot(leaves[0].front);first.className="paper motion-paper";
  Object.assign(waiting.style,{left:left.offsetLeft+"px",top:top+"px",width:w+"px",height:h+"px"});waiting.append(first);
  const shadow=layer("leaf-shadow");Object.assign(shadow.style,{left:hinge+"px",width:w+"px",opacity:"0"});spread.append(fixed,waiting,shadow);
  const count=matchMedia("(max-width:720px)").matches?6:11;
  // A leaf is built just before the leaf above it lifts (it lies flat underneath until then), and removed once
  // the next leaf has landed on it, so the phone never holds every copied page at once.
  const flying=[],built=new Set();
  const make=i=>{if(i>=leaves.length||built.has(i))return;built.add(i);const leaf=buildLeaf(leaves[i].front,leaves[i].back,w,h,count);Object.assign(leaf.mesh.style,{left:hinge+"px",top:top+"px",height:h+"px",zIndex:String(60-i)});leaf.pose(0);spread.append(leaf.mesh);flying[i]=leaf;};
  make(0);make(1);
  const starts=[];let at=0;for(let i=0;i<leaves.length;i++){starts.push(at);at+=gaps[Math.min(i,gaps.length-1)];}
  const total=starts.at(-1)+durations[Math.min(leaves.length-1,durations.length-1)];
  const begin=performance.now(), monitor=createFrameMonitor();
  try{
    await new Promise(resolve=>{
      function tick(now){
        monitor.tick(now);
        const elapsed=now-begin;let maxArch=0,minX=0;
        // at most one new leaf per frame, a little before the leaf above it lifts
        for(let k=0;k+1<leaves.length;k++)if(!built.has(k+1)&&elapsed>=starts[k]-140){make(k+1);break;}
        flying.forEach((leaf,i)=>{
          if(!leaf)return;
          const d=durations[Math.min(i,durations.length-1)],raw=limit((elapsed-starts[i])/d);
          if(raw<=0)return;
          if(i===0)waiting.remove();
          make(i+1); // normally already built (see above); this only catches a very slow frame
          const t=ease(raw),{x,arch}=leaf.pose(t);
          // Once a leaf passes upright it lies on top of the ones that landed before it.
          const z=String(t>.5?100+i:60-i);if(leaf.mesh.style.zIndex!==z)leaf.mesh.style.zIndex=z;
          if(raw>=1&&i>0&&flying[i-1]){flying[i-1].mesh.remove();flying[i-1]=null;}
          if(raw>=1&&i===0)fixed.style.visibility="hidden";
          if(arch>maxArch){maxArch=arch;minX=x;}
        });
        shadow.style.opacity=(.3*maxArch).toFixed(3);
        shadow.style.transform="scaleX("+(Math.sign(minX||1)*(Math.abs(minX)+w*.1*maxArch)/w).toFixed(4)+")";
        if(elapsed<total&&!document.hidden&&!shouldStop())requestAnimationFrame(tick);else resolve();
      }
      requestAnimationFrame(tick);
    });
  }finally{fixed.remove();waiting.remove();shadow.remove();flying.forEach(l=>l&&l.mesh.remove());}
}
