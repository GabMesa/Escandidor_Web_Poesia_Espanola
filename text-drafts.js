/** One recovery slot per active library. Never serialize editor state or notes. */
export function textDrafts(owner, storage = () => localStorage) {
  const key = 'escandador.textDraft.v1.' + encodeURIComponent(owner);
  let current;
  return {
    read() {
      current = storage().getItem(key);
      if (current === null) return null;
      const draft = JSON.parse(current);
      if (!draft || !['poemKey','versionId','title','text'].every(field => typeof draft[field] === 'string')) {
        throw Error('Borrador ilegible');
      }
      return draft;
    },
    write({poemKey, versionId, title, text, destination}) {
      const serialized = JSON.stringify({poemKey, versionId, title, text,
        ...(!poemKey && typeof destination === "string" ? {destination} : {})});
      const target = storage();
      if (target.getItem(key) !== current) throw Error('El borrador cambió en otra pestaña');
      target.setItem(key, serialized);
      current = serialized;
    },
    clear() {
      const target = storage();
      if (target.getItem(key) !== current) return;
      target.removeItem(key);
      current = null;
    }
  };
}
