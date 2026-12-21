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
  page.setDefaultTimeout(4000);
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
    localStorage.setItem('escandador.workshop.v1:guest',JSON.stringify({schemaVersion:1,poems:[],contests:[],localTags:{'local:A':['uno','dos'],'local:B':['uno']},tagCatalog:['uno','dos','tres'],tagColors:{},preferences:{folios:{background:'field',items:[{id:'tag:uno',kind:'classic',variant:1,image:'river',order:['local:B','local:A'],sections:[{name:'Inicio',ids:['local:B','local:A']}]}]}}}));
    const poems={};
    for(const [i,title] of ['A','B','C'].entries()){
      poems[title]=(i?[1]:[1,2]).map(n=>({id:'v'+i+n,poemTitle:title,versionNumber:n,label:'Versión '+n,
        savedAt:new Date(Date.UTC(2026,3,15-i,n)).toISOString(),poemText:['Queda en la arena','un dibujo de espuma','que el agua borra.'][i]+(n===1?'\nPrimer trazo.':'\nVuelve la tarde.')}));
    }
    localStorage.setItem('escandador.poemMemory.v1',JSON.stringify({poems,trash:{}}));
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

  const manage=async()=>{
    const manager=page.locator('[data-action=manage-tags]:visible');
    if(!await manager.count())await click('[aria-label="Opciones de biblioteca"]');
    await manager.first().click();
  };
  await manage();
  const archive='[data-action=archive-folio][data-tag=uno]',restore='[data-action=restore-folio][data-tag=uno]';
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('escandador.workshop.v1:guest')));
  const before=await saved();
  assert.equal(await page.locator('[data-action=archive-folio]').count(),3);
  await shot('acciones');
  await click(archive);
  await wait(restore);
  await shot('archivo');
  await page.goBack();
  await wait('#folio-picker');
  await page.goForward();
  await wait(restore);
  await click('#modal .dialog-head button');
  await page.reload();
  await wait('#folio-picker');
  assert.equal(await page.locator('#folio-picker option[value="tag:uno"]').count(),0);
  await click('[data-tab=poems]');
  await wait('.library-row-main');
  assert.equal(await page.locator('.library-row-main').count(),3);
  await click('[data-lib=filters]');
  assert.equal(await page.locator('#library-filters [value=uno]').count(),0);
  await click('#modal .dialog-head button');
  await click('[data-mode=folders]');
  await wait('[data-group=all]');
  assert.equal(await page.locator('[data-group="tag:uno"]').count(),0);
  await click('[data-lib=grouping][data-mode=all]');
  await page.fill('#poem-search','A');
  await page.waitForTimeout(450);
  await shot('tabla');
  await manage();
  await click(restore);
  await wait(archive);
  const after=await saved();
  assert.deepEqual(after.preferences.folios.items,before.preferences.folios.items);
  assert.deepEqual(after.localTags,before.localTags);
  assert.deepEqual(after.preferences.folios.archived,[]);
  await click('#modal .dialog-head button');
  assert.equal(await page.inputValue('#poem-search'),'A');
  await click('[data-tab=folios]');
  await wait('#folio-picker');
  await page.selectOption('#folio-picker','tag:uno');
  await page.locator('[data-lib=folio-choose][data-value="tag:uno"]').first().press('Enter');
  await page.waitForTimeout(850);
  await shot('recuperado');
  assert.match(await page.locator('.folios').innerText(),/Inicio\s+01\s+B\s+02\s+A/i);
  console.log(width,'OK');
  await context.close();
}
assert.deepEqual(errors,[]);
}finally{await browser.close()}
