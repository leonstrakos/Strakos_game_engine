// app.js — Main editor loop, pointer/keyboard events, UI wiring, speed presets, cache clear, and JSON Import/Export

const HINTS = {
  pan: 'Drag to pan • Scroll to zoom • Shortcuts: W=Walk, S=Block, E=Erase Tile, T=Test',
  cam_preview: 'Camera Preview: Drag anywhere to move the blue in-game camera frame',
  move_image: 'Mode B (Fit Image): Drag active image to align with grid • Arrows nudge 1px (Shift = 10px)',
  grid_3pt: 'Mode A (3-Point Grid): Click 3 corners of 1 floor tile → 1) Origin  2) Axis-X  3) Axis-Y',
  grid_line: 'Mode C (Line Grid): Click 2 dots for a COLUMN (X-axis), then 2 dots for a ROW (Y-axis)',
  grid_vertices: 'Mode D (Vertices): Drag dots • Shift+Click toggles • Shift+Drag marquee selects multiple',
  tile_walk: 'Walk Tool (W): Click/drag inside the grid to paint Walkable (Green) tiles',
  tile_block: 'Block Tool (S): Click/drag inside the grid to paint Blocked (Red) tiles',
  tile_erase: 'Erase Tool (E): Click/drag inside the grid to erase tile markings',
  wall_line: 'Click vertices to draw a polyline wall • Double-click or Enter to finish',
  wall_poly: 'Click around a table/pillar to draw a CLOSED obstacle • Click green start dot or Enter to close',
  wall_erase: 'Wall Eraser: Click or drag near any wall line or obstacle polygon to delete it',
  set_spawn: 'Spawn Tool: Click a safe floor tile to set the Player Spawn/Respawn point',
  mask_behind: 'Hard pixel-perfect brush (0 feather default) — paint pixels that cover the player',
  mask_erase: 'Erase mask pixels',
  ysort: 'Step 1/3: Click LEFT base/feet point of the object on the floor',
  play: 'Playtest Mode (T to exit): WASD / Arrows (Hold Shift to Run) or Click-to-Move'
};

function clearEditorCache() {
  localStorage.removeItem(AUTOSAVE_KEY);
  state.animations = createDefaultAnimations();
  if (typeof renderAnimStrip === 'function') renderAnimStrip();
  if (typeof showToast === 'function') showToast('Cache cleared! Reloading...');
  setTimeout(() => {
    window.location.href = window.location.pathname + '?v=' + Date.now();
  }, 350);
}

function syncPlayerSpeedUI() {
  const walkEl = document.getElementById('player-walk-speed');
  const walkVal = document.getElementById('player-walk-speed-val');
  const runEl = document.getElementById('player-run-speed');
  const runVal = document.getElementById('player-run-speed-val');
  const activeEl = document.getElementById('player-speed');
  const modeWalk = document.getElementById('btn-mode-walk');
  const modeRun = document.getElementById('btn-mode-run');

  if (walkEl) walkEl.value = state.player.walkSpeed;
  if (walkVal) walkVal.textContent = `${state.player.walkSpeed} px/s`;
  if (runEl) runEl.value = state.player.runSpeed;
  if (runVal) runVal.textContent = `${state.player.runSpeed} px/s`;
  if (activeEl) activeEl.value = state.player.speed;
  if (modeWalk) modeWalk.classList.toggle('active', state.player.moveMode === 'walk');
  if (modeRun) modeRun.classList.toggle('active', state.player.moveMode === 'run');
}

function setMoveMode(mode) {
  state.player.moveMode = mode === 'run' ? 'run' : 'walk';
  state.player.speed = state.player.moveMode === 'run' ? state.player.runSpeed : state.player.walkSpeed;
  syncPlayerSpeedUI();
}

function injectSpeedAndCacheUI() {
  // Inject Clear Cache button in toolbar if missing
  const toolbar = document.getElementById('toolbar-tools');
  if (toolbar && !document.getElementById('btn-clear-cache')) {
    const btn = document.createElement('button');
    btn.id = 'btn-clear-cache';
    btn.className = 'btn btn-danger';
    btn.title = 'Clear autosaved cache & reload fresh files';
    btn.textContent = '🗑️ Clear Cache';
    btn.style.marginLeft = '6px';
    btn.addEventListener('click', clearEditorCache);
    toolbar.appendChild(btn);
  }

  // Inject Walk / Run speed sliders right next to #player-speed if missing
  const speedInput = document.getElementById('player-speed');
  if (speedInput && !document.getElementById('player-walk-speed')) {
    const panel = document.createElement('div');
    panel.id = 'player-speed-presets';
    panel.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin-top:6px;padding:6px;background:rgba(15,23,42,0.6);border:1px solid #334155;border-radius:6px;font-size:11px;';
    panel.innerHTML = `
      <div style="display:flex;gap:4px;">
        <button id="btn-mode-walk" class="btn active" type="button" style="flex:1;padding:3px 6px;">🚶 Walk</button>
        <button id="btn-mode-run" class="btn" type="button" style="flex:1;padding:3px 6px;">🏃 Run</button>
      </div>
      <label style="display:flex;justify-content:space-between;align-items:center;">
        <span>Walk Speed</span>
        <span id="player-walk-speed-val">${state.player.walkSpeed} px/s</span>
      </label>
      <input id="player-walk-speed" type="range" min="40" max="600" step="10" value="${state.player.walkSpeed}" />
      <label style="display:flex;justify-content:space-between;align-items:center;">
        <span>Run Speed</span>
        <span id="player-run-speed-val">${state.player.runSpeed} px/s</span>
      </label>
      <input id="player-run-speed" type="range" min="80" max="900" step="10" value="${state.player.runSpeed}" />
      <span style="color:#94a3b8;font-size:10px;">Hold Shift in Playtest to temporarily Run.</span>
    `;
    const parent = speedInput.closest('div') || speedInput.parentElement;
    if (parent && parent.parentElement) {
      parent.parentElement.insertBefore(panel, parent.nextSibling);
    }

    document.getElementById('btn-mode-walk').addEventListener('click', () => setMoveMode('walk'));
    document.getElementById('btn-mode-run').addEventListener('click', () => setMoveMode('run'));
    document.getElementById('player-walk-speed').addEventListener('input', e => {
      state.player.walkSpeed = Number(e.target.value) || 240;
      if (state.player.moveMode === 'walk') state.player.speed = state.player.walkSpeed;
      syncPlayerSpeedUI();
    });
    document.getElementById('player-run-speed').addEventListener('input', e => {
      state.player.runSpeed = Number(e.target.value) || 420;
      if (state.player.moveMode === 'run') state.player.speed = state.player.runSpeed;
      syncPlayerSpeedUI();
    });
    document.getElementById('player-walk-speed').addEventListener('change', () => pushHistory());
    document.getElementById('player-run-speed').addEventListener('change', () => pushHistory());
  }
  syncPlayerSpeedUI();
}

function setTool(tool) {
  if (tool !== 'wall_line' && tool !== 'wall_poly') cancelActivePoly();
  if (tool !== 'grid_3pt') state.gridPts = [];
  if (tool !== 'grid_line') state.lineGridPts = [];
  if (tool !== 'grid_vertices') { state.selectedVertices.clear(); state.marquee = null; }
  if (tool !== 'ysort') state.ysortDraft.step = 0;

  if (tool === 'play') {
    state.player.x = state.spawn.x;
    state.player.y = state.spawn.y;
    state.player.targetX = null;
    state.player.targetY = null;
    state.player.animTime = 0;
  }

  state.tool = tool;
  document.querySelectorAll('#toolbar-tools .btn').forEach(b => {
    b.classList.remove('active', 'play-active');
    if (b.dataset.tool === tool) b.classList.add(tool === 'play' ? 'play-active' : 'active');
  });
  document.getElementById('stat-tool').textContent = tool;
  document.getElementById('tool-hint').textContent = HINTS[tool] || '';
  document.getElementById('play-bar').style.display = tool === 'play' ? 'flex' : 'none';
  updateActionBar();
}

function updateActionBar() {
  const bar = document.getElementById('action-bar');
  const txt = document.getElementById('action-bar-text');
  if (state.activePoly) {
    bar.style.display = 'flex';
    txt.textContent = state.tool === 'wall_poly' ? 'Drawing Closed Obstacle...' : 'Drawing Line Wall...';
  } else if (state.tool === 'grid_3pt') {
    bar.style.display = 'flex';
    txt.textContent = `3-Point Grid (${state.gridPts.length}/3 points)`;
  } else if (state.tool === 'grid_line') {
    bar.style.display = 'flex';
    txt.textContent = `Line Grid (${state.lineGridPts.length}/4 dots — ${state.lineGridPts.length < 2 ? 'Column X' : 'Row Y'})`;
  } else if (state.tool === 'ysort' && state.ysortDraft.step > 0) {
    bar.style.display = 'flex';
    txt.textContent = `Y-Sort Step ${state.ysortDraft.step}/3`;
  } else {
    bar.style.display = 'none';
  }
}

function finishActivePoly() {
  if (!state.activePoly) return;
  if (state.tool === 'wall_poly' && state.activePoly.length >= 3) {
    state.obstacles.push(state.activePoly);
    pushHistory();
    showToast('Closed obstacle saved');
  } else if (state.tool === 'wall_line' && state.activePoly.length >= 2) {
    state.walls.push(state.activePoly);
    pushHistory();
    showToast('Line wall saved');
  }
  state.activePoly = null;
  updateActionBar();
  updateStats();
}

function cancelActivePoly() {
  state.activePoly = null;
  updateActionBar();
}

function syncSpawnUI() {
  document.getElementById('spawn-coords').value = `${Math.round(state.spawn.x)}, ${Math.round(state.spawn.y)}`;
}

function syncGridUI() {
  document.getElementById('grid-w').value = Math.round(state.grid.w);
  document.getElementById('grid-h').value = Math.round(state.grid.h);
  document.getElementById('grid-ox').value = Math.round(state.grid.ox);
  document.getElementById('grid-oy').value = Math.round(state.grid.oy);
  document.getElementById('grid-cols').value = state.grid.cols;
  document.getElementById('grid-rows').value = state.grid.rows;
  document.getElementById('grid-opacity').value = state.grid.opacity;
  document.getElementById('grid-op-val').textContent = `${Math.round(state.grid.opacity * 100)}%`;
  document.getElementById('grid-basis-info').textContent =
    state.grid.mode === 'custom3pt' || state.grid.mode === 'line2'
      ? `${state.grid.mode === 'line2' ? 'Line Grid' : 'Custom 3-Pt'} | u(${Math.round(state.grid.ux)},${Math.round(state.grid.uy)}) v(${Math.round(state.grid.vx)},${Math.round(state.grid.vy)})`
      : `Standard 2:1 (${Math.round(state.grid.w)}×${Math.round(state.grid.h)})`;
}

function updateStats() {
  document.getElementById('stat-tiles').textContent = state.tiles.size;
  document.getElementById('stat-walls').textContent = state.walls.length;
  document.getElementById('stat-polys').textContent = state.obstacles.length;
  document.getElementById('stat-ysort').textContent = state.ysortZones.length;
}

function renderLayerList() {
  const list = document.getElementById('layer-list');
  if (state.images.length === 0) {
    list.innerHTML = `<div class="empty-msg">No images loaded. Add PNG/JPG/WebP layers to stitch rooms together.</div>`;
    document.getElementById('selected-img-props').style.display = 'none';
    return;
  }
  list.innerHTML = '';
  state.images.forEach((item, idx) => {
    const el = document.createElement('div');
    el.className = `layer-item ${item.id === state.selectedImageId ? 'sel' : ''}`;
    el.innerHTML = `
      <button class="btn" data-act="vis" style="padding:1px 4px">${item.visible ? '👁️' : '🚫'}</button>
      <span class="layer-name">${item.name}</span>
      <button class="btn" data-act="up" style="padding:1px 3px" title="Back">↑</button>
      <button class="btn" data-act="dn" style="padding:1px 3px" title="Front">↓</button>
      <button class="btn btn-danger" data-act="del" style="padding:1px 4px">✕</button>
    `;
    el.addEventListener('click', (e) => {
      const act = e.target.dataset.act;
      if (act === 'vis') { item.visible = !item.visible; pushHistory(); renderLayerList(); return; }
      if (act === 'up' && idx > 0) { [state.images[idx - 1], state.images[idx]] = [state.images[idx], state.images[idx - 1]]; pushHistory(); renderLayerList(); return; }
      if (act === 'dn' && idx < state.images.length - 1) { [state.images[idx + 1], state.images[idx]] = [state.images[idx], state.images[idx + 1]]; pushHistory(); renderLayerList(); return; }
      if (act === 'del') {
        state.images.splice(idx, 1);
        if (state.selectedImageId === item.id) state.selectedImageId = state.images[0]?.id || null;
        pushHistory(); renderLayerList(); syncImagePropsUI(); return;
      }
      state.selectedImageId = item.id;
      renderLayerList(); syncImagePropsUI();
    });
    list.appendChild(el);
  });
  syncImagePropsUI();
}

function syncImagePropsUI() {
  const sel = getSelectedImage();
  const box = document.getElementById('selected-img-props');
  if (!sel) { box.style.display = 'none'; return; }
  box.style.display = 'flex';
  document.getElementById('img-x').value = Math.round(sel.x);
  document.getElementById('img-y').value = Math.round(sel.y);
  document.getElementById('img-scale').value = sel.scale.toFixed(2);
  document.getElementById('img-scale-slider').value = sel.scale;
  document.getElementById('img-scale-val').textContent = `${sel.scale.toFixed(2)}x`;
  document.getElementById('img-opacity').value = sel.opacity;
  document.getElementById('img-op-val').textContent = `${Math.round(sel.opacity * 100)}%`;
}

function renderYSortList() {
  const list = document.getElementById('ysort-list');
  if (state.ysortZones.length === 0) {
    list.innerHTML = `<div class="empty-msg">No Y-Sort zones yet.</div>`;
    return;
  }
  list.innerHTML = '';
  state.ysortZones.forEach((z, idx) => {
    const el = document.createElement('div');
    el.className = 'layer-item';
    el.innerHTML = `<span style="color:#38bdf8">📏</span><span class="layer-name">${z.name}</span><button class="btn btn-danger" style="padding:1px 4px">✕</button>`;
    el.querySelector('button').addEventListener('click', () => {
      state.ysortZones.splice(idx, 1);
      pushHistory(); renderYSortList(); updateStats();
    });
    list.appendChild(el);
  });
}

function updatePointer(e) {
  const rect = canvas.getBoundingClientRect();
  state.pointer.sx = e.clientX - rect.left;
  state.pointer.sy = e.clientY - rect.top;
  const w = screenToWorld(state.pointer.sx, state.pointer.sy);
  state.pointer.wx = w.x;
  state.pointer.wy = w.y;
  const t = worldToTile(w.x, w.y);
  document.getElementById('stat-world').textContent = `${Math.round(w.x)}, ${Math.round(w.y)}`;
  document.getElementById('stat-tile').textContent = `${t.tx}, ${t.ty}`;
}

function paintTileAt(wx, wy, mode) {
  const { tx, ty, inBounds } = worldToTile(wx, wy);
  if (!inBounds) return;
  const key = `${tx},${ty}`;
  if (mode === 'erase') {
    if (state.tiles.has(key)) { state.tiles.delete(key); state.strokeDirty = true; }
  } else if (state.tiles.get(key) !== mode) {
    state.tiles.set(key, mode); state.strokeDirty = true;
  }
  updateStats();
}

// Main Loop
let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  updateAnimPreview(dt);

  if (state.tool === 'play') {
    state.player.animTime += dt;
    let dx = 0, dy = 0;
    if (state.keys.has('w') || state.keys.has('arrowup')) dy -= 1;
    if (state.keys.has('s') || state.keys.has('arrowdown')) dy += 1;
    if (state.keys.has('a') || state.keys.has('arrowleft')) dx -= 1;
    if (state.keys.has('d') || state.keys.has('arrowright')) dx += 1;

    if (dx !== 0 || dy !== 0) {
      state.player.targetX = null; state.player.targetY = null;
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
    } else if (state.player.targetX !== null) {
      const tx = state.player.targetX - state.player.x;
      const ty = state.player.targetY - state.player.y;
      const dist = Math.hypot(tx, ty);
      if (dist < 4) { state.player.targetX = null; state.player.targetY = null; }
      else { dx = tx / dist; dy = ty / dist; }
    }

    if (dx !== 0 || dy !== 0) {
      state.player.animState = 'walk';
      state.player.dir = vectorToDir8(dx, dy);
      if (dx !== 0) state.player.facing = dx > 0 ? 1 : -1;
      const isRunning = state.keys.has('shift') || state.player.moveMode === 'run';
      const activeSpeed = isRunning ? state.player.runSpeed : state.player.walkSpeed;
      const step = activeSpeed * dt;
      const nx = state.player.x + dx * step;
      const ny = state.player.y + dy * step;
      if (!isColliding(nx, state.player.y)) state.player.x = nx;
      if (!isColliding(state.player.x, ny)) state.player.y = ny;
      state.player.bob += dt * (isRunning ? 20 : 14);
    } else {
      state.player.animState = 'idle';
      state.player.bob = 0;
    }

    if (state.followPlayer) {
      state.camera.x += (state.player.x - state.camera.x) * Math.min(1, dt * 8);
      state.camera.y += (state.player.y - state.camera.y) * Math.min(1, dt * 8);
    }
  }

  render();
  requestAnimationFrame(loop);
}

// Event Wiring
window.addEventListener('resize', resizeCanvas);

document.querySelectorAll('#toolbar-tools .btn').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
document.getElementById('btn-action-finish').addEventListener('click', finishActivePoly);
document.getElementById('btn-action-cancel').addEventListener('click', () => {
  cancelActivePoly(); state.gridPts = []; state.lineGridPts = []; state.ysortDraft.step = 0; updateActionBar();
});
document.getElementById('btn-undo').addEventListener('click', undo);
document.getElementById('btn-redo').addEventListener('click', redo);

canvas.addEventListener('mousedown', (e) => {
  updatePointer(e);
  state.pointer.down = true;
  state.pointer.button = e.button;
  state.strokeDirty = false;
  state.imgDragDirty = false;

  if (e.button === 1 || state.spaceDown || state.tool === 'pan') {
    state.drag = { sx: state.pointer.sx, sy: state.pointer.sy, camX: state.camera.x, camY: state.camera.y };
    return;
  }
  if (e.button !== 0) return;

  const pt = snapPoint(state.pointer.wx, state.pointer.wy);

  if (state.tool === 'play') {
    state.player.targetX = state.pointer.wx;
    state.player.targetY = state.pointer.wy;
  } else if (state.tool === 'cam_preview') {
    state.drag = { sx: state.pointer.sx, sy: state.pointer.sy, gcX: state.gameCam.x, gcY: state.gameCam.y };
  } else if (state.tool === 'set_spawn') {
    state.spawn = { x: Math.round(state.pointer.wx), y: Math.round(state.pointer.wy) };
    state.player.x = state.spawn.x;
    state.player.y = state.spawn.y;
    syncSpawnUI();
    pushHistory();
    showToast(`Spawn set to ${state.spawn.x}, ${state.spawn.y}`);
  } else if (state.tool === 'move_image') {
    const sel = getSelectedImage();
    if (sel) state.drag = { sx: state.pointer.sx, sy: state.pointer.sy, imgX: sel.x, imgY: sel.y };
  } else if (state.tool === 'grid_3pt') {
    state.gridPts.push({ x: Math.round(state.pointer.wx), y: Math.round(state.pointer.wy) });
    updateActionBar();
    if (state.gridPts.length === 3) {
      const [p0, p1, p2] = state.gridPts;
      state.grid.mode = 'custom3pt';
      state.grid.ox = p0.x; state.grid.oy = p0.y;
      state.grid.ux = p1.x - p0.x; state.grid.uy = p1.y - p0.y;
      state.grid.vx = p2.x - p0.x; state.grid.vy = p2.y - p0.y;
      state.grid.w = Math.hypot(state.grid.ux - state.grid.vx, state.grid.uy - state.grid.vy);
      state.grid.h = Math.hypot(state.grid.ux + state.grid.vx, state.grid.uy + state.grid.vy);
      state.gridPts = [];
      syncGridUI();
      pushHistory();
      setTool('tile_walk');
      showToast('3-Point Custom Grid calibrated!');
    }
  } else if (state.tool === 'grid_line') {
    state.lineGridPts.push({ x: Math.round(state.pointer.wx), y: Math.round(state.pointer.wy) });
    pushHistory();
    updateActionBar();
    if (state.lineGridPts.length === 4) {
      const [c0, c1, r0, r1] = state.lineGridPts;
      state.grid.mode = 'line2';
      state.grid.ox = c0.x; state.grid.oy = c0.y;
      state.grid.ux = c1.x - c0.x; state.grid.uy = c1.y - c0.y;
      state.grid.vx = r1.x - r0.x; state.grid.vy = r1.y - r0.y;
      state.grid.w = Math.hypot(state.grid.ux - state.grid.vx, state.grid.uy - state.grid.vy);
      state.grid.h = Math.hypot(state.grid.ux + state.grid.vx, state.grid.uy + state.grid.vy);
      state.lineGridPts = [];
      state.vertexOffsets.clear();
      state.selectedVertices.clear();
      syncGridUI();
      pushHistory();
      showToast('Custom Line Grid built from X/Y lines!');
    }
  } else if (state.tool === 'grid_vertices') {
    const halfC = Math.floor(state.grid.cols / 2);
    const halfR = Math.floor(state.grid.rows / 2);
    const hitRad = 10 / state.camera.zoom;
    let bestKey = null, bestDist = hitRad;
    for (let tx = -halfC; tx <= -halfC + state.grid.cols; tx++) {
      for (let ty = -halfR; ty <= -halfR + state.grid.rows; ty++) {
        const p = tileToWorld(tx, ty);
        const d = Math.hypot(state.pointer.wx - p.x, state.pointer.wy - p.y);
        if (d < bestDist) { bestDist = d; bestKey = `${tx},${ty}`; }
      }
    }
    if (bestKey) {
      if (e.shiftKey) {
        if (state.selectedVertices.has(bestKey)) state.selectedVertices.delete(bestKey);
        else state.selectedVertices.add(bestKey);
      } else if (!state.selectedVertices.has(bestKey)) {
        state.selectedVertices.clear();
        state.selectedVertices.add(bestKey);
      }
      state.dragVertexOrigins.clear();
      for (const k of state.selectedVertices) {
        const cur = state.vertexOffsets.get(k) || { dx: 0, dy: 0 };
        state.dragVertexOrigins.set(k, { dx: cur.dx, dy: cur.dy });
      }
      state.drag.wx = state.pointer.wx;
      state.drag.wy = state.pointer.wy;
      state.vertexDirty = false;
    } else if (e.shiftKey) {
      state.marquee = { x1: state.pointer.wx, y1: state.pointer.wy, x2: state.pointer.wx, y2: state.pointer.wy };
    } else {
      state.selectedVertices.clear();
    }
  } else if (state.tool === 'tile_walk') {
    paintTileAt(state.pointer.wx, state.pointer.wy, 'walk');
  } else if (state.tool === 'tile_block') {
    paintTileAt(state.pointer.wx, state.pointer.wy, 'block');
  } else if (state.tool === 'tile_erase') {
    paintTileAt(state.pointer.wx, state.pointer.wy, 'erase');
  } else if (state.tool === 'wall_erase') {
    eraseWallAt(state.pointer.wx, state.pointer.wy);
  } else if (state.tool === 'wall_line' || state.tool === 'wall_poly') {
    if (!state.activePoly) state.activePoly = [];
    const first = state.activePoly[0];
    if (state.tool === 'wall_poly' && state.activePoly.length >= 3 && first &&
        Math.hypot(pt.x - first.x, pt.y - first.y) < 10 / state.camera.zoom) {
      finishActivePoly();
    } else {
      state.activePoly.push(pt);
      updateActionBar();
    }
  } else if (state.tool === 'mask_behind') {
    applyMaskBrush(state.pointer.wx, state.pointer.wy, false);
    state.strokeDirty = true;
  } else if (state.tool === 'mask_erase') {
    applyMaskBrush(state.pointer.wx, state.pointer.wy, true);
    state.strokeDirty = true;
  } else if (state.tool === 'ysort') {
    const d = state.ysortDraft;
    if (d.step === 0) {
      d.x1 = Math.round(state.pointer.wx); d.y1 = Math.round(state.pointer.wy);
      d.step = 1;
      document.getElementById('tool-hint').textContent = 'Step 2/3: Click RIGHT base/feet point of the object';
    } else if (d.step === 1) {
      d.x2 = Math.round(state.pointer.wx); d.y2 = Math.round(state.pointer.wy);
      d.step = 2;
      document.getElementById('tool-hint').textContent = 'Step 3/3: Drag a box over the object above the baseline';
    } else if (d.step === 2) {
      d.bx = state.pointer.wx; d.by = state.pointer.wy;
      d.step = 3;
    }
    updateActionBar();
  }
});

canvas.addEventListener('mousemove', (e) => {
  updatePointer(e);
  if (!state.pointer.down) return;

  if (state.pointer.button === 1 || state.spaceDown || state.tool === 'pan') {
    state.camera.x = state.drag.camX - (state.pointer.sx - state.drag.sx) / state.camera.zoom;
    state.camera.y = state.drag.camY - (state.pointer.sy - state.drag.sy) / state.camera.zoom;
    return;
  }
  if (state.pointer.button !== 0) return;

  if (state.tool === 'cam_preview') {
    state.gameCam.x = Math.round(state.drag.gcX + (state.pointer.sx - state.drag.sx) / state.camera.zoom);
    state.gameCam.y = Math.round(state.drag.gcY + (state.pointer.sy - state.drag.sy) / state.camera.zoom);
  } else if (state.tool === 'move_image') {
    const sel = getSelectedImage();
    if (sel) {
      const dx = (state.pointer.sx - state.drag.sx) / state.camera.zoom;
      const dy = (state.pointer.sy - state.drag.sy) / state.camera.zoom;
      const pos = snapPoint(state.drag.imgX + dx, state.drag.imgY + dy);
      sel.x = pos.x; sel.y = pos.y;
      state.imgDragDirty = true;
      syncImagePropsUI();
    }
  } else if (state.tool === 'grid_vertices') {
    if (state.marquee) {
      state.marquee.x2 = state.pointer.wx;
      state.marquee.y2 = state.pointer.wy;
    } else if (state.dragVertexOrigins.size > 0) {
      let ddx = state.pointer.wx - state.drag.wx;
      let ddy = state.pointer.wy - state.drag.wy;
      if (state.snapVertices) {
        ddx = Math.round(ddx / 4) * 4;
        ddy = Math.round(ddy / 4) * 4;
      }
      for (const [k, orig] of state.dragVertexOrigins.entries()) {
        state.vertexOffsets.set(k, { dx: Math.round(orig.dx + ddx), dy: Math.round(orig.dy + ddy) });
      }
      state.vertexDirty = true;
    }
  } else if (state.tool === 'tile_walk') {
    paintTileAt(state.pointer.wx, state.pointer.wy, 'walk');
  } else if (state.tool === 'tile_block') {
    paintTileAt(state.pointer.wx, state.pointer.wy, 'block');
  } else if (state.tool === 'tile_erase') {
    paintTileAt(state.pointer.wx, state.pointer.wy, 'erase');
  } else if (state.tool === 'wall_erase') {
    eraseWallAt(state.pointer.wx, state.pointer.wy);
  } else if (state.tool === 'mask_behind') {
    applyMaskBrush(state.pointer.wx, state.pointer.wy, false);
    state.strokeDirty = true;
  } else if (state.tool === 'mask_erase') {
    applyMaskBrush(state.pointer.wx, state.pointer.wy, true);
    state.strokeDirty = true;
  }
});

window.addEventListener('mouseup', () => {
  if (state.tool === 'grid_vertices' && state.marquee) {
    const m = state.marquee;
    const minX = Math.min(m.x1, m.x2), maxX = Math.max(m.x1, m.x2);
    const minY = Math.min(m.y1, m.y2), maxY = Math.max(m.y1, m.y2);
    const halfC = Math.floor(state.grid.cols / 2);
    const halfR = Math.floor(state.grid.rows / 2);
    for (let tx = -halfC; tx <= -halfC + state.grid.cols; tx++) {
      for (let ty = -halfR; ty <= -halfR + state.grid.rows; ty++) {
        const p = tileToWorld(tx, ty);
        if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) {
          state.selectedVertices.add(`${tx},${ty}`);
        }
      }
    }
    state.marquee = null;
  }

  if (state.tool === 'ysort' && state.ysortDraft.step === 3) {
    const d = state.ysortDraft;
    const x = Math.min(d.bx, state.pointer.wx);
    const y = Math.min(d.by, state.pointer.wy);
    const w = Math.abs(state.pointer.wx - d.bx);
    const h = Math.abs(state.pointer.wy - d.by);
    if (w > 4 && h > 4) {
      state.ysortZones.push({
        id: `yz_${Date.now()}`,
        name: `Zone ${state.ysortZones.length + 1}`,
        x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2,
        box: { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
      });
      pushHistory(); renderYSortList(); updateStats();
      showToast('Y-Sort zone created!');
    }
    d.step = 0;
    document.getElementById('tool-hint').textContent = HINTS.ysort;
    updateActionBar();
  }

  if (state.strokeDirty || state.imgDragDirty || state.vertexDirty) {
    state.strokeDirty = false;
    state.imgDragDirty = false;
    state.vertexDirty = false;
    pushHistory();
  }
  state.dragVertexOrigins.clear();
  state.pointer.down = false;
});

canvas.addEventListener('dblclick', () => {
  if (state.activePoly) finishActivePoly();
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.15 : 0.87;
  const before = screenToWorld(state.pointer.sx, state.pointer.sy);
  state.camera.zoom = Math.max(0.1, Math.min(16, state.camera.zoom * factor));
  const after = screenToWorld(state.pointer.sx, state.pointer.sy);
  state.camera.x += before.x - after.x;
  state.camera.y += before.y - after.y;
  document.getElementById('zoom-label').textContent = `${Math.round(state.camera.zoom * 100)}%`;
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();

  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
  if (k === 't' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); setTool(state.tool === 'play' ? 'pan' : 'play'); return; }

  if (state.tool !== 'play' && !e.ctrlKey && !e.metaKey) {
    if (k === 'w') { setTool('tile_walk'); return; }
    if (k === 's') { setTool('tile_block'); return; }
    if (k === 'e') { setTool('tile_erase'); return; }
  }

  state.keys.add(k);
  if (k === ' ') { state.spaceDown = true; e.preventDefault(); }
  if (k === 'enter' && state.activePoly) finishActivePoly();
  if (k === 'escape') {
    cancelActivePoly(); state.gridPts = []; state.lineGridPts = [];
    state.selectedVertices.clear(); state.marquee = null; state.ysortDraft.step = 0;
    updateActionBar();
  }

  if (state.tool === 'move_image') {
    const sel = getSelectedImage();
    const step = e.shiftKey ? 10 : 1;
    let moved = false;
    if (sel) {
      if (k === 'arrowleft') { sel.x -= step; moved = true; }
      if (k === 'arrowright') { sel.x += step; moved = true; }
      if (k === 'arrowup') { sel.y -= step; moved = true; }
      if (k === 'arrowdown') { sel.y += step; moved = true; }
      if (moved) { e.preventDefault(); syncImagePropsUI(); pushHistory(); }
    }
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  state.keys.delete(k);
  if (k === ' ') state.spaceDown = false;
});

// Sidebar Controls
document.getElementById('btn-zoom-in').addEventListener('click', () => {
  state.camera.zoom = Math.min(16, state.camera.zoom * 1.25);
  document.getElementById('zoom-label').textContent = `${Math.round(state.camera.zoom * 100)}%`;
});
document.getElementById('btn-zoom-out').addEventListener('click', () => {
  state.camera.zoom = Math.max(0.1, state.camera.zoom / 1.25);
  document.getElementById('zoom-label').textContent = `${Math.round(state.camera.zoom * 100)}%`;
});
document.getElementById('btn-zoom-reset').addEventListener('click', () => {
  state.camera = { x: 0, y: 0, zoom: 1 };
  document.getElementById('zoom-label').textContent = '100%';
});
document.getElementById('btn-toggle-sidebar').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('hidden');
  setTimeout(resizeCanvas, 30);
});

document.getElementById('chk-cam-frame-show').addEventListener('change', e => state.gameCam.show = e.target.checked);
['cam-frame-w', 'cam-frame-h', 'cam-frame-zoom'].forEach(id => {
  document.getElementById(id).addEventListener('input', e => {
    const v = Number(e.target.value);
    if (id === 'cam-frame-w') state.gameCam.w = Math.max(120, v || 480);
    if (id === 'cam-frame-h') state.gameCam.h = Math.max(80, v || 270);
    if (id === 'cam-frame-zoom') state.gameCam.zoom = Math.max(0.2, v || 1);
  });
});
document.getElementById('btn-cam-pan-tool').addEventListener('click', () => {
  state.gameCam.show = true;
  document.getElementById('chk-cam-frame-show').checked = true;
  setTool('cam_preview');
});
document.getElementById('btn-cam-snap-spawn').addEventListener('click', () => {
  state.gameCam.x = state.spawn.x;
  state.gameCam.y = state.spawn.y;
  state.gameCam.show = true;
  document.getElementById('chk-cam-frame-show').checked = true;
  showToast('Camera centered on Spawn');
});

document.getElementById('btn-mode-3pt').addEventListener('click', () => { setTool('grid_3pt'); state.gridPts = []; updateActionBar(); });
document.getElementById('btn-mode-line').addEventListener('click', () => { setTool('grid_line'); state.lineGridPts = []; updateActionBar(); });
document.getElementById('btn-mode-verts').addEventListener('click', () => { setTool('grid_vertices'); updateActionBar(); });
document.getElementById('btn-mode-fit').addEventListener('click', () => {
  state.grid.mode = 'standard';
  state.grid.ux = state.grid.w / 2; state.grid.uy = state.grid.h / 2;
  state.grid.vx = -state.grid.w / 2; state.grid.vy = state.grid.h / 2;
  syncGridUI(); pushHistory(); setTool('move_image');
  showToast('Switched to Fit Image mode');
});
document.getElementById('btn-reset-verts').addEventListener('click', () => {
  if (state.vertexOffsets.size === 0) return;
  state.vertexOffsets.clear(); state.selectedVertices.clear();
  pushHistory(); showToast('All vertex offsets reset');
});
document.getElementById('chk-vert-snap').addEventListener('change', e => state.snapVertices = e.target.checked);
document.getElementById('btn-start-ysort').addEventListener('click', () => setTool('ysort'));

document.getElementById('btn-pick-spawn').addEventListener('click', () => setTool('set_spawn'));
document.getElementById('btn-respawn-side').addEventListener('click', () => {
  state.player.x = state.spawn.x; state.player.y = state.spawn.y; state.player.targetX = null;
  showToast('Player respawned at spawn point');
});
document.getElementById('btn-exit-play').addEventListener('click', () => setTool('pan'));

document.getElementById('input-add-image').addEventListener('change', (e) => {
  Array.from(e.target.files).forEach(file => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        state.images.push({
          id, name: file.name, img, src: ev.target.result,
          x: Math.round(-img.width / 2), y: Math.round(-img.height / 2),
          scale: 1, opacity: 1, visible: true
        });
        state.selectedImageId = id;
        renderLayerList(); pushHistory(); showToast(`Loaded "${file.name}"`);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
  e.target.value = '';
});

['img-x', 'img-y', 'img-scale', 'img-scale-slider', 'img-opacity'].forEach(id => {
  document.getElementById(id).addEventListener('input', e => {
    const sel = getSelectedImage();
    if (!sel) return;
    if (id === 'img-x') sel.x = Number(e.target.value) || 0;
    if (id === 'img-y') sel.y = Number(e.target.value) || 0;
    if (id === 'img-scale' || id === 'img-scale-slider') sel.scale = Math.max(0.05, Number(e.target.value) || 1);
    if (id === 'img-opacity') sel.opacity = Number(e.target.value);
    syncImagePropsUI();
  });
  document.getElementById(id).addEventListener('change', () => pushHistory());
});
document.getElementById('chk-snap-grid').addEventListener('change', e => state.snapToGrid = e.target.checked);

document.getElementById('chk-grid-visible').addEventListener('change', e => state.grid.visible = e.target.checked);
document.getElementById('grid-opacity').addEventListener('input', e => { state.grid.opacity = Number(e.target.value); syncGridUI(); });
['grid-w', 'grid-h', 'grid-ox', 'grid-oy', 'grid-cols', 'grid-rows'].forEach(id => {
  document.getElementById(id).addEventListener('input', e => {
    const v = Number(e.target.value) || 0;
    if (id === 'grid-w') { state.grid.w = Math.max(8, v); state.grid.ux = state.grid.w / 2; state.grid.vx = -state.grid.w / 2; state.grid.mode = 'standard'; }
    if (id === 'grid-h') { state.grid.h = Math.max(8, v); state.grid.uy = state.grid.h / 2; state.grid.vy = state.grid.h / 2; state.grid.mode = 'standard'; }
    if (id === 'grid-ox') state.grid.ox = v;
    if (id === 'grid-oy') state.grid.oy = v;
    if (id === 'grid-cols') state.grid.cols = Math.max(1, Math.min(60, Math.round(v)));
    if (id === 'grid-rows') state.grid.rows = Math.max(1, Math.min(60, Math.round(v)));
    syncGridUI();
  });
});

document.getElementById('btn-export-grid').addEventListener('click', () => {
  const preset = {
    type: 'isocraft_grid_preset', version: '1.0', exportedAt: new Date().toISOString(),
    grid: { ...state.grid },
    vertexOffsets: Array.from(state.vertexOffsets.entries()).map(([key, v]) => ({ key, dx: v.dx, dy: v.dy }))
  };
  const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `isocraft_grid_${Date.now()}.json`; a.click();
  URL.revokeObjectURL(url);
  showToast('Exported Grid Preset!');
});

document.getElementById('input-import-grid').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const d = JSON.parse(ev.target.result);
      if (d.grid) Object.assign(state.grid, d.grid);
      state.vertexOffsets.clear(); state.selectedVertices.clear();
      if (Array.isArray(d.vertexOffsets)) d.vertexOffsets.forEach(o => state.vertexOffsets.set(o.key, { dx: o.dx, dy: o.dy }));
      syncGridUI(); pushHistory(); showToast('Applied Grid Preset!');
    } catch (err) { showToast('Invalid grid preset JSON'); console.error(err); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

document.getElementById('brush-size').addEventListener('input', e => {
  state.brushSize = Number(e.target.value);
  document.getElementById('brush-size-val').textContent = `${state.brushSize} px${state.brushFeather === 0 ? ' (hard square)' : ''}`;
});
document.getElementById('brush-feather').addEventListener('input', e => {
  state.brushFeather = Number(e.target.value);
  document.getElementById('brush-feather-val').textContent = `${state.brushFeather} px${state.brushFeather === 0 ? ' (crisp)' : ''}`;
  document.getElementById('brush-size-val').textContent = `${state.brushSize} px${state.brushFeather === 0 ? ' (hard square)' : ''}`;
});
document.getElementById('chk-show-tiles').addEventListener('change', e => state.show.tiles = e.target.checked);
document.getElementById('chk-show-walls').addEventListener('change', e => state.show.walls = e.target.checked);
document.getElementById('chk-show-mask').addEventListener('change', e => state.show.mask = e.target.checked);
document.getElementById('chk-show-ysort').addEventListener('change', e => state.show.ysort = e.target.checked);

document.getElementById('btn-clear-tiles').addEventListener('click', () => { state.tiles.clear(); pushHistory(); updateStats(); showToast('Tiles cleared'); });
document.getElementById('btn-clear-walls').addEventListener('click', () => { state.walls = []; state.obstacles = []; cancelActivePoly(); pushHistory(); updateStats(); showToast('Walls & obstacles cleared'); });
document.getElementById('btn-clear-mask').addEventListener('click', () => { maskCtx.clearRect(0, 0, MASK_SIZE, MASK_SIZE); pushHistory(); showToast('Mask cleared'); });

document.getElementById('chk-cam-follow').addEventListener('change', e => state.followPlayer = e.target.checked);
document.getElementById('btn-respawn').addEventListener('click', () => { state.player.x = state.spawn.x; state.player.y = state.spawn.y; state.player.targetX = null; });
document.getElementById('player-speed').addEventListener('input', e => {
  const v = Math.max(20, Number(e.target.value) || 240);
  if (state.player.moveMode === 'run') state.player.runSpeed = v;
  else state.player.walkSpeed = v;
  state.player.speed = v;
  syncPlayerSpeedUI();
});
document.getElementById('player-scale').addEventListener('input', e => state.player.scale = Math.max(0.1, Number(e.target.value) || 1.0));
document.getElementById('input-player-sprite').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => { state.player.sprite = img; state.player.spriteSrc = ev.target.result; showToast(`Sprite loaded: ${file.name}`); };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
  e.target.value = '';
});

document.getElementById('btn-export-json').addEventListener('click', () => {
  const data = {
    version: '3.0', engine: 'IsoCraft', exportedAt: new Date().toISOString(),
    grid: state.grid, gameCam: state.gameCam, spawn: state.spawn,
    playerSpeeds: {
      walkSpeed: state.player.walkSpeed,
      runSpeed: state.player.runSpeed,
      moveMode: state.player.moveMode
    },
    animations: serializeAnimations(),
    vertexOffsets: Array.from(state.vertexOffsets.entries()).map(([k, v]) => ({ key: k, dx: v.dx, dy: v.dy })),
    images: state.images.map(i => ({ id: i.id, name: i.name, x: i.x, y: i.y, scale: i.scale, opacity: i.opacity, visible: i.visible, src: i.src })),
    tiles: Array.from(state.tiles.entries()).map(([k, type]) => { const [tx, ty] = k.split(',').map(Number); return { tx, ty, type }; }),
    walls: state.walls, obstacles: state.obstacles, ysortZones: state.ysortZones,
    occlusionMask: { size: MASK_SIZE, originOffset: -MASK_HALF, dataUrl: maskCanvas.toDataURL('image/png') }
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `isocraft_map_${Date.now()}.json`; a.click();
  URL.revokeObjectURL(url);
  showToast('Exported JSON!');
});

document.getElementById('input-import-json').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const d = JSON.parse(ev.target.result);
      if (d.grid) Object.assign(state.grid, d.grid);
      if (d.gameCam) Object.assign(state.gameCam, d.gameCam);
      if (d.spawn) { state.spawn = { ...d.spawn }; syncSpawnUI(); }
      if (d.playerSpeeds) {
        state.player.walkSpeed = d.playerSpeeds.walkSpeed ?? state.player.walkSpeed;
        state.player.runSpeed = d.playerSpeeds.runSpeed ?? state.player.runSpeed;
        state.player.moveMode = d.playerSpeeds.moveMode ?? state.player.moveMode;
        state.player.speed = state.player.moveMode === 'run' ? state.player.runSpeed : state.player.walkSpeed;
        syncPlayerSpeedUI();
      }
      state.vertexOffsets.clear(); state.selectedVertices.clear();
      if (Array.isArray(d.vertexOffsets)) d.vertexOffsets.forEach(o => state.vertexOffsets.set(o.key, { dx: o.dx, dy: o.dy }));
      syncGridUI();
      state.tiles.clear();
      if (Array.isArray(d.tiles)) d.tiles.forEach(t => state.tiles.set(`${t.tx},${t.ty}`, t.type));
      state.walls = Array.isArray(d.walls) ? d.walls : [];
      state.obstacles = Array.isArray(d.obstacles) ? d.obstacles : [];
      state.ysortZones = Array.isArray(d.ysortZones) ? d.ysortZones : [];

      maskCtx.clearRect(0, 0, MASK_SIZE, MASK_SIZE);
      if (d.occlusionMask?.dataUrl) {
        const m = new Image(); m.onload = () => maskCtx.drawImage(m, 0, 0); m.src = d.occlusionMask.dataUrl;
      }
      state.images = [];
      if (Array.isArray(d.images)) {
        state.images = d.images.map(meta => {
          const img = new Image();
          const entry = { ...meta, img };
          img.onload = () => renderLayerList();
          img.src = meta.src;
          return entry;
        });
        state.selectedImageId = state.images[0]?.id || null;
      }
      renderLayerList();
      renderYSortList();
      updateStats();
      if (d.animations) deserializeAnimations(d.animations);
      pushHistory();
      showToast('Imported JSON!');
    } catch (err) { showToast('Failed to parse JSON'); console.error(err); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

// Init
window.addEventListener('load', () => {
  resizeCanvas();
  injectSpeedAndCacheUI();
  syncGridUI();
  syncSpawnUI();
  wireAnimationUI();
  renderAnimStrip();
  updateStats();
  const saved = localStorage.getItem(AUTOSAVE_KEY);
  if (saved) {
    try { restoreSnapshot(JSON.parse(saved)); showToast('Restored autosaved session'); } catch (e) {}
  }
  pushHistory();
  requestAnimationFrame(loop);
});




//ovo add to app.js
updateEntityBlueprint(state.player, activeBlueprint, dt);
// pointerdown
pointerDownEntity(state.player, activeBlueprint, wx, wy);
// pointermove:
pointerMoveEntity(state.player, activeBlueprint, wx, wy, dt);
// pointerup:
pointerUpEntity(state.player, activeBlueprint, wx, wy);


// blueprints.js — Data-driven Hitboxes, States & Rules for entities

const ENTITY_BLUEPRINTS = {
  jester: {
    entityId: 'jester',
    hitboxes: {
      head:        { x: -12, y: -56, w: 24, h: 16 },
      body:        { x: -14, y: -40, w: 28, h: 30 },
      wrist_left:  { x: -24, y: -32, w: 12, h: 16 },
      wrist_right: { x:  12, y: -32, w: 12, h: 16 }
    },
    states: {
      idle:        { anim: 'idle',        physics: 'grounded' },
      walk:        { anim: 'walk',        physics: 'grounded' },
      wristDrag:   { anim: 'wristDrag',   physics: 'held_wrist', params: { liftThreshold: 18, moveDeadzone: 35 } },
      suspend: {
        anim: 'suspend',
        physics: 'held_air',
        params: {
          moveDeadzone: 35,
          stopSettleDelay: 0.14,
          floorSlamSpeed: 260,
          dirAnims: {
            up: 'dragUp',
            down: 'dragDown',
            left: 'dragLeft',
            right: 'dragRight',
            downLeft: 'dragDownLeft',
            downRight: 'dragDownRight',
            settle: 'suspendSettle',
            idle: 'suspend'
          }
        }
      },
      letGo:       { anim: 'letGo',       physics: 'ballistic', params: { gravity: 680, bounce: 0.15, friction: 0.85 } },
      throw:       { anim: 'throw',       physics: 'ballistic', params: { gravity: 680, bounce: 0.35, friction: 0.82 } },
      faceFlat:    { anim: 'faceFlat',    physics: 'grounded',  onFinish: 'idle' },
      floorSettle: { anim: 'floorSettle', physics: 'grounded',  onFinish: 'idle' },
      perched:     { anim: 'suspend',     physics: 'perched' }
    },
    rules: [
      { from: '*',         on: 'pointerdown', part: 'wrist_left',  to: 'wristDrag' },
      { from: '*',         on: 'pointerdown', part: 'wrist_right', to: 'wristDrag' },
      { from: '*',         on: 'pointerdown', part: 'body',        to: 'suspend' },
      { from: '*',         on: 'pointerdown', part: 'head',        to: 'suspend' },
      { from: 'wristDrag', on: 'lift_above',  value: 18,           to: 'suspend' },
      { from: 'wristDrag', on: 'pointerup',                        to: 'throw',    impulse: 'cursor' },
      { from: 'suspend',   on: 'slam_floor',                       to: 'faceFlat' },
      { from: 'suspend',   on: 'pointerup',   maxSpeed: 479,       to: 'letGo' },
      { from: 'suspend',   on: 'pointerup',   minSpeed: 480,       to: 'throw',    impulse: 'cursor' },
      { from: 'letGo',     on: 'hit_floor',                        to: 'floorSettle' },
      { from: 'throw',     on: 'hit_floor',                        to: 'faceFlat' },
      { from: '*',         on: 'perch_snap',                       to: 'perched' }
    ]
  },

  ball: {
    entityId: 'ball',
    hitboxes: {
      body: { x: -10, y: -18, w: 20, h: 20 }
    },
    states: {
      idle:   { anim: 'idle',   physics: 'ballistic', params: { gravity: 680, bounce: 0.72, friction: 0.88 } },
      grabbed:{ anim: 'idle',   physics: 'held_air',  params: { moveDeadzone: 15, floorSlamSpeed: 9999, dirAnims: {} } },
      thrown: { anim: 'idle',   physics: 'ballistic', params: { gravity: 680, bounce: 0.72, friction: 0.88 } }
    },
    rules: [
      { from: '*',       on: 'pointerdown', part: 'body', to: 'grabbed' },
      { from: 'grabbed', on: 'pointerup',                 to: 'thrown', impulse: 'cursor' }
    ]
  }
};



// entities.js — Entity Manager, Persistent Save, Perch Zones & 2.5D Rendering

const SAVE_KEY = 'isocraft_runtime_save_v1';

function ensureEntitiesState() {
  if (!Array.isArray(state.entities)) state.entities = [];
  if (!Array.isArray(state.perchZones)) state.perchZones = [];
  if (state.viewAngle == null) state.viewAngle = 0; // 0..7 snap rotation
}

function createEntity(opts) {
  ensureEntitiesState();
  return {
    id: opts.id || `ent_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: opts.type || 'ball',
    blueprintId: opts.blueprintId || opts.type || 'ball',
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    z: opts.z ?? 0,
    tx: opts.tx ?? 0,
    ty: opts.ty ?? 0,
    vx: 0, vy: 0, vz: 0,
    radius: opts.radius ?? 10,
    dir: opts.dir || 'S',
    state: opts.state || 'idle',
    animState: opts.animState || 'idle',
    animTime: 0,
    physicsMode: opts.physicsMode || 'grounded',
    squashX: 1, squashY: 1,
    perchedOn: opts.perchedOn || null,
    perchTimer: opts.perchTimer || 0,
    color: opts.color || '#f59e0b'
  };
}

function saveEntitiesState() {
  ensureEntitiesState();
  const payload = {
    viewAngle: state.viewAngle || 0,
    entities: state.entities.map(e => ({
      id: e.id, type: e.type, blueprintId: e.blueprintId,
      x: e.x, y: e.y, z: e.z, tx: e.tx, ty: e.ty,
      vx: e.vx, vy: e.vy, vz: e.vz,
      dir: e.dir, state: e.state, animState: e.animState,
      physicsMode: e.physicsMode, perchedOn: e.perchedOn, perchTimer: e.perchTimer,
      color: e.color, radius: e.radius
    }))
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(payload)); } catch (err) {}
}

function loadEntitiesState() {
  ensureEntitiesState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (typeof data.viewAngle === 'number') state.viewAngle = data.viewAngle;
    if (Array.isArray(data.entities) && data.entities.length > 0) {
      state.entities = data.entities.map(e => ({
        ...createEntity(e),
        ...e,
        squashX: 1,
        squashY: 1,
        animTime: 0
      }));
      return true;
    }
  } catch (err) {}
  return false;
}

// Check if an entity released in mid-air should snap onto a perch zone (e.g. chandelier)
function checkPerchSnap(ent, blueprint) {
  for (const pz of (state.perchZones || [])) {
    const dist = Math.hypot(ent.x - pz.x, (ent.y - ent.z) - (pz.y - pz.z));
    if (dist <= (pz.radius || 32)) {
      ent.x = pz.x;
      ent.y = pz.y;
      ent.z = pz.z;
      ent.perchedOn = pz.id;
      triggerEntityEvent(ent, blueprint, 'perch_snap', { zone: pz.id });
      return true;
    }
  }
  return false;
}

function updateAllEntities(dt) {
  ensureEntitiesState();
  for (const ent of state.entities) {
    ent.animTime = (ent.animTime || 0) + dt;
    const bp = ENTITY_BLUEPRINTS[ent.blueprintId];
    if (bp) updateEntityBlueprint(ent, bp, dt);
  }
}

function drawEntityShadow(c, ent) {
  const z = Math.max(0, ent.z || 0);
  const scale = Math.max(0.3, 1 - z / 180);
  const alpha = Math.max(0.15, 0.45 - z / 250);
  const rx = (ent.radius || 12) * 1.15 * scale;
  const ry = Math.max(3, rx * 0.45);
  c.save();
  c.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(3)})`;
  c.beginPath();
  c.ellipse(Math.round(ent.x), Math.round(ent.y), rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function drawEntitiesYSorted(c) {
  ensureEntitiesState();
  const sorted = [...state.entities].sort((a, b) => a.y - b.y);
  for (const ent of sorted) {
    drawEntityShadow(c, ent);

    const drawX = Math.round(ent.x);
    const drawY = Math.round(ent.y - (ent.z || 0));

    c.save();
    c.translate(drawX, drawY);
    c.scale(ent.squashX || 1, ent.squashY || 1);

    if (ent.type === 'jester') {
      // Reuse active animation sprite if loaded, else draw placeholder
      const oldAnim = state.player.animState;
      const oldTime = state.player.animTime;
      const oldDir = state.player.dir;
      state.player.animState = ent.animState || 'idle';
      state.player.animTime = ent.animTime || 0;
      state.player.dir = ent.dir || 'S';

      const img = (typeof getActivePlayerSprite === 'function') ? getActivePlayerSprite() : null;
      const flip = state.player._dirMirrored ? -1 : 1;

      state.player.animState = oldAnim;
      state.player.animTime = oldTime;
      state.player.dir = oldDir;

      if (img && img.complete) {
        c.scale(flip, 1);
        const s = state.player.scale || 1;
        const w = Math.round(img.width * s);
        const h = Math.round(img.height * s);
        c.drawImage(img, Math.round(-w / 2), -h, w, h);
      } else {
        c.fillStyle = '#eab308';
        c.fillRect(-12, -40, 24, 40);
        c.fillStyle = '#1e293b';
        c.fillRect(-6, -34, 4, 4);
        c.fillRect(2, -34, 4, 4);
      }
    } else {
      // Default bouncing ball sprite
      const r = ent.radius || 10;
      c.fillStyle = ent.color || '#f59e0b';
      c.beginPath();
      c.arc(0, -r, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.45)';
      c.beginPath();
      c.arc(-r * 0.3, -r * 1.3, r * 0.28, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
}