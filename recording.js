/* Bebo Cut: screen, camera and microphone recording straight into the timeline. */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var $ = function (id) { return document.getElementById(id); };
  var state = { rec: null, stream: null, chunks: [], startedAt: 0, timer: null, mode: null };

  function toast(msg) {
    var t = $('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.add('hidden'); }, 3600);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function pickVideoType(withAudio) {
    var cands = withAudio
      ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4']
      : ['video/mp4;codecs=avc1.42E01E', 'video/mp4'];
    for (var i = 0; i < cands.length; i += 1) {
      if (window.MediaRecorder && MediaRecorder.isTypeSupported(cands[i])) return cands[i];
    }
    return null;
  }

  function stopTracks() {
    if (state.stream) {
      state.stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
      state.stream = null;
    }
  }
  function reset() {
    clearInterval(state.timer);
    state.timer = null;
    state.rec = null;
    state.chunks = [];
    stopTracks();
  }

  function fmt(ms) {
    var s = Math.floor(ms / 1000);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function ui() {
    var old = $('recModal');
    if (old) old.remove();
    var m = el('div', 'modal hidden');
    m.id = 'recModal';
    var card = el('div', 'modal-card');
    card.appendChild(el('h3', null, T('تسجيل جديد', 'New recording')));
    card.appendChild(el('p', 'modal-sub', T('التسجيل بيتم في المتصفح وبيدخل التايم لاين على طول.', 'Recorded in the browser and dropped on the timeline.')));

    var row = el('div', 'chip-row');
    var modes = [
      { id: 'screen', ar: 'الشاشة', en: 'Screen' },
      { id: 'camera', ar: 'الكاميرا', en: 'Camera' },
      { id: 'audio', ar: 'صوت فقط', en: 'Audio only' },
    ];
    var chosen = 'screen';
    modes.forEach(function (md) {
      var b = el('button', 'chip' + (md.id === chosen ? ' active' : ''), T(md.ar, md.en));
      b.type = 'button';
      b.onclick = function () {
        chosen = md.id;
        row.querySelectorAll('.chip').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
      };
      row.appendChild(b);
    });
    card.appendChild(row);

    var status = el('div', 'field-label', '');
    status.id = 'recStatus';
    card.appendChild(status);

    var actions = el('div', 'modal-actions');
    var startBtn = el('button', 'btn primary', T('ابدأ التسجيل', 'Start recording'));
    startBtn.type = 'button';
    startBtn.onclick = function () { start(chosen); };
    var stopBtn = el('button', 'btn ghost', T('إيقاف', 'Stop'));
    stopBtn.type = 'button';
    stopBtn.disabled = true;
    stopBtn.id = 'recStop';
    stopBtn.onclick = function () { stop(); };
    var close = el('button', 'btn ghost', T('إغلاق', 'Close'));
    close.type = 'button';
    close.onclick = function () { if (state.rec && state.rec.state === 'recording') stop(); m.classList.add('hidden'); };
    actions.appendChild(startBtn); actions.appendChild(stopBtn); actions.appendChild(close);
    card.appendChild(actions);
    m.appendChild(card);
    document.body.appendChild(m);
    m.classList.remove('hidden');
    return { modal: m, status: status, start: startBtn, stop: stopBtn };
  }

  function setStatus(msg) {
    var s = $('recStatus');
    if (s) s.textContent = msg;
  }

  async function start(mode) {
    if (state.rec) return;
    state.mode = mode;
    try {
      if (mode === 'screen') {
        state.stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
      } else if (mode === 'camera') {
        state.stream = await navigator.mediaDevices.getUserMedia({ video: { frameRate: 30, width: { ideal: 1280 } }, audio: true });
      } else {
        state.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
    } catch (e) {
      setStatus(T('مفيش إذن للتسجيل: ', 'Permission denied: ') + (e && e.message ? e.message : ''));
      return;
    }
    recordStream(state.stream, mode);
  }

  function recordStream(stream, mode) {
    var hasAudio = stream.getAudioTracks().length > 0;
    var hasVideo = stream.getVideoTracks().length > 0;
    var mime;
    if (hasVideo) mime = pickVideoType(hasAudio);
    else mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : (MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : null);
    if (!mime) {
      setStatus(T('المتصفح ده مش بيدعم التسجيل بصيغة MP4', 'This browser cannot record to MP4'));
      stopTracks();
      return;
    }
    var opts = { mimeType: mime };
    if (hasVideo) opts.videoBitsPerSecond = 4000000;
    var rec;
    try { rec = new MediaRecorder(stream, opts); } catch (e) {
      setStatus(T('فشل بدء التسجيل: ', 'Could not start: ') + (e && e.message ? e.message : ''));
      stopTracks();
      return;
    }
    state.rec = rec;
    state.chunks = [];
    state.startedAt = Date.now();
    rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) state.chunks.push(ev.data); };
    rec.onstop = function () { finish(hasVideo); };
    rec.start(1000);
    var stopBtn = $('recStop');
    if (stopBtn) stopBtn.disabled = false;
    var startBtn = $('recStop');
    state.timer = setInterval(function () {
      setStatus(T('جاري التسجيل ', 'Recording ') + fmt(Date.now() - state.startedAt) + (hasAudio ? '' : T(' (من غير صوت)', ' (no audio)')));
    }, 250);
    setStatus(T('جاري التسجيل 0:00', 'Recording 0:00'));
  }

  async function stop() {
    if (!state.rec) return;
    clearInterval(state.timer);
    state.timer = null;
    try { state.rec.stop(); } catch (e) {}
  }

  async function finish(hasVideo) {
    var chunks = state.chunks.slice();
    var mode = state.mode;
    reset();
    if (!chunks.length) { setStatus(T('التسجيل فاضي', 'Nothing was recorded')); return; }
    var type = chunks[0].type || (hasVideo ? 'video/mp4' : 'audio/mp4');
    var ext = type.indexOf('webm') >= 0 ? 'webm' : (hasVideo ? 'mp4' : 'm4a');
    var blob = new Blob(chunks, { type: type });
    var stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '-');
    var name = (mode === 'audio' ? 'rec-audio-' : mode === 'camera' ? 'rec-camera-' : 'rec-screen-') + stamp + '.' + ext;
    var file = new File([blob], name, { type: type });
    setStatus(T('اتسجل ', 'Recorded ') + (blob.size / 1048576).toFixed(1) + ' MB');
    var modal = $('recModal');
    if (modal) modal.classList.add('hidden');
    try {
      if (window.__bebo && window.__bebo.importFiles) {
        await window.__bebo.importFiles([file], {});
        toast(T('التسجيل اتضاف للتايم لاين', 'Recording added to the timeline'));
      } else {
        toast(T('مش قادر أضيف التسجيل', 'Could not add the recording'));
      }
    } catch (e) {
      toast(T('فشل إضافة التسجيل: ', 'Import failed: ') + (e && e.message ? e.message : ''));
    }
  }

  function mount() {
    var anchor = $('btnProjects');
    if (anchor && anchor.parentNode && !$('btnRecord')) {
      var b = el('button', 'btn ghost', T('تسجيل', 'Record'));
      b.id = 'btnRecord';
      b.type = 'button';
      b.onclick = function () { ui(); };
      anchor.parentNode.insertBefore(b, anchor);
    }
  }

  window.BeboRecord = {
    open: function () { ui(); },
    recordStream: function (stream) { state.mode = 'test'; recordStream(stream, 'test'); },
    stop: stop,
    status: function () { return state.rec ? state.rec.state : 'idle'; },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
