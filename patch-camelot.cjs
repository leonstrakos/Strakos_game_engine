const fs = require('fs');
const path = require('path');

const backupDir = path.join(process.cwd(), '_backups');
if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
const stamp = Date.now();

function backupAndRead(file) {
  const full = path.join(process.cwd(), file);
  if (!fs.existsSync(full)) return null;
  fs.copyFileSync(full, path.join(backupDir, `${file}.bak.${stamp}`));
  return { full, text: fs.readFileSync(full, 'utf8') };
}

function writeUtf8(full, text) {
  fs.writeFileSync(full, text.replace(/\r\n/g, '\n'), 'utf8');
}

// 1) index.html: force-inject + 4-Click Wall & Clear Walls right after #ysort-list's closing </div>
{
  const f = backupAndRead('index.html');
  if (f) {
    let s = f.text;
    if (!s.includes('id="bp-boxwalls-panel"')) {
      const marker = 'id="ysort-list"';
      const idx = s.indexOf(marker);
      if (idx !== -1) {
        // Find the closing </div> of the #ysort-list container (skipping the inner empty-msg </div>)
        const emptyIdx = s.indexOf('empty-msg', idx);
        const afterInner = emptyIdx !== -1 ? s.indexOf('</div>', emptyIdx) + 6 : idx;
        const closeListIdx = s.indexOf('</div>', afterInner);
        if (closeListIdx !== -1) {
          const insertPos = closeListIdx + 6;
          const panel = [
            '',
            '          <div id="bp-boxwalls-panel" style="display:flex;gap:6px;margin-top:6px;padding-top:6px;border-top:1px solid var(--border);">',
            '            <button type="button" class="btn btn-solid" id="btn-add-boxwall" style="flex:1;justify-content:center;font-size:10.5px;" onclick="window.startBoxWallTool && window.startBoxWallTool()">+ 4-Click Wall</button>',
            '            <button type="button" class="btn btn-solid btn-danger" id="btn-clear-boxwalls" style="justify-content:center;font-size:10.5px;" onclick="window.clearBoxWalls && window.clearBoxWalls()">Clear Walls</button>',
            '          </div>'
          ].join('\n');
          s = s.slice(0, insertPos) + panel + s.slice(insertPos);
          writeUtf8(f.full, s);
          console.log('[OK] Injected #bp-boxwalls-panel into index.html');
        } else {
          console.warn('[WARN] Could not find closing </div> for #ysort-list');
        }
      } else {
        console.warn('[WARN] #ysort-list not found in index.html');
      }
    } else {
      console.log('[SKIP] #bp-boxwalls-panel already exists in index.html');
    }
  }
}

// 2) app.js: guarantee drawBoxWallsOverlay runs every frame & helpers exist
{
  const f = backupAndRead('app.js');
  if (f) {
    let s = f.text;
    let changed = false;

    if (!s.includes('window.startBoxWallTool')) {
      s += [
        '',
        'window.startBoxWallTool = function () {',
        '  if (typeof ensureBoxWalls === "function") ensureBoxWalls();',
        '  state.boxWallDraft = [];',
        '  if (state.dragClamp) state.dragClamp.enabled = false;',
        '  if (typeof setTool === "function") setTool("box_wall");',
        '  if (typeof showToast === "function") showToast("4-Click Wall: klikni 4 točke na podu");',
        '};',
        'window.clearBoxWalls = function () {',
        '  state.boxWalls = [];',
        '  state.boxWallDraft = [];',
        '  if (typeof pushHistory === "function") pushHistory();',
        '  if (typeof showToast === "function") showToast("Box Walls obrisani");',
        '};',
        ''
      ].join('\n');
      changed = true;
    }

    if (!s.includes('drawBoxWallsOverlay(ctx);')) {
      const target = 'if (state.tool === \'play\' && typeof drawEntitiesYSorted === \'function\') drawEntitiesYSorted(ctx);';
      if (s.includes(target)) {
        s = s.replace(target, target + '\n    if (typeof drawBoxWallsOverlay === "function") drawBoxWallsOverlay(ctx);');
        changed = true;
      }
    }

    if (changed) {
      writeUtf8(f.full, s);
      console.log('[OK] Updated app.js');
    }
  }
}

console.log('Done. Backups in _backups/ with stamp ' + stamp);