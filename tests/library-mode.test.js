import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LIBRARY_UI, normalizeLibraryUi, resolveInitialLibraryUi, saveLibraryUi } from '../taller/library-mode.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('defaults to classic library for gradual opt-in rollout and remembers switching back and forth', () => {
  const storage = createMemoryStorage();
  assert.equal(DEFAULT_LIBRARY_UI, 'classic');
  assert.equal(resolveInitialLibraryUi({ storage }), 'classic');

  assert.equal(saveLibraryUi('new', { storage, userId: 7 }), 'new');
  assert.equal(resolveInitialLibraryUi({ storage, userId: 7 }), 'new');
  // Switching back to classic persists immediately without needing any server round-trip.
  assert.equal(saveLibraryUi('classic', { storage, userId: 7 }), 'classic');
  assert.equal(resolveInitialLibraryUi({ storage, userId: 7 }), 'classic');
});

test('supports explicit URL overrides and deep links to new library views', () => {
  const storage = createMemoryStorage();
  saveLibraryUi('classic', { storage, userId: 7 });

  assert.equal(resolveInitialLibraryUi({ search: '?biblioteca=nueva', storage, userId: 7 }), 'new');
  assert.equal(resolveInitialLibraryUi({ search: '?modo=tabla', storage, userId: 7 }), 'new');
  assert.equal(resolveInitialLibraryUi({ search: '?agrupar=folios', storage, userId: 7 }), 'new');
  assert.equal(resolveInitialLibraryUi({ search: '?folio=all&hoja=1', storage, userId: 7 }), 'new');

  saveLibraryUi('new', { storage, userId: 7 });
  assert.equal(resolveInitialLibraryUi({ search: '?biblioteca=clasica', storage, userId: 7 }), 'classic');
  assert.equal(resolveInitialLibraryUi({ search: '?biblioteca=vieja&modo=tabla', storage, userId: 7 }), 'classic');
  assert.equal(normalizeLibraryUi('unknown'), null);
});

test('inherits guest choice after sign-in until the account picks its own mode', () => {
  const storage = createMemoryStorage();
  saveLibraryUi('new', { storage });
  assert.equal(resolveInitialLibraryUi({ storage, userId: 12 }), 'new');
  saveLibraryUi('classic', { storage, userId: 12 });
  assert.equal(resolveInitialLibraryUi({ storage, userId: 12 }), 'classic');
});
