import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeWorkshop} from '../taller/merge-workshop.js';
test('concurrent device preferences retain changes to different poems',()=>{
 const base={preferences:{poemColors:{a:'#111111'}}};
 const local={preferences:{poemColors:{a:'#222222'}}};
 const remote={preferences:{poemColors:{a:'#111111',b:'#333333'}}};
 assert.deepEqual(mergeWorkshop(base,local,remote),{preferences:{poemColors:{a:'#222222',b:'#333333'}}});
});
test('contest changes preserve remote additions and local deletions',()=>{
 const base={contests:[{id:'a',name:'A'},{id:'b',name:'B'}]};
 const local={contests:[{id:'a',name:'Editado'}]};
 const remote={contests:[...base.contests,{id:'c',name:'C'}]};
 assert.deepEqual(mergeWorkshop(base,local,remote),{contests:[{id:'a',name:'Editado'},{id:'c',name:'C'}]});
});

test('Dos sesiones conservan el formato de distintas versiones del mismo poema',()=>{
 const a={id:'p',key:'40-1',runs:[]},b={id:'p',key:'22-2',runs:[]};
 const merged=mergeWorkshop({}, {formats:[a]}, {formats:[b]});
 assert.deepEqual(merged.formats,[b,a]);
});
test('Reordenar y agregar poemas en paralelo conserva el orden y las altas',()=>{
 const base={order:['a','b','c']},reordered={order:['c','a','b']},added={order:['a','b','c','d','e']};
 for(const [local,remote] of [[reordered,added],[added,reordered]]){
   assert.deepEqual(mergeWorkshop(base,local,remote).order,['c','a','b','d','e']);
 }
 assert.deepEqual(mergeWorkshop(base,reordered,{order:['a','b','d']}).order,['a','b','d']);
});

test('Se combinan cambios de secciones distintas sin duplicar poemas',()=>{
 const make=(a,b,c=[])=>({sections:[{name:'Costa',ids:a},{name:'Casa',ids:b},{name:'Sur',ids:c}]});
 const base=make(['1'],['2']);
 assert.deepEqual(mergeWorkshop(base,make(['1','3'],['2']),make(['1'],['2','4'])),make(['1','3'],['2','4']));
 assert.deepEqual(mergeWorkshop(base,make([],['2','1']),make([],['2'],['1'])),make([],['2','1']));
});
