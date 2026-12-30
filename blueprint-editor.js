// blueprint-editor.js — Hitbox Painter (256px + Toggle), Grouped Anim Dropdown & Labeled Rule Folders

const bpEditor = {
  entityId: 'jester',
  drawMode: false,
  showHitboxes: true,
  dragging: false,
  startX: 0, startY: 0,
  curX: 0, curY: 0
};

function getActiveBP() {
  if (!ENTITY_BLUEPRINTS[bpEditor.entityId]) {
    bpEditor.entityId = Object.keys(ENTITY_BLUEPRINTS)[0];
  }
  return ENTITY_BLUEPRINTS[bpEditor.entityId];
}

// Organize animation states into folders (<optgroup>) inside #anim-state-select
function syncAnimStateDropdown() {
  const sel = document.getElementById('anim-state-select');
  if (!sel) return;
  const current = state.selectedAnimState || sel.value || 'idle';

  const groups = {
    'Basic': new Set(['idle', 'walk', 'action']),
    'Dragging & Air': new Set(['wristDrag', 'suspend', 'suspendSettle', 'dragUp', 'dragDown', 'dragLeft', 'dragRight', 'dragDownLeft', 'dragDownRight']),
    'Throws & Falls': new Set(['throw', 'letGo', 'faceFlat', 'floorSettle']),
    'Other': new Set()
  };

  for (const bp of Object.values(ENTITY_BLUEPRINTS || {})) {
    for (const [stName, def] of Object.entries(bp.states || {})) {
      const name = def.anim || stName;
      const inKnown = Object.values(groups).some(s => s.has(name));
      if (!inKnown) groups['Other'].add(name);
    }
  }

  sel.innerHTML = Object.entries(groups)
    .filter(([, set]) => set.size > 0)
    .map(([label, set]) =>
      `<optgroup label="📁 ${label}">` +
      Array.from(set).map(name => `<option value="${name}" ${name === current ? 'selected' : ''}>${name}</option>`).join('') +
      `</optgroup>`
    ).join('');
}

// Convert 256px preview coords <-> sprite anchor coords (scaled relative to 64px base)
function previewScale(pc) {
  return pc.width / 64; // 4x on a 256px canvas
}

function previewToAnchor(pc, px, py) {
  const s = previewScale(pc);
  return {
    x: Math.round((px - pc.width / 2) / s),
    y: Math.round((py - pc.height) / s)
  };
}

function drawHitboxesOnPreview() {
  const pc = document.getElementById('anim-preview-canvas');
  const bp = getActiveBP();
  if (!pc || !bp) return;
  const pctx = pc.getContext('2d');
  const s = previewScale(pc);

  if (bpEditor.showHitboxes) {
    pctx.save();
    pctx.font = 'bold 11px monospace';
    for (const [name, box] of Object.entries(bp.hitboxes || {})) {
      const sx = pc.width / 2 + box.x * s;
      const sy = pc.height + box.y * s;
      const sw = box.w * s;
      const sh = box.h * s;
      pctx.strokeStyle = '#38bdf8';
      pctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      pctx.lineWidth = 1.5;
      pctx.fillRect(sx, sy, sw, sh);
      pctx.strokeRect(sx, sy, sw, sh);
      pctx.fillStyle = '#e0f2fe';
      pctx.fillText(name, sx + 4, sy + 13);
    }
    pctx.restore();
  }

  // Active drag rectangle while drawing a new hitbox
  if (bpEditor.drawMode && bpEditor.dragging) {
    const x = Math.min(bpEditor.startX, bpEditor.curX);
    const y = Math.min(bpEditor.startY, bpEditor.curY);
    const w = Math.abs(bpEditor.curX - bpEditor.startX);
    const h = Math.abs(bpEditor.curY - bpEditor.startY);
    pctx.save();
    pctx.strokeStyle = '#facc15';
    pctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
    pctx.lineWidth = 2;
    pctx.fillRect(x, y, w, h);
    pctx.strokeRect(x, y, w, h);
    pctx.restore();
  }
}

function redrawPreviewNow() {
  const anim = state.animations[state.selectedAnimState];
  const frames = (typeof getAnimFrames === 'function') ? getAnimFrames(anim, state.selectedAnimDir) : [];
  const img = frames[animPreview?.currentFrameIdx || 0]?.img || null;
  if (typeof renderAnimPreviewCanvas === 'function') renderAnimPreviewCanvas(img);
}

function renderBlueprintPanel() {
  const bp = getActiveBP();
  if (!bp) return;

  syncAnimStateDropdown();

  const sel = document.getElementById('bp-entity-select');
  if (sel) {
    sel.innerHTML = Object.keys(ENTITY_BLUEPRINTS)
      .map(id => `<option value="${id}" ${id === bpEditor.entityId ? 'selected' : ''}>${id}</option>`)
      .join('');
  }

  const hbList = document.getElementById('bp-hitbox-list');
  if (hbList) {
    const entries = Object.entries(bp.hitboxes || {});
    hbList.innerHTML = entries.length === 0
      ? 'No hitboxes yet.'
      : entries.map(([name]) =>
          `<span style="display:inline-flex;align-items:center;gap:3px;margin:0 6px 4px 0;padding:1px 5px;background:#1e293b;border-radius:3px;">
            ${name} <button data-del-hb="${name}" title="Delete hitbox ${name}" style="background:none;border:none;color:#f87171;cursor:pointer;">×</button>
          </span>`
        ).join('');
    hbList.querySelectorAll('[data-del-hb]').forEach(btn => {
      btn.addEventListener('click', () => {
        delete bp.hitboxes[btn.dataset.delHb];
        renderBlueprintPanel();
        redrawPreviewNow();
      });
    });
  }

  const rList = document.getElementById('bp-rules-list');
  if (!rList) return;
  const states = ['*', ...Object.keys(bp.states || {})];
  const parts = ['', ...Object.keys(bp.hitboxes || {})];
  const events = ['pointerdown', 'pointerup', 'lift_above', 'slam_floor', 'hit_floor', 'perch_snap'];
  const defaultFolders = ['Movement', 'Interacting / Bullying Jester', 'Physics / Bounce', 'General'];

  const grouped = new Map();
  (bp.rules || []).forEach((r, idx) => {
    const folder = r.group || 'General';
    if (!grouped.has(folder)) grouped.set(folder, []);
    grouped.get(folder).push({ rule: r, idx });
  });
  const allFolderNames = Array.from(new Set([...defaultFolders, ...grouped.keys()]));

  rList.innerHTML = '';
  for (const [folderName, items] of grouped.entries()) {
    const details = document.createElement('details');
    details.open = true;
    details.style.cssText = 'border:1px solid #334155;border-radius:5px;padding:4px;background:rgba(15,23,42,0.55);margin-bottom:5px;';
    const summary = document.createElement('summary');
    summary.style.cssText = 'cursor:pointer;font-weight:600;color:#cbd5e1;font-size:10.5px;';
    summary.textContent = `📁 ${folderName} (${items.length})`;
    details.appendChild(summary);

    items.forEach(({ rule: r, idx }) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:46px 1fr;gap:3px 6px;align-items:center;background:#0f172a;padding:6px;border-radius:4px;margin-top:4px;font-size:10px;color:#94a3b8;';
      row.innerHTML = `
        <span>Folder:</span>
        <select data-f="group">${allFolderNames.map(f => `<option value="${f}" ${(r.group || 'General') === f ? 'selected' : ''}>${f}</option>`).join('')}</select>
        <span>From:</span>
        <select data-f="from">${states.map(s => `<option value="${s}" ${r.from === s ? 'selected' : ''}>${s === '*' ? '* (any state)' : s}</option>`).join('')}</select>
        <span>When:</span>
        <select data-f="on">${events.map(ev => `<option value="${ev}" ${r.on === ev ? 'selected' : ''}>${ev}</option>`).join('')}</select>
        <span>On:</span>
        <select data-f="part">${parts.map(p => `<option value="${p}" ${(r.part || '') === p ? 'selected' : ''}>${p || '(any part)'}</option>`).join('')}</select>
        <span>Go to:</span>
        <div style="display:flex;gap:4px;">
          <select data-f="to" style="flex:1;">${Object.keys(bp.states || {}).map(s => `<option value="${s}" ${r.to === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
          <button data-del="${idx}" title="Delete rule" style="color:#f87171;background:none;border:none;cursor:pointer;font-size:13px;">×</button>
        </div>
      `;
      row.querySelectorAll('select').forEach(s => {
        s.addEventListener('change', () => {
          const val = s.value;
          if (s.dataset.f === 'part' && !val) delete r.part;
          else r[s.dataset.f] = val;
          if (s.dataset.f === 'group') renderBlueprintPanel();
        });
      });
      row.querySelector('[data-del]').addEventListener('click', () => {
        bp.rules.splice(idx, 1);
        renderBlueprintPanel();
      });
      details.appendChild(row);
    });

    rList.appendChild(details);
  }
}

function wireSidebarResizer() {
  const resizer = document.getElementById('sidebar-resizer');
  const sidebar = document.getElementById('sidebar');
  if (!resizer || !sidebar) return;

  let dragging = false;
  resizer.addEventListener('pointerdown', (e) => {
    dragging = true;
    resizer.setPointerCapture(e.pointerId);
    document.body.style.cursor = 'col-resize';
  });
  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const newWidth = Math.max(240, Math.min(680, window.innerWidth - e.clientX));
    sidebar.style.width = `${newWidth}px`;
    if (typeof resizeCanvas === 'function') resizeCanvas();
  });
  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    document.body.style.cursor = '';
  });
}

function wireBlueprintEditorUI() {
  wireSidebarResizer();

  const pc = document.getElementById('anim-preview-canvas');
  const drawBtn = document.getElementById('btn-bp-draw-hitbox');
  const toggleBtn = document.getElementById('btn-bp-toggle-hitboxes');
  const sel = document.getElementById('bp-entity-select');
  const addRuleBtn = document.getElementById('btn-bp-add-rule');
  const exportBtn = document.getElementById('btn-bp-export');
  const importInput = document.getElementById('input-bp-import');

  if (sel) sel.addEventListener('change', e => {
    bpEditor.entityId = e.target.value;
    renderBlueprintPanel();
    redrawPreviewNow();
  });

  if (drawBtn) drawBtn.addEventListener('click', () => {
    bpEditor.drawMode = !bpEditor.drawMode;
    drawBtn.textContent = bpEditor.drawMode ? 'Cancel Draw' : 'Draw Hitbox';
    drawBtn.classList.toggle('active', bpEditor.drawMode);
  });

  if (toggleBtn) toggleBtn.addEventListener('click', () => {
    bpEditor.showHitboxes = !bpEditor.showHitboxes;
    toggleBtn.textContent = bpEditor.showHitboxes ? '👁️ Hitboxes' : '🚫 Hitboxes';
    redrawPreviewNow();
  });

  if (addRuleBtn) addRuleBtn.addEventListener('click', () => {
    const bp = getActiveBP();
    const firstState = Object.keys(bp.states || {})[0] || 'idle';
    const folder = prompt('Folder name (e.g. Movement, Interacting / Bullying Jester, Physics / Bounce):', 'Interacting / Bullying Jester') || 'General';
    bp.rules.push({ group: folder.trim(), from: '*', on: 'pointerdown', to: firstState });
    renderBlueprintPanel();
  });

  if (exportBtn) exportBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(ENTITY_BLUEPRINTS, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'blueprints.json';
    a.click();
  });

  if (importInput) importInput.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        Object.assign(ENTITY_BLUEPRINTS, JSON.parse(ev.target.result));
        renderBlueprintPanel();
        redrawPreviewNow();
        if (typeof showToast === 'function') showToast('Blueprints imported!');
      } catch (err) {
        if (typeof showToast === 'function') showToast('Invalid blueprint JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  if (pc) {
    pc.addEventListener('pointerdown', e => {
      if (!bpEditor.drawMode) return;
      const r = pc.getBoundingClientRect();
      bpEditor.dragging = true;
      bpEditor.startX = (e.clientX - r.left) * (pc.width / r.width);
      bpEditor.startY = (e.clientY - r.top) * (pc.height / r.height);
      bpEditor.curX = bpEditor.startX;
      bpEditor.curY = bpEditor.startY;
      redrawPreviewNow();
    });

    pc.addEventListener('pointermove', e => {
      if (!bpEditor.drawMode || !bpEditor.dragging) return;
      const r = pc.getBoundingClientRect();
      bpEditor.curX = (e.clientX - r.left) * (pc.width / r.width);
      bpEditor.curY = (e.clientY - r.top) * (pc.height / r.height);
      redrawPreviewNow();
    });

    pc.addEventListener('pointerup', () => {
      if (!bpEditor.drawMode || !bpEditor.dragging) return;
      bpEditor.dragging = false;
      const x1 = Math.min(bpEditor.startX, bpEditor.curX);
      const y1 = Math.min(bpEditor.startY, bpEditor.curY);
      const w = Math.abs(bpEditor.curX - bpEditor.startX);
      const h = Math.abs(bpEditor.curY - bpEditor.startY);
      if (w < 8 || h < 8) { redrawPreviewNow(); return; }

      const name = prompt('Hitbox part name (e.g. head, body, wrist_left):');
      if (!name) { redrawPreviewNow(); return; }
      const s = previewScale(pc);
      const a = previewToAnchor(pc, x1, y1);
      const bp = getActiveBP();
      if (!bp.hitboxes) bp.hitboxes = {};
      bp.hitboxes[name.trim()] = {
        x: a.x,
        y: a.y,
        w: Math.max(1, Math.round(w / s)),
        h: Math.max(1, Math.round(h / s))
      };
      bpEditor.drawMode = false;
      if (drawBtn) {
        drawBtn.textContent = 'Draw Hitbox';
        drawBtn.classList.remove('active');
      }
      renderBlueprintPanel();
      redrawPreviewNow();
    });
  }

  renderBlueprintPanel();
}