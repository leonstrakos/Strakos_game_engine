// game.js — Standalone full-screen runtime loop, crisp pixel zoom, Q/E rotation, C calibration & entity grabbing

const gameCanvas = document.getElementById('canvas');
const gctx = gameCanvas.getContext('2d');

let grabbedEntity = null;
let lastFrameTime = performance.now();
let saveTimer = 0;

function resizeGameCanvas() {
  gameCanvas.width = window.innerWidth;
  gameCanvas.height = window.innerHeight;
  gctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resizeGameCanvas);
resizeGameCanvas();

function screenToWorld(sx, sy) {
  const cam = state.camera;
  return {
    wx: (sx - gameCanvas.width / 2) / cam.zoom + cam.x,
    wy: (sy - gameCanvas.height / 2) / cam.zoom + cam.y
  };
}

if (!loadEntitiesState()) {
  state.entities = [
    createEntity({ id: 'jester_1', type: 'jester', blueprintId: 'jester', x: 0, y: 40, radius: 14 }),
    createEntity({ id: 'ball_1', type: 'ball', blueprintId: 'ball', x: 80, y: 50, z: 40, radius: 10, color: '#ef4444' })
  ];
}
state.perchZones = [
  { id: 'chandelier_1', x: -110, y: 20, z: 120, radius: 34 }
];
state.camera.zoom = 2;

gameCanvas.addEventListener('wheel', e => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
  state.camera.zoom = Math.max(0.5, Math.min(6, state.camera.zoom * factor));
}, { passive: false });

window.addEventListener('keydown', e => {
  if (e.key === 'q' || e.key === 'Q') rotateViewAngle(-1);
  else if (e.key === 'e' || e.key === 'E') rotateViewAngle(1);
  else if (e.key === 'c' || e.key === 'C') {
    viewCalib.active = !viewCalib.active;
    viewCalib.draftPts = [];
    showToast(viewCalib.active ? 'Click 4 floor corners (NW, NE, SE, SW)' : 'Calibration cancelled');
  }
});

gameCanvas.addEventListener('pointerdown', e => {
  const { wx, wy } = screenToWorld(e.clientX, e.clientY);

  if (viewCalib.active) {
    viewCalib.draftPts.push({ x: wx, y: wy });
    if (viewCalib.draftPts.length === 4) {
      setViewCalibration(state.viewAngle || 0, viewCalib.draftPts);
      viewCalib.active = false;
      viewCalib.draftPts = [];
      showToast(`Saved 4-corner calibration for angle ${(state.viewAngle || 0) * 45}°`);
    }
    return;
  }

  const ordered = [...state.entities].sort((a, b) => b.y - a.y);
  for (const ent of ordered) {
    const bp = ENTITY_BLUEPRINTS[ent.blueprintId];
    if (!bp) continue;
    if (pointerDownEntity(ent, bp, wx, wy)) {
      grabbedEntity = ent;
      ent.perchedOn = null;
      gameCanvas.setPointerCapture(e.pointerId);
      return;
    }
  }
});

gameCanvas.addEventListener('pointermove', e => {
  if (!grabbedEntity) return;
  const { wx, wy } = screenToWorld(e.clientX, e.clientY);
  const bp = ENTITY_BLUEPRINTS[grabbedEntity.blueprintId];
  if (bp) pointerMoveEntity(grabbedEntity, bp, wx, wy, 1 / 60);
});

function releaseGrab(wx, wy) {
  if (!grabbedEntity) return;
  const ent = grabbedEntity;
  const bp = ENTITY_BLUEPRINTS[ent.blueprintId];
  grabbedEntity = null;
  if (bp) {
    if (!checkPerchSnap(ent, bp)) {
      pointerUpEntity(ent, bp, wx, wy);
    }
  }
  saveEntitiesState();
}

gameCanvas.addEventListener('pointerup', e => {
  const { wx, wy } = screenToWorld(e.clientX, e.clientY);
  releaseGrab(wx, wy);
});
gameCanvas.addEventListener('pointercancel', () => releaseGrab(0, 0));

document.getElementById('btn-spawn-ball').addEventListener('click', () => {
  state.entities.push(createEntity({
    type: 'ball', blueprintId: 'ball',
    x: (Math.random() - 0.5) * 120, y: 40, z: 90,
    color: `hsl(${Math.floor(Math.random() * 360)}, 80%, 58%)`
  }));
  saveEntitiesState();
});

document.getElementById('btn-reset-save').addEventListener('click', () => {
  localStorage.removeItem(SAVE_KEY);
  location.reload();
});

document.getElementById('input-room-json').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const data = JSON.parse(ev.target.result);
      if (data.blueprints && typeof ENTITY_BLUEPRINTS !== 'undefined') {
        Object.assign(ENTITY_BLUEPRINTS, data.blueprints);
      }
      if (data.animations && typeof deserializeAnimations === 'function') {
        deserializeAnimations(data.animations);
      }
      if (Array.isArray(data.images)) {
        state.images = data.images.map(m => {
          const img = new Image(); img.src = m.src;
          return { ...m, img };
        });
      }
      showToast(`Loaded room: ${file.name}`);
    } catch (err) {
      showToast('Invalid JSON file');
    }
  };
  reader.readAsText(file);
});

window.addEventListener('beforeunload', saveEntitiesState);

function gameLoop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;

  updateAllEntities(dt);

  saveTimer += dt;
  if (saveTimer >= 3) {
    saveTimer = 0;
    saveEntitiesState();
  }

  gctx.imageSmoothingEnabled = false;
  gctx.fillStyle = '#0f172a';
  gctx.fillRect(0, 0, gameCanvas.width, gameCanvas.height);

  gctx.save();
  gctx.translate(Math.round(gameCanvas.width / 2), Math.round(gameCanvas.height / 2));
  gctx.scale(state.camera.zoom, state.camera.zoom);
  gctx.translate(Math.round(-state.camera.x), Math.round(-state.camera.y));

  for (const layer of (state.images || [])) {
    if (!layer.visible || !layer.img?.complete) continue;
    const w = layer.img.width * (layer.scale || 1);
    const h = layer.img.height * (layer.scale || 1);
    gctx.globalAlpha = layer.opacity ?? 1;
    gctx.drawImage(layer.img, Math.round(layer.x - w / 2), Math.round(layer.y - h / 2), Math.round(w), Math.round(h));
    gctx.globalAlpha = 1;
  }

  for (const pz of (state.perchZones || [])) {
    gctx.strokeStyle = 'rgba(250, 204, 21, 0.4)';
    gctx.lineWidth = 1 / state.camera.zoom;
    gctx.beginPath();
    gctx.arc(pz.x, pz.y - pz.z, pz.radius, 0, Math.PI * 2);
    gctx.stroke();
  }

  drawCalibrationOverlay(gctx);
  drawEntitiesYSorted(gctx);
  gctx.restore();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);