/* Bebo Cut: export options (frame rate) + caption (.srt) download. */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var bebo = function () { return window.__bebo; };

  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, 3000);
  }

  function captionClips() {
    var p = bebo() && bebo().project;
    if (!p) return [];
    return (p.clips || []).filter(function (c) {
      return c.type === 'text' && Array.isArray(c.words) && c.words.length;
    }).sort(function (a, b) { return a.start - b.start; });
  }

  function srtTime(sec) {
    var ms = Math.max(0, Math.round(sec * 1000));
    var h = Math.floor(ms / 3600000); ms -= h * 3600000;
    var m = Math.floor(ms / 60000); ms -= m * 60000;
    var s = Math.floor(ms / 1000); ms -= s * 1000;
    var p2 = function (n, w) { return String(n).padStart(w || 2, '0'); };
    return p2(h) + ':' + p2(m) + ':' + p2(s) + ',' + p2(ms, 3);
  }

  function buildSrt() {
    var clips = captionClips();
    var out = [];
    var idx = 1;
    clips.forEach(function (c) {
      var first = c.words[0];
      var last = c.words[c.words.length - 1];
      var start = typeof first.start === 'number' ? first.start : c.start;
      var end = typeof last.end === 'number' ? last.end : c.start + (c.dur || 1);
      if (end <= start) end = start + 0.4;
      var text = (c.text || c.words.map(function (w) { return w.w; }).join(' ')).trim();
      if (!text) return;
      out.push(idx + '\n' + srtTime(start) + ' --> ' + srtTime(end) + '\n' + text + '\n');
      idx += 1;
    });
    return out.join('\n');
  }

  function downloadSrt() {
    var srt = buildSrt();
    if (!srt) return toast(T('مفيش كابشن في المشروع', 'No captions in this project'));
    var p = bebo().project;
    var blob = new Blob(['\ufeff' + srt], { type: 'application/x-subrip' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (p.name || 'bebocut').replace(/[\\/:*?"<>|]+/g, '-') + '.srt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast(T('تم تنزيل ملف الكابشن', 'Caption file downloaded'));
  }

  function syncSrtButton() {
    var b = document.getElementById('btnExportSrt');
    if (!b) return;
    var n = captionClips().length;
    b.style.display = n ? '' : 'none';
    b.title = T('ينزّل الكابشن كملف SRT (' + n + ' سطر)', 'Downloads the captions as SRT (' + n + ' lines)');
  }

  function mount() {
    var opts = document.getElementById('exportOptions');
    var q = document.getElementById('selQuality');
    if (opts && q && !document.getElementById('selFps')) {
      var lab = document.createElement('label');
      lab.className = 'inline-field';
      var sp = document.createElement('span');
      sp.textContent = T('الإطارات/ث', 'Frame rate');
      var sel = document.createElement('select');
      sel.id = 'selFps';
      [24, 25, 30, 60].forEach(function (v) {
        var o = document.createElement('option');
        o.value = String(v);
        o.textContent = v + ' fps';
        sel.appendChild(o);
      });
      var cur = (bebo() && bebo().project && bebo().project.settings && bebo().project.settings.fps) || 30;
      sel.value = String(cur);
      sel.onchange = function () {
        var p = bebo().project;
        p.settings.fps = parseInt(sel.value, 10) || 30;
        bebo().commit('fps');
        toast(T('معدل الإطارات: ' + p.settings.fps, 'Frame rate: ' + p.settings.fps));
      };
      lab.appendChild(sp);
      lab.appendChild(sel);
      var host = q.closest('label');
      (host && host.parentNode ? host.parentNode : opts).insertBefore(lab, host ? host.nextSibling : null);
    }

    var cancel = document.getElementById('btnCancelExport');
    if (cancel && cancel.parentNode && !document.getElementById('btnExportSrt')) {
      var b = document.createElement('button');
      b.id = 'btnExportSrt';
      b.className = 'btn ghost';
      b.type = 'button';
      b.textContent = T('تنزيل الكابشن (.srt)', 'Download captions (.srt)');
      b.onclick = downloadSrt;
      cancel.parentNode.insertBefore(b, cancel);
    }

    var open = document.getElementById('btnExport');
    if (open) {
      open.addEventListener('click', function () {
        setTimeout(function () {
          var sel = document.getElementById('selFps');
          if (sel) sel.value = String((bebo().project.settings && bebo().project.settings.fps) || 30);
          syncSrtButton();
        }, 60);
      });
    }
    syncSrtButton();
  }

  window.BeboExportExtras = { buildSrt: buildSrt, downloadSrt: downloadSrt };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
