(() => {
  const toggle = document.getElementById('motion-toggle');
  const frame = document.getElementById('live-poem');
  function syncCursor() {
    frame?.contentDocument?.documentElement.style.setProperty('--demo-play',
      document.body.dataset.motion === 'off' ? 'paused' : 'running');
  }
  frame?.addEventListener('load', syncCursor);
  function setMotion(enabled) {
    document.body.dataset.motion = enabled ? 'on' : 'off';
    syncCursor();
    toggle.setAttribute('aria-checked',String(enabled));
  }
  setMotion(true);
  toggle.hidden = false;
  toggle.addEventListener('click', () => setMotion(document.body.dataset.motion !== 'on'));
})();
