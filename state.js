// state.js — Centralized editor state, offscreen buffers, and Undo/Redo history

const canvas = document.getElementById('editor-canvas');
const ctx = canvas.getContext('2d');
const viewport = document.getElementById('viewport');

const MASK_SIZE = 2048;
const MASK_HALF = MASK_SIZE / 2;
const maskCanvas = document.createElement('canvas');
maskCanvas.width = MASK_SIZE;
maskCanvas.height = MASK_SIZE;
const maskCtx = maskCanvas.getContext('2d');
maskCtx.imageSmoothingEnabled = false;

const compCanvas = document.createElement('canvas');
const compCtx = compCanvas.getContext('2d');

const state = {
  tool: 'pan',
  camera: { x: 0, y: 0, zoom: 1.0 },
  gameCam: { show: false, x: 0, y: 0, w: 480, h: 270, zoom: 1.0 },
  grid: {
    visible: true,
    mode: 'standard',
    ox: 0, oy: 0,
    ux: 32, uy: 16,
    vx: -32, vy: 16,
    w: 64, h: 32,
    cols: 12,
    rows: 12,
    opacity: 0.35
  },
  vertexOffsets: new Map(),
  show: { tiles: true, walls: true, mask: true, ysort: true },
  brushSize: 1,
  brushFeather: 0,
  snapToGrid: false,
  snapVertices: false,
  followPlayer: true,

  images: [],
  selectedImageId: null,
  tiles: new Map(),
  walls: [],
  obstacles: [],
  ysortZones: [],
  spawn: { x: 0, y: 0 },

  // Animation states with easing, loop mode, and frame strip
  animations: {
    idle: { fps: 4, easing: 'linear', loopMode: 'loop', frames: [] },
    walk: { fps: 8, easing: 'linear', loopMode: 'loop', frames: [] },
    action: { fps: 8, easing: 'easeOut', loopMode: 'once', frames: [] }
  },
  selectedAnimState: 'idle',

  gridPts: [],
  lineGridPts: [],
  selectedVertices: new Set(),
  dragVertexOrigins: new Map(),
  marquee: null,
  vertexDirty: false,
  activePoly: null,
  ysortDraft: { step: 0, x1: 0, y1: 0, x2: 0, y2: 0, bx: 0, by: 0 },

  player: {
    x: 0, y: 0, targetX: null, targetY: null,
    speed: 140, scale: 1.0, radius: 5,
    sprite: null, spriteSrc: null, facing: 1, bob: 0,
    animState: 'idle', animTime: 0
  },

  pointer: { sx: 0, sy: 0, wx: 0, wy: 0, down: false, button: 0 },
  spaceDown: false,
  keys: new Set(),
  drag: { sx: 0, sy: 0, wx: 0, wy: 0, camX: 0, camY: 0, imgX: 0, imgY: 0, gcX: 0, gcY: 0 },
  strokeDirty: false,
  imgDragDirty: false
};

const MAX_HISTORY = 40;
const AUTOSAVE_KEY = 'isocraft_autosave_v2';
let history = [];
let historyIndex = -1;
let autosaveTimer = null;

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2000);
}

function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(captureSnapshot()));
    } catch (e) {}
  }, 500);
}

function captureSnapshot() {
  return {
    grid: { ...state.grid },
    gameCam: { ...state.gameCam },
    spawn: { ...state.spawn },
    vertexOffsets: Array.from(state.vertexOffsets.entries()).map(([k, v]) => [k, { ...v }]),
    lineGridPts: JSON.parse(JSON.stringify(state.lineGridPts)),
    images: state.images.map(i => ({
      id: i.id, name: i.name, x: i.x, y: i.y, scale: i.scale,
      opacity: i.opacity, visible: i.visible, src: i.src
    })),
    selectedImageId: state.selectedImageId,
    tiles: Array.from(state.tiles.entries()),
    walls: JSON.parse(JSON.stringify(state.walls)),
    obstacles: JSON.parse(JSON.stringify(state.obstacles)),
    ysortZones: JSON.parse(JSON.stringify(state.ysortZones)),
    maskData: maskCanvas.toDataURL('image/png')
  };
}

function pushHistory() {
  const snap = captureSnapshot();
  history = history.slice(0, historyIndex + 1);
  history.push(snap);
  if (history.length > MAX_HISTORY) history.shift();
  else historyIndex++;
  updateHistoryUI();
  scheduleAutosave();
}

function restoreSnapshot(snap) {
  Object.assign(state.grid, snap.grid);
  if (snap.gameCam) Object.assign(state.gameCam, snap.gameCam);
  if (snap.spawn) { state.spawn = { ...snap.spawn }; syncSpawnUI(); }
  state.vertexOffsets = new Map((snap.vertexOffsets || []).map(([k, v]) => [k, { ...v }]));
  state.lineGridPts = JSON.parse(JSON.stringify(snap.lineGridPts || []));
  syncGridUI();

  state.tiles = new Map(snap.tiles);
  state.walls = JSON.parse(JSON.stringify(snap.walls));
  state.obstacles = JSON.parse(JSON.stringify(snap.obstacles));
  state.ysortZones = JSON.parse(JSON.stringify(snap.ysortZones));
  state.selectedImageId = snap.selectedImageId;

  const oldById = new Map(state.images.map(i => [i.id, i]));
  state.images = [];
  for (const meta of (snap.images || [])) {
    const existing = oldById.get(meta.id);
    if (existing && existing.src === meta.src) {
      state.images.push({ ...meta, img: existing.img });
    } else if (meta.src) {
      const img = new Image();
      const entry = { ...meta, img };
      img.onload = () => renderLayerList();
      img.src = meta.src;
      state.images.push(entry);
    }
  }

  maskCtx.clearRect(0, 0, MASK_SIZE, MASK_SIZE);
  if (snap.maskData) {
    const mImg = new Image();
    mImg.onload = () => maskCtx.drawImage(mImg, 0, 0);
    mImg.src = snap.maskData;
  }

  renderLayerList();
  renderYSortList();
  updateStats();
  updateHistoryUI();
}

function undo() {
  if (historyIndex <= 0) return;
  historyIndex--;
  restoreSnapshot(history[historyIndex]);
  showToast('Undo');
}

function redo() {
  if (historyIndex >= history.length - 1) return;
  historyIndex++;
  restoreSnapshot(history[historyIndex]);
  showToast('Redo');
}

function updateHistoryUI() {
  document.getElementById('btn-undo').disabled = historyIndex <= 0;
  document.getElementById('btn-redo').disabled = historyIndex >= history.length - 1;
  document.getElementById('history-count').textContent = `${historyIndex + 1}/${history.length}`;
}
