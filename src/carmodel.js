// Carros 3D: a lataria é feita "fatiando" o carro de trás para frente (fica arredondado, não quadrado).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI;
const sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
// interpola uma tabela [[s, valor], ...] de forma suave
function curve(tab) {
  return (s) => {
    if (s <= tab[0][0]) return tab[0][1];
    for (let i = 1; i < tab.length; i++) if (s <= tab[i][0]) { const [s0, a] = tab[i - 1], [s1, b] = tab[i]; let t = (s - s0) / (s1 - s0); t = t * t * (3 - 2 * t); return a + (b - a) * t; }
    return tab[tab.length - 1][1];
  };
}

// tubo com seção "quadrada arredondada" que muda ao longo do carro
function loft(nS, nA, f, a0 = 0, a1 = 2 * PI, caps = true) {
  const full = a1 - a0 > 6.2, cols = full ? nA : nA + 1;
  const pos = [], idx = [];
  for (let i = 0; i <= nS; i++) {
    const s = i / nS, o = f(s);
    for (let j = 0; j < cols; j++) {
      const th = a0 + (a1 - a0) * (j / nA), c = Math.cos(th), sn = Math.sin(th);
      const yc = (o.yb + o.yt) / 2, h = (o.yt - o.yb) / 2, e = 2 / (o.e || 3.6);
      const y = yc + h * sp(sn, e); const taper = 1 - (o.tap || 0.1) * Math.max(0, (y - yc) / Math.max(h, 0.01));
      pos.push(o.w * sp(c, e) * taper, y, o.z);
    }
  }
  for (let i = 0; i < nS; i++) for (let j = 0; j < nA; j++) {
    const a = i * cols + j, b = i * cols + (full ? (j + 1) % nA : j + 1), c = a + cols, d = b + cols;
    idx.push(a, b, c, b, d, c);
  }
  if (caps && full) for (const [ring, flip] of [[0, true], [nS, false]]) {
    const o = f(ring / nS); const ci = pos.length / 3; pos.push(0, (o.yb + o.yt) / 2, o.z);
    for (let j = 0; j < nA; j++) { const a = ring * cols + j, b = ring * cols + (j + 1) % nA; if (flip) idx.push(ci, a, b); else idx.push(ci, b, a); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// tipos de carro: medidas da lataria e da cabine (s = 0 traseira, 1 frente)
export const TIPOS = {
  hatch: { nome: 'Hatch Turbo', L: 4.1, W: 0.92, zF: 1.3, zR: -1.28, R: 0.32, wing: 0, preco: 0,
    w: [[0, 0.84], [0.04, 0.9], [0.15, 0.93], [0.5, 0.93], [0.85, 0.9], [0.96, 0.84], [1, 0.76]],
    yt: [[0, 0.98], [0.05, 1.06], [0.2, 1.06], [0.4, 0.98], [0.62, 0.9], [0.8, 0.86], [0.95, 0.76], [1, 0.6]],
    yb: [[0, 0.32], [0.05, 0.25], [0.95, 0.25], [1, 0.3]],
    cab: { s0: 0.07, s1: 0.68, w: [[0.07, 0.74], [0.2, 0.8], [0.5, 0.82], [0.68, 0.76]], yt: [[0.07, 1.06], [0.13, 1.42], [0.45, 1.48], [0.56, 1.38], [0.68, 0.9]], roof: [0.14, 0.52] } },
  gt: { nome: 'GT Sport', L: 4.55, W: 0.99, zF: 1.47, zR: -1.42, R: 0.34, wing: 1, preco: 60000,
    w: [[0, 0.82], [0.04, 0.92], [0.14, 0.98], [0.3, 0.96], [0.5, 0.95], [0.8, 0.96], [0.93, 0.88], [1, 0.74]],
    yt: [[0, 0.94], [0.04, 1.0], [0.18, 1.0], [0.35, 0.98], [0.55, 0.9], [0.68, 0.82], [0.82, 0.8], [0.93, 0.7], [1, 0.52]],
    yb: [[0, 0.3], [0.04, 0.22], [0.96, 0.22], [1, 0.27]],
    cab: { s0: 0.22, s1: 0.7, w: [[0.22, 0.66], [0.32, 0.76], [0.48, 0.8], [0.7, 0.7]], yt: [[0.22, 0.98], [0.33, 1.2], [0.46, 1.27], [0.55, 1.22], [0.7, 0.84]], roof: [0.34, 0.56] } },
  proto: { nome: 'Protótipo LMP', L: 4.8, W: 1.0, zF: 1.6, zR: -1.5, R: 0.35, wing: 2, preco: 180000,
    w: [[0, 0.9], [0.05, 0.98], [0.3, 0.97], [0.5, 0.92], [0.75, 0.98], [0.9, 0.96], [1, 0.8]],
    yt: [[0, 0.84], [0.05, 0.9], [0.2, 0.92], [0.35, 0.78], [0.6, 0.72], [0.78, 0.76], [0.9, 0.62], [1, 0.4]],
    yb: [[0, 0.24], [0.05, 0.16], [0.96, 0.16], [1, 0.2]],
    cab: { s0: 0.3, s1: 0.72, w: [[0.3, 0.4], [0.42, 0.56], [0.55, 0.56], [0.72, 0.4]], yt: [[0.3, 0.76], [0.4, 1.06], [0.52, 1.1], [0.62, 1.02], [0.72, 0.72]], roof: [0.4, 0.58] } },
};

// cria as geometrias do carro (em metros, frente para +z)
export function carGeo(tipo) {
  const T = TIPOS[tipo], L = T.L, z0 = -L / 2;
  const W = curve(T.w), YT = curve(T.yt), YB = curve(T.yb);
  const arch = (z) => { let y = -1; for (const zw of [T.zF, T.zR]) { const dz = z - zw, ra = T.R + 0.1; if (Math.abs(dz) < ra) y = Math.max(y, T.R + Math.sqrt(ra * ra - dz * dz) * 1.04); } return y; };
  const body = loft(120, 44, (s) => { const z = z0 + s * L; return { z, w: W(s) * T.W, yt: YT(s), yb: Math.max(YB(s), Math.min(arch(z), YT(s) - 0.05)), e: 3.4, tap: 0.12 }; });
  const C = T.cab, CW = curve(C.w), CT = curve(C.yt);
  const cabF = (s) => { const ss = C.s0 + s * (C.s1 - C.s0); return { z: z0 + ss * L, w: CW(ss) * T.W, yb: YT(ss) - 0.08, yt: Math.max(YT(ss) - 0.02, CT(ss)), e: 3.2, tap: 0.28 }; };
  const glass = loft(40, 36, cabF);
  const roof = loft(24, 16, (s) => { const ss = C.roof[0] + s * (C.roof[1] - C.roof[0]); const o = cabF((ss - C.s0) / (C.s1 - C.s0)); return { ...o, w: o.w * 1.015, yt: o.yt + 0.012, yb: o.yb + 0.012 }; }, 0.2 * PI, 0.8 * PI, false);
  // partes pretas: assoalho, grade, difusor, retrovisores
  const blk = [];
  blk.push(new THREE.BoxGeometry(T.W * 1.55, 0.18, L * 0.9).translate(0, 0.24, 0));
  blk.push(new THREE.BoxGeometry(T.W * 1.1, 0.16, 0.08).translate(0, YB(1) + 0.12, L / 2 - 0.01));
  blk.push(new THREE.BoxGeometry(T.W * 1.3, 0.14, 0.12).translate(0, YB(0) + 0.06, z0 + 0.03));
  for (const sx of [-1, 1]) {
    const sm = (C.s1 - 0.06), zm = z0 + sm * L, ym = YT(sm) + 0.12;
    blk.push(new THREE.SphereGeometry(0.1, 8, 6).scale(1.2, 0.8, 0.7).translate(sx * (CW(sm) * T.W + 0.2), ym, zm));
    blk.push(new THREE.BoxGeometry(0.2, 0.03, 0.05).translate(sx * (CW(sm) * T.W + 0.08), ym - 0.04, zm));
  }
  if (T.wing) {
    const wy = T.wing === 2 ? 1.05 : YT(0.03) + 0.22, wz = z0 + 0.18;
    blk.push(new THREE.BoxGeometry(T.W * 1.9, 0.04, 0.38).rotateX(-0.12).translate(0, wy, wz));
    for (const sx of [-1, 1]) { blk.push(new THREE.BoxGeometry(0.04, wy - YT(0.03) + 0.05, 0.16).translate(sx * 0.55, (wy + YT(0.03)) / 2, wz + 0.04)); blk.push(new THREE.BoxGeometry(0.03, 0.22, 0.44).translate(sx * T.W * 0.95, wy + 0.06, wz)); }
    if (T.wing === 2) blk.push(new THREE.BoxGeometry(0.03, 0.42, 1.2).translate(0, YT(0.2) + 0.2, z0 + 0.8));
  } else blk.push(new THREE.BoxGeometry(T.W * 1.4, 0.03, 0.22).translate(0, CT(C.s0 + 0.06) + 0.02, z0 + (C.s0 + 0.06) * L));
  const black = mergeGeometries(blk.map(g => g.index ? g.toNonIndexed() : g));
  // faróis (frente) e lanternas (trás)
  const hs = 0.93, hy = YT(hs) - 0.035, hz = z0 + hs * L;
  const head = mergeGeometries([-1, 1].map(sx => new THREE.SphereGeometry(0.5, 12, 6).scale(0.34, 0.09, 0.26).rotateX(0.3).translate(sx * W(hs) * T.W * 0.66, hy, hz).toNonIndexed()));
  const ty = YT(0.02) - 0.13;
  const tail = mergeGeometries([new THREE.BoxGeometry(T.W * 1.5, 0.07, 0.05).translate(0, ty, z0 - 0.005), ...[-1, 1].map(sx => new THREE.BoxGeometry(0.34, 0.12, 0.05).translate(sx * T.W * 0.58, ty, z0 - 0.01))].map(g => g.toNonIndexed()));
  const exh = mergeGeometries([-1, 1].map(sx => new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10).rotateX(PI / 2).translate(sx * 0.35, YB(0) + 0.06, z0 - 0.02).toNonIndexed()));
  return { body, glass, roof, black, head, tail, exh, T };
}

// roda: pneu com borda arredondada + aro com raios + pinça de freio
export function wheelGeo(R = 0.34, wd = 0.27) {
  const prof = []; const rr = 0.06;
  for (let i = 0; i <= 6; i++) { const a = -PI / 2 + (i / 6) * (PI / 2); prof.push(new THREE.Vector2(R - rr + Math.cos(a) * rr, -wd / 2 + rr + Math.sin(a) * rr)); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (PI / 2); prof.push(new THREE.Vector2(R - rr + Math.cos(a) * rr, wd / 2 - rr + Math.sin(a) * rr)); }
  prof.unshift(new THREE.Vector2(R * 0.68, -wd / 2)); prof.push(new THREE.Vector2(R * 0.68, wd / 2));
  const tire = new THREE.LatheGeometry(prof, 28).rotateZ(PI / 2);
  const rimParts = [new THREE.CylinderGeometry(R * 0.7, R * 0.7, wd * 0.8, 24, 1, true).rotateZ(PI / 2), new THREE.CylinderGeometry(R * 0.14, R * 0.14, wd * 0.9, 12).rotateZ(PI / 2)];
  for (let i = 0; i < 5; i++) rimParts.push(new THREE.BoxGeometry(0.04, R * 0.6, 0.07).translate(wd * 0.38, R * 0.32, 0).rotateX((i / 5) * PI * 2));
  for (let i = 0; i < 5; i++) rimParts.push(new THREE.BoxGeometry(0.04, R * 0.6, 0.07).translate(-wd * 0.38, R * 0.32, 0).rotateX((i / 5) * PI * 2));
  rimParts.push(new THREE.CylinderGeometry(R * 0.66, R * 0.66, 0.02, 24).rotateZ(PI / 2).translate(wd * 0.2, 0, 0), new THREE.CylinderGeometry(R * 0.66, R * 0.66, 0.02, 24).rotateZ(PI / 2).translate(-wd * 0.2, 0, 0));
  const rim = mergeGeometries(rimParts.map(g => g.index ? g.toNonIndexed() : g));
  const disc = new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.03, 20).rotateZ(PI / 2);
  return { tire, rim, disc };
}

// materiais compartilhados
let MATS = null;
export function carMats() {
  if (MATS) return MATS;
  MATS = {
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a0e13, metalness: 0.1, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.55, metalness: 0.2 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.92 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.22, metalness: 1 }),
    rimDark: new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.3, metalness: 0.9 }),
    disc: new THREE.MeshStandardMaterial({ color: 0x6c6e72, roughness: 0.5, metalness: 0.8 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.15, metalness: 1 }),
  };
  return MATS;
}
export const paintMat = (hex) => new THREE.MeshPhysicalMaterial({ color: hex, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2 });

// monta um carro completo (Group) com rodas que giram e esterçam
export function buildCar(tipo, cor, darkRims = false) {
  const G = carGeo(tipo), M = carMats(), T = G.T;
  const car = new THREE.Group(); const paint = paintMat(cor);
  const add = (g, m, sh = true) => { const me = new THREE.Mesh(g, m); me.castShadow = sh; me.receiveShadow = false; car.add(me); return me; };
  add(G.body, paint); add(G.glass, M.glass); add(G.roof, paint); add(G.black, M.black); add(G.exh, M.chrome, false);
  const headM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0.4, roughness: 0.1 });
  const tailM = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1010, emissiveIntensity: 0.5, roughness: 0.3 });
  add(G.head, headM, false); add(G.tail, tailM, false);
  const W = wheelGeo(T.R, T.R * 0.8); const wheels = [];
  const wx = T.W * 0.86;
  for (const [x, z, front] of [[wx, T.zF, 1], [-wx, T.zF, 1], [wx, T.zR, 0], [-wx, T.zR, 0]]) {
    const steer = new THREE.Group(); steer.position.set(x, T.R, z); car.add(steer);
    const spin = new THREE.Group(); steer.add(spin);
    const t = new THREE.Mesh(W.tire, M.tire); t.castShadow = true; spin.add(t); spin.add(new THREE.Mesh(W.rim, darkRims ? M.rimDark : M.rim));
    const d = new THREE.Mesh(W.disc, M.disc); d.position.x = -Math.sign(x) * 0.02; steer.add(d);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.2), new THREE.MeshStandardMaterial({ color: 0xc0221a, roughness: 0.4 })); cal.position.set(-Math.sign(x) * 0.06, T.R * 0.45, front ? -0.05 : 0.05); steer.add(cal);
    wheels.push({ steer, spin, front });
  }
  car.userData = { wheels, paint, headM, tailM, T };
  return car;
}
export function setCarColor(car, hex) { car.userData.paint.color.set(hex); }
