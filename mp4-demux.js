/* Minimal MP4 (ISO BMFF) demuxer: reads the sample tables of the first video track.
   Enough to feed WebCodecs VideoDecoder: codec string, avcC/hvcC/vpcC description,
   per-sample byte ranges, decode/composition timestamps, keyframe flags and rotation.
   Fragmented MP4 (moof) is not supported; parse() returns {error} for it. */
(function (G) {
  'use strict';
  function u32(d, o) { return ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0; }
  function i32(d, o) { return (d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]; }
  function u16(d, o) { return ((d[o] << 8) | d[o + 1]) >>> 0; }
  function u64(d, o) { return u32(d, o) * 4294967296 + u32(d, o + 4); }
  function ftype(d, o) { return String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]); }

  function children(d, start, end) {
    var out = [], p = start;
    while (p + 8 <= end) {
      var size = u32(d, p), type = ftype(d, p + 4), head = 8;
      if (size === 1) { size = u64(d, p + 8); head = 16; }
      else if (size === 0) { size = end - p; }
      if (size < head || p + size > end) break;
      out.push({ type: type, start: p, data: p + head, end: p + size });
      p += size;
    }
    return out;
  }
  function find(kids, type) { for (var i = 0; i < kids.length; i++) if (kids[i].type === type) return kids[i]; return null; }
  function all(kids, type) { return kids.filter(function (k) { return k.type === type; }); }

  function parseStbl(d, b) {
    var kids = children(d, b.data, b.end);
    var out = {};
    var stsd = find(kids, 'stsd');
    var stsz = find(kids, 'stsz');
    var stts = find(kids, 'stts');
    var stsc = find(kids, 'stsc');
    var stco = find(kids, 'stco') || find(kids, 'co64');
    var ctts = find(kids, 'ctts');
    var stss = find(kids, 'stss');
    if (!stsd || !stsz || !stts || !stsc || !stco) return null;

    // --- sample description (first entry only) ---
    var p = stsd.data + 8; // version/flags + entry_count
    var entrySize = u32(d, p);
    var format = ftype(d, p + 4);
    var entryStart = p, entryEnd = p + entrySize;
    var width = 0, height = 0, description = null, codec = null;
    if (format === 'avc1' || format === 'avc3' || format === 'hvc1' || format === 'hev1' || format === 'vp09' || format === 'av01') {
      width = u16(d, entryStart + 8 + 24);
      height = u16(d, entryStart + 8 + 26);
      var kids2 = children(d, entryStart + 8 + 78, entryEnd);
      var cfg = find(kids2, 'avcC') || find(kids2, 'hvcC') || find(kids2, 'vpcC') || find(kids2, 'av1C');
      if (cfg) description = d.subarray(cfg.data, cfg.end);
      if (format === 'avc1' || format === 'avc3') {
        if (!description || description.length < 4) return null;
        codec = 'avc1.' + [description[1], description[2], description[3]].map(function (x) {
          return ('0' + x.toString(16)).slice(-2);
        }).join('');
      } else if (format === 'hvc1' || format === 'hev1') {
        codec = format; // refined by the worker from the description
      } else if (format === 'vp09') {
        codec = 'vp09.00.10.08';
      } else {
        codec = 'av01.0.04M.08';
      }
    } else {
      return null; // audio or unknown: not needed for the video pipeline
    }

    // --- sizes ---
    var sampleSize = u32(d, stsz.data + 4), count = u32(d, stsz.data + 8);
    var sizes = new Uint32Array(count);
    if (sampleSize) { sizes.fill(sampleSize); }
    else { for (var i = 0; i < count; i++) sizes[i] = u32(d, stsz.data + 12 + i * 4); }

    // --- timing ---
    var nStts = u32(d, stts.data + 4), q = stts.data + 8;
    var durs = new Uint32Array(count), s = 0;
    for (var e = 0; e < nStts; e++) {
      var c = u32(d, q), delta = u32(d, q + 4); q += 8;
      for (var k = 0; k < c && s < count; k++) durs[s++] = delta;
    }
    var dts = new Float64Array(count), acc = 0;
    for (var i2 = 0; i2 < count; i2++) { dts[i2] = acc; acc += durs[i2]; }

    var cts = dts;
    if (ctts) {
      var v1 = d[ctts.data] === 1;
      var nC = u32(d, ctts.data + 4), r = ctts.data + 8, idx = 0;
      cts = new Float64Array(count);
      for (var c2 = 0; c2 < nC; c2++) {
        var cnt = u32(d, r), off = v1 ? i32(d, r + 4) : u32(d, r + 4); r += 8;
        for (var k2 = 0; k2 < cnt && idx < count; k2++) cts[idx] = dts[idx] + off, idx++;
      }
      while (idx < count) { cts[idx] = dts[idx]; idx++; }
    }

    // --- keyframes ---
    var sync = new Uint8Array(count).fill(1);
    if (stss) {
      sync.fill(0);
      var nS = u32(d, stss.data + 4);
      for (var s2 = 0; s2 < nS; s2++) { var n = u32(d, stss.data + 8 + s2 * 4); if (n >= 1 && n <= count) sync[n - 1] = 1; }
    }

    // --- chunk offsets -> sample byte ranges ---
    var nSc = u32(d, stsc.data + 4), runs = [], o = stsc.data + 8;
    for (var r2 = 0; r2 < nSc; r2++) { runs.push({ first: u32(d, o), spc: u32(d, o + 4) }); o += 12; }
    var nCh = u32(d, stco.data + 4), chunkOff = new Float64Array(nCh);
    var wide = stco.type === 'co64';
    for (var c3 = 0; c3 < nCh; c3++) chunkOff[c3] = wide ? u64(d, stco.data + 8 + c3 * 8) : u32(d, stco.data + 8 + c3 * 4);

    var offsets = new Float64Array(count), si = 0;
    for (var ri = 0; ri < runs.length && si < count; ri++) {
      var lastChunk = ri + 1 < runs.length ? runs[ri + 1].first - 1 : nCh;
      for (var ch = runs[ri].first; ch <= lastChunk && si < count; ch++) {
        var off2 = chunkOff[ch - 1];
        for (var j = 0; j < runs[ri].spc && si < count; j++) { offsets[si] = off2; off2 += sizes[si]; si++; }
      }
    }
    return { codec: codec, description: description, width: width, height: height, count: count,
      sizes: sizes, offsets: offsets, dts: dts, cts: cts, sync: sync };
  }

  function parse(buffer) {
    var d = new Uint8Array(buffer);
    var top = children(d, 0, d.length);
    var moov = find(top, 'moov');
    if (!moov) return { error: 'no moov box (not a complete MP4)' };
    var moovKids = children(d, moov.data, moov.end);
    if (find(moovKids, 'mvex')) return { error: 'fragmented MP4 is not supported' };
    var traks = all(moovKids, 'trak');
    for (var i = 0; i < traks.length; i++) {
      var t = traks[i];
      var kids = children(d, t.data, t.end);
      var tkhd = find(kids, 'tkhd'), mdia = find(kids, 'mdia');
      if (!tkhd || !mdia) continue;
      var mdiaKids = children(d, mdia.data, mdia.end);
      var hdlr = find(mdiaKids, 'hdlr');
      if (!hdlr || ftype(d, hdlr.data + 8) !== 'vide') continue;
      var mdhd = find(mdiaKids, 'mdhd');
      var minf = find(mdiaKids, 'minf');
      if (!mdhd || !minf) continue;
      var timescale = d[mdhd.data] === 1 ? u32(d, mdhd.data + 20) : u32(d, mdhd.data + 12);
      var stbl = find(children(d, minf.data, minf.end), 'stbl');
      if (!stbl) continue;
      var info = parseStbl(d, stbl);
      if (!info) continue;
      // rotation from the tkhd matrix
      var m0 = tkhd.data + 40;
      var a = i32(d, m0) / 65536, b = i32(d, m0 + 4) / 65536;
      var rot = Math.round(Math.atan2(b, a) * 180 / Math.PI);
      if (rot < 0) rot += 360;
      info.rotation = (rot === 90 || rot === 180 || rot === 270) ? rot : 0;
      info.timescale = timescale || 90000;
      if (!info.width || !info.height) {
        info.width = u32(d, tkhd.data + 76) / 65536;
        info.height = u32(d, tkhd.data + 80) / 65536;
      }
      return info;
    }
    return { error: 'no video track found' };
  }

  G.BeboDemux = { parse: parse };
})(typeof self !== 'undefined' ? self : globalThis);
