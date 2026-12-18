const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const easing='cubic-bezier(.22,.65,.23,1)';
const settle=a=>a.finished.catch(()=>{});
const reveal=paper=>settle(paper.animate([{opacity:.62},{opacity:1}],{duration:160,easing:'ease-out'}));
const layer=(className,parent)=>{
  const node=document.createElement('div');
  node.className=className;
  node.inert=true;
  parent.append(node);
  return node;
};

export async function openCover({rect:from,stage,box,el},markup){
  const paper=document.querySelector('.folio-paper');
  if(!paper||!from)return;
  if(reduced())return reveal(paper);
  const slot=paper.parentElement,rect=paper.getBoundingClientRect();
  stage.inert=true;
  stage.classList.add('departing');
  stage.style.cssText='position:fixed;left:'+box.left+'px;top:'+box.top+'px;width:'+box.width+'px;margin:0;pointer-events:none';
  el.parentNode.style.visibility='hidden';
  document.querySelector('#main').append(stage);
  const fade=stage.animate([{opacity:1},{opacity:0,translate:'0 18px'}],{duration:360,easing,fill:'both'});
  settle(fade).then(()=>stage.remove());
  const shell=layer('opening-book',slot);
  shell.innerHTML=markup;
  const cover=shell.querySelector('.front');
  const kind=Number(paper.dataset.kind);
  const held=slot.querySelector(':scope > .binding');
  const board=slot.querySelector('.folio-board');
  const dx=from.left-rect.left,dy=from.top-rect.top;
  const start='translate('+dx+'px,'+dy+'px) scale('+from.width/rect.width+','+from.height/rect.height+')';
  const delay=420;
  const options={duration:delay,easing,fill:'both'};
  // Move the book and uncover its index in one coordinate system.
  const travel=shell.animate([{transform:start},{transform:'none'}],options);
  const fixtures=[held,board].filter(Boolean);
  for(const node of fixtures)node.animate([{opacity:0},{opacity:1}],{duration:130,delay:delay-110,fill:'backwards'});
  shell.querySelector('.vol > .binding')?.animate([{opacity:1},{opacity:0}],{duration:120,delay:delay-110,fill:'forwards'});
  const expand=paper.animate([{transform:start},{transform:'none'}],options);
  const shade=layer('leaf-shade',slot);
  const shadow=shade.animate([{opacity:0},{opacity:.23,offset:.3},{opacity:0}],{delay,duration:720,fill:'both'});
  const swingOptions={delay,duration:kind===0?780:880,easing:'cubic-bezier(.38,.02,.22,1)',fill:'both'};
  const hinge=kind===0?'4%':kind===5?'6%':'0%';
  cover.style.transformOrigin=hinge+' center';
  const swing=cover.animate([
    {transform:'rotateY(0deg)'},
    {transform:kind===0?'translateZ(12px) rotateY(-68deg)':'rotateY(-66deg)',offset:.5},
    {transform:'rotateY(-145deg)'}
  ],swingOptions);
  if(kind===1){
    const flap=cover.querySelector('.binding');
    flap.style.transformOrigin='bottom';
    flap.animate([{transform:'rotateX(0)'},{transform:'rotateX(-155deg)'}],
      {delay:delay-60,duration:390,easing,fill:'forwards'});
    const wing=layer('dossier-wing',slot);
    wing.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(157deg)'}],
      {delay:delay+305,duration:490,easing:'ease-in-out',fill:'both'}).finished.then(()=>wing.remove());
  }
  const back=shell.querySelector('.rear');
  back.animate([{opacity:1},{opacity:0}],{delay:delay-30,duration:30,fill:'forwards'});
  for(const item of document.querySelectorAll('.folio-read aside,.folio-read .folio-tools')){
    item.animate([{opacity:0},{opacity:1}],{delay:delay+320,duration:350,fill:'backwards'});
  }
  await settle(swing);
  travel.cancel();expand.cancel();shadow.cancel();
  shell.remove();shade.remove();
}

// Each strip shares its edge with the next. The outer margin lifts before the
// gutter. On a backwards turn the incoming sheet follows the reverse path.
export async function turnLeaf(previous,backwards){
  const paper=document.querySelector('.folio-paper');
  if(!paper||!previous)return;
  if(reduced())return reveal(paper);
  const slot=paper.parentElement;
  const source=backwards?paper:previous;
  // Very long collections should not be duplicated into twenty DOM subtrees.
  if(source.getElementsByTagName('*').length>400||source.textContent.length>35000){
    await settle(paper.animate([{transform:'perspective(1800px) rotateY('+(backwards?-12:12)+'deg)',filter:'brightness(.86)'},{transform:'none',filter:'brightness(1)'}],{duration:350,easing}));
    return;
  }
  const {width,height}=paper.getBoundingClientRect();
  const sheet=layer('turning-leaf',slot);
  const inset=getComputedStyle(paper).paddingLeft,rightInset=getComputedStyle(paper).paddingRight;
  const shadow=layer('leaf-shade',slot);
  if(backwards){
    const base=previous.cloneNode(true);
    base.inert=true;base.classList.add('old-leaf');
    slot.insertBefore(base,sheet);
  }
  const count=20,step=width/count;
  const strips=Array.from({length:count},(_,i)=>{
    const band=layer('paper-band',sheet);
    band.style.width=(step+1.2)+'px';
    const copy=source.cloneNode(true);
    copy.classList.add('leaf-copy');
    copy.style.cssText='left:'+(-step*i)+'px;width:'+width+'px;height:'+height+'px';

    copy.style.setProperty('--inset',inset);
    copy.style.setProperty('--right-inset',rightInset);
    layer('band-face',band).append(copy);
    return band;
  });
  const duration=paper.dataset.kind==='5'?820:710;
  await new Promise(resolve=>{
    const start=performance.now();
    function frame(now){
      if(!sheet.isConnected)return resolve();
      const t=Math.min(1,(now-start)/duration);
      const progress=backwards?1-t:t;
      const phase=(1-Math.cos(progress*Math.PI))/2;
      let x=0,z=0;
      const lift=paper.dataset.kind==='5'?Math.sin(phase*Math.PI)*11:0;
      strips.forEach((band,i)=>{
        const angle=phase*2.68+Math.sin(phase*Math.PI)*(.96*i/count-.49);
        band.style.transform='translate3d('+x+'px,0,'+(z+lift)+'px) rotateY('+(-angle)+'rad)';
        band.style.setProperty('--shade',String(.24*Math.sin(angle)));
        x+=step*Math.cos(angle);z+=step*Math.sin(angle);
      });
      // The verso settles behind the stack, within the reading area.
      const fold=Math.max(0,Math.min(1,(phase-.51)/.49));
      const scale=1-Math.pow(fold,.85);
      sheet.style.transform='scaleX('+(scale*scale)+')';
      sheet.style.opacity=String(Math.min(1,(1-phase)*3.8));
      shadow.style.opacity=String(.32*Math.sin(phase*Math.PI));
      if(t<1&&!reduced())requestAnimationFrame(frame);else resolve();
    }
    frame(start);
  });
  sheet.remove();shadow.remove();slot.querySelector('.old-leaf')?.remove();
}

// Keep the hit target steady while the cover tilts beneath the pointer.
export function enableCoverTilt(){
  let target=null,frame=0;
  function reset(){
    cancelAnimationFrame(frame);
    if(!target)return;
    target.classList.remove('examining');
    for(const key of ['--tilt-x','--tilt-y','--light'])target.style.removeProperty(key);
    target=null;
  }
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',reset);
  document.addEventListener('pointermove',e=>{
    const vol=e.target.closest('#scene .vol');
    if(vol!==target)reset();
    if(!vol||e.buttons||e.pointerType==='touch')return;
    target=vol;
    if(!vol.classList.contains('examining'))vol.classList.add('examining');
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      if(!vol.isConnected)return;
      const r=vol.getBoundingClientRect();
      const x=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
      const y=Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));
      vol.style.setProperty('--tilt-x',(0.5-y)*8+'deg');
      vol.style.setProperty('--tilt-y',(x-.5)*9+'deg');
      vol.style.setProperty('--light',x*100+'%');
    });
  });
  document.addEventListener('pointerout',e=>{
    if(target&&!target.contains(e.relatedTarget))reset();
  });
  document.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch')return;
    const node=e.target.closest('#scene .vol');
    if(node){target=node;node.classList.add('examining')}
  });
  for(const event of ['pointerup','pointercancel'])document.addEventListener(event,reset);
}

// All distances are measured in cover spacings, including the final snap.
export function carouselTarget(position,velocity){
  return Math.round(position+Math.max(-.36,Math.min(.36,velocity*115)));
}

// Virtual slots keep each cover on its own path while the data wraps around.
export function carouselSlots(count,index,position){
  const slots=[];
  const radius=count<5?1.65:2.42;
  for(let slot=Math.ceil(position-radius);slot<=position+radius;slot++){
    const side=slot-position,dist=Math.abs(side);
    const item=((index+slot)%count+count)%count;
    let opacity=Math.min(1,(radius-dist)*3);
    // With only two folios, reveal the incoming copy only during the wrap.
    if(count===2&&Math.sign(side)===(item===0?1:-1))
      opacity=Math.min(opacity,Math.max(0,(1-dist)*3));
    if(opacity>0)slots.push({item,slot,side,opacity});
  }
  return slots;
}

export function enableCarouselDrag(paint,commit){
  let drag=null,frame=0,position=0,destination=0;
  function settleTo(stage,target){
    destination=target;
    const start=performance.now(),from=position;
    cancelAnimationFrame(frame);
    function tick(now){
      if(!stage.isConnected){position=destination=0;return}
      const progress=Math.min(1,Math.max(0,(now-start)/300));
      position=target+(from-target)*(1-progress)**3;
      paint(position);
      if(progress<1)frame=requestAnimationFrame(tick);
      else{
        commit(target);
        position=destination=0;
        stage.classList.remove('dragging');
      }
    }
    tick(start);
  }
  document.addEventListener('pointerdown',e=>{
    const stage=e.target.closest('.folios #stage');
    if(!stage||e.button!==0||!e.isPrimary||drag)return;
    const step=stage.querySelector('#scene').getBoundingClientRect().width*.29;
    drag={stage,x:e.clientX,y:e.clientY,id:e.pointerId,step,moved:false,last:e.timeStamp,velocity:0};
  });
  document.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {stage,id,step}=drag;
    const dx=drag.x-e.clientX;
    if(!drag.moved){
      if(Math.abs(dx)<7)return;
      if(Math.abs(dx)<Math.abs(drag.y-e.clientY)){drag=null;return}
      cancelAnimationFrame(frame);
      drag.start=position;
      drag.moved=true;
      stage.setPointerCapture(id);
      stage.classList.add('dragging');
    }
    const next=drag.start+dx/step;
    const dt=Math.max(1,e.timeStamp-drag.last);
    drag.velocity=(next-position)/dt;
    drag.last=e.timeStamp;
    position=next;
    paint(position);
  });
  function finish(e){
    if(!drag||e.pointerId!==drag.id)return;
    if(e.type==='lostpointercapture'&&e.target!==drag.stage)return;
    const {stage,moved,velocity,last}=drag;
    drag=null;
    if(!moved)return;
    const cancelled=e.type!=='pointerup';
    settleTo(stage,carouselTarget(position,cancelled||reduced()||e.timeStamp-last>90?0:velocity));
    // Pointer capture normally targets the stage on release. Some touch browsers
    // still synthesize a click on the cover that started the drag.
    const suppress=event=>{
      if(stage.contains(event.target)&&event.detail){event.preventDefault();event.stopImmediatePropagation()}
    };
    if(!cancelled){
      document.addEventListener('click',suppress,true);
      setTimeout(()=>document.removeEventListener('click',suppress,true),100);
    }
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(event,finish);
  return delta=>{
    const stage=document.querySelector('.folios #stage');
    if(!stage||drag)return;
    if(reduced()){
      cancelAnimationFrame(frame);
      const step=destination+delta;
      paint(step);
      commit(step);
      position=destination=0;
      stage.classList.remove('dragging');
      stage.querySelector('#scene').animate([{opacity:.65},{opacity:1}],{duration:160,easing:'ease-out'});
      return;
    }
    stage.classList.add('dragging');
    settleTo(stage,destination+delta);
  };
}
