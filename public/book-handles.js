const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const degrees=radians=>radians*180/Math.PI;
const wrap=angle=>((angle+540)%360)-180;
const SNAP_ANGLES=[0,90,-90,180,-180];
function snapAngle(raw){
  for(const target of SNAP_ANGLES){
    if(Math.abs(raw-target)<=5)return {angle:target===-180?180:target,snapped:true};
  }
  return {angle:Math.round(raw),snapped:false};
}

const ICONS={
  size:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  angle:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
  delete:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  edit:'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m4 20 4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z"/><path d="m13.5 7.5 3 3"/></svg>'
};

const HANDLE_SPEC=[
  ["size",1,1,"تكبير وتصغير","اسحب لتغيير الحجم",true],
  ["angle",-1,-1,"تدوير","اسحب لتدوير العنصر",true],
  ["delete",1,-1,"حذف العنصر","حذف العنصر",false],
  ["edit",-1,1,"تعديل النص","تعديل النص",false]
];

export function elementHandles(paper,handlersOrChange,legacyCommit){
  const cb=typeof handlersOrChange==="function"
    ?{onChange:handlersOrChange,onCommit:legacyCommit}
    :(handlersOrChange||{});
  let item=null,node=null,gesture=null;
  const controls=new Map();
  const observer=new ResizeObserver(position);
  observer.observe(paper);

  function visibleFor(mode){
    if(!item||!node)return false;
    if(mode==="delete")return item.type!=="gift";
    if(mode==="edit")return item.type==="text";
    return true;
  }

  function position(){
    if(!item||!node?.isConnected)return;
    const rad=item.angle*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad);
    const hw=Math.max(26,node.offsetWidth*item.size/2+6);
    const hh=Math.max(24,node.offsetHeight*item.size/2+6);
    const maxX=Math.max(18,paper.clientWidth-18),maxY=Math.max(18,paper.clientHeight-18);
    for(const [mode,entry] of controls){
      if(!visibleFor(mode))continue;
      const dx=hw*entry.sx,dy=hh*entry.sy;
      const x=paper.clientWidth*item.x/100+dx*cos-dy*sin;
      const y=paper.clientHeight*item.y/100+dx*sin+dy*cos;
      entry.button.style.left=clamp(x,18,maxX)+"px";
      entry.button.style.top=clamp(y,18,maxY)+"px";
    }
  }

  function update(mode,value,snapped=false){
    if(mode==="size"){
      item.size=clamp(value,.5,2.5);
    }else{
      item.angle=Math.round(wrap(value));
      controls.get("angle")?.button.classList.toggle("snapped",snapped);
    }
    node.style.setProperty("--scale",item.size);
    node.style.setProperty("--angle",item.angle+"deg");
    position();
    cb.onChange?.(item);
  }

  for(const [mode,sx,sy,label,tip,draggable] of HANDLE_SPEC){
    const button=document.createElement("button");
    button.type="button";
    button.className="corner-handle "+mode;
    button.innerHTML=ICONS[mode];
    button.ariaLabel=label;
    button.title=tip;
    controls.set(mode,{button,sx,sy});

    if(draggable){
      button.onpointerdown=e=>{
        if(e.button!==0||gesture||!item)return;
        e.preventDefault();e.stopPropagation();
        const rect=node.getBoundingClientRect();
        const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
        const x=e.clientX-cx,y=e.clientY-cy;
        gesture={pointer:e.pointerId,cx,cy,radius:Math.max(1,Math.hypot(x,y)),direction:Math.atan2(y,x),size:item.size,angle:item.angle};
        button.setPointerCapture(e.pointerId);
      };
      button.onpointermove=e=>{
        if(!gesture||gesture.pointer!==e.pointerId)return;
        e.stopPropagation();
        const g=gesture,x=e.clientX-g.cx,y=e.clientY-g.cy;
        if(mode==="size"){
          update(mode,g.size*Math.hypot(x,y)/g.radius);
        }else{
          const raw=wrap(g.angle+degrees(Math.atan2(y,x)-g.direction));
          const {angle,snapped}=snapAngle(raw);
          update(mode,angle,snapped);
        }
      };
      button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
        if(gesture?.pointer!==e.pointerId)return;
        e.stopPropagation();
        gesture=null;
        button.classList.remove("snapped");
        cb.onCommit?.();
      };
      button.onkeydown=e=>{
        if(!item||!["ArrowLeft","ArrowDown","ArrowRight","ArrowUp","Enter"," "].includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        const sign=e.key==="ArrowLeft"||e.key==="ArrowDown"||e.shiftKey?-1:1;
        update(mode,mode==="size"?item.size+sign*.1:item.angle+sign*10);
        cb.onCommit?.();
      };
    }else{
      button.onpointerdown=e=>{e.stopPropagation();};
      button.onclick=e=>{
        e.preventDefault();e.stopPropagation();
        if(!item)return;
        if(mode==="delete")cb.onDelete?.(item);
        else if(mode==="edit")cb.onEdit?.(item);
      };
    }
  }

  return {
    select(next,element){
      if(node!==element){
        if(node)observer.unobserve(node);
        node=element;if(node)observer.observe(node);
      }
      item=next;
      gesture=null;
      controls.get("angle")?.button.classList.remove("snapped");
      for(const [mode,{button}] of controls){
        if(visibleFor(mode)){if(button.parentNode!==paper)paper.append(button);}
        else button.remove();
      }
      position();
    },
    position
  };
}
