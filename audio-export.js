/* Bebo Cut: audio-only export as WAV (works everywhere; no AAC encoder needed) plus a WAV sidecar
   for editors that cannot read Opus-in-MP4. */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var $ = function (id) { return document.getElementById(id); };

  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, 3600);
  }
  function clipEnd(c) {
    if (typeof c.out === 'number' && typeof c.in === 'number') return c.start + (c.out - c.in) / (c.speed || 1);
    return c.start + (c.dur || 0);
  }
  function projectDuration(p) {
    var t = 0;
    (p.clips || []).forEach(function (c) { t = Math.max(t, clipEnd(c)); });
    return t;
  }
  function hasAudio(p) {
    return (p.clips || []).some(function (c) {
      return (c.type === 'video' || c.type === 'audio') && !c.muted && (c.volume == null || c.volume > 0);
    });
  }

  function encodeWav(buffer) {
    var ch = Math.min(2, buffer.numberOfChannels || 1);
    var len = buffer.length;
    var rate = buffer.sampleRate;
    var bytes = 44 + len * ch * 2;
    var ab = new ArrayBuffer(bytes);
    var view = new DataView(ab);
    var w = function (off, str) { for (var i = 0; i < str.length; i += 1) view.setUint8(off + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); view.setUint32(4, bytes - 8, true); w(8, 'WAVE');
    w(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, ch, true); view.setUint32(24, rate, true);
    view.setUint32(28, rate * ch * 2, true); view.setUint16(32, ch * 2, true); view.setUint16(34, 16, true);
    w(36, 'data'); view.setUint32(40, len * ch * 2, true);
    var chans = [];
    for (var c = 0; c < ch; c += 1) chans.push(buffer.getChannelData(c));
    var off = 44;
    for (var i = 0; i < len; i += 1) {
      for (var c2 = 0; c2 < ch; c2 += 1) {
        var s = Math.max(-1, Math.min(1, chans[c2][i]));
        view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        off += 2;
      }
    }
    return new Blob([ab], { type: 'audio/wav' });
  }

  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  }

  var busy = false;
  async function exportWav(btn) {
    if (busy) return;
    var b = window.__bebo;
    if (!b || !b.project) return;
    var p = b.project;
    if (!hasAudio(p)) return toast(T('مفيش صوت في المشروع', 'This project has no audio'));
    if (!window.BeboAudio || !window.BeboAudio.mix) return toast(T('محلل الصوت مش جاهز', 'Audio engine not ready'));
    var dur = projectDuration(p);
    if (!dur) return toast(T('المشروع فاضي', 'Empty project'));
    var label = btn ? btn.textContent : '';
    busy = true;
    if (btn) { btn.disabled = true; btn.textContent = T('بيتجهز…', 'Rendering…'); }
    try {
      var res = await window.BeboAudio.mix(p, b.pool, dur, 48000, { ducking: true });
      var buf = res && res.buffer ? res.buffer : res;
      if (!buf || !buf.length) throw new Error('empty mix');
      if (window.BeboAudio.normalize) {
        try { window.BeboAudio.normalize(buf); } catch (e) {}
      }
      var blob = encodeWav(buf);
      var name = (p.name || 'bebocut').replace(/[\\/:*?"<>|]+/g, '-');
      download(blob, name + '.wav');
      toast(T('تم تنزيل الصوت WAV · ' + (blob.size / 1048576).toFixed(1) + ' MB', 'WAV downloaded · ' + (blob.size / 1048576).toFixed(1) + ' MB'));
    } catch (e) {
      toast(T('فشل تصدير الصوت: ', 'Audio export failed: ') + (e && e.message ? e.message : ''));
    } finally {
      busy = false;
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }

  function mount() {
    var opts = $('exportOptions');
    var cancel = $('btnCancelExport');
    if (!opts || !cancel || $('btnExportWav')) return;
    var b = document.createElement('button');
    b.id = 'btnExportWav';
    b.className = 'btn ghost';
    b.type = 'button';
    b.textContent = T('تنزيل الصوت (WAV)', 'Download audio (WAV)');
    b.title = T('ملف صوت نقي من المشروع كله، يفتح في أي برنامج مونتاج', 'Clean audio of the whole project, opens in any editor');
    b.onclick = function () { exportWav(b); };
    cancel.parentNode.insertBefore(b, cancel);
  }

  window.BeboAudioExport = { wav: exportWav };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
