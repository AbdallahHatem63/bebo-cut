/* Bebo Cut — background removal for the export worker.
   MODNet (6 MB quantized ONNX) runs on onnxruntime-web inside the worker; the alpha matte is
   applied to a per-clip canvas before the compositor draws it, so filters, opacity and
   transforms keep working exactly as they do for a normal clip. */
const ORT_URL = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.0/dist/ort.wasm.min.mjs';
const MODEL_URL = 'https://huggingface.co/Xenova/modnet/resolve/main/onnx/model_quantized.onnx';
const MASK_W = 512;

let ortMod = null;
let sessionPromise = null;

async function loadOrt() {
  if (!ortMod) {
    ortMod = await import(ORT_URL);
    try {
      ortMod.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.0/dist/';
      ortMod.env.wasm.numThreads = 1;
      ortMod.env.wasm.simd = true;
    } catch (e) {}
  }
  return ortMod;
}

export function getSession() {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await loadOrt();
      return await ort.InferenceSession.create(MODEL_URL, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
    })();
  }
  return sessionPromise;
}

/* canvas: the source frame at whatever size; returns { alpha: Float32Array(mw*mh), w, h } */
export async function matte(canvas, outW, outH) {
  const ort = await loadOrt();
  const session = await getSession();
  // MODNet downsamples by 32, so both sides must be multiples of 32
  const mw = MASK_W;
  const mh = Math.max(64, Math.round(MASK_W * (canvas.height / canvas.width) / 32) * 32);

  const small = new OffscreenCanvas(mw, mh);
  const sctx = small.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(canvas, 0, 0, mw, mh);
  const px = sctx.getImageData(0, 0, mw, mh).data;

  const input = new Float32Array(3 * mw * mh);
  const plane = mw * mh;
  for (let i = 0; i < plane; i += 1) {
    input[i] = (px[i * 4] / 255 - 0.5) / 0.5;
    input[plane + i] = (px[i * 4 + 1] / 255 - 0.5) / 0.5;
    input[plane * 2 + i] = (px[i * 4 + 2] / 255 - 0.5) / 0.5;
  }

  const feeds = {};
  const name = session.inputNames[0];
  feeds[name] = new ort.Tensor('float32', input, [1, 3, mh, mw]);
  const out = await session.run(feeds);
  const key = session.outputNames[0];
  const data = out[key].data;
  return { alpha: data, w: mw, h: mh };
}

/* compose frame + matte into `target` (an OffscreenCanvas at the frame's size) */
export async function cutout(source, target) {
  const tctx = target.getContext('2d');
  tctx.clearRect(0, 0, target.width, target.height);
  tctx.drawImage(source, 0, 0, target.width, target.height);
  const m = await matte(source, target.width, target.height);
  const mask = new OffscreenCanvas(m.w, m.h);
  const mctx = mask.getContext('2d');
  const img = mctx.createImageData(m.w, m.h);
  for (let i = 0; i < m.w * m.h; i += 1) {
    const a = Math.max(0, Math.min(1, m.alpha[i]));
    img.data[i * 4] = 255;
    img.data[i * 4 + 1] = 255;
    img.data[i * 4 + 2] = 255;
    img.data[i * 4 + 3] = Math.round(a * 255);
  }
  mctx.putImageData(img, 0, 0);
  tctx.globalCompositeOperation = 'destination-in';
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'high';
  tctx.drawImage(mask, 0, 0, target.width, target.height);
  tctx.globalCompositeOperation = 'source-over';
  return target;
}
