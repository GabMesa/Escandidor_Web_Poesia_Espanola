import test from 'node:test';
import assert from 'node:assert/strict';
import {changeMemberships} from '../taller/poem-actions.js';
import {updateTagEverywhere} from '../taller/tag-library.js';

const poems=[{id:'A',tags:['uno','dos'],versions:[{id:'v1'},{id:'v2'}]},{id:'B',tags:['uno']}];

test('agregar comparte la obra y evita destinos repetidos',()=>{
  const tags=changeMemberships({},poems,{targets:['dos','tres','tres']});
  assert.deepEqual(tags,{A:['uno','dos','tres'],B:['uno','dos','tres']});
  assert.deepEqual(poems[0].tags,['uno','dos']);
});

test('mover quita solo el origen común y quitar la última pertenencia deja el poema suelto',()=>{
  assert.deepEqual(changeMemberships({},poems,{origin:'uno',targets:['tres']}),{A:['dos','tres'],B:['tres']});
  assert.deepEqual(changeMemberships({},poems,{origin:'uno'}),{A:['dos'],B:[]});
});

test('un origen obsoleto incluso vacío invalida todo el lote',()=>{
  const tags={B:[]};
  assert.equal(changeMemberships(tags,poems,{origin:'uno',targets:['tres']}),null);
  assert.deepEqual(tags,{B:[]});
});

test('eliminar folio conserva versiones, referencias y los demás folios',()=>{
  const data={poems:structuredClone(poems),tagCatalog:['uno','dos'],localTags:{A:['uno','dos'],B:['uno']},
    contests:[{selections:[{poemId:'A',versionId:'v2'}]}],preferences:{poemColors:{A:'#123456'}}};
  const before=structuredClone(data);
  updateTagEverywhere(data,'uno');
  assert.deepEqual(data.localTags,{A:['dos'],B:[]});
  assert.deepEqual(data.tagCatalog,['dos']);
  assert.deepEqual(data.poems.map(p=>p.versions),before.poems.map(p=>p.versions));
  assert.deepEqual(data.contests,before.contests);
  assert.deepEqual(data.preferences.poemColors,before.preferences.poemColors);
});

test('una pila mixta admite agregar y quitar, pero mover exige origen común',()=>{
  const mixed=[...poems,{id:'C',tags:[]}];
  const catalog=['uno','dos','tres'];
  assert.equal(changeMemberships({},mixed,{catalog,origin:'dos',targets:['tres']}),null);
  assert.deepEqual(changeMemberships({},mixed,{catalog,targets:['tres']}),{
    A:['uno','dos','tres'],B:['uno','tres'],C:['tres']
  });
  assert.deepEqual(changeMemberships({},mixed,{catalog,remove:['uno','dos']}),{A:[],B:[],C:[]});
});

test('un destino eliminado invalida todo el lote y un destino repetido nunca duplica la obra',()=>{
  const catalog=['uno','dos'];
  const tags={A:['uno','dos'],B:['uno']};
  assert.equal(changeMemberships(tags,poems,{catalog,origin:'uno',targets:['dos','tres']}),null);
  assert.equal(changeMemberships(tags,poems,{catalog,origin:'uno',targets:['uno']}),null);
  assert.deepEqual(changeMemberships(tags,poems,{catalog,origin:'uno',targets:['dos']}),{A:['dos'],B:['dos']});
  assert.deepEqual(tags,{A:['uno','dos'],B:['uno']});
});
