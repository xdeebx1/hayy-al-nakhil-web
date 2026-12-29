// نسيج مولّد بالكود: واجهات مبانٍ (مع خريطة إضاءة للنوافذ)، لافتات عربية
import * as THREE from 'three';

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(ctx, w, h, amount, rand) {
  for (let i = 0; i < amount; i++) {
    const x = rand() * w, y = rand() * h, r = rand() * 2.5 + 0.4;
    ctx.fillStyle = rand() > 0.5 ? `rgba(0,0,0,${0.03 + rand() * 0.05})` : `rgba(255,255,255,${0.02 + rand() * 0.04})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
}

// نسيج واجهة 8م × 8م (4 نوافذ 2×2) + خريطة emissive
export function makeFacade(opts = {}) {
  const {
    style = 'residential', wall = '#c8bda9', wall2 = null,
    glass = '#26364d', seed = 1, litChance = 0.42, warm = true,
  } = opts;
  const S = 1024, PXM = S / 8;              // 128 بكسل لكل متر
  const rand = mulberry32(seed * 7919 + 13);

  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d');
  const e = document.createElement('canvas'); e.width = e.height = S;
  const ectx = e.getContext('2d');
  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, S, S);

  // خلفية الجدار
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, wall);
  g.addColorStop(1, wall2 || wall);
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  noise(ctx, S, S, 2600, rand);

  const floors = 2, cols = 2;
  const cellW = S / cols, cellH = S / floors;

  for (let fy = 0; fy < floors; fy++) {
    for (let cx = 0; cx < cols; cx++) {
      const ox = cx * cellW, oy = fy * cellH;
      // خط الأرضية
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.fillRect(ox, oy + cellH - 6, cellW, 6);

      let wx, wy, ww, wh;
      if (style === 'glass') { wx = ox + 8; wy = oy + 10; ww = cellW - 16; wh = cellH - 30; }
      else if (style === 'concrete') { wx = ox + 26; wy = oy + 34; ww = cellW - 52; wh = cellH - 96; }
      else if (style === 'local') { wx = ox + 40; wy = oy + 40; ww = cellW - 80; wh = cellH - 110; }
      else { wx = ox + 44; wy = oy + 46; ww = cellW - 88; wh = cellH - 120; }

      // إطار النافذة
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(wx - 7, wy - 7, ww + 14, wh + 14);
      // الزجاج
      const gg = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      gg.addColorStop(0, glass);
      gg.addColorStop(0.45, '#4a6482');
      gg.addColorStop(0.5, '#7f9ab5');
      gg.addColorStop(0.56, glass);
      gg.addColorStop(1, '#16202e');
      ctx.fillStyle = gg; ctx.fillRect(wx, wy, ww, wh);
      // شبكة الزجاج
      ctx.strokeStyle = 'rgba(15,20,28,0.55)'; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2);
      ctx.stroke();
      // حافة سفلية
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(wx - 8, wy + wh + 4, ww + 16, 6);

      if (style === 'local') {
        ctx.strokeStyle = 'rgba(120,95,70,0.9)'; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.arc(wx + ww / 2, wy + wh * 0.72, ww / 2, Math.PI, 0); ctx.stroke();
      }
      if (style === 'residential' && rand() > 0.55) {
        // مكيف على الحائط
        ctx.fillStyle = '#d9d9d4'; ctx.fillRect(wx + ww - 46, wy + wh + 16, 54, 34);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(wx + ww - 42, wy + wh + 22, 46, 6);
      }

      // نافذة مضاءة؟
      if (rand() < litChance) {
        const warmCol = warm ? (rand() > 0.7 ? '#cfe0ff' : '#ffd9a0') : '#e8f0ff';
        const gg2 = ectx.createRadialGradient(wx + ww / 2, wy + wh / 2, 4, wx + ww / 2, wy + wh / 2, ww * 0.75);
        gg2.addColorStop(0, warmCol);
        gg2.addColorStop(1, 'rgba(0,0,0,0)');
        ectx.fillStyle = gg2; ectx.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
        ectx.fillStyle = warmCol;
        ectx.globalAlpha = 0.9; ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4); ectx.globalAlpha = 1;
        // شبكة داكنة فوق الإضاءة
        ectx.strokeStyle = 'rgba(0,0,0,0.65)'; ectx.lineWidth = 5;
        ectx.beginPath();
        ectx.moveTo(wx + ww / 2, wy); ectx.lineTo(wx + ww / 2, wy + wh);
        ectx.moveTo(wx, wy + wh / 2); ectx.lineTo(wx + ww, wy + wh / 2);
        ectx.stroke();
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const emissiveMap = new THREE.CanvasTexture(e);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping;
  return { map, emissiveMap };
}

// لافتة عربية
export function makeSign(text, opts = {}) {
  const { bg = '#0f2a4a', fg = '#ffd9a0', w = 512, h = 160, sub = '', border = '#ffb454' } = opts;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, bg); g.addColorStop(1, '#050a14');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = border; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.font = `700 ${Math.round(h * (sub ? 0.42 : 0.52))}px "Segoe UI", Tahoma, "Noto Naskh Arabic", sans-serif`;
  ctx.fillText(text, w / 2, h * (sub ? 0.42 : 0.52));
  if (sub) {
    ctx.font = `400 ${Math.round(h * 0.2)}px "Segoe UI", Tahoma, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(sub, w / 2, h * 0.76);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// لوحة إعلانية طويلة
export function makeBillboard(text, opts = {}) {
  const { w = 512, h = 320, top = '#12203a', bottom = '#ff8a3d', fg = '#ffffff' } = opts;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.direction = 'rtl';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.font = '800 74px "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
