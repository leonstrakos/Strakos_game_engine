
function __applyBoxWallBounce(ent, params) { // __boxWallBounce
  if (ent !== state.player || typeof state === 'undefined' || !state.dragClamp || !state.dragClamp.enabled) return;
  const __dc = state.dragClamp;
  const __bounce = Math.max(0, Math.min(0.98, params?.bounce ?? 0.35));
  const __damp = Math.max(0.1, Math.min(1, params?.friction ?? 0.8));

  if (typeof __dc.minX === 'number' && ent.x < __dc.minX) {
    ent.x = __dc.minX;
    if (typeof ent.vx === 'number' && ent.vx < 0) ent.vx = -ent.vx * __bounce;
  }
  if (typeof __dc.maxX === 'number' && ent.x > __dc.maxX) {
    ent.x = __dc.maxX;
    if (typeof ent.vx === 'number' && ent.vx > 0) ent.vx = -ent.vx * __bounce;
  }

  const __floor = typeof ent._floorY === 'number' ? ent._floorY : ent.y;
  if (typeof __dc.bottomY === 'number' && __floor > __dc.bottomY) {
    ent._floorY = __dc.bottomY;
    ent.y = __dc.bottomY;
    if (typeof ent.vy === 'number' && ent.vy > 0) ent.vy = -ent.vy * __bounce;
    ent.vx = (ent.vx || 0) * __damp;
  }
  if (typeof __dc.topY === 'number' && __floor < __dc.topY) {
    ent._floorY = __dc.topY;
    ent.y = __dc.topY;
    if (typeof ent.vy === 'number' && ent.vy < 0) ent.vy = -ent.vy * __bounce;
    ent.vx = (ent.vx || 0) * __damp;
  }

  const __baseY = typeof __dc.bottomY === 'number' ? __dc.bottomY : __floor;
  const __topY = typeof __dc.topY === 'number' ? __dc.topY : (__baseY - (__dc.maxLiftZ ?? 480));
  const __maxZ = Math.max(0, Math.min(__dc.maxLiftZ ?? 480, __baseY - __topY));
  if ((ent.z || 0) > __maxZ) {
    ent.z = __maxZ;
    if (typeof ent.vz === 'number' && ent.vz > 0) ent.vz = -ent.vz * __bounce;
  }
}


function __findWalkableLanding(x, y, featherPx = 10) {
  if (typeof state === 'undefined' || !state.tiles || typeof worldToTile !== 'function' || typeof tileToWorld !== 'function') {
    return { x, y };
  }
  const base = worldToTile(x, y);
  if (state.tiles.get(base.tx + ',' + base.ty) === 'walk') return { x, y };

  let best = null;
  let bestDist = Infinity;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tx = base.tx + dx, ty = base.ty + dy;
      if (state.tiles.get(tx + ',' + ty) !== 'walk') continue;
      const c = tileToWorld(tx, ty);
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < bestDist) { bestDist = d; best = { x: c.x, y: c.y }; }
    }
  }
  if (best && bestDist <= Math.max(featherPx, 36)) return best;
  return state.player?._lastWalkPos ? { ...state.player._lastWalkPos } : { x, y };
}

// physics-modes.js — Pluggable physics state extensions for any Blueprint entity.

const PHYSICS_MODES = {
  // 1) Normal floor-bound state
  grounded: {
    enter(ent) {
      ent.vx = 0; ent.vy = 0; ent.vz = 0;
        if (ent === state.player) {
          const __land = __findWalkableLanding(ent.x, ent._floorY ?? ent.y, params.landFeatherPx ?? 12); // __walkLandingGuard
          ent.x = __land.x;
          ent.y = __land.y;
          ent._floorY = __land.y;
        }
        if (Math.abs(ent.vx || 0) < 8 && Math.abs(ent.vy || 0) < 8) {
          ent.vx = 0; ent.vy = 0;
          if (ent === state.player) {
            ent.state = 'idle'; // settled
            ent.animState = 'idle';
          }
        }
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
      const __isDownDrag = dy > 5; // Guardrail: require >5px downward movement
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
      // __applyDragClampBox: enforce room-locked box on jester while held
      if (ent === state.player && typeof state !== 'undefined' && state.dragClamp && state.dragClamp.enabled) {
        const __dc = state.dragClamp;
        if (typeof __dc.minX === 'number') ent.x = Math.max(__dc.minX, ent.x);
        if (typeof __dc.maxX === 'number') ent.x = Math.min(__dc.maxX, ent.x);
        if (typeof __dc.bottomY === 'number' && typeof ent._floorY === 'number') {
          ent._floorY = Math.min(__dc.bottomY, ent._floorY);
        }
        if (typeof __dc.topY === 'number' && typeof ent._floorY === 'number') {
          ent._floorY = Math.max(__dc.topY, ent._floorY);
        }
        const __baseY = typeof __dc.bottomY === 'number' ? __dc.bottomY : (ent._floorY ?? ent.y);
        const __topY = typeof __dc.topY === 'number' ? __dc.topY : (__baseY - (__dc.maxLiftZ ?? 480));
        const __roomMaxZ = Math.max(0, __baseY - __topY);
        const __capZ = Math.min(
          typeof __dc.maxLiftZ === 'number' ? __dc.maxLiftZ : (params.maxLiftZ ?? 480),
          __roomMaxZ
        );
        if (typeof ent._floorY === 'number') {
          ent._floorY = Math.max(__topY, Math.min(__baseY, ent._floorY));
          ent.y = ent._floorY;
        }
        if (ent.z > __capZ) {
          ent.z = __capZ;
        }
        if ((ent.y - (ent.z || 0)) < __topY) {
          ent.z = Math.max(0, ent.y - __topY);
        }
      }

      const speed = Math.hypot(ent._cursorVx, ent._cursorVy);
      const deadzone = params.moveDeadzone ?? 35;
      const anims = {}; // dirAnims disabled so only Blueprint rules control drag animations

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

  // 4) Free-falling / thrown 2.5D physics (gravity, floor bounce, calibrated room wall bounce)
  ballistic: {
    enter(ent, bp, params, ctx = {}) {
      if (ctx.vx != null) ent.vx = ctx.vx * (params.throwScaleX ?? 0.45);
      if (ctx.vy != null) ent.vz = -ctx.vy * (params.throwScaleZ ?? 0.35);
    },
    update(ent, bp, dt, params) {
      const gravity = params.gravity ?? 650;
      const bounce = params.bounce ?? 0.45;
      const friction = params.friction ?? 0.85;

      const prevX = ent.x, prevY = ent.y;
      ent.x += (ent.vx || 0) * dt;
      __applyBoxWallBounce(ent, params);
      ent.y += (ent.vy || 0) * dt;

      // Bounce off calibrated 4-corner floor bounds if calibration exists
      if (typeof viewCalib !== 'undefined' && viewCalib.Hinv?.[state.viewAngle || 0]) {
        const t = calibWorldToTile(ent.x, ent.y, state.viewAngle || 0);
        if (t.tx < 0 || t.tx > 1) {
          ent.x = prevX;
          ent.vx = -(ent.vx || 0) * bounce;
        }
        if (t.ty < 0 || t.ty > 1) {
          ent.y = prevY;
          ent.vy = -(ent.vy || 0) * bounce;
        }
      }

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

      // __hardTopCeiling: prevent jester visual/z apex from passing above dragClamp.topY
      if (ent === state.player && typeof state !== 'undefined' && state.dragClamp && state.dragClamp.enabled) {
        const __dc = state.dragClamp;
        const __floor = typeof ent._floorY === 'number' ? ent._floorY : ent.y;
        const __liftCap = typeof __dc.maxLiftZ === 'number' ? __dc.maxLiftZ : 480;
        if ((ent.z || 0) > __liftCap) ent.z = __liftCap;
        if (typeof __dc.topY === 'number' && (__floor - (ent.z || 0)) < __dc.topY) {
          ent.z = Math.max(0, __floor - __dc.topY);
        }
      }
