// الشخصية: هيكل عظمي مبني بالكود + أنيميشن keyframes حقيقي (idle / walk / run / jump)
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const Q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

function bone(name, parent, pos) {
  const o = new THREE.Object3D();
  o.name = name;
  o.position.copy(pos);
  parent.add(o);
  return o;
}

function quatTrack(name, times, eulers) {
  const values = [];
  for (const e of eulers) {
    const q = Q(e[0] || 0, e[1] || 0, e[2] || 0);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, values);
}

function vecTrack(name, times, vecs) {
  const values = [];
  for (const v of vecs) values.push(v[0], v[1], v[2]);
  return new THREE.VectorKeyframeTrack(`${name}.position`, times, values);
}

function mat(color, rough = 0.72, metal = 0.0) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export const DEFAULT_LOOK = {
  skin: 0xb9825a, shirt: 0x2f6f8f, pants: 0x27313f, hair: 0x1b1410, shoe: 0x14161c,
};

// يبني شخصية كاملة مع الميكسر والأنيميشنات
export function buildCharacter(look = {}, { shadow = true } = {}) {
  const L = { ...DEFAULT_LOOK, ...look };
  const mSkin = mat(L.skin, 0.65);
  const mShirt = mat(L.shirt, 0.8);
  const mPants = mat(L.pants, 0.85);
  const mHair = mat(L.hair, 0.55);
  const mShoe = mat(L.shoe, 0.6);
  const mEye = new THREE.MeshStandardMaterial({ color: 0x101010, roughness: 0.25 });

  const root = new THREE.Object3D();
  root.name = 'character';

  const hips = bone('hips', root, V(0, 0.98, 0));
  const spine = bone('spine', hips, V(0, 0.06, 0));
  const chest = bone('chest', spine, V(0, 0.20, 0));
  const neck = bone('neck', chest, V(0, 0.30, 0));
  const head = bone('head', neck, V(0, 0.10, 0));

  // جذع
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 14), mShirt);
  torso.scale.set(1.12, 1.0, 0.72);
  torso.position.set(0, 0.06, 0);
  chest.add(torso);

  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.12, 5, 12), mPants);
  pelvis.scale.set(1.1, 1, 0.8);
  pelvis.position.set(0, 0.0, 0);
  hips.add(pelvis);

  // رأس
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.132, 18, 14), mSkin);
  headMesh.scale.set(1, 1.1, 1.02);
  headMesh.position.y = 0.02;
  head.add(headMesh);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.139, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mHair);
  hair.position.y = 0.03; hair.scale.set(1, 1.05, 1.02);
  head.add(hair);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.06, 6), mSkin);
  nose.rotation.x = Math.PI / 2; nose.position.set(0, 0.0, 0.135); head.add(nose);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), mEye);
    eye.position.set(0.05 * s, 0.045, 0.122); head.add(eye);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), mSkin);
    ear.position.set(0.13 * s, 0.0, 0.0); ear.scale.set(0.5, 1, 0.8); head.add(ear);
  }

  // أذرع
  const arms = {};
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    const shoulder = bone(`shoulder${side}`, chest, V(0.20 * s, 0.26, 0));
    shoulder.rotation.z = -0.16 * s;
    const upper = bone(`upperArm${side}`, shoulder, V(0, 0, 0));
    const upMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.18, 5, 10), mShirt);
    upMesh.position.y = -0.11; upper.add(upMesh);
    const fore = bone(`forearm${side}`, upper, V(0, -0.26, 0));
    const foreMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.049, 0.17, 5, 10), mSkin);
    foreMesh.position.y = -0.10; fore.add(foreMesh);
    const hand = bone(`hand${side}`, fore, V(0, -0.24, 0));
    const handMesh = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), mSkin);
    handMesh.scale.set(1, 1.15, 0.7); hand.add(handMesh);
    arms[side] = { upper, fore, hand };
  }

  // أرجل
  const legs = {};
  for (const s of [-1, 1]) {
    const side = s < 0 ? 'L' : 'R';
    const thigh = bone(`thigh${side}`, hips, V(0.105 * s, -0.06, 0));
    const thMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.28, 5, 10), mPants);
    thMesh.position.y = -0.19; thigh.add(thMesh);
    const shin = bone(`shin${side}`, thigh, V(0, -0.42, 0));
    const shMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.27, 5, 10), mPants);
    shMesh.position.y = -0.17; shin.add(shMesh);
    const foot = bone(`foot${side}`, shin, V(0, -0.42, 0));
    const footMesh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.25), mShoe);
    footMesh.position.set(0, 0.03, 0.055); foot.add(footMesh);
    legs[side] = { thigh, shin, foot };
  }

  root.traverse((o) => { if (o.isMesh) { o.castShadow = shadow; o.receiveShadow = true; } });

  // ---------- الأنيميشن ----------
  const clips = {};

  // وقوف: تنفّس + ميل بسيط
  {
    const t = [0, 1.6, 3.2];
    clips.idle = new THREE.AnimationClip('idle', 3.2, [
      quatTrack('spine', t, [[0.02, 0, 0], [0.05, 0.02, 0], [0.02, 0, 0]]),
      quatTrack('chest', t, [[0, 0, 0], [-0.03, -0.02, 0], [0, 0, 0]]),
      quatTrack('head', t, [[0, 0.05, 0], [0, -0.04, 0], [0, 0.05, 0]]),
      quatTrack('upperArmL', t, [[0.06, 0, 0.05], [0.1, 0, 0.08], [0.06, 0, 0.05]]),
      quatTrack('upperArmR', t, [[0.06, 0, -0.05], [0.1, 0, -0.08], [0.06, 0, -0.05]]),
      quatTrack('forearmL', t, [[-0.22, 0, 0], [-0.3, 0, 0], [-0.22, 0, 0]]),
      quatTrack('forearmR', t, [[-0.22, 0, 0], [-0.3, 0, 0], [-0.22, 0, 0]]),
      vecTrack('hips', t, [[0, 0.98, 0], [0, 0.985, 0], [0, 0.98, 0]]),
    ]);
  }

  // مشي
  {
    const t = [0, 0.25, 0.5, 0.75, 1.0];
    clips.walk = new THREE.AnimationClip('walk', 1.0, [
      quatTrack('thighL', t, [[-0.55, 0, 0], [-0.1, 0, 0], [0.45, 0, 0], [0.1, 0, 0], [-0.55, 0, 0]]),
      quatTrack('thighR', t, [[0.45, 0, 0], [0.1, 0, 0], [-0.55, 0, 0], [-0.1, 0, 0], [0.45, 0, 0]]),
      quatTrack('shinL', t, [[0.15, 0, 0], [0.55, 0, 0], [0.85, 0, 0], [0.35, 0, 0], [0.15, 0, 0]]),
      quatTrack('shinR', t, [[0.85, 0, 0], [0.35, 0, 0], [0.15, 0, 0], [0.55, 0, 0], [0.85, 0, 0]]),
      quatTrack('footL', t, [[0.15, 0, 0], [-0.15, 0, 0], [-0.1, 0, 0], [0.1, 0, 0], [0.15, 0, 0]]),
      quatTrack('footR', t, [[-0.1, 0, 0], [0.1, 0, 0], [0.15, 0, 0], [-0.15, 0, 0], [-0.1, 0, 0]]),
      quatTrack('upperArmL', t, [[0.5, 0, 0.06], [0.1, 0, 0.06], [-0.45, 0, 0.06], [-0.05, 0, 0.06], [0.5, 0, 0.06]]),
      quatTrack('upperArmR', t, [[-0.45, 0, -0.06], [-0.05, 0, -0.06], [0.5, 0, -0.06], [0.1, 0, -0.06], [-0.45, 0, -0.06]]),
      quatTrack('forearmL', t, [[-0.35, 0, 0], [-0.25, 0, 0], [-0.4, 0, 0], [-0.3, 0, 0], [-0.35, 0, 0]]),
      quatTrack('forearmR', t, [[-0.4, 0, 0], [-0.3, 0, 0], [-0.35, 0, 0], [-0.25, 0, 0], [-0.4, 0, 0]]),
      quatTrack('spine', t, [[0.04, 0.06, 0], [0.04, 0, 0], [0.04, -0.06, 0], [0.04, 0, 0], [0.04, 0.06, 0]]),
      vecTrack('hips', t, [[0, 0.97, 0], [0, 1.0, 0], [0, 0.97, 0], [0, 1.0, 0], [0, 0.97, 0]]),
    ]);
  }

  // جري
  {
    const t = [0, 0.17, 0.34, 0.51, 0.68];
    clips.run = new THREE.AnimationClip('run', 0.68, [
      quatTrack('thighL', t, [[-0.95, 0, 0], [-0.1, 0, 0], [0.8, 0, 0], [0.2, 0, 0], [-0.95, 0, 0]]),
      quatTrack('thighR', t, [[0.8, 0, 0], [0.2, 0, 0], [-0.95, 0, 0], [-0.1, 0, 0], [0.8, 0, 0]]),
      quatTrack('shinL', t, [[0.5, 0, 0], [1.25, 0, 0], [1.35, 0, 0], [0.7, 0, 0], [0.5, 0, 0]]),
      quatTrack('shinR', t, [[1.35, 0, 0], [0.7, 0, 0], [0.5, 0, 0], [1.25, 0, 0], [1.35, 0, 0]]),
      quatTrack('footL', t, [[0.2, 0, 0], [-0.25, 0, 0], [-0.2, 0, 0], [0.15, 0, 0], [0.2, 0, 0]]),
      quatTrack('footR', t, [[-0.2, 0, 0], [0.15, 0, 0], [0.2, 0, 0], [-0.25, 0, 0], [-0.2, 0, 0]]),
      quatTrack('upperArmL', t, [[0.95, 0, 0.1], [0.15, 0, 0.1], [-0.85, 0, 0.1], [0.0, 0, 0.1], [0.95, 0, 0.1]]),
      quatTrack('upperArmR', t, [[-0.85, 0, -0.1], [0.0, 0, -0.1], [0.95, 0, -0.1], [0.15, 0, -0.1], [-0.85, 0, -0.1]]),
      quatTrack('forearmL', t, [[-1.5, 0, 0], [-1.2, 0, 0], [-1.6, 0, 0], [-1.3, 0, 0], [-1.5, 0, 0]]),
      quatTrack('forearmR', t, [[-1.6, 0, 0], [-1.3, 0, 0], [-1.5, 0, 0], [-1.2, 0, 0], [-1.6, 0, 0]]),
      quatTrack('spine', t, [[0.16, 0.1, 0], [0.18, 0, 0], [0.16, -0.1, 0], [0.18, 0, 0], [0.16, 0.1, 0]]),
      vecTrack('hips', t, [[0, 0.95, 0], [0, 1.02, 0], [0, 0.95, 0], [0, 1.02, 0], [0, 0.95, 0]]),
    ]);
  }

  // نط (وضعية هوائية)
  {
    const t = [0, 0.22, 0.55];
    clips.jump = new THREE.AnimationClip('jump', 0.55, [
      quatTrack('thighL', t, [[-0.5, 0, 0], [-0.75, 0, 0], [-0.35, 0, 0]]),
      quatTrack('thighR', t, [[-0.35, 0, 0], [-0.55, 0, 0], [-0.2, 0, 0]]),
      quatTrack('shinL', t, [[0.9, 0, 0], [1.25, 0, 0], [0.7, 0, 0]]),
      quatTrack('shinR', t, [[0.6, 0, 0], [0.9, 0, 0], [0.45, 0, 0]]),
      quatTrack('upperArmL', t, [[-0.9, 0, 0.35], [-1.5, 0, 0.4], [-0.7, 0, 0.3]]),
      quatTrack('upperArmR', t, [[-0.9, 0, -0.35], [-1.5, 0, -0.4], [-0.7, 0, -0.3]]),
      quatTrack('forearmL', t, [[-0.4, 0, 0], [-0.9, 0, 0], [-0.35, 0, 0]]),
      quatTrack('forearmR', t, [[-0.4, 0, 0], [-0.9, 0, 0], [-0.35, 0, 0]]),
      quatTrack('spine', t, [[-0.1, 0, 0], [-0.16, 0, 0], [-0.05, 0, 0]]),
    ]);
  }

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const k of Object.keys(clips)) {
    const a = mixer.clipAction(clips[k]);
    a.play();
    a.setEffectiveWeight(k === 'idle' ? 1 : 0);
    a.enabled = true;
    actions[k] = a;
  }

  return { root, mixer, actions, clips, bones: { hips, spine, chest, neck, head, ...arms, ...legs } };
}
