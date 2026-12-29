// يقيس جذع كل نوع من الهندسة نفسها: القطر عند ارتفاع الصدر ١٫٣ م، والارتفاع الكلي.
import * as THREE from 'three';
import { createTree } from '../ground/src/vegetation/index.js';
import { speciesOf, crownRadiusOf } from '../ground/src/vegetation/species.js';

const CASES = [
  ['londonPlane', 14.5], ['ficus', 9.5], ['olive', 6.2], ['mexicanFanPalm', 16], ['canaryPalm', 11],
];
const out = [];
for (const [kind, h] of CASES) {
  const g = createTree(kind, h, 1234);
  g.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g);
  const centre = new THREE.Vector3((bb.min.x + bb.max.x) / 2, 0, (bb.min.z + bb.max.z) / 2);
  // كل رأس داخل شريحة ١٠ سم حول ١٫٣ م: أقصى بعد أفقي عن محور الشجرة
  let r13 = 0, rBase = 0, n = 0;
  g.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    if (!/trunk|stem|limb/i.test(o.name) && o.parent !== g && o.parent?.parent !== g) return;
    const pos = o.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const d = Math.hypot(v.x - centre.x, v.z - centre.z);
      if (Math.abs(v.y - 1.3) < 0.05) { r13 = Math.max(r13, d); n++; }
      if (v.y < 0.35) rBase = Math.max(rBase, d);
    }
  });
  out.push({
    kind, height: h, builtHeight: +(bb.max.y).toFixed(2),
    trunkDiaAt1_3m: +(r13 * 2).toFixed(3), trunkDiaAtBase: +(rBase * 2).toFixed(3),
    crownRadiusNominal: +crownRadiusOf(speciesOf(kind)).toFixed(2), vertsInSlice: n,
    names: [...new Set((() => { const a = []; g.traverse((o) => o.isMesh && a.push(o.name || '(unnamed)')); return a; })())].slice(0, 6),
  });
}
console.log(JSON.stringify(out, null, 1));
