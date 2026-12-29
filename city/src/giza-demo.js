// Reference route, built to the lead's contract:
//   createGiza({ width, height }) -> mount(container) -> setHour(h) if ?h= -> setView(v) if given
//   dispose() on pagehide. Deep link: #giza?view=sphinx or ?view=sphinx
import { createGiza } from './giza/standalone.js';

function fail(msg) {
  let el = document.getElementById('giza-error');
  if (!el) {
    el = document.createElement('div');
    el.id = 'giza-error';
    document.body.appendChild(el);
  }
  el.dir = 'rtl';
  el.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;' +
    'padding:24px;text-align:center;background:#14110d;color:#f3ece0;font:600 16px/1.7 system-ui,sans-serif';
  el.textContent = msg;
}

try {
  const qs = new URLSearchParams(location.search);
  const hash = new URLSearchParams((location.hash.split('?')[1] || ''));
  const view = qs.get('view') || hash.get('view') || qs.get('cam') || null;
  const hourRaw = qs.get('h') !== null ? qs.get('h') : (qs.get('t') !== null ? qs.get('t') : hash.get('h'));
  const host = document.getElementById('app') || document.body;

  const giza = createGiza({
    width: host.clientWidth || window.innerWidth,
    height: host.clientHeight || window.innerHeight,
    basePath: new URL('/assets/tex/giza', location.href).href,
  });
  giza.mount(host);
  if (hourRaw !== null && hourRaw !== undefined) giza.setHour(parseFloat(hourRaw));
  if (view) giza.setView(view);
  window.__giza = giza;
  window.addEventListener('resize', () => giza.resize(host.clientWidth, host.clientHeight));
  window.addEventListener('pagehide', () => giza.dispose());
  const boot = document.getElementById('boot');
  if (boot) boot.classList.add('gone');
} catch (e) {
  console.error(e);
  fail('المشهد ماقدرش يقوم: ' + (e && e.message ? e.message : e));
}
