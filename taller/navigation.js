const fields = keys => source => Object.fromEntries(keys.split(' ').map(key => [key, source[key]]));
const workshop = fields('view libraryUi query tags tagMode checked contestId contestPoemFilters preview expandedDeliveryPoemId returnToExport');
const library = fields('tab poemId versionId grouped detail detailFolio historyId tableFolio sort desc selecting checkedVersions listY tableScroll tableLeft filterKey searchTerm searchPoem');
const panes = ['.library-list','.library-inspector','.reading-options','.history-preview-paper','.history-list','#modal'];

// workshopPanel.read() may grow new tools. Keep only their navigation state.
export function panelPosition(panel){
  if(!panel)return;
  const {document,mode,focus,tab,settings,query}=panel;
  return {document:document&&{key:document.key,id:document.id},mode,focus,tab,settings,
    query:tab==='notes'?'':query};
}

// Context changes update the entry. Only moving to a different destination pushes.
export function destination({screen,ui,modern,panel,dialog,version,pane}){
  const {view,libraryUi,contestId,preview}=screen;
  const path=[view];
  if(view==='library'){
    path.push(libraryUi,ui.tab);
    if(ui.tab==='folios'){
      const reader=modern?.reader;
      path.push(reader?.id,reader?.opened,reader?.page,reader?.leaf);
      if(reader?.page)path.push(modern.choice?.version);
    }else if(ui.tab==='poems'){
      path.push(ui.grouped,ui.detail,ui.detailFolio,ui.poemId,ui.historyId,modern?.choice?.version??ui.versionId);
    }
  }
  if(view==='editor')path.push(panel?.mode,panel?.tab,panel?.settings,!!panel?.focus);
  if(view==='detail'||view==='export')path.push(contestId,view==='export'&&preview);
  return JSON.stringify([...path,dialog,version,pane]);
}

export function publicRoute(location,{screen,ui}){
  const url=new URL(location);
  for(const key of ['folio','hoja','biblioteca','modo','agrupar'])url.searchParams.delete(key);
  url.searchParams.set('view',['detail','export'].includes(screen.view)?'contests':screen.view);
  if(screen.view==='library'){
    url.searchParams.set('biblioteca',screen.libraryUi);
    if(ui.tab==='poems')url.searchParams.set('modo','tabla');
    if(ui.grouped)url.searchParams.set('agrupar','folios');
  }
  return url;
}

export function workshopHistory({state,owner,modern,render,toast,modal,managerContents,frame}){
  const dialogs=new Map();
  let current,active,pendingPanel,restoring=false,scheduled=false,scrollTimer;
  const valid=entry=>entry?.schema===1&&entry.owner===owner;
  const initial=valid(history.state?.workshop)?history.state.workshop:null;
  history.scrollRestoration='manual';

  // Keep one shallow bookmark per library tab in this owner's history entry.
  // Only whitelisted UI fields and identifiers cross tab boundaries.
  let bookmarks={},row;
  function remember(entry){
    if(entry?.screen.view!=='library'||entry.screen.libraryUi!=='new'||entry.dialog)return;
    const {ui,modern,offsets,y,row,screen:{query,tags,tagMode}}=entry;
    bookmarks[ui.tab]={ui,modern,offsets,y,row,query,tags,tagMode};
  }
  function place(entry){
    panes.forEach((selector,i)=>{
      if(entry.offsets[i])document.querySelector(selector)?.scrollTo(...entry.offsets[i]);
    });
    window.scrollTo({top:entry.y,behavior:'instant'});
    row=entry.row;
    if(state.view!=='library'||active)return;
    if(entry.ui.tab==='poems'&&entry.ui.poemId&&entry.ui.poemId!==state.library.poemId){
      row=null;
      toast('El poema ya no está en esta lista. Revisá la búsqueda y los filtros.');
    }else if(row&&entry.ui.tab==='poems'&&!entry.ui.detail){
      const target=[...document.querySelectorAll('[data-lib=select]')].find(button=>
        button.dataset.id===row.id&&button.closest('.table-folder')?.dataset.group===row.group);
      target?.focus({preventScroll:true});
    }
  }
  function resume(tab){
    if(state.libraryUi!=='new')return false;
    if(state.view==='library'&&state.library.tab===tab)return true;
    if(!Object.hasOwn(bookmarks,tab))return false;
    const saved=structuredClone(bookmarks[tab]);
    const {query,tags,tagMode}=saved;
    Object.assign(state,{view:'library',query,tags,tagMode});
    // Marks are shared across tabs. Never undo a deliberate deselection.
    Object.assign(state.library,saved.ui,{checkedVersions:state.library.checkedVersions});
    modern().restore(saved.modern);
    render();
    place(saved);
    return true;
  }

  function snapshot(){
    const offsets=panes.map(selector=>{
      const node=document.querySelector(selector);
      return node&&[node.scrollLeft,node.scrollTop];
    });
    const version=modal.querySelector('[data-history-select][aria-selected=true]')?.dataset.historySelect;
    return {schema:1,owner,bookmarks,row,screen:workshop(state),ui:library(state.library),
      modern:state.libraryUi==='new'?modern()?.position():null,
      panel:panelPosition(pendingPanel??frame.workshopPanel?.read()),dialog:active,version:active&&version,
      pane:document.querySelector('#zen[open] .zen-bar')?.dataset.active,offsets,y:window.scrollY};
  }

  function save(replace=false){
    if(restoring)return;
    const previous=history.state?.workshop;
    if(valid(previous)&&(previous.screen.view!==state.view||previous.ui.tab!==state.library.tab))remember(previous);
    const next=snapshot();
    const push=!replace&&current&&destination(current)!==destination(next);
    // Back controls may reuse the preceding entry only when it is their target.
    next.parent=push?{
      view:current.screen.view,tab:current.ui.tab,detail:current.ui.detail,
      reader:current.modern?.reader,dialog:current.dialog,focus:current.panel?.focus
    }:previous?.parent;
    if(active){
      const nested=active===current?.dialog;
      next.depth=push?(nested?current.depth+1:1):previous?.depth||1;
    }
    const payload={...history.state,workshop:next};
    if(push)history.pushState(payload,'',publicRoute(location.href,next));
    else history.replaceState(payload,'',publicRoute(location.href,next));
    current=next;
  }

  function changed(){
    if(restoring||scheduled)return;
    scheduled=true;
    queueMicrotask(()=>{
      scheduled=false;
      if(!modal.open&&!document.querySelector('#zen[open]')&&active){
        dialogs.delete(active);
        active=null;
        save(true);
      }else save();
    });
  }

  // Keep live controls and listeners only for this document. Never serialize
  // dialog contents, credentials, confirmation commands or editor drafts.
  function opened(node){
    if(restoring)return;
    if(node===modal&&(!modal.querySelector('form,.sheet-history')||
        modal.querySelector('#workshop-auth-form,#plica-form,[type=password]')))return;
    active=crypto.randomUUID();
    dialogs.set(active,{node,children:[...node.childNodes],width:node.style.width,draft:state.draft});
    changed();
  }
  function dismiss(){
    if(!active||!current.depth||modal.dataset.importing)return false;
    history.go(-current.depth);
    return true;
  }
  function backTo(action){
    const parent=current?.parent;
    if(parent?.view!=='library'||parent.dialog||parent.tab!==state.library.tab)return false;
    const reader=parent.reader;
    if(action==='back-list'&&!parent.detail||
       action==='folio-back'&&reader&&!reader.opened||
       action==='folio-index'&&reader?.opened&&!reader.page&&reader.id===current.modern?.reader.id){
      history.back();
      return true;
    }
    return false;
  }
  function restoreDialog(entry){
    const missingPoem=entry.screen.view==='library'&&entry.ui.poemId&&entry.ui.poemId!==state.library.poemId;
    const missingSheet=entry.modern?.reader.page&&entry.modern.reader.page!==modern()?.position().reader.page;
    const target=missingSheet||missingPoem||entry.screen.view!==state.view?null:dialogs.get(entry.dialog);
    if(modal.open&&(!target||active!==entry.dialog))modal.close();
    const zen=document.querySelector('#zen[open]');
    if(zen&&zen!==target?.node)zen.suspend();
    active=target?entry.dialog:null;
    if(!target)return;
    const {node,children,width,draft}=target;
    if(node===modal){
      node.replaceChildren(...children);
      const manager=node.querySelector('#folio-manager');
      if(manager)manager.innerHTML=managerContents();
      node.style.width=width;
      state.draft=draft;
    }
    if(!node.open){
      if(node.resume)node.resume();
      else node.showModal();
    }
    if(entry.pane)node.querySelector('[data-pane="'+CSS.escape(entry.pane)+'"]')?.click();
    if(entry.version)node.querySelector('[data-history-select="'+CSS.escape(entry.version)+'"]')?.click();
  }

  function applyPanel(){
    if(!pendingPanel||!frame.workshopPanel)return;
    const panel=pendingPanel;
    pendingPanel=null;
    // A focus transition stays in the live buffer, even after an autosave
    // has advanced the version since the preceding entry was recorded.
    const sameEditor=current?.screen.view==='editor'&&state.view==='editor';
    const focusChange=sameEditor&&!!current.panel?.focus!==!!panel.focus;
    frame.workshopPanel.restore(panel,state.view==='editor',focusChange);
  }
  function restore(entry){
    restoring=true;
    clearTimeout(scrollTimer);scrollTimer=null;
    try{
      document.activeElement?.blur();
      state.pendingOpen=state.openingEditorId=state.formatRequest=null;
      bookmarks=structuredClone(entry.bookmarks||{});
      Object.assign(state,structuredClone(entry.screen));
      Object.assign(state.library,structuredClone(entry.ui));
      if(['detail','export'].includes(state.view)&&!state.data.contests.some(c=>c.id===state.contestId)){
        state.view='contests';
      }
      modern()?.restore(entry.modern);
      pendingPanel=entry.panel;
      applyPanel();
      render();
      restoreDialog(entry);
      place(entry);
    }finally{restoring=false;}
    save(true);
  }
  function start(){
    if(initial)restore(initial);
    else {render();save(true);}
    window.addEventListener('popstate',event=>{
      const entry=event.state?.workshop;
      if(valid(entry))restore(entry);
    });
    window.addEventListener('workshop:exit-focus',event=>{
      const parent=current.parent;
      if(current.panel?.focus&&parent?.view==='editor'&&!parent.focus&&!parent.dialog){
        event.preventDefault();
        history.back();
      }
    });
    window.addEventListener('workshop:panel',()=>{
      if(restoring)return;
      if(pendingPanel){
        restoring=true;
        try{applyPanel();}finally{restoring=false;}
        save(true);
      }
      else if(state.view==='editor'){
        const leavingFocus=current.panel?.focus&&!frame.workshopPanel.read().focus;
        save(leavingFocus||!current.panel||!state.startupComplete);
      }
    });
    document.addEventListener('click',event=>{
      const button=event.target.closest('[data-lib=select]');
      if(button){
        row={id:button.dataset.id,group:button.closest('.table-folder')?.dataset.group};
        save(true);
      }
      if(scrollTimer){clearTimeout(scrollTimer);scrollTimer=null;save(true);}
    },true);
    window.addEventListener('scroll',()=>{
      if(!restoring&&!scrollTimer)scrollTimer=setTimeout(()=>{scrollTimer=null;save(true)},100);
    },true);
    document.addEventListener('change',event=>{
      if(event.target.matches('[data-check-poem],#tag-mode,#contest-selected-only,#contest-tag-mode'))queueMicrotask(()=>save(true));
    });
    document.addEventListener('input',event=>{
      if(['poem-search','contest-poem-search'].includes(event.target.id))queueMicrotask(()=>save(true));
    });
    window.addEventListener('pagehide',()=>save(true));
    window.addEventListener('beforeunload',event=>{
      if(dialogs.get(active)?.dirty){
        event.preventDefault();
        event.returnValue='';
      }
    });
    document.addEventListener('input',event=>{
      const dialog=dialogs.get(active);
      if(dialog?.node.contains(event.target))dialog.dirty=true;
    });
    document.addEventListener('close',event=>{
      if(event.target===dialogs.get(active)?.node&&!event.target.open)changed();
    },true);
    modal.addEventListener('cancel',event=>{if(dismiss())event.preventDefault()});
  }
  return {resume,start,changed,opened,dismiss,initial,backTo};
}
