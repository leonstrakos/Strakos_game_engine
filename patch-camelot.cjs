const fs = require('fs');
const path = require('path');

function readUtf8(p) {
  return fs.readFileSync(p, 'utf8');
}

function writeUtf8(p, s) {
  fs.writeFileSync(p, s.replace(/\r\n/g, '\n'), { encoding: 'utf8' });
}

const targets = ['physics-modes.js', 'geometry.js', 'app.js', 'renderer.js'];
const stamp = Date.now();
for (const file of targets) {
  const full = path.join(process.cwd(), file);
  if (fs.existsSync(full)) fs.copyFileSync(full, `${full}.bak.${stamp}`);
}

// 1) physics-modes.js: detach from dragClamp maxLiftZ & stop downward snap on drop/fall
{
  const p = path.join(process.cwd(), 'physics-modes.js');
  if (fs.existsSync(p)) {
    let s = readUtf8(p);

    // Disable __applyBoxWallBounce from yanking floor/Y down to dragClamp.bottomY
    s = s.replace(
      /function __applyBoxWallBounce\(ent,\s*params\)\s*\{/,
      'function __applyBoxWallBounce(ent, params) { return;'
    );

    // In held_air: do not let dragClamp capZ clamp Z or rewrite _floorY below click
    s = s.replace(
      /const __maxLift = __boxClamp[\s\S]*?ent\.y = __liftBaseY;\s*\}/,
      `const __maxLift = __boxClamp ? Math.max(40, __boxClamp.bottomY - __boxClamp.topY) : 9999;
      ent.z = Math.max(0, Math.min(__maxLift, (ent._grabStartZ || 0) + __dyFromOrigin * 0.65));
      if (__boxClamp) {
        ent.x = Math.max(__boxClamp.minX, Math.min(__boxClamp.maxX, ent.x));
      }
      ent.y = ent._floorY ?? __liftBaseY;`
    );

    // In grounded.enter: keep landing Y at _floorY instead of snapping lower
    s = s.replace(
      /const __land = __findWalkableLanding\([^\)]+\);\s*\n\s*ent\.x = __land\.x;\s*\n\s*ent\.y = __land\.y;\s*\n\s*ent\._floorY = __land\.y;/g,
      `const __land = __findWalkableLanding(ent.x, ent._floorY ?? ent.y, 12);
        ent.x = __land.x;
        ent._floorY = Math.max(ent._floorY ?? ent.y, __land.y);
        ent.y = ent._floorY;`
    );

    writeUtf8(p, s);
  }
}

// 2) geometry.js: make boxWalls clamp optional & independent of old dragClamp
{
  const p = path.join(process.cwd(), 'geometry.js');
  if (fs.existsSync(p)) {
    let s = readUtf8(p);
    if (s.includes('function getBoxWallClampAt(')) {
      s = s.replace(
        /function getBoxWallClampAt\(x,\s*y,\s*liftOriginY\)\s*\{[\s\S]*?\n\}/,
`function getBoxWallClampAt(x, y, liftOriginY) {
  const walls = ensureBoxWalls();
  if (!walls.length) return null;
  const hit = walls.filter(w => Array.isArray(w.pts) && w.pts.length >= 3 && pointInPolygon(x, y, w.pts));
  if (!hit.length) return null;
  const minX = Math.min(...hit.map(w => w.minX));
  const maxX = Math.max(...hit.map(w => w.maxX));
  const topY = Math.min(...hit.map(w => w.topY));
  const bottomY = Math.max(...hit.map(w => w.bottomY));
  return { minX, maxX, topY, bottomY };
}`
      );
      writeUtf8(p, s);
    }
  }
}

// 3) app.js: expose console helpers + disable dragClamp.enabled on load + preserve Y on mouseup
{
  const p = path.join(process.cwd(), 'app.js');
  if (fs.existsSync(p)) {
    let s = readUtf8(p);

    if (!s.includes('window.startBoxWallTool')) {
      s += `\nwindow.startBoxWallTool = function () {\n  if (typeof ensureBoxWalls === 'function') ensureBoxWalls();\n  state.boxWallDraft = [];\n  if (state.dragClamp) state.dragClamp.enabled = false;\n  setTool('box_wall');\n  if (typeof showToast === 'function') showToast('Box Wall: klikni 4 točke na podu');\n};\nwindow.clearBoxWalls = function () {\n  state.boxWalls = [];\n  state.boxWallDraft = [];\n  if (typeof pushHistory === 'function') pushHistory();\n  if (typeof showToast === 'function') showToast('Box Walls obrisani');\n};\n`;
    }

    s = s.replace(
      /if \(typeof ent\._floorY === 'number'\) \{\s*\n\s*ent\.y = ent\._floorY;\s*\n\s*\}/g,
      `if (typeof ent._floorY === 'number') { ent.y = ent._floorY; }`
    );

    s = s.replace(
      /if \(typeof loadLivingCastleWorld === 'function'\) loadLivingCastleWorld\(\);/,
      `if (state.dragClamp) state.dragClamp.enabled = false;\n  if (typeof loadLivingCastleWorld === 'function') loadLivingCastleWorld();`
    );

    writeUtf8(p, s);
  }
}

// 4) renderer.js: ensure old dragClamp overlay stays off
{
  const p = path.join(process.cwd(), 'renderer.js');
  if (fs.existsSync(p)) {
    let s = readUtf8(p);
    s = s.replace(/state\.dragClamp\s*&&\s*state\.dragClamp\.enabled/g, 'false');
    writeUtf8(p, s);
  }
}

console.log(`Patch v3 applied (backups: .${stamp}).`);