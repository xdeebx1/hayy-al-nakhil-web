// تخطيط شرائط الشارع: نمشي على محور شارع الوقوف من نقطة الوقوف في الاتجاهين،
// ونقطّع المسار إلى مقاطع مستقيمة (انحناء > ١٠° يقطع)، ونقصر كل مقطع عند الشوارع
// المتقاطعة فتبقى فجوة بعرض الشارع المتقاطع بدل تداخل سطحين على نفس المستوى.
//
// المدخلات: العقد والأضلاع وعروضها من ملفات المدينة، ونقطة الوقوف.
// المخرج: [{ x, z, angle, length, width, fromSpawn }] — كل مقطع شريط واحد للعدة.

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export function planStrips({ nodes, edges, widths, spawn, opts = {} }) {
  const {
    maxBendDeg = 10,        // انحناء يقطع المقطع
    minRun = 24,            // أقصر مقطع يستحق شريطاً
    maxRun = 320,           // أطول شريط واحد (العدة تُبنى بطول محدد)
    reach = 1400,           // أقصى مسافة نمشيها من نقطة الوقوف في كل اتجاه
    junctionGap = 1.5,      // زيادة على نصف عرض الشارع المتقاطع عند الفجوة
    turnLimitDeg = 25,      // أقصى انحراف نقبله عند عقدة لنكمل على نفس الشارع
    widthBand = [0.75, 1.35], // نبقى على نفس الشارع: نرفض ضلعاً عرضه خارج هذا النطاق حول عرض مقطع الوقوف
    widthTruth = 14.7,      // عرض الشارع المتحقق منه في الإطارات؛ ملف العروض يبالغ على هذا الشارع
  } = opts;

  // ---------------------------------------------------------------- مقاطع الأضلاع
  const segs = [];
  const atNode = new Map();          // فهرس عقدة -> قائمة أرقام مقاطع
  for (let ei = 0; ei < edges.length; ei++) {
    const e = edges[ei];
    const w = (widths && widths[ei] > 0 ? widths[ei] : e.w) || 7;
    for (let i = 0; i < e.idx.length - 1; i++) {
      const a = e.idx[i], b = e.idx[i + 1];
      const ax = nodes[a * 2], az = nodes[a * 2 + 1];
      const bx = nodes[b * 2], bz = nodes[b * 2 + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (!(len > 0.5)) continue;
      const s = { k: segs.length, a, b, ax, az, bx, bz, len, w, hd: Math.atan2(dx, dz), ei };
      segs.push(s);
      if (!atNode.has(a)) atNode.set(a, []);
      if (!atNode.has(b)) atNode.set(b, []);
      atNode.get(a).push(s.k);
      atNode.get(b).push(s.k);
    }
  }
  // درجة العقدة: كم ضلعاً مختلفاً يلمسها (شارع متقاطع = أكثر من ضلعين)
  const degree = new Map();
  for (const [n, list] of atNode) {
    const eis = new Set(list.map((k) => segs[k].ei));
    degree.set(n, eis.size);
  }
  const widthAt = new Map();         // أوسع ضلع آخر يلمس العقدة (عرض الشارع المتقاطع)
  for (const [n, list] of atNode) {
    let wmax = 0;
    for (const k of list) {
      const s = segs[k];
      if (s.ei === -1) continue;
      wmax = Math.max(wmax, s.w);
    }
    widthAt.set(n, wmax);
  }

  // ---------------------------------------------------------------- مقطع الوقوف
  let start = null, best = Infinity;
  for (const s of segs) {
    const mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2;
    const d = Math.hypot(mx - spawn[0], mz - spawn[1]);
    if (d < best) { best = d; start = s; }
  }
  if (!start) return [];
  const spawnSeg = { ei: start.ei, w: start.w, len: +start.len.toFixed(1), from: start.a, to: start.b };

  const angDiff = (a, b) => {
    let d = (a - b) * R2D;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return Math.abs(d);
  };

  // نمشي من مقطع الوقوف في اتجاهين، ونجمع مساراً منقّى من الرجوع للخلف
  function walk(from, forward) {
    const chain = [];
    let cur = from;
    let hd = forward ? from.hd : from.hd + Math.PI;
    let dist = 0;
    let node = forward ? from.b : from.a;
    chain.push({ s: from, forward });
    while (dist < reach) {
      const cands = (atNode.get(node) || []).filter((k) => segs[k] !== cur);
      let pick = null, pickD = Infinity;
      for (const k of cands) {
        const s = segs[k];
        const out = (s.a === node) ? s.hd : s.hd + Math.PI;
        const d = angDiff(out, hd);
        const wOK = s.w >= start.w * widthBand[0] && s.w <= start.w * widthBand[1];
        if (d < turnLimitDeg && wOK && d < pickD) { pickD = d; pick = s; }
      }
      if (!pick) break;
      const fwd = pick.a === node;
      chain.push({ s: pick, forward: fwd });
      dist += pick.len;
      node = fwd ? pick.b : pick.a;
      hd = fwd ? pick.hd : pick.hd + Math.PI;
      cur = pick;
    }
    return chain;
  }

  const back = walk(start, false).slice(1);      // استبعاد مقطع الوقوف نفسه
  const fwd = walk(start, true);
  const ordered = [...back.reverse().map((c) => ({ s: c.s, forward: !c.forward })), { s: start, forward: true }, ...fwd.slice(1)];

  // ---------------------------------------------------------------- تقطيع إلى مقاطع مستقيمة
  const runs = [];
  let cur = null;
  let acc = 0;
  for (const step of ordered) {
    const s = step.s;
    const hd = step.forward ? s.hd : s.hd + Math.PI;
    const junctionStart = degree.get(step.forward ? s.a : s.b) > 2;
    const junctionEnd = degree.get(step.forward ? s.b : s.a) > 2;
    if (!cur || angDiff(hd, cur.hd) > maxBendDeg || acc + s.len > maxRun) {
      if (cur && cur.len >= minRun) runs.push(cur);
      const gap0 = junctionStart ? (widthAt.get(step.forward ? s.a : s.b) || 0) / 2 + junctionGap : 0;
      cur = { hd, pts: [], len: 0, w: s.w, gap0, gap1: 0, segs: [] };
      acc = 0;
    }
    const x0 = step.forward ? s.ax : s.bx, z0 = step.forward ? s.az : s.bz;
    const x1 = step.forward ? s.bx : s.ax, z1 = step.forward ? s.bz : s.az;
    if (!cur.pts.length) cur.pts.push([x0, z0]);
    cur.pts.push([x1, z1]);
    cur.segs.push({ ei: s.ei, w: s.w, len: +s.len.toFixed(1), from: step.forward ? s.a : s.b, to: step.forward ? s.b : s.a });
    cur.len += s.len;
    acc += s.len;
    cur.w = Math.max(cur.w, s.w);
    cur.gap1 = junctionEnd ? (widthAt.get(step.forward ? s.b : s.a) || 0) / 2 + junctionGap : 0;
  }
  if (cur && cur.len >= minRun) runs.push(cur);

  // ---------------------------------------------------------------- الشريط: من منتصف المقطع ناقص الفجوات
  const out = [];
  for (const r of runs) {
    const usable = r.len - r.gap0 - r.gap1;
    if (usable < minRun) continue;
    // منتصف المقطع القابل للاستخدام على طول الخط
    const mid = r.gap0 + usable / 2;
    let acc2 = 0, px = r.pts[0][0], pz = r.pts[0][1], ang = r.hd;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1];
      const l = Math.hypot(bx - ax, bz - az);
      if (acc2 + l >= mid) {
        const t = (mid - acc2) / l;
        px = ax + (bx - ax) * t; pz = az + (bz - az) * t;
        ang = Math.atan2(bx - ax, bz - az);
        break;
      }
      acc2 += l;
    }
    // العرض: وسيط عروض المقاطع، مقيّداً بالعرض المتحقق منه — لا نوسّع الشارع لأن الملف بالغ
    const ws = r.segs.map((g) => g.w).sort((a2, b2) => a2 - b2);
    const med = ws[Math.floor(ws.length / 2)] || r.w;
    out.push({
      x: px, z: pz, angle: ang, length: Math.min(maxRun, usable), width: Math.min(med, widthTruth), fileWidth: +med.toFixed(1),
      fromSpawn: Math.hypot(px - spawn[0], pz - spawn[1]),
      segs: r.segs, wMin: Math.min(...r.segs.map((g) => g.w)), wMax: Math.max(...r.segs.map((g) => g.w)),
    });
  }
  out.spawnSeg = spawnSeg;
  return out;
}
