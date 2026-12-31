/* Bebo Cut: chroma key.
   The editor composites on a 2D canvas, so a real shader needs its own GL surface:
   each keyed frame is drawn through this shader into an offscreen canvas, and the
   renderer then draws that canvas in place of the raw video frame. The preview and the
   export worker both call BeboChroma.key(), so they cannot drift apart. */
(function (global) {
  'use strict';

  var VS = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main(){',
    '  vUv = vec2((aPos.x + 1.0) * 0.5, 1.0 - (aPos.y + 1.0) * 0.5);',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  var FS = [
    'precision mediump float;',
    'varying vec2 vUv;',
    'uniform sampler2D uTex;',
    'uniform vec3 uKey;',
    'uniform float uStrength;',
    'uniform float uSoftness;',
    'uniform float uSpill;',
    'vec3 toHsv(vec3 c){',
    '  vec4 K = vec4(0.0, -1.0/3.0, 2.0/3.0, -1.0);',
    '  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));',
    '  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));',
    '  float d = q.x - min(q.w, q.y);',
    '  float e = 1.0e-10;',
    '  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);',
    '}',
    'void main(){',
    '  vec4 tex = texture2D(uTex, vUv);',
    '  vec3 hsv = toHsv(tex.rgb);',
    '  vec3 keyHsv = toHsv(uKey);',
    '  float dh = abs(hsv.x - keyHsv.x);',
    '  dh = min(dh, 1.0 - dh);',
    '  float tol = mix(0.015, 0.26, uStrength);',
    '  float soft = mix(0.005, 0.18, uSoftness);',
    '  float hueKeep = smoothstep(tol, tol + soft, dh);',
    '  float satFloor = keyHsv.y * 0.45;',
    '  float satKeep = smoothstep(satFloor * 0.6, satFloor * 0.6 + 0.12, hsv.y);',
    '  float keep = max(hueKeep, 1.0 - satKeep);',
    '  float spill = (1.0 - hueKeep) * uSpill;',
    '  vec3 rgb = tex.rgb;',
    '  float cap = max(rgb.r, rgb.b);',
    '  rgb = mix(rgb, vec3(rgb.r, min(rgb.g, cap), rgb.b), spill);',
    '  gl_FragColor = vec4(rgb * (tex.a * keep), tex.a * keep);',
    '}'
  ].join('\n');

  function hexToRgb(hex) {
    var h = (hex || '#00ff00').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16) / 255 || 0, parseInt(h.slice(2, 4), 16) / 255 || 0, parseInt(h.slice(4, 6), 16) / 255 || 0];
  }

  var surface = null;

  function makeSurface(w, h) {
    var canvas;
    if (typeof OffscreenCanvas !== 'undefined') canvas = new OffscreenCanvas(w, h);
    else { canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; }
    var gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    function compile(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
      return s;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return {
      canvas: canvas,
      gl: gl,
      prog: prog,
      tex: tex,
      uKey: gl.getUniformLocation(prog, 'uKey'),
      uStrength: gl.getUniformLocation(prog, 'uStrength'),
      uSoftness: gl.getUniformLocation(prog, 'uSoftness'),
      uSpill: gl.getUniformLocation(prog, 'uSpill')
    };
  }


  /* Upload one frame to the keyer's texture. Decoder VideoFrames (NV12/I420) can be
     refused by texImage2D even though a canvas-backed VideoFrame is fine, so a refused
     frame is re-drawn into a 2D canvas and uploaded from there. */
  var scratch = null;

  function scratchCanvas(w, h) {
    if (!scratch || scratch.width !== w || scratch.height !== h) {
      scratch = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : (function () {
        var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
      })();
    }
    return scratch;
  }

  function upload(gl, source, w, h) {
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      return true;
    } catch (e) { /* fall through to the 2D copy */ }
    try {
      var c = scratchCanvas(w, h);
      var g = c.getContext('2d');
      g.clearRect(0, 0, w, h);
      g.drawImage(source, 0, 0, w, h);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
      return true;
    } catch (e2) {
      return false;
    }
  }

  /* Draw one video frame through the keyer. Returns a canvas holding the keyed frame,
     or null when WebGL is unavailable so the caller can fall back to the raw frame. */
  function key(source, params) {
    var w = source.videoWidth || source.naturalWidth || source.displayWidth || source.codedWidth || source.width;
    var h = source.videoHeight || source.naturalHeight || source.displayHeight || source.codedHeight || source.height;
    if (!w || !h) return null;
    var maxSide = 1920;
    var scale = Math.min(1, maxSide / Math.max(w, h));
    var tw = Math.max(1, Math.round(w * scale));
    var th = Math.max(1, Math.round(h * scale));
    if (!surface || surface.canvas.width !== tw || surface.canvas.height !== th) {
      surface = makeSurface(tw, th);
      if (!surface) return null;
    }
    var gl = surface.gl;
    var p = params || {};
    var rgb = hexToRgb(p.color || '#00ff00');
    gl.viewport(0, 0, tw, th);
    gl.bindTexture(gl.TEXTURE_2D, surface.tex);
    if (!upload(gl, source, tw, th)) return null;
    gl.uniform3f(surface.uKey, rgb[0], rgb[1], rgb[2]);
    gl.uniform1f(surface.uStrength, Math.min(1, Math.max(0, p.strength == null ? 0.5 : p.strength)));
    gl.uniform1f(surface.uSoftness, Math.min(1, Math.max(0, p.softness == null ? 0.25 : p.softness)));
    gl.uniform1f(surface.uSpill, Math.min(1, Math.max(0, p.spill == null ? 0.6 : p.spill)));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return surface.canvas;
  }

  function enabled(clip) {
    return !!(clip && clip.chroma && clip.chroma.on);
  }

  global.BeboChroma = { key: key, enabled: enabled, hexToRgb: hexToRgb };
})(typeof self !== 'undefined' ? self : this);
