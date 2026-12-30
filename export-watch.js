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

  function wireCodecNotice() {
    var open = $('btnExport');
    if (open) {
      open.addEventListener('click', function () {
        setTimeout(async function () {
          clearNotices();
          var ok = await detectAac();
          if (!ok) {
            notice(T('المتصفح ده مش بيدعم ترميز AAC، فالصوت بيتحفظ بصيغة Opus جوه ملف MP4. بيشتغل في المتصفحات وفي VLC، لكن بعض برامج المونتاج (زي Premiere) ممكن تفتح الفيديو من غير صوت.',
                     'This browser cannot encode AAC, so the audio is stored as Opus inside the MP4. It plays in browsers and VLC, but some editors (Premiere, for example) may open the video without sound.'), 'warn');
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
