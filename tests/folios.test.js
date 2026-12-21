import test from 'node:test';
import assert from 'node:assert/strict';
import {creationDestination,folioList,imageSource,validFolios,rekeyFolioPoems,restorePoemLinks,splitPoemFolios,togglePoemFolio} from '../taller/folio-model.js';
import {updateTagEverywhere} from '../taller/tag-library.js';

const prefs=()=>({background:'field',items:[{id:'tag:costa',kind:'classic',variant:1,image:'river',order:['b','a']}]});
test('Las etiquetas antiguas se leen sin mutaciones y sin duplicar las obras',()=>{
 const rows=[{id:'a',tags:['costa','libro']},{id:'b',tags:['costa']},{id:'c',tags:[]}];
 const groups=folioList(['costa','libro','vacío'],rows,prefs());
 assert.deepEqual(groups.map(f=>f.rows.map(p=>p.id)),[['a','b','c'],['b','a'],['a'],[],['c']]);
 assert.equal(groups[1].rows[1],groups[2].rows[0]);
 assert.equal(folioList(['costa'],rows)[1].rows[0],rows[0]);
});
test('El orden sigue al poema al sincronizar y al renombrar o eliminar el folio',()=>{
 const data={preferences:{folios:prefs()},tagCatalog:['costa'],localTags:{a:['costa']}};
 rekeyFolioPoems(data,'b','poem:9');
 updateTagEverywhere(data,'costa','mar');
 assert.deepEqual(data.preferences.folios.items[0].order,['poem:9','a']);
 assert.equal(data.preferences.folios.items[0].id,'tag:mar');
 assert.deepEqual(data.localTags.a,['mar']);
 updateTagEverywhere(data,'mar');
 assert.deepEqual(data.preferences.folios.items,[]);
 assert.deepEqual(data.localTags.a,[]);
});
test('Las portadas aceptan imágenes incluidas y HTTPS sin credenciales',()=>{
 assert.ok(validFolios(prefs()));
 for(const bad of ['javascript:alert(1)','http://example.org','https://u:p@example.org','data:image/svg+xml,foo','file:///a']){
   assert.equal(imageSource(bad),'');
   assert.equal(validFolios({...prefs(),background:bad}),false);
 }
 assert.ok(imageSource('https://example.org/a.jpg'));
 assert.equal(validFolios({background:'river',items:[{}]}),false);
});

test('La estantería conserva el orden al renombrar y quitar folios',()=>{
 const data={preferences:{folios:{...prefs(),shelf:['tag:costa','none','all']}},tagCatalog:['costa']};
 assert.ok(validFolios(data.preferences.folios));
 updateTagEverywhere(data,'costa','mar');
 assert.deepEqual(folioList(['mar','otro'],[],data.preferences.folios).map(f=>f.id),['tag:mar','none','all','tag:otro']);
 updateTagEverywhere(data,'mar');
 assert.deepEqual(data.preferences.folios.shelf,['none','all']);
 assert.equal(validFolios({...prefs(),shelf:[null]}),false);
});

test('Las anillas conservan la letra y el señalador cuando cambia el identificador',()=>{
 const folios={background:'field',items:[{id:'all',kind:'rings',variant:0,image:'trees',order:[],size:28,font:'classic',bookmark:'a',leaf:3}]};
 assert.ok(validFolios(folios));
 const [f]=folioList([],[],folios);
 assert.deepEqual([f.kind,f.size,f.font],['rings',28,'classic']);
 rekeyFolioPoems({preferences:{folios}},'a','poem:4');
 assert.equal(folios.items[0].bookmark,'poem:4');
 assert.equal(folios.items[0].leaf,3);
 for(const extra of [{font:'other'},{size:41},{size:13},{size:20.5},{bookmark:{}},{leaf:-1}]){
   assert.equal(validFolios({...folios,items:[{...folios.items[0],...extra}]}),false);
 }
});

test('El índice agrupa por sección y conserva el orden manual dentro de cada grupo',()=>{
 const data={preferences:{folios:prefs()}},item=data.preferences.folios.items[0];
 item.sections=[{name:'Mar',ids:['a','b']},{name:'Tierra',ids:['d']}];
 item.layout={paper:'A5',columns:2,align:'center',spacing:1.7};
 assert.ok(validFolios(data.preferences.folios));
 rekeyFolioPoems(data,'b','nuevo');
 const poems=['c','d','a','nuevo'].map(id=>({id,tags:['costa']}));
 const [all,book]=folioList(['costa'],poems,data.preferences.folios);
 assert.deepEqual(book.rows.map(p=>p.id),['nuevo','a','d','c']);
 assert.equal(book.sectionOf.get('nuevo'),0);
 assert.equal(book.layout.columns,2);
 assert.equal(all.layout.columns,1);
 assert.deepEqual(all.rows,poems);
 for(const extra of [{align:'initial'},{columns:0},{columns:4},{spacing:0},{paper:'otro'}]){
   assert.equal(validFolios({...prefs(),items:[{...item,layout:{...item.layout,...extra}}]}),false);
 }
 item.sections[1].ids.push('nuevo');
 assert.equal(validFolios(data.preferences.folios),false);
});


import {movePoem,moveSection} from '../taller/index-drag.js';
import {formatPoem,fingerprint} from '../taller/poem-format.js';
import {pageCount} from '../taller/page-design.js';

test('Arrastrar capítulos conserva a sus poemas y admite mover entre secciones vacías',()=>{
 const names=['Agua','Aire','Tierra'],rows=[{group:0},{group:0},{group:2},{group:-1}];
 const [a,b,c,d]=rows;
 moveSection(names,rows,0,2);
 assert.deepEqual(names,['Aire','Tierra','Agua']);
 assert.deepEqual(rows.map(r=>r.group),[2,2,1,-1]);
 movePoem(rows,b,0);
 assert.equal(b.group,0);
 movePoem(rows,a,1,c,true);
 assert.deepEqual(rows,[c,a,d,b]);
 moveSection(names,rows,2,0);
 assert.deepEqual(names,['Agua','Aire','Tierra']);
 assert.equal(a.group,2);
 assert.equal(c.group,2);
 assert.equal(d.group,-1);
});

test('El formato se limita al texto de la versión y escapa el HTML de los versos',()=>{
 const source='Luz\n<sol>';
 const key=fingerprint(source);
 assert.notEqual(key,fingerprint('Mar\n<sol>'));
 assert.equal(formatPoem(source,[[0,5,3]],true),'<div><i><b>Luz</b></i></div><div><i><b>&lt;</b></i>sol&gt;</div>');
 const data={preferences:{folios:{...prefs(),formats:[{id:'b',key,runs:[[0,3,7]]}]}}};
 assert.ok(validFolios(data.preferences.folios));
 rekeyFolioPoems(data,'b','new');
 assert.equal(data.preferences.folios.formats[0].id,'new');
 data.preferences.folios.formats[0].runs.push([2,8,2]);
 assert.equal(validFolios(data.preferences.folios),false);
});

test('Las columnas se llenan en orden, incluso en la primera página',()=>{
 const flow={style:{columnGap:'18px'},clientWidth:400,scrollWidth:400};
 assert.equal(pageCount(flow),1);
 assert.equal(flow.style.columnFill,'auto');
 flow.scrollWidth=609;
 assert.equal(pageCount(flow),2);
});

import {carouselTarget,carouselSlots} from '../taller/folio-motion.js';
test('El carrusel se asienta una sola vez según el desplazamiento y la velocidad',()=>{
 assert.equal(carouselTarget(.11,0),0);
 assert.equal(carouselTarget(.7,0),1);
 assert.equal(carouselTarget(-.3,-.004),-1);
 assert.equal(carouselTarget(1.05,1),1);
 assert.equal(carouselTarget(-2.1,0),-2);
});

test('El carrusel sigue en ambos sentidos incluso con solo los dos folios iniciales',()=>{
 for(const count of [2,3,4,5,20]){
  for(const step of [-count-1,-count,-1,0,1,count,count+1]){
   const slots=carouselSlots(count,0,step);
   assert.equal(slots.find(s=>s.side===0).item,(step%count+count)%count);
   assert.equal(new Set(slots.map(s=>s.item)).size,slots.length);
   assert.deepEqual(slots.map(s=>s.item),carouselSlots(count,(step%count+count)%count,0).map(s=>s.item));
  }
  for(const position of [-.75,-.25,.25,.75]){
    const slots=carouselSlots(count,0,position);
    assert.ok(slots.some(s=>s.item===0&&s.side===-position));
    assert.ok(slots.some(s=>s.item===(position<0?count-1:1)));
  }
 }
});

import {appendToContest,withSections} from '../taller/book-plan.js';
test('Preparar poemario conserva las selecciones y añade las versiones en orden',()=>{
 const current=[{poemId:'a',versionId:'anterior',format:{size:12}}];
 const entries=['b','a','c'].map(id=>({poem:{id},version:{id:'v-'+id}}));
 const next=appendToContest(current,entries);
 assert.deepEqual(next,[...current,{poemId:'b',versionId:'v-b'},{poemId:'c',versionId:'v-c'}]);
 assert.equal(current.length,1);
});

import {documentHtml,buildDocx} from '../taller/document-export.js';
test('El poemario incluye títulos de sección una vez por grupo en impresión y DOCX',async()=>{
 const book={profile:{font:'Georgia',size:12,lineSpacing:1.5,margin:2.5,paper:'A4',workTitle:'Prueba',pageLayout:'one-per-page'}};
 const entries=withSections(['Uno','Dos','Tres'].map(title=>({poem:{title},version:{poemText:'Un verso'}})),p=>p.title==='Tres'?'Viento':'Mar & río');
 const html=documentHtml(book,entries);
 assert.equal(html.split('Mar &amp; río').length,2);
 assert.ok(html.indexOf('Mar &amp; río')<html.indexOf('Uno'));
 assert.ok(html.indexOf('Viento')<html.indexOf('Tres'));
 const docx=await buildDocx(book,entries).text();
 assert.equal(docx.split('Mar &amp; río').length,2);
 assert.ok(docx.includes('Viento'));
});

import {chooseSharedVersion,sharedVersion} from '../taller/poem-format.js';
test('La versión se comparte entre folios hasta guardar una revisión nueva',()=>{
 const folios=prefs();
 const poem={id:'a',tags:['costa','viajes'],versions:[
   {id:'v1',savedAt:'2026-01-01',poemText:'Primera'},
   {id:'v2',savedAt:'2026-01-02',poemText:'Segunda'}
 ]};
 chooseSharedVersion(poem,'v1',folios);
 assert.equal(validFolios(folios),true);
 const groups=folioList(poem.tags,[poem],folios);
 for(const group of groups.slice(0,3))assert.equal(sharedVersion(group.rows[0],folios).id,'v1');
 rekeyFolioPoems({preferences:{folios}},'a','poem:7');
 poem.id='poem:7';poem.versions[0].id='cloud-7-1';
 assert.equal(sharedVersion(poem,folios).id,'cloud-7-1');
 poem.versions.push({id:'v3',savedAt:'2026-01-03',poemText:'Tercera'});
 assert.equal(sharedVersion(poem,folios).id,'v3');
 chooseSharedVersion(poem,'v2',folios);
 poem.versions.splice(1,1);
 assert.equal(sharedVersion(poem,folios).id,'v3');
});

test('Restaurar una versión no revierte movimientos posteriores',()=>{
 const data={localTags:{a:['viajes']}};
 restorePoemLinks(data,'a','a',['costa']);
 assert.deepEqual(data.localTags.a,['viajes']);
});
test('Al recuperar una obra con nueva clave vuelven orden, sección, color y versión',()=>{
 const folios=prefs(),item=folios.items[0];
 item.sections=[{name:'Mar',ids:['a']}];item.bookmark='a';
 folios.formats=[{id:'a',key:'5-123',runs:[]}];
 folios.versionChoices=[{id:'a',selected:'v1',latest:'v2'}];
 const data={preferences:{folios,poemColors:{a:'#123456'}},localTags:{a:['costa']},contests:[{selections:[{poemId:'a'}]}]};
 restorePoemLinks(data,'a','nuevo');
 assert.deepEqual(item.order,['b','nuevo']);
 assert.deepEqual(item.sections[0].ids,['nuevo']);
 assert.equal(item.bookmark,'nuevo');
 assert.equal(folios.formats[0].id,'nuevo');
 assert.equal(folios.versionChoices[0].id,'nuevo');
 assert.equal(data.preferences.poemColors.nuevo,'#123456');
 assert.deepEqual(data.localTags,{nuevo:['costa']});
 assert.equal(data.contests[0].selections[0].poemId,'nuevo');
});

test('Los concursos conservan su versión fija al restaurar una versión o la obra entera',()=>{
 for(const to of ['poem:1','poem:7']){
  const selections=[{poemId:'poem:1',versionId:'cloud-1-2'},{poemId:'poem:1',versionId:'latest'}];
  const data={localTags:{},preferences:{},contests:[{selections}]};
  restorePoemLinks(data,'poem:1',to,[],[{from:2,to:4}]);
  assert.deepEqual(selections,[{poemId:to,versionId:'cloud-'+to.slice(5)+'-4'},{poemId:to,versionId:'latest'}]);
 }
});

test('La vista de tabla separa folios activos y disponibles y alterna pertenencia sin borrar el poema',()=>{
 const poem={id:'poem:1',tags:['costa','nocturnos']};
 const groups=folioList(['costa','nocturnos','viajes'],[poem],prefs());
 const split=splitPoemFolios(groups,poem);
 assert.deepEqual(split.inFolios.map(f=>f.tag),['costa','nocturnos']);
 assert.deepEqual(split.outFolios.map(f=>f.tag),['viajes']);

 const data={localTags:{'poem:1':['costa','nocturnos']}};
 const added=togglePoemFolio(data,poem,'viajes');
 assert.equal(added.added,true);
 assert.deepEqual(data.localTags['poem:1'],['costa','nocturnos','viajes']);

 const removed=togglePoemFolio(data,poem,'costa');
 assert.equal(removed.added,false);
 assert.deepEqual(data.localTags['poem:1'],['nocturnos','viajes']);

 togglePoemFolio(data,poem,'nocturnos');
 togglePoemFolio(data,poem,'viajes');
 assert.deepEqual(data.localTags['poem:1'],[]);
});

test('Solo el folio abierto o la Tabla de un folio propio proponen destino',()=>{
 const [all,uno,dos,none]=folioList(['uno','dos'],[]);
 const reader={...uno,opened:true};
 assert.equal(creationDestination('folios',reader,dos),'uno');
 assert.equal(creationDestination('poems',reader,dos),'dos');
 assert.equal(creationDestination('folios',{...reader,opened:false},dos),'');
 for(const virtual of [all,none]){
   assert.equal(creationDestination('folios',{...virtual,opened:true},dos),'');
   assert.equal(creationDestination('poems',reader,virtual),'');
 }
 assert.equal(creationDestination('format',reader,dos),'');
});
