import {changeMemberships} from './poem-actions.js';
import {openSheetTransfer} from './sheet-transfer.js';
import {applicationState} from '../application-state.js';
import {fingerprint,formatPoem} from './poem-format.js';
import {enableIndexDrag,moveSection} from './index-drag.js';
import {layoutControls,applyLayout,pageCount} from './page-design.js';
import {openCover,turnLeaf,enableCoverTilt,enableCarouselDrag,carouselSlots} from './folio-motion.js';
import {bindings,folioList,pictures,imageSource} from './folio-model.js';
import {escapeHtml as h,normalizeTag,latestVersion} from './model.js';
import {createTag,updateTagEverywhere,tagCatalog} from './tag-library.js';
import {renderVersionSelectOptions} from '../poem-version-selection.js';

const btn=(action,label,value='',attrs='')=>`<button type="button" data-lib="folio-${action}" data-value="${h(String(value))}" ${attrs}>${label}</button>`;
const binding=i=>'<div class="binding" aria-hidden="true">'+('<i></i>'.repeat(i===0?17:i===5?3:0))+'</div>';
const hardware=i=>[0,5].includes(i)?binding(i):'';
const depth=f=>Math.min(10,2+Math.sqrt(f.rows.length)*1.5).toFixed(1);
const type=f=>Math.max(0,bindings.findIndex(b=>b.id===f.kind));
const option=(value,label,selected)=>`<option value="${h(value)}" ${value===selected?'selected':''}>${h(label)}</option>`;
const image=(src,cls)=>`<img class="${cls}" alt="" referrerpolicy="no-referrer" src="${h(imageSource(src))}">`;

export const folioThumbnail=f=>`<span class="folio-mini" data-binding="${h(f.kind)}" data-variant="${f.variant}" aria-hidden="true">${image(f.image,'mini-art')}</span>`;

const menuPaths={
  edit:'M14 5l5 5 M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z M13 21h8',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  index:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  order:'M6 19V5m-3 3 3-3 3 3m9-3v14m-3-3 3 3 3-3',
  table:'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',
  layout:'M4 3h16v18H4zM8 8h8m-8 4h8m-8 4h4',
  cover:'M5 3h14v18H5zM9 3v18m3-13h4',
  account:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  add:'M12 5v14M5 12h14',book:'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2zM12 6v15'
};
const menuIcon=name=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${menuPaths[name]}"/></svg>`;

export function createFolios({state,allPoems,persist,render,showDialog,toast,chosen,selectVersion,changed,confirmTrash}){
  const ui=state.library;
  let groups=[],current,opened=false,page='',editing,gesture;
  const createCover={id:'create',name:'Crear folio',kind:'spiral',variant:0,rows:[]};
  const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
  let carousel=[],paused=false;
  const motionButton=()=>btn('motion',paused?'▶':'Ⅱ','',`aria-label="${paused?'Reanudar balanceo':'Pausar balanceo'}" title="${paused?'Reanudar balanceo':'Pausar balanceo'}"`);
  function updateMotion(){
    const button=document.querySelector('[data-lib=folio-motion]');
    if(!button)return;
    const focused=document.activeElement===button;
    document.querySelector('.folios #stage')?.classList.toggle('paused',paused);
    button.outerHTML=motionButton();
    if(focused)document.querySelector('[data-lib=folio-motion]').focus({preventScroll:true});
  }
  const prefs=()=>state.data.preferences.folios||{background:'field',items:[]};
  const bookmarkKey=()=>`escandador.folioBookmarks.v1:${applicationState.runtime.workshopPersistence?.user?.id||'guest'}`;
  function readBookmarks(){
    try{const raw=JSON.parse(localStorage.getItem(bookmarkKey())||'{}');return raw&&typeof raw==='object'?raw:{};}catch{return {};}
  }
  function writeBookmarks(map){
    try{localStorage.setItem(bookmarkKey(),JSON.stringify(map));}catch{}
  }
  function bookmark(f){
    const local=readBookmarks()[f.id]?.bookmark;
    const id=local??prefs().items.find(item=>item.id===f.id)?.bookmark;
    return f.rows.find(p=>p.id===id);
  }
  function save(f,order){
    const data=prefs(),previous=data.items.find(x=>x.id===f.id);
    const entry={layout:f.layout??previous?.layout,sections:f.sections??previous?.sections,leaf:previous?.leaf,size:f.size??previous?.size,font:f.font??previous?.font,bookmark:previous?.bookmark,id:f.id,label:f.name||previous?.label||'',kind:f.kind,image:f.image,variant:f.variant,order:order??previous?.order??[]};
    state.data.preferences.folios={...data,items:[...data.items.filter(x=>x.id!==f.id),entry]};
    return entry;
  }
  function remember(){
    if(!page)return;
    const map=readBookmarks(),entry=map[current.id];
    if(entry?.bookmark===page&&(entry.leaf||0)===leaf)return;
    map[current.id]={bookmark:page,leaf};
    writeBookmarks(map);
  }
  function resumeLeaf(){
    const local=readBookmarks()[current.id]?.leaf;
    return local??prefs().items.find(f=>f.id===current.id)?.leaf??0;
  }
  function cover(f,side,slot=side){
    const i=type(f),creating=f===createCover;
    const face=creating?`<span class="create-mark" aria-hidden="true">+</span><b>Crear folio</b>`:
      `<div class="pic">${image(f.image,'painting')}</div><b class="${f.name.length>8?'long':''}">${h(f.name)}</b><em>${f.rows.length} ${f.rows.length===1?'poema':'poemas'}</em>`;
    return `<div class="vol" data-slot="${slot}" data-offset="${Math.abs(side)}" data-kind="${i}" data-variant="${f.variant}" data-key="${h(f.id)}" style="--phase:${carousel.indexOf(f)%7};--depth:${depth(f)};--side:${side};--dist:${Math.abs(side)}">
      <div class="rear"></div><div class="bottom"></div><div class="lateral"></div><div class="spine"></div>
      <div class="flyleaf" aria-hidden="true"></div><div class="front" role="button" tabindex="0" aria-label="${creating?'':'Abrir '}${h(f.name)}" data-lib="folio-choose" data-value="${h(f.id)}">
      ${face}<span class="glint"></span>${[0,5].includes(i)?'':binding(i)}</div>${hardware(i)}</div>`;
  }
  function deck(){
    return carouselSlots(carousel.length,carousel.indexOf(current),0)
      .map(({item,side})=>cover(carousel[item],side)).join('');
  }
  function navigation(){
    return `${btn('cycle','←',-1,'aria-label="Folio anterior"')}<select aria-label="Ir al folio" id="folio-picker">${carousel.map(f=>option(f.id,f.name,current.id)).join('')}</select>${btn('cycle','→',1,'aria-label="Folio siguiente"')}${motionButton()}`;
  }
  enableCoverTilt();
  function paintCarousel(position){
    const scene=document.querySelector('.folios #scene');
    if(!scene)return;
    const nodes=new Map([...scene.children].map(el=>[Number(el.dataset.slot),el]));
    for(const {item,slot,side,opacity} of carouselSlots(carousel.length,carousel.indexOf(current),position)){
      let node=nodes.get(slot);
      if(!node){
        scene.insertAdjacentHTML('beforeend',cover(carousel[item],side,slot));
        node=scene.lastElementChild;
      }
      nodes.delete(slot);
      node.style.setProperty('--side',side);
      node.style.setProperty('--dist',Math.abs(side));
      node.dataset.offset=Math.round(Math.abs(side));
      node.style.opacity=opacity<1?opacity:'';
    }
    for(const node of nodes.values())node.remove();
  }
  const cycle=enableCarouselDrag(paintCarousel,delta=>{
    const count=carousel.length;
    current=carousel[((carousel.indexOf(current)+delta)%count+count)%count];
    for(const node of document.querySelectorAll('.folios #scene .vol')){
      node.dataset.slot=Number(node.dataset.slot)-delta;
    }
    updatePicker(current);
  });
  function sheetActions(p){
    if(!p)return '';
    const sendsToTrash=!current.tag&&!p.tags.length;
    const removeShort=sendsToTrash?'Papelera':'Quitar';
    const removeLabel=current.tag?`Quitar de «${current.name}»`:p.tags.length?'Quitar de folios':'Enviar a la papelera';
    const removePath=sendsToTrash
      ?'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
      :'M3 7V4h6l2 3h10v13H3v-5 M14 13h6';
    const commands=[
      ['sheet-history','Historial','Historial de versiones','M3 4v6h6 M3 10a9 9 0 1 1 2 8 M12 7v5l4 2',false],
      ['open-version','Taller','Llevar al taller','M14 5l5 5 M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z M13 21h8',false],
      ['folio-move',current.tag?'Mover':'Agregar',current.tag?'Mover o agregar a folio':'Agregar a folio','M3 7V4h6l2 3h10v13H3v-5 M2 12h12m-4-4 4 4-4 4',false],
      ['sheet-delete',removeShort,removeLabel,removePath,sendsToTrash]
    ];
    return `<div class="sheet-actions" role="group" aria-label="Acciones del poema">
      <div class="sheet-caption"><small>${h(current.name)}</small><strong>${h(p.title)}</strong></div>
      ${commands.map(([action,short,label,path,danger])=>`<button data-lib="${action}"${danger?' data-trash="true"':''} aria-label="${h(label)}" title="${h(label)}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg><span>${h(short)}</span><span>${h(label)}</span></button>`).join('')}
    </div>`;
  }
  function sheetColor(p){
    const color=p.color||ui.settings?.colors?.[p.title]||p.displayColor;
    return /^#[a-f0-9]{6}$/i.test(color)?color:'#205ea6';
  }
  function reader(){
    const rows=current.rows,idx=rows.findIndex(p=>p.id===page),p=rows[idx],i=type(current);
    const emptyIndex=current.tag&&!rows.length?`<div class="empty-folio"><span aria-hidden="true">✧</span>
      <p>Este folio todavía no tiene poemas.</p>
      ${groups.find(f=>f.id==='all').rows.length?btn('existing','Agregar existentes'):'<button data-action="new-poem">Escribir un poema →</button>'}</div>`:'';
    if(!p){if(page)leaf=0;page=''}
    else ui.poemId=p.id;
    const section=q=>current.sectionOf.get(q.id);
    const index=rows.map((q,j)=>(current.sections.length&&(!j||section(q)!==section(rows[j-1]))?
      '<h3>'+h(current.sections[section(q)]?.name||'Sin sección')+'</h3>':'')+btn('read','<span>'+String(j+1).padStart(2,'0')+'</span><span class="index-title">'+h(q.title)+'</span>',q.id)).join('');
    const text=p?chosen(p).poemText.replace(/\r\n?/g,'\n'):'';
    const key=fingerprint(text);
    const runs=prefs().formats?.find(f=>f.id===page&&f.key===key)?.runs;
    const chapter=current.sections[current.sectionOf.get(page)];
    const empty=`<div class="empty-folio"><span aria-hidden="true">✧</span><p>${current.tag?'Elegí uno o varios poemas en el índice de origen y arrastrá las hojas a este folio.':current.id==='none'&&groups.find(f=>f.id==='all').rows.length?'Todos tus poemas ya tienen folio.':'Tu primer poema empieza acá.'}</p>
      ${current.tag?btn('loose',groups.find(f=>f.id==='none').rows.length?'Ver hojas sueltas →':'Ver todos los poemas →'):current.id==='none'&&groups.find(f=>f.id==='all').rows.length?btn('back','Volver a la biblioteca'):'<button data-action="new-poem">Escribir un poema →</button>'}</div>`;
    const body=p?`${chapter?'<h3>'+h(chapter.name)+'</h3>':''}<h2>${h(p.title)}</h2><div class="folio-verses">${formatPoem(text,runs,true)}</div>`:
      `<p class="folio-kicker">Índice · ${rows.length} ${rows.length===1?'poema':'poemas'}</p><h2>${h(current.name)}</h2>${index||emptyIndex||empty}`;
    const last=bookmark(current);
    const size=current.size||23;
    const classic=document.documentElement.hasAttribute('data-prototype');
    return `<div class="folio-read" style="--ratio:${current.layout.paper==='Carta'?8.5/11:210/297}">
      <div class="folio-layout ${classic?'':'sheet-reader'}"><div class="page-frame"><div class="paper-slot" data-kind="${i}" data-variant="${current.variant}" style="--depth:${depth(current)};--reading-size:${size}px;--reading-font:${current.font==='sans'?'system-ui':current.font==='classic'?'Georgia':'&quot;Mesa Serif&quot;,Georgia'}">
      <div class="folio-board" aria-hidden="true"></div>${hardware(i)}
      <article class="folio-paper" data-kind="${i}">${p?`<i class="poem-edge" aria-hidden="true" style="background:${sheetColor(p)}"></i>`:''}${i===4?binding(i):''}<div class="leaf-window"><div class="leaf-flow" ${p?'data-poetry':''}>${body}</div></div></article></div></div>
      <aside aria-label="Herramientas de lectura" class="reader-panel">
        <div class="reading-head">${btn('back','← Folios')}${p?btn('read','Índice'):''}</div>
        <div class="switch-folio">${btn('switch','‹',-1,'aria-label="Folio anterior"')}<select id="reading-folio" aria-label="Folio abierto">${groups.map(f=>option(f.id,f.name,current.id)).join('')}</select>${btn('switch','›',1,'aria-label="Folio siguiente"')}</div>
        <div class="reader-tools">
        ${classic?'':sheetActions(p)}
        <div class="reading-options" id="reading-options">
          ${p?`<div class="options-label">Poema</div>
          ${classic?`<button class="primary" data-lib="open-version">Llevar a la mesa ↗</button>
          ${btn('move',current.tag?'Mover o agregar a folio':'Agregar a folio','','class="move-desktop"')}
          <select id="library-version" aria-label="Versión del poema"><option value="latest">Última versión</option>${renderVersionSelectOptions(p.versions,chosen(p).id,v=>v.label||'Versión '+v.versionNumber)}</select>`:''}
          <button data-lib="open-zen">${menuIcon('edit')}Dar formato al poema</button>
          <button data-lib="export-poem">${menuIcon('download')}Exportar historial</button>`:''}
          <div class="options-label">Folio</div>
          ${p?btn('read',menuIcon('index')+'Volver al índice'):
            `${last?btn('resume-page','Retomar «'+h(last.title)+'»','','class="primary"'):''}<button class="${last?'':'primary'}" data-action="new-poem">${menuIcon('add')}Nuevo poema</button>`}
          ${!p&&rows.length?btn('transfer',menuIcon('book')+(current.tag?'Mover o agregar a folio':'Agregar a folio')):''}
          ${rows.length?btn('order',menuIcon('order')+'Secciones y orden'):''}
          ${btn('inspect',menuIcon('table')+'Ver en tabla')}
          ${!p&&rows.length?`<button data-lib="prepare-folio">${menuIcon('book')}Preparar poemario</button>`:''}
          <details class="reading-layout"><summary>${menuIcon('layout')}Diseño de lectura</summary>
          <div class="reading-fields"><div class="size-picker">${btn('size','A−',-1,'aria-label="Reducir letra"')}<output id="reading-size">${size} px</output>${btn('size','A+',1,'aria-label="Aumentar letra"')}</div>
          <label>Tipografía<select id="reading-font" aria-label="Tipografía del folio">${[['mesa','Garamond'],['classic','Georgia'],['sans','Sans serif']].map(([value,label])=>option(value,label,current.font||'mesa')).join('')}</select></label>
          ${layoutControls(current.layout)}</div></details>
          ${btn('custom',menuIcon('cover')+'Personalizar folio')}
          <button class="reader-workshop" aria-expanded="false" aria-controls="workshop-header" data-lib="folio-workshop">${menuIcon('account')}Cuenta y taller</button>
        </div>
        </div>
        <div class="reading-steps" data-empty="${!rows.length}">${btn('step','←',-1,'aria-label="Hoja anterior"')}<span aria-live="polite" id="reading-counter"></span>${btn('step','→',1,'aria-label="Hoja siguiente"')}${p&&classic?btn('move','Mover','','aria-label="Mover hoja"'):''}${btn('tools','<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>','','aria-controls="reading-options" aria-label="Opciones de lectura" aria-expanded="false"')}</div>
      </aside></div></div>`;
  }
  function position(){
    return {id:current?.id,opened,page,leaf};
  }
  function restore(saved){
    initialSheet=null;
    current={id:saved.id};
    ({opened,page,leaf}=saved);
  }
  let initialSheet=new URLSearchParams(location.search);
  function refresh(tags,poems){
    groups=folioList(tags,poems,prefs());
    carousel=[...groups,createCover];
    const match=carousel.find(f=>f.id===current?.id);
    if(!match){opened=false;page=''}
    current=match||groups[0];
    if(initialSheet&&poems.length&&ui.tab==='folios'){
      const target=groups.find(f=>f.id===initialSheet.get('folio'));
      const poem=target?.rows[Number(initialSheet.get('hoja'))-1];
      initialSheet=null;
      if(target){current=target;page=poem?.id||'';opened=true}
    }
  }
  function html(){
    return `${image(prefs().background,'folio-bg')}<section class="folios">${opened?reader():`<div id="stage" class="${paused?'paused':''}"><div id="scene">${deck()}</div></div><div class="folio-tools" id="folio-nav">${navigation()}</div>`}</section>`;
  }
  function select(f){
    if(!f)return;
    current=f;
    const scene=document.querySelector('.folios #scene');
    if(!scene)return;
    const old=[...scene.children];
    const template=document.createElement('template');template.innerHTML=deck();
    const keep=new Set();
    for(const el of [...template.content.children]){
      const node=old.find(x=>x.dataset.key===el.dataset.key);
      if(node){node.style.cssText=el.style.cssText;node.dataset.slot=el.dataset.slot;node.dataset.offset=el.dataset.offset;keep.add(node);}
      else scene.append(el);
    }
    old.filter(el=>!keep.has(el)).forEach(el=>el.remove());
    updatePicker(f);
  }
  function updatePicker(f){
    document.querySelector('#folio-picker').value=f.id;
    changed();
  }
  function pictureField(name,label,value){
    return `<label>${label}<select name="${name}">${pictures.map(([k,l])=>option(k,l,value)).join('')}${option('url','Pegar enlace HTTPS',pictures.some(([k])=>k===value)?'':'url')}</select></label>
      <input aria-label="URL para ${label}" name="${name}Url" type="url" maxlength="2048" placeholder="https://…/imagen.jpg" value="${h(value.startsWith('https:')?value:'')}" ${value.startsWith('https:')?'':'hidden disabled'}>`;
  }
  function customize(f){
    editing=f;
    const creating=!f,kind=f?.kind||'spiral';
    showDialog(creating?'Nuevo folio':'Personalizar folio',`<form id="library-folio-form">
    ${creating||f.tag?`<label>Nombre<input name="name" required maxlength="60" value="${h(f?.name||'')}"></label>`:''}
    <div class="form-grid"><label>Encuadernación<select name="kind">${bindings.map(b=>option(b.id,b.label,kind)).join('')}</select></label>
    <label>Variante<select name="variant">${bindings.find(b=>b.id===kind).variants.map((s,i)=>option(String(i),s,String(f?.variant||0))).join('')}</select></label></div>
    ${pictureField('image','Portada',f?.image||'river')}${pictureField('background','Fondo de la biblioteca',prefs().background)}
    <p class="hint">Usá un enlace directo y público. Tu navegador cargará la imagen desde ese sitio al abrir la biblioteca.</p>
    <div class="form-foot"><button class="primary" type="submit">Guardar</button></div></form>`);
  }
  function moveSheet(poem=current.rows.find(p=>p.id===page),source=current){
    if(!poem)return;
    const origins=groups.filter(f=>f.tag&&poem.tags.includes(f.tag));
    const from=origins.find(f=>f.id===source.id);
    if(ui.tab==='folios'){
      // The aggregate library has no physical source to remove.
      return openSheetTransfer({poem,text:chosen(poem).poemText,color:sheetColor(poem),source,
        folders:()=>folioList(tagCatalog(state.data,groups.find(f=>f.id==='all').rows),[],prefs()).filter(f=>f.tag),
        detach:tag=>detachSheet(poem,tag),
        showDialog,folioThumbnail,save:placeSheet,
        views:()=>groups,
        refresh:render,discard:hasOrigin=>{
          if(hasOrigin)return action('remove-here',source.id);
          // The last membership may have just been removed. Target the original
          // poem by ID even when the reader has already returned to its index.
          document.querySelector('#modal').close();
          confirmTrash([poem]);
        }});
    }
    const targets=groups.filter(f=>f.tag&&!poem.tags.includes(f.tag));
    showDialog(poem.title,`<form id="library-move-form"  class="table-transfer" data-page="${h(poem.id)}">
      ${from?`<div class="transfer-modes" role="group" aria-label="Acción">
        <button type="button" data-mode="move" aria-pressed="true">Mover</button>
        <button type="button" data-mode="add" aria-pressed="false">Agregar a folio</button>
      </div><input type="hidden" name="origin" value="${h(from.tag)}">`:''}
      <input type="hidden" name="keep">
      <output aria-live="polite"></output>
      ${targets.length?'<strong>Destino</strong>':''}
      <div class="sheet-targets">${targets.map(f=>`<label>
        <input type="checkbox" name="target" value="${h(f.tag)}">
        ${folioThumbnail(f)}<span>${h(f.name)}</span><small>${f.rows.length} ${f.rows.length===1?'poema':'poemas'}</small>
      </label>`).join('')}</div>
      <input name="create" maxlength="60" placeholder="＋ Crear un folio nuevo" aria-label="Nombre del nuevo folio">
      <div class="form-foot"><button type="button" data-action="close">Cancelar</button><button type="submit" class="primary"></button></div>
    </form>`);
    const form=document.querySelector('#library-move-form');
    const modes=form.querySelectorAll('[data-mode]');
    let keep=!from;
    const update=()=>{
      form.elements.keep.disabled=!keep;
      for(const button of modes)button.setAttribute('aria-pressed',String(keep===(button.dataset.mode==='add')));
      const values=new FormData(form);
      const submit=form.querySelector('[type=submit]');
      submit.disabled=!values.has('target')&&!normalizeTag(values.get('create')||'');
      submit.textContent=keep?'Agregar a folio':'Mover';
      form.querySelector('output').textContent=!from?(origins.length?'Se conserva en sus folios actuales.':''):
        keep?'También se conserva en «'+from.name+'».':'Sale solo de «'+from.name+'».';
    };
    for(const button of modes)button.onclick=()=>{keep=button.dataset.mode==='add';update()};
    form.oninput=form.onchange=update;update();
  }
  function detachSheet(poem,tag){
    return detachSheets([poem],tag);
  }
  function detachSheets(poems,tag){
    const previous=state.data.localTags;
    const rows=allPoems();
    const ids=new Set(poems.map(p=>p.id)),live=rows.filter(p=>ids.has(p.id));
    if(state.membershipsStale||live.length!==ids.size)return false;
    const next=changeMemberships(previous,live,{origin:tag,catalog:tagCatalog(state.data,rows)});
    if(!next)return false;
    state.data.localTags=next;
    if(persist())return true;
    state.data.localTags=previous;
    return false;
  }
  function transferIndex(destination){
    const source=destination?groups.find(f=>f.id==='all'):current;
    const rows=source.rows;
    const verb=current.tag?'Mover o agregar':'Agregar';
    showDialog(destination?'Agregar existentes':verb+' poemas a otro folio',`<form class="index-transfer" data-source="${h(source.id)}">
      ${destination?`<p>En «${h(destination.name)}». Cada poema conserva sus otros folios y versiones.</p>
      <label>Buscar por título<input type="search" name="query"></label>`:''}
      <label><input type="checkbox" name="all">Seleccionar todos (${rows.length})</label>
      <div class="transfer-list">${rows.map(p=>`<label><input type="checkbox" name="poem" value="${h(p.id)}">${h(p.title)}</label>`).join('')}</div>
      <output aria-live="polite"></output>
      <button class="primary" type="button"></button>
    </form>`);
    const form=document.querySelector('#modal .index-transfer');
    const all=form.querySelector('[name=all]');
    const boxes=[...form.querySelectorAll('[name=poem]')];
    const submit=form.querySelector('button');
    function update(event){
      const query=normalizeTag(form.elements.query?.value||'');
      boxes.forEach((box,i)=>box.parentElement.hidden=!normalizeTag(rows[i].title).includes(query));
      const visible=boxes.filter(box=>!box.parentElement.hidden);
      if(event?.target===all)visible.forEach(box=>box.checked=all.checked);
      all.parentElement.lastChild.textContent=(query?'Seleccionar visibles':'Seleccionar todos')+' ('+visible.length+')';
      all.disabled=!visible.length;
      form.querySelector('output').textContent=visible.length?'':'Sin coincidencias';
      const n=boxes.filter(box=>box.checked).length;
      all.checked=visible.length>0&&visible.every(box=>box.checked);
      all.indeterminate=!all.checked&&visible.some(box=>box.checked);
      submit.disabled=!n;
      submit.textContent=n?(destination?'Agregar ':'Continuar con ')+n+(n===1?' hoja':' hojas'):'Elegí los poemas';
    }
    submit.onclick=()=>{
      if(destination){
        const values=new FormData(form);
        values.set('keep','');
        values.set('target',destination.tag);
        return placeSheet(form,values,false,destination.id);
      }
      const poems=rows.filter((_,i)=>boxes[i].checked);
      if(!poems.length)return;
      transferSelection(poems,source);
    };
    form.onsubmit=e=>{e.preventDefault();e.stopPropagation()};
    form.oninput=update;
    update();
  }
  function transferSelection(poems,source){
      if(!source||!poems.length)return;
      openSheetTransfer({selection:poems,source,color:sheetColor(poems[0]),
        folders:()=>folioList(tagCatalog(state.data,groups.find(f=>f.id==='all').rows),[],prefs()).filter(f=>f.tag&&f.id!==source.id),
        showDialog,folioThumbnail,save:placeSheet,refresh:render,
        detach:tag=>detachSheets(poems,tag),
        discard:()=>{
          if(!source.tag)return confirmTrash(poems);
          if(!detachSheets(poems,source.tag))return toast('No se pudieron quitar las hojas.');
          document.querySelector('#modal').close();
          leaf=0;render();toast((poems.length===1?'Hoja retirada':'Hojas retiradas')+' de «'+source.name+'». Se conserva el contenido en la biblioteca.');
        }});
  }
  function placeSheet(form,values,keepOpen=false,destinationId){
    const batch=form.hasAttribute('data-source');
    const ids=new Set(batch?values.getAll('poem'):[form.dataset.page]);
    const source=groups.find(f=>f.id===(batch?form.dataset.source:'all'));
    const poems=source?.rows.filter(p=>ids.has(p.id))||[];
    const origin=batch?source?.tag:values.get('origin');
    if(!poems.length||ids.size!==poems.length||(batch&&ui.tab==='folios'&&(destinationId?current.id!==destinationId:source!==current))||
      !values.has('keep')&&!origin){
      document.querySelector('#modal').close();toast('Volvé a abrir la hoja para moverla.');return;
    }
    const targets=values.getAll('target');
    const rows=allPoems(),catalog=tagCatalog(state.data,rows);
    const live=rows.filter(p=>ids.has(p.id));
    const name=normalizeTag(values.get('create')||'');
    const error=message=>{form.querySelector('output').textContent=message};
    if(state.membershipsStale||live.length!==ids.size||targets.some(tag=>!catalog.includes(tag)))
      return error('La biblioteca cambió. Recargá y revisá los destinos.');
    if(!name&&!targets.length)return error('Elegí un destino.');
    if(name&&catalog.includes(name))return error('Ya existe ese folio.');
    if(name&&(name.includes(',')||name.length>60))return error('Usá hasta 60 caracteres, sin comas.');
    if(name&&catalog.length>=200)return error('Alcanzaste el máximo de 200 folios.');
    const previous={localTags:state.data.localTags,tagCatalog:state.data.tagCatalog,tagColors:state.data.tagColors};
    const destinations=name?[...targets,name]:targets;
    const nextTags=changeMemberships(previous.localTags,live,{
      origin:values.has('keep')?null:origin,targets:destinations,catalog:name?[...catalog,name]:catalog
    });
    if(!nextTags)return error('El origen cambió. Volvé a abrir la selección.');
    state.data.localTags=nextTags;
    state.data.tagColors={...previous.tagColors};
    if(name){
      createTag(state.data,name,rows,'#3d7164');
    }
    if(!persist()){Object.assign(state.data,previous);return error('No se pudo guardar la hoja.')}
    const next=name||targets[0];
    if(keepOpen)return next;
    document.querySelector('#modal').close();
    if(batch){
      leaf=0;render();
      toast(`${poems.length} ${poems.length===1?'poema':'poemas'} en «${next}».`);
      return;
    }
    if(ui.tab==='poems'){
      ui.detail=false;ui.detailFolio=null;
      ui.revealGroup='tag:'+next;
      render();toast((values.has('keep')?'Agregado a «':'Movido a «')+[...targets,name].filter(Boolean).join('», «')+'».');return;
    }
    current={id:'tag:'+next};
    render();
    remember();
    const paper=document.querySelector('.folio-paper');
    if(paper)paper.animate(motionPreference.matches?[{opacity:.65},{opacity:1}]:[{transform:'translate(6%,-3%) rotate(2deg)',opacity:.5},{transform:'none',opacity:1}],{duration:motionPreference.matches?150:360,easing:'ease-out'});
    toast('Hoja en «'+[...targets,name].filter(Boolean).join('», «')+'».');
  }
  function formatGroup(f){
    showDialog('Formato de todo el folio',`<form id="library-layout-form" data-group="${h(f.id)}">
      <p>Se aplica a la lectura de todos los poemas de <strong>${h(f.name)}</strong>.</p>
      <div class="group-layout">${layoutControls(f.layout)}
        <label>Tipografía<select name="font">${[['mesa','Garamond'],['classic','Georgia'],['sans','Sans serif']].map(([key,label])=>option(key,label,f.font)).join('')}</select></label>
        <label>Tamaño (px)<input type="number" name="size" min="14" max="40" required value="${f.size}"></label>
      </div>
      <button class="primary" type="submit">Guardar formato</button>
    </form>`);
  }
  function submit(form){
    const values=new FormData(form);
    if(form.id==='library-layout-form'){
      const f=groups.find(group=>group.id===form.dataset.group);
      const layout={...f.layout};
      for(const field of form.querySelectorAll('[data-layout]'))layout[field.dataset.layout]=Number(field.value)||field.value;
      save({...f,layout,font:values.get('font'),size:Number(values.get('size'))});
      if(persist()){form.closest('dialog').close();render();toast('Formato guardado')}
      return;
    }
    if(form.id==='library-move-form')return placeSheet(form,values);
    const source=name=>{
      const v=values.get(name)==='url'?imageSource(values.get(name+'Url')):values.get(name);
      if(!v||v.length>2048||!imageSource(v))throw Error('Pegá una URL HTTPS válida.');
      return v;
    };
    const image=source('image'),background=source('background');
    let id=editing?.id;
    if(values.has('name')){
      const name=normalizeTag(values.get('name'));
      if(!name||name.includes(',')||name.length>60)throw Error('Escribí un nombre sin comas.');
      if(name!==editing?.tag){
        if(!editing&&state.data.tagCatalog.length>=200)throw Error('El máximo es de 200 folios.');
        if(groups.some(f=>f.tag===name))throw Error('Ya existe un folio con ese nombre.');
        if(editing){
          updateTagEverywhere(state.data,editing.tag,name);
          state.tags=state.tags.map(t=>t===editing.tag?name:t);
        }else createTag(state.data,name,groups.find(f=>f.id==='all').rows,'#3d7164');
      }
      id='tag:'+name;
    }
    save({id,name:values.get('name')?.trim(),kind:values.get('kind'),variant:Number(values.get('variant')),image});
    state.data.preferences.folios.background=background;
    current={id};
    if(ui.tab==='poems'){
      ui.grouped=true;ui.detail=false;ui.detailFolio=null;ui.revealGroup=id;
    }else if(!editing){opened=true;page='';ui.tab='folios'}
    if(persist()){document.querySelector('#modal').close();render()}
  }
  function reorder(){
    const names=current.sections.map(s=>s.name);
    const rows=current.rows.map(p=>({p,group:current.sectionOf.get(p.id)??-1}));
    const dialog=document.querySelector('#modal');
    let draft='',expanded=null;
    function draw(){
      const top=dialog.querySelector('.chapter-list')?.scrollTop||0;
      const indices=new Map(rows.map(({p},i)=>[p,i]));
      const group=(name,i)=>{
        const members=rows.filter(row=>row.group===i);
        return `<section class="chapter" data-group="${i}">
          ${i<0?'<strong>Sin sección</strong>':`<div class="chapter-name">
            <span class="grip" data-grip="group" title="Arrastrar sección">⠿</span>
            <input type="text" aria-label="Nombre de sección" maxlength="60" data-name="${i}" value="${h(name)}">
            <div class="delivery-order-actions">
              <button type="button" data-shift="-1" aria-label="Subir sección" ${i?'':'disabled'}>↑</button>
              <button type="button" data-shift="1" aria-label="Bajar sección" ${i+1<names.length?'':'disabled'}>↓</button>
              <button type="button" data-remove="${i}" aria-label="Quitar sección y conservar poemas">×</button>
            </div></div>`}
          ${members.map(({p},j)=>`<div class="chapter-poem" data-row="${indices.get(p)}">
            <div class="delivery-order-row">
              <span class="grip" data-grip="row" title="Arrastrar poema">⠿</span>
              ${names.length?`<button type="button" class="delivery-order-title" data-destinations aria-expanded="${expanded===p}" aria-label="Cambiar sección de ${h(p.title)}">${h(p.title)}<span aria-hidden="true">${expanded===p?'⌃':'⌄'}</span></button>`:`<span class="delivery-order-title">${h(p.title)}</span>`}
              <div class="delivery-order-actions">
                <button type="button" data-move="-1" aria-label="Subir ${h(p.title)}" ${j?'':'disabled'}>↑</button>
                <button type="button" data-move="1" aria-label="Bajar ${h(p.title)}" ${j<members.length-1?'':'disabled'}>↓</button>
              </div>
            </div>
            ${expanded===p?`<div class="delivery-poem-config"><strong>Mover a</strong>
              ${[...names,'Sin sección'].map((n,k)=>{const to=k===names.length?-1:k;return to===i?'':`<button type="button" data-to="${to}">${h(n)}</button>`}).join('')}
            </div>`:''}</div>`).join('')||'<p class="hint">Soltá poemas acá.</p>'}
        </section>`;
      };
      showDialog('Secciones y orden',`<div id="chapters">
        <div class="chapter-create"><input maxlength="60" value="${h(draft)}" placeholder="Nueva sección" aria-label="Nueva sección"><button type="button" data-add>＋ Crear</button></div>
        <p class="hint">Arrastrá desde ⠿ o usá las flechas.${names.length?' Tocá un título para cambiarlo de sección.':''}</p>
        <div class="chapter-list">${names.map(group).join('')}${group('',-1)}</div>
        <div class="form-foot"><button type="button" data-action="close">Cancelar</button><button type="button" class="primary" data-apply>Guardar índice</button></div></div>`,true);
      const panel=dialog.querySelector('#chapters');
      panel.querySelector('.chapter-list').scrollTop=top;
      enableIndexDrag(panel,names,rows,draw);
      const add=panel.querySelector('[data-add]');
      add.previousElementSibling.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();add.click()}};
      panel.oninput=e=>{
        if(e.target.hasAttribute('data-name')){
          const i=e.target.dataset.name;
          names[i]=e.target.value;
          const target=panel.querySelector('[data-to="'+i+'"]');
          if(target)target.textContent=e.target.value;
        }else draft=e.target.value;
      };
      panel.onclick=e=>{
        const b=e.target.closest('button');
        if(!b||b.dataset.action==='close')return;
        let focus;
        if(b.hasAttribute('data-destinations')||b.hasAttribute('data-to')){
          const row=rows[b.closest('[data-row]').dataset.row];
          if(b.hasAttribute('data-to')){
            row.group=Number(b.dataset.to);expanded=null;
          }else expanded=expanded===row.p?null:row.p;
          focus=row;
        }else if(b===add){
          const name=add.previousElementSibling.value.trim();
          if(!name||names.length>=100||names.some(n=>n.trim()===name))return toast('Usá un nombre nuevo. El máximo es de 100 secciones.');
          names.push(name);draft='';expanded=null;
        }else if(b.dataset.shift){
          const from=Number(b.closest('.chapter').dataset.group);
          moveSection(names,rows,from,from+Number(b.dataset.shift));
        }else if(b.hasAttribute('data-remove')){
          const i=Number(b.dataset.remove);
          names.splice(i,1);
          for(const r of rows)if(r.group>=i)r.group=r.group===i?-1:r.group-1;
        }else if(b.dataset.move){
          const i=Number(b.closest('[data-row]').dataset.row),step=Number(b.dataset.move);
          let j=i+step;
          while(rows[j]&&rows[j].group!==rows[i].group)j+=step;
          focus=rows[i];
          if(rows[j])[rows[i],rows[j]]=[rows[j],rows[i]];
        }else if(b.hasAttribute('data-apply')){
          const labels=names.map(n=>n.trim());
          if(labels.includes('')||new Set(labels).size!==labels.length)return toast('Cada sección necesita un nombre diferente.');
          current.sections=labels.map((name,i)=>({name,ids:rows.filter(r=>r.group===i).map(r=>r.p.id)}));
          save(current,rows.map(r=>r.p.id));
          if(persist()){dialog.close();leaf=0;page='';render()}
          return;
        }
        draw();
        const target=focus?dialog.querySelector('[data-row="'+rows.indexOf(focus)+'"]'):
          b===add?dialog.querySelector('[data-group="'+(names.length-1)+'"]'):null;
        target?.scrollIntoView({block:'nearest'});
        target?.querySelector('[data-destinations]')?.focus({preventScroll:true});
      };
    }
    draw();
  }
  let leaf=0,total=1;
  function paginate(){
    const flow=document.querySelector('.paper-slot > .folio-paper:not(.old-leaf) .leaf-flow');
    if(!flow||!flow.clientWidth)return;
    const slot=flow.closest('.paper-slot');
    const reader=slot.closest('.sheet-reader');
    if(reader){
      const extra=(slot.parentElement.clientHeight-slot.offsetHeight)/2;
      reader.style.setProperty('--head-offset',Math.max(0,extra+(slot.dataset.kind==='1'?0:14))+'px');
    }
    const width=flow.clientWidth;
    if(flow.hasAttribute('data-poetry'))applyLayout(flow,current.layout);
    total=pageCount(flow);
    leaf=Math.max(0,Math.min(leaf,total-1));
    flow.style.transform='translateX(calc('+(-100*leaf)+'% - '+(leaf*(parseFloat(flow.style.columnGap)||0))+'px))';
    const index=current.rows.findIndex(q=>q.id===page);
    const where=index<0?'Índice':(index+1)+' de '+current.rows.length;
    const selected=current.rows[index];
    const old=selected&&chosen(selected).id!==latestVersion(selected).id;
    document.querySelector('#reading-counter').textContent=(old?'Anterior · ':'')+(total===1?where:where+' · '+(leaf+1)+'/'+total);
    const [prev,next]=document.querySelectorAll('.reading-steps [data-lib=folio-step]');
    prev.disabled=index<0&&leaf===0;
    next.disabled=index===current.rows.length-1&&leaf===total-1;
    const left=flow.getBoundingClientRect().left;
    for(const b of flow.querySelectorAll('button'))b.inert=Math.round((b.getBoundingClientRect().left-left)/width)!==leaf;
  }
  const resize=new ResizeObserver(paginate);
  function mount(){
    resize.disconnect();
    const paper=document.querySelector('.folio-paper');
    if(!paper)return;
    const options=document.querySelector('.reading-options');
    options.querySelector('details').ontoggle=()=>{options.scrollTop=0};
    resize.observe(paper);
    resize.observe(paper.closest('.page-frame'));
    paginate();
    document.fonts.ready.then(()=>{if(paper.isConnected)paginate()});
  }
  function typography(size,font){
    const slot=document.querySelector('.paper-slot');
    if(!slot)return;
    current.size=Math.max(14,Math.min(40,size));
    current.font=font||'mesa';
    slot.style.setProperty('--reading-size',current.size+'px');
    slot.style.setProperty('--reading-font',font==='sans'?'system-ui':font==='classic'?'Georgia':'"Mesa Serif",Georgia');
    document.querySelector('#reading-size').textContent=current.size+' px';
    paginate();save(current);if(page)remember();persist();
    document.fonts.ready.then(paginate);
  }
  function switchFolio(f){
    if(!f||f.id===current.id||moving)return;
    const forward=groups.indexOf(f)>groups.indexOf(current);
    current=f;
    return turn('',forward?1:-1,null,0,true);
  }
  let wheelTime=0,wheelDelta=0,lastWheel=0;
  document.addEventListener('wheel',e=>{
    if(!e.target.closest('.folio-paper')||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return;
    const delta=e.deltaMode===0?e.deltaY:e.deltaY*35;
    if(!delta)return;
    e.preventDefault();
    const now=performance.now(),gap=now-lastWheel;
    lastWheel=now;
    if(moving||now-wheelTime<650||(gap<105&&now-wheelTime<1150))return;
    if(gap>170||Math.sign(delta)!==Math.sign(wheelDelta))wheelDelta=0;
    wheelDelta+=delta;
    if(Math.abs(wheelDelta)<24)return;
    wheelTime=now;wheelDelta=0;
    action('step',Math.sign(delta));
  },{passive:false});
  let moving=false;
  async function turn(id,dir=1,opening=null,part=0,switching=false){
    if(moving)return;
    moving=true;
    try{
      document.querySelector('.folio-read select:focus')?.blur();
      const old=document.querySelector('.folio-paper');
      const options=document.querySelector('.reading-options');
      const expanded=options?.querySelector('details')?.open;
      const scroll=options?.scrollTop||0,top=window.scrollY;
      const menuOpen=options?.closest('aside')?.classList.contains('expanded');
      leaf=part;
      if(id!==page||opening||!id)ui.versionId='latest';
      page=id;render();
      const paper=document.querySelector('.folio-paper');
      if(!paper)return;
      if(!opening){
        const panel=document.querySelector('.reader-panel');
        panel.querySelector('details').open=!!expanded;
        if(switching&&menuOpen){
          panel.classList.add('expanded');
          panel.querySelector('[data-lib=folio-tools]').setAttribute('aria-expanded','true');
        }
        panel.querySelector('.reading-options').scrollTop=scroll;
        if(window.scrollY!==top)window.scrollTo({top,behavior:'instant'});
      }
      remember();
      if(switching){
        // The new index is interactive as soon as it has rendered.
        paper.parentElement.animate(motionPreference.matches?[{opacity:.7},{opacity:1}]:[{opacity:.7,translate:(dir*12)+'px 0'},{opacity:1,translate:'0 0'}],{duration:210,easing:'ease-out'});
        return;
      }
      if(opening)window.scrollTo({top:0,behavior:'instant'});
      if(opening)await openCover(opening,cover(current,0));
      else await turnLeaf(old,dir<0);
    }finally{moving=false}
  }
  async function action(a,value){
    if(moving)return;
    if(a==='group-format'||a==='group-order'||a==='group-open'){
      const f=groups.find(group=>group.id===value);
      if(!f)return;
      if(a==='group-format')return formatGroup(f);
      current=f;
      if(a==='group-order')return reorder();
      opened=true;page='';leaf=0;ui.tab='folios';render();return;
    }
    if(a==='workshop'){
      const trigger=document.querySelector('.reader-workshop');
      const show=trigger.getAttribute('aria-expanded')!=='true';
      trigger.setAttribute('aria-expanded',String(show));
      if(show){
        const panel=trigger.closest('aside');
        panel.classList.remove('expanded');
        panel.querySelector('[data-lib=folio-tools]').setAttribute('aria-expanded','false');
        document.querySelector('#workshop-header .brand').focus({preventScroll:true});
      }
      return;
    }
    if(a==='tools'){
      const sidebar=document.querySelector('.folio-layout aside');
      const expanded=sidebar.classList.toggle('expanded');
      const menu=sidebar.querySelector('.reading-options');
      menu.querySelector('details').open=false;
      menu.scrollTop=0;
      sidebar.querySelector('[data-lib=folio-tools]').setAttribute('aria-expanded',String(expanded));
      return;
    }
    if(a==='size')return typography(current.size+Number(value),current.font);
    if(a==='resume-page')return turn(bookmark(current)?.id||'',1,null,resumeLeaf());
    if(a==='switch')return switchFolio(groups[(groups.indexOf(current)+Number(value)+groups.length)%groups.length]);
    if(a==='group-custom')return customize(groups.find(f=>f.id===value));
    if(a==='new')return customize(null);
    if(a==='custom')return customize(current);
    if(a==='motion'){
      paused=!paused;
      updateMotion();
      return;
    }
    if(a==='cycle')return cycle(Number(value));
    if(a==='choose'&&document.querySelector('#stage.dragging'))return;
    if(a==='choose'&&value===createCover.id)return customize(null);
    if(a==='choose')current=groups.find(f=>f.id===value)||current;
    if(a==='choose'){
      const el=[...document.querySelectorAll('.vol')].find(n=>n.dataset.key===current.id)?.querySelector('.front');
      const stage=document.querySelector('.folios');
      const source={rect:el?.getBoundingClientRect(),stage,box:stage.getBoundingClientRect(),el};
      opened=true;
      return turn('',1,source,0);
    }
    if(a==='back'){opened=false;page='';render();return}
    if(a==='read'&&page===value&&!leaf)return;
    if(a==='read')return turn(value,current.rows.findIndex(p=>p.id===value)<current.rows.findIndex(p=>p.id===page)?-1:1);
    if(a==='step'){
      const nextLeaf=leaf+Number(value);
      if(nextLeaf>=0&&nextLeaf<total)return turn(page,Number(value),null,nextLeaf);
      const index=current.rows.findIndex(p=>p.id===page)+Number(value);
      if(index>=-1&&index<current.rows.length)turn(current.rows[index]?.id||'',Number(value),null,Number(value)<0?Infinity:0);
      return;
    }
    if(a==='existing'&&current.tag)return transferIndex(current);
    if(a==='transfer')return transferIndex();
    if(a==='move')return moveSheet();
    if(a==='remove-here'){
      const source=groups.find(f=>f.id===value);
      const id=ui.tab==='poems'?ui.poemId:page;
      const poem=source?.rows.find(p=>p.id===id);
      if(!poem||!source.tag)return;
      if(!detachSheet(poem,source.tag))return toast('Recargá y revisá el origen de la hoja.');
      document.querySelector('#modal').close();
      ui.detail=false;ui.detailFolio=null;
      page='';leaf=0;render();toast('Hoja retirada. El poema sigue en la biblioteca.');return;
    }
    if(a==='version'){
      const poem=current.rows.find(p=>p.id===page);
      const chosenVersion=poem?.versions.find(v=>v.id===value);
      if(!chosenVersion)return;
      document.querySelector('#modal').close();
      selectVersion(poem,value);leaf=0;render();remember();
      toast('Mostrando «'+(chosenVersion.label||`Versión ${chosenVersion.versionNumber||1}`)+'» en tus folios.');
      return;
    }
    if(a==='loose'){
      const loose=groups.find(f=>f.id==='none');
      return switchFolio(loose.rows.length?loose:groups.find(f=>f.id==='all'));
    }
    if(a==='inspect'){
      state.query='';state.tags=current.tag?[current.tag]:[];ui.tableFolio=current.id;
      ui.detailFolio=current.id==='all'?null:current.id;
      ui.grouped=current.id!=='all';
      ui.sort='index';ui.desc=false;opened=false;ui.detail=false;ui.tab='poems';render();return;
    }
    if(a==='order')return reorder();
  }
  document.addEventListener('change',e=>{
    const t=e.target;
    if(t.closest('.reading-layout')&&t.dataset.layout){
      current.layout[t.dataset.layout]=Number(t.value)||t.value;
      document.querySelector('.folio-read').style.setProperty('--ratio',current.layout.paper==='Carta'?8.5/11:210/297);
      paginate();save(current);persist();t.blur();
    }
    if(t.id==='reading-font'){typography(current.size,t.value);t.blur()}
    if(t.id==='reading-folio'){t.blur();switchFolio(groups.find(f=>f.id===t.value))}
    if(t.id==='library-version'&&opened){leaf=0;t.blur()}
    if(t.id==='folio-picker'&&!document.querySelector('#stage.dragging'))select(carousel.find(f=>f.id===t.value));
    if(t.form?.id!=='library-folio-form')return;
    if(t.name==='kind')t.form.elements.variant.innerHTML=bindings.find(b=>b.id===t.value).variants.map((s,i)=>option(String(i),s,'0')).join('');
    if(['image','background'].includes(t.name)){
      const input=t.form.elements[t.name+'Url'];
      input.hidden=input.disabled=t.value!=='url';input.required=!input.disabled;
    }
  });
  document.addEventListener('error',e=>{
    const img=e.target;
    if(img.matches?.('.folios img,.folio-bg')&&!img.dataset.fallback){
      img.dataset.fallback='true';img.src=imageSource(img.classList.contains('folio-bg')?'field':'river');
      toast('No se pudo cargar la imagen. Se muestra la predeterminada.');
    }
  },true);
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#workshop-header,.reader-workshop'))closeWorkshop();
    const options=document.querySelector('.folio-layout aside.expanded');
    if(options&&!options.contains(e.target)){options.classList.remove('expanded');options.querySelector('[data-lib=folio-tools]').setAttribute('aria-expanded','false')}
  });
  function closeWorkshop(){
    const trigger=document.querySelector('.reader-workshop[aria-expanded=true]');
    if(!trigger)return;
    trigger.setAttribute('aria-expanded','false');
    document.querySelectorAll('#workshop-header details[open]').forEach(menu=>menu.open=false);
    return document.querySelector('[data-lib=folio-tools]');
  }
  const navigate=dir=>action(opened?'step':'cycle',dir);
  document.addEventListener('keydown',e=>{
    if(!document.querySelector('.folios')||document.querySelector('dialog[open]')||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select,textarea,[contenteditable]'))return;
    if(e.key==='Escape'){
      const layout=document.querySelector('.reader-panel .reading-layout[open]');
      if(layout){layout.open=false;layout.querySelector('summary').focus();return}
      closeWorkshop()?.focus({preventScroll:true});
      document.querySelector('.reader-panel.expanded [data-lib=folio-tools]')?.click();
    }
    if(e.target.matches('.front')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.click();return}
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();navigate(e.key==='ArrowLeft'?-1:1)}
  });
  document.addEventListener('touchstart',e=>{gesture=e.touches.length===1&&e.target.closest('.folio-paper')?e.touches[0]:null},{passive:true});
  document.addEventListener('touchend',e=>{
    if(!gesture)return;
    const x=e.changedTouches[0].clientX-gesture.clientX,y=e.changedTouches[0].clientY-gesture.clientY;gesture=null;
    if(Math.abs(x)>48&&Math.abs(x)>1.6*Math.abs(y))navigate(x>0?-1:1);
  },{passive:true});
  function layoutTarget(group,poemId){
    // Preserve the effective cover when editing an implicit folio for the first time.
    const {id,name,kind,image,variant,layout,font,size}=group;
    return {folioId:id,poemId,layout:{...layout,font,size},initialItem:{id,label:name,kind,image,variant,order:[],size,font,layout}};
  }
  return {position,restore,moveSheet,transferSelection,layoutTarget,groups:()=>groups,current:()=>current===createCover?groups[0]:current,design:()=>layoutTarget(current===createCover?groups[0]:current,page),mount,refresh,html,action,submit,close(){opened=false;page=''}};
}
