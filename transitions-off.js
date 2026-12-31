/* Bebo Cut: the clip-transition control is hidden until the effect actually renders.
   The inspector and the assistant used to write clip.transition while nothing drew it, so the
   control promised an effect the exported file never had. This hides the inspector row and the
   assistant verb; both come back in the build that lands with the export proof. */
(function () {
  'use strict';

  function hideRow(host, el) {
    var node = el;
    while (node && node.parentElement && node.parentElement !== host) node = node.parentElement;
    if (!node || node.parentElement !== host) return;
    node.style.display = 'none';
    node.setAttribute('data-hidden-pending', 'transition');
    var next = node.nextElementSibling;
    if (next) {
      var range = next.querySelector && next.querySelector('input[type="range"]');
      if (range && String(range.max) === '2.5') next.style.display = 'none';
    }
  }

  function run() {
    var host = document.getElementById('inspector');
    if (!host) return;
    var selects = host.querySelectorAll('select');
    for (var i = 0; i < selects.length; i += 1) {
      var sel = selects[i];
      var isTransition = false;
      for (var j = 0; j < sel.options.length; j += 1) {
        if (sel.options[j].value === 'dissolve') { isTransition = true; break; }
      }
      if (isTransition) hideRow(host, sel);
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
