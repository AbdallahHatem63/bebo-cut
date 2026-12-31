/* Bebo Cut: mobile touches - bottom sheets for dialogs, pinch-to-zoom on the timeline, bigger targets. */
(function () {
  'use strict';

  function injectCss() {
    if (document.getElementById('mobileCss')) return;
    var css = document.createElement('style');
    css.id = 'mobileCss';
    css.textContent = [
      '@media (max-width:760px){',
      '  .modal{align-items:flex-end!important;place-items:end stretch!important;padding:0!important;padding-bottom:calc(56px + env(safe-area-inset-bottom,0px))!important}',
      '  .modal-card,.modal-card.wide{width:100%!important;max-width:100%!important;max-height:88vh;overflow:auto;',
      '    border-radius:16px 16px 0 0!important;border-bottom:none!important;margin:0!important;animation:sheetUp .22s ease-out}',
      '  .modal-card::before{content:"";display:block;width:44px;height:4px;border-radius:3px;background:var(--line-2);margin:8px auto 10px}',
      '  @keyframes sheetUp{from{transform:translateY(18px);opacity:.55}to{transform:translateY(0);opacity:1}}',
      '  .btn{min-height:38px}',
      '  .btn.small{min-height:34px}',
      '  .btn.icon-only{min-width:38px;min-height:38px}',
      /* the timeline toolbar holds twelve tools; in one scrolling row only five were
         visible on a phone and nothing hinted that more existed, so it wraps instead */
      '  .tl-toolbar{gap:6px;flex-wrap:wrap;overflow-x:visible;justify-content:flex-start}',
      /* wrapping the toolbar made it 174px tall inside a 214px timeline panel, which left
         39px for the clips and cut the clip row off the bottom of a 844px phone screen;
         the panel gets the height back and the toolbar buttons tighten up */
      '  .timeline-panel{height:286px}',
      /* the inspector sheet used to sit on top of the timeline, so selecting a clip hid
         the clips and every second trim gesture landed on the sheet instead of a handle;
         it now stops above the timeline so both stay usable */
      '  .inspector-panel{height:min(40vh,320px);bottom:286px;transform:translateY(calc(100% + 290px))}',
      '  .inspector-panel.open{transform:translateY(0)}',
      '  .tl-toolbar{padding:5px 6px}',
      '  .tl-toolbar .btn{padding:5px 9px;font-size:11px}',
      '  .tl-toolbar .btn{padding:7px 11px}',
      /* the trim handles are 20px wide, which is a small target for a finger; the visible
         grip stays slim but the touch area around it grows to about 42px */
      '  .clip .handle{width:20px}',
      '  .clip .handle::after{content:"";position:absolute;top:-4px;bottom:-4px;left:-11px;right:-11px}',
      '  .track-head{height:48px}',
      '  .picker-card{max-height:88vh;overflow:auto;border-radius:16px 16px 0 0}',
      /* the assistant suggestion chips scrolled sideways and the first one was cut at the
         edge, so they wrap onto a second line instead */
      '  #asstPanel .asst-chips{flex-wrap:wrap;overflow:visible}',
      /* dialog action rows stay pinned to the bottom of the sheet so the primary
         button is never below the fold */
      '  .modal-card .modal-actions{position:sticky;bottom:0;background:var(--panel);padding-top:8px;padding-bottom:8px;margin-top:6px;border-top:1px solid var(--line);z-index:2}',
      /* phone topbar: export, the assistant and the voice stay in the bar, the rest
         moves into «المزيد». Nothing is display:none without a way back to it. */
      '  .topbar{overflow:visible!important;flex-wrap:nowrap;gap:4px;padding:0 5px}',
      '  .topbar .btn{padding:6px 8px;font-size:12px}',
      '  #btnHelp,#btnLang,#btnNew{display:none!important}',
      '  #saveStateText{display:none}',
      '  .topbar .project-name{min-width:48px;max-width:64px}',
      '  .brand{order:0}#projectName{order:1}#saveState{order:2}.topbar-spacer{order:3}',
      '  #btnExport{order:4}#btnMore{order:5}#btnVoice{order:6}#btnAssistant{order:7}',
      '  #morePanel{position:fixed;top:52px;left:6px;right:6px;z-index:1200;display:none;flex-direction:column;gap:2px;',
      '    background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);padding:6px}',
      '  #morePanel button{display:block;width:100%;text-align:start;background:none;border:none;color:var(--text);',
      '    font:inherit;font-size:13px;padding:11px 10px;border-radius:8px}',
      '  #morePanel button:active{background:var(--panel-2)}',
      '}',
      /* the home header now carries مساعد and صوت من النص next to the theme and language
         buttons; on a phone that row is wider than the screen, so let it wrap instead of
         pushing buttons off the edge */
      /* the editor topbar carries export, library, recording, the assistant and the voice
         button; on a phone it was clipping them off the edge, so let it scroll instead */
      /* the phone layout hides every ghost button in the topbar, which also hid the
         assistant and the voice panel; those two stay reachable on a phone */
      '@media (max-width:1000px){',
      '  #btnAssistant,#btnVoice{display:inline-flex!important}',
      '}',
      '@media (max-width:760px){',
      '  .topbar{flex-wrap:nowrap;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}',
      '  .topbar::-webkit-scrollbar{display:none}',
      '  .topbar .project-name{min-width:84px;max-width:120px}',
      '  .topbar .btn{padding:6px 10px;font-size:12px}',
      '}',
      '@media (max-width:600px){',
      '  .hm-top{flex-wrap:wrap;gap:8px}',
      '  .hm-top .btn{padding:6px 10px;font-size:12px}',
      '  .hm-top .hm-logo{flex:1 1 auto}',
      '}',
    ].join('\n');
    document.head.appendChild(css);
  }

  function pinchZoom() {
    var scroller = document.getElementById('tlScroll');
    var zoom = document.getElementById('zoom');
    if (!scroller || !zoom || scroller.dataset.pinch === '1') return;
    scroller.dataset.pinch = '1';
    var start = null;
    var dist = function (t) {
      var dx = t[0].clientX - t[1].clientX;
      var dy = t[0].clientY - t[1].clientY;
      return Math.max(1, Math.hypot(dx, dy));
    };
    scroller.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) start = { d: dist(e.touches), z: Number(zoom.value) || 70 };
    }, { passive: true });
    scroller.addEventListener('touchmove', function (e) {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();
      var min = Number(zoom.min) || 20;
      var max = Number(zoom.max) || 260;
      var next = Math.round(start.z * (dist(e.touches) / start.d));
      zoom.value = String(Math.min(max, Math.max(min, next)));
      zoom.dispatchEvent(new Event('input', { bubbles: true }));
    }, { passive: false });
    scroller.addEventListener('touchend', function () { start = null; }, { passive: true });
    scroller.addEventListener('touchcancel', function () { start = null; }, { passive: true });
  }

  /* the editor topbar carries «صوت من النص» next to the assistant button; on a phone the
     row is wider than the screen and the label got cut off at the edge, so the button
     keeps its full name on wide screens and shows «صوت» where space runs out */
  function voiceLabel() {
    var b = document.getElementById('btnVoice');
    if (!b) return;
    var cur = (b.textContent || '').trim();
    var full = b.getAttribute('data-full') || '';
    if (cur && cur !== 'صوت' && cur !== 'Voice') {
      full = cur;
      b.setAttribute('data-full', full);
    }
    if (!full) return;
    var short = /[A-Za-z]/.test(full) ? 'Voice' : 'صوت';
    var want = window.innerWidth <= 760 ? short : full;
    if (cur !== want) b.textContent = want;
  }

  /* the assistant panel carries z-index 1100 while dialogs sit at 60, so a sheet opened
     while the assistant was up landed behind it and looked like a dead button; opening any
     dialog now closes the assistant first */
  function closeAssistantOnModal() {
    setInterval(function () {
      var p = document.getElementById('asstPanel');
      if (!p || p.style.display === 'none') return;
      var modals = document.querySelectorAll('.modal');
      for (var i = 0; i < modals.length; i++) {
        var st = window.getComputedStyle(modals[i]);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        if (modals[i].getBoundingClientRect().height > 40) {
          p.style.display = 'none';
          return;
        }
      }
    }, 400);
  }

  function isEn() {
    var e = document.getElementById('btnExport');
    return !!(e && /^[A-Za-z]/.test((e.textContent || '').trim()));
  }
  function T(ar, en) { return isEn() ? en : ar; }

  /* the phone topbar only has room for export, the assistant and the voice; everything
     else lives behind «المزيد» so no control is hidden with no way back to it */
  var MORE_ITEMS = [
    ['btnHome', 'الرئيسية', 'Home'],
    ['btnProjects', 'المشاريع', 'Projects'],
    ['btnNew', 'مشروع جديد', 'New project'],
    ['btnStock', 'مكتبة العناصر', 'Library'],
    ['btnRecord', 'تسجيل الشاشة', 'Record'],
    ['btnTheme', 'الوضع الليلي', 'Theme'],
    ['btnLang', 'اللغة', 'Language'],
    ['btnHelp', 'مساعدة', 'Help']
  ];

  function moreMenu() {
    var bar = document.querySelector('.topbar');
    if (!bar || document.getElementById('btnMore')) return;
    var b = document.createElement('button');
    b.id = 'btnMore';
    b.type = 'button';
    b.className = 'btn ghost icon-only';
    b.textContent = '⋯';
    b.setAttribute('aria-label', T('المزيد', 'More'));
    b.title = T('المزيد', 'More');
    var panel = document.createElement('div');
    panel.id = 'morePanel';
    function fill() {
      panel.replaceChildren();
      MORE_ITEMS.forEach(function (it) {
        var target = document.getElementById(it[0]);
        if (!target) return;
        var row = document.createElement('button');
        row.type = 'button';
        row.textContent = T(it[1], it[2]);
        row.onclick = function (ev) {
          ev.stopPropagation();
          panel.style.display = 'none';
          target.click();
        };
        panel.appendChild(row);
      });
    }
    b.onclick = function (ev) {
      ev.stopPropagation();
      if (panel.style.display === 'flex') { panel.style.display = 'none'; return; }
      fill();
      panel.style.display = 'flex';
    };
    document.addEventListener('click', function () { panel.style.display = 'none'; });
    window.addEventListener('resize', function () { panel.style.display = 'none'; });
    bar.appendChild(b);
    document.body.appendChild(panel);
  }

  /* two dialogs used to stack (the voice sheet then the export sheet, for one), leaving the
     newer one behind the older one; when a new dialog opens the previous one is closed */
  function closePreviousDialog() {
    var prev = [];
    function visible() {
      var out = [];
      var modals = document.querySelectorAll('.modal');
      for (var i = 0; i < modals.length; i++) {
        var m = modals[i];
        var st = window.getComputedStyle(m);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        if (m.classList.contains('hidden')) continue;
        if (m.getBoundingClientRect().height <= 40) continue;
        out.push(m);
      }
      return out;
    }
    setInterval(function () {
      var vis = visible();
      if (vis.length > 1) {
        var fresh = vis.filter(function (m) { return prev.indexOf(m) === -1; });
        if (fresh.length) {
          vis.forEach(function (m) {
            if (fresh.indexOf(m) === -1) {
              m.classList.add('hidden');
              m.style.display = 'none';
            }
          });
        }
      }
      prev = visible();
    }, 300);
  }

  /* four labels inside the export dialog are built in script without an i18n key, so they
     stayed Arabic while the rest of the dialog switched to English (and the frame-rate and
     audio labels had no key at all). This keeps them in the page's current language. */
  function exportDialogLabels() {
    var m = document.getElementById('exportModal');
    if (!m) return;
    var en = document.documentElement.lang === 'en';
    var AR = {
      fps: '\u0627\u0644\u0625\u0637\u0627\u0631\u0627\u062A/\u062B',
      audio: '\u0627\u0644\u0635\u0648\u062A',
      srt: '\u062A\u0646\u0632\u064A\u0644 \u0627\u0644\u0643\u0627\u0628\u0634\u0646 (.srt)',
      wav: '\u062A\u0646\u0632\u064A\u0644 \u0627\u0644\u0635\u0648\u062A (WAV)'
    };
    var EN = { fps: 'Frame rate', audio: 'Audio', srt: 'Download captions (.srt)', wav: 'Download audio (WAV)' };
    var L = en ? EN : AR;
    var spans = m.querySelectorAll('.inline-field > span');
    for (var i = 0; i < spans.length; i += 1) {
      var s = spans[i];
      if (s.getAttribute('data-i18n')) continue;
      var t = (s.textContent || '').trim();
      if (t === AR.fps || t === EN.fps) s.textContent = L.fps;
      else if (t === AR.audio || t === EN.audio) s.textContent = L.audio;
    }
    var a = document.getElementById('btnExportSrt');
    if (a && a.textContent.trim() !== L.srt) a.textContent = L.srt;
    var b = document.getElementById('btnExportWav');
    if (b && b.textContent.trim() !== L.wav) b.textContent = L.wav;
  }

  /* on a phone the timeline opened at 70px per second, so a 6 second clip was 420px wide
     inside a 285px scroller and its right trim handle sat off-screen; the timeline now opens
     fitted to the project width (the zoom slider value is px per second, 20..260) */
  function fitTimeline() {
    if (window.innerWidth > 760) return true;
    var s = document.getElementById('tlScroll'), z = document.getElementById('zoom');
    var b = window.__bebo;
    if (!s || !z || !b || !b.project || !s.clientWidth) return false;
    var dur = 0;
    b.project.clips.forEach(function (c) {
      var d = (c.type === 'video' || c.type === 'audio') ? (c.out - c.in) / (c.speed || 1) : c.dur;
      var e = (c.start || 0) + (d || 0);
      if (e > dur) dur = e;
    });
    if (dur < 0.5) return false;
    var target = Math.round(Math.max(20, Math.min(260, (s.clientWidth - 8) / dur)));
    if (Number(z.value) !== target) {
      z.value = String(target);
      z.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return true;
  }

  function mount() {
    injectCss();
    pinchZoom();
    voiceLabel();
    moreMenu();
    exportDialogLabels();
    document.addEventListener('langchange', exportDialogLabels);
    setInterval(exportDialogLabels, 900);
    var fitTimer = setInterval(function () { if (fitTimeline()) clearInterval(fitTimer); }, 700);
    closePreviousDialog();
    closeAssistantOnModal();
    window.addEventListener('resize', voiceLabel);
    setInterval(voiceLabel, 1200);
    // the timeline is rebuilt on project load; re-attach when the node is replaced
    var tries = 0;
    var timer = setInterval(function () {
      pinchZoom();
      tries += 1;
      if (tries > 20) clearInterval(timer);
    }, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
