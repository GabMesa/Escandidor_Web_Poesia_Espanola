import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  buildIndexNowPayload,
  CANONICAL_ORIGIN,
  INDEXNOW_ENDPOINT,
  isValidIndexNowKey,
} from '../functions/_lib/indexnow.js';

const key = process.env.INDEXNOW_KEY?.trim();
if (!isValidIndexNowKey(key)) {
  console.error('Definí INDEXNOW_KEY (8-128 caracteres alfanuméricos o guiones) antes de ejecutar este script.');
  process.exit(1);
}

const sitemapXml = await readFile(resolve(process.cwd(), 'sitemap.xml'), 'utf8');
const urls = [...sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
const payload = buildIndexNowPayload(CANONICAL_ORIGIN, key, urls);
if (!payload) {
  console.error('No se encontraron URLs válidas en sitemap.xml.');
  process.exit(1);
}

if (process.argv.includes('--dry-run')) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

const response = await fetch(INDEXNOW_ENDPOINT, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(payload),
});
const body = await response.text();
console.log(`IndexNow HTTP ${response.status} (${payload.urlList.length} URLs)${body ? `: ${body}` : ''}`);
if (!response.ok) process.exit(1);
