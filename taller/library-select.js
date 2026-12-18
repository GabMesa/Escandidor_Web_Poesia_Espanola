// Keep the native form field for validation, keyboard shortcuts and touch pickers.
// Desktop popups use the same paper and ink as their surrounding panel.
export function enableLibrarySelect(){
  let close=()=>{};
  const selector='.folios select,#library-folio-form select,#chapters select,.book-plan select,.library-toolbar select,.library-inspector select';
  function open(select){
    close();
    if(!select.isConnected)return;
    const popup=document.createElement('div');
    popup.className='library-picker';
    popup.setAttribute('popover','manual');
    popup.setAttribute('role','listbox');
    popup.setAttribute('aria-label',select.getAttribute('aria-label')||select.labels?.[0]?.firstChild?.textContent||'Opciones');
    if(select.closest('.reader-panel'))popup.classList.add('on-paper');
    const box=select.getBoundingClientRect();
    const options=[...select.options];
    let active=select.selectedIndex;
    const nodes=options.map((option,index)=>{
      const node=document.createElement('div');
      node.setAttribute('role','option');
      node.setAttribute('aria-selected',String(index===active));
      node.textContent=option.text;
      if(option.parentElement.tagName==='OPTGROUP'&&option===option.parentElement.firstElementChild){
        const group=document.createElement('strong');
        group.textContent=option.parentElement.label;
        group.style.cssText='display:block;padding:9px 10px 3px;font-size:12px;opacity:.7';
        popup.append(group);
      }
      node.tabIndex=-1;
      if(option.disabled)node.setAttribute('aria-disabled','true');
      node.onclick=()=>choose(index);
      popup.append(node);
      return node;
    });
    const controller=new AbortController();
    const settings={capture:true,signal:controller.signal};
    close=()=>{
      controller.abort();popup.remove();close=()=>{};
    };
    function choose(index){
      if(!options[index]||options[index].disabled)return;
      close();
      select.focus({preventScroll:true});
      if(select.selectedIndex===index)return;
      select.selectedIndex=index;
      select.blur();
      select.dispatchEvent(new Event('input',{bubbles:true}));
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }
    function focus(index){
      active=index;
      nodes[active]?.focus({preventScroll:true});
      nodes[active]?.scrollIntoView({block:'nearest',behavior:'instant'});
    }
    const host=select.closest('dialog,.reader-panel,.folios,.library-inspector,.library-toolbar');
    host.append(popup);
    popup.showPopover();
    const above=box.top>innerHeight-box.bottom&&innerHeight-box.bottom<Math.min(310,nodes.length*42+16);
    const width=Math.min(innerWidth-24,Math.max(202,box.width));
    Object.assign(popup.style,{width:width+'px',left:Math.min(innerWidth-width-12,Math.max(12,box.left))+'px',
      maxHeight:Math.min(320,(above?box.top:innerHeight-box.bottom)-14)+'px',
      [above?'bottom':'top']:((above?innerHeight-box.top:box.bottom)+5)+'px'});
    focus(Math.max(0,active));
    document.addEventListener('pointerdown',e=>{if(!popup.contains(e.target))close()},settings);
    window.addEventListener('resize',close,settings);
    window.addEventListener('scroll',e=>{if(e.target!==popup)close()},settings);
    document.addEventListener('keydown',e=>{
      if(e.key==='Tab'){close();select.focus({preventScroll:true});return}
      e.stopPropagation();
      e.preventDefault();
      if(e.key==='Escape'){close();select.focus({preventScroll:true});return}
      if(['Enter',' '].includes(e.key))return choose(active);
      if(e.key==='Home')focus(0);
      if(e.key==='End')focus(nodes.length-1);
      if(e.key==='ArrowDown'||e.key==='ArrowUp')focus((active+(e.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length);
      if(e.key.length===1){
        for(let i=1;i<=nodes.length;i++){
          const index=(active+i)%nodes.length;
          if(options[index].text.toLowerCase().startsWith(e.key.toLowerCase())){focus(index);break}
        }
      }
    },settings);
    const dialog=select.closest('dialog');
    if(dialog)dialog.addEventListener('close',close,settings);
    const watch=new MutationObserver(()=>{if(!select.isConnected||!popup.isConnected)close()});
    watch.observe(document.body,{childList:true,subtree:true});
    controller.signal.addEventListener('abort',()=>watch.disconnect());
  }
  if(!HTMLElement.prototype.showPopover)return;
  document.addEventListener('mousedown',e=>{
    if(e.button||!e.target.matches(selector)||e.target.disabled||e.target.multiple||matchMedia('(pointer:coarse)').matches)return;
    e.preventDefault();
    open(e.target);
  });
  document.addEventListener('keydown',e=>{
    if(e.target.matches(selector)&&['Enter',' ','F4'].includes(e.key)){
      e.preventDefault();open(e.target);
    }
  });
}
