export const TRASH_MAX_BYTES = 512 * 1024;
export const TRASH_MAX_COPIES = 10;
export const TRASH_RETENTION_DAYS = 30;

// Use the same serialized group shape as boundedLocalTrash before editing the store.
export function libraryTrashImpact(store, command, titleFor, compress, now = Date.now()) {
  const existing = Object.entries(store.trash || {}).flatMap(([title, groups]) =>
    groups.map(group => ({ ...group, title })));
  const incoming = [];
  for (const key of new Set(command.poemKeys)) {
    const versions = store.poems[key] || [];
    let removed;
    switch (command.action) {
      case 'delete-poems': removed = versions; break;
      case 'delete-version': removed = versions.filter(v => String(v.id) === String(command.versionId)); break;
      case 'delete-versions': {
        const ids = new Set(command.entries.filter(e => e.poemKey === key).map(e => String(e.versionId)));
        removed = versions.filter(v => ids.has(String(v.id)));
        break;
      }
      case 'compress': removed = compress(versions, key).removed; break;
      default: throw Error('Acción de papelera desconocida.');
    }
    if (removed.length) incoming.push({ poemKey:key, deletedAt:new Date(now).toISOString(), versions:removed, title:titleFor(key, versions) });
  }
  const entries = [...existing, ...incoming];
  const { removed } = applyTrashPolicy(entries, { autoCleanup:false });
  return { count:entries.length, bytes:entries.reduce((sum, entry) => sum + trashEntryBytes(entry), 0),
    atRisk:removed.length, incoming:incoming.length };
}

export function trashTimestamp(value) {
  const date = String(value ?? '');
  return Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(date) ? date.replace(' ', 'T') + 'Z' : date);
}

export function trashEntryBytes(entry) {
  return new TextEncoder().encode(JSON.stringify(entry)).byteLength;
}

export function applyTrashPolicy(entries, { autoCleanup = true, now = Date.now() } = {}) {
  const cutoff = now - TRASH_RETENTION_DAYS * 86400000;
  const ordered = [...entries].sort((a, b) => trashTimestamp(b.deletedAt) - trashTimestamp(a.deletedAt));
  const retained = [];
  const removed = [];
  for (const entry of ordered) {
    if (autoCleanup && trashTimestamp(entry.deletedAt) <= cutoff) removed.push(entry);
    else retained.push(entry);
  }
  let usedBytes = retained.reduce((sum, entry) => sum + trashEntryBytes(entry), 0);
  while (retained.length > TRASH_MAX_COPIES || usedBytes > TRASH_MAX_BYTES) {
    const entry = retained.pop();
    usedBytes -= trashEntryBytes(entry);
    removed.push(entry);
  }
  return { retained, removed, usedBytes };
}
