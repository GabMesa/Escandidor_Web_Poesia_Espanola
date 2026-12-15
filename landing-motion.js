(() => {
  if (!CSS.supports('animation-timeline: view()')) return;
  const toggle = document.getElementById('motion-toggle');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  function setMotion(enabled) {
    document.body.dataset.motion = enabled ? 'on' : 'off';
    toggle.textContent = enabled ? 'Sin animación' : 'Animar al bajar';
  }
  setMotion(!preference.matches);
  toggle.hidden = false;
  preference.addEventListener('change', () => setMotion(!preference.matches));
  toggle.addEventListener('click', () => setMotion(document.body.dataset.motion !== 'on'));
})();
