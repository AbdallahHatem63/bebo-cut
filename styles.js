/* Bebo Cut: ready-made caption and text styles.
   A preset is a named bundle of the properties a text or caption clip already understands
   (colour, highlight, background, stroke, animation, size, position), so applying one is a
   real edit on the clip and saves, undoes and exports like any other change. */
(function (global) {
  'use strict';

  var PRESETS = [
    { id: 'plain', ar: 'أبيض بسيط', en: 'Plain white', set: { color: '#FFFFFF', highlight: '#FFFFFF', bg: false, stroke: false, anim: 'none', fontSize: 54, y: 0.86 } },
    { id: 'karaoke', ar: 'كاريوكي أخضر', en: 'Green karaoke', set: { color: '#FFFFFF', highlight: '#3ECF8E', bg: false, stroke: true, anim: 'none', fontSize: 54, y: 0.86 } },
    { id: 'box', ar: 'صندوق أسود', en: 'Black box', set: { color: '#FFFFFF', highlight: '#3ECF8E', bg: true, bgColor: '#000000', stroke: false, anim: 'none', fontSize: 54, y: 0.86 } },
    { id: 'yellow', ar: 'أصفر بارز', en: 'Bold yellow', set: { color: '#FFD400', highlight: '#FFFFFF', bg: false, stroke: true, anim: 'none', fontSize: 58, y: 0.84 } },
    { id: 'red', ar: 'أحمر جريء', en: 'Bold red', set: { color: '#FFFFFF', highlight: '#FFE066', bg: true, bgColor: '#C81E1E', stroke: false, anim: 'none', fontSize: 58, y: 0.84 } },
    { id: 'soft', ar: 'ظل ناعم', en: 'Soft shadow', set: { color: '#FFFFFF', highlight: '#9BE7C4', bg: false, stroke: false, anim: 'fade', fontSize: 52, y: 0.8 } },
    { id: 'pop', ar: 'نبض', en: 'Pop', set: { color: '#FFFFFF', highlight: '#3ECF8E', bg: false, stroke: true, anim: 'pop', fontSize: 58, y: 0.8 } },
    { id: 'rise', ar: 'من الأسفل', en: 'Slide up', set: { color: '#FFFFFF', highlight: '#3ECF8E', bg: true, bgColor: '#0B0F12', stroke: false, anim: 'slideUp', fontSize: 54, y: 0.82 } }
  ];

  function T(ar, en) {
    return (document.documentElement.lang || 'ar').toLowerCase() === 'en' ? en : ar;
  }

  function clipById(id) {
    var bebo = global.__bebo;
    if (!bebo || !bebo.project || !id) return null;
    var clip = bebo.project.clips.find(function (c) { return c.id === id; });
    return clip && clip.type === 'text' ? clip : null;
  }

  function selectedTextClip() {
    var bebo = global.__bebo;
    if (!bebo || !bebo.selection) return null;
    return clipById(bebo.selection);
  }

  function applyTo(clip, preset) {
    Object.keys(preset.set).forEach(function (k) { clip[k] = preset.set[k]; });
  }

  function redraw() {
    var bebo = global.__bebo;
    if (bebo && bebo.commit) bebo.commit('text-style');
    var player = bebo && bebo.player && bebo.player();
    if (player && player.render) player.render(player.time);
  }

  function build(clipId) {
    var box = document.createElement('div');
    box.id = 'styleBox';
    box.dataset.clip = clipId;
    box.className = 'insp-group';
    box.style.cssText = 'margin-top:10px;padding-top:10px;border-top:1px solid var(--line)';

    var title = document.createElement('div');
    title.className = 'field-label';
    title.textContent = T('أنماط جاهزة', 'Ready-made styles');
    box.appendChild(title);

    var grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px';
    PRESETS.forEach(function (preset) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn small';
      b.textContent = T(preset.ar, preset.en);
      b.style.cssText = 'justify-content:flex-start;background:' + (preset.set.bg ? preset.set.bgColor : 'var(--panel-2)') + ';color:' + preset.set.color + ';border-color:var(--line)';
      b.onclick = function () {
        var clip = clipById(clipId);
        if (!clip) return;
        applyTo(clip, preset);
        redraw();
      };
      grid.appendChild(b);
    });
    box.appendChild(grid);

    var first = clipById(clipId);
    if (first && first.words && first.words.length) {
      var all = document.createElement('button');
      all.type = 'button';
      all.className = 'btn small ghost';
      all.style.cssText = 'margin-top:8px;width:100%';
      all.textContent = T('طبّق على كل الكابشن', 'Apply to every caption');
      all.onclick = function () {
        var clip = clipById(clipId);
        if (!clip) return;
        var last = null;
        global.__bebo.project.clips.forEach(function (c) {
          if (c.type === 'text' && c.words && c.words.length) {
            ['color', 'highlight', 'bg', 'bgColor', 'stroke', 'anim', 'fontSize', 'y'].forEach(function (k) {
              if (clip[k] !== undefined) c[k] = clip[k];
            });
            last = c;
          }
        });
        redraw();
      };
      box.appendChild(all);
    }
    return box;
  }


  function ensureCss() {
    if (document.getElementById('styleBoxCss')) return;
    var st = document.createElement('style');
    st.id = 'styleBoxCss';
    st.textContent = '@media (max-width:1000px){#styleBox button{min-height:42px;font-size:14px}#styleBox>div:first-child{margin-bottom:2px}}';
    document.head.appendChild(st);
  }

  var rendering = false;

  function render(force) {
    if (rendering) return;
    var host = document.getElementById('inspector');
    if (!host) return;
    var clip = selectedTextClip();
    var existing = document.getElementById('styleBox');
    if (!clip) { if (existing) existing.remove(); return; }
    if (existing && !force && existing.dataset.clip === clip.id) return;
    rendering = true;
    if (existing) existing.remove();
    host.appendChild(build(clip.id));
    rendering = false;
  }

  function start() {
    ensureCss();
    if (!document.getElementById('inspector')) { setTimeout(start, 400); return; }
    new MutationObserver(function () { render(false); }).observe(document.getElementById('inspector'), { childList: true });
    document.addEventListener('langchange', function () { render(true); });
    setInterval(function () { render(false); }, 1200);
    render(true);
  }

  global.BeboStyles = { start: start, presets: PRESETS };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof self !== 'undefined' ? self : this);
