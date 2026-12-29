/* Bebo Cut — transcript panel: read the recognised words, fix them, and cut the video by text.
   Words come from the caption clips the ASR step created; a word's ✕ cuts that word out of the
   linked video with a ripple, so the edit follows the corrected transcript. */
(function () {
  'use strict';
  var AR = function () { return document.documentElement.lang === 'ar'; };
  var T = function (ar, en) { return AR() ? ar : en; };

  function captionClips(project) {
    if (!project || !project.clips) return [];
    return project.clips.filter(function (c) { return c.words && c.words.length; })
      .sort(function (a, b) { return a.start - b.start; });
  }

  function totalWords(project) {
    return captionClips(project).reduce(function (n, c) { return n + c.words.length; }, 0);
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function mount() {
    var modal = document.getElementById('captionModal');
    if (!modal || document.getElementById('trPanel')) return;
    var card = modal.querySelector('.modal-card') || modal;
    var panel = el('div', 'tr-panel');
    panel.id = 'trPanel';
    var head = el('div', 'tr-head');
    var title = el('div', 'tr-title');
    title.id = 'trTitle';
    var tools = el('div', 'tr-tools');
    var refresh = el('button', 'btn small ghost', T('تحديث النص', 'Refresh'));
    refresh.id = 'trRefresh';
    var hint = el('div', 'tr-hint');
    hint.id = 'trHint';
    tools.append(refresh);
    head.append(title, tools);
    var body = el('div', 'tr-body');
    body.id = 'trBody';
    panel.append(head, hint, body);
    var anchor = document.getElementById('capResult');
    if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(panel, anchor.nextSibling);
    else card.appendChild(panel);
    refresh.onclick = function () { render(); };
    render();
  }

  function render() {
    var bebo = window.__bebo;
    var panel = document.getElementById('trPanel');
    if (!bebo || !panel) return;
    var project = bebo.project;
    if (!project) return;
    var clips = captionClips(project);
    var body = document.getElementById('trBody');
    var title = document.getElementById('trTitle');
    var hint = document.getElementById('trHint');
    body.replaceChildren();
    var n = totalWords(project);
    title.textContent = n
      ? T(n + ' كلمة — اضغط على الكلمة للانتقال، و✕ لحذفها من الفيديو', n + ' words — click to seek, ✕ to cut')
      : T('لا يوجد نص بعد. ولّد الكابشن أولًا.', 'No transcript yet. Generate captions first.');
    hint.textContent = n
      ? T('التوقيتات من النموذج. صحّح أي كلمة غلط بالضغط عليها مرتين، والقص بيتبع تصحيحك.',
          'Timings come from the model. Double-click a word to fix it; cuts follow your correction.')
      : '';

    clips.forEach(function (clip) {
      var line = el('div', 'tr-line');
      clip.words.forEach(function (w, i) {
        var chip = el('span', 'tr-word');
        chip.dataset.clip = clip.id;
        chip.dataset.index = String(i);
        var txt = el('span', 'tr-w', w.w);
        var cut = el('button', 'tr-cut', '✕');
        cut.title = T('احذف الكلمة واقصص الفيديو', 'Cut this word out of the video');
        cut.onclick = function (ev) {
          ev.stopPropagation();
          cutWord(clip.id, i);
        };
        chip.append(txt, cut);
        chip.onclick = function () {
          var p = bebo.player();
          if (p) p.seek(Math.max(0, w.start));
        };
        txt.ondblclick = function (ev) {
          ev.stopPropagation();
          editWord(clip.id, i, txt);
        };
        line.appendChild(chip);
      });
      body.appendChild(line);
    });
  }

  function editWord(clipId, index, span) {
    var bebo = window.__bebo;
    var clip = bebo.project.clips.find(function (c) { return c.id === clipId; });
    if (!clip || !clip.words[index]) return;
    var input = document.createElement('input');
    input.className = 'tr-edit';
    input.value = clip.words[index].w;
    input.setAttribute('dir', 'rtl');
    span.replaceWith(input);
    input.focus();
    input.select();
    var done = function (commit) {
      if (commit) {
        var v = input.value.trim();
        if (v) {
          clip.words[index].w = v;
          clip.text = clip.words.map(function (x) { return x.w; }).join(' ');
          bebo.commit('edit-word');
        }
      }
      render();
    };
    input.onblur = function () { done(true); };
    input.onkeydown = function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); done(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); done(false); }
    };
  }

  function cutWord(clipId, index) {
    var bebo = window.__bebo;
    var project = bebo.project;
    var clip = project.clips.find(function (c) { return c.id === clipId; });
    if (!clip || !clip.words || !clip.words[index]) return;
    var ok = window.__bebo.removeWordAt ? window.__bebo.removeWordAt(clipId, index) : null;
    if (ok === null) {
      // fall back to the app's own word removal (cuts the linked clip and ripples)
      ok = jn(project, clipId, index, Ue);
    }
    if (ok) {
      N('cut-word');
      he();
    }
    render();
  }

  function boot() {
    if (!window.__bebo || !window.__bebo.project) { setTimeout(boot, 300); return; }
    mount();
    // keep the panel in sync when captions are regenerated
    var last = -1;
    setInterval(function () {
      var p = document.getElementById('trPanel');
      if (!p) { mount(); return; }
      if (document.getElementById('captionModal').classList.contains('hidden')) return;
      if (!window.__bebo.project) return;
      var n = totalWords(window.__bebo.project);
      if (n !== last) { last = n; render(); }
    }, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
