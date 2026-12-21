import test from 'node:test';
import assert from 'node:assert/strict';
import {folioList,sectionName} from '../taller/folio-model.js';
import {indexDraft,movePoem,moveSection,removeSection} from '../taller/index-drag.js';

test('El índice agrupa por sección y conserva identidad, orden y pertenencias compartidas',()=>{
  const poems=['a','b','c','d'].map(id=>({id,tags:['Uno','Dos']}));
  const rows=poems.map(p=>({p,group:-1}));
  const names=['Apertura','Cierre'];
  movePoem(rows,rows[1],0);
  movePoem(rows,rows[0],1);
  movePoem(rows,rows[0],1);
  moveSection(names,rows,1,0);
  assert.deepEqual(indexDraft(names,rows).order,['a','c','b','d']);
  assert.equal(removeSection(names,rows,0),2);
  const item={id:'tag:Uno',...indexDraft(names,rows)};
  assert.deepEqual(item.order,['b','d','a','c']);
  const [,one,two]=folioList(['Uno','Dos'],poems,{items:[item]});
  assert.deepEqual(one.rows.map(p=>p.id),item.order);
  assert.equal(one.rows[0],two.rows[1]);
  assert.deepEqual(two.rows,poems);
  assert.equal(sectionName(one,'b'),'Apertura');
  assert.equal(sectionName(one,'a'),'Sin sección');
  assert.equal(sectionName(two,'a'),'');
});
