import { isValidIndexNowKey } from './_lib/indexnow.js';

const CANONICAL_ORIGIN = 'https://poesia.mimesa.dev';
const LEGACY_PAGES_HOST = 'mesa-de-poesia.pages.dev';
const LEGACY_EDITOR_PATHS = new Set(['/escandidor', '/escandidor/', '/escandidor.html']);
const CURATED_HTML_REDIRECTS = new Map([
  ['/recursos.html', '/recursos'],
  ['/formas-poeticas.html', '/formas-poeticas'],
  ...['componer-versos', 'concursos-de-poesia'].flatMap(slug =>
    ['', '/', '.html'].map(suffix => ['/' + slug + suffix, '/taller/'])
  ),
]);

function isLegacyPagesApex(hostname) {
  return hostname === LEGACY_PAGES_HOST;
}

function isPreviewPagesHost(hostname) {
  return hostname.endsWith(`.${LEGACY_PAGES_HOST}`);
}

function isPagesDevHost(hostname) {
  return isLegacyPagesApex(hostname) || isPreviewPagesHost(hostname);
}

function withRobotsHeader(response, value) {
  const headers = new Headers(response.headers);
  headers.set('X-Robots-Tag', value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const { pathname, search, searchParams, hostname } = url;
  const method = context.request.method.toUpperCase();
  const isRead = method === 'GET' || method === 'HEAD';

  if (isLegacyPagesApex(hostname) && isRead && !pathname.startsWith('/api/')) {
    const targetPath = CURATED_HTML_REDIRECTS.get(pathname) || pathname;
    const destination = new URL(`${targetPath}${search}`, CANONICAL_ORIGIN);
    return new Response(null, {
      status: 301,
      headers: { Location: destination.toString() },
    });
  }

  const indexNowKey = context.env?.INDEXNOW_KEY?.trim();
  if (isRead && !isPagesDevHost(hostname) && isValidIndexNowKey(indexNowKey) && pathname === `/${indexNowKey}.txt`) {
    return new Response(method === 'HEAD' ? null : indexNowKey, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  if (CURATED_HTML_REDIRECTS.has(pathname)) {
    const destination = new URL(CURATED_HTML_REDIRECTS.get(pathname), url.origin);
    const headers = new Headers({ Location: destination.toString() });
    if (isPagesDevHost(hostname)) headers.set('X-Robots-Tag', 'noindex, follow');
    return new Response(null, { status: 301, headers });
  }

  if (LEGACY_EDITOR_PATHS.has(pathname) && searchParams.get('taller') !== '1') {
    const destination = new URL('/taller/', url.origin);
    for (const [key, value] of searchParams.entries()) {
      if (key !== 'taller' && key !== 'real') destination.searchParams.append(key, value);
    }
    const headers = new Headers({ Location: destination.toString() });
    if (isPagesDevHost(hostname)) headers.set('X-Robots-Tag', 'noindex, follow');
    return new Response(null, { status: 301, headers });
  }

  const response = await context.next();

  if (LEGACY_EDITOR_PATHS.has(pathname) && searchParams.get('taller') === '1') {
    return withRobotsHeader(response, 'noindex, nofollow');
  }

  if (isPagesDevHost(hostname)) {
    return withRobotsHeader(response, 'noindex, follow');
  }

  return response;
}
