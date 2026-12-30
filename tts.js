/* Bebo Cut — Arabic voiceover generated in the page (Piper + onnxruntime-web).
   No key, no server, no cost. The voice model downloads once (60 MB) and is kept in
   the browser's Cache API; the phonemizer comes from a CDN. Everything else is local. */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var $ = function (id) { return document.getElementById(id); };

  var LIB = 'https://unpkg.com/piper-tts-web@1.1.2/dist/piper-tts-web.js';
  var PIPER = 'https://unpkg.com/piper-tts-web@1.1.2/dist/piper/';
  var ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
  var VOICE = 'ar_JO-kareem-medium';
  var MODEL_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/ar/ar_JO/kareem/medium/ar_JO-kareem-medium';
  var MODEL = MODEL_BASE + '.onnx';
  var MODEL_BYTES = 63221984;
  var CACHE = 'bebo-tts-v1';

  var engine = null, busy = false, abort = null, progressCb = null, speed = 1;
  var PH_CACHE = 'bebo-tts-ph-v1';

  /* The phonemizer (18.7 MB) and the ORT runtime are fetched on first use; keep the
     phonemizer in the Cache API so a second generation does not download it again. */
  async function cachedBlobUrl(url, onProgress) {
    var cache = null;
    try { cache = await caches.open(PH_CACHE); } catch (e) { cache = null; }
    if (cache) {
      var hit = await cache.match(url);
      if (hit) { onProgress && onProgress({ phase: 'engine', cached: true, loaded: 1, total: 1, url: url }); return URL.createObjectURL(await hit.blob()); }
    }
    var res = await fetch(url);
    if (!res.ok) throw new Error('تعذّر تنزيل ' + url + ' (' + res.status + ')');
    var total = Number(res.headers.get('content-length') || 0), loaded = 0, chunks = [], reader = res.body.getReader();
    for (;;) {
      var step = await reader.read();
      if (step.done) break;
      chunks.push(step.value);
      loaded += step.value.length;
      onProgress && onProgress({ phase: 'engine', cached: false, loaded: loaded, total: total, url: url });
    }
    var type = /\.wasm$/.test(url) ? 'application/wasm' : 'application/octet-stream';
    var blob = new Blob(chunks, { type: type });
    if (cache) { try { await cache.put(url, new Response(blob, { headers: { 'content-type': type } })); } catch (e) {} }
    return URL.createObjectURL(blob);
  }

  var phonemizerProvider = {
    destroy: function () {},
    fetch: function (url) { return cachedBlobUrl(url, progressCb); }
  };

  function toast(msg) {
    var t = $('toast');
    if (!t) { console.log(msg); return; }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('show'); }, 3200);
  }

  function mb(bytes) { return (bytes / 1048576).toFixed(1) + ' MB'; }

  /* model fetch with real progress + Cache API so it is downloaded once */
  async function modelUrl(onProgress, signal) {
    var cache = null;
    try { cache = await caches.open(CACHE); } catch (e) { cache = null; }
    if (cache) {
      var hit = await cache.match(MODEL);
      if (hit) { onProgress({ phase: 'model', loaded: MODEL_BYTES, total: MODEL_BYTES, cached: true }); return URL.createObjectURL(await hit.blob()); }
    }
    var res = await fetch(MODEL, { signal: signal });
    if (!res.ok) {
      res = await fetch(MODEL, { signal: signal, cache: 'reload' });
    }
    if (!res.ok) throw new Error('تعذّر تنزيل الموديل (' + res.status + ' من ' + MODEL + ')');
    var total = Number(res.headers.get('content-length') || MODEL_BYTES);
    var reader = res.body.getReader(), chunks = [], loaded = 0;
    for (;;) {
      var step = await reader.read();
      if (step.done) break;
      chunks.push(step.value);
      loaded += step.value.length;
      onProgress({ phase: 'model', loaded: loaded, total: total, cached: false });
    }
    var blob = new Blob(chunks, { type: 'application/octet-stream' });
    if (cache) { try { await cache.put(MODEL, new Response(blob, { headers: { 'content-type': 'application/octet-stream' } })); } catch (e) {} }
    return URL.createObjectURL(blob);
  }

  function voiceProvider(onProgress, signal) {
    return {
      destroy: function () {},
      list: async function () { return [VOICE]; },
      fetch: async function () {
        var cfg = await (await fetch(MODEL_BASE + '.onnx.json')).json();
        /* length_scale is the model's speaking rate: bigger is slower. */
        cfg.inference = cfg.inference || {};
        cfg.inference.length_scale = (cfg.inference.length_scale || 1) / (speed || 1);
        var url = await modelUrl(onProgress, signal);
        return [cfg, url];
      }
    };
  }

  async function getEngine(onProgress, signal) {
    if (engine) return engine;
    var mod = await import(LIB);
    var ort = await import(ORT + 'ort.min.mjs');
    engine = new mod.PiperWebEngine({
      onnxRuntime: new mod.OnnxWebRuntime({ ort: ort, basePath: ORT, numThreads: 1 }),
      phonemizeRuntime: new mod.PhonemizeWebRuntime({ basePath: PIPER, provider: phonemizerProvider }),
      voiceProvider: voiceProvider(onProgress, signal)
    });
    return engine;
  }

  async function speak(text, onProgress) {
    abort = new AbortController();
    var eng = await getEngine(onProgress, abort.signal);
    onProgress({ phase: 'synth', loaded: 0, total: 0 });
    var res = await eng.generate(text, VOICE, 0);
    var blob = res && (res.file || res.wav || res.blob);
    if (!blob && res && res.wavBuffer) blob = new Blob([res.wavBuffer], { type: 'audio/x-wav' });
    if (!blob) throw new Error('مفيش صوت في النتيجة');
    return blob;
  }

  /* ---------- UI ---------- */
  var modal = null;
  function build() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.className = 'modal hidden';
    modal.id = 'ttsModal';
    modal.innerHTML =
      '<div class="modal-card" style="width:min(560px,94vw)">' +
        '<h3>' + T('صوت من النص (عربي)', 'Voice from text (Arabic)') + '</h3>' +
        '<p class="modal-sub">' + T('الصوت بيتولد جوه المتصفح — بدون مفتاح وبدون سيرفر. أول مرة بس بينزل موديل الصوت (~60 ميجا) ومحرك النطق (~18.7 ميجا)، وبعد كده محفوظ في المتصفح.', 'The voice is generated inside your browser - no key, no server. The first time only, it downloads the voice model (~60 MB) and the phonemizer (~18.7 MB), then it is kept in this browser.') + '</p>' +
        '<div class="export-options">' +
          '<label class="inline-field"><span>' + T('النص', 'Text') + '</span></label>' +
          '<textarea id="ttsText" style="width:100%;min-height:84px;background:var(--bg-deep);border:1px solid var(--line);color:var(--text);border-radius:var(--radius-sm);padding:9px;font:inherit;font-size:13px"></textarea>' +
          '<label class="inline-field" style="margin-top:8px"><span>' + T('سرعة الكلام', 'Speaking rate') + '</span>' +
            '<select id="ttsSpeed" style="background:var(--bg-deep);border:1px solid var(--line);color:var(--text);border-radius:var(--radius-sm);padding:6px 8px">' +
              '<option value="0.85">' + T('أبطأ 0.85×', 'slower 0.85x') + '</option>' +
              '<option value="1" selected>' + T('عادي 1×', 'normal 1x') + '</option>' +
              '<option value="1.15">' + T('أسرع 1.15×', 'faster 1.15x') + '</option>' +
              '<option value="1.3">' + T('أسرع 1.3×', 'faster 1.3x') + '</option>' +
            '</select></label>' +
          '<div class="export-result" id="ttsStatus" style="margin-top:10px;font-size:12.5px;color:var(--muted)"></div>' +
          '<div class="progress-wrap hidden" id="ttsProgWrap"><div class="progress-bar"><div class="progress-fill" id="ttsProgFill" style="width:0%"></div></div>' +
            '<div class="progress-meta"><span id="ttsProgText">0%</span><span id="ttsEta"></span></div></div>' +
        '</div>' +
        '<div class="modal-actions">' +
          '<button class="btn ghost" id="ttsClose" type="button">' + T('إغلاق', 'Close') + '</button>' +
          '<button class="btn ghost" id="ttsCancel" type="button" style="display:none">' + T('إلغاء', 'Cancel') + '</button>' +
          '<button class="btn primary" id="ttsGo" type="button">' + T('ولّد الصوت', 'Generate voice') + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    $('ttsClose').onclick = function () { if (!busy) modal.classList.add('hidden'); };
    $('ttsCancel').onclick = function () { if (abort) abort.abort(); };
    $('ttsGo').onclick = run;
    return modal;
  }

  function setProgress(p) {
    var wrap = $('ttsProgWrap'), fill = $('ttsProgFill'), text = $('ttsProgText'), eta = $('ttsEta');
    if (p.phase === 'engine') {
      wrap.classList.remove('hidden');
      if (p.cached) { text.textContent = T('محرك النطق محفوظ', 'phonemizer cached'); fill.style.width = '100%'; eta.textContent = ''; return; }
      var pctE = p.total ? Math.min(100, (p.loaded / p.total) * 100) : 0;
      fill.style.width = pctE.toFixed(1) + '%';
      text.textContent = T('بنزّل محرك النطق… ', 'downloading the phonemizer… ') + mb(p.loaded) + (p.total ? ' / ' + mb(p.total) : '');
      eta.textContent = '';
      return;
    }
    if (p.phase === 'model') {
      wrap.classList.remove('hidden');
      var pct = p.total ? Math.min(100, (p.loaded / p.total) * 100) : 0;
      fill.style.width = pct.toFixed(1) + '%';
      text.textContent = (p.cached ? T('الموديل محفوظ — ', 'model cached - ') : T('بنزّل الموديل… ', 'downloading model… ')) + mb(p.loaded) + (p.total ? ' / ' + mb(p.total) : '');
      eta.textContent = pct >= 100 ? T('خلص', 'done') : '';
    } else {
      wrap.classList.remove('hidden');
      fill.style.width = '100%';
      text.textContent = T('بينطق النص…', 'synthesising…');
      eta.textContent = '';
    }
  }

  async function run() {
    if (busy) return;
    var text = ($('ttsText') && $('ttsText').value || '').trim();
    if (!text) { $('ttsStatus').textContent = T('اكتب النص الأول.', 'Type the text first.'); return; }
    if (!window.__bebo || !window.__bebo.importFiles) { $('ttsStatus').textContent = T('المحرر لسه بيحمّل.', 'The editor is still loading.'); return; }
    var sp = parseFloat(($('ttsSpeed') && $('ttsSpeed').value) || '1');
    speed = sp > 0 ? sp : 1;
    busy = true;
    $('ttsGo').disabled = true;
    $('ttsClose').disabled = true;
    $('ttsCancel').style.display = '';
    $('ttsStatus').textContent = '';
    var t0 = performance.now();
    try {
      var blob = await speak(text, setProgress);
      $('ttsProgText').textContent = T('بضيف الصوت للتايم لاين…', 'adding the audio to the timeline…');
      var project = window.__bebo.project;
      var before = (project.assets || []).map(function (a) { return a.id; });
      var file = new File([blob], 'voice-' + Date.now() + '.wav', { type: 'audio/wav' });
      await window.__bebo.importFiles([file], {});
      var after = (window.__bebo.project.assets || []).filter(function (a) { return before.indexOf(a.id) < 0; });
      var secs = ((performance.now() - t0) / 1000).toFixed(1);
      if (after.length) {
        $('ttsStatus').textContent = T('تم: اتولد ' + Math.round(blob.size / 1024) + ' كيلوبايت صوت في ' + secs + ' ثانية، والمقطع على التايم لاين.', 'Done: ' + Math.round(blob.size / 1024) + ' KB of audio in ' + secs + 's, the clip is on the timeline.');
        toast(T('اتولد الصوت واتضاف على التايم لاين', 'Voice generated and added to the timeline'));
      } else {
        $('ttsStatus').textContent = T('اتولد الصوت بس مقدرتش أضيفه للتايم لاين.', 'The audio was generated but could not be added to the timeline.');
      }
    } catch (e) {
      var msg = (e && e.message) ? e.message : String(e);
      if (/abort/i.test(msg)) $('ttsStatus').textContent = T('اتلغى — المشروع زي ما هو.', 'Cancelled - the project is unchanged.');
      else $('ttsStatus').textContent = T('فشل: ', 'Failed: ') + msg;
      console.error('[BeboCut tts]', e);
    } finally {
      busy = false;
      $('ttsGo').disabled = false;
      $('ttsClose').disabled = false;
      $('ttsCancel').style.display = 'none';
      abort = null;
    }
  }

  function open() {
    build();
    var sel = window.__bebo && window.__bebo.selection;
    var clip = sel && window.__bebo.project ? window.__bebo.project.clips.filter(function (c) { return c.id === sel; })[0] : null;
    var txt = $('ttsText');
    txt.value = (clip && clip.text) ? clip.text : (txt.value || '');
    $('ttsStatus').textContent = '';
    $('ttsProgWrap').classList.add('hidden');
    $('ttsProgFill').style.width = '0%';
    modal.classList.remove('hidden');
    txt.focus();
  }

  /* The editor topbar sits under the home screen, so the voice button also needs an
     entry inside the home screen header or it is invisible from the landing screen. */
  function mountHome() {
    var top = document.querySelector('#homeScreen .hm-top');
    if (!top || top.querySelector('#btnVoiceHome')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost';
    b.id = 'btnVoiceHome';
    b.type = 'button';
    b.textContent = T('صوت من النص', 'Voice from text');
    b.title = T('صوت عربي بيتولد في المتصفح', 'Arabic voice generated in the browser');
    b.onclick = function () { open(); };
    top.insertBefore(b, top.lastElementChild);
  }

  function mount() {
    var anchor = $('btnAssistant') || $('btnStock') || $('btnRecord');
    if (!anchor || !anchor.parentNode) { setTimeout(mount, 500); return; }
    if ($('btnVoice')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost';
    b.id = 'btnVoice';
    b.type = 'button';
    b.textContent = T('صوت من النص', 'Voice from text');
    b.title = T('صوت عربي بيتولد في المتصفح — أول مرة بينزل ~79 ميجا', 'Arabic voice generated in the browser - ~79 MB the first time');
    b.onclick = open;
    anchor.parentNode.insertBefore(b, anchor.nextSibling);
    mountHome();
    setInterval(mountHome, 1500);
  }

  window.BeboVoice = { open: open, speak: speak, voice: VOICE, modelBytes: MODEL_BYTES };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
