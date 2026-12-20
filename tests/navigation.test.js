import test from 'node:test';
import assert from 'node:assert/strict';
import {destination, publicRoute, panelPosition} from '../taller/navigation.js';

test('Notas conserva la pestaña y la referencia sin serializar el contenido',()=>{
  const document={key:'A',id:'v1',text:'privado'};
  const panel=panelPosition({document,tab:'notes',notes:'privado',query:'privado'});
  assert.deepEqual(panel.document,{key:'A',id:'v1'});
  assert.equal(panel.tab,'notes');
  assert.doesNotMatch(JSON.stringify(panel),/privado/);
  const screen={view:'editor'};
  assert.notEqual(destination({screen,panel}),destination({screen,panel:{tab:'rhymes'}}));
});

test('Enfoque tiene su propio destino y salir recupera el panel anterior',()=>{
  const editor={screen:{view:'editor'},panel:{mode:'both'}};
  const original=destination(editor);
  editor.panel.focus=true;
  assert.notEqual(destination(editor),original);
  editor.panel.focus=false;
  assert.equal(destination(editor),original);
});

const entry=()=>({
  screen:{view:'library',libraryUi:'new',query:'verso privado',tags:['inédito']},
  ui:{tab:'folios',poemId:'local:título'},
  modern:{reader:{id:'tag:inédito',opened:true,page:'local:título',leaf:0},choice:{version:'v1'}}
});

test('La URL pública omite referencias locales, búsquedas, títulos y nombres de folio',()=>{
  const route=publicRoute('https://example.org/taller/?folio=tag:privado&hoja=4',entry());
  assert.equal(route.search,'?view=library&biblioteca=new');
});

test('Cambiar de página, versión o vista crea destinos distintos',()=>{
  const state=entry();
  const routes=new Set([destination(state)]);
  state.modern.reader.leaf++;
  routes.add(destination(state));
  state.modern.choice.version='v2';
  routes.add(destination(state));
  state.ui.tab='poems';
  routes.add(destination(state));
  state.ui.detail=true;
  routes.add(destination(state));
  state.ui.historyId=state.ui.poemId;
  routes.add(destination(state));
  assert.equal(routes.size,6);
});

test('El contexto de Tabla puede actualizarse sin navegar',()=>{
  const state=entry();
  state.ui.tab='poems';
  const route=destination(state);
  state.screen.query='otro verso';
  state.screen.checked=['local:título'];
  state.ui.tableScroll=200;
  state.modern.expanded=[['none',true]];
  assert.equal(destination(state),route);
});
