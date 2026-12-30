// animation.js — Easing curves, 8-directional frames, N/S fallback, per-direction FPS, non-destructive nearest-neighbor scaler, and live preview

const Easings = {
  linear: t => t,
  easeIn: t => t * t,
  easeOut: t => t * (2 - t),
  easeInOut: t => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  bounceOut: t => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
  step: t => (t < 1 ? 0 : 1)
};

function getAnimFps(anim, dir = 'ALL') {
  if (!anim) return 6;
  if (dir && dir !== 'ALL' && anim.dirFps && anim.dirFps[dir] != null) {
    return Math.max(1, anim.dirFps[dir]);
  }
  return Math.max(1, anim.fps || 6);
}


function ensureAnimState(st) {
  if (!st) return null;
  if (!state.animations[st]) {
    state.animations[st] = {
      fps: 6,
      dirFps: {},
      easing: 'linear',
      loopMode: 'loop',
      easeStart: null,
      easeEnd: null,
      frames: [],
      directions: { N: [], NE: [], E: [], SE: [], S: [], SW: [], W: [], NW: [] }
    };
  }
  return state.animations[st];
}


// Map movement vector (dx, dy) to one of 8 compass directions
function vectorToDir8(dx, dy) {
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return state.player.dir || 'S';
  // Track last vertical facing (N or S) for smart idle/action fallbacks
  if (dy < -1e-3) state.player.lastVertDir = 'N';
  else if (dy > 1e-3) state.player.lastVertDir = 'S';

  const deg = Math.atan2(dy, dx) * (180 / Math.PI);
  if (deg >= -22.5 && deg < 22.5) return 'E';
  if (deg >= 22.5 && deg < 67.5) return 'SE';
  if (deg >= 67.5 && deg < 112.5) return 'S';
  if (deg >= 112.5 && deg < 157.5) return 'SW';
  if (deg >= -67.5 && deg < -22.5) return 'NE';
  if (deg >= -112.5 && deg < -67.5) return 'N';
  if (deg >= -157.5 && deg < -112.5) return 'NW';
  return 'W';
}

function getAnimFrames(anim, dir = 'ALL') {
  if (!anim) return [];
  if (dir && dir !== 'ALL' && anim.directions && Array.isArray(anim.directions[dir])) {
    return anim.directions[dir];
  }
  return anim.frames || [];
}

function getAnimFramesForPlayer(anim) {
  if (!anim) return { frames: [], usedDir: 'ALL', mirrored: false };
  const dir = state.player.dir || 'S';
  const lastVert = state.player.lastVertDir || (dir.includes('N') ? 'N' : 'S');
  const otherVert = lastVert === 'N' ? 'S' : 'N';

  // 1) Exact 8-way direction frames if loaded
  if (anim.directions && anim.directions[dir] && anim.directions[dir].length > 0) {
    return { frames: anim.directions[dir], usedDir: dir, mirrored: false };
  }

  // 2) Mirror opposite horizontal direction (E/W, NE/NW, SE/SW) ONLY if opposite exists
  const mirrorMap = { W: 'E', E: 'W', NW: 'NE', NE: 'NW', SW: 'SE', SE: 'SW' };
  const opp = mirrorMap[dir];
  if (opp && anim.directions && anim.directions[opp] && anim.directions[opp].length > 0) {
    return { frames: anim.directions[opp], usedDir: opp, mirrored: true };
  }

  // 3) Fallback to last vertical direction (N or S) — great for idle when only N/S exist
  if (anim.directions && anim.directions[lastVert] && anim.directions[lastVert].length > 0) {
    return { frames: anim.directions[lastVert], usedDir: lastVert, mirrored: false };
  }

  // 4) Fallback to the other vertical direction (S or N)
  if (anim.directions && anim.directions[otherVert] && anim.directions[otherVert].length > 0) {
    return { frames: anim.directions[otherVert], usedDir: otherVert, mirrored: false };
  }

  // 5) Fallback to default/ALL frames
  return { frames: anim.frames || [], usedDir: 'ALL', mirrored: false };
}

function applyFrameRangeEasing(anim, rawT, frameCount) {
  const n = frameCount;
  if (n <= 1) return 0;

  const easeFn = Easings[anim.easing] || Easings.linear;
  const startIdx = Math.max(0, Math.min(n - 1, (anim.easeStart ?? 1) - 1));
  const endIdx = Math.max(startIdx, Math.min(n - 1, (anim.easeEnd ?? n) - 1));

  if (startIdx === 0 && endIdx === n - 1) {
    return Math.max(0, Math.min(1, easeFn(rawT)));
  }

  const startT = startIdx / n;
  const endT = (endIdx + 1) / n;

  if (rawT <= startT || rawT >= endT) {
    return rawT;
  }

  const localT = (rawT - startT) / (endT - startT);
  const easedLocal = Math.max(0, Math.min(1, easeFn(localT)));
  return startT + easedLocal * (endT - startT);
}

// Non-destructive nearest-neighbor scaler (always scales from original image)
function scaleFrameNearestNeighbor(img, factor) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * factor));
  c.height = Math.max(1, Math.round(img.height * factor));
  const cctx = c.getContext('2d');
  cctx.imageSmoothingEnabled = false;
  cctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

const animPreview = {
  playing: false,
  progress: 0,
  direction: 1,
  currentFrameIdx: 0
};

function sampleAnimationFrame(anim, timeSec, framesOverride = null, fpsOverride = null) {
  const frames = framesOverride || anim?.frames || [];
  if (!anim || frames.length === 0) return { img: null, index: 0, progress: 0 };
  const n = frames.length;
  if (n === 1) return { img: frames[0].img, index: 0, progress: 0 };

  const fps = Math.max(1, fpsOverride ?? anim.fps ?? 6);
  const duration = n / fps;
  let rawT = 0;

  if (anim.loopMode === 'once') {
    rawT = Math.min(1, timeSec / duration);
  } else if (anim.loopMode === 'pingpong') {
    const cycle = (timeSec / duration) % 2;
    rawT = cycle <= 1 ? cycle : 2 - cycle;
  } else {
    rawT = (timeSec / duration) % 1;
  }

  const easedT = applyFrameRangeEasing(anim, rawT, n);
  const index = Math.min(n - 1, Math.floor(easedT * n));
  return { img: frames[index].img, index, progress: rawT };
}

function getActivePlayerSprite() {
  const anim = state.animations[state.player.animState] || state.animations.idle;
  if (anim) {
    const { frames, usedDir, mirrored } = getAnimFramesForPlayer(anim);
    if (frames.length > 0) {
      // FIX: Override state.player.facing so renderer.js never double-flips real West frames
      state.player._dirMirrored = !!mirrored;
      state.player._flipX = mirrored ? -1 : 1;
      state.player.facing = mirrored ? -1 : 1;
      state.player._drawnAnim = anim;
      return sampleAnimationFrame(anim, state.player.animTime, frames, getAnimFps(anim, usedDir)).img;
    }
  }
  state.player._dirMirrored = false;
  state.player._flipX = 1;
  state.player._drawnAnim = null;
  return state.player.sprite;
}

function serializeAnimations() {
  const out = {};
  for (const [k, v] of Object.entries(state.animations)) {
    const dirs = {};
    for (const d of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']) {
      dirs[d] = (v.directions && v.directions[d] ? v.directions[d] : []).map(f => f.src);
    }
    out[k] = {
      offsetX: v.offsetX || 0,
      offsetY: v.offsetY || 0,
      fps: v.fps,
      dirFps: { ...(v.dirFps || {}) },
      easing: v.easing || 'linear',
      loopMode: v.loopMode || 'loop',
      easeStart: v.easeStart ?? null,
      easeEnd: v.easeEnd ?? null,
      frames: (v.frames || []).map(f => f.src),
      directions: dirs
    };
  }
  return out;
}

function deserializeAnimations(obj) {
  if (!obj) return;
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

  const loadList = (arr) => {
    if (!Array.isArray(arr)) return [];
    return arr.map((src) => {
      const img = new Image();
      img.onload = () => renderAnimStrip();
      img.src = src;
      return { src, origSrc: src, scaleFactor: 1, img };
    });
  };

  for (const [k, v] of Object.entries(obj)) {
    if (!state.animations[k]) {
      state.animations[k] = {
        fps: 6, dirFps: {}, easing: 'linear', loopMode: 'loop',
        easeStart: null, easeEnd: null, frames: [],
        directions: { N: [], NE: [], E: [], SE: [], S: [], SW: [], W: [], NW: [] }
      };
    }

    const anim = state.animations[k];
    anim.fps = v.fps || 6;
    anim.dirFps = v.dirFps ? { ...v.dirFps } : {};
    anim.easing = v.easing || 'linear';
    anim.loopMode = v.loopMode || 'loop';
    anim.easeStart = v.easeStart ?? null;
    anim.easeEnd = v.easeEnd ?? null;
    anim.frames = loadList(v.frames);
    anim.directions = {};
    for (const d of DIRS) {
      anim.directions[d] = loadList(v.directions?.[d]);
    }
  }

  const curAnim = state.animations[state.selectedAnimState];
  if (curAnim) {
    const curFrames = getAnimFrames(curAnim, state.selectedAnimDir);
    if (curFrames.length === 0) {
      if (curAnim.frames.length > 0) {
        state.selectedAnimDir = 'ALL';
      } else {
        const firstDirWithFrames = DIRS.find(d => (curAnim.directions[d] || []).length > 0);
        if (firstDirWithFrames) state.selectedAnimDir = firstDirWithFrames;
      }
    }
  }

  animPreview.progress = 0;
  animPreview.currentFrameIdx = 0;
  renderAnimStrip();
}

function renderAnimPreviewCanvas(img) {
  const pc = document.getElementById('anim-preview-canvas');
  if (!pc) return;
  const pctx = pc.getContext('2d');
  pctx.clearRect(0, 0, pc.width, pc.height);
  pctx.imageSmoothingEnabled = false;
  if (img && img.complete) {
    const scale = Math.min(pc.width / img.width, pc.height / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    pctx.drawImage(img, Math.round((pc.width - dw) / 2), Math.round((pc.height - dh) / 2), Math.round(dw), Math.round(dh));
  }
  if (typeof drawHitboxesOnPreview === 'function') drawHitboxesOnPreview();
}

function updateAnimPreview(dt) {
  const anim = state.animations[state.selectedAnimState];
  const frames = getAnimFrames(anim, state.selectedAnimDir);
  if (!anim || frames.length === 0) {
    renderAnimPreviewCanvas(null);
    return;
  }

  if (animPreview.playing) {
    const duration = frames.length / getAnimFps(anim, state.selectedAnimDir);
    if (anim.loopMode === 'pingpong') {
      animPreview.progress += (dt / duration) * animPreview.direction;
      if (animPreview.progress >= 1) { animPreview.progress = 1; animPreview.direction = -1; }
      else if (animPreview.progress <= 0) { animPreview.progress = 0; animPreview.direction = 1; }
    } else if (anim.loopMode === 'once') {
      animPreview.progress = Math.min(1, animPreview.progress + dt / duration);
      if (animPreview.progress >= 1) {
        animPreview.playing = false;
        const playBtn = document.getElementById('btn-anim-play');
        if (playBtn) playBtn.textContent = '▶ Play';
      }
    } else {
      animPreview.progress = (animPreview.progress + dt / duration) % 1;
    }
    const scrub = document.getElementById('anim-scrubber');
    if (scrub) scrub.value = animPreview.progress.toFixed(2);
  }

  const easedT = applyFrameRangeEasing(anim, animPreview.progress, frames.length);
  const idx = Math.min(frames.length - 1, Math.floor(easedT * frames.length));
  if (idx !== animPreview.currentFrameIdx) {
    animPreview.currentFrameIdx = idx;
    document.querySelectorAll('#anim-frame-strip .anim-frame-card').forEach((el, i) => {
      el.classList.toggle('active', i === idx);
    });
  }
  const scrubLbl = document.getElementById('anim-scrub-label');
  if (scrubLbl) scrubLbl.textContent = `${idx + 1} / ${frames.length}`;
  renderAnimPreviewCanvas(frames[idx]?.img);
}

function renderAnimStrip() {
  const st = state.selectedAnimState;
  const dir = state.selectedAnimDir || 'ALL';
  const anim = state.animations[st] || {
    fps: 6, dirFps: {}, easing: 'linear', loopMode: 'loop', easeStart: null, easeEnd: null, frames: [],
    directions: { N: [], NE: [], E: [], SE: [], S: [], SW: [], W: [], NW: [] }
  };
  const frames = getAnimFrames(anim, dir);

  const fpsEl = document.getElementById('anim-fps');
  if (fpsEl) fpsEl.value = getAnimFps(anim, dir);
  const easingEl = document.getElementById('anim-easing');
  if (easingEl) easingEl.value = anim.easing || 'linear';
  const loopEl = document.getElementById('anim-loop-mode');
  if (loopEl) loopEl.value = anim.loopMode || 'loop';
  const dirSelect = document.getElementById('anim-dir-select');
  if (dirSelect) dirSelect.value = dir;
  const lbl = document.getElementById('anim-preview-label');
  if (lbl) lbl.textContent = `Frames (${st} · ${dir}): ${frames.length}`;

  const startEl = document.getElementById('anim-ease-start');
  const endEl = document.getElementById('anim-ease-end');
  if (startEl && endEl) {
    const maxF = Math.max(1, frames.length);
    startEl.max = maxF;
    endEl.max = maxF;
    startEl.value = anim.easeStart ?? 1;
    endEl.value = anim.easeEnd ?? maxF;
  }

  const strip = document.getElementById('anim-frame-strip');
  if (!strip) return;
  if (frames.length === 0) {
    strip.innerHTML = `<span style="font-size:10px;color:#64748b;padding:0 6px;">No frames loaded for "${st}" (${dir}).</span>`;
    const scrubLbl = document.getElementById('anim-scrub-label');
    if (scrubLbl) scrubLbl.textContent = '0 / 0';
    renderAnimPreviewCanvas(null);
    return;
  }

  strip.innerHTML = '';
  frames.forEach((f, idx) => {
    const card = document.createElement('div');
    card.className = `anim-frame-card ${idx === animPreview.currentFrameIdx ? 'active' : ''}`;
    card.innerHTML = `<img src="${f.src}" /><span class="f-idx">${idx + 1}</span><button class="f-del" title="Remove frame">×</button>`;
    card.addEventListener('click', () => {
      animPreview.playing = false;
      const playBtn = document.getElementById('btn-anim-play');
      if (playBtn) playBtn.textContent = '▶ Play';
      animPreview.progress = idx / frames.length;
      const scrub = document.getElementById('anim-scrubber');
      if (scrub) scrub.value = animPreview.progress.toFixed(2);
      animPreview.currentFrameIdx = idx;
      renderAnimStrip();
    });
    card.querySelector('.f-del').addEventListener('click', (e) => {
      e.stopPropagation();
      frames.splice(idx, 1);
      animPreview.currentFrameIdx = Math.min(animPreview.currentFrameIdx, Math.max(0, frames.length - 1));
      renderAnimStrip();
    });
    strip.appendChild(card);
  });
  renderAnimPreviewCanvas(frames[animPreview.currentFrameIdx]?.img);
}

// Apply scale factor relative to each frame's original image (supports downscale & reset)
function applyScaleToCurrentFrames(factor) {
  const st = state.selectedAnimState;
  const dir = state.selectedAnimDir || 'ALL';
  const anim = state.animations[st];
  const frames = getAnimFrames(anim, dir);
  if (!anim || frames.length === 0) {
    showToast(`No frames to scale in "${st}" (${dir})`);
    return;
  }

  let done = 0;
  frames.forEach(frame => {
    if (!frame.origSrc) frame.origSrc = frame.src;
    const origImg = new Image();
    origImg.onload = () => {
      const targetSrc = factor === 1 ? frame.origSrc : scaleFrameNearestNeighbor(origImg, factor);
      const newImg = new Image();
      newImg.onload = () => {
        frame.src = targetSrc;
        frame.img = newImg;
        frame.scaleFactor = factor;
        done++;
        if (done === frames.length) {
          renderAnimStrip();
          showToast(`Set "${st}" (${dir}) to ${factor}× original (${newImg.width}×${newImg.height})`);
        }
      };
      newImg.src = targetSrc;
    };
    origImg.src = frame.origSrc;
  });
}

function wireAnimationUI() {
  const stateSel = document.getElementById('anim-state-select');
  if (stateSel) {
    stateSel.addEventListener('change', e => {
      state.selectedAnimState = e.target.value;
      ensureAnimState(state.selectedAnimState);
      animPreview.progress = 0;
      animPreview.currentFrameIdx = 0;
      renderAnimStrip();
    });
  }

  const dirSelect = document.getElementById('anim-dir-select');
  if (dirSelect) {
    dirSelect.addEventListener('change', e => {
      state.selectedAnimDir = e.target.value;
      animPreview.progress = 0;
      animPreview.currentFrameIdx = 0;
      renderAnimStrip();
    });
  }

  const fpsEl = document.getElementById('anim-fps');
  if (fpsEl) {
    fpsEl.addEventListener('input', e => {
      const anim = state.animations[state.selectedAnimState];
      const dir = state.selectedAnimDir || 'ALL';
      const val = Math.max(1, Math.min(60, Number(e.target.value) || 6));
      if (dir === 'ALL') {
        anim.fps = val;
      } else {
        if (!anim.dirFps) anim.dirFps = {};
        anim.dirFps[dir] = val;
      }
    });
  }

  const easingEl = document.getElementById('anim-easing');
  if (easingEl) {
    easingEl.addEventListener('change', e => {
      state.animations[state.selectedAnimState].easing = e.target.value;
    });
  }

  const loopEl = document.getElementById('anim-loop-mode');
  if (loopEl) {
    loopEl.addEventListener('change', e => {
      state.animations[state.selectedAnimState].loopMode = e.target.value;
    });
  }

  const easeStart = document.getElementById('anim-ease-start');
  if (easeStart) {
    easeStart.addEventListener('change', e => {
      const anim = state.animations[state.selectedAnimState];
      const frames = getAnimFrames(anim, state.selectedAnimDir);
      const maxF = Math.max(1, frames.length);
      const val = Math.max(1, Math.min(maxF, Number(e.target.value) || 1));
      anim.easeStart = val;
      if ((anim.easeEnd ?? maxF) < val) anim.easeEnd = val;
      renderAnimStrip();
    });
  }

  const easeEnd = document.getElementById('anim-ease-end');
  if (easeEnd) {
    easeEnd.addEventListener('change', e => {
      const anim = state.animations[state.selectedAnimState];
      const frames = getAnimFrames(anim, state.selectedAnimDir);
      const maxF = Math.max(1, frames.length);
      const minF = anim.easeStart ?? 1;
      const val = Math.max(minF, Math.min(maxF, Number(e.target.value) || maxF));
      anim.easeEnd = val;
      renderAnimStrip();
    });
  }

  // Non-destructive Scale button (works for both upscale & downscale relative to original)
  const upscaleBtn = document.getElementById('btn-anim-upscale');
  if (upscaleBtn) {
    upscaleBtn.addEventListener('click', () => {
      const factor = Number(document.getElementById('anim-upscale-factor')?.value) || 1;
      applyScaleToCurrentFrames(factor);
    });
  }

  const playBtn = document.getElementById('btn-anim-play');
  if (playBtn) {
    playBtn.addEventListener('click', () => {
      animPreview.playing = !animPreview.playing;
      playBtn.textContent = animPreview.playing ? '⏸ Pause' : '▶ Play';
    });
  }

  const stopBtn = document.getElementById('btn-anim-stop');
  if (stopBtn) {
    stopBtn.addEventListener('click', () => {
      animPreview.playing = false;
      animPreview.progress = 0;
      animPreview.direction = 1;
      animPreview.currentFrameIdx = 0;
      if (playBtn) playBtn.textContent = '▶ Play';
      const scrub = document.getElementById('anim-scrubber');
      if (scrub) scrub.value = 0;
      renderAnimStrip();
    });
  }

  const prevBtn = document.getElementById('btn-anim-prev');
  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      const frames = getAnimFrames(state.animations[state.selectedAnimState], state.selectedAnimDir);
      if (!frames.length) return;
      animPreview.playing = false;
      if (playBtn) playBtn.textContent = '▶ Play';
      animPreview.currentFrameIdx = (animPreview.currentFrameIdx - 1 + frames.length) % frames.length;
      animPreview.progress = animPreview.currentFrameIdx / frames.length;
      const scrub = document.getElementById('anim-scrubber');
      if (scrub) scrub.value = animPreview.progress.toFixed(2);
      renderAnimStrip();
    });
  }

  const nextBtn = document.getElementById('btn-anim-next');
  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      const frames = getAnimFrames(state.animations[state.selectedAnimState], state.selectedAnimDir);
      if (!frames.length) return;
      animPreview.playing = false;
      if (playBtn) playBtn.textContent = '▶ Play';
      animPreview.currentFrameIdx = (animPreview.currentFrameIdx + 1) % frames.length;
      animPreview.progress = animPreview.currentFrameIdx / frames.length;
      const scrub = document.getElementById('anim-scrubber');
      if (scrub) scrub.value = animPreview.progress.toFixed(2);
      renderAnimStrip();
    });
  }

  const scrub = document.getElementById('anim-scrubber');
  if (scrub) {
    scrub.addEventListener('input', e => {
      animPreview.playing = false;
      if (playBtn) playBtn.textContent = '▶ Play';
      animPreview.progress = Number(e.target.value);
    });
  }

  const fileInput = document.getElementById('input-anim-frames');
  if (fileInput) {
    fileInput.addEventListener('change', e => {
      const files = Array.from(e.target.files).sort((a, b) => a.name.localeCompare(b.name));
      const st = state.selectedAnimState;
      const dir = state.selectedAnimDir || 'ALL';
      const anim = ensureAnimState(st); // <-- added this
      const targetList = getAnimFrames(anim, dir); // <-- use anim instead of state.animations[st]
      files.forEach(file => {
        const reader = new FileReader();
        reader.onload = ev => {
          const img = new Image();
          img.onload = () => {
            targetList.push({
              src: ev.target.result,
              origSrc: ev.target.result,
              scaleFactor: 1,
              img
            });
            renderAnimStrip();
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });
      showToast(`Loaded ${files.length} frame(s) into "${st}" (${dir})`);
      e.target.value = '';
    });
  }

  const clearBtn = document.getElementById('btn-clear-anim');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      const st = state.selectedAnimState;
      const dir = state.selectedAnimDir || 'ALL';
      const targetList = getAnimFrames(state.animations[st], dir);
      targetList.length = 0;
      animPreview.playing = false;
      animPreview.progress = 0;
      animPreview.currentFrameIdx = 0;
      if (playBtn) playBtn.textContent = '▶ Play';
      renderAnimStrip();
      showToast(`Cleared "${st}" (${dir}) frames`);
    });
  }
}

// --- Per-Animation Sprite Offset X / Y ---
(function wireAnimOffsets() {
  function getCurStateName() {
    const sel = document.getElementById('anim-state-select');
    return sel?.value || state?.selectedAnimState || 'idle';
  }
  function updateStatus(name, oxVal, oyVal, saved) {
    const st = document.getElementById('anim-offset-status');
    if (st) {
      st.textContent = (saved ? 'Saved ' : '') + name + ': X=' + oxVal + ', Y=' + oyVal;
      st.style.color = saved ? '#6ee7b7' : '#94a3b8';
    }
  }
  function syncOffsetInputs() {
    const ox = document.getElementById('anim-offset-x');
    const oy = document.getElementById('anim-offset-y');
    if (!ox || !oy || !state?.animations) return;
    const name = getCurStateName();
    const a = state.animations[name];
    const xVal = (a && typeof a.offsetX === 'number') ? a.offsetX : 0;
    const yVal = (a && typeof a.offsetY === 'number') ? a.offsetY : 0;
    ox.value = xVal;
    oy.value = yVal;
    updateStatus(name, xVal, yVal, false);
  }
  function applyOffsetInputs() {
    const ox = document.getElementById('anim-offset-x');
    const oy = document.getElementById('anim-offset-y');
    if (!ox || !oy || !state?.animations) return;
    const name = getCurStateName();
    const a = state.animations[name] || (state.animations[name] = { frames: [] });
    a.offsetX = Number(ox.value) || 0;
    a.offsetY = Number(oy.value) || 0;
    updateStatus(name, a.offsetX, a.offsetY, true);
    if (typeof showToast === 'function') showToast('Offset saved for ' + name + ': ' + a.offsetX + ', ' + a.offsetY);
    if (typeof redrawPreviewNow === 'function') redrawPreviewNow();
    if (typeof render === 'function') render();
  }
  function init() {
    document.getElementById('anim-state-select')?.addEventListener('change', syncOffsetInputs);
    document.getElementById('btn-anim-offset-apply')?.addEventListener('click', applyOffsetInputs);
    syncOffsetInputs();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
