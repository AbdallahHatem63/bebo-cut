/* Bebo Cut: the chroma-key control is hidden until the key actually reaches the frame.
   The keyer itself works (its canvas has the green removed), but the composited frame keeps
   the green, so the control promises something the editor does not deliver. Hidden rather
   than left on screen; it comes back in the build that proves the key in an exported frame. */
(function () {
  'use strict';

  var LABELS = ['مفتاح اللون', 'جرين سكريم', 'قوة الإزالة', 'نعومة الحافة', 'Chroma key', 'Key colour'];

  function groupOf(el) {
    var n = el;
    while (n && n !== document.body) {
      if (n.classList && n.classList.contains('insp-group')) return n;
      n = n.parentElement;
    }
    return null;
  }

  function run() {
    var host = document.getElementById('inspector');
    if (!host) return;
    var groups = host.querySelectorAll('.insp-group');
    for (var i = 0; i < groups.length; i += 1) {
      var g = groups[i];
      if (g.getAttribute('data-chroma-off') === '1') continue;
      var text = g.textContent || '';
      for (var j = 0; j < LABELS.length; j += 1) {
        if (text.indexOf(LABELS[j]) !== -1) {
          g.style.display = 'none';
          g.setAttribute('data-chroma-off', '1');
          break;
        }
      }
    }
  }

  function start() {
    if (!document.getElementById('inspector')) { setTimeout(start, 400); return; }
    new MutationObserver(run).observe(document.getElementById('inspector'), { childList: true, subtree: true });
    setInterval(run, 1200);
    run();
  }

  window.BeboChromaOff = { start: start, run: run };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
