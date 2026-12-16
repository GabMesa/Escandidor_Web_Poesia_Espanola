import { populatePapers, preferredPaper, paperKey } from './papers.js';
import { escapeHtml, renderEditorialMarkdown } from './editorial-markdown.js';

const root = document.documentElement;
const paper = document.getElementById('adminPaper');
populatePapers(paper);
function syncPaper() {
  paper.value = root.dataset.paper = preferredPaper(root.dataset.theme);
}
syncPaper();
new MutationObserver(syncPaper).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
paper.addEventListener('change', () => {
  const mode = paper.selectedOptions[0].parentElement.dataset.mode;
  try { localStorage.setItem(paperKey(mode), paper.value); } catch {}
  root.dataset.paper = paper.value;
  if (mode !== root.dataset.theme) document.querySelector('[data-theme-toggle]').click();
});

const statusNode = document.getElementById('adminStatus');
const contentNode = document.getElementById('adminContent');
const identityNode = document.getElementById('adminIdentity');
const searchInput = document.getElementById('adminSearch');
const usersBody = document.getElementById('usersTableBody');
const poemsBody = document.getElementById('poemsTableBody');
const supportersBody = document.getElementById('supportersTableBody');
const usersPanel = document.getElementById('usersPanel');
const supportersPanel = document.getElementById('supportersPanel');
const poemsPanel = document.getElementById('poemsPanel');
const pagesPanel = document.getElementById('pagesPanel');
const usersTab = document.getElementById('usersTab');
const supportersTab = document.getElementById('supportersTab');
const poemsTab = document.getElementById('poemsTab');
const pagesTab = document.getElementById('pagesTab');

// Pages CMS nodes
const pagesListNode = document.getElementById('pagesList');
const pageStatusBadge = document.getElementById('pageStatusBadge');
const pageUrlDisplay = document.getElementById('pageUrlDisplay');
const pagePublicLink = document.getElementById('pagePublicLink');
const pageMetaDetails = document.getElementById('pageMetaDetails');
const pageSlugInput = document.getElementById('pageSlugInput');
const pageHeadingInput = document.getElementById('pageHeadingInput');
const pageTitleInput = document.getElementById('pageTitleInput');
const pageEyebrowInput = document.getElementById('pageEyebrowInput');
const pageDescriptionInput = document.getElementById('pageDescriptionInput');
const pageNavLabelInput = document.getElementById('pageNavLabelInput');
const pageSortOrderInput = document.getElementById('pageSortOrderInput');
const pageShowInNavInput = document.getElementById('pageShowInNavInput');
const pageDraftInput = document.getElementById('pageDraftInput');
const pagePreviewCanvas = document.getElementById('pagePreviewCanvas');
const previewDraftBtn = document.getElementById('previewDraftBtn');
const previewPublishedBtn = document.getElementById('previewPublishedBtn');
const saveDraftBtn = document.getElementById('saveDraftBtn');
const publishPageBtn = document.getElementById('publishPageBtn');
const discardDraftBtn = document.getElementById('discardDraftBtn');
const unpublishPageBtn = document.getElementById('unpublishPageBtn');
const deletePageBtn = document.getElementById('deletePageBtn');

let currentView = 'users';
let searchTimer;
let pendingRead;
let statsLoaded = false;
let pageDirty = false;
function canLeavePage() {
  return !pageDirty || confirm('¿Descartar los cambios sin guardar de esta página?');
}
window.addEventListener('beforeunload', event => {
  if (pageDirty) event.preventDefault();
});
let adminUsers = [];
let ownId;
let editorialPages = [];
let selectedSlug = '';
let creatingNewPage = false;
let previewMode = 'draft';

function formatMoney(amountMinor, currency) {
  return new Intl.NumberFormat('es', { style: 'currency', currency }).format(amountMinor / 100);
}

function formatRevenue(revenue, field) {
  return revenue.length
    ? revenue.map((item) => formatMoney(item[field], item.currency)).join(' · ')
    : '—';
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    contentNode.classList.add('hidden');
    dialog.close();
    identityNode.textContent = '';
    setStatus(payload.error || 'Volvé a ingresar al taller.', true);
  }
  if (!response.ok) throw new Error(payload.error || 'No se pudo completar la operación.');
  return payload;
}

function setStatus(message, error = false) {
  statusNode.textContent = message;
  statusNode.classList.toggle('is-error', error);
}

function emptyRow(columns, message) {
  return `<tr><td class="admin-empty" colspan="${columns}">${escapeHtml(message)}</td></tr>`;
}

async function loadStats(signal) {
  const { stats } = await api('/api/admin/stats', { signal });
  statsLoaded = true;
  document.getElementById('userCount').textContent = stats.userCount;
  document.getElementById('poemCount').textContent = stats.poemCount;
  document.getElementById('adminCount').textContent = stats.adminCount;
  document.getElementById('payingUserCount').textContent = stats.payingUserCount;
  document.getElementById('earnedTotal').textContent = formatRevenue(stats.revenue, 'earnedMinor');
  document.getElementById('nextMonthTotal').textContent = formatRevenue(stats.revenue, 'nextMonthMinor');
}

async function loadUsers(signal) {
  const query = searchInput.value.trim();
  const { users } = await api(`/api/admin/users${query ? `?q=${encodeURIComponent(query)}` : ''}`, { signal });
  adminUsers = users;
  usersBody.innerHTML = users.length ? users.map((user) => `
    <tr data-user-id="${user.id}">
      <td><strong>${escapeHtml(user.username)}</strong><small>${escapeHtml(user.email)}</small></td>
      <td>${user.discordConnected ? 'Conectado' : '—'}</td>
      <td>${user.poemCount}</td>
      <td>${user.role === 'admin' ? 'Administrador' : 'Usuario'}</td>
      <td><span class="account-state ${user.status === 'active' ? 'active' : ''}">${user.status === 'active' ? 'Activo' : 'Deshabilitado'}</span></td>
      <td>${user.manualSupport ? 'Manual' : user.paying ? 'Sí' : '—'}</td>
      <td><button class="secondary" data-action="edit-user" type="button">Editar</button></td>
    </tr>`).join('') : emptyRow(7, 'No hay usuarios que coincidan.');
}

async function loadSupporters(signal) {
  const query = searchInput.value.trim();
  const [{ supporters }, { users }] = await Promise.all([
    api(`/api/admin/supporters${query ? `?q=${encodeURIComponent(query)}` : ''}`, { signal }),
    api('/api/admin/users', { signal }),
  ]);
  const userOptions = (selectedId) => `<option value="">Sin vincular</option>${users.map((user) =>
    `<option value="${user.id}" ${user.id === selectedId ? 'selected' : ''}>${escapeHtml(user.username)}${user.discordConnected ? ' · Discord' : ''}</option>`
  ).join('')}`;
  supportersBody.innerHTML = supporters.length ? supporters.map((supporter) => `
    <tr data-supporter-id="${supporter.id}">
      <td><strong>${escapeHtml(supporter.provider)}</strong>${supporter.displayName ? `<br><small>${escapeHtml(supporter.displayName)}</small>` : ''}</td>
      <td><select ${supporter.provider === 'admin' ? 'disabled' : ''} data-field="user-id" aria-label="Usuario vinculado">${userOptions(supporter.user?.id)}</select></td>
      <td><select aria-label="Tipo de aporte" data-field="support-type"><option value="one_time" ${supporter.supportType === 'one_time' ? 'selected' : ''}>Puntual</option><option value="membership" ${supporter.supportType === 'membership' ? 'selected' : ''}>Membresía</option></select></td>
      <td><select aria-label="Estado del aporte" data-field="supporter-status"><option value="supporter" ${supporter.status === 'supporter' ? 'selected' : ''}>Colaborador</option><option value="active" ${supporter.status === 'active' ? 'selected' : ''}>Activo</option><option value="inactive" ${supporter.status === 'inactive' ? 'selected' : ''}>Inactivo</option><option value="cancelled" ${supporter.status === 'cancelled' ? 'selected' : ''}>Cancelado</option></select></td>
      <td>${supporter.revenue.length ? escapeHtml(formatRevenue(supporter.revenue, 'earnedMinor')) : '—'}</td>
      <td>${supporter.lastPaidAt ? escapeHtml(new Date(supporter.lastPaidAt).toLocaleDateString('es')) : '—'}</td>
      <td><input aria-label="Mensaje personalizado" data-field="supporter-message" class="admin-message-input" maxlength="180" value="${escapeHtml(supporter.personalizedMessage)}" placeholder="Gracias por sostener el taller"></td>
      <td><button type="button" data-action="save-supporter">Guardar</button></td>
    </tr>`).join('') : emptyRow(8, 'No hay aportes que coincidan.');
}

async function loadPoems(signal) {
  const query = searchInput.value.trim();
  const { poems } = await api(`/api/admin/poems${query ? `?q=${encodeURIComponent(query)}` : ''}`, { signal });
  poemsBody.innerHTML = poems.length ? poems.map((poem) => `
    <tr data-poem-id="${poem.id}">
      <td><strong>${escapeHtml(poem.title)}</strong></td>
      <td>${escapeHtml(poem.versionName)}</td>
      <td>${escapeHtml(poem.owner.username)}<br><small>${escapeHtml(poem.owner.email)}</small></td>
      <td>${escapeHtml(new Date(poem.updatedAt).toLocaleString('es'))}</td>
      <td><div class="admin-row-actions"><button type="button" class="admin-delete" data-action="delete-poem">Eliminar</button></div></td>
    </tr>`).join('') : emptyRow(5, 'No hay poemas que coincidan.');
}

// ---------------------------------------------------------------------
// Páginas editoriales en Markdown (borrador + publicado + vista previa)
// ---------------------------------------------------------------------

function pageStatusInfo(page) {
  if (!page) return { label: 'Nueva (sin guardar)', cls: '' };
  if (page.published && page.hasUnpublishedChanges) return { label: 'Borrador con cambios', cls: 'is-pending' };
  if (page.published) return { label: 'Publicada', cls: 'is-published' };
  return { label: 'Solo borrador', cls: '' };
}

function currentPageRecord() {
  return creatingNewPage ? null : editorialPages.find((p) => p.slug === selectedSlug) || null;
}

function renderPagesList() {
  const query = searchInput.value.trim().toLowerCase();
  const matches = editorialPages.filter(page =>
    [page.slug, page.heading, page.title, page.draftMd].some(value => value?.toLowerCase().includes(query)));
  pagesListNode.innerHTML = matches.map((page) => {
    const badge = pageStatusInfo(page);
    const active = !creatingNewPage && page.slug === selectedSlug;
    return `<button type="button" class="page-pill ${active ? 'is-active' : ''}" data-select-page="${escapeHtml(page.slug)}" role="tab" aria-selected="${active}">
      <span><strong>${escapeHtml(page.navLabel || page.heading)}</strong> <span class="page-pill-slug">/${escapeHtml(page.slug)}</span></span>
      <span class="page-badge ${badge.cls}">${escapeHtml(badge.label)}</span>
    </button>`;
  }).join('') || '<span class="muted">No hay páginas que coincidan.</span>';
}

function renderPagePreview() {
  const record = currentPageRecord();
  const showingPublished = previewMode === 'published';
  previewDraftBtn.classList.toggle('is-active', !showingPublished);
  previewPublishedBtn.classList.toggle('is-active', showingPublished);

  if (showingPublished) {
    if (!record || !record.published) {
      pagePreviewCanvas.innerHTML = '<p class="pages-preview-empty">Esta página todavía no está publicada. Guardá y hacé clic en «Publicar» para ponerla en línea.</p>';
      return;
    }
    const eyebrowHtml = record.eyebrow ? `<p class="label">${escapeHtml(record.eyebrow)}</p>` : '';
    pagePreviewCanvas.innerHTML = `<article>${eyebrowHtml}<h1>${escapeHtml(record.heading)}</h1>${renderEditorialMarkdown(record.publishedMd)}</article>`;
    return;
  }

  const eyebrow = pageEyebrowInput.value.trim();
  const heading = pageHeadingInput.value.trim() || 'Sin encabezado';
  const body = renderEditorialMarkdown(pageDraftInput.value);
  pagePreviewCanvas.innerHTML = `<article>${eyebrow ? `<p class="label">${escapeHtml(eyebrow)}</p>` : ''}<h1>${escapeHtml(heading)}</h1>${body || '<p class="pages-preview-empty">Escribí Markdown a la izquierda para ver cómo queda la página…</p>'}</article>`;
}

function populatePageEditor(page) {
  pageDirty = false;
  const isNew = !page;
  creatingNewPage = isNew;
  pageSlugInput.readOnly = !isNew;
  pageMetaDetails.open = isNew;

  pageSlugInput.value = isNew ? '' : page.slug;
  pageHeadingInput.value = isNew ? '' : page.heading;
  pageTitleInput.value = isNew ? '' : page.title;
  pageEyebrowInput.value = isNew ? '' : page.eyebrow;
  pageDescriptionInput.value = isNew ? '' : page.description;
  pageNavLabelInput.value = isNew ? '' : page.navLabel;
  pageSortOrderInput.value = isNew ? String((editorialPages.length + 1) * 10) : String(page.sortOrder);
  pageShowInNavInput.checked = isNew ? false : Boolean(page.showInNav);
  pageDraftInput.value = isNew ? '## Nueva sección\n\nEscribí acá el contenido en Markdown y agregá enlaces como [Mesa de Poesía](/taller/).\n' : page.draftMd;

  syncEditorChrome();
  renderPagesList();
  renderPagePreview();
}

function syncEditorChrome() {
  const record = currentPageRecord();
  const liveSlug = (creatingNewPage ? pageSlugInput.value : record?.slug || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  pageUrlDisplay.textContent = `/${liveSlug || 'nueva-pagina'}`;

  const localDraftDiffers = record && record.published && pageDraftInput.value !== record.publishedMd;
  const badge = pageDirty ? { label: 'Cambios sin guardar', cls: 'is-pending' } : creatingNewPage
    ? { label: 'Nueva (sin guardar)', cls: '' }
    : record?.published && (record.hasUnpublishedChanges || localDraftDiffers)
      ? { label: 'Borrador con cambios', cls: 'is-pending' }
      : pageStatusInfo(record);

  pageStatusBadge.textContent = badge.label;
  pageStatusBadge.className = `page-badge ${badge.cls}`.trim();

  const isPublished = Boolean(record?.published);
  pagePublicLink.classList.toggle('hidden', !isPublished);
  if (isPublished) pagePublicLink.href = `/${record.slug}`;

  discardDraftBtn.classList.toggle('hidden', !isPublished || (!record.hasUnpublishedChanges && !localDraftDiffers));
  unpublishPageBtn.classList.toggle('hidden', !isPublished);
  deletePageBtn.classList.toggle('hidden', creatingNewPage || !record);
  publishPageBtn.textContent = isPublished ? 'Publicar cambios' : 'Publicar página';
}

function readPageFormPayload(action) {
  return {
    action,
    slug: pageSlugInput.value.trim(),
    heading: pageHeadingInput.value.trim(),
    title: pageTitleInput.value.trim() || `${pageHeadingInput.value.trim()} | Mesa de Poesía`,
    eyebrow: pageEyebrowInput.value.trim(),
    description: pageDescriptionInput.value.trim(),
    navLabel: pageNavLabelInput.value.trim() || pageHeadingInput.value.trim(),
    sortOrder: Number(pageSortOrderInput.value || 100),
    showInNav: pageShowInNavInput.checked,
    draftMd: pageDraftInput.value,
  };
}

async function loadPages(signal) {
  const { pages } = await api('/api/admin/pages', { signal });
  pageDirty = false;
  editorialPages = pages || [];
  if (!selectedSlug || !editorialPages.some((p) => p.slug === selectedSlug)) {
    selectedSlug = editorialPages[0]?.slug || '';
  }
  populatePageEditor(editorialPages.find((p) => p.slug === selectedSlug) || null);
}

// Keep the selected record and form stable until the write and its reload finish.
function onAdminAction(node, handler) {
  node.addEventListener('click', async event => {
    if (contentNode.inert || !event.target.closest('button')) return;
    contentNode.inert = true;
    try {
      await handler(event);
    } finally {
      contentNode.inert = false;
    }
  });
}

async function saveOrPublishPage(publish) {
  try {
    if (creatingNewPage) {
      const payload = readPageFormPayload(publish ? 'publish' : 'save-draft');
      payload.publish = publish;
      const { page } = await api('/api/admin/pages', { method: 'POST', body: JSON.stringify(payload) });
      creatingNewPage = false;
      selectedSlug = page.slug;
      await loadPages();
      setStatus(publish ? `Página "/${page.slug}" creada y publicada.` : `Borrador "/${page.slug}" guardado.`);
      return;
    }
    const record = currentPageRecord();
    if (!record) return;
    const payload = readPageFormPayload(publish ? 'publish' : 'save-draft');
    const { page } = await api(`/api/admin/pages/${encodeURIComponent(record.slug)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    selectedSlug = page.slug;
    await loadPages();
    setStatus(publish ? `Cambios publicados en "/${page.slug}".` : `Borrador de "/${page.slug}" guardado (lo público no cambió).`);
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function refresh(withStats = true) {
  clearTimeout(searchTimer);
  pendingRead?.abort();
  pendingRead = new AbortController();
  const { signal } = pendingRead;
  const panel = document.getElementById(currentView + 'Panel');
  panel.inert = true;
  setStatus('Actualizando…');
  try {
    const loadCurrentView = currentView === 'users'
      ? loadUsers
      : currentView === 'supporters'
        ? loadSupporters
        : currentView === 'poems'
          ? loadPoems
          : loadPages;
    await Promise.all([withStats && loadStats(signal), loadCurrentView(signal)]);
    if (signal.aborted) return;
    const headers = panel.querySelectorAll('th');
    for (const row of panel.querySelectorAll('tbody tr')) {
      for (const cell of row.cells) {
        if (cell.cellIndex && cell.cellIndex < headers.length - 1) {
          cell.dataset.label = headers[cell.cellIndex].textContent;
        }
      }
    }
    setStatus('Datos actualizados.');
  } catch (error) {
    if (!signal.aborted) setStatus(error.message, true);
  } finally {
    if (!signal.aborted) panel.inert = false;
  }
}

function selectView(view) {
  if (view === currentView || !canLeavePage()) return;
  pageDirty = creatingNewPage = false;
  previewMode = 'draft';
  searchInput.value = '';
  currentView = view;
  usersPanel.classList.toggle('hidden', view !== 'users');
  supportersPanel.classList.toggle('hidden', view !== 'supporters');
  poemsPanel.classList.toggle('hidden', view !== 'poems');
  pagesPanel.classList.toggle('hidden', view !== 'pages');

  for (const [tab, key] of [[usersTab, 'users'], [supportersTab, 'supporters'], [poemsTab, 'poems'], [pagesTab, 'pages']]) {
    tab.classList.toggle('is-active', view === key);
    tab.setAttribute('aria-selected', String(view === key));
  }

  searchInput.placeholder = view === 'users'
    ? 'Buscar usuarios…'
    : view === 'supporters'
      ? 'Buscar aportes…'
      : view === 'poems'
        ? 'Buscar poemas o propietarios…'
        : 'Filtrar páginas por URL, título o texto…';
  refresh();
}

usersTab.addEventListener('click', () => selectView('users'));
supportersTab.addEventListener('click', () => selectView('supporters'));
poemsTab.addEventListener('click', () => selectView('poems'));
pagesTab.addEventListener('click', () => selectView('pages'));
document.getElementById('refreshAdmin').addEventListener('click', () => { if (canLeavePage()) refresh(); });
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  if (currentView === 'pages') return renderPagesList();
  pendingRead?.abort();
  searchTimer = setTimeout(() => refresh(!statsLoaded), 250);
});

pagesListNode.addEventListener('click', (event) => {
  const button = event.target.closest('[data-select-page]');
  if (!button || !canLeavePage()) return;
  creatingNewPage = false;
  selectedSlug = button.dataset.selectPage;
  previewMode = 'draft';
  populatePageEditor(editorialPages.find((p) => p.slug === selectedSlug) || null);
});

document.getElementById('newPageBtn').addEventListener('click', () => {
  if (!canLeavePage()) return;
  previewMode = 'draft';
  populatePageEditor(null);
  pageSlugInput.focus();
});

onAdminAction(document.getElementById('resetPagesBtn'), async () => {
  if (!canLeavePage() || !confirm('¿Restaurar el contenido inicial de /recursos, /formas-poeticas y /concursos-de-poesia?')) return;
  try {
    await api('/api/admin/pages/reset', { method: 'POST', body: '{}' });
    creatingNewPage = false;
    await loadPages();
    setStatus('Páginas iniciales restauradas.');
  } catch (error) {
    setStatus(error.message, true);
  }
});

previewDraftBtn.addEventListener('click', () => {
  previewMode = 'draft';
  renderPagePreview();
});
previewPublishedBtn.addEventListener('click', () => {
  previewMode = 'published';
  renderPagePreview();
});

for (const input of pagesPanel.querySelectorAll('input, textarea')) {
  input.addEventListener('input', () => {
    pageDirty = true;
    syncEditorChrome();
    if (previewMode === 'draft') renderPagePreview();
  });
}

onAdminAction(saveDraftBtn, () => saveOrPublishPage(false));
onAdminAction(publishPageBtn, () => saveOrPublishPage(true));

onAdminAction(discardDraftBtn, async () => {
  const record = currentPageRecord();
  if (!record || !confirm(`¿Descartar el borrador de "/${record.slug}" y volver a la versión publicada?`)) return;
  try {
    await api(`/api/admin/pages/${encodeURIComponent(record.slug)}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'discard-draft' }),
    });
    await loadPages();
    setStatus(`Borrador descartado: "/${record.slug}" volvió a su versión publicada.`);
  } catch (error) {
    setStatus(error.message, true);
  }
});

onAdminAction(unpublishPageBtn, async () => {
  const record = currentPageRecord();
  if (!record || !canLeavePage() || !confirm(`¿Despublicar "/${record.slug}"? Dejará de ser visible al público pero conservarás tu borrador.`)) return;
  try {
    await api(`/api/admin/pages/${encodeURIComponent(record.slug)}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'unpublish' }),
    });
    await loadPages();
    setStatus(`"/${record.slug}" quedó como borrador oculto.`);
  } catch (error) {
    setStatus(error.message, true);
  }
});

onAdminAction(deletePageBtn, async () => {
  const record = currentPageRecord();
  if (!record || !confirm(`¿Eliminar definitivamente la página "/${record.slug}"?`)) return;
  try {
    await api(`/api/admin/pages/${encodeURIComponent(record.slug)}`, { method: 'DELETE' });
    selectedSlug = '';
    await loadPages();
    setStatus(`Página "/${record.slug}" eliminada.`);
  } catch (error) {
    setStatus(error.message, true);
  }
});

const dialog = document.getElementById('editUser');
const form = document.getElementById('userForm');
const fields = form.elements;
const editError = document.getElementById('editError');
const deleteUser = document.getElementById('deleteUser');
let editingUser;
usersBody.addEventListener('click', (event) => {
  const row = event.target.closest('[data-action="edit-user"]')?.closest('tr');
  if (!row) return;
  editingUser = adminUsers.find(user => String(user.id) === row.dataset.userId);
  document.getElementById('editTitle').textContent = editingUser.username;
  editError.textContent = '';
  fields.namedItem('role').value = editingUser.role;
  fields.status.value = editingUser.status;
  fields.paying.checked = editingUser.manualSupport;
  fields.greeting.value = editingUser.personalizedMessage;
  fields.greeting.disabled = !fields.paying.checked;
  fields.namedItem('role').disabled = fields.status.disabled = deleteUser.hidden = editingUser.id === ownId;
  dialog.showModal();
});
fields.paying.onchange = () => { fields.greeting.disabled = !fields.paying.checked; };
document.getElementById('cancelEdit').onclick = () => dialog.close();
form.onsubmit = event => {
  event.preventDefault();
  const changes = { role: fields.namedItem('role').value, status: fields.status.value };
  if (fields.paying.checked !== editingUser.manualSupport ||
      (fields.paying.checked && fields.greeting.value !== editingUser.personalizedMessage)) {
    changes.paying = fields.paying.checked;
    changes.personalizedMessage = fields.greeting.value;
  }
  updateUser({ method: 'PATCH', body: JSON.stringify(changes) });
};
deleteUser.onclick = () => {
  if (confirm(`¿Eliminar a ${editingUser.username} y todos sus poemas? Esta acción es definitiva.`)) {
    updateUser({ method: 'DELETE' });
  }
};
async function updateUser(options) {
  form.inert = true;
  try {
    await api(`/api/admin/users/${editingUser.id}`, options);
    dialog.close();
    await refresh();
  } catch (error) {
    editError.textContent = error.message;
  } finally {
    form.inert = false;
  }
}

onAdminAction(supportersBody, async (event) => {
  const button = event.target.closest('button[data-action="save-supporter"]');
  const row = button?.closest('tr[data-supporter-id]');
  if (!button || !row) return;
  try {
    await api(`/api/admin/supporters/${row.dataset.supporterId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        userId: row.querySelector('[data-field="user-id"]').value || null,
        supportType: row.querySelector('[data-field="support-type"]').value,
        status: row.querySelector('[data-field="supporter-status"]').value,
        personalizedMessage: row.querySelector('[data-field="supporter-message"]').value,
      }),
    });
    await refresh();
  } catch (error) {
    setStatus(error.message, true);
  }
});

onAdminAction(poemsBody, async (event) => {
  const button = event.target.closest('button[data-action="delete-poem"]');
  const row = button?.closest('tr[data-poem-id]');
  if (!button || !row || !confirm(`¿Eliminar «${row.querySelector('strong').textContent}» y todas sus versiones?`)) return;
  try {
    await api(`/api/admin/poems/${row.dataset.poemId}`, { method: 'DELETE' });
    await refresh();
  } catch (error) {
    setStatus(error.message, true);
  }
});

api('/api/auth/me').then(({ user }) => {
  if (!user) throw new Error('Ingresá al taller para acceder a Administración.');
  if (user.role !== 'admin') throw new Error('Tu cuenta no tiene permisos de administrador.');
  ownId = user.id;
  identityNode.textContent = user.username;
  contentNode.classList.remove('hidden');
  return refresh();
}).catch((error) => setStatus(error.message, true));
