/* Bebo Cut: mobile touches - bottom sheets for dialogs, pinch-to-zoom on the timeline, bigger targets. */
(function () {
  'use strict';

  function injectCss() {
    if (document.getElementById('mobileCss')) return;
    var css = document.createElement('style');
    css.id = 'mobileCss';
    css.textContent = [
      '@media (max-width:760px){',
      '  .modal{align-items:flex-end!important;place-items:end stretch!important;padding:0!important}',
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
      '  .tl-toolbar .btn{padding:7px 11px}',
      '  .clip .handle{width:20px}',
      '  .track-head{height:48px}',
      '  .picker-card{max-height:88vh;overflow:auto;border-radius:16px 16px 0 0}',
      /* the assistant suggestion chips scrolled sideways and the first one was cut at the
         edge, so they wrap onto a second line instead */
      '  #asstPanel .asst-chips{flex-wrap:wrap;overflow:visible}',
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

  function mount() {
    injectCss();
    pinchZoom();
    voiceLabel();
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
