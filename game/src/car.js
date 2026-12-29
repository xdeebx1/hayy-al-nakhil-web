// العربية: موديل مبني بالكود + فيزياء أركيد (تسارع/فرملة/توجيه/انزلاق خفيف)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

export function createCarMesh(color = 0xb6302c) {
  const group = new THREE.Group();
  group.name = 'car';

  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x14161b, metalness: 0.35, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x1a2430, metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.72,
  });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc9d2dd, metalness: 1, roughness: 0.22 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x121316, roughness: 0.92 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3d0, emissive: 0xffe9b0, emissiveIntensity: 0.2, roughness: 0.3 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x6b0f10, emissive: 0xff2a1a, emissiveIntensity: 0.25, roughness: 0.4 });

  // جسم
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.84, 0.48, 4.28, 3, 0.14), paint);
  body.position.y = 0.64; group.add(body);

  const skirt = new THREE.Mesh(new RoundedBoxGeometry(1.76, 0.26, 4.0, 2, 0.08), dark);
  skirt.position.y = 0.42; group.add(skirt);

  // كابينة زجاج
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.62, 0.6, 2.5, 3, 0.2), glass);
  cabin.position.set(0, 1.08, -0.28); group.add(cabin);

  const roof = new THREE.Mesh(new RoundedBoxGeometry(1.55, 0.14, 2.42, 2, 0.07), paint);
  roof.position.set(0, 1.37, -0.36); group.add(roof);

  // كبوت + شنطة
  const hood = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.16, 1.1, 2, 0.06), paint);
  hood.position.set(0, 0.86, 1.36); hood.rotation.x = -0.06; group.add(hood);
  const trunk = new THREE.Mesh(new RoundedBoxGeometry(1.74, 0.26, 0.55, 2, 0.06), paint);
  trunk.position.set(0, 0.92, -1.85); group.add(trunk);

  // مصدّات
  const fBump = new THREE.Mesh(new RoundedBoxGeometry(1.84, 0.28, 0.3, 2, 0.08), dark);
  fBump.position.set(0, 0.5, 2.05); group.add(fBump);
  const bBump = new THREE.Mesh(new RoundedBoxGeometry(1.84, 0.28, 0.3, 2, 0.08), dark);
  bBump.position.set(0, 0.5, -2.05); group.add(bBump);

  // شبكة أمامية
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.06), chrome);
  grille.position.set(0, 0.66, 2.16); group.add(grille);

  // أنوار
  const lights = { head: [], tail: [] };
  for (const s of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), headMat);
    h.position.set(0.58 * s, 0.74, 2.14); group.add(h); lights.head.push(h);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.08), tailMat);
    t.position.set(0.6 * s, 0.78, -2.14); group.add(t); lights.tail.push(t);
  }

  // مرايا
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.12), dark);
    m.position.set(0.92 * s, 1.16, 0.72); group.add(m);
  }

  // عجلات
  const wheels = [];
  const tireGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.27, 12);
  rimGeo.rotateZ(Math.PI / 2);
  for (const sz of [1.36, -1.4]) {
    for (const sx of [-0.9, 0.9]) {
      const w = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, rubber);
      const rim = new THREE.Mesh(rimGeo, chrome);
      w.add(tire); w.add(rim);
      w.position.set(sx, 0.35, sz);
      group.add(w);
      wheels.push({ group: w, front: sz > 0, side: sx });
    }
  }

  // ظل ناعم إضافي تحت العربية
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });

  return { group, wheels, lights, materials: { paint, dark, glass, chrome, rubber, headMat, tailMat } };
}

export class Car {
  constructor(scene, { color = 0xb6302c, groundHeightAt = () => 0 } = {}) {
    const m = createCarMesh(color);
    this.mesh = m.group;
    this.wheels = m.wheels;
    this.materials = m.materials;
    scene.add(this.mesh);

    this.pos = new THREE.Vector3(0, 0, 0);
    this.yaw = 0;
    this.vel = new THREE.Vector3();
    this.speed = 0;            // سرعة أمامية (موجب = للأمام)
    this.steer = 0;
    this.steerInput = 0;
    this.wheelbase = 2.72;
    this.maxSpeed = 26;        // ~94 كم/س
    this.maxReverse = 8;
    this.occupied = false;
    this.groundHeightAt = groundHeightAt;
    this.latAccel = 0;
    this.bodyY = 0;

    // كشافات
    this.headlights = [];
    for (const s of [-1, 1]) {
      const sp = new THREE.SpotLight(0xfff0cf, 0, 60, 0.52, 0.45, 1.2);
      sp.position.set(0.55 * s, 0.78, 2.1);
      sp.target.position.set(0.9 * s, 0.2, 22);
      this.mesh.add(sp); this.mesh.add(sp.target);
      this.headlights.push(sp);
    }
  }

  setPose(x, z, yaw) {
    this.pos.set(x, this.groundHeightAt(x, z), z);
    this.yaw = yaw;
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.sync();
  }

  forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  update(dt, input, colliders, nightFactor) {
    const throttle = input.down('KeyW') || input.down('ArrowUp');
    const brake = input.down('KeyS') || input.down('ArrowDown');
    const hand = input.down('Space');
    const steerIn = (input.down('KeyA') || input.down('ArrowLeft') ? 1 : 0) - (input.down('KeyD') || input.down('ArrowRight') ? 1 : 0);

    // تسارع
    let accel = 0;
    if (throttle) {
      const r = clamp(Math.abs(this.speed) / this.maxSpeed, 0, 1);
      accel += 9.5 * (1 - r * 0.72);
    }
    if (brake) {
      if (this.speed > 0.6) accel -= 17;
      else accel -= 6.5 * clamp(1 - Math.abs(this.speed) / this.maxReverse, 0, 1);
    }
    if (hand) accel -= Math.sign(this.speed) * 9;
    if (!throttle && !brake) accel -= Math.sign(this.speed) * 1.6;

    this.speed += accel * dt;
    // مقاومة الهوا والدحرجة
    this.speed -= this.speed * 0.55 * dt;
    this.speed -= Math.sign(this.speed) * this.speed * this.speed * 0.006 * dt;
    this.speed = clamp(this.speed, -this.maxReverse, this.maxSpeed);
    if (Math.abs(this.speed) < 0.05) this.speed = 0;

    // توجيه
    const speedFactor = 1 / (1 + Math.abs(this.speed) * 0.055);
    const targetSteer = steerIn * 0.6 * speedFactor;
    this.steer = lerp(this.steer, targetSteer, clamp(9 * dt, 0, 1));

    const yawRate = (this.speed / this.wheelbase) * Math.tan(this.steer);
    this.yaw += yawRate * dt;

    const fwd = this.forward();
    // سرعة أمامية/جانبية مع انزلاق خفيف
    const lat = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const vFwd = this.vel.dot(fwd);
    const vLat = this.vel.dot(lat);
    const grip = hand ? 0.985 : clamp(1 - 6.5 * dt, 0, 1);
    const newFwd = this.speed;
    const newLat = vLat * grip + (hand ? yawRate * Math.abs(this.speed) * 0.55 : 0);
    this.vel.copy(fwd).multiplyScalar(newFwd).addScaledVector(lat, newLat);

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.latAccel = newLat - vLat;

    // تصادم
    const r = 1.15;
    for (const c of colliders) {
      const cx = clamp(this.pos.x, c.minX, c.maxX);
      const cz = clamp(this.pos.z, c.minZ, c.maxZ);
      const dx = this.pos.x - cx, dz = this.pos.z - cz;
      if (dx * dx + dz * dz < r * r) {
        const d = Math.hypot(dx, dz) || 0.0001;
        this.pos.x += (dx / d) * (r - d);
        this.pos.z += (dz / d) * (r - d);
        this.speed *= -0.18;
        this.vel.multiplyScalar(0.2);
      }
    }

    // ارتفاع الأرض
    const gh = this.groundHeightAt(this.pos.x, this.pos.z);
    this.bodyY = lerp(this.bodyY, gh, clamp(8 * dt, 0, 1));
    this.pos.y = this.bodyY;

    // أنوار ليلية
    const lightsOn = nightFactor > 0.25;
    for (const h of this.headlights) h.intensity = lightsOn ? 140 * nightFactor : 0;
    this.materials.headMat.emissiveIntensity = lightsOn ? 1.6 : 0.15;
    this.materials.tailMat.emissiveIntensity = lightsOn ? 1.2 : brake ? 1.6 : 0.25;

    this.sync(dt);
  }

  sync(dt = 0.016) {
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.yaw;
    // ميل الجسم
    const roll = clamp(-this.latAccel * 0.012, -0.09, 0.09);
    const pitch = clamp(-this.speed * 0.0006, -0.03, 0.03);
    this.mesh.rotation.z = lerp(this.mesh.rotation.z || 0, roll, clamp(6 * dt, 0, 1));
    this.mesh.rotation.x = lerp(this.mesh.rotation.x || 0, pitch, clamp(6 * dt, 0, 1));

    for (const w of this.wheels) {
      w.group.rotation.x += (this.speed / 0.35) * dt;
      if (w.front) w.group.rotation.y = this.steer;
    }
  }

  kmh() { return Math.abs(this.speed) * 3.6; }

  // نقطة نزول اللاعب جانب العربية
  exitPoint() {
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    return this.pos.clone().addScaledVector(right, -1.9);
  }

  seatPoint() {
    return this.pos.clone();
  }
}
