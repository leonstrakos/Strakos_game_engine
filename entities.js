// entities.js — Entity Manager, Persistent Save, Perch Zones & 2.5D Rendering (shared animation editor frames)

const SAVE_KEY = 'isocraft_runtime_save_v1';

function ensureEntitiesState() {
  if (!Array.isArray(state.entities)) state.entities = [];
  if (!Array.isArray(state.perchZones)) state.perchZones = [];
  if (state.viewAngle == null) state.viewAngle = 0;
}

function createEntity(opts) {
  ensureEntitiesState();
  return {
    id: opts.id || `ent_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    type: opts.type || 'ball',
    blueprintId: opts.blueprintId || opts.type || 'ball',
    simId: opts.simId || null,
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
      id: e.id, type: e.type, blueprintId: e.blueprintId, simId: e.simId || null,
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
    const bp = ENTITY_BLUEPRINTS?.[ent.blueprintId];
    if (bp && typeof updateEntityBlueprint === 'function') {
      updateEntityBlueprint(ent, bp, dt);
    }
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

// Zaključava walk/input dok je entitet u zraku, bačen ili držan
function isEntityAirLocked(ent) {
  if (!ent) return false;
  if (ent.physicsMode === 'held_air' || ent.physicsMode === 'held_wrist' || ent.physicsMode === 'ballistic') {
    return true;
  }
  return (ent.z || 0) > 1;
}

// Provjera je li točka (px, py) unutar romba od 4 kuta (NW, NE, SE, SW)
function isInsideFloorDiamond(px, py, corners) {
  if (!Array.isArray(corners) || corners.length < 3) return true;
  let inside = false;
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const xi = corners[i].x, yi = corners[i].y;
    const xj = corners[j].x, yj = corners[j].y;
    const intersect = ((yi > py) !== (yj > py)) &&
      (px < (xj - xi) * (py - yi) / ((yj - yi) || 0.0001) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

// STRICT: samo jester smije koristiti state.animations; svi ostali objekti koriste ISKLJUČIVO svoj bp.animations
function resolveEntityAnimFrame(ent, bp) {
  const isJester = ent.type === 'jester' || ent.blueprintId === 'jester';
  const bank = isJester ? (bp?.animations || state.animations) : bp?.animations;
  if (!bank) return null;

  const animKey = bp?.states?.[ent.state]?.anim || ent.animState || 'idle';
  const anim = bank[animKey] || bank.idle;
  if (!anim) return null;

  const dir = ent.dir || state.selectedAnimDir || 'S';
  const frames = (typeof getAnimFrames === 'function')
    ? getAnimFrames(anim, dir)
    : (anim.directions?.[dir]?.length ? anim.directions[dir] : anim.frames);

  if (!frames || frames.length === 0) return null;
  const fps = (typeof getAnimFps === 'function') ? getAnimFps(anim, dir) : (anim.fps || 8);
  const idx = Math.floor((ent.animTime || 0) * fps) % frames.length;
  const f = frames[idx];
  const img = f?.img || f;
  if (img && img.complete && img.naturalWidth > 0) return img;
  return null;
}

// Debug helper — pozovi kad mijenjaš Physics Tuner ili bacaš jestera
function logEntityPhysics(ent, label = 'PHYSICS') {
  const bp = ENTITY_BLUEPRINTS?.[ent?.blueprintId];
  const st = bp?.states?.[ent?.state];
  console.log(`[${label}]`, {
    id: ent?.id,
    state: ent?.state,
    mode: ent?.physicsMode,
    z: +(ent?.z || 0).toFixed(1),
    vx: +(ent?.vx || 0).toFixed(1),
    vy: +(ent?.vy || 0).toFixed(1),
    vz: +(ent?.vz || 0).toFixed(1),
    params: st?.params || null
  });
}


function drawEntitiesYSorted(c) {
  ensureEntitiesState();
  const sorted = [...state.entities].sort((a, b) => a.y - b.y);
  for (const ent of sorted) {
    drawEntityShadow(c, ent);

    const bp = ENTITY_BLUEPRINTS?.[ent.blueprintId];
    const drawX = Math.round(ent.x);
    const drawY = Math.round(ent.y - (ent.z || 0));

    c.save();
    c.translate(drawX, drawY);
    c.scale(ent.squashX || 1, ent.squashY || 1);

    if (ent.type === 'jester') {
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
      }
    } else {
      const spriteImg = resolveEntityAnimFrame(ent, bp);
      if (spriteImg) {
        const s = state.player?.scale || 1;
        const w = Math.round(spriteImg.width * s);
        const h = Math.round(spriteImg.height * s);
        c.drawImage(spriteImg, Math.round(-w / 2), -h, w, h);
      } else {
        const r = ent.radius || 10;
        c.fillStyle = ent.color || bp?.color || '#f59e0b';
        c.beginPath();
        c.arc(0, -r, r, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(255,255,255,0.45)';
        c.beginPath();
        c.arc(-r * 0.3, -r * 1.3, r * 0.28, 0, Math.PI * 2);
        c.fill();
      }

      if (false && ent.simId) {
        const r = ent.radius || 10;
        c.font = 'bold 9px monospace';
        c.textAlign = 'center';
        c.fillStyle = '#f8fafc';
        c.fillText(ent.simId, 0, -r * 2 - 4);
      }
    }
    c.restore();
  }
}