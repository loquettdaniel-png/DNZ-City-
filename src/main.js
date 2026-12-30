// DNZ Racing: telas, corrida, câmera, controles, garagem e campeonato.
import * as THREE from 'three';
import { createGfx } from './gfx.js';
import { buildTrack, HW } from './track.js';
import { PISTAS } from './layouts.js';
import { buildCar, TIPOS } from './carmodel.js';
import { specFor, newCar, stepCar, collide, drive, resetToTrack } from './sim.js';
import { createAudio } from './audio.js';

const $ = (s) => document.querySelector(s);
const fmtR = (n) => 'R$ ' + Math.round(n).toLocaleString('pt-BR');
const fmtT = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CORES = ['#c8102e', '#1d5fd6', '#f2f2f2', '#121212', '#f5b301', '#1f8f4e', '#ff6a00', '#7a2bd6', '#9aa3ad', '#00a6c8'];
const RIVAIS = [{ n: 'R. Matos', sk: 0.05, cor: '#1d5fd6' }, { n: 'L. Ferraz', sk: 0.035, cor: '#f2f2f2' }, { n: 'T. Okada', sk: 0.02, cor: '#1f8f4e' }, { n: 'M. Silva', sk: 0.005, cor: '#ff6a00' }, { n: 'J. Duarte', sk: -0.015, cor: '#7a2bd6' }];
const PREMIO = [6000, 4200, 3000, 2000, 1400, 900], PONTOS = [10, 7, 5, 3, 2, 1];
const TIER = { hatch: 1, gt: 1.7, proto: 2.6 };
const UPC = [2500, 4500, 7500, 11000, 16000];

/* ---------- save ---------- */
const params = new URLSearchParams(location.search); const BOT = params.has('bot');
const KEY = 'dnz-racing-v1';
const D = Object.assign({ money: 3000, car: 'hatch', owned: { hatch: 1 }, cor: { hatch: '#c8102e', gt: '#f5b301', proto: '#f2f2f2' }, up: { hatch: {}, gt: {}, proto: {} }, season: 1, round: 0, pts: {}, tilt: false, auto: false, leve: false, cam: 0, titles: 0 }, JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => localStorage.setItem(KEY, JSON.stringify(D));

/* ---------- 3D ---------- */
const gfx = createGfx($('#c')); const { renderer, scene, camera } = gfx;
const audio = createAudio();
let S = null, curP = null, cars = [], meshes = [], player = null;
let mode = 'menu', race = null, t0 = performance.now(), camYaw = 0, camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), shake = 0;

// marcas de pneu
const skidG = new THREE.PlaneGeometry(0.26, 1).rotateX(-Math.PI / 2);
const skidM = new THREE.MeshBasicMaterial({ color: 0x0b0b0b, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10 });
const SKN = 1800; const skids = new THREE.InstancedMesh(skidG, skidM, SKN); skids.count = 0; skids.frustumCulled = false; scene.add(skids); let skidI = 0;
// fumaça dos pneus
const SMN = 260; const smGeo = new THREE.BufferGeometry(); const smPos = new Float32Array(SMN * 3), smAge = new Float32Array(SMN).fill(1), smVel = new Float32Array(SMN * 3);
smGeo.setAttribute('position', new THREE.BufferAttribute(smPos, 3)); smGeo.setAttribute('aAge', new THREE.BufferAttribute(smAge, 1));
const smMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { scale: { value: 400 } },
  vertexShader: 'attribute float aAge; varying float vA; uniform float scale; void main(){ vA=aAge; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(0.8+aAge*4.0)*scale/-mv.z; }',
  fragmentShader: 'varying float vA; void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; float a=(1.-vA)*0.32*smoothstep(.5,.1,d); gl_FragColor=vec4(vec3(.86),a); }' });
const smoke = new THREE.Points(smGeo, smMat); smoke.frustumCulled = false; scene.add(smoke); let smI = 0;
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v1 = new THREE.Vector3(), sc1 = new THREE.Vector3(1, 1, 1), yAx = new THREE.Vector3(0, 1, 0);
function addSkid(x, z, yaw, len) { m4.compose(v1.set(x, 0.045, z), q.setFromAxisAngle(yAx, yaw), sc1.set(1, 1, len)); skids.setMatrixAt(skidI, m4); skidI = (skidI + 1) % SKN; skids.count = Math.max(skids.count, skidI); skids.instanceMatrix.needsUpdate = true; sc1.set(1, 1, 1); }
function addSmoke(x, z, vx, vz) { const i = smI; smI = (smI + 1) % SMN; smPos[i * 3] = x; smPos[i * 3 + 1] = 0.3; smPos[i * 3 + 2] = z; smVel[i * 3] = vx * 0.3 + (Math.random() - 0.5); smVel[i * 3 + 1] = 0.6 + Math.random() * 0.5; smVel[i * 3 + 2] = vz * 0.3 + (Math.random() - 0.5); smAge[i] = 0; }
function updSmoke(dt) { for (let i = 0; i < SMN; i++) { if (smAge[i] >= 1) continue; smAge[i] = Math.min(1, smAge[i] + dt / 1.6); smPos[i * 3] += smVel[i * 3] * dt; smPos[i * 3 + 1] += smVel[i * 3 + 1] * dt; smPos[i * 3 + 2] += smVel[i * 3 + 2] * dt; smVel[i * 3] *= 0.97; smVel[i * 3 + 2] *= 0.97; }
  smGeo.attributes.position.needsUpdate = true; smGeo.attributes.aAge.needsUpdate = true; smMat.uniforms.scale.value = innerHeight * renderer.getPixelRatio() * 0.5; }

/* ---------- carregar pista ---------- */
function loadTrack(P) {
  if (curP === P && S) return;
  if (S) S.dispose();
  for (const m of meshes) scene.remove(m); meshes = []; cars = [];
  S = buildTrack(P, scene, D.leve ? 0.55 : 1); curP = P; gfx.setHora(P.hora);
  skids.count = 0; skidI = 0; smAge.fill(1);
  drawMapBase();
}

function spawnCars(withAI) {
  for (const m of meshes) scene.remove(m); meshes = []; cars = [];
  const tipo = D.car, lvl = D.season - 1;
  const ai = withAI ? RIVAIS : [];
  ai.forEach((r, k) => {
    const up = { motor: Math.min(5, lvl + (k < 2 ? 1 : 0)), pneus: Math.min(5, lvl), freios: Math.min(5, lvl) };
    const sp = specFor(tipo, up); const skill = clamp(0.885 + r.sk + 0.022 * lvl, 0.8, 1.0);
    const V = S.calcVmax(sp.grip * 0.97, sp.brake * 0.8, sp.top);
    const c = newCar(S, k, sp, { skill, band: 1, lane: (k % 2 ? -1 : 1) * (1 + Math.random() * 2), avoid: 0, V, react: 0.15 + Math.random() * 0.35 });
    c.name = r.n; cars.push(c);
    const m = buildCar(tipo, r.cor === D.cor[tipo] ? '#9aa3ad' : r.cor, k % 2 === 1); m.rotation.order = 'YXZ'; scene.add(m); meshes.push(m);
  });
  const psp = specFor(tipo, D.up[tipo]);
  player = newCar(S, withAI ? 5 : 2, psp); player.name = 'Você'; player.me = true; cars.push(player);
  if (!withAI) { const i = player.i; player.x = S.x[i]; player.z = S.z[i]; player.lat = 0; }
  player.ai = { skill: 0.97, band: 1, lane: 0, avoid: 0, V: S.calcVmax(psp.grip * 0.97, psp.brake * 0.8, psp.top), react: 0 };
  const pm = buildCar(tipo, D.cor[tipo]); pm.rotation.order = 'YXZ'; scene.add(pm); meshes.push(pm);
  for (const c of cars) { c.skL = [null, null]; c.ay = 0; c.ax = 0; c.pvL = 0; }
  syncMeshes(0);
}

/* ---------- visual dos carros ---------- */
function syncMeshes(dt) {
  const night = curP && curP.hora === 'fim';
  cars.forEach((c, k) => {
    const m = meshes[k]; if (!m) return; const U = m.userData;
    const fwd = c.vL; const acc = dt > 0 ? (fwd - c.pvL) / dt : 0; c.pvL = fwd;
    c.ax += (clamp(acc, -20, 20) - c.ax) * Math.min(1, dt * 6); c.ay += (clamp(c.r * fwd, -25, 25) - c.ay) * Math.min(1, dt * 6);
    const bump = c.surface === 'gravel' ? (Math.random() - 0.5) * 0.05 : c.surface === 'curb' ? Math.sin(c.prog * 3.1) * 0.02 : c.surface === 'grass' ? (Math.random() - 0.5) * 0.02 : 0;
    m.position.set(c.x, bump * 0.5, c.z); m.rotation.set(-c.ax * 0.0035 + bump * 0.3, c.yaw, c.ay * 0.0045 + bump);
    for (const w of U.wheels) { w.spin.rotation.x = c.wheel; if (w.front) w.steer.rotation.y = -c.steer * 0.42 / (1 + Math.abs(fwd) / 40); }
    U.tailM.emissiveIntensity = c.brk > 0 ? 3.2 : night ? 1.2 : 0.5; U.headM.emissiveIntensity = night ? 2.4 : 0.5;
    // marcas e fumaça
    const T = U.T, sl = c.slip > 2.2 && (c.surface === 'road' || c.surface === 'curb'), lock = c.brk > 0.8 && fwd > 18 && c.me && race && race.state === 'race';
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), lx = Math.cos(c.yaw), lz = -Math.sin(c.yaw);
    [-1, 1].forEach((sd, j) => {
      const wx = c.x + lx * sd * T.W * 0.86 + fx * T.zR, wz = c.z + lz * sd * T.W * 0.86 + fz * T.zR;
      if (sl || lock) { const p = c.skL[j]; if (p) { const d = Math.hypot(wx - p[0], wz - p[1]); if (d > 0.7) { addSkid((wx + p[0]) / 2, (wz + p[1]) / 2, Math.atan2(wx - p[0], wz - p[1]), d); c.skL[j] = [wx, wz]; } } else c.skL[j] = [wx, wz];
        if (Math.random() < 0.35 + c.slip * 0.03) addSmoke(wx, wz, c.vx, c.vz); }
      else c.skL[j] = null;
      if (c.surface === 'gravel' && Math.abs(fwd) > 5 && Math.random() < 0.3) addSmoke(wx, wz, c.vx * 0.5, c.vz * 0.5);
    });
  });
}

/* ---------- câmera ---------- */
const CAMS = [{ d: 7.2, h: 2.5, look: 1.0 }, { d: 5.2, h: 1.75, look: 0.9 }, { d: 0, h: 1.05, look: 1.0 }];
function chaseCam(c, dt, snap = false) {
  const C = CAMS[D.cam] || CAMS[0];
  let target = c.yaw; const sp = Math.hypot(c.vx, c.vz); if (sp > 5 && c.vL > 0) { const vy = Math.atan2(c.vx, c.vz); let d = vy - target; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; target += d * 0.45; }
  let d = target - camYaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; camYaw += snap ? d : d * Math.min(1, dt * (D.cam === 2 ? 14 : 5));
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
  if (D.cam === 2) { const cf = Math.sin(c.yaw), cz = Math.cos(c.yaw); camPos.set(c.x + cf * 0.2, C.h, c.z + cz * 0.2); camLook.set(c.x + cf * 20, 0.9, c.z + cz * 20); }
  else { const want = v1.set(c.x - fx * C.d, C.h + Math.min(0.6, sp / 120), c.z - fz * C.d); if (snap) camPos.copy(want); else camPos.lerp(want, Math.min(1, dt * 12)); camLook.set(c.x + fx * 3.5, C.look, c.z + fz * 3.5); }
  shake = Math.max(shake * Math.pow(0.02, dt), c.hit * 0.25, c.surface === 'gravel' ? 0.06 : c.surface === 'curb' ? 0.025 : 0);
  camera.position.copy(camPos).add(v1.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake));
  camera.lookAt(camLook);
  const bf = camera.userData.baseFov || 60; camera.fov += ((bf + Math.min(16, sp * 0.2)) - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix();
}
let orbitA = 0;
function orbitCam(c, dt, dist = 7.5, h = 2.2, sideShift = 0) {
  orbitA += dt * 0.18; const x = c.x + Math.sin(orbitA) * dist, z = c.z + Math.cos(orbitA) * dist;
  camera.position.set(x, h, z); camera.lookAt(c.x, 0.7, c.z);
  if (sideShift) { const r = v1.set(Math.cos(orbitA), 0, -Math.sin(orbitA)); camera.position.addScaledVector(r, sideShift); }
  camera.fov = (camera.userData.baseFov || 60) - 8; camera.updateProjectionMatrix();
}

/* ---------- controles ---------- */
const keys = {}; const touch = { L: false, R: false, gas: false, brk: false }; let tiltV = 0;
addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; if (e.key === 'Escape' && race && race.state !== 'done') pause(); if (e.key.toLowerCase() === 'c') cycleCam(); });
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
function padBind(el, k) {
  const on = (e) => { e.preventDefault(); touch[k] = true; el.classList.add('on'); audio.start(); };
  const off = (e) => { touch[k] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture?.(e.pointerId); on(e); });
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
}
padBind($('#sL'), 'L'); padBind($('#sR'), 'R'); padBind($('#gas'), 'gas'); padBind($('#brk'), 'brk');
addEventListener('devicemotion', (e) => { const a = e.accelerationIncludingGravity; if (!a) return; const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
  const g = ang === 90 ? a.y : (ang === 270 || ang === -90) ? -a.y : -a.x; tiltV = clamp((g || 0) / 4.2, -1, 1); });
function readInput(c, dt) {
  const kL = keys['arrowleft'] || keys['a'] || touch.L, kR = keys['arrowright'] || keys['d'] || touch.R;
  let want = (kR ? 1 : 0) - (kL ? 1 : 0);
  if (D.tilt) want = Math.abs(tiltV) < 0.06 ? 0 : tiltV;
  const rate = D.tilt ? 8 : want === 0 ? 6 : 3.6; c.steer += clamp(want - c.steer, -rate * dt, rate * dt);
  const brk = keys['arrowdown'] || keys['s'] || keys[' '] || touch.brk;
  const gas = keys['arrowup'] || keys['w'] || touch.gas || (D.auto && !brk);
  c.thr = gas ? 1 : 0; c.brk = brk ? 1 : 0;
}
function cycleCam() { D.cam = (D.cam + 1) % 3; save(); }
$('#uCam').onclick = cycleCam;

/* ---------- corrida ---------- */
function startRace(P, champ) {
  showLoad(true);
  setTimeout(() => {
    loadTrack(P); spawnCars(true);
    race = { P, champ, state: 'grid', t: 0, lights: 0, go: 3.2 + 1.5 + Math.random() * 0.8, time: 0, laps: P.voltas, order: [], doneT: 0 };
    for (const l of S.lights) l.emissiveIntensity = 0;
    mode = 'race'; showScreen('hud'); camYaw = player.yaw; chaseCam(player, 0.016, true); showLoad(false);
    $('#msg').innerHTML = ''; audio.start(); tryFullscreen();
  }, 30);
}
function raceStep(dt) {
  const R = race; R.t += dt;
  if (R.state === 'grid') {
    const n = Math.min(5, Math.floor(R.t / 0.9)); if (n > R.lights) { R.lights = n; audio.beep(440, 0.18); for (let i = 0; i < 5; i++) S.lights[i].emissiveIntensity = i < n ? 6 : 0; }
    $('#msg').innerHTML = n < 5 ? '' : '';
    if (R.t >= R.go) { R.state = 'race'; R.time = 0; for (const l of S.lights) l.emissiveIntensity = 0; audio.beep(880, 0.5, 0.3); flash('VAI!'); for (const c of cars) c.lapStart = 0; }
    readInput(player, dt); const rev = player.thr; player.thr = 0; player.brk = 1; player.rpm += ((1000 + rev * 6000) - player.rpm) * Math.min(1, dt * 6);
    for (const c of cars) if (!c.me) { c.thr = 0; c.brk = 1; }
  } else {
    R.time += dt;
    if (!player.finished && !BOT) readInput(player, dt); else drive(player, S, cars, dt);
    for (const c of cars) if (!c.me) { if (R.time < c.ai.react) { c.thr = 0; c.brk = 0; continue; } const gap = c.prog - player.prog; c.ai.band = clamp(1 - gap / 4000, 0.965, 1.03); drive(c, S, cars, dt); }
  }
  const sub = 3, h = dt / sub;
  for (let k = 0; k < sub; k++) { for (const c of cars) { if (R.state === 'grid') { c.vx = c.vz = 0; continue; } stepCar(c, S, h); } if (R.state !== 'grid') collide(cars); }
  if (player.hit > 0.35 && !R.lastHit) audio.crash(player.hit); R.lastHit = player.hit > 0.35;
  if (player.stuck > 3 && !player.finished) { resetToTrack(player, S); flash('De volta à pista', 1); }
  // voltas e chegada
  for (const c of cars) {
    if (R.state !== 'race' || c.finished) continue;
    const lapNow = Math.max(1, c.lap);
    if (c.lapSeen !== undefined && lapNow > c.lapSeen && c.lapSeen >= 1) { const lt = R.time - c.lapStart; c.lastLap = lt; if (!c.best || lt < c.best) c.best = lt; c.lapStart = R.time; if (c.me && lapNow <= R.laps) flash(lapNow === R.laps ? 'ÚLTIMA VOLTA' : 'VOLTA ' + lapNow, 1.2, 'Tempo: ' + fmtT(lt)); }
    c.lapSeen = Math.max(c.lapSeen || 0, lapNow);
    if (c.lap > R.laps) { c.finished = true; c.ftime = R.time; R.order.push(c); if (c.me) { R.state = 'done'; R.doneT = R.t; flash(posOf(c) === 1 ? 'VITÓRIA!' : posOf(c) + 'º LUGAR', 2.5); } }
  }
  if (R.state === 'done' && R.t - R.doneT > 3.2 && !R.shown) { R.shown = true; showResults(); }
}
function standings() { return cars.slice().sort((a, b) => (b.finished - a.finished) || (a.finished && b.finished ? a.ftime - b.ftime : b.prog - a.prog)); }
function posOf(c) { return standings().indexOf(c) + 1; }

let flashT = 0;
function flash(txt, dur = 1.2, sub = '') { $('#msg').innerHTML = txt + (sub ? '<small>' + sub + '</small>' : ''); flashT = dur; }

/* ---------- HUD ---------- */
const sp = $('#speedo').getContext('2d');
function drawSpeedo(c) {
  const W = 300, H = 220; sp.clearRect(0, 0, W, H); const kmh = Math.abs(c.vL) * 3.6, max = Math.ceil(c.spec.top * 3.6 * 1.08 / 50) * 50;
  const cx = 150, cy = 140, r = 108, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
  sp.lineCap = 'round'; sp.lineWidth = 14; sp.strokeStyle = 'rgba(8,10,14,.7)'; sp.beginPath(); sp.arc(cx, cy, r, a0, a1); sp.stroke();
  const f = Math.min(1, kmh / max); const gr = sp.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#ffcc00'); gr.addColorStop(1, '#ff4d00');
  sp.strokeStyle = gr; sp.lineWidth = 9; sp.beginPath(); sp.arc(cx, cy, r, a0, a0 + (a1 - a0) * f); sp.stroke();
  const rf = clamp((c.rpm - 800) / 7200, 0, 1); sp.lineWidth = 4; sp.strokeStyle = rf > 0.88 ? '#ff3b3b' : 'rgba(255,255,255,.55)'; sp.beginPath(); sp.arc(cx, cy, r - 15, a0, a0 + (a1 - a0) * rf); sp.stroke();
  sp.fillStyle = '#fff'; sp.textAlign = 'center'; sp.font = 'italic 900 64px system-ui,Arial'; sp.fillText(Math.round(kmh), cx, cy + 8);
  sp.font = '800 18px system-ui,Arial'; sp.fillStyle = 'rgba(255,255,255,.7)'; sp.fillText('km/h', cx, cy + 32);
  sp.font = 'italic 900 26px system-ui,Arial'; sp.fillStyle = '#ffcc00'; sp.fillText(c.vL < -0.5 ? 'R' : c.gear, cx, cy - 52);
}
const mp = $('#map').getContext('2d'); let mapBase = null, mapT = null;
function drawMapBase() {
  const W = 208, b = S.box, s = (W - 24) / Math.max(b.maxX - b.minX, b.maxZ - b.minZ); mapT = (x, z) => [12 + (x - b.minX) * s + ((W - 24) - (b.maxX - b.minX) * s) / 2, 12 + (z - b.minZ) * s + ((W - 24) - (b.maxZ - b.minZ) * s) / 2];
  const c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d');
  g.beginPath(); for (let i = 0; i <= S.N; i += 3) { const [x, y] = mapT(S.x[i % S.N], S.z[i % S.N]); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath();
  g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 12; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 5; g.stroke();
  const [sx, sy] = mapT(S.x[0], S.z[0]); g.fillStyle = '#ffcc00'; g.fillRect(sx - 4, sy - 4, 8, 8); mapBase = c;
}
function drawMap() { mp.clearRect(0, 0, 208, 208); if (!mapBase) return; mp.drawImage(mapBase, 0, 0); for (const c of cars) { const [x, y] = mapT(c.x, c.z); mp.beginPath(); mp.arc(x, y, c.me ? 8 : 6, 0, 7); mp.fillStyle = c.me ? '#ffcc00' : '#ff4040'; mp.fill(); mp.lineWidth = 2.5; mp.strokeStyle = '#000'; mp.stroke(); } }
function hud() {
  const p = posOf(player); $('#uPos').innerHTML = p + '<small>/' + cars.length + '</small>';
  $('#uLap').textContent = Math.min(race.laps, Math.max(1, player.lap)) + '/' + race.laps; $('#uTime').textContent = fmtT(race.state === 'grid' ? 0 : player.finished ? player.ftime : race.time);
  drawSpeedo(player); drawMap();
  const w = $('#warn'); if (player.wrong > 1.2) { w.textContent = 'CONTRAMÃO! Vire o carro'; w.classList.remove('hide'); } else w.classList.add('hide');
}

/* ---------- telas ---------- */
function showScreen(id) {
  for (const s of ['home', 'garage', 'hud']) $('#' + s).classList.toggle('hide', s !== id);
  const ctl = id === 'hud'; $('#pedals').classList.toggle('hide', !ctl || false); $('#steer').classList.toggle('hide', !ctl || D.tilt);
  $('#gas').classList.toggle('hide', D.auto); if (id !== 'hud') audio.quiet();
}
function showLoad(v) { $('#load').classList.toggle('hide', !v); }
function modal(html, binds = {}) { $('#mCard').innerHTML = html; $('#modal').classList.remove('hide'); for (const [k, f] of Object.entries(binds)) { const el = $('#mCard').querySelector(k); if (el) el.onclick = f; } }
function closeModal() { $('#modal').classList.add('hide'); }

function goHome() {
  closeModal(); race = null; mode = 'menu'; const P = PISTAS[D.round % PISTAS.length];
  showLoad(true); setTimeout(() => { loadTrack(P); spawnCars(false); showLoad(false); showScreen('home'); renderHome(); }, 30);
}
function renderHome() {
  const P = PISTAS[D.round]; $('#hNext').textContent = 'Temporada ' + D.season + ' · Etapa ' + (D.round + 1) + '/3 · ' + P.nome;
  $('#hMoney').textContent = fmtR(D.money);
}
$('#hPlay').onclick = () => startRace(PISTAS[D.round], true);
$('#hFree').onclick = () => modal('<h2>Corrida livre</h2><p>Treine em qualquer pista. Não vale pontos, mas ganha um pouco de dinheiro.</p><div class="tracks">' + PISTAS.map((p, i) => '<button class="big" data-t="' + i + '">' + p.nome + '<span>' + { manha: 'Manhã', tarde: 'Tarde', fim: 'Pôr do sol' }[p.hora] + ' · ' + (S && p === curP ? (S.L / 1000).toFixed(2) + ' km' : '3 voltas') + '</span></button>').join('') + '</div><div class="row"><button class="big" id="mx">Fechar</button></div>', { '#mx': closeModal });
$('#mCard').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { closeModal(); startRace(PISTAS[+b.dataset.t], false); } });
$('#hGarage').onclick = () => { previewCar = D.car; showScreen('garage'); mode = 'garage'; renderGarage(); };
$('#gBack').onclick = () => { if (previewCar !== D.car) spawnPreview(D.car); previewCar = null; showScreen('home'); mode = 'menu'; renderHome(); };
$('#hSet').onclick = settings;
function settings() {
  const tg = (id, on, t, s) => '<div class="opt"><div>' + t + '<div style="font-size:11px;opacity:.6;font-weight:600">' + s + '</div></div><button class="tg' + (on ? ' on' : '') + '" id="' + id + '"></button></div>';
  modal('<h2>Ajustes</h2>' + tg('oSom', audio.on, 'Som', 'Motor, pneus e torcida') + tg('oTilt', D.tilt, 'Virar inclinando o celular', 'Em vez dos botões de seta') + tg('oAuto', D.auto, 'Acelerar sozinho', 'Você só freia e vira') + tg('oLeve', D.leve, 'Gráficos leves', 'Para celular mais fraco (menos árvores e torcida)') + '<div class="row"><button class="big" id="oReset" style="color:#ff8080">Apagar progresso</button><button class="big main" id="mx">Pronto</button></div>',
    { '#mx': closeModal, '#oSom': () => { audio.setOn(!audio.on); settings(); }, '#oTilt': () => { D.tilt = !D.tilt; save(); if (D.tilt && typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().catch(() => {}); settings(); },
      '#oAuto': () => { D.auto = !D.auto; save(); settings(); }, '#oLeve': () => { D.leve = !D.leve; save(); applyQuality(); curP = null; goHome(); },
      '#oReset': () => { if (confirm('Apagar todo o progresso (dinheiro, carros e campeonato)?')) { localStorage.removeItem(KEY); location.reload(); } } });
}
function applyQuality() { renderer.setPixelRatio(Math.min(devicePixelRatio, D.leve ? 1 : gfx.mobile ? 1.5 : 2)); gfx.resize(); }

function renderGarage() {
  $('#gMoney').textContent = fmtR(D.money);
  const t = previewCar || D.car, up = D.up[t] || (D.up[t] = {}), spc = specFor(t, up);
  const bar = (v, mx) => '<div class="sb"><i style="width:' + Math.round(clamp(v / mx, 0, 1) * 100) + '%"></i></div>';
  let h = '<h2>Garagem</h2><div class="cars">' + Object.entries(TIPOS).map(([k, T]) => '<button class="cc' + (k === t ? ' on' : '') + '" data-car="' + k + '">' + T.nome + '<small>' + (D.owned[k] ? (k === t ? 'Usando' : 'Seu') : fmtR(T.preco)) + '</small></button>').join('') + '</div>';
  if (!D.owned[t]) h += '<button class="big main" id="gBuy" ' + (D.money < TIPOS[t].preco ? 'disabled style="opacity:.45"' : '') + '>COMPRAR ' + TIPOS[t].nome.toUpperCase() + '<span>' + fmtR(TIPOS[t].preco) + (D.money < TIPOS[t].preco ? ' · falta ' + fmtR(TIPOS[t].preco - D.money) : '') + '</span></button>';
  h += '<div class="box stat"><span>Velocidade</span>' + bar(spc.top * 3.6, 340) + '<span>Aceleração</span>' + bar(spc.acc, 18) + '<span>Curva</span>' + bar(spc.grip, 24) + '<span>Freio</span>' + bar(spc.brake, 30) + '<span>Máxima</span><b>' + Math.round(spc.top * 3.6) + ' km/h</b></div>';
  h += '<div class="sw">' + CORES.map(c => '<button data-cor="' + c + '" style="background:' + c + '" class="' + (D.cor[t] === c ? 'on' : '') + '"></button>').join('') + '</div>';
  if (D.owned[t]) for (const [k, nm, ds] of [['motor', 'Motor', 'Mais aceleração e velocidade'], ['pneus', 'Pneus', 'Mais aderência nas curvas'], ['freios', 'Freios', 'Para frear mais tarde']]) {
    const lv = up[k] || 0, price = lv < 5 ? Math.round(UPC[lv] * TIER[t]) : 0;
    h += '<div class="up"><div class="nm">' + nm + '<div style="font-size:10px;opacity:.6;font-weight:600">' + ds + '</div><div class="bars">' + [0, 1, 2, 3, 4].map(i => '<i class="' + (i < lv ? 'f' : '') + '"></i>').join('') + '</div></div>' + (lv < 5 ? '<button class="buy" data-up="' + k + '"' + (D.money < price ? ' disabled' : '') + '>' + fmtR(price) + '</button>' : '<span class="lbl">MÁXIMO</span>') + '</div>';
  }
  $('#gPanel').innerHTML = h;
}
$('#gPanel').addEventListener('click', (e) => {
  const c = e.target.closest('[data-car]'), cor = e.target.closest('[data-cor]'), up = e.target.closest('[data-up]');
  if (c) { const k = c.dataset.car; if (D.owned[k]) { D.car = k; save(); } previewCar = k; spawnPreview(k); renderGarage(); return; }
  if (cor) { const t = previewCar || D.car; D.cor[t] = cor.dataset.cor; save(); meshes[meshes.length - 1].userData.paint.color.set(cor.dataset.cor); renderGarage(); return; }
  if (up) { const t = previewCar || D.car, k = up.dataset.up, lv = D.up[t][k] || 0, price = Math.round(UPC[lv] * TIER[t]); if (D.money >= price && lv < 5) { D.money -= price; D.up[t][k] = lv + 1; save(); renderGarage(); } return; }
  if (e.target.closest('#gBuy')) { const t = previewCar; if (t && !D.owned[t] && D.money >= TIPOS[t].preco) { D.money -= TIPOS[t].preco; D.owned[t] = 1; D.car = t; save(); spawnPreview(t); renderGarage(); } }
});
let previewCar = null;
function spawnPreview(k) { const keep = D.car; D.car = k; spawnCars(false); D.car = keep; }

/* ---------- pausa e resultados ---------- */
let paused = false;
function pause() { if (!race || race.state === 'done') return; paused = true; audio.quiet(); modal('<h2>Pausado</h2><div class="row" style="flex-direction:column"><button class="big main" id="pC">Continuar</button><button class="big" id="pR">Reiniciar corrida</button><button class="big" id="pX">Sair para o menu</button></div>', { '#pC': () => { paused = false; closeModal(); }, '#pR': () => { paused = false; closeModal(); startRace(race.P, race.champ); }, '#pX': () => { paused = false; goHome(); } }); }
$('#uPause').onclick = pause;
document.addEventListener('visibilitychange', () => { if (document.hidden && race && race.state === 'race') pause(); });

function showResults() {
  const R = race, order = standings(); const myPos = order.indexOf(player) + 1;
  const mult = TIER[D.car] * (1 + 0.4 * (D.season - 1)) * (R.champ ? 1 : 0.35);
  const prize = Math.round(PREMIO[myPos - 1] * mult / 10) * 10; D.money += prize;
  if (R.champ) order.forEach((c, i) => { D.pts[c.name] = (D.pts[c.name] || 0) + PONTOS[i]; });
  const rows = order.map((c, i) => '<tr class="' + (c.me ? 'me' : '') + '"><td>' + (i + 1) + 'º</td><td>' + c.name + '</td><td>' + (c.finished ? fmtT(c.ftime) : '+' + Math.max(1, Math.round((player.prog - c.prog) / 50)) + 's') + '</td><td>' + (c.best ? fmtT(c.best) : '-') + '</td>' + (R.champ ? '<td>+' + PONTOS[i] + '</td>' : '') + '</tr>').join('');
  const head = myPos === 1 ? 'Vitória!' : myPos <= 3 ? 'Pódio! ' + myPos + 'º lugar' : myPos + 'º lugar';
  modal('<h2>' + head + '</h2><p>' + R.P.nome + ' · Você ganhou <b style="color:#7ef29a">' + fmtR(prize) + '</b></p><table><tr style="opacity:.6;font-size:11px"><td></td><td>PILOTO</td><td>TEMPO</td><td>MELHOR VOLTA</td>' + (R.champ ? '<td>PTS</td>' : '') + '</tr>' + rows + '</table><div class="row"><button class="big" id="rAgain">Correr de novo</button><button class="big main" id="rNext">' + (R.champ ? 'Classificação' : 'Menu') + '</button></div>',
    { '#rAgain': () => { if (R.champ) { order.forEach((c, i) => { D.pts[c.name] -= PONTOS[i]; }); } D.money -= prize; save(); closeModal(); startRace(R.P, R.champ); }, '#rNext': () => { if (R.champ) champTable(); else goHome(); } });
  save();
}
function champTable() {
  const last = D.round === PISTAS.length - 1; const names = ['Você', ...RIVAIS.map(r => r.n)]; const tab = names.map(n => [n, D.pts[n] || 0]).sort((a, b) => b[1] - a[1]);
  let extra = '';
  if (last) { const champ = tab[0][0] === 'Você'; const bonus = champ ? 15000 * D.season * TIER[D.car] : 0; D.money += bonus; if (champ) D.titles++; extra = champ ? '<p style="color:#ffcc00;font-weight:900;font-size:16px">CAMPEÃO DA TEMPORADA ' + D.season + '! Bônus de ' + fmtR(bonus) + '</p>' : '<p>Temporada encerrada. O campeão foi ' + tab[0][0] + '. Na próxima você pega ele!</p>';
    extra += '<p>Na temporada ' + (D.season + 1) + ' os rivais ficam mais rápidos e os prêmios maiores.</p>'; D.season++; D.round = 0; D.pts = {}; }
  else D.round++;
  save();
  modal('<h2>Classificação</h2>' + extra + '<table>' + tab.map(([n, p], i) => '<tr class="' + (n === 'Você' ? 'me' : '') + '"><td>' + (i + 1) + 'º</td><td>' + n + '</td><td>' + p + ' pts</td></tr>').join('') + '</table><div class="row"><button class="big main" id="cOk">Continuar</button></div>', { '#cOk': goHome });
}

/* ---------- tela cheia / girar ---------- */
function tryFullscreen() { const el = document.documentElement; if (gfx.mobile && !document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); }
let rotOk = false; $('#rotOk').onclick = () => { rotOk = true; checkRot(); tryFullscreen(); };
function checkRot() { $('#rot').classList.toggle('hide', !(gfx.mobile && innerHeight > innerWidth && !rotOk)); }
addEventListener('resize', checkRot);

/* ---------- loop ---------- */
let last = performance.now(), slowT = 0, prVal = renderer.getPixelRatio();
function frame(now) {
  requestAnimationFrame(frame); const dtr = (now - last) / 1000; last = now; const dt = Math.min(0.05, dtr);
  if (!S) return;
  if (mode === 'race' && race && !paused) {
    if (camera.view && camera.view.enabled) camera.clearViewOffset();
    raceStep(dt); syncMeshes(dt); chaseCam(player, dt); hud(); updSmoke(dt);
    const crowdK = Math.max(0, ...S.stands.map(s => 1 - s.pos.distanceTo(camera.position) / 220));
    if (race.state !== 'grid' || true) audio.engine(player.rpm, player.thr, Math.abs(player.vL), player.slip, player.surface, crowdK + (race.state === 'done' ? 0.5 : 0));
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) $('#msg').innerHTML = ''; }
  } else if (mode !== 'race') {
    const c = cars[cars.length - 1]; if (c) { syncMeshes(0); orbitCam(c, dt, mode === 'garage' ? 6.2 : 6.8, mode === 'garage' ? 1.6 : 1.9, 0); const W = innerWidth, H = innerHeight; camera.setViewOffset(W, H, (mode === 'garage' ? 0.2 : -0.22) * W, 0, W, H); }
  }
  const tt = now / 1000; S.animStands(tt, (s) => { const d = s.pos.distanceTo(camera.position); if (d > 320) return -1; return race && race.state === 'done' ? 1 : Math.max(0, 1 - d / 120); });
  gfx.follow(v1.set(camera.position.x, 0, camera.position.z));
  renderer.render(scene, camera);
  // qualidade automática
  if (dtr > 0.034) slowT += dtr; else slowT = Math.max(0, slowT - dtr * 0.5);
  if (slowT > 2.5 && prVal > 0.75) { prVal = Math.max(0.75, prVal - 0.25); renderer.setPixelRatio(prVal); gfx.resize(); slowT = 0; }
}

// início
applyQuality(); prVal = renderer.getPixelRatio(); checkRot();

goHome(); requestAnimationFrame(frame);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
globalThis.__r = { sim(sec) { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { raceStep(1 / 60); if (race && race.shown) break; } syncMeshes(1 / 60); chaseCam(player, 1 / 60, true); }, get S() { return S; }, get cars() { return cars; }, get race() { return race; }, D, startRace, PISTAS, renderer, camera, scene, touch, keys };
