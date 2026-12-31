/* Bebo Cut: the transition control the inspector already had, plus a way to see it.
   The select and the duration slider were in the inspector from the start, but nothing drew
   the effect until the compositor learned to blend the frame before the cut with the frame
   after it. This adds a play-through preview next to the control so the choice can be judged
   instead of guessed. */
(function (global) {
  'use strict';

  var NAMES = {
    dissolve: { ar: 'تلاشي متقاطع', en: 'Cross dissolve' },
    slide: { ar: 'انزلاق', en: 'Slide' },
    zoom: { ar: 'تكبير', en: 'Zoom' }
  };

  function T(ar, en) {
    return (document.documentElement.lang || 'ar').toLowerCase() === 'en' ? en : ar;
  }

  function bebo() { return global.__bebo; }

  function len(c) {
    var R = global.BeboRender;
    if (R && R.W) return R.W(c);
    return Math.max(0.05, (c.out - c.in) / (c.speed || 1));
  }

  function selection() {
    var b = bebo();
    if (!b || !b.project || !b.selection) return null;
    return b.project.clips.find(function (c) { return c.id === b.selection; }) || null;
  }

  function previousOf(project, clip) {
    var prev = null;
    project.clips.forEach(function (o) {
      if (o.id === clip.id || o.trackId !== clip.trackId || o.type === 'audio') return;
      var end = o.start + len(o);
      if (end <= clip.start + 0.02 && (!prev || end > prev.start + len(prev))) prev = o;
    });
    return prev;
  }

  function playPreview(clip, prev, dur) {
    var b = bebo();
    var pl = b && b.player && b.player();
    if (!pl || !pl.seek) return;
    var from = Math.max(prev.start, clip.start - Math.min(0.9, len(prev) * 0.5));
    var to = clip.start + dur + 0.35;
    pl.seek(from);
    var play = document.getElementById('btnPlay');
    if (play && play.getAttribute('data-playing') !== 'true') play.click();
    clearTimeout(playPreview.timer);
    playPreview.timer = setTimeout(function () {
      var p2 = document.getElementById('btnPlay');
      var cur = bebo() && bebo().player && bebo().player();
      if (p2 && cur && cur.time > to - 0.15) p2.click();
    }, Math.round((to - from) * 1000) + 120);
  }

  function build(clip, prev, dur) {
    var box = document.createElement('div');
    box.id = 'transitionPreview';
    box.dataset.clip = clip.id;
    box.style.cssText = 'margin-top:8px;display:flex;gap:6px;align-items:center';

    var label = document.createElement('span');
    label.style.cssText = 'font-size:11.5px;color:var(--muted);flex:1';
    var name = NAMES[clip.transition.type];
    label.textContent = T('بين ' + (prev.type === 'video' ? 'المقطعين' : 'العنصرين') + ' — ' + (name ? name.ar : clip.transition.type),
                          'Between the two clips — ' + (name ? name.en : clip.transition.type));
    box.appendChild(label);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn small ghost';
    btn.textContent = T('معاينة', 'Preview');
    btn.onclick = function () { playPreview(clip, prev, dur); };
    box.appendChild(btn);
    return box;
  }

  var busy = false;

  function render() {
    if (busy) return;
    var host = document.getElementById('inspector');
    if (!host) return;
    var existing = document.getElementById('transitionPreview');
    var b = bebo();
    var clip = selection();
    var tr = clip && clip.transition;
    var prev = clip && b && b.project ? previousOf(b.project, clip) : null;
    var dur = tr ? Math.min(tr.dur || 0.6, len(clip), prev ? len(prev) : 99) : 0;
    var want = !!(clip && tr && tr.type && tr.type !== 'none' && prev && dur > 0.05);
    if (!want) { if (existing) existing.remove(); return; }
    if (existing && existing.dataset.clip === clip.id && existing.dataset.type === tr.type && existing.dataset.dur === String(dur)) return;
    busy = true;
    if (existing) existing.remove();
    host.appendChild(build(clip, prev, dur));
    busy = false;
  }

  function start() {
    if (!document.getElementById('inspector')) { setTimeout(start, 400); return; }
    new MutationObserver(render).observe(document.getElementById('inspector'), { childList: true });
    setInterval(render, 1200);
    render();
  }

  global.BeboTransitionUI = { start: start, previousOf: previousOf };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof self !== 'undefined' ? self : this);
