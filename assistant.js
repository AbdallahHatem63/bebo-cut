/* Bebo Cut — in-editor assistant with a purely local intent parser.
   No network calls, no keys, no cost. Anything it cannot do is said out loud. */
(function () {
  'use strict';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  var $ = function (id) { return document.getElementById(id); };
  var log = [];

  function norm(s) {
    return String(s || '')
      .replace(/[\u064B-\u0652\u0670]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function num(s) { var m = String(s).match(/(\d+(?:[.,]\d+)?)/); return m ? parseFloat(m[1].replace(',', '.')) : null; }

  function bebo() { return window.__bebo || null; }
  function proj() { var b = bebo(); return b && b.project; }
  function commit(msg) { var b = bebo(); if (b && b.commit) b.commit(msg || 'assistant'); }

  function clipsOfType(t) { var p = proj(); return p ? (p.clips || []).filter(function (c) { return c.type === t; }) : []; }
  function lastClip() {
    var p = proj(); if (!p) return null;
    return (p.clips || []).slice().sort(function (a, b) { return (a.start + (a.dur || 0)) - (b.start + (b.dur || 0)); }).pop();
  }
  function durOf(c) {
    if (!c) return 0;
    if (c.dur != null) return c.dur;
    if (c.out != null && c.in != null) return (c.out - c.in) / (c.speed || 1);
    return 0;
  }
  function projectEnd() {
    var p = proj(); if (!p) return 0;
    return (p.clips || []).reduce(function (m, c) { return Math.max(m, c.start + durOf(c)); }, 0);
  }

  /* ---------- intents ---------- */
  var INTENTS = [
    {
      id: 'help', test: function (s) { return /^(مساعده|مساعدة|help|ايه اللي تقدر|بتعرف تعمل ايه|الاوامر)$/.test(s); },
      run: function () { return T('أقدر أضيف نص، أمسح آخر مقطع، أقص لمدة، أغير السرعة، أشيل الصوت، أظبط الصوت، أغير المقاس، أقص الصمت، أفتح المكتبة، أفتح التصدير، تراجع/إعادة.', 'I can add text, delete the last clip, trim to a length, change speed, mute or set volume, change the aspect, cut silence, open the library, open export, undo and redo.'); }
    },
    {
      id: 'undo', test: function (s) { return /^(تراجع|رجوع|undo)$/.test(s); },
      run: function () { bebo().undo(); return T('تم التراجع.', 'Undone.'); }
    },
    {
      id: 'redo', test: function (s) { return /^(اعاده|redo)$/.test(s); },
      run: function () { bebo().redo(); return T('تمت الإعادة.', 'Redone.'); }
    },
    {
      id: 'export', test: function (s) { return /(صدر|تصدير|export|نزل الفيديو)/.test(s) && !/صوت/.test(s); },
      run: function () { var b = $('btnExport'); if (!b) return T('زر التصدير مش موجود.', 'Export button not found.'); b.click(); return T('فتحت نافذة التصدير.', 'Opened the export dialog.'); }
    },
    {
      id: 'library', test: function (s) { return /(مكتبه|مكتبة|ستوك|library|موسيقي|مؤثرات|sfx)/.test(s); },
      run: function (s) {
        if (!window.BeboStock) return T('المكتبة مش محمّلة.', 'Library not loaded.');
        window.BeboStock.open();
        var tab = /مؤثر|sfx/.test(s) ? 'sfx' : /صور|image/.test(s) ? 'image' : /فيديو|video/.test(s) ? 'video' : 'music';
        setTimeout(function () {
          var chip = document.querySelector('#stockTabs .chip[data-tab="' + tab + '"]');
          if (chip) chip.click();
        }, 400);
        return T('فتحت المكتبة على قسم ' + ({ music: 'الموسيقى', sfx: 'المؤثرات', image: 'الصور', video: 'الفيديو' }[tab]) + '.', 'Opened the library on ' + tab + '.');
      }
    },
    {
      id: 'addText', test: function (s) { return /^(?:اكتب|ضيف نص|زود نص|حط نص|add text|text)\b/.test(s) || /(?:اكتب|ضيف|زود|حط)\s+(?:نص|كلام|عنوان)\s+/.test(s); },
      run: function (s, raw) {
        var b = bebo();
        var m = raw.match(/(?:اكتب|ضيف نص|زود نص|حط نص|add text|text)\s*[:：]?\s*(.+)$/i) || raw.match(/(?:نص|كلام|عنوان)\s+(.+)$/);
        var text = m ? m[1].trim().replace(/^(?:نص|كلام|عنوان)\s+/, '') : '';
        if (!text) return T('اكتب النص بعد الكلمة، مثال: اكتب نص مرحبا بكم.', 'Put the text after the command, for example: add text welcome.');
        b.addTextClip();
        var p = proj();
        var t = clipsOfType('text').pop();
        if (!t) return T('مقدرتش أضيف النص.', 'Could not add the text.');
        t.text = text; t.dur = t.dur || 3;
        commit('assistant text');
        return T('أضفت نص «' + text + '» عند ' + t.start.toFixed(1) + 'ث.', 'Added text "' + text + '" at ' + t.start.toFixed(1) + 's.');
      }
    },
    {
      id: 'deleteLast', test: function (s) { return /(امسح|احذف|شيل)\s*(اخر|الاخير|last)?\s*(مقطع|كليب|clip)?/.test(s) && /(امسح|احذف|شيل)/.test(s) && !/صوت|نص/.test(s); },
      run: function () {
        var c = lastClip();
        if (!c) return T('مفيش مقاطع أمسحها.', 'There are no clips to delete.');
        bebo().deleteClip(c.id);
        return T('مسحت آخر مقطع (' + c.type + ').', 'Deleted the last clip (' + c.type + ').');
      }
    },
    {
      id: 'trim', test: function (s) { return /(اقصر|قص|خلي|خلى|trim|shorten)/.test(s) && /(\d+(?:[.,]\d+)?)\s*(ثانيه|ثواني|ث|s|sec|second)/.test(s); },
      run: function (s) {
        var secs = num(s);
        if (!secs || secs <= 0) return T('محتاج مدة بالثواني.', 'I need a length in seconds.');
        var p = proj();
        var changed = 0;
        (p.clips || []).forEach(function (c) {
          if (c.start >= secs) { c.hidden = true; changed += 1; return; }
          var d = durOf(c);
          if (d && c.start + d > secs) {
            if (c.dur != null) c.dur = Math.max(0.1, secs - c.start);
            else if (c.out != null) c.out = c.in + (secs - c.start) * (c.speed || 1);
            changed += 1;
          }
        });
        commit('assistant trim');
        return T('قصيت المشروع على ' + secs + 'ث (' + changed + ' مقطع اتظبط).', 'Trimmed the project to ' + secs + 's (' + changed + ' clips adjusted).');
      }
    },
    {
      id: 'speed', test: function (s) { return /(سرع|speed|بطي|slow)/.test(s) && /(\d+(?:[.,]\d+)?)/.test(s); },
      run: function (s) {
        var x = num(s);
        if (!x || x <= 0 || x > 8) return T('السرعة لازم تكون بين 0.1 و8.', 'Speed must be between 0.1 and 8.');
        var b = bebo(), p = proj();
        var sel = b.selection && b.selection.clipId ? (p.clips || []).filter(function (c) { return c.id === b.selection.clipId; }) : [];
        var targets = sel.length ? sel : clipsOfType('video').concat(clipsOfType('audio'));
        if (!targets.length) return T('مفيش مقطع صوت أو فيديو.', 'No video or audio clip.');
        targets.forEach(function (c) { c.speed = x; });
        commit('assistant speed');
        return T('سرعت ' + targets.length + ' مقطع على ' + x + '×.', 'Set ' + targets.length + ' clip(s) to ' + x + 'x speed.');
      }
    },
    {
      id: 'volume', test: function (s) { return /(صوت|volume)/.test(s) && /(\d+)/.test(s); },
      run: function (s) {
        var v = num(s);
        if (v == null) return T('اكتب نسبة الصوت، مثال: الصوت 70.', 'Give a volume, for example: volume 70.');
        var level = v > 1 ? v / 100 : v;
        level = Math.max(0, Math.min(1, level));
        var clips = clipsOfType('video').concat(clipsOfType('audio'));
        if (!clips.length) return T('مفيش مقاطع صوت.', 'No audio clips.');
        clips.forEach(function (c) { c.volume = level; });
        commit('assistant volume');
        return T('ظبطت الصوت على ' + Math.round(level * 100) + '%.', 'Set the volume to ' + Math.round(level * 100) + '%.');
      }
    },
    {
      id: 'mute', test: function (s) { return /(اكتم|صامت|mute)/.test(s); },
      run: function () {
        var clips = clipsOfType('video').concat(clipsOfType('audio'));
        if (!clips.length) return T('مفيش مقاطع صوت.', 'No audio clips.');
        var on = !clips.every(function (c) { return c.muted; });
        clips.forEach(function (c) { c.muted = on; });
        commit('assistant mute');
        return on ? T('كتمت الصوت.', 'Muted the audio.') : T('رجعت الصوت.', 'Unmuted the audio.');
      }
    },
    {
      id: 'aspect', test: function (s) { return /(9\s*[:x]\s*16|16\s*[:x]\s*9|1\s*[:x]\s*1|ريلز|ستوري|reels|story|مقاس|aspect)/.test(s); },
      run: function (s) {
        var p = proj();
        var size = /9\s*[:x]\s*16|ريلز|ستوري|reels|story/.test(s) ? [1080, 1920]
          : /1\s*[:x]\s*1/.test(s) ? [1080, 1080]
          : /16\s*[:x]\s*9/.test(s) ? [1920, 1080] : null;
        if (!size) return T('اختار مقاس: 9:16 أو 16:9 أو 1:1.', 'Pick an aspect: 9:16, 16:9 or 1:1.');
        p.settings.width = size[0]; p.settings.height = size[1];
        commit('assistant aspect');
        return T('المقاس بقى ' + size[0] + '×' + size[1] + '.', 'Aspect is now ' + size[0] + 'x' + size[1] + '.');
      }
    },
    {
      id: 'cutSilence', test: function (s) { return /(صمت|سكوت|silence)/.test(s); },
      run: async function () {
        var b = bebo();
        var c = clipsOfType('video')[0] || clipsOfType('audio')[0];
        if (!c || !c.assetId) return T('محتاج مقطع فيه صوت عشان أقص الصمت.', 'I need a clip with audio to cut silence.');
        if (!b.detectSilence) return T('كشف الصمت مش متاح.', 'Silence detection is not available.');
        var r = await b.detectSilence(c.assetId, 0.06);
        if (!r || !r.length) return T('مفيش صمت كفاية.', 'No significant silence found.');
        return T('لقيت ' + r.length + ' فترة صمت — استخدم "كشف الصمت" في الشريط لتنفيذها.', 'Found ' + r.length + ' silent stretch(es) - use the Detect silence button in the toolbar to apply.');
      }
    }
  ];

  function parse(raw) {
    var s = norm(raw);
    for (var i = 0; i < INTENTS.length; i += 1) {
      if (INTENTS[i].test(s)) return INTENTS[i];
    }
    return null;
  }

  async function handle(raw) {
    var it = parse(raw);
    if (!it) {
      return T('مش فاهم الطلب. جرّب: «اكتب نص مرحبا»، «اقصر 10 ثواني»، «9:16»، «امسح آخر مقطع»، «المكتبة»، «تصدير». اكتب «مساعدة» لكل الأوامر.',
               'I did not understand. Try: "add text hello", "trim to 10 seconds", "9:16", "delete last clip", "library", "export". Type "help" for everything I can do.');
    }
    try { return await it.run(norm(raw), raw); }
    catch (e) { return T('فشل التنفيذ: ', 'That failed: ') + (e && e.message ? e.message : e); }
  }

  /* ---------- UI ---------- */
  var panel = null;
  function build() {
    if (panel) return panel;
    panel = document.createElement('div');
    panel.id = 'asstPanel';
    panel.style.cssText = 'position:fixed;inset-inline-end:14px;bottom:14px;width:340px;max-width:92vw;max-height:64vh;display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);z-index:70;overflow:hidden';
    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)">' +
        '<b style="font-size:14px">' + T('المساعد', 'Assistant') + '</b>' +
        '<span style="font-size:11px;color:var(--muted)">' + T('محلي بالكامل — بدون إنترنت', 'fully local - no network') + '</span>' +
        '<button class="btn ghost" id="asstClose" style="margin-inline-start:auto;padding:2px 8px;font-size:12px">✕</button>' +
      '</div>' +
      '<div id="asstLog" style="flex:1;overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px;font-size:13px"></div>' +
      '<div style="display:flex;gap:6px;padding:10px 12px;border-top:1px solid var(--line)">' +
        '<input id="asstInput" placeholder="' + T('اكتب أمر… مثال: اكتب نص مرحبا', 'Type a command... e.g. add text hello') + '" style="flex:1;background:var(--bg-deep);border:1px solid var(--line);color:var(--text);border-radius:var(--radius-sm);padding:7px 9px;font-size:13px">' +
        '<button class="btn" id="asstSend" style="padding:6px 12px;font-size:13px">' + T('نفّذ', 'Run') + '</button>' +
      '</div>';
    document.body.appendChild(panel);
    $('asstClose').onclick = function () { panel.style.display = 'none'; };
    $('asstSend').onclick = submit;
    $('asstInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    say(T('أنا مساعد بيكو كت. كل حاجة بنفذها محليًا في المتصفح. اكتب «مساعدة» تشوف الأوامر.', 'I am the Bebo Cut assistant. Everything runs locally in your browser. Type "help" to see the commands.'), 'sys');
    return panel;
  }
  function say(text, who) {
    var box = $('asstLog');
    if (!box) return;
    var row = document.createElement('div');
    row.style.cssText = 'padding:7px 9px;border-radius:8px;line-height:1.5;' + (who === 'me' ? 'align-self:flex-start;background:var(--accent-soft);color:var(--text)' : 'align-self:stretch;background:var(--bg-deep);color:var(--text)');
    row.textContent = text;
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
    log.push({ who: who, text: text });
  }
  async function submit() {
    var input = $('asstInput');
    if (!input) return;
    var raw = input.value.trim();
    if (!raw) return;
    input.value = '';
    say(raw, 'me');
    var reply = await handle(raw);
    say(reply, 'sys');
  }

  function mount() {
    var anchor = $('btnStock') || $('btnRecord') || $('btnProjects');
    if (!anchor || !anchor.parentNode) { setTimeout(mount, 500); return; }
    if ($('btnAssistant')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost'; b.id = 'btnAssistant'; b.type = 'button';
    b.textContent = T('مساعد', 'Assistant');
    b.onclick = function () { build().style.display = 'flex'; var i = $('asstInput'); if (i) i.focus(); };
    anchor.parentNode.insertBefore(b, anchor.nextSibling);
  }

  window.BeboAssistant = { open: function () { build().style.display = 'flex'; }, ask: handle, parse: function (s) { var i = parse(norm(s)); return i ? i.id : null; }, log: function () { return log.slice(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
