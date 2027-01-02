// rules.js — Data-driven Hitbox + State Machine + PHYSICS_MODES dispatcher + Sim Effects

function hitTestEntityPart(entity, blueprint, wx, wy) {
  const lx = wx - entity.x;
  const ly = wy - (entity.y - (entity.z || 0));

  for (const [partName, box] of Object.entries(blueprint.hitboxes || {})) {
    if (lx >= box.x && lx <= box.x + box.w && ly >= box.y && ly <= box.y + box.h) {
      return partName;
    }
  }
  return null;
}

function getEntityStateDef(entity, blueprint) {
  const curState = entity.state || 'idle';
  return blueprint.states?.[curState] || null;
}

function enterEntityState(entity, blueprint, nextStateName, ctx = {}) {
  const nextDef = blueprint.states?.[nextStateName];
  if (!nextDef) return false;

  // Call exit() on old physics mode if defined
  const prevDef = getEntityStateDef(entity, blueprint);
  const prevMode = prevDef ? PHYSICS_MODES[prevDef.physics] : null;
  if (prevMode?.exit) {
    prevMode.exit(entity, blueprint, prevDef.params || {}, ctx);
  }

  entity.state = nextStateName;
  if (!ctx?.keepAnim) { entity.animState = nextDef.anim || nextStateName; }
  if (!ctx?.keepAnim) { entity.animTime = 0; }
  entity.physicsMode = nextDef.physics || 'grounded';

  // Call enter() on new physics mode
  const nextMode = PHYSICS_MODES[entity.physicsMode];
  if (nextMode?.enter) {
    nextMode.enter(entity, blueprint, nextDef.params || {}, ctx);
  }
  return true;
}

function triggerEntityEvent(entity, blueprint, eventName, ctx = {}) {
  const curState = entity.state || 'idle';

  const rule = (blueprint.rules || []).find(r => {
    if (r.from !== '*' && r.from !== curState) return false;
    if (r.on !== eventName) return false;
    if (r.part && r.part !== ctx.part) return false;
    if (r.minSpeed != null && (ctx.speed ?? 0) < r.minSpeed) return false;
    if (r.maxSpeed != null && (ctx.speed ?? 0) > r.maxSpeed) return false;
    if (r.value != null && (ctx.value ?? 0) < r.value) return false;
    return true;
  });

  if (!rule) return false;

  // Pass cursor velocity into enter() context if rule requests impulse
  const nextCtx = { ...ctx };
  if (rule.impulse === 'cursor' && ctx.vx == null && entity._cursorVx != null) {
    nextCtx.vx = entity._cursorVx;
    nextCtx.vy = entity._cursorVy;
  }

  nextCtx.keepAnim = !!(rule.keepAnim || blueprint.states?.[rule.to]?.keepAnim);
  const __ok = enterEntityState(entity, blueprint, rule.to, nextCtx);

  if (__ok && typeof executeRuleSimEffects === 'function') {
    executeRuleSimEffects(rule, { entity, event: eventName, ctx: nextCtx });
  }

  if (eventName !== 'switch') {
    const __sw = (blueprint.rules || []).find(r => (r.from === rule.to || r.from === '*') && r.on === 'switch');
    if (__sw && __sw.to && __sw.to !== rule.to) {
      enterEntityState(entity, blueprint, __sw.to, { ...nextCtx, keepAnim: !!(__sw.keepAnim || blueprint.states?.[__sw.to]?.keepAnim) });
    }
  }
  return __ok;
}

// Call once per frame for each blueprint entity
function updateEntityBlueprint(entity, blueprint, dt) {
  const stateDef = getEntityStateDef(entity, blueprint);
  if (!stateDef) return;

  // 1) Run active physics mode update
  const mode = PHYSICS_MODES[stateDef.physics || 'grounded'];
  if (mode?.update) {
    mode.update(entity, blueprint, dt, stateDef.params || {});
  }

  // 2) Smoothly recover squash & stretch back to 1
  if (entity.squashX != null && entity.squashX !== 1) {
    entity.squashX += (1 - entity.squashX) * Math.min(1, dt * 14);
  }
  if (entity.squashY != null && entity.squashY !== 1) {
    entity.squashY += (1 - entity.squashY) * Math.min(1, dt * 14);
  }

  // 3) Advance one-shot animation chain ('onFinish')
  const anim = state.animations[entity.animState];
  if (anim && anim.loopMode === 'once' && stateDef.onFinish) {
    const frames = getAnimFramesForPlayer(anim).frames;
    if (frames && frames.length > 0) {
      const duration = frames.length / getAnimFps(anim, entity.dir || 'S');
      if (entity.animTime >= duration) {
        enterEntityState(entity, blueprint, stateDef.onFinish);
      }
    }
  }
}

// Pointer helpers to forward directly from your canvas listeners
function pointerDownEntity(entity, blueprint, wx, wy) {
  const part = hitTestEntityPart(entity, blueprint, wx, wy);
  if (!part) return false;
  return triggerEntityEvent(entity, blueprint, 'pointerdown', { part, wx, wy });
}

function pointerMoveEntity(entity, blueprint, wx, wy, dt) {
  const stateDef = getEntityStateDef(entity, blueprint);
  const mode = stateDef ? PHYSICS_MODES[stateDef.physics] : null;
  if (mode?.pointerMove) {
    mode.pointerMove(entity, blueprint, stateDef.params || {}, wx, wy, dt);
  }
}

function pointerUpEntity(entity, blueprint, wx, wy) {
  const vx = entity._cursorVx || 0;
  const vy = entity._cursorVy || 0;
  const speed = Math.hypot(vx, vy);
  return triggerEntityEvent(entity, blueprint, 'pointerup', { wx, wy, vx, vy, speed });
}