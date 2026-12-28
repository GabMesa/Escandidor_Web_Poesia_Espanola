import test from 'node:test';
import assert from 'node:assert/strict';
import {folioList,placeOnShelf,validFolios} from '../taller/folio-model.js';

const prefs=()=>({background:'field',items:[{id:'tag:costa',kind:'classic',variant:1,image:'river',order:['b','a']}]});
test('Mover y renombrar una portada mantiene las otras posiciones y el índice',()=>{
 const data=prefs(),rows=['a','b'].map(id=>({id,tags:['costa']}));
 const groups=folioList(['costa','otro'],rows,data);
 data.shelf=placeOnShelf(groups,'tag:costa','tag:costa',1);
 assert.deepEqual(data.shelf,['tag:costa','all','tag:otro','none']);
 const sorted=folioList(['costa','otro'],rows,data);
 assert.deepEqual(sorted[0].rows.map(p=>p.id),['b','a']);
 assert.deepEqual(placeOnShelf(sorted,'tag:costa','tag:mar',4),['all','tag:otro','none','tag:mar']);
 assert.equal(groups[0].id,'all');
 assert.ok(validFolios(data));
});
