/* Bebo Cut export worker.
   Renders the timeline off the main thread: MP4 demux + WebCodecs decode ring buffer,
   the shared compositor on an OffscreenCanvas, H.264/AAC (or VP9/Opus) encoding and muxing.
   Progress and the finished MP4 travel back to the page over postMessage. */
/* the page appends ?v=<build> to the worker URL so a new build is never served from cache */
import './chroma.js';
import './render-core.js';
import './export-core.js';
import './mp4-demux.js';
import { Muxer, ArrayBufferTarget } from './mp4-muxer.mjs';
import { cutout } from './bgremove.js';

const RC = globalThis.BeboRender;
const EX = globalThis.BeboExport;
const DM = globalThis.BeboDemux;

let cancelled = false;
const post = (type, data, transfer) => self.postMessage(Object.assign({ type }, data || {}), transfer || []);

self.onmessage = (ev) => {
  const m = ev.data || {};
  if (m.type === 'cancel') { cancelled = true; return; }
  if (m.type === 'export') {
    cancelled = false;
    run(m).catch((err) => post('error', { message: String((err && err.message) || err) }));
  }
};

/* ------------------------------------------------------------------ video source */

class VideoSource {
  constructor(id, buffer) {
    this.id = id;
    this.info = DM.parse(buffer);
    if (this.info.error) throw new Error(this.info.error);
    this.bytes = new Uint8Array(buffer);
    this.ts = this.info.timescale;
    this.count = this.info.count;
    this.width = this.info.width;
    this.height = this.info.height;
    this.rotation = this.info.rotation || 0;
    this.frames = new Map();   // timestamp(us) -> VideoFrame
    this.decoder = null;
    this.decodedThrough = -1;
    this.canvas = null;
    this.cached = null;        // last drawable handed to the compositor
    this.cachedTs = -1;
    this.lastUs = Math.round(this.info.cts[this.count - 1] / this.ts * 1e6);
    this.configured = false;
    this.lastNeed = 0;
  }

  us(i) { return Math.round(this.info.cts[i] / this.ts * 1e6); }

  keyBefore(idx) {
    let i = idx;
    while (i > 0 && !this.info.sync[i]) i -= 1;
    return i;
  }

  async configure() {
    const info = this.info;
    const cfg = {
      codec: info.codec,
      codedWidth: this.width,
      codedHeight: this.height,
      optimizeForLatency: true,
    };
    if (info.description) cfg.description = info.description;
    const support = await VideoDecoder.isConfigSupported(cfg).catch(() => null);
    if (!support || !support.supported) {
      throw new Error('this browser cannot decode ' + info.codec + ' in a worker');
    }
    this.decoder = new VideoDecoder({
      output: (frame) => {
        this.frames.set(frame.timestamp, frame);
        if (this.frames.size > 96) this.evict(frame.timestamp);
      },
      error: (e) => { this.decodeError = e; },
    });
    this.decoder.configure(cfg);
    this.configured = true;
  }

  evict(around) {
    const keys = Array.from(this.frames.keys()).sort((a, b) => a - b);
    const keepFrom = around - 1500000;
    while (keys.length > 60 || (keys.length && keys[0] < keepFrom)) {
      const k = keys.shift();
      if (k === this.cachedTs) continue;
      const f = this.frames.get(k);
      this.frames.delete(k);
      try { f.close(); } catch (e) {}
      if (!keys.length) break;
    }
  }

  async restart(atIdx) {
    if (this.decoder) { try { this.decoder.close(); } catch (e) {} }
    for (const f of this.frames.values()) { try { f.close(); } catch (e) {} }
    this.frames.clear();
    this.cached = null;
    this.cachedTs = -1;
    await this.configure();
    this.needsKey = false;
    this.decodedThrough = atIdx - 1;
  }

  async ensure(idx) {
    if (this.decodeError) throw new Error('video decode failed: ' + this.decodeError.message);
    const need = Math.max(0, Math.min(this.count - 1, idx));
    const want = this.us(need);
    const seekBack = !this.configured || this.needsKey || need < this.lastNeed - 1;
    const seekFar = need > this.decodedThrough + 90;
    this.lastNeed = need;
    if (seekBack || seekFar) await this.restart(this.keyBefore(need));

    // feed ahead so later frames are already decoded (this is the ring buffer)
    const stop = Math.min(this.count - 1, need + LOOKAHEAD);
    let fed = 0;
    while (this.decodedThrough < stop) {
      this.decodedThrough += 1;
      const i = this.decodedThrough;
      const start = this.info.offsets[i];
      const size = this.info.sizes[i];
      this.decoder.decode(new EncodedVideoChunk({
        type: this.info.sync[i] ? 'key' : 'delta',
        timestamp: this.us(i),
        data: this.bytes.subarray(start, start + size),
      }));
      fed += 1;
      if (this.decoder.decodeQueueSize > 24) await tick();
    }

    // wait for the decoder to hand back a frame at or after the one we need
    const t0 = performance.now();
    let flushed = false;
    while (performance.now() - t0 < 6000) {
      if (this.decodeError) throw new Error('video decode failed: ' + this.decodeError.message);
      if (this.maxCached() >= want) return;
      if (this.decoder.decodeQueueSize === 0) {
        await tick(3);
        if (this.maxCached() >= want) return;
        if (!flushed && this.decodedThrough >= this.count - 1) {
          // the tail of the stream lives in the decoder's reorder buffer
          try { await this.decoder.flush(); } catch (e) {}
          flushed = true;
          this.needsKey = true;
          if (this.maxCached() >= want) return;
        }
        if (this.frames.size) return; // nothing more is coming for this position
      }
      await tick(2);
    }
  }

  maxCached() {
    let m = -1;
    for (const ts of this.frames.keys()) if (ts > m) m = ts;
    return m;
  }

  indexFor(us) {
    if (!this.order) {
      const cts = this.info.cts, ts = this.ts;
      this.order = Array.from({ length: this.count }, (_, i) => ({ us: cts[i] / ts * 1e6, i }));
      this.order.sort((a, b) => a.us - b.us);
    }
    const o = this.order;
    let lo = 0, hi = o.length - 1, best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (o[mid].us <= us) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return o[best].i;
  }

  drawable(frame) {
    if (!frame) return null;
    if (!this.rotation) return frame;
    const swap = this.rotation === 90 || this.rotation === 270;
    const w = swap ? frame.displayHeight : frame.displayWidth;
    const h = swap ? frame.displayWidth : frame.displayHeight;
    if (!this.canvas || this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas = new OffscreenCanvas(w, h);
      this.cctx = this.canvas.getContext('2d');
    }
    const c = this.cctx;
    c.save();
    c.translate(w / 2, h / 2);
    c.rotate(this.rotation * Math.PI / 180);
    c.drawImage(frame, -frame.displayWidth / 2, -frame.displayHeight / 2);
    c.restore();
    return this.canvas;
  }

  async frameAt(seconds) {
    const us = Math.max(0, Math.round(seconds * 1e6));
    await this.ensure(this.indexFor(us));
    let bestTs = -1, best = null;
    for (const [t, f] of this.frames) {
      if (t <= us && t > bestTs) { bestTs = t; best = f; }
    }
    if (!best) {
      let minTs = Infinity;
      for (const [t, f] of this.frames) { if (t < minTs) { minTs = t; best = f; } }
      bestTs = minTs === Infinity ? -1 : minTs;
    }
    if (!best) return null;
    if (bestTs === this.cachedTs && this.cached) return this.cached;
    this.cachedTs = bestTs;
    this.cached = this.drawable(best);
    return this.cached;
  }

  close() {
    if (this.decoder) { try { this.decoder.close(); } catch (e) {} }
    for (const f of this.frames.values()) { try { f.close(); } catch (e) {} }
    this.frames.clear();
  }
}

/* ------------------------------------------------------------------ main */

const LOOKAHEAD = 10;
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 1));

async function run(msg) {
  const t0 = performance.now();
  const project = msg.project;
  const quality = msg.quality || 'high';
  const fps = msg.fps || project.settings.fps || 30;
  const W = Math.floor(project.settings.width / 2) * 2;
  const H = Math.floor(project.settings.height / 2) * 2;
  const SR = 48000;

  // font for Arabic text overlays
  if (msg.fontSrc && self.fonts) {
    try {
      const face = new FontFace('Cairo', msg.fontSrc);
      await face.load();
      self.fonts.add(face);
      await self.fonts.ready;
    } catch (e) { /* falls back to the system Arabic font */ }
  }

  const proj = structuredClone(project);
  proj.settings.width = W;
  proj.settings.height = H;

  const buffers = new Map();
  for (const a of msg.assets || []) buffers.set(a.id, a.buffer);

  const pool = {
    videos: new Map(),
    images: new Map(),
    buffers: new Map(),
    getBlob: () => null,
    url: () => '',
    async decode(id) {
      const key = String(id).startsWith('src:') ? String(id).slice(4) : id;
      if (this.buffers.has(key)) return this.buffers.get(key);
      const buf = buffers.get(key);
      if (!buf) return null;
      const ctx = new OfflineAudioContext(2, 1, SR);
      try {
        const decoded = await ctx.decodeAudioData(buf.slice(0));
        this.buffers.set(key, decoded);
        return decoded;
      } catch (e) {
        this.buffers.set(key, null);
        return null;
      }
    },
  };

  // images
  for (const a of msg.assets || []) {
    if (a.kind !== 'image') continue;
    try {
      const bmp = await createImageBitmap(new Blob([a.buffer], { type: a.mime || 'image/png' }));
      pool.images.set(a.id, bmp);
    } catch (e) { /* skip unreadable image */ }
  }

  // one decoder per video clip, so two clips of the same file can show different moments
  const sources = new Map();
  for (const clip of proj.clips) {
    if (clip.type !== 'video' || !clip.assetId) continue;
    const buf = buffers.get(clip.assetId);
    if (!buf) continue;
    const vid = 'src:' + clip.id;
    const src = new VideoSource(vid, buf);
    sources.set(vid, src);
    clip.assetId = vid;
  }

  const duration = endOf(proj);
  if (!(duration > 0.05)) throw new Error('empty timeline');

  // ---- video encoder config ----
  const bitrate = Math.round(W * H * fps * (EX.qs[quality] || 0.09));
  const vcfg = await EX.Xs(W, H, fps, bitrate);
  if (!vcfg) throw new Error('no supported video encoder (H.264/VP9) in this browser');

  // ---- audio (mixed on the page: Web Audio does not exist in workers) ----
  const audioIn = msg.audio && msg.audio.channels && msg.audio.channels.length ? msg.audio : null;
  let acfg = null;
  if (audioIn) acfg = await EX.Ks(SR, Math.min(2, audioIn.channels.length), quality === 'low' ? 96000 : 160000);

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: vcfg.muxerCodec, width: W, height: H, frameRate: fps },
    ...(acfg ? { audio: { codec: acfg.muxerCodec, sampleRate: SR, numberOfChannels: 2 } } : {}),
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  // ---- audio mix + encode (also in the worker) ----
  let audioUsed = null;
  if (acfg) {
    post('progress', { phase: 'audio', value: 0 });
    const mixed = {
      numberOfChannels: audioIn.channels.length,
      length: audioIn.length,
      sampleRate: audioIn.sampleRate,
      getChannelData: (i) => audioIn.channels[i],
    };
    await EX.Zs(muxer, mixed, acfg, audioIn.sampleRate, { get cancelled() { return cancelled; } },
      (v) => post('progress', { phase: 'audio', value: v }));
    audioUsed = acfg.label;
  }
  if (cancelled) throw new Error('cancelled');

  // ---- video render + encode ----
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: false });
  let encError = null;
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { encError = e; },
  });
  encoder.configure(vcfg.config);

  let tDecode = 0, tDraw = 0, tEncode = 0;
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const gop = Math.max(1, Math.round(fps * 2));
  const started = performance.now();

  for (let i = 0; i < totalFrames; i += 1) {
    if (cancelled) { try { encoder.close(); } catch (e) {} throw new Error('cancelled'); }
    if (encError) throw new Error('encode failed: ' + encError.message);
    const t = i / fps;

    const tA = performance.now();
    const visible = RC.Le(proj, t, {});
    for (const v of visible) {
      const c = v.clip;
      if (c.type !== 'video') continue;
      const src = sources.get(c.assetId);
      if (!src) continue;
      const st = RC.kt(c, t, v.frozen);
      const drawable = await src.frameAt(st);
      if (!drawable) continue;
      if (c.bgRemove) {
        const cut = await cutoutFor(c.assetId, drawable);
        if (cut) { pool.videos.set(c.assetId, cut); continue; }
      }
      pool.videos.set(c.assetId, drawable);
    }

    // a clip transition needs the frame before the cut as well
    const tx = RC.transitionAt ? RC.transitionAt(proj, t) : null;
    if (tx) {
      const tPrev = Math.max(tx.prev.start, tx.clip.start - 1 / 60);
      const visPrev = RC.Le(proj, tPrev, {});
      for (const v of visPrev) {
        const c = v.clip;
        if (c.type !== 'video') continue;
        const src = sources.get(c.assetId);
        if (!src) continue;
        const d = await src.frameAt(RC.kt(c, tPrev, v.frozen));
        if (d) pool.videos.set(c.assetId, d);
      }
    }

    const tB = performance.now();
    RC.Ge(ctx, proj, t, pool, { forExport: true });

    const tC = performance.now();
    const frame = new VideoFrame(canvas, {
      timestamp: Math.round(i * 1e6 / fps),
      duration: Math.round(1e6 / fps),
    });
    encoder.encode(frame, { keyFrame: i % gop === 0 });
    frame.close();
    if (encoder.encodeQueueSize > 6) await waitQueue(encoder);
    const tD = performance.now();
    tDecode += tB - tA; tDraw += tC - tB; tEncode += tD - tC;

    if (i % 2 === 0 || i === totalFrames - 1) {
      const per = (performance.now() - started) / (i + 1);
      post('progress', {
        phase: 'video', value: (i + 1) / totalFrames, frame: i + 1, totalFrames,
        eta: Math.max(0, per * (totalFrames - i - 1) / 1000),
      });
    }
  }

  try { await encoder.flush(); } catch (e) { if (encError) throw encError; }
  encoder.close();
  for (const s of sources.values()) s.close();

  post('progress', { phase: 'finalizing', value: 1 });
  muxer.finalize();
  const buffer = muxer.target.buffer;
  const elapsed = (performance.now() - t0) / 1000;
  post('done', {
    buffer,
    duration, width: W, height: H, fps, frames: totalFrames,
    videoCodec: vcfg.label,
    audioCodec: audioUsed,
    hasAudio: !!audioUsed,
    bytes: buffer.byteLength,
    elapsed,
    timing: { decode: Math.round(tDecode), draw: Math.round(tDraw), encode: Math.round(tEncode) },
    bgError: bgError ? String(bgError.message || bgError) : null,
  }, [buffer]);
}


/* background removal: one composed canvas per clip, reused every frame */
const cutBuffers = new Map();
const MATTE_STEP = 2;   // model every Nth frame, reuse the mask between (about 2x faster)
async function cutoutFor(assetId, drawable) {
  try {
    const w = drawable.displayWidth || drawable.width;
    const h = drawable.displayHeight || drawable.height;
    if (!w || !h) return null;
    let b = cutBuffers.get(assetId);
    if (!b || b.src.width !== w || b.src.height !== h) {
      b = { src: new OffscreenCanvas(w, h), out: new OffscreenCanvas(w, h) };
      cutBuffers.set(assetId, b);
    }
    const sctx = b.src.getContext('2d');
    sctx.clearRect(0, 0, w, h);
    sctx.drawImage(drawable, 0, 0, w, h);
    b.tick = (b.tick || 0) + 1;
    if (!b.last || b.tick - b.last >= MATTE_STEP) {
      await cutout(b.src, b.out);
      b.last = b.tick;
    }
    return b.out;
  } catch (e) {
    bgError = e;
    return null;
  }
}
let bgError = null;

function waitQueue(encoder) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; encoder.removeEventListener('dequeue', finish); resolve(); } };
    encoder.addEventListener('dequeue', finish);
    setTimeout(finish, 300);
  });
}

function endOf(project) {
  let end = 0;
  for (const c of project.clips) end = Math.max(end, RC.R(c));
  return end;
}
