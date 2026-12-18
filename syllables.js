import { preferredPaper } from './papers.js';

const root = document.documentElement;
const frame = document.querySelector('#metricEmbedFrame');
const word = document.querySelector('#syllableInput');

function syncPaper() {
  root.dataset.paper = preferredPaper(root.dataset.theme);
  const editor = frame?.contentDocument?.documentElement;
  if (editor) {
    editor.dataset.theme = root.dataset.theme;
    editor.dataset.paper = root.dataset.paper;
  }
}
new MutationObserver(syncPaper).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
frame?.addEventListener('load', syncPaper);
syncPaper();

document.querySelector('#openWorkshopLink').addEventListener('click', function transfer(event) {
  const editor = frame?.contentDocument;
  const text = word?.value ?? editor?.querySelector('#poemInput')?.value;
  if (text === undefined) return;
  const title = editor?.querySelector('#poemTitle')?.value || 'Mi poema';
  try {
    sessionStorage.setItem('mesa.pendingDemoDraft', JSON.stringify({ title, text }));
  } catch {
    event.preventDefault();
    event.currentTarget.removeEventListener('click', transfer);
    const notice = document.querySelector('#handoffCopy');
    notice.setAttribute('role', 'alert');
    notice.textContent = 'No se pudo trasladar el texto. Copialo antes de abrir el taller.';
    event.currentTarget.textContent = 'Abrir el taller sin el texto ?';
  }
});
