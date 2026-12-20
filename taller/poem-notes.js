export const noteLimit = 8000;
export const noteMarkup = `
  <label>Nota privada del poema
    <textarea rows="8" maxlength="${noteLimit}" autocomplete="off" placeholder="Ideas, dudas o cambios para revisar…"></textarea>
  </label>
  <small role="status"></small>`;

export function validNotes(notes) {
  return notes && typeof notes === 'object' && !Array.isArray(notes) &&
    Object.entries(notes).every(([id, value]) =>
      /^(draft|poem:\d+|local:(local:[\w-]+|server:\d+))$/.test(id) &&
      typeof value === 'string' && value.length <= noteLimit);
}

export function moveNote(data, from, to) {
  const entries = data.preferences?.poemNotes;
  if (from === to || !entries?.[from] || entries[to]) return false;
  entries[to] = entries[from];
  delete entries[from];
  return true;
}

export function createNotes(data, save, cloudMap) {
  const keyFor = key => {
    if (!key) return 'draft';
    const id = cloudMap()[key]?.poemId || /^server:(\d+)$/.exec(key)?.[1];
    return id ? 'poem:' + id : 'local:' + key;
  };
  const notes = () => data.preferences.poemNotes ??= {};
  const move = (from, to) => moveNote(data, from, to);
  function bind(panel, sourceKey) {
    const input = panel.querySelector('textarea');
    const status = panel.querySelector('small');
    let key;
    function refresh() {
      key = sourceKey();
      const value = data.preferences.poemNotes?.[keyFor(key)] || '';
      if (input.value !== value) input.value = value;
      status.textContent = key ? 'Todas las versiones · Fuera de las entregas' : 'Borrador · Se asociará al guardar el poema.';
    }
    input.oninput = () => {
      // Bind to the displayed document even while the editor changes poems.
      const id = keyFor(key);
      if (input.value) notes()[id] = input.value;
      else delete notes()[id];
      status.textContent = save() ? 'Guardada en este navegador' : 'No se pudo guardar. Copiá la nota antes de salir.';
    };
    refresh();
    return refresh;
  }
  return { bind, move, keyFor, attach(key) {
    if (move('draft', keyFor(key))) save();
  }};
}
