import { restorePoemLinks } from './folio-model.js';
import { poemStorage } from '../poem-storage.js';
import { renderVersionSelectOptions } from '../poem-version-selection.js';
import { sortPoemsByLastUpdate } from '../poem-library-order.js';
import { showPoemColorPicker } from '../poem-color-picker.js';
import { escapeHtml as h, latestVersion, countLines, poemBlocks } from './model.js';
import { buildHistoryMarkdown, sortPoemVersions } from '../poem-exports.js';
import { compressPoemVersions } from '../poem-compression.js';
import { downloadFile, safeName, buildDocx, printDocument } from './document-export.js';
import { tagCatalog, tagMarkup, tagStyle } from './tag-library.js';
import { downloadLibraryPdf } from './library-pdf.js';
import { createPoemImportDialog } from './poem-import-dialog.js';

const versionKey = (poemId, versionId) => JSON.stringify([poemId, String(versionId)]);
const label = (v) => v.label || `Versión ${v.versionNumber || 1}`;
const date = (v) => (v.savedAt ? new Date(v.savedAt).toLocaleDateString('es-UY', { day: 'numeric', month: 'short' }) : 'Sin fecha');

export function createLegacyLibrary({ state, allPoems, persist, showDialog, toast, command, openEditor, render }) {
  const importer = createPoemImportDialog({ allPoems, showDialog, command, render, toast });
  const tags = (values) => values.map((t) => tagMarkup(state.data, t)).join('');
  const ui = state.library;
  ui.checkedVersions ??= [];

  function checkedVersions() {
    return allPoems().flatMap((poem) =>
      poem.versions
        .filter((version) => ui.checkedVersions.includes(versionKey(poem.id, version.id)))
        .map((version) => ({ poem, version }))
    );
  }
  function selected() { return allPoems().find((p) => p.id === ui.poemId); }
  function chosen(p) { return ui.versionId === 'latest' ? latestVersion(p) : p.versions.find((v) => v.id === ui.versionId) || latestVersion(p); }
  function trashEntries() {
    let native = {};
    try { native = JSON.parse(poemStorage.getItem('escandador.poemMemory.v1') || '{}').trash || {}; } catch {}
    return [
      ...(state.data.libraryTrash || []).map((g, i) => ({ ...g, demo: true, index: i })),
      ...Object.entries(native).flatMap(([title, groups]) => (groups || []).map((g, i) => ({ ...g, title, index: i, demo: false }))),
    ];
  }

  function renderHtml(heading) {
    const tab = ui.tab === 'trash' ? 'trash' : 'poems';
    const poems = sortPoemsByLastUpdate(allPoems());
    const allTags = tagCatalog(state.data, poems);
    const q = state.query.trim().toLocaleLowerCase('es');
    const validVersionKeys = new Set(poems.flatMap((p) => p.versions.map((v) => versionKey(p.id, v.id))));
    ui.checkedVersions = ui.checkedVersions.filter((key) => validVersionKeys.has(key));
    const filtered = poems.filter(
      (p) =>
        (!q || (p.title + ' ' + p.versions.map((v) => label(v) + ' ' + v.poemText).join(' ')).toLocaleLowerCase('es').includes(q)) &&
        (!state.tags.length || (state.tagMode === 'all' ? state.tags.every((t) => p.tags.includes(t)) : state.tags.some((t) => p.tags.includes(t))))
    );
    state.checked = state.checked.filter((id) => poems.some((p) => p.id === id));
    if (!filtered.some((p) => p.id === ui.poemId)) {
      ui.poemId = filtered[0]?.id || '';
      ui.versionId = 'latest';
    }
    const p = selected();
    const v = p && chosen(p);
    const trash = trashEntries();
    const s = ui.settings;
    return (
      heading(
        'BIBLIOTECA DEL TALLER',
        'Tus poemas, con toda su historia.',
        'Organizá etiquetas, revisá versiones y prepará archivos desde un solo lugar.',
        `<button data-lib="import">Importar Markdown</button><button data-lib="settings">Preferencias</button><button class="primary" data-action="new-poem">+ Nuevo poema</button>`
      ) +
      `<div class="library-rollout-banner" role="region" aria-label="Nueva Biblioteca"><div><strong>Nueva Biblioteca disponible</strong><p class="small muted">Probá folios, vista de tabla y formato de lectura. Tus poemas y etiquetas se comparten y podés volver a la vista clásica cuando quieras.</p></div><button type="button" class="primary" data-action="switch-library-ui" data-library-ui="new">Probar nueva Biblioteca →</button></div>` +
      `<div class="library-overview"><span><strong>${poems.length}</strong> poemas</span><span><strong>${poems.reduce((n, item) => n + item.versions.length, 0)}</strong> versiones</span><span><strong>${allTags.length}</strong> etiquetas</span><button data-lib="tab" data-tab="trash" class="${tab === 'trash' ? 'active' : ''}">Papelera · ${trash.length}</button><button data-lib="tab" data-tab="poems" class="${tab === 'poems' ? 'active' : ''}">Mis poemas</button></div>` +
      (tab === 'trash'
        ? renderTrash(trash)
        : `<div class="toolbar library-toolbar"><input id="poem-search" type="search" aria-label="Buscar poemas" placeholder="Buscar poemas, versiones o palabras…" value="${h(state.query)}"><select id="tag-mode" aria-label="Modo de filtro"><option value="all" ${state.tagMode === 'all' ? 'selected' : ''}>Todas las etiquetas</option><option value="any" ${state.tagMode === 'any' ? 'selected' : ''}>Cualquiera de las etiquetas</option></select><button data-action="manage-tags">Crear / gestionar etiquetas</button></div><div class="filters"><button class="chip ${!state.tags.length ? 'active' : ''}" data-action="clear-tags">Todos</button>${allTags.map((t) => `<button class="chip ${state.tags.includes(t) ? 'active' : ''}" data-action="filter-tag" data-tag="${h(t)}" style="${tagStyle(state.data, t)}" aria-pressed="${state.tags.includes(t)}">${h(t)} · ${poems.filter((item) => item.tags.includes(t)).length}</button>`).join('')}</div><div class="library-bulk"><label class="check"><input type="checkbox" data-lib-all ${filtered.length && filtered.every((item) => state.checked.includes(item.id)) ? 'checked' : ''}>Seleccionar visibles</label><span>${state.checked.length ? state.checked.length + ' seleccionados' : filtered.length + ' poemas'}</span><div class="actions"><button data-action="bulk-tags" ${state.checked.length ? '' : 'disabled'}>Etiquetar</button><button data-lib="export-selection" ${state.checked.length ? '' : 'disabled'}>Descargar</button><button data-lib="compress-selection" ${state.checked.length ? '' : 'disabled'}>Comprimir</button><button data-lib="delete-selection" ${state.checked.length ? '' : 'disabled'}>A papelera</button></div></div><div class="library-split"><section class="library-list" aria-label="Poemas de la biblioteca">${filtered.map((item) => {
            const latest = latestVersion(item);
            const color = item.displayColor || item.color || s.colors?.[item.title] || '#205EA6';
            return `<article class="poem-card library-row ${item.id === ui.poemId ? 'selected' : ''}" style="--row-color:${/^#[\da-f]{6}$/i.test(color) ? color : '#205EA6'}"><input type="checkbox" aria-label="Seleccionar ${h(item.title)}" data-check-poem="${h(item.id)}" ${state.checked.includes(item.id) ? 'checked' : ''}><button class="library-row-main" data-lib="select" data-id="${h(item.id)}" aria-pressed="${item.id === ui.poemId}"><span class="library-row-title"><span class="poem-color-dot" aria-hidden="true"></span>${h(item.title)}</span><span class="tag-row">${tags(item.tags)}</span><span class="library-row-meta">${item.versions.length} versiones · ${countLines(latest.poemText).verses} versos · ${date(latest)} ${item.demo ? '· Ejemplo' : ''}</span></button><button data-action="edit-poem" data-id="${h(item.id)}" class="library-row-open" title="Abrir ${h(item.title)} en Escandidor" aria-label="Abrir ${h(item.title)} en Escandidor">↗</button></article>`;
          }).join('') || '<div class="empty">No hay poemas que coincidan con estos filtros.</div>'}</section><section class="library-inspector" aria-label="Poema y versiones">${p ? `<div class="library-inspector-head"><div><p class="eyebrow">${p.local ? 'POEMA GUARDADO' : 'POEMA DE EJEMPLO'}</p><h2>${h(p.title)}</h2></div><div class="actions"><button data-lib="rename-poem">Renombrar</button><button data-lib="delete-one" aria-label="Enviar poema a la papelera">Borrar poema</button></div></div><div class="library-inspector-tags"><span class="tag-row">${tags(p.tags)}</span><button data-action="edit-tags" data-id="${h(p.id)}" class="quiet small">Agregar etiquetas</button><button data-action="poem-notes" data-id="${h(p.id)}">Notas</button><button data-lib="appearance" class="quiet small">Color y fuente</button></div><div class="library-preview-bar"><label>Versión a revisar<select id="library-version"><option value="latest" ${ui.versionId === 'latest' ? 'selected' : ''}>Última versión · automática</option>${renderVersionSelectOptions(p.versions, ui.versionId, (ver) => `${label(ver)} · ${date(ver)}`)}</select></label><button class="primary" data-lib="open-version">Abrir en Escandidor ↗</button></div><div class="library-poem-preview">${poemBlocks(v.poemText).map((b) => (b.type === 'quote' ? `<blockquote>${h(b.lines.join('\n'))}</blockquote>` : `<div class="verse">${h(b.lines[0]) || '&nbsp;'}</div>`)).join('')}</div><div class="library-downloads"><span>${countLines(v.poemText).verses} versos · ${countLines(v.poemText).quotes} líneas de cita</span><div class="actions"><button data-lib="download-version" data-format="md">MD</button><button data-lib="download-version" data-format="docx">DOCX</button><button data-lib="download-version" data-format="pdf">PDF</button></div></div><div class="library-version-heading"><h3>Historial de versiones</h3><div class="actions"><button data-lib="export-poem">Descargar historial</button><button data-lib="compress-one">Comprimir</button></div></div><p class="hint">Revisar o renombrar una versión no cambia el texto. Para escribir, abrila en Escandidor.</p><div class="library-version-selection"><label class="check"><input type="checkbox" data-check-all-versions ${p.versions.every((ver) => ui.checkedVersions.includes(versionKey(p.id, ver.id))) ? 'checked' : ''}>Seleccionar todas las versiones de este poema</label><span class="small muted">${ui.checkedVersions.length} versiones marcadas en la biblioteca</span><div class="actions"><button data-lib="export-versions" ${ui.checkedVersions.length ? '' : 'disabled'}>Descargar marcadas</button><button data-lib="delete-versions" ${ui.checkedVersions.length ? '' : 'disabled'}>Borrar marcadas</button></div></div><div class="library-versions">${sortPoemVersions(p.versions).reverse().map((ver) => `<div class="library-version-row"><input type="checkbox" data-check-version="${h(versionKey(p.id, ver.id))}" aria-label="Seleccionar ${h(label(ver))}" ${ui.checkedVersions.includes(versionKey(p.id, ver.id)) ? 'checked' : ''}><div><strong>${h(label(ver))}</strong><span>${date(ver)} · ${ver.kind === 'autosave' ? 'Borrador automático' : 'Guardada'} ${latestVersion(p).id === ver.id ? '· Última' : ''}</span></div><div class="actions"><button data-lib="show-version" data-version="${h(ver.id)}">Ver</button><button data-lib="open-row-version" data-version="${h(ver.id)}">Abrir</button><button data-lib="download-row-version" data-version="${h(ver.id)}" data-format="md">MD</button><button data-lib="download-row-version" data-version="${h(ver.id)}" data-format="pdf">PDF</button><button data-lib="rename-version" data-version="${h(ver.id)}">Renombrar</button><button data-lib="delete-version" data-version="${h(ver.id)}" aria-label="Enviar ${h(label(ver))} a la papelera">×</button></div></div>`).join('')}</div>` : '<div class="empty">Seleccioná un poema para revisar su historia.</div>'}</section></div>`)
    );
  }

  function renderTrash(entries) {
    return `<section class="panel library-trash"><div class="row"><div><h2>Papelera</h2><p class="muted small">Recuperá poemas y versiones eliminados.</p></div><button data-lib="empty-trash" ${entries.length ? '' : 'disabled'}>Vaciar papelera</button></div><label class="check"><input id="library-cleanup" type="checkbox" ${ui.settings.autoCleanup !== false ? 'checked' : ''}>Limpieza automática después de 30 días</label><p class="hint">${Math.ceil((ui.settings.trashUsedBytes || 0) / 1024)} / 512 KB de archivos locales. Límite: 10 copias. Las copias de ejemplo están separadas.</p>${entries.map((g, i) => `<div class="library-trash-row"><div><h3>${h(g.title)}</h3><p class="small muted">${g.versions.length} versiones · ${new Date(g.deletedAt).toLocaleDateString('es-UY')}${g.demo ? ' · Ejemplo' : ''}</p></div><button data-lib="restore" data-index="${i}">Restaurar</button></div>`).join('') || '<div class="empty">La papelera está vacía.</div>'}</section>`;
  }

  function samplePoem(p) { return state.data.poems.find((d) => d.id === p.id && !d.linkedLocalId); }
  function addTrash(p, versions, whole = false) {
    state.data.libraryTrash ??= [];
    state.data.libraryTrash.unshift({ id: crypto.randomUUID(), poemId: p.id, title: p.title, tags: [...p.tags], versions: structuredClone(versions), color: p.color, font: p.font, whole, deletedAt: new Date().toISOString() });
  }

  async function mutate(action, poems = [], extra = {}) {
    const locals = poems.filter((p) => p.local);
    const demos = poems.filter((p) => !p.local);
    if (['delete-poems', 'delete-version', 'delete-versions', 'compress'].includes(action)) {
      state.data.libraryRecovery ??= [];
      for (const p of locals) {
        state.data.libraryRecovery = state.data.libraryRecovery.filter((r) => r.poemId !== p.id);
        state.data.libraryRecovery.push({ poemId: p.id, title: p.title, tags: [...p.tags], versionIds: p.versions.map((v) => v.id) });
      }
    }
    if (locals.length || !poems.length) {
      const nativeExtra = action === 'delete-versions'
        ? { ...extra, entries: extra.entries.filter((e) => locals.some((p) => p.id === e.poemId)).map((e) => ({ poemKey: locals.find((p) => p.id === e.poemId).sourceKey, versionId: e.versionId })) }
        : extra;
      await command({ action, poemKeys: locals.map((p) => p.sourceKey), poemKey: locals[0]?.sourceKey, ...nativeExtra });
    }
    for (const p of demos) {
      const d = samplePoem(p);
      if (!d) continue;
      if (action === 'rename-poem') d.title = extra.value;
      if (action === 'rename-version') { const v = d.versions.find((ver) => ver.id === extra.versionId); if (v) v.label = extra.value; }
      if (action === 'color') d.color = extra.value;
      if (action === 'reset-color') delete d.color;
      if (action === 'font') d.font = extra.value;
      if (action === 'delete-poems') { addTrash(d, d.versions, true); state.data.poems = state.data.poems.filter((item) => item.id !== d.id); }
      if (action === 'delete-version') { const v = d.versions.find((ver) => ver.id === extra.versionId); if (v) { addTrash(d, [v], d.versions.length === 1); d.versions = d.versions.filter((ver) => ver.id !== extra.versionId); if (!d.versions.length) state.data.poems = state.data.poems.filter((item) => item.id !== d.id); } }
      if (action === 'delete-versions') { const ids = new Set(extra.entries.filter((e) => e.poemId === p.id).map((e) => e.versionId)); const removed = d.versions.filter((ver) => ids.has(ver.id)); if (removed.length) { addTrash(d, removed, removed.length === d.versions.length); d.versions = d.versions.filter((ver) => !ids.has(ver.id)); if (!d.versions.length) state.data.poems = state.data.poems.filter((item) => item.id !== d.id); } }
      if (action === 'compress') { const result = compressPoemVersions(d.versions); d.versions = result.retained; if (result.removed.length) addTrash(d, result.removed); }
    }
    persist();
    render();
  }

  function confirm(action, poems, extra = {}, permanent = false) {
    ui.confirmation = { action, poems: poems.map((p) => p.id), extra };
    showDialog(
      permanent ? 'Vaciar papelera' : 'Enviar a la papelera',
      `<p>${permanent ? 'Se eliminarán definitivamente las copias de la papelera.' : `Se guardará una copia recuperable de ${extra.entries ? extra.entries.length + ' versiones' : extra.versionId ? 'esta versión' : poems.length + ' poemas'}. Las entregas ya registradas conservarán su texto.`}</p><div class="form-foot"><button data-action="close">Cancelar</button><button class="primary" data-lib="confirm-delete">${permanent ? 'Vaciar definitivamente' : 'Enviar a la papelera'}</button></div>`
    );
  }

  async function exportEntries(entries, format) {
    if (format === 'pdf') { await downloadLibraryPdf(entries); return; }
    if (format === 'md') {
      downloadFile(safeName(entries.length === 1 ? entries[0].poem.title : 'seleccion') + '.md', buildHistoryMarkdown(entries.map((e) => ({ poemKey: e.poem.id, title: e.poem.title, version: e.version }))), 'text/markdown;charset=utf-8');
      return;
    }
    const c = { name: 'Biblioteca · Mesa de Poesía', profile: { font: 'Times New Roman', size: 12, lineSpacing: 1.5, paper: 'A4', margin: 2.5, cover: false, newPage: true, numbered: true, quoteItalic: true, pseudonym: '', workTitle: entries.length === 1 ? entries[0].poem.title : 'Selección de poemas' } };
    if (format === 'docx') downloadFile(safeName(c.profile.workTitle) + '.docx', buildDocx(c, entries));
    else printDocument(c, entries);
  }

  async function click(button) {
    const action = button.dataset.lib;
    const p = selected();
    const picked = allPoems().filter((item) => state.checked.includes(item.id));
    try {
      if (action === 'tab') { ui.tab = button.dataset.tab; render(); return; }
      if (action === 'select') { ui.poemId = button.dataset.id; ui.versionId = 'latest'; render(); return; }
      if (action === 'show-version') { ui.versionId = button.dataset.version; render(); return; }
      if (action === 'open-version') { openEditor(p, chosen(p).id); return; }
      if (action === 'import') { document.querySelector('#library-import-file').click(); return; }
      if (action === 'download-version') { await exportEntries([{ poem: p, version: chosen(p) }], button.dataset.format); return; }
      if (action === 'open-row-version') { openEditor(p, button.dataset.version); return; }
      if (action === 'download-row-version') { await exportEntries([{ poem: p, version: p.versions.find((ver) => ver.id === button.dataset.version) }], button.dataset.format); return; }
      if (action === 'export-versions') {
        ui.exportVersionKeys = [...ui.checkedVersions];
        showDialog('Descargar versiones seleccionadas', `<form id="library-versions-export-form"><label>Formato<select name="format"><option value="md">Markdown</option><option value="docx">DOCX</option><option value="pdf">PDF</option></select></label><p class="hint">${checkedVersions().length} versiones. Se incluyen únicamente las versiones marcadas.</p><div class="form-foot"><button type="button" data-action="close">Cancelar</button><button type="submit" class="primary">Descargar</button></div></form>`);
        return;
      }
      if (action === 'delete-versions') {
        const entries = checkedVersions();
        const poems = [...new Map(entries.map((e) => [e.poem.id, e.poem])).values()];
        confirm('delete-versions', poems, { entries: entries.map((e) => ({ poemId: e.poem.id, versionId: e.version.id })) });
        return;
      }
      if (action === 'export-selection' || action === 'export-poem') {
        const exporting = action === 'export-poem' ? [p] : picked;
        ui.exportPoemIds = exporting.map((item) => item.id);
        showDialog('Descargar poemas', `<form id="library-export-form"><label>Versiones<select name="scope"><option value="latest">Última versión de cada poema</option><option value="all">Todo el historial</option></select></label><label style="margin-top:15px">Formato<select name="format"><option value="md">Markdown</option><option value="docx">DOCX</option><option value="pdf">PDF</option></select></label><div class="form-foot"><span class="small muted">${exporting.length} poemas seleccionados</span><button type="submit" class="primary">Descargar</button></div></form>`);
        return;
      }
      if (action === 'rename-poem' || action === 'rename-version') {
        const v = action === 'rename-version' ? p.versions.find((ver) => ver.id === button.dataset.version) : null;
        ui.rename = { action, poemId: p.id, versionId: v?.id };
        showDialog(v ? 'Nombre de la versión' : 'Título del poema', `<form id="library-rename-form"><label>${v ? 'Nombre' : 'Título'}<input name="value" required maxlength="80" value="${h(v ? label(v) : p.title)}"></label><div class="form-foot"><span class="small muted">Se conserva el contenido y la identidad.</span><button type="submit" class="primary">Guardar nombre</button></div></form>`);
        return;
      }
      if (action === 'pick-color') {
        const input = document.querySelector('#library-appearance-form [name=color]');
        showPoemColorPicker({ current: input.value, onAccept: (color) => { input.value = color; } });
        return;
      }
      if (action === 'appearance' || action === 'settings') {
        const defaults = action === 'settings';
        ui.appearance = defaults ? 'default' : p.id;
        showDialog(
          defaults ? 'Preferencias de Biblioteca' : 'Apariencia del poema',
          `<form id="library-appearance-form">${defaults ? '<button type="button" data-lib="appearance-preferences">Color y apariencia de toda la app →</button>' : ''}<div class="form-grid"><label>Color<button type="button" data-lib="pick-color">Elegir color</button><input name="color" type="hidden" value="${h(defaults ? ui.settings.defaultColor || '#205EA6' : p.color || ui.settings.colors?.[p.title] || '#205EA6')}"></label><label>Fuente<select name="font">${(ui.settings.fonts || [{ value: 'atkinson', label: 'Atkinson Hyperlegible' }, { value: 'alegreya', label: 'Alegreya' }, { value: 'open-dyslexic', label: 'OpenDyslexic' }]).map((f) => `<option value="${h(f.value)}" ${(defaults ? ui.settings.defaultFont : p.font || latestVersion(p).settings?.poemFont) === f.value ? 'selected' : ''}>${h(f.label)}</option>`).join('')}</select></label>${defaults ? `<label class="check full"><input name="autoCompress" type="checkbox" ${ui.settings.autoCompress !== false ? 'checked' : ''}>Comprimir versiones automáticamente al guardar</label><button type="button" data-lib="sync" class="full">Comparar y sincronizar con la base local</button>` : ''}</div><p class="hint">${defaults ? 'Los valores se aplican a los poemas nuevos.' : 'La fuente se guarda desde Escandidor como una versión del poema. El color es una preferencia de Biblioteca.'}</p><div class="form-foot"><button type="button" data-action="close">Cancelar</button><button type="button" data-lib="reset-color">${defaults ? 'Restablecer color por defecto' : 'Usar color por defecto'}</button><button type="submit" class="primary">Guardar preferencias</button></div></form>`
        );
        return;
      }
      if (action === 'sync') { await command({ action: 'sync' }); toast('Comparación solicitada.'); return; }
      if (action === 'reset-color') {
        if (ui.appearance === 'default') await command({ action: 'reset-default-color' });
        else await mutate('reset-color', [p]);
        document.querySelector('#modal').close();
        render();
        toast('Color restablecido.');
        return;
      }
      if (action === 'compress-one' || action === 'compress-selection') {
        await mutate('compress', action === 'compress-one' ? [p] : picked);
        toast('Compresión revisada. Las versiones retiradas están en la papelera.');
        return;
      }
      if (action === 'delete-one' || action === 'delete-selection' || action === 'delete-version') {
        confirm(action === 'delete-version' ? 'delete-version' : 'delete-poems', action === 'delete-selection' ? picked : [p], { versionId: button.dataset.version });
        return;
      }
      if (action === 'empty-trash') { confirm('empty-trash', [], {}, true); return; }
      if (action === 'confirm-delete') {
        const pending = ui.confirmation;
        if (!pending) return;
        const poems = allPoems().filter((item) => pending.poems.includes(item.id));
        if (pending.action === 'empty-trash') {
          await command({ action: 'empty-trash', confirmed: true });
          state.data.libraryTrash = [];
        } else {
          await mutate(pending.action, poems, { ...pending.extra, confirmed: true });
        }
        ui.confirmation = null;
        document.querySelector('#modal').close();
        persist();
        render();
        toast(pending.action === 'empty-trash' ? 'Papelera vaciada.' : 'Copia conservada en la papelera.');
        return;
      }
      if (action === 'restore') {
        const g = trashEntries()[Number(button.dataset.index)];
        if (!g) return;
        if (g.demo) {
          let poem = state.data.poems.find((item) => item.id === g.poemId);
          if (!poem) {
            poem = { id: g.poemId, title: g.title, tags: g.tags || [], color: g.color, font: g.font, demo: true, versions: [] };
            state.data.poems.push(poem);
          }
          const ids = new Set(poem.versions.map((ver) => ver.id));
          poem.versions.push(...g.versions.filter((ver) => !ids.has(ver.id)));
          state.data.libraryTrash.splice(g.index, 1);
        } else {
          const { restoredPoemId, restoredVersions } = await command({ action: 'restore', title: g.title, groupIndex: g.index, trashId: g.id });
          const versionIds = new Set(g.versions.map((ver) => String(ver.id)));
          const cloudId = g.poemId || g.versions[0]?.sourcePoemId;
          const source = cloudId ? 'poem:' + cloudId : g.poemKey ? 'local:' + g.poemKey : null;
          const recovery = (state.data.libraryRecovery || []).find((r) => r.poemId === source || (r.title === g.title && r.versionIds.some((id) => versionIds.has(id))));
          const actual = allPoems().find((item) => item.id === restoredPoemId || 'local:' + item.sourceKey === restoredPoemId);
          if (!actual) throw Error('No se pudo comprobar la restauración. Actualizá la biblioteca.');
          restorePoemLinks(state.data, recovery?.poemId || source, actual.id, recovery?.tags, restoredVersions);
          if (recovery) state.data.libraryRecovery = state.data.libraryRecovery.filter((r) => r !== recovery);
        }
        if (persist()) { render(); toast('Copia restaurada.'); }
        return;
      }
    } catch (error) {
      toast(error.message);
    }
  }

  async function change(target) {
    if (target.hasAttribute('data-check-version')) {
      const key = target.dataset.checkVersion;
      ui.checkedVersions = target.checked ? [...new Set([...ui.checkedVersions, key])] : ui.checkedVersions.filter((k) => k !== key);
      render();
      return true;
    }
    if (target.hasAttribute('data-check-all-versions')) {
      const p = selected();
      const keys = p.versions.map((v) => versionKey(p.id, v.id));
      ui.checkedVersions = target.checked ? [...new Set([...ui.checkedVersions, ...keys])] : ui.checkedVersions.filter((k) => !keys.includes(k));
      render();
      return true;
    }
    if (target.id === 'library-version') { ui.versionId = target.value; render(); return true; }
    if (target.hasAttribute('data-lib-all')) {
      const ids = [...document.querySelectorAll('[data-check-poem]')].map((e) => e.dataset.checkPoem);
      state.checked = target.checked ? [...new Set([...state.checked, ...ids])] : state.checked.filter((id) => !ids.includes(id));
      render();
      return true;
    }
    if (target.id === 'library-cleanup') { try { await command({ action: 'cleanup', value: target.checked }); render(); } catch (e) { toast(e.message); } return true; }
    if (target.id === 'library-import-file') { const file = target.files[0]; if (!file) return true; try { await importer.open(file); } catch (e) { toast(e.message); } finally { target.value = ''; } return true; }
    return false;
  }

  async function submit(form) {
    if (!form.id.startsWith('library-')) return false;
    const data = new FormData(form);
    try {
      if (form.id === 'library-rename-form') {
        const pending = ui.rename;
        const p = allPoems().find((item) => item.id === pending.poemId);
        const value = String(data.get('value')).trim();
        if (!value || value.toLocaleLowerCase('es') === 'sin título') throw Error('Escribí un nombre válido.');
        await mutate(pending.action, [p], { value, versionId: pending.versionId });
      }
      if (form.id === 'library-export-form') {
        const entries = allPoems().filter((item) => (ui.exportPoemIds || state.checked).includes(item.id)).flatMap((item) => (data.get('scope') === 'all' ? item.versions : [latestVersion(item)]).map((version) => ({ poem: item, version })));
        await exportEntries(entries, data.get('format'));
      }
      if (form.id === 'library-versions-export-form') {
        const keys = ui.exportVersionKeys || [];
        const entries = allPoems().flatMap((poem) => poem.versions.filter((v) => keys.includes(versionKey(poem.id, v.id))).map((version) => ({ poem, version })));
        await exportEntries(entries, data.get('format'));
      }
      if (form.id === 'library-appearance-form') {
        const value = data.get('color');
        const font = data.get('font');
        if (ui.appearance === 'default') {
          await command({ action: 'default-color', value });
          await command({ action: 'default-font', value: font });
          await command({ action: 'auto-compress', value: data.has('autoCompress') });
        } else {
          const p = allPoems().find((item) => item.id === ui.appearance);
          await mutate('color', [p], { value });
          await mutate('font', [p], { value: font });
        }
      }
      document.querySelector('#modal').close();
      render();
      toast('Biblioteca actualizada.');
    } catch (e) {
      toast(e.message);
    }
    return true;
  }

  return { renderHtml, mount() {}, close() {}, click, change, submit, importFile: importer.open };
}
