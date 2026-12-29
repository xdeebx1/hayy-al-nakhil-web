// حيّه الحقيقي: بصمات المباني من الداتا، شوارع من المركزات، مقياس بالمتر.
import * as THREE from 'three';
import buildingsData from './data/buildings.json';
import streetsData from './data/streets.json';
import compoundData from './data/compound.json';
import frameData from './data/frame.json';

const B = buildingsData.buildings || buildingsData;
const S = streetsData.streets || streetsData;

function prism(poly, h, y0 = 0) {
  // poly: [[x,z],...] clockwise in x-z. Shape in XY with y = -z so the extrusion lands back on +z.
  const shape = new THREE.Shape();
  poly.forEach((p, i) => (i ? shape.lineTo(p[0], -p[1]) : shape.moveTo(p[0], -p[1])));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return g;
}

function ribbon(line, width, y = 0.05) {
  const pos = [];
  const hw = width / 2;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * hw, nz = (dx / len) * hw;
    const p1 = [a[0] + nx, a[1] + nz], p2 = [a[0] - nx, a[1] - nz];
    const p3 = [b[0] + nx, b[1] + nz], p4 = [b[0] - nx, b[1] - nz];
    pos.push(p1[0], y, p1[1], p2[0], y, p2[1], p3[0], y, p3[1]);
    pos.push(p2[0], y, p2[1], p4[0], y, p4[1], p3[0], y, p3[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function merge(geos) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    const p = g.attributes.position, nn = g.attributes.normal;
    pos.set(p.array, o * 3);
    if (nn) nor.set(nn.array, o * 3);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

export function createDistrict({ width = 1280, height = 720 } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9cdd8);
  scene.fog = new THREE.Fog(0xc3d3da, 120, 620);
  const camera = new THREE.PerspectiveCamera(58, width / height, 0.1, 3000);
  // نبدأ من فوق ومن برّه الحي عشان أول فريم يبان حيّ كامل، مش جوّه بيت
  camera.position.set(-8, 42, -96);
  camera.rotation.order = 'YXZ';
  camera.lookAt(0, 6, 6);

  const hemi = new THREE.HemisphereLight(0xd6e4ec, 0xb59b74, 1.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.position.set(-90, 130, 60);
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshStandardMaterial({ color: 0xcdbb98, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const mats = {
    low: new THREE.MeshStandardMaterial({ color: 0xd9c9ab, roughness: 0.95 }),
    mid: new THREE.MeshStandardMaterial({ color: 0xcfbc9b, roughness: 0.95 }),
    tall: new THREE.MeshStandardMaterial({ color: 0xc6b291, roughness: 0.95 }),
  };
  const buckets = { low: [], mid: [], tall: [] };
  let inside = 0;
  for (const b of B) {
    if (!b.poly || b.poly.length < 3) continue;
    if (b.in_rectangle) inside++;
    const k = b.height_m >= 12 ? 'tall' : b.height_m >= 9 ? 'mid' : 'low';
    buckets[k].push(prism(b.poly, b.height_m));
  }
  for (const k of Object.keys(buckets)) {
    if (!buckets[k].length) continue;
    const m = new THREE.Mesh(merge(buckets[k]), mats[k]);
    m.castShadow = false;
    m.receiveShadow = true;
    scene.add(m);
  }

  const roadGeos = S.filter((s) => s.centreline && s.centreline.length > 1)
    .map((s) => ribbon(s.centreline, Math.max(3, s.width_m || 5), 0.06));
  if (roadGeos.length) {
    const roads = new THREE.Mesh(merge(roadGeos),
      new THREE.MeshStandardMaterial({ color: 0x8f8b85, roughness: 1 }));
    roads.receiveShadow = true;
    scene.add(roads);
  }

  // بيته: البصمة + السور + البوابة
  if (compoundData && compoundData.footprint_poly) {
    const house = new THREE.Mesh(prism(compoundData.footprint_poly, compoundData.height_m || 15.2),
      new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.9 }));
    house.receiveShadow = true;
    scene.add(house);
  }

  let renderer = null, host = null, raf = 0, last = 0, yaw = camera.rotation.y, pitch = camera.rotation.x;
  const keys = {};
  let drag = null;
  function look(dx, dy) {
    yaw -= dx * 0.0032;
    pitch = Math.max(-1.2, Math.min(1.1, pitch - dy * 0.0028));
  }
  function step(dt) {
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const sp = keys.ShiftLeft ? 34 : 9;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    camera.position.x += (-s * f + c * r) * sp * dt;
    camera.position.z += (-c * f - s * r) * sp * dt;
    camera.position.y += ((keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0)) * sp * dt;
    camera.rotation.set(pitch, yaw, 0);
  }
  function tick(t) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    step(dt);
    if (renderer) renderer.render(scene, camera);
  }
  return {
    scene, camera, stats: { buildings: B.length, inside, streets: S.length, frame: frameData },
    mount(container) {
      host = container;
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(1);
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);
      const cv = renderer.domElement;
      cv.style.touchAction = 'none';
      addEventListener('keydown', (e) => { keys[e.code] = true; });
      addEventListener('keyup', (e) => { keys[e.code] = false; });
      cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
      cv.addEventListener('pointermove', (e) => {
        if (!drag) return;
        look(e.clientX - drag.x, e.clientY - drag.y);
        drag = { x: e.clientX, y: e.clientY };
      });
      addEventListener('pointerup', () => { drag = null; });
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
    resize(w, h) { width = w; height = h; if (renderer) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); } },
    dispose() { cancelAnimationFrame(raf); if (renderer) renderer.dispose(); },
  };
}
