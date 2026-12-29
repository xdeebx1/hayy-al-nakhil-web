// خريطة المخطط العام — تقرأ الأحياء من ملف بيانات واحد
import { DISTRICTS as D0, TYPES as T0, ARTERIALS as A0, SECONDARY as S0, ISLAND } from '../game/src/districts.js';

const W = ISLAND.width, H = ISLAND.depth, X0 = ISLAND.x0, Z0 = ISLAND.z0;
const px = (x) => x - X0;
const py = (z) => Z0 - z;

const DISTRICTS = D0.map((d) => ({ ...d, name: d.ar }));
const ARTERIALS = A0;
const SECONDARY = S0;
const PLAYER = ISLAND.spawn;
const PEAK = ISLAND.peak;
const TYPES = T0.map((t) => [t.ar, `${t.w[0]}-${t.w[1]} x ${t.d[0]}-${t.d[1]} م`, `${t.h[0]}-${t.h[1]} م`, t.note]);

function polyPoints(p) { return p.map(([x, z]) => `${px(x).toFixed(1)},${py(z).toFixed(1)}`).join(' '); }
function centroid(p) {
  let x = 0, z = 0;
  for (const [a, b] of p) { x += a; z += b; }
  return { x: x / p.length, z: z / p.length };
}

const svg = [];
svg.push(`<svg id="map" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">`);
// الأحياء
for (const d of DISTRICTS) {
  svg.push(`<polygon points="${polyPoints(d.poly)}" fill="${d.color}" fill-opacity="0.30" stroke="${d.color}" stroke-width="34" stroke-dasharray="90 60" stroke-linejoin="round"/>`);
}
// الطرق
for (const a of ARTERIALS) {
  svg.push(`<polyline points="${a.pts.map(([x, z]) => `${px(x)},${py(z)}`).join(' ')}" fill="none" stroke="#f4e3b8" stroke-opacity="0.95" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/>`);
  svg.push(`<polyline points="${a.pts.map(([x, z]) => `${px(x)},${py(z)}`).join(' ')}" fill="none" stroke="#8a5a2a" stroke-opacity="0.55" stroke-width="18" stroke-linecap="round" stroke-dasharray="60 40"/>`);
}
for (const s of SECONDARY) {
  svg.push(`<polyline points="${s.map(([x, z]) => `${px(x)},${py(z)}`).join(' ')}" fill="none" stroke="#f4e3b8" stroke-opacity="0.7" stroke-width="20" stroke-dasharray="70 55" stroke-linecap="round"/>`);
}
// أعلى نقطة
svg.push(`<g transform="translate(${px(PEAK.x)},${py(PEAK.z)})">
  <path d="M0,-70 L58,44 L-58,44 Z" fill="#3a2b1c" stroke="#f6efe0" stroke-width="8"/>
  <text x="0" y="105" class="lbl small" text-anchor="middle">أعلى نقطة ٤٧٫١ م</text>
</g>`);
// نقطة البداية
svg.push(`<g transform="translate(${px(PLAYER.x)},${py(PLAYER.z)})">
  <circle r="46" fill="#e8542f" stroke="#fff8ea" stroke-width="12"/>
  <circle r="16" fill="#fff8ea"/>
  <text x="0" y="-70" class="lbl small strong" text-anchor="middle">نقطة البداية</text>
</g>`);
// أسماء الأحياء
for (const d of DISTRICTS) {
  const c = centroid(d.poly);
  svg.push(`<g transform="translate(${px(c.x)},${py(c.z)})">
    <text class="lbl dname" text-anchor="middle">${d.name}</text>
    <text class="lbl dsub" text-anchor="middle" y="78">${d.en}</text>
  </g>`);
}
// مقياس
svg.push(`<g transform="translate(420,10120)">
  <line x1="0" y1="0" x2="2000" y2="0" stroke="#f6efe0" stroke-width="14"/>
  <line x1="0" y1="-24" x2="0" y2="24" stroke="#f6efe0" stroke-width="14"/>
  <line x1="2000" y1="-24" x2="2000" y2="24" stroke="#f6efe0" stroke-width="14"/>
  <text class="lbl small" x="1000" y="-36" text-anchor="middle">٢ كم</text>
</g>`);
// شمال
svg.push(`<g transform="translate(9050,600)">
  <path d="M0,-120 L70,80 L0,40 L-70,80 Z" fill="#f6efe0"/>
  <text class="lbl small" x="0" y="170" text-anchor="middle">ش</text>
</g>`);
svg.push(`</svg>`);

document.getElementById('mapwrap').innerHTML = svg.join('');

// مفتاح الأنواع
document.getElementById('types').innerHTML = TYPES.map(([n, f, h, w]) => `
  <tr><td class="tn">${n}</td><td>${f}</td><td>${h}</td><td class="tw">${w}</td></tr>`).join('');

// مفتاح الأحياء
document.getElementById('districts').innerHTML = DISTRICTS.map((d) => `
  <li><span class="sw" style="background:${d.color}"></span><b>${d.name}</b> — ${d.note}</li>`).join('');
