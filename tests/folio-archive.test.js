import test from 'node:test';
import assert from 'node:assert/strict';
import {folioList,withArchive,validFolios} from '../taller/folio-model.js';
import {createTag,updateTagEverywhere} from '../taller/tag-library.js';

test('Archivar conserva el índice, la estantería y cada pertenencia tras recargar',()=>{
  const tags=['uno','dos','tres'];
  const poems=[{id:'a',tags:['uno','dos']},{id:'b',tags:['uno']},{id:'c',tags:[]}];
  const prefs={background:'field',shelf:['tag:tres','tag:uno','tag:dos'],items:[
    {id:'tag:uno',image:'river',kind:'classic',variant:1,order:['b','a'],sections:[{name:'Inicio',ids:['b','a']}]}
  ]};
  const before=folioList(tags,poems,prefs);
  const saved=JSON.parse(JSON.stringify(withArchive(prefs,'uno',true)));
  assert.ok(validFolios(saved));
  assert.deepEqual(folioList(tags,poems,saved),before.filter(f=>f.tag!=='uno'));
  assert.deepEqual(folioList(tags,poems,withArchive(saved,'uno',false)),before);
  assert.deepEqual(withArchive(saved,'uno',true),saved);
  assert.equal(prefs.archived,undefined);
});
test('Un folio vacío reserva su nombre y los virtuales no se archivan',()=>{
  const prefs=withArchive(undefined,'uno',true);
  const data={tagCatalog:['uno'],preferences:{folios:prefs}};
  assert.throws(()=>createTag(data,' UNO '));
  assert.deepEqual(folioList(['uno'],[],prefs).map(f=>f.id),['all','none']);
  for(const archived of [['all'],['none'],['tag:'],['tag:uno','tag:uno'],false]){
    assert.equal(validFolios({...prefs,archived}),false);
  }
  updateTagEverywhere(data,'uno','tres');
  assert.deepEqual(prefs.archived,['tag:tres']);
  updateTagEverywhere(data,'tres');
  assert.deepEqual(prefs.archived,[]);
});
