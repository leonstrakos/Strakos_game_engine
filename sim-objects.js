// sim-objects.js — Data-driven object definitions, states & generic combination resolver

const SIM_OBJECT_DEFS = {
  fireplace: {
    id: 'fireplace',
    room: 'throne_hall',
    node: 'throne',
    category: 'stationary',
    affordances: ['warm_up', 'hide_item', 'burn_evidence', 'extinguish'],
    states: ['burning', 'extinguished', 'smouldering', 'damaged'],
    defaultState: 'burning'
  },
  goblet: {
    id: 'goblet',
    room: 'throne_hall',
    node: 'pedestal',
    category: 'portable',
    affordances: ['steal', 'inspect', 'return_item', 'hide'],
    states: ['intact', 'stolen', 'hidden', 'damaged'],
    defaultState: 'intact',
    owner: 'king'
  },
  pantry_food: {
    id: 'pantry_food',
    room: 'kitchen',
    node: 'pantry',
    category: 'consumable',
    affordances: ['eat', 'steal_food', 'clean_area'],
    states: ['stocked', 'low', 'contaminated'],
    defaultState: 'stocked',
    owner: 'cook'
  }
};

const SIM_COMBINATIONS = [
  { a: 'goblet', b: 'fireplace', resultState: 'hidden', evidence: 'soot_on_goblet', note: 'Goblet concealed by the hearth.' },
  { a: 'pantry_food', b: 'rat', resultState: 'contaminated', evidence: 'gnawed_crumbs', note: 'Rats spoiled kitchen provisions.' }
];

function initSimObjects(world) {
  world.objects = {};
  for (const [id, def] of Object.entries(SIM_OBJECT_DEFS)) {
    world.objects[id] = {
      id,
      room: def.room,
      node: def.node,
      category: def.category,
      affordances: [...def.affordances],
      state: def.defaultState,
      owner: def.owner || null,
      lastHandledBy: null,
      stolen: false,
      evidence: null
    };
  }
}

function resolveObjectCombination(world, idA, idB, actorId = 'system') {
  const objA = world.objects?.[idA];
  const objB = world.objects?.[idB];
  if (!objA || !objB) return null;

  const match = SIM_COMBINATIONS.find(
    c => (c.a === idA && c.b === idB) || (c.a === idB && c.b === idA)
  );
  if (!match) return null;

  objA.state = match.resultState;
  objA.lastHandledBy = actorId;
  if (match.evidence) objA.evidence = match.evidence;
  return match;
}