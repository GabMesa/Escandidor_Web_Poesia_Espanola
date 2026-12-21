import {escapeHtml as h} from './model.js';

const copier=`<svg viewBox="0 0 100 90" aria-hidden="true">
  <path fill="#fdf9e9" stroke="#aba89e" d="M24 31V6h52v25"/>
  <path stroke="#aba89e" stroke-width="2" d="M32 13h36m-36 6h29"/>
  <rect x="7" y="27" width="86" height="43" rx="7" fill="#3a4948"/>
  <rect x="7" y="24" width="86" height="32" rx="7" fill="#9ab0aa"/>
  <rect x="14" y="29" width="72" height="5" rx="2" fill="#344d4b"/>
  <path class="scanner" stroke="#8cffe4" stroke-width="3" d="M16 32h13"/>
  <circle cx="81" cy="42" r="3" fill="#f8de96"/>
  <rect x="18" y="49" width="64" height="15" rx="2" fill="#20322f"/>
  <g class="printout"><path fill="#fffbee" d="M25 55h50l7 24H18z"/><path stroke="#958b78" d="M32 61h36m-38 5h32m-34 5h40"/></g>
</svg>`;
const bin=`<svg viewBox="0 0 100 90" aria-hidden="true">
  <path fill="#975744" d="M24 27h52l-6 50q0 5-5 5H35q-5 0-5-5z"/>
  <path fill="#ce886b" d="M27 27h45l-6 48H33z"/>
  <path stroke="#a96249" stroke-width="5" stroke-linecap="round" d="M39 38l2 27m9-27v27m11-27-2 27"/>
  <g class="lid"><path stroke="#9c5e49" stroke-width="5" fill="none" d="M40 20V11h20v9"/><rect x="19" y="18" width="62" height="10" rx="4" fill="#e4a183"/></g>
</svg>`;

export function openSheetTransfer({poem,text,color,source,folders,views,detach,showDialog,folioThumbnail,save,refresh,discard,selection}){
  const count=selection?.length;
  const stack=count>1;
  const memberships=new Set(selection?selection[0].tags.filter(t=>selection.every(p=>p.tags.includes(t))):poem.tags);
  const partialCounts=new Map();
  if(stack)for(const p of selection)for(const tag of p.tags){
    if(!memberships.has(tag))partialCounts.set(tag,(partialCounts.get(tag)||0)+1);
  }
  const hasOrigin=()=>source.tag&&memberships.has(source.tag);
  const trashLabel=()=>hasOrigin()?'Quitar de «'+source.name+'»':'Papelera';
  const blockedFolder=target=>target?.classList.contains('occupied')&&!(hasOrigin()&&!copies&&target.dataset.tag!==source.tag);
  const cover=f=>{
    const inside=memberships.has(f.tag);
    const partial=partialCounts.get(f.tag);
    const label=inside&&hasOrigin()&&!copies&&source.tag!==f.tag?'Mover a '+f.name+' y quitar solo de '+source.name:
      inside?f.name+' · Dentro. Pulsá Suprimir para quitar.':'Guardar en '+f.name+(partial?' · contiene '+partial+' de '+count:'');
    return `<button data-drop="folder" data-tag="${h(f.tag)}" aria-label="${h(label)}" class="${inside?'occupied':''}">
      <span class="transfer-pocket" aria-hidden="true"><i></i>${folioThumbnail(f)}</span>
      <span>${h(f.name)}</span>${inside?'<small>✓ Dentro</small>':partial?'<small>'+partial+' de '+count+'</small>':''}</button>`;
  };
  const title=hasOrigin()?'Mover o agregar a folio':'Agregar a folio';
  const preview=selection?selection.slice(0,4).map(p=>h(p.title)).join('\n'):h(text.slice(0,180));
  const hint=hasOrigin()?`Elegí un destino para mover solo desde «${source.name}». Para conservar el origen, usá la fotocopiadora primero.`:
    'Elegí un folio o usá la fotocopiadora para agregar a varios.';
  showDialog(title,`<section class="transfer-desk" id="library-move-form" ${selection?'data-source="'+h(source.id)+'"':'data-page="'+h(poem.id)+'"'} style="--sheet-color:${color}">
    <div class="transfer-origin" aria-live="polite"></div>
    <div class="desk-stage">
      <button data-drop="copy">${copier}Fotocopiadora</button>
      <div class="paper-rest"><div class="transfer-page${stack?' sheet-stack':''}"><b>${selection?count+(stack?' hojas':' hoja'):h(poem.title)}</b><div>${preview}</div></div></div>
      <button data-drop="trash">${bin}<span>${h(trashLabel())}</span></button>
    </div>
    <small>El mismo poema en varios folios. Los cambios se comparten.</small>
    <output aria-live="polite">${h(hint)}</output>
    <div class="transfer-covers" aria-label="Folios"></div>
    <div class="rack-controls">
      <button data-drop="new"><span class="empty-cover">＋</span>Nuevo folio</button>
      <div class="rack-pages">
        <button type="button" data-page-step="-1" aria-label="Folios anteriores">‹</button>
        <span aria-live="polite"></span>
        <button type="button" data-page-step="1" aria-label="Folios siguientes">›</button>
      </div>
    </div>
    <div class="desk-detach" hidden><select aria-label="Folio del que quitar"></select>
      <button type="button">Quitar ${stack?count+' hojas':'hoja'} del folio</button></div>
    <form id="desk-new" hidden><input maxlength="60" required aria-label="Nombre del folio" placeholder="Nombre del folio"><button class="primary">Crear y guardar</button></form>
  </section>`);
  const desk=document.querySelector('.transfer-desk'),dialog=desk.closest('dialog');
  const page=desk.querySelector('.transfer-page'),status=desk.querySelector('output');
  const create=desk.querySelector('form'),name=create.querySelector('input');
  const rack=desk.querySelector('.transfer-covers');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const fadeIn=[{opacity:.55},{opacity:1}];
  const stopMotion=()=>{
    if(motion.matches)for(const animation of desk.getAnimations({subtree:true}))animation.cancel();
  };
  motion.addEventListener('change',stopMotion);
  dialog.addEventListener('close',()=>motion.removeEventListener('change',stopMotion),{once:true});
  let drag,hover,grip,cancelDrag,busy=false,copies=0,dirty=false;
  const detachBar=desk.querySelector('.desk-detach'),choice=detachBar.querySelector('select');
  detachBar.querySelector('button').onclick=()=>{
    if(!busy&&drag==null&&memberships.has(choice.value))removeFolderSheet(choice.value);
  };
  const pages=desk.querySelector('.rack-pages');
  const [prev,next]=pages.querySelectorAll('button');
  const capacity=()=>{
    const width=rack.clientWidth||desk.clientWidth;
    return Math.max(1,Math.floor((width+6)/(innerWidth<=440?70:98)));
  };
  let first=0,perPage=capacity(),pageTimer,pageArrow;
  const origin=desk.querySelector('.transfer-origin');
  function showOrigin(pulled){
    const currentView=selection||hasOrigin()||source.id==='all'||(source.id==='none'&&!memberships.size);
    const folio=pulled||(currentView?source:views().find(f=>f.id===(memberships.size?'all':'none')));
    const label=pulled?'Quitar de':copies?'Conservar':selection||hasOrigin()?'Desde':'Vista';
    const name=folio?.name||(memberships.size?'Todos los poemas':'Sin folio');
    origin.innerHTML=`${folio?folioThumbnail(folio):''}<span>${label}</span><strong title="${h(name)}">${h(name)}</strong>`;
    for(const button of rack.children){
      const active=button.dataset.tag===folio?.tag;
      button.classList.toggle('is-origin',active);
      const badge=button.querySelector('small');
      if(badge&&button.classList.contains('occupied'))badge.textContent=active?'Origen':'✓ Dentro';
      if(active)button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
    }
  }
  function redraw(reveal){
    const list=folders();
    const previous=choice.value;
    choice.replaceChildren(...list.filter(f=>memberships.has(f.tag)).map(f=>new Option(f.name,f.tag,false,f.tag===previous)));
    detachBar.hidden=!choice.length;
    perPage=capacity();
    const index=list.findIndex(f=>f.tag===reveal);
    first=Math.floor(Math.min(index<0?first:index,Math.max(0,list.length-1))/perPage)*perPage;
    rack.hidden=!list.length;
    rack.innerHTML=list.slice(first,first+perPage).map(cover).join('');
    showOrigin();
    pages.hidden=list.length<=perPage;
    prev.disabled=first===0;
    next.disabled=first+perPage>=list.length;
    pages.querySelector('span').textContent=`${first/perPage+1} / ${Math.ceil(list.length/perPage)}`;
  }
  redraw(source.tag);
  function turnRack(button){
    if(busy||button.disabled||pages.hidden)return;
    first+=perPage*Number(button.dataset.pageStep);
    redraw();
    rack.animate(motion.matches?fadeIn:[{opacity:.5,transform:`translateX(${12*Number(button.dataset.pageStep)}px)`},{opacity:1,transform:'none'}],{duration:180});
  }
  for(const button of [prev,next])button.onclick=()=>{if(drag==null)turnRack(button)};
  function hoverArrow(arrow){
    if(arrow===pageArrow)return;
    clearTimeout(pageTimer);
    pageArrow?.classList.remove('waiting');
    pageArrow=arrow;
    if(!arrow||arrow.disabled)return;
    arrow.classList.add('waiting');
    pageTimer=setTimeout(()=>{
      if(alive()&&drag!=null)turnRack(arrow);
      hoverArrow(null);
    },600);
  }
  const observer=new ResizeObserver(()=>{
    if(alive()&&!busy&&drag==null&&perPage!==capacity())redraw();
  });
  observer.observe(desk);
  dialog.addEventListener('close',()=>observer.disconnect(),{once:true});
  dialog.addEventListener('close',()=>{if(dirty)refresh()},{once:true});
  function updateStack(message){
    desk.classList.toggle('has-copy',copies>0);
    desk.querySelector('[data-drop=trash] span').textContent=copies?'Descartar copia':trashLabel();
    showOrigin();
    const pending=copies===1?'1 copia pendiente':copies+' copias pendientes';
    status.textContent=message+' '+(copies?pending+(stack?' de '+count+' hojas.':'.'):stack?'Queda la pila original.':'Queda la hoja original.');
  }
  const alive=()=>dialog.open&&desk.isConnected;
  const center=el=>{
    const r=el.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2,width:r.width};
  };
  const home=()=>center(page.parentElement);
  const pose=(point,scale=1,angle=0)=>`translate(${point.x-home().x}px,${point.y-home().y}px) rotate(${angle}deg) scale(${scale})`;
  const rest='rotate(-4deg)';
  function animate(frames,duration){
    if(motion.matches){
      // Keep the release at the drop point, then reveal the next sheet in place.
      const exiting=frames.at(-1).opacity===0;
      frames=exiting?[{transform:frames[0].transform,opacity:1},{transform:frames[0].transform,opacity:0}]:fadeIn;
      duration=140;
    }
    return page.animate(frames,{duration,easing:'cubic-bezier(.25,.75,.32,1)'}).finished.catch(()=>{});
  }
  animate([{transform:'translate(-24px,16px) rotate(-12deg) scale(1.16)',opacity:0},
    {transform:rest,opacity:1}],350);
  function commit(tag){
    const values=new FormData();
    if(selection)selection.forEach(p=>values.append('poem',p.id));
    if(copies||!hasOrigin())values.set('keep','');
    else values.set('origin',source.tag);
    if(tag)values.set('target',tag);
    else values.set('create',name.value);
    const saved=save(desk,values,copies>0);
    if(!saved||!copies)return;
    dirty=true;copies--;
    partialCounts.delete(saved);
    memberships.add(saved);redraw(saved);
    create.hidden=true;name.value='';
    updateStack('Agregado a «'+saved+'».');
    rack.querySelector('[data-tag="'+CSS.escape(saved)+'"]')?.focus({preventScroll:true});
  }
  function openCreate(){
    create.hidden=false;
    name.focus();
    name.scrollIntoView({block:'nearest'});
  }
  create.onsubmit=e=>{e.preventDefault();if(!busy&&name.value.trim())commit()};
  let previousStatus;
  function mark(target){
    if(target===hover)return;
    if(previousStatus!==undefined){
      status.textContent=previousStatus;
      status.style.height='';
      status.style.overflow='';
      previousStatus=undefined;
    }
    hover?.classList.remove('over');
    hover=target;
    hover?.classList.add('over');
    if(target?.dataset.drop==='folder'){
      previousStatus=status.textContent;
      // Keep the drop target under the pointer when the hint wraps.
      status.style.height=status.getBoundingClientRect().height+'px';
      status.style.overflow='hidden';
      const amount=stack?count+' hojas':'1 hoja';
      const destination='«'+target.dataset.tag+'»';
      status.textContent=hasOrigin()&&!copies?
        `Mover ${amount} a ${destination}. ${stack?'Salen':'Sale'} solo de «${source.name}».`:
        `Agregar ${amount} a ${destination}. Se conservan los folios actuales.`;
    }
  }
  async function drop(target){
    if(busy)return;
    page.getAnimations().forEach(a=>a.cancel());
    const start=page.style.transform||rest;
    page.style.transform='';
    mark(null);

    if(blockedFolder(target)){
      const message=stack?'Las hojas ya están en este folio.':'La hoja ya está en este folio.';
      if(copies)updateStack(message);
      else status.textContent=message;
      target=null;
    }
    if(!target){
      await animate([{transform:start},{transform:rest}],240);return;
    }
    busy=true;
    create.hidden=true;
    const action=target.dataset.drop;
    target.classList.add('working');
    const end=center(target.querySelector('svg,.transfer-pocket,.empty-cover'));
    // Approach the opening from the current position without snapping back to the desk.
    const above={x:end.x,y:end.y-(action==='trash'?26:36)};
    const tilt=action==='trash'?24:0;
    await animate([{transform:start},{transform:pose(above,.66,tilt),offset:.48},
      {transform:pose(end,action==='trash'?.12:.46,action==='trash'?65:0),opacity:0}],420);
    if(!alive())return;

    if(action==='trash'&&!copies){
      discard(hasOrigin());
      target.classList.remove('working');busy=false;return;
    }
    if(action==='folder'){
      const previousCopies=copies;
      commit(target.dataset.tag);
      if(previousCopies!==copies)await animate([{transform:'rotate(8deg) translateX(5px)'},{transform:rest}],180);
      if(alive()){
        const pocket=[...rack.children].find(el=>el.dataset.tag===target.dataset.tag)?.querySelector('.folio-mini');
        pocket?.animate(motion.matches?fadeIn:[{transform:'rotateY(-58deg)'},{transform:'rotateY(-12deg)',offset:.76},{transform:'rotateY(-17deg)'}],{duration:340,easing:'ease-out'});
      }
    }
    if(action==='new')openCreate();
    if(action==='copy'||action==='trash'){
      const printing=action==='copy';
      copies+=printing?1:-1;
      redraw();
      updateStack(printing?(stack?'Copia lista. Cada poema conserva su historial.':'Copia lista. Comparte el historial.'):'Copia descartada.');
      if(printing){
        const tray={x:end.x,y:end.y+24};
        await animate([{transform:pose(tray,.4),opacity:0},
          {transform:pose({x:tray.x+18,y:tray.y+15},.58,-6),opacity:1,offset:.32},
          {transform:rest,opacity:1}],460);
      }else await animate([{transform:'rotate(8deg) translateX(5px)'},{transform:rest}],220);
    }
    target.classList.remove('working');busy=false;
  }
  function removeFolderSheet(tag){
    if(!detach(tag)){showOrigin();status.textContent='No se pudo quitar la selección.';return}
    dirty=true;memberships.delete(tag);redraw();
    (detachBar.hidden?desk.querySelector('[data-drop=copy]'):choice).focus({preventScroll:true});
    if(selection){updateStack('Selección retirada de «'+tag+'».');return}
    updateStack('Hoja retirada de «'+tag+'».');
    if(!copies)status.textContent=memberships.size?'Hoja retirada de «'+tag+'».':'La hoja está ahora en «Sin folio».';
  }
  rack.addEventListener('keydown',e=>{
    const folder=e.target.closest('.occupied');
    if(folder&&e.key==='Delete'&&!busy&&drag==null){
      e.preventDefault();removeFolderSheet(folder.dataset.tag);
    }
  });
  // Pointer capture dispatches a click to the cover even after Escape.
  let suppressClick=false;
  rack.addEventListener('pointerdown',()=>{suppressClick=false});
  desk.addEventListener('click',e=>{
    const button=e.target.closest('[data-drop]');
    if(e.detail&&suppressClick&&rack.contains(button))return;
    if(!button||drag!=null||busy)return;
    if(button.dataset.drop==='new')openCreate();
    else drop(button);
  });
  // A sheet pulled from a cover belongs to that folio only.
  rack.onpointerdown=e=>{
    const folder=e.target.closest('.occupied');
    if(!folder||!e.isPrimary||e.button!==0||busy||drag!=null)return;
    drag=e.pointerId;
    folder.setPointerCapture(drag);
    // A tap on an occupied destination can still move from another folio.
    const reset=event=>{
      if(event.pointerId!==drag)return;
      folder.onpointermove=folder.onpointerup=folder.onpointercancel=folder.onlostpointercapture=null;
      drag=null;cancelDrag=null;
    };
    cancelDrag=()=>{suppressClick=true;reset(e)};
    folder.onpointerup=folder.onpointercancel=folder.onlostpointercapture=reset;
    folder.onpointermove=event=>{
      if(event.pointerId!==drag||Math.hypot(event.clientX-e.clientX,event.clientY-e.clientY)<(e.pointerType==='touch'?12:5))return;
      pull(event,folder);
    };
  };
  function pull(e,folder){
    suppressClick=true;
    const ghost=page.cloneNode(true);
    const trashLabel=desk.querySelector('[data-drop=trash] span');
    const previousLabel=trashLabel.textContent;
    trashLabel.textContent=stack?'Quitar hojas':'Quitar hoja';
    ghost.classList.add('loose-sheet');
    ghost.setAttribute('aria-hidden','true');
    desk.append(ghost);
    folder.classList.add('pulling');
    showOrigin(folders().find(f=>f.tag===folder.dataset.tag));
    ghost.animate(motion.matches?fadeIn:[{transform:'translate(-50%,-50%) rotate(0) scale(.48)',opacity:.4},{transform:'translate(-50%,-65%) rotate(-7deg) scale(.76)',opacity:1}],{duration:150,easing:'ease-out'});
    const move=event=>{
      if(event.pointerId!==drag)return;
      ghost.style.translate=event.clientX+'px '+event.clientY+'px';
      const target=hit(event);
      mark(target?.dataset.drop==='trash'?target:null);
    };
    const finish=async event=>{
      if(event.pointerId!==drag)return;
      drag=null;cancelDrag=null;busy=true;
      folder.onpointermove=folder.onpointerup=folder.onpointercancel=folder.onlostpointercapture=null;
      const trash=event.type==='pointerup'&&hit(event)?.dataset.drop==='trash';
      const end=center(trash?desk.querySelector('[data-drop=trash] svg'):folder.querySelector('.transfer-pocket'));
      await ghost.animate(motion.matches?[{opacity:1},{opacity:0}]:[{translate:end.x+'px '+end.y+'px',opacity:0,transform:'translate(-50%,-50%) rotate('+(trash?48:0)+'deg) scale('+(trash ? .18 : .5)+')'}],{duration:motion.matches?140:260,easing:'ease-in'}).finished.catch(()=>{});
      ghost.remove();folder.classList.remove('pulling');mark(null);
      trashLabel.textContent=previousLabel;
      if(trash&&alive())removeFolderSheet(folder.dataset.tag);
      else if(alive())showOrigin();
      busy=false;
    };
    cancelDrag=()=>finish({pointerId:drag});
    folder.onpointermove=move;
    folder.onpointerup=folder.onpointercancel=folder.onlostpointercapture=finish;
    move(e);
  }
  const hit=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('.transfer-desk [data-drop]');
  page.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||busy||drag!=null)return;
    page.setPointerCapture(e.pointerId);
    page.getAnimations().forEach(a=>a.cancel());
    const centerPoint=home();
    grip={x:e.clientX-centerPoint.x,y:e.clientY-centerPoint.y,touch:e.pointerType==='touch'};
    drag=e.pointerId;page.classList.add('lifted');
    cancelDrag=()=>page.onpointercancel({pointerId:drag});
    desk.classList.add('carrying');
  };
  page.onpointermove=e=>{
    if(e.pointerId!==drag)return;
    const under=document.elementFromPoint(e.clientX,e.clientY);
    hoverArrow(under?.closest('.transfer-desk [data-page-step]'));
    const target=under?.closest('.transfer-desk [data-drop]');
    const blocked=blockedFolder(target);
    mark(blocked?null:target);
    const scale=motion.matches?1:.84;
    page.style.transform=pose({x:e.clientX-grip.x*scale,y:e.clientY-grip.y*scale-(grip.touch?32:0)},scale,motion.matches?-4:3);
  };
  page.onlostpointercapture=page.onpointercancel=page.onpointerup=e=>{
    if(e.pointerId!==drag)return;
    drag=null;cancelDrag=null;
    const target=e.type==='pointerup'?hit(e):null;
    page.classList.remove('lifted');
    hoverArrow(null);
    desk.classList.remove('carrying');
    drop(target);
  };
  function cancel(event){
    if(event.key!=='Escape'||!cancelDrag||!alive())return;
    event.preventDefault();
    cancelDrag();
    status.textContent='Arrastre cancelado. '+hint;
  }
  dialog.addEventListener('keydown',cancel);
  dialog.addEventListener('close',()=>{
    dialog.removeEventListener('keydown',cancel);
    cancelDrag?.();
    hoverArrow(null);
  },{once:true});
}
