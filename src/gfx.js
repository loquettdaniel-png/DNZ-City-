// Tela 3D: renderizador, céu, sol, reflexos e névoa.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export const HORAS = {
  manha: { elev: 34, azim: 125, exp: 0.62, fog: 0x9fb6c8, sunCol: 0xfff3e0, sunI: 3.2, hemi: 0.55, cloud: 0.35 },
  tarde: { elev: 52, azim: 200, exp: 0.56, fog: 0xa9bccb, sunCol: 0xffffff, sunI: 3.4, hemi: 0.6, cloud: 0.5 },
  fim: { elev: 7, azim: 250, exp: 0.7, fog: 0xc7a48a, sunCol: 0xffc08a, sunI: 2.6, hemi: 0.38, cloud: 0.45 },
};

export function createGfx(canvas) {
  const mobile = matchMedia('(pointer:coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 5000);
  const sky = new Sky(); sky.scale.setScalar(4500); scene.add(sky);
  const U = sky.material.uniforms; U.rayleigh.value = 1.6; U.mieCoefficient.value = 0.004; U.mieDirectionalG.value = 0.82;
  if (U.cloudCoverage) { U.cloudDensity.value = 0.5; }
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
  const sz = mobile ? 1024 : 2048; sun.shadow.mapSize.set(sz, sz);
  const sc = sun.shadow.camera; sc.left = -45; sc.right = 45; sc.top = 45; sc.bottom = -45; sc.near = 1; sc.far = 400;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2.5; scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x55603f, 0.55); scene.add(hemi);
  scene.fog = new THREE.Fog(0xa0b8cc, 350, 2600);
  const pm = new THREE.PMREMGenerator(renderer);
  const sunDir = new THREE.Vector3();

  // reflexos: um "céu" simples com gradiente + sol + painéis claros (dá brilho bonito na pintura)
  function makeEnv(H) {
    const es = new THREE.Scene(); const g = new THREE.SphereGeometry(100, 48, 24); const col = []; const p = g.attributes.position;
    const top = new THREE.Color(0x4f86c6), hor = new THREE.Color(H.fog).lerp(new THREE.Color(0xffffff), 0.35), gnd = new THREE.Color(0x3b4232);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 100; const c = y > 0 ? hor.clone().lerp(top, Math.pow(y, 0.6)) : hor.clone().lerp(gnd, Math.min(1, -y * 4)); col.push(c.r, c.g, c.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); es.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const s = new THREE.Mesh(new THREE.SphereGeometry(5, 16, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(H.sunCol).multiplyScalar(16) })); s.position.copy(sunDir).multiplyScalar(80); es.add(s);
    for (let i = 0; i < 5; i++) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(40, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(1.6), side: THREE.DoubleSide })); const a = (i / 5) * Math.PI * 2; pl.position.set(Math.cos(a) * 85, 45, Math.sin(a) * 85); pl.lookAt(0, 0, 0); es.add(pl); }
    const t = pm.fromScene(es, 0.03).texture; es.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return t;
  }

  let H = HORAS.manha;
  function setHora(nome) {
    H = HORAS[nome] || HORAS.manha;
    const phi = THREE.MathUtils.degToRad(90 - H.elev), th = THREE.MathUtils.degToRad(H.azim);
    sunDir.setFromSphericalCoords(1, phi, th);
    U.sunPosition.value.copy(sunDir); U.turbidity && (U.turbidity.value = 6);
    if (U.cloudCoverage) U.cloudCoverage.value = H.cloud;
    sun.color.set(H.sunCol); sun.intensity = H.sunI; hemi.intensity = H.hemi;
    renderer.toneMappingExposure = H.exp; scene.fog.color.set(H.fog);
    if (scene.environment) scene.environment.dispose();
    scene.environment = makeEnv(H); scene.environmentIntensity = 0.55;
  }
  setHora('manha');

  // o sol acompanha o carro (sombra nítida perto da câmera)
  function follow(target) {
    sun.position.copy(target).addScaledVector(sunDir, 150); sun.target.position.copy(target);
  }
  function resize() {
    const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.userData.baseFov = w < h ? 78 : 60; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  return { renderer, scene, camera, sky, sun, hemi, setHora, follow, resize, mobile, U };
}
