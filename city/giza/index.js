// منطقة الجيزة — واجهة الاستقبال. الوكيل المسؤول عن الجيزة بيحط ملفه هنا بدل ده.
// العقد: createGiza({ width, height }) -> { mount, unmount, resize, setHour, render, update, dispose, views, setView }
import * as THREE from 'three';

export function createGiza({ width = 1280, height = 720 } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xbcd0da);
  const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 4000);
  camera.position.set(0, 6, 26);
  camera.lookAt(0, 4, 0);
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.4);
  sun.position.set(-40, 60, 30);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xcfe0ea, 0xc2a878, 1.2));
  // أرض مستوية مؤقتة — مش مباني ولا أهرامات، دي مساحة الوكيل التاني
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000),
    new THREE.MeshStandardMaterial({ color: 0xd8c49c, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  let renderer = null, host = null, raf = 0, last = 0;
  const views = {
    panorama: { pos: [0, 6, 26], look: [0, 4, 0] },
    wide: { pos: [0, 18, 60], look: [0, 6, 0] },
  };
  function applyView(name) {
    const v = views[name];
    if (!v) return false;
    camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
    camera.lookAt(v.look[0], v.look[1], v.look[2]);
    return true;
  }
  function tick(t) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    update(dt);
    render();
  }
  function update() {}
  function render() { if (renderer) renderer.render(scene, camera); }
  return {
    views,
    setView: applyView,
    setHour() {},
    mount(container) {
      host = container;
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(1);
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
    unmount() { cancelAnimationFrame(raf); if (renderer && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement); },
    resize(w, h) { width = w; height = h; if (renderer) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); } },
    render,
    update,
    dispose() { cancelAnimationFrame(raf); if (renderer) renderer.dispose(); },
  };
}
