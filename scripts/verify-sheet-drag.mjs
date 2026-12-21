import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
const base='http://localhost:8765';
const key='escandador.workshop.v1:guest';
try{
  for(const width of [1280,390]){
    const mobile=width===390;
    const page=await browser.newPage({viewport:{width,height:844},hasTouch:mobile,reducedMotion:'reduce'});
    page.setDefaultTimeout(4500);
    const errors=[];
    page.on('pageerror',error=>{console.error(error);errors.push(error.message)});
    let before=!!process.env.CAPTURES;
    await page.route('**/*',route=>{
      const {origin,pathname}=new URL(route.request().url());
      if(origin!==base)return route.abort();
      if(pathname.startsWith('/api/'))return route.fulfill({json:{ok:true,user:null}});
      if(pathname==='/seed')return route.fulfill({contentType:'text/html',body:'OK'});
      const file=pathname.slice(1)+(pathname.endsWith('/')?'index.html':'');
      if(before&&['taller/sheet-transfer.js','taller/folios.js','taller/catalog.css'].includes(file))
        return route.fulfill({body:execFileSync('git',['show','6699283:'+file]),contentType:file.endsWith('css')?'text/css':'application/javascript'});
      return existsSync(file)?route.fulfill({path:resolve(file)}):route.abort();
    });
    const L=s=>page.locator(s).first();
    const press=s=>mobile?L(s).tap():L(s).press('Enter');
    const wait=ms=>page.waitForTimeout(ms);
    const read=()=>page.evaluate(k=>Object.values(JSON.parse(localStorage[k]).localTags).sort(),key);
    const seed={'local:Arena':['uno','dos'],'local:Brisa':['uno']};
    await page.goto(base+'/seed');
    await page.evaluate(({key,seed})=>{
      const poems={};
      for(const title of ['Arena','Brisa','Cauce'])poems[title]=[{id:title,poemTitle:title,versionNumber:1,poemText:'A la orilla del río',savedAt:'2026-01-01T00:00:00Z'}];
      localStorage['escandador.poemMemory.v1']=JSON.stringify({poems,trash:{}});
      localStorage[key]=JSON.stringify({schemaVersion:1,poems:[],contests:[],preferences:{},tagColors:{},tagCatalog:['uno','dos','tres'],localTags:seed});
    },{key,seed});
    async function open(){
      await page.goto(base+'/taller/?view=library&biblioteca=new');
      await L('#folio-picker').waitFor();
      await wait(1050);
      await page.selectOption('#folio-picker','tag:uno');
      await wait(1050);
      await L('[data-lib=folio-choose][data-value="tag:uno"]').press('Enter');
      await L('.index-title').waitFor();
      await wait(1050);
      if(!await L('[data-lib=folio-transfer]').isVisible())await press('[data-lib=folio-tools]');
      await L('[data-lib=folio-transfer]').click();
      await wait(350);
      if(!await L('.index-transfer').isVisible())await L('[data-lib=folio-transfer]').click();
      await L('.index-transfer [name=all]').check();
      await press('.index-transfer .primary');
      await L('.sheet-stack').waitFor();
      await wait(500);
      if(process.env.CAPTURES)await page.screenshot({path:resolve(process.env.CAPTURES,width+(before?'-antes':'-despues')+'.png')});
    }
    if(before){await open();before=false;await page.goto(base+'/seed');await page.evaluate(()=>sessionStorage.clear())}
    await open();
    assert.match(await L('[data-tag=dos]').innerText(),/1 de 2/);
    const center=async s=>{const r=await L(s).boundingBox();return [r.x+r.width/2,r.y+r.height/2]};
    if(!mobile){
      await page.mouse.move(...await center('.sheet-stack'));
      await page.mouse.down();
      await page.mouse.move(...await center('[data-tag=tres]'),{steps:10});
      await page.keyboard.press('Escape');
      await page.mouse.up();
      await wait(400);
      assert.deepEqual(await read(),Object.values(seed).sort());
      await L('.sheet-stack').dragTo(L('[data-drop=copy]'));
    }else await press('[data-drop=copy]');
    await wait(1050);
    await press('[data-tag=dos]');
    await wait(1050);
    const both={'local:Arena':['uno','dos'],'local:Brisa':['uno','dos']};
    assert.deepEqual(await read(),Object.values(both));
    if(process.env.CAPTURES)await page.screenshot({path:resolve(process.env.CAPTURES,width+'-comun.png')});
    if(!mobile){
      await page.mouse.move(...await center('[data-tag=dos]'));
      await page.mouse.down();
      await page.mouse.move(...await center('[data-drop=trash]'),{steps:8});
      await page.keyboard.press('Escape');
      await wait(350);
      await page.mouse.up();
      await wait(350);
      assert.deepEqual(await read(),Object.values(both));
    }
    await press('.desk-detach button');
    await wait(300);
    assert.equal(await page.locator('[data-tag=dos] small').count(),0);
    assert.deepEqual(await read(),[['uno'],['uno']]);
    await press('[data-drop=copy]');
    await wait(600);
    await press('[data-tag=tres]');
    await wait(650);
    assert.deepEqual(await read(),[['uno','tres'],['uno','tres']]);
    await press('[data-tag=tres]');
    await wait(1050);
    const moved={'local:Arena':['tres'],'local:Brisa':['tres']};
    assert.deepEqual(await read(),Object.values(moved));
    await page.goBack();await wait(400);await page.goForward();await wait(400);
    assert.deepEqual(await read(),Object.values(moved));
    assert.equal(await page.locator('.transfer-desk:visible').count(),0);
    await press('[data-lib=folio-back]');
    await wait(700);
    await press('[data-tab=poems]');
    await press('[data-lib=grouping][data-mode=all]');
    await press('[data-lib=start-checks]');
    for(const title of ['Arena','Cauce'])await L('[aria-label="Seleccionar '+title+'"]').check();
    await press('[data-lib=selection-menu]');
    assert.equal(await page.locator('#transfer-source').count(),0);
    await press('[data-lib=transfer-checked]');
    await L('.sheet-stack').waitFor();
    assert.equal(await L('[data-drop=trash]').innerText(),'Papelera');
    await press('[data-drop=trash]');
    await wait(500);
    assert.deepEqual(await read(),Object.values(moved));
    assert.match(await L('#modal').innerText(),/2 poemas/);await press('#modal .form-foot [data-action=close]');
    await wait(400);
    assert.equal(await page.locator('[data-check-poem]:checked').count(),2);
    assert.deepEqual(errors,[]);
    console.log(width,'OK');
    await page.close();
  }
}finally{await browser.close()}
