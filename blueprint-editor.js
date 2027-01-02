// Customizable pointer triggers & parameters (shared with app.js stop detector)
window.bpCustomEvents = window.bpCustomEvents || ['stop', 'hold_still'];
window.bpTriggerParams = window.bpTriggerParams || { stopMs: 120 };

// blueprint-editor.js — Node-Card Rules, Dynamic States, Object Switcher (+ Object / Spawn) & Existing Animation Editor Sync

const bpEditor = {
  entityId: 'jester',
  drawMode: false,
  showHitboxes: true,
  dragging: false,
  startX: 0, startY: 0,
  curX: 0, curY: 0
};

const NODE_COLOR_PALETTE = [
  '#6366f1', // Indigo
  '#38bdf8', // Sky Blue
  '#22c55e', // Green
  '#eab308', // Yellow
  '#f97316', // Orange
  '#ef4444', // Red
  '#ec4899', // Pink
  '#94a3b8'  // Slate
];

let _dragRuleIdx = null;

function createEmptyAnimBank() {
  const makeAnim = (fps = 8, loopMode = 'loop') => ({
    fps,
    easing: 'linear',
    loopMode,
    easeStart: null,
    easeEnd: null,
    frames: [],
    dirFps: {},
    directions: { N: [], NE: [], E: [], SE: [], S: [], SW: [], W: [], NW: [] }
  });
  return {
    idle: makeAnim(6, 'loop'),
    walk: makeAnim(10, 'loop'),
    action: makeAnim(10, 'once')
  };
}

function getActiveBP() {
  if (!ENTITY_BLUEPRINTS[bpEditor.entityId]) {
    bpEditor.entityId = Object.keys(ENTITY_BLUEPRINTS)[0];
  }
  const bp = ENTITY_BLUEPRINTS[bpEditor.entityId];
  if (bp && !bp.animations) {
    // Attach existing player animations to jester; new objects get their own bank
    bp.animations = (bpEditor.entityId === 'jester' && typeof state !== 'undefined' && state.animations)
      ? state.animations
      : createEmptyAnimBank();
  }
  return bp;
}

// Plug the active blueprint's animation bank into the existing Animation Editor
function syncAnimationEditorToActiveObject() {
  const bp = getActiveBP();
  if (!bp || typeof state === 'undefined') return;

  if (!state._playerAnimationsBackup && state.animations) {
    state._playerAnimationsBackup = state.animations;
  }

  state.animations = bp.animations || state._playerAnimationsBackup || state.animations;

  const stateNames = Object.keys(bp.states || {});
  if (stateNames.length > 0 && !bp.states[state.selectedAnimState]) {
    state.selectedAnimState = stateNames[0];
  }
  if (!state.animations[state.selectedAnimState]) {
    state.animations[state.selectedAnimState || 'idle'] = createEmptyAnimBank().idle;
  }

  syncAnimStateDropdown();
  if (typeof renderAnimStrip === 'function') renderAnimStrip();
  redrawPreviewNow();
}

function getAvailableSimStats() {
  const keys = new Set(['food', 'hygiene', 'authority', 'tension']);
  if (typeof ensureLivingCastleState === 'function') {
    const w = ensureLivingCastleState();
    if (w?.stats) Object.keys(w.stats).forEach(k => keys.add(k));
    if (w?.rooms) {
      Object.entries(w.rooms).forEach(([roomId, r]) => {
        Object.entries(r || {}).forEach(([k, v]) => {
          if (typeof v === 'number') keys.add(`${roomId}.${k}`);
        });
      });
    }
  }
  return Array.from(keys);
}

function createNewObjectBlueprint() {
  const raw = prompt('New object ID (e.g. goblet, candle, rat, chest):');
  if (!raw) return;
  const id = raw.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!id) return;

  if (!ENTITY_BLUEPRINTS[id]) {
    ENTITY_BLUEPRINTS[id] = {
      type: 'prop',
      radius: 11,
      color: '#38bdf8',
      animations: createEmptyAnimBank(),
      hitboxes: {
        body: { x: -12, y: -24, w: 24, h: 24 }
      },
      states: {
        idle: { anim: 'idle', physics: 'grounded' },
        held: { anim: 'idle', physics: 'held_air', params: { moveDeadzone: 16, floorSlamSpeed: 9999 } },
        thrown: { anim: 'idle', physics: 'ballistic', params: { gravity: 650, bounce: 0.45, friction: 0.82 } }
      },
      rules: [
        { name: 'Grab', color: '#38bdf8', group: 'General', from: '*', on: 'pointerdown', to: 'held' },
        { name: 'Drop/Throw', color: '#f97316', group: 'General', from: 'held', on: 'pointerup', to: 'thrown', impulse: 'cursor' },
        { name: 'Land', color: '#22c55e', group: 'General', from: 'thrown', on: 'hit_floor', to: 'idle' }
      ]
    };
  }

  bpEditor.entityId = id;
  syncAnimationEditorToActiveObject();
  renderBlueprintPanel();
  if (typeof showToast === 'function') showToast(`Object "${id}" plugged into Animation Editor`);
}

function spawnActiveObjectToMap() {
  const bp = getActiveBP();
  if (!bp || typeof createEntity !== 'function' || typeof ensureEntitiesState !== 'function') return;
  ensureEntitiesState();

  const id = bpEditor.entityId;
  const world = (typeof ensureLivingCastleState === 'function') ? ensureLivingCastleState() : null;
  const room = bp.simRoom || 'throne_hall';
  const marker = world?.markers?.[room];
  const baseX = marker ? marker.x : (state.spawn?.x ?? 0) + 36;
  const baseY = marker ? marker.y : (state.spawn?.y ?? 0) + 12;

  const ent = createEntity({
    id: `${id}_${Date.now().toString(36).slice(-4)}`,
    type: id === 'jester' ? 'jester' : (id === 'ball' ? 'ball' : 'prop'),
    blueprintId: id,
    simId: id === 'jester' ? null : id,
    x: baseX,
    y: baseY,
    z: 8,
    radius: bp.radius || 11,
    color: bp.color || '#38bdf8',
    animState: bp.states?.idle?.anim || 'idle'
  });

  state.entities.push(ent);
  if (typeof saveEntitiesState === 'function') saveEntitiesState();
  if (typeof showToast === 'function') showToast(`Spawned "${id}"`);
}

function syncAnimStateDropdown() {
  const sel = document.getElementById('anim-state-select');
  if (!sel) return;
  const bp = getActiveBP();
  const current = state.selectedAnimState || sel.value || 'idle';

  const groups = {
    'Basic': new Set(['idle', 'walk', 'action']),
    'Dragging & Air': new Set(['wristDrag', 'suspend', 'suspendSettle', 'dragUp', 'dragDown', 'dragLeft', 'dragRight', 'dragDownLeft', 'dragDownRight']),
    'Throws & Falls': new Set(['throw', 'letGo', 'faceFlat', 'floorSettle']),
    'Other': new Set()
  };

  for (const [stName, def] of Object.entries(bp?.states || {})) {
    const name = def.anim || stName;
    if (!Object.values(groups).some(s => s.has(name))) groups['Other'].add(name);
  }
  for (const animKey of Object.keys(state.animations || {})) {
    if (!Object.values(groups).some(s => s.has(animKey))) groups['Other'].add(animKey);
  }

  sel.innerHTML = Object.entries(groups)
    .filter(([, set]) => set.size > 0)
    .map(([label, set]) =>
      `<optgroup label="📁 ${label}">` +
      Array.from(set).map(name => `<option value="${name}" ${name === current ? 'selected' : ''}>${name}</option>`).join('') +
      `</optgroup>`
    ).join('');
}

function getBaseSpriteDims() {
  const anim = state.animations?.[state.selectedAnimState];
  const frames = (typeof getAnimFrames === 'function') ? getAnimFrames(anim, state.selectedAnimDir) : [];
  const img = frames[animPreview?.currentFrameIdx || 0]?.img || state.player?.sprite;
  return {
    w: img?.naturalWidth || img?.width || 64,
    h: img?.naturalHeight || img?.height || 64
  };
}

function previewScale(pc) {
  const dims = getBaseSpriteDims();
  return Math.min(pc.width / dims.w, pc.height / dims.h);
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
  const anim = state.animations?.[state.selectedAnimState];
  const frames = (typeof getAnimFrames === 'function') ? getAnimFrames(anim, state.selectedAnimDir) : [];
  const img = frames[animPreview?.currentFrameIdx || 0]?.img || null;
  if (typeof renderAnimPreviewCanvas === 'function') renderAnimPreviewCanvas(img);
}

function addBlueprintState() {
  const bp = getActiveBP();
  if (!bp) return;
  const raw = prompt('New state name (e.g. dragUp, dragLeft, wristDrag, faceFlat):');
  if (!raw) return;
  const name = raw.trim().replace(/\s+/g, '_');
  if (!name) return;

  if (!bp.states) bp.states = {};
  if (!bp.states[name]) {
    bp.states[name] = { anim: name, physics: 'held_air' };
  }

  if (state.animations && !state.animations[name]) {
    state.animations[name] = {
      fps: 8,
      easing: 'linear',
      loopMode: 'loop',
      easeStart: null,
      easeEnd: null,
      frames: [],
      dirFps: {},
      directions: { N: [], NE: [], E: [], SE: [], S: [], SW: [], W: [], NW: [] }
    };
  }

  state.selectedAnimState = name;
  renderBlueprintPanel();
  if (typeof renderAnimStrip === 'function') renderAnimStrip();
  if (typeof showToast === 'function') showToast(`Added state "${name}"!`);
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

    // Compact inline actions right beside the entity selector (no extra card box)
    let actionRow = document.getElementById('bp-object-actions');
    if (!actionRow) {
      actionRow = document.createElement('div');
      actionRow.id = 'bp-object-actions';
      actionRow.style.cssText = 'display:flex;gap:6px;margin-top:6px;';
      actionRow.innerHTML =
        '<button id="btn-bp-new-object" type="button" class="btn btn-solid" style="padding:3px 8px;font-size:10.5px;">+ Object</button>' +
        '<button id="btn-bp-spawn-object" type="button" class="btn" style="padding:3px 8px;font-size:10.5px;">Spawn</button>';
      sel.parentElement?.appendChild(actionRow);
      actionRow.querySelector('#btn-bp-new-object')?.addEventListener('click', createNewObjectBlueprint);
      actionRow.querySelector('#btn-bp-spawn-object')?.addEventListener('click', spawnActiveObjectToMap);
    }
  }

  const hbList = document.getElementById('bp-hitbox-list');
  if (hbList) {
    const entries = Object.entries(bp.hitboxes || {});
    hbList.innerHTML = entries.length === 0
      ? '<span style="color:#94a3b8;font-size:11px;">No hitboxes yet.</span>'
      : entries.map(([name]) =>
          `<span style="display:inline-flex;align-items:center;gap:4px;margin:0 6px 6px 0;padding:3px 8px;background:#1e293b;border:1px solid #475569;border-radius:6px;color:#e2e8f0;font-size:11px;font-weight:600;">
            ${name} <button data-del-hb="${name}" title="Delete hitbox ${name}" style="background:none;border:none;color:#f87171;cursor:pointer;font-size:13px;line-height:1;">×</button>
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

  let stBar = document.getElementById('bp-states-bar');
  if (!stBar) {
    stBar = document.createElement('div');
    stBar.id = 'bp-states-bar';
    rList.parentElement.insertBefore(stBar, rList);
  }
  stBar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;padding:2px 0;background:transparent;border:none;';

  const stNames = Object.keys(bp.states || {});
  stBar.innerHTML =
    `<span style="font-size:10.5px;color:#f8fafc;font-weight:800;letter-spacing:0.5px;margin-right:4px;">STATES:</span>` +
    stNames.map(st =>
      `<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;background:#1e293b;border:1px solid rgba(148,163,184,0.35);color:#f8fafc;border-radius:6px;font-size:11px;font-weight:600;">
        ${st} ${st === 'idle' ? '' : `<button data-del-st="${st}" title="Delete state ${st}" style="background:none;border:none;color:#f87171;cursor:pointer;font-size:13px;line-height:1;">×</button>`}
      </span>`
    ).join('') +
    `<button id="btn-bp-add-state" class="btn btn-solid" style="padding:3px 9px;font-size:11px;font-weight:700;margin-left:auto;border:1px solid #818cf8;border-radius:6px;">+ State</button>`;

  stBar.querySelector('#btn-bp-add-state')?.addEventListener('click', addBlueprintState);
  stBar.querySelectorAll('[data-del-st]').forEach(btn => {
    btn.addEventListener('click', () => {
      const st = btn.dataset.delSt;
      if (st === 'idle') return;
      delete bp.states[st];
      renderBlueprintPanel();
    });
  });

  let trBar = document.getElementById('bp-triggers-bar');
  if (!trBar) {
    trBar = document.createElement('div');
    trBar.id = 'bp-triggers-bar';
    rList.parentElement.insertBefore(trBar, rList);
  }
  trBar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:8px;padding:4px 0;background:transparent;border:none;font-size:10px;';
  const tp = window.bpTriggerParams || { stopMs: 120, speedThresh: 2 };
  trBar.innerHTML =
    '<span style="color:#fde047;font-weight:800;letter-spacing:0.4px;">STOP TIMER:</span>' +
    '<label style="display:inline-flex;align-items:center;gap:4px;color:#cbd5e1;">stopMs <input id="bp-p-stopms" type="number" min="20" max="2000" step="10" value="' + tp.stopMs + '" style="width:58px;padding:2px 5px;font-size:10.5px;" /></label>';

  trBar.querySelector('#bp-p-stopms')?.addEventListener('input', (e) => {
    window.bpTriggerParams.stopMs = Math.max(20, Number(e.target.value) || 120);
  });

  const statKeys = getAvailableSimStats();
  const states = ['*', ...Object.keys(bp.states || {})];
  const parts = ['', ...Object.keys(bp.hitboxes || {})];
  const events = [
    'switch', 'pointerdown', 'pointerup', 'click', 'double_click',
    'drag', 'drag_start', 'drag_stop', 'stop', 'hold_still',
    'drag_up', 'drag_down', 'drag_left', 'drag_right',
    'drag_up_left', 'drag_up_right', 'drag_down_left', 'drag_down_right',
    'flick_up', 'flick_down', 'flick_left', 'flick_right',
    'lift_above', 'slam_floor', 'hit_floor', 'perch_snap',
    'near_marker', 'stat_above', 'sim_tick',
    'hover', 'hover_out'
  ];
  const defaultFolders = ['BULLYING', 'Movement', 'Physics / Bounce', 'Living Castle', 'General'];
  const selectStyle = 'width:100%;background:#000000;color:#f8fafc;border:1px solid rgba(148,163,184,0.35);border-radius:6px;padding:3px 6px;font-size:11px;font-weight:600;outline:none;';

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
    details.style.cssText = 'border:none;padding:0;background:transparent;margin-bottom:10px;';

    const summary = document.createElement('summary');
    summary.style.cssText = 'cursor:pointer;font-weight:800;color:#f8fafc;font-size:12px;letter-spacing:0.4px;padding:4px 0 6px 0;border-bottom:1px solid rgba(148,163,184,0.16);margin-bottom:10px;';
    summary.textContent = `📁 ${folderName} (${items.length})`;
    details.appendChild(summary);

    const cardWrap = document.createElement('div');
    cardWrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';

    items.forEach(({ rule: r, idx }) => {
      const nodeColor = r.color || '#6366f1';
      const fx = r.simEffect || { type: 'none', stat: statKeys[0] || 'tension', value: 10, room: 'kitchen', actor: 'jester', text: '' };
      const curStat = fx.stat || statKeys[0] || 'tension';
      const statOptions = [
        ...statKeys.map(k => `<option value="${k}" ${curStat === k ? 'selected' : ''}>${k}</option>`),
        `<option value="__CUSTOM_STAT__">+ Custom...</option>`
      ].join('');

      const node = document.createElement('div');
      node.draggable = true;
      node.dataset.ruleIdx = idx;
      node.style.cssText =
        `display:flex;flex-direction:column;gap:6px;background:${nodeColor}22;` +
        `border:1px solid ${nodeColor}88;border-left:4px solid ${nodeColor};` +
        `border-radius:12px;padding:10px;font-size:10.5px;cursor:grab;` +
        `box-shadow:0 3px 10px ${nodeColor}33;`;

      node.addEventListener('dragstart', e => {
        if (e.target.closest('select, input, button')) { e.preventDefault(); return; }
        _dragRuleIdx = idx;
        node.style.opacity = '0.45';
        e.dataTransfer.effectAllowed = 'move';
      });
      node.addEventListener('dragend', () => {
        node.style.opacity = '1';
        node.style.borderTopColor = nodeColor;
        _dragRuleIdx = null;
      });
      node.addEventListener('dragover', e => {
        e.preventDefault();
        node.style.borderTopColor = '#38bdf8';
      });
      node.addEventListener('dragleave', () => {
        node.style.borderTopColor = nodeColor;
      });
      node.addEventListener('drop', e => {
        e.preventDefault();
        if (_dragRuleIdx === null || _dragRuleIdx === idx) return;
        const [moved] = bp.rules.splice(_dragRuleIdx, 1);
        bp.rules.splice(idx, 0, moved);
        _dragRuleIdx = null;
        renderBlueprintPanel();
      });

      const nodeLabel = (r.name || '').replace(/"/g, '&quot;');
      const swatches = NODE_COLOR_PALETTE.map(c =>
        `<button type="button" data-color="${c}" title="Set node color"
          style="width:13px;height:13px;border-radius:50%;background:${c};border:${c === nodeColor ? '2px solid #ffffff' : '1px solid #1e293b'};cursor:pointer;padding:0;"></button>`
      ).join('');

      const keepAnimChecked = r.keepAnim ? 'checked' : '';
      node.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;">
          <span title="Drag to reorder" style="cursor:grab;font-size:13px;color:#cbd5e1;">⋮⋮</span>
          <span style="background:${nodeColor};color:#000;padding:1px 6px;border-radius:4px;font-weight:800;font-size:10px;">#${idx + 1}</span>
          <input data-f="name" type="text" value="${nodeLabel}" placeholder="Node name..."
            style="flex:1;background:#000000;color:#ffffff;border:1px solid rgba(148,163,184,0.35);border-radius:6px;padding:3px 6px;font-size:11px;font-weight:700;outline:none;" />
          <button data-del="${idx}" title="Delete rule" style="color:#f87171;background:none;border:none;cursor:pointer;font-size:16px;line-height:1;">×</button>
        </div>

        <div style="display:flex;align-items:center;gap:6px;">
          <span style="color:#cbd5e1;font-size:9px;font-weight:700;">COLOR</span>
          <div style="display:flex;gap:5px;align-items:center;">${swatches}</div>
        </div>

        <div style="display:flex;align-items:center;gap:5px;">
          <span style="color:#cbd5e1;font-size:9.5px;min-width:36px;font-weight:700;">Folder</span>
          <select data-f="group" style="${selectStyle}">
            ${allFolderNames.map(f => `<option value="${f}" style="background:#000;color:#fff;" ${(r.group || 'General') === f ? 'selected' : ''}>${f}</option>`).join('')}<option value="__NEW_FOLDER__" style="background:#1e293b;color:#fde047;">+ New Folder...</option>
          </select>
        </div>

        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
          <div style="flex:1;min-width:72px;">
            <div style="font-size:9px;color:#e2e8f0;font-weight:700;margin-bottom:2px;">FROM</div>
            <select data-f="from" style="${selectStyle}">
              ${states.map(s => `<option value="${s}" style="background:#000;color:#fff;" ${r.from === s ? 'selected' : ''}>${s === '*' ? '* (any)' : s}</option>`).join('')}
            </select>
          </div>
          <span style="color:${nodeColor};font-weight:800;margin-top:13px;">──▶</span>
          <div style="flex:1;min-width:72px;">
            <div style="font-size:9px;color:#e2e8f0;font-weight:700;margin-bottom:2px;">GO TO</div>
            <select data-f="to" style="${selectStyle}">
              ${Object.keys(bp.states || {}).map(s => `<option value="${s}" style="background:#000;color:#fff;" ${r.to === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
        </div>

        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <div style="flex:1;min-width:84px;">
            <div style="font-size:9px;color:#e2e8f0;font-weight:700;margin-bottom:2px;">WHEN</div>
            <select data-f="on" style="${selectStyle}">
              ${events.map(ev => `<option value="${ev}" style="background:#000;color:#fff;" ${r.on === ev ? 'selected' : ''}>${ev}</option>`).join('')}
            </select>
          </div>
          <div style="flex:1;min-width:84px;">
            <div style="font-size:9px;color:#e2e8f0;font-weight:700;margin-bottom:2px;">ON PART</div>
            <select data-f="part" style="${selectStyle}">
              ${parts.map(p => `<option value="${p}" style="background:#000;color:#fff;" ${(r.part || '') === p ? 'selected' : ''}>${p || '(any)'}</option>`).join('')}
            </select>
          </div>
        </div>

        <label style="display:flex;align-items:center;gap:5px;color:#fde047;font-size:10px;font-weight:700;cursor:pointer;">
          <input type="checkbox" data-f="keepAnim" ${keepAnimChecked} style="width:auto;accent-color:#fde047;" />
          Keep Anim (switch state silently, no replay)
        </label>

        <div style="border-top:1px dashed rgba(148,163,184,0.25);padding-top:6px;display:flex;flex-direction:column;gap:4px;">
          <div style="display:flex;gap:4px;align-items:center;">
            <span style="color:#c084fc;font-size:9px;font-weight:800;">⚡ SIM</span>
            <select data-fx="type" style="${selectStyle}flex:1;">
              ${['none', 'add_stat', 'set_stat', 'move_room', 'rumour', 'chronicle'].map(t =>
                `<option value="${t}" ${fx.type === t ? 'selected' : ''}>${t}</option>`
              ).join('')}
            </select>
            <select data-fx="stat" style="${selectStyle}flex:1;min-width:86px;">${statOptions}</select>
            <input data-fx="value" type="number" value="${fx.value ?? 10}"
              style="width:52px;background:#000;color:#f8fafc;border:1px solid rgba(148,163,184,0.35);border-radius:6px;padding:2px 5px;font-size:10px;" />
          </div>
          <input data-fx="text" type="text" value="${(fx.text || '').replace(/"/g, '&quot;')}" placeholder="Chronicle text (optional)..."
            style="width:100%;background:#000;color:#e2e8f0;border:1px solid rgba(148,163,184,0.25);border-radius:6px;padding:2px 6px;font-size:10px;" />
        </div>
      `;

      node.querySelectorAll('[data-color]').forEach(btn => {
        btn.addEventListener('click', () => {
          r.color = btn.dataset.color;
          renderBlueprintPanel();
        });
      });

      node.querySelectorAll('select, input, button').forEach(el => {
        el.addEventListener('pointerdown', e => e.stopPropagation());
        el.addEventListener('mousedown', e => e.stopPropagation());
        el.addEventListener('click', e => e.stopPropagation());
      });

      const nameInput = node.querySelector('input[data-f="name"]');
      if (nameInput) {
        nameInput.addEventListener('input', () => {
          r.name = nameInput.value;
          if (typeof window.renderBPGraphIfOpen === 'function') window.renderBPGraphIfOpen();
        });
      }

      const keepCb = node.querySelector('input[data-f="keepAnim"]');
      if (keepCb) {
        keepCb.addEventListener('change', () => {
          if (keepCb.checked) r.keepAnim = true;
          else delete r.keepAnim;
        });
      }

      node.querySelectorAll('select[data-f]').forEach(s => {
        s.addEventListener('change', () => {
          const val = s.value;
          if (s.dataset.f === 'group' && val === '__NEW_FOLDER__') {
            const name = prompt('New folder name:');
            if (name && name.trim()) r.group = name.trim();
            renderBlueprintPanel();
            return;
          }
          if (s.dataset.f === 'part' && !val) delete r.part;
          else r[s.dataset.f] = val;
          if (s.dataset.f === 'group') renderBlueprintPanel();
          if (typeof window.renderBPGraphIfOpen === 'function') window.renderBPGraphIfOpen();
        });
      });

      const ensureFx = () => {
        if (!r.simEffect) r.simEffect = { type: 'none', stat: curStat, value: 10, room: 'kitchen', actor: 'jester', text: '' };
        return r.simEffect;
      };
      node.querySelector('select[data-fx="type"]')?.addEventListener('change', e => {
        ensureFx().type = e.target.value;
        if (typeof window.renderBPGraphIfOpen === 'function') window.renderBPGraphIfOpen();
      });

      const statSel = node.querySelector('select[data-fx="stat"]');
      statSel?.addEventListener('change', e => {
        const eff = ensureFx();
        if (e.target.value === '__CUSTOM_STAT__') {
          const name = prompt('Stat key (e.g. morale, gold, kitchen.rats):');
          if (!name || !name.trim()) {
            e.target.value = eff.stat || curStat;
            return;
          }
          const clean = name.trim();
          if (typeof addSimStat === 'function' && !clean.includes('.')) {
            addSimStat(clean, 50);
          }
          eff.stat = clean;
          renderBlueprintPanel();
          return;
        }
        eff.stat = e.target.value;
        if (eff.type === 'move_room') eff.room = e.target.value;
        if (typeof window.renderBPGraphIfOpen === 'function') window.renderBPGraphIfOpen();
      });

      node.querySelector('input[data-fx="value"]')?.addEventListener('input', e => {
        ensureFx().value = Number(e.target.value) || 0;
      });
      node.querySelector('input[data-fx="text"]')?.addEventListener('input', e => {
        ensureFx().text = e.target.value;
      });

      node.querySelector('[data-del]').addEventListener('click', () => {
        bp.rules.splice(idx, 1);
        renderBlueprintPanel();
      });

      cardWrap.appendChild(node);
    });

    details.appendChild(cardWrap);
    rList.appendChild(details);
  }
  if (typeof window.renderBPGraphIfOpen === 'function') window.renderBPGraphIfOpen();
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
    syncAnimationEditorToActiveObject();
    renderBlueprintPanel();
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
    const folder = prompt('Folder name (e.g. BULLYING, Movement, Living Castle):', 'BULLYING') || 'General';
    const statKeys = getAvailableSimStats();
    bp.rules.push({
      name: 'New Rule',
      color: '#6366f1',
      group: folder.trim(),
      from: '*',
      on: 'pointerdown',
      to: firstState,
      simEffect: { type: 'none', stat: statKeys[0] || 'tension', value: 10, room: 'kitchen', actor: 'jester', text: '' }
    });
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
        syncAnimationEditorToActiveObject();
        renderBlueprintPanel();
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