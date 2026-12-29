// اللاعب: حركة كابسولة + raycast للأرض + دمج أنيميشن حسب السرعة
import * as THREE from 'three';
import { buildCharacter } from './character.js';

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

export class Player {
  constructor(scene, look) {
    this.char = buildCharacter(look);
    this.root = this.char.root;
    this.root.name = 'player';
    scene.add(this.root);

    this.pos = new THREE.Vector3(0, 0.19, 0);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.radius = 0.36;
    this.eyeHeight = 1.5;
    this.grounded = true;
    this.vy = 0;
    this.speed = 0;
    this.walkSpeed = 3.4;
    this.runSpeed = 7.4;
    this.jumpSpeed = 7.6;
    this.gravity = -23;
    this._ray = new THREE.Raycaster();
    this._ray.far = 6;
    this._down = new THREE.Vector3(0, -1, 0);
    this._origin = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this.hidden = false;
  }

  setVisible(v) {
    this.hidden = !v;
    this.root.visible = v;
  }

  groundHeight(x, z, groundMeshes) {
    this._origin.set(x, this.pos.y + 2.2, z);
    this._ray.set(this._origin, this._down);
    const hits = this._ray.intersectObjects(groundMeshes, false);
    if (hits.length) return hits[0].point.y;
    return 0;
  }

  update(dt, ctx) {
    const { input, camYaw, colliders, groundMeshes } = ctx;
    const ax = input.axis();
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);

    let mx = fx * -ax.z + rx * ax.x;
    let mz = fz * -ax.z + rz * ax.x;
    const mlen = Math.hypot(mx, mz);
    if (mlen > 0.001) { mx /= mlen; mz /= mlen; }

    const wantRun = input.run();
    const targetSpeed = mlen > 0.001 ? (wantRun ? this.runSpeed : this.walkSpeed) : 0;
    const accel = this.grounded ? 22 : 7;
    const targetVX = mx * targetSpeed, targetVZ = mz * targetSpeed;
    this.vel.x = lerp(this.vel.x, targetVX, clamp(accel * dt, 0, 1));
    this.vel.z = lerp(this.vel.z, targetVZ, clamp(accel * dt, 0, 1));
    if (mlen < 0.001 && this.grounded) {
      const damp = Math.exp(-9 * dt);
      this.vel.x *= damp; this.vel.z *= damp;
    }

    // نط
    if (input.down('Space') && this.grounded && !this._jumpHeld) {
      this.vy = this.jumpSpeed;
      this.grounded = false;
      this._jumpHeld = true;
      this.landTimer = 0;
    }
    if (!input.down('Space')) this._jumpHeld = false;

    this.vy += this.gravity * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vy * dt;

    // الأرض
    const gh = this.groundHeight(this.pos.x, this.pos.z, groundMeshes);
    if (this.pos.y <= gh + 0.001) {
      if (this.vy < -3.5) this.landTimer = 0.18;
      this.pos.y = gh;
      this.vy = 0;
      this.grounded = true;
    } else if (this.vy < 0 && this.pos.y - gh > 0.05) {
      this.grounded = false;
    }
    if (this.landTimer > 0) this.landTimer -= dt;

    // تصادم مع المباني (AABB)
    for (const c of colliders) {
      if (this.pos.y > c.maxY + 0.1) continue;
      const cx = clamp(this.pos.x, c.minX, c.maxX);
      const cz = clamp(this.pos.z, c.minZ, c.maxZ);
      const dx = this.pos.x - cx, dz = this.pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < this.radius * this.radius) {
        const d = Math.sqrt(d2) || 0.0001;
        if (d2 < 1e-6) {
          // داخل الصندوق: ادفع لأقرب حرف
          const pushLeft = this.pos.x - c.minX, pushRight = c.maxX - this.pos.x;
          const pushBack = this.pos.z - c.minZ, pushFront = c.maxZ - this.pos.z;
          const m = Math.min(pushLeft, pushRight, pushBack, pushFront);
          if (m === pushLeft) this.pos.x = c.minX - this.radius;
          else if (m === pushRight) this.pos.x = c.maxX + this.radius;
          else if (m === pushBack) this.pos.z = c.minZ - this.radius;
          else this.pos.z = c.maxZ + this.radius;
        } else {
          const nx = dx / d, nz = dz / d;
          const pen = this.radius - d;
          this.pos.x += nx * pen;
          this.pos.z += nz * pen;
          const vn = this.vel.x * nx + this.vel.z * nz;
          if (vn < 0) { this.vel.x -= vn * nx; this.vel.z -= vn * nz; }
        }
      }
    }

    this.speed = Math.hypot(this.vel.x, this.vel.z);

    // اتجاه الشخصية
    if (this.speed > 0.15) {
      const targetYaw = Math.atan2(this.vel.x, this.vel.z);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * clamp(14 * dt, 0, 1);
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;

    this.animate(dt);
  }

  animate(dt) {
    const a = this.char.actions;
    const sp = this.speed;
    const air = !this.grounded;
    let wIdle = clamp(1 - sp / 1.6, 0, 1);
    let wRun = clamp((sp - 3.2) / 3.0, 0, 1);
    let wWalk = clamp(sp / 3.2, 0, 1) * (1 - wRun);
    if (air) { wIdle *= 0.25; wWalk *= 0.35; wRun *= 0.3; }
    if (this.landTimer > 0) { wIdle *= 0.6; }

    a.idle.setEffectiveWeight(wIdle);
    a.walk.setEffectiveWeight(wWalk);
    a.run.setEffectiveWeight(wRun);
    a.jump.setEffectiveWeight(air ? 1 : 0);
    a.walk.timeScale = clamp(sp / 2.4, 0.55, 1.5);
    a.run.timeScale = clamp(sp / 6.2, 0.7, 1.4);
    if (air) a.jump.timeScale = 1.6;
    this.char.mixer.update(dt);
  }

  reset(x, z) {
    this.pos.set(x, 2, z);
    this.vel.set(0, 0, 0);
    this.vy = 0;
  }
}
