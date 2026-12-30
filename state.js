// state.js — Central application state, Undo/Redo history, and autosave

const AUTOSAVE_KEY = 'isocraft_studio_autosave_v3';
const MAX_HISTORY = 40;
const DIR_LIST = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function createDefaultAnimations() {
  const mk = (fps, easing, loopMode) => ({
    fps,
    easing,
    loopMode,
    easeStart: null,
    easeEnd: null,
    frames: [],
    dirFps: {}, // per-direction FPS overrides, e.g. { N: 6, S: 10, E: 8 }
    directions: { N: [], NE: [], E: [], SE: [], S: [], SW: [], W: [], NW: [] }
  });
  return {
    idle: mk(4, 'linear', 'loop'),
    walk: mk(8, 'linear', 'loop'),
    action: mk(8, 'easeOut', 'once')
  };
}

const state = {
  tool: 'pan',
  camera: { x: 0, y: 0, zoom: 1 },
  gameCam: { show: false, x: 0, y: 0, w: 480, h: 270, zoom: 1 },
  spawn: { x: 0, y: 0 },

  images: [], // { id, name, img, src, x, y, scale, opacity, visible }
  selectedImageId: null,
  snapToGrid: false,

  grid: {
    visible: true,
    opacity: 0.45,
    mode: 'standard', // 'standard' | 'custom3pt' | 'line2'
    ox: 0, oy: 0,
    w: 64, h: 32,
    ux: 32, uy: 16,
    vx: -32, vy: 16,
    cols: 16, rows: 16
  },
  gridPts: [],
  lineGridPts: [],
  vertexOffsets: new Map(),
  selectedVertices: new Set(),
  snapVertices: false,
  marquee: null,
  dragVertexOrigins: new Map(),
  vertexDirty: false,

  tiles: new Map(),
  walls: [],
  obstacles: [],
  activePoly: null,
  ysortZones: [],
  ysortDraft: { step: 0, x1: 0, y1: 0, x2: 0, y2: 0, bx: 0, by: 0 },

  show: { tiles: true, walls: true, mask: true, ysort: true },
  brushSize: 16,
  brushFeather: 0,

  player: {
    x: 0, y: 0, z: 0,
    targetX: null, targetY: null,
    speed: 240,
    walkSpeed: 240,
    runSpeed: 420,
    moveMode: 'walk', // 'walk' | 'run'
    scale: 1.0,
    facing: 1, dir: 'S', _dirMirrored: false, bob: 0,
    state: 'idle',
    blueprintId: 'jester',
    animState: 'idle',
    animTime: 0,
    sprite: null, spriteSrc: null
  },
  followPlayer: false,

  animations: createDefaultAnimations(),
  selectedAnimState: 'idle',
  selectedAnimDir: 'ALL',
  animPreviewPlaying: true,
  animPreviewTime: 0,
  mirrorLeftRight: true,

  pointer: { sx: 0, sy: 0, wx: 0, wy: 0, down: false, button: 0 },
  drag: { sx: 0, sy: 0, camX: 0, camY: 0, imgX: 0, imgY: 0, gcX: 0, gcY: 0, wx: 0, wy: 0 },
  keys: new Set(),
  spaceDown: false,
  strokeDirty: false,
  imgDragDirty: false,

  history: [],
  historyIdx: -1
};

const viewport = document.getElementById('viewport');
const canvas = document.getElementById('canvas') || document.querySelector('#viewport canvas') || document.querySelector('canvas');
const ctx = canvas.getContext('2d');

const MASK_SIZE = 2048;
const MASK_HALF = MASK_SIZE / 2;
const maskCanvas = document.createElement('canvas');
maskCanvas.width = MASK_SIZE;
maskCanvas.height = MASK_SIZE;
const maskCtx = maskCanvas.getContext('2d');

const compCanvas = document.createElement('canvas');
const compCtx = compCanvas.getContext('2d');

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.style.display = 'none'; }, 2400);
}

function getSelectedImage() {
  return state.images.find(i => i.id === state.selectedImageId) || null;
}

function captureSnapshot() {
  return {
    grid: { ...state.grid },
    gameCam: { ...state.gameCam },
    spawn: { ...state.spawn },
    playerSpeeds: {
      walkSpeed: state.player.walkSpeed,
      runSpeed: state.player.runSpeed,
      moveMode: state.player.moveMode
    },
    lineGridPts: state.lineGridPts.map(p => ({ ...p })),
    vertexOffsets: Array.from(state.vertexOffsets.entries()).map(([k, v]) => ({ key: k, dx: v.dx, dy: v.dy })),
    tiles: Array.from(state.tiles.entries()),
    walls: state.walls.map(w => w.map(p => ({ ...p }))),
    obstacles: state.obstacles.map(o => o.map(p => ({ ...p }))),
    ysortZones: state.ysortZones.map(z => ({ ...z, box: { ...z.box } })),
    imagesMeta: state.images.map(i => ({ id: i.id, name: i.name, x: i.x, y: i.y, scale: i.scale, opacity: i.opacity, visible: i.visible, src: i.src })),
    maskDataUrl: maskCanvas.toDataURL('image/png')
  };
}

function pushHistory() {
  const snap = captureSnapshot();
  if (state.historyIdx < state.history.length - 1) {
    state.history = state.history.slice(0, state.historyIdx + 1);
  }
  state.history.push(snap);
  if (state.history.length > MAX_HISTORY) state.history.shift();
  else state.historyIdx++;
  updateUndoRedoUI();
  try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(snap)); } catch (e) {}
}

function restoreSnapshot(snap) {
  if (!snap) return;
  Object.assign(state.grid, snap.grid);
  if (snap.gameCam) Object.assign(state.gameCam, snap.gameCam);
  if (snap.spawn) { state.spawn = { ...snap.spawn }; syncSpawnUI(); }
  if (snap.playerSpeeds) {
    state.player.walkSpeed = snap.playerSpeeds.walkSpeed ?? state.player.walkSpeed;
    state.player.runSpeed = snap.playerSpeeds.runSpeed ?? state.player.runSpeed;
    state.player.moveMode = snap.playerSpeeds.moveMode ?? state.player.moveMode;
    state.player.speed = state.player.moveMode === 'run' ? state.player.runSpeed : state.player.walkSpeed;
    if (typeof syncPlayerSpeedUI === 'function') syncPlayerSpeedUI();
  }
  state.lineGridPts = Array.isArray(snap.lineGridPts) ? snap.lineGridPts.map(p => ({ ...p })) : [];
  state.vertexOffsets.clear();
  if (Array.isArray(snap.vertexOffsets)) {
    snap.vertexOffsets.forEach(o => state.vertexOffsets.set(o.key, { dx: o.dx, dy: o.dy }));
  }
  state.tiles = new Map(snap.tiles || []);
  state.walls = (snap.walls || []).map(w => w.map(p => ({ ...p })));
  state.obstacles = (snap.obstacles || []).map(o => o.map(p => ({ ...p })));
  state.ysortZones = (snap.ysortZones || []).map(z => ({ ...z, box: { ...z.box } }));

  if (Array.isArray(snap.imagesMeta)) {
    const imgCache = new Map(state.images.map(i => [i.id, i.img]));
    state.images = snap.imagesMeta.map(m => {
      let img = imgCache.get(m.id);
      if (!img) { img = new Image(); img.src = m.src; }
      return { ...m, img };
    });
    if (!state.images.some(i => i.id === state.selectedImageId)) {
      state.selectedImageId = state.images[0]?.id || null;
    }
  }

  maskCtx.clearRect(0, 0, MASK_SIZE, MASK_SIZE);
  if (snap.maskDataUrl) {
    const m = new Image();
    m.onload = () => maskCtx.drawImage(m, 0, 0);
    m.src = snap.maskDataUrl;
  }
  syncGridUI(); renderLayerList(); renderYSortList(); updateStats(); updateActionBar();
}

function undo() {
  if (state.historyIdx <= 0) return;
  state.historyIdx--;
  restoreSnapshot(state.history[state.historyIdx]);
  updateUndoRedoUI();
  showToast('Undo');
}

function redo() {
  if (state.historyIdx >= state.history.length - 1) return;
  state.historyIdx++;
  restoreSnapshot(state.history[state.historyIdx]);
  updateUndoRedoUI();
  showToast('Redo');
}

function updateUndoRedoUI() {
  const bu = document.getElementById('btn-undo');
  const br = document.getElementById('btn-redo');
  if (bu) bu.disabled = state.historyIdx <= 0;
  if (br) br.disabled = state.historyIdx >= state.history.length - 1;
}