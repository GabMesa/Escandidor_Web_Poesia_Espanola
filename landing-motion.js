(() => {
  const toggle = document.getElementById('motion-toggle');
  function setMotion(enabled) {
    document.body.dataset.motion = enabled ? 'on' : 'off';
    toggle.setAttribute('aria-checked',String(enabled));
  }
  setMotion(true);
  toggle.hidden = false;
  toggle.addEventListener('click', () => setMotion(document.body.dataset.motion !== 'on'));
})();
