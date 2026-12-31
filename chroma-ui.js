/* Bebo Cut: chroma key controls.
   Adds a per-clip section to the inspector for video clips. The values live on clip.chroma
   and are read by BeboChroma.key() in both the preview and the export worker. */
(function (global) {
  'use strict';

  function T(ar, en) {
    var lang = (document.documentElement.lang || 'ar').toLowerCase();
    return lang === 'en' ? en : ar;
  }

  function selectedVideoClip() {
    var bebo = global.__bebo;
    if (!bebo || !bebo.project || !bebo.selection) return null;
    var clip = bebo.project.clips.find(function (c) { return c.id === bebo.selection; });
    return clip && clip.type === 'video' ? clip : null;
  }

  function ensure(clip) {
    if (!clip.chroma) {
      clip.chroma = { on: false, color: '#00ff00', strength: 0.5, softness: 0.25, spill: 0.6 };
    }
    return clip.chroma;
  }

  function apply(clip) {
    var bebo = global.__bebo;
    if (bebo && bebo.commit) bebo.commit('chroma');
    var player = bebo && bebo.player && bebo.player();
    if (player && player.render) player.render(player.time);
  }

  function row(label, input) {
    var wrap = document.createElement('label');
    wrap.className = 'inline-field chroma-row';
    var span = document.createElement('span');
    span.textContent = label;
    wrap.appendChild(span);
    wrap.appendChild(input);
    return wrap;
  }

  function build(clip) {
    var c = ensure(clip);
    var box = document.createElement('div');
    box.id = 'chromaBox';
    box.className = 'insp-group chroma-box';
    box.style.cssText = 'margin-top:10px;padding-top:10px;border-top:1px solid var(--line)';

    var head = document.createElement('label');
    head.className = 'chk';
    var toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = !!c.on;
    var headText = document.createElement('span');
    headText.textContent = T('مفتاح اللون (جرين سكريم)', 'Chroma key (green screen)');
    head.appendChild(toggle);
    head.appendChild(headText);
    box.appendChild(head);

    var color = document.createElement('input');
    color.type = 'color';
    color.value = c.color || '#00ff00';
    color.style.cssText = 'width:52px;height:34px;padding:2px;background:var(--bg-deep);border:1px solid var(--line);border-radius:8px';

    function slider(key, label, min, max, step) {
      var input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(c[key]);
      input.oninput = function () {
        c[key] = Number(input.value);
        apply(clip);
      };
      return row(label, input);
    }

    toggle.onchange = function () {
      c.on = toggle.checked;
      apply(clip);
      render(true);
    };
    color.oninput = function () {
      c.color = color.value;
      apply(clip);
    };

    box.appendChild(row(T('لون الخلفية', 'Key colour'), color));
    box.appendChild(slider('strength', T('قوة الإزالة', 'Strength'), 0, 1, 0.01));
    box.appendChild(slider('softness', T('نعومة الحافة', 'Edge softness'), 0, 1, 0.01));
    box.appendChild(slider('spill', T('إزالة الانعكاس', 'Spill suppression'), 0, 1, 0.01));

    if (!c.on) {
      box.querySelectorAll('input[type=range],input[type=color]').forEach(function (el) { el.disabled = true; });
    }
    return box;
  }

  var rendering = false;

  function render(force) {
    if (rendering) return;
    var host = document.getElementById('inspector');
    if (!host) return;
    var clip = selectedVideoClip();
    var existing = document.getElementById('chromaBox');
    if (!clip) {
      if (existing) existing.remove();
      return;
    }
    if (existing && !force) return;
    rendering = true;
    if (existing) existing.remove();
    host.appendChild(build(clip));
    rendering = false;
  }

  function start() {
    var host = document.getElementById('inspector');
    if (!host) { setTimeout(start, 400); return; }
    var obs = new MutationObserver(function () { render(false); });
    obs.observe(host, { childList: true });
    document.addEventListener('langchange', function () { render(true); });
    setInterval(function () { render(false); }, 1200);
    render(true);
  }

  global.BeboChromaUI = { start: start, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof self !== 'undefined' ? self : this);
