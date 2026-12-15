(() => {
  const key = 'mesa.colorTheme';
  const root = document.documentElement;
  const system = root.dataset.defaultPaper ? null : window.matchMedia?.('(prefers-color-scheme: dark)');
  let explicitPreference = false;
  try { explicitPreference = ['light', 'dark'].includes(localStorage.getItem(key)); } catch {}
  const moon = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" > <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" /> </svg>';
  const sun = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" > <circle cx="12" cy="12" r="4" /> <path d="M12 2v2" /> <path d="M12 20v2" /> <path d="m4.93 4.93 1.41 1.41" /> <path d="m17.66 17.66 1.41 1.41" /> <path d="M2 12h2" /> <path d="M20 12h2" /> <path d="m6.34 17.66-1.41 1.41" /> <path d="m19.07 4.93-1.41 1.41" /> </svg>';
  let transitionFrame;
  function apply(theme) {
    if (!['light', 'dark'].includes(theme)) return;
    if (root.dataset.theme !== theme) {
      cancelAnimationFrame(transitionFrame);
      root.classList.add('theme-switching');
    }
    root.dataset.theme = theme;
    const dark = theme === 'dark';
    for (const button of document.querySelectorAll('[data-theme-toggle]')) {
      button.innerHTML = `${dark ? sun : moon}<span>${dark ? 'Modo claro' : 'Modo oscuro'}</span>`;
      button.setAttribute('aria-pressed', String(dark));
      button.setAttribute('aria-label', dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
      button.title = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
    }
    const background = getComputedStyle(document.body).backgroundColor;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background);
    const editor = document.querySelector('#workshop-editor')?.contentWindow;
    if (typeof editor?.setMesaTheme === 'function') editor.setMesaTheme(theme);
    else editor?.postMessage({type:'workshop:appearance',theme},location.origin);
    if (root.classList.contains('theme-switching')) {
      // Commit both documents in the same task; restore hover transitions afterward.
      void root.offsetHeight;
      transitionFrame = requestAnimationFrame(() => {
        transitionFrame = requestAnimationFrame(() => root.classList.remove('theme-switching'));
      });
    }
  }
  window.setMesaTheme = apply;
  async function applyVisualAppearance() {
    if(root.classList.contains('in-workshop'))return;
    try{
      const {visualPreferences,colorInk}=await import('./visual-preferences.js');
      const p=visualPreferences(JSON.parse(localStorage.getItem('mesa.visualAppearance')||'{}'));
      root.classList.toggle('user-visual-color',p.scope!=='poem');
      root.style.setProperty('--user-visual-color',p.color);
      root.style.setProperty('--user-visual-ink',colorInk(p.color));
    }catch{}
  }
  window.addEventListener('mesa:visual-appearance',applyVisualAppearance);
  window.addEventListener('storage',event=>{if(event.key==='mesa.visualAppearance')applyVisualAppearance();});
  applyVisualAppearance();
  for (const button of document.querySelectorAll('[data-theme-toggle]')) {
    button.addEventListener('click', () => {
      const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      explicitPreference = true;
      try { localStorage.setItem(key, theme); } catch {}
      apply(theme);
    });
  }
  system?.addEventListener('change', event => {
    if (!explicitPreference) apply(event.matches ? 'dark' : 'light');
  });
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    const theme = event.key === null ? null : event.newValue;
    explicitPreference = ['light', 'dark'].includes(theme);
    apply(explicitPreference ? theme : system?.matches ? 'dark' : 'light');
  });
  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');
})();
