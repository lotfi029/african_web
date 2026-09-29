/*
 * docs/42 Phase 4 — applies a visitor's saved theme before first paint, so a
 * hard reload never flashes the wrong one. Loaded render-blocking from
 * <head> (src/index.html); same-origin, so `script-src 'self'` allows it and
 * no inline script is needed. Kept tiny and dependency-free on purpose.
 *
 * Only an explicit choice is stored ('light' | 'dark', key `theme`); with
 * nothing stored the page follows the device through the
 * prefers-color-scheme copy of the dark tokens (tokens.css), and no
 * data-theme attribute is set. core/theme.service.ts owns everything after
 * bootstrap, using the same key and attribute.
 */
(function () {
  var theme = null;
  try {
    var saved = localStorage.getItem('theme');
    if (saved === 'light' || saved === 'dark') theme = saved;
  } catch (e) {
    // Storage blocked (private mode, sandboxed frame): follow the device.
  }
  var root = document.documentElement;
  if (theme) root.setAttribute('data-theme', theme);
  var dark = theme ? theme === 'dark' : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0E1716' : '#FFFFFF');
})();
