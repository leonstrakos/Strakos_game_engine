// physics-panel.js ? Live Physics Parameter Editor for Jester & Ball
(function () {
  const LS_KEY = 'isocraft_physics_params_v1';

  function loadSavedParams() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
      if (!saved || typeof ENTITY_BLUEPRINTS === 'undefined') return;
      if (saved.__dragClamp && typeof state !== 'undefined') state.dragClamp = { ...saved.__dragClamp };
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
    if (typeof state !== 'undefined' && state.dragClamp) out.__dragClamp = { ...state.dragClamp };
    localStorage.setItem(LS_KEY, JSON.stringify(out));
  }

  function buildPanel() {
    if (document.getElementById('physics-live-panel')) return;
    const wrap = document.createElement('div');
    wrap.id = 'physics-live-panel';
    wrap.style.cssText = [
      'position:fixed', 'right:12px', 'bottom:12px', 'width:270px', 'min-width:220px', 'max-width:720px', 'max-height:calc(100vh - 28px)', 'resize:both', 'overflow:auto',
      'background:rgba(15,23,42,0.94)', 'border:1px solid #334155',
      'border-radius:8px', 'padding:10px', 'color:#e2e8f0',
      'font:11px/1.35 Inter, sans-serif', 'z-index:9999',
      'box-shadow:0 8px 24px rgba(0,0,0,0.45)'
    ].join(';');

    wrap.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <strong style="font-size:12px;color:#38bdf8;">Physics Tuner</strong>
        <div style="display:flex;gap:4px;">
      <button id="phys-expand" type="button" title="Toggle wide panel" style="background:#1e293b;color:#cbd5e1;border:1px solid #475569;border-radius:4px;padding:1px 6px;cursor:pointer;">?</button>
      <button id="phys-collapse" type="button" title="Collapse" style="background:#1e293b;color:#cbd5e1;border:1px solid #475569;border-radius:4px;padding:1px 6px;cursor:pointer;">_</button>
    </div>
      </div>
      <div id="phys-body" style="display:flex;flex-direction:column;gap:6px;">
        <label style="display:flex;justify-content:space-between;align-items:center;">
          <span>Entity</span>
          <select id="phys-entity" style="background:#0f172a;color:#e2e8f0;border:1px solid #475569;border-radius:4px;padding:2px 4px;">
            <option value="jester">jester</option>
            <option value="ball">ball</option>
          </select>
        </label>
        <div id="phys-sliders" style="display:flex;flex-direction:column;gap:5px;"></div>

        <div id="drag-clamp-ui" style="display:flex;flex-direction:column;gap:5px;margin-top:6px;padding-top:6px;border-top:1px solid #334155;">
          <label style="display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
            <span>Hitbox Preview</span>
            <input id="phys-hitbox-chk" type="checkbox" />
          </label>
          <label style="display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
            <span>Drag Clamp Box</span>
            <input id="phys-clamp-chk" type="checkbox" />
          </label>
          <label style="display:flex;flex-direction:column;gap:2px;">
            <div style="display:flex;justify-content:space-between;">
              <span>Box Half-Width X</span>
              <span id="phys-clamp-w-val">220</span>
            </div>
            <input id="phys-clamp-w" type="range" min="100" max="1600" step="20" value="520" />

          <label style="display:flex;flex-direction:column;gap:2px;">
            <div style="display:flex;justify-content:space-between;">
              <span>Shift X (Left / Right)</span>
              <span id="phys-clamp-ox-val">0</span>
            </div>
            <input id="phys-clamp-ox" type="range" min="-800" max="800" step="10" value="0" />
          </label>
          <label style="display:flex;flex-direction:column;gap:2px;">
            <div style="display:flex;justify-content:space-between;">
              <span>Shift Y (Floor Row)</span>
              <span id="phys-clamp-oy-val">0</span>
            </div>
            <input id="phys-clamp-oy" type="range" min="-600" max="600" step="10" value="0" />
          </label>
    
          </label>
          <label style="display:flex;flex-direction:column;gap:2px;">
            <div style="display:flex;justify-content:space-between;">
              <span>Max Lift Z</span>
              <span id="phys-clamp-z-val">240</span>
            </div>
            <input id="phys-clamp-z" type="range" min="80" max="1200" step="20" value="480" />
          </label>
          <button id="phys-clamp-center" type="button" style="background:#1e293b;color:#e2e8f0;border:1px solid #475569;border-radius:4px;padding:3px;cursor:pointer;">Center Box on Jester</button>
        </div>

        <div style="display:flex;gap:6px;margin-top:4px;">
          <button id="phys-save" type="button" style="flex:1;background:#0ea5e9;color:#0f172a;font-weight:700;border:none;border-radius:4px;padding:4px;cursor:pointer;">Save</button>
          <button id="phys-reset" type="button" style="flex:1;background:#334155;color:#e2e8f0;border:none;border-radius:4px;padding:4px;cursor:pointer;">Reset</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);

    const body = wrap.querySelector('#phys-body');
    // __panelDragHandle
    const hdr = wrap.firstElementChild;
    if (hdr) {
      hdr.style.cursor = 'move';
      hdr.style.userSelect = 'none';
      let pDrag = null;
      hdr.addEventListener('mousedown', (ev) => {
        if (ev.target.closest('button')) return;
        const rect = wrap.getBoundingClientRect();
        pDrag = { sx: ev.clientX, sy: ev.clientY, left: rect.left, top: rect.top };
        wrap.style.right = 'auto';
        wrap.style.bottom = 'auto';
        wrap.style.left = rect.left + 'px';
        wrap.style.top = rect.top + 'px';
      });
      window.addEventListener('mousemove', (ev) => {
        if (!pDrag) return;
        wrap.style.left = Math.max(4, Math.min(window.innerWidth - 120, pDrag.left + (ev.clientX - pDrag.sx))) + 'px';
        wrap.style.top = Math.max(4, Math.min(window.innerHeight - 60, pDrag.top + (ev.clientY - pDrag.sy))) + 'px';
      });
      window.addEventListener('mouseup', () => { pDrag = null; });
    }
    let wide = false;
    wrap.querySelector('#phys-expand')?.addEventListener('click', () => {
      wide = !wide;
      wrap.style.width = wide ? 'min(560px, 52vw)' : 'min(380px, 36vw)';
    });
    wrap.querySelector('#phys-collapse').addEventListener('click', () => {
      body.style.display = body.style.display === 'none' ? 'flex' : 'none';
    });

    const FIELDS = [
      { key: 'gravity', label: 'Weight (Gravity)', min: 50, max: 1600, step: 10, def: 450 },
      { key: 'bounce', label: 'Bounce', min: 0, max: 0.85, step: 0.01, def: 0.15 },
      { key: 'friction', label: 'Slide (Friction)', min: 0.0, max: 0.98, step: 0.02, def: 0.6 },
      { key: 'throwScaleX', label: 'Throw X', min: 0, max: 0.6, step: 0.01, def: 0.15 },
      { key: 'throwScaleZ', label: 'Throw Z (Lift)', min: 0, max: 0.6, step: 0.01, def: 0.12 }
    ];

    function renderSliders() {
      const id = wrap.querySelector('#phys-entity').value;
      const bp = (typeof ENTITY_BLUEPRINTS !== 'undefined') ? ENTITY_BLUEPRINTS[id] : null;
      const st = bp?.states?.thrown;
      const cont = wrap.querySelector('#phys-sliders');
      cont.innerHTML = '';
      if (!st) {
        cont.innerHTML = '<div style="color:#94a3b8;">No thrown state found.</div>';
        return;
      }
      st.params = st.params || {};
      FIELDS.forEach(f => {
        const val = st.params[f.key] ?? f.def;
        const row = document.createElement('label');
        row.style.cssText = 'display:flex;flex-direction:column;gap:2px;';
        row.innerHTML = `
          <div style="display:flex;justify-content:space-between;">
            <span>${f.label}</span>
            <span class="pval">${Number(val).toFixed(f.step < 1 ? 2 : 0)}</span>
          </div>
          <input type="range" min="${f.min}" max="${f.max}" step="${f.step}" value="${val}" />
        `;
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

    wrap.querySelector('#phys-entity').addEventListener('change', renderSliders);
    wrap.querySelector('#phys-save').addEventListener('click', () => {
      saveParams();
      if (typeof showToast === 'function') showToast('Physics saved!');
    });
    wrap.querySelector('#phys-reset').addEventListener('click', () => {
      localStorage.removeItem(LS_KEY);
      if (typeof showToast === 'function') showToast('Physics reset ? reloading...');
      setTimeout(() => location.reload(), 250);
    });

    renderSliders();

    // __dragClampUI: wire Hitbox Preview checkbox + Drag Clamp Box controls
    function ensureDragClamp() {
      if (typeof state === 'undefined') return null;
      if (!state.dragClamp) {
        const px = state.player?.x ?? 0;
        const py = state.player?._floorY ?? state.player?.y ?? 0; state.dragClamp = { enabled: false, minX: px - 520, maxX: px + 520, bottomY: py, topY: py - 480, maxLiftZ: 480 };
      }
      return state.dragClamp;
    }

    const hbChk = wrap.querySelector('#phys-hitbox-chk');
    const clChk = wrap.querySelector('#phys-clamp-chk');
    const clW = wrap.querySelector('#phys-clamp-w');
    const clWVal = wrap.querySelector('#phys-clamp-w-val');
    const clZ = wrap.querySelector('#phys-clamp-z');
    const clZVal = wrap.querySelector('#phys-clamp-z-val');
    const clCenter = wrap.querySelector('#phys-clamp-center');

    if (hbChk) {
      hbChk.checked = window.showPlayHitboxes !== false;
      hbChk.addEventListener('change', () => {
        window.showPlayHitboxes = hbChk.checked;
      });
    }

    function syncClampUI() {
      const dc = ensureDragClamp();
      if (!dc) return;
      const halfW = Math.max(100, Math.round(((dc.maxX ?? 520) - (dc.minX ?? -520)) / 2));
      if (clChk) clChk.checked = !!dc.enabled;
      if (clW) { clW.value = halfW; if (clWVal) clWVal.textContent = String(halfW); }
      if (clZ) { clZ.value = dc.maxLiftZ ?? 240; if (clZVal) clZVal.textContent = String(dc.maxLiftZ ?? 240); }
    }

    function centerClamp() {
      const dc = ensureDragClamp();
      if (!dc || typeof state === 'undefined' || !state.player) return;
      const halfW = Number(clW?.value) || 520;
      dc.minX = Math.round(state.player.x - halfW);
      dc.maxX = Math.round(state.player.x + halfW);
      dc.maxLiftZ = Number(clZ?.value) || 480; if (typeof dc.bottomY === 'number') dc.topY = dc.bottomY - dc.maxLiftZ; if (typeof dc.bottomY === 'number') dc.topY = dc.bottomY - dc.maxLiftZ;
      if (typeof state.player._floorY !== 'number') state.player._floorY = state.player.y; dc.bottomY = Math.round(state.player._floorY); dc.topY = dc.bottomY - dc.maxLiftZ; dc.bottomY = Math.round(state.player._floorY); dc.topY = dc.bottomY - dc.maxLiftZ;
    }

    clChk?.addEventListener('change', () => {
      const dc = ensureDragClamp();
      if (!dc) return;
      dc.enabled = clChk.checked;
      if (dc.enabled && (dc.minX === dc.maxX)) centerClamp();
      saveParams();
    });

    clW?.addEventListener('input', () => {
      const halfW = Number(clW.value) || 220;
      if (clWVal) clWVal.textContent = String(halfW);
      const dc = ensureDragClamp();
      if (!dc) return;
      const cx = (typeof dc.minX === 'number' && typeof dc.maxX === 'number')
        ? (dc.minX + dc.maxX) / 2
        : (state.player?.x ?? 0);
      dc.minX = Math.round(cx - halfW);
      dc.maxX = Math.round(cx + halfW);
    });

    clZ?.addEventListener('input', () => {
      const z = Number(clZ.value) || 240;
      if (clZVal) clZVal.textContent = String(z);
      const dc = ensureDragClamp();
      if (dc) dc.maxLiftZ = z;
    });

    clCenter?.addEventListener('click', () => {
      centerClamp();
      syncClampUI();

    const oxIn = wrap.querySelector('#phys-clamp-ox');
    const oxVal = wrap.querySelector('#phys-clamp-ox-val');
    const oyIn = wrap.querySelector('#phys-clamp-oy');
    const oyVal = wrap.querySelector('#phys-clamp-oy-val');
    let anchorX = state.player?.x ?? 0;
    let anchorY = state.player?._floorY ?? state.player?.y ?? 0;

    function applyBoxGeometry() {
      const dc = ensureDragClamp();
      if (!dc) return;
      const halfW = Number(clW?.value) || 520;
      const ox = Number(oxIn?.value) || 0;
      const oy = Number(oyIn?.value) || 0;
      const liftZ = Number(clZ?.value) || 480;
      dc.offsetX = ox;
      dc.offsetY = oy;
      dc.minX = Math.round(anchorX + ox - halfW);
      dc.maxX = Math.round(anchorX + ox + halfW);
      dc.bottomY = Math.round(anchorY + oy);
      dc.maxLiftZ = liftZ;
      dc.topY = dc.bottomY - liftZ;
      if (clWVal) clWVal.textContent = String(halfW);
      if (oxVal) oxVal.textContent = String(ox);
      if (oyVal) oyVal.textContent = String(oy);
      if (clZVal) clZVal.textContent = String(liftZ);
    }

    const __origSyncClamp = syncClampUI;
    syncClampUI = function () {
      __origSyncClamp();
      const dc = ensureDragClamp();
      if (!dc) return;
      const ox = Number(dc.offsetX ?? 0);
      const oy = Number(dc.offsetY ?? 0);
      if (oxIn) { oxIn.value = String(ox); if (oxVal) oxVal.textContent = String(ox); }
      if (oyIn) { oyIn.value = String(oy); if (oyVal) oyVal.textContent = String(oy); }
    };

    clW?.addEventListener('input', applyBoxGeometry);
    oxIn?.addEventListener('input', applyBoxGeometry);
    oyIn?.addEventListener('input', applyBoxGeometry);
    clZ?.addEventListener('input', applyBoxGeometry);
    clCenter?.addEventListener('click', () => {
      anchorX = state.player?.x ?? 0;
      anchorY = state.player?._floorY ?? state.player?.y ?? 0;
      if (oxIn) oxIn.value = '0';
      if (oyIn) oyIn.value = '0';
      applyBoxGeometry();
      saveParams();
    });
    syncClampUI();
    saveParams();
      if (typeof showToast === 'function') showToast('Drag box centered on Jester');
    });

    syncClampUI();

  }

  window.addEventListener('load', () => {
    setTimeout(() => {
      loadSavedParams();
      buildPanel();
    }, 300);
  });
})();
