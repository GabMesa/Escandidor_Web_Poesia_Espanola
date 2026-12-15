export const paperGroups = {
  light: ['Lino', 'Salvia', 'Niebla', 'Marfil', 'Rosa', 'Lavanda', 'Espuma', 'Arena'],
  dark: ['Ciruela', 'Obsidiana', 'Bosque', 'Medianoche', 'Cacao', 'Petróleo', 'Granate']
};

export function populatePapers(select) {
  const doc = select.ownerDocument;
  select.replaceChildren();
  for (const [mode, names] of Object.entries(paperGroups)) {
    const group = doc.createElement('optgroup');
    group.label = mode === 'light' ? 'Claros' : 'Oscuros';
    group.dataset.mode = mode;
    for (const name of names) {
      const option = doc.createElement('option');
      option.textContent = name;
      option.dataset.paper = option.value = name.toLowerCase();
      group.append(option);
    }
    select.append(group);
  }
}

export const paperKey = mode => 'mesa.workshopPalette.' + mode;

export function preferredPaper(mode) {
  const names = paperGroups[mode];
  let saved;
  try { saved = localStorage.getItem(paperKey(mode)); } catch {}
  return names.some(name => name.toLowerCase() === saved) ? saved : names[0].toLowerCase();
}
