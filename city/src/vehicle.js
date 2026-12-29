// دمج عربية GLB لـ٣ ميش: لون كل جزء بيتخبز في vertex color
import * as THREE from 'three';

// دمج عربية: لون كل جزء في vertex color، و٣ مواد فقط
export const VEH_MATS = {
  body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.05 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.85 }),
  glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.35 }),
};
function mergeColored(list) {
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const g of list) {
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
    pos.set(p.array, o * 3);
    if (n) nor.set(n.array, o * 3);
    if (c) col.set(c.array, o * 3);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
export function mergeVehicle(v) {
  v.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(v.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const buckets = { body: [], metal: [], glass: [] };
  const white = new THREE.Color(1, 1, 1);
  v.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !o.material) return;
    const m = o.material;
    const cls = (m.metalness || 0) > 0.55 ? 'metal' : ((m.roughness || 1) < 0.24 ? 'glass' : 'body');
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld));
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    const c = m.color || white;
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    buckets[cls].push(g);
  });
  const kids = v.children.slice();
  for (const k of kids) v.remove(k);
  for (const cls of ['body', 'metal', 'glass']) {
    if (!buckets[cls].length) continue;
    const m = new THREE.Mesh(mergeColored(buckets[cls]), VEH_MATS[cls]);
    m.castShadow = true;
    m.receiveShadow = true;
    v.add(m);
  }
  return v;
}

