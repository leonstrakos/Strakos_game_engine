// sim-debug.js — Lightweight Chronicle, Rumour & Simulation Inspector (toggle with L)

(function initLivingCastleDebug() {
  let panel = null;

  function ensurePanel() {
    if (panel) return panel;
    panel = document.createElement('div');
    panel.id = 'lc-debug-panel';
    panel.style.cssText = [
      'position:fixed', 'left:12px', 'bottom:42px', 'width:340px', 'max-height:320px',
      'overflow:auto', 'z-index:999', 'display:none', 'padding:10px', 'border-radius:10px',
      'background:rgba(10,15,28,0.92)', 'border:1px solid #475569', 'color:#e2e8f0',
      'font:11px/1.35 monospace', 'box-shadow:0 10px 30px rgba(0,0,0,0.45)'
    ].join(';');
    document.body.appendChild(panel);
    return panel;
  }

  function renderPanel() {
    const world = ensureLivingCastleState();
    const el = ensurePanel();
    if (!world || el.style.display === 'none') return;

    const j = world.entities.jester;
    const g = world.objects.goblet;
    const topRumour = world.social.rumours[0];
    const items = world.history.chronicle.slice(0, 7)
      .map(c => `<div>• <b>[${c.time}]</b> ${c.text}</div>`).join('');

    el.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="color:#fcd34d;">LIVING CASTLE · ${formatSimClock(world.clock)}</strong>
        <div style="display:flex;gap:4px;">
          <button id="lc-btn-pause">${world.clock.paused ? '▶' : '⏸'}</button>
          <button id="lc-btn-ff">+2h</button>
          <button id="lc-btn-save">Save</button>
          <button id="lc-btn-reset">Reset</button>
        </div>
      </div>
      <div style="color:#94a3b8;margin-bottom:6px;">
        Jester: ${j.room} | H:${Math.round(j.needs.hunger)} B:${Math.round(j.needs.boredom)} Sus:${j.suspicion} | Goblet:${g?.state || '?'}
      </div>
      <div style="color:#7dd3fc;margin-bottom:6px;">
        Rumour: ${topRumour ? `${topRumour.subject} -> ${topRumour.accused} (${Math.round(topRumour.confidence * 100)}%)` : 'none'}
      </div>
      <div style="border-top:1px solid #334155;padding-top:6px;">${items || 'No chronicle entries yet.'}</div>
    `;

    el.querySelector('#lc-btn-pause')?.addEventListener('click', () => {
      world.clock.paused = !world.clock.paused;
      renderPanel();
    });
    el.querySelector('#lc-btn-ff')?.addEventListener('click', () => {
      for (let i = 0; i < 8; i++) simTick(15);
      renderPanel();
    });
    el.querySelector('#lc-btn-save')?.addEventListener('click', () => {
      saveLivingCastleWorld();
      if (typeof showToast === 'function') showToast('World saved');
    });
    el.querySelector('#lc-btn-reset')?.addEventListener('click', () => {
      resetLivingCastleWorld();
      renderPanel();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'l' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      const el = ensurePanel();
      el.style.display = el.style.display === 'none' ? 'block' : 'none';
      renderPanel();
    }
  });

  setInterval(renderPanel, 1000);
})();