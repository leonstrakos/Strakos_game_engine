// physics-panel.js - Docked Sidebar Physics Tuner (compatible with floating-panels.js)
(function () {
  const LS_KEY = 'isocraft_physics_params_v1';

  function loadSavedParams() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!saved || typeof ENTITY_BLUEPRINTS === 'undefined') return;
      for (const [bpId, stMap] of Object.entries(saved)) {
        if (bpId === '__dragClamp') continue;
        const bp = ENTITY_BLUEPRINTS[bpId];
        if (!bp || !bp.states) continue;
        for (const [stName, params] of Object.entries(stMap)) {
          if (bp.states[stName] && bp.states[stName].params) {
            Object.assign(bp.states[stName].params, params);
          }
        }
      }
    } catch (e) {}
  }

  function saveParams() {
    if (typeof ENTITY_BLUEPRINTS === 'undefined') return;
    const out = {};
    for (const [bpId, bp] of Object.entries(ENTITY_BLUEPRINTS)) {
      if (!bp.states) continue;
      out[bpId] = {};
      for (const [stName, st] of Object.entries(bp.states)) {
        if (st.params) out[bpId][stName] = { ...st.params };
      }
    }
    localStorage.setItem(LS_KEY, JSON.stringify(out));
  }

  function buildPanel() {
    const mount = document.getElementById('physics-sidebar-mount');
    if (!mount || document.getElementById('phys-body')) return;

    mount.innerHTML =
      '<div id="phys-body" style="display:flex;flex-direction:column;gap:6px;">' +
        '<label class="field">Entity' +
          '<select id="phys-entity">' +
            '<option value="jester">jester</option>' +
            '<option value="ball">ball</option>' +
          '</select>' +
        '</label>' +
        '<div id="phys-sliders" style="display:flex;flex-direction:column;gap:5px;"></div>' +
        '<label class="chk" style="margin-top:4px;padding-top:6px;border-top:1px solid var(--border);">' +
          '<input id="phys-hitbox-chk" type="checkbox" /> Hitbox Preview' +
        '</label>' +
        '<div style="display:flex;gap:6px;margin-top:4px;">' +
          '<button id="phys-save" type="button" class="btn btn-primary" style="flex:1;justify-content:center;">Save</button>' +
          '<button id="phys-reset" type="button" class="btn btn-solid" style="flex:1;justify-content:center;">Reset</button>' +
        '</div>' +
      '</div>';

    const FIELDS = [
      { key: 'gravity', label: 'Weight (Gravity)', min: 50, max: 1600, step: 10, def: 450 },
      { key: 'bounce', label: 'Bounce', min: 0, max: 0.85, step: 0.01, def: 0.15 },
      { key: 'friction', label: 'Slide (Friction)', min: 0.0, max: 0.98, step: 0.02, def: 0.6 },
      { key: 'throwScaleX', label: 'Throw X', min: 0, max: 0.6, step: 0.01, def: 0.15 },
      { key: 'throwScaleZ', label: 'Throw Z (Lift)', min: 0, max: 0.6, step: 0.01, def: 0.12 }
    ];

    function renderSliders() {
      const id = mount.querySelector('#phys-entity').value;
      const bp = (typeof ENTITY_BLUEPRINTS !== 'undefined') ? ENTITY_BLUEPRINTS[id] : null;
      const st = bp?.states?.thrown;
      const cont = mount.querySelector('#phys-sliders');
      cont.innerHTML = '';
      if (!st) {
        cont.innerHTML = '<div style="color:#94a3b8;">No thrown state found.</div>';
        return;
      }
      st.params = st.params || {};
      FIELDS.forEach(f => {
        const val = st.params[f.key] ?? f.def;
        const row = document.createElement('label');
        row.className = 'field';
        row.innerHTML =
          '<div style="display:flex;justify-content:space-between;">' +
            '<span>' + f.label + '</span>' +
            '<span class="pval mono">' + Number(val).toFixed(f.step < 1 ? 2 : 0) + '</span>' +
          '</div>' +
          '<input type="range" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + val + '" />';
        const input = row.querySelector('input');
        const pval = row.querySelector('.pval');
        input.addEventListener('input', () => {
          const n = Number(input.value);
          st.params[f.key] = n;
          if (bp?.states?.letGo) {
            bp.states.letGo.params = bp.states.letGo.params || {};
            bp.states.letGo.params[f.key] = n;
          }
          pval.textContent = n.toFixed(f.step < 1 ? 2 : 0);
        });
        cont.appendChild(row);
      });
    }

    mount.querySelector('#phys-entity').addEventListener('change', renderSliders);
    mount.querySelector('#phys-save').addEventListener('click', () => {
      saveParams();
      if (typeof showToast === 'function') showToast('Physics saved!');
    });
    mount.querySelector('#phys-reset').addEventListener('click', () => {
      localStorage.removeItem(LS_KEY);
      if (typeof showToast === 'function') showToast('Physics reset - reloading...');
      setTimeout(() => location.reload(), 250);
    });

    const hbChk = mount.querySelector('#phys-hitbox-chk');
    if (hbChk) {
      hbChk.checked = window.showPlayHitboxes !== false;
      hbChk.addEventListener('change', () => {
        window.showPlayHitboxes = hbChk.checked;
      });
    }

    renderSliders();
  }

  window.addEventListener('load', () => {
    setTimeout(() => {
      loadSavedParams();
      buildPanel();
    }, 150);
  });
})();
