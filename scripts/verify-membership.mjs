import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined});
const origin='http://127.0.0.1:8794';
const initial=origin+'/taller/?view=library&biblioteca=new';
const errors=[];
try{
for(const width of [1280,390]){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',locale:'es-UY'});
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>{console.error(error);errors.push(error.message)});
  await page.context().route('**/*',route=>{
    const {origin:host,pathname}=new URL(route.request().url());
    if(host!==origin)return route.abort();
    if(pathname.startsWith('/api/'))return route.fulfill({json:{user:null,ok:true}});
    if(pathname==='/inicio')return route.fulfill({contentType:'text/html',body:'Inicio'});
    const path=resolve('.'+pathname+(pathname.endsWith('/')?'index.html':''));
    return existsSync(path)?route.fulfill({path}):route.fulfill({status:404,body:''});
  });
  await page.goto(origin+'/inicio');
  await page.evaluate(()=>{
    const poems={};
    for(const [i,title] of ['Marea baja','Viento del sur','La rambla'].entries()){
      poems[title]=[1,2].map(n=>({id:'v'+i+n,poemTitle:title,versionNumber:n,label:'Versión '+n,
        savedAt:new Date(Date.UTC(2026,3,15-i,n)).toISOString(),poemText:['Queda en la arena','un dibujo de espuma','que el agua borra.'][i]+(n===1?'\nPrimer trazo.':'\nVuelve la tarde.')}));
    }
    localStorage.setItem('escandador.poemMemory.v1',JSON.stringify({poems,trash:{}}));
    localStorage.setItem('escandador.workshop.v1:guest',JSON.stringify({
      schemaVersion:1,poems:[],contests:[],preferences:{},tagColors:{},
      tagCatalog:['uno','dos','sin terminar'],localTags:{'local:Marea baja':['uno','dos'],'local:Viento del sur':['uno']}
    }));
  });
  const click=selector=>page.locator(selector).first().click();
  const wait=selector=>page.locator(selector).first().waitFor();
  const shot=async name=>{
    if(!process.env.CAPTURES)return;
    await page.waitForTimeout(500);
    await page.screenshot({path:resolve(process.env.CAPTURES,width+'-'+name+'.png')});
  };
  await page.goto(initial);
  await wait('#folio-picker');
  await page.waitForTimeout(800);
  await page.selectOption('#folio-picker','tag:sin terminar');
  await page.waitForTimeout(600);
  await page.locator('[data-lib=folio-choose][data-value="tag:sin terminar"]').first().press('Enter');
  await wait('.empty-folio');
  const settled=()=>page.evaluate(()=>Promise.all(document.getAnimations()
    .filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
  await settled();
  await shot(process.env.BASELINE?'antes':'despues');
  if(!process.env.BASELINE){
    await click('[data-lib=folio-existing]');
    const search=page.getByLabel('Buscar por título');
    for(const title of ['Marea','rambla']){
      await search.fill(title);
      await click('.transfer-list input:visible');
    }
    await search.fill('');
    await shot('seleccion');
    await page.getByRole('button',{name:'Agregar 2 hojas'}).click();
    await wait('.index-title');
    const check=async()=>{
      assert.deepEqual((await page.locator('.index-title').allTextContents()).sort(),['La rambla','Marea baja']);
      const tags=await page.evaluate(()=>JSON.parse(localStorage.getItem('escandador.workshop.v1:guest')).localTags);
      assert.deepEqual(Object.values(tags).sort(),[['sin terminar'],['uno'],['uno','dos','sin terminar']]);
    };
    await check();
    await shot('indice');
    await page.goBack();
    await page.waitForTimeout(400);
    await page.goForward();
    await page.waitForTimeout(500);
    await check();
    assert.equal(await page.locator('dialog[open]').count(),0);
    await page.reload();
    await wait('.index-title');
    await check();

    // Fotocopiadora adds a membership to the same work, including its history.
    const memory=()=>page.evaluate(async()=>{
      const {poemStorage}=await import('/poem-storage.js');
      return JSON.parse(poemStorage.getItem('escandador.poemMemory.v1')).poems;
    });
    const before=await memory();
    await page.getByText('Marea baja',{exact:true}).first().click();
    await wait('.folio-verses');
    await settled();
    await click('[data-lib=folio-move]:visible');
    await click('[data-drop=copy]');
    await wait('[data-drop=copy]:not(.working)');
    await click('[data-drop=new]');
    await page.fill('#desk-new input','tres');
    await click('#desk-new button');
    await wait('[data-tag=tres].occupied');
    const after=await page.evaluate(()=>JSON.parse(localStorage.getItem('escandador.workshop.v1:guest')).localTags);
    assert.deepEqual(Object.values(after).sort(),[['sin terminar'],['uno'],['uno','dos','sin terminar','tres']]);
    assert.deepEqual(await memory(),before);
  }
  await context.close();
}
assert.deepEqual(errors,[]);
}finally{await browser.close()}
