/* Bebo Cut: export watchdog + honest audio-codec notice.
   A stage that stops making progress must fail loudly instead of hanging. */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var $ = function (id) { return document.getElementById(id); };
  var STALL_MS = 45000;
  var stall = function () { return window.__beboStallMs || STALL_MS; };
  var state = { last: '', at: 0, armed: false, fired: false, timer: null };

  async function detectAac() {
    if (!window.AudioEncoder || !AudioEncoder.isConfigSupported) return false;
    try {
      var r = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
      return !!(r && r.supported);
    } catch (e) { return false; }
  }

  function notice(text, kind) {
    var box = $('exportResult');
    if (!box) return;
    var line = document.createElement('div');
    line.className = 'export-warn';
    line.style.cssText = 'margin-top:8px;padding:8px 10px;border-radius:8px;font-size:12px;line-height:1.6;' +
      (kind === 'error'
        ? 'background:rgba(255,92,92,.12);border:1px solid rgba(255,92,92,.45);color:#FF9B9B'
        : 'background:rgba(227,179,65,.12);border:1px solid rgba(227,179,65,.45);color:#E3B341');
    line.textContent = text;
    box.appendChild(line);
    box.classList.remove('hidden');
  }

  function clearNotices() {
    var box = $('exportResult');
    if (!box) return;
    box.querySelectorAll('.export-warn').forEach(function (n) { n.remove(); });
  }

  function arm() {
    state.armed = true;
    state.fired = false;
    state.at = Date.now();
    state.last = '';
    clearNotices();
    clearInterval(state.timer);
    state.timer = setInterval(check, 2000);
  }
  function disarm() {
    state.armed = false;
    clearInterval(state.timer);
    state.timer = null;
  }

  function check() {
    if (!state.armed || state.fired) return;
    var el = $('progressText');
    var p = el ? el.textContent.trim() : '';
    var box = $('progressWrap');
    var running = box && !box.classList.contains('hidden');
    if (!running) return;
    if (p !== state.last) { state.last = p; state.at = Date.now(); return; }
    if (Date.now() - state.at < stall()) return;
    state.fired = true;
    clearInterval(state.timer);
    notice(T('التصدير اتعلّق عند "' + (p || '?') + '" — مفيش تقدم من ' + Math.round(stall() / 1000) + ' ثانية. اقفل النافذة وجرّب تاني، ولو اتكرر قول لنا المرحلة اللي وقف عندها.',
             'Export stalled at "' + (p || '?') + '" — no progress for ' + Math.round(stall() / 1000) + 's. Close and retry; if it repeats, tell us the stage it stopped at.'),
      'error');
    var retry = document.createElement('button');
    retry.className = 'btn ghost';
    retry.type = 'button';
    retry.textContent = T('إعادة المحاولة', 'Retry');
    retry.style.marginTop = '8px';
    retry.onclick = function () {
      var cancel = $('btnCancelExport');
      if (cancel) cancel.click();
      setTimeout(function () {
        var open = $('btnExport');
        if (open) open.click();
        setTimeout(function () {
          var start = $('btnStartExport');
          if (start) start.click();
          arm();
        }, 400);
      }, 300);
    };
    var box2 = $('exportResult');
    if (box2) box2.appendChild(retry);
    try { console.error('[BeboCut] export stalled at', p); } catch (e) {}
  }

  function clipEnd(c) {
    if (typeof c.out === 'number' && typeof c.in === 'number') return c.start + (c.out - c.in) / (c.speed || 1);
    return c.start + (c.dur || 0);
  }

  function bgEstimate() {
    var p = window.__bebo && window.__bebo.project;
    if (!p) return null;
    var clips = (p.clips || []).filter(function (c) { return c.bgRemove && (c.type === 'video' || c.type === 'image'); });
    if (!clips.length) return null;
    var dur = 0;
    clips.forEach(function (c) { dur += Math.max(0.1, clipEnd(c) - c.start); });
    var fps = (p.settings && p.settings.fps) || 30;
    var frames = Math.round(dur * fps);
    // measured: ~0.55s per 720p frame for the matte (every 2nd frame + reuse); scales with pixel count
    var h = (p.settings && p.settings.height) || 720;
    var per = 0.55 * Math.pow(h / 720, 2) + 0.06;
    var secs = Math.round(frames * per);
    return { frames: frames, secs: secs, mins: Math.round(secs / 60 * 10) / 10 };
  }

  function wireCodecNotice() {
    var open = $('btnExport');
    if (open) {
      open.addEventListener('click', function () {
        setTimeout(async function () {
          clearNotices();
          var bg = bgEstimate();
          if (bg && bg.frames > 0) {
            notice(T('إزالة الخلفية شغالة على المشروع ده: ' + bg.frames + ' إطار، التقدير حوالي ' + (bg.mins >= 1 ? bg.mins + ' دقيقة' : bg.secs + ' ثانية') + ' على الجهاز ده. لو طويل، اقفل التصدير واقصر المدة أو شيل إزالة الخلفية.',
                     'Background removal covers ' + bg.frames + ' frames; estimated about ' + (bg.mins >= 1 ? bg.mins + ' min' : bg.secs + ' s') + ' on this machine. If that is too long, shorten the clip or turn background removal off.'), 'warn');
          }
          var ok = await detectAac();
          var mode = $('selAudioMode');
          if (mode) mode.value = ok ? 'mp4' : 'split';
          if (!ok) {
            notice(T('المتصفح ده مش بيرمّز AAC، فالتصدير الافتراضي بقى ملفين: MP4 للفيديو من غير صوت + WAV للصوت — الصوت WAV بيفتح في أي برنامج مونتاج. لو عايز ملف واحد فيه الصوت، اختار "داخل الملف" وهيفتح في المتصفح بس.',
                     'This browser cannot encode AAC, so the default is two files: an MP4 with the video only and a WAV with the audio. The WAV opens in any editor. If you want one file with sound, choose "inside the file" - it plays in browsers only.'), 'warn');
          }
        }, 80);
      });
    }
    var start = $('btnStartExport');
    if (start) start.addEventListener('click', function () { setTimeout(arm, 60); });
    var cancel = $('btnCancelExport');
    if (cancel) cancel.addEventListener('click', disarm);
  }

  function mount() { wireCodecNotice(); }
  window.BeboExportWatch = { arm: arm, disarm: disarm, state: state };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
