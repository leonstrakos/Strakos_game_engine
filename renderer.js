
function __drawRoomClampOverlay(c) { // __drawRoomClampOverlay
  if (typeof state === 'undefined' || state.tool !== 'play' || !state.dragClamp || !state.dragClamp.enabled) return;
  const dc = state.dragClamp;
  const fallbackX = state.player?.x ?? 0;
  const fallbackY = state.player?._floorY ?? state.player?.y ?? 0;
  const leftX = typeof dc.minX === 'number' ? dc.minX : fallbackX - 520;
  const rightX = typeof dc.maxX === 'number' ? dc.maxX : fallbackX + 520;
  const baseY = typeof dc.bottomY === 'number' ? dc.bottomY : fallbackY;
  const liftZ = typeof dc.maxLiftZ === 'number' ? dc.maxLiftZ : 480;
  const topY = typeof dc.topY === 'number' ? dc.topY : (baseY - liftZ);

  c.save();
  c.strokeStyle = 'rgba(245, 158, 11, 0.95)';
  c.fillStyle = 'rgba(245, 158, 11, 0.08)';
  c.lineWidth = 2;
  c.setLineDash([7, 4]);
  c.fillRect(leftX, topY, rightX - leftX, Math.max(12, baseY - topY));
  c.strokeRect(leftX, topY, rightX - leftX, Math.max(12, baseY - topY));

  c.strokeStyle = 'rgba(16, 185, 129, 0.95)';
  c.setLineDash([]);
  c.beginPath();
  c.moveTo(leftX, baseY);
  c.lineTo(rightX, baseY);
  c.stroke();
  c.restore();
}

// renderer.js — Canvas rendering for map layers, grid, walls, spawn, camera box, Y-Sort, and player

function resizeCanvas() {
  const rect = viewport.getBoundingClientRect();
  canvas.width = Math.max(1, Math.floor(rect.width));
  canvas.height = Math.max(1, Math.floor(rect.height));
  compCanvas.width = canvas.width;
  compCanvas.height = canvas.height;
  ctx.imageSmoothingEnabled = false;
}

function drawImages(c) {
  for (const item of state.images) {
    if (!item.visible || !item.img) continue;
    c.save();
    c.globalAlpha = item.opacity;
    c.imageSmoothingEnabled = false;
    c.drawImage(
      item.img,
      Math.round(item.x),
      Math.round(item.y),
      Math.round(item.img.width * item.scale),
      Math.round(item.img.height * item.scale)
    );
    c.restore();
  }
}

function drawGrid(c) {
  if (!state.grid.visible) return;
  const halfC = Math.floor(state.grid.cols / 2);
  const halfR = Math.floor(state.grid.rows / 2);
  const useFixedRange = state.grid.mode === 'line2' || state.tool === 'grid_vertices' || state.vertexOffsets.size > 0;
  let minTx, maxTx, minTy, maxTy;

  if (useFixedRange) {
    minTx = -halfC; maxTx = minTx + state.grid.cols;
    minTy = -halfR; maxTy = minTy + state.grid.rows;
  } else {
    const tl = screenToWorld(0, 0);
    const br = screenToWorld(canvas.width, canvas.height);
    const corners = [
      worldToTile(tl.x, tl.y), worldToTile(br.x, tl.y),
      worldToTile(tl.x, br.y), worldToTile(br.x, br.y)
    ];
    minTx = Math.max(-80, Math.min(...corners.map(k => k.tx)) - 2);
    maxTx = Math.min(80, Math.max(...corners.map(k => k.tx)) + 2);
    minTy = Math.max(-80, Math.min(...corners.map(k => k.ty)) - 2);
    maxTy = Math.min(80, Math.max(...corners.map(k => k.ty)) + 2);
  }

  c.save();
  c.strokeStyle = `rgba(148,163,184,${state.grid.opacity})`;
  c.lineWidth = 1 / state.camera.zoom;
  c.beginPath();
  for (let tx = minTx; tx <= maxTx; tx++) {
    for (let ty = minTy; ty < maxTy; ty++) {
      const a = tileToWorld(tx, ty), b = tileToWorld(tx, ty + 1);
      c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
    }
  }
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx < maxTx; tx++) {
      const a = tileToWorld(tx, ty), b = tileToWorld(tx + 1, ty);
      c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
    }
  }
  c.stroke();

  if (state.tool === 'grid_vertices') {
    const rad = 4 / state.camera.zoom;
    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        const pt = tileToWorld(tx, ty);
        const key = `${tx},${ty}`;
        const isModified = state.vertexOffsets.has(key);
        const isSel = state.selectedVertices.has(key);
        c.fillStyle = isSel ? '#f59e0b' : (isModified ? '#38bdf8' : 'rgba(226,232,240,0.85)');
        c.beginPath();
        c.arc(pt.x, pt.y, isSel ? rad * 1.45 : rad, 0, Math.PI * 2);
        c.fill();
        if (isSel) {
          c.strokeStyle = '#ffffff';
          c.lineWidth = 1 / state.camera.zoom;
          c.stroke();
        }
      }
    }

    if (state.marquee) {
      const m = state.marquee;
      c.strokeStyle = '#38bdf8';
      c.fillStyle = 'rgba(56,189,248,0.12)';
      c.lineWidth = 1 / state.camera.zoom;
      c.fillRect(m.x1, m.y1, m.x2 - m.x1, m.y2 - m.y1);
      c.strokeRect(m.x1, m.y1, m.x2 - m.x1, m.y2 - m.y1);
    }
  }
  c.restore();
}

function drawTiles(c) {
  if (!state.show.tiles || state.tiles.size === 0) return;
  c.save();
  for (const [key, type] of state.tiles.entries()) {
    const [tx, ty] = key.split(',').map(Number);
    const p0 = tileToWorld(tx, ty);
    const p1 = tileToWorld(tx + 1, ty);
    const p2 = tileToWorld(tx + 1, ty + 1);
    const p3 = tileToWorld(tx, ty + 1);
    c.beginPath();
    c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y);
    c.lineTo(p2.x, p2.y); c.lineTo(p3.x, p3.y);
    c.closePath();
    c.fillStyle = type === 'walk' ? 'rgba(16,185,129,0.28)' : 'rgba(239,68,68,0.34)';
    c.fill();
    c.strokeStyle = type === 'walk' ? 'rgba(16,185,129,0.75)' : 'rgba(239,68,68,0.8)';
    c.lineWidth = 1 / state.camera.zoom;
    c.stroke();
  }
  c.restore();
}

function drawWallsAndObstacles(c) {
  if (!state.show.walls) return;
  c.save();
  c.lineWidth = (state.tool === 'wall_erase' ? 3 : 2) / state.camera.zoom;

  c.strokeStyle = state.tool === 'wall_erase' ? '#fb7185' : '#f59e0b';
  for (const poly of state.walls) {
    if (poly.length < 2) continue;
    c.beginPath();
    c.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) c.lineTo(poly[i].x, poly[i].y);
    c.stroke();
  }

  for (const poly of state.obstacles) {
    if (poly.length < 3) continue;
    c.beginPath();
    c.moveTo(poly[0].x, poly[0].y);
    for (let i = 1; i < poly.length; i++) c.lineTo(poly[i].x, poly[i].y);
    c.closePath();
    c.fillStyle = 'rgba(239,68,68,0.22)';
    c.fill();
    c.strokeStyle = '#ef4444';
    c.stroke();
  }

  if (state.activePoly && state.activePoly.length > 0) {
    const pts = state.activePoly;
    const isPoly = state.tool === 'wall_poly';
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.lineTo(state.pointer.wx, state.pointer.wy);
    if (isPoly) c.closePath();
    c.fillStyle = isPoly ? 'rgba(245,158,11,0.14)' : 'transparent';
    if (isPoly) c.fill();
    c.strokeStyle = '#fcd34d';
    c.setLineDash([5 / state.camera.zoom, 3 / state.camera.zoom]);
    c.stroke();
    c.setLineDash([]);

    pts.forEach((pt, i) => {
      c.fillStyle = i === 0 && isPoly ? '#10b981' : '#fcd34d';
      c.beginPath();
      c.arc(pt.x, pt.y, 4 / state.camera.zoom, 0, Math.PI * 2);
      c.fill();
    });
  }
  c.restore();
}

function drawSpawnMarker(c) {
  if (state.tool === 'play') return;
  const { x, y } = state.spawn;
  const r = 7 / state.camera.zoom;
  c.save();
  c.strokeStyle = '#10b981';
  c.fillStyle = 'rgba(16,185,129,0.28)';
  c.lineWidth = 2 / state.camera.zoom;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath();
  c.moveTo(x - r * 1.4, y); c.lineTo(x + r * 1.4, y);
  c.moveTo(x, y - r * 1.4); c.lineTo(x, y + r * 1.4);
  c.stroke();
  c.font = `bold ${10 / state.camera.zoom}px Inter, sans-serif`;
  c.fillStyle = '#6ee7b7';
  c.fillText('SPAWN', x + r * 1.2, y - r * 0.6);
  c.restore();
}

function drawGameCameraFrame(c) {
  if (!state.gameCam.show && state.tool !== 'cam_preview') return;
  const gc = state.gameCam;
  const halfW = (gc.w / gc.zoom) / 2;
  const halfH = (gc.h / gc.zoom) / 2;
  c.save();
  c.strokeStyle = '#38bdf8';
  c.fillStyle = 'rgba(56,189,248,0.06)';
  c.lineWidth = 2 / state.camera.zoom;
  c.setLineDash([8 / state.camera.zoom, 4 / state.camera.zoom]);
  c.fillRect(gc.x - halfW, gc.y - halfH, halfW * 2, halfH * 2);
  c.strokeRect(gc.x - halfW, gc.y - halfH, halfW * 2, halfH * 2);
  c.setLineDash([]);
  c.font = `bold ${11 / state.camera.zoom}px Inter, sans-serif`;
  c.fillStyle = '#7dd3fc';
  c.fillText(`GAME CAM ${gc.w}×${gc.h} (${gc.zoom.toFixed(1)}x)`, gc.x - halfW + 6 / state.camera.zoom, gc.y - halfH - 5 / state.camera.zoom);
  c.restore();
}

function drawYSortOverlays(c, isPlay) {
  if (!state.show.ysort) return;
  c.save();
  for (const z of state.ysortZones) {
    const behind = isPlay && isPlayerBehindZone(state.player.x, state.player.y, z);
    if (!isPlay) {
      c.strokeStyle = 'rgba(56,189,248,0.55)';
      c.lineWidth = 1.5 / state.camera.zoom;
      c.setLineDash([4 / state.camera.zoom, 3 / state.camera.zoom]);
      c.strokeRect(z.box.x, z.box.y, z.box.w, z.box.h);
      c.setLineDash([]);
    }
    c.strokeStyle = behind ? '#ef4444' : '#38bdf8';
    c.lineWidth = 2.5 / state.camera.zoom;
    c.beginPath();
    c.moveTo(z.x1, z.y1);
    c.lineTo(z.x2, z.y2);
    c.stroke();
  }

  const d = state.ysortDraft;
  if (d.step >= 1) {
    c.fillStyle = '#38bdf8';
    c.beginPath(); c.arc(d.x1, d.y1, 4 / state.camera.zoom, 0, Math.PI * 2); c.fill();
  }
  if (d.step >= 2) {
    c.strokeStyle = '#38bdf8';
    c.lineWidth = 2 / state.camera.zoom;
    c.beginPath(); c.moveTo(d.x1, d.y1);
    c.lineTo(d.step === 2 ? state.pointer.wx : d.x2, d.step === 2 ? state.pointer.wy : d.y2);
    c.stroke();
  }
  if (d.step === 3) {
    c.strokeStyle = '#a855f7';
    c.lineWidth = 1.5 / state.camera.zoom;
    c.strokeRect(d.bx, d.by, state.pointer.wx - d.bx, state.pointer.wy - d.by);
  }
  c.restore();
}

function drawPlayer(c) {
  const p = state.player;
  const activeImg = getActivePlayerSprite();
  if (activeImg && activeImg.complete) {
    c.save();
    const __z = p.z || 0;
    const __ao = p._drawnAnim || {};
    // Shadow stays pinned on the floor at (p.x, p.y) and shrinks with height z
    // Crisp pixelated shadow: stays under feet when grounded, stays on floor when lifted
    const __isAir = __z > 1 || (typeof editorGrabbedEntity !== 'undefined' && editorGrabbedEntity === p);
    const __shY = Math.round(__isAir ? (p._floorY ?? p.y) : p.y);
    const __shZ = __isAir ? Math.max(0, __z) : 0;
    const __shScale = Math.max(0.35, 1 - __shZ / 360);
    const __px = 4; // pixel block size for crisp retro look
    const __rx = Math.max(2, Math.round((26 * __shScale) / __px));
    const __ry = Math.max(1, Math.round((10 * __shScale) / __px));
    c.save();
    c.fillStyle = 'rgba(10, 12, 22, 0.55)';
    const __sx = Math.round(p.x / __px) * __px;
    const __sy = Math.round(__shY / __px) * __px;
    for (let gy = -__ry; gy <= __ry; gy++) {
      for (let gx = -__rx; gx <= __rx; gx++) {
        const d = (gx * gx) / (__rx * __rx) + (gy * gy) / (__ry * __ry);
        if (d <= 0.72 || (d <= 1.0 && ((gx + gy) & 1) === 0)) {
          c.fillRect(__sx + gx * __px, __sy + gy * __px, __px, __px);
        }
      }
    }
    c.restore();
    c.translate(Math.round(p.x + (__ao.offsetX || 0)), Math.round(p.y - __z + Math.sin(p.bob) * 1.5 + (__ao.offsetY || 0)));
    c.scale(p.scale * p.facing, p.scale);
    c.imageSmoothingEnabled = false;
    c.drawImage(activeImg, -activeImg.width / 2, -activeImg.height);
    c.restore();
    // Live clickable hitbox preview (toggle in Console: window.showPlayHitboxes = false)
    if (window.showPlayHitboxes !== false && state.tool === 'play') {
      const __sc = p.scale || 1;
      const __hw = activeImg.width * __sc * 0.55;
      const __hh = activeImg.height * __sc * 0.85;
      const __hy = p.y - __z;
      c.save();
      c.strokeStyle = 'rgba(250, 204, 21, 0.85)';
      c.fillStyle = 'rgba(250, 204, 21, 0.10)';
      c.lineWidth = 1.5;
      c.setLineDash([4, 3]);
      c.fillRect(Math.round(p.x - __hw / 2), Math.round(__hy - __hh), Math.round(__hw), Math.round(__hh + 4));
      c.strokeRect(Math.round(p.x - __hw / 2), Math.round(__hy - __hh), Math.round(__hw), Math.round(__hh + 4));
      c.setLineDash([]);
      c.fillStyle = '#fde047';
      c.beginPath(); c.arc(Math.round(p.x), Math.round(p.y), 3, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    return;
  }
  c.save();
  c.translate(Math.round(p.x), Math.round(p.y));
  c.scale(p.scale * p.facing, p.scale);
  const by = Math.round(Math.sin(p.bob) * 1);
  c.fillStyle = 'rgba(0,0,0,0.4)';
  c.beginPath(); c.ellipse(0, 0, 8, 3, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#4c1d95'; c.fillRect(-5, -4, 4, 4);
  c.fillStyle = '#1e293b'; c.fillRect(1, -4, 4, 4);
  c.fillStyle = '#7e22ce'; c.fillRect(-6, -15 + by, 12, 11);
  c.fillStyle = '#be123c'; c.fillRect(-2, -15 + by, 4, 11);
  c.fillStyle = '#f8fafc'; c.fillRect(-7, -17 + by, 14, 3);
  c.fillStyle = '#9a3412'; c.fillRect(-7, -27 + by, 14, 10);
  c.fillStyle = '#fef3c7'; c.fillRect(-4, -25 + by, 8, 7);
  c.fillStyle = '#0f172a'; c.fillRect(-2, -23 + by, 1, 2); c.fillRect(2, -23 + by, 1, 2);
  c.fillStyle = '#9d174d'; c.fillRect(-8, -30 + by, 6, 4);
  c.fillStyle = '#1e3a8a'; c.fillRect(2, -30 + by, 6, 4);
  c.fillStyle = '#f8fafc'; c.fillRect(-2, -32 + by, 4, 5);
  c.fillStyle = '#f59e0b'; c.fillRect(-10, -28 + by, 2, 2); c.fillRect(8, -28 + by, 2, 2);
c.restore();
}

function renderForegroundOcclusion(zonesBehind) {
  compCtx.clearRect(0, 0, compCanvas.width, compCanvas.height);
  compCtx.save();
  compCtx.translate(compCanvas.width / 2, compCanvas.height / 2);
  compCtx.scale(state.camera.zoom, state.camera.zoom);
  compCtx.translate(-state.camera.x, -state.camera.y);
  compCtx.imageSmoothingEnabled = false;

  compCtx.drawImage(maskCanvas, -MASK_HALF, -MASK_HALF);
  compCtx.fillStyle = '#a855f7';
  for (const z of zonesBehind) {
    compCtx.fillRect(z.box.x, z.box.y, z.box.w, z.box.h);
  }
  compCtx.globalCompositeOperation = 'source-in';
  drawImages(compCtx);
  compCtx.restore();

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(compCanvas, 0, 0);
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(state.camera.zoom, state.camera.zoom);
  ctx.translate(-state.camera.x, -state.camera.y);
  ctx.imageSmoothingEnabled = false;

  drawImages(ctx);

  if (state.tool === 'move_image') {
    const sel = getSelectedImage();
    if (sel && sel.img) {
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 2 / state.camera.zoom;
      ctx.setLineDash([6 / state.camera.zoom, 4 / state.camera.zoom]);
      ctx.strokeRect(sel.x, sel.y, sel.img.width * sel.scale, sel.img.height * sel.scale);
      ctx.setLineDash([]);
    }
  }

  drawGrid(ctx);
  drawTiles(ctx);
  drawWallsAndObstacles(ctx);
  drawSpawnMarker(ctx);
  drawGameCameraFrame(ctx);

  if (state.tool === 'grid_3pt' && state.gridPts.length > 0) {
    const labels = ['Origin', 'Axis-X', 'Axis-Y'];
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2 / state.camera.zoom;
    ctx.beginPath();
    ctx.moveTo(state.gridPts[0].x, state.gridPts[0].y);
    if (state.gridPts[1]) ctx.lineTo(state.gridPts[1].x, state.gridPts[1].y);
    ctx.moveTo(state.gridPts[0].x, state.gridPts[0].y);
    ctx.lineTo(state.pointer.wx, state.pointer.wy);
    ctx.stroke();
    state.gridPts.forEach((pt, i) => {
      ctx.fillStyle = i === 0 ? '#f59e0b' : (i === 1 ? '#10b981' : '#38bdf8');
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 4 / state.camera.zoom, 0, Math.PI * 2); ctx.fill();
      ctx.font = `bold ${10 / state.camera.zoom}px Inter, sans-serif`;
      ctx.fillText(labels[i], pt.x + 6 / state.camera.zoom, pt.y - 4 / state.camera.zoom);
    });
  }

  if (state.tool === 'grid_line' && state.lineGridPts.length > 0) {
    const pts = state.lineGridPts;
    ctx.save();
    ctx.lineWidth = 2 / state.camera.zoom;
    if (pts.length >= 1) {
      ctx.strokeStyle = '#10b981';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1] ? pts[1].x : state.pointer.wx, pts[1] ? pts[1].y : state.pointer.wy);
      ctx.stroke();
    }
    if (pts.length >= 3) {
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(pts[2].x, pts[2].y);
      ctx.lineTo(state.pointer.wx, state.pointer.wy);
      ctx.stroke();
    }
    const names = ['Col Start', 'Col End', 'Row Start', 'Row End'];
    pts.forEach((pt, i) => {
      ctx.fillStyle = i < 2 ? '#10b981' : '#38bdf8';
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 4.5 / state.camera.zoom, 0, Math.PI * 2); ctx.fill();
      ctx.font = `bold ${10 / state.camera.zoom}px Inter, sans-serif`;
      ctx.fillText(names[i], pt.x + 6 / state.camera.zoom, pt.y - 4 / state.camera.zoom);
    });
    ctx.restore();
  }

  if (state.show.mask && state.tool !== 'play') {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.drawImage(maskCanvas, -MASK_HALF, -MASK_HALF);
    ctx.restore();
  }

  const isPlay = state.tool === 'play';
  if (isPlay) {
    const zonesBehind = state.ysortZones.filter(z => isPlayerBehindZone(state.player.x, state.player.y, z));
    drawPlayer(ctx);
  if (typeof __drawRoomClampOverlay === 'function') __drawRoomClampOverlay(typeof ctx !== 'undefined' ? ctx : c);
    renderForegroundOcclusion(zonesBehind);

    const statusEl = document.getElementById('stat-ysort-live');
    if (state.ysortZones.length === 0) {
      statusEl.textContent = 'No Y-Sort zones defined yet.';
    } else {
      statusEl.innerHTML = state.ysortZones.map(z => {
        const b = zonesBehind.includes(z);
        return `<span class="badge ${b ? 'badge-behind' : 'badge-front'}">${z.name}: ${b ? 'BEHIND' : 'IN FRONT'}</span>`;
      }).join(' ');
    }
  }

  drawYSortOverlays(ctx, isPlay);

  if (state.tool === 'mask_behind' || state.tool === 'mask_erase') {
    const sz = state.brushSize;
    const half = Math.floor(sz / 2);
    ctx.strokeStyle = state.tool === 'mask_behind' ? '#c084fc' : '#f87171';
    ctx.lineWidth = 1 / state.camera.zoom;
    ctx.strokeRect(Math.floor(state.pointer.wx) - half, Math.floor(state.pointer.wy) - half, sz, sz);
  }

  ctx.strokeStyle = 'rgba(99,102,241,0.45)';
  ctx.lineWidth = 1 / state.camera.zoom;
  ctx.beginPath();
  ctx.moveTo(-10, 0); ctx.lineTo(10, 0);
  ctx.moveTo(0, -10); ctx.lineTo(0, 10);
  ctx.stroke();

  ctx.restore();
}
