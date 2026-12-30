
/* IS HTIS ADDED????
const dragCtrl = {
  active: false,
  mode: 'none', // 'none' | 'wrist' | 'suspend'
  grabOffsetX: 0,
  grabOffsetY: 0,
  startX: 0,
  startY: 0,
  lastX: 0,
  lastY: 0,
  vx: 0,
  vy: 0,
  stopTimer: 0,
  stateTimer: 0,
  grabPart: 'body', // 'body' | 'wrist'
  // Tuning thresholds
  LIFT_THRESHOLD: 18,      // px lifted upward before entering 'suspend'
  MOVE_DEADZONE: 35,       // px/s before directional drag triggers
  THROW_SPEED: 480,        // px/s release speed for violent 'throw'
  FLOOR_SLAM_SPEED: 260,   // downward px/s when pushed into floor -> 'faceFlat'
  STOP_SETTLE_DELAY: 0.14  // seconds stopped while held before 'suspendSettle'
};

// Optional helper: call on pointerdown to check if clicking player or wrist
function startPlayerGrab(wx, wy, isWrist = false) {
  dragCtrl.active = true;
  dragCtrl.grabPart = isWrist ? 'wrist' : 'body';
  dragCtrl.startX = wx;
  dragCtrl.startY = wy;
  dragCtrl.lastX = wx;
  dragCtrl.lastY = wy;
  dragCtrl.vx = 0;
  dragCtrl.vy = 0;
  dragCtrl.stopTimer = 0;

  if (isWrist) {
    dragCtrl.mode = 'wrist';
    setPlayerAnim('wristDrag');
  } else {
    dragCtrl.mode = 'suspend';
    setPlayerAnim('suspend');
  }
}

function setPlayerAnim(name) {
  if (!state.animations[name]) return;
  if (state.player.animState !== name) {
    state.player.animState = name;
    state.player.animTime = 0;
  }
}

function updatePlayerGrabMove(wx, wy, dt) {
  if (!dragCtrl.active || dt <= 0) return;

  const dx = wx - dragCtrl.lastX;
  const dy = wy - dragCtrl.lastY;
  // Smooth velocity over a couple frames for cleaner throw & direction detection
  dragCtrl.vx = dragCtrl.vx * 0.6 + (dx / dt) * 0.4;
  dragCtrl.vy = dragCtrl.vy * 0.6 + (dy / dt) * 0.4;
  dragCtrl.lastX = wx;
  dragCtrl.lastY = wy;

  const p = state.player;
  const totalLift = dragCtrl.startY - wy; // positive = pulled upward
  const speed = Math.hypot(dragCtrl.vx, dragCtrl.vy);

  // Move player with cursor (clamp so you don't drag below floor level y > p.floorY)
  if (p.floorY == null) p.floorY = p.y;
  p.x = wx;
  p.y = Math.min(p.floorY, wy);
  p.z = Math.max(0, p.floorY - p.y); // height above floor

  // 1) If grabbed by wrist on the floor:
  if (dragCtrl.mode === 'wrist') {
    if (totalLift >= dragCtrl.LIFT_THRESHOLD) {
      // Lifted him up -> enter suspend & full air sequence
      dragCtrl.mode = 'suspend';
      setPlayerAnim('suspend');
      return;
    }
    if (Math.abs(dragCtrl.vx) > dragCtrl.MOVE_DEADZONE) {
      p.dir = dragCtrl.vx >= 0 ? 'E' : 'W';
      setPlayerAnim('wristDrag');
    }
    return;
  }

  // 2) Air / Suspend Sequence:
  // Check if pushed hard into the floor while holding
  if (p.z <= 2 && dragCtrl.vy > dragCtrl.FLOOR_SLAM_SPEED) {
    dragCtrl.active = false;
    dragCtrl.mode = 'none';
    setPlayerAnim('faceFlat');
    return;
  }

  // Check if stopped moving while still holding
  if (speed < dragCtrl.MOVE_DEADZONE) {
    dragCtrl.stopTimer += dt;
    if (dragCtrl.stopTimer >= dragCtrl.STOP_SETTLE_DELAY) {
      if (p.animState !== 'suspend' && p.animState !== 'suspendSettle') {
        setPlayerAnim('suspendSettle');
        dragCtrl.stateTimer = 0.25; // length of settle transition before looping suspend
      } else if (p.animState === 'suspendSettle') {
        dragCtrl.stateTimer -= dt;
        if (dragCtrl.stateTimer <= 0) setPlayerAnim('suspend');
      }
    }
    return;
  }

  // Actively dragging in a direction -> pick matching animation
  dragCtrl.stopTimer = 0;
  const vx = dragCtrl.vx;
  const vy = dragCtrl.vy;

  if (vy > dragCtrl.MOVE_DEADZONE && Math.abs(vx) > dragCtrl.MOVE_DEADZONE * 0.6) {
    // Diagonal down-left / down-right
    p.dir = vx >= 0 ? 'E' : 'W';
    setPlayerAnim(vx >= 0 ? 'dragDownRight' : 'dragDownLeft');
  } else if (Math.abs(vy) > Math.abs(vx)) {
    // Primarily up or down
    setPlayerAnim(vy < 0 ? 'dragUp' : 'dragDown');
  } else {
    // Primarily left or right
    p.dir = vx >= 0 ? 'E' : 'W';
    setPlayerAnim(vx >= 0 ? 'dragRight' : 'dragLeft');
  }
}

function endPlayerGrab() {
  if (!dragCtrl.active) return;
  const p = state.player;
  const speed = Math.hypot(dragCtrl.vx, dragCtrl.vy);
  const wasWrist = dragCtrl.mode === 'wrist';

  dragCtrl.active = false;
  dragCtrl.mode = 'none';

  // If on the floor already:
  if (p.z <= 2) {
    if (wasWrist && Math.abs(dragCtrl.vx) > dragCtrl.MOVE_DEADZONE) {
      // Quick wrist tug sideways -> throw & fall
      p.vx = dragCtrl.vx * 0.5;
      setPlayerAnim('throw');
    } else if (dragCtrl.vy > dragCtrl.FLOOR_SLAM_SPEED) {
      setPlayerAnim('faceFlat');
    } else {
      setPlayerAnim('floorSettle');
    }
    return;
  }

  // Released in mid-air:
  p.vx = dragCtrl.vx * 0.45;
  p.vz = -dragCtrl.vy * 0.35; // upward fling if released while moving up

  if (speed >= dragCtrl.THROW_SPEED) {
    p.dir = dragCtrl.vx >= 0 ? 'E' : 'W';
    setPlayerAnim('throw');
  } else {
    setPlayerAnim('letGo');
  }
} WITH THIS ??? Hitboxes (Clickpoint Regions) — named boxes/circles drawn on top of your sprite (head, body, wrist_left, wrist_right, feet).

States — named states that bind an animation + physics mode (idle, suspend, wristDrag, thrown, faceFlat, perched).

Rules (Transitions) — simple WHEN [event] ON [hitbox] → DO [physics action] & GO TO [state]./*


//rules.js
// rules.js — Data-driven Hitbox + State Machine Rule Engine

function hitTestEntityPart(entity, blueprint, wx, wy) {
  // Coordinates relative to entity's rendered floor anchor (x, y - z)
  const lx = wx - entity.x;
  const ly = wy - (entity.y - (entity.z || 0));

  for (const [partName, box] of Object.entries(blueprint.hitboxes || {})) {
    if (lx >= box.x && lx <= box.x + box.w && ly >= box.y && ly <= box.y + box.h) {
      return partName;
    }
  }
  return null;
}

function triggerEntityEvent(entity, blueprint, eventName, ctx = {}) {
  const curState = entity.state || 'idle';

  // Find the first matching rule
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

  // Apply transition
  const nextStateDef = blueprint.states?.[rule.to];
  if (!nextStateDef) return false;

  entity.state = rule.to;
  entity.animState = nextStateDef.anim || rule.to;
  entity.animTime = 0;
  entity.physicsMode = nextStateDef.physics || 'grounded';

  // Optional physics impulse on transition (e.g. throw / kick)
  if (rule.impulse === 'cursor' && ctx.vx != null) {
    entity.vx = ctx.vx * 0.45;
    entity.vz = -(ctx.vy || 0) * 0.35;
  }

  return true;
}

// Call once per frame inside your update loop to handle 'onFinish' chains
function updateEntityStateChain(entity, blueprint, dt) {
  const stateDef = blueprint.states?.[entity.state];
  const anim = state.animations[entity.animState];
  if (!stateDef || !anim || anim.loopMode !== 'once') return;

  const frames = getAnimFramesForPlayer(anim).frames;
  if (!frames || frames.length === 0) return;

  const duration = frames.length / getAnimFps(anim, state.player.dir);
  if (entity.animTime >= duration && stateDef.onFinish) {
    const next = stateDef.onFinish;
    const nextDef = blueprint.states?.[next];
    entity.state = next;
    entity.animState = nextDef?.anim || next;
    entity.animTime = 0;
    entity.physicsMode = nextDef?.physics || 'grounded';
  }
}

// physics-modes.js — Pluggable physics state extensions for any Blueprint entity

const PHYSICS_MODES = {
  // 1) Normal floor-bound state
  grounded: {
    enter(ent) {
      ent.vx = 0; ent.vy = 0; ent.vz = 0;
      ent.z = 0;
    },
    update(ent, bp, dt) {
      // Floor friction / stay grounded
      ent.z = 0;
    }
  },

  // 2) Held by wrist on the floor (tracks sideways pull, emits 'lift_above' if pulled up)
  held_wrist: {
    enter(ent, bp, params, ctx) {
      ent._startY = ctx.wy ?? ent.y;
      ent._lastX = ctx.wx ?? ent.x;
      ent._lastY = ctx.wy ?? ent.y;
      ent._cursorVx = 0; ent._cursorVy = 0;
    },
    pointerMove(ent, bp, params, wx, wy, dt) {
      if (dt <= 0) return;
      const dx = wx - ent._lastX;
      const dy = wy - ent._lastY;
      ent._cursorVx = ent._cursorVx * 0.6 + (dx / dt) * 0.4;
      ent._cursorVy = ent._cursorVy * 0.6 + (dy / dt) * 0.4;
      ent._lastX = wx; ent._lastY = wy;

      ent.x = wx;
      const lift = ent._startY - wy;
      if (Math.abs(ent._cursorVx) > (params.moveDeadzone ?? 35)) {
        ent.dir = ent._cursorVx >= 0 ? 'E' : 'W';
      }
      if (lift >= (params.liftThreshold ?? 18)) {
        // Let the JSON rules decide what state comes next!
        triggerEntityEvent(ent, bp, 'lift_above', { value: lift, wx, wy });
      }
    }
  },

  // 3) Suspended in mid-air (directional drag anims, stop-to-settle, floor slam)
  held_air: {
    enter(ent, bp, params, ctx) {
      ent._floorY = ent._floorY ?? ent.y;
      ent._lastX = ctx.wx ?? ent.x;
      ent._lastY = ctx.wy ?? ent.y;
      ent._cursorVx = 0; ent._cursorVy = 0;
      ent._stopTimer = 0;
    },
    pointerMove(ent, bp, params, wx, wy, dt) {
      if (dt <= 0) return;
      const dx = wx - ent._lastX;
      const dy = wy - ent._lastY;
      ent._cursorVx = ent._cursorVx * 0.6 + (dx / dt) * 0.4;
      ent._cursorVy = ent._cursorVy * 0.6 + (dy / dt) * 0.4;
      ent._lastX = wx; ent._lastY = wy;

      ent.x = wx;
      ent.y = Math.min(ent._floorY, wy);
      ent.z = Math.max(0, ent._floorY - ent.y);

      const speed = Math.hypot(ent._cursorVx, ent._cursorVy);
      const deadzone = params.moveDeadzone ?? 35;
      const anims = params.dirAnims || {};

      // Emit 'slam_floor' if pushed hard downward into the ground
      if (ent.z <= 2 && ent._cursorVy > (params.floorSlamSpeed ?? 260)) {
        triggerEntityEvent(ent, bp, 'slam_floor', { speed, vx: ent._cursorVx, vy: ent._cursorVy });
        return;
      }

      if (speed < deadzone) {
        ent._stopTimer += dt;
        if (ent._stopTimer >= (params.stopSettleDelay ?? 0.14)) {
          if (anims.idle && ent.animState !== anims.idle && ent.animState !== anims.settle) {
            ent.animState = anims.settle || anims.idle;
            ent.animTime = 0;
          }
        }
        return;
      }

      ent._stopTimer = 0;
      const vx = ent._cursorVx, vy = ent._cursorVy;
      let nextAnim = anims.idle;

      if (vy > deadzone && Math.abs(vx) > deadzone * 0.6) {
        ent.dir = vx >= 0 ? 'E' : 'W';
        nextAnim = vx >= 0 ? anims.downRight : anims.downLeft;
      } else if (Math.abs(vy) > Math.abs(vx)) {
        nextAnim = vy < 0 ? anims.up : anims.down;
      } else {
        ent.dir = vx >= 0 ? 'E' : 'W';
        nextAnim = vx >= 0 ? anims.right : anims.left;
      }

      if (nextAnim && ent.animState !== nextAnim) {
        ent.animState = nextAnim;
        ent.animTime = 0;
      }
    }
  },

  // 4) Free-falling / thrown 2.5D physics (gravity, bounce, floor friction, wall ricochet)
  ballistic: {
    enter(ent, bp, params, ctx) {
      if (ctx.vx != null) ent.vx = ctx.vx * 0.45;
      if (ctx.vy != null) ent.vz = -ctx.vy * 0.35;
    },
    update(ent, bp, dt, params) {
      const gravity = params.gravity ?? 650;
      const bounce = params.bounce ?? 0.45;
      const friction = params.friction ?? 0.85;

      ent.x += (ent.vx || 0) * dt;
      ent.y += (ent.vy || 0) * dt;
      ent.vz = (ent.vz || 0) - gravity * dt;
      ent.z = (ent.z || 0) + ent.vz * dt;

      if (ent.z <= 0) {
        const impactSpeed = Math.abs(ent.vz);
        ent.z = 0;
        if (impactSpeed > 60 && bounce > 0) {
          ent.vz = impactSpeed * bounce;
          ent.vx *= friction;
          ent.vy *= friction;
          ent.squashX = 1.25; ent.squashY = 0.75; // tactile squash on bounce
        } else {
          ent.vz = 0;
          triggerEntityEvent(ent, bp, 'hit_floor', { speed: impactSpeed });
        }
      }
    }
  },

  // 5) Perched / stuck on a chandelier or elevated prop (zero gravity until grabbed)
  perched: {
    enter(ent) { ent.vx = 0; ent.vy = 0; ent.vz = 0; },
    update(ent, bp, dt) {
      ent.perchTimer = (ent.perchTimer || 0) + dt;
    }
  }
};*/



// physics-modes.js — Pluggable physics state extensions for any Blueprint entity.
// Add new custom behaviors here (or paste a block we write) and reference them by name in JSON.

const PHYSICS_MODES = {
  // 1) Normal floor-bound state
  grounded: {
    enter(ent) {
      ent.vx = 0; ent.vy = 0; ent.vz = 0;
      ent.z = 0;
    },
    update(ent) {
      ent.z = 0;
    }
  },

  // 2) Held by wrist on the floor (tracks sideways pull, emits 'lift_above' if pulled up)
  held_wrist: {
    enter(ent, bp, params, ctx = {}) {
      ent._startY = ctx.wy ?? ent.y;
      ent._lastX = ctx.wx ?? ent.x;
      ent._lastY = ctx.wy ?? ent.y;
      ent._cursorVx = 0; ent._cursorVy = 0;
    },
    pointerMove(ent, bp, params, wx, wy, dt) {
      if (dt <= 0) return;
      const dx = wx - ent._lastX;
      const dy = wy - ent._lastY;
      ent._cursorVx = ent._cursorVx * 0.6 + (dx / dt) * 0.4;
      ent._cursorVy = ent._cursorVy * 0.6 + (dy / dt) * 0.4;
      ent._lastX = wx; ent._lastY = wy;

      ent.x = wx;
      const lift = ent._startY - wy;
      if (Math.abs(ent._cursorVx) > (params.moveDeadzone ?? 35)) {
        ent.dir = ent._cursorVx >= 0 ? 'E' : 'W';
      }
      if (lift >= (params.liftThreshold ?? 18)) {
        triggerEntityEvent(ent, bp, 'lift_above', {
          value: lift, wx, wy, vx: ent._cursorVx, vy: ent._cursorVy
        });
      }
    }
  },

  // 3) Suspended in mid-air (directional drag anims, stop-to-settle, floor slam)
  held_air: {
    enter(ent, bp, params, ctx = {}) {
      ent._floorY = ent._floorY ?? ent.y;
      ent._lastX = ctx.wx ?? ent.x;
      ent._lastY = ctx.wy ?? ent.y;
      ent._cursorVx = 0; ent._cursorVy = 0;
      ent._stopTimer = 0;
    },
    pointerMove(ent, bp, params, wx, wy, dt) {
      if (dt <= 0) return;
      const dx = wx - ent._lastX;
      const dy = wy - ent._lastY;
      ent._cursorVx = ent._cursorVx * 0.6 + (dx / dt) * 0.4;
      ent._cursorVy = ent._cursorVy * 0.6 + (dy / dt) * 0.4;
      ent._lastX = wx; ent._lastY = wy;

      ent.x = wx;
      ent.y = Math.min(ent._floorY, wy);
      ent.z = Math.max(0, ent._floorY - ent.y);

      const speed = Math.hypot(ent._cursorVx, ent._cursorVy);
      const deadzone = params.moveDeadzone ?? 35;
      const anims = params.dirAnims || {};

      // Emit 'slam_floor' if pushed hard downward into the ground
      if (ent.z <= 2 && ent._cursorVy > (params.floorSlamSpeed ?? 260)) {
        triggerEntityEvent(ent, bp, 'slam_floor', {
          speed, vx: ent._cursorVx, vy: ent._cursorVy
        });
        return;
      }

      if (speed < deadzone) {
        ent._stopTimer += dt;
        if (ent._stopTimer >= (params.stopSettleDelay ?? 0.14)) {
          if (anims.idle && ent.animState !== anims.idle && ent.animState !== anims.settle) {
            ent.animState = anims.settle || anims.idle;
            ent.animTime = 0;
          }
        }
        return;
      }

      ent._stopTimer = 0;
      const vx = ent._cursorVx, vy = ent._cursorVy;
      let nextAnim = anims.idle;

      if (vy > deadzone && Math.abs(vx) > deadzone * 0.6) {
        ent.dir = vx >= 0 ? 'E' : 'W';
        nextAnim = vx >= 0 ? anims.downRight : anims.downLeft;
      } else if (Math.abs(vy) > Math.abs(vx)) {
        nextAnim = vy < 0 ? anims.up : anims.down;
      } else {
        ent.dir = vx >= 0 ? 'E' : 'W';
        nextAnim = vx >= 0 ? anims.right : anims.left;
      }

      if (nextAnim && ent.animState !== nextAnim) {
        ent.animState = nextAnim;
        ent.animTime = 0;
      }
    }
  },

  // 4) Free-falling / thrown 2.5D physics (gravity, bounce, floor friction, squash)
  ballistic: {
    enter(ent, bp, params, ctx = {}) {
      if (ctx.vx != null) ent.vx = ctx.vx * (params.throwScaleX ?? 0.45);
      if (ctx.vy != null) ent.vz = -ctx.vy * (params.throwScaleZ ?? 0.35);
    },
    update(ent, bp, dt, params) {
      const gravity = params.gravity ?? 650;
      const bounce = params.bounce ?? 0.45;
      const friction = params.friction ?? 0.85;

      ent.x += (ent.vx || 0) * dt;
      ent.y += (ent.vy || 0) * dt;
      ent.vz = (ent.vz || 0) - gravity * dt;
      ent.z = (ent.z || 0) + ent.vz * dt;

      if (ent.z <= 0) {
        const impactSpeed = Math.abs(ent.vz);
        ent.z = 0;
        if (impactSpeed > 60 && bounce > 0) {
          ent.vz = impactSpeed * bounce;
          ent.vx *= friction;
          ent.vy *= friction;
          ent.squashX = 1.25;
          ent.squashY = 0.75;
        } else {
          ent.vz = 0;
          triggerEntityEvent(ent, bp, 'hit_floor', { speed: impactSpeed });
        }
      }
    }
  },

  // 5) Perched / stuck on a chandelier or elevated prop (zero gravity until grabbed)
  perched: {
    enter(ent) {
      ent.vx = 0; ent.vy = 0; ent.vz = 0;
    },
    update(ent, bp, dt) {
      ent.perchTimer = (ent.perchTimer || 0) + dt;
    }
  }
};


// rules.js — Data-driven Hitbox + State Machine + PHYSICS_MODES dispatcher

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
  entity.animState = nextDef.anim || nextStateName;
  entity.animTime = 0;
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

  return enterEntityState(entity, blueprint, rule.to, nextCtx);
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


// grid-calibration.js — 4-Corner Homography Calibration & 8-Angle (tx, ty) Rotation Math

const COMPASS_DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

// Default logical 4-corner unit square (NW -> NE -> SE -> SW)
const UNIT_QUAD = [
  { u: 0, v: 0 },
  { u: 1, v: 0 },
  { u: 1, v: 1 },
  { u: 0, v: 1 }
];

// Solve 3x3 homography matrix mapping (u, v) -> (x, y) from 4 point pairs
function solveHomography(src, dst) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const { u, v } = src[i];
    const { x, y } = dst[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }
  const h = gaussianElimination(A, b);
  if (!h) return null;
  return [
    [h[0], h[1], h[2]],
    [h[3], h[4], h[5]],
    [h[6], h[7], 1]
  ];
}

function invert3x3(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const D = -(b * i - c * h), E = a * i - c * g, F = -(a * h - b * g);
  const G = b * f - c * e, H = -(a * f - c * d), I = a * e - b * d;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-10) return null;
  const inv = 1 / det;
  return [
    [A * inv, D * inv, G * inv],
    [B * inv, E * inv, H * inv],
    [C * inv, F * inv, I * inv]
  ];
}

function applyH(H, x, y) {
  const w = H[2][0] * x + H[2][1] * y + H[2][2];
  return {
    x: (H[0][0] * x + H[0][1] * y + H[0][2]) / w,
    y: (H[1][0] * x + H[1][1] * y + H[1][2]) / w
  };
}

function gaussianElimination(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
    }
    [M[i], M[maxRow]] = [M[maxRow], M[i]];
    if (Math.abs(M[i][i]) < 1e-10) return null;
    for (let k = i + 1; k < n; k++) {
      const f = M[k][i] / M[i][i];
      for (let j = i; j <= n; j++) M[k][j] -= f * M[i][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j];
    x[i] = s / M[i][i];
  }
  return x;
}

// Per-view calibration storage (4 clicked floor corners for each angle 0..7)
const viewCalib = {
  corners: {}, // angle -> [{x,y}, {x,y}, {x,y}, {x,y}]
  H: {},       // angle -> tileToWorld matrix
  Hinv: {},    // angle -> worldToTile matrix
  active: false,
  draftPts: []
};

function setViewCalibration(angle, pts4) {
  if (!Array.isArray(pts4) || pts4.length !== 4) return false;
  const H = solveHomography(UNIT_QUAD, pts4);
  const Hinv = H ? invert3x3(H) : null;
  if (!H || !Hinv) return false;
  viewCalib.corners[angle] = pts4.map(p => ({ ...p }));
  viewCalib.H[angle] = H;
  viewCalib.Hinv[angle] = Hinv;
  return true;
}

function tileToWorld(tx, ty, angle = state.viewAngle || 0) {
  const H = viewCalib.H[angle];
  if (!H) return { x: (tx - 0.5) * 200, y: (ty - 0.5) * 100 };
  return applyH(H, tx, ty);
}

function worldToTile(wx, wy, angle = state.viewAngle || 0) {
  const Hinv = viewCalib.Hinv[angle];
  if (!Hinv) return { tx: wx / 200 + 0.5, ty: wy / 100 + 0.5 };
  const p = applyH(Hinv, wx, wy);
  return { tx: p.x, ty: p.y };
}

// Rotate room cleanly: keeps every ball & jester pinned to its logical floor tile (tx, ty)
function rotateViewAngle(delta) {
  const oldAngle = state.viewAngle || 0;
  const newAngle = (oldAngle + delta + 8) % 8;

  for (const ent of (state.entities || [])) {
    // 1) Convert current world pos to logical tile coords using old angle
    const t = worldToTile(ent.x, ent.y, oldAngle);
    ent.tx = t.tx;
    ent.ty = t.ty;
    // 2) Project logical tile coords back to world pos using new angle
    const w = tileToWorld(ent.tx, ent.ty, newAngle);
    ent.x = w.x;
    ent.y = w.y;
    // 3) Offset entity direction so character keeps facing the same room corner
    const idx = COMPASS_DIRS.indexOf(ent.dir || 'S');
    if (idx !== -1) ent.dir = COMPASS_DIRS[(idx - delta + 8) % 8];
  }

  state.viewAngle = newAngle;
  showToast(`View angle: ${newAngle * 45}° (${COMPASS_DIRS[newAngle]})`);
}

function drawCalibrationOverlay(c) {
  if (!viewCalib.active && viewCalib.draftPts.length === 0) return;
  const angle = state.viewAngle || 0;
  const pts = viewCalib.active ? viewCalib.draftPts : (viewCalib.corners[angle] || []);
  c.save();
  c.strokeStyle = '#38bdf8';
  c.fillStyle = '#38bdf8';
  c.lineWidth = 1.5 / (state.camera.zoom || 1);
  if (pts.length > 1) {
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    if (pts.length === 4) c.closePath();
    c.stroke();
  }
  pts.forEach((p, i) => {
    c.beginPath();
    c.arc(p.x, p.y, 4 / (state.camera.zoom || 1), 0, Math.PI * 2);
    c.fill();
    c.fillText(`C${i + 1}`, p.x + 6, p.y - 4);
  });
  c.restore();
}


//opet app js?? pllace it correcttly 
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
drawCalibrationOverlay(gctx); 



// game.js

// game.js — Standalone full-screen runtime loop, crisp pixel zoom, Q/E rotation & entity grabbing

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

// Seed default Jester + Bouncing Ball + example Chandelier Perch Zone if no save exists
if (!loadEntitiesState()) {
  state.entities = [
    createEntity({ id: 'jester_1', type: 'jester', blueprintId: 'jester', x: 0, y: 40, radius: 14 }),
    createEntity({ id: 'ball_1', type: 'ball', blueprintId: 'ball', x: 80, y: 50, z: 40, radius: 10, color: '#ef4444' })
  ];
}
state.perchZones = [
  { id: 'chandelier_1', x: -110, y: 20, z: 120, radius: 34 }
];
state.camera.zoom = 2; // crisp lived-in pixel zoom

// Crisp scroll-wheel zoom centered on cursor
gameCanvas.addEventListener('wheel', e => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
  state.camera.zoom = Math.max(0.5, Math.min(6, state.camera.zoom * factor));
}, { passive: false });

// Q / E 8-angle view snapping hook
window.addEventListener('keydown', e => {
  if (e.key === 'q' || e.key === 'Q') {
    state.viewAngle = ((state.viewAngle || 0) + 7) % 8;
    showToast(`View angle: ${state.viewAngle * 45}°`);
  } else if (e.key === 'e' || e.key === 'E') {
    state.viewAngle = ((state.viewAngle || 0) + 1) % 8;
    showToast(`View angle: ${state.viewAngle * 45}°`);
  }
});

// Pointer Grab / Drag / Throw
gameCanvas.addEventListener('pointerdown', e => {
  const { wx, wy } = screenToWorld(e.clientX, e.clientY);
  // Test top-most entity first (reverse Y-order)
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

// HUD Controls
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

  // Render
  gctx.imageSmoothingEnabled = false;
  gctx.fillStyle = '#0f172a';
  gctx.fillRect(0, 0, gameCanvas.width, gameCanvas.height);

  gctx.save();
  gctx.translate(Math.round(gameCanvas.width / 2), Math.round(gameCanvas.height / 2));
  gctx.scale(state.camera.zoom, state.camera.zoom);
  gctx.translate(Math.round(-state.camera.x), Math.round(-state.camera.y));

  // Room background images (if loaded from JSON)
  for (const layer of (state.images || [])) {
    if (!layer.visible || !layer.img?.complete) continue;
    const w = layer.img.width * (layer.scale || 1);
    const h = layer.img.height * (layer.scale || 1);
    gctx.globalAlpha = layer.opacity ?? 1;
    gctx.drawImage(layer.img, Math.round(layer.x - w / 2), Math.round(layer.y - h / 2), Math.round(w), Math.round(h));
    gctx.globalAlpha = 1;
  }

  // Subtle visual marker for Perch Zone (e.g. chandelier spot)
  for (const pz of (state.perchZones || [])) {
    gctx.strokeStyle = 'rgba(250, 204, 21, 0.4)';
    gctx.lineWidth = 1 / state.camera.zoom;
    gctx.beginPath();
    gctx.arc(pz.x, pz.y - pz.z, pz.radius, 0, Math.PI * 2);
    gctx.stroke();
  }

  drawEntitiesYSorted(gctx);
  gctx.restore();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);


// idk where this goes place it correctly
if (e.key === 'q' || e.key === 'Q') rotateViewAngle(-1);
else if (e.key === 'e' || e.key === 'E') rotateViewAngle(1);
else if (e.key === 'c' || e.key === 'C') {
  viewCalib.active = !viewCalib.active;
  viewCalib.draftPts = [];
  showToast(viewCalib.active ? 'Click 4 floor corners (NW, NE, SE, SW)' : 'Calibration cancelled');
}


//ponovno wire this into the app.js i gdje treba 
// Inside app.js update loop:
if (state.tool === 'playtest') {
  updateAllEntities(dt);
}
if (state.tool === 'playtest') {
  drawCalibrationOverlay(ctx);
  drawEntitiesYSorted(ctx);
}
if (state.tool === 'playtest') {
  // Forward to pointerDownEntity / pointerMoveEntity / pointerUpEntity
  // (same 5 lines as game.js)
  return;
}





// this ?// blueprint-editor.js — Visual Hitbox Painter, Rule List Panel & Blueprint Export/Import
//wireBlueprintEditorUI()

const bpEditor = {
  entityId: 'jester',
  drawMode: false,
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

// Convert preview canvas pixels <-> sprite anchor coords (0,0 = bottom-center feet)
function previewToAnchor(pc, px, py) {
  return {
    x: Math.round(px - pc.width / 2),
    y: Math.round(py - pc.height)
  };
}

function drawHitboxesOnPreview() {
  const pc = document.getElementById('anim-preview-canvas');
  const bp = getActiveBP();
  if (!pc || !bp) return;
  const pctx = pc.getContext('2d');

  // Existing hitboxes
  pctx.save();
  pctx.font = '10px monospace';
  for (const [name, box] of Object.entries(bp.hitboxes || {})) {
    const sx = pc.width / 2 + box.x;
    const sy = pc.height + box.y;
    pctx.strokeStyle = '#38bdf8';
    pctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
    pctx.lineWidth = 1;
    pctx.fillRect(sx, sy, box.w, box.h);
    pctx.strokeRect(sx, sy, box.w, box.h);
    pctx.fillStyle = '#38bdf8';
    pctx.fillText(name, sx + 2, sy + 10);
  }

  // Active drag rectangle
  if (bpEditor.drawMode && bpEditor.dragging) {
    const x = Math.min(bpEditor.startX, bpEditor.curX);
    const y = Math.min(bpEditor.startY, bpEditor.curY);
    const w = Math.abs(bpEditor.curX - bpEditor.startX);
    const h = Math.abs(bpEditor.curY - bpEditor.startY);
    pctx.strokeStyle = '#facc15';
    pctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
    pctx.fillRect(x, y, w, h);
    pctx.strokeRect(x, y, w, h);
  }
  pctx.restore();
}

function renderBlueprintPanel() {
  const bp = getActiveBP();
  if (!bp) return;

  // Entity dropdown
  const sel = document.getElementById('bp-entity-select');
  if (sel) {
    sel.innerHTML = Object.keys(ENTITY_BLUEPRINTS)
      .map(id => `<option value="${id}" ${id === bpEditor.entityId ? 'selected' : ''}>${id}</option>`)
      .join('');
  }

  // Hitboxes list
  const hbList = document.getElementById('bp-hitbox-list');
  if (hbList) {
    const entries = Object.entries(bp.hitboxes || {});
    hbList.innerHTML = entries.length === 0
      ? 'No hitboxes yet.'
      : entries.map(([name]) =>
          `<span style="display:inline-flex;align-items:center;gap:3px;margin:0 6px 4px 0;padding:1px 5px;background:#1e293b;border-radius:3px;">
            ${name} <button data-del-hb="${name}" style="background:none;border:none;color:#f87171;cursor:pointer;">×</button>
          </span>`
        ).join('');
    hbList.querySelectorAll('[data-del-hb]').forEach(btn => {
      btn.addEventListener('click', () => {
        delete bp.hitboxes[btn.dataset.delHb];
        renderBlueprintPanel();
      });
    });
  }

  // Rules list
  const rList = document.getElementById('bp-rules-list');
  if (!rList) return;
  const states = ['*', ...Object.keys(bp.states || {})];
  const parts = ['', ...Object.keys(bp.hitboxes || {})];
  const events = ['pointerdown', 'pointerup', 'lift_above', 'slam_floor', 'hit_floor', 'perch_snap'];

  rList.innerHTML = '';
  (bp.rules || []).forEach((r, idx) => {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:3px;align-items:center;flex-wrap:wrap;background:#0f172a;padding:3px;border-radius:4px;';
    row.innerHTML = `
      <select data-f="from">${states.map(s => `<option value="${s}" ${r.from === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <select data-f="on">${events.map(ev => `<option value="${ev}" ${r.on === ev ? 'selected' : ''}>${ev}</option>`).join('')}</select>
      <select data-f="part">${parts.map(p => `<option value="${p}" ${(r.part || '') === p ? 'selected' : ''}>${p || '(any)'}</option>`).join('')}</select>
      <span>→</span>
      <select data-f="to">${Object.keys(bp.states || {}).map(s => `<option value="${s}" ${r.to === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <button data-del="${idx}" style="margin-left:auto;color:#f87171;background:none;border:none;cursor:pointer;">×</button>
    `;
    row.querySelectorAll('select').forEach(s => {
      s.addEventListener('change', () => {
        const val = s.value;
        if (s.dataset.f === 'part' && !val) delete r.part;
        else r[s.dataset.f] = val;
      });
    });
    row.querySelector('[data-del]').addEventListener('click', () => {
      bp.rules.splice(idx, 1);
      renderBlueprintPanel();
    });
    rList.appendChild(row);
  });
}

function wireBlueprintEditorUI() {
  const pc = document.getElementById('anim-preview-canvas');
  const drawBtn = document.getElementById('btn-bp-draw-hitbox');
  const sel = document.getElementById('bp-entity-select');
  const addRuleBtn = document.getElementById('btn-bp-add-rule');
  const exportBtn = document.getElementById('btn-bp-export');
  const importInput = document.getElementById('input-bp-import');

  if (sel) sel.addEventListener('change', e => {
    bpEditor.entityId = e.target.value;
    renderBlueprintPanel();
  });

  if (drawBtn) drawBtn.addEventListener('click', () => {
    bpEditor.drawMode = !bpEditor.drawMode;
    drawBtn.textContent = bpEditor.drawMode ? 'Cancel Draw' : 'Draw Hitbox';
  });

  if (addRuleBtn) addRuleBtn.addEventListener('click', () => {
    const bp = getActiveBP();
    const firstState = Object.keys(bp.states || {})[0] || 'idle';
    bp.rules.push({ from: '*', on: 'pointerdown', to: firstState });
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
        const parsed = JSON.parse(ev.target.result);
        Object.assign(ENTITY_BLUEPRINTS, parsed);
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
    });

    pc.addEventListener('pointermove', e => {
      if (!bpEditor.drawMode || !bpEditor.dragging) return;
      const r = pc.getBoundingClientRect();
      bpEditor.curX = (e.clientX - r.left) * (pc.width / r.width);
      bpEditor.curY = (e.clientY - r.top) * (pc.height / r.height);
    });

    pc.addEventListener('pointerup', () => {
      if (!bpEditor.drawMode || !bpEditor.dragging) return;
      bpEditor.dragging = false;
      const x1 = Math.min(bpEditor.startX, bpEditor.curX);
      const y1 = Math.min(bpEditor.startY, bpEditor.curY);
      const w = Math.round(Math.abs(bpEditor.curX - bpEditor.startX));
      const h = Math.round(Math.abs(bpEditor.curY - bpEditor.startY));
      if (w < 4 || h < 4) return;

      const name = prompt('Hitbox part name (e.g. head, body, wrist_left):');
      if (!name) return;
      const a = previewToAnchor(pc, x1, y1);
      const bp = getActiveBP();
      if (!bp.hitboxes) bp.hitboxes = {};
      bp.hitboxes[name.trim()] = { x: a.x, y: a.y, w, h };
      bpEditor.drawMode = false;
      if (drawBtn) drawBtn.textContent = 'Draw Hitbox';
      renderBlueprintPanel();
    });
  }

  renderBlueprintPanel();
}


//animation hook 
if (typeof drawHitboxesOnPreview === 'function') drawHitboxesOnPreview();
