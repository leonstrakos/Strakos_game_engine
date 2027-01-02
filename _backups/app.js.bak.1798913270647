// Pointer-stop / hold-still detector (fires even when mouse stops moving while holding)
window.__dragStopTimer = null;
window.__lastPointerMoveAt = 0;
function scheduleDragStopCheck() {
  if (window.__dragStopTimer) clearTimeout(window.__dragStopTimer);
  window.__lastPointerMoveAt = performance.now();
  window.__dragStopTimer = setTimeout(() => {
    if (typeof state !== 'undefined' && state.tool === 'play' && typeof editorGrabbedEntity !== 'undefined' && editorGrabbedEntity) {
      const bp = ENTITY_BLUEPRINTS[editorGrabbedEntity.blueprintId || 'jester'];
      if (bp && typeof triggerEntityEvent === 'function') {
        triggerEntityEvent(editorGrabbedEntity, bp, 'stop');
        triggerEntityEvent(editorGrabbedEntity, bp, 'drag_stop');
        triggerEntityEvent(editorGrabbedEntity, bp, 'hold_still');
      }
    }
  }, (window.bpTriggerParams && window.bpTriggerParams.stopMs) || 120);
}

// app.js — Main editor loop, pointer/keyboard events, UI wiring, Playtest entity grabbing, Living Castle v0.2 & JSON Import/Export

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
  sim_marker: 'Sim Marker Tool: Click on the map to place the active Living Castle room marker',
  mask_behind: 'Hard pixel-perfect brush (0 feather default) — paint pixels that cover the player',
  mask_erase: 'Erase mask pixels',
  ysort: 'Step 1/3: Click LEFT base/feet point of the object on the floor',
  play: 'Playtest (T to exit): WASD/Arrows or Click-to-Move • Drag Jester/Balls • Q/E: Rotate • C: Calibrate 4 Corners'
};

let editorGrabbedEntity = null;
let pendingSimMarkerId = null;


function isPlayerAirLocked() {
  if (typeof state === 'undefined' || !state.player) return false;
  if (typeof editorGrabbedEntity !== 'undefined' && editorGrabbedEntity === state.player) return true;
  const p = state.player;
  const mode = p.physicsMode || 'grounded';
  if (mode === 'held_air' || mode === 'held_wrist') return true;
  if (mode === 'ballistic' && (p.z || 0) > 4 && Math.hypot(p.vx || 0, p.vz || 0) > 25) return true;
  return false;
}
function guardPlayerMovement() {
  if (!isPlayerAirLocked()) return false;
  if (state.player) { state.player.targetX = null; state.player.targetY = null; }
  return true;
}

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


function drawBoxWallsOverlay(c) {
  if (typeof state === 'undefined') return;
  const walls = Array.isArray(state.boxWalls) ? state.boxWalls : [];
  const draft = Array.isArray(state.boxWallDraft) ? state.boxWallDraft : [];
  if (!walls.length && !draft.length) return;

  c.save();
  const lw = 1.5 / (state.camera?.zoom || 1);
  for (const wall of walls) {
    if (!wall || !Array.isArray(wall.pts) || wall.pts.length < 3) continue;
    c.beginPath();
    c.moveTo(wall.pts[0].x, wall.pts[0].y);
    for (let i = 1; i < wall.pts.length; i++) c.lineTo(wall.pts[i].x, wall.pts[i].y);
    c.closePath();
    c.fillStyle = 'rgba(56, 189, 248, 0.14)';
    c.strokeStyle = '#38bdf8';
    c.lineWidth = lw;
    c.fill();
    c.stroke();
  }
  if (draft.length) {
    c.beginPath();
    c.moveTo(draft[0].x, draft[0].y);
    for (let i = 1; i < draft.length; i++) c.lineTo(draft[i].x, draft[i].y);
    c.strokeStyle = '#facc15';
    c.lineWidth = lw;
    c.stroke();
    draft.forEach((pt, i) => {
      c.beginPath();
      c.arc(pt.x, pt.y, 4 / (state.camera?.zoom || 1), 0, Math.PI * 2);
      c.fillStyle = '#facc15';
      c.fill();
      c.fillText('W' + (i + 1), pt.x + 5, pt.y - 4);
    });
  }
  c.restore();
}

function drawSimMarkersOverlay(c) {
  if (typeof ensureLivingCastleState !== "function") return;
  const w = ensureLivingCastleState();
  if (!w || !w.markers) return;
  const markers = Object.values(w.markers);
  if (!markers.length) return;
  const pad = 12, mw = 186, mh = 116;
  const mx = c.canvas.width - mw - pad;
  const my = c.canvas.height - mh - pad;
  c.save();
  c.fillStyle = "rgba(15, 23, 42, 0.86)";
  c.strokeStyle = "rgba(148, 163, 184, 0.5)";
  c.lineWidth = 1;
  c.fillRect(mx, my, mw, mh); c.strokeRect(mx, my, mw, mh);
  c.font = "bold 9px monospace"; c.textAlign = "left";
  markers.forEach((m, idx) => {
    const px = mx + mw * 0.5 + Math.max(-0.42, Math.min(0.42, (m.x || 0) / 1600)) * mw;
    const py = my + 14 + (idx % 6) * 15;
    c.beginPath(); c.arc(px, py, 3, 0, Math.PI * 2);
    c.fillStyle = "#c084fc"; c.fill();
    c.fillStyle = "#f3e8ff";
    c.fillText(String(m.label || m.id || "").slice(0, 16), px + 6, py + 3);
  });
  c.restore();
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
    if (editorGrabbedEntity) { editorGrabbedEntity._grabOffX = null; editorGrabbedEntity._grabCursorY = null; editorGrabbedEntity._grabStartZ = null; } editorGrabbedEntity = null;
    if (typeof ensureEntitiesState === 'function') ensureEntitiesState();
    if (!state.entities || state.entities.length === 0) {
      state.entities = [
        createEntity({ id: 'ball_1', type: 'ball', blueprintId: 'ball', x: state.spawn.x + 60, y: state.spawn.y + 10, z: 40, radius: 10, color: '#ef4444' })
      ];
    }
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
  } else if (state.tool === 'box_wall') {
    if (typeof ensureBoxWalls === 'function') ensureBoxWalls();
    state.boxWallDraft.push({ x: Math.round(state.pointer.wx), y: Math.round(state.pointer.wy) });
    if (state.boxWallDraft.length === 4 && typeof addBoxWallFrom4Clicks === 'function') {
      addBoxWallFrom4Clicks(state.boxWallDraft);
      state.boxWallDraft = [];
      if (typeof pushHistory === 'function') pushHistory();
      if (typeof showToast === 'function') showToast('Added 4-click box wall');
    }
    return;
  }

  if (state.tool === 'sim_marker') {
    bar.style.display = 'flex';
    txt.textContent = `Click floor to place marker: ${pendingSimMarkerId || 'marker'}`;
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

    if (!guardPlayerMovement()) {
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
        if (!editorGrabbedEntity && (state.player.z || 0) <= 1) {
          state.player._floorY = state.player.y;
          if (typeof worldToTile === 'function' && state.tiles?.get) {
            const __t = worldToTile(state.player.x, state.player.y);
            if (state.tiles.get(__t.tx + ',' + __t.ty) === 'walk') {
              state.player._lastWalkPos = { x: state.player.x, y: state.player.y };
            }
          }
        }
      } else if (!editorGrabbedEntity) {
        state.player.animState = 'idle';
        state.player.bob = 0;
        if ((state.player.z || 0) <= 1) state.player._floorY = state.player.y;
      }
    }

    if (typeof updateAllEntities === 'function') updateAllEntities(dt);
    if (typeof updateLivingCastleSimulation === 'function') updateLivingCastleSimulation(dt);

    if (typeof ENTITY_BLUEPRINTS !== 'undefined' && ENTITY_BLUEPRINTS.jester && typeof updateEntityBlueprint === 'function') {
      updateEntityBlueprint(state.player, ENTITY_BLUEPRINTS.jester, dt);
    }

    if (state.followPlayer) {
      state.camera.x += (state.player.x - state.camera.x) * Math.min(1, dt * 8);
      state.camera.y += (state.player.y - state.camera.y) * Math.min(1, dt * 8);
    }
  }

  render();
  if (state.tool === 'play' || state.tool === 'sim_marker') drawSimMarkersOverlay(ctx);

  if (state.tool === 'play' || state.tool === 'sim_marker') {
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(state.camera.zoom, state.camera.zoom);
    ctx.translate(-state.camera.x, -state.camera.y);
    if (state.tool === 'play' && typeof drawCalibrationOverlay === 'function') drawCalibrationOverlay(ctx);
    if (typeof drawBoxWallsOverlay === 'function') drawBoxWallsOverlay(ctx);
    if (state.tool === 'play' && typeof drawEntitiesYSorted === 'function') drawEntitiesYSorted(ctx);
    ctx.restore();
  }

  requestAnimationFrame(loop);
}

// Event Wiring
window.addEventListener('resize', resizeCanvas);

document.querySelectorAll('#toolbar-tools .btn').forEach(b => b.addEventListener('click', () => setTool(b.dataset.tool)));
document.getElementById('btn-action-finish').addEventListener('click', finishActivePoly);
document.getElementById('btn-action-cancel').addEventListener('click', () => {
  cancelActivePoly(); state.gridPts = []; state.lineGridPts = []; state.ysortDraft.step = 0; pendingSimMarkerId = null; updateActionBar();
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

  if (state.tool === 'sim_marker') {
    const id = pendingSimMarkerId || 'marker_' + Math.floor(Math.random() * 100);
    if (typeof setSimMarker === 'function') {
      setSimMarker(id, state.pointer.wx, state.pointer.wy, id);
      showToast(`Marker "${id}" placed at ${Math.round(state.pointer.wx)}, ${Math.round(state.pointer.wy)}`);
    }
    pendingSimMarkerId = null;
    setTool('pan');
    if (typeof window.__refreshCastleUI === 'function') window.__refreshCastleUI();
    return;
  }

  if (state.tool === 'play') {
    if (typeof viewCalib !== 'undefined' && viewCalib.active) {
      viewCalib.draftPts.push({ x: state.pointer.wx, y: state.pointer.wy });
      if (viewCalib.draftPts.length === 4) {
        setViewCalibration(state.viewAngle || 0, viewCalib.draftPts);
        viewCalib.active = false;
        viewCalib.draftPts = [];
        showToast(`Saved 4-corner calibration for angle ${(state.viewAngle || 0) * 45}°`);
      }
      return;
    }

    if (typeof ENTITY_BLUEPRINTS !== 'undefined' && typeof pointerDownEntity === 'function') {
      const ordered = [...(state.entities || [])].sort((a, b) => b.y - a.y);
      for (const ent of ordered) {
        const bp = ENTITY_BLUEPRINTS[ent.blueprintId];
        if (bp && pointerDownEntity(ent, bp, state.pointer.wx, state.pointer.wy)) {
          editorGrabbedEntity = ent;
          ent.perchedOn = null;
          return;
        }
      }
      if (ENTITY_BLUEPRINTS.jester && pointerDownEntity(state.player, ENTITY_BLUEPRINTS.jester, state.pointer.wx, state.pointer.wy)) {
        editorGrabbedEntity = state.player;
        return;
      }
    }

    const img = (typeof getActivePlayerSprite === 'function' ? getActivePlayerSprite() : null) || state.player.sprite;
    const sc = state.player.scale || 1;
    const w = (img?.width || 180) * sc * 0.55;
    const h = (img?.height || 310) * sc * 0.85;
    const wx = state.pointer.wx, wy = state.pointer.wy;
    const px = state.player.x, py = state.player.y - (state.player.z || 0);

    if (wx >= px - w / 2 && wx <= px + w / 2 && wy >= py - h && wy <= py + 12) {
      editorGrabbedEntity = state.player;
      state.player._liftOriginY = wy;
      state.player._grabStartZ = state.player.z || 0;
      state.player._floorY = state.player.y;
      state.player.state = 'suspend';
      state.player.animState = 'suspend';
      state.player.animTime = 0;
      state.player._floorY = state.player.y;
      state.player._grabOffX = px - wx;
      state.player._grabOffY = (state.player.y - (state.player.z || 0)) - wy;
      return;
    }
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

  if (state.tool === 'play' && editorGrabbedEntity) {
    const bp = ENTITY_BLUEPRINTS[editorGrabbedEntity.blueprintId || 'jester'];
    if (bp && typeof pointerMoveEntity === 'function') {
      pointerMoveEntity(editorGrabbedEntity, bp, state.pointer.wx, state.pointer.wy, 1 / 60);
    }
    if (bp && typeof triggerEntityEvent === 'function') {
      const dx = e.movementX || 0;
      const dy = e.movementY || 0;
      const speed = Math.hypot(dx, dy);

      if (speed > 2) {
        if (dy > 2 && dx < -2)      triggerEntityEvent(editorGrabbedEntity, bp, 'drag_down_left');
        else if (dy > 2 && dx > 2)  triggerEntityEvent(editorGrabbedEntity, bp, 'drag_down_right');
        else if (dy < -2 && Math.abs(dy) >= Math.abs(dx)) triggerEntityEvent(editorGrabbedEntity, bp, 'drag_up');
        else if (dy > 2 && Math.abs(dy) >= Math.abs(dx))  triggerEntityEvent(editorGrabbedEntity, bp, 'drag_down');
        else if (dx < -2) triggerEntityEvent(editorGrabbedEntity, bp, 'drag_left');
        else if (dx > 2)  triggerEntityEvent(editorGrabbedEntity, bp, 'drag_right');
      } else {
        triggerEntityEvent(editorGrabbedEntity, bp, 'drag_stop');
      }
      scheduleDragStopCheck();
    }
    return;
  }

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
  if (state.tool === 'play' && editorGrabbedEntity) {
    const ent = editorGrabbedEntity;
    const bp = ENTITY_BLUEPRINTS[ent.blueprintId || 'jester'];
    if (editorGrabbedEntity) { editorGrabbedEntity._grabOffX = null; editorGrabbedEntity._grabCursorY = null; editorGrabbedEntity._grabStartZ = null; } editorGrabbedEntity = null;
    if (ent === state.player && (ent.z || 0) > 2) {
      if (typeof ent._floorY === 'number') { ent.y = ent._floorY; }
      ent.vy = 0;
      if (bp && typeof enterEntityState === 'function' && bp.states?.thrown) {
        enterEntityState(ent, bp, 'thrown', {
          vx: ent._cursorVx || 0,
          vy: 0
        });
      }
      if (typeof saveEntitiesState === 'function') saveEntitiesState();
      return;
    }
    if (bp) {
      if (typeof checkPerchSnap === 'function' && checkPerchSnap(ent, bp)) {
        // snapped to perch
      } else if (typeof pointerUpEntity === 'function') {
        pointerUpEntity(ent, bp, state.pointer.wx, state.pointer.wy);
      }
    }
    if (typeof saveEntitiesState === 'function') saveEntitiesState();
  }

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

  if (state.tool === 'play' && !e.ctrlKey && !e.metaKey) {
    if (k === 'q' && typeof rotateViewAngle === 'function') { rotateViewAngle(-1); return; }
    if (k === 'e' && typeof rotateViewAngle === 'function') { rotateViewAngle(1); return; }
    if (k === 'c' && typeof viewCalib !== 'undefined') {
      viewCalib.active = !viewCalib.active;
      viewCalib.draftPts = [];
      showToast(viewCalib.active ? 'Click 4 floor corners (NW, NE, SE, SW)' : 'Calibration cancelled');
      return;
    }
  }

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
    pendingSimMarkerId = null;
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
  state.player.x = state.spawn.x; state.player.y = state.spawn.y; state.player._floorY = state.spawn.y; state.player.z = 0; state.player.vx = 0; state.player.vy = 0; state.player.vz = 0; state.player._cursorVx = 0; state.player._cursorVy = 0; state.player.state = 'idle'; state.player.animState = 'idle'; state.player.targetX = null; state.player.targetY = null;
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
document.getElementById('btn-respawn').addEventListener('click', () => { state.player.x = state.spawn.x; state.player.y = state.spawn.y; state.player._floorY = state.spawn.y; state.player.z = 0; state.player.vx = 0; state.player.vy = 0; state.player.vz = 0; state.player._cursorVx = 0; state.player._cursorVy = 0; state.player.state = 'idle'; state.player.animState = 'idle'; state.player.targetX = null; state.player.targetY = null; });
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
    version: '3.1', engine: 'IsoCraft', exportedAt: new Date().toISOString(),
    grid: state.grid, gameCam: state.gameCam, spawn: state.spawn,
    playerSpeeds: {
      walkSpeed: state.player.walkSpeed,
      runSpeed: state.player.runSpeed,
      moveMode: state.player.moveMode
    },
    blueprints: typeof ENTITY_BLUEPRINTS !== "undefined" ? ENTITY_BLUEPRINTS : undefined,
    physics: { boxWalls: state.boxWalls || [], dragClamp: state.dragClamp || null },
    world: typeof ensureLivingCastleState === 'function' ? ensureLivingCastleState() : undefined,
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
  showToast('Exported JSON (including Living Castle world)!');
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
      if (d.blueprints && typeof ENTITY_BLUEPRINTS !== 'undefined') {
        Object.assign(ENTITY_BLUEPRINTS, d.blueprints);
        if (typeof renderBlueprintPanel === 'function') renderBlueprintPanel();
      }
      if (d.physics) { state.boxWalls = Array.isArray(d.physics.boxWalls) ? d.physics.boxWalls : []; if (d.physics.dragClamp && state.dragClamp) Object.assign(state.dragClamp, d.physics.dragClamp, { enabled: false }); }
      if (d.world) {
        state.world = typeof normalizeLivingCastleState === 'function' ? normalizeLivingCastleState(d.world) : d.world;
        if (typeof saveLivingCastleWorld === 'function') saveLivingCastleWorld();
      }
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
      if (typeof window.__refreshCastleUI === 'function') window.__refreshCastleUI();
      pushHistory();
      showToast('Imported JSON!');
    } catch (err) { showToast('Failed to parse JSON'); console.error(err); }
  };
  reader.readAsText(file);
  e.target.value = '';
});

function injectDynamicCastleUI() {
  const body = document.querySelector('#castle-sim-panel .section-body');
  if (!body || document.getElementById('lc-dynamic-wrap')) return;

  const wrap = document.createElement('div');
  wrap.id = 'lc-dynamic-wrap';
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:6px;padding-top:6px;border-top:1px solid #1e293b;font-size:10px;';
  wrap.innerHTML = `
    <div style="color:#94a3b8;font-weight:bold;">Clock & Tick Tuning</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
      <label style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
        <span>Tick (s)</span>
        <input id="lc-tick-sec" type="number" step="0.2" min="0.2" max="60" style="width:50px;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:4px;padding:2px 4px;" />
      </label>
      <label style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
        <span>Min/Tick</span>
        <input id="lc-min-per-tick" type="number" step="1" min="1" max="120" style="width:50px;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:4px;padding:2px 4px;" />
      </label>
    </div>

    <div style="display:flex;justify-content:space-between;align-items:center;color:#94a3b8;font-weight:bold;">
      <span>Castle Stats</span>
      <button class="btn" id="lc-add-stat-btn" type="button" style="padding:1px 6px;font-size:10px;">+ Stat</button>
    </div>
    <div id="lc-stats-list" style="display:flex;flex-direction:column;gap:4px;"></div>

    <div style="display:flex;justify-content:space-between;align-items:center;color:#94a3b8;font-weight:bold;">
      <span>Map Markers (Click to Place)</span>
      <button class="btn" id="lc-add-marker-btn" type="button" style="padding:1px 6px;font-size:10px;">+ Marker</button>
    </div>
    <div id="lc-markers-list" style="display:flex;flex-direction:column;gap:3px;"></div>
  `;
  body.appendChild(wrap);

  document.getElementById('lc-tick-sec')?.addEventListener('change', (e) => {
    const w = ensureLivingCastleState();
    if (!w) return;
    w.clock.tickSeconds = Math.max(0.2, Number(e.target.value) || 2.0);
    saveLivingCastleWorld();
  });

  document.getElementById('lc-min-per-tick')?.addEventListener('change', (e) => {
    const w = ensureLivingCastleState();
    if (!w) return;
    w.clock.minutesPerTick = Math.max(1, Math.round(Number(e.target.value) || 15));
    saveLivingCastleWorld();
  });

  document.getElementById('lc-add-stat-btn')?.addEventListener('click', () => {
    const name = prompt('New castle stat name (e.g. morale, gold, heat):');
    if (!name) return;
    const val = prompt(`Initial value for "${name}":`, '50');
    if (typeof addSimStat === 'function') addSimStat(name, Number(val) || 0);
    if (typeof window.__refreshCastleUI === 'function') window.__refreshCastleUI();
  });

  document.getElementById('lc-add-marker-btn')?.addEventListener('click', () => {
    const id = prompt('Marker / Room ID (e.g. kitchen, dungeon, balcony):', 'kitchen');
    if (!id) return;
    pendingSimMarkerId = id.trim().toLowerCase().replace(/\s+/g, '_');
    setTool('sim_marker');
  });
}

// Init
window.addEventListener('load', () => {
  resizeCanvas();
  injectSpeedAndCacheUI();
  syncGridUI();
  syncSpawnUI();
  wireAnimationUI();
  if (typeof wireBlueprintEditorUI === 'function') wireBlueprintEditorUI();
  renderAnimStrip();
  updateStats();

  const saved = localStorage.getItem(AUTOSAVE_KEY);
  if (saved) {
    try { restoreSnapshot(JSON.parse(saved)); showToast('Restored autosaved session'); } catch (e) {}
  }

  if (state.dragClamp) state.false = false;
  if (typeof loadLivingCastleWorld === 'function') loadLivingCastleWorld();
  injectDynamicCastleUI();

  pushHistory();
  requestAnimationFrame(loop);

  const angleLbl = document.getElementById('cam-angle-label');
  const updateAngleLbl = () => {
    if (!angleLbl || typeof COMPASS_DIRS === 'undefined') return;
    const a = state.viewAngle || 0;
    angleLbl.textContent = `${a * 45}° (${COMPASS_DIRS[a]})`;
  };

  document.getElementById('btn-cam-rot-left')?.addEventListener('click', () => {
    if (typeof rotateViewAngle === 'function') rotateViewAngle(-1);
    updateAngleLbl();
  });
  document.getElementById('btn-cam-rot-right')?.addEventListener('click', () => {
    if (typeof rotateViewAngle === 'function') rotateViewAngle(1);
    updateAngleLbl();
  });
  document.getElementById('btn-cam-calibrate')?.addEventListener('click', () => {
    if (typeof viewCalib === 'undefined') return;
    viewCalib.active = !viewCalib.active;
    viewCalib.draftPts = [];
    showToast(viewCalib.active ? 'Click 4 floor corners (NW, NE, SE, SW)' : 'Calibration cancelled');
  });
  document.getElementById('btn-play-spawn-ball')?.addEventListener('click', () => {
    if (typeof createEntity !== 'function') return;
    state.entities.push(createEntity({
      type: 'ball', blueprintId: 'ball',
      x: state.player.x + (Math.random() - 0.5) * 60,
      y: state.player.y + 10, z: 70, radius: 10,
      color: `hsl(${Math.floor(Math.random() * 360)}, 80%, 58%)`
    }));
    if (typeof saveEntitiesState === 'function') saveEntitiesState();
    showToast('Spawned new ball!');
  });
  updateAngleLbl();

  const refreshCastleUI = () => {
    if (typeof ensureLivingCastleState !== 'function') return;
    const w = ensureLivingCastleState();
    if (!w) return;

    const badge = document.getElementById('lc-clock-badge');
    const sum = document.getElementById('lc-summary');
    const rum = document.getElementById('lc-rumours');
    const chr = document.getElementById('lc-chronicle');
    const btnPause = document.getElementById('lc-pause');
    const btnSpeed = document.getElementById('lc-speed');
    const tickSecEl = document.getElementById('lc-tick-sec');
    const minTickEl = document.getElementById('lc-min-per-tick');
    const statsList = document.getElementById('lc-stats-list');
    const markersList = document.getElementById('lc-markers-list');

    if (badge && typeof formatSimClock === 'function') badge.textContent = formatSimClock(w.clock);
    if (btnPause) btnPause.textContent = w.clock.paused ? '▶ Play' : '⏸ Pause';
    if (btnSpeed) btnSpeed.textContent = `${w.clock.speed || 1}x`;
    if (tickSecEl && document.activeElement !== tickSecEl) tickSecEl.value = w.clock.tickSeconds ?? 2.0;
    if (minTickEl && document.activeElement !== minTickEl) minTickEl.value = w.clock.minutesPerTick ?? 15;

    if (sum) {
      const j = w.entities.jester;
      const g = w.objects.goblet;
      const k = w.rooms.kitchen;
      sum.innerHTML =
        `Jester: <b>${j.room}</b> · H:${Math.round(j.needs.hunger)} B:${Math.round(j.needs.boredom)} Sus:<b>${j.suspicion}</b><br/>` +
        `Goblet: <b>${g?.state || '?'}</b> · Kitchen food:${Math.round(k.food)} hygiene:${Math.round(k.hygiene)}`;
    }

    if (rum) {
      const r = w.social.rumours[0];
      rum.textContent = r
        ? `Rumour: ${r.subject} → ${r.accused} (${Math.round(r.confidence * 100)}%, ${r.truth})`
        : 'Rumours: none';
    }

    if (chr) {
      chr.innerHTML = w.history.chronicle.length
        ? w.history.chronicle.slice(0, 10)
            .map(c => `<div style="padding:3px 5px;border-bottom:1px solid #1e293b;"><b>[${c.time}]</b> ${c.text}</div>`)
            .join('')
        : '<div class="empty-msg">No events yet. Press +2h or wait in Playtest.</div>';
    }

    if (statsList && !statsList.contains(document.activeElement)) {
      statsList.innerHTML = '';
      Object.entries(w.stats || {}).forEach(([k, v]) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:grid;grid-template-columns:1fr 56px 20px;gap:4px;align-items:center;';
        row.innerHTML = `
          <span class="mono" style="color:#cbd5e1;overflow:hidden;text-overflow:ellipsis;">${k}</span>
          <input type="number" value="${Math.round(v)}" style="background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:4px;padding:1px 4px;font-size:10px;" />
          <button class="btn btn-danger" type="button" style="padding:0 4px;font-size:10px;">×</button>
        `;
        row.querySelector('input').addEventListener('change', (e) => {
          if (typeof setSimStat === 'function') setSimStat(k, Number(e.target.value) || 0);
        });
        row.querySelector('button').addEventListener('click', () => {
          if (typeof removeSimStat === 'function') removeSimStat(k);
          refreshCastleUI();
        });
        statsList.appendChild(row);
      });
    }

    if (markersList) {
      markersList.innerHTML = '';
      Object.values(w.markers || {}).forEach((m) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:grid;grid-template-columns:1fr auto 20px;gap:4px;align-items:center;';
        row.innerHTML = `
          <span class="mono" style="color:#e9d5ff;">📍 ${m.id} (${m.x},${m.y})</span>
          <button class="btn" type="button" style="padding:0 4px;font-size:9px;">Move</button>
          <button class="btn btn-danger" type="button" style="padding:0 4px;font-size:10px;">×</button>
        `;
        row.querySelectorAll('button')[0].addEventListener('click', () => {
          pendingSimMarkerId = m.id;
          setTool('sim_marker');
        });
        row.querySelectorAll('button')[1].addEventListener('click', () => {
          if (typeof removeSimMarker === 'function') removeSimMarker(m.id);
          refreshCastleUI();
        });
        markersList.appendChild(row);
      });
    }
  };
  window.__refreshCastleUI = refreshCastleUI;

  document.getElementById('btn-toggle-castle')?.addEventListener('click', () => {
    const el = document.getElementById('castle-sim-panel');
    if (el) el.open = !el.open;
    refreshCastleUI();
  });
  document.getElementById('lc-pause')?.addEventListener('click', () => {
    const w = ensureLivingCastleState();
    if (!w) return;
    w.clock.paused = !w.clock.paused;
    saveLivingCastleWorld();
    refreshCastleUI();
  });
  document.getElementById('lc-speed')?.addEventListener('click', () => {
    const w = ensureLivingCastleState();
    if (!w) return;
    const speeds = [1, 5, 10];
    const next = speeds[(speeds.indexOf(w.clock.speed || 1) + 1) % speeds.length];
    w.clock.speed = next;
    saveLivingCastleWorld();
    refreshCastleUI();
  });
  document.getElementById('lc-ff-2h')?.addEventListener('click', () => {
    if (typeof simTick !== 'function') return;
    for (let i = 0; i < 8; i++) simTick(15);
    refreshCastleUI();
  });
  document.getElementById('lc-save')?.addEventListener('click', () => {
    if (typeof saveLivingCastleWorld === 'function') saveLivingCastleWorld();
    showToast('Living Castle world saved!');
  });
  document.getElementById('lc-reset')?.addEventListener('click', () => {
    if (typeof resetLivingCastleWorld === 'function') resetLivingCastleWorld();
    refreshCastleUI();
    showToast('Living Castle world reset!');
  });

  refreshCastleUI();
  setInterval(refreshCastleUI, 750);
});
window.startBoxWallTool = function () {
  if (typeof ensureBoxWalls === 'function') ensureBoxWalls();
  state.boxWallDraft = [];
  if (state.dragClamp) state.false = false;
  setTool('box_wall');
  if (typeof showToast === 'function') showToast('Box Wall: klikni 4 točke na podu');
};
window.clearBoxWalls = function () {
  state.boxWalls = [];
  state.boxWallDraft = [];
  if (typeof pushHistory === 'function') pushHistory();
  if (typeof showToast === 'function') showToast('Box Walls obrisani');
};
