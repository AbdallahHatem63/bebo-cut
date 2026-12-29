/* Bebo Cut — auto reframe: finds the face in a clip and animates the crop so the subject
   stays centred in a 9:16 (or any) canvas. One detection pass, cached per asset, and the
   result is plain keyframes the compositor already understands. */
(function () {
  'use strict';
  var VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var WASM_URL = VISION_URL + '/wasm';
  var MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
  var cache = new Map();      // assetId -> {fps, path}
  var detectorPromise = null;

  function T(ar, en) { return document.documentElement.lang === 'ar' ? ar : en; }

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }

  var forceDelegate = null;

  async function detector() {
    if (!detectorPromise) {
      detectorPromise = (async function () {
        var vision = await import(VISION_URL);
        var fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
        var tries = forceDelegate ? [forceDelegate] : (hasWebGL() ? ['GPU', 'CPU'] : ['CPU']);
        var lastErr = null;
        for (var i = 0; i < tries.length; i += 1) {
          var opts = {
            baseOptions: { modelAssetPath: MODEL_URL, delegate: tries[i] },
            runningMode: 'IMAGE',
            minDetectionConfidence: 0.35,
          };
          try {
            var d = await vision.FaceDetector.createFromOptions(fileset, opts);
            activeDelegate = tries[i];
            return d;
          } catch (e) { lastErr = e; }
        }
        throw lastErr || new Error('face detector unavailable');
      })();
    }
    return detectorPromise;
  }

  var activeDelegate = null;

  /* headless / no-WebGL browsers only fail when the graph starts, so retry on the CPU delegate */
  async function detect(canvas) {
    var d = await detector();
    try {
      return d.detect(canvas);
    } catch (e) {
      if (activeDelegate !== 'GPU') throw e;
      forceDelegate = 'CPU';
      detectorPromise = null;
      d = await detector();
      return d.detect(canvas);
    }
  }

  function smooth(path, radius) {
    var out = path.map(function (p) { return { t: p.t, cx: p.cx, cy: p.cy, w: p.w }; });
    for (var i = 0; i < path.length; i += 1) {
      var sx = 0, sy = 0, n = 0;
      for (var k = Math.max(0, i - radius); k <= Math.min(path.length - 1, i + radius); k += 1) {
        if (path[k].cx == null) continue;
        sx += path[k].cx; sy += path[k].cy; n += 1;
      }
      if (n) { out[i].cx = sx / n; out[i].cy = sy / n; }
    }
    // fill gaps from the nearest known sample
    var last = null;
    for (var a = 0; a < out.length; a += 1) {
      if (out[a].cx != null) last = out[a];
      else if (last) { out[a].cx = last.cx; out[a].cy = last.cy; out[a].w = last.w; }
    }
    var next = null;
    for (var b = out.length - 1; b >= 0; b -= 1) {
      if (out[b].cx != null) next = out[b];
      else if (next) { out[b].cx = next.cx; out[b].cy = next.cy; out[b].w = next.w; }
    }
    return out;
  }

  async function analyzeVideo(assetId, pool, opts) {
    opts = opts || {};
    var fps = opts.fps || 4;
    if (cache.has(assetId) && cache.get(assetId).fps === fps) return cache.get(assetId).path;
    var det = await detector();
    var video = await pool.video(assetId);
    if (!video || !video.duration) throw new Error(T('تعذر قراءة الفيديو', 'Could not read the video'));
    var W = 320, H = Math.max(1, Math.round(320 * (video.videoHeight || 9) / (video.videoWidth || 16)));
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d', { willReadFrequently: false });
    var dur = video.duration;
    var path = [];
    for (var t = 0; t < dur; t += 1 / fps) {
      try {
        await pool.seek(video, Math.min(t, dur - 0.02));
        ctx.drawImage(video, 0, 0, W, H);
        var res = await detect(canvas);
        var best = null;
        (res.detections || []).forEach(function (d) {
          if (!best || d.categories[0].score > best.categories[0].score) best = d;
        });
        if (best && best.boundingBox) {
          var bb = best.boundingBox;
          path.push({
            t: t,
            cx: (bb.originX + bb.width / 2) / W,
            cy: (bb.originY + bb.height / 2) / H,
            w: bb.width / W,
          });
        } else {
          path.push({ t: t, cx: null, cy: null, w: null });
        }
      } catch (e) {
        path.push({ t: t, cx: null, cy: null, w: null });
      }
    }
    var smoothed = smooth(path, 2);
    cache.set(assetId, { fps: fps, path: smoothed });
    return smoothed;
  }

  /* x/y so that the source point (sx,sy) lands at the canvas centre */
  function clampAxis(v, drawn, canvas) {
    // keep the picture covering the canvas: the drawn edge may not move inside the frame
    if (drawn <= canvas) return 0.5;
    var half = drawn / (2 * canvas);
    return Math.max(1 - half, Math.min(half, v));
  }

  function offsets(project, clip, sx, sy, sourceW, sourceH) {
    var W = project.settings.width, H = project.settings.height;
    var fit = clip.fit === 'contain' ? Math.min(W / sourceW, H / sourceH) : Math.max(W / sourceW, H / sourceH);
    var dw = sourceW * fit, dh = sourceH * fit;
    var x = (W / 2 + dw / 2 - sx * dw) / W;
    var y = (H / 2 + dh / 2 - sy * dh) / H;
    return { x: clampAxis(x, dw, W), y: clampAxis(y, dh, H) };
  }

  function applyToClip(project, clip, path, aspect) {
    var asset = project.assets.find(function (a) { return a.id === clip.assetId; });
    if (!asset) return null;
    if (aspect) {
      var h = project.settings.height;
      var w = Math.round(h * aspect[0] / aspect[1] / 2) * 2;
      project.settings.width = w;
      project.settings.height = h;
    }
    clip.fit = 'cover';
    var sw = asset.width || 16, sh = asset.height || 9;
    var speed = clip.speed || 1;
    var dur = Math.max(0.05, (clip.out - clip.in) / speed);
    var kx = [], ky = [];
    path.forEach(function (p) {
      var rel = p.t - clip.in;
      if (rel < -0.001 || rel > dur + 0.001) return;
      var o = offsets(project, clip, p.cx, p.cy, sw, sh);
      kx.push({ t: +Math.max(0, rel).toFixed(3), v: +o.x.toFixed(4) });
      ky.push({ t: +Math.max(0, rel).toFixed(3), v: +o.y.toFixed(4) });
    });
    if (!kx.length) return null;
    kx.sort(function (a, b) { return a.t - b.t; });
    ky.sort(function (a, b) { return a.t - b.t; });
    clip.kf = clip.kf || {};
    clip.kf.x = kx;
    clip.kf.y = ky;
    return { x: kx, y: ky };
  }

  function selectedVideoClip(bebo) {
    var id = bebo.selection;
    if (!id) return null;
    var c = bebo.project.clips.find(function (x) { return x.id === id; });
    return c && c.type === 'video' ? c : null;
  }

  async function runAutoReframe(bebo, opts) {
    var clip = selectedVideoClip(bebo);
    if (!clip) throw new Error(T('اختر مقطع فيديو من التايم لاين أولًا', 'Select a video clip on the timeline first'));
    var path = (opts && opts.path) || (await analyzeVideo(clip.assetId, bebo.pool, opts));
    var found = path.filter(function (p) { return p.cx != null; }).length;
    if (!found) throw new Error(T('لم يتم العثور على وجه في هذا المقطع', 'No face found in this clip'));
    var applied = applyToClip(bebo.project, clip, path, (opts && opts.aspect) || [9, 16]);
    if (!applied) throw new Error(T('تعذر حساب الإطار', 'Could not compute the crop'));
    bebo.commit('auto-reframe');
    return { samples: path.length, faces: found, keyframes: applied.x.length };
  }

  window.BeboReframe = {
    analyzeVideo: analyzeVideo,
    applyToClip: applyToClip,
    run: runAutoReframe,
  };
})();
