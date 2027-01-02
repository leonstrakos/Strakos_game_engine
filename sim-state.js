// sim-state.js — Living Castle v0.2 central WorldState, dynamic stats, markers & persistence

const LIVING_CASTLE_SAVE_KEY = 'living_castle_world_v0_1';

function createInitialWorldState() {
  return {
    meta: { version: '0.2', cycle: 1, jesterName: 'Pipo I' },
    clock: {
      day: 1,
      minuteOfDay: 6 * 60,
      speed: 1,
      paused: false,
      tickCount: 0,
      tickSeconds: 2.0,
      minutesPerTick: 15
    },
    stats: {
      food: 70,
      hygiene: 65,
      authority: 75,
      tension: 15
    },
    markers: {
      kitchen: { id: 'kitchen', label: 'Kitchen', x: -120, y: 20 },
      throne_hall: { id: 'throne_hall', label: 'Throne Hall', x: 0, y: -60 },
      dungeon: { id: 'dungeon', label: 'Dungeon', x: 140, y: 40 }
    },
    rooms: {
      kitchen: { id: 'kitchen', organ: 'stomach', hygiene: 65, food: 70, rats: 2, nodes: ['pantry', 'stove', 'table'] },
      throne_hall: { id: 'throne_hall', organ: 'brain', authority: 75, tension: 15, nodes: ['throne', 'pedestal', 'door_kitchen'] },
      dungeon: { id: 'dungeon', organ: 'immune', security: 70, rats: 3, nodes: ['cell', 'corner'] }
    },
    entities: {
      jester: {
        id: 'jester', name: 'Lion Jester', role: 'jester', room: 'kitchen', node: 'table',
        needs: { hunger: 72, energy: 65, boredom: 55, safety: 80 },
        traits: ['mischievous', 'gluttonous', 'curious'],
        suits: { cups: 4, swords: 3, wands: 8, coins: 5 },
        inventory: [], suspicion: 10, notoriety: 5,
        currentGoal: null, cooldowns: {}, memories: []
      },
      cook: {
        id: 'cook', name: 'Cook', role: 'cook', room: 'kitchen', node: 'stove',
        needs: { hunger: 25, energy: 60, boredom: 20, safety: 75 },
        traits: ['paranoid', 'loyal'],
        suits: { cups: 6, swords: 3, wands: 3, coins: 5 },
        inventory: [], suspicion: 0, notoriety: 0,
        currentGoal: null, cooldowns: {}, memories: []
      },
      guard: {
        id: 'guard', name: 'Guard', role: 'guard', room: 'throne_hall', node: 'door_kitchen',
        needs: { hunger: 30, energy: 70, boredom: 35, safety: 85 },
        traits: ['paranoid', 'vain'],
        suits: { cups: 2, swords: 8, wands: 2, coins: 5 },
        inventory: [], suspicion: 15, notoriety: 0,
        currentGoal: null, cooldowns: {}, memories: []
      },
      rat: {
        id: 'rat', name: 'Kitchen Rat', role: 'animal', room: 'kitchen', node: 'pantry',
        needs: { hunger: 85, energy: 80, boredom: 40, safety: 60 },
        traits: ['curious', 'greedy'],
        suits: { cups: 1, swords: 4, wands: 7, coins: 6 },
        inventory: [], suspicion: 0, notoriety: 0,
        currentGoal: null, cooldowns: {}, memories: []
      }
    },
    objects: {},
    social: {
      relationships: {
        cook_jester: { affection: -10, trust: 25, resentment: 20, suspicion: 15 },
        guard_jester: { affection: -25, trust: 20, resentment: 15, suspicion: 25 },
        guard_cook: { affection: 30, trust: 65, resentment: 0, suspicion: 5 }
      },
      rumours: []
    },
    events: { active: [], log: [] },
    fate: { omen: 'The Fool', dominantSuit: 'wands', modifier: 0.1 },
    history: { chronicle: [], deaths: 0 },
    debug: { lastDecisions: {} }
  };
}

function normalizeLivingCastleState(w) {
  if (!w) return createInitialWorldState();
  if (!w.clock) w.clock = { day: 1, minuteOfDay: 360, speed: 1, paused: false, tickCount: 0 };
  if (typeof w.clock.tickSeconds !== 'number') w.clock.tickSeconds = 2.0;
  if (typeof w.clock.minutesPerTick !== 'number') w.clock.minutesPerTick = 15;
  if (!w.stats) {
    w.stats = {
      food: w.rooms?.kitchen?.food ?? 70,
      hygiene: w.rooms?.kitchen?.hygiene ?? 65,
      authority: w.rooms?.throne_hall?.authority ?? 75,
      tension: w.rooms?.throne_hall?.tension ?? 15
    };
  }
  if (!w.markers) {
    w.markers = {
      kitchen: { id: 'kitchen', label: 'Kitchen', x: -120, y: 20 },
      throne_hall: { id: 'throne_hall', label: 'Throne Hall', x: 0, y: -60 },
      dungeon: { id: 'dungeon', label: 'Dungeon', x: 140, y: 40 }
    };
  }
  return w;
}

function ensureLivingCastleState() {
  if (typeof state === 'undefined') return null;
  if (!state.world) {
    state.world = createInitialWorldState();
    if (typeof initSimObjects === 'function') initSimObjects(state.world);
  } else {
    state.world = normalizeLivingCastleState(state.world);
  }
  return state.world;
}

function addSimStat(key, value = 50) {
  const w = ensureLivingCastleState();
  if (!w || !key) return;
  const cleanKey = String(key).trim().toLowerCase().replace(/\s+/g, '_');
  if (!cleanKey) return;
  w.stats[cleanKey] = Number(value) || 0;
  saveLivingCastleWorld();
}

function setSimStat(key, value) {
  const w = ensureLivingCastleState();
  if (!w || !key) return;
  const v = Number(value);
  if (!Number.isFinite(v)) return;
  w.stats[key] = v;
  // Sync core room stats so sim-engine keeps working seamlessly
  if (key === 'food' && w.rooms?.kitchen) w.rooms.kitchen.food = v;
  if (key === 'hygiene' && w.rooms?.kitchen) w.rooms.kitchen.hygiene = v;
  if (key === 'authority' && w.rooms?.throne_hall) w.rooms.throne_hall.authority = v;
  if (key === 'tension' && w.rooms?.throne_hall) w.rooms.throne_hall.tension = v;
  saveLivingCastleWorld();
}

function removeSimStat(key) {
  const w = ensureLivingCastleState();
  if (!w || !w.stats) return;
  delete w.stats[key];
  saveLivingCastleWorld();
}

function setSimMarker(id, x, y, label) {
  const w = ensureLivingCastleState();
  if (!w || !id) return;
  const cleanId = String(id).trim().toLowerCase().replace(/\s+/g, '_');
  if (!cleanId) return;
  w.markers[cleanId] = {
    id: cleanId,
    label: label || cleanId,
    x: Math.round(x),
    y: Math.round(y)
  };
  saveLivingCastleWorld();
}

function removeSimMarker(id) {
  const w = ensureLivingCastleState();
  if (!w || !w.markers) return;
  delete w.markers[id];
  saveLivingCastleWorld();
}

function saveLivingCastleWorld() {
  const w = ensureLivingCastleState();
  if (!w) return false;
  try {
    localStorage.setItem(LIVING_CASTLE_SAVE_KEY, JSON.stringify(w));
    return true;
  } catch (e) {
    return false;
  }
}

function loadLivingCastleWorld() {
  if (typeof state === 'undefined') return false;
  try {
    const raw = localStorage.getItem(LIVING_CASTLE_SAVE_KEY);
    if (!raw) return false;
    state.world = normalizeLivingCastleState(JSON.parse(raw));
    return true;
  } catch (e) {
    return false;
  }
}

function resetLivingCastleWorld() {
  if (typeof state === 'undefined') return null;
  state.world = createInitialWorldState();
  if (typeof initSimObjects === 'function') initSimObjects(state.world);
  saveLivingCastleWorld();
  return state.world;
}