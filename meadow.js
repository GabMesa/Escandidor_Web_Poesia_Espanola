import { populatePapers, preferredPaper } from './papers.js';
import { COLOR_PICKER_PALETTE, COLOR_INTENSITIES, showPoemColorPicker } from './poem-color-picker.js';
(() => {
  const story = document.querySelector('.meadow');
  const view = story.querySelector('.meadow-view');
  const frame = document.getElementById('live-poem');
  const holder = frame.parentNode;
  const steps = [...story.querySelectorAll('.meadow-foot nav button')];
  const note = document.getElementById('meadow-note');
  const root = story.closest('.embedded') || window;
  const lines = [
    'Mi verso es de un verde claro',
    'Y de un carmín encendido:',
    'Mi verso es un ciervo herido',
    'Que busca en el monte amparo.'
  ];
  const action = story.querySelector('#meadow-try');
  const go = story.querySelector('.meadow-go');
  const sample = story.querySelector('.meadow-sample');
  const title = story.querySelector('#intro-title');
  const author = story.querySelector('.meadow-author');
  const label = story.querySelector('.meadow-label');
  const palette = story.querySelector('#meadow-palette');
  const paperChoice = story.querySelector('.meadow-paper select');
  populatePapers(paperChoice);
  function setPaper() {
    const page = frame.contentDocument?.documentElement;
    if (!page) return;
    page.dataset.paper = paperChoice.value;
    page.dataset.theme = paperChoice.selectedOptions[0].parentElement.dataset.mode;
    sample.classList.toggle('night', page.dataset.theme === 'dark');
    sample.dataset.paper = paperChoice.value;
  }
  function followTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    paperChoice.value = preferredPaper(dark ? 'dark' : 'light');
    setPaper();
  }
  paperChoice.onchange = setPaper;
  new MutationObserver(followTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  followTheme();
  let tint = '', intensity = 'medium';
  function paint(color, level = intensity) {
    tint = color;
    intensity = level;
    const sheet = frame.contentDocument?.querySelector('.input-panel');
    for (const target of [sheet, sample]) {
      if (!target) continue;
      target.style.setProperty('--demo-tint', color || 'transparent');
      target.style.setProperty('--demo-strength', (color ? COLOR_INTENSITIES[level].surface : 0) + '%');
    }
    for (const swatch of palette.parentElement.querySelectorAll('[data-swatch]')) {
      swatch.setAttribute('aria-pressed', String(swatch.dataset.swatch === color.toUpperCase()));
    }
  }
  for (const [index, name] of [[-1,'Natural'],[0,'Coral'],[2,'Trigo'],[4,'Menta'],[5,'Cielo'],[6,'Lavanda']]) {
    const button = document.createElement('button');
    button.type = 'button';
    const color = COLOR_PICKER_PALETTE[index] || '';
    button.dataset.swatch = color;
    button.style.setProperty('--swatch', color || '#fffdf6');
    button.setAttribute('aria-label', name);
    button.title = name;
    button.onclick = () => paint(color);
    palette.before(button);
  }
  palette.onclick = () => showPoemColorPicker({
    title:'Color del poema', current:tint || COLOR_PICKER_PALETTE[4],
    previewIntensity:intensity, onAccept:paint, showDefaultAction:true, onDefault:() => paint('')
  });
  const poet = story.querySelector('.little-poet');
  const ink = poet.querySelectorAll('.poet-ink rect');
  const headings = [title.innerHTML, 'Dos vocales, <br><em>un sonido.</em>', 'El pulso <br><em>del verso.</em>', 'Palabras que <br><em>se responden.</em>', 'La palabra <br><em>precisa.</em>', 'Volvé a <br><em>un borrador.</em>', 'Del poema <br><em>al certamen.</em>', 'La última <br><em>lectura.</em>'];
  const topics = ['Escandidor · Taller de poesía','Sinalefa','Acentos','Rimas','Consultas','Biblioteca','Concursos y recordatorios','Exportación'];
  const notes = [
    note.textContent,
    'Leé «ciervo» y «herido» por separado. El verso tiene nueve sílabas.',
    'Leé el último verso en voz alta. Las sílabas fuertes caen en las posiciones 2, 5 y 7.',
    'La rima consonante repite vocales y consonantes. «Claro» rima con «amparo» y «encendido» con «herido».',
    'Seleccioná «ciervo» para consultar su significado sin salir del poema.',
    'Guardá cada lectura con un nombre. Buscala por palabra, etiqueta o color y recuperala cuando quieras.',
    'Elegí los poemas, prepará la portada y la plica. Anotá los cierres y pasalos al calendario.',
    'Descargá el poema o creá un video que muestre cómo cambió entre borradores.'
  ];
  const limits = [0,.22,.375,.515,.64,.745,.835,.92,1];
  const stops = [0,.245,.475,.607,.667,.795,.884,.97];
  const samples = [
    ['Biblioteca', 'Versos sencillos · V',
      '<div class="sample-tags"><span>José Martí</span><span>Octosílabos</span></div><div class="sample-line"><b>01</b> «vo» y «he» separados <small>9 sílabas</small></div><div class="sample-line"><b>02</b> Sinalefa «vo‿he» <small>8 sílabas</small></div>',
      'Mi verso es un ciervo herido'],
    ['Concursos','Preparar la entrega',
      '<div class="sample-line"><b>✓</b> Selección <small>1 poema</small></div><div class="sample-line"><b>✓</b> Portada y plica <small>Por separado</small></div><div class="sample-line"><b>◷</b> Aviso de cierre <small>Calendario</small></div>',
      'Revisá las bases antes de enviar.'],
    ['Compartir','Versos sencillos · V',
      '<blockquote>'+lines.join('<br>')+'</blockquote>',
      'PDF &nbsp; · &nbsp; DOCX &nbsp; · &nbsp; Markdown &nbsp; · &nbsp; Video']
  ];
  const clamp = n => Math.max(0, Math.min(1, n));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const motion = () => document.body.dataset.motion !== 'off';
  const offset = () => root === window ? 0 : root.getBoundingClientRect().top;
  const distance = () => story.offsetHeight - view.offsetHeight;
  let ready = false, previous = '', scheduled = false;
  let current = -1, manual = null;
  function render() {
    scheduled = false;
    const t = clamp((offset() - story.getBoundingClientRect().top) / distance());
    const step = limits.slice(1,-1).filter(v => v <= t).length;
    const progress = clamp((t-limits[step])/(limits[step+1]-limits[step]));
    const moving = motion();
    // Quantized frames keep the ink strokes aligned to the pixel grid.
    const tick = Math.floor(t * 240);
    const line = Math.min(2, Math.floor(t * 3));
    const pen = (t * 3 - line) * 8;
    const stroke = t * (reduced.matches ? 20 : 80) * Math.PI;
    // The notebook advances with the page even when motion is reduced.
    ink.forEach((row,i) => row.setAttribute('width',i < line ? 8 : i === line ? pen : 0));
    poet.style.setProperty('--stroke', (2 + pen + (moving ? Math.sin(stroke) : 0)) + 'px');
    poet.style.setProperty('--reach',1 + (2 + pen) / 13);
    poet.style.setProperty('--lift', (line * 2 - 2 - (moving ? Math.abs(Math.cos(stroke)) : 0)) + 'px');
    poet.style.setProperty('--nod', moving && tick%16 >= 8 ? '1px' : '0px');
    poet.style.setProperty('--angle', (moving ? (reduced.matches ? 5 : 19) * Math.sin(stroke) : 0)+'deg');
    poet.style.setProperty('--wind', moving && tick%12 >= 6 ? '-1px' : '0px');
    if (step !== current) {
      current = step;
      manual = null;
      label.textContent = topics[step];
      title.innerHTML = headings[step];
      author.hidden = step !== 0;
      action.hidden = step !== 1 && step !== 3 && step !== 4;
      go.hidden = !action.hidden;
      go.href = ['/taller/?view=editor','','/taller/','','','/taller/?view=library','/taller/?view=contests','/taller/'][step] || '/taller/';
      go.textContent = (['Empezar a escribir','','Probar con mi verso','','','Abrir la biblioteca','Ver mis concursos','Abrir el taller'][step])+'  →';
      sample.hidden = step < 5;
      frame.hidden = !sample.hidden;
      if (step >= 5) {
        const [topic,name,content,footer] = samples[step-5];
        sample.querySelector('strong').textContent = topic;
        sample.querySelector('.sample-body').innerHTML = '<small>Ejemplo</small><h2>'+name+'</h2>'+content+'<p>'+footer+'</p>';
      }
      steps.forEach((button,i) => button.setAttribute('aria-current',String(step === i)));
      fit();
    }
    steps.forEach((button,i) => {
      const amount = i<step ? 1 : i===step ? Math.max(.08,progress) : 0;
      button.style.setProperty('--fill',amount*100+'%');
    });
    if (step >= 5) {
      const reveal = motion() ? clamp(progress*2.4) : 1;
      sample.style.setProperty('--reveal',reveal);
      const rows = sample.querySelectorAll('.sample-line');
      rows.forEach((row,i) => row.classList.toggle('picked', !motion() || progress >= (i+.25)/(rows.length+1)));
      sample.querySelector('blockquote')?.style.setProperty('--lines',motion()?clamp(progress*1.65):1);
      if (note.textContent !== notes[step]) note.textContent = notes[step];
      return;
    }
    const first = lines.slice(0,3).join('\n');
    const split = step === 1 && (manual ?? progress < .45);
    const vowel = step === 3 && (manual ?? progress < .4);
    const dictionary = step === 4 && (manual ?? progress < .5);
    const lesson = ['write','join','stress','rhyme',dictionary ? 'dictionary' : 'rhymes'][step];
    const description = step === 4 && !dictionary ? 'Probá una rima para «herido». «Encendido» ya está en el verso anterior. ¿Qué cambiaría con «olvido»?'
      : step === 1 ? (split ? notes[1] : 'La h es muda. Al unir «vo» y «he» en una sinalefa, el verso vuelve a ocho sílabas.')
      : vowel ? 'La rima asonante compara vocales. Escuchá la a y la o en «claro» y «amparo».' : notes[step];
    if (note.textContent !== description) note.textContent = description;
    if (!action.hidden) {
      const caption = step === 4 ? (dictionary ? 'Buscar rimas' : 'Ver definición') : step === 1 ? (split?'Unir vo + he':'Separar vo‿he') : (vowel?'Ver rima consonante':'Ver rima asonante');
      if (action.textContent !== caption) action.textContent = caption;
      action.onclick = () => {manual = !(step === 4 ? dictionary : step === 1 ? split : vowel);render();};
    }
    const n = Math.round(23 + (first.length-23)*clamp(t/.198));
    let text = first.slice(0,n);
    if (step >= 2) text += '\n' + lines[3];
    const font = 'eb-garamond';
    const key = [text,lesson,split,vowel].join('|');
    if (!ready) return;
    if (lesson === 'stress') {
      const beat = motion() ? Math.min(8,Math.floor(progress*10)+1) : 0;
      frame.contentDocument.documentElement.dataset.pulse = beat;
    }
    if (previous === key) return;
    previous = key;
    fit();
    frame.contentWindow.postMessage({
      type:'demo:load', title:'Versos sencillos · V', text, font, lesson,
      rhymeMode:vowel ? 'asonante' : 'consonante',
      cursor:step === 1 ? first.length : text.length,
      sinalefaOverrides:split ? {'2:4':false} : {}
    },location.origin);
  }

  function schedule() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(render); }
  }
  function fit() {
    const paper = frame.contentDocument?.querySelector('.input-panel');
    if (!paper || frame.hidden) { holder.style.height = "";return; }
    const natural = Math.ceil(paper.getBoundingClientRect().height)+2;
    const mobile = matchMedia('(max-width:680px) and (min-height:481px)').matches;
    const available=story.querySelector('.meadow-layout').clientHeight;
    const room = mobile ? available - story.querySelector('.meadow-copy').offsetHeight - 30 : available;
    const scale = Math.min(1,Math.max(.4,room/natural));
    frame.style.height = natural+'px';
    frame.style.transform = 'scale('+scale+')';
    frame.style.transformOrigin = mobile ? 'top center' : 'top right';
    holder.style.height = natural*scale+'px';
  }
  const observer = new ResizeObserver(fit);
  function connect() {
    const doc = frame.contentDocument;
    if (!doc?.documentElement?.classList.contains('desk-demo')) return;
    observer.disconnect();
    observer.observe(doc.querySelector('.input-panel'));
    observer.observe(story.querySelector('.meadow-copy'));
    setPaper();
    paint(tint);
    ready = true;
    previous = '';
    fit();
    render();
  }
  window.addEventListener('message', event => {
    if (event.source === frame.contentWindow && event.origin === location.origin && event.data?.type === 'demo:ready') connect();
  });
  frame.addEventListener('load',connect);
  steps.forEach((button,i) => button.onclick = () => {
    const top = story.getBoundingClientRect().top - offset() + distance()*stops[i];
    root.scrollBy({top,behavior:motion() && !reduced.matches ? 'smooth' : 'instant'});
  });
  root.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',() => { fit();schedule(); });
  document.getElementById('motion-toggle')?.addEventListener('click',schedule);
  reduced.addEventListener('change',schedule);
  connect();
  render();
})();

const menuButton=document.querySelector('.home-menu');
if(menuButton){
  const closeMenu=()=>menuButton.setAttribute('aria-expanded','false');
  menuButton.onclick=()=>menuButton.setAttribute('aria-expanded',String(menuButton.getAttribute('aria-expanded')!=='true'));
  document.addEventListener('click',e=>{if(!menuButton.contains(e.target)&&(!e.target.closest('#home-links')||e.target.closest('a')))closeMenu()});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&menuButton.getAttribute('aria-expanded')==='true'){closeMenu();menuButton.focus()}
  });
}
