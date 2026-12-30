// floating-panels.js ? Drag sidebar sections out into floating windows & dock them back
(function () {
  const PANEL_STORAGE_KEY = 'strandpit_floating_panels_v1';
  const originalOrder = [];

  function saveLayout() {
    const data = {};
    document.querySelectorAll('details.panel-section').forEach((sec) => {
      const id = sec.dataset.panelId;
      if (!id) return;
      data[id] = {
        floating: sec.classList.contains('is-floating'),
        left: sec.style.left || '',
        top: sec.style.top || '',
        width: sec.style.width || '',
        open: sec.open
      };
    });
    try { localStorage.setItem(PANEL_STORAGE_KEY, JSON.stringify(data)); } catch (e) {}
  }

  function loadLayout() {
    try {
      const raw = localStorage.getItem(PANEL_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function dockPanel(sec) {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    sec.classList.remove('is-floating');
    sec.style.position = '';
    sec.style.left = '';
    sec.style.top = '';
    sec.style.width = '';
    sec.style.zIndex = '';

    const idx = Number(sec.dataset.origIdx);
    const siblings = Array.from(sidebar.querySelectorAll(':scope > details.panel-section'));
    const next = siblings.find(el => Number(el.dataset.origIdx) > idx);
    if (next) sidebar.insertBefore(sec, next);
    else sidebar.appendChild(sec);

    const dockBtn = sec.querySelector('.panel-dock-btn');
    if (dockBtn) dockBtn.style.display = 'none';
    saveLayout();
  }

  function floatPanel(sec, x, y, width) {
    if (!sec.classList.contains('is-floating')) {
      document.body.appendChild(sec);
      sec.classList.add('is-floating');
    }
    const w = width || Math.max(300, Math.min(420, sec.offsetWidth || 340));
    sec.style.position = 'fixed';
    sec.style.width = w + 'px';
    sec.style.left = Math.max(8, Math.min(window.innerWidth - 120, x)) + 'px';
    sec.style.top = Math.max(8, Math.min(window.innerHeight - 60, y)) + 'px';
    sec.style.zIndex = String(++floatPanel._z);

    const dockBtn = sec.querySelector('.panel-dock-btn');
    if (dockBtn) dockBtn.style.display = 'inline-flex';
  }
  floatPanel._z = 120;

  function resetLayout() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    originalOrder.forEach(sec => {
      sec.open = true;
      dockPanel(sec);
    });
    try { localStorage.removeItem(PANEL_STORAGE_KEY); } catch (e) {}
    if (typeof showToast === 'function') showToast('Layout reset!');
  }

  function injectResetButton() {
    if (document.getElementById('btn-reset-viewport')) return;
    const header = document.querySelector('header');
    const toggleBtn = document.getElementById('btn-toggle-sidebar');
    const btn = document.createElement('button');
    btn.id = 'btn-reset-viewport';
    btn.className = 'btn btn-solid';
    btn.title = 'Dock all floating panels back into the sidebar';
    btn.textContent = '⤺ Reset Layout';
    btn.addEventListener('click', resetLayout);
    if (toggleBtn && toggleBtn.parentElement) {
      toggleBtn.parentElement.insertBefore(btn, toggleBtn);
    } else if (header) {
      header.appendChild(btn);
    }
  }

  function setupPanel(sec, idx) {
    sec.dataset.panelId = 'panel-' + idx;
    sec.dataset.origIdx = String(idx);
    originalOrder.push(sec);

    const summary = sec.querySelector(':scope > summary.section-title');
    if (!summary) return;

    // Dock-back button (visible only while floating)
    const dockBtn = document.createElement('button');
    dockBtn.type = 'button';
    dockBtn.className = 'panel-dock-btn';
    dockBtn.title = 'Dock back into sidebar';
    dockBtn.textContent = '↙';
    dockBtn.style.cssText = 'display:none;background:rgba(99,102,241,0.25);color:#c7d2fe;border:1px solid rgba(129,140,248,0.5);border-radius:5px;padding:1px 6px;font-size:11px;font-weight:700;cursor:pointer;margin-left:4px;';
    dockBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dockPanel(sec);
    });
    summary.appendChild(dockBtn);

    let dragging = false;
    let moved = false;
    let startX = 0, startY = 0;
    let offsetX = 0, offsetY = 0;

    summary.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, input, label, select')) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      const rect = sec.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
      if (sec.classList.contains('is-floating')) {
        sec.style.zIndex = String(++floatPanel._z);
      }
      summary.setPointerCapture(e.pointerId);
    });

    summary.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (!moved && dist < 8) return;
      moved = true;
      floatPanel(sec, e.clientX - offsetX, e.clientY - offsetY);

      const sidebar = document.getElementById('sidebar');
      if (sidebar) {
        const sr = sidebar.getBoundingClientRect();
        const overSidebar = e.clientX >= sr.left - 16 && e.clientX <= sr.right + 16;
        sidebar.classList.toggle('dock-highlight', overSidebar);
      }
    });

    summary.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      const sidebar = document.getElementById('sidebar');
      if (sidebar) {
        sidebar.classList.remove('dock-highlight');
        if (moved) {
          const sr = sidebar.getBoundingClientRect();
          const overSidebar = e.clientX >= sr.left - 16 && e.clientX <= sr.right + 16;
          if (overSidebar) {
            dockPanel(sec);
          } else {
            saveLayout();
          }
          // Prevent toggling <details> open/close on drag release
          const suppress = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
          summary.addEventListener('click', suppress, { once: true, capture: true });
          setTimeout(() => summary.removeEventListener('click', suppress, { capture: true }), 50);
        }
      }
    });

    sec.addEventListener('toggle', saveLayout);
  }

  function initFloatingPanels() {
    const sidebar = document.getElementById('sidebar');
    if (!sidebar) return;
    const sections = Array.from(sidebar.querySelectorAll(':scope > details.panel-section'));
    sections.forEach(setupPanel);
    injectResetButton();

    const saved = loadLayout();
    if (saved) {
      sections.forEach((sec) => {
        const st = saved[sec.dataset.panelId];
        if (!st) return;
        sec.open = st.open !== false;
        if (st.floating) {
          floatPanel(sec, parseFloat(st.left) || 80, parseFloat(st.top) || 80, parseFloat(st.width) || 340);
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFloatingPanels);
  } else {
    initFloatingPanels();
  }
})();
