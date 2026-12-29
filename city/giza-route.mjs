// راوت الجيزة: كونتينر + موديول واحد. مفيش مشهد تاني على الصفحة.
import { createGiza } from './src/giza/standalone.js';

const root = document.getElementById('giza-root');
const note = document.getElementById('giza-note');

function fail(msg) {
  if (note) {
    note.style.display = 'block';
    note.textContent = 'تعذّر تشغيل منطقة الجيزة: ' + msg;
  }
}

try {
  const q = new URLSearchParams(location.search);
  const hash = new URLSearchParams((location.hash || '').replace(/^#giza\??/, ''));
  const hour = parseFloat(q.get('h') ?? hash.get('h') ?? '');
  const view = q.get('view') ?? hash.get('view');

  const app = createGiza({ width: innerWidth, height: innerHeight, basePath: '/assets/tex/giza' });
  app.mount(root);
  if (Number.isFinite(hour) && app.setHour) app.setHour(hour);
  if (view && app.setView) {
    const known = !!(app.views && Object.keys(app.views).indexOf(view) >= 0);
    app.setView(view);
    if (!known && note) { note.style.display = 'block'; note.textContent = 'المنظر "' + view + '" مش موجود. المتاح: ' + Object.keys(app.views || {}).join(' · '); }
  }
  addEventListener('resize', () => app.resize(innerWidth, innerHeight));
  addEventListener('pagehide', () => app.dispose && app.dispose());
  window.__giza = app;
} catch (e) {
  fail(e && e.message ? e.message : String(e));
}
