/* Bebo Cut: project list, JSON export/import. Needs window.__bebo.store (exposed by the app bundle). */
(function () {
  'use strict';
  var T = function (ar, en) { return (document.documentElement.lang === 'en' ? en : ar); };
  var toast = function (msg) {
    var t = document.getElementById('toast');
    if (!t) return alert(msg);
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, 3200);
  };
  var store = function () { return (window.__bebo && window.__bebo.store) || null; };
  var fmt = function (ts) {
    if (!ts) return '';
    var d = new Date(ts);
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  };

  function overlay(id) {
    var old = document.getElementById(id);
    if (old) old.remove();
    var ov = document.createElement('div');
    ov.className = 'picker-overlay';
    ov.id = id;
    var card = document.createElement('div');
    card.className = 'picker-card';
    card.style.width = 'min(94vw,560px)';
    ov.appendChild(card);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.body.appendChild(ov);
    return { ov: ov, card: card };
  }

  function row(children) {
    var d = document.createElement('div');
    d.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel-2)';
    children.forEach(function (c) { d.appendChild(c); });
    return d;
  }
  function btn(label, cls, fn) {
    var b = document.createElement('button');
    b.className = 'btn ' + (cls || 'ghost small');
    b.type = 'button';
    b.textContent = label;
    b.onclick = fn;
    return b;
  }
  function span(text, style) {
    var s = document.createElement('span');
    s.textContent = text;
    if (style) s.style.cssText = style;
    return s;
  }

  async function openProjects() {
    var s = store();
    if (!s) return toast(T('التخزين مش جاهز', 'Storage not ready'));
    var list = (await s.listProjects()) || [];
    list.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    var cur = (window.__bebo.project || {}).id;
    var m = overlay('projectsModal');
    var card = m.card;
    card.appendChild(span(T('المشاريع', 'Projects'), 'font-size:14px;font-weight:600'));

    var bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    bar.appendChild(btn(T('حفظ نسخة من الحالي', 'Save a copy'), 'btn small', async function () {
      var name = prompt(T('اسم النسخة', 'Copy name'), (window.__bebo.project.name || '') + T(' - نسخة', ' copy'));
      if (!name) return;
      var copy = JSON.parse(JSON.stringify(window.__bebo.project));
      copy.id = 'p_' + Date.now().toString(36);
      copy.name = name;
      copy.createdAt = Date.now();
      copy.updatedAt = Date.now();
      await s.saveProject(copy);
      m.ov.remove();
      openProjects();
    }));
    bar.appendChild(btn(T('تصدير JSON', 'Export JSON'), 'btn small', exportJson));
    bar.appendChild(btn(T('استيراد JSON', 'Import JSON'), 'btn small', importJson));
    card.appendChild(bar);

    var listBox = document.createElement('div');
    listBox.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:46vh;overflow:auto';
    if (!list.length) listBox.appendChild(span(T('مفيش مشاريع محفوظة', 'No saved projects'), 'opacity:.7;font-size:12px'));
    list.forEach(function (p) {
      var name = span(p.name || T('بدون اسم', 'Untitled'), 'font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap');
      var meta = span((p.clips || []).length + T(' مقطع · ', ' clips · ') + fmt(p.updatedAt), 'opacity:.6;font-size:11px;white-space:nowrap');
      var isCur = p.id === cur;
      var openBtn = btn(isCur ? T('الحالي', 'Current') : T('فتح', 'Open'), 'btn small' + (isCur ? ' ghost' : ' primary'), async function () {
        if (isCur) return;
        var b = window.__bebo;
        await s.saveProject(b.project);
        await b.openProjectId(p.id);
      });
      if (isCur) openBtn.disabled = true;
      var dupBtn = btn(T('نسخة', 'Copy'), 'btn small ghost', async function () {
        var src = await s.loadProject(p.id);
        if (!src) return;
        var copy = JSON.parse(JSON.stringify(src));
        copy.id = 'p_' + Date.now().toString(36);
        copy.name = (src.name || '') + T(' - نسخة', ' copy');
        copy.updatedAt = Date.now();
        await s.saveProject(copy);
        m.ov.remove();
        openProjects();
      });
      var delBtn = btn(T('حذف', 'Delete'), 'btn small ghost', async function () {
        if (p.id === cur) return toast(T('مش ينفع تحذف المشروع المفتوح', 'Cannot delete the open project'));
        if (!confirm(T('تحذف "', 'Delete "') + (p.name || '') + '"؟')) return;
        await s.deleteProject(p.id);
        m.ov.remove();
        openProjects();
      });
      if (p.id === cur) delBtn.disabled = true;
      listBox.appendChild(row([name, meta, openBtn, dupBtn, delBtn]));
    });
    card.appendChild(listBox);
    var foot = document.createElement('div');
    foot.className = 'picker-foot';
    foot.appendChild(btn(T('إغلاق', 'Close'), 'btn ghost small', function () { m.ov.remove(); }));
    card.appendChild(foot);
  }

  function exportJson() {
    var p = window.__bebo.project;
    var data = {
      format: 'bebocut-project',
      version: 1,
      exportedAt: new Date().toISOString(),
      project: p,
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (p.name || 'bebocut').replace(/[\\/:*?"<>|]+/g, '-') + '.bebocut.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast(T('تم تنزيل ملف المشروع', 'Project file downloaded'));
  }

  function importJson() {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.id = 'projectImportInput';
    inp.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(inp);
    inp.onchange = async function () {
      var el = inp;
      var f = inp.files && inp.files[0];
      if (!f) return;
      var s = store();
      var text = await f.text();
      var parsed;
      try { parsed = JSON.parse(text); } catch (e) { return toast(T('الملف مش JSON صالح', 'Not a valid JSON file')); }
      var proj = parsed && parsed.project ? parsed.project : parsed;
      if (!proj || typeof proj !== 'object' || !proj.settings || !Array.isArray(proj.clips) || !Array.isArray(proj.tracks)) {
        return toast(T('الملف مش ملف مشروع Bebo Cut', 'Not a Bebo Cut project file'));
      }
      var missing = 0;
      var clips = [];
      for (var i = 0; i < proj.clips.length; i += 1) {
        var c = proj.clips[i];
        if (c.assetId) {
          var a = await s.getAsset(c.assetId);
          if (!a) { missing += 1; continue; }
        }
        clips.push(c);
      }
      proj.clips = clips;
      proj.id = 'p_' + Date.now().toString(36);
      proj.name = (proj.name || T('مشروع مستورد', 'Imported project')) + T(' (مستورد)', ' (imported)');
      proj.updatedAt = Date.now();
      await s.saveProject(proj);
      if (missing) {
        toast(T('المشروع اتحفظ بدون ' + missing + ' مقطع لأن ملفاتهم مش موجودة', 'Saved without ' + missing + ' clip(s): their media is not on this device'));
      }
      var ov = document.getElementById('projectsModal');
      if (ov) ov.remove();
      await s.setLastProject(proj.id);
      sessionStorage.setItem('bebo.skipHome', '1');
      window.__bebo.openProjectId(proj.id);
    };
    inp.click();
  }

  function mount() {
    var top = document.querySelector('.topbar');
    if (!top || document.getElementById('btnProjects')) return;
    var b = document.createElement('button');
    b.id = 'btnProjects';
    b.className = 'btn ghost';
    b.type = 'button';
    b.setAttribute('data-i18n', 'projects');
    b.textContent = T('المشاريع', 'Projects');
    b.onclick = openProjects;
    var anchor = document.getElementById('btnNew');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(b, anchor);
    else top.appendChild(b);
  }

  window.BeboProjects = { open: openProjects, exportJson: exportJson, importJson: importJson };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
