
function ensureBoxWalls() {
  if (typeof state === 'undefined') return [];
  if (!Array.isArray(state.boxWalls)) state.boxWalls = [];
  if (!Array.isArray(state.boxWallDraft)) state.boxWallDraft = [];
  return state.boxWalls;
}

function addBoxWallFrom4Clicks(pts) {
  if (!Array.isArray(pts) || pts.length !== 4) return null;
  const xs = pts.map(pt => pt.x);
  const ys = pts.map(pt => pt.y);
  const wall = {
    pts: pts.map(pt => ({ x: Math.round(pt.x), y: Math.round(pt.y) })),
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    topY: Math.min(...ys),
    bottomY: Math.max(...ys)
  };
  ensureBoxWalls().push(wall);
  return wall;
}

function getBoxWallClampAt(x, y, liftOriginY) {
  const walls = ensureBoxWalls();
  if (!walls.length) return null;
  const hit = walls.filter(w => Array.isArray(w.pts) && w.pts.length >= 3 && pointInPolygon(x, y, w.pts));
  if (!hit.length) return null;
  const minX = Math.min(...hit.map(w => w.minX));
  const maxX = Math.max(...hit.map(w => w.maxX));
  const topY = Math.min(...hit.map(w => w.topY));
  const bottomY = Math.max(...hit.map(w => w.bottomY));
  return { minX, maxX, topY, bottomY };
}

// geometry.js — Coordinate math, isometric grid basis, collisions, and Y-Sort depth

function screenToWorld(sx, sy) {
  return {
    x: (sx - canvas.width / 2) / state.camera.zoom + state.camera.x,
    y: (sy - canvas.height / 2) / state.camera.zoom + state.camera.y
  };
}

function worldToTile(wx, wy) {
  const halfC = Math.floor(state.grid.cols / 2);
  const halfR = Math.floor(state.grid.rows / 2);
  const minTx = -halfC, maxTx = minTx + state.grid.cols;
  const minTy = -halfR, maxTy = minTy + state.grid.rows;

  for (let tx = minTx; tx < maxTx; tx++) {
    for (let ty = minTy; ty < maxTy; ty++) {
      const quad = [
        tileToWorld(tx, ty),
        tileToWorld(tx + 1, ty),
        tileToWorld(tx + 1, ty + 1),
        tileToWorld(tx, ty + 1)
      ];
      if (pointInPolygon(wx, wy, quad)) {
        return { tx, ty, inBounds: true };
      }
    }
  }

  const dx = wx - state.grid.ox;
  const dy = wy - state.grid.oy;
  const { ux, uy, vx, vy } = state.grid;
  const det = ux * vy - vx * uy;
  if (Math.abs(det) < 1e-6) return { tx: 0, ty: 0, inBounds: false };
  const tx = Math.floor((dx * vy - dy * vx) / det);
  const ty = Math.floor((ux * dy - uy * dx) / det);
  const inBounds = tx >= minTx && tx < maxTx && ty >= minTy && ty < maxTy;
  return { tx, ty, inBounds };
}

function tileToWorld(tx, ty) {
  const baseX = state.grid.ox + tx * state.grid.ux + ty * state.grid.vx;
  const baseY = state.grid.oy + tx * state.grid.uy + ty * state.grid.vy;
  const off = state.vertexOffsets.get(`${tx},${ty}`);
  return off ? { x: baseX + off.dx, y: baseY + off.dy } : { x: baseX, y: baseY };
}

function snapPoint(wx, wy) {
  if (!state.snapToGrid) return { x: Math.round(wx), y: Math.round(wy) };
  const { tx, ty } = worldToTile(wx, wy);
  const c = tileToWorld(tx + 0.5, ty + 0.5);
  return { x: Math.round(c.x), y: Math.round(c.y) };
}

function getSelectedImage() {
  return state.images.find(i => i.id === state.selectedImageId) || null;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const intersect = ((yi > py) !== (yj > py)) &&
      (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function eraseWallAt(wx, wy) {
  const hitDist = 10 / state.camera.zoom;
  let changed = false;

  for (let i = state.walls.length - 1; i >= 0; i--) {
    const poly = state.walls[i];
    for (let j = 0; j < poly.length - 1; j++) {
      if (distToSegment(wx, wy, poly[j].x, poly[j].y, poly[j + 1].x, poly[j + 1].y) < hitDist) {
        state.walls.splice(i, 1);
        changed = true;
        break;
      }
    }
    if (changed) break;
  }

  if (!changed) {
    for (let i = state.obstacles.length - 1; i >= 0; i--) {
      const poly = state.obstacles[i];
      if (poly.length >= 3 && pointInPolygon(wx, wy, poly)) {
        state.obstacles.splice(i, 1);
        changed = true;
        break;
      }
      for (let j = 0; j < poly.length; j++) {
        const a = poly[j], b = poly[(j + 1) % poly.length];
        if (distToSegment(wx, wy, a.x, a.y, b.x, b.y) < hitDist) {
          state.obstacles.splice(i, 1);
          changed = true;
          break;
        }
      }
      if (changed) break;
    }
  }

  if (changed) {
    state.strokeDirty = true;
    updateStats();
  }
}

function isColliding(nx, ny) {
  const r = state.player.radius;
  const { tx, ty } = worldToTile(nx, ny);
  if (state.tiles.get(`${tx},${ty}`) === 'block') return true;
  for (const poly of state.walls) {
    for (let i = 0; i < poly.length - 1; i++) {
      if (distToSegment(nx, ny, poly[i].x, poly[i].y, poly[i + 1].x, poly[i + 1].y) < r) return true;
    }
  }
  for (const poly of state.obstacles) {
    if (poly.length < 3) continue;
    if (pointInPolygon(nx, ny, poly)) return true;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (distToSegment(nx, ny, a.x, a.y, b.x, b.y) < r) return true;
    }
  }
  if (Array.isArray(state.boxWalls)) {
    for (const wall of state.boxWalls) {
      if (!wall || !Array.isArray(wall.pts) || wall.pts.length < 3) continue;
      if (pointInPolygon(nx, ny, wall.pts)) return true;
      for (let i = 0; i < wall.pts.length; i++) {
        const a = wall.pts[i], b = wall.pts[(i + 1) % wall.pts.length];
        if (distToSegment(nx, ny, a.x, a.y, b.x, b.y) < r) return true;
      }
    }
  }
  return false;
}

function isPlayerBehindZone(px, py, z) {
  const minX = Math.min(z.x1, z.x2), maxX = Math.max(z.x1, z.x2);
  const dx = z.x2 - z.x1;
  let lineY;
  if (Math.abs(dx) < 1e-4) {
    lineY = Math.max(z.y1, z.y2);
  } else {
    const t = Math.max(0, Math.min(1, (px - z.x1) / dx));
    lineY = z.y1 + t * (z.y2 - z.y1);
  }
  const inSpan = px >= Math.min(minX, z.box.x) - 24 && px <= Math.max(maxX, z.box.x + z.box.w) + 24;
  return inSpan && py < lineY;
}

function applyMaskBrush(wx, wy, erase = false) {
  const size = state.brushSize;
  const feather = state.brushFeather;
  const cx = Math.floor(wx + MASK_HALF);
  const cy = Math.floor(wy + MASK_HALF);

  maskCtx.save();
  maskCtx.imageSmoothingEnabled = false;
  maskCtx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';

  if (feather === 0) {
    const half = Math.floor(size / 2);
    maskCtx.fillStyle = '#a855f7';
    maskCtx.fillRect(cx - half, cy - half, size, size);
  } else {
    const outer = size / 2 + feather;
    const inner = Math.max(0, size / 2);
    const grad = maskCtx.createRadialGradient(cx, cy, inner, cx, cy, outer);
    grad.addColorStop(0, 'rgba(168,85,247,1)');
    grad.addColorStop(1, 'rgba(168,85,247,0)');
    maskCtx.fillStyle = grad;
    maskCtx.beginPath();
    maskCtx.arc(cx, cy, outer, 0, Math.PI * 2);
    maskCtx.fill();
  }
  maskCtx.restore();
}
