/* Bebo Cut — stock library. Static stock.json, CC0 items generated for this project,
   no runtime key. Items are fetched from this origin and added through the normal import path. */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var $ = function (id) { return document.getElementById(id); };
  var ITEMS = [], TABS = ['video', 'image', 'music', 'sfx'], tab = 'video', modal = null, preview = null;

  function toast(msg) {
    var t = $('toast');
    if (!t) { console.log(msg); return; }
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.add('hidden'); }, 3200);
  }

  function fmtDur(s) { if (s == null) return ''; return s >= 1 ? s.toFixed(s % 1 ? 1 : 0) + 's' : Math.round(s * 1000) + 'ms'; }

  function build() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.className = 'modal hidden';
    modal.id = 'stockModal';
    modal.innerHTML =
      '<div class="panel" style="width:min(980px,96vw);max-height:88vh;overflow:auto;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:16px;box-shadow:var(--shadow)">' +
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">' +
          '<b style="font-size:16px">' + T('مكتبة العناصر', 'Stock library') + '</b>' +
          '<span style="color:var(--muted);font-size:12px">' + T('كل العناصر CC0 — بدون مفاتيح ولا اشتراك', 'All CC0 — no keys, no subscription') + '</span>' +
          '<button class="btn ghost" id="stockClose" style="margin-inline-start:auto">' + T('إغلاق', 'Close') + '</button>' +
        '</div>' +
        '<div id="stockTabs" style="display:flex;gap:6px;margin-bottom:10px"></div>' +
        '<div id="stockPreview" style="display:none;margin-bottom:10px;background:var(--bg-deep);border:1px solid var(--line);border-radius:var(--radius-sm);padding:8px"></div>' +
        '<div id="stockGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px"></div>' +
        '<div style="margin-top:10px;color:var(--muted);font-size:12px" id="stockFoot"></div>' +
      '</div>';
    document.body.appendChild(modal);
    $('stockClose').onclick = function () { modal.classList.add('hidden'); stopPreview(); };
    modal.addEventListener('click', function (e) { if (e.target === modal) { modal.classList.add('hidden'); stopPreview(); } });
    TABS.forEach(function (k) {
      var b = document.createElement('button');
      b.className = 'chip'; b.dataset.tab = k;
      b.textContent = { video: T('فيديو', 'Video'), image: T('صور', 'Images'), music: T('موسيقى', 'Music'), sfx: T('مؤثرات', 'SFX') }[k];
      b.onclick = function () { tab = k; render(); };
      $('stockTabs').appendChild(b);
    });
    return modal;
  }

  function stopPreview() {
    if (preview) { try { preview.pause(); } catch (e) {} preview = null; }
    var p = $('stockPreview'); if (p) { p.style.display = 'none'; p.replaceChildren(); }
  }

  function showPreview(it) {
    var p = $('stockPreview'); stopPreview(); p.style.display = 'block';
    var el;
    if (it.kind === 'image') { el = document.createElement('img'); el.src = it.url; el.style.cssText = 'max-height:260px;max-width:100%;border-radius:6px'; }
    else if (it.kind === 'video') { el = document.createElement('video'); el.src = it.url; el.controls = true; el.style.cssText = 'max-height:260px;max-width:100%;border-radius:6px'; }
    else { el = document.createElement('audio'); el.src = it.url; el.controls = true; el.style.width = '100%'; }
    preview = el;
    p.appendChild(el);
    var meta = document.createElement('div');
    meta.style.cssText = 'color:var(--muted);font-size:12px;margin-top:6px';
    meta.textContent = it.title[T('ar', 'en') === 'ar' ? 'ar' : 'en'] + ' · ' + it.author + ' · ' + it.licence;
    p.appendChild(meta);
    if (el.play) { var pr = el.play(); if (pr && pr.catch) pr.catch(function () {}); }
  }

  function card(it) {
    var c = document.createElement('div');
    c.style.cssText = 'background:var(--bg-deep);border:1px solid var(--line);border-radius:var(--radius-sm);overflow:hidden;display:flex;flex-direction:column';
    var media = document.createElement('div');
    media.style.cssText = 'height:110px;background:#000;display:grid;place-items:center;cursor:pointer;position:relative';
    if (it.poster) {
      var im = document.createElement('img'); im.src = it.poster; im.style.cssText = 'width:100%;height:100%;object-fit:cover'; media.appendChild(im);
    } else if (it.kind === 'image') {
      var im2 = document.createElement('img'); im2.src = it.url; im2.style.cssText = 'width:100%;height:100%;object-fit:cover'; media.appendChild(im2);
    } else {
      media.innerHTML = '<span style="font-size:26px">' + (it.kind === 'music' ? '♪' : '🔊') + '</span>';
    }
    media.onclick = function () { showPreview(it); };
    var body = document.createElement('div');
    body.style.cssText = 'padding:8px;display:flex;flex-direction:column;gap:6px';
    var name = document.createElement('div');
    name.style.cssText = 'font-size:13px;font-weight:600';
    name.textContent = it.title[T('ar', 'en') === 'ar' ? 'ar' : 'en'];
    var meta = document.createElement('div');
    meta.style.cssText = 'font-size:11px;color:var(--muted);display:flex;gap:6px;flex-wrap:wrap';
    var bits = [];
    if (it.dur != null) bits.push(fmtDur(it.dur));
    if (it.bpm) bits.push(it.bpm + ' BPM · ' + Math.round(it.dur / (60 / it.bpm)) + ' ' + T('نبضة', 'beats'));
    bits.push(it.licence);
    meta.textContent = bits.join(' · ');
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;align-items:center';
    var add = document.createElement('button');
    add.className = 'btn'; add.style.cssText = 'flex:1;font-size:12px;padding:5px 8px';
    add.textContent = T('أضف', 'Add');
    add.onclick = function () { addItem(it, add); };
    var pv = document.createElement('button');
    pv.className = 'btn ghost'; pv.style.cssText = 'font-size:12px;padding:5px 8px';
    pv.textContent = T('معاينة', 'Preview');
    pv.onclick = function () { showPreview(it); };
    row.appendChild(add); row.appendChild(pv);
    body.appendChild(name); body.appendChild(meta); body.appendChild(row);
    c.appendChild(media); c.appendChild(body);
    return c;
  }

  async function addItem(it, btn) {
    if (!window.__bebo || !window.__bebo.importFiles) { toast(T('المحرر لسه بيحمّل', 'Editor not ready')); return; }
    var old = btn.textContent; btn.disabled = true; btn.textContent = T('جارٍ الإضافة…', 'Adding…');
    try {
      var res = await fetch(it.url, { cache: 'force-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var blob = await res.blob();
      if (!blob.size) throw new Error('empty file');
      var file = new File([blob], it.id + it.url.slice(it.url.lastIndexOf('.')), { type: blob.type || 'application/octet-stream' });
      await window.__bebo.importFiles([file], {});
      var proj = window.__bebo.project;
      var asset = (proj.assets || []).filter(function (a) { return a.name === file.name; }).pop();
      if (asset && it.bpm) { asset.bpm = it.bpm; asset.stockId = it.id; asset.author = it.author; asset.licence = it.licence; window.__bebo.commit('stock bpm'); }
      toast(T('اتضاف للتايم لاين · ', 'Added · ') + it.author + ' · ' + it.licence);
      paintBeats();
    } catch (e) {
      toast(T('فشل الإضافة: ', 'Add failed: ') + (e && e.message ? e.message : ''));
    } finally { btn.disabled = false; btn.textContent = old; }
  }

  /* beat markers: draw ticks on timeline clips whose asset carries a bpm */
  function paintBeats() {
    var proj = window.__bebo && window.__bebo.project;
    if (!proj) return;
    var byId = {};
    (proj.assets || []).forEach(function (a) { if (a.bpm) byId[a.id] = a; });
    var nodes = document.querySelectorAll('[data-clip-id]');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i], clip = null;
      for (var j = 0; j < proj.clips.length; j++) if (proj.clips[j].id === node.dataset.clipId) { clip = proj.clips[j]; break; }
      if (!clip) continue;
      var asset = byId[clip.assetId];
      var old = node.querySelector('.beat-ticks');
      if (!asset) { if (old) old.remove(); continue; }
      var dur = clip.dur || ((clip.out != null && clip.in != null ? (clip.out - clip.in) / (clip.speed || 1) : 0)) || asset.duration || asset.dur || 0;
      var beat = 60 / asset.bpm;
      var expected = Math.max(0, Math.floor(dur / beat));
      if (!expected) { if (old) old.remove(); continue; }
      if (old && Number(old.dataset.n) === expected) continue;
      if (old) old.remove();
      var layer = document.createElement('div');
      layer.className = 'beat-ticks';
      layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
      layer.dataset.n = String(expected);
      var count = expected;
      for (var b = 1; b <= count; b++) {
        var tick = document.createElement('div');
        var bar = b % 4 === 0;
        tick.style.cssText = 'position:absolute;top:0;bottom:0;width:1px;background:' + (bar ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.22)');
        tick.style.left = (b * beat / dur * 100).toFixed(3) + '%';
        layer.appendChild(tick);
      }
      if (getComputedStyle(node).position === 'static') node.style.position = 'relative';
      node.appendChild(layer);
    }
  }

  function render() {
    var grid = $('stockGrid');
    grid.replaceChildren();
    Array.prototype.forEach.call($('stockTabs').children, function (b) { b.classList.toggle('active', b.dataset.tab === tab); b.style.background = b.dataset.tab === tab ? 'var(--accent-soft)' : ''; b.style.color = b.dataset.tab === tab ? 'var(--accent)' : ''; });
    ITEMS.filter(function (it) { return it.kind === tab; }).forEach(function (it) { grid.appendChild(card(it)); });
    var n = ITEMS.filter(function (it) { return it.kind === tab; }).length;
    $('stockFoot').textContent = n + ' ' + T('عنصر · كل عنصر مكتوب عليه المؤلف والترخيص', 'items · author and licence on every item');
  }

  async function load() {
    if (ITEMS.length) return ITEMS;
    var res = await fetch('stock.json?v=' + (window.__BUILD || '1'), { cache: 'no-cache' });
    if (!res.ok) throw new Error('stock.json ' + res.status);
    var data = await res.json();
    ITEMS = (data.items || []).map(function (it) { it.author = it.author || data.author; it.licence = it.licence || data.licence; it.licenceUrl = it.licenceUrl || data.licenceUrl; return it; });
    return ITEMS;
  }

  async function open() {
    build();
    modal.classList.remove('hidden');
    $('stockGrid').innerHTML = '<div style="color:var(--muted)">' + T('جارٍ التحميل…', 'Loading…') + '</div>';
    try { await load(); render(); }
    catch (e) { $('stockGrid').innerHTML = '<div style="color:var(--danger)">' + T('مش قادر أحمّل المكتبة: ', 'Could not load the library: ') + (e.message || e) + '</div>'; }
  }

  /* open on a specific tab (video / image / music / sfx) */
  async function openTab(k) {
    if (TABS.indexOf(k) < 0) k = 'video';
    tab = k;
    return open();
  }

  function mount() {
    var anchor = $('btnRecord') || $('btnProjects');
    if (!anchor || !anchor.parentNode) { setTimeout(mount, 500); return; }
    if ($('btnStock')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost'; b.id = 'btnStock'; b.type = 'button';
    b.textContent = T('مكتبة', 'Library');
    b.onclick = open;
    anchor.parentNode.insertBefore(b, anchor.nextSibling);
  }

  window.BeboStock = { open: open, openTab: openTab, items: function () { return ITEMS; }, paintBeats: paintBeats };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
  setInterval(function () { try { paintBeats(); } catch (e) {} }, 1500);
})();
