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
    const poems={};
    for(const [i,title] of ['Marea baja','Viento del sur','La rambla'].entries()){
      poems[title]=[1,2].map(n=>({id:'v'+i+n,poemTitle:title,versionNumber:n,label:'Versión '+n,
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
  await page.locator('[data-lib=folio-choose][data-value=all]').first().press('Enter');
  await wait('.index-title');
  await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
  await click('[data-lib=folio-read]');
  await wait('.folio-verses');

  await page.goBack();
  await wait('.index-title');

  await page.goForward();
  await wait('.folio-verses');

  await page.reload();
  await wait('.folio-verses');
  await page.goBack();
  await wait('.index-title');
  if(width<760)await click('[data-lib=folio-tools]');
  await click('[data-lib=folio-inspect]');
  await wait('#poem-search');
  await page.locator('[data-lib=select]').filter({hasText:'Marea baja'}).first().click();
  const memory=()=>page.evaluate(async()=>JSON.parse((await import('/poem-storage.js')).poemStorage.getItem('escandador.poemMemory.v1')).poems);
  const before=await memory();
  await click('[data-lib=poem-menu]');
  await click('[data-lib=rename-poem]');
  const field='#library-rename-form input';
  await page.fill(field,' VIENTO   del sur ');
  await click('#library-rename-form [type=submit]');
  await page.waitForTimeout(800);
  await shot('despues');
  assert.match(await page.locator('#modal').innerText(),/mayúsculas/);
  assert.deepEqual(await memory(),before);
  await click('#library-rename-form [data-action=close]');
  await page.waitForFunction(()=>!document.querySelector('#modal').open);
  await click('[data-lib=poem-menu]');
  await click('[data-lib=rename-poem]');
  await page.fill(field,'Marea alta');
  await click('#library-rename-form [type=submit]');
  await page.waitForFunction(()=>!document.querySelector('#modal').open);
  const detail=()=>page.waitForFunction(()=>document.querySelector('.library-inspector h2')?.textContent.includes('Marea alta'));
  await detail();
  const original=Object.values(before).find(v=>v[0].poemTitle==='Marea baja');
  for(const version of original)version.poemTitle='Marea alta';
  assert.deepEqual(await memory(),before);
  await page.waitForTimeout(350);
  await page.goBack();
  await page.waitForTimeout(350);
  if(await page.evaluate(()=>history.state.workshop.ui.detail))await page.goBack();
  await wait('.library-row-main:visible');
  await page.goForward();
  await detail();
  await shot('renombrado');
  await page.reload();
  await detail();
  assert.deepEqual(await memory(),before);
  console.log(width,'OK');
  assert.deepEqual(errors,[]);
  await context.close();
}
}finally{await browser.close();}
