/* Bebo Cut: home dashboard (recent projects, new project, templates, backup). */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var $ = function (id) { return document.getElementById(id); };
  var store = function () { return window.__bebo && window.__bebo.store; };
  var uid = function (p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, 3000);
  }

  function fmtDate(ts) {
    if (!ts) return '';
    var d = new Date(ts), n = new Date();
    var p = function (x) { return String(x).padStart(2, '0'); };
    var sameDay = d.toDateString() === n.toDateString();
    if (sameDay) return T('النهاردة ', 'Today ') + p(d.getHours()) + ':' + p(d.getMinutes());
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  }
  function clipEnd(c) {
    if (typeof c.out === 'number' && typeof c.in === 'number') return c.start + (c.out - c.in) / (c.speed || 1);
    return c.start + (c.dur || 0);
  }
  function projDur(p) {
    var t = 0;
    (p.clips || []).forEach(function (c) { t = Math.max(t, clipEnd(c)); });
    return t;
  }

  /* ---------- styles ---------- */
  function injectCss() {
    if ($('homeCss')) return;
    var css = document.createElement('style');
    css.id = 'homeCss';
    css.textContent = [
      '#homeScreen{position:fixed;inset:0;z-index:900;background:var(--bg);color:var(--text);overflow:auto;direction:inherit;font-family:inherit}',
      '#homeScreen.hidden{display:none}',
      '.hm-wrap{max-width:1180px;margin:0 auto;padding:22px 20px 60px}',
      '.hm-top{display:flex;align-items:center;gap:12px;margin-bottom:26px}',
      '.hm-logo{display:flex;align-items:center;gap:9px;font-weight:700;font-size:18px;letter-spacing:.2px}',
      '.hm-logo i{width:26px;height:26px;border-radius:8px;background:linear-gradient(135deg,#3ECF8E,#1E9E6A);display:grid;place-items:center;font-style:normal;font-size:13px;color:#04140D}',
      '.hm-grow{flex:1}',
      '.hm-h{font-size:15px;font-weight:700;margin:26px 0 12px;display:flex;align-items:center;gap:8px}',
      '.hm-h small{font-weight:400;opacity:.55;font-size:12px}',
      '.hm-new{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}',
      '.hm-aspect{border:1px solid var(--line);background:var(--panel);border-radius:14px;padding:16px;cursor:pointer;display:flex;flex-direction:column;gap:10px;align-items:center;transition:.15s;color:var(--text);font:inherit;text-align:center}',
      '.hm-aspect:hover{border-color:var(--accent-line);background:var(--panel-2);transform:translateY(-1px)}',
      '.hm-aspect b{font-size:14px}',
      '.hm-aspect span{font-size:11px;opacity:.6}',
      '.hm-box{border:1px solid rgba(255,255,255,.18);border-radius:6px;background:rgba(62,207,142,.14)}',
      '.hm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(216px,1fr));gap:14px}',
      '.hm-card{border:1px solid var(--line);background:var(--panel);border-radius:14px;overflow:hidden;cursor:pointer;transition:.15s;display:flex;flex-direction:column}',
      '.hm-card:hover{border-color:var(--accent-line);transform:translateY(-1px)}',
      '.hm-thumb{aspect-ratio:16/9;background:linear-gradient(135deg,var(--panel-3),var(--panel-2));position:relative;display:grid;place-items:center;overflow:hidden}',
      '.hm-thumb img{width:100%;height:100%;object-fit:cover;display:block}',
      '.hm-thumb .ph{font-size:11px;opacity:.45}',
      '.hm-body{padding:9px 11px 11px;display:flex;flex-direction:column;gap:6px}',
      '.hm-name{font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.hm-meta{font-size:11px;opacity:.55;display:flex;gap:8px;flex-wrap:wrap}',
      '.hm-acts{display:flex;gap:4px;margin-top:2px;flex-wrap:wrap}',
      '.hm-acts button{background:transparent;border:1px solid var(--line);color:var(--text);border-radius:7px;padding:3px 7px;font-size:11px;cursor:pointer;font-family:inherit}',
      '.hm-acts button:hover{border-color:var(--accent-line);color:var(--accent)}',
      '.hm-empty{border:1px dashed var(--line);border-radius:14px;padding:26px;text-align:center;font-size:12px;opacity:.6}',
      '.hm-tpl{display:grid;grid-template-columns:repeat(auto-fill,minmax(216px,1fr));gap:14px}',
      '.hm-tplcard{border:1px solid var(--line);border-radius:14px;overflow:hidden;cursor:pointer;background:var(--panel);transition:.15s}',
      '.hm-tplcard:hover{border-color:var(--accent-line);transform:translateY(-1px)}',
      '.hm-tplview{aspect-ratio:16/9;display:grid;place-items:center;font-weight:700;padding:10px;text-align:center;line-height:1.5}',
      '.hm-logo i{color:var(--ink)}',
      '.hm-tplname{padding:8px 11px;font-size:12px;border-top:1px solid var(--line)}',
      '@media (max-width:640px){.hm-wrap{padding:14px 12px 50px}.hm-grid,.hm-tpl{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.hm-acts button{min-height:34px;padding:7px 10px;font-size:12px}}',
    ].join('\n');
    document.head.appendChild(css);
  }

  /* ---------- templates ---------- */
  function baseProject(name, w, h, bg) {
    return {
      schema: 1, id: uid('proj'), name: name, createdAt: Date.now(), updatedAt: Date.now(),
      settings: { width: w, height: h, fps: 30, bg: bg || '#000000' },
      assets: [],
      tracks: [
        { id: uid('trk'), kind: 'video', name: 'main', hidden: false, muted: false, locked: false },
        { id: uid('trk'), kind: 'overlay', name: 'overlay', hidden: false, muted: false, locked: false },
        { id: uid('trk'), kind: 'text', name: 'text', hidden: false, muted: false, locked: false },
        { id: uid('trk'), kind: 'audio', name: 'audio', hidden: false, muted: false, locked: false },
      ],
      clips: [],
    };
  }
  function textClip(trackId, start, dur, text, extra) {
    var c = {
      id: uid('clip'), trackId: trackId, type: 'text', assetId: null, start: start,
      speed: 1, adjust: { brightness: 0, contrast: 0, saturation: 0 }, opacity: 1,
      fit: 'contain', x: 0.5, y: 0.5, scale: 1, volume: 1, muted: false, fadeIn: 0, fadeOut: 0,
      dur: dur, text: text, fontSize: 64, color: '#FFFFFF', bold: true, align: 'center',
      anim: 'fade', bg: false, bgColor: '#000000', stroke: false,
    };
    for (var k in extra || {}) c[k] = extra[k];
    return c;
  }
  var BUILTIN = [
    function () {
      var p = baseProject(T('قالب: إنترو 9:16', 'Template: 9:16 intro'), 1080, 1920, '#0B0F12');
      p.clips.push(textClip(p.tracks[2].id, 0, 2.4, T('اسمك هنا', 'Your name'), { fontSize: 92, anim: 'pop', y: 0.42 }));
      p.clips.push(textClip(p.tracks[2].id, 2.4, 2.2, T('جاهز للتصوير', 'Ready to shoot'), { fontSize: 46, anim: 'fade', color: '#3ECF8E', y: 0.52 }));
      return p;
    },
  ];

  var TEMPLATES = BUILTIN;   // replaced by templates.json when it loads

  function templateFromJson(t) {
    var p = baseProject(t.name ? (t.name[T('ar', 'en') === 'ar' ? 'ar' : 'en'] || t.name.en || t.name.ar) : 'Template', t.size[0], t.size[1], t.bg || '#000000');
    var textTrack = p.tracks[2].id;
    (t.clips || []).forEach(function (c) {
      var label = c.text ? (c.text[document.documentElement.lang === 'en' ? 'en' : 'ar'] || c.text.ar || c.text.en) : '';
      p.clips.push(textClip(textTrack, c.start || 0, c.dur || 2, label, {
        fontSize: c.fontSize || 64, anim: c.anim || 'none', x: c.x == null ? 0.5 : c.x, y: c.y == null ? 0.5 : c.y,
        color: c.color || '#FFFFFF', bg: !!c.bg, bgColor: c.bgColor || '#000000', align: c.align || 'center', bold: c.bold !== false,
      }));
    });
    p.name = t.name ? (t.name[document.documentElement.lang === 'en' ? 'en' : 'ar'] || p.name) : p.name;
    return p;
  }

  async function loadTemplates() {
    try {
      var res = await fetch('templates.json?v=' + (window.__BUILD || '1'), { cache: 'no-cache' });
      if (!res.ok) return;
      var data = await res.json();
      if (!data || !Array.isArray(data.templates) || !data.templates.length) return;
      TEMPLATES = data.templates.map(function (t) { return function () { return templateFromJson(t); }; });
      var host = document.getElementById('hmTpls');
      if (host) renderTemplates(host);
    } catch (e) {}
  }

  /* ---------- thumbnails ---------- */
  function coverDraw(ctx, src, w, h, sw, sh) {
    var s = Math.max(w / sw, h / sh);
    var dw = sw * s, dh = sh * s;
    ctx.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  async function makeThumb(p) {
    var clip = (p.clips || []).find(function (c) { return c.assetId && (c.type === 'video' || c.type === 'image'); });
    if (!clip) return null;
    var rec = await store().getAsset(clip.assetId);
    if (!rec) return null;
    var blob = await store().loadAssetBlob(rec);
    if (!blob) return null;
    var url = URL.createObjectURL(blob);
    try {
      if (clip.type === 'image') {
        var img = new Image();
        await new Promise(function (res, rej) { img.onload = res; img.onerror = rej; img.src = url; });
        var cv = document.createElement('canvas');
        cv.width = 320; cv.height = 180;
        coverDraw(cv.getContext('2d'), img, 320, 180, img.naturalWidth || 320, img.naturalHeight || 180);
        return cv.toDataURL('image/jpeg', 0.7);
      }
      var v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
      await new Promise(function (res, rej) {
        v.onloadeddata = res; v.onerror = rej;
        setTimeout(rej, 6000);
      });
      var t = Math.min((clip.in || 0) + 0.3, Math.max(0.1, (v.duration || 1) - 0.1));
      await new Promise(function (res) {
        v.onseeked = res;
        setTimeout(res, 3000);
        try { v.currentTime = t; } catch (e) { res(); }
      });
      var c2 = document.createElement('canvas');
      c2.width = 320; c2.height = 180;
      coverDraw(c2.getContext('2d'), v, 320, 180, v.videoWidth || 320, v.videoHeight || 180);
      return c2.toDataURL('image/jpeg', 0.7);
    } catch (e) {
      return null;
    } finally {
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }
  }

  /* ---------- actions ---------- */
  function openProject(id) {
    sessionStorage.setItem('bebo.skipHome', '1');
    hide();
    window.__bebo.openProjectId(id);
  }
  async function createProject(w, h, name, clips) {
    var p = baseProject(name || T('مشروع جديد', 'New project'), w, h, '#000000');
    if (clips) clips.forEach(function (c) { p.clips.push(c); });
    await store().saveProject(p);
    openProject(p.id);
  }
  async function newProject(w, h) {
    var label = w === h ? T('مشروع مربع', 'Square project') : (h > w ? T('مشروع رأسي', 'Vertical project') : T('مشروع جديد', 'New project'));
    await createProject(w, h, label);
  }
  async function openTemplate(i) {
    var p = TEMPLATES[i]();
    await store().saveProject(p);
    openProject(p.id);
  }
  async function renameProject(p) {
    var name = prompt(T('اسم المشروع', 'Project name'), p.name || '');
    if (name === null) return;
    name = name.trim();
    if (!name) return;
    p.name = name;
    p.updatedAt = Date.now();
    await store().saveProject(p);
    await restoreLast();
    render();
  }
  async function duplicateProject(p) {
    var src = await store().loadProject(p.id);
    if (!src) return;
    var copy = JSON.parse(JSON.stringify(src));
    copy.id = uid('proj');
    copy.name = (src.name || '') + T(' - نسخة', ' copy');
    copy.createdAt = Date.now(); copy.updatedAt = Date.now();
    delete copy.thumb;
    await store().saveProject(copy);
    await restoreLast();
    render();
  }
  async function deleteProject(p) {
    if (p.id === (window.__bebo.project || {}).id) return toast(T('اقفل المشروع ده الأول', 'Open another project first'));
    if (!confirm(T('تحذف "', 'Delete "') + (p.name || '') + '"؟')) return;
    await store().deleteProject(p.id);
    render();
  }
  async function restoreLast() {
    var cur = window.__bebo.project;
    if (cur && cur.id) await store().setLastProject(cur.id);
  }

  /* ---------- render ---------- */
  var busy = false;
  async function render() {
    if (busy) return;
    busy = true;
    try {
      var s = store();
      if (!s) return;
      var list = (await s.listProjects()) || [];
      list.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
      var grid = $('hmGrid');
      if (!grid) return;
      grid.replaceChildren();
      if (!list.length) {
        var e = document.createElement('div');
        e.className = 'hm-empty';
        e.textContent = T('مفيش مشاريع لسه. ابدأ بواحد جديد تحت.', 'No projects yet. Start one below.');
        grid.appendChild(e);
      }
      list.forEach(function (p) {
        var card = document.createElement('div');
        card.className = 'hm-card';
        card.onclick = function () { openProject(p.id); };
        var th = document.createElement('div');
        th.className = 'hm-thumb';
        if (p.thumb) {
          var im = document.createElement('img');
          im.src = p.thumb; im.alt = '';
          th.appendChild(im);
        } else {
          var ph = document.createElement('span');
          ph.className = 'ph';
          if (p.settings) { ph.dir = 'ltr'; ph.textContent = p.settings.width + '×' + p.settings.height; }
          th.appendChild(ph);
        }
        var body = document.createElement('div');
        body.className = 'hm-body';
        var nm = document.createElement('div');
        nm.className = 'hm-name';
        nm.textContent = p.name || T('بدون اسم', 'Untitled');
        var meta = document.createElement('div');
        meta.className = 'hm-meta';
        var d1 = document.createElement('span'); d1.textContent = fmtDur(projDur(p)) + ' · ' + (p.clips || []).length + T(' مقطع', ' clips');
        var d2 = document.createElement('span'); d2.textContent = fmtDate(p.updatedAt);
        meta.appendChild(d1); meta.appendChild(d2);
        var acts = document.createElement('div');
        acts.className = 'hm-acts';
        var mk = function (label, fn) {
          var b = document.createElement('button');
          b.type = 'button'; b.textContent = label;
          b.onclick = function (ev) { ev.stopPropagation(); fn(); };
          return b;
        };
        acts.appendChild(mk(T('فتح', 'Open'), function () { openProject(p.id); }));
        acts.appendChild(mk(T('اسم', 'Rename'), function () { renameProject(p); }));
        acts.appendChild(mk(T('نسخة', 'Duplicate'), function () { duplicateProject(p); }));
        acts.appendChild(mk(T('حذف', 'Delete'), function () { deleteProject(p); }));
        body.appendChild(nm); body.appendChild(meta); body.appendChild(acts);
        card.appendChild(th); card.appendChild(body);
        grid.appendChild(card);
      });

      // fill in missing thumbnails one by one, then restore the open project pointer
      var need = list.filter(function (p) { return !p.thumb; }).slice(0, 12);
      for (var i = 0; i < need.length; i += 1) {
        var p = need[i];
        var url = await makeThumb(p);
        if (!url) continue;
        p.thumb = url;
        try { await s.saveProject(p); } catch (e) {}
        var cards = document.querySelectorAll('#hmGrid .hm-card');
        var idx = list.indexOf(p);
        var th2 = cards[idx] && cards[idx].querySelector('.hm-thumb');
        if (th2) { th2.replaceChildren(); var im2 = document.createElement('img'); im2.src = url; im2.alt = ''; th2.appendChild(im2); }
      }
      await restoreLast();
    } finally { busy = false; }
  }

  /* ---------- mount ---------- */
  function build() {
    if ($('homeScreen')) return;
    var root = document.createElement('div');
    root.id = 'homeScreen';
    var wrap = document.createElement('div');
    wrap.className = 'hm-wrap';

    var top = document.createElement('div');
    top.className = 'hm-top';
    var logo = document.createElement('div');
    logo.className = 'hm-logo';
    var mark = document.createElement('i'); mark.textContent = '▶';
    logo.appendChild(mark);
    logo.appendChild(document.createTextNode('Bebo Cut'));
    var grow = document.createElement('div'); grow.className = 'hm-grow';
    var lang = document.createElement('button');
    lang.className = 'btn ghost'; lang.type = 'button';
    lang.textContent = document.documentElement.lang === 'en' ? 'ع' : 'EN';
    lang.onclick = function () {
      var to = document.documentElement.lang === 'en' ? 'ar' : 'en';
      try { localStorage.setItem('bebolang', to); } catch (e) {}
      var btn = $('btnLang');
      if (btn) btn.click();
      root.remove(); build(); show();
    };
    var theme = null;
    if (window.BeboTheme && window.BeboTheme.makeButton) {
      theme = window.BeboTheme.makeButton();
      theme.setAttribute('data-theme-btn', '1');
      theme.textContent = window.BeboTheme.current() === 'light' ? T('غامق', 'Dark') : T('فاتح', 'Light');
    }
    top.appendChild(logo); top.appendChild(grow);
    if (theme) top.appendChild(theme);
    top.appendChild(lang);

    var h1 = document.createElement('div');
    h1.className = 'hm-h';
    h1.textContent = T('ابدأ مشروع جديد', 'Start a new project');

    var news = document.createElement('div');
    news.className = 'hm-new';
    [[1080, 1920, '9:16', T('رأسي', 'Vertical')], [1920, 1080, '16:9', T('أفقي', 'Landscape')], [1080, 1080, '1:1', T('مربع', 'Square')]].forEach(function (a) {
      var b = document.createElement('button');
      b.className = 'hm-aspect'; b.type = 'button';
      var box = document.createElement('div');
      box.className = 'hm-box';
      var ratio = a[0] / a[1];
      box.style.width = (ratio >= 1 ? 62 : 62 * ratio) + 'px';
      box.style.height = (ratio >= 1 ? 62 / ratio : 62) + 'px';
      var t = document.createElement('b'); t.textContent = a[2];
      var sub = document.createElement('span');
      sub.textContent = a[3] + ' · ';
      var dim = document.createElement('bdi'); dim.dir = 'ltr'; dim.textContent = a[0] + '×' + a[1];
      sub.appendChild(dim);
      b.appendChild(box); b.appendChild(t); b.appendChild(sub);
      b.onclick = function () { newProject(a[0], a[1]); };
      news.appendChild(b);
    });

    var h2 = document.createElement('div');
    h2.className = 'hm-h';
    h2.textContent = T('مشاريعي', 'Recent projects');
    var tools = document.createElement('span');
    tools.className = 'hm-acts';
    var imp = document.createElement('button');
    imp.type = 'button'; imp.textContent = T('استيراد JSON', 'Import JSON');
    imp.onclick = function () { if (window.BeboProjects) window.BeboProjects.importJson(); };
    var exp = document.createElement('button');
    exp.type = 'button'; exp.textContent = T('تصدير الحالي', 'Export current');
    exp.onclick = function () { if (window.BeboProjects) window.BeboProjects.exportJson(); };
    tools.appendChild(imp); tools.appendChild(exp);
    h2.appendChild(tools);

    var grid = document.createElement('div');
    grid.className = 'hm-grid'; grid.id = 'hmGrid';

    var h3 = document.createElement('div');
    h3.className = 'hm-h';
    h3.textContent = T('قوالب جاهزة', 'Ready templates');
    var sub3 = document.createElement('small');
    sub3.textContent = T('تفتح مشروع قابل للتعديل', 'Opens an editable project');
    h3.appendChild(sub3);

    var tpls = document.createElement('div');
    tpls.className = 'hm-tpl';
    tpls.id = 'hmTpls';
    renderTemplates(tpls);

    /* his own projects come first: the new-project cards and the template row both
       sat above them, so on a phone his work was below a screen of choices */
    wrap.appendChild(top);
    wrap.appendChild(h2); wrap.appendChild(grid);
    wrap.appendChild(h1); wrap.appendChild(news);
    wrap.appendChild(h3); wrap.appendChild(tpls);
    root.appendChild(wrap);
    document.body.appendChild(root);
  }

  function renderTemplates(host) {
    host.replaceChildren();
    TEMPLATES.forEach(function (fn, i) {
      var p = fn();
      var card = document.createElement('div');
      card.className = 'hm-tplcard';
      card.onclick = function () { openTemplate(i); };
      var view = document.createElement('div');
      view.className = 'hm-tplview';
      view.style.background = p.settings.bg;
      view.style.color = '#fff';
      view.style.fontSize = '13px';
      view.textContent = (p.clips[0] && p.clips[0].text) || p.name;
      var nm = document.createElement('div');
      nm.className = 'hm-tplname';
      nm.textContent = p.name + ' · ';
      var dims = document.createElement('bdi');
      dims.dir = 'ltr';
      dims.textContent = p.settings.width + '×' + p.settings.height;
      nm.appendChild(dims);
      card.appendChild(view); card.appendChild(nm);
      host.appendChild(card);
    });
  }

  function show() {
    build();
    var root = $('homeScreen');
    if (root) root.classList.remove('hidden');
    render();
  }
  function hide() {
    var root = $('homeScreen');
    if (root) root.classList.add('hidden');
  }

  function addHomeButton() {
    var anchor = $('btnProjects');
    if (!anchor || $('btnHome')) return;
    var b = document.createElement('button');
    b.id = 'btnHome'; b.className = 'btn ghost'; b.type = 'button';
    b.textContent = T('الرئيسية', 'Home');
    b.onclick = async function () {
      var s = store();
      try { if (s && window.__bebo.project) await s.saveProject(window.__bebo.project); } catch (e) {}
      show();
    };
    anchor.parentNode.insertBefore(b, anchor);
  }

  function ready(cb, tries) {
    tries = tries || 0;
    if (window.__bebo && window.__bebo.project && window.__bebo.store) return cb();
    if (tries > 60) return cb();
    setTimeout(function () { ready(cb, tries + 1); }, 100);
  }

  function boot() {
    injectCss();
    loadTemplates();
    addHomeButton();
    ready(function () { decide(); });
  }

  function decide() {
    try {
      var lang = localStorage.getItem('bebolang');
      if (lang === 'en' && document.documentElement.lang !== 'en') {
        var btn = $('btnLang');
        if (btn) btn.click();
      }
    } catch (e) {}
    var skip = sessionStorage.getItem('bebo.skipHome');
    if (skip) {
      sessionStorage.removeItem('bebo.skipHome');
      hide();
      return;
    }
    show();
  }

  window.BeboHome = { show: show, hide: hide, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 60); });
  else setTimeout(boot, 60);
})();
