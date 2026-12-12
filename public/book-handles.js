const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const degrees=radians=>radians*180/Math.PI;
const wrap=angle=>((angle+540)%360)-180;

export function elementHandles(paper,onChange,onCommit){
  let item=null,node=null,gesture=null;
  const controls=new Map();
  const observer=new ResizeObserver(position);
  observer.observe(paper);

  function position(){
    if(!item||!node?.isConnected)return;
    const angle=item.angle*Math.PI/180;
    for(const [mode,button] of controls){
      const dx=(node.offsetWidth*item.size/2+5)*(mode==="size"?1:-1);
      const dy=(node.offsetHeight*item.size/2+5)*(mode==="size"?1:-1);
      const x=paper.clientWidth*item.x/100+dx*Math.cos(angle)-dy*Math.sin(angle);
      const y=paper.clientHeight*item.y/100+dx*Math.sin(angle)+dy*Math.cos(angle);
      button.style.left=clamp(x,17,paper.clientWidth-17)+"px";
      button.style.top=clamp(y,17,paper.clientHeight-17)+"px";
    }
  }
  function update(mode,value){
    if(mode==="size")item.size=clamp(value,.5,2.5);
    else item.angle=Math.round(wrap(value));
    node.style.setProperty("--scale",item.size);
    node.style.setProperty("--angle",item.angle+"deg");
    position();
    onChange(item);
  }
  for(const [mode,symbol,label] of [["size","⤢","تكبير وتصغير"],["angle","↻","تدوير"]]){
    const button=document.createElement("button");
    button.type="button";button.className="corner-handle "+mode;
    button.textContent=symbol;button.ariaLabel=label;button.title="اسحب "+(mode==="size"?"لتغيير الحجم":"لتدوير العنصر");
    controls.set(mode,button);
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
      e.stopPropagation();const g=gesture,x=e.clientX-g.cx,y=e.clientY-g.cy;
      update(mode,mode==="size"?g.size*Math.hypot(x,y)/g.radius:g.angle+degrees(Math.atan2(y,x)-g.direction));
    };
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
      if(gesture?.pointer!==e.pointerId)return;
      e.stopPropagation();gesture=null;onCommit();
    };
    button.onkeydown=e=>{
      if(!item||!["ArrowLeft","ArrowDown","ArrowRight","ArrowUp","Enter"," "].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      const sign=e.key==="ArrowLeft"||e.key==="ArrowDown"||e.shiftKey?-1:1;
      update(mode,mode==="size"?item.size+sign*.1:item.angle+sign*10);onCommit();
    };
  }
  return {
    select(next,element){
      if(node!==element){
        if(node)observer.unobserve(node);
        node=element;if(node)observer.observe(node);
      }
      item=next;
      for(const button of controls.values()){
        if(item&&node){if(button.parentNode!==paper)paper.append(button);}
        else button.remove();
      }
      position();
    },
    position
  };
}
