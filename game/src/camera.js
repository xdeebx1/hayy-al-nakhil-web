// الكاميرا: كاميرا شخص ثالث + كاميرا عربية، مع منع اختراق المباني
import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class CameraRig {
  constructor(camera, colliders) {
    this.camera = camera;
    this.colliders = colliders;
    this.yaw = Math.PI;         // اتجاه النظر الأفقي
    this.pitch = 0.17;
    this.dist = 5.0;
    this.targetDist = 5.0;
    this.mode = 'foot';
    this._target = new THREE.Vector3();
    this._desired = new THREE.Vector3();
    this._ray = new THREE.Raycaster();
    this._autoCenter = 0;
    this.shakeT = 0;
    this.shakeAmp = 0;
  }

  setMode(mode) {
    this.mode = mode;
    this.targetDist = mode === 'car' ? 9.0 : 5.0;
    this.pitch = mode === 'car' ? 0.24 : 0.17;
  }

  addShake(amp) { this.shakeAmp = Math.max(this.shakeAmp, amp); this.shakeT = 0.35; }

  update(dt, { input, player, car }) {
    const m = input.takeMouse();
    const w = input.takeWheel();
    const sens = 0.0026;
    this.yaw -= m.x * sens;
    this.pitch = clamp(this.pitch + m.y * sens * 0.85, -0.42, 1.05);
    if (Math.abs(m.x) > 0.5) this._autoCenter = 1.2;
    if (this._autoCenter > 0) this._autoCenter -= dt;

    if (w !== 0) this.targetDist = clamp(this.targetDist + w * 0.006, 2.4, 13);
    this.dist += (this.targetDist - this.dist) * clamp(8 * dt, 0, 1);

    let target, lookAhead = 0;
    if (this.mode === 'car' && car) {
      // كاميرا العربية: ترجع تلقائيًا ورا العربية
      if (this._autoCenter <= 0) this.yaw = lerpAngle(this.yaw, car.yaw, clamp(2.6 * dt, 0, 1));
      target = this._target.copy(car.pos).add(new THREE.Vector3(0, 1.5, 0));
      lookAhead = 5.5;
      this.pitch = clamp(this.pitch, 0.05, 0.7);
    } else {
      target = this._target.copy(player.pos).add(new THREE.Vector3(0, 1.45, 0));
    }

    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const off = new THREE.Vector3(-Math.sin(this.yaw) * cp, sp, -Math.cos(this.yaw) * cp).multiplyScalar(this.dist);
    this._desired.copy(target).add(off);

    // منع الكاميرا من دخول المباني
    const dir = this._desired.clone().sub(target);
    const len = dir.length();
    dir.normalize();
    this._ray.set(target, dir);
    this._ray.far = len;
    const hits = this._ray.intersectObjects(this.colliderMeshes || [], false);
    if (hits.length) {
      const d = Math.max(0.8, hits[0].distance - 0.35);
      this._desired.copy(target).addScaledVector(dir, d);
    }
    if (this._desired.y < 0.6) this._desired.y = 0.6;

    const k = 1 - Math.exp(-16 * dt);
    this.camera.position.lerp(this._desired, k);
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * this.shakeT * 0.25;
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }

    const look = target.clone().addScaledVector(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), lookAhead);
    this.camera.lookAt(look);
  }
}
