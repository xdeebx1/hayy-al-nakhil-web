import * as THREE from 'three';

const VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w; // always on the far plane
}`;

const FRAG = /* glsl */`
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith, uHorizon, uHaze, uSunColor;
uniform vec3 uSunDir;
uniform float uSunPower, uNight, uCloud, uHazeAmount;
uniform sampler2D uCloudMap;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;

  // vertical gradient, tighter near the horizon
  vec3 sky = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.45));

  // haze: a thick band hugging the horizon, then a thin dust line
  float band = exp(-max(h, 0.0) * 6.5);
  sky = mix(sky, uHaze, clamp(band * uHazeAmount, 0.0, 0.92));
  sky += uHaze * 0.06 * exp(-max(h, 0.0) * 26.0);

  // below the horizon fades to a dull ground haze (ground plane covers most of it)
  sky = mix(sky, uHorizon * 0.62, smoothstep(0.0, -0.12, h));

  // clouds: faint equirect layer, stronger near the horizon and at dusk
  vec2 cuv = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(clamp(h, -1.0, 1.0)) / 3.14159265 + 0.5);
  vec3 cl = texture2D(uCloudMap, cuv).rgb;
  float clum = dot(cl, vec3(0.299, 0.587, 0.114));
  float cmask = smoothstep(0.34, 0.74, clum) * smoothstep(-0.02, 0.22, h) * uCloud;
  sky = mix(sky, mix(uHaze, uSunColor, 0.55) * (0.85 + 0.35 * clum), clamp(cmask, 0.0, 0.72));

  // sun disk + forward glow
  float d = max(dot(dir, normalize(uSunDir)), 0.0);
  float disk = smoothstep(0.99965, 0.99988, d);
  sky += uSunColor * disk * uSunPower * 9.0;
  sky += uSunColor * pow(d, 90.0) * uSunPower * 0.30;
  sky += uSunColor * pow(d, 7.0) * uSunPower * 0.16;

  // stars, fading out below the horizon band
  vec3 cell = floor(dir * 320.0);
  float r = hash(cell);
  float star = smoothstep(0.9986, 1.0, r) * smoothstep(0.02, 0.3, h) * uNight * uNight;
  sky += vec3(0.85, 0.9, 1.0) * star * 2.2;

  gl_FragColor = vec4(sky, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSky(renderer, textures, radius = 4000) {
  const uniforms = {
    uZenith: { value: new THREE.Color('#2f63b8') },
    uHorizon: { value: new THREE.Color('#cfdce9') },
    uHaze: { value: new THREE.Color('#e2e7ea') },
    uSunColor: { value: new THREE.Color('#fff3dc') },
    uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.4).normalize() },
    uSunPower: { value: 1.0 },
    uNight: { value: 0.0 },
    uCloud: { value: 0.35 },
    uHazeAmount: { value: 0.85 },
    uCloudMap: { value: textures.clouds },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: true,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.name = 'sky';

  // environment map for specular response, regenerated when the light changes
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let envRT = null;
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat);
  envScene.add(envSky);

  function updateEnvironment() {
    // على كرت شاشة برمجي (SwiftShader) توليد PMREM من مشهد السماء بيعلّق الصفحة دقائق
    if (typeof window !== 'undefined' && window.__softGL) return null;
    const rt = pmrem.fromScene(envScene, 0.02, 1, 200);
    if (envRT) envRT.dispose();
    envRT = rt;
    return rt.texture;
  }

  return { mesh, uniforms, updateEnvironment, dispose() { if (envRT) envRT.dispose(); pmrem.dispose(); } };
}
