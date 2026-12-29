/* Bebo Cut — audio polish for export: ducking-aware mix, spectral noise reduction,
   loudness normalisation to -14 LUFS with a peak limiter.
   Everything here runs on the page (Web Audio does not exist in workers); the export worker
   receives the finished PCM. */
(function () {
  'use strict';
  var TARGET_LUFS = -14;
  var TRUE_PEAK_DB = -1;

  function dbToGain(db) { return Math.pow(10, db / 20); }

  function clipLength(clip) {
    if (clip.type === 'image' || clip.type === 'text' || clip.type === 'sticker') return Math.max(0.05, clip.dur);
    return Math.max(0.05, (clip.out - clip.in) / (clip.speed || 1));
  }

  function audible(clip, project) {
    if (clip.type !== 'video' && clip.type !== 'audio') return false;
    var tr = project.tracks.find(function (t) { return t.id === clip.trackId; });
    if (!tr || tr.muted || clip.muted) return false;
    return clip.volume == null || clip.volume > 0.001;
  }

  function reverseBuffer(ctx, buf) {
    var out = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (var c = 0; c < buf.numberOfChannels; c += 1) {
      var src = buf.getChannelData(c), dst = out.getChannelData(c);
      for (var i = 0; i < src.length; i += 1) dst[i] = src[src.length - 1 - i];
    }
    return out;
  }

  /* ---- ducking-aware mix ---- */
  async function mix(project, pool, duration, sampleRate, opts) {
    opts = opts || {};
    var ctx = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * sampleRate)), sampleRate);

    // where speech happens: audible clips on video tracks
    var voice = [];
    project.clips.forEach(function (c) {
      if (c.type !== 'video' || !audible(c, project)) return;
      voice.push([c.start, c.start + clipLength(c)]);
    });

    var any = 0;
    for (var i = 0; i < project.clips.length; i += 1) {
      var clip = project.clips[i];
      if (!audible(clip, project)) continue;
      var track = project.tracks.find(function (t) { return t.id === clip.trackId; });
      var buf = await pool.decode(clip.assetId);
      if (!buf) continue;

      var src = ctx.createBufferSource();
      if (clip.reverse) buf = reverseBuffer(ctx, buf);
      src.buffer = buf;
      var speed = clip.speed || 1;
      src.playbackRate.value = speed;

      var fade = ctx.createGain();
      var duck = ctx.createGain();
      var start = clip.start;
      var len = clipLength(clip);
      var vol = clip.volume == null ? 1 : clip.volume;
      var fin = Math.min(clip.fadeIn || 0, len);
      var fout = Math.min(clip.fadeOut || 0, len);
      fade.gain.setValueAtTime(fin > 0 ? 0.0001 : vol, start);
      if (fin > 0) fade.gain.linearRampToValueAtTime(vol, start + fin);
      if (fout > 0) {
        fade.gain.setValueAtTime(vol, Math.max(start, start + len - fout));
        fade.gain.linearRampToValueAtTime(0.0001, start + len);
      }

      // duck this clip while a voice clip plays (music tracks only)
      if (opts.duck && track.kind === 'audio') {
        duck.gain.setValueAtTime(1, start);
        var amount = 0.3, ramp = 0.18;
        voice.forEach(function (v) {
          var a = Math.max(v[0], start), b = Math.min(v[1], start + len);
          if (b - a < 0.08) return;
          duck.gain.setValueAtTime(1, Math.max(start, a - ramp));
          duck.gain.linearRampToValueAtTime(amount, a);
          duck.gain.setValueAtTime(amount, b);
          duck.gain.linearRampToValueAtTime(1, Math.min(start + len, b + ramp));
        });
      }

      src.connect(fade);
      fade.connect(duck);
      duck.connect(ctx.destination);
      var offset = clip.reverse ? Math.max(0, buf.duration - clip.out) : clip.in;
      try { src.start(start, offset, len); any += 1; } catch (e) {}
    }
    if (!any) return null;
    return await ctx.startRendering();
  }

  /* ---- FFT helpers ---- */
  function fft(re, im) {
    var n = re.length, i, j, k, m, t;
    for (i = 1, j = 0; i < n; i += 1) {
      var bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (m = 2; m <= n; m <<= 1) {
      var ang = -2 * Math.PI / m, wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += m) {
        var cr = 1, ci = 0;
        for (k = 0; k < m / 2; k += 1) {
          var ar = re[i + k], ai = im[i + k];
          var br = re[i + k + m / 2] * cr - im[i + k + m / 2] * ci;
          var bi = re[i + k + m / 2] * ci + im[i + k + m / 2] * cr;
          re[i + k] = ar + br; im[i + k] = ai + bi;
          re[i + k + m / 2] = ar - br; im[i + k + m / 2] = ai - bi;
          var ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
        }
      }
    }
  }

  /* ---- spectral noise reduction (spectral subtraction from quiet frames) ---- */
  function denoise(buffer, strength) {
    var N = 1024, hop = N / 2, sr = buffer.sampleRate;
    var over = Math.max(0.5, Math.min(4, strength || 2));
    var chans = Math.min(2, buffer.numberOfChannels);
    var out = [];
    var skipped = false;

    for (var c = 0; c < chans; c += 1) {
      var data = buffer.getChannelData(c);
      var nFrames = Math.floor(data.length / hop) + 1;
      var win = new Float32Array(N);
      for (var i = 0; i < N; i += 1) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);

      var frames = [], energies = [];
      for (var f = 0; f < nFrames; f += 1) {
        var re = new Float32Array(N), im = new Float32Array(N), e = 0;
        for (var k = 0; k < N; k += 1) {
          var idx = f * hop + k;
          var v = idx < data.length ? data[idx] : 0;
          re[k] = v * win[k];
          e += v * v;
        }
        energies.push(e / N);
        fft(re, im);
        var mag = new Float32Array(N / 2);
        for (var b = 0; b < N / 2; b += 1) mag[b] = Math.sqrt(re[b] * re[b] + im[b] * im[b]);
        frames.push({ re: re, im: im, mag: mag });
      }

      // the quietest 10% of frames are the noise sample
      var order = energies.map(function (e2, i2) { return [e2, i2]; }).sort(function (a, b) { return a[0] - b[0]; });
      var nNoise = Math.max(1, Math.floor(order.length * 0.1));
      var loud = energies.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, energies.length);
      var quiet = order.slice(0, nNoise).reduce(function (a, b) { return a + b[0]; }, 0) / nNoise;
      if (loud <= 1e-9 || quiet > loud * 0.25) {
        skipped = true;                    // no clear quiet passage: leave the audio alone
        out.push(Float32Array.from(data));
        continue;
      }

      var floor = new Float32Array(N / 2);
      for (var nb = 0; nb < N / 2; nb += 1) {
        var sum = 0;
        for (var q = 0; q < nNoise; q += 1) sum += frames[order[q][1]].mag[nb];
        floor[nb] = sum / nNoise;
      }

      var result = new Float32Array(data.length), norm = new Float32Array(data.length);
      for (var fi = 0; fi < nFrames; fi += 1) {
        var fr = frames[fi];
        for (var bi = 0; bi < N / 2; bi += 1) {
          var m = fr.mag[bi], fl = floor[bi] * over;
          var g = m <= 1e-9 ? 0 : Math.max(0.06, (m - fl) / m);
          if (g > 1) g = 1;
          fr.re[bi] *= g; fr.im[bi] *= g;
          if (bi > 0) { fr.re[N - bi] *= g; fr.im[N - bi] *= g; }
        }
        for (var z = 0; z < N; z += 1) fr.im[z] = -fr.im[z];
        fft(fr.re, fr.im);
        for (var s2 = 0; s2 < N; s2 += 1) {
          var o = fi * hop + s2;
          if (o >= data.length) break;
          result[o] += (fr.re[s2] / N) * win[s2];
          norm[o] += win[s2] * win[s2];
        }
      }
      for (var t = 0; t < result.length; t += 1) if (norm[t] > 1e-6) result[t] /= norm[t];
      out.push(result);
    }

    var nb2 = new AudioBuffer({ length: buffer.length, numberOfChannels: chans, sampleRate: sr });
    for (var ch = 0; ch < chans; ch += 1) nb2.copyToChannel(out[ch], ch);
    nb2.__denoiseSkipped = skipped;
    return nb2;
  }

  /* ---- BS.1770 integrated loudness (K-weighting, gated) ---- */
  function measureLufs(buffer) {
    var sr = buffer.sampleRate, chans = Math.min(2, buffer.numberOfChannels);
    var b1 = [1.53512485958697, -2.69169618940638, 1.19839281085285];
    var a1 = [1, -1.69065929318241, 0.73248077421585];
    var b2 = [1, -2, 1];
    var a2 = [1, -1.99004745483398, 0.99007225036621];
    var block = Math.round(0.4 * sr), step = Math.round(0.1 * sr);
    var blocks = [];                       // BS.1770 sums the channel powers in a block

    for (var c = 0; c < chans; c += 1) {
      var x = buffer.getChannelData(c);
      var y = new Float32Array(x.length);
      var x1 = 0, x2 = 0, y1 = 0, y2 = 0, i;
      for (i = 0; i < x.length; i += 1) {
        var v = b1[0] * x[i] + b1[1] * x1 + b1[2] * x2 - a1[1] * y1 - a1[2] * y2;
        x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
      }
      x1 = x2 = y1 = y2 = 0;
      for (i = 0; i < y.length; i += 1) {
        var v2 = b2[0] * y[i] + b2[1] * x1 + b2[2] * x2 - a2[1] * y1 - a2[2] * y2;
        x2 = x1; x1 = y[i]; y2 = y1; y1 = v2; y[i] = v2;
      }
      var k = 0;
      for (var s = 0; s + block <= y.length; s += step) {
        var sum = 0;
        for (var j = 0; j < block; j += 1) sum += y[s + j] * y[s + j];
        blocks[k] = (blocks[k] || 0) + sum / block;
        k += 1;
      }
    }
    if (!blocks.length) return -70;
    var lufs = function (p) { return -0.691 + 10 * Math.log10(p + 1e-12); };
    var abs = blocks.filter(function (p) { return lufs(p) > -70; });
    if (!abs.length) return -70;
    var mean = function (arr) { return arr.reduce(function (a, b) { return a + b; }, 0) / arr.length; };
    var rel = lufs(mean(abs)) - 10;
    var gated = abs.filter(function (p) { return lufs(p) > rel; });
    if (!gated.length) gated = abs;
    return lufs(mean(gated));
  }

  function normalize(buffer, targetLufs) {
    var lufs = measureLufs(buffer);
    var gain = dbToGain(Math.max(-24, Math.min(24, (targetLufs || TARGET_LUFS) - lufs)));
    var chans = buffer.numberOfChannels;
    var peak = 0;
    for (var c = 0; c < chans; c += 1) {
      var d = buffer.getChannelData(c);
      for (var i = 0; i < d.length; i += 1) {
        d[i] *= gain;
        var a = Math.abs(d[i]);
        if (a > peak) peak = a;
      }
    }
    var ceiling = dbToGain(TRUE_PEAK_DB);
    var limited = 0;
    if (peak > ceiling) {
      var k = ceiling / peak;
      for (var c2 = 0; c2 < chans; c2 += 1) {
        var d2 = buffer.getChannelData(c2);
        for (var j = 0; j < d2.length; j += 1) d2[j] *= k;
      }
      limited = 1;
    }
    return { lufsBefore: lufs, lufsAfter: measureLufs(buffer), gainDb: 20 * Math.log10(gain), limited: !!limited };
  }

  window.BeboAudio = {
    mix: mix,
    denoise: denoise,
    measureLufs: measureLufs,
    normalize: normalize,
    TARGET_LUFS: TARGET_LUFS,
    async polish(project, pool, duration, sampleRate, opts) {
      var buf = await mix(project, pool, duration, sampleRate, { duck: opts && opts.duck });
      if (!buf) return null;
      var info = { lufsBefore: measureLufs(buf) };
      if (opts && opts.denoise) buf = denoise(buf, 1);
      if (opts && opts.normalize !== false) info.norm = normalize(buf, TARGET_LUFS);
      info.lufsAfter = measureLufs(buf);
      return { buffer: buf, info: info };
    },
  };
})();
