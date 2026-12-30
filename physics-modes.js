// physics-modes.js — Pluggable physics state extensions for any Blueprint entity.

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