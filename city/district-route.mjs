import { createDistrict } from './src/district/scene.js';
const root = document.getElementById('district-root');
const hud = document.getElementById('district-hud');
try {
  const app = createDistrict({ width: innerWidth, height: innerHeight });
  app.mount(root);
  addEventListener('resize', () => app.resize(innerWidth, innerHeight));
  addEventListener('pagehide', () => app.dispose && app.dispose());
  if (hud) {
    const s = app.stats;
    hud.textContent = s.buildings + ' بصمة · ' + s.inside + ' جوّه المستطيل · ' + s.streets + ' شارع · WASD أو اسحب' +
      (typeof __COMMIT__ !== 'undefined' ? ' · ' + __COMMIT__ : '');
  }
  window.__district = app;
} catch (e) {
  if (hud) hud.textContent = 'تعذّر فتح الحيّ: ' + (e && e.message ? e.message : String(e));
}
