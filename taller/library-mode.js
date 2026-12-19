export const DEFAULT_LIBRARY_UI = 'classic';
const STORAGE_PREFIX = 'escandador.libraryUi.v1';

export function normalizeLibraryUi(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['new', 'nueva', 'folios'].includes(raw)) return 'new';
  if (['classic', 'clasica', 'clásica', 'vieja', 'legacy'].includes(raw)) return 'classic';
  return null;
}

export function resolveInitialLibraryUi({
  search = '',
  storage = globalThis.localStorage,
  userId = null,
} = {}) {
  const params = new URLSearchParams(search);
  const explicit = normalizeLibraryUi(params.get('biblioteca'));
  if (explicit) return explicit;
  if (params.get('modo') === 'tabla' || params.get('agrupar') === 'folios' || params.has('folio')) {
    return 'new';
  }
  if (storage) {
    try {
      const scoped = userId ? normalizeLibraryUi(storage.getItem(`${STORAGE_PREFIX}:${userId}`)) : null;
      if (scoped) return scoped;
      const shared = normalizeLibraryUi(storage.getItem(STORAGE_PREFIX));
      if (shared) return shared;
    } catch {}
  }
  return DEFAULT_LIBRARY_UI;
}

export function saveLibraryUi(mode, {
  storage = globalThis.localStorage,
  userId = null,
} = {}) {
  const normalized = mode === 'new' ? 'new' : 'classic';
  if (storage) {
    try {
      storage.setItem(STORAGE_PREFIX, normalized);
      if (userId) storage.setItem(`${STORAGE_PREFIX}:${userId}`, normalized);
    } catch {}
  }
  return normalized;
}
