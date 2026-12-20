import test from 'node:test';
import assert from 'node:assert/strict';
import {createNotes, validNotes} from '../taller/poem-notes.js';
import {restorePoemLinks} from '../taller/folio-model.js';

function fixture(save=()=>true) {
  const data={preferences:{}, localTags:{}, contests:[]};
  const map={};
  const notes=createNotes(data,save,()=>map);
  const input={}, status={};
  let key='';
  const refresh=notes.bind({querySelector:s=>s==='textarea'?input:status},()=>key);
  return {notes,data,input,status,map,open(id){key=id;refresh();},write(text){input.value=text;input.oninput();}};
}

test('draft follows its first save and rapid switches never write into another poem',()=>{
  const f=fixture();
  f.write('idea');
  f.notes.attach('local:a');
  f.open('local:b');
  assert.equal(f.input.value,'');
  f.write('otra');
  f.open('local:a');
  assert.equal(f.input.value,'idea');
  f.write('');
  f.open('local:b');
  assert.equal(f.input.value,'otra');
  f.open('');
  assert.equal(f.input.value,'');
  assert.deepEqual(f.data.preferences.poemNotes,{'local:local:b':'otra'});
});

test('account mapping, restore under a new identity and isolation',()=>{
  const f=fixture();
  f.open('local:a');f.write('revisar');
  f.map['local:a']={poemId:3};
  f.notes.move('local:local:a','poem:3');
  f.open('server:3');
  assert.equal(f.input.value,'revisar');
  restorePoemLinks(f.data,'poem:3','poem:4');
  f.open('server:4');
  assert.equal(f.input.value,'revisar');
  const other=fixture();other.open('server:4');
  assert.equal(other.input.value,'');
  assert.equal(validNotes(f.data.preferences.poemNotes),true);
});

test('storage failure stays visible and invalid notes are refused',()=>{
  const f=fixture(()=>false);
  f.write('texto');
  assert.match(f.status.textContent,/No se pudo guardar/);
  assert.equal(f.input.value,'texto');
  for(const invalid of [{draft:42},{draft:'x'.repeat(8001)},{'version:1':'x'},[]])assert.ok(!validNotes(invalid));
});
