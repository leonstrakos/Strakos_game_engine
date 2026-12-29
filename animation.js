// animation.js — Easing curves, playback controller, frame scrubber, and live preview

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

const animPreview = {
  playing: false,
  progress: 0, // normalized 0..1 within cycle
  direction: 1,
  currentFrameIdx: 0
};

function sampleAnimationFrame(anim, timeSec) {
  if (!anim || !anim.frames || anim.frames.length === 0) return { img: null, index: 0, progress: 0 };
  const n = anim.frames.length;
  if (n === 1) return { img: anim.frames[0].img, index: 0, progress: 0 };

  const fps = Math.max(1, anim.fps || 6);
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

  const easeFn = Easings[anim.easing] || Easings.linear;
  const easedT = Math.max(0, Math.min(1, easeFn(rawT)));
  const index = Math.min(n - 1, Math.floor(easedT * n));
  return { img: anim.frames[index].img, index, progress: rawT };
}

function getActivePlayerSprite() {
  const anim = state.animations[state.player.animState] || state.animations.idle;
  if (anim && anim.frames.length > 0) {
    return sampleAnimationFrame(anim, state.player.animTime).img;
  }
  return state.player.sprite;
}

function serializeAnimations() {
  const out = {};
  for (const [k, v] of Object.entries(state.animations)) {
    out[k] = {
      fps: v.fps,
      easing: v.easing || 'linear',
      loopMode: v.loopMode || 'loop',
      frames: v.frames.map(f => f.src)
    };
  }
  return out;
}

function deserializeAnimations(obj) {
  if (!obj) return;
  for (const [k, v] of Object.entries(obj)) {
    if (!state.animations[k]) state.animations[k] = { fps: 6, easing: 'linear', loopMode: 'loop', frames: [] };
    state.animations[k].fps = v.fps || 6;
    state.animations[k].easing = v.easing || 'linear';
    state.animations[k].loopMode = v.loopMode || 'loop';
    state.animations[k].frames = (v.frames || []).map(src => {
      const img = new Image();
      img.src = src;
      return { src, img };
    });
  }
  renderAnimStrip();
}

function renderAnimPreviewCanvas(img) {
  const pc = document.getElementById('anim-preview-canvas');
  if (!pc) return;
  const pctx = pc.getContext('2d');
  pctx.clearRect(0, 0, pc.width, pc.height);
  pctx.imageSmoothingEnabled = false;
  if (!img || !img.complete) return;
  const scale = Math.min(pc.width / img.width, pc.height / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  pctx.drawImage(img, Math.round((pc.width - dw) / 2), Math.round((pc.height - dh) / 2), Math.round(dw), Math.round(dh));
}

function updateAnimPreview(dt) {
  const anim = state.animations[state.selectedAnimState];
  if (!anim || anim.frames.length === 0) {
    renderAnimPreviewCanvas(null);
    return;
  }

  if (animPreview.playing) {
    const duration = anim.frames.length / Math.max(1, anim.fps || 6);
    if (anim.loopMode === 'pingpong') {
      animPreview.progress += (dt / duration) * animPreview.direction;
      if (animPreview.progress >= 1) { animPreview.progress = 1; animPreview.direction = -1; }
      else if (animPreview.progress <= 0) { animPreview.progress = 0; animPreview.direction = 1; }
    } else if (anim.loopMode === 'once') {
      animPreview.progress = Math.min(1, animPreview.progress + dt / duration);
      if (animPreview.progress >= 1) {
        animPreview.playing = false;
        document.getElementById('btn-anim-play').textContent = '▶ Play';
      }
    } else {
      animPreview.progress = (animPreview.progress + dt / duration) % 1;
    }
    const scrub = document.getElementById('anim-scrubber');
    if (scrub) scrub.value = animPreview.progress.toFixed(2);
  }

  const easeFn = Easings[anim.easing] || Easings.linear;
  const easedT = Math.max(0, Math.min(1, easeFn(animPreview.progress)));
  const idx = Math.min(anim.frames.length - 1, Math.floor(easedT * anim.frames.length));
  if (idx !== animPreview.currentFrameIdx) {
    animPreview.currentFrameIdx = idx;
    document.querySelectorAll('#anim-frame-strip .anim-frame-card').forEach((el, i) => {
      el.classList.toggle('active', i === idx);
    });
  }
  document.getElementById('anim-scrub-label').textContent = `${idx + 1} / ${anim.frames.length}`;
  renderAnimPreviewCanvas(anim.frames[idx]?.img);
}

function renderAnimStrip() {
  const st = state.selectedAnimState;
  const anim = state.animations[st] || { fps: 6, easing: 'linear', loopMode: 'loop', frames: [] };
  document.getElementById('anim-fps').value = anim.fps;
  document.getElementById('anim-easing').value = anim.easing || 'linear';
  document.getElementById('anim-loop-mode').value = anim.loopMode || 'loop';
  document.getElementById('anim-preview-label').textContent = `Frames (${st}): ${anim.frames.length}`;

  const strip = document.getElementById('anim-frame-strip');
  if (anim.frames.length === 0) {
    strip.innerHTML = `<span style="font-size:10px;color:#64748b;padding:0 6px;">No frames loaded for "${st}".</span>`;
    document.getElementById('anim-scrub-label').textContent = '0 / 0';
    renderAnimPreviewCanvas(null);
    return;
  }

  strip.innerHTML = '';
  anim.frames.forEach((f, idx) => {
    const card = document.createElement('div');
    card.className = `anim-frame-card ${idx === animPreview.currentFrameIdx ? 'active' : ''}`;
    card.innerHTML = `<img src="${f.src}" /><span class="f-idx">${idx + 1}</span><button class="f-del" title="Remove frame">×</button>`;
    card.addEventListener('click', () => {
      animPreview.playing = false;
      document.getElementById('btn-anim-play').textContent = '▶ Play';
      animPreview.progress = idx / anim.frames.length;
      document.getElementById('anim-scrubber').value = animPreview.progress.toFixed(2);
      animPreview.currentFrameIdx = idx;
      renderAnimStrip();
    });
    card.querySelector('.f-del').addEventListener('click', (e) => {
      e.stopPropagation();
      anim.frames.splice(idx, 1);
      animPreview.currentFrameIdx = Math.min(animPreview.currentFrameIdx, Math.max(0, anim.frames.length - 1));
      renderAnimStrip();
    });
    strip.appendChild(card);
  });
  renderAnimPreviewCanvas(anim.frames[animPreview.currentFrameIdx]?.img);
}

function wireAnimationUI() {
  document.getElementById('anim-state-select').addEventListener('change', e => {
    state.selectedAnimState = e.target.value;
    animPreview.progress = 0;
    animPreview.currentFrameIdx = 0;
    renderAnimStrip();
  });
  document.getElementById('anim-fps').addEventListener('input', e => {
    state.animations[state.selectedAnimState].fps = Math.max(1, Math.min(60, Number(e.target.value) || 6));
  });
  document.getElementById('anim-easing').addEventListener('change', e => {
    state.animations[state.selectedAnimState].easing = e.target.value;
  });
  document.getElementById('anim-loop-mode').addEventListener('change', e => {
    state.animations[state.selectedAnimState].loopMode = e.target.value;
  });
  document.getElementById('btn-anim-play').addEventListener('click', () => {
    animPreview.playing = !animPreview.playing;
    document.getElementById('btn-anim-play').textContent = animPreview.playing ? '⏸ Pause' : '▶ Play';
  });
  document.getElementById('btn-anim-stop').addEventListener('click', () => {
    animPreview.playing = false;
    animPreview.progress = 0;
    animPreview.direction = 1;
    animPreview.currentFrameIdx = 0;
    document.getElementById('btn-anim-play').textContent = '▶ Play';
    document.getElementById('anim-scrubber').value = 0;
    renderAnimStrip();
  });
  document.getElementById('btn-anim-prev').addEventListener('click', () => {
    const anim = state.animations[state.selectedAnimState];
    if (!anim.frames.length) return;
    animPreview.playing = false;
    document.getElementById('btn-anim-play').textContent = '▶ Play';
    animPreview.currentFrameIdx = (animPreview.currentFrameIdx - 1 + anim.frames.length) % anim.frames.length;
    animPreview.progress = animPreview.currentFrameIdx / anim.frames.length;
    document.getElementById('anim-scrubber').value = animPreview.progress.toFixed(2);
    renderAnimStrip();
  });
  document.getElementById('btn-anim-next').addEventListener('click', () => {
    const anim = state.animations[state.selectedAnimState];
    if (!anim.frames.length) return;
    animPreview.playing = false;
    document.getElementById('btn-anim-play').textContent = '▶ Play';
    animPreview.currentFrameIdx = (animPreview.currentFrameIdx + 1) % anim.frames.length;
    animPreview.progress = animPreview.currentFrameIdx / anim.frames.length;
    document.getElementById('anim-scrubber').value = animPreview.progress.toFixed(2);
    renderAnimStrip();
  });
  document.getElementById('anim-scrubber').addEventListener('input', e => {
    animPreview.playing = false;
    document.getElementById('btn-anim-play').textContent = '▶ Play';
    animPreview.progress = Number(e.target.value);
  });
  document.getElementById('input-anim-frames').addEventListener('change', e => {
    const files = Array.from(e.target.files).sort((a, b) => a.name.localeCompare(b.name));
    const st = state.selectedAnimState;
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          state.animations[st].frames.push({ src: ev.target.result, img });
          renderAnimStrip();
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
    showToast(`Loaded ${files.length} frame(s) into "${st}"`);
    e.target.value = '';
  });
  document.getElementById('btn-clear-anim').addEventListener('click', () => {
    state.animations[state.selectedAnimState].frames = [];
    animPreview.playing = false;
    animPreview.progress = 0;
    animPreview.currentFrameIdx = 0;
    document.getElementById('btn-anim-play').textContent = '▶ Play';
    renderAnimStrip();
    showToast(`Cleared "${state.selectedAnimState}" frames`);
  });
}
