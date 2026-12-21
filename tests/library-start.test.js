import test from 'node:test';
import assert from 'node:assert/strict';
import {createLibrary} from '../taller/library-view.js';

function emptyLibrary(t){
  const dom={documentElement:{hasAttribute:()=>false},addEventListener(){},querySelector(){return dom}};
  for(const [key,value] of Object.entries({ResizeObserver:class {},window:dom,HTMLElement:class {},document:dom,location:{search:''},matchMedia:()=>({matches:false,addEventListener(){}})})){
    globalThis[key]=value;
    t.after(()=>{delete globalThis[key]});
  }
  const state={data:{tagCatalog:[],preferences:{}},library:{tab:'folios',settings:{}},tags:[],query:'',checked:[]};
  return {state,...createLibrary({state,allPoems:()=>[]})};
}

test('First visit keeps covers and offers the same actions in the table',t=>{
  const {state,renderHtml}=emptyLibrary(t);
  assert.match(renderHtml(),/id="stage"/);
  for(const tab of ['folios','poems']){
    state.library.tab=tab;
    const start=renderHtml().match(/<section class="library-start".*?<\/section>/s)?.[0];
    for(const action of ['new-poem','import','folio-new'])assert.ok(start?.includes('"'+action+'"'));
  }
  state.query='xyz';
  const filtered=renderHtml();
  assert.match(filtered,/data-lib="reset-search"/);
  assert.doesNotMatch(filtered,/library-start/);
});

test('A saved folio replaces onboarding without creating any poem',t=>{
  const {state,renderHtml,restore}=emptyLibrary(t);
  state.data.tagCatalog.push('Uno');
  assert.doesNotMatch(renderHtml(),/library-start/);
  restore({expanded:[],filtered:[],reader:{id:'tag:uno',opened:true,page:'',leaf:0}});
  const index=renderHtml();
  assert.match(index,/0 poemas/);
  assert.match(index,/Escribir un poema/);
  assert.doesNotMatch(index,/arrastr/);
});
