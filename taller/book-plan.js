import {sectionName} from './folio-model.js';
import {sharedVersion} from './poem-format.js';
import {escapeHtml as h,countLines} from './model.js';
import {buildDocx,printDocument,safeName,downloadFile,documentHtml} from './document-export.js';
import {sortPoemVersions} from '../poem-exports.js';

export function appendToContest(selections,entries){
  const ids=new Set(selections.map(s=>s.poemId));
  return [...selections,...entries.filter(e=>!ids.has(e.poem.id)).map(e=>({poemId:e.poem.id,versionId:e.version.id}))];
}

export function withSections(entries,section){
  let previous='';
  return entries.map(entry=>{
    const name=section(entry.poem);
    const sectionHeading=name!==previous?name:'';
    previous=name;
    return {...entry,sectionHeading};
  });
}

export function prepareBook({poems,folio,state,showDialog,persist,render}){
  const contests=state.data.contests.filter(c=>!['sent','closed'].includes(c.status));
  const entries=poems.map(poem=>({poem,version:sharedVersion(poem,state.data.preferences.folios)}));
  const section=poem=>sectionName(folio,poem.id);
  const title=folio?.tag?folio.name:'Mi poemario';
  showDialog('Preparar poemario',`<div class="book-plan">
    <div class="form-grid">
      <label>Título de la obra<input id="book-title" maxlength="120" value="${h(title)}"></label>
      <label>Destino<select id="book-target"><option value="">Impresión o descarga</option>
      ${contests.map(c=>`<option value="${h(c.id)}">Concurso · ${h(c.name)}</option>`).join('')}</select></label>
    </div>
    <div class="book-settings">
      <label>Papel<select id="book-paper"><option>A4</option><option value="Letter">Carta</option></select></label>
      <label>Distribución<select id="book-break"><option value="one-per-page">Un poema por página</option><option value="flow">Lectura continua</option></select></label>
      <label class="check"><input id="book-cover" type="checkbox" checked> Portada</label>
      ${entries.some(e=>section(e.poem))?'<label class="check"><input id="book-sections" type="checkbox" checked> Títulos de sección</label>':''}
    </div>
    <p class="hint" id="book-info"></p>
    <div id="book-rows"></div>
    <div class="book-total" aria-live="polite"></div>
    <div class="actions book-actions">
      <button data-book="preview">Vista previa</button><button data-book="docx">DOCX</button>
      <button class="primary" data-book="print">Imprimir / PDF</button>
      <button class="primary" data-book="contest" hidden>Preparar entrega →</button>
    </div>
    <p role="alert"></p><iframe hidden title="Vista de impresión" sandbox></iframe>
  </div>`,true);
  const root=document.querySelector('.book-plan'),get=s=>root.querySelector(s);
  const contest=()=>contests.find(c=>c.id===get('#book-target').value);
  const info=get('#book-info'),preview=get('iframe'),alert=get('[role=alert]');
  function draw(){
    const c=contest();
    const used=new Set(c?.selections.map(s=>s.poemId));
    const duplicates=entries.filter(e=>used.has(e.poem.id)).length;
    get('.book-settings').hidden=!!c;
    get('#book-title').disabled=!!c;
    get('#book-rows').innerHTML=entries.map(({poem,version},index)=>`
      <div class="book-row" data-entry="${index}">
        <span>${index+1}</span><div><strong>${h(poem.title)}</strong>
        <small>${section(poem)?h(section(poem))+' · ':''}${countLines(version.poemText).verses} versos</small></div>
        ${used.has(poem.id)?'<span>Ya incluido</span>':`<select aria-label="Versión de ${h(poem.title)}">
        ${sortPoemVersions(poem.versions).reverse().map(v=>`<option value="${h(v.id)}" ${v.id===version.id?'selected':''}>${h(v.label||'Versión '+v.versionNumber)} · ${new Date(v.savedAt).toLocaleDateString('es-UY')}</option>`).join('')}</select>`}
        <button data-move="-1" aria-label="Subir ${h(poem.title)}" ${index?'':'disabled'}>↑</button>
        <button data-move="1" aria-label="Bajar ${h(poem.title)}" ${index===entries.length-1?'disabled':''}>↓</button>
      </div>`).join('');
    for(const b of root.querySelectorAll('[data-book]'))b.hidden=(b.dataset.book==='contest')!==!!c;
    info.textContent=c?'Se agregarán '+(entries.length-duplicates)+' poemas al final. Se mantienen el título, las versiones y el orden de la entrega existente. Podés revisar las bases antes de exportar.':
      'Elegí una versión por poema. Las flechas cambian el orden de esta copia. La impresión usa un diseño editorial en Georgia de 12 puntos.'+(!contests.length?' Para preparar una entrega, creá un concurso en la sección Concursos.':'');
    const active=entries.filter(e=>!used.has(e.poem.id));
    const verses=active.reduce((n,e)=>n+countLines(e.version.poemText).verses,0);
    const poemsLabel=active.length===1?(c?'poema nuevo':'poema'):(c?'poemas nuevos':'poemas');
    get('.book-total').textContent=active.length+' '+poemsLabel+' · '+verses+(verses===1?' verso':' versos');
    preview.hidden=true;
  }
  function profile(){
    return {name:'Poemario',profile:{font:'Georgia',size:12,lineSpacing:1.5,margin:2.5,
      paper:get('#book-paper').value,cover:get('#book-cover').checked,coverPosition:'middle',coverPseudonym:false,pseudonym:'',
      workTitle:get('#book-title').value.trim()||title,pageLayout:get('#book-break').value,
      numbered:true,quoteItalic:true}};
  }
  root.oninput=()=>{preview.hidden=true};
  root.onchange=e=>{
    const row=e.target.closest('[data-entry]');
    if(row){
      const entry=entries[row.dataset.entry];
      entry.version=entry.poem.versions.find(v=>v.id===e.target.value)||entry.version;
    }
    if(row||e.target.id==='book-target')draw();
  };
  root.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    alert.textContent='';
    if(b.dataset.move){
      const index=Number(b.closest('[data-entry]').dataset.entry);
      entries.splice(index+Number(b.dataset.move),0,...entries.splice(index,1));
      draw();return;
    }
    try{
      const book=profile();
      const output=get('#book-sections')?.checked?withSections(entries,section):entries;
      switch(b.dataset.book){
        case 'contest':{
          const c=contest(),previous=c.selections;
          c.selections=appendToContest(previous,entries);
          if(!persist()){c.selections=previous;throw Error('No se pudo guardar la selección.')}
          root.closest('dialog').close();
          state.contestId=c.id;state.view='export';state.preview='poem';state.expandedDeliveryPoemId='';
          render();window.scrollTo(0,0);break;
        }
        case 'preview':
          preview.srcdoc=documentHtml(book,output).replace('</head>',`<style>
            html{background:#e7e5df;padding:14px}
            body{max-width:790px;margin:auto}
            .cover,.poem-sheet{background:white;box-shadow:0 2px 8px #0002;margin:0 auto 18px;padding:10%;box-sizing:border-box;min-height:70vh}
            .cover{display:grid;place-content:center}
            .poem-sheet:not(.first):not(.page-break){margin-top:-18px}
          </style></head>`);preview.hidden=false;
          preview.scrollIntoView({block:'nearest'});break;
        case 'docx':
          downloadFile(safeName(book.profile.workTitle)+'.docx',buildDocx(book,output));break;
        case 'print':printDocument(book,output);break;
      }
    }catch(error){alert.textContent=error.message}
  };
  draw();
}
