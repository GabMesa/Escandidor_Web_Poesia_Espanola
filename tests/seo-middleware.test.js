import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onRequest } from '../functions/_middleware.js';
import { onRequestGet as getSitemap } from '../functions/sitemap.xml.js';
import { buildIndexNowPayload } from '../functions/_lib/indexnow.js';
import { CLASSIC_POEM_SLUGS, SITEMAP_CLASSIC_POEM_SLUGS } from '../functions/_lib/classic-poem-slugs.js';

function makeContext(url, nextResponse = new Response('ok', { status: 200 }), env = {}) {
  return {
    request: new Request(url),
    env,
    next: async () => nextResponse,
  };
}

test('redirects direct visits to legacy /escandidor paths permanently to /taller/', async () => {
  for (const path of ['/escandidor', '/escandidor/', '/escandidor.html']) {
    const response = await onRequest(makeContext(`https://poesia.mimesa.dev${path}`));
    assert.equal(response.status, 301, path);
    assert.equal(response.headers.get('location'), 'https://poesia.mimesa.dev/taller/');
  }

  const withError = await onRequest(makeContext('https://poesia.mimesa.dev/escandidor?auth_error=test'));
  assert.equal(withError.status, 301);
  assert.equal(withError.headers.get('location'), 'https://poesia.mimesa.dev/taller/?auth_error=test');
});

test('allows embedded iframe editor requests with noindex header', async () => {
  const response = await onRequest(makeContext('https://poesia.mimesa.dev/escandidor.html?taller=1&real=1'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
});

test('redirects legacy mesa-de-poesia.pages.dev apex permanently to poesia.mimesa.dev and keeps previews noindex', async () => {
  const home = await onRequest(makeContext('https://mesa-de-poesia.pages.dev/'));
  assert.equal(home.status, 301);
  assert.equal(home.headers.get('location'), 'https://poesia.mimesa.dev/');
  assert.equal(home.headers.get('x-robots-tag'), null);

  const subpage = await onRequest(makeContext('https://mesa-de-poesia.pages.dev/metrica/cancion-del-pirata?ref=old'));
  assert.equal(subpage.status, 301);
  assert.equal(subpage.headers.get('location'), 'https://poesia.mimesa.dev/metrica/cancion-del-pirata?ref=old');

  const apiPost = await onRequest({
    request: new Request('https://mesa-de-poesia.pages.dev/api/webhooks/kofi', { method: 'POST' }),
    next: async () => new Response('ok', { status: 200 }),
  });
  assert.equal(apiPost.status, 200);
  assert.equal(apiPost.headers.get('x-robots-tag'), 'noindex, follow');

  const preview = await onRequest(makeContext('https://abc123.mesa-de-poesia.pages.dev/taller/'));
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get('x-robots-tag'), 'noindex, follow');

  const customDomain = await onRequest(makeContext('https://poesia.mimesa.dev/taller/'));
  assert.equal(customDomain.status, 200);
  assert.equal(customDomain.headers.get('x-robots-tag'), null);
});

test('serves IndexNow verification key file on poesia.mimesa.dev only when configured', async () => {
  const configured = await onRequest(
    makeContext(
      'https://poesia.mimesa.dev/poesiakey12345.txt',
      new Response('fallback', { status: 404 }),
      { INDEXNOW_KEY: 'poesiakey12345' }
    )
  );
  assert.equal(configured.status, 200);
  assert.equal(await configured.text(), 'poesiakey12345');

  const unconfigured = await onRequest(
    makeContext('https://poesia.mimesa.dev/poesiakey12345.txt', new Response('fallback', { status: 404 }), {})
  );
  assert.equal(unconfigured.status, 404);

  const payload = buildIndexNowPayload('https://poesia.mimesa.dev', 'poesiakey12345', [
    'https://poesia.mimesa.dev/',
    'https://poesia.mimesa.dev/taller/',
    'https://poesia.mimesa.dev/taller/?view=editor',
    'https://poesia.mimesa.dev/api/poems',
    'https://evil.example/',
  ]);
  assert.deepEqual(payload, {
    host: 'poesia.mimesa.dev',
    key: 'poesiakey12345',
    keyLocation: 'https://poesia.mimesa.dev/poesiakey12345.txt',
    urlList: ['https://poesia.mimesa.dev/', 'https://poesia.mimesa.dev/taller/'],
  });
});

test('curated sitemap stays focused on core URLs and flagship classic poems', async () => {
  assert.ok(SITEMAP_CLASSIC_POEM_SLUGS.length >= 15 && SITEMAP_CLASSIC_POEM_SLUGS.length <= 30);
  for (const slug of SITEMAP_CLASSIC_POEM_SLUGS) {
    assert.ok(CLASSIC_POEM_SLUGS.includes(slug), `Unknown featured slug: ${slug}`);
  }

  const res = await getSitemap({ env: {} });
  assert.equal(res.status, 200);
  const dynamicXml = await res.text();
  const dynamicLocs = [...dynamicXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(dynamicLocs.length, 10 + SITEMAP_CLASSIC_POEM_SLUGS.length);
  for (const required of [
    'https://poesia.mimesa.dev/',
    'https://poesia.mimesa.dev/taller/',
    'https://poesia.mimesa.dev/separar-en-silabas-metricas',
    'https://poesia.mimesa.dev/separar-en-silabas',
    'https://poesia.mimesa.dev/metrica/',
    'https://poesia.mimesa.dev/recursos',
    'https://poesia.mimesa.dev/formas-poeticas',
    'https://poesia.mimesa.dev/metrica/cancion-del-pirata',
  ]) {
    assert.ok(dynamicLocs.includes(required), `Missing ${required} in dynamic sitemap`);
  }

  const staticXml = await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8');
  const staticLocs = [...staticXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(staticLocs, dynamicLocs);
});
