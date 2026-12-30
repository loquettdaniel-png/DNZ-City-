// Física dos carros (aceleração, freio, aderência, derrapagem, batidas) e pilotos do computador.
import { HW } from './track.js';
import { TIPOS } from './carmodel.js';

export const BASE = {
  hatch: { acc: 8.6, top: 60, grip: 13.5, brake: 15 },
  gt: { acc: 10.8, top: 73, grip: 16, brake: 18 },
  proto: { acc: 13.2, top: 87, grip: 19.5, brake: 22 },
};
export function specFor(tipo, up = {}) {
  const b = BASE[tipo], m = up.motor || 0, p = up.pneus || 0, f = up.freios || 0;
  return { acc: b.acc * (1 + 0.05 * m), top: b.top * (1 + 0.03 * m), grip: b.grip * (1 + 0.045 * p), brake: b.brake * (1 + 0.07 * f), R: TIPOS[tipo].R };
}

const GEARS = [0.2, 0.34, 0.48, 0.63, 0.8, 1.02];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function newCar(S, slot, spec, ai = null) {
  const g = S.grid[slot]; const i = g.i;
  return { x: S.x[i] + S.nx[i] * g.lat, z: S.z[i] + S.nz[i] * g.lat, yaw: S.yaw[i], vx: 0, vz: 0, r: 0, steer: 0, thr: 0, brk: 0, i, lat: g.lat, lap: 0, prog: 0,
    spec, ai, gear: 1, rpm: 900, slip: 0, wheel: 0, surface: 'road', hit: 0, finished: false, ftime: 0, vL: 0, wrong: 0, stuck: 0, best: 0, lapStart: 0, lastLap: 0 };
}

function locate(c, S) {
  const N = S.N; let best = 1e9, bi = c.i;
  for (let d = -12; d <= 12; d++) { const i = (c.i + d + N) % N; const dd = (S.x[i] - c.x) ** 2 + (S.z[i] - c.z) ** 2; if (dd < best) { best = dd; bi = i; } }
  if (best > 900) { for (let i = 0; i < N; i += 2) { const dd = (S.x[i] - c.x) ** 2 + (S.z[i] - c.z) ** 2; if (dd < best) { best = dd; bi = i; } } }
  const prev = c.i; c.i = bi;
  c.lat = (c.x - S.x[bi]) * S.nx[bi] + (c.z - S.z[bi]) * S.nz[bi];
  const along = (c.x - S.x[bi]) * S.tx[bi] + (c.z - S.z[bi]) * S.tz[bi];
  if (prev > N * 0.75 && bi < N * 0.25) c.lap++;
  else if (prev < N * 0.25 && bi > N * 0.75) c.lap--;
  c.prog = c.lap * S.L + bi * S.ds + along;
}

export function stepCar(c, S, dt) {
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), lx = Math.cos(c.yaw), lz = -Math.sin(c.yaw);
  let vL = c.vx * fx + c.vz * fz, vT = c.vx * lx + c.vz * lz;
  const sp = c.spec, al = Math.abs(c.lat), side = Math.sign(c.lat) || 1;
  const curb = S.curb[c.i] && al > HW - 0.2 && al < HW + 1.6;
  const gravel = S.gravel[c.i] === side && al > HW + 3;
  const road = al <= HW + 0.2 || curb;
  c.surface = road ? (curb ? 'curb' : 'road') : gravel ? 'gravel' : 'grass';
  let grip = sp.grip * (road ? 1 : gravel ? 0.42 : 0.62);
  // motor e freio
  let a = 0;
  if (c.thr > 0) a += c.thr * sp.acc * Math.max(0, 1 - (Math.max(0, vL) / sp.top) ** 2) * (vL < 8 ? 0.85 + vL / 55 : 1);
  if (c.brk > 0) { if (vL > 0.8) a -= c.brk * sp.brake * (road ? 1 : 0.6); else if (vL > -9) a -= c.brk * 5.5; }
  if (c.thr === 0 && c.brk === 0) a -= Math.sign(vL) * (0.9 + 0.0003 * vL * vL);
  a -= Math.sign(vL) * (0.12 + 0.00012 * vL * vL);
  if (!road) a -= Math.sign(vL) * (gravel ? 5 + 0.05 * vL * vL : 1.2 + 0.006 * vL * vL);
  const nvL = vL + a * dt; vL = (vL > 0 && nvL < 0 && c.brk === 0) || (vL < 0 && nvL > 0 && c.thr === 0) ? 0 : nvL;
  // direção: menos esterço em alta velocidade
  const delta = -c.steer * 0.62 / (1 + Math.abs(vL) / 26);
  let rT = (vL * Math.tan(delta)) / 2.65; const rMax = (grip * 1.08) / Math.max(Math.abs(vL), 4); rT = clamp(rT, -rMax, rMax);
  c.r += (rT - c.r) * Math.min(1, dt * 9);
  c.yaw += c.r * dt;
  // velocidade no novo "frente/lado"
  const wx = fx * vL + lx * vT, wz = fz * vL + lz * vT;
  const nfx = Math.sin(c.yaw), nfz = Math.cos(c.yaw), nlx = Math.cos(c.yaw), nlz = -Math.sin(c.yaw);
  vL = wx * nfx + wz * nfz; vT = wx * nlx + wz * nlz;
  const corr = grip * dt; c.slip = Math.max(0, Math.abs(vT) - 0.4);
  if (Math.abs(vT) <= corr) vT = 0; else vT -= Math.sign(vT) * corr;
  if (c.slip > 0.5) vL -= Math.sign(vL) * Math.min(Math.abs(vL), c.slip * 0.8 * dt);
  c.vx = nfx * vL + nlx * vT; c.vz = nfz * vL + nlz * vT;
  if (curb) { c.vx *= 1 - 0.05 * dt; c.vz *= 1 - 0.05 * dt; }
  c.x += c.vx * dt; c.z += c.vz * dt; c.vL = vL;
  c.wheel += (vL * dt) / sp.R;
  locate(c, S);
  // muros
  const lim = [S.wl[c.i] - 1.05, -(S.wr[c.i] - 1.05)];
  c.hit = Math.max(0, c.hit - dt * 3);
  for (const [L, sgn] of [[lim[0], 1], [lim[1], -1]]) {
    if ((sgn > 0 && c.lat > L) || (sgn < 0 && c.lat < L)) {
      const nx = S.nx[c.i] * sgn, nz = S.nz[c.i] * sgn, pen = Math.abs(c.lat - L);
      c.x -= nx * pen; c.z -= nz * pen; c.lat = L;
      const vn = c.vx * nx + c.vz * nz;
      if (vn > 0) { c.vx -= nx * vn * 1.25; c.vz -= nz * vn * 1.25; const loss = 1 - Math.min(0.55, vn / 30); c.vx *= loss; c.vz *= loss; c.hit = Math.max(c.hit, Math.min(1, vn / 12));
        const ty = Math.atan2(S.tx[c.i], S.tz[c.i]); let d = ty - c.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) < 1.2) c.yaw += d * 0.25; }
    }
  }
  // câmbio automático (para o som e o painel)
  const top = sp.top; let g = c.gear;
  if (g < 6 && vL > top * GEARS[g - 1] * 0.97) g++; else if (g > 1 && vL < top * GEARS[g - 2] * 0.85) g--;
  c.gear = g; const lo = g > 1 ? top * GEARS[g - 2] * 0.6 : 0, hi = top * GEARS[g - 1];
  c.rpm += ((1000 + 6800 * clamp((Math.abs(vL) - lo) / (hi - lo), 0, 1) * (g === 1 ? 1 : 1) + (c.thr > 0 && Math.abs(vL) < 2 ? 2500 * c.thr : 0)) - c.rpm) * Math.min(1, dt * 8);
  // contramão / preso
  const ff = nfx * S.tx[c.i] + nfz * S.tz[c.i]; c.wrong = ff < -0.3 && Math.abs(vL) > 3 ? c.wrong + dt : 0;
  c.stuck = Math.abs(vL) < 1.5 && (ff < 0.2 || !road) ? c.stuck + dt : 0;
}

export function resetToTrack(c, S) {
  const i = (c.i + 2) % S.N; c.x = S.x[i]; c.z = S.z[i]; c.yaw = S.yaw[i]; c.vx = c.vz = c.r = 0; c.stuck = 0; c.wrong = 0; c.lat = 0;
}

// colisão simples entre carros (dois círculos por carro)
export function collide(cars) {
  for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
    const A = cars[a], B = cars[b]; if ((A.x - B.x) ** 2 + (A.z - B.z) ** 2 > 49) continue;
    for (const oa of [-1.25, 1.25]) for (const ob of [-1.25, 1.25]) {
      const ax = A.x + Math.sin(A.yaw) * oa, az = A.z + Math.cos(A.yaw) * oa, bx = B.x + Math.sin(B.yaw) * ob, bz = B.z + Math.cos(B.yaw) * ob;
      const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), R = 2.05; if (d >= R || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, pen = (R - d) / 2; A.x -= nx * pen; A.z -= nz * pen; B.x += nx * pen; B.z += nz * pen;
      const rv = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz; if (rv < 0) { const j = -rv * 0.65; A.vx -= nx * j; A.vz -= nz * j; B.vx += nx * j; B.vz += nz * j; A.hit = Math.max(A.hit, Math.min(1, -rv / 10)); B.hit = Math.max(B.hit, Math.min(1, -rv / 10)); A.r += (Math.random() - 0.5) * -rv * 0.02; B.r += (Math.random() - 0.5) * -rv * 0.02; }
    }
  }
}

// piloto do computador
export function drive(c, S, cars, dt) {
  const N = S.N, ai = c.ai; const v = Math.max(0, c.vL);
  const la = clamp(v * 0.55, 9, 36), li = (c.i + Math.round(la / S.ds)) % N;
  const kk = S.k[(c.i + Math.round(clamp(v * 1.1, 15, 60) / S.ds)) % N];
  const curv = Math.min(1, Math.abs(kk) * 110);
  let tgt = Math.sign(kk) * curv * (HW - 2.4) + ai.lane * (1 - curv);
  // desviar de quem está na frente
  ai.avoid *= Math.pow(0.4, dt); let slow = 0;
  for (const o of cars) { if (o === c) continue; const dp = o.prog - c.prog; if (dp < -2 || dp > 16) continue; const dl = o.lat - c.lat;
    if (Math.abs(dl) < 2.6) { const pass = o.lat > 0 ? -1 : 1; ai.avoid = clamp(ai.avoid + pass * dt * 9, -4.5, 4.5); if (dp < 8 && o.vL < c.vL) slow = Math.max(slow, (8 - dp) / 8); } }
  tgt = clamp(tgt + ai.avoid, -HW + 1.3, HW - 1.3);
  const tx = S.x[li] + S.nx[li] * tgt, tz = S.z[li] + S.nz[li] * tgt;
  const dx = tx - c.x, dz = tz - c.z, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), lx = Math.cos(c.yaw), lz = -Math.sin(c.yaw);
  const ang = Math.atan2(dx * lx + dz * lz, dx * fx + dz * fz);
  c.steer = clamp(-ang * 2.6, -1, 1);
  const vt = ai.V[(c.i + 2) % N] * ai.skill * ai.band * (1 - slow * 0.25);
  if (v < vt - 0.6) { c.thr = 1; c.brk = 0; } else if (v > vt + 1.2) { c.thr = 0; c.brk = clamp((v - vt) / 6, 0.3, 1); } else { c.thr = 0.35; c.brk = 0; }
  if (c.stuck > 2.5) resetToTrack(c, S);
}
