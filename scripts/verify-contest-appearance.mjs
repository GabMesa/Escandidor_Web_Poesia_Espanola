import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {WebSocket} from 'ws';
const base=process.env.WORKSHOP_QA_ORIGIN||'http://localhost:8794',port=9266;
if(process.argv[2]&&base.startsWith('https:'))throw Error('Los poemas privados se prueban solo en local.');
const longPoem=process.argv[2]?await readFile(process.argv[2],'utf8'):Array.from({length:75},(_,i)=>'Verso '+(i+1)+': la memoria del río permanece.').join('\n');
const browser=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${port}`,`--user-data-dir=${process.cwd()}\\.wrangler\\contest-appearance-qa`,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket,send;const errors=[];
try{
 let targets;for(let i=0;i<50;i++){try{targets=await fetch(`http://127.0.0.1:${port}/json`).then(r=>r.json());break;}catch{await sleep(100);}}
 socket=new WebSocket(targets.find(t=>t.type==='page'&&!t.url.startsWith('edge://')).webSocketDebuggerUrl);await new Promise(r=>socket.once('open',r));
 let id=0;const pending=new Map();socket.on('message',raw=>{const m=JSON.parse(raw);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id);}});
 send=(method,params={})=>new Promise((ok,fail)=>{const key=++id;pending.set(key,m=>m.error?fail(Error(JSON.stringify(m.error))):ok(m.result));socket.send(JSON.stringify({id:key,method,params}));});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression:'(()=>eval('+JSON.stringify(expression)+'))()',awaitPromise:true,returnByValue:true,userGesture:true});assert.equal(r.exceptionDetails,undefined,JSON.stringify(r.exceptionDetails));return r.result.value;};
 const until=async expression=>{for(let i=0;i<300;i++){if(await ev(expression))return;await sleep(100);}console.log('UI state:',await ev("({view:window.app?.workshop?.view,opening:window.app?.workshop?.openingEditorId,toast:document.querySelector('#toast')?.textContent})"));throw Error('Timeout: '+expression+' '+JSON.stringify(errors));};
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});await send('Network.clearBrowserCookies');await send('Storage.clearDataForOrigin',{origin:base,storageTypes:'local_storage,indexeddb'});await send('Emulation.setDeviceMetricsOverride',{width:1600,height:1050,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:base+'/taller/?view=library'});
 await until(`import('/application-state.js').then(m=>m.applicationState.workshop?.startupComplete)`);
 await ev(`(async()=>{window.app=(await import('/application-state.js')).applicationState;window.storage=(await import('/poem-storage.js')).poemStorage;const model=await import('/taller/model.js');const version=(id,text,savedAt,n=1)=>({id,poemTitle:id.startsWith('a')?'Un poema elegido':id.startsWith('b')?'El poema más reciente':'Un poema de invierno',poemText:text,savedAt,versionNumber:n,settings:{poemFont:'atkinson'},kind:'manual'});window.longPoem=${JSON.stringify(longPoem)};const memory={schemaVersion:2,poems:{'local:a':[version('a1',longPoem,'2026-01-01'),version('a2','La tarde vuelve al río.\\nY el agua nos devuelve otra canción.','2026-02-01',2)],'local:b':[version('b1','Las hojas nuevas\\nconversan con la luz.','2026-10-14')],'local:c':[version('c1','Silencio de invierno.\\nUna estrella en la ventana.','2026-03-01')]},trash:{}};storage.setItem('escandador.poemMemory.v1',JSON.stringify(memory));storage.setItem('escandador.poemMemory.anonymous.v1',JSON.stringify(memory));await storage.flush();app.workshop.data.contests=[{id:'qa',name:'Certamen de poesía del río',country:'Uruguay',organizer:'Casa de la poesía',delivery:'Correo electrónico',rules:'Una selección de poemas para compartir.',status:'preparing',selections:[{poemId:'local:local:a',versionId:'a1'}],snapshots:[],profile:model.defaultContestProfile(),reminders:[],reviewed:true}];app.workshop.data.tagCatalog=['río','naturaleza'];app.workshop.data.tagColors={'río':'#205EA6','naturaleza':'#879A39'};app.workshop.data.localTags={'local:local:a':['río'],'local:local:b':['naturaleza'],'local:local:c':['naturaleza']};app.workshop.data.preferences.poemColors={'local:local:a':'#A02F6F','local:local:b':'#879A39','local:local:c':'#205EA6'};document.querySelector('[data-view=contests]').click();document.querySelector('[data-action=open-contest]').click();})()`);
 assert.deepEqual(await ev(`[...document.querySelectorAll('[data-contest-poem]')].map(e=>e.dataset.contestPoem)`),['local:local:a','local:local:b','local:local:c']);
 assert.ok(await ev(`document.querySelector('[data-contest-preview]').textContent.includes(longPoem.split('\\n')[0])`));
 assert.deepEqual(await ev(`[...document.querySelectorAll('[data-contest-poem]')].map(row=>getComputedStyle(row).borderLeftColor)`),['rgb(160, 47, 111)','rgb(135, 154, 57)','rgb(32, 94, 166)']);
 await ev(`window.versionSelect=document.querySelector('[data-version-poem="local:local:b"]');versionSelect.focus();window.dispatchEvent(new Event('focus'))`);
 assert.equal(await ev(`versionSelect.isConnected&&!versionSelect.disabled`),true);
 await ev(`versionSelect.value='b1';versionSelect.dispatchEvent(new Event('change',{bubbles:true}))`);
 assert.equal(await ev(`app.workshop.data.contests[0].selections.find(s=>s.poemId==='local:local:b').versionId`),'b1');
 await ev(`document.querySelector('[data-associate="local:local:b"]').click()`);
 await ev(`document.querySelector('[data-associate="local:local:b"]').click()`);
 assert.deepEqual(await ev(`[...document.querySelectorAll('[data-contest-poem]')].map(e=>e.dataset.contestPoem)`),['local:local:b','local:local:a','local:local:c']);
 await ev(`document.querySelector('[data-associate="local:local:b"]').click();document.querySelector('[data-version-poem="local:local:a"]').value='a2';document.querySelector('[data-version-poem="local:local:a"]').dispatchEvent(new Event('change',{bubbles:true}))`);
 assert.ok(await ev(`document.querySelector('[data-contest-preview]').textContent.includes('La tarde vuelve')`));
 await ev(`document.querySelector('[data-version-poem="local:local:a"]').value='a1';document.querySelector('[data-version-poem="local:local:a"]').dispatchEvent(new Event('change',{bubbles:true}))`);
 assert.ok(await ev(`(()=>{const preview=document.querySelector('[data-contest-preview]');return preview.clientHeight>=preview.scrollHeight&&getComputedStyle(preview).overflowY==='visible'})()`));
 assert.equal(await ev(`getComputedStyle(document.querySelector('[data-action=contest-filter-tag][data-tag=naturaleza]')).backgroundColor`),'rgb(135, 154, 57)');
 await mkdir('qa/concursos-apariencia',{recursive:true});
 const shot=async name=>{await ev(`document.querySelector('.contest-poems-panel')?.scrollIntoView({block:'start'})`);await sleep(200);const s=await send('Page.captureScreenshot',{format:'png'});await writeFile('qa/concursos-apariencia/'+name+'.png',Buffer.from(s.data,'base64'));};
 await shot('01-concurso');
 await ev(`document.querySelector('#contest-selected-only').click()`);assert.equal(await ev(`document.querySelectorAll('[data-contest-poem]').length`),1);
 await ev(`document.querySelector('#contest-selected-only').click();document.querySelector('[data-action=contest-filter-tag][data-tag=naturaleza]').click()`);assert.equal(await ev(`document.querySelectorAll('[data-contest-poem]').length`),2);
 await ev(`document.querySelector('[data-action=contest-clear-tags]').click();const input=document.querySelector('#contest-poem-search');input.value='invierno';input.dispatchEvent(new Event('input',{bubbles:true}));`);assert.equal(await ev(`document.querySelectorAll('[data-contest-poem]').length`),1);
 await ev(`const input=document.querySelector('#contest-poem-search');input.value='';input.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-contest-poem="local:local:b"] strong').click()`);assert.ok(await ev(`document.querySelector('[data-contest-preview]').textContent.includes('Las hojas nuevas')`));
 await ev(`document.querySelector('[data-action=open-contest-poem][data-id="local:local:a"]').click()`);await until(`app.workshop.view==='editor'&&!app.workshop.openingEditorId`);
 await until(`(()=>{const input=document.querySelector('#workshop-editor').contentDocument.querySelector('#poemInput');return input.value===longPoem&&input.clientHeight>=input.scrollHeight-1})()`);
 await ev(`document.querySelector('#workshop-editor').contentDocument.querySelector('#fontSizeUp').click()`);
 await until(`(()=>{const input=document.querySelector('#workshop-editor').contentDocument.querySelector('#poemInput');return input.clientHeight>=input.scrollHeight-1})()`);
 await ev(`window.originalColors=JSON.stringify(app.workshop.data.preferences.poemColors);window.originalText=JSON.stringify(JSON.parse(storage.getItem('escandador.poemMemory.v1')).poems);`);
 const setAppearance=async scope=>{
  await ev(`document.querySelector('[data-action=appearance-preferences]').click();document.querySelector('[data-appearance-pick]').click();document.querySelector('.shared-color-picker [data-color="#205EA6"]').click();document.querySelector('.shared-color-picker [data-picker=accept]').click();const form=document.querySelector('#visual-preferences-form');form.elements.scope.value='${scope}';`);
  if(scope==='workshop'){await shot('02-preferencias');}
  await ev(`document.querySelector('#visual-preferences-form').requestSubmit()`);await until(`!document.querySelector('#modal').open`);
 };
 await setAppearance('workshop');
 assert.equal(await ev(`document.documentElement.style.getPropertyValue('--working-poem-color')`),'#205EA6');
 assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.documentElement.style.getPropertyValue('--poem-color')`),'#A02F6F');
 await setAppearance('all');assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.documentElement.style.getPropertyValue('--poem-color')`),'#205EA6');
 await ev(`document.querySelector('[data-view=library]').click();window.setMesaTheme('dark')`);await shot('03-biblioteca-azul-oscuro');
 await setAppearance('poem');assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.documentElement.style.getPropertyValue('--poem-color')`),'#A02F6F');
 assert.equal(await ev(`JSON.stringify(app.workshop.data.preferences.poemColors)===originalColors`),true);
 assert.equal(await ev(`JSON.stringify(JSON.parse(storage.getItem('escandador.poemMemory.v1')).poems)===originalText`),true);
 await ev(`document.querySelector('[data-action=appearance-preferences]').click();const form=document.querySelector('#visual-preferences-form');form.elements.color.value='#879A39';form.elements.newPoems.checked=true;form.elements.scope.value='poem';form.requestSubmit()`);await until(`!document.querySelector('#modal').open`);
 await ev(`document.querySelector('[data-action=new-poem]').click()`);await until(`app.workshop.view==='editor'&&!app.workshop.openingEditorId`);
 assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.documentElement.style.getPropertyValue('--poem-color')`),'#879A39');
 await ev(`const d=document.querySelector('#workshop-editor').contentDocument;d.querySelector('#poemTitle').value='Poema nuevo de prueba';d.querySelector('#poemInput').value='Un verso recién llegado.';d.querySelector('#poemInput').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-account=retry]').click()`);
 await until(`Object.values(JSON.parse(storage.getItem('escandador.poemMemory.v1')).poems).some(versions=>versions[0].poemTitle==='Poema nuevo de prueba')`);
 await ev(`document.querySelector('[data-view=library]').click();document.querySelector('[data-tab=poems]').click()`);
 assert.ok(await ev(`[...document.querySelectorAll('.library-row')].some(row=>row.textContent.includes('Poema nuevo de prueba')&&row.style.getPropertyValue('--row-color')==='#879A39')`));
 assert.equal(await ev(`app.workshop.data.preferences.poemColors['local:local:a']`),'#A02F6F');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await ev(`document.querySelector('[data-view=contests]').click();document.querySelector('[data-action=open-contest]').click()`);await shot('04-movil');
 assert.equal(await ev(`document.documentElement.scrollWidth<=innerWidth`),true);
 await ev(`document.querySelector('[data-action=open-contest-poem][data-id="local:local:a"]').click()`);await until(`app.workshop.view==='editor'&&!app.workshop.openingEditorId`);
 await until(`(()=>{const input=document.querySelector('#workshop-editor').contentDocument.querySelector('#poemInput');return input.value===longPoem&&input.clientHeight>=input.scrollHeight-1})()`);
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 assert.equal(await ev(`(()=>{const node=document.createElement('span');node.className='loading-spinner';document.body.append(node);const animation=getComputedStyle(node).animationName;node.remove();return animation;})()`),'preview-fade');
 await ev(`window.quotedPoem='> Una cita que no debe escandirse\\nEl poeta canta\\n  >> Una aclaración aparte\\nLa luna alumbra\\n\\n> Otra cita\\nEl río pasa';const input=document.querySelector('#workshop-editor').contentDocument.querySelector('#poemInput');input.value=quotedPoem;input.dispatchEvent(new Event('input',{bubbles:true}))`);
 await until(`document.querySelector('#workshop-editor').contentDocument.querySelectorAll('.analysis-row').length===3`);
 assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.querySelector('#poemInput').value`),await ev('quotedPoem'));
 assert.deepEqual(await ev(`[...document.querySelector('#workshop-editor').contentDocument.querySelectorAll('.verse-index-col')].map(n=>n.textContent.trim())`),['1','2','3']);
 assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.querySelector('#stanzaSummaryBadge').textContent`),'2-1');
 assert.ok(await ev(`!document.querySelector('#workshop-editor').contentDocument.querySelector('#analysisTextOutput').textContent.includes('Una cita')`));
 await ev(`document.querySelector('#workshop-editor').contentDocument.querySelector('.sinalefa-toggle[data-line="3"][data-boundary="1"]').click()`);
 assert.equal(await ev(`document.querySelector('#workshop-editor').contentWindow.eval("import('/application-state.js').then(m=>Object.hasOwn(m.applicationState.editor.sinalefaOverrides,'3:1'))")`),true);
 // Joined syllables retain punctuation but never the source word spacing.
 for(const [text,boundary,label] of [['Allá, en',0,'llá,en'],['áspera. y',0,'ra.y'],['butiá, y es',1,'tiá,yes']]){
  await ev(`const input=document.querySelector('#workshop-editor').contentDocument.querySelector('#poemInput');input.value=${JSON.stringify(text)};input.dispatchEvent(new Event('input',{bubbles:true}))`);
  await until(`document.querySelector('#workshop-editor').contentDocument.querySelector('.sinalefa-toggle[data-line="0"][data-boundary="${boundary}"]')`);
  await ev(`const d=document.querySelector('#workshop-editor').contentDocument;for(let i=0;i<=${boundary};i++){const button=d.querySelector('.sinalefa-toggle.is-inactive[data-line="0"][data-boundary="'+i+'"]');button?.click()}`);
  assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.querySelector('.sinalefa-toggle.is-active').textContent.replace('triptongo','')`),label);
  assert.ok(await ev(`!document.querySelector('#workshop-editor').contentDocument.querySelector('#analysisTextOutput').textContent.includes(', ')`));
  assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.querySelector('#poemInput').value`),text);
  if(boundary===0){
   await ev(`document.querySelector('#workshop-editor').contentDocument.querySelector('.sinalefa-toggle.is-active').click()`);
   assert.equal(await ev(`document.querySelector('#workshop-editor').contentDocument.querySelector('.sinalefa-toggle.is-inactive').textContent`),label.replace(/([,.])/, '$1 '));
  }
 }
 // General cuts work with free meter and fixed targets; verse numbers are
 // a separate filter. Per-count cuts and explicit slashes remain available.
 const editorDoc=`document.querySelector('#workshop-editor').contentDocument`;
 await send('Emulation.setDeviceMetricsOverride',{width:1600,height:1050,deviceScaleFactor:1,mobile:false});
 const setEditorInput=async(id,value)=>ev(`const input=${editorDoc}.querySelector('#${id}');input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('input',{bubbles:true}))`);
 await setEditorInput('syllablePattern','');await setEditorInput('hemistichVerses','');
 await setEditorInput('poemInput','Remando tranquilo me arrimo a tus costas\\nRemando tranquilo me arrimo a tus costas'.replaceAll('\\n','\n'));
 await setEditorInput('hemistichSplit','6');
 await until(`${editorDoc}.querySelectorAll('.hemistich-marker').length===2`);
 assert.ok(await ev(`${editorDoc}.querySelector('#hemistichSplit').type==='text'`));
 assert.deepEqual(await ev(`[...${editorDoc}.querySelectorAll('.visual-col')].map(n=>n.textContent.split('/')[0].trim())`),['Re-man-do tran-qui-lo','Re-man-do tran-qui-lo']);
 await ev(`window.setMesaTheme('light');${editorDoc}.querySelector('.config-shell').open=true;document.querySelector('#workshop-editor').scrollIntoView({block:'start'});`);
 await sleep(200);await mkdir('qa/hemistiquios',{recursive:true});
 await writeFile('qa/hemistiquios/01-corte-seis.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
 await setEditorInput('hemistichVerses','2');
 assert.deepEqual(await ev(`[...${editorDoc}.querySelectorAll('.analysis-row')].map(n=>n.querySelectorAll('.hemistich-marker').length)`),[0,1]);
 await setEditorInput('hemistichVerses','');await setEditorInput('syllablePattern','12');
 assert.equal(await ev(`${editorDoc}.querySelectorAll('.hemistich-marker').length`),2);
 await ev(`${editorDoc}.querySelector('[data-add-hemi="12"]').click()`);
 assert.equal(await ev(`${editorDoc}.querySelector('#hemistichSplit').value`),'6');
 await ev(`const input=${editorDoc}.querySelector('[data-hemi-count="12"]');input.value='3';input.dispatchEvent(new Event('input',{bubbles:true}))`);
 assert.equal(await ev(`${editorDoc}.querySelector('#hemistichSplit').value`),'');
 assert.ok(await ev(`${editorDoc}.querySelector('.visual-col').textContent.split('/')[0].trim()==='Re-man-do'`));
 await setEditorInput('poemInput','noche clara noche clara noche clara');await setEditorInput('hemistichSplit','4-8');
 assert.equal(await ev(`${editorDoc}.querySelectorAll('.hemistich-marker').length`),2);
 assert.equal(await ev(`${editorDoc}.querySelector('.count-col').textContent.trim()`),'4+4+4');
 await setEditorInput('poemInput','noche / clara noche clara noche clara');
 assert.equal(await ev(`${editorDoc}.querySelectorAll('.hemistich-marker').length`),1);
 assert.equal(await ev(`${editorDoc}.querySelector('.visual-col').textContent.split('/')[0].trim()`),'no-che');
 assert.equal(errors.length,0,JSON.stringify(errors));
 console.log('Verified contest search, tags, selected-first ordering, fixed-version previews, appearance scopes, unchanged poem data and mobile layout.');
}finally{try{await send?.('Browser.close');}catch{}socket?.close();if(browser.exitCode===null)browser.kill();}
