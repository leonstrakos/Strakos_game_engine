// node-graph.js — Draggable, Zoomable Blackboard Node Graph for STRandPIT Blueprints & Living Castle Effects
(function () {
  let graphOpen = false;
  let panX = 24, panY = 24;
  let zoom = 1.0;
  let selectedRuleIdx = null;
  let filterMode = 'all'; // 'all' | 'bp' | 'sim'

  function ensureGraphStyles() {
    if (document.getElementById('bp-graph-styles')) return;
    const st = document.createElement('style');
    st.id = 'bp-graph-styles';
    st.textContent = `
      #bp-graph-wrap {
        position: relative;
        width: 100%;
        height: 400px;
        border-radius: 12px;
        border: 1px solid rgba(129,140,248,0.32);
        background-color: #070a12;
        background-image: radial-gradient(rgba(148,163,184,0.22) 1px, transparent 1px);
        background-size: 18px 18px;
        overflow: hidden;
        margin-top: 6px;
        cursor: grab;
      }
      #bp-graph-wrap:active { cursor: grabbing; }
      #bp-graph-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }
      #bp-graph-nodes {
        position: absolute;
        inset: 0;
        transform-origin: 0 0;
      }
      .bp-graph-controls {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 20;
        display: flex;
        align-items: center;
        gap: 4px;
        background: rgba(15,23,42,0.88);
        border: 1px solid rgba(148,163,184,0.28);
        border-radius: 8px;
        padding: 3px 6px;
        font-size: 10px;
        color: #e2e8f0;
        backdrop-filter: blur(6px);
      }
      .bp-graph-controls button {
        background: rgba(30,41,59,0.9);
        color: #f8fafc;
        border: 1px solid rgba(148,163,184,0.25);
        border-radius: 5px;
        padding: 1px 6px;
        cursor: pointer;
        font-size: 10px;
        font-weight: 700;
      }
      .bp-graph-controls button.active {
        border-color: #c084fc;
        background: rgba(168,85,247,0.35);
      }
      .bp-g-node {
        position: absolute;
        width: 174px;
        border-radius: 10px;
        padding: 7px 9px;
        font-size: 10px;
        color: #f8fafc;
        cursor: move;
        user-select: none;
        box-shadow: 0 6px 18px rgba(0,0,0,0.45);
        backdrop-filter: blur(4px);
      }
      .bp-g-node.sel {
        outline: 2px solid #ffffff;
        outline-offset: 2px;
      }
      .bp-g-port {
        font-family: ui-monospace, monospace;
        font-size: 9.5px;
        color: #e2e8f0;
        opacity: 0.92;
      }
      .bp-g-sim {
        margin-top: 4px;
        padding-top: 4px;
        border-top: 1px dashed rgba(216,180,254,0.35);
        color: #e9d5ff;
        font-size: 9px;
        font-weight: 700;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `;
    document.head.appendChild(st);
  }

  function hasSimEffect(rule) {
    return Boolean(rule?.simEffect && rule.simEffect.type && rule.simEffect.type !== 'none');
  }

  function renderGraph() {
    const bp = (typeof getActiveBP === 'function') ? getActiveBP() : null;
    const wrap = document.getElementById('bp-graph-wrap');
    if (!bp || !wrap) return;

    const svg = wrap.querySelector('#bp-graph-svg');
    const layer = wrap.querySelector('#bp-graph-nodes');
    const zLabel = wrap.querySelector('#bp-graph-zoom-label');
    if (zLabel) zLabel.textContent = Math.round(zoom * 100) + '%';

    const gridSize = Math.max(8, 18 * zoom);
    wrap.style.backgroundSize = gridSize + 'px ' + gridSize + 'px';
    wrap.style.backgroundPosition = panX + 'px ' + panY + 'px';
    layer.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    layer.innerHTML = '';

    const rules = bp.rules || [];
    rules.forEach((r, i) => {
      if (typeof r._gx !== 'number' || typeof r._gy !== 'number') {
        const col = i % 3;
        const row = Math.floor(i / 3);
        r._gx = 16 + col * 196;
        r._gy = 16 + row * 116;
      }
    });

    const visibleEntries = rules
      .map((rule, idx) => ({ rule, idx }))
      .filter(({ rule }) => {
        if (filterMode === 'sim') return hasSimEffect(rule);
        if (filterMode === 'bp') return !hasSimEffect(rule);
        return true;
      });

    const visibleIdxSet = new Set(visibleEntries.map(e => e.idx));

    function drawWires() {
      const paths = [];
      visibleEntries.forEach(({ rule: r, idx: i }) => {
        visibleEntries.forEach(({ rule: next, idx: j }) => {
          if (i === j) return;
          if (r.to && next.from === r.to) {
            const x1 = (r._gx + 174) * zoom + panX;
            const y1 = (r._gy + 34) * zoom + panY;
            const x2 = next._gx * zoom + panX;
            const y2 = (next._gy + 34) * zoom + panY;
            const dx = Math.max(30, Math.abs(x2 - x1) * 0.5);
            const col = hasSimEffect(r) ? '#c084fc' : (r.color || '#6366f1');
            paths.push(`<path d="M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}" fill="none" stroke="${col}" stroke-opacity="0.75" stroke-width="${Math.max(1.5, 2 * zoom)}" />`);
          }
        });
      });
      svg.innerHTML = paths.join('');
    }

    visibleEntries.forEach(({ rule: r, idx }) => {
      const isSim = hasSimEffect(r);
      const col = r.color || (isSim ? '#a855f7' : '#6366f1');
      const el = document.createElement('div');
      el.className = 'bp-g-node' + (selectedRuleIdx === idx ? ' sel' : '');
      el.style.left = r._gx + 'px';
      el.style.top = r._gy + 'px';
      el.style.background = col + '2b';
      el.style.border = '1px solid ' + col + 'aa';
      el.style.borderLeft = '4px solid ' + col;

      const label = (r.name && r.name.trim()) ? r.name : ('Rule #' + (idx + 1));
      const fx = r.simEffect;
      const simHtml = isSim
        ? `<div class="bp-g-sim">⚡ ${fx.type}: ${fx.stat || fx.room || ''} ${fx.type === 'add_stat' || fx.type === 'set_stat' ? (fx.value ?? '') : ''}</div>`
        : '';

      el.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;gap:4px;">' +
          '<b style="font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + label + '</b>' +
          '<span style="background:' + (isSim ? '#c084fc' : col) + ';color:#000;font-weight:800;border-radius:4px;padding:0 4px;font-size:9px;">' + (isSim ? '⚡#' : '#') + (idx + 1) + '</span>' +
        '</div>' +
        '<div class="bp-g-port">FROM: ' + (r.from === '*' ? '* (any)' : r.from) + '</div>' +
        '<div class="bp-g-port">WHEN: <b style="color:#fde047;">' + (r.on || 'pointerdown') + '</b></div>' +
        '<div class="bp-g-port">GO TO: <b style="color:#7dd3fc;">' + (r.to || 'idle') + '</b></div>' +
        simHtml;

      let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0;
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        selectedRuleIdx = idx;
        dragging = true;
        sx = e.clientX; sy = e.clientY;
        ox = r._gx; oy = r._gy;
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        r._gx = Math.round(ox + (e.clientX - sx) / zoom);
        r._gy = Math.round(oy + (e.clientY - sy) / zoom);
        el.style.left = r._gx + 'px';
        el.style.top = r._gy + 'px';
        drawWires();
      });
      el.addEventListener('pointerup', () => { dragging = false; });
      layer.appendChild(el);
    });

    if (visibleIdxSet.size === 0) {
      layer.innerHTML = '<div style="position:absolute;top:28px;left:24px;color:#94a3b8;font-size:11px;">No rules match this filter.</div>';
    }

    drawWires();
  }

  function injectGraphToggle() {
    const rList = document.getElementById('bp-rules-list');
    if (!rList || document.getElementById('btn-bp-toggle-graph')) return;
    ensureGraphStyles();

    const addBtn = document.getElementById('btn-bp-add-rule');
    const headerRow = addBtn?.parentElement;

    const btnGroup = document.createElement('div');
    btnGroup.style.cssText = 'display:flex;align-items:center;gap:6px;';

    const toggleBtn = document.createElement('button');
    toggleBtn.id = 'btn-bp-toggle-graph';
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn btn-solid';
    toggleBtn.style.cssText = 'padding:3px 9px;font-size:10.5px;font-weight:700;border-color:#6366f1;background:rgba(99,102,241,0.22);color:#c7d2fe;';
    toggleBtn.textContent = '◈ Graph View';

    if (headerRow && addBtn) {
      headerRow.insertBefore(btnGroup, addBtn);
      btnGroup.appendChild(toggleBtn);
      btnGroup.appendChild(addBtn);
    }

    const wrap = document.createElement('div');
    wrap.id = 'bp-graph-wrap';
    wrap.style.display = 'none';
    wrap.innerHTML =
      '<div class="bp-graph-controls">' +
        '<button type="button" data-fmode="all" class="active">All</button>' +
        '<button type="button" data-fmode="bp">BP</button>' +
        '<button type="button" data-fmode="sim">⚡ Sim</button>' +
        '<button type="button" id="bp-g-zout" title="Zoom Out">−</button>' +
        '<span id="bp-graph-zoom-label" style="min-width:34px;text-align:center;">100%</span>' +
        '<button type="button" id="bp-g-zin" title="Zoom In">+</button>' +
        '<button type="button" id="bp-g-zreset" title="Reset View">⟲</button>' +
      '</div>' +
      '<svg id="bp-graph-svg"></svg>' +
      '<div id="bp-graph-nodes"></div>';
    rList.parentElement.insertBefore(wrap, rList);

    wrap.querySelectorAll('[data-fmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        filterMode = btn.dataset.fmode;
        wrap.querySelectorAll('[data-fmode]').forEach(b => b.classList.toggle('active', b === btn));
        renderGraph();
      });
    });

    const setZoom = (newZ) => {
      zoom = Math.max(0.35, Math.min(2.2, newZ));
      renderGraph();
    };
    wrap.querySelector('#bp-g-zout').addEventListener('click', () => setZoom(zoom - 0.15));
    wrap.querySelector('#bp-g-zin').addEventListener('click', () => setZoom(zoom + 0.15));
    wrap.querySelector('#bp-g-zreset').addEventListener('click', () => { panX = 24; panY = 24; zoom = 1.0; renderGraph(); });

    wrap.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom(zoom + delta);
    }, { passive: false });

    let panning = false, psx = 0, psy = 0, pox = 0, poy = 0;
    wrap.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.bp-g-node, .bp-graph-controls')) return;
      panning = true;
      psx = e.clientX; psy = e.clientY;
      pox = panX; poy = panY;
      wrap.setPointerCapture(e.pointerId);
    });
    wrap.addEventListener('pointermove', (e) => {
      if (!panning) return;
      panX = pox + (e.clientX - psx);
      panY = poy + (e.clientY - psy);
      renderGraph();
    });
    wrap.addEventListener('pointerup', () => { panning = false; });

    toggleBtn.addEventListener('click', () => {
      graphOpen = !graphOpen;
      wrap.style.display = graphOpen ? 'block' : 'none';
      rList.style.display = graphOpen ? 'none' : 'flex';
      toggleBtn.textContent = graphOpen ? '☰ List View' : '◈ Graph View';
      toggleBtn.style.background = graphOpen ? '#6366f1' : 'rgba(99,102,241,0.22)';
      toggleBtn.style.color = graphOpen ? '#ffffff' : '#c7d2fe';
      if (graphOpen) renderGraph();
    });

    window.renderBPGraphIfOpen = () => { if (graphOpen) renderGraph(); };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectGraphToggle);
  } else {
    injectGraphToggle();
  }
})();