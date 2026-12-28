const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {existsSync}=require('node:fs');

(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
  try{
    for(const width of [1100,390]){
      const page=await browser.newPage({viewport:{width,height:800},hasTouch:width===390,reducedMotion:'reduce'});
      page.setDefaultTimeout(3500);
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',route=>{
        const {origin,pathname}=new URL(route.request().url());
        if(origin!=='http://127.0.0.1:8794')return route.abort();
        if(pathname.startsWith('/api/'))return route.fulfill({json:{user:null,ok:true}});
        const path=resolve('.'+pathname+(pathname.endsWith('/')?'index.html':''));
        return existsSync(path)?route.fulfill({path}):route.fulfill({status:404,body:''});
      });
      const find=s=>page.locator(s);
      const activate=async s=>width===390?find(s).tap():find(s).press('Enter');
      const snap=async label=>{
        if(!process.env.CAPTURES)return;
        await page.waitForTimeout(300);
        await page.screenshot({path:resolve(process.env.CAPTURES,width+'-'+label+'.png')});
      };
      await page.goto('http://127.0.0.1:8794/prototipos-ui/probar-folios.html?v=grupos');
      await find('#start').click();
      const coast='[data-group="tag:costa"]';
      await find(coast).waitFor();
      if(!await find(coast).evaluate(el=>el.open))await activate(coast+' summary');
      const edit=coast+' [data-lib="folio-group-order"]';
      await activate(edit);
      await find('#chapters').waitFor();
      await snap('after');
      const titles=()=>find(coast+' .library-row-title').allTextContents();
      const other=()=>find('[data-group="tag:primer libro"] .library-row-title').allTextContents();
      const original=await other();
      const up='[aria-label="Subir Rambla sur"]';
      await activate(up);
      assert.ok(await find(up).evaluate(el=>el===document.activeElement));
      await activate(up);
      await snap('move');
      await page.goBack();
      await find('#chapters').waitFor({state:'hidden'});
      await page.goForward();
      await find('#chapters').waitFor();
      assert.equal(await find('.delivery-order-title').first().textContent(),'Rambla sur');
      for(const name of ['Apertura','Cierre']){
        await find('.chapter-create input').fill(name);
        await activate('[data-add]');
      }
      const assign=async(title,i)=>{
        await activate('[aria-label="Cambiar sección de '+title+'"]');
        await activate('[data-to="'+i+'"]');
      };
      await assign('Rambla sur',0);
      await assign('Bajamar',1);
      await assign('La orilla',1);
      await find('[data-name="1"]').fill('Final');
      await activate('[data-group="1"] [data-shift="-1"]');
      await activate('[data-remove="0"]');
      await snap('remove');
      await activate('[data-apply]');
      await page.reload();
      await find(coast).waitFor();
      if(!await find(coast).evaluate(el=>el.open))await activate(coast+' summary');
      const expected=['Rambla sur','Bajamar','La orilla'];
      assert.deepEqual(await titles(),expected);
      assert.deepEqual(await other(),original);
      await activate(edit);
      await activate('[aria-label="Subir La orilla"]');
      await activate('#chapters [data-action="close"]');
      await find('#chapters').waitFor({state:'hidden'});
      assert.deepEqual(await titles(),expected);
      await activate(coast+' [data-lib="folio-group-open"]');
      await find('.index-title').first().waitFor();
      assert.deepEqual(await find('.index-title').allTextContents(),expected);
      await snap('read');
      if(!await find('[data-lib="prepare-folio"]').isVisible())await activate('[data-lib="folio-tools"]');
      await activate('[data-lib="prepare-folio"]');
      const entries=await find('.book-row').allTextContents();
      assert.equal(entries.length,3);
      entries.forEach((entry,i)=>assert.ok(entry.includes(expected[i])&&entry.includes(i?'Sin sección':'Apertura')));
      assert.deepEqual(errors,[]);
      console.log(width,'OK');
      await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
