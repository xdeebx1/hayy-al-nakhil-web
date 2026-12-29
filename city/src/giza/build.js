// Geometry buckets: everything that shares a material is accumulated into one buffer, so the whole
// Giza area costs one draw call per material instead of one per object.
import * as THREE from 'three';

export function mulberry(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash3(x, y, z) {
  let h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return h - Math.floor(h);
}

export class Bucket {
  constructor({ uvScale = 6, macroScale = 110 } = {}) {
    this.p = []; this.n = []; this.uv = []; this.c = []; this.m = [];
    this.uvScale = uvScale; this.macroScale = macroScale;
    this.count = 0;
  }
  tri(a, b, c, uva, uvb, uvc, col, out) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1];
    let ny = e1[2] * e2[0] - e1[0] * e2[2];
    let nz = e1[0] * e2[1] - e1[1] * e2[0];
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    let B = b, C = c, UVB = uvb, UVC = uvc, ciB = 1, ciC = 2;
    if (out && (nx * out[0] + ny * out[1] + nz * out[2]) < 0) {
      nx = -nx; ny = -ny; nz = -nz;
      B = c; C = b; UVB = uvc; UVC = uvb; ciB = 2; ciC = 1;
    }
    const perVert = Array.isArray(col && col[0]);
    const col3 = (perVert ? col[0] : col) || [1, 1, 1];
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    const proj = (v) => (ay > ax && ay > az
      ? [v[0] / this.uvScale, v[2] / this.uvScale]
      : (ax > az ? [v[2] / this.uvScale, v[1] / this.uvScale] : [v[0] / this.uvScale, v[1] / this.uvScale]));
    const macro = (v) => (ay > ax && ay > az
      ? [v[0] / this.macroScale, v[2] / this.macroScale]
      : (ax > az ? [v[2] / this.macroScale, v[1] / this.macroScale] : [v[0] / this.macroScale, v[1] / this.macroScale]));
    const verts = [[a, uva, 0], [B, UVB, ciB], [C, UVC, ciC]];
    for (const [v, uv, ci] of verts) {
      const t = uv || proj(v);
      const mm = macro(v);
      const cc = perVert ? col[ci] : col3;
      this.p.push(v[0], v[1], v[2]);
      this.n.push(nx, ny, nz);
      this.uv.push(t[0], t[1]);
      this.m.push(mm[0], mm[1]);
      this.c.push(cc[0], cc[1], cc[2]);
    }
    this.count += 3;
  }
  quad(a, b, c, d, uvs, col, out) {
    const u = uvs || [null, null, null, null];
    this.tri(a, b, c, u[0], u[1], u[2], col, out);
    this.tri(a, c, d, u[0], u[2], u[3], col, out);
  }
  // Adds another bucket's contents (already in world space).
  merge(other) {
    this.p.push(...other.p); this.n.push(...other.n);
    this.uv.push(...other.uv); this.m.push(...other.m); this.c.push(...other.c);
    this.count += other.count;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aMacro', new THREE.Float32BufferAttribute(this.m, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
  mesh(mat, name) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.name = name || 'bucket';
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
}

// Multiply the albedo by the macro weathering map, sampled from its own attribute.
// Keeps the tiling of the base map from ever reading as a grid.
export function addMacroTint(material, strength = 1.0) {
  // Kept as a hook: the weathering is baked into vertex colours instead of a second texture sample,
  // because a custom sampler broke the stone materials on the mobile GL path.
  if (true) return material;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMacroStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aMacro;\nvarying vec2 vMacroUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMacroUv = aMacro;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uMacroMap;\nuniform float uMacroStrength;\nvarying vec2 vMacroUv;')
      .replace('#include <map_fragment>',
        '#include <map_fragment>\n' +
        'float mMacro = texture2D(uMacroMap, vMacroUv).g;\n' +
        'diffuseColor.rgb *= mix(1.0, mMacro, uMacroStrength);');
    shader.uniforms.uMacroMap = material.userData.macroMap;
  };
  material.customProgramCacheKey = () => 'macro' + strength;
  return material;
}

// Box-projected UVs are enough for the arbitrary stone shapes; this just keeps the scale sane.
export function boxUV(scale) { return { uvScale: scale }; }
