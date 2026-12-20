import {readDraft,formatPoem,fingerprint} from './poem-format.js';
import {applyLayout,pageCount} from './page-design.js';
import {defaultLayout,validLayout} from './folio-model.js';

const papers={A4:[210,297],A5:[148,210],Carta:[215.9,279.4]};
const fonts={mesa:'"Mesa Serif",Georgia,serif',classic:'Georgia,serif',sans:'system-ui'};
const layoutKey='mesa.zen.layout';

export function openPageFormat(initial,context){
  const editor=document.querySelector('#workshop-editor').contentDocument;
  const source=editor.getElementById('poemInput');
  if(!source||document.querySelector('#zen[open]'))return;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(layoutKey))}catch{}
  const layout={...defaultLayout,font:'mesa',points:15,...(validLayout(saved)?saved:{}),...initial};
  if(initial)layout.points=Math.max(10,Math.min(30,Math.round(initial.size*.75)));
  const title=editor.getElementById('poemTitle');
  const originalTitle=title.value,originalText=source.value;
  const dialog=document.createElement('dialog');
  dialog.id='zen';
  dialog.setAttribute('aria-label','Dar formato al poema');
  const icon=path=>`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="${path}"/></svg>`;
  const command=(id,label,content)=>`<button data-command="${id}" title="${label}" aria-label="${label}">${content}</button>`;
  const choice=(field,value,label,content)=>`<button data-field="${field}" data-choice="${value}" aria-pressed="${layout[field]===value}" title="${label}" aria-label="${label}">${content}</button>`;
  dialog.innerHTML=`<div class="zen-bar" data-active="text">
    <div class="zen-head">
      <button id="zen-library">← Biblioteca</button>
      <div class="zen-history">${command('undo','Deshacer',icon('M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2'))}
      ${command('redo','Rehacer',icon('M15 5l6 6-6 6M21 11H10a6 6 0 0 0-6 6v2'))}</div>
      <button id="zen-exit">Ir al taller ↗</button>
    </div>
    <div class="zen-tabs" role="group" aria-label="Herramientas de edición">
      <button data-pane="text" aria-pressed="true">Texto</button>
      <button data-pane="paragraph" aria-pressed="false">Párrafo</button>
      <button data-pane="page" aria-pressed="false">Página</button>
    </div>
    <div class="zen-ribbon">
      <div class="zen-tools" role="group" aria-label="Formato del texto" data-group="text">
        <select data-layout="font" aria-label="Tipografía"><option value="mesa">Garamond</option><option value="classic">Georgia</option><option value="sans">Sans serif</option></select>
        <select data-layout="points" aria-label="Tamaño en puntos">${Array.from({length:21},(_,i)=>'<option value="'+(10+i)+'">'+(10+i)+'</option>').join('')}</select>
        ${command('bold','Negrita','<b>N</b>')}${command('italic','Cursiva','<i>C</i>')}${command('underline','Subrayado','<u>S</u>')}
        ${command('removeFormat','Quitar formato',icon('M4 5h14M11 5v14M8 19h6m2-5 6 6m0-6-6 6'))}
      </div>
      <div role="group" aria-label="Párrafo" data-group="paragraph">
        ${choice('align','left','Izquierda',icon('M3 5h18M3 10h11M3 15h18M3 20h11'))}
        ${choice('align','center','Centrado',icon('M3 5h18M7 10h10M3 15h18M7 20h10'))}
        ${choice('align','right','Derecha',icon('M3 5h18M10 10h11M3 15h18M10 20h11'))}
        <label>Interlineado<select data-layout="spacing"><option value="1.2">1,2</option><option value="1.4">1,4</option><option value="1.7">1,7</option></select></label>
      </div>
      <div role="group" aria-label="Página" data-group="page">
        <label>Papel<select data-layout="paper"><option>A4</option><option>A5</option><option>Carta</option></select></label>
        <label>Columnas<select data-layout="columns"><option>1</option><option>2</option><option>3</option></select></label>
      </div>
    </div>
  </div>
    <div class="zen-stage"><article><div class="zen-window"><div class="zen-flow"><div class="zen-heading"><input class="zen-chapter" aria-label="Nombre de sección" maxlength="60" placeholder="Sección"><h1 contenteditable="plaintext-only" role="textbox" aria-label="Título del poema"></h1></div><div class="zen-text" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Texto del poema" lang="es"></div></div></div><output></output></article></div>
    <div class="zen-footer"><button aria-label="Página anterior">←</button><span aria-live="polite"></span><button aria-label="Página siguiente">→</button></div>`;
  document.body.append(dialog);
  const get=s=>dialog.querySelector(s);
  const stage=get('.zen-stage'),sheet=get('article'),flow=get('.zen-flow'),text=get('.zen-text');
  const [prev,next]=dialog.querySelectorAll('.zen-footer button');
  const heading=get('h1'),section=get('.zen-chapter');
  section.hidden=!context.section;
  section.value=context.section||'';
  heading.textContent=title.value;
  heading.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();text.focus()}};
  heading.oninput=()=>{
    title.value=heading.textContent;
    title.dispatchEvent(new editor.defaultView.Event('input',{bubbles:true}));
    show(page);
  };
  const textKey=fingerprint(source.value);
  text.innerHTML=formatPoem(source.value,context.formats.find(f=>f.key===textKey)?.runs);
  text.onpaste=e=>{
    e.preventDefault();
    document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));
  };
  text.ondrop=e=>e.preventDefault();
  function updateTools(){
    const selection=window.getSelection();
    const active=text.contains(selection.anchorNode)&&text.contains(selection.focusNode);
    for(const b of dialog.querySelectorAll('[data-command]')){
      const cmd=b.dataset.command;
      if(cmd==='undo'||cmd==='redo')continue;
      b.disabled=!active;
      if(cmd!=='removeFormat')b.setAttribute('aria-pressed',String(active&&document.queryCommandState(cmd)));
    }
  }
  const bar=get('.zen-bar');
  bar.onmousedown=e=>{if(e.target.closest('button'))e.preventDefault()};
  bar.onclick=e=>{
    const pane=e.target.closest('[data-pane]');
    if(pane){
      bar.dataset.active=pane.dataset.pane;
      context.changed?.();
      for(const tab of bar.querySelectorAll('[data-pane]'))tab.setAttribute('aria-pressed',String(tab===pane));
      return;
    }
    const choice=e.target.closest('[data-choice]');
    if(choice){
      for(const item of choice.parentElement.querySelectorAll('[data-choice]'))item.setAttribute('aria-pressed',String(item===choice));
      setLayout(choice.dataset.field,choice.dataset.choice);
      return;
    }
    const button=e.target.closest('[data-command]');
    if(!button)return;
    document.execCommand(button.dataset.command);
    updateTools();
  };
  for(const select of dialog.querySelectorAll('select'))select.value=layout[select.dataset.layout];
  let page=0,scale=1;
  function show(index){
    const total=pageCount(flow);
    page=Math.max(0,Math.min(index,total-1));
    flow.style.transform='translateX(calc('+(-page*100)+'% - '+(page*parseFloat(flow.style.columnGap))+'px))';
    get('output').textContent=page+1;
    get('.zen-footer span').textContent=layout.paper+'   ·   '+(page+1)+' de '+total;
    prev.disabled=!page;next.disabled=page===total-1;
  }
  function fit(){
    const [w,h]=papers[layout.paper];
    sheet.style.width=w+'mm';sheet.style.height=h+'mm';
    sheet.style.padding=(w<160?16:22)+'mm';
    flow.style.fontFamily=fonts[layout.font];flow.style.fontSize=layout.points+'pt';
    applyLayout(flow,layout);
    scale=Math.min(stage.clientWidth/sheet.offsetWidth,stage.clientHeight/sheet.offsetHeight);
    sheet.style.transform='scale('+scale+')';
    show(page);
  }
  function followCaret(){
    updateTools();
    const selection=window.getSelection();
    if(!selection.rangeCount||!text.contains(selection.focusNode)||!selection.isCollapsed)return;
    const rect=selection.getRangeAt(0).getBoundingClientRect();
    if(!rect.height)return;
    const box=flow.getBoundingClientRect(),gap=parseFloat(flow.style.columnGap)*scale;
    show(Math.floor((rect.left-box.left+gap/2+0.5)/(box.width+gap)));
  }
  function sync(){
    // Keep the workshop's normal draft, analysis and version handling.
    const {value}=readDraft(text);
    if(source.value!==value){
      source.value=value;
      source.dispatchEvent(new editor.defaultView.Event('input',{bubbles:true}));
    }
    show(page);followCaret();
  }
  text.oninput=sync;
  document.addEventListener('selectionchange',followCaret);
  function setLayout(field,value){
    layout[field]=Number(value)||value;
    try{localStorage.setItem(layoutKey,JSON.stringify(layout))}catch{}
    fit();
  }
  dialog.onchange=e=>{
    if(e.target.dataset.layout)setLayout(e.target.dataset.layout,e.target.value);
  };
  prev.onclick=()=>show(page-1);next.onclick=()=>show(page+1);
  get('#zen-library').onclick=()=>dialog.close('library');
  get('#zen-exit').onclick=()=>dialog.close();
  let last=0;
  stage.onwheel=e=>{
    if(e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    if(performance.now()-last>400&&Math.abs(e.deltaY)>3){show(page+Math.sign(e.deltaY));last=performance.now()}
  };
  dialog.onkeydown=e=>{
    if(e.key==='PageDown'||e.key==='PageUp'){e.preventDefault();show(page+(e.key==='PageDown'?1:-1))}
  };
  const observer=new ResizeObserver(fit);
  dialog.onclose=()=>{
    if(dialog.returnValue==='history'){dialog.returnValue='';return;}
    document.removeEventListener('selectionchange',followCaret);
    observer.disconnect();
    const {value,runs}=readDraft(text);
    if(originalTitle!==title.value||originalText!==source.value){
      editor.defaultView.dispatchEvent(new editor.defaultView.Event('workshop:finish-layout'));
    }
    context.commit({layout,key:fingerprint(value),runs,name:section.value.trim(),editedTitle:title.value.trim()});
    dialog.remove();
    if(dialog.returnValue==='library')document.querySelector('#workshop-sidebar [data-view="library"]').click();
  };
  dialog.suspend=()=>{
    document.removeEventListener('selectionchange',followCaret);
    observer.disconnect();
    dialog.close('history');
    dialog.remove();
  };
  dialog.resume=()=>{
    document.body.append(dialog);
    document.addEventListener('selectionchange',followCaret);
    dialog.showModal();
    fit();observer.observe(stage);
  };
  dialog.showModal();context.opened?.(dialog);fit();observer.observe(stage);
  if(matchMedia('(pointer:coarse)').matches)dialog.focus({preventScroll:true});
  else text.focus({preventScroll:true});
  updateTools();
  document.fonts.ready.then(()=>{if(dialog.open)fit()});
}
