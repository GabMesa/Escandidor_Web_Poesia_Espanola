import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textDrafts } from '../text-drafts.js';

const draft = {poemKey:'A', versionId:'v2', title:'Río', text:'  luz\n\nmar  \n'};
function memory() {
  const data = new Map();
  return {getItem:key => data.get(key) ?? null, setItem:(key,value)=>data.set(key,value), removeItem:key=>data.delete(key)};
}

test('recupera texto exacto por dueño sin copiar notas ni crear versiones', () => {
  const storage = memory();
  const open = owner => textDrafts(owner, () => storage);
  const first = open('1');
  assert.equal(first.read(), null);
  first.write({...draft, notes:'privado', versions:[]});
  assert.deepEqual(open('1').read(), draft);
  assert.equal(open('2').read(), null);
  assert.equal(open('anonymous').read(), null);
  first.clear();
  assert.equal(open('1').read(), null);
});

test('un fallo de cuota conserva la última copia confirmada', () => {
  const storage = memory();
  const slot = textDrafts('anonymous', () => storage);
  slot.read();
  slot.write(draft);
  storage.setItem = () => { throw Error('quota'); };
  assert.throws(()=>slot.write({...draft,text:''}), /quota/);
  assert.deepEqual(slot.read(), draft);
});

test('otra pestaña no elimina ni pisa un borrador más reciente', () => {
  const storage = memory();
  const open = () => textDrafts('1', () => storage);
  const a = open(), b = open();
  a.read();
  b.read();
  b.write(draft);
  a.clear();
  assert.throws(()=>a.write({...draft,text:'otro'}));
  assert.deepEqual(open().read(), draft);
});

test('El destino se recupera solo mientras el borrador no tenga identidad', () => {
  const storage = memory();
  const slot = textDrafts('anonymous', () => storage);
  slot.read();
  for (const destination of ['uno', 'dos', '']) {
    const pending = {...draft, poemKey:'', versionId:'', destination};
    slot.write({...pending, notes:'privado'});
    assert.deepEqual(slot.read(), pending);
  }
  slot.write({...draft, destination:'uno'});
  assert.deepEqual(slot.read(), draft);
  slot.clear();
  assert.equal(slot.read(), null);
});
