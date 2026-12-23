// Curvas do Pará · Circuitos 3D (beta) — Copa Uno no Autódromo Vale do Sol
import * as THREE from 'three';
import { Sky } from './Sky.js';

const $ = id => document.getElementById(id);
const TEST = new URLSearchParams(location.search).has('test');
const TOUCH = (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
const MOBILE = TOUCH && Math.min(screen.width, screen.height) < 900;
if (TOUCH) document.body.classList.add('touch');
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647 })();
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) };
const fmt = t => { if (!(t > 0)) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(2).padStart(5, '0').replace('.', ',') };

// ======================================================================= TRAÇADO
// Inspirado em Interlagos (anti-horário). ['S', metros] reta; ['C', graus (+ esquerda), raio] curva.
const TRACK = {
  name: 'Autódromo Vale do Sol', W: 6.6, step: 2,
  segs: [
    ['S', 230], ['C', 92, 34], ['S', 20], ['C', -72, 40], ['S', 40], ['C', 84, 130],
    ['S', 330], ['C', 10, 500], ['S', 200], ['C', 104, 48], ['S', 150],
    ['C', -82, 62], ['S', 70], ['C', -58, 55], ['S', 110], ['C', 116, 30], ['S', 90], ['C', -92, 28], ['S', 80],
    ['C', 80, 75], ['S', 120], ['C', 96, 52], ['S', 140], ['C', 82, 260], ['S', 200]
  ],
  names: [[0, 'Reta dos Boxes'], [1, 'S do Vale'], [5, 'Curva do Sol'], [6, 'Reta Oposta'], [9, 'Descida do Lago'], [11, 'Ferradura'], [13, 'Laranjinha'], [15, 'Pinheirinho'], [17, 'Bico de Pato'], [19, 'Mergulho'], [21, 'Junção'], [23, 'Subida dos Boxes']],
  hill: [[0, 10], [.07, 4], [.16, 1], [.3, -6], [.38, -9], [.48, -5], [.56, -3], [.62, -2], [.7, -7], [.78, -6], [.9, 4], [1, 10]],
  startS: 60
};
function buildTrack(T) {
  const segs = T.segs.map(s => s.slice());
  const walk = () => {
    let x = 0, z = 0, h = 0; const P = [];
    for (let si = 0; si < segs.length; si++) {
      const sg = segs[si];
      if (sg[0] === 'S') { const n = Math.max(1, Math.round(sg[1] / 1)); for (let i = 0; i < n; i++) { x += Math.cos(h) * sg[1] / n; z += Math.sin(h) * sg[1] / n; P.push([x, z, h, 0, si]) } }
      else { const a = sg[1] * Math.PI / 180, R = sg[2], len = Math.abs(a) * R, n = Math.max(2, Math.round(len)), k = Math.sign(a) / R; for (let i = 0; i < n; i++) { h += a / n; x += Math.cos(h) * len / n; z += Math.sin(h) * len / n; P.push([x, z, h, k, si]) } }
    }
    return P;
  };
  // fecha a volta corrigindo um pouco todas as retas
  const straights = segs.map((sg, i) => sg[0] === 'S' ? i : -1).filter(i => i >= 0);
  for (let it = 0; it < 14; it++) {
    const P = walk(), e = P[P.length - 1]; if (Math.hypot(e[0], e[1]) < .02) break;
    let h = 0; const dirs = {}; for (let si = 0; si < segs.length; si++) { const sg = segs[si]; if (sg[0] === 'S') dirs[si] = [Math.cos(h), Math.sin(h)]; else h += sg[1] * Math.PI / 180 }
    let m00 = 0, m01 = 0, m11 = 0; straights.forEach(i => { const [u, v] = dirs[i], w = segs[i][1]; m00 += w * u * u; m01 += w * u * v; m11 += w * v * v });
    const det = m00 * m11 - m01 * m01, lx = -(m11 * e[0] - m01 * e[1]) / det, lz = -(-m01 * e[0] + m00 * e[1]) / det;
    straights.forEach(i => { segs[i][1] = Math.max(15, segs[i][1] + segs[i][1] * (dirs[i][0] * lx + dirs[i][1] * lz)) });
  }
  const raw = walk();
  // amostras a cada 2 m
  const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const Lraw = cum[cum.length - 1] + Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  const N = Math.floor(Lraw / T.step), L = N * T.step;
  const X = new Float32Array(N), Z = new Float32Array(N), Y = new Float32Array(N), H = new Float32Array(N), K = new Float32Array(N), SEG = new Int16Array(N);
  let j = 0;
  for (let i = 0; i < N; i++) {
    const s = i * T.step * Lraw / L;
    while (j < raw.length - 2 && cum[j + 1] < s) j++;
    const f = clamp((s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), 0, 1);
    X[i] = raw[j][0] + (raw[j + 1][0] - raw[j][0]) * f; Z[i] = raw[j][1] + (raw[j + 1][1] - raw[j][1]) * f;
    K[i] = raw[j][3]; SEG[i] = raw[j][4];
  }
  for (let i = 0; i < N; i++) { const a = (i + 1) % N, b = (i - 1 + N) % N; H[i] = Math.atan2(Z[a] - Z[b], X[a] - X[b]) }
  // curvatura suavizada (transição das retas para as curvas)
  const Ks = new Float32Array(N); for (let i = 0; i < N; i++) { let acc = 0; for (let q = -4; q <= 4; q++) acc += K[(i + q + N) % N]; Ks[i] = acc / 9 }
  // relevo
  const hl = T.hill;
  for (let i = 0; i < N; i++) { const u = i / N; let q = 1; while (q < hl.length - 1 && hl[q][0] < u) q++; const [a, ha] = hl[q - 1], [b, hb] = hl[q], t = clamp((u - a) / (b - a), 0, 1); Y[i] = ha + (hb - ha) * (1 - Math.cos(t * Math.PI)) / 2 }
  // centro do desenho
  let cx = 0, cz = 0; for (let i = 0; i < N; i++) { cx += X[i]; cz += Z[i] } cx /= N; cz /= N;
  for (let i = 0; i < N; i++) { X[i] -= cx; Z[i] -= cz }
  return { N, L, X, Y, Z, H, K: Ks, SEG, W: T.W, step: T.step, segs };
}
const TR = buildTrack(TRACK);
const { N, L, W } = TR;
const idx = s => { const u = ((s % L) + L) % L / TR.step; const i = Math.floor(u); return [i % N, (i + 1) % N, u - i] };
function trackAt(s, d, out) {
  const [i, j, f] = idx(s);
  const x = TR.X[i] + (TR.X[j] - TR.X[i]) * f, z = TR.Z[i] + (TR.Z[j] - TR.Z[i]) * f, y = TR.Y[i] + (TR.Y[j] - TR.Y[i]) * f;
  let h = TR.H[i] + Math.atan2(Math.sin(TR.H[j] - TR.H[i]), Math.cos(TR.H[j] - TR.H[i])) * f;
  const nx = -Math.sin(h), nz = Math.cos(h);
  out.x = x + nx * d; out.z = z + nz * d; out.y = y; out.h = h; out.k = TR.K[i] + (TR.K[j] - TR.K[i]) * f;
  out.grade = (TR.Y[j] - TR.Y[i]) / TR.step;
  return out;
}
const curv = s => { const [i, j, f] = idx(s); return TR.K[i] + (TR.K[j] - TR.K[i]) * f };
// espaço livre de cada lado (para muros e cenário não invadirem outro trecho da pista)
const roomL = new Float32Array(N), roomR = new Float32Array(N);
{
  const cell = 30, grid = new Map(), key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  for (let i = 0; i < N; i++) { const k = key(TR.X[i], TR.Z[i]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i) }
  for (let i = 0; i < N; i++) {
    let bl = 60, br = 60; const nx = -Math.sin(TR.H[i]), nz = Math.cos(TR.H[i]);
    const gx = Math.floor(TR.X[i] / cell), gz = Math.floor(TR.Z[i] / cell);
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const arr = grid.get((gx + a) + ',' + (gz + b)); if (!arr) continue;
      for (const j of arr) { const ds = Math.min(Math.abs(i - j), N - Math.abs(i - j)); if (ds < 40) continue; const dx = TR.X[j] - TR.X[i], dz = TR.Z[j] - TR.Z[i], dist = Math.hypot(dx, dz), side = dx * nx + dz * nz; if (side > 0) bl = Math.min(bl, dist); else br = Math.min(br, dist) } }
    roomL[i] = bl; roomR[i] = br;
  }
}
const sideRoom = (i, sd) => sd > 0 ? roomL[i] : roomR[i];
// zonas de zebra e brita
const kerbIn = new Int8Array(N), kerbOut = new Int8Array(N), grav = new Int8Array(N);
for (let i = 0; i < N; i++) {
  const k = TR.K[i]; if (Math.abs(k) > 1 / 170) kerbIn[i] = Math.sign(k);
  let kk = 0; for (let q = 0; q < 14; q++) kk = Math.max(kk, Math.abs(TR.K[(i - q + N) % N]) > 1 / 170 ? 1 : 0);
  if (kk && Math.abs(k) < 1 / 90) { let sgn = 0; for (let q = 0; q < 14; q++) { const kq = TR.K[(i - q + N) % N]; if (Math.abs(kq) > 1 / 170) { sgn = Math.sign(kq); break } } kerbOut[i] = -sgn }
  if (Math.abs(k) > 1 / 120 || kerbOut[i]) { let sgn = 0; for (let q = 0; q < 30; q++) { const kq = TR.K[(i - q + N) % N]; if (Math.abs(kq) > 1 / 120) { sgn = Math.sign(kq); break } } if (sgn) grav[i] = -sgn }
}
for (let i = 0; i < N; i++) if (kerbIn[i]) kerbOut[i] = kerbOut[i] === kerbIn[i] ? 0 : kerbOut[i];
const barrierAt = (i, sd) => clamp(Math.min(W + (grav[i] === sd ? 17 : 11), sideRoom(i, sd) / 2 - 1.5), W + 2.5, 40);
// traçado ideal e velocidade dos adversários
const lineD = new Float32Array(N);
{
  const tmp = new Float32Array(N);
  for (let i = 0; i < N; i++) { const k = TR.K[i]; tmp[i] = Math.sign(k) * Math.min(1, Math.abs(k) * 45) * (W - 1.6) }
  for (let i = 0; i < N; i++) { let a = 0, wsum = 0; for (let q = -20; q <= 20; q++) { const w = 1 - Math.abs(q) / 21; a += tmp[(i + q + N) % N] * w; wsum += w } lineD[i] = a / wsum }
}
function speedProfile(mu, vmax, acc, dec) {
  const v = new Float32Array(N), g = 9.81;
  for (let i = 0; i < N; i++) { let k = 0; for (let q = 0; q < 6; q++) k = Math.max(k, Math.abs(TR.K[(i + q) % N])); v[i] = Math.min(vmax, Math.sqrt(mu * g / Math.max(1e-5, k))) }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = N - 1; i >= 0; i--) { const n = v[(i + 1) % N]; v[i] = Math.min(v[i], Math.sqrt(n * n + 2 * dec * TR.step)) }
    for (let i = 0; i < N; i++) { const p = v[(i - 1 + N) % N]; v[i] = Math.min(v[i], Math.sqrt(p * p + 2 * acc * TR.step)) }
  }
  return v;
}

// ======================================================================= CENA
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !MOBILE, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.3 : 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, .2, 5000);
const sky = new Sky(); sky.scale.setScalar(4500); scene.add(sky);
const sun = new THREE.DirectionalLight(0xffffff, 3.2);
sun.castShadow = true; sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 400 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x4a5a32, 1.1); scene.add(hemi);
const sunDir = new THREE.Vector3(), photoTint = new THREE.Color(1, 1, 1);
let envRT = null;
function setTime(tod) {
  const u = sky.material.uniforms;
  const elev = tod === 'dusk' ? 4 : 52, azim = tod === 'dusk' ? 245 : 200;
  u.turbidity.value = tod === 'dusk' ? 6 : 3.2; u.rayleigh.value = tod === 'dusk' ? 3 : 1.1; u.mieCoefficient.value = .004; u.mieDirectionalG.value = .82;
  sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elev), THREE.MathUtils.degToRad(azim));
  u.sunPosition.value.copy(sunDir);
  sun.color.set(tod === 'dusk' ? 0xffc48a : 0xfff4e6); sun.intensity = tod === 'dusk' ? 2.2 : 3.2;
  hemi.intensity = tod === 'dusk' ? .7 : 1.1; hemi.color.set(tod === 'dusk' ? 0xffd2b0 : 0xcfe3ff);
  scene.fog = new THREE.Fog(tod === 'dusk' ? 0xc9a48e : 0xc4d3dc, 350, 2600);
  renderer.toneMappingExposure = tod === 'dusk' ? .75 : .9;
  photoTint.setRGB(...(tod === 'dusk' ? [1.05, .86, .74] : [1.08, 1.06, 1.04]));
  for (const c of cars) if (c.obj.userData.tint) c.obj.userData.tint.copy(photoTint);
  // reflexos da pintura vêm do próprio céu
  const pm = new THREE.PMREMGenerator(renderer); const sc = new THREE.Scene(); const s2 = new Sky(); s2.scale.setScalar(1000); Object.assign(s2.material.uniforms.sunPosition.value, sunDir);
  for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) s2.material.uniforms[k].value = u[k].value;
  sc.add(s2); if (envRT) envRT.dispose(); envRT = pm.fromScene(sc); scene.environment = envRT.texture; pm.dispose();
}

// ---------- texturas desenhadas em código
function canvasTex(w, h, draw, repeat) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping } return t;
}
const noise = (g, w, h, base, amp, n, sz) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const c = Math.floor(amp * (rnd() - .5)); g.fillStyle = `rgba(${c > 0 ? 255 : 0},${c > 0 ? 255 : 0},${c > 0 ? 255 : 0},${Math.abs(c) / 255})`; g.fillRect(rnd() * w, rnd() * h, sz, sz) } };
const texAsphalt = canvasTex(512, 512, (g, w, h) => { noise(g, w, h, '#4a4c4f', 70, 26000, 2); noise2(g, w, h) }, true);
function noise2(g, w, h) { for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${.03 + rnd() * .04})`; g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 20 + rnd() * 60, 10 + rnd() * 30, rnd() * 3, 0, 7); g.fill() } }
texAsphalt.repeat.set(1, 1);
const texGrass = canvasTex(512, 512, (g, w, h) => { noise(g, w, h, '#4f7a32', 60, 30000, 2); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '30,60,20' : '120,160,70'},.25)`; g.fillRect(rnd() * w, rnd() * h, 1, 4 + rnd() * 5) } }, true);
const texGravel = canvasTex(256, 256, (g, w, h) => { noise(g, w, h, '#cdb68c', 110, 14000, 2) }, true);
const texCrowd = null;

// ---------- materiais
const M = {
  asphalt: new THREE.MeshStandardMaterial({ map: texAsphalt, roughness: .92, metalness: 0 }),
  grass: new THREE.MeshStandardMaterial({ map: texGrass, roughness: 1 }),
  gravel: new THREE.MeshStandardMaterial({ map: texGravel, roughness: 1 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf2f2ec, roughness: .6 }),
  kerb: new THREE.MeshStandardMaterial({ roughness: .55, map: canvasTex(8, 64, (g, w, h) => { g.fillStyle = '#c8211a'; g.fillRect(0, 0, w, h / 2); g.fillStyle = '#f1f1ea'; g.fillRect(0, h / 2, w, h / 2) }, true) }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb8bfc4, metalness: .85, roughness: .35 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0xc9c9c2, roughness: .9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: .7 }),
};
for (const m of [M.asphalt, M.kerb, M.white, M.gravel]) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2 }
M.white.polygonOffsetFactor = -2; M.white.polygonOffsetUnits = -4; M.kerb.polygonOffsetFactor = -2; M.kerb.polygonOffsetUnits = -4;

// ---------- faixas ao longo da pista (asfalto, zebras, brita, gramado lateral)
const P0 = {}, P1 = {};
function ribbon(d0f, d1f, yOff, mat, opts = {}) {
  const pos = [], uv = [], col = [], ind = [];
  let vi = 0, open = false;
  for (let i = 0; i <= N; i++) {
    const ii = i % N, s = i * TR.step;
    const d0 = d0f(ii), d1 = d1f(ii);
    if (d0 === null || d1 === null) { open = false; continue }
    trackAt(s, d0, P0); trackAt(s, d1, P1);
    const y0 = P0.y + (typeof yOff === 'function' ? yOff(ii, 0) : yOff), y1 = P1.y + (typeof yOff === 'function' ? yOff(ii, 1) : yOff);
    pos.push(P0.x, y0, P0.z, P1.x, y1, P1.z);
    const v = s / (opts.vScale || 8);
    uv.push(opts.uWorld ? P0.x / 16 : 0, opts.uWorld ? P0.z / 16 : v, opts.uWorld ? P1.x / 16 : (opts.uScale || 1), opts.uWorld ? P1.z / 16 : v);
    if (opts.color) { const c = opts.color(ii); col.push(c[0], c[1], c[2], c[0], c[1], c[2]) }
    if (open) { const a = vi - 2; ind.push(a, a + 1, vi, a + 1, vi + 1, vi) }
    vi += 2; open = true;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (opts.color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(ind); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); return m;
}
function buildTrackScene() {
  // asfalto com leve abaulamento
  ribbon(() => -W, () => W, (i, side) => .02, M.asphalt, { vScale: 14, uScale: 1.6 });
  // linhas brancas das bordas
  ribbon(() => W - .5, () => W - .25, .035, M.white); ribbon(() => -W + .25, () => -W + .5, .035, M.white);
  // zebras vermelhas e brancas (dentro e fora das curvas)
  const kc = i => (Math.floor(i / 1.25) % 2 ? [.78, .1, .08] : [.92, .92, .88]);
  for (const sd of [1, -1]) {
    ribbon(i => (kerbIn[i] === sd || kerbOut[i] === sd) ? (sd > 0 ? W - .15 : -W - 1.15) : null, i => (kerbIn[i] === sd || kerbOut[i] === sd) ? (sd > 0 ? W + 1.15 : -W + .15) : null,
      (i, e) => (sd > 0 ? (e ? .06 : .09) : (e ? .09 : .06)), M.kerb, { vScale: 4 });
  }
  // gramado e brita junto à pista
  for (const sd of [1, -1]) {
    ribbon(i => sd > 0 ? W + 1.1 : -barrierAt(i, -1) - 1.5, i => sd > 0 ? barrierAt(i, 1) + 1.5 : -W - 1.1, -.03, M.grass, { uWorld: true });
    ribbon(i => grav[i] === sd ? (sd > 0 ? W + 2.2 : -barrierAt(i, -1) + .4) : null, i => grav[i] === sd ? (sd > 0 ? barrierAt(i, 1) - .4 : -W - 2.2) : null, .0, M.gravel, { uWorld: true });
  }
  // guard-rail (duas lâminas) e postes
  const railMat = M.steel, posts = [];
  for (const sd of [1, -1]) {
    for (const [h0, h1] of [[.35, .62], [.7, .95]]) {
      const pos = [], ind = []; let vi = 0;
      for (let i = 0; i <= N; i++) { const ii = i % N, b = barrierAt(ii, sd) * sd; trackAt(i * TR.step, b, P0); pos.push(P0.x, P0.y + h0, P0.z, P0.x, P0.y + h1, P0.z); if (i) { const a = vi - 2; ind.push(a, vi, a + 1, a + 1, vi, vi + 1) } vi += 2 }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals();
      const m = new THREE.Mesh(g, railMat); m.material.side = THREE.DoubleSide; m.castShadow = true; m.receiveShadow = true; scene.add(m);
    }
    for (let i = 0; i < N; i += 2) { trackAt(i * TR.step, barrierAt(i, sd) * sd, P0); posts.push([P0.x, P0.y, P0.z]) }
  }
  const pg = new THREE.BoxGeometry(.12, 1.05, .12); pg.translate(0, .52, 0);
  const pm = new THREE.InstancedMesh(pg, M.dark, posts.length); const m4 = new THREE.Matrix4();
  posts.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); pm.setMatrixAt(i, m4) }); pm.computeBoundingSphere(); scene.add(pm);
  // tela de proteção (alfa recortado)
  const fenceTex = canvasTex(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(200,210,215,.9)'; g.lineWidth = 2; for (let i = -64; i < 128; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke() } }, true);
  const fenceMat = new THREE.MeshStandardMaterial({ map: fenceTex, alphaTest: .4, transparent: false, side: THREE.DoubleSide, roughness: .6, metalness: .5 });
  for (const sd of [1, -1]) {
    const pos = [], uv = [], ind = []; let vi = 0;
    for (let i = 0; i <= N; i++) { const ii = i % N, b = (barrierAt(ii, sd) + .2) * sd; trackAt(i * TR.step, b, P0); pos.push(P0.x, P0.y + 1, P0.z, P0.x, P0.y + 3.6, P0.z); uv.push(i * TR.step / 2.2, 0, i * TR.step / 2.2, 1.2); if (i) { const a = vi - 2; ind.push(a, vi, a + 1, a + 1, vi, vi + 1) } vi += 2 }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, fenceMat));
  }
  // linha de chegada quadriculada
  const chk = canvasTex(128, 32, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4ee'; g.fillRect(x * 8, y * 8, 8, 8) } });
  const chkMat = new THREE.MeshStandardMaterial({ map: chk, roughness: .6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const s0 = TRACK.startS;
  { const pos = [], uv = []; const s = [s0 - 1, s0 + 1];
    for (const ss of s) for (const d of [-W, W]) { trackAt(ss, d, P0); pos.push(P0.x, P0.y + .04, P0.z) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 2, 1, 1, 2, 3]); g.computeVertexNormals();
    const m = new THREE.Mesh(g, chkMat); m.receiveShadow = true; scene.add(m) }
  // grid de largada pintado
  for (let n = 0; n < 10; n++) { const s = s0 - 10 - Math.floor(n / 2) * 8, d = (n % 2 ? -1 : 1) * 2.6;
    ribbon(i => { const ss = i * TR.step; return Math.abs(ss - s) < 1.01 ? d - 1 : null }, i => { const ss = i * TR.step; return Math.abs(ss - s) < 1.01 ? d + 1 : null }, .04, M.white) }
}

// ---------- terreno ao redor (acompanha a altura da pista, colinas ao longe)
function buildTerrain() {
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < N; i++) { mnx = Math.min(mnx, TR.X[i]); mxx = Math.max(mxx, TR.X[i]); mnz = Math.min(mnz, TR.Z[i]); mxz = Math.max(mxz, TR.Z[i]) }
  const pad = 700, sx = mxx - mnx + pad * 2, sz = mxz - mnz + pad * 2, res = MOBILE ? 16 : 11;
  const nx = Math.ceil(sx / res), nz = Math.ceil(sz / res);
  const g = new THREE.PlaneGeometry(sx, sz, nx, nz); g.rotateX(-Math.PI / 2); g.translate((mnx + mxx) / 2, 0, (mnz + mxz) / 2);
  const cell = 24, grid = new Map(), key = (x, z) => Math.floor(x / cell) + ',' + Math.floor(z / cell);
  for (let i = 0; i < N; i += 2) { const k = key(TR.X[i], TR.Z[i]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i) }
  const p = g.attributes.position;
  for (let v = 0; v < p.count; v++) {
    const x = p.getX(v), z = p.getZ(v); let best = 1e9, bi = -1; const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    for (let r = 0; r <= 6 && bi < 0 || r <= 1; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const arr = grid.get((gx + a) + ',' + (gz + b)); if (arr) for (const i of arr) { const d = (TR.X[i] - x) ** 2 + (TR.Z[i] - z) ** 2; if (d < best) { best = d; bi = i } } }
    const dist = Math.sqrt(best), th = bi >= 0 ? TR.Y[bi] : 0;
    const far = Math.sin(x * .004) * 9 + Math.cos(z * .0033 + 1) * 11 + Math.sin((x + z) * .0016) * 14;
    const f = clamp((dist - 45) / 260, 0, 1), ease = f * f * (3 - 2 * f);
    p.setY(v, th - .6 * (1 - ease) + (far + th * .4) * ease + (dist < 45 ? -.4 : 0));
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv; for (let v = 0; v < uv.count; v++) uv.setXY(v, p.getX(v) / 16, p.getZ(v) / 16);
  const m = new THREE.Mesh(g, M.grass); m.receiveShadow = true; scene.add(m);
  return { mnx, mxx, mnz, mxz, grid, cell };
}
const nearTrack = (TG, x, z, r) => { const gx = Math.floor(x / TG.cell), gz = Math.floor(z / TG.cell), R = Math.ceil(r / TG.cell) + 1; let best = 1e9;
  for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const arr = TG.grid.get((gx + a) + ',' + (gz + b)); if (arr) for (const i of arr) best = Math.min(best, (TR.X[i] - x) ** 2 + (TR.Z[i] - z) ** 2) } return Math.sqrt(best) };

// ---------- arquibancadas, boxes, pórtico, ponte, placas
const people = [], peopleCol = [];
function standAlong(sA, sB, sd) {
  const rows = 9, dl = 1.6, dh = .95, mat = new THREE.MeshStandardMaterial({ color: 0x9ea3a6, roughness: .9 });
  const seatCols = [0x2f5d8a, 0xc33b34, 0xe0a42a, 0x1d8a4c];
  const pos = [], ind = [], col = []; let vi = 0;
  const seatColor = new THREE.Color(seatCols[Math.floor(Math.abs(sA)) % 4]);
  for (let r = 0; r < rows; r++) {
    for (const part of ['riser', 'tread']) {
      let first = true;
      for (let s = sA; s <= sB; s += 4) {
        const i = idx(s)[0], base = barrierAt(i, sd) + 4;
        const l0 = (base + r * dl) * sd, l1 = (base + (r + 1) * dl) * sd, y0 = 1 + r * dh;
        trackAt(s, l0, P0); trackAt(s, l1, P1);
        const yb = Math.max(P0.y, TR.Y[i]);
        if (part === 'riser') pos.push(P0.x, yb + y0 - dh, P0.z, P0.x, yb + y0, P0.z);
        else pos.push(P0.x, yb + y0, P0.z, P1.x, yb + y0, P1.z);
        const c = part === 'riser' ? [.62, .63, .62] : [seatColor.r * .85, seatColor.g * .85, seatColor.b * .85];
        col.push(...c, ...c);
        if (!first) { const a = vi - 2; ind.push(a, vi, a + 1, a + 1, vi, vi + 1) }
        first = false; vi += 2;
        // torcida sentada nesta fileira
        if (part === 'tread') for (let q = 0; q < 4; q += .62) {
          if (hash(s * 7 + q * 13 + r * 31) < (MOBILE ? .5 : .14)) continue;
          const ss = s + q; trackAt(ss, l0 + sd * dl * .3, P0);
          people.push([P0.x, Math.max(P0.y, TR.Y[i]) + y0, P0.z, P0.h]);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ind); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; scene.add(m);
  // teto e colunas
  const roofPos = [], roofInd = []; vi = 0;
  for (let s = sA; s <= sB; s += 4) { const i = idx(s)[0], base = barrierAt(i, sd) + 4; trackAt(s, (base - .8) * sd, P0); trackAt(s, (base + rows * dl + .5) * sd, P1); const yb = TR.Y[i] + 1 + rows * dh + 4.2; roofPos.push(P0.x, yb, P0.z, P1.x, yb + .9, P1.z); if (s > sA) { const a = vi - 2; roofInd.push(a, vi, a + 1, a + 1, vi, vi + 1) } vi += 2 }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(roofPos, 3)); rg.setIndex(roofInd); rg.computeVertexNormals();
  const roof = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0xdfe3e4, roughness: .5, metalness: .3, side: THREE.DoubleSide })); roof.castShadow = true; scene.add(roof);
  const colG = new THREE.CylinderGeometry(.18, .18, 1, 8); colG.translate(0, .5, 0);
  for (let s = sA; s <= sB; s += 16) { const i = idx(s)[0], base = barrierAt(i, sd) + 4; for (const off of [-.6, rows * dl + .3]) { trackAt(s, (base + off) * sd, P0); const hgt = 1 + rows * dh + 4.2 + (off > 0 ? .9 : 0); const c = new THREE.Mesh(colG, M.steel); c.scale.y = hgt; c.position.set(P0.x, TR.Y[i], P0.z); c.castShadow = true; scene.add(c) } }
  // fundo da arquibancada
  const backPos = [], backInd = []; vi = 0;
  for (let s = sA; s <= sB; s += 4) { const i = idx(s)[0], base = barrierAt(i, sd) + 4; trackAt(s, (base + rows * dl) * sd, P0); backPos.push(P0.x, TR.Y[i], P0.z, P0.x, TR.Y[i] + 1 + rows * dh + 4.6, P0.z); if (s > sA) { const a = vi - 2; backInd.push(a, vi, a + 1, a + 1, vi, vi + 1) } vi += 2 }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3)); bg.setIndex(backInd); bg.computeVertexNormals();
  scene.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0x59626a, roughness: .9, side: THREE.DoubleSide })));
}
function buildPeople() {
  if (!people.length) return;
  const body = new THREE.BoxGeometry(.42, .62, .3); body.translate(0, .31, 0);
  const head = new THREE.IcosahedronGeometry(.14, 0); head.translate(0, .77, 0);
  const shirts = [0xf3d34a, 0xf4f1ea, 0xe24c3a, 0x2c7be0, 0x28a35a, 0x1d2430, 0xff8a2a, 0x8e44ad, 0xc8302a, 0xffffff];
  const skins = [0xc89474, 0x8d5b3f, 0xe8b896, 0x5e3b29, 0xb07a55];
  const mb = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ roughness: .8 }), people.length);
  const mh = new THREE.InstancedMesh(head, new THREE.MeshStandardMaterial({ roughness: .7 }), people.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(), v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  people.forEach((p, i) => {
    e.set(0, -p[3] + Math.PI / 2 + (hash(i) - .5) * .4, 0); q.setFromEuler(e); v.set(p[0], p[1], p[2]); sc.setScalar(.9 + hash(i * 3) * .25);
    m4.compose(v, q, sc); mb.setMatrixAt(i, m4); mh.setMatrixAt(i, m4);
    mb.setColorAt(i, c.set(shirts[Math.floor(hash(i * 5) * shirts.length)])); mh.setColorAt(i, c.set(skins[Math.floor(hash(i * 7) * skins.length)]));
  });
  for (const m of [mb, mh]) { m.computeBoundingSphere(); m.castShadow = false; m.receiveShadow = true; scene.add(m) }
}
function buildPits(sA, sB, sd) {
  const doorTex = canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#e7e9ea'; g.fillRect(0, 0, w, h);
    const team = ['#c8302a', '#1f5fbf', '#f2c230', '#1d8a4c', '#e86a1c', '#7b3fb0', '#d6ff60', '#0e2a3d'];
    for (let i = 0; i < 4; i++) { g.fillStyle = '#2a2f33'; g.fillRect(i * 128 + 10, 34, 108, 94); g.fillStyle = team[i % 8]; g.fillRect(i * 128 + 10, 18, 108, 14); g.fillStyle = '#3a4045'; for (let y = 40; y < 128; y += 9) g.fillRect(i * 128 + 12, y, 104, 2) }
    g.fillStyle = '#0e2a3d'; g.fillRect(0, 0, w, 14);
  }, true);
  const L2 = sB - sA, i0 = idx((sA + sB) / 2)[0];
  const pos = [], uv = [], ind = []; let vi = 0;
  for (let s = sA; s <= sB; s += 4) { const i = idx(s)[0]; trackAt(s, sd * (W + 13), P0); pos.push(P0.x, TR.Y[i], P0.z, P0.x, TR.Y[i] + 8, P0.z); uv.push((s - sA) / 24, 0, (s - sA) / 24, 1); if (s > sA) { const a = vi - 2; ind.push(a, a + 1, vi, a + 1, vi + 1, vi) } vi += 2 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals();
  const face = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: doorTex, roughness: .6, side: THREE.DoubleSide })); face.castShadow = true; face.receiveShadow = true; scene.add(face);
  // telhado do prédio dos boxes
  const rp = [], ri = []; vi = 0;
  for (let s = sA; s <= sB; s += 4) { const i = idx(s)[0]; trackAt(s, sd * (W + 12), P0); trackAt(s, sd * (W + 26), P1); rp.push(P0.x, TR.Y[i] + 8.2, P0.z, P1.x, TR.Y[i] + 8.2, P1.z); if (s > sA) { const a = vi - 2; ri.push(a, vi, a + 1, a + 1, vi, vi + 1) } vi += 2 }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setIndex(ri); rg.computeVertexNormals();
  const roof = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0xc3c7c9, roughness: .7, side: THREE.DoubleSide })); roof.castShadow = true; scene.add(roof);
  // muro dos boxes e pit lane
  ribbon(i => { const s = i * TR.step; return s >= sA && s <= sB ? (sd > 0 ? W + 2.5 : -W - 12) : null }, i => { const s = i * TR.step; return s >= sA && s <= sB ? (sd > 0 ? W + 12 : -W - 2.5) : null }, .01, M.asphalt, { vScale: 14 });
  for (const [h0, h1] of [[0, 1.1]]) { const pos2 = [], ind2 = []; vi = 0; for (let s = sA; s <= sB; s += 2) { trackAt(s, sd * (W + 2), P0); pos2.push(P0.x, P0.y + h0, P0.z, P0.x, P0.y + h1, P0.z); if (s > sA) { const a = vi - 2; ind2.push(a, vi, a + 1, a + 1, vi, vi + 1) } vi += 2 }
    const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(pos2, 3)); g2.setIndex(ind2); g2.computeVertexNormals(); const w2 = new THREE.Mesh(g2, new THREE.MeshStandardMaterial({ color: 0xe0e2df, roughness: .8, side: THREE.DoubleSide })); w2.castShadow = true; w2.receiveShadow = true; scene.add(w2) }
}
let startLights = [];
function buildGantry() {
  const s = TRACK.startS; trackAt(s, 0, P0);
  const grp = new THREE.Group(); grp.position.set(P0.x, P0.y, P0.z); grp.rotation.y = -P0.h + Math.PI / 2;
  const span = W * 2 + 4;
  for (const x of [-span / 2, span / 2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.5, 8, .5), M.dark); p.position.set(x, 4, 0); p.castShadow = true; grp.add(p) }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + .5, 1.4, .7), new THREE.MeshStandardMaterial({ color: 0x1b2328, roughness: .6 })); beam.position.set(0, 7.4, 0); beam.castShadow = true; grp.add(beam);
  const sign = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#1b2328'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6ff60'; g.font = 'italic 900 44px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('CURVAS DO PARÁ · COPA CURVAS', w / 2, 47, w - 24) });
  for (const z of [-.36, .36]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(span * .7, 1), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false })); pl.position.set(-span * .1, 7.4, z); if (z < 0) pl.rotation.y = Math.PI; grp.add(pl) }
  for (let i = 0; i < 5; i++) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(.7, .7, .3), M.dark); box.position.set(span * .3 + i * .85 - 1.6, 6.1, -.25); grp.add(box);
    const lm = new THREE.MeshStandardMaterial({ color: 0x3a1512, emissive: 0x000000, roughness: .3 });
    const l = new THREE.Mesh(new THREE.CircleGeometry(.24, 18), lm); l.position.set(span * .3 + i * .85 - 1.6, 6.1, -.41); l.rotation.y = Math.PI; grp.add(l); startLights.push(lm);
  }
  scene.add(grp);
}
function setStartLights(n) { startLights.forEach((m, i) => { const on = i < n; m.color.set(on ? 0xff2a1a : 0x3a1512); m.emissive.set(on ? 0xff2a1a : 0x000000); m.emissiveIntensity = on ? 3 : 0 }) }
function buildBridge(s, text) {
  trackAt(s, 0, P0);
  const grp = new THREE.Group(); grp.position.set(P0.x, P0.y, P0.z); grp.rotation.y = -P0.h + Math.PI / 2;
  const span = W * 2 + 18;
  const tex = canvasTex(1024, 96, (g, w, h) => { g.fillStyle = '#f2f3f1'; g.fillRect(0, 0, w, h); g.fillStyle = '#c8302a'; g.font = '900 70px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(text, w / 2, 72) });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(span, 2.2, 3), [M.concrete, M.concrete, M.concrete, M.concrete, new THREE.MeshStandardMaterial({ map: tex, roughness: .6 }), new THREE.MeshStandardMaterial({ map: tex, roughness: .6 })]);
  deck.position.y = 7.6; deck.castShadow = true; grp.add(deck);
  for (const x of [-span / 2 + 2, span / 2 - 2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.4, 6.6, 2.4), M.concrete); p.position.set(x, 3.3, 0); p.castShadow = true; grp.add(p) }
  scene.add(grp);
}
function buildAds() {
  const brands = ['CURVAS DO PARÁ', 'PISTA STUDIO', 'AÇAÍ TURBO', 'GUAMÁ PNEUS', 'BELÉM MOTORS', 'TACACÁ ENERGY', 'CUPUAÇU OIL', 'RIO GUAMÁ'];
  const cols = [['#0e2a3d', '#fff'], ['#c8302a', '#fff'], ['#1d8a4c', '#fff'], ['#f2c230', '#1b1b1b']];
  const mats = brands.map((b, i) => new THREE.MeshStandardMaterial({ roughness: .6, map: canvasTex(512, 96, (g, w, h) => { const [bg, fg] = cols[i % 4]; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = '900 60px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(b, w / 2, 70, w - 20) }) }));
  const geo = new THREE.PlaneGeometry(6, 1.1), grp = new THREE.Group(); scene.add(grp);
  let n = 0;
  for (let i = 0; i < N; i += 28) for (const sd of [1, -1]) {
    if (hash(i * 3 + sd) < .35) continue;
    const s = i * TR.step, b = barrierAt(i, sd) - .15; trackAt(s, b * sd, P0);
    const m = new THREE.Mesh(geo, mats[n++ % mats.length]); m.position.set(P0.x, P0.y + 1.05, P0.z); m.rotation.y = -P0.h + (sd > 0 ? Math.PI : 0); grp.add(m);
  }
  mergeByMaterial(grp, []);
}
// ---------- árvores e cidade ao fundo (instâncias: leve)
function buildTrees(TG) {
  const count = MOBILE ? 520 : 1100, trunks = [], crowns = [];
  let tries = 0;
  while (crowns.length < count && tries < count * 12) {
    tries++;
    const x = TG.mnx - 500 + rnd() * (TG.mxx - TG.mnx + 1000), z = TG.mnz - 500 + rnd() * (TG.mnz < 0 ? TG.mxz - TG.mnz + 1000 : TG.mxz - TG.mnz + 1000);
    const d = nearTrack(TG, x, z, 60); if (d < 42) continue;
    // aglomera em bosques
    if (hash(Math.floor(x / 90) * 17 + Math.floor(z / 90) * 31) < .35) continue;
    const s = 6 + rnd() * 9; crowns.push([x, z, s, rnd()]);
  }
  const tg = new THREE.CylinderGeometry(.25, .4, 1, 6); tg.translate(0, .5, 0);
  const cg = new THREE.IcosahedronGeometry(1, MOBILE ? 0 : 1); cg.translate(0, 0, 0);
  const pine = new THREE.ConeGeometry(1, 2.4, 7); pine.translate(0, 1.2, 0);
  const mt = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 1 }), crowns.length);
  const mc = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ roughness: .95, flatShading: true }), crowns.length);
  const m4 = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const ground = (x, z) => { const ray = terrainHeight(x, z); return ray };
  crowns.forEach(([x, z, s, r], i) => {
    const y = ground(x, z);
    m4.compose(v.set(x, y, z), q.identity(), sc.set(s * .09, s * .55, s * .09)); mt.setMatrixAt(i, m4);
    m4.compose(v.set(x, y + s * .55 + s * .32, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r * 6), sc.set(s * .48, s * .42, s * .48)); mc.setMatrixAt(i, m4);
    mc.setColorAt(i, c.setHSL(.25 + r * .07, .5 + r * .2, .1 + hash(i) * .09));
  });
  for (const m of [mt, mc]) { m.computeBoundingSphere(); m.castShadow = !MOBILE; m.receiveShadow = true; scene.add(m) }
}
let terrainMesh = null;
const ray = new THREE.Raycaster(); const down = new THREE.Vector3(0, -1, 0);
function terrainHeight(x, z) { if (!terrainMesh) return 0; ray.set(new THREE.Vector3(x, 400, z), down); const hit = ray.intersectObject(terrainMesh, false)[0]; return hit ? hit.point.y : 0 }
function buildCity(TG) {
  const cx = (TG.mnx + TG.mxx) / 2, cz = (TG.mnz + TG.mxz) / 2, n = MOBILE ? 160 : 300;
  const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
  const win = canvasTex(64, 128, (gg, w, h) => { gg.fillStyle = '#8f9fae'; gg.fillRect(0, 0, w, h); for (let y = 6; y < h; y += 10) for (let x = 5; x < w; x += 10) { gg.fillStyle = rnd() < .5 ? '#3c4a58' : '#5d6e7e'; gg.fillRect(x, y, 6, 6) } }, true);
  const mat = new THREE.MeshStandardMaterial({ map: win, roughness: .5, metalness: .3 });
  const mesh = new THREE.InstancedMesh(g, mat, n); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * .1 + rnd() * Math.PI * .9, r = 1100 + rnd() * 700, hgt = 30 + rnd() ** 1.6 * 140, w = 18 + rnd() * 30;
    m4.compose(v.set(cx + Math.cos(a) * r, -10, cz + Math.sin(a) * r), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 3), sc.set(w, hgt, w * (.7 + rnd() * .6)));
    mesh.setMatrixAt(i, m4); mesh.setColorAt(i, c.setHSL(.58, .08, .7 + rnd() * .2));
  }
  mesh.computeBoundingSphere(); scene.add(mesh);
}

// ======================================================================= UNO
function numberTex(num, ring) {
  return canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#f6f6f2'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = ring; g.stroke(); g.fillStyle = '#111'; g.font = 'italic 900 70px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), 64, 68) });
}
const UNO = { L: 3.69, Wd: 1.55, H: 1.44, wb: 2.36, tr: 1.32, r: .29 };
const unoGeo = (() => {
  // perfil lateral do Uno (x = comprimento, y = altura) com recortes das rodas
  const s = new THREE.Shape();
  const pts = [[-1.84, .3], [-1.62, .3], [1.6, .3], [1.85, .32], [1.88, .47], [1.84, .66], [1.62, .74], [.72, .86], [.12, 1.36], [-1.5, 1.42], [-1.74, 1.36], [-1.84, 1.2], [-1.86, .62], [-1.88, .42]];
  s.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]); s.closePath();
  for (const x of [UNO.wb / 2 + .03, -UNO.wb / 2 + .03]) { const hole = new THREE.Path(); hole.absarc(x, .29, .36, 0, Math.PI, false); hole.lineTo(x - .36, .29); hole.closePath(); s.holes.push(hole) }
  const g = new THREE.ExtrudeGeometry(s, { depth: UNO.Wd - .08, bevelEnabled: true, bevelThickness: .04, bevelSize: .04, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -(UNO.Wd - .08) / 2); return g;
})();
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x070b0e, metalness: .1, roughness: .08, envMapIntensity: .55, transparent: true, opacity: .94, side: THREE.DoubleSide });
const blackMat = new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: .7 });
const tireMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .9 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xc9ced2, metalness: .9, roughness: .3 });
const orange = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: .5 });
const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: .6, roughness: .1 });
const plateMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: .5 });
const helmetMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: .3 });
// junta as peças de mesmo material num só desenho (bem mais leve com 10 carros na tela)
function mergeByMaterial(group, shadowMats) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), buckets = new Map(), drop = [];
  group.traverse(o => { if (!o.isMesh || o.parent !== group && !o.userData.mergeable) return; const k = o.material.uuid; if (!buckets.has(k)) buckets.set(k, { mat: o.material, list: [] }); buckets.get(k).list.push(o); drop.push(o) });
  for (const o of drop) o.parent.remove(o);
  for (const { mat, list } of buckets.values()) {
    const P = [], Nn = [], U = [];
    for (const o of list) {
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); g.applyMatrix4(m);
      if (!g.attributes.normal) g.computeVertexNormals();
      P.push(...g.attributes.position.array); Nn.push(...g.attributes.normal.array);
      if (g.attributes.uv) U.push(...g.attributes.uv.array); else for (let i = 0; i < g.attributes.position.count; i++) U.push(0, 0);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = shadowMats.includes(mat); mesh.receiveShadow = true; group.add(mesh);
  }
}
function quad(p, mat) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}
function makeUno(color, num, ring, ladder) {
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: .1, roughness: .42, clearcoat: .8, clearcoatRoughness: .15, envMapIntensity: .8 });
  const shell = new THREE.Mesh(unoGeo, paint); shell.castShadow = true; shell.receiveShadow = true; body.add(shell);
  // vidros (ficam 1 cm para fora da lataria, que tem 4 cm de chanfro)
  const Z = UNO.Wd / 2 - .04 + .045;
  const side = new THREE.Shape(); [[.66, .9], [.15, 1.33], [-1.5, 1.38], [-1.72, 1.3], [-1.78, .92]].forEach((p, i) => i ? side.lineTo(p[0], p[1]) : side.moveTo(p[0], p[1])); side.closePath();
  const sg = new THREE.ShapeGeometry(side);
  for (const z of [Z, -Z]) { const m = new THREE.Mesh(sg, glassMat); m.position.z = z; body.add(m) }
  const bpil = new THREE.Mesh(new THREE.BoxGeometry(.1, .5, 2 * Z + .012), paint); bpil.position.set(-.45, 1.13, 0); body.add(bpil);
  body.add(quad([[.76, .88, -Z + .06], [.76, .88, Z - .06], [.16, 1.39, Z - .1], [.16, 1.39, -Z + .1]], glassMat));
  body.add(quad([[-1.925, .92, Z - .1], [-1.925, .92, -Z + .1], [-1.8, 1.36, -Z + .14], [-1.8, 1.36, Z - .14]], glassMat));
  // para-choques, faróis e lanternas
  for (const x of [1.95, -1.95]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.14, .22, UNO.Wd + .06), blackMat); b.position.set(x, .4, 0); body.add(b) }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(.04, .14, .9), blackMat); grille.position.set(1.91, .62, 0); body.add(grille);
  for (const z of [.54, -.54]) { const h = new THREE.Mesh(new THREE.BoxGeometry(.05, .14, .36), headMat); h.position.set(1.905, .62, z); body.add(h) }
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x7a0c0c, emissive: 0xff1a10, emissiveIntensity: .35, roughness: .2 });
  for (const z of [.62, -.62]) { const t = new THREE.Mesh(new THREE.BoxGeometry(.06, .34, .24), tailMat); t.position.set(-1.93, .82, z); body.add(t) }
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.03, .13, .4), plateMat); plate.position.set(-1.94, .56, 0); body.add(plate);
  for (const z of [.82, -.82]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.16, .12, .1), blackMat); m.position.set(.62, .98, z); body.add(m) }
  for (const z of [Z + .004, -Z - .004]) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.3, .1), blackMat); strip.position.set(0, .5, z); if (z < 0) strip.rotation.y = Math.PI; body.add(strip);
    for (const x of [UNO.wb / 2 + .03, -UNO.wb / 2 + .03]) { const arch = new THREE.Mesh(new THREE.RingGeometry(.36, .42, 20, 1, 0, Math.PI), blackMat); arch.position.set(x, .29, z); if (z < 0) arch.rotation.y = Math.PI; body.add(arch) }
  }
  const sill = new THREE.Mesh(new THREE.BoxGeometry(3.5, .12, 2 * Z), blackMat); sill.position.set(0, .3, 0); body.add(sill);
  // número de corrida nas portas
  const nt = numberTex(num, ring), numMat = new THREE.MeshStandardMaterial({ map: nt, roughness: .5 });
  for (const z of [Z + .002, -Z - .002]) { const d = new THREE.Mesh(new THREE.CircleGeometry(.27, 24), numMat); d.position.set(-.1, .62, z); if (z < 0) d.rotation.y = Math.PI; body.add(d) }
  const roofN = new THREE.Mesh(new THREE.CircleGeometry(.3, 24), numMat); roofN.rotation.x = -Math.PI / 2; roofN.rotation.z = Math.PI / 2; roofN.position.set(-.7, 1.47, 0); body.add(roofN);
  // capacete do piloto
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.5, .5, .5), blackMat); seat.position.set(-.5, .9, .3); body.add(seat);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 8), helmetMat); helmet.position.set(-.3, 1.14, .32); body.add(helmet);
  // bagageiro e escada
  if (ladder) {
    for (const x of [.0, -1.25]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(.06, .06, UNO.Wd - .1), blackMat); bar.position.set(x, 1.5, 0); body.add(bar); for (const z of [.68, -.68]) { const f = new THREE.Mesh(new THREE.BoxGeometry(.06, .1, .06), blackMat); f.position.set(x, 1.45, z); body.add(f) } }
    const lad = new THREE.Group();
    for (const z of [.24, -.24]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(3.3, .07, .06), orange); rail.position.set(-.55, 1.58, z); rail.castShadow = true; lad.add(rail) }
    for (let x = -2.1; x <= 1.05; x += .3) { const rung = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .48, 6), orange); rung.rotation.x = Math.PI / 2; rung.position.set(x, 1.58, 0); lad.add(rung) }
    lad.children.forEach(o => o.userData.mergeable = true); body.add(lad);
  }
  // rodas
  const wheels = [];
  const tg = new THREE.CylinderGeometry(UNO.r, UNO.r, .19, 20); tg.rotateX(Math.PI / 2);
  const rg = new THREE.CylinderGeometry(.18, .18, .2, 16); rg.rotateX(Math.PI / 2);
  for (const [x, z] of [[UNO.wb / 2 + .03, UNO.tr / 2], [UNO.wb / 2 + .03, -UNO.tr / 2], [-UNO.wb / 2 + .03, UNO.tr / 2], [-UNO.wb / 2 + .03, -UNO.tr / 2]]) {
    const steer = new THREE.Group(); steer.position.set(x, UNO.r, z); car.add(steer);
    const w = new THREE.Group(); steer.add(w);
    const t = new THREE.Mesh(tg, tireMat); t.castShadow = true; w.add(t);
    const r = new THREE.Mesh(rg, rimMat); r.position.z = z > 0 ? .01 : -.01; w.add(r);
    for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(.04, .3, .02), rimMat); sp.rotation.z = k * Math.PI / 4; sp.position.z = z > 0 ? .1 : -.1; w.add(sp) }
    w.children.forEach(o => o.userData.mergeable = true); mergeByMaterial(w, [tireMat]);
    wheels.push({ steer, w, front: x > 0 });
  }
  // sombra de contato (escurece o chão sob o carro)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 2.1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: .75 }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = .03; car.add(blob);
  mergeByMaterial(body, [paint, orange]);
  car.userData = { body, wheels, tailMat, paint, spin: 0 };
  return car;
}
const blobTex = canvasTex(128, 64, (g, w, h) => { const gr = g.createRadialGradient(64, 32, 4, 64, 32, 60); gr.addColorStop(0, 'rgba(0,0,0,.65)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.save(); g.scale(1, .5); g.fillRect(0, 0, w, h * 2); g.restore() });

// ======================================================================= CARROS COM FOTOS REAIS
// Cada carro tem fotos de 8 ângulos; mostramos a foto do ângulo de onde a câmera vê o carro.
// W largura, L comprimento, H altura (metros). Visões: f fr r rr b rl l fl (b = traseira).
const FLEET = {
  0: { label: 'Uno com escada', W: 1.55, L: 3.69, H: 1.44, views: ['b'] },
  9: { label: 'Logan', W: 1.74, L: 4.29, H: 1.53 },
  16: { label: 'Creta', W: 1.79, L: 4.3, H: 1.63 },
  19: { label: 'Civic Si', W: 1.75, L: 4.5, H: 1.43 },
  20: { label: 'up! TSI', W: 1.65, L: 3.6, H: 1.5 },
  21: { label: 'Etios', W: 1.7, L: 3.78, H: 1.51 },
  22: { label: 'BYD Dolphin', W: 1.77, L: 4.29, H: 1.57 },
  23: { label: 'Corsa Wind', W: 1.61, L: 3.73, H: 1.42 },
  24: { label: 'Parati', W: 1.62, L: 4.15, H: 1.42 },
  25: { label: 'Sandero RS', W: 1.73, L: 4.07, H: 1.52 },
  26: { label: 'Lancer Evo', W: 1.81, L: 4.5, H: 1.48 },
  27: { label: 'T-Cross', W: 1.76, L: 4.2, H: 1.58 },
};
const VIEW_ANG = { f: 0, fr: 45, r: 90, rr: 135, b: 180, rl: -135, l: -90, fl: -45 };
const MIRROR = { fr: 'fl', fl: 'fr', r: 'l', l: 'r', rr: 'rl', rl: 'rr' };
const texLoader = new THREE.TextureLoader(), texCache = {};
function carTex(id, v) {
  const k = id + '_' + v; if (texCache[k]) return texCache[k];
  const t = texLoader.load('cars/' + k + '.webp', () => { t.userData.ok = true; t.userData.aspect = t.image.width / t.image.height });
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.aspect = 1; return texCache[k] = t;
}
for (const id in FLEET) { const c = FLEET[id]; c.views = c.views || Object.keys(VIEW_ANG); for (const v of c.views) carTex(id, v) }
const bbGeo = new THREE.PlaneGeometry(1, 1); bbGeo.translate(0, .5, 0);
const shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function makePhotoCar(id, opacity = 1) {
  const spec = FLEET[id], car = new THREE.Group();
  // sombra do sol com o formato do carro (o corpo é invisível)
  const proxy = new THREE.Mesh(unoGeo, shadowMat); proxy.scale.set(spec.L / 3.76, spec.H / 1.42, spec.W / 1.55); proxy.castShadow = opacity === 1; car.add(proxy);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(spec.L * 1.12, spec.W * 1.3), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: .8 * opacity }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = .03; car.add(blob);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: .12, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide });
  const bb = new THREE.Mesh(bbGeo, mat); bb.renderOrder = 1; scene.add(bb);
  car.userData = { id, spec, bb, mat, view: '', tint: new THREE.Color(1, 1, 1) };
  return car;
}
const _cv = new THREE.Vector3();
// escolhe a foto do ângulo certo e vira o quadro para a câmera
function updatePhoto(car, heading, bounce) {
  const ud = car.userData; if (!ud.bb) return;
  const p = car.position, dx = camera.position.x - p.x, dz = camera.position.z - p.z;
  const fx = Math.cos(heading), fz = Math.sin(heading);
  // ângulo da câmera no referencial do carro: 0 frente, +90 direita, 180 traseira
  const fwd = dx * fx + dz * fz, right = -dx * fz + dz * fx;
  const phi = Math.atan2(right, fwd) * 180 / Math.PI;
  let best = ud.view, bd = 1e9;
  for (const v in VIEW_ANG) { let d = Math.abs(((phi - VIEW_ANG[v]) % 360 + 540) % 360 - 180); if (v === ud.view) d -= 9; if (d < bd) { bd = d; best = v } }
  ud.view = best;
  let use = best, flip = false;
  if (!ud.spec.views.includes(use)) { if (MIRROR[use] && ud.spec.views.includes(MIRROR[use])) { use = MIRROR[use]; flip = true } else { let b2 = 'b', d2 = 1e9; for (const v of ud.spec.views) { const d = Math.abs(((VIEW_ANG[v] - VIEW_ANG[best]) % 360 + 540) % 360 - 180); if (d < d2) { d2 = d; b2 = v } } use = b2 } }
  const t = carTex(ud.id, use); if (ud.mat.map !== t) { ud.mat.map = t; ud.mat.needsUpdate = true }
  const a = t.userData.aspect || 1, S = ud.spec;
  let w, h;
  if (use === 'f' || use === 'b') { w = S.W * 1.1; h = w / a } else if (use === 'l' || use === 'r') { w = S.L * 1.02; h = w / a } else { h = S.H * 1.06; w = h * a }
  ud.bb.scale.set(flip ? -w : w, h, 1);
  ud.bb.position.set(p.x, p.y + .02 + (bounce || 0), p.z);
  ud.bb.rotation.set(0, Math.atan2(dx, dz), 0);
  ud.bb.visible = car.visible && t.userData.ok === true;
  ud.mat.color.copy(ud.tint);
}

// ======================================================================= CORRIDA
// [nome, carro preferido, habilidade]
const DRIVERS = [['Duda', 26, 1.0], ['Beto Turbo', 19, .99], ['Sandro', 27, .985], ['Patrick', 16, .975], ['Japa', 25, .97], ['Kelly Nitro', 22, .96], ['Fabian', 21, .955], ['Dona Lúcia', 20, .95], ['Seu Raimundo', 24, .945], ['Lu', 23, .94], ['Arnaldo', 9, .94]];
const S = { laps: 3, diff: 1, tod: 'day', assist: 1, car: 0 };
try { const c = +localStorage.getItem('c3d-car'); if (FLEET[c]) S.car = c } catch (e) { }
const PLAYER = { name: 'Você', color: 0xffb400, num: 11 };
const cars = []; // {name, me, obj, s, d, psi, v, lap, prog, finish, skill, laneOff, ...}
let ghost = null, ghostObj = null, rec = [];
let race = { t: 0, phase: 'menu', lightsT: 0, lightsN: 0, goAt: 0, lapStart: 0, bestLap: 0, lastLap: 0, cam: 0, paused: false, finishOrder: [] };
const VMAX = 49, G = 9.81;
let aiProfile = null;
const keys = new Set();
const input = { steer: 0, thr: 0, brk: 0 };
function difficultyMu() { return [.9, .96, 1.0, 1.04][S.diff] }
function setupRace() {
  for (const c of cars) { scene.remove(c.obj); scene.remove(c.obj.userData.bb) }
  cars.length = 0;
  const mu = 1.12 * difficultyMu();
  aiProfile = speedProfile(mu, VMAX * [.93, .975, 1.0, 1.02][S.diff], 2.6, 8.4);
  const grid = [];
  for (let n = 0; n < 10; n++) grid.push([TRACK.startS - 10 - Math.floor(n / 2) * 8, (n % 2 ? -1 : 1) * 2.6]);
  // o carro que você escolheu sai da lista; ficam 9 adversários, cada um com o seu carro
  const order = DRIVERS.filter(d => d[1] !== S.car).slice(0, 9);
  // você larga em 7º
  let gi = 0;
  for (let n = 0; n < 10; n++) {
    let c;
    if (n === 6) c = { name: PLAYER.name, me: true, obj: makePhotoCar(S.car), skill: 1 };
    else { const dv = order[gi++]; c = { name: dv[0], me: false, obj: makePhotoCar(dv[1]), skill: dv[2] } }
    Object.assign(c, { s: grid[n][0], d: grid[n][1], psi: 0, v: 0, lap: -1, lastS: grid[n][0], finish: 0, laneOff: 0, yaw: 0, steer: 0, prog: 0, hitT: 0 });
    // as largadas atrás da linha contam a 1ª passagem como início da volta 1
    c.obj.userData.tint.copy(photoTint); scene.add(c.obj); cars.push(c);
  }
  race = { ...race, t: 0, phase: 'grid', lightsT: 0, lightsN: 0, goAt: 0, lapStart: 0, lastLap: 0, bestLap: 0, finishOrder: [], lapsDone: 0 };
  try { ghost = JSON.parse(localStorage.getItem('c3d-ghost-vale') || 'null') } catch (e) { ghost = null }
  if (ghostObj) { scene.remove(ghostObj); scene.remove(ghostObj.userData.bb) }
  ghostObj = makePhotoCar(S.car, .38); ghostObj.userData.tint.setRGB(.75, 1, 1.2);
  ghostObj.visible = false; scene.add(ghostObj);
  rec = [];
  updateBoard(true);
}
const me = () => cars.find(c => c.me);
// ---------- física do jogador (no referencial da pista: s ao longo, d lateral, psi rumo relativo)
function playerPhysics(c, dt) {
  const k = curv(c.s), i = idx(c.s)[0];
  const off = Math.abs(c.d) > W + .9, onGravel = off && grav[i] === Math.sign(c.d) && Math.abs(c.d) > W + 2.2;
  const mu = onGravel ? .5 : off ? .62 : 1.12;
  // motor e freios
  const v = c.v, Fm = input.thr * Math.min(3.7, 76000 / (900 * Math.max(v, 1)));
  const drag = .00068 * v * v + .12 + (onGravel ? 6.5 : off ? 2.2 : 0) * Math.min(1, v / 8);
  const brake = input.brk * 9.6 * (off ? .6 : 1);
  trackAt(c.s, c.d, P0);
  const grade = P0.grade * G;
  c.v = Math.max(0, v + (Fm - drag - grade - (v > .2 ? brake : 0)) * dt);
  if (c.v > VMAX * 1.04) c.v = VMAX * 1.04;
  // direção: ângulo máximo cai com a velocidade; a aderência limita o quanto o carro vira
  const maxSteer = .52 / (1 + c.v * .065);
  c.steer += (input.steer * maxSteer - c.steer) * Math.min(1, dt * (TOUCH ? 7 : 9));
  let yaw = c.v * Math.tan(c.steer) / UNO.wb;
  if (S.assist) yaw += .6 * c.v * k - (c.psi * 1.8 + 0) * Math.min(1, c.v / 10) * .35;
  const yawMax = mu * G / Math.max(c.v, 1);
  const slip = Math.abs(yaw) > yawMax ? Math.min(1, (Math.abs(yaw) - yawMax) / yawMax) : 0;
  yaw = clamp(yaw, -yawMax, yawMax);
  c.slip = slip;
  const ds = c.v * Math.cos(c.psi) / Math.max(.2, 1 - c.d * k) * dt;
  c.s += ds; c.d += c.v * Math.sin(c.psi) * dt; c.psi += yaw * dt - k * ds;
  c.psi = clamp(c.psi, -1.2, 1.2);
  // guard-rail
  const sd = Math.sign(c.d) || 1, lim = barrierAt(i, sd) - .95;
  if (Math.abs(c.d) > lim) {
    c.d = sd * lim;
    if (Math.sign(c.psi) === sd) c.psi *= -.25;
    if (c.hitT <= 0) { c.v *= .72; c.hitT = .6; banner('BATIDA!', '', 900); sfx.hit() }
  }
  c.hitT -= dt; c.off = off; c.gravel = onGravel;
  c.yaw = c.psi;
}
// ---------- adversários
function aiPhysics(c, dt, all) {
  const i = idx(c.s)[0];
  let target = aiProfile[i] * c.skill;
  // ajuste pela distância até você (corrida disputada)
  const p = me(); const gap = (c.prog - p.prog);
  target *= gap > 140 ? .965 : gap < -140 ? 1.035 : 1;
  // carro à frente na mesma faixa: segue ou ultrapassa
  let want = lineD[i] + c.laneOff;
  for (const o of all) {
    if (o === c) continue; let dsx = o.s - c.s; if (dsx > L / 2) dsx -= L; if (dsx < -L / 2) dsx += L;
    if (dsx > 0 && dsx < 14 && Math.abs(o.d - c.d) < 2.1) {
      if (c.v > o.v + .5 && hash(Math.floor(race.t * 2) + c.skill * 100) < .8) { const room = o.d > 0 ? -1 : 1; c.laneOff += room * dt * 2.2 } else target = Math.min(target, o.v + (dsx - 7) * .6);
    }
  }
  c.laneOff *= Math.pow(.6, dt); c.laneOff = clamp(c.laneOff, -3.2, 3.2);
  want = clamp(want, -W + 1.1, W - 1.1);
  const accel = c.v < target ? Math.min(3.0, 76000 / (900 * Math.max(c.v, 1)) - .00068 * c.v * c.v) : -9;
  c.v = Math.max(0, Math.min(c.v + accel * dt, c.v < target ? target : 1e9));
  if (c.v > target && accel < 0) c.v = Math.max(target, c.v);
  const dd = clamp((want - c.d) * 1.4, -3.2, 3.2);
  c.d += dd * dt; c.s += c.v * dt;
  c.psi = c.v > 1 ? Math.atan2(dd, c.v) : 0; c.steer = clamp(curv(c.s) * UNO.wb + c.psi * .5, -.4, .4);
}
function collide(all) {
  for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) {
    const A = all[a], B = all[b]; let dsx = B.s - A.s; if (dsx > L / 2) dsx -= L; if (dsx < -L / 2) dsx += L;
    const ddx = B.d - A.d;
    if (Math.abs(dsx) < 3.9 && Math.abs(ddx) < 1.7) {
      const push = (1.7 - Math.abs(ddx)) * .5 * (ddx >= 0 ? 1 : -1);
      A.d -= push; B.d += push;
      const back = dsx > 0 ? A : B, front = dsx > 0 ? B : A;
      if (Math.abs(dsx) < 3.9 && back.v > front.v) { const vm = (back.v + front.v) / 2; back.v = vm * .97; front.v = Math.max(front.v, vm) }
      if ((A.me || B.me) && (A.hitT || 0) <= 0 && (B.hitT || 0) <= 0) { sfx.hit(.4); (A.me ? A : B).hitT = .5 }
    }
  }
}
// ---------- voltas
function progress(c) {
  // cruza a linha de chegada
  const s0 = TRACK.startS;
  const prev = ((c.lastS - s0) % L + L) % L, now = ((c.s - s0) % L + L) % L;
  if (prev > L * .8 && now < L * .2) { c.lap++; if (c.me) onLap(c) ; if (!c.me && c.lap >= S.laps && !c.finish) { c.finish = race.t; race.finishOrder.push(c.name) } }
  if (prev < L * .2 && now > L * .8) c.lap--;
  c.lastS = c.s;
  c.prog = c.lap * L + now;
}
function onLap(c) {
  const t = race.t - race.goAt;
  if (c.lap >= 1) {
    const lapT = t - race.lapStart; race.lastLap = lapT;
    if (!race.bestLap || lapT < race.bestLap) { race.bestLap = lapT; race.pbFlash = performance.now() }
    let best = 0; try { best = +localStorage.getItem('c3d-best-vale') || 0 } catch (e) { }
    if (!best || lapT < best) { try { localStorage.setItem('c3d-best-vale', lapT.toFixed(3)); if (rec.length > 20) localStorage.setItem('c3d-ghost-vale', JSON.stringify({ t: lapT, p: rec })) } catch (e) { } ghost = { t: lapT, p: rec.slice() } }
  }
  race.lapStart = t; rec = [];
  if (c.lap === S.laps - 1 && S.laps > 1) banner('ÚLTIMA VOLTA', 'white', 2200);
  if (c.lap >= S.laps) finishRace();
}
function finishRace() {
  race.phase = 'done';
  const p = me(); p.finish = race.t; race.finishOrder.push(p.name);
  setTimeout(showResult, 1600);
}
// ======================================================================= CÂMERA, ENTRADA, HUD
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpV = new THREE.Vector3();
function placeCar(c) {
  trackAt(c.s, c.d, P0);
  const o = c.obj, h = P0.h + c.psi;
  o.position.set(P0.x, P0.y + .02, P0.z);
  o.rotation.set(0, -h, 0);
  c.heading = h;
  // leve balanço da suspensão (zebra e brita sacodem mais)
  const i = idx(c.s)[0], onKerb = Math.abs(c.d) > W - .3 && Math.abs(c.d) < W + 1.2 && (kerbIn[i] || kerbOut[i]);
  c.bounce = (onKerb ? .035 : c.gravel ? .05 : .008) * Math.sin(race.t * (onKerb ? 38 : 21) + c.s) * Math.min(1, c.v / 10);
}
function updatePhotos() {
  for (const c of cars) updatePhoto(c.obj, c.heading || 0, c.bounce);
  if (ghostObj) updatePhoto(ghostObj, ghostObj.userData.heading || 0, 0);
}
function updateCamera(dt) {
  const p = me(); if (!p) return;
  trackAt(p.s, p.d, P0); const h = P0.h + p.psi * .7;
  const fx = Math.cos(h), fz = Math.sin(h);
  const base = new THREE.Vector3(P0.x, P0.y, P0.z);
  let want, look;
  if (race.cam === 0) { want = tmpV.set(base.x - fx * 6.6, base.y + 2.35, base.z - fz * 6.6); look = new THREE.Vector3(base.x + fx * 5, base.y + 1.0, base.z + fz * 5) }
  else if (race.cam === 1) { want = tmpV.set(base.x - fx * 10.5, base.y + 3.8, base.z - fz * 10.5); look = new THREE.Vector3(base.x + fx * 6, base.y + .8, base.z + fz * 6) }
  else { const nx = -Math.sin(P0.h), nz = Math.cos(P0.h); want = tmpV.set(base.x + fx * .9 + nx * .0, base.y + 1.25, base.z + fz * .9); look = new THREE.Vector3(base.x + fx * 20, base.y + 1.0, base.z + fz * 20) }
  if (race.cam === 2) { camPos.copy(want); camLook.copy(look) }
  else { const kk = 1 - Math.pow(.0009, dt); camPos.lerp(want, kk); camLook.lerp(look, Math.min(1, kk * 1.6)) }
  camera.position.copy(camPos); camera.lookAt(camLook);
  camera.fov = (camera.aspect < 1 ? 80 : 60) + Math.min(10, p.v * .18); camera.updateProjectionMatrix();
  // sombra segue o carro
  sun.position.set(P0.x + sunDir.x * 180, P0.y + sunDir.y * 180, P0.z + sunDir.z * 180); sun.target.position.set(P0.x, P0.y, P0.z);
}
addEventListener('keydown', e => { keys.add(e.key.toLowerCase()); if (e.key.toLowerCase() === 'c') cycleCam(); if (e.key.toLowerCase() === 'p' || e.key === 'Escape') togglePause(); if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault(); sfx.start() });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
const touchState = { l: 0, r: 0, a: 0, b: 0 };
for (const [id, k] of [['tL', 'l'], ['tR', 'r'], ['tA', 'a'], ['tB', 'b']]) {
  const el = $(id);
  const on = e => { e.preventDefault(); touchState[k] = 1; el.classList.add('on'); sfx.start() }, off = e => { e.preventDefault(); touchState[k] = 0; el.classList.remove('on') };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
}
let autoPilot = false;
function readInput(dt) {
  let st = 0, th = 0, br = 0;
  if (autoPilot) { const c = me(), i = idx(c.s + c.v * .35)[0], err = lineD[i] - c.d, vt = aiProfile[idx(c.s + 6)[0]] * .99;
    input.steer = clamp(curv(c.s + 4) * UNO.wb * 1.3 * (1 + c.v * .065) / .52 + err * .12 - c.psi * 1.6, -1, 1); input.thr = c.v < vt ? 1 : 0; input.brk = c.v > vt + 1.5 ? 1 : 0; return }
  if (keys.has('arrowleft') || keys.has('a')) st += 1; if (keys.has('arrowright') || keys.has('d')) st -= 1;
  if (keys.has('arrowup') || keys.has('w')) th = 1; if (keys.has('arrowdown') || keys.has('s') || keys.has(' ')) br = 1;
  if (touchState.l) st += 1; if (touchState.r) st -= 1; if (touchState.a) th = 1; if (touchState.b) br = 1;
  // controle / volante (Gamepad API)
  const gps = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of gps) { if (!gp) continue; const ax = gp.axes[0] || 0; if (Math.abs(ax) > .06) st = -ax; const rt = gp.buttons[7]?.value || 0, lt = gp.buttons[6]?.value || 0; if (rt > .05) th = rt; if (lt > .05) br = lt; if (gp.buttons[0]?.pressed) th = 1; if (gp.buttons[1]?.pressed) br = 1; }
  st = -st; // no referencial da pista, ângulo positivo vira para a direita da tela
  // teclado: o volante "anda" até o batente, em vez de pular
  const digital = Math.abs(st) === 1 && !gps.some(g => g && Math.abs(g.axes[0] || 0) > .06);
  input.steer = digital ? input.steer + (st - input.steer) * Math.min(1, dt * 5) : st;
  if (st === 0 && digital === false && !gps.some(g => g)) input.steer *= Math.pow(.02, dt);
  if (st === 0) input.steer *= Math.pow(.0005, dt);
  input.thr = th; input.brk = br;
}
function cycleCam() { race.cam = (race.cam + 1) % 3; $('bCam').textContent = ['Câmera: traseira', 'Câmera: alta', 'Câmera: piloto'][race.cam] }
$('bCam').onclick = cycleCam; $('bPause').onclick = () => togglePause();
function togglePause() { if (race.phase !== 'race' && race.phase !== 'grid') return; race.paused = !race.paused; $('paused').hidden = !race.paused }
$('pResume').onclick = () => togglePause();
$('pQuit').onclick = () => { race.paused = false; $('paused').hidden = true; toMenu() };
// painel
const rpmEl = $('rpm'); rpmEl.innerHTML = Array.from({ length: 26 }, (_, i) => '<i' + (i >= 21 ? ' class="red"' : '') + '></i>').join(''); const rpmSegs = [...rpmEl.children];
const GEARS = [0, 13, 21, 29, 37, 99];
function gearOf(v) { let g = 1; while (g < 5 && v > GEARS[g]) g++; return g }
let boardAt = 0;
function updateHUD() {
  const p = me(); if (!p) return;
  const t = race.phase === 'grid' ? 0 : race.t - race.goAt;
  $('tTime').textContent = fmt(Math.max(0, t)) === '—' ? '0:00,00' : fmt(t);
  $('tLap').textContent = Math.min(S.laps, Math.max(1, p.lap + 1)) + '/' + S.laps;
  const kmh = Math.round(p.v * 3.6); $('cSpd').textContent = kmh;
  const g = p.v < .5 && input.thr === 0 ? 'N' : gearOf(p.v); $('cGear').textContent = g;
  const lo = g === 'N' ? 0 : GEARS[g - 1], hi = g === 'N' ? 1 : Math.min(GEARS[g], 52);
  const rpm = g === 'N' ? .12 + input.thr * .6 : clamp((p.v - lo) / Math.max(1, hi - lo) * .78 + .2, 0, 1);
  p.rpm = rpm; const lit = Math.round(rpm * 26); rpmSegs.forEach((s, i) => s.classList.toggle('on', i < lit)); $('cluster').classList.toggle('shift', rpm > .92 && performance.now() % 180 < 90);
  // diferença para o fantasma / melhor volta
  const lapT = t - race.lapStart;
  if (ghost && ghost.p && race.phase === 'race' && p.lap >= 0) {
    const u = ((p.s - TRACK.startS) % L + L) % L; let gi = 0; while (gi < ghost.p.length - 1 && ghost.p[gi][1] < u) gi++;
    const ref = ghost.p[gi] ? ghost.p[gi][0] : 0, dl = lapT - ref;
    if (u > 20 && gi < ghost.p.length - 1) { $('dB').textContent = (dl < 0 ? '−' : '+') + Math.abs(dl).toFixed(2).replace('.', ','); $('delta').className = 'hud r ' + (dl < -.01 ? 'fast' : dl > .01 ? 'slow' : '') }
    else { $('dB').textContent = fmt(Math.max(0, lapT)); $('delta').className = 'hud r' }
    $('dS').textContent = 'Volta ' + fmt(Math.max(.01, lapT)) + ' · Recorde ' + fmt(ghost.t);
  } else { $('dB').textContent = fmt(Math.max(.01, lapT)); $('delta').className = 'hud r'; $('dS').textContent = '1ª volta vira a referência' }
  $('lLast').textContent = fmt(race.lastLap); $('lBest').textContent = fmt(race.bestLap);
  let recT = 0; try { recT = +localStorage.getItem('c3d-best-vale') || 0 } catch (e) { } $('lRec').textContent = fmt(recT);
  $('lBestRow').className = race.pbFlash && performance.now() - race.pbFlash < 4000 ? 'pb' : '';
  $('warn').classList.toggle('on', race.phase === 'race' && p.off);
  $('warn').textContent = p.gravel ? 'NA BRITA' : 'FORA DA PISTA';
  if (performance.now() - boardAt > 220) { boardAt = performance.now(); updateBoard() }
  drawMap();
}
let lastPos = 0;
function updateBoard(force) {
  const rows = cars.slice().sort((a, b) => (b.finish ? 1e9 - b.finish : b.prog) - (a.finish ? 1e9 - a.finish : a.prog));
  const pi = rows.findIndex(c => c.me), small = innerWidth < 640;
  $('bPos').textContent = pi + 1; $('bTot').textContent = '/ ' + rows.length;
  if (lastPos && pi + 1 !== lastPos && race.phase === 'race' && race.t - race.goAt > 3) { const up = pi + 1 < lastPos; $('bPos').style.color = up ? '#5df08a' : '#ff6a5a'; setTimeout(() => $('bPos').style.color = '', 900) }
  lastPos = pi + 1;
  let pick = rows.map((_, i) => i);
  if (small || TOUCH) pick = [...new Set([0, pi - 1, pi, pi + 1].filter(i => i >= 0 && i < rows.length))].sort((a, b) => a - b);
  const lead = rows[0];
  $('bList').innerHTML = pick.map((i, k) => { const c = rows[i];
    let gap = i === 0 ? 'Líder' : '+' + Math.max(0, (lead.prog - c.prog) / Math.max(10, (lead.v + c.v) / 2)).toFixed(1).replace('.', ',');
    if (c.finish && i > 0 && lead.finish) gap = '+' + (c.finish - lead.finish).toFixed(1).replace('.', ',');
    return '<li class="' + (c.me ? 'me' : k > 0 && pick[k - 1] !== i - 1 ? 'gap' : '') + '"><em>' + (i + 1) + '</em><span>' + c.name + '</span><b>' + gap + '</b></li>' }).join('');
}
const mapCv = $('map'), mg = mapCv.getContext('2d');
let mapPath = null, mapT = null;
function drawMap() {
  const w = mapCv.width, h = mapCv.height;
  if (!mapPath) {
    let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (let i = 0; i < N; i++) { mnx = Math.min(mnx, TR.X[i]); mxx = Math.max(mxx, TR.X[i]); mnz = Math.min(mnz, TR.Z[i]); mxz = Math.max(mxz, TR.Z[i]) }
    const sc = Math.min((w - 30) / (mxx - mnx), (h - 30) / (mxz - mnz)); mapT = (x, z) => [15 + (x - mnx) * sc + ((w - 30) - (mxx - mnx) * sc) / 2, 15 + (z - mnz) * sc + ((h - 30) - (mxz - mnz) * sc) / 2];
    mapPath = new Path2D(); for (let i = 0; i <= N; i += 3) { const [x, y] = mapT(TR.X[i % N], TR.Z[i % N]); i ? mapPath.lineTo(x, y) : mapPath.moveTo(x, y) } mapPath.closePath();
  }
  mg.clearRect(0, 0, w, h); mg.lineJoin = 'round';
  mg.strokeStyle = '#0009'; mg.lineWidth = 10; mg.stroke(mapPath); mg.strokeStyle = '#dfe6e8'; mg.lineWidth = 5; mg.stroke(mapPath);
  for (const c of cars) { trackAt(c.s, 0, P0); const [x, y] = mapT(P0.x, P0.z); mg.fillStyle = c.me ? '#fff' : '#ff6a4d'; mg.beginPath(); mg.arc(x, y, c.me ? 7 : 4.5, 0, 7); mg.fill(); if (c.me) { mg.strokeStyle = '#0b1114'; mg.lineWidth = 2.5; mg.stroke() } }
  trackAt(TRACK.startS, 0, P0); const [sx, sy] = mapT(P0.x, P0.z); mg.fillStyle = '#d6ff60'; mg.fillRect(sx - 4, sy - 4, 8, 8);
}
let bannerT = 0;
function banner(text, cls, ms) { const b = $('banner'); b.textContent = text; b.className = 'hud on ' + (cls || ''); clearTimeout(bannerT); bannerT = setTimeout(() => b.className = 'hud ' + (cls || ''), ms || 2000) }

// ======================================================================= SOM (sintetizado)
const sfx = (() => {
  let ctx = null, eng = null, eng2 = null, gain = null, filt = null, sq = null, sqG = null;
  return {
    start() {
      if (ctx || TEST) return; try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        gain = ctx.createGain(); gain.gain.value = 0; filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900;
        eng = ctx.createOscillator(); eng.type = 'sawtooth'; eng2 = ctx.createOscillator(); eng2.type = 'square';
        const g2 = ctx.createGain(); g2.gain.value = .35;
        eng.connect(filt); eng2.connect(g2); g2.connect(filt); filt.connect(gain); gain.connect(ctx.destination); eng.start(); eng2.start();
        const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        sq = ctx.createBufferSource(); sq.buffer = buf; sq.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 3; sqG = ctx.createGain(); sqG.gain.value = 0;
        sq.connect(bp); bp.connect(sqG); sqG.connect(ctx.destination); sq.start();
      } catch (e) { ctx = null }
    },
    tick(p, paused) {
      if (!ctx || !p) return; const t = ctx.currentTime;
      const rpm = p.rpm || .12, f = 38 + rpm * 150;
      eng.frequency.setTargetAtTime(f, t, .05); eng2.frequency.setTargetAtTime(f * .5, t, .05); filt.frequency.setTargetAtTime(500 + rpm * 1800 + input.thr * 600, t, .08);
      gain.gain.setTargetAtTime(paused || race.phase === 'menu' ? 0 : .05 + input.thr * .07 + rpm * .03, t, .1);
      sqG.gain.setTargetAtTime(paused ? 0 : clamp((p.slip || 0) * .25 + (p.gravel ? .08 : 0), 0, .2), t, .06);
    },
    hit(v = 1) { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = 70; g.gain.value = .22 * v; g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .25); o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .3) },
    mute() { if (gain) gain.gain.value = 0; if (sqG) sqG.gain.value = 0 }
  };
})();

// ======================================================================= FLUXO
function startCountdown() {
  race.phase = 'grid'; race.lightsT = 0; race.lightsN = 0; race.t = 0;
  $('lightsHud').classList.add('on'); [...$('lightsHud').children].forEach(i => i.classList.remove('on')); setStartLights(0);
  race.outAt = 5 * .75 + .4 + Math.random() * .8;
}
function step(dt) {
  if (race.paused || race.phase === 'menu') return;
  race.t += dt;
  readInput(dt);
  const p = me();
  if (race.phase === 'grid') {
    const n = Math.min(5, Math.floor(race.t / .75));
    if (n !== race.lightsN) { race.lightsN = n; setStartLights(n); [...$('lightsHud').children].forEach((el, i) => el.classList.toggle('on', i < n)); }
    if (race.t >= race.outAt) { race.phase = 'race'; race.goAt = race.t; race.lapStart = 0; setStartLights(0); [...$('lightsHud').children].forEach(el => el.classList.remove('on')); banner('LARGADA!', '', 1200); setTimeout(() => $('lightsHud').classList.remove('on'), 900) }
    for (const c of cars) placeCar(c);
    return;
  }
  for (const c of cars) {
    if (c.me) { if (race.phase === 'done') { input.thr = 0; input.brk = .4; input.steer *= .9 } playerPhysics(c, dt) }
    else aiPhysics(c, dt, cars);
  }
  collide(cars);
  for (const c of cars) progress(c);
  // grava a volta (fantasma)
  if (race.phase === 'race' && p.lap >= 0) { const lapT = race.t - race.goAt - race.lapStart, u = ((p.s - TRACK.startS) % L + L) % L; if (!rec.length || lapT - rec[rec.length - 1][0] >= .1) rec.push([+lapT.toFixed(2), +u.toFixed(1), +p.d.toFixed(2), +p.psi.toFixed(3)]) }
  // fantasma
  if (ghost && ghost.p && ghost.p.length > 2 && race.phase === 'race' && p.lap >= 0) {
    const lapT = race.t - race.goAt - race.lapStart; let lo = 0, hi = ghost.p.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ghost.p[m][0] <= lapT) lo = m; else hi = m }
    const a = ghost.p[lo], b = ghost.p[hi], f = clamp((lapT - a[0]) / Math.max(.01, b[0] - a[0]), 0, 1);
    if (lapT < ghost.p[ghost.p.length - 1][0]) {
      const s = TRACK.startS + a[1] + (b[1] - a[1]) * f, d = a[2] + (b[2] - a[2]) * f, psi = a[3] + (b[3] - a[3]) * f;
      trackAt(s, d, P0); ghostObj.position.set(P0.x, P0.y + .02, P0.z); ghostObj.rotation.set(0, -(P0.h + psi), 0); ghostObj.userData.heading = P0.h + psi;
      const dist = Math.hypot(P0.x - p.obj.position.x, P0.z - p.obj.position.z); ghostObj.visible = dist > 6;
    } else ghostObj.visible = false;
  } else if (ghostObj) ghostObj.visible = false;
  for (const c of cars) placeCar(c);
}
let lastT = performance.now(), frames = 0, fpsT = 0, fps = 60;
function frame(now) {
  if (!TEST) requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - lastT) / 1000); lastT = now;
  // passos fixos de física para estabilidade
  let acc = dt; while (acc > 1e-4) { const h = Math.min(1 / 120, acc); step(h); acc -= h }
  if (race.phase === 'menu') menuCam(dt); else { updateCamera(dt); updateHUD() } sfx.tick(me(), race.paused);
  updatePhotos(); renderer.render(scene, camera);
  frames++; fpsT += dt; if (fpsT > 2) { fps = frames / fpsT; frames = 0; fpsT = 0; adaptQuality() }
}
// qualidade automática: se o aparelho não aguentar, reduz a resolução
let quality = 1;
function adaptQuality() {
  if (TEST || race.phase === 'menu') return;
  if (fps < 40 && quality > .6) { quality -= .15; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.3 : 1.75) * quality); resize() }
  else if (fps > 57 && quality < 1) { quality = Math.min(1, quality + .1); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MOBILE ? 1.3 : 1.75) * quality); resize() }
}
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }
addEventListener('resize', resize);
function toMenu() { race.phase = 'menu'; if (cars.length && cars.some(c => c.lap > -1 || c.finish)) setupRace(); for (const c of cars) placeCar(c); document.body.classList.remove('racing'); $('result').hidden = true; $('menu').hidden = false; sfx.mute(); menuCam() }
let menuT = 0;
function menuCam(dt = 0) {
  menuT += dt; const a = menuT * .05;
  trackAt(TRACK.startS - 20, 0, P1);
  camera.position.set(P1.x + Math.cos(a) * 46, P1.y + 14, P1.z + Math.sin(a) * 46);
  camera.lookAt(P1.x, P1.y + 1, P1.z); camera.fov = 55; camera.updateProjectionMatrix();
  sun.position.set(P1.x + sunDir.x * 180, P1.y + sunDir.y * 180, P1.z + sunDir.z * 180); sun.target.position.set(P1.x, P1.y, P1.z);
}
function begin() {
  $('menu').hidden = true; $('result').hidden = true;
  setTime(S.tod); setupRace(); document.body.classList.add('racing');
  const p = me(); trackAt(p.s, p.d, P0); camPos.set(P0.x - Math.cos(P0.h) * 6.6, P0.y + 2.35, P0.z - Math.sin(P0.h) * 6.6); camLook.set(P0.x, P0.y + 1, P0.z);
  startCountdown(); sfx.start();
}
function showResult() {
  const rows = cars.slice().sort((a, b) => (a.finish || 1e9 + (1e6 - a.prog)) - (b.finish || 1e9 + (1e6 - b.prog)));
  const pi = rows.findIndex(c => c.me), lead = rows[0];
  $('rTitle').textContent = pi === 0 ? '🏆 Vitória!' : (pi + 1) + 'º lugar';
  $('rTable').innerHTML = rows.map((c, i) => '<tr class="' + (c.me ? 'me' : '') + '"><td>' + (i + 1) + '</td><td>' + c.name + '</td><td>' + (i === 0 ? fmt(c.finish - race.goAt) : c.finish ? '+' + (c.finish - lead.finish).toFixed(1).replace('.', ',') + ' s' : '+' + Math.max(1, Math.round((lead.prog - c.prog) / Math.max(10, c.v))) + ' s') + '</td></tr>').join('');
  $('rNote').textContent = 'Melhor volta: ' + fmt(race.bestLap) + (ghost ? ' · Recorde: ' + fmt(ghost.t) + ' (o fantasma da próxima corrida refaz essa volta)' : '');
  $('result').hidden = false; document.body.classList.remove('racing');
}
$('rAgain').onclick = begin; $('rMenu').onclick = toMenu;
{ const box = $('carPick'); box.innerHTML = Object.entries(FLEET).map(([id, c]) => '<button type="button" data-v="' + id + '"' + (+id === S.car ? ' class="on"' : '') + '><img src="cars/' + id + '_' + (c.views.includes('fl') ? 'fl' : 'b') + '.webp" alt="" loading="lazy"><span>' + c.label + '</span></button>').join('') }
for (const seg of document.querySelectorAll('.seg')) seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); const k = seg.dataset.k; S[k] = k === 'tod' ? b.dataset.v : +b.dataset.v; if (k === 'car') { try { localStorage.setItem('c3d-car', S.car) } catch (e) { } setupRace(); for (const c of cars) placeCar(c) } });
$('goBtn').onclick = begin;
if (window.parent !== window || location.protocol === 'blob:') $('backLink').href = 'https://profarnaldooliveira-cmd.github.io/curvas-do-para/';
if (TOUCH) S.assist = 1;

// ======================================================================= MONTAGEM
function build() {
  setTime(S.tod);
  buildTrackScene();
  const TG = buildTerrain(); terrainMesh = scene.children[scene.children.length - 1];
  // arquibancadas: reta dos boxes (lado de fora), S do Vale, Junção
  const sOf = segIndex => { for (let i = 0; i < N; i++) if (TR.SEG[i] === segIndex) return i * TR.step; return 0 };
  const outsideMain = -1; // o lado de dentro (+) recebe os boxes
  standAlong(TRACK.startS - 140, TRACK.startS + 120, outsideMain);
  standAlong(sOf(1) - 30, sOf(1) + 70, -1);
  standAlong(sOf(21) - 20, sOf(21) + 80, -1);
  buildPeople();
  buildPits(TRACK.startS - 170, TRACK.startS + 70, 1);
  buildGantry();
  buildBridge(sOf(6) + 180, 'CURVAS DO PARÁ');
  buildBridge(sOf(23) + 120, 'PISTA STUDIO');
  buildAds(); buildTrees(TG); buildCity(TG);
  resize(); setupRace(); toMenu();
}
try {
  build();
  $('goBtn').disabled = false; $('goBtn').textContent = '🏁 Largar';
} catch (e) { $('load').textContent = 'Não foi possível montar a pista neste aparelho: ' + e.message; console.error(e) }
if (!TEST) requestAnimationFrame(frame);
// gancho de testes (?test)
window.C3D = { camera, FLEET, texCache, scene, people, set auto(v) { autoPilot = v }, S, get race() { return race }, cars, begin, step: (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) { let a = dt; while (a > 1e-4) { const h = Math.min(1 / 120, a); step(h); a -= h } updateCamera(dt) } updateHUD() }, render: () => { if (race.phase === 'menu') menuCam(0); else updateCamera(1 / 60); updatePhotos(); renderer.render(scene, camera); return renderer.info.render.calls + ' draws, ' + (renderer.info.render.triangles / 1000 | 0) + 'k tris' }, input, keys, TR, me, cycleCam, setTime, trackAt, lineD, aiProfile: () => aiProfile, renderer };
