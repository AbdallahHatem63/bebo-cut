/* Bebo Cut: Arabic typography controls and zoom presets, injected into the inspector. */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var FONTS = ['Cairo', 'Tajawal', 'Alexandria', 'IBM Plex Sans Arabic', 'Readex Pro'];
  var SHADOWS = [
    { id: 'none', ar: 'بدون', en: 'None', size: 0, color: 'rgba(0,0,0,0)' },
    { id: 'soft', ar: 'خفيف', en: 'Soft', size: 0.18, color: 'rgba(0,0,0,.45)' },
    { id: 'strong', ar: 'قوي', en: 'Strong', size: 0.34, color: 'rgba(0,0,0,.75)' },
  ];
  var ZOOMS = [
    { id: 'push', ar: 'زوم داخل', en: 'Slow push-in', build: function (d) { return { scale: [{ t: 0, v: 1 }, { t: d, v: 1.14 }] }; } },
    { id: 'pull', ar: 'زوم خارج', en: 'Pull out', build: function (d) { return { scale: [{ t: 0, v: 1.14 }, { t: d, v: 1 }] }; } },
    { id: 'punch', ar: 'بانش', en: 'Punch zoom', build: function (d) { return { scale: [{ t: 0, v: 1 }, { t: Math.min(0.25, d * 0.2), v: 1.2 }, { t: d, v: 1.04 }] }; } },
    { id: 'kenburns', ar: 'كين بيرنز', en: 'Ken Burns', build: function (d) { return { scale: [{ t: 0, v: 1.02 }, { t: d, v: 1.16 }], x: [{ t: 0, v: 0.44 }, { t: d, v: 0.56 }] }; } },
    { id: 'multi', ar: 'متعدد النقاط', en: 'Multi-point', build: function (d) { return { scale: [{ t: 0, v: 1 }, { t: d * 0.4, v: 1.18 }, { t: d * 0.7, v: 1.03 }, { t: d, v: 1.12 }] }; } },
  ];

  function bebo() { return window.__bebo; }
  function selectedClip() {
    var b = bebo();
    if (!b || !b.project || !b.selection) return null;
    return (b.project.clips || []).find(function (c) { return c.id === b.selection; }) || null;
  }
  function clipDur(c) {
    if (typeof c.out === 'number' && typeof c.in === 'number') return Math.max(0.2, (c.out - c.in) / (c.speed || 1));
    return Math.max(0.2, c.dur || 3);
  }
  function commit(label) { var b = bebo(); if (b && b.commit) b.commit(label || 'studio'); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function field(labelText, control) {
    var f = el('div', 'field');
    f.appendChild(el('div', 'field-label', labelText));
    f.appendChild(control);
    return f;
  }
  function slider(min, max, step, value, onInput, unit) {
    var wrap = el('div', 'inline-field');
    var r = document.createElement('input');
    r.type = 'range'; r.min = String(min); r.max = String(max); r.step = String(step); r.value = String(value);
    var out = el('span', null, (unit === '%' ? Math.round(value * 100) + '%' : String(value)));
    r.oninput = function () {
      var v = parseFloat(r.value);
      out.textContent = unit === '%' ? Math.round(v * 100) + '%' : String(v);
      onInput(v);
    };
    wrap.appendChild(r); wrap.appendChild(out);
    return wrap;
  }
  function colorInput(value, onInput) {
    var i = document.createElement('input');
    i.type = 'color';
    i.value = value || '#ffffff';
    i.oninput = function () { onInput(i.value); };
    return i;
  }
  function chipRow(items, activeId, onPick) {
    var row = el('div', 'chip-row');
    items.forEach(function (it) {
      var b = el('button', 'chip' + (it.id === activeId ? ' active' : ''), it.label);
      b.type = 'button';
      b.onclick = function () { onPick(it); };
      row.appendChild(b);
    });
    return row;
  }

  /* ---------- text typography ---------- */
  function textSection(c) {
    var g = el('div', 'insp-group');
    g.dataset.studio = 'text';
    g.appendChild(el('div', 'field-label', T('الخط والتنسيق', 'Type & style')));

    var fontSel = document.createElement('select');
    FONTS.forEach(function (f) {
      var o = document.createElement('option');
      o.value = f; o.textContent = f;
      if ((c.fontFamily || 'Cairo') === f) o.selected = true;
      fontSel.appendChild(o);
    });
    fontSel.onchange = function () {
      c.fontFamily = fontSel.value;
      var fam = fontSel.value;
      if (document.fonts && document.fonts.load) {
        document.fonts.load('700 64px "' + fam + '"').then(function () { commit('font'); }, function () { commit('font'); });
      }
      commit('font');
    };
    g.appendChild(field(T('نوع الخط', 'Font'), fontSel));

    var colors = el('div', 'color-row');
    colors.appendChild(colorInput(c.color || '#ffffff', function (v) { c.color = v; commit('text-color'); }));
    colors.appendChild(colorInput(c.strokeColor || '#000000', function (v) { c.stroke = true; c.strokeColor = v; commit('stroke-color'); }));
    colors.appendChild(colorInput(c.bgColor || '#000000', function (v) { c.bg = true; c.bgColor = v; commit('bg-color'); }));
    var legend = el('div', 'field-label', T('لون النص · الحدود · الخلفية', 'Text · outline · background'));
    g.appendChild(field(T('الألوان', 'Colours'), colors));
    g.appendChild(legend);

    g.appendChild(field(T('تباعد الأسطر', 'Line spacing'), slider(0.9, 2.2, 0.05, c.lineHeight || 1.28, function (v) { c.lineHeight = v; commit('line-height'); })));
    g.appendChild(field(T('تباعد الحروف', 'Letter spacing'), slider(0, 8, 0.5, c.letterSpacing || 0, function (v) { c.letterSpacing = v; commit('letter-spacing'); }, 'px')));

    var activeShadow = 'soft';
    if (c.shadowSize === 0) activeShadow = 'none';
    else if ((c.shadowSize || 0.18) > 0.25) activeShadow = 'strong';
    g.appendChild(field(T('الظل', 'Shadow'), chipRow(
      SHADOWS.map(function (s) { return { id: s.id, label: T(s.ar, s.en) }; }),
      activeShadow,
      function (it) {
        var s = SHADOWS.find(function (x) { return x.id === it.id; });
        c.shadowSize = s.size; c.shadowColor = s.color;
        commit('shadow');
      }
    )));
    return g;
  }

  /* ---------- zoom presets ---------- */
  function zoomSection(c) {
    var g = el('div', 'insp-group');
    g.dataset.studio = 'zoom';
    g.appendChild(el('div', 'field-label', T('زوم تلقائي', 'Auto zoom')));
    var row = el('div', 'chip-row');
    ZOOMS.forEach(function (z) {
      var b = el('button', 'chip', T(z.ar, z.en));
      b.type = 'button';
      b.title = T('يكتب الكيفريمات على المقطع', 'Writes keyframes on the clip');
      b.onclick = function () {
        var d = clipDur(c);
        c.kf = c.kf || {};
        var k = z.build(d);
        if (k.scale) c.kf.scale = k.scale;
        if (k.x) c.kf.x = k.x;
        if (k.y) c.kf.y = k.y;
        commit('zoom-preset');
      };
      row.appendChild(b);
    });
    g.appendChild(row);
    var clear = el('button', 'chip', T('مسح الزوم', 'Clear zoom'));
    clear.type = 'button';
    clear.onclick = function () {
      if (c.kf) { delete c.kf.scale; delete c.kf.x; delete c.kf.y; }
      commit('zoom-clear');
    };
    var wrap = el('div', 'chip-row');
    wrap.appendChild(clear);
    g.appendChild(wrap);
    return g;
  }

  /* ---------- injection ---------- */
  var busy = false;
  function ensure() {
    var insp = document.getElementById('inspector');
    if (!insp || busy) return;
    var c = selectedClip();
    var wanted = null;
    if (c && c.type === 'text') wanted = 'text';
    else if (c && (c.type === 'video' || c.type === 'image')) wanted = 'zoom';
    var existing = insp.querySelector('[data-studio]');
    if (!wanted) { if (existing) existing.remove(); return; }
    var sig = wanted + '|' + c.id + '|' + [c.fontFamily, c.color, c.strokeColor, c.bgColor, c.lineHeight, c.letterSpacing,
      c.shadowSize, c.shadowColor, c.bg, c.stroke].join(',');
    if (existing && existing.dataset.sig === sig) return;
    if (existing) existing.remove();
    busy = true;
    try {
      var node = wanted === 'text' ? textSection(c) : zoomSection(c);
      node.dataset.sig = sig;
      insp.appendChild(node);
    } finally { busy = false; }
  }

  function refreshAfterPreviewDrag() {
    var cv = document.getElementById('preview');
    if (!cv || cv.dataset.studioRefresh === '1') return;
    cv.dataset.studioRefresh = '1';
    var done = function () { setTimeout(function () { if (bebo() && bebo().refreshInspector) bebo().refreshInspector(); }, 60); };
    cv.addEventListener('pointerup', done);
    cv.addEventListener('pointercancel', done);
  }

  function mount() {
    refreshAfterPreviewDrag();
    var insp = document.getElementById('inspector');
    if (!insp) { setTimeout(mount, 400); return; }
    var mo = new MutationObserver(function () { setTimeout(ensure, 30); });
    mo.observe(insp, { childList: true, subtree: true });
    document.addEventListener('click', function () { setTimeout(ensure, 60); }, true);
    document.addEventListener('langchange', function () {
      var e = insp.querySelector('[data-studio]');
      if (e) e.remove();
      setTimeout(ensure, 60);
    });
    setInterval(ensure, 1200);
    ensure();
  }

  window.BeboStudio = { zoomPresets: ZOOMS, fonts: FONTS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 300); });
  else setTimeout(mount, 300);
})();
