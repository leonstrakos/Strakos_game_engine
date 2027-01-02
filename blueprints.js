// blueprints.js — Data-driven entity hitboxes, states, physics modes, rule transitions & Sim effects

const ENTITY_BLUEPRINTS = {
  goblet: {
    id: 'goblet',
    label: 'Goblet',
    radius: 14,
    defaultMode: 'grounded',
    hitboxes: [{ name: 'body', x: -12, y: -24, w: 24, h: 24 }],
    rules: []
  },
  jester: {
    hitboxes: {
      head:        { x: -12, y: -48, w: 24, h: 16 },
      body:        { x: -14, y: -32, w: 28, h: 20 },
      wrist_left:  { x: -22, y: -28, w: 10, h: 12 },
      wrist_right: { x: 12,  y: -28, w: 10, h: 12 },
      feet:        { x: -12, y: -8,  w: 24, h: 10 }
    },
    states: {
      idle: { anim: 'idle', physics: 'grounded' },
      wristDrag: {
        anim: 'wristDrag',
        physics: 'held_wrist',
        params: { liftThreshold: 18, moveDeadzone: 6 }
      },
      suspend: {
        anim: 'suspend',
        physics: 'held_air',
        params: {
          moveDeadzone: 6,
          floorSlamSpeed: 260,
          stopSettleDelay: 0.14
        }
      },
      thrown: {
        anim: 'throw',
        physics: 'ballistic',
        params: { gravity: 650, bounce: 0.35, friction: 0.8, throwScaleX: 0.45, throwScaleZ: 0.35 }
      },
      letGo: {
        anim: 'letGo',
        physics: 'ballistic',
        params: { gravity: 650, bounce: 0.2, friction: 0.75, throwScaleX: 0.25, throwScaleZ: 0.2 }
      },
      faceFlat: { anim: 'faceFlat', physics: 'grounded', onFinish: 'idle' },
      floorSettle: { anim: 'floorSettle', physics: 'grounded', onFinish: 'idle' },
      perched: { anim: 'idle', physics: 'perched' }
    },
    rules: [
      { from: '*', on: 'pointerdown', part: 'wrist_left', to: 'wristDrag' },
      { from: '*', on: 'pointerdown', part: 'wrist_right', to: 'wristDrag' },
      { from: '*', on: 'pointerdown', to: 'suspend' },
      { from: 'wristDrag', on: 'lift_above', to: 'suspend' },
      { from: 'suspend', on: 'slam_floor', to: 'faceFlat' },
      { from: 'suspend', on: 'pointerup', minSpeed: 480, to: 'thrown', impulse: 'cursor' },
      { from: 'suspend', on: 'pointerup', to: 'letGo', impulse: 'cursor' },
      { from: 'wristDrag', on: 'pointerup', to: 'floorSettle' },
      { from: '*', on: 'perch_snap', to: 'perched' },
      { from: 'thrown', on: 'hit_floor', to: 'floorSettle' },
      { from: 'letGo', on: 'hit_floor', to: 'floorSettle' }
    ]
  },

  ball: {
    hitboxes: {
      body: { x: -12, y: -24, w: 24, h: 20 }
    },
    states: {
      idle: { anim: 'idle', physics: 'grounded' },
      held: {
        anim: 'idle',
        physics: 'held_air',
        params: { moveDeadzone: 20, floorSlamSpeed: 9999 }
      },
      thrown: {
        anim: 'idle',
        physics: 'ballistic',
        params: { gravity: 680, bounce: 0.65, friction: 0.88, throwScaleX: 0.55, throwScaleZ: 0.45 }
      },
      perched: { anim: 'idle', physics: 'perched' }
    },
    rules: [
      { from: '*', on: 'pointerdown', to: 'held' },
      { from: 'held', on: 'pointerup', to: 'thrown', impulse: 'cursor' },
      { from: '*', on: 'perch_snap', to: 'perched' },
      { from: 'thrown', on: 'hit_floor', to: 'idle' }
    ]
  }
};

// Optional Living Castle bridge called when a blueprint rule fires
function executeRuleSimEffects(rule, ctx = {}) {
  const fx = rule && rule.simEffect;
  if (!fx || !fx.type || fx.type === 'none') return;
  if (typeof ensureLivingCastleState !== 'function') return;

  const world = ensureLivingCastleState();
  if (!world) return;

  const statKey = (fx.stat || 'tension').trim();
  const numVal = Number(fx.value);
  const safeVal = Number.isFinite(numVal) ? numVal : 0;

  if (fx.type === 'add_stat') {
    const cur = Number(world.stats?.[statKey] ?? 0);
    if (typeof setSimStat === 'function') setSimStat(statKey, cur + safeVal);
    else if (world.stats) world.stats[statKey] = cur + safeVal;
  } else if (fx.type === 'set_stat') {
    if (typeof setSimStat === 'function') setSimStat(statKey, safeVal);
    else if (world.stats) world.stats[statKey] = safeVal;
  } else if (fx.type === 'move_room') {
    const actorId = fx.actor || 'jester';
    const roomId = fx.room || 'kitchen';
    if (world.entities?.[actorId]) {
      world.entities[actorId].room = roomId;
    }
    if (typeof syncSimWorldToRuntimeEntities === 'function') {
      syncSimWorldToRuntimeEntities(world);
    }
  } else if (fx.type === 'rumour') {
    if (typeof spreadRumour === 'function') {
      spreadRumour(world, {
        origin: fx.room || 'throne_hall',
        subject: fx.subject || rule.name || 'rule_trigger',
        accused: fx.actor || 'jester',
        truth: 'observed',
        confidence: 0.7,
        source: ctx.entity?.id || 'blueprint_rule'
      });
    }
  } else if (fx.type === 'chronicle') {
    if (typeof pushChronicle === 'function') {
      const text = (fx.text && fx.text.trim())
        ? fx.text.trim()
        : `Rule "${rule.name || rule.on}" triggered (${statKey} ${safeVal >= 0 ? '+' : ''}${safeVal}).`;
      pushChronicle(world, 'rule', text, [fx.actor || 'jester']);
    }
  }

  if (typeof window.__refreshCastleUI === 'function') {
    window.__refreshCastleUI();
  }
}