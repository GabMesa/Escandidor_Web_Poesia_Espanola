import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSaveKey,renameError} from '../poem-identity.js';
import {appendPoemImport} from '../poem-import-plan.js';

const poems={a:[{id:'1',poemTitle:'Río azul',notes:'privado'}],b:[{id:'2',poemTitle:'Sur'}]};
test('el título no autoriza escribir en un historial',()=>{
  assert.throws(()=>resolveSaveKey(poems,' RÍO   azul ','',''),/Ya existe/);
  assert.throws(()=>resolveSaveKey(poems,'sur','a','1'),/Ya existe/);
  assert.throws(()=>resolveSaveKey(poems,'Otro','a','3'),/versión/);
  assert.equal(resolveSaveKey(poems,'RÍO azul','a','1'),'a');
  const ids=['b','c'];
  assert.equal(resolveSaveKey(poems,'Río','','',()=>ids.shift()),'c');
});
test('la validación del detalle excluye solo la identidad elegida',()=>{
  const list=Object.entries(poems).map(([id,[v]])=>({id,title:v.poemTitle}));
  assert.match(renameError(list,'a',' suR '),/Ya existe/);
  assert.match(renameError(list,'a',' SIN   titulo '),/válido/);
  assert.equal(renameError(list,'a','Río Azul'),'');
});
test('una importación ambigua exige un destino y respeta ambos historiales',()=>{
  const memory={poems:{...poems,c:[{id:'3',poemTitle:'SUR'}]}};
  const entry={title:'sur',text:'Otro verso'};
  assert.throws(()=>appendPoemImport(memory,entry,{}),/destino/);
  appendPoemImport(memory,{...entry,targetKey:'c'},{createVersion:()=>({id:'4'})});
  assert.equal(memory.poems.b.length,1);
  assert.deepEqual(memory.poems.c.map(v=>v.id),['3','4']);
});
