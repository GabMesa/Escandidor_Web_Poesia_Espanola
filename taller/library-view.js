import {renameError} from '../poem-identity.js';
import {restorePoemLinks,splitPoemFolios,togglePoemFolio} from './folio-model.js';
import {sharedVersion,chooseSharedVersion} from './poem-format.js';
import {prepareBook} from './book-plan.js';
import {enableLibrarySelect} from './library-select.js';
import {createFolios,folioThumbnail} from './folios.js';
import { poemStorage } from '../poem-storage.js';
import {TRASH_MAX_BYTES,TRASH_MAX_COPIES,trashEntryBytes} from '../trash-policy.js';
import {renderVersionSelectOptions} from '../poem-version-selection.js';
import {sortPoemsByLastUpdate} from '../poem-library-order.js';
import {showPoemColorPicker} from '../poem-color-picker.js';
import {escapeHtml as h,latestVersion,countLines,poemBlocks} from './model.js';
import {buildHistoryMarkdown,sortPoemVersions} from '../poem-exports.js';
import {compressPoemVersions} from '../poem-compression.js';
import {downloadFile,safeName,buildDocx,printDocument} from './document-export.js';
import {tagCatalog} from './tag-library.js';
import {downloadLibraryPdf} from './library-pdf.js';
import {createPoemImportDialog} from './poem-import-dialog.js';
const versionKey=(poemId,versionId)=>JSON.stringify([poemId,String(versionId)]);
const label=v=>v.label||`Versión ${v.versionNumber||1}`;
const date=v=>v.savedAt?new Date(v.savedAt).toLocaleDateString('es-UY',{day:'numeric',month:'short'}):'Sin fecha';
export function createLibrary({state,allPoems,persist,showDialog,toast,command,openEditor,render,changed,backTo,resume}){
  enableLibrarySelect();
  const importer=createPoemImportDialog({allPoems,showDialog,command,render,toast});

  const ui=state.library;
  if(new URLSearchParams(location.search).get('modo')==='tabla')ui.tab='poems';
  ui.checkedVersions??=[];
  function checkedVersions(){return allPoems().flatMap(poem=>poem.versions.filter(version=>ui.checkedVersions.includes(versionKey(poem.id,version.id))).map(version=>({poem,version})));}
  function selected(){return allPoems().find(p=>p.id===ui.poemId);}
  const activeVersion=p=>sharedVersion(p,state.data.preferences.folios);
  // Traversal previews the historical choice without rewriting shared preferences.
  let preview;
  function chosen(p){
    if(preview?.poem===p.id)return p.versions.find(v=>v.id===preview.version)||activeVersion(p);
    // Search may preview an older match without changing the shared selection.
    if(ui.tab==='poems'&&state.query.trim()&&ui.poemId===p.id&&ui.versionId!=='latest'){
      return p.versions.find(v=>v.id===ui.versionId)||activeVersion(p);
    }
    return activeVersion(p);
  }
  function selectVersion(p,id){
    preview=null;
    const prefs=state.data.preferences.folios??={background:'field',items:[]};
    const previous=prefs.versionChoices;
    chooseSharedVersion(p,id,prefs);
    if(!persist())prefs.versionChoices=previous;
    ui.versionId='latest';
  }
  const folios=createFolios({state,persist,render,showDialog,toast,chosen,selectVersion,changed,
    confirmTrash:poems=>confirm('delete-poems',poems)});
  function trashEntries(){
    let native={};try{native=JSON.parse(poemStorage.getItem('escandador.poemMemory.v1')||'{}').trash||{};}catch{}
    return [...(state.data.libraryTrash||[]).map((g,i)=>({...g,demo:true,index:i})),...Object.entries(native).flatMap(([title,groups])=>(groups||[]).map((g,i)=>({...g,title,index:i,demo:false})))];
  }
  let tableRows=[],activeFolio;
  ui.grouped=new URLSearchParams(location.search).get('agrupar')==='folios';
  const expanded=new Map();
  const filteredExpansion=new Map();
  function groupedList(scope){
    const matches=new Map(tableRows.map(row=>[row.poem.id,row]));
    const groups=folios.groups().filter(f=>f.id!=='all'&&(scope==='all'||scope===f.id)&&(!state.tags.length||state.tags.includes(f.tag)));
    const content=groups.map(f=>{
      return renderGroup(f);
    });
    // Archived-only poems still belong in Todos, never in Sin folio.
    if(scope==='all'&&!state.tags.length&&!groups.some(f=>f.id==='all')&&
       tableRows.some(({poem})=>poem.tags.length&&!groups.some(f=>poem.tags.includes(f.tag)))){
      content.unshift(renderGroup(folios.groups().find(f=>f.id==='all')));
    }
    const html=content.join('');
    return html?`<section class="library-list grouped-list" aria-label="Poemas por folio">${html}</section>`:renderTable([]);

    function renderGroup(f){
      const rows=[];
      f.rows.forEach((p,index)=>{
        const row=matches.get(p.id);
        if(row)rows.push({...row,index,section:f.sections[f.sectionOf.get(p.id)]?.name});
      });
      if(!rows.length&&(ui.searchTerm||state.tags.length>1))return '';
      if(ui.sort==='index'){if(ui.desc)rows.reverse()}
      else rows.sort(compareRows);
      const open=(ui.searchTerm||scope!=='all'||state.tags.length)?(filteredExpansion.get(f.id)??true):expanded.get(f.id);
      return `<details class="table-folder" data-group="${h(f.id)}" ${open?'open':''}>
        <summary>${icon('m8 5 7 7-7 7')}${folioThumbnail(f)}<strong>${h(f.name)}</strong><span>${amount(rows.length,'poema','poemas')}</span></summary>
        <div class="folder-tools">
          <button data-lib="folio-group-open" data-value="${h(f.id)}">Ver folio</button>
          <button data-lib="folio-group-format" data-value="${h(f.id)}">Formato de todo el folio</button>
          <button data-lib="folio-group-order" data-value="${h(f.id)}">Secciones y orden</button>
          <button data-lib="folio-group-custom" data-value="${h(f.id)}">Portada</button>
        </div>
        ${rows.length?renderTable(rows,f):'<p class="empty">Todavía no hay poemas en este folio.</p>'}
      </details>`;
    }
  }
  const fields=[['index','Orden del folio'],['title','Título'],['verses','Versos'],['versions','Versiones'],['date','Fecha']];
  const icon=path=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const amount=(n,one,many)=>n+' '+(n===1?one:many);
  const compareRows=(a,b)=>(ui.desc?-1:1)*(ui.sort==='title'?a.title.localeCompare(b.title,'es',{numeric:true}):a[ui.sort]-b[ui.sort]);
  function renderTable(rows,group){
    const heads=fields.map(([key,name])=>`<th scope="col" aria-sort="${ui.sort===key?(ui.desc?'descending':'ascending'):'none'}">
      <button data-lib="sort" data-field="${key}" title="Ordenar por ${name.toLowerCase()}">${key==='index'?'N.º':key==='title'?'Poema':name}${ui.sort===key?(ui.desc?' ↓':' ↑'):''}</button></th>`).join('');
    const items=rows.map(({poem:p,index,verses,versions,latest,section})=>{
      const color=p.displayColor||p.color||ui.settings.colors?.[p.title]||'#205EA6';
      const highlighted=p.id===ui.poemId&&(!group||group.id===ui.detailFolio);
      const meta=section||p.tags.join(' · ')||'Sin folio';
      return `<tr class="library-row ${highlighted?'selected':''}" style="--row-color:${/^#[\da-f]{6}$/i.test(color)?color:'#205EA6'}">
        <td><label><input type="checkbox" aria-label="Seleccionar ${h(p.title)}" data-check-poem="${h(p.id)}" ${state.checked.includes(p.id)?'checked':''}></label></td>
        <td>${index+1}</td>
        <td><button class="library-row-main" data-lib="select" data-id="${h(p.id)}" aria-pressed="${highlighted}">
          <span class="library-row-title">${h(p.title)}</span>
          <small class="wide-meta">${h(meta)}</small>
          <small class="phone-meta">${amount(verses,'verso','versos')} · ${amount(versions,'versión','versiones')}${section?' · '+h(section):''}</small>
        </button></td>
        <td>${verses}</td><td>${versions}</td><td>${date(latest)}</td>
        <td><button data-lib="edit-row" data-id="${h(p.id)}" class="library-row-open" title="Abrir en el taller" aria-label="Abrir ${h(p.title)} en el taller">${icon('M14 5l5 5 M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z M13 21h8')}</button></td>
      </tr>`;
    }).join('');
    const table=`<table class="poem-table">
      <thead><tr><th><label><input type="checkbox" aria-label="Seleccionar visibles" data-lib-all ${rows.length&&rows.every(r=>state.checked.includes(r.poem.id))?'checked':''}></label></th>${heads}<th aria-label="Taller"></th></tr></thead><tbody>${items}</tbody></table>`;
    if(group)return table;
    return `<section class="library-list" aria-label="Poemas de la biblioteca">${table}
      ${items?'':`<div class="empty">${allPoems().length?'No hay coincidencias. <button data-lib="reset-search">Ver todos</button>':'Todavía no tenés poemas. <button data-action="new-poem">Crear poema</button>'}</div>`}</section>`;
  }
  function tableTools(scope){
    const count=tableRows.length,marked=state.checked.length;
    const filter=scope==='none'?'Sin folio':state.tags.length===1?activeFolio.name:state.tags.length?state.tags.length+' folios':'Filtros';
    return `<div class="table-scope" role="group" aria-label="Agrupar poemas">
      <button data-lib="grouping" data-mode="all" aria-pressed="${!ui.grouped}">Todos los poemas</button>
      <button data-lib="grouping" data-mode="folders" aria-pressed="${ui.grouped}">Por folio</button>
    </div><div class="catalog-search">
      <label>${icon('M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0m-2 6 6 6')}<input id="poem-search" type="search" aria-label="Buscar poemas" placeholder="Buscar título o verso" value="${h(state.query)}"></label>
      <button data-lib="filters" aria-pressed="${!!state.tags.length||scope==='none'}">${icon('M3 7h8m4 0h6M3 17h3m4 0h11M11 4v6M8 14v6')}<span>${h(filter)}</span></button>
      <button data-lib="book" ${!marked&&!count?'disabled':''}>Preparar poemario</button>
    </div>
    <div class="table-status">
      ${marked||ui.selecting?`<button data-lib="clear-checks">Cancelar</button>
      <strong>${amount(marked,'marcado','marcados')}</strong>
      <button class="primary" data-lib="selection-menu" ${marked?'':'disabled'}>Acciones de selección</button>`:
      `${ui.grouped?'<button class="create-folder" data-lib="folio-new">＋ Crear folio</button>':`<span>${amount(count,'poema','poemas')}</span>`}
      <button data-lib="sort-menu">${icon('M5 19V5L2 8m3-3 3 3M12 6h10M12 12h7M12 18h4')}Ordenar</button>
      <button data-lib="start-checks">Seleccionar</button>`}
    </div>`;
  }
  function tableDetail(p,v){
    if(!p)return '';
    const source=tableSource(p);
    const {inFolios,outFolios}=splitPoemFolios(folios.groups(),p);
    return `<section class="library-inspector" aria-label="Poema y versiones">
      <div class="preview-heading">
        <button data-lib="back-list">← Tabla</button>
        <button data-lib="jump-history" aria-controls="table-history">Historial · ${amount(p.versions.length,'versión','versiones')} ↓</button>
        <button data-lib="poem-menu" aria-label="Opciones del poema">•••</button>
      </div>
      ${state.checked.length?'<small class="detail-scope">Acciones solo para este poema</small>':''}
      <h2>${h(p.title)}</h2>
      <div class="preview-actions">
        <select aria-label="Versión del poema" id="library-version">${renderVersionSelectOptions(p.versions,v.id,ver=>label(ver)+' · '+date(ver))}</select>
        <button class="primary" data-lib="open-version">Ir al taller ↗</button>
      </div>
      <div class="poem-tools">
        <button data-lib="table-move">${icon('M3 9V5h7l2 2h9v13H3v-4 M2 12h12m-4-4 4 4-4 4')}${source.tag?'Mover o agregar a folio':'Agregar a folio'}</button>
        <button data-lib="sheet-delete">${icon('M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7')}Quitar o eliminar</button>
      </div>
      <div class="library-poem-preview">${poemBlocks(v.poemText).map(b=>b.type==='quote'?`<blockquote>${h(b.lines.join('\n'))}</blockquote>`:`<div class="verse">${h(b.lines[0])||'&nbsp;'}</div>`).join('')}</div>
      <div class="preview-tags">
        <span>${inFolios.length?`Folios · ${inFolios.length}`:'Sin folio'}</span>
        <button data-action="poem-notes" data-id="${h(p.id)}">Notas</button><button data-lib="format-version">Formato del poema</button>
      </div>
      <div class="folio-membership" aria-label="Folios de este poema">
        <div class="folio-bucket" data-bucket="in">
          <small>En estos folios</small>
          <div class="folio-chips">
            ${inFolios.length?inFolios.map(f=>`<button type="button" class="folio-chip in-folio${f.id===source.id?' current-folio':''}" data-lib="toggle-folio" data-folio="${h(f.tag)}" aria-pressed="true" title="Quitar de «${h(f.name)}»">${folioThumbnail(f)}<span class="chip-name">${h(f.name)}</span><span class="chip-mark" aria-hidden="true">✓</span></button>`).join('')
              :'<p class="folio-empty">Todavía no está en ningún folio.</p>'}
          </div>
        </div>
        <div class="folio-bucket" data-bucket="out">
          <small>No está en</small>
          <div class="folio-chips">
            ${outFolios.map(f=>`<button type="button" class="folio-chip out-folio" data-lib="toggle-folio" data-folio="${h(f.tag)}" aria-pressed="false" title="Agregar a «${h(f.name)}»">${folioThumbnail(f)}<span class="chip-name">${h(f.name)}</span><span class="chip-mark" aria-hidden="true">＋</span></button>`).join('')}
            <button type="button" class="folio-chip add-folio" data-lib="choose-targets" title="Elegir varios destinos o crear un folio">＋ Destinos y nuevo folio</button>
          </div>
        </div>
        <p class="shared-note">Tocá un folio para sumar o quitar el poema sin borrarlo.${inFolios.length>1?' El texto y la versión se comparten en todos los folios.':''}</p>
      </div>
      <details class="catalog-history" id="table-history"><summary>Historial de versiones · ${p.versions.length}</summary>
        <label class="check"><input type="checkbox" data-check-all-versions ${p.versions.every(v=>ui.checkedVersions.includes(versionKey(p.id,v.id)))?'checked':''}>Marcar todas las de este poema</label>
        ${ui.checkedVersions.length?`<div class="actions"><span>${ui.checkedVersions.length} en la biblioteca</span>
          <button data-lib="export-versions">Descargar marcadas</button><button data-lib="delete-versions">Borrar marcadas</button></div>`:''}
        ${sortPoemVersions(p.versions).reverse().map(ver=>`<div class="library-version-row">
          <input type="checkbox" data-check-version="${h(versionKey(p.id,ver.id))}" aria-label="Seleccionar ${h(label(ver))}" ${ui.checkedVersions.includes(versionKey(p.id,ver.id))?'checked':''}>
          <button data-lib="show-version" data-version="${h(ver.id)}" aria-pressed="${ver.id===v.id}"><strong>${h(label(ver))}</strong>
          <span>${date(ver)} · ${ver.kind==='autosave'?'Borrador':'Guardada'}${v.id===ver.id?' · En pantalla':''}</span></button>
          <button data-lib="version-menu" data-version="${h(ver.id)}" aria-label="Opciones de ${h(label(ver))}">•••</button>
        </div>`).join('')}
        <div class="actions"><button data-lib="export-poem">Descargar historial</button><button data-lib="compress-one">Comprimir</button></div>
      </details></section>`;
  }
  function renderHtml(){
    if(ui.tab==='poems'&&ui.revealGroup&&ui.grouped){
      state.query='';state.tags=[];ui.tableFolio=null;
      expanded.set(ui.revealGroup,true);
    }
    const poems=sortPoemsByLastUpdate(allPoems()),allTags=tagCatalog(state.data,poems),q=state.query.trim().toLocaleLowerCase('es');
    folios.refresh(allTags,poems);
    const visible=new Set(folios.groups().map(f=>f.id));
    state.tags=state.tags.filter(tag=>visible.has('tag:'+tag));
    if(!visible.has(ui.tableFolio))ui.tableFolio=null;
    if(!visible.has(ui.detailFolio))ui.detailFolio=null;
    const validVersionKeys=new Set(poems.flatMap(p=>p.versions.map(v=>versionKey(p.id,v.id))));ui.checkedVersions=ui.checkedVersions.filter(key=>validVersionKeys.has(key));
    ui.sort??='index';
    const filterKey=JSON.stringify([state.tags,state.tagMode,state.query,ui.tableFolio,ui.sort,ui.desc]);
    if(filterKey!==ui.filterKey){filteredExpansion.clear();ui.tableScroll=0;ui.tableLeft=0;ui.filterKey=filterKey}
    const scope=state.tags.length===1?'tag:'+state.tags[0]:(!state.tags.length&&ui.tableFolio==='none'?'none':'all');
    activeFolio=folios.groups().find(f=>f.id===scope)||folios.groups().find(f=>f.id==='all');
    const matches=(p,v)=>(p.title+' '+label(v)+' '+v.poemText).toLocaleLowerCase('es').includes(q);
    const filtered=activeFolio.rows.filter(p=>(!q||p.versions.some(v=>matches(p,v)))&&(!state.tags.length||(state.tagMode==='all'?state.tags.every(t=>p.tags.includes(t)):state.tags.some(t=>p.tags.includes(t)))));
    if(ui.tab==='poems'){
      const order=new Map(activeFolio.rows.map((p,i)=>[p.id,i]));
      const rows=filtered.map(poem=>{
        const latest=activeVersion(poem);
        const section=activeFolio.sections[activeFolio.sectionOf.get(poem.id)]?.name;
        return {poem,index:order.get(poem.id),section,title:poem.title,verses:countLines(latest.poemText).verses,
          versions:poem.versions.length,date:Date.parse(latest.savedAt)||0,latest};
      });
      rows.sort(compareRows);
      tableRows=rows;
    }
    state.checked=state.checked.filter(id=>poems.some(p=>p.id===id));
    if(ui.tab!=='folios'&&!filtered.some(p=>p.id===ui.poemId)){ui.detailFolio=null;ui.detail=false;ui.historyId=null;ui.poemId=filtered[0]?.id||'';ui.versionId='latest';}
    const p=selected();
    if(preview?.poem!==p?.id||ui.searchTerm!==q)preview=null;
    if(ui.tab==='poems'&&p&&q&&(ui.searchTerm!==q||ui.searchPoem!==p.id)){
      const active=activeVersion(p);
      const match=matches(p,active)?active:sortPoemVersions(p.versions).reverse().find(v=>matches(p,v));
      ui.versionId=match?.id||'latest';
    }else if(ui.searchTerm&&!q)ui.versionId='latest';
    ui.searchTerm=q;ui.searchPoem=p?.id;
    const v=p&&chosen(p),trash=trashEntries();
    const views=[
      ['folios','Folios','M3 4h6l2 3h10v13H3z M3 10h18'],
      ['poems','Tabla','M3 4h18v16H3z M3 9h18 M3 14h18 M9 9v11'],
      ['format','Formato','M4 8V4h16v4 M12 4v16 M8 20h8']
    ];
    return `<header class="catalog-head">
      <h1>Biblioteca</h1>
      <nav aria-label="Vistas de biblioteca">${views.map(([id,name,path])=>`<button data-lib="tab" data-tab="${id}" aria-pressed="${ui.tab===id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${name}</button>`).join('')}</nav>
      <button type="button" class="library-classic-switch" data-action="switch-library-ui" data-library-ui="classic" title="Volver a la Biblioteca clásica">Vista clásica</button>
      <details class="catalog-menu"><summary>＋ Nuevo</summary><div>
        <button data-action="new-poem">Nuevo poema</button>
        <button data-lib="folio-new">Nuevo folio</button>
        <button data-lib="import">Importar Markdown</button>
      </div></details>
      <details class="catalog-menu"><summary aria-label="Opciones de biblioteca">${icon('M4 12h.1M12 12h.1M20 12h.1')}</summary><div>
        ${ui.tab==='poems'?'<button data-lib="book" class="phone-book">Preparar poemario</button>':''}
        <button data-action="manage-tags">Gestionar folios</button>
        <button data-lib="settings">Preferencias</button>
        <button data-lib="tab" data-tab="trash">Papelera · ${trash.length}</button>
        <button type="button" data-action="switch-library-ui" data-library-ui="classic">Volver a la biblioteca clásica</button>
        <button class="catalog-links" data-lib="resources">Comunidad y recursos</button>
      </div></details>
    </header>`+
    (ui.tab==='format'?`<div class="format-picker"><h2>Formato del poema</h2><p>Elegí un poema para ajustar el título, el texto y la página.</p>
      <input id="poem-search" type="search" placeholder="Buscar un poema…" aria-label="Buscar un poema" value="${h(state.query)}">
      ${poems.filter(p=>p.title.toLocaleLowerCase('es').includes(q)).map(p=>`<button data-lib="format-poem" data-id="${h(p.id)}"><strong>${h(p.title)}</strong><small>${amount(countLines(activeVersion(p).poemText).verses,'verso','versos')}</small>›</button>`).join('')||(q?'<p>Sin coincidencias. <button data-lib=clear-format>Limpiar búsqueda</button></p>':'<p>Guardá un poema para darle formato.</p>')}
    </div>`:
ui.tab==='folios'?folios.html():ui.tab==='trash'?renderTrash(trash):
    `<div class="catalog-table ${ui.detail&&p?'reading-detail':''} ${ui.selecting||state.checked.length?'selecting':''}">
      ${tableTools(scope)}
      <div class="library-split">${ui.grouped?groupedList(scope):renderTable(tableRows)}${ui.grouped&&!ui.detailFolio?'':tableDetail(p,v)}</div>
    </div>`);
  }
  let restoring=false,trashKeys=[];
  const trashKey=g=>JSON.stringify([g.demo,g.id,g.poemKey,g.title,g.deletedAt,g.versions.map(v=>v.id)]);
  async function restoreEntry(g){
    if(g.demo){let p=state.data.poems.find(p=>p.id===g.poemId);if(!p){p={id:g.poemId,title:g.title,tags:g.tags||[],color:g.color,font:g.font,demo:true,versions:[]};state.data.poems.push(p);}const ids=new Set(p.versions.map(v=>v.id));p.versions.push(...g.versions.filter(v=>!ids.has(v.id)));state.data.libraryTrash.splice(g.index,1);}
    else {
      const {restoredPoemId,restoredVersions}=await command({action:'restore',title:g.title,groupIndex:g.index,trashId:g.id});
      const versionIds=new Set(g.versions.map(v=>String(v.id)));
      const cloudId=g.poemId||g.versions[0]?.sourcePoemId;
      const source=cloudId?'poem:'+cloudId:g.poemKey?'local:'+g.poemKey:null;
      const recovery=(state.data.libraryRecovery||[]).find(r=>r.poemId===source||
        (r.title===g.title&&r.versionIds.some(id=>versionIds.has(id))));
      const actual=allPoems().find(p=>p.id===restoredPoemId||'local:'+p.sourceKey===restoredPoemId);
      if(!actual)throw Error('No se pudo comprobar la restauración. Actualizá la biblioteca.');
      restorePoemLinks(state.data,recovery?.poemId||source,actual.id,recovery?.tags,restoredVersions);
      if(recovery)state.data.libraryRecovery=state.data.libraryRecovery.filter(r=>r!==recovery);
    }
  }
  function renderTrash(entries){
    trashKeys=entries.map(trashKey);
    const used=entries.filter(g=>!g.demo);
    const bytes=used.reduce((total,{demo,index,...group})=>total+trashEntryBytes(group),0);
    return `<section class="panel library-trash">
      <div class="row"><h2>Papelera</h2><button data-lib="empty-trash" ${entries.length&&!restoring?'':'disabled'}>Vaciar papelera</button></div>
      <p class="muted">${used.length} de ${TRASH_MAX_COPIES} copias locales · ${Math.ceil(bytes/1024)} de ${TRASH_MAX_BYTES/1024} KB</p>
      <label class="check"><input id="library-cleanup" type="checkbox" ${ui.settings.autoCleanup!==false?'checked':''}>Limpieza automática después de 30 días</label>
      ${entries.length?`<div class="trash-tools">
        <label class="check"><input type="checkbox" data-trash-all>Seleccionar todo</label>
        <button class="primary" data-lib="restore-selection" disabled>Restaurar selección</button>
      </div>`:''}
      ${entries.map((g,i)=>`<div class="library-trash-row">
        <label class="check"><input type="checkbox" data-trash-choice="${i}" aria-label="Seleccionar ${h(g.title)}">
        <span><strong>${h(g.title)}</strong><small>${amount(g.versions.length,'versión','versiones')} · ${new Date(g.deletedAt).toLocaleString('es-UY')}${g.demo?' · Ejemplo':''}</small></span></label>
        <button data-lib="restore" data-index="${i}" ${restoring?'disabled':''}>Restaurar</button></div>`).join('')||'<div class="empty">La papelera está vacía.</div>'}</section>`;
  }
  function updateTrashSelection(target){
    const panel=target.closest('.library-trash'),all=panel.querySelector('[data-trash-all]');
    const boxes=[...panel.querySelectorAll('[data-trash-choice]')];
    if(target===all)boxes.forEach(box=>box.checked=all.checked);
    const n=boxes.filter(box=>box.checked).length;
    all.checked=n===boxes.length;
    all.indeterminate=n>0&&!all.checked;
    const button=panel.querySelector('[data-lib=restore-selection]');
    button.disabled=!n;
    button.textContent=n?'Restaurar '+amount(n,'copia','copias'):'Restaurar selección';
  }
  function samplePoem(p){return state.data.poems.find(d=>d.id===p.id&&!d.linkedLocalId);}
  function addTrash(p,versions,whole=false){state.data.libraryTrash??=[];state.data.libraryTrash.unshift({id:crypto.randomUUID(),poemId:p.id,title:p.title,tags:[...p.tags],versions:structuredClone(versions),color:p.color,font:p.font,whole,deletedAt:new Date().toISOString()});}
  async function mutate(action,poems=[],extra={}){
    const locals=poems.filter(p=>p.local),demos=poems.filter(p=>!p.local);
    if(locals.length||!poems.length){
      const nativeExtra=action==='delete-versions'?{...extra,entries:extra.entries.filter(e=>locals.some(p=>p.id===e.poemId)).map(e=>({poemKey:locals.find(p=>p.id===e.poemId).sourceKey,versionId:e.versionId}))}:extra;
      const {trashRisk}=await command({action,poemKeys:locals.map(p=>p.sourceKey),poemKey:locals[0]?.sourceKey,...nativeExtra,protectTrash:true});
      if(trashRisk){
        ui.confirmation=null;
        showDialog('No hay espacio en la papelera',`<p>No se modificó ningún poema. La operación dejaría ${amount(trashRisk.count,'copia','copias')} (${Math.ceil(trashRisk.bytes/1024)} KB) y se perderían datos.</p>
          <p>El límite es de ${TRASH_MAX_COPIES} copias y ${TRASH_MAX_BYTES/1024} KB. Restaurá copias o elegí menos poemas.</p>
          <p class="hint">Podés descargar los textos y versiones de la selección y de la papelera en Markdown.</p>
          <div class="form-foot"><button data-action="close">Cancelar</button><button data-lib="review-trash">Ver papelera</button><button class="primary" data-backup>Descargar respaldo</button></div>`);
        document.querySelector('#modal [data-backup]').onclick=()=>{
          const entries=[...poems,...trashEntries()].flatMap((p,i)=>p.versions.map(version=>({poemKey:i,title:p.title,version})));
          downloadFile('respaldo-biblioteca.md',buildHistoryMarkdown(entries),'text/markdown;charset=utf-8');
        };
        return false;
      }
    }
    if(['delete-poems','delete-version','delete-versions','compress'].includes(action)){
      state.data.libraryRecovery??=[];
      for(const p of locals){state.data.libraryRecovery=state.data.libraryRecovery.filter(r=>r.poemId!==p.id);state.data.libraryRecovery.push({poemId:p.id,title:p.title,tags:[...p.tags],versionIds:p.versions.map(v=>v.id)});}
    }
    for(const p of demos){const d=samplePoem(p);if(!d)continue;
      if(action==='rename-poem')d.title=extra.value;
      if(action==='rename-version'){const v=d.versions.find(v=>v.id===extra.versionId);if(v)v.label=extra.value;}
      if(action==='color')d.color=extra.value;
      if(action==='reset-color')delete d.color;
      if(action==='font')d.font=extra.value;
      if(action==='delete-poems'){addTrash(d,d.versions,true);state.data.poems=state.data.poems.filter(p=>p.id!==d.id);}
      if(action==='delete-version'){const v=d.versions.find(v=>v.id===extra.versionId);if(v){addTrash(d,[v],d.versions.length===1);d.versions=d.versions.filter(v=>v.id!==extra.versionId);if(!d.versions.length)state.data.poems=state.data.poems.filter(p=>p.id!==d.id);}}
      if(action==='delete-versions'){const ids=new Set(extra.entries.filter(e=>e.poemId===p.id).map(e=>e.versionId)),removed=d.versions.filter(v=>ids.has(v.id));if(removed.length){addTrash(d,removed,removed.length===d.versions.length);d.versions=d.versions.filter(v=>!ids.has(v.id));if(!d.versions.length)state.data.poems=state.data.poems.filter(p=>p.id!==d.id);}}
      if(action==='compress'){const result=compressPoemVersions(d.versions);d.versions=result.retained;if(result.removed.length)addTrash(d,result.removed);}
    }
    persist();render();return true;
  }
  function confirm(action,poems,extra={},permanent=false){
    ui.confirmation={action,poems:poems.map(p=>p.id),extra};
    const count=poems.length;
    if(!permanent&&!count){ui.confirmation=null;return;}
    let message;
    if(permanent){
      message=`Vas a eliminar definitivamente ${amount(trashEntries().length,'elemento','elementos')} de la papelera. Esta acción no se puede deshacer.`;
    }else if(action==='delete-poems'&&count>1){
      const titles=poems.slice(0,4).map(p=>'«'+h(p.title)+'»').join(', ');
      message=`Vas a sacar <strong>${count} poemas</strong> de la biblioteca y de todos sus folios, con todas sus versiones. Las entregas registradas conservarán su texto.</p>
        <p>${titles}${count>4?' y '+(count-4)+' más':''}</p>
        <p>La papelera local admite hasta ${TRASH_MAX_COPIES} copias y ${TRASH_MAX_BYTES/1024} KB en total. Si no hay espacio, se detendrá la operación antes de modificar los poemas.`;
    }else{
      const item=extra.entries?amount(extra.entries.length,'versión','versiones'):extra.versionId?'esta versión':'«'+h(poems[0].title)+'» con todas sus versiones';
      message=`Se enviará a la papelera ${item}. Las entregas ya registradas conservarán su texto.`;
    }
    showDialog(permanent?'¿Vaciar la papelera?':'Enviar a la papelera',`<p>${message}</p>
      <div class="form-foot"><button data-action="close">Cancelar</button><button class="primary" data-lib="confirm-delete">${permanent?'Vaciar definitivamente':'Enviar a la papelera'}</button></div>`);
  }
  async function exportEntries(entries,format){
    if(format==='pdf'){await downloadLibraryPdf(entries);return;}
    if(format==='md'){downloadFile(safeName(entries.length===1?entries[0].poem.title:'seleccion')+'.md',buildHistoryMarkdown(entries.map(e=>({poemKey:e.poem.id,title:e.poem.title,version:e.version}))),'text/markdown;charset=utf-8');return;}
    const c={name:'Biblioteca · Mesa de Poesía',profile:{font:'Times New Roman',size:12,lineSpacing:1.5,paper:'A4',margin:2.5,cover:false,newPage:true,numbered:true,quoteItalic:true,pseudonym:'',workTitle:entries.length===1?entries[0].poem.title:'Selección de poemas'}};
    if(format==='docx')downloadFile(safeName(c.profile.workTitle)+'.docx',buildDocx(c,entries));else printDocument(c,entries);
  }
  function tableSource(p){
    const groups=folios.groups();
    if(activeFolio.id!=='all')return activeFolio;
    return (ui.grouped&&groups.find(f=>f.id===ui.detailFolio&&(!state.tags.length||state.tags.includes(f.tag))&&f.rows.some(row=>row.id===p.id)))||activeFolio;
  }
  async function click(button){
    const action=button.dataset.lib,p=selected(),picked=allPoems().filter(p=>state.checked.includes(p.id));
    try{
      if(action==='back-list'&&backTo(action))return;
      if(action==='folio-back'&&backTo(action))return;
      if(action==='folio-read'&&!button.dataset.value&&backTo('folio-index'))return;
      if(action==='grouping'){
        ui.grouped=button.dataset.mode==='folders';ui.detail=false;ui.detailFolio=null;ui.tableScroll=0;
        render();return;
      }
      if(action.startsWith('folio-'))return await folios.action(action.slice(6),button.dataset.value);
      if(action==='sheet-history'&&p){
        const active=chosen(p),activeId=active.id,activeVerses=countLines(active.poemText).verses;
        const versions=sortPoemVersions(p.versions).reverse();
        let previewId=versions.some(v=>v.id===activeId)?activeId:versions[0]?.id;
        const renderPreview=ver=>{
          const verses=countLines(ver.poemText).verses,diff=verses-activeVerses;
          const kind=ver.kind==='autosave'?'Borrador':'Guardada';
          const delta=ver.id===activeId?'':diff===0?' · misma extensión':diff>0?` · +${diff} ${diff===1?'verso':'versos'}`:` · ${diff} ${diff===-1?'verso':'versos'}`;
          const blocks=poemBlocks(ver.poemText).map(b=>b.type==='quote'?`<blockquote>${h(b.lines.join('\n'))}</blockquote>`:`<div class="verse">${h(b.lines[0])||'&nbsp;'}</div>`).join('');
          return `<div class="history-preview-head">
            <div><strong>${h(label(ver))}</strong><small>${date(ver)} · ${kind} · ${amount(verses,'verso','versos')}${delta}</small></div>
            <span class="history-badge ${ver.id===activeId?'current':'preview'}">${ver.id===activeId?'En pantalla':'Vista previa'}</span>
          </div>
          <div class="history-preview-paper">${blocks||'<p class="muted">Sin versos en esta versión.</p>'}</div>`;
        };
        const currentPreview=versions.find(v=>v.id===previewId)||versions[0];
        showDialog('Historial de versiones',`<div class="sheet-history">
          <div class="history-title"><h3>${h(p.title)}</h3><span>${amount(versions.length,'versión','versiones')}</span></div>
          <div class="history-split">
            <div class="history-list" role="listbox" aria-label="Versiones del poema">
              ${versions.map((v,i)=>{
                const verses=countLines(v.poemText).verses,kind=v.kind==='autosave'?'Borrador':'Guardada';
                const snippet=(v.poemText.split(/\r?\n/).find(line=>line.trim())||'').slice(0,72);
                return `<button type="button" role="option" class="history-item${v.id===activeId?' is-active':''}" data-history-select="${h(v.id)}" aria-selected="${v.id===previewId}">
                  <span class="history-item-head"><strong>${h(label(v))}</strong>${v.id===activeId?'<em class="history-tag current">En pantalla</em>':i===0?'<em class="history-tag">Última</em>':''}</span>
                  <small>${date(v)} · ${kind} · ${amount(verses,'verso','versos')}</small>
                  ${snippet?`<span class="history-snippet">${h(snippet)}</span>`:''}
                </button>`;
              }).join('')}
            </div>
            <div class="history-preview" aria-live="polite">${currentPreview?renderPreview(currentPreview):''}</div>
          </div>
          <div class="history-foot">
            <p class="hint">La versión elegida se usa en todos los folios. El historial se conserva.</p>
            <div class="history-actions">
              <button type="button" data-action="close">Cerrar</button>
              <button type="button" data-history-open>Ir al taller ↗</button>
              <button type="button" class="primary" data-lib="folio-version" data-value="${h(previewId)}" ${previewId===activeId?'disabled':''}>${previewId===activeId?'Versión en pantalla':'Usar esta versión'}</button>
            </div>
          </div>
        </div>`,true);
        const root=document.querySelector('#modal .sheet-history');
        if(root){
          root.querySelector('[aria-selected=true]')?.scrollIntoView({inline:'nearest',block:'nearest'});
          const selectPreview=id=>{
            const ver=versions.find(v=>v.id===id);
            if(!ver)return;
            previewId=ver.id;
            changed();
            for(const item of root.querySelectorAll('[data-history-select]'))item.setAttribute('aria-selected',String(item.dataset.historySelect===previewId));
            const pane=root.querySelector('.history-preview');
            pane.innerHTML=renderPreview(ver);
            const paper=pane.querySelector('.history-preview-paper');
            if(paper)paper.scrollTop=0;
            const apply=root.querySelector('[data-lib=folio-version]');
            apply.dataset.value=previewId;
            apply.disabled=previewId===activeId;
            apply.textContent=previewId===activeId?'Versión en pantalla':'Usar esta versión';
          };
          root.addEventListener('click',event=>{
            const pick=event.target.closest('[data-history-select]');
            if(pick){selectPreview(pick.dataset.historySelect);return;}
            if(event.target.closest('[data-history-open]')){
              document.querySelector('#modal').close();
              openEditor(p,previewId);
            }
          });
          root.querySelector('.history-list')?.addEventListener('keydown',event=>{
            if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
            const items=[...root.querySelectorAll('[data-history-select]')];
            const idx=items.findIndex(item=>item.dataset.historySelect===previewId);
            if(idx<0)return;
            event.preventDefault();
            const next=event.key==='Home'?0:event.key==='End'?items.length-1:Math.max(0,Math.min(items.length-1,idx+(event.key==='ArrowDown'?1:-1)));
            items[next].focus();
            selectPreview(items[next].dataset.historySelect);
          });
        }
        return;
      }
      if(action==='toggle-folio'&&p){
        const tag=button.dataset.folio;
        if(!tag)return;
        const hadOwn=Object.prototype.hasOwnProperty.call(state.data.localTags,p.id);
        const previous=hadOwn?[...state.data.localTags[p.id]]:undefined;
        const {added}=togglePoemFolio(state.data,p,tag);
        if(!persist()){
          if(hadOwn)state.data.localTags[p.id]=previous;
          else delete state.data.localTags[p.id];
          return;
        }
        const inspectorTop=document.querySelector('.library-inspector')?.scrollTop||0;
        render();
        const inspector=document.querySelector('.library-inspector');
        if(inspector)inspector.scrollTop=inspectorTop;
        const toggled=[...document.querySelectorAll('.folio-chip[data-folio]')].find(el=>el.dataset.folio===tag);
        toggled?.focus({preventScroll:true});
        toast(added?`Agregado a «${tag}».`:`Quitado de «${tag}». El poema sigue en la biblioteca.`);
        return;
      }
      if(action==='locate-poem'&&p){
        ui.grouped=true;ui.detailFolio=button.dataset.value;ui.revealGroup=ui.detailFolio;
        ui.detail=true;render();return;
      }
      if(action==='clear-format'){
        state.query='';render();document.querySelector('#poem-search')?.focus();return;
      }
      if(action==='jump-history'){
        const history=document.querySelector('#table-history');
        history.open=true;
        history.querySelector('summary').focus({preventScroll:true});
        history.scrollIntoView({block:'center'});
        return;
      }
      if(action==='table-move'&&p){
        folios.transferSelection([p],tableSource(p));return;
      }
      if(action==='choose-targets'&&p){
        folios.moveSheet(p,tableSource(p));return;
      }
      if(action==='sheet-delete'&&p){
        const f=ui.tab==='poems'?tableSource(p):folios.current();
        const removable=f.tag?[f]:folios.groups().filter(group=>group.tag&&p.tags.includes(group.tag));
        showDialog(removable.length?'Quitar o eliminar':'Enviar a la papelera',`<div class="sheet-delete"><h3>${h(p.title)}</h3>
          ${removable.length?`<p>Al quitar la hoja, el poema se conserva en la biblioteca.</p>
          ${removable.map(group=>`<button data-lib="folio-remove-here" data-value="${h(group.id)}">Quitar solo de «${h(group.name)}»</button>`).join('')}`:
          `<p>Podés recuperar el poema y sus versiones desde la papelera.</p>`}
          ${removable.length?'<button class="trash-everywhere" data-lib="delete-one">Eliminar poema de la biblioteca</button>':
            !removable.length?`<button data-lib="sheet-trash" data-id="${h(p.id)}">Enviar a la papelera</button>`:''}
          <button data-action="close">Cancelar</button></div>`);
        return;
      }
      if(action==='sheet-trash'&&p&&p.id===button.dataset.id){
        button.disabled=true;
        try{if(!await mutate('delete-poems',[p],{confirmed:true}))return;document.querySelector('#modal').close();toast('Poema enviado a la papelera.')}
        finally{button.disabled=false}
        return;
      }
      const close=()=>document.querySelector('#modal').close();
      if(button.closest('.table-actions')&&action!=='transfer-checked')close();
      if(action==='reset-search'){
        state.query='';state.tags=[];ui.tableFolio=null;render();return;
      }
      if(action==='filters'){
        showDialog('Filtrar por folio',`<form id="library-filters"><div class="table-actions">
          <button type="button" data-lib="scope" data-value="all">Todos los poemas</button>
          <button type="button" data-lib="scope" data-value="none">Sin folio</button></div>
          <div class="filter-list">${folios.groups().filter(f=>f.tag).map(f=>`<label><input type="checkbox" name="folio" value="${h(f.tag)}" ${state.tags.includes(f.tag)?'checked':''}>${h(f.name)}<small>${f.rows.length}</small></label>`).join('')}</div>
          ${folios.groups().some(f=>f.tag)?`<label class="filter-mode">Al elegir varios folios<select name="mode">
            <option value="all" ${state.tagMode==='all'?'selected':''}>En todos los elegidos</option>
            <option value="any" ${state.tagMode==='any'?'selected':''}>En cualquiera de ellos</option>
          </select></label><div class="form-foot"><button type="submit" class="primary">Aplicar filtro</button></div>`:''}</form>`);
        return;
      }
      if(action==='scope'){state.tags=[];ui.tableFolio=button.dataset.value;render();return;}
      if(action==='sort-menu'){
        showDialog('Ordenar poemas',`<div class="table-actions">${fields.map(([key,name])=>`<button data-lib="sort" data-field="${key}">${name}${ui.sort===key?(ui.desc?' ↓':' ↑'):''}</button>`).join('')}</div>`);
        return;
      }
      if(action==='sort'){
        const key=button.dataset.field;
        ui.desc=ui.sort===key?!ui.desc:key==='date';
        ui.sort=key;render();return;
      }
      if(action==='version-menu'&&p){
        const ver=p.versions.find(v=>v.id===button.dataset.version);
        if(!ver)return;
        const id=h(ver.id);
        showDialog(label(ver),`<div class="table-actions">
          <button data-lib="open-row-version" data-version="${id}">Abrir en el taller</button>
          <button data-lib="rename-version" data-version="${id}">Renombrar versión</button>
          <button data-lib="download-row-version" data-version="${id}" data-format="md">Descargar Markdown</button>
          <button data-lib="download-row-version" data-version="${id}" data-format="pdf">Descargar PDF</button>
          <button data-lib="delete-version" data-version="${id}">Enviar versión a la papelera</button>
        </div>`);return;
      }
      if(action==='poem-menu'&&p){
        showDialog(p.title,`<div class="table-actions">
          <button data-lib="rename-poem">Renombrar</button>
          <button data-lib="appearance">Color y fuente</button>
          <button data-lib="download-version" data-format="docx">Descargar Word</button>
          <button data-lib="download-version" data-format="pdf">Descargar PDF</button>
          <button data-lib="download-version" data-format="md">Descargar Markdown</button>
          </div>`);
        return;
      }
      if(action==='start-checks'){ui.selecting=true;render();return;}
      if(action==='transfer-checked'){
        const id=document.querySelector('#transfer-source')?.value||'all';
        const source=folios.groups().find(f=>f.id===id);
        if(!source||!picked.every(p=>source.rows.some(row=>row.id===p.id)))return toast('Revisá el origen de la selección.');
        folios.transferSelection(picked,source);return;
      }
      if(action==='selection-menu'){
        const origins=folios.groups().filter(f=>f.tag&&picked.every(p=>p.tags.includes(f.tag)));
        const origin=origins.find(f=>f.id===activeFolio.id);
        const source=origins.length?`<label>Origen de las hojas<select id="transfer-source">
          <option value="all">Todos los poemas · conservar folios</option>
          ${origins.map(f=>`<option value="${h(f.id)}" ${origin===f?'selected':''}>${h(f.name)}</option>`).join('')}
        </select></label>`:'';

        const hidden=picked.length-tableRows.filter(r=>state.checked.includes(r.poem.id)).length;
        showDialog(amount(picked.length,'poema','poemas'),`${hidden?'<p>La selección incluye '+hidden+' fuera del filtro actual.</p>':''}${source}<div class="table-actions">
          <button data-lib="transfer-checked">${origins.length?'Mover o agregar a folio':'Agregar a folio'}</button>
          <button data-action="bulk-tags">Agregar o quitar en varios folios</button>
          <button data-lib="book">Preparar poemario</button>
          <button data-lib="export-selection">Descargar</button><button data-lib="compress-selection">Comprimir versiones</button>
          <button data-lib="delete-selection">Enviar a la papelera</button></div>`);return;
      }
      if(action==='back-list'){
        const keyboard=button.matches(':focus-visible');
        ui.detail=false;render();window.scrollTo({top:ui.listY||0,behavior:'instant'});
        if(keyboard)document.querySelector('.library-row.selected .library-row-main')?.focus({preventScroll:true});return;
      }
      if(action==='prepare-folio'){
        const folio=folios.current();
        prepareBook({poems:folio.rows,folio,state,showDialog,persist,render});return;
      }
      if(action==='book'){
        const rows=state.checked.length?tableRows.filter(r=>state.checked.includes(r.poem.id)):tableRows;
        if(state.checked.length>rows.length){
          toast('Hay poemas marcados fuera del filtro. Limpiá los filtros o la selección para continuar.');return;
        }
        prepareBook({poems:rows.map(r=>r.poem),folio:activeFolio,state,showDialog,persist,render});return;
      }
      if(action==='clear-checks'){ui.selecting=false;state.checked=[];render();return;}
      if(action==='resources'){
        showDialog('Comunidad y recursos',document.querySelector('.sidebar-resources').innerHTML.replace(/<summary[\s\S]*?<\/summary>/,''));
        return;
      }
      if(action==='format-poem'||action==='format-version'){
        const target=action==='format-poem'?allPoems().find(row=>row.id===button.dataset.id):p;
        const group=action==='format-poem'?folios.groups().find(f=>f.id==='all'):tableSource(p);
        openEditor(target,action==='format-poem'?activeVersion(target).id:chosen(target).id,
          folios.layoutTarget(group,target.id));
        return;
      }
      if(action==='tab'&&resume(button.dataset.tab))return;
      if(action==='tab'&&(ui.tab==='format'||button.dataset.tab==='format'))state.query='';
      if(action==='tab'){ui.detail=false;ui.selecting=false;folios.close();ui.tab=button.dataset.tab;render();return;}
      if(action==='select'){
        const keyboard=button.matches(':focus-visible');
        if((ui.selecting||state.checked.length)&&matchMedia('(max-width:760px)').matches){
          button.closest('tr').querySelector('input').click();return;
        }
        ui.detailFolio=button.closest('.table-folder')?.dataset.group;
        ui.listY=window.scrollY;ui.detail=true;
        ui.poemId=button.dataset.id;ui.versionId='latest';ui.searchPoem=null;render();
        if(matchMedia('(max-width:1100px)').matches){
          window.scrollTo({top:0,behavior:'instant'});
          if(keyboard)document.querySelector('[data-lib=back-list]')?.focus({preventScroll:true});
        }
        return;
      }
      if(action==='show-version'){
        selectVersion(p,button.dataset.version);render();
        const preview=document.querySelector('.library-inspector');
        if(preview){preview.scrollTop=0;if(matchMedia('(max-width:1100px)').matches)window.scrollTo({top:0,behavior:'instant'})}
        return;
      }
      if(action==='open-zen'){openEditor(p,chosen(p).id,folios.design());return;}
      if(action==='edit-row'){
        const row=allPoems().find(item=>item.id===button.dataset.id);
        if(row)openEditor(row,activeVersion(row).id);
        return;
      }
      if(action==='open-version'){openEditor(p,chosen(p).id);return;}
      if(action==='import'){document.querySelector('#library-import-file').click();return;}
      if(action==='download-version'){await exportEntries([{poem:p,version:chosen(p)}],button.dataset.format);return;}
      if(action==='open-row-version'){openEditor(p,button.dataset.version);return;}
      if(action==='download-row-version'){await exportEntries([{poem:p,version:p.versions.find(v=>v.id===button.dataset.version)}],button.dataset.format);return;}
      if(action==='export-versions'){ui.exportVersionKeys=[...ui.checkedVersions];showDialog('Descargar versiones seleccionadas',`<form id="library-versions-export-form"><label>Formato<select name="format"><option value="md">Markdown</option><option value="docx">DOCX</option><option value="pdf">PDF</option></select></label><p class="hint">${amount(checkedVersions().length,'versión','versiones')}. Se incluyen únicamente las versiones marcadas.</p><div class="form-foot"><button type="button" data-action="close">Cancelar</button><button type="submit" class="primary">Descargar</button></div></form>`);return;}
      if(action==='delete-versions'){const entries=checkedVersions(),poems=[...new Map(entries.map(e=>[e.poem.id,e.poem])).values()];confirm('delete-versions',poems,{entries:entries.map(e=>({poemId:e.poem.id,versionId:e.version.id}))});return;}
      if(action==='export-selection'||action==='export-poem'){const exporting=action==='export-poem'?[p]:picked;ui.exportPoemIds=exporting.map(p=>p.id);showDialog('Descargar poemas',`<form id="library-export-form"><label>Versiones<select name="scope"><option value="latest">Versión elegida de cada poema</option><option value="all">Todo el historial</option></select></label><label style="margin-top:15px">Formato<select name="format"><option value="md">Markdown</option><option value="docx">DOCX</option><option value="pdf">PDF</option></select></label><div class="form-foot"><span class="small muted">${amount(exporting.length,'poema seleccionado','poemas seleccionados')}</span><button type="submit" class="primary">Descargar</button></div></form>`);return;}
      if(action==='rename-poem'||action==='rename-version'){const v=action==='rename-version'?p.versions.find(v=>v.id===button.dataset.version):null;ui.rename={action,poemId:p.id,versionId:v?.id};showDialog(v?'Nombre de la versión':'Título del poema',`<form id="library-rename-form"><label>${v?'Nombre':'Título'}<input name="value" required maxlength="80" value="${h(v?label(v):p.title)}"></label><p role="alert" hidden></p><div class="form-foot"><span class="small muted">Se conserva el contenido y la identidad.</span><button type="button" data-action="close">Cancelar</button><button type="submit" class="primary">Guardar nombre</button></div></form>`);return;}
      if(action==='pick-color'){const input=document.querySelector('#library-appearance-form [name=color]');showPoemColorPicker({current:input.value,onAccept:color=>{input.value=color;}});return;}
      if(action==='appearance'||action==='settings'){const defaults=action==='settings';ui.appearance=defaults?'default':p.id;showDialog(defaults?'Preferencias de Biblioteca':'Apariencia del poema',`<form id="library-appearance-form">${defaults?'<button type="button" data-lib="appearance-preferences">Color y apariencia de toda la app →</button>':''}<div class="form-grid"><label>Color<button type="button" data-lib="pick-color">Elegir color</button><input name="color" type="hidden" value="${h(defaults?ui.settings.defaultColor||'#205EA6':p.color||ui.settings.colors?.[p.title]||'#205EA6')}"></label><label>Fuente<select name="font">${(ui.settings.fonts||[{value:'atkinson',label:'Atkinson Hyperlegible'},{value:'alegreya',label:'Alegreya'},{value:'open-dyslexic',label:'OpenDyslexic'}]).map(f=>`<option value="${h(f.value)}" ${(defaults?ui.settings.defaultFont:p.font||latestVersion(p).settings?.poemFont)===f.value?'selected':''}>${h(f.label)}</option>`).join('')}</select></label>${defaults?`<label class="check full"><input name="autoCompress" type="checkbox" ${ui.settings.autoCompress!==false?'checked':''}>Comprimir versiones automáticamente al guardar</label><button type="button" data-lib="sync" class="full">Comparar y sincronizar con la base local</button>`:''}</div><p class="hint">${defaults?'Los valores se aplican a los poemas nuevos.':'La fuente se guarda desde Escandidor como una versión del poema. El color es una preferencia de Biblioteca.'}</p><div class="form-foot"><button type="button" data-action="close">Cancelar</button><button type="button" data-lib="reset-color">${defaults?'Restablecer color por defecto':'Usar color por defecto'}</button><button type="submit" class="primary">Guardar preferencias</button></div></form>`);return;}
      if(action==='sync'){await command({action:'sync'});toast('Comparación solicitada.');return;}
      if(action==='reset-color'){if(ui.appearance==='default')await command({action:'reset-default-color'});else await mutate('reset-color',[p]);document.querySelector('#modal').close();render();toast('Color restablecido.');return;}
      if(action==='compress-one'||action==='compress-selection'){if(!await mutate('compress',action==='compress-one'?[p]:picked))return;toast('Compresión revisada. Las versiones retiradas están en la papelera.');return;}
      if(action==='delete-one'||action==='delete-selection'||action==='delete-version'){confirm(action==='delete-version'?'delete-version':'delete-poems',action==='delete-selection'?picked:[p],{versionId:button.dataset.version});return;}
      if(action==='review-trash'){document.querySelector('#modal').close();folios.close();ui.tab='trash';render();return;}
      if(action==='empty-trash'){confirm('empty-trash',[],{},true);return;}
      if(action==='confirm-delete'){
        const pending=ui.confirmation;
        if(!pending||button.disabled||restoring)return;
        button.disabled=true;
        try{
          const poems=allPoems().filter(p=>pending.poems.includes(p.id));
          if(pending.action==='empty-trash'){
            await command({action:'empty-trash',confirmed:true});
            state.data.libraryTrash=[];
          }else if(!await mutate(pending.action,poems,{...pending.extra,confirmed:true}))return;
          ui.confirmation=null;
          document.querySelector('#modal').close();
          persist();render();
          toast(pending.action==='empty-trash'?'Papelera vaciada.':amount(poems.length,'copia conservada','copias conservadas')+' en la papelera.');
        }finally{button.disabled=false;}
        return;
      }
      if(action==='restore'||action==='restore-selection'){
        if(restoring)return;
        const panel=button.closest('.library-trash');
        const indexes=action==='restore'?[Number(button.dataset.index)]:
          [...panel.querySelectorAll('[data-trash-choice]:checked')].map(box=>Number(box.dataset.trashChoice));
        const keys=indexes.map(i=>trashKeys[i]).reverse();
        if(!keys.length)return;
        restoring=true;
        panel.querySelectorAll('button,input').forEach(control=>control.disabled=true);
        let done=0;
        try{
          for(const key of keys){
            const group=trashEntries().find(entry=>trashKey(entry)===key);
            if(!group)throw Error('La papelera cambió. Revisá las copias restantes.');
            await restoreEntry(group);
            if(!persist())throw Error('No se pudieron guardar los vínculos del poema.');
            done++;
          }
          toast(amount(done,'copia restaurada','copias restauradas')+'.');
        }catch(error){toast((done?amount(done,'copia restaurada','copias restauradas')+'. ':'')+error.message);}
        finally{restoring=false;render();}
        return;
      }
    }catch(error){toast(error.message);}
  }
  async function change(target){
    if(target.matches('[data-trash-choice],[data-trash-all]')){updateTrashSelection(target);return true;}
    if(target.hasAttribute('data-check-version')){const key=target.dataset.checkVersion;ui.checkedVersions=target.checked?[...new Set([...ui.checkedVersions,key])]:ui.checkedVersions.filter(k=>k!==key);render();return true;}
    if(target.hasAttribute('data-check-all-versions')){const p=selected(),keys=p.versions.map(v=>versionKey(p.id,v.id));ui.checkedVersions=target.checked?[...new Set([...ui.checkedVersions,...keys])]:ui.checkedVersions.filter(k=>!keys.includes(k));render();return true;}
    if(target.id==='library-version'){selectVersion(selected(),target.value);target.blur();render();return true;}
    if(target.hasAttribute('data-lib-all')){const ids=[...target.closest('table').querySelectorAll('[data-check-poem]')].map(e=>e.dataset.checkPoem);state.checked=target.checked?[...new Set([...state.checked,...ids])]:state.checked.filter(id=>!ids.includes(id));render();return true;}
    if(target.id==='library-cleanup'){try{await command({action:'cleanup',value:target.checked});render();}catch(e){toast(e.message);}return true;}
    if(target.id==='library-import-file'){const file=target.files[0];if(!file)return true;try{await importer.open(file);}catch(e){toast(e.message);}finally{target.value='';}return true;}return false;
  }
  async function submit(form){
    if(!form.id.startsWith('library-'))return false;const data=new FormData(form);
    try{
      if(form.id==='library-filters'){
        state.tags=data.getAll('folio');state.tagMode=data.get('mode')||'all';ui.tableFolio=null;
        document.querySelector('#modal').close();render();return true;
      }
      if(form.id==='library-layout-form'||form.id==='library-folio-form'||form.id==='library-move-form'){folios.submit(form);return true;}
      if(form.id==='library-rename-form'){const pending=ui.rename,p=allPoems().find(p=>p.id===pending.poemId),value=String(data.get('value')).trim();
        if(pending.action==='rename-poem'){
          const error=renameError(allPoems(),pending.poemId,value);
          if(error){
            const alert=form.querySelector('[role=alert]');
            alert.textContent=error;
            alert.hidden=false;
            form.elements.namedItem('value').focus();
            return true;
          }
        }else if(!value||value.toLocaleLowerCase('es')==='sin título')throw Error('Escribí un nombre válido.');
        await mutate(pending.action,[p],{value,versionId:pending.versionId});}
      if(form.id==='library-export-form'){const entries=allPoems().filter(p=>(ui.exportPoemIds||state.checked).includes(p.id)).flatMap(p=>(data.get('scope')==='all'?p.versions:[activeVersion(p)]).map(version=>({poem:p,version})));await exportEntries(entries,data.get('format'));}
      if(form.id==='library-versions-export-form'){const keys=ui.exportVersionKeys||[],entries=allPoems().flatMap(poem=>poem.versions.filter(v=>keys.includes(versionKey(poem.id,v.id))).map(version=>({poem,version})));await exportEntries(entries,data.get('format'));}
      if(form.id==='library-appearance-form'){const value=data.get('color'),font=data.get('font');if(ui.appearance==='default'){await command({action:'default-color',value});await command({action:'default-font',value:font});await command({action:'auto-compress',value:data.has('autoCompress')});}else{const p=allPoems().find(p=>p.id===ui.appearance);await mutate('color',[p],{value});await mutate('font',[p],{value:font});}}
      document.querySelector('#modal').close();render();toast('Biblioteca actualizada.');
    }catch(e){toast(e.message);}return true;
  }
  document.addEventListener('click',event=>{
    for(const menu of document.querySelectorAll('.catalog-menu[open]')){
      if(!menu.contains(event.target)||event.target.closest('button'))menu.open=false;
    }
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')for(const menu of document.querySelectorAll('.catalog-menu[open]')){
      menu.open=false;menu.querySelector('summary').focus();
    }
  });
  function mount(){
    const history=document.querySelector('.catalog-history');
    if(history){
      history.open=ui.historyId===ui.poemId;
      history.ontoggle=()=>{if(history.isConnected){ui.historyId=history.open?ui.poemId:null;changed()}};
    }
    folios.mount();
    const list=document.querySelector('.library-list');
    if(list){
      for(const folder of list.querySelectorAll('.table-folder')){
        folder.ontoggle=()=>{
          if(!folder.isConnected)return;
          const groups=ui.searchTerm||state.tags.length||ui.tableFolio==='none'?filteredExpansion:expanded;
          groups.set(folder.dataset.group,folder.open);
          changed();
        };
      }
      for(const master of list.querySelectorAll('[data-lib-all]')){
        const boxes=master.closest('table').querySelectorAll('[data-check-poem]');
        const checked=Array.from(boxes).filter(box=>box.checked).length;
        master.indeterminate=checked>0&&checked<boxes.length;
      }
      list.scrollTop=ui.tableScroll||0;
      list.scrollLeft=ui.tableLeft||0;
      if(ui.revealGroup){
        const target=Array.from(list.querySelectorAll('.table-folder')).find(el=>el.dataset.group===ui.revealGroup);
        target?.querySelector('summary').scrollIntoView({block:'nearest'});
        ui.revealGroup=null;
      }
      list.onscroll=()=>{if(list.isConnected){ui.tableScroll=list.scrollTop;ui.tableLeft=list.scrollLeft}};
    }
  }
  function position(){
    const reader=folios.position();
    const p=selected();
    return {reader,expanded:[...expanded],filtered:[...filteredExpansion],
      choice:p&&{poem:p.id,version:chosen(p).id}};
  }
  function restore(saved){
    if(!saved)return;
    folios.restore(saved.reader);
    preview=saved.choice;
    for(const [map,entries] of [[expanded,saved.expanded],[filteredExpansion,saved.filtered]]){
      map.clear();
      for(const [key,value] of entries)map.set(key,value);
    }
  }
  return {position,restore,mount,close:()=>folios.close(),renderHtml,click,change,submit,importFile:importer.open};
}
