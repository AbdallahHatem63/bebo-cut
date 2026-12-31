/* Bebo Cut — in-editor assistant.
   A purely local intent parser: no network, no key, no cost.
   Every action goes through window.BeboAPI, so each one lands on the undo stack.
   Anything it cannot do is said out loud ("مش فاهم الطلب") instead of being swallowed. */
(function () {
  'use strict';

  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  var WORDS = {
    'نص': 0.5, 'نصف': 0.5, 'ربع': 0.25,
    'واحد': 1, 'واحده': 1, 'اتنين': 2, 'اثنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'تلات': 3,
    'اربعه': 4, 'اربع': 4, 'خمسه': 5, 'خمس': 5, 'سته': 6, 'سبعه': 7,
    'تمانيه': 8, 'تمنيه': 8, 'تسعه': 9, 'عشره': 10, 'عشرين': 20, 'خمسين': 50, 'سبعين': 70
  };

  function isAr() { return document.documentElement.lang !== 'en'; }
  function T(ar, en) { return isAr() ? ar : en; }
  function $(id) { return document.getElementById(id); }
  function api() { return window.BeboAPI || null; }

  /* ---------- text normalisation ----------
     alef / ya / ta-marbuta folded, tashkeel and tatweel dropped,
     Arabic-Indic and Persian digits turned into ASCII, × and ٪ unified. */
  function norm(input) {
    var s = String(input == null ? '' : input);
    s = s.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
    s = s.replace(/\u0640/g, '');
    s = s.replace(/[أإآٱ]/g, 'ا');
    s = s.replace(/[ىئ]/g, 'ي');
    s = s.replace(/ؤ/g, 'و');
    s = s.replace(/[ةۀ]/g, 'ه');
    s = s.replace(/[٠-٩]/g, function (d) { return String(AR_DIGITS.indexOf(d)); });
    s = s.replace(/[۰-۹]/g, function (d) { return String(FA_DIGITS.indexOf(d)); });
    s = s.replace(/\u066B/g, '.').replace(/\u066C/g, '');
    s = s.replace(/[٪]/g, '%');
    s = s.replace(/[×✕✖]/g, 'x');
    s = s.replace(/\s+/g, ' ').trim().toLowerCase();
    return s;
  }

  function number(s) {
    var m = String(s).match(/(\d+(?:\.\d+)?)/);
    if (m) return parseFloat(m[1]);
    for (var k in WORDS) {
      if (new RegExp('(^|\\s)' + k + '(\\s|$)').test(s)) return WORDS[k];
    }
    return null;
  }

  function fmt(n) {
    var v = Math.round(Number(n || 0) * 10) / 10;
    return String(v);
  }

  /* ---------- parsing ---------- */
  function aspectOf(n) {
    if (/9\s*:\s*16|9\s*x\s*16|ريلز|ريل|ستوري|ستوريات|reels|reel|story|stories|shorts|شورت|عمودي|طولي|portrait|vertical/.test(n)) return [1080, 1920];
    if (/1\s*:\s*1|مربع|square/.test(n)) return [1080, 1080];
    if (/16\s*:\s*9|16\s*x\s*9|افقي|عرضي|landscape|horizontal|يوتيوب|youtube/.test(n)) return [1920, 1080];
    return null;
  }

  function trimSecs(n) {
    var m = n.match(/(\d+(?:\.\d+)?)\s*(ثانيه|ثواني|ثوان|ث|sec|secs|second|seconds|s|دقيقه|دقايق|دقيقة|دقائق|min|mins|minute|minutes)(\s|$|[.,،])/);
    if (m) {
      var v = parseFloat(m[1]);
      if (/^(دقيقه|دقايق|دقيقة|دقائق|min|mins|minute|minutes)$/.test(m[2])) v = v * 60;
      return v;
    }
    var w = number(n);
    if (w != null) return w;
    return null;
  }

  function textOf(n, raw) {
    /* A text command needs either an explicit text noun ("ضيف نص ...") or a verb that can
       only mean text ("اكتب ..."). Without that, "اعمل لي فيديو" must not become a text clip. */
    var hasNoun = /(^|\s)(نص|تكست|كلام|عنوان|text|title)(\s|$)/.test(n);
    var plainVerb = /^(اكتب|اكتبي|اكتبوا|add|add text|new text|text)(\s|$)/.test(n);
    if (!hasNoun && !plainVerb) return undefined;
    if (!/(اكتب|اضف|ضيف|زود|حط|انشي|انشئ|اعمل|add)/.test(n)) return undefined;
    var m = String(raw).match(/^\s*(?:اكتب|اكتبي|أكتب|اضف|أضف|ضيف|زود|حط|حطّ|انشئ|أنشئ|انشي|اعمل|add\s+text|new\s+text|add|text|title)\s*(?:نص|نصا|نصًّا|تكست|كلام|عنوان|text|title)?\s*[:：\-–—]?\s*([\s\S]+)$/i);
    var text = m ? m[1].trim() : '';
    text = text.replace(/^["'«»“”]+/, '').replace(/["'«»“”]+$/, '').trim();
    if (/^(للفيديو|للمشروع|على الفيديو|في الفيديو|فوق الفيديو)$/.test(norm(text))) text = '';
    return text;
  }

  function parse(raw) {
    var n = norm(raw);
    if (!n) return { id: 'empty' };

    if (/(^|\s)(مساعده|help|الاوامر|اوامر|قائمه الاوامر)(\s|$)/.test(n) || /ايه اللي (بتعرف|تقدر)/.test(n)) return { id: 'help' };
    if (/(^|\s)(redo|اعاده|عيد العمليه|عيد)(\s|$)/.test(n)) return { id: 'redo' };
    if (/(^|\s)(undo|تراجع|رجوع|ارجع)(\s|$)/.test(n)) return { id: 'undo' };

    /* mute before volume: both sentences mention الصوت */
    if (/(اكتم|كتم|صامت|mute|من غير صوت|بدون صوت|شيل الصوت|اقفل الصوت|قفل الصوت|اسكت)/.test(n)) return { id: 'mute' };

    var asp = aspectOf(n);
    if (asp) return { id: 'aspect', size: asp };
    if (/(مقاس|aspect|ابعاد)/.test(n)) return { id: 'aspect' };

    if (/(صمت|سكوت|silence)/.test(n)) return { id: 'cutSilence' };

    var timeUnit = /(\d+(?:\.\d+)?)\s*(ثانيه|ثواني|ثوان|ث|sec|secs|second|seconds|s|دقيقه|دقايق|min|mins|minute|minutes)(\s|$|[.,،])/.test(n);
    if (timeUnit && /(اقصر|قص|اختص|trim|shorten|مده|duration|خلي|خلى|خليه|خليها)/.test(n)) return { id: 'trim', secs: trimSecs(n) };
    if (/(اقصر|قص|اختص|trim|shorten)/.test(n)) return { id: 'trim', secs: trimSecs(n) };

    if (/(سرع|speed|بطي|بطء|slow)/.test(n)) return { id: 'speed', value: number(n) };

    if (/(صوت النص|صوت من النص|صوت للفيديو|صوّت|voiceover|voice over|voice from text|tts)/.test(n)) return { id: 'voice' };

    if (/(صوت|volume)/.test(n)) return { id: 'volume', value: number(n) };

    if (/(مكتبه|ستوك|library|stock)/.test(n) || /(افتح|open)/.test(n) && /(موسيقي|music|مؤثرات|sfx|صور|فيديو|video)/.test(n)) {
      var tab = /مؤثر|sfx/.test(n) ? 'sfx' : /صور|image/.test(n) ? 'image' : /موسيقي|music/.test(n) ? 'music' : 'video';
      return { id: 'library', tab: tab };
    }

    if (/(كابشن|كابشنس|caption|subtitle|سبتايتل)/.test(n)) return { id: 'captions' };

    if (/(انتقال|انتقالات|ترانزيشن|transition)/.test(n)) return { id: 'transition' };

    if (/(فلتر|فلاتر|filter|سينما|دافي|بارد|ابيض واسود|حيوي|cinematic|warm|cool|mono|vivid)/.test(n)) return { id: 'filter' };

    if (/(جوده|quality)/.test(n)) return { id: 'quality' };

    if (/(صدر|تصدير|export)/.test(n)) return { id: 'export' };

    if (/(امسح|احذف|شيل|delete|remove|مسح)/.test(n)) return { id: 'delete', last: /(اخر|الاخير|last)/.test(n) };

    var txt = textOf(n, raw);
    if (txt !== undefined) return { id: 'addText', text: txt };

    return null;
  }

  /* ---------- running ---------- */
  var EXAMPLES_AR = '«ضيف نص مرحبا بيكو» · «امسح آخر مقطع» · «اقصر المشروع على 20 ثانية» · «سرعة 1.5» · «الصوت 70» · «اكتم الصوت» · «خليه ريلز» · «اقطع الصمت» · «افتح مكتبة الموسيقى» · «صدّر» · «تراجع»';

  function helpText() {
    return T(
      'دي الأوامر اللي أنفذها (بالعربي أو الإنجليزي):\n' +
      '• نص: «ضيف نص مرحبا بيكو»\n' +
      '• مسح: «امسح آخر مقطع»\n' +
      '• مدة: «اقصر المشروع على 20 ثانية»\n' +
      '• سرعة: «سرعة 1.5» أو «بطّئ الفيديو»\n' +
      '• صوت: «الصوت 70» أو «اكتم الصوت»\n' +
      '• مقاس: «خليه ريلز» / «9:16» / «16:9» / «1:1»\n' +
      '• صمت: «اقطع الصمت»\n' +
      '• مكتبة: «افتح مكتبة الموسيقى» (أو الصور / المؤثرات / الفيديو)\n' +
      '• تصدير: «صدّر»\n' +
      '• «تراجع» و«إعادة»\n' +
      'كله محلي في المتصفح، بدون إنترنت ولا مفاتيح، وكل خطوة بترجع بـ«تراجع».',
      'Commands I run (Arabic or English):\n' +
      '• text: "add text welcome"\n' +
      '• delete: "delete last clip"\n' +
      '• length: "trim to 20 seconds"\n' +
      '• speed: "speed 1.5" or "slow down"\n' +
      '• audio: "volume 70" or "mute"\n' +
      '• aspect: "reels" / "9:16" / "16:9" / "1:1"\n' +
      '• silence: "cut silence"\n' +
      '• library: "open the music library" (or images / sfx / video)\n' +
      '• export: "export"\n' +
      '• "undo" and "redo"\n' +
      'All of it runs locally in the browser, no network and no keys, and every step is undoable.'
    );
  }

  function typeName(t) {
    return T(({ video: 'فيديو', audio: 'صوت', text: 'نص', image: 'صورة', sticker: 'ملصق' })[t] || t,
             ({ video: 'video', audio: 'audio', text: 'text', image: 'image', sticker: 'sticker' })[t] || t);
  }

  function noProject() { return T('المحرر لسه بيحمّل — استنى ثانية وجرب تاني.', 'The editor is still loading - give it a second and try again.'); }

  var RUN = {
    empty: function () { return T('اكتب أمر الأول.', 'Type a command first.'); },

    help: function () { return helpText(); },

    undo: function (b) {
      if (!b.canUndo()) return T('مفيش حاجة أتراجع عنها.', 'There is nothing to undo.');
      b.undo();
      return T('تم التراجع.', 'Undone.');
    },

    redo: function (b) {
      if (!b.canRedo()) return T('مفيش حاجة أعيدها.', 'There is nothing to redo.');
      b.redo();
      return T('تمت الإعادة.', 'Redone.');
    },

    mute: function (b) {
      var t = b.audioTargets();
      if (!t.clips.length) return T('مفيش مقاطع صوت أو فيديو في المشروع.', 'There are no audio or video clips.');
      var on = !t.clips.every(function (c) { return c.muted; });
      b.setMuted(on);
      var where = t.selected ? T('المقطع المحدد', 'the selected clip') : T(t.clips.length + ' مقطع', t.clips.length + ' clips');
      return on ? T('كتمت الصوت في ' + where + '.', 'Muted ' + where + '.')
                : T('رجعت الصوت في ' + where + '.', 'Unmuted ' + where + '.');
    },

    volume: function (b, it) {
      if (it.value == null) return T('حدد مستوى الصوت، مثال: «الصوت 70» أو «الصوت نص».', 'Give a level, for example: "volume 70".');
      var v = it.value > 1 ? it.value / 100 : it.value;
      if (!(v >= 0)) return T('محتاج رقم للصوت بين 0 و100.', 'I need a level between 0 and 100.');
      v = Math.max(0, Math.min(1, v));
      var t = b.audioTargets();
      if (!t.clips.length) return T('مفيش مقاطع صوت أو فيديو في المشروع.', 'There are no audio or video clips.');
      b.setVolume(v);
      var where = t.selected ? T('المقطع المحدد', 'the selected clip') : T(t.clips.length + ' مقطع', t.clips.length + ' clips');
      return T('الصوت بقى ' + Math.round(v * 100) + '% في ' + where + '.', 'Volume is ' + Math.round(v * 100) + '% on ' + where + '.');
    },

    speed: function (b, it) {
      if (it.value == null) {
        var slow = it.slow;
        return slow ? T('حدد السرعة، مثال: «سرعة 0.5».', 'Give the speed, for example: "speed 0.5".')
                    : T('حدد السرعة، مثال: «سرعة 2» أو «سرعة 1.5».', 'Give the speed, for example: "speed 2".');
      }
      var v = it.value;
      if (!(v > 0)) return T('السرعة لازم تكون أكبر من صفر.', 'Speed must be above zero.');
      if (v < 0.25 || v > 4) return T('السرعة المتاحة من 0.25× لـ 4×.', 'Speed goes from 0.25x to 4x.');
      var t = b.audioTargets();
      if (!t.clips.length) return T('مفيش مقاطع صوت أو فيديو في المشروع.', 'There are no audio or video clips.');
      b.setSpeed(v);
      var where = t.selected ? T('المقطع المحدد', 'the selected clip') : T(t.clips.length + ' مقطع', t.clips.length + ' clips');
      return T('السرعة بقت ' + fmt(v) + '× في ' + where + '.', 'Speed is ' + fmt(v) + 'x on ' + where + '.');
    },

    aspect: function (b, it) {
      if (!it.size) return T('حدد المقاس: «خليه ريلز» أو «9:16» أو «16:9» أو «1:1».', 'Pick a size: "reels", "9:16", "16:9" or "1:1".');
      b.setAspect(it.size[0], it.size[1]);
      var label = it.size[0] === 1080 && it.size[1] === 1920 ? '9:16 (ريلز/ستوري)'
        : it.size[0] === 1080 && it.size[1] === 1080 ? '1:1 (مربع)' : '16:9 (يوتيوب)';
      return T('المقاس بقى ' + label + ' — ' + it.size[0] + '×' + it.size[1] + '.', 'Size is now ' + label + ' - ' + it.size[0] + 'x' + it.size[1] + '.');
    },

    trim: function (b, it) {
      var p = b.project();
      if (!p || !p.clips.length) return T('مفيش مقاطع في المشروع.', 'There are no clips in the project.');
      if (it.secs == null || !(it.secs > 0)) return T('حدد المدة بالثواني، مثال: «اقصر المشروع على 20 ثانية».', 'Give a length in seconds, for example: "trim to 20 seconds".');
      var before = b.duration();
      if (before <= it.secs + 0.05) return T('المشروع ' + fmt(before) + ' ثانية أصلًا — مفيش حاجة أقصها.', 'The project is already ' + fmt(before) + 's long - nothing to trim.');
      var r = b.trimTo(it.secs);
      if (!r || !r.ok) return T('مقدرتش أقص المشروع.', 'I could not trim the project.');
      return T('المشروع بقى ' + fmt(r.duration) + ' ثانية (شيلت ' + r.removed + ' مقطع وقصّيت ' + r.short + ').',
               'The project is now ' + fmt(r.duration) + 's (' + r.removed + ' removed, ' + r.short + ' shortened).');
    },

    delete: function (b, it) {
      var p = b.project();
      if (!p || !p.clips.length) return T('مفيش مقاطع في المشروع.', 'There are no clips in the project.');
      var sel = b.selection();
      var target = null;
      if (!it.last && sel && b.byId(sel)) target = b.byId(sel);
      if (!target) target = b.lastClip();
      if (!target) return T('مفيش مقاطع أمسحها.', 'There are no clips to delete.');
      var desc = typeName(target.type) + ' ' + T('عند', 'at') + ' ' + fmt(target.start) + T('ث', 's');
      b.deleteClip(target.id);
      return T('مسحت آخر مقطع (' + desc + ').', 'Deleted the last clip (' + desc + ').');
    },

    addText: function (b, it) {
      var text = (it.text || '').trim();
      if (!text) return T('اكتب النص بعد الأمر، مثال: «ضيف نص مرحبا بيكو».', 'Put the text after the command, for example: "add text welcome".');
      var c = b.addText(text);
      if (!c) return T('مقدرتش أضيف النص.', 'I could not add the text.');
      return T('أضفت نص «' + text + '» عند ' + fmt(c.start) + ' ثانية — عدّله من لوحة الخصائص.',
               'Added text "' + text + '" at ' + fmt(c.start) + 's - edit it in the inspector.');
    },

    library: function (b, it) {
      var r = b.openStock(it.tab);
      if (!r) return T('المكتبة لسه مش محمّلة — جرّب تاني بعد ثانية.', 'The library is not loaded yet - try again in a second.');
      var names = { video: T('الفيديو', 'video'), image: T('الصور', 'images'), music: T('الموسيقى', 'music'), sfx: T('المؤثرات', 'sound effects') };
      return T('فتحت مكتبة العناصر على قسم ' + names[it.tab] + '.', 'Opened the library on ' + names[it.tab] + '.');
    },

    captions: function (b, it, raw) {
      var n = norm(raw);
      var st = b.captionState ? b.captionState() : null;
      if (!st || !st.count) return T('مفيش كابشن في المشروع ده — ولّده من «كابشن تلقائي» الأول.', 'There are no captions in this project - generate them with auto captions first.');
      var off = /(اقفل|قفل|شيل|اخفي|خفي|طفي|وقف|off|hide)/.test(n);
      var on = /(شغل|ظهر|اظهر|رجع|on|show)/.test(n);
      var want = off ? false : on ? true : !st.on;
      var r = b.setCaptions(want);
      return want
        ? T('ظهرت الكابشن تاني (' + r.count + ' سطر).', 'Captions are visible again (' + r.count + ' lines).')
        : T('خبيت الكابشن (' + r.count + ' سطر) — مش هيبان في الفيديو المصدّر. قول «شغل الكابشن» ترجّعه.', 'Hid the captions (' + r.count + ' lines) - they will not show in the exported video. Say "show captions" to bring them back.');
    },

    transition: function (b, it, raw) {
      var n = norm(raw);
      var type = /(انزلاق|سلايد|slide)/.test(n) ? 'slide'
        : /(تكبير|زوم|zoom)/.test(n) ? 'zoom'
        : /(بدون|شيل|من غير|none|remove)/.test(n) ? 'none'
        : 'dissolve';
      var dur = number(n);
      if (dur != null && dur > 3) dur = dur / 1;
      var r = b.setTransition(type, dur);
      if (!r || !r.count) return T('مفيش مقطع فيديو أحط عليه انتقال.', 'There is no video clip to put a transition on.');
      var names = { dissolve: T('تلاشي متقاطع', 'cross dissolve'), slide: T('انزلاق', 'slide'), zoom: T('تكبير', 'zoom'), none: T('بدون انتقال', 'no transition') };
      var where = r.selected ? T('المقطع المحدد', 'the selected clip') : T(r.count + ' مقطع', r.count + ' clips');
      return T('حطيت ' + names[type] + ' على ' + where + (type === 'none' ? '.' : ' (المدة ' + (dur || 0.6) + ' ثانية).'), 'Set ' + names[type] + ' on ' + where + (type === 'none' ? '.' : ' (' + (dur || 0.6) + 's).'));
    },

    filter: function (b, it, raw) {
      var n = norm(raw);
      var key = /(ابيض واسود|ابيض\s*و\s*اسود|mono|grayscale|b\s*&\s*w)/.test(n) ? 'mono'
        : /(سينما|cinematic)/.test(n) ? 'cinematic'
        : /(دافي|دافئ|warm)/.test(n) ? 'warm'
        : /(بارد|cool)/.test(n) ? 'cool'
        : /(حيوي|vivid)/.test(n) ? 'vivid'
        : /(بدون فلتر|شيل الفلتر|من غير فلتر|none|remove filter)/.test(n) ? 'none'
        : null;
      if (!key) return T('حدد الفلتر: «فلتر سينمائي» أو «دافئ» أو «بارد» أو «أبيض وأسود» أو «حيوي» أو «شيل الفلتر».',
                         'Name the filter: "cinematic", "warm", "cool", "mono", "vivid" or "remove filter".');
      var r = b.setFilter(key);
      if (!r || !r.count) return T('مفيش مقطع فيديو أو صورة أطبق عليه الفلتر.', 'There is no video or image clip to filter.');
      var names = { none: T('بدون فلتر', 'no filter'), cinematic: T('سينمائي', 'cinematic'), warm: T('دافئ', 'warm'), cool: T('بارد', 'cool'), mono: T('أبيض وأسود', 'black and white'), vivid: T('حيوي', 'vivid') };
      var where = r.selected ? T('المقطع المحدد', 'the selected clip') : T(r.count + ' مقطع', r.count + ' clips');
      return T('طبّقت فلتر ' + names[key] + ' على ' + where + '.', 'Applied ' + names[key] + ' on ' + where + '.');
    },

    quality: function (b, it, raw) {
      var n = norm(raw);
      var q = /(عاليه|عالي|high)/.test(n) ? 'high' : /(متوسطه|متوسط|medium)/.test(n) ? 'medium' : /(اقل حجما|صغيره|واطيه|low)/.test(n) ? 'low' : null;
      if (!q) return T('حدد الجودة: «صدّر بجودة عالية» أو «متوسطة» أو «أقل حجمًا».', 'Name the quality: "export in high", "medium" or "low".');
      var p = b.project();
      if (!p || !p.clips.length) return T('مفيش حاجة أصدّرها — استورد فيديو الأول.', 'There is nothing to export - import a video first.');
      var got = b.setQuality(q);
      if (!got) return T('مش لاقي خيار الجودة ده في نافذة التصدير.', 'I could not find that quality option in the export dialog.');
      b.openExport();
      var names = { high: T('عالية', 'high'), medium: T('متوسطة', 'medium'), low: T('أقل حجمًا', 'low') };
      return T('فتحت التصدير بجودة ' + names[q] + ' (الافتراضي: ملف واحد للرفع على السوشيال).', 'Opened export at ' + names[q] + ' quality (default: one file for social).');
    },

    voice: function () {
      if (!window.BeboVoice || !window.BeboVoice.open) return T('ميزة الصوت لسه مش محمّلة — استنى ثانية وجرب تاني.', 'The voice feature is not loaded yet - try again in a second.');
      window.BeboVoice.open();
      return T('فتحت «صوت من النص» — اكتب النص، اختار السرعة، واضغط «ولّد الصوت». أول مرة بينزل موديل الصوت (~79 ميجا)، وبعد كده بيبقى محفوظ.', 'Opened "Voice from text" - type the text, pick a rate, then press Generate. The first time downloads the voice model (~79 MB), after that it is kept.');
    },

    export: function (b) {
      var p = b.project();
      if (!p || !p.clips.length) return T('مفيش حاجة أصدّرها — استورد فيديو الأول.', 'There is nothing to export - import a video first.');
      b.openExport();
      return T('فتحت نافذة التصدير — الافتراضي «ملف واحد للرفع على السوشيال».', 'Opened the export dialog - the default is "one file for social".');
    },

    cutSilence: function (b) {
      return b.cutSilence().then(function (r) {
        if (!r || !r.ok) {
          if (r && r.reason === 'no-silence') return T('مفيش صمت كفاية في المقطع ده.', 'No real silence found in this clip.');
          if (r && r.reason === 'no-clip') return T('اختار مقطع فيديو أو صوت الأول، أو استورد واحد.', 'Select a video or audio clip first, or import one.');
          return T('مقدرتش أقص الصمت.', 'I could not cut the silence.');
        }
        return T('قصّيت ' + r.count + ' فترة صمت (إجمالي ' + fmt(r.secs) + ' ثانية) — المشروع بقى ' + fmt(r.duration) + ' ثانية.',
                 'Cut ' + r.count + ' silent stretch(es), ' + fmt(r.secs) + 's total - the project is now ' + fmt(r.duration) + 's.');
      });
    }
  };

  async function handle(raw) {
    var it = parse(raw);
    var b = api();
    if (!b || !b.ready || !b.ready()) return noProject();
    if (!it) {
      return T('مش فاهم الطلب. جرّب: ' + EXAMPLES_AR + '. اكتب «مساعدة» لكل الأوامر.',
               'I did not understand that. Try: "add text welcome", "delete last clip", "trim to 20 seconds", "speed 1.5", "volume 70", "mute", "reels", "cut silence", "open the music library", "export". Type "help" for everything.');
    }
    if (it.id === 'speed') it.slow = /بطي|بطء|slow/.test(norm(raw));
    var fn = RUN[it.id];
    if (!fn) return T('مش فاهم الطلب.', 'I did not understand that.');
    try {
      return await fn(b, it, raw);
    } catch (e) {
      return T('فشل التنفيذ: ', 'That failed: ') + (e && e.message ? e.message : String(e));
    }
  }

  /* ---------- panel ---------- */
  var panel = null, log = [];

  function css() {
    if ($('asstCss')) return;
    var st = document.createElement('style');
    st.id = 'asstCss';
    st.textContent = [
      '#asstPanel{position:fixed;inset-inline-end:14px;bottom:14px;width:360px;max-width:94vw;height:min(66vh,560px);display:flex;flex-direction:column;',
      '  background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);z-index:1100;overflow:hidden}',
      '#asstPanel .asst-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--line)}',
      '#asstPanel .asst-head b{font-size:14px}',
      '#asstPanel .asst-sub{font-size:11px;color:var(--muted)}',
      '#asstPanel .asst-log{flex:1;overflow:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px;font-size:13px}',
      '#asstPanel .asst-row{padding:7px 9px;border-radius:8px;line-height:1.6;white-space:pre-line}',
      '#asstPanel .asst-me{align-self:flex-start;background:var(--accent-soft);color:var(--text);border:1px solid var(--accent-line)}',
      '#asstPanel .asst-sys{align-self:stretch;background:var(--bg-deep);color:var(--text);border:1px solid var(--line)}',
      '#asstPanel .asst-chips{display:flex;gap:6px;overflow:auto;padding:0 12px 8px}',
      '#asstPanel .asst-chip{flex:0 0 auto;font:inherit;font-size:11px;padding:4px 9px;border-radius:999px;background:var(--panel-2);color:var(--muted);border:1px solid var(--line);cursor:pointer}',
      '#asstPanel .asst-chip:hover{border-color:var(--accent-line);color:var(--text)}',
      '#asstPanel .asst-foot{display:flex;gap:6px;padding:10px 12px;border-top:1px solid var(--line)}',
      '#asstPanel .asst-foot input{flex:1;background:var(--bg-deep);border:1px solid var(--line);color:var(--text);border-radius:var(--radius-sm);padding:8px 10px;font:inherit;font-size:13px}',
      '#asstPanel .asst-foot input:focus{outline:none;border-color:var(--accent-line)}',
      '@media (max-width:760px){#asstPanel{inset-inline:8px;left:8px;right:8px;width:auto;height:60vh;bottom:8px}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function build() {
    if (panel) return panel;
    css();
    panel = document.createElement('div');
    panel.id = 'asstPanel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', T('المساعد', 'Assistant'));
    panel.innerHTML =
      '<div class="asst-head"><b>' + T('المساعد', 'Assistant') + '</b>' +
        '<span class="asst-sub">' + T('محلي بالكامل — بدون إنترنت ولا مفاتيح', 'fully local - no network, no keys') + '</span>' +
        '<button class="btn ghost" id="asstClose" type="button" style="margin-inline-start:auto;padding:2px 8px;font-size:12px">✕</button>' +
      '</div>' +
      '<div class="asst-log" id="asstLog"></div>' +
      '<div class="asst-chips" id="asstChips"></div>' +
      '<div class="asst-foot">' +
        '<input id="asstInput" type="text" autocomplete="off" placeholder="' + T('اكتب أمر… مثال: ضيف نص مرحبا', 'Type a command... e.g. add text hello') + '">' +
        '<button class="btn" id="asstSend" type="button">' + T('نفّذ', 'Run') + '</button>' +
      '</div>';
    document.body.appendChild(panel);
    $('asstClose').onclick = function () { panel.style.display = 'none'; };
    $('asstSend').onclick = submit;
    $('asstInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      if (e.key === 'Escape') panel.style.display = 'none';
    });

    var chips = T(
      ['ضيف نص مرحبا', 'اقصر 15 ثانية', 'خليه ريلز', 'الصوت 70', 'امسح آخر مقطع', 'مساعدة'],
      ['add text hello', 'trim to 15 seconds', 'reels', 'volume 70', 'delete last clip', 'help']
    );
    var row = $('asstChips');
    chips.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'asst-chip';
      b.textContent = c;
      b.onclick = function () { var i = $('asstInput'); i.value = c; submit(); };
      row.appendChild(b);
    });

    say(T('أنا مساعد بيكو كت. بنفذ الأوامر جوه المحرر وبمحلي في المتصفح، وكل خطوة بترجع بـ«تراجع». اكتب «مساعدة» تشوف كل الأوامر.',
          'I am the Bebo Cut assistant. I run commands inside the editor, locally in your browser, and every step is undoable. Type "help" to see everything.'), 'sys');
    return panel;
  }

  function say(text, who) {
    var box = $('asstLog');
    if (!box) return null;
    var row = document.createElement('div');
    row.className = 'asst-row ' + (who === 'me' ? 'asst-me' : 'asst-sys');
    row.textContent = text;
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
    log.push({ who: who, text: text });
    return row;
  }

  var busy = false;
  async function submit() {
    var input = $('asstInput');
    if (!input || busy) return;
    var raw = input.value.trim();
    if (!raw) return;
    input.value = '';
    say(raw, 'me');
    var pending = say(T('… بتنفيذ', '… working'), 'sys');
    busy = true;
    $('asstSend').disabled = true;
    var reply;
    try { reply = await handle(raw); }
    catch (e) { reply = T('فشل التنفيذ: ', 'That failed: ') + (e && e.message ? e.message : String(e)); }
    busy = false;
    $('asstSend').disabled = false;
    if (pending) { pending.textContent = reply; log[log.length - 1].text = reply; }
    else say(reply, 'sys');
    var box = $('asstLog');
    if (box) box.scrollTop = box.scrollHeight;
  }

  function open() {
    build().style.display = 'flex';
    var i = $('asstInput');
    if (i) setTimeout(function () { i.focus(); }, 30);
  }

  /* The editor topbar sits under the home screen (z-index 900), so the assistant also needs
     an entry point inside the home screen itself - otherwise the button is visible and dead. */
  function mountHome() {
    var top = document.querySelector('#homeScreen .hm-top');
    if (!top) return;
    if (top.querySelector('#btnAssistantHome')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost';
    b.id = 'btnAssistantHome';
    b.type = 'button';
    b.textContent = T('مساعد', 'Assistant');
    b.title = T('مساعد بيكو كت — أوامر بالعربي والإنجليزي', 'Bebo Cut assistant - Arabic and English commands');
    b.onclick = function () { open(); };
    top.insertBefore(b, top.lastElementChild);
  }

  function mount() {
    var anchor = $('btnStock') || $('btnRecord') || $('btnProjects') || $('btnExport');
    if (!anchor || !anchor.parentNode) { setTimeout(mount, 500); return; }
    if ($('btnAssistant')) return;
    var b = document.createElement('button');
    b.className = 'btn ghost';
    b.id = 'btnAssistant';
    b.type = 'button';
    b.textContent = T('مساعد', 'Assistant');
    b.title = T('مساعد بيكو كت — أوامر بالعربي والإنجليزي', 'Bebo Cut assistant - Arabic and English commands');
    b.onclick = function () {
      if (panel && panel.style.display !== 'none') { panel.style.display = 'none'; return; }
      open();
    };
    anchor.parentNode.insertBefore(b, anchor.nextSibling);
    mountHome();
    setInterval(mountHome, 1500);
  }

  window.BeboAssistant = {
    open: open,
    ask: handle,
    parse: function (s) { var i = parse(s); return i ? i.id : null; },
    log: function () { return log.slice(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
