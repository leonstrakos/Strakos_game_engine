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
  H: {},       // angle -> calibTileToWorld matrix
  Hinv: {},    // angle -> calibWorldToTile matrix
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

function calibTileToWorld(tx, ty, angle = state.viewAngle || 0) {
  const H = viewCalib.H[angle];
  if (!H) return { x: (tx - 0.5) * 200, y: (ty - 0.5) * 100 };
  return applyH(H, tx, ty);
}

function calibWorldToTile(wx, wy, angle = state.viewAngle || 0) {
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
    const t = calibWorldToTile(ent.x, ent.y, oldAngle);
    ent.tx = t.tx;
    ent.ty = t.ty;
    // 2) Project logical tile coords back to world pos using new angle
    const w = calibTileToWorld(ent.tx, ent.ty, newAngle);
    ent.x = w.x;
    ent.y = w.y;
    // 3) Offset entity direction so character keeps facing the same room corner
    const idx = COMPASS_DIRS.indexOf(ent.dir || 'S');
    if (idx !== -1) ent.dir = COMPASS_DIRS[(idx - delta + 8) % 8];
  }

  if (Array.isArray(state.boxWalls)) {
    for (const wall of state.boxWalls) {
      if (!wall || !Array.isArray(wall.pts)) continue;
      wall.pts = wall.pts.map(pt => {
        const t = calibWorldToTile(pt.x, pt.y, oldAngle);
        const w = calibTileToWorld(t.tx, t.ty, newAngle);
        return { x: Math.round(w.x), y: Math.round(w.y) };
      });
      const xs = wall.pts.map(pt => pt.x);
      const ys = wall.pts.map(pt => pt.y);
      wall.minX = Math.min(...xs);
      wall.maxX = Math.max(...xs);
      wall.topY = Math.min(...ys);
      wall.bottomY = Math.max(...ys);
    }
  }
  if (Array.isArray(state.boxWallDraft) && state.boxWallDraft.length) {
    state.boxWallDraft = state.boxWallDraft.map(pt => {
      const t = calibWorldToTile(pt.x, pt.y, oldAngle);
      const w = calibTileToWorld(t.tx, t.ty, newAngle);
      return { x: Math.round(w.x), y: Math.round(w.y) };
    });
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
