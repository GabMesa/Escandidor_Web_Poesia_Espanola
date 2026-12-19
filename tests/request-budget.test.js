import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openWorkshopStore } from '../taller/workshop-store.js';
import { createEmptyWorkshop } from '../taller/model.js';
import { createCloudSync } from '../cloud-sync.js';

function ruleToRegExp(rule) {
  let transformed;
  if (rule === '/' || rule === '/*') transformed = rule;
  else if (rule.endsWith('/*')) transformed = `${rule.slice(0, -2)}(/*)?`;
  else if (rule.endsWith('/')) transformed = `${rule.slice(0, -1)}(/)?`;
  else if (rule.endsWith('*')) transformed = rule;
  else transformed = `${rule}(/)?`;
  return new RegExp(`^${transformed.replaceAll('.', '\\.').replaceAll('*', '.*')}$`);
}

function invokesFunction(routes, pathname) {
  if (routes.exclude.some((rule) => ruleToRegExp(rule).test(pathname))) return false;
  return routes.include.some((rule) => ruleToRegExp(rule).test(pathname));
}

test('_routes.json excludes static assets and /taller/* while keeping API, sitemap and redirects on Functions', () => {
  const routes = JSON.parse(readFileSync(new URL('../_routes.json', import.meta.url), 'utf8'));
  assert.equal(routes.version, 1);
  assert.ok(Array.isArray(routes.include) && routes.include.length >= 1);
  assert.ok(Array.isArray(routes.exclude));
  assert.ok(routes.include.length + routes.exclude.length <= 100);
  for (const rule of [...routes.include, ...routes.exclude]) {
    assert.ok(rule.startsWith('/'), `rule must start with /: ${rule}`);
    assert.ok(rule.length <= 100, `rule too long: ${rule}`);
  }
  for (const list of [routes.include, routes.exclude]) {
    const splats = list.filter((r) => r.endsWith('/*'));
    for (const splat of splats) {
      const prefix = splat.slice(0, -1);
      for (const other of list) {
        if (other !== splat) assert.ok(!other.startsWith(prefix), `overlapping rules: ${splat} and ${other}`);
      }
    }
  }

  // Static assets and /taller/* must NOT invoke Pages Functions.
  for (const staticPath of [
    '/taller/',
    '/taller/taller.js',
    '/taller/folios.js',
    '/taller/folios.css',
    '/taller/catalog.css',
    '/app.js',
    '/styles.css',
    '/assets/turner-temeraire.jpg',
    '/assets/social-preview.png',
    '/vendor/vosk/model/part-01',
    '/opendyslexic-0.92/OpenDyslexic-Regular.woff2',
    '/favicon.ico',
    '/robots.txt',
  ]) {
    assert.equal(invokesFunction(routes, staticPath), false, `should bypass Functions: ${staticPath}`);
  }

  // API, sitemap, legacy redirects and dynamic editorial slugs MUST invoke Functions.
  for (const dynamicPath of [
    '/api/workshop',
    '/api/auth/me',
    '/api/poems/12',
    '/api/sync-status',
    '/sitemap.xml',
    '/escandidor',
    '/escandidor/',
    '/escandidor.html',
    '/recursos',
    '/formas-poeticas',
    '/componer-versos',
  ]) {
    assert.equal(invokesFunction(routes, dynamicPath), true, `should invoke Functions: ${dynamicPath}`);
  }
});

test('workshop store uses 1 bootstrap request on startup, reuses local cache when unchanged, and debounces bursts', async (t) => {
  const initial = createEmptyWorkshop();
  const values = new Map();
  const calls = [];
  let serverRevision = 3;
  let serverData = structuredClone(initial);

  t.mock.method(globalThis, 'fetch', async (path, options = {}) => {
    calls.push({ path, method: options.method || 'GET' });
    const url = new URL(path, 'https://example.test');
    if (url.pathname === '/api/workshop' && url.searchParams.get('bootstrap') === '1') {
      const knownRev = url.searchParams.get('revision');
      const uid = url.searchParams.get('uid');
      const unchanged = knownRev === String(serverRevision) && uid === '7';
      return Response.json({
        ok: true,
        user: { id: 7, username: 'poeta' },
        otherSessions: 0,
        revision: serverRevision,
        unchanged,
        ...(unchanged ? {} : { data: serverData }),
        sync: { revision: '7:10', changeCursor: 10, autoCleanup: true },
      });
    }
    if (url.pathname === '/api/workshop' && options.method === 'PUT') {
      const body = JSON.parse(options.body);
      serverRevision = body.revision + 1;
      serverData = body.data;
      return Response.json({ ok: true, revision: serverRevision });
    }
    throw new Error(`Unexpected request: ${options.method || 'GET'} ${path}`);
  });

  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => values.set(k, String(v)),
      removeItem: (k) => values.delete(k),
    },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { querySelector: () => null },
  });
  t.after(() => {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else delete globalThis.localStorage;
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
    else delete globalThis.document;
  });

  // 1) First open: single bootstrap request (no /api/auth/me, no second GET).
  const store = await openWorkshopStore({ debounceMs: 80 });
  assert.equal(calls.length, 1);
  assert.match(calls[0].path, /^\/api\/workshop\?bootstrap=1$/);
  assert.deepEqual(store.bootstrap.sync, { revision: '7:10', changeCursor: 10, autoCleanup: true });

  // 2) Rapid burst of Biblioteca edits (folio chips, layout, font size) collapses into 1 PUT.
  calls.length = 0;
  store.data.tagCatalog.push('costa');
  store.data.tagColors.costa = '#3d7164';
  store.save(store.data);
  store.data.localTags['poem:1'] = ['costa'];
  store.save(store.data);
  store.data.preferences.poemColors = { 'poem:1': '#205EA6' };
  store.save(store.data);
  assert.equal(calls.length, 0, 'burst should wait for debounce window');
  await new Promise((r) => setTimeout(r, 130));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'PUT');

  // 3) Toggle and revert back to baseline before debounce fires -> 0 PUTs.
  calls.length = 0;
  store.data.localTags['poem:1'] = ['costa', 'extra'];
  store.save(store.data);
  store.data.localTags['poem:1'] = ['costa'];
  store.save(store.data);
  await new Promise((r) => setTimeout(r, 130));
  assert.equal(calls.length, 0, 'reverted edit should send zero network requests');

  // 4) Next-day reload: single bootstrap request with revision & uid returns unchanged: true.
  calls.length = 0;
  const reopened = await openWorkshopStore({ debounceMs: 80 });
  assert.equal(calls.length, 1);
  assert.match(calls[0].path, /bootstrap=1/);
  assert.match(calls[0].path, /revision=4/);
  assert.match(calls[0].path, /uid=7/);
  assert.deepEqual(reopened.data.localTags['poem:1'], ['costa']);
});

test('cloud sync skips all startup network calls when reload matches bootstrap revision and skips extra /compress when server auto-compresses', async () => {
  const values = new Map();
  const storage = {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, String(v)),
    removeItem: (k) => values.delete(k),
  };
  const calls = [];
  const request = async (path, options = {}) => {
    calls.push({ path, method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null });
    if (path === '/api/sync-status') return Response.json({ ok: true, revision: '9:5', changeCursor: 5 });
    if (path === '/api/trash') return Response.json({ ok: true, trash: [], deletedPoemIds: [], policy: { autoCleanup: true } });
    if (path.startsWith('/api/poems?')) {
      return Response.json({
        ok: true,
        poems: [{ id: 11, title: 'Luna', versions: [{ version: 1, versionName: 'v1', content: 'Verso uno', sync: { id: 'v1' } }] }],
        nextCursor: null,
      });
    }
    if (path === '/api/poems/11' && options.method === 'PUT') {
      return Response.json({ ok: true, poem: { id: 11, version: 2 }, syncedVersion: 2, autoCompressed: true });
    }
    throw new Error(`Unexpected request: ${options.method || 'GET'} ${path}`);
  };

  // First session populates persisted sync metadata.
  const first = createCloudSync({ storage, request, shouldAutoCompress: () => true });
  first.setUser({ id: 9 });
  await first.loadFromServer({ syncStatus: { revision: '9:5', changeCursor: 5 } });
  assert.equal(calls.some((c) => c.path === '/api/sync-status'), false, 'uses pre-fetched bootstrap syncStatus');
  assert.equal(calls.some((c) => c.path === '/api/trash'), true);

  // Next day reload (new createCloudSync instance) with same bootstrap revision -> ZERO requests!
  calls.length = 0;
  const reloaded = createCloudSync({ storage, request, shouldAutoCompress: () => false });
  reloaded.setUser({ id: 9 });
  await reloaded.loadFromServer({ syncStatus: { revision: '9:5', changeCursor: 5 } });
  assert.deepEqual(calls, [], 'unchanged reload with bootstrap syncStatus must make 0 API requests');

  // Saving with autoCompress enabled sends autoCompress:true in PUT and skips separate /compress.
  calls.length = 0;
  const savingSync = createCloudSync({ storage, request, shouldAutoCompress: () => true });
  savingSync.setUser({ id: 9 });
  await savingSync.syncSavedVersion({
    poemKey: 'server:11',
    title: 'Luna',
    version: { id: 'v2', versionNumber: 2, savedAt: '2026-01-02T00:00:00Z', poemText: 'Verso dos', settings: {}, kind: 'manual' },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'PUT');
  assert.equal(calls[0].path, '/api/poems/11');
  assert.equal(calls[0].body.autoCompress, true);
});
