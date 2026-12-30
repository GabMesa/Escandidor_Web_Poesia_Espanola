export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
export const CANONICAL_ORIGIN = 'https://poesia.mimesa.dev';

export function isValidIndexNowKey(key) {
  const trimmed = String(key ?? '').trim();
  return /^[a-zA-Z0-9-]{8,128}$/.test(trimmed);
}

export function buildIndexNowPayload(origin, rawKey, rawUrls) {
  if (!isValidIndexNowKey(rawKey)) return null;
  const key = rawKey.trim();
  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return null;
  }

  const seen = new Set();
  const urlList = [];
  for (const candidate of rawUrls) {
    try {
      const url = new URL(candidate, parsedOrigin);
      if (url.origin !== parsedOrigin.origin) continue;
      if (url.search || url.hash) continue;
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) continue;
      const normalized = `${parsedOrigin.origin}${url.pathname}`;
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      urlList.push(normalized);
    } catch {
      continue;
    }
  }

  if (urlList.length === 0) return null;

  return {
    host: parsedOrigin.host,
    key,
    keyLocation: `${parsedOrigin.origin}/${key}.txt`,
    urlList,
  };
}
