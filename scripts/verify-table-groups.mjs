import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||undefined});
const origin='http://127.0.0.1:8794';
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
    const path=resolve('.'+pathname+(pathname.endsWith('/')?'index.html':''));
    return existsSync(path)?route.fulfill({path}):route.fulfill({status:404,body:''});
  });
  await page.goto(origin+'/prototipos-ui/probar-folios.html?v=grupos');
  await page.click('#start');
  await page.waitForSelector('.table-folder');
  const group=id=>page.locator('[data-group="'+id+'"]');
  const all=group('all'),coast=group('tag:costa');
  const ids=folder=>folder.locator('[data-check-poem]').evaluateAll(boxes=>boxes.map(box=>box.dataset.checkPoem));
  const capture=async name=>{
    if(!process.env.CAPTURES)return;
    await page.waitForTimeout(400);
    await page.screenshot({path:resolve(process.env.CAPTURES,width+'-'+name+'.png')});
  };
  await capture('grupos');
  assert.equal((await ids(all)).length,8);
  assert.equal(new Set(await ids(all)).size,8);
  assert.equal((await ids(coast)).length,3);
  await all.locator('summary').click();
  await coast.locator('summary').click();
  if(width<760)await page.click('[data-lib=start-checks]');
  await coast.locator('[data-lib-all]').click();
  assert.equal(await all.locator('[data-check-poem]:checked').count(),3);
  assert.match(await page.innerText('.table-status'),/3 marcados/);
  await all.locator('[data-lib-all]').click();
  assert.match(await page.innerText('.table-status'),/8 marcados/);
  await page.click('[data-lib=clear-checks]');
  await page.fill('#poem-search','La orilla');
  await page.waitForFunction(()=>document.querySelectorAll('[data-group=all] tbody tr').length===1);
  assert.equal(await all.locator('tbody tr').count(),1);
  await capture('busqueda');
  await coast.locator('summary').click();
  if(width<760){
    await page.click('[data-lib=sort-menu]');
    await page.click('#modal [data-field=title]');
  }else await all.locator('[data-field=title]').click();
  assert.equal(await coast.evaluate(el=>el.open),false);
  await all.locator('[data-lib=folio-group-open]').click();
  await page.waitForSelector('.index-title');
  assert.equal(new URL(page.url()).searchParams.has('agrupar'),false);
  assert.doesNotMatch(await page.textContent('.reading-options'),/Eliminar folio/i);
  await page.goBack();
  await page.waitForSelector('[data-group=all][open]');
  assert.equal(await page.inputValue('#poem-search'),'La orilla');
  assert.equal(await coast.evaluate(el=>el.open),false);
  await page.goForward();
  await page.waitForSelector('.index-title');
  if(width<760)await page.click('[data-lib=folio-tools]');
  await page.click('[data-lib=folio-inspect]');
  await page.waitForSelector('[data-group=all][open]');
  assert.equal((await ids(all)).length,8);
  await page.click('[data-lib=filters]');
  await page.click('[data-lib=scope][data-value=none]');
  assert.equal(await page.locator('.table-folder').count(),1);
  assert.equal((await ids(group('none'))).length,1);
  await group('none').locator('[data-lib=folio-group-open]').click();
  await page.waitForSelector('.index-title');
  assert.doesNotMatch(await page.textContent('.reading-options'),/Eliminar folio/i);
  await page.goBack();
  await page.waitForSelector('[data-group=none][open]');
  await page.click('[data-lib=filters]');
  await page.click('[data-lib=scope][data-value=all]');
  for(const mode of ['any','all']){
    await page.click('[data-lib=filters]');
    for(const tag of ['costa','nocturnos'])await page.check('[name=folio][value="'+tag+'"]');
    await page.selectOption('#library-filters select',mode);
    await page.click('#library-filters [type=submit]');
    assert.equal(await page.locator('.table-folder').count(),2);
    assert.equal(new Set(await ids(page)).size,mode==='any'?6:1);
  }
  await page.click('[data-lib=filters]');
  await page.click('[data-lib=scope][data-value=all]');
  await page.click('[data-mode=all]');
  assert.equal((await ids(page)).length,8);
  await context.close();
  console.log(width,'OK');
}
assert.deepEqual(errors,[]);
}finally{await browser.close()}
