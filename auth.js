import { createCloudSync } from './cloud-sync.js';
import { applicationState } from './application-state.js';
import {reportEditorLoading} from './editor-loading.js';

const guestActions = document.getElementById('accountGuestActions');
const userActions = document.getElementById('accountUserActions');
const accountIdentity = document.getElementById('accountIdentity');
const authDialog = document.getElementById('authDialog');
const authForm = document.getElementById('authForm');
const authTitle = document.getElementById('authDialogTitle');
const usernameField = document.getElementById('authUsernameField');
const usernameInput = document.getElementById('authUsername');
const identifierInput = document.getElementById('authIdentifier');
const passwordInput = document.getElementById('authPassword');
const authStatus = document.getElementById('authStatus');
const authSubmit = document.getElementById('authSubmit');
const toggleAuthMode = document.getElementById('toggleAuthMode');
const cloudSaveStatus = document.getElementById('cloudSaveStatus');
const retryCloudSync = document.getElementById('retryCloudSync');
const adminLink = document.getElementById('adminLink');
const loadDataFromServer = document.getElementById('loadDataFromServer');
const sessionConflictDialog = document.getElementById('sessionConflictDialog');
const sessionConflictMessage = document.getElementById('sessionConflictMessage');
const sessionConflictStatus = document.getElementById('sessionConflictStatus');
const closeOtherSessions = document.getElementById('closeOtherSessions');
const localImportDialog = document.getElementById('localImportDialog');
const localImportMessage = document.getElementById('localImportMessage');
const importLocalPoems = document.getElementById('importLocalPoems');
const keepLocalPoemsSeparate = document.getElementById('keepLocalPoemsSeparate');
const discardLocalPoems = document.getElementById('discardLocalPoems');

const cloudSync = createCloudSync({
  state: applicationState.sync,
  onProgress(progress){if(!applicationState.runtime.authInitialized)reportEditorLoading('library',progress.detail);},
  shouldAutoCompress: () => applicationState.editor.autoCompressVersions === true
    && (new URLSearchParams(location.search).get('taller') !== '1' || applicationState.runtime.compressionPreferenceReady === true),
  onStatus(status, message) {
    applicationState.sync.status = status;
    applicationState.sync.message = message;
    window.dispatchEvent(new CustomEvent('escandidor:sync-status', { detail: { status, message } }));
    if (!cloudSaveStatus) return;
    cloudSaveStatus.textContent = message;
    cloudSaveStatus.classList.toggle('is-syncing', status === 'syncing');
    cloudSaveStatus.classList.toggle('is-error', status === 'error');
    retryCloudSync.classList.toggle('hidden', status !== 'error' || cloudSync.pendingCount() === 0);
  },
  onTrashPolicy(policy) {
    window.dispatchEvent(new CustomEvent('escandidor:trash-policy', { detail: { policy } }));
  },
  onTrash(trash) {
    window.dispatchEvent(new CustomEvent('escandidor:trash-synced', {
      detail: { trash },
    }));
  },
  onLibrary(memory, options = {}) {
    window.dispatchEvent(new CustomEvent('escandidor:library-changed', {
      detail: { memory, ...options },
    }));
  },
});

let activeSync;
async function synchronizePoems({force = true} = {}) {
  if (!applicationState.auth.user) throw Error('Iniciá sesión para sincronizar.');
  if (activeSync) return activeSync;
  activeSync = (async () => {
    await cloudSync.loadFromServer({force});
    await cloudSync.whenIdle();
    if (applicationState.sync.error || cloudSync.pendingCount()) throw applicationState.sync.error || Error('Quedan guardados pendientes de subir.');
  })().finally(() => { activeSync = null; });
  return activeSync;
}
applicationState.runtime.syncPoemsNow = synchronizePoems;
applicationState.runtime.syncImportedPoems = async (details,onProgress) => {
  let uploaded=0;
  await cloudSync.syncImportedVersions(details,progress=>{uploaded=progress.completed;onProgress(progress);});
  return {uploaded,pending:details.length-uploaded,error:uploaded<details.length?applicationState.sync.error?.message||'Sincronización pendiente.':''};
};
let lastBackgroundRefresh = Date.now();
const LONG_IDLE_REFRESH_MS = 6 * 60 * 60 * 1000;
const refreshAfterIdleOrPending = () => {
  if (!applicationState.auth.user || !applicationState.runtime.authInitialized || document.hidden) return;
  const hasPending = cloudSync.pendingCount() > 0;
  if (!hasPending && Date.now() - lastBackgroundRefresh < LONG_IDLE_REFRESH_MS) return;
  lastBackgroundRefresh = Date.now();
  synchronizePoems({ force: false }).catch(() => {});
};
window.addEventListener('online', () => {
  if (!applicationState.auth.user || !applicationState.runtime.authInitialized) return;
  lastBackgroundRefresh = Date.now();
  synchronizePoems({ force: false }).catch(() => {});
});
document.addEventListener('visibilitychange', refreshAfterIdleOrPending);

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || 'No se pudo completar la solicitud.');
    error.status = response.status;
    throw error;
  }
  return payload;
}

function renderUser(user) {
  const previousId = applicationState.auth.user?.id;
  if (user && user.id !== previousId) window.dispatchEvent(new CustomEvent('escandidor:trash-policy-loading', { detail: { userId: user.id } }));
  cloudSync.setUser(user);
  applicationState.auth.user = user || null;
  guestActions.classList.toggle('hidden', Boolean(user));
  userActions.classList.toggle('hidden', !user);
  accountIdentity.textContent = user ? user.username : '';
  adminLink?.classList.toggle('hidden', user?.role !== 'admin');
  if (loadDataFromServer) loadDataFromServer.disabled = !user;
}

function showSessionConflict(otherSessions) {
  const count = Number(otherSessions) || 0;
  if (!count || !applicationState.auth.user) return;
  sessionConflictMessage.textContent = count === 1
    ? 'Esta cuenta está abierta en otro navegador. Cierra esa sesión para continuar aquí.'
    : `Esta cuenta está abierta en otros ${count} navegadores. Cierra esas sesiones para continuar aquí.`;
  sessionConflictStatus.textContent = '';
  if (!sessionConflictDialog.open) sessionConflictDialog.showModal();
}

function offerLocalImport() {
  const localCount = cloudSync.getAnonymousPoemCount();
  if (!applicationState.auth.user || !localCount || localImportDialog.open) return;
  localImportMessage.textContent = localCount === 1
    ? 'Hay un poema local en este navegador. Puedes importarlo sin borrar la copia local.'
    : `Hay ${localCount} poemas locales en este navegador. Puedes importarlos sin borrar las copias locales.`;
  localImportDialog.showModal();
}

async function handleAuthState(payload) {
  const wasAnonymous = !applicationState.auth.user;
  const previousUserId = applicationState.auth.user?.id;
  renderUser(payload.user);
  if (payload.user && typeof payload.sync?.autoCleanup === 'boolean') {
    window.dispatchEvent(new CustomEvent('escandidor:trash-policy', { detail: { policy: { autoCleanup: payload.sync.autoCleanup } } }));
  }
  if(new URLSearchParams(location.search).get('real')==='1'){
    if(!applicationState.runtime.authInitialized || previousUserId!==payload.user?.id){
      reportEditorLoading('library',payload.user?'Descargando tus poemas y versiones guardados en el servidor.':'Recuperando los poemas guardados en este navegador.');
      if(payload.user) await cloudSync.loadFromServer({ syncStatus: payload.sync || null });
      reportEditorLoading('preferences',applicationState.sync.error?'No se pudo actualizar el servidor. Preparando la biblioteca local.':'Biblioteca recuperada. Preparando el editor y tus preferencias.');
      applicationState.runtime.authInitialized=true;
      window.dispatchEvent(new CustomEvent('escandidor:auth-ready'));
    }
    return;
  }
  applicationState.runtime.authInitialized=true;window.dispatchEvent(new CustomEvent('escandidor:auth-ready'));
  if (!payload.user) return;

  if (Number(payload.otherSessions) > 0) {
    showSessionConflict(payload.otherSessions);
  } else if (wasAnonymous) {
    const localCount = cloudSync.getAnonymousPoemCount();
    if (localCount > 0) {
      offerLocalImport();
    } else {
      cloudSync.loadFromServer({ syncStatus: payload.sync || null });
    }
  }
}

function setMode(mode) {
  applicationState.auth.mode = mode;
  const registering = mode === 'register';
  authTitle.textContent = registering ? 'Crear cuenta' : 'Iniciar sesión';
  authSubmit.textContent = registering ? 'Crear cuenta' : 'Iniciar sesión';
  toggleAuthMode.textContent = registering
    ? '¿Ya tienes cuenta? Iniciar sesión'
    : '¿Primera vez? Crear cuenta';
  usernameField.classList.toggle('hidden', !registering);
  usernameInput.required = registering;
  identifierInput.previousElementSibling.textContent = registering ? 'Correo electrónico' : 'Correo o usuario';
  identifierInput.autocomplete = registering ? 'email' : 'username';
  passwordInput.autocomplete = registering ? 'new-password' : 'current-password';
  authStatus.textContent = '';
}

function openAuth(mode) {
  setMode(mode);
  authForm.reset();
  authDialog.showModal();
  (mode === 'register' ? usernameInput : identifierInput).focus();
}

document.getElementById('openLogin').addEventListener('click', () => openAuth('login'));
document.getElementById('openRegister').addEventListener('click', () => openAuth('register'));
document.getElementById('closeAuthDialog').addEventListener('click', () => authDialog.close());
toggleAuthMode.addEventListener('click', () => setMode(applicationState.auth.mode === 'login' ? 'register' : 'login'));
document.getElementById('discordLogin').addEventListener('click', () => {
  window.location.assign('/api/auth/discord');
});

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  authStatus.textContent = '';
  authSubmit.disabled = true;
  try {
    const body = applicationState.auth.mode === 'register'
      ? { username: usernameInput.value, email: identifierInput.value, password: passwordInput.value }
      : { email: identifierInput.value, password: passwordInput.value };
    const payload = await apiRequest(`/api/auth/${applicationState.auth.mode}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    await handleAuthState(payload);
    authDialog.close();
  } catch (error) {
    authStatus.textContent = error.message;
  } finally {
    authSubmit.disabled = false;
  }
});

document.getElementById('logoutAccount').addEventListener('click', async () => {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST', body: '{}' });
    renderUser(null);
  } catch (error) {
    window.alert(error.message);
  }
});

window.addEventListener('escandidor:poem-renamed', event => cloudSync.syncSavedVersion(event.detail));

window.addEventListener('escandidor:poem-saved', (event) => {
  cloudSync.syncSavedVersion(event.detail);
});

window.addEventListener('escandidor:versions-compressed', (event) => {
  try {
    cloudSync.compressVersions(event.detail);
  } catch (error) {
    cloudSaveStatus.textContent = error.message;
    cloudSaveStatus.classList.add('is-error');
  }
});

// A bulk delete emits one event per poem. Fetch the server's trash IDs once
// after the batch, before the library can offer to restore any of its rows.
let trashRefresh;
window.addEventListener('escandidor:poem-deleted', (event) => {
  cloudSync.deleteSavedVersions(event.detail);
  trashRefresh ??= Promise.resolve().then(() => {
    trashRefresh = null;
    return cloudSync.refreshTrash();
  });
});
applicationState.runtime.waitForTrash = () => trashRefresh ?? cloudSync.whenIdle();

window.addEventListener('escandidor:trash-auto-cleanup', event => cloudSync.setTrashAutoCleanup(event.detail.autoCleanup));

applicationState.runtime.emptyTrash = () => cloudSync.emptyTrash();
applicationState.runtime.restoreTrash = async trashId => {
  const result = await cloudSync.restoreTrashEntry(trashId);
  if (!result?.poemId) throw Error('No se pudo restaurar el poema.');
  await cloudSync.loadFromServer({force:true});
  if (applicationState.sync.error) throw applicationState.sync.error;
  return result;
};

loadDataFromServer?.addEventListener('click', async () => {
  loadDataFromServer.disabled = true;
  try { await synchronizePoems(); } catch (error) { cloudSaveStatus.textContent = error.message; }
  finally { loadDataFromServer.disabled = !applicationState.auth.user; }
});

retryCloudSync.addEventListener('click', () => cloudSync.retryPending());

importLocalPoems.addEventListener('click', async () => {
  importLocalPoems.disabled = true;
  const imported = cloudSync.importAnonymousPoems();
  if (!imported) {
    localImportDialog.close();
    importLocalPoems.disabled = false;
    return;
  }
  cloudSaveStatus.textContent = `Importando ${imported} poema${imported === 1 ? '' : 's'} local${imported === 1 ? '' : 'es'}…`;
  localImportDialog.close();
  await cloudSync.loadFromServer();
  importLocalPoems.disabled = false;
});

keepLocalPoemsSeparate.addEventListener('click', async () => {
  localImportDialog.close();
  await cloudSync.loadFromServer();
});

discardLocalPoems.addEventListener('click', async () => {
  const confirmed = window.confirm(
    '¿Descartar definitivamente los poemas locales de este navegador? Los poemas que ya están en tu cuenta no se borrarán.',
  );
  if (!confirmed) return;
  const discarded = cloudSync.discardAnonymousPoems();
  localImportDialog.close();
  cloudSaveStatus.textContent = `${discarded} poema${discarded === 1 ? '' : 's'} local${discarded === 1 ? '' : 'es'} descartado${discarded === 1 ? '' : 's'}`;
  await cloudSync.loadFromServer();
});

sessionConflictDialog.addEventListener('cancel', (event) => event.preventDefault());

closeOtherSessions.addEventListener('click', async () => {
  closeOtherSessions.disabled = true;
  sessionConflictStatus.textContent = '';
  try {
    await apiRequest('/api/auth/sessions/others', { method: 'DELETE' });
    sessionConflictDialog.close();
    
    const localCount = cloudSync.getAnonymousPoemCount();
    if (localCount > 0) {
      offerLocalImport();
    } else {
      await cloudSync.loadFromServer();
    }
  } catch (error) {
    sessionConflictStatus.textContent = error.message;
  } finally {
    closeOtherSessions.disabled = false;
  }
});

async function loadInitialAuthState() {
  if (window.parent !== window && new URLSearchParams(location.search).get('taller') === '1') {
    try {
      let pending = window.parent.__workshopBootstrap;
      if (!pending) {
        pending = await new Promise((resolve) => {
          const onReady = () => { clearTimeout(timer); resolve(window.parent.__workshopBootstrap); };
          const timer = setTimeout(() => { window.parent.removeEventListener('workshop:bootstrap-ready', onReady); resolve(null); }, 1500);
          window.parent.addEventListener('workshop:bootstrap-ready', onReady, { once: true });
        });
      }
      const bootstrap = await pending;
      if (bootstrap && Object.prototype.hasOwnProperty.call(bootstrap, 'user')) return bootstrap;
    } catch {}
  }
  return apiRequest('/api/auth/me');
}

const IS_DEMO_EMBED = window.parent !== window && new URLSearchParams(location.search).has('demo');

if (!IS_DEMO_EMBED) {
  reportEditorLoading('session');
  loadInitialAuthState()
    .then(handleAuthState)
    .catch((error) => {
      reportEditorLoading('error',error.message||'No se pudo recuperar la biblioteca.');
      cloudSaveStatus.textContent = error.message || 'No se pudo cargar la biblioteca local.';
      cloudSaveStatus.classList.add('is-error');
    });
}

const authError = new URL(window.location.href).searchParams.get('auth_error');
if (authError) {
  openAuth('login');
  authStatus.textContent = authError;
  window.history.replaceState({}, '', window.location.pathname + window.location.hash);
}
