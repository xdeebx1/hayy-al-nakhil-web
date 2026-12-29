import * as THREE from 'three';

// Los Angeles intersection signals: the signal does not stand on the corner, it hangs out over the
// lanes from a long mast arm. That arm, with two heads and a street-name plate on it, is the single
// most recognisable piece of American street furniture after the palm.
//
//   const sig = createMastArmSignal(kit, { side: 1, z: 18, armLength: 10, streetName: 'PALM AVE' });
//   sig.userData.setPhase('green');
//
// Placement takes the kit's frame: the pole stands on the sidewalk at `inset` from the kerb and the
// arm reaches out over the carriageway, so the head sits above the lane centre, never above the kerb.

const POLE_H = 6.6;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function streetPlate(text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#12503a'; g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#e8e6df'; g.lineWidth = 5; g.strokeRect(7, 7, 498, 114);
  g.fillStyle = '#f2f0e9';
  g.font = 'bold 62px Helvetica, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function createMastArmSignal(kit, opts = {}) {
  const {
    side = 1,
    z = 0,
    inset = 0.75,              // pole centre inset from the kerb, on the sidewalk
    armLength = 10.5,
    height = POLE_H,
    streetName = 'PALM AVE',
    armRise = 0.42,            // the arm lifts slightly toward its tip
    seed = 3,
  } = opts;
  const rnd = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'mast-arm-signal';

  const L = kit.lines;
  const poleX = side * (L.halfW + L.kerbWidth + inset);
  const out = -side;                       // toward the road centre
  const base = kit.onWalk(side, z, inset);

  // LA poles and arms are a dark olive grey; the heads are the same, with black hoods
  const metal = new THREE.MeshStandardMaterial({ color: 0x4a4f47, roughness: 0.62, metalness: 0.45 });
  const housing = new THREE.MeshStandardMaterial({ color: 0x2b2e2a, roughness: 0.7, metalness: 0.3 });
  const hood = new THREE.MeshStandardMaterial({ color: 0x1d201d, roughness: 0.85, metalness: 0.2 });
  const lens = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0, emissive: c, emissiveIntensity: 0.05 });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, height, 14, 1), metal);
  pole.position.set(base.x, base.y + height / 2, base.z);
  pole.castShadow = true; pole.receiveShadow = true;
  group.add(pole);

  // footing
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.16, 12, 1), new THREE.MeshStandardMaterial({ color: 0x9d978c, roughness: 0.95 }));
  foot.position.set(base.x, base.y + 0.08, base.z);
  foot.receiveShadow = true;
  group.add(foot);

  // the arm: two tubes, the upper one the load path, the lower one the brace, joined at the tip
  const tipX = poleX + out * armLength;
  const armY = base.y + height - 0.35;
  const armGeo = new THREE.CylinderGeometry(0.085, 0.115, armLength, 10, 1);
  armGeo.rotateZ(Math.PI / 2);
  const arm = new THREE.Mesh(armGeo, metal);
  arm.position.set((poleX + tipX) / 2, armY + armRise / 2, base.z);
  arm.rotation.z = out > 0 ? Math.atan2(armRise, armLength) : -Math.atan2(armRise, armLength);
  arm.castShadow = true;
  group.add(arm);

  const braceLen = Math.hypot(armLength * 0.55, 1.15);
  const braceGeo = new THREE.CylinderGeometry(0.05, 0.05, braceLen, 8, 1);
  braceGeo.rotateZ(Math.PI / 2);
  const brace = new THREE.Mesh(braceGeo, metal);
  brace.position.set(poleX + out * armLength * 0.275, armY - 0.62, base.z);
  brace.rotation.z = out > 0 ? Math.atan2(1.15, armLength * 0.55) : -Math.atan2(1.15, armLength * 0.55);
  group.add(brace);

  // signal head: a housing with three lenses and a hood over each, hung from the arm
  function head(atX, kind) {
    const h = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.12, 0.26), housing);
    body.castShadow = true;
    h.add(body);
    const colours = [0xd23b2c, 0xe0a92a, 0x2f9e56];
    for (let i = 0; i < 3; i++) {
      const y = 0.36 - i * 0.36;
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.03, 16), lens(colours[i]));
      l.rotation.x = Math.PI / 2;
      l.position.set(0, y, -0.145);
      h.add(l);
      // the hood: an open half-cylinder above each lens, which is what makes the head read as a
      // signal and not as a black box
      const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 12, 1, true, Math.PI, Math.PI), hood);
      hd.rotation.x = Math.PI / 2;
      hd.position.set(0, y + 0.045, -0.20);
      hd.material.side = THREE.DoubleSide;
      h.add(hd);
    }
    // the hanger and the back plate
    const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), metal);
    hang.position.set(0, 0.68, 0);
    h.add(hang);
    h.position.set(atX, armY + armRise * ((atX - poleX) / (tipX - poleX || 1)) - 0.95, base.z);
    h.rotation.y = out > 0 ? 0 : Math.PI;
    h.userData.kind = kind;
    h.name = 'signal-head-' + kind;
    return h;
  }

  // one head near the arm's middle over the traffic lane, one out at the tip over the far lane
  const heads = [head(poleX + out * armLength * 0.46, 'through'), head(tipX - out * 0.6, 'left')];
  for (const h of heads) group.add(h);

  // street name plate on the arm, just out from the pole
  const plateMat = new THREE.MeshStandardMaterial({ map: streetPlate(streetName), roughness: 0.8, metalness: 0.1 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.46, 0.03), plateMat);
  plate.position.set(poleX + out * 1.35, armY - 0.42, base.z);
  plate.rotation.y = out > 0 ? 0 : Math.PI;
  group.add(plate);
  // the plate's other face, so it reads from both directions
  const plate2 = plate.clone();
  plate2.rotation.y += Math.PI;
  plate2.position.z = base.z + 0.001;
  group.add(plate2);

  group.userData.setPhase = (which) => {
    for (const h of heads) {
      h.children.forEach((m) => {
        if (!m.material || !m.material.emissive) return;
        const c = m.material.color.getHex();
        const on = (which === 'red' && c === 0xd23b2c) || (which === 'yellow' && c === 0xe0a92a) || (which === 'green' && c === 0x2f9e56);
        m.material.emissiveIntensity = on ? 1.6 : 0.04;
      });
    }
  };
  group.userData.setPhase('green');
  group.userData.heads = heads;
  group.userData.poleX = poleX;
  group.userData.tipX = tipX;
  group.userData.armY = armY;
  return group;
}
