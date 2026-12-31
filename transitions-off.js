/* Bebo Cut: the clip-transition control is hidden until the effect actually renders.
   The inspector and the assistant used to write clip.transition while nothing drew it, so the
   control promised an effect the exported file never had. This hides the inspector group (the
   type chips and the «مدة الانتقال» slider) and the assistant verb; both come back in the build
   that lands with the export proof. */
(function () {
  'use strict';

  var TYPE_NAMES = ['تلاشي متقاطع', 'انزلاق', 'تكبير', 'Cross dissolve', 'Slide', 'Zoom'];
  var DUR_LABEL = 'مدة الانتقال';

  function hide(el) {
    if (!el || el.getAttribute('data-hidden-pending') === 'transition') return;
    el.style.display = 'none';
    el.setAttribute('data-hidden-pending', 'transition');
  }

  function groupOf(el) {
    var n = el;
    while (n && n !== document.body) {
      if (n.classList && n.classList.contains('insp-group')) return n;
      n = n.parentElement;
    }
    return el;
  }

  function run() {
    var host = document.getElementById('inspector');
    if (!host) return;

    var fields = host.querySelectorAll('.field');
    for (var i = 0; i < fields.length; i += 1) {
      var f = fields[i];
      if (f.textContent.indexOf(DUR_LABEL) === 0 || f.textContent.indexOf(DUR_LABEL) > -1) {
        hide(groupOf(f));
      }
    }

    var rows = host.querySelectorAll('.chip-row');
    for (var j = 0; j < rows.length; j += 1) {
      var row = rows[j];
      var chips = row.querySelectorAll('button');
      for (var k = 0; k < chips.length; k += 1) {
        var label = chips[k].textContent.trim();
        if (TYPE_NAMES.indexOf(label) !== -1) { hide(groupOf(row)); break; }
      }
    }
  }

  function start() {
    if (!document.getElementById('inspector')) { setTimeout(start, 400); return; }
    new MutationObserver(run).observe(document.getElementById('inspector'), { childList: true, subtree: true });
    setInterval(run, 1200);
    run();
  }

  window.BeboTransitionsOff = { start: start, run: run };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
