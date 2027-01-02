// sim-engine.js — Simulation tick, utility AI, witness/rumour propagation, consequences & canvas sync

function formatSimClock(clock) {
  const h = String(Math.floor(clock.minuteOfDay / 60) % 24).padStart(2, '0');
  const m = String(Math.floor(clock.minuteOfDay % 60)).padStart(2, '0');
  return `Day ${clock.day} ${h}:${m}`;
}

function pushChronicle(world, category, text, participants = []) {
  world.history.chronicle.unshift({
    time: formatSimClock(world.clock),
    category,
    text,
    participants
  });
  if (world.history.chronicle.length > 120) world.history.chronicle.length = 120;
}

function getWitnessesInRoom(world, roomId, excludeId) {
  return Object.values(world.entities).filter(e => e.role !== 'animal' && e.room === roomId && e.id !== excludeId);
}

function spreadRumour(world, rumour) {
  world.social.rumours.unshift({ ...rumour, time: formatSimClock(world.clock), age: 0 });
  if (world.social.rumours.length > 40) world.social.rumours.length = 40;

  const accused = world.entities[rumour.accused];
  if (accused) {
    accused.suspicion = Math.min(100, (accused.suspicion || 0) + Math.round(18 * (rumour.confidence || 0.6)));
  }
}

function syncWorldStatsFromRooms(world) {
  if (!world.stats) world.stats = {};
  if (world.rooms?.kitchen) {
    world.stats.food = Math.round(world.rooms.kitchen.food);
    world.stats.hygiene = Math.round(world.rooms.kitchen.hygiene);
  }
  if (world.rooms?.throne_hall) {
    world.stats.authority = Math.round(world.rooms.throne_hall.authority);
    world.stats.tension = Math.round(world.rooms.throne_hall.tension);
  }
}

function syncSimWorldToRuntimeEntities(world) {
  if (typeof state === 'undefined' || typeof ensureEntitiesState !== 'function' || typeof createEntity !== 'function') return;
  ensureEntitiesState();

  const markers = world.markers || {};
  const jesterWorld = world.entities?.jester;
  const gobletWorld = world.objects?.goblet;

  // Ensure a visual sim marker entity for jester (separate from controllable state.player)
  if (jesterWorld && markers[jesterWorld.room]) {
    const m = markers[jesterWorld.room];
    let jEnt = state.entities.find(e => e.simId === 'jester');
    if (!jEnt) {
      jEnt = createEntity({
        id: 'sim_jester',
        type: 'prop',
        blueprintId: 'prop',
        x: m.x,
        y: m.y,
        z: 0,
        radius: 11,
        color: '#facc15'
      });
      jEnt.simId = 'jester';
      state.entities.push(jEnt);
    }
    if (!jEnt._dragging) {
      jEnt.x += (m.x - jEnt.x) * 0.25;
      jEnt.y += (m.y - jEnt.y) * 0.25;
    }
  }

  // Ensure a visual sim marker entity for goblet
  if (gobletWorld) {
    let gEnt = state.entities.find(e => e.simId === 'goblet');
    if (!gEnt) {
      const m = markers[gobletWorld.room || 'throne_hall'] || { x: 0, y: -40 };
      gEnt = createEntity({
        id: 'sim_goblet',
        type: 'prop',
        blueprintId: 'prop',
        x: m.x,
        y: m.y,
        z: 6,
        radius: 7,
        color: '#38bdf8'
      });
      gEnt.simId = 'goblet';
      state.entities.push(gEnt);
    }

    if (gobletWorld.stolen) {
      const jEnt = state.entities.find(e => e.simId === 'jester');
      if (jEnt) {
        gEnt.x += (jEnt.x + 14 - gEnt.x) * 0.35;
        gEnt.y += (jEnt.y - 12 - gEnt.y) * 0.35;
      }
    } else {
      const m = markers[gobletWorld.room || 'throne_hall'] || { x: 0, y: -40 };
      gEnt.x += (m.x - gEnt.x) * 0.25;
      gEnt.y += (m.y - gEnt.y) * 0.25;
    }
  }
}

function scoreEntityAction(world, ent) {
  const candidates = [];
  const kitchen = world.rooms.kitchen;
  const goblet = world.objects.goblet;

  if (ent.role === 'animal') {
    candidates.push({
      id: 'rat_raid_pantry',
      room: 'kitchen',
      node: 'pantry',
      score: ent.needs.hunger * 0.9 + (ent.traits.includes('curious') ? 15 : 0)
    });
  } else if (ent.role === 'jester') {
    candidates.push({
      id: 'eat_pantry',
      room: 'kitchen',
      node: 'pantry',
      score: ent.needs.hunger * 1.15 + (ent.traits.includes('gluttonous') ? 20 : 0)
    });
    if (goblet && !goblet.stolen) {
      candidates.push({
        id: 'steal_goblet',
        room: 'throne_hall',
        node: 'pedestal',
        score: ent.needs.boredom * 0.85 + (ent.traits.includes('mischievous') ? 28 : 0) + (ent.suits.wands * 3)
      });
    }
    if (ent.inventory.includes('goblet')) {
      candidates.push({
        id: 'hide_goblet',
        room: 'throne_hall',
        node: 'throne',
        score: 95 + (ent.suspicion || 0) * 0.4
      });
    }
  } else if (ent.role === 'cook') {
    candidates.push({
      id: 'tend_kitchen',
      room: 'kitchen',
      node: 'stove',
      score: (100 - kitchen.hygiene) * 0.8 + (kitchen.food < 35 ? 25 : 0)
    });
  } else if (ent.role === 'guard') {
    const jesterSus = world.entities.jester?.suspicion || 0;
    candidates.push({
      id: 'investigate_jester',
      room: jesterSus >= 35 ? world.entities.jester.room : 'throne_hall',
      node: 'door_kitchen',
      score: jesterSus * 1.2 + (ent.traits.includes('paranoid') ? 20 : 0)
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates[0] || { id: 'idle', room: ent.room, node: ent.node, score: 0 };
}

function applyConsequence(world, actor, action) {
  const kitchen = world.rooms.kitchen;
  const goblet = world.objects.goblet;
  const pantry = world.objects.pantry_food;

  actor.room = action.room;
  actor.node = action.node;
  actor.currentGoal = action.id;

  if (action.id === 'rat_raid_pantry') {
    kitchen.food = Math.max(0, kitchen.food - 12);
    kitchen.hygiene = Math.max(0, kitchen.hygiene - 6);
    actor.needs.hunger = Math.max(0, actor.needs.hunger - 35);
    if (pantry) {
      pantry.state = 'low';
      pantry.lastHandledBy = 'rat';
      pantry.evidence = 'gnawed_crumbs';
    }
    pushChronicle(world, 'incident', 'Kitchen Rat raided the pantry and lowered hygiene.', ['rat']);
  } else if (action.id === 'eat_pantry') {
    kitchen.food = Math.max(0, kitchen.food - 10);
    actor.needs.hunger = Math.max(0, actor.needs.hunger - 45);
    pushChronicle(world, 'routine', 'Lion Jester grabbed food from the kitchen.', ['jester']);
  } else if (action.id === 'steal_goblet' && goblet && !goblet.stolen) {
    goblet.stolen = true;
    goblet.state = 'stolen';
    goblet.lastHandledBy = actor.id;
    actor.inventory.push('goblet');
    actor.needs.boredom = Math.max(0, actor.needs.boredom - 40);
    pushChronicle(world, 'crime', 'Lion Jester stole the royal goblet from the Throne Hall.', ['jester']);

    const witnesses = getWitnessesInRoom(world, 'throne_hall', actor.id);
    if (witnesses.length > 0) {
      spreadRumour(world, {
        origin: 'throne_hall',
        subject: 'stolen_goblet',
        accused: actor.id,
        truth: 'true',
        confidence: 0.85,
        source: witnesses[0].id
      });
    } else if (pantry?.evidence === 'gnawed_crumbs' && Math.random() < 0.35) {
      spreadRumour(world, {
        origin: 'kitchen',
        subject: 'stolen_goblet',
        accused: 'cook',
        truth: 'false',
        confidence: 0.45,
        source: 'guard'
      });
    }
  } else if (action.id === 'hide_goblet' && goblet) {
    if (typeof resolveObjectCombination === 'function') {
      resolveObjectCombination(world, 'goblet', 'fireplace', actor.id);
    }
    actor.inventory = actor.inventory.filter(x => x !== 'goblet');
    pushChronicle(world, 'secret', 'Goblet was wedged behind the Throne Hall fireplace.', ['jester']);
  } else if (action.id === 'tend_kitchen') {
    kitchen.hygiene = Math.min(100, kitchen.hygiene + 12);
    kitchen.food = Math.min(100, kitchen.food + 6);
  } else if (action.id === 'investigate_jester') {
    const jester = world.entities.jester;
    if ((jester?.suspicion || 0) >= 65) {
      jester.room = 'dungeon';
      jester.node = 'cell';
      jester.suspicion = 25;
      pushChronicle(world, 'arrest', 'Guard dragged Lion Jester to the Dungeon after mounting rumours.', ['guard', 'jester']);
    }
  }

  syncWorldStatsFromRooms(world);
}

function simTick(simMinutes) {
  const world = ensureLivingCastleState();
  if (!world) return;

  const stepMins = simMinutes ?? world.clock.minutesPerTick ?? 15;
  world.clock.tickCount += 1;
  world.clock.minuteOfDay += stepMins;
  if (world.clock.minuteOfDay >= 24 * 60) {
    world.clock.minuteOfDay -= 24 * 60;
    world.clock.day += 1;
  }

  for (const ent of Object.values(world.entities)) {
    ent.needs.hunger = Math.min(100, ent.needs.hunger + stepMins * 0.22);
    ent.needs.boredom = Math.min(100, ent.needs.boredom + stepMins * 0.18);
    ent.needs.energy = Math.max(0, ent.needs.energy - stepMins * 0.12);

    const best = scoreEntityAction(world, ent);
    world.debug.lastDecisions[ent.id] = best;
    if (world.clock.tickCount % 2 === 0 || best.id === 'hide_goblet') {
      applyConsequence(world, ent, best);
    }
  }

  syncSimWorldToRuntimeEntities(world);

  if (typeof state !== 'undefined' && state.player && world.entities.jester?.room === 'dungeon') {
    state.player.state = 'perched';
  }
}

function recordPlayerIntervention(kind, detail = '') {
  const world = ensureLivingCastleState();
  if (!world) return;
  const jester = world.entities.jester;
  if (jester) {
    jester.needs.safety = Math.max(0, jester.needs.safety - 12);
    jester.suspicion = Math.min(100, (jester.suspicion || 0) + 6);
  }
  pushChronicle(world, 'intervention', `Player ${kind}${detail ? `: ${detail}` : ''}.`, ['jester']);
  syncSimWorldToRuntimeEntities(world);
}

// Accumulator loop decoupled from render FPS
let _lcSimAcc = 0;
function updateLivingCastleSimulation(realDt) {
  const world = ensureLivingCastleState();
  if (!world || world.clock.paused) return;
  const speed = world.clock.speed || 1;
  const stepSeconds = Math.max(0.1, world.clock.tickSeconds ?? 2.0);
  const minutesPerTick = Math.max(1, world.clock.minutesPerTick ?? 15);

  _lcSimAcc += realDt * speed;
  while (_lcSimAcc >= stepSeconds) {
    _lcSimAcc -= stepSeconds;
    simTick(minutesPerTick);
  }
}