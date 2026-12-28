export function moveSection(names,rows,from,to){
  if(from===to||to<0||to>=names.length)return;
  const order=names.map((_,i)=>i);
  order.splice(to,0,...order.splice(from,1));
  names.splice(to,0,...names.splice(from,1));
  for(const row of rows)if(row.group>=0)row.group=order.indexOf(row.group);
}

export function movePoem(rows,row,group,anchor,after){
  if(row===anchor)return;
  rows.splice(rows.indexOf(row),1);
  row.group=group;
  const to=anchor?rows.indexOf(anchor)+Number(after):rows.length;
  rows.splice(to,0,row);
}

export function indexDraft(names,rows){
  const sections=names.map(name=>({name:name.trim(),ids:[]}));
  const loose=[];
  for(const {group,p} of rows)(group<0?loose:sections[group].ids).push(p.id);
  return {sections,order:sections.flatMap(s=>s.ids).concat(loose)};
}

export function removeSection(names,rows,index){
  names.splice(index,1);
  const removed=rows.filter(r=>r.group===index);
  for(const row of removed)movePoem(rows,row,-1);
  for(const row of rows)if(row.group>index)row.group--;
  return removed.length;
}

export function enableIndexDrag(panel,names,rows,draw){
  panel.onpointerdown=e=>{
    const grip=e.target.closest('[data-grip]');
    if(!grip||e.button!==0||!e.isPrimary)return;
    e.preventDefault();
    const chapter=grip.dataset.grip==='group';
    const source=grip.closest(chapter?'.chapter':'[data-row]');
    const dialog=panel.closest('dialog');
    const list=panel.querySelector('.chapter-list')||dialog;
    const sourceIndex=Number(chapter?source.dataset.group:source.dataset.row);
    const ghost=document.createElement('div');
    ghost.className='index-ghost';
    ghost.textContent=chapter?names[sourceIndex]:rows[sourceIndex].p.title;
    let target,after,frame,x=e.clientX,y=e.clientY;
    const clear=()=>target?.classList.remove('drop-above','drop-below','drop-inside');
    function locate(){
      clear();
      const hit=document.elementFromPoint(x,y);
      const section=hit?.closest('.chapter');
      if(section){
        const bounds=section.getBoundingClientRect(),style=getComputedStyle(section);
        if(x<bounds.left+parseFloat(style.paddingLeft)||x>=bounds.right-parseFloat(style.paddingRight)){
          target=null;return;
        }
      }
      target=chapter?section:hit?.closest('[data-row]')||section;
      if(!target||target===source||(chapter&&section.dataset.group==='-1')){target=null;return}
      const rect=target.getBoundingClientRect();
      after=y>rect.top+rect.height/2;
      target.classList.add(!chapter&&target===section?'drop-inside':after?'drop-below':'drop-above');
    }
    function scroll(){
      const box=list.getBoundingClientRect();
      const dy=y<box.top+48?-10:y>box.bottom-48?10:0;
      if(dy){list.scrollTop+=dy;locate()}
      frame=requestAnimationFrame(scroll);
    }
    grip.setPointerCapture(e.pointerId);
    grip.onpointermove=event=>{
      x=event.clientX;y=event.clientY;
      if(!ghost.isConnected){
        if(Math.hypot(x-e.clientX,y-e.clientY)<(e.pointerType==='touch'?12:5))return;
        dialog.append(ghost);source.classList.add('drag-source');scroll();
      }
      ghost.style.left=Math.min(x+10,innerWidth-160)+'px';
      ghost.style.top=y+12+'px';
      locate();
    };
    grip.onpointercancel=grip.onlostpointercapture=grip.onpointerup=event=>{
      cancelAnimationFrame(frame);
      grip.onpointermove=grip.onpointercancel=grip.onlostpointercapture=grip.onpointerup=null;
      source.classList.remove('drag-source');ghost.remove();clear();
      if(event.type!=='pointerup'||!target)return;
      const group=Number(target.closest('.chapter').dataset.group);
      if(chapter)moveSection(names,rows,sourceIndex,group+Number(after)-Number(group>sourceIndex));
      else movePoem(rows,rows[sourceIndex],group,rows[target.dataset.row],after);
      draw();
    };
  };
}
