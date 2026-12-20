import {noteMarkup} from './taller/poem-notes.js';
import { populatePapers, preferredPaper, paperKey } from './papers.js';

export function createWritingBar(doc) {
  const bar = doc.createElement('div');
  bar.id = 'writing-bar';
  // Lucide 0.468.0 · ISC, see licenses/lucide.txt.
  bar.innerHTML = `
    <button type="button" class="phone-only" data-tool="view" aria-expanded="false"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" > <rect width="18" height="18" x="3" y="3" rx="2" /> <path d="M12 3v18" /> </svg>Vista</button>
    <div class="view-options" role="group" aria-label="Vista del poema">
      <button type="button" data-mode="writing" title="Solo escritura">Escribir</button>
      <button type="button" data-mode="both" title="Escritura y análisis">Partida</button>
      <button type="button" data-mode="analysis" title="Solo análisis">Análisis</button>
    </div>
    <div class="word-tools">
      <button type="button" data-tool="dictionary" title="Buscar definiciones y sinónimos"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" > <path d="M12 7v14" /> <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" /> </svg>Diccionario</button>
      <button type="button" data-tool="rhymes" title="Buscar palabras que rimen"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" > <path d="M2 10v3" /> <path d="M6 6v11" /> <path d="M10 3v18" /> <path d="M14 8v7" /> <path d="M18 5v13" /> <path d="M22 10v3" /> </svg>Rimas</button>
      <button type="button" data-tool="notes" title="Nota privada del poema"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M4 3h16v12l-6 6H4z M14 21v-6h6 M8 8h8 M8 12h5"/></svg>Notas</button>
    </div>
    <button type="button" data-tool="settings"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" > <line x1="21" x2="14" y1="4" y2="4" /> <line x1="10" x2="3" y1="4" y2="4" /> <line x1="21" x2="12" y1="12" y2="12" /> <line x1="8" x2="3" y1="12" y2="12" /> <line x1="21" x2="16" y1="20" y2="20" /> <line x1="12" x2="3" y1="20" y2="20" /> <line x1="14" x2="14" y1="2" y2="6" /> <line x1="8" x2="8" y1="10" y2="14" /> <line x1="16" x2="16" y1="18" y2="22" /> </svg>Configuración</button>
    <button type="button" data-tool="focus"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" > <circle cx="12" cy="12" r="3" /> <path d="M3 7V5a2 2 0 0 1 2-2h2" /> <path d="M17 3h2a2 2 0 0 1 2 2v2" /> <path d="M21 17v2a2 2 0 0 1-2 2h-2" /> <path d="M7 21H5a2 2 0 0 1-2-2v-2" /> </svg>Enfoque</button>
    <button type="button" data-tool="menu" class="phone-only" aria-expanded="false"><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" > <line x1="4" x2="20" y1="12" y2="12" /> <line x1="4" x2="20" y1="6" y2="6" /> <line x1="4" x2="20" y1="18" y2="18" /> </svg>Menú</button>
    <button type="button" data-tool="exit">Salir y analizar ↗</button>`;
  return bar;
}

// Remember a separate workshop palette for each appearance mode.
function mountPaperSelector(root, outer) {
  const doc = parent.document;
  const toggle = doc.querySelector('[data-theme-toggle]');
  if (!toggle) return;
  const group = doc.createElement('div');
  group.className = 'paper-options';
  const selector = doc.createElement('select');
  selector.setAttribute('aria-label', 'Ambiente del taller');
  selector.title = 'Ambiente del taller';
  populatePapers(selector);
  toggle.before(group);
  const paper = doc.createElement('label');
  paper.className = 'paper-choice';
  paper.append('Papel',selector);
  group.append(paper,toggle);
  const compact = parent.matchMedia('(max-width: 760px)');
  function placePaper() {
    const menu = doc.querySelector('.header-more .header-account-panel');
    if (!menu) return;
    if (compact.matches) menu.querySelector('.eyebrow').after(paper);
    else group.prepend(paper);
  }
  compact.addEventListener('change', placePaper);
  if (!doc.querySelector('.header-more')) {
    const mounted = new MutationObserver(() => {
      mounted.disconnect();
      placePaper();
    });
    mounted.observe(doc.querySelector('#workshop-account'), {childList:true});
  }
  placePaper();
  function sync() {
    const mode = outer.dataset.theme === 'dark' ? 'dark' : 'light';
    selector.value = root.dataset.paper = outer.dataset.paper = preferredPaper(mode);
  }
  selector.onchange = () => {
    const mode = selector.selectedOptions[0].parentElement.dataset.mode;
    try { localStorage.setItem(paperKey(mode), selector.value); } catch {}
    if (outer.dataset.theme !== mode) toggle.click();
    root.dataset.paper = outer.dataset.paper = selector.value;
  };
  new MutationObserver(sync).observe(outer,{attributes:true,attributeFilter:['data-theme']});
  sync();
}

// The toolbar belongs to the outer viewport. The poem and its tools stay in the
// same editor document so selecting a word never replaces the draft or its undo stack.
export function mountWorkbench({ documentRef, restoreDocument, poem, lookup, search, mode, focus, selectWord, setFocus }) {
  const host = parent.document.getElementById('editor-host');
  if (!host) return;
  const root = document.documentElement;
  const outer = parent.document.documentElement;
  const mobile = parent.matchMedia('(max-width:760px)');
  const side = parent.document.querySelector('.sidebar');
  const frame = window.frameElement;
  const page = document.querySelector('.workspace');
  const settings = document.querySelector('.controls > .config-shell');
  const bar = createWritingBar(parent.document);
  host.prepend(bar);
  const tool = id => bar.querySelector('[data-tool="'+id+'"]');
  const back = parent.document.createElement('button');
  back.type = 'button';
  back.dataset.tool = 'return-analysis';
  back.title = 'Volver al análisis del poema';
  back.textContent = 'Análisis';
  back.prepend(tool('view').querySelector('svg').cloneNode(true));
  bar.querySelector('.word-tools').append(back);
  const menuConfig = tool('settings').cloneNode(true);
  menuConfig.className = 'phone-config';
  side.prepend(menuConfig);
  const types = document.createElement('div');
  types.className = 'reference-header';
  types.innerHTML = `
    <strong>Diccionario</strong>
    <select id="referenceRhyme" aria-label="Tipo de rima para la búsqueda">
      <option value="">Según el poema</option>
      <option value="asonante">Asonante</option>
      <option value="consonante">Consonante</option>
    </select>
    <button type="button" class="secondary" aria-label="Cerrar consulta">×</button>`;
  lookup.querySelector('summary').after(types);
  const note = document.createElement('div');
  note.className = 'private-note';
  note.innerHTML = noteMarkup;
  types.after(note);
  let refreshNote;
  frame.refreshNotes = () => {
    if (!frame.poemNotes) return;
    refreshNote ??= frame.poemNotes.bind(note, () => documentRef().key);
    refreshNote();
  };
  const offer = document.createElement('button');
  offer.className = 'secondary replace-suggestion';
  offer.type = 'button';
  offer.hidden = true;
  lookup.querySelector('#wordLookupBar').after(offer);
  function resetOffer() {
    offer.hidden = true;
    offer.onclick = null;
  }
  function canReplace() {
    return mode.value !== 'analysis' && poem.selectionStart !== poem.selectionEnd;
  }
  function selectionChanged() {
    lookup.classList.toggle('has-selection', canReplace());
    resetOffer();
  }
  poem.addEventListener('select', selectionChanged);
  poem.addEventListener('selectionchange', selectionChanged);
  poem.addEventListener('input', selectionChanged);
  search.addEventListener('input',resetOffer);
  types.querySelector('select').addEventListener('change',resetOffer);
  lookup.addEventListener('click', event => {
    const choice = event.target.closest('.word-choice');
    if (!choice) return;
    if (!canReplace()) {
      selectWord(choice.textContent);
      lookup.scrollTop = 0;
      return;
    }
    const start = poem.selectionStart;
    const end = poem.selectionEnd;
    const original = poem.value.slice(start,end);
    const word = choice.textContent;
    offer.textContent = 'Reemplazar «' + original + '» por «' + word + '»';
    offer.hidden = false;
    lookup.scrollTop = 0;
    offer.onclick = () => {
      if (poem.selectionStart !== start || poem.selectionEnd !== end || poem.value.slice(start,end) !== original) return resetOffer();
      poem.focus({preventScroll:true});
      // Native insertion keeps Ctrl+Z available. Fall back for engines without insertText.
      if (!document.execCommand('insertText',false,word)) {
        poem.setRangeText(word,start,end,'end');
        poem.dispatchEvent(new Event('input',{bubbles:true}));
      }
      resetOffer();
      if (mobile.matches) lookup.open = false;
    };
  });
  page.append(lookup);
  document.querySelector('.poem-actions .top-action-group').append(document.querySelector('.quick-controls .quick-control-group'));
  root.classList.add('workbench');
  outer.classList.add('workbench-shell');
  mountPaperSelector(root, outer);

  function dismissMenus() {
    outer.classList.remove('nav-open','views-open');
    tool('view').ariaExpanded = tool('menu').ariaExpanded = 'false';
  }
  function sync() {
    const tab = lookup.open ? lookup.dataset.tab : '';
    if (tab === 'notes') frame.refreshNotes();
    back.hidden = !lookup.open;
    for (const button of bar.querySelectorAll('[data-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode.value && !lookup.open));
    }
    for (const name of ['dictionary','rhymes','notes']) {
      tool(name).setAttribute('aria-pressed', String(tab === name));
    }
    tool('settings').ariaExpanded = String(settings.open);
    menuConfig.ariaExpanded = String(settings.open);
    tool('view').title = mode.selectedOptions[0]?.textContent || 'Vista';
    root.classList.toggle('reference-open',lookup.open);
    root.classList.toggle('phone-desk',mobile.matches);
    types.querySelector('strong').textContent = tab === 'notes' ? 'Notas' : tab === 'rhymes' ? 'Rimas' : 'Diccionario';
    position();
    parent.dispatchEvent(new parent.Event('workshop:panel'));
  }
  // Only expose view controls. Restoring a panel must leave the live draft intact.
  frame.workshopPanel = {
    read: () => ({document:documentRef(),mode:mode.value, focus:root.classList.contains('focus-writing'),
      tab:lookup.open ? lookup.dataset.tab : '', settings:settings.open, query:search.value}),
    restore(saved,editor,focusChange) {
      if(editor&&!focusChange&&saved.document)restoreDocument(saved.document);
      const focused=editor&&!!saved.focus;
      if(focused!==root.classList.contains('focus-writing'))setFocus(focused);
      if (mode.value !== saved.mode) {
        mode.value = saved.mode;
        mode.dispatchEvent(new Event('change',{bubbles:true}));
      }
      if (search.value !== saved.query) selectWord(saved.query);
      lookup.dataset.tab = saved.tab;
      lookup.open = !!saved.tab;
      settings.open = saved.settings;
      sync();
    }
  };
  // The iframe grows with long poems. Anchor the reference panel to the visible
  // portion of the *parent* page, including when a phone keyboard is open.
  function position() {
    const vv = parent.visualViewport;
    const top = vv?.offsetTop || 0;
    const height = vv?.height || parent.innerHeight;
    const keyboard = Math.max(0, parent.innerHeight - height - top);
    bar.style.setProperty('--keyboard',keyboard+'px');
    if (!lookup.open || host.hidden) return;
    const origin = frame.getBoundingClientRect().top + page.getBoundingClientRect().top;
    const dock = bar.offsetHeight;
    const available = height - dock - 18;
    const h = mobile.matches ? Math.min(360,Math.max(152,available*.54)) : Math.max(220,Math.min(670,available));
    root.style.setProperty('--reference-height',Math.round(h)+'px');
    const y = mobile.matches ? top + height - dock - h + 1 : top + dock + 10;
    const bound = Math.max(0,page.offsetHeight-h);
    lookup.style.top = Math.max(0,Math.min(bound,y-origin))+'px';
  }
  function showReference(tab) {
    const same = lookup.open && lookup.dataset.tab === tab;
    settings.open = false;
    lookup.dataset.tab = tab;
    selectionChanged();
    if (tab !== 'notes' && !same && !lookup.open) {
      const start = poem.selectionStart;
      const end = poem.selectionEnd;
      if (mode.value === 'analysis') { /* The analysis handles its own selection. */ }
      else if (start !== end) selectWord(poem.value.slice(start,end));
      else if (document.activeElement === poem || !lookup.open) {
        const left = poem.value.slice(0,start).match(/[\p{L}\p{M}]+$/u)?.[0] || '';
        const right = poem.value.slice(start).match(/^[\p{L}\p{M}]+/u)?.[0] || '';
        if (left || right) selectWord(left + right);
      }
    }
    lookup.open = !same;
    sync();
    if (same && mode.value !== 'analysis') poem.focus({preventScroll:true});
    else if (!same) {
      lookup.scrollTop = 0;
      if (tab === 'notes') note.querySelector('textarea').focus({preventScroll:true});
      else if (!mobile.matches && poem.selectionStart === poem.selectionEnd) { search.focus({preventScroll:true});search.select(); }
    }
  }
  function configure() {
    dismissMenus();
    lookup.open = false;
    settings.open = !settings.open;
    sync();
    if (settings.open) parent.scrollTo({top:0,behavior:'instant'});
  }
  menuConfig.onclick = configure;
  types.querySelector('button').onclick = () => {
    lookup.open = false;sync();
    if (mode.value !== 'analysis') poem.focus({preventScroll:true});
  };
  bar.addEventListener('click',event => {
    const button = event.target.closest('button');
    if (!button) return;
    const op = button.dataset.tool;
    const next = button.dataset.mode;
    const expanded = button.ariaExpanded === 'true';
    dismissMenus();
    if (op === 'return-analysis') {
      lookup.open = false;
      mode.value = mobile.matches || mode.value === 'analysis' ? 'analysis' : 'both';
      mode.dispatchEvent(new Event('change',{bubbles:true}));
      if (mobile.matches) parent.scrollTo({top:0,behavior:'instant'});
      tool('dictionary').focus({preventScroll:true});
    } else if (next) {
      lookup.open = settings.open = false;
      mode.value = next;
      mode.dispatchEvent(new Event('change',{bubbles:true}));
      sync();
      if (mobile.matches) parent.scrollTo({top:0,behavior:'instant'});
    } else if (op === 'view' || op === 'menu') {
      outer.classList.toggle(op === 'view' ? 'views-open' : 'nav-open',!expanded);
      button.ariaExpanded = String(!expanded);
    } else if (op === 'settings') configure();
    else if (op === 'focus' || op === 'exit') focus.click();
    else showReference(op);
  });
  const closePopups = event => {
    if (!bar.contains(event.target) && !side.contains(event.target)) dismissMenus();
  };
  parent.document.addEventListener('pointerdown',closePopups);
  document.addEventListener('pointerdown',closePopups);
  side.addEventListener('click',event => { if (event.target.closest('button,a')) dismissMenus(); });
  function escape(event) {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]') || parent.document.querySelector('dialog[open]')) return;
    if (root.classList.contains('focus-writing')) {
      event.preventDefault();
      if (!event.repeat) focus.click();
    }
    else if (outer.matches('.nav-open,.views-open')) dismissMenus();
    else if (lookup.open) types.querySelector('button').click();
    else if (settings.open) configure();
  }
  window.addEventListener('keydown',escape);
  parent.addEventListener('keydown',escape);
  search.addEventListener('input',sync);
  mode.addEventListener('change',sync);
  lookup.addEventListener('toggle',sync);
  settings.addEventListener('toggle',sync);
  mobile.addEventListener('change',() => {dismissMenus();sync();});
  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(()=>{scheduled=false;position();});
  }
  for (const target of [parent,parent.visualViewport]) {
    target?.addEventListener('resize',schedule);
    target?.addEventListener('scroll',schedule,{passive:true});
  }
  new ResizeObserver(schedule).observe(page);
  new ResizeObserver(schedule).observe(bar);
  new MutationObserver(sync).observe(mode,{attributes:true,attributeFilter:['data-current']});
  new MutationObserver(sync).observe(host,{attributes:true,attributeFilter:['hidden']});
  sync();
}
