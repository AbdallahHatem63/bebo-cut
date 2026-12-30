/* Bebo Cut: light/dark theme switch, saved in localStorage. */
(function () {
  'use strict';
  var KEY = 'bebotheme';
  var T = function (ar, en) { return document.documentElement.lang === 'en' ? en : ar; };
  function current() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }
  function sync() {
    var light = current() === 'light';
    document.querySelectorAll('[data-theme-btn]').forEach(function (b) {
      b.textContent = light ? T('غامق', 'Dark') : T('فاتح', 'Light');
      b.title = light ? T('التبديل للوضع الغامق', 'Switch to dark') : T('التبديل للوضع الفاتح', 'Switch to light');
    });
  }
  function apply(theme) {
    if (theme === 'light') document.documentElement.setAttribute('data-theme', 'light');
    else document.documentElement.removeAttribute('data-theme');
    try { localStorage.setItem(KEY, theme); } catch (e) {}
    sync();
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: theme } }));
  }
  function toggle() { apply(current() === 'light' ? 'dark' : 'light'); }

  function makeButton() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ghost';
    b.setAttribute('data-theme-btn', '1');
    b.onclick = toggle;
    return b;
  }

  function mount() {
    var anchor = document.getElementById('btnProjects') || document.getElementById('btnHome');
    if (anchor && anchor.parentNode && !document.getElementById('btnTheme')) {
      var b = makeButton();
      b.id = 'btnTheme';
      anchor.parentNode.insertBefore(b, anchor);
    }
    sync();
    document.addEventListener('langchange', sync);
  }

  window.BeboTheme = { apply: apply, toggle: toggle, current: current, makeButton: makeButton };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
