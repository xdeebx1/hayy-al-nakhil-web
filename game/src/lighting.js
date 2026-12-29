// سماء + شمس متحركة + ضباب + إضاءة ليلية (دورة يوم كامل)
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

const PALETTE = {
  dayTop: new THREE.Color(0x3f74c8),
  dayHorizon: new THREE.Color(0xbcd6ef),
  duskTop: new THREE.Color(0x2b3c6b),
  duskHorizon: new THREE.Color(0xff9a5c),
  nightTop: new THREE.Color(0x030711),
  nightHorizon: new THREE.Color(0x0b1730),
  groundDay: new THREE.Color(0x6b5a45),
  groundNight: new THREE.Color(0x0d1018),
};

export class DayCycle {
  constructor(scene, renderer, { startHour = 15.5, dayLength = 600 } = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.dayLength = dayLength;      // ثواني حقيقية لكل 24 ساعة
    this.timeOfDay = startHour;      // ساعة 0..24
    this.timeScale = 1;
    this._sunVec = new THREE.Vector3();
    this._tmpColor = new THREE.Color();
    this._horizon = new THREE.Color();
    this._top = new THREE.Color();

    const sky = new Sky();
    sky.scale.setScalar(12000);
    const u = sky.material.uniforms;
    
    u.rayleigh.value = 1.35;
    u.mieCoefficient.value = 0.0022;
    u.mieDirectionalG.value = 0.82;
    scene.add(sky);
    this.sky = sky;

    this.sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 320;
    const S = 90;
    this.sun.shadow.camera.left = -S;
    this.sun.shadow.camera.right = S;
    this.sun.shadow.camera.top = S;
    this.sun.shadow.camera.bottom = -S;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.moon = new THREE.DirectionalLight(0x93b7ff, 0.0);
    scene.add(this.moon);

    this.hemi = new THREE.HemisphereLight(0xbcd6ef, 0x6b5a45, 0.55);
    scene.add(this.hemi);

    scene.fog = new THREE.FogExp2(0xbcd6ef, 0.0007);
    this.nightFactor = 0;
    this.sunElevation = 0;
    this.apply();
  }

  setTime(h) { this.timeOfDay = ((h % 24) + 24) % 24; this.apply(); }

  update(dt) {
    this.timeOfDay += (dt * 24 / this.dayLength) * this.timeScale;
    if (this.timeOfDay >= 24) this.timeOfDay -= 24;
    this.apply();
  }

  apply() {
    const t = this.timeOfDay;
    // زاوية الشمس: الشروق 6:00، الغروب 18:30
    const dayT = (t - 6) / 12.5;                        // 0..1 خلال النهار
    const elevation = Math.sin(clamp(dayT, -0.35, 1.35) * Math.PI) * 68;
    const azimuth = 100 + dayT * 180;
    this.sunElevation = elevation;

    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    this._sunVec.setFromSphericalCoords(1, phi, theta);
    this.sky.material.uniforms.sunPosition.value.copy(this._sunVec);

    const dayness = clamp((elevation + 4) / 22, 0, 1);       // 0 ليل ← 1 نهار
    const dusk = clamp(1 - Math.abs(elevation) / 16, 0, 1) * clamp((elevation + 8) / 8, 0, 1);
    this.nightFactor = clamp(1 - (elevation + 2) / 14, 0, 1);

    // ألوان السماء/الضباب
    this._horizon.copy(PALETTE.nightHorizon).lerp(PALETTE.dayHorizon, dayness).lerp(PALETTE.duskHorizon, dusk * 0.75);
    this._top.copy(PALETTE.nightTop).lerp(PALETTE.dayTop, dayness).lerp(PALETTE.duskTop, dusk * 0.5);
    if (this.scene.fog) {
      this.scene.fog.color.copy(this._horizon).lerp(this._top, 0.35);
      this.scene.fog.density = lerp(0.0007, 0.00035, dayness);
    }

    // شمس
    this.sun.intensity = lerp(0.0, 3.2, Math.pow(dayness, 0.85));
    this._tmpColor.setHSL(0.09 + 0.03 * dayness, 0.55 * (1 - dayness) + 0.12, 0.62 + 0.32 * dayness);
    this.sun.color.copy(this._tmpColor);
    this.sun.visible = this.sun.intensity > 0.02;

    // قمر/إضاءة ليلية خفيفة
    this.moon.intensity = this.nightFactor * 0.75;
    this.moon.position.set(-this._sunVec.x, Math.max(0.35, -this._sunVec.y + 0.6), -this._sunVec.z).multiplyScalar(120);

    // سماوي
    this.hemi.intensity = lerp(0.34, 0.5, dayness);
    this.hemi.color.copy(this._top);
    this.hemi.groundColor.copy(PALETTE.groundNight).lerp(PALETTE.groundDay, dayness);
    if (this.nightFactor > 0.4) this.hemi.color.lerp(new THREE.Color(0x40608f), 0.6 * this.nightFactor);

    this.renderer.toneMappingExposure = lerp(1.05, 0.80, dayness);
    if (this.scene.environmentIntensity !== undefined) {
      this.scene.environmentIntensity = lerp(0.06, 0.75, dayness);
    }
  }

  // تثبيت ظل الشمس حول اللاعب عشان تغطية الظل تفضل حادة
  followTarget(pos) {
    this.sun.position.set(pos.x + this._sunVec.x * 140, pos.y + this._sunVec.y * 140, pos.z + this._sunVec.z * 140);
    this.sun.target.position.set(pos.x, pos.y, pos.z);
    this.sun.target.updateMatrixWorld();
  }

  clockString() {
    const h = Math.floor(this.timeOfDay) % 24;
    const m = Math.floor((this.timeOfDay % 1) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}

// بركة أضواء لأعمدة النور: نحرك 5 أضواء بس لأقرب الأعمدة
export class LampLights {
  constructor(scene, lamps, count = 5) {
    this.scene = scene;
    this.lamps = lamps;
    this.lights = [];
    for (let i = 0; i < count; i++) {
      const l = new THREE.PointLight(0xffc98a, 0, 30, 2);
      l.castShadow = false;
      scene.add(l);
      this.lights.push(l);
    }
    this._t = 0;
  }

  update(dt, playerPos, nightFactor) {
    this._t += dt;
    const on = nightFactor > 0.12;
    for (const l of this.lights) { l.visible = on; l.intensity = on ? 26 * nightFactor : 0; }
    if (!on || this._t < 0.6) return;
    this._t = 0;
    const sorted = this.lamps
      .map((p, i) => ({ i, d: (p.x - playerPos.x) ** 2 + (p.z - playerPos.z) ** 2 }))
      .sort((a, b) => a.d - b.d);
    for (let k = 0; k < this.lights.length; k++) {
      const lamp = this.lamps[sorted[k].i];
      this.lights[k].position.set(lamp.x, lamp.y, lamp.z);
    }
  }
}
