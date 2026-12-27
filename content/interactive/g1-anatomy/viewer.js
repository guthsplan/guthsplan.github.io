/* G1 anatomy viewer. Robot frame: x forward, y left, z up (metres). */
const G1View = (() => {
const T = THREE, box = document.getElementById('view'), cv = document.getElementById('cv');
const labBox = document.getElementById('labs'), svg = document.getElementById('leads'), card = document.getElementById('card');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ren = new T.WebGLRenderer({canvas: cv, antialias: true, alpha: true});
ren.outputEncoding = T.sRGBEncoding;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .02, 60);
scene.add(new T.HemisphereLight(0xffffff, 0x8b9488, .72));
const key = new T.DirectionalLight(0xffffff, .75); key.position.set(3, 5, -3); scene.add(key);
const rim = new T.DirectionalLight(0xdfe9ff, .3); rim.position.set(-4, 2, 4); scene.add(rim);

const C = {shell: 0xdfe2dc, dark: 0x4b524d, pick: 0x3f8f62, power: 0xc8402f, sense: 0xe0a312, comp: 0x3b6fb5,
  m: {4010: 0xb9dcb4, 5020: 0x7fbf86, 7514: 0x3f9163, 7522: 0x14553d}};
const mat = (c, o = {}) => new T.MeshStandardMaterial({color: c, roughness: .55, metalness: .12, ...o});

/* ---------- robot ---------- */
const root = new T.Group(); root.rotation.x = -Math.PI / 2; scene.add(root);
const N = {}, meshes = [], layers = {motors: [], senses: [], power: []}, segs = [];
const pose = {left_hip_pitch: -.2, right_hip_pitch: -.2, left_knee: .42, right_knee: .42, left_ankle_pitch: -.22, right_ankle_pitch: -.22,
  left_shoulder_roll: .16, right_shoulder_roll: -.16, left_shoulder_pitch: .12, right_shoulder_pitch: .12, left_elbow: .95, right_elbow: .95};
const jn = n => n.replace('_link', '');
const motorOf = n => /finger|thumb|index|middle/.test(n) ? null : /knee|hip_roll/.test(n) ? '7522' : /hip_pitch|hip_yaw|waist_yaw/.test(n) ? '7514'
  : /wrist_(pitch|yaw)/.test(n) ? '4010' : /shoulder|elbow|wrist_roll|ankle|waist|torso/.test(n) ? '5020' : null;
const MS = {7522: {r: .044, h: .062, t: '7520, 22.5:1', nm: 139, w: 20}, 7514: {r: .044, h: .056, t: '7520, 14.3:1', nm: 88, w: 32},
  5020: {r: .029, h: .056, t: '5020, 16:1', nm: 25, w: 37}, 4010: {r: .021, h: .042, t: '4010', nm: 5, w: 22}};
const up = new T.Vector3(0, 1, 0);
function cyl(r, h, axis, m) { const o = new T.Mesh(new T.CylinderGeometry(r, r, h, 36), m); o.quaternion.setFromUnitVectors(up, new T.Vector3(...axis).normalize()); return o; }
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function geo(r) {
  const q = new Uint16Array(b64(r.v).buffer), p = new Float32Array(q.length), i = b64(r.i).buffer, g = new T.BufferGeometry();
  for (let k = 0; k < q.length; k++) p[k] = r.lo[k % 3] + q[k] / 65535 * r.s[k % 3];
  g.setAttribute('position', new T.BufferAttribute(p, 3));
  g.setAttribute('normal', new T.BufferAttribute(new Int8Array(b64(r.o).buffer), 3, true));
  g.setIndex(new T.BufferAttribute(r.w === 2 ? new Uint16Array(i) : new Uint32Array(i), 1)); return g;
}
function segment(parent, child, m, r, off) {
  const o = new T.Mesh(new T.CylinderGeometry(r, r, 1, 8), m); parent.g.add(o); segs.push({o, child, off}); return o;
}
function build(nodes, recs) {
  const G = {}; recs.forEach(r => G[r.n] = geo(r));
  for (const d of nodes) {
    const g = new T.Group(), q = new T.Quaternion(d.q[1], d.q[2], d.q[3], d.q[0]), n = {d, g, q, base: new T.Vector3(...d.pos), a: 0, id: jn(d.n)};
    const l = n.base.length(), finger = /hand_/.test(d.n);
    n.ex = d.n === 'pelvis' ? new T.Vector3() : l < 1e-4 ? new T.Vector3(0, 0, d.n === 'torso_link' ? .16 : .06) : n.base.clone().multiplyScalar((finger ? .03 : .085) / l);
    g.quaternion.copy(q); g.position.copy(n.base); (d.p ? N[jn(d.p)].g : root).add(g); N[n.id] = n; n.meshes = [];
    for (const x of d.g) {
      const o = new T.Mesh(G[x.m], mat(x.k ? C.dark : C.shell, {transparent: true}));
      o.position.set(...x.pos); o.quaternion.set(x.q[1], x.q[2], x.q[3], x.q[0]);
      o.userData = {n, part: x.m.replace('_link', ''), op: 1, to: 1}; g.add(o); meshes.push(o); n.meshes.push(o);
    }
  }
  const put = (layer, o, parent, info) => { o.visible = false; o.userData = {...o.userData, info}; parent.g.add(o); layers[layer].push(o); return o; };
  const M = {}; for (const k in MS) M[k] = mat(C.m[k], {metalness: .3, roughness: .4});
  for (const n of Object.values(N)) {
    const c = n.d.ax && motorOf(n.id); if (!c) { if (n.d.ax) put('motors', cyl(.0075, .02, n.d.ax, M[4010]), n); continue; }
    n.motor = c; if (/ankle|waist_roll|torso/.test(n.id)) continue;
    put('motors', cyl(MS[c].r, MS[c].h, n.d.ax, M[c]), n);
  }
  for (const s of ['left', 'right']) for (const [z, x] of [[-.085, .012], [-.155, .006]]) { const o = cyl(MS[5020].r, .058, [0, 1, 0], M[5020]); o.position.set(x, 0, z); put('motors', o, N[s + '_knee']); }
  for (const y of [-.042, .042]) { const o = cyl(MS[5020].r, .058, [0, 1, 0], M[5020]); o.position.set(-.01, y, .02); put('motors', o, N.waist_yaw); }
  const S = mat(C.sense), P = mat(C.power), K = mat(C.comp), Q = mat(0xb5611c), bx = (a, b, c, m, p) => { const o = new T.Mesh(new T.BoxGeometry(a, b, c), m); o.position.set(...p); return o; };
  put('senses', bx(.02, .09, .025, Q, [.0576, .0175, .43]), N.torso); { const o = cyl(.032, .055, [0, 0, 1], S); o.position.set(0, 0, .44); put('senses', o, N.torso); }
  put('senses', bx(.022, .022, .014, S, [-.0396, -.0022, .148]), N.torso); put('senses', bx(.022, .022, .014, S, [.04525, 0, -.0834]), N.pelvis);
  put('senses', bx(.06, .1, .03, K, [-.035, 0, .235]), N.torso);
  for (const n of Object.values(N)) if (n.motor) put('senses', new T.Mesh(new T.SphereGeometry(.011, 14, 10), S), n);
  put('power', bx(.07, .11, .15, P, [-.005, 0, .12]), N.torso);
  for (const n of Object.values(N)) if (n.motor || n.id === 'torso') { const o = segment(N[jn(n.d.p)], n, P, .0045, [0, .006, 0]); o.visible = false; layers.power.push(o);
    const s = segment(N[jn(n.d.p)], n, S, .0025, [0, -.006, 0]); s.visible = false; layers.power.push(s);
    if (n.motor) put('power', new T.Mesh(new T.SphereGeometry(.0105, 14, 10), P), n); }
  setExplode(0); for (const k in pose) setJoint(k, pose[k]);
}
function setJoint(id, a) { const n = N[id]; if (!n) return; n.a = a; n.g.quaternion.copy(n.q).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(...n.d.ax), a)); dirty = 1; }
let exNow = 0;
function setExplode(e) {
  exNow = e; for (const n of Object.values(N)) n.g.position.copy(n.base).addScaledVector(n.ex, e);
  for (const s of segs) { const v = s.child.g.position, l = v.length() || 1e-4; s.o.scale.set(1, l, 1); s.o.position.copy(v).multiplyScalar(.5).add(new T.Vector3(...s.off)); s.o.quaternion.setFromUnitVectors(up, v.clone().normalize()); }
}

/* ---------- actuator (schematic, built from the teardown description) ---------- */
const act = new T.Group(), A = {}, actMeshes = []; act.visible = false; scene.add(act);
const ext = (s, h, m) => { const g = new T.ExtrudeGeometry(s, {depth: h, bevelEnabled: false, curveSegments: 48}); g.translate(0, 0, -h / 2); return new T.Mesh(g, m); };
const hole = r => { const p = new T.Path(); p.absarc(0, 0, r, 0, Math.PI * 2, true); return p; };
const disc = (R, r, h, m) => { const s = new T.Shape(); s.absarc(0, 0, R, 0, Math.PI * 2); if (r) s.holes.push(hole(r)); return ext(s, h, m); };
const teeth = (z, r, d, Cls) => { const s = new Cls(); for (let i = 0; i < z; i++) for (const [f, k] of [[0, -d], [.22, d], [.5, d], [.72, -d]]) { const a = (i + f) / z * 2 * Math.PI; s[i + f ? 'lineTo' : 'moveTo']((r + k) * Math.cos(a), (r + k) * Math.sin(a)); } s.closePath(); return s; };
const gear = (z, r, h, m, bore) => { const s = teeth(z, r, .013, T.Shape); if (bore) s.holes.push(hole(bore)); return ext(s, h, m); };
const ringGear = (z, r, R, h, m) => { const s = new T.Shape(); s.absarc(0, 0, R, 0, Math.PI * 2); s.holes.push(teeth(z, r, .013, T.Path)); return ext(s, h, m); };
const spin = {};
function buildAct() {
  const al = mat(0xb9beb8, {metalness: .55, roughness: .38}), st = mat(0x7d8580, {metalness: .6, roughness: .4}), cu = mat(0xc27a3f, {metalness: .5, roughness: .4}),
    g1 = mat(0x5fa37a, {metalness: .3}), g2 = mat(0x1f6a4c, {metalness: .3}), nN = mat(0xc8402f), nS = mat(0x3b6fb5), pcb = mat(0x2c5b44), blk = mat(0x23272a), br = mat(0x8fa6c4, {metalness: .6, roughness: .3}), w = mat(0xe0a312), rd = mat(0xc8402f);
  const part = (id, b, x) => { const g = new T.Group(); g.userData = {id, b, x}; act.add(g); return A[id] = g; };
  let g = part('housing', 0, -.72); g.add(disc(.52, .465, .36, al)); for (let i = 0; i < 44; i++) { const o = new T.Mesh(new T.BoxGeometry(.03, .017, .34), al), a = i / 44 * 6.2832; o.position.set(.53 * Math.cos(a), .53 * Math.sin(a), 0); o.rotation.z = a; g.add(o); }
  g = part('stator', 0, -.2); g.add(disc(.46, .425, .24, st)); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.2832, t = new T.Group(); t.rotation.z = a; const y = new T.Mesh(new T.BoxGeometry(.1, .04, .24), st); y.position.x = .378; const c = new T.Mesh(new T.BoxGeometry(.075, .084, .3), cu); c.position.x = .384; const s = new T.Mesh(new T.BoxGeometry(.014, .098, .24), st); s.position.x = .332; t.add(y, c, s); g.add(t); }
  g = part('rotor', 0, .3); spin.rotor = g; g.add(disc(.302, .268, .24, st)); for (let i = 0; i < 16; i++) { const o = new T.Mesh(new T.BoxGeometry(.02, .1, .22), i % 2 ? nN : nS), a = i / 16 * 6.2832; o.position.set(.31 * Math.cos(a), .31 * Math.sin(a), 0); o.rotation.z = a; g.add(o); }
  const stage = (id, b, x, m, zs, zp, zr, k, h, n) => { const g = part(id, b, x), md = k / zr, rs = zs * md, rp = zp * md, car = new T.Group(); g.add(ringGear(zr, k, k + .045, h, st)); const sun = gear(zs, rs, h * 1.25, m, .032); g.add(sun, car); const ps = [];
    for (let i = 0; i < n; i++) { const p = gear(zp, rp, h * .92, m, .02), a = i / n * 6.2832; p.position.set((rs + rp) * Math.cos(a), (rs + rp) * Math.sin(a), 0); car.add(p); ps.push(p); } spin[id] = {sun, car, ps, zs, zp, zr}; };
  stage('stage1', 0, .72, g1, 15, 15, 45, .205, .11, 3); stage('stage2', .21, 1.12, g2, 16, 13, 42, .37, .13, 4);
  g = part('output', .35, 1.55); spin.out = new T.Group(); g.add(spin.out); spin.out.add(disc(.38, .05, .05, al)); for (let i = 0; i < 8; i++) { const o = cyl(.022, .06, [0, 0, 1], blk), a = i / 8 * 6.2832; o.position.set(.29 * Math.cos(a), .29 * Math.sin(a), .005); spin.out.add(o); }
  g.add(disc(.5, .465, .08, br)); g.add(disc(.415, .385, .08, br)); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832, o = cyl(.022, .044, i % 2 ? [Math.cos(a), Math.sin(a), 1] : [Math.cos(a), Math.sin(a), -1], st); o.position.set(.44 * Math.cos(a), .44 * Math.sin(a), 0); g.add(o); }
  g = part('encoder', -.24, -1.12); spin.enc = gear(22, .1, .03, mat(0xf0ead8), .035); spin.enc.position.set(0, 0, 0); g.add(spin.enc); { const o = gear(14, .064, .03, mat(0xf0ead8), .015); o.position.set(.164, 0, 0); g.add(o); const c = new T.Mesh(new T.BoxGeometry(.06, .06, .015), blk); c.position.set(.164, 0, -.035); g.add(c); }
  g = part('board', -.32, -1.5); g.add(disc(.43, .06, .022, pcb)); for (let i = 0; i < 6; i++) { const o = new T.Mesh(new T.BoxGeometry(.085, .1, .03), blk), a = -.9 + i * .36; o.position.set(.31 * Math.cos(a), .31 * Math.sin(a), .024); o.rotation.z = a; g.add(o); }
  { const o = new T.Mesh(new T.BoxGeometry(.13, .13, .02), blk); o.position.set(-.2, .08, .02); g.add(o); for (let i = 0; i < 3; i++) { const p = cyl(.026, .06, [0, 0, 1], cu); p.position.set(-.12 + i * .08, -.29, .03); g.add(p); } }
  g = part('wires', .02, .02); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832, o = cyl(.0085, 1, [0, 0, 1], i % 3 ? rd : w); o.position.set(.018 * Math.cos(a), .018 * Math.sin(a), 0); g.add(o); }
  for (const id in A) A[id].traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.transparent = true; o.userData = {act: id, op: 1, to: 1}; actMeshes.push(o); } });
}
let actE = 0, th = 0;
function setAct(e) { actE = e; for (const id in A) { const u = A[id].userData; A[id].position.z = u.b + (u.x - u.b) * e; } A.wires.scale.z = .95 + 2.5 * e; }
function turn(d) { // ring fixed: carrier = sun * S / (S + R)
  th += d; let s = th; spin.rotor.rotation.z = th;
  for (const k of ['stage1', 'stage2']) { const g = spin[k], c = s * g.zs / (g.zs + g.zr); g.sun.rotation.z = s; g.car.rotation.z = c; g.ps.forEach(p => p.rotation.z = -c * g.zr / g.zp + Math.PI / g.zp); s = c; }
  spin.out.rotation.z = s; spin.enc.rotation.z = s;
}

/* ---------- state, camera, labels ---------- */
let dirty = 1, cur = {}, V = {az: .6, el: .12, s: 1.6, x: 0, y: 0, z: .68}, W = {...V}, exTo = 0, layer = 'body', labels = [], spinning = false, picked = null, ready = false, wide = false;
const re = s => s && new RegExp(s);
function apply(s) {
  cur = s; if (!ready) return; stopMove(); const a = !!s.act; root.visible = !a; act.visible = a; box.dataset.mode = a ? 'act' : 'robot'; close();
  W = {az: s.v[0], el: s.v[1], s: s.v[2], x: s.v[3] || 0, y: s.v[4] || 0, z: s.v[5] ?? (a ? 0 : .68)}; while (W.az - V.az > Math.PI) V.az += 2 * Math.PI; while (V.az - W.az > Math.PI) V.az -= 2 * Math.PI;
  if (a !== (V.a || false)) V = {...W}; V.a = a;
  exTo = s.e || 0; document.getElementById('ex').value = exTo * 100; spinning = a && !calm; setLayer(s.l || 'body'); if (a) ghostAct(); drawLabels(); if (calm) snap(); else if (s.mv && !a) play(); dirty = 1;
}
const api = {};
const ghostAct = () => { const h = re(cur.hi); actMeshes.forEach(o => o.userData.to = !h || h.test(o.userData.act) ? 1 : .16); };
function setLayer(l) {
  layer = l; const h = re(cur.hi);
  for (const m of meshes) { const on = !h || h.test(m.userData.part) || h.test(m.userData.n.id); m.userData.to = l === 'body' ? on ? 1 : .15 : .16; }
  for (const k in layers) layers[k].forEach(o => o.visible = k === l);
  document.querySelectorAll('#layers button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === l)); dirty = 1;
}
function drawLabels() {
  labBox.textContent = ''; svg.textContent = '';
  labels = (cur.lab || []).map(([id, p, en, ko]) => { const e = document.createElement('div'); e.innerHTML = '<b></b><span></span>'; e.firstChild.textContent = en; e.lastChild.textContent = ko || ''; labBox.append(e);
    const l = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 3); svg.append(l, c); return {id, p: new T.Vector3(...p), e, l, c}; });
}
const tmp = new T.Vector3();
function placeLabels() {
  const w = box.clientWidth, h = box.clientHeight, sides = [[], []];
  for (const L of labels) { const g = cur.act ? A[L.id] : N[L.id]?.g; if (!g) continue; g.updateWorldMatrix(true, false); tmp.copy(L.p).applyMatrix4(g.matrixWorld).project(cam); L.x = (tmp.x + 1) / 2 * w; L.y = (1 - tmp.y) / 2 * h; }
  [...labels].sort((a, b) => a.x - b.x).forEach((L, i, all) => sides[i < all.length / 2 ? 0 : 1].push(L));
  sides.forEach((S, k) => { S.sort((a, b) => a.y - b.y); const gap = h < 460 ? 34 : 50, top = box.classList.contains('moving') ? h < 460 ? 74 : 128 : 56, bot = h - (h < 460 ? 78 : 120); let y = top;
    S.forEach(L => { L.ly = Math.max(y, Math.min(L.y, bot)); y = L.ly + gap; }); let m = bot; for (let i = S.length - 1; i >= 0; i--) { S[i].ly = Math.min(S[i].ly, m); m = S[i].ly - gap; }
    S.forEach(L => { const lw = L.e.offsetWidth, x = k ? w - lw - 14 : 14; L.e.style.transform = `translate(${x}px,${L.ly - 11}px)`; L.e.style.textAlign = k ? 'right' : 'left'; const ex = k ? x - 6 : x + lw + 6; L.l.setAttribute('points', `${ex},${L.ly} ${ex + (k ? -12 : 12)},${L.ly} ${L.x},${L.y}`); L.c.setAttribute('cx', L.x); L.c.setAttribute('cy', L.y); }); });
}
function size() { const w = box.clientWidth, h = box.clientHeight; ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.setSize(w, h, false); cam.aspect = w / h; cam.setViewOffset(w, h, 0, h < 460 ? 26 : 22, w, h); wide = w / h > 1.15; act.rotation.set(wide ? 0 : -Math.PI / 2, wide ? Math.PI / 2 : 0, 0); dirty = 1; }
function camera() {
  const a = cam.aspect, narrow = cur.act ? (wide ? Math.max(1, 1.05 / a) * .62 : Math.max(1, .5 / a)) : Math.max(1, .72 / a), d = V.s / 2 / Math.tan(Math.PI / 12) * narrow * (box.clientHeight < 460 && !cur.act ? 1.17 : 1.04);
  const t = cur.act ? (wide ? [V.z, 0, 0] : [0, V.z, 0]) : [V.x, V.z, -V.y];
  cam.position.set(t[0] + d * Math.cos(V.el) * Math.cos(V.az), t[1] + d * Math.sin(V.el), t[2] - d * Math.cos(V.el) * Math.sin(V.az)); cam.lookAt(...t);
}
function snap() { V = {...W, a: V.a}; cur.act ? setAct(exTo) : setExplode(exTo); [...meshes, ...actMeshes].forEach(o => fade(o, 1)); }
function fade(o, k) { const u = o.userData; if (Math.abs(u.op - u.to) < .004) u.op = u.to; else { u.op += (u.to - u.op) * k; dirty = 1; } o.material.opacity = u.op; o.material.depthWrite = u.op > .5 || !cur.act; }
let last = 0;
function frame(now) {
  requestAnimationFrame(frame); if (!ready || document.hidden) return; const dt = Math.min(.05, (now - last) / 1000); last = now; const k = 1 - Math.exp(-dt * 6);
  for (const p of ['az', 'el', 's', 'x', 'y', 'z']) if (Math.abs(W[p] - V[p]) > 1e-4) { V[p] += (W[p] - V[p]) * k; dirty = 1; }
  const e = cur.act ? actE : exNow; if (Math.abs(exTo - e) > 1e-3) { const v = e + (exTo - e) * k; cur.act ? setAct(v) : setExplode(v); dirty = 1; }
  if (mo && mo.on) stepMove(dt);
  if (cur.act && spinning) { turn(dt * 1.5); dirty = 1; }
  if (!dirty) return; dirty = 0; draw(k);
}
function draw(k = 1) { (cur.act ? actMeshes : meshes).forEach(o => fade(o, k)); camera(); ren.render(scene, cam); placeLabels(); }

/* ---------- joint motion ----------
   A move is {en, ko, say} plus either j, hi, lo (one joint swings hi, then lo) or f(phase) => {joint: angle}. T: seconds. ground: keep the lower foot on the floor. */
let mo = null, moved = new Set(), ground = null; const $m = i => document.getElementById(i), vec = new T.Vector3();
const axisG = new T.Group(); { const m = new T.MeshBasicMaterial({color: 0xd2542f, depthTest: false, transparent: true, opacity: .9}), add = (g, f) => { const o = new T.Mesh(g, m); o.renderOrder = 9; f && f(o); axisG.add(o); };
  add(new T.CylinderGeometry(.018, .018, 3, 8)); add(new T.TorusGeometry(1, .03, 8, 48, 4.6), o => o.rotation.x = Math.PI / 2); add(new T.ConeGeometry(.1, .26, 14), o => { o.position.set(1, 0, 0); o.rotation.x = -Math.PI / 2; }); }
const ease = x => (1 - Math.cos(Math.PI * x)) / 2, rest = id => pose[id] || 0;
function angles(m, p) { if (m.f) return m.f(p); const b = rest(m.j), k = [b, m.hi, m.lo ?? b, b], x = Math.min(2.9999, p * 3), i = Math.floor(x); return {[m.j]: k[i] + (k[i + 1] - k[i]) * ease(x - i)}; }
function footY() { let y = 9; for (const s of ['left', 'right']) { const g = N[s + '_ankle_roll'].g; g.updateWorldMatrix(true, false); y = Math.min(y, vec.setFromMatrixPosition(g.matrixWorld).y); } return y; }
function relax() { moved.forEach(id => setJoint(id, rest(id))); moved.clear(); root.position.y = 0; axisG.removeFromParent(); }
function stopMove() { mo = null; if (ready) relax(); tell(); }
function play(i) { const L = cur.mv; if (!L || !ready) return; relax(); if (ground === null) ground = footY(); mo = {L, i: i ?? 0, one: i != null, p: 0, on: true}; start(); }
function start() { const m = mo.L[mo.i]; axisG.removeFromParent(); if (m.j) { const n = N[m.j]; axisG.quaternion.setFromUnitVectors(up, vec.set(...n.d.ax)); axisG.scale.setScalar(m.r || cur.v[2] * .11); n.g.add(axisG); } $m('mn').textContent = m.en; $m('mk').textContent = m.ko || ''; $m('ms').textContent = m.say || ''; tell(); }
function tell() { const L = cur.mv; $m('mo').hidden = !L && !mo; box.classList.toggle('moving', !$m('mo').hidden); $m('mp').textContent = mo && mo.on ? 'Pause' : 'Play'; if (!mo) { $m('mn').textContent = 'See it move'; $m('mk').textContent = $m('ms').textContent = $m('ma').textContent = ''; } if (api.onMove) api.onMove(mo && mo.one ? mo.i : -1, !!mo); }
function stepMove(dt) {
  const m = mo.L[mo.i]; mo.p += dt / (m.T || 3.6); if (mo.p >= 1) { mo.p = mo.one || mo.L.length === 1 || m.loop > (mo.n = (mo.n || 0) + 1) ? mo.p % 1 : 0; if (!mo.p || !(mo.one || mo.L.length === 1 || m.loop > mo.n)) { relax(); mo.n = 0; mo.p = 0; mo.i = (mo.i + 1) % mo.L.length; start(); return; } }
  const a = angles(m, mo.p); for (const id in a) { setJoint(id, a[id]); moved.add(id); }
  if (m.ground) { root.position.y = 0; root.position.y = ground - footY(); }
  if (m.j) { const r = N[m.j].d.r, d = x => Math.round(x * 57.296); $m('ma').textContent = `${d(a[m.j])}°, range ${d(r[0])}° to ${d(r[1])}°`; } else $m('ma').textContent = '';
  if (api.onAngles) api.onAngles(a);
}
$m('mp').onclick = () => { if (mo) { mo.on = !mo.on; tell(); } else { close(); play(); } };
$m('c-p').onclick = () => { const n = picked && picked[0].userData.n; if (!n || !n.d.ax) return; relax(); mo = {L: [{j: n.id, en: $m('c-n').textContent, ko: $m('c-k').textContent, say: 'Full range allowed by the model.', hi: n.d.r[1], lo: n.d.r[0], T: 6, r: Math.min(.16, cur.v[2] * .11)}], i: 0, one: true, p: 0, on: true}; if (ground === null) ground = footY(); start(); };

/* ---------- picking ---------- */
const ray = new T.Raycaster(), tip = document.getElementById('tip');
function hit(ev) { const b = cv.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((ev.clientX - b.left) / b.width * 2 - 1, 1 - (ev.clientY - b.top) / b.height * 2), cam); const h = ray.intersectObjects(cur.act ? actMeshes : meshes, false); return (h.find(x => x.object.material.opacity > .5) || (cur.act ? null : h[0]))?.object; }
const KO = {pelvis: '골반', hip_pitch: '고관절 피치', hip_roll: '고관절 롤', hip_yaw: '고관절 요', knee: '무릎', ankle_pitch: '발목 피치', ankle_roll: '발목 롤 · 발', waist_yaw: '허리 요', waist_roll: '허리 롤', torso: '몸통 (허리 피치)', head: '머리', logo: '몸통 전면', pelvis_contour: '골반 외피',
  shoulder_pitch: '어깨 피치', shoulder_roll: '어깨 롤', shoulder_yaw: '어깨 요', elbow: '팔꿈치', wrist_roll: '손목 롤', wrist_pitch: '손목 피치', wrist_yaw: '손목 요', hand_palm: '손바닥', hand_thumb: '엄지', hand_index: '검지', hand_middle: '중지'};
const nice = p => p.replace(/^(left|right)_/, '').replace(/_\d$/, ''), cap = s => s[0].toUpperCase() + s.slice(1);
const nameOf = o => { if (cur.act) return ACT[o.userData.act][0]; const p = o.userData.part, s = /^(left|right)/.exec(p); return cap((s ? s[0] + ' ' : '') + nice(p).replace('_', ' ')); };
const ACT = {housing: ['Housing', '하우징', 'Anodised aluminium with small ridges. It holds the stator and is also its heat sink.'], stator: ['Stator', '고정자', '18 steel teeth, each wound with its own copper coil. It does not move; the magnetic field in it does.'], rotor: ['Rotor', '회전자', '16 permanent magnets of alternating polarity on a thin ring. Thin means low inertia.'],
  stage1: ['Planetary stage 1', '1단 유성기어', 'Sun gear driven by the rotor. Sits inside the hollow motor.'], stage2: ['Planetary stage 2', '2단 유성기어', 'Driven by the first carrier. Larger, because it carries the multiplied torque.'], output: ['Output flange and bearing', '출력축 · 크로스 롤러 베어링', 'The next limb bolts on here. The crossed rollers take the bending load.'],
  encoder: ['Output encoder', '출력단 엔코더', 'A small plastic gear carries the output angle back to the board.'], board: ['Driver board', '모터 드라이버', 'Six switches turn battery DC into three-phase AC. It also reads both encoders.'], wires: ['Power and signal bundle', '전원 · 신호선', 'Fine stranded wires running through the hollow axis to the next joint.']};
function pick(o) {
  if (picked) picked.forEach(m => m.material.emissive.setHex(0)); picked = null; if (!o) return close(); if (mo) stopMove();
  const head = (a, b) => { document.getElementById('c-n').textContent = a; document.getElementById('c-k').textContent = b; }, dl = document.getElementById('c-d'), sl = document.getElementById('c-s'); card.hidden = false; labBox.classList.add('dim'); svg.classList.add('dim');
  if (cur.act) { const a = ACT[o.userData.act]; head(a[0], a[1]); dl.textContent = a[2]; sl.hidden = $m('c-p').hidden = true; picked = actMeshes.filter(m => m.userData.act === o.userData.act); }
  else { const n = o.userData.n, d = n.d, m = n.motor && MS[n.motor], pair = /ankle|waist_roll|torso/.test(n.id); head(nameOf(o), KO[nice(o.userData.part)] || ''); picked = n.meshes;
    const deg = x => Math.round(x * 180 / Math.PI) + '°'; dl.textContent = `Link mass ${d.m.toFixed(2)} kg.` + (d.ax ? ` Joint range ${deg(d.r[0])} to ${deg(d.r[1])}.` : '') + (m ? ` Motor ${m.t}${pair ? ', a linked pair' : ''}: up to ${pair ? 50 : m.nm} N·m, ${m.w} rad/s in the model.` : '');
    sl.hidden = $m('c-p').hidden = !d.ax; if (d.ax) { const r = document.getElementById('c-r'); r.min = d.r[0]; r.max = d.r[1]; r.value = n.a; r.oninput = () => { if (mo) stopMove(); setJoint(n.id, +r.value); }; } }
  picked.forEach(m => m.material.emissive.setHex(0x1f6a4c)); dirty = 1;
}
function close() { if (picked) picked.forEach(m => m.material.emissive.setHex(0)); picked = null; card.hidden = true; labBox.classList.remove('dim'); svg.classList.remove('dim'); dirty = 1; }
let dn = null; const pts = new Map();
cv.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); dn = {x: e.clientX, y: e.clientY, az: W.az, el: W.el, m: 0}; try { cv.setPointerCapture(e.pointerId); } catch {} });
cv.addEventListener('pointermove', e => { if (dn && pts.size === 1) { const dx = e.clientX - dn.x, dy = e.clientY - dn.y; if (Math.abs(dx) + Math.abs(dy) > 5) dn.m = 1; if (dn.m) { W.az = V.az = dn.az - dx * .008; if (e.pointerType === 'mouse') W.el = V.el = Math.max(-1.2, Math.min(1.4, dn.el + dy * .006)); dirty = 1; } tip.hidden = true; return; }
  if (e.pointerType !== 'mouse' || !ready || e.timeStamp - last2 < 60) return; last2 = e.timeStamp; const o = hit(e); tip.hidden = !o; cv.style.cursor = o ? 'pointer' : 'grab'; if (o) { const b = box.getBoundingClientRect(); tip.textContent = nameOf(o); tip.style.transform = `translate(${Math.min(e.clientX - b.left + 14, b.width - 170)}px,${e.clientY - b.top + 14}px)`; } });
let last2 = 0;
const upp = e => { pts.delete(e.pointerId); if (dn && !dn.m && ready && e.type === 'pointerup') pick(hit(e)); dn = null; };
cv.addEventListener('pointerup', upp); cv.addEventListener('pointercancel', upp); cv.addEventListener('pointerleave', () => tip.hidden = true);
document.getElementById('c-x').onclick = () => close();
document.getElementById('ex').oninput = e => { exTo = e.target.value / 100; if (!cur.act) W.s = cur.v[2] * (1 + .5 * Math.max(0, exTo - (cur.e || 0))); else { W.s = 1.5 + 2.4 * exTo; W.z = .02 * exTo; } if (calm) snap(); dirty = 1; };
document.getElementById('zin').onclick = () => { W.s = Math.max(.15, W.s * .75); if (calm) snap(); dirty = 1; }; document.getElementById('zout').onclick = () => { W.s = Math.min(5, W.s * 1.33); if (calm) snap(); dirty = 1; };
document.getElementById('reset').onclick = () => { for (const n of Object.values(N)) if (n.d.ax) setJoint(n.id, pose[n.id] || 0); apply(cur); };
document.querySelectorAll('#layers button').forEach(b => b.onclick = () => setLayer(b.dataset.l));

/* ---------- load ---------- */
const TOTAL = 2834191, msg = document.getElementById('load');
async function load() {
  const [nodes, res] = await Promise.all([fetch('/assets/g1/g1-nodes.json').then(r => r.json()), fetch('/assets/g1/g1-mesh.json')]), rd = res.body.getReader(), ch = []; let got = 0;
  for (;;) { const {done, value} = await rd.read(); if (done) break; ch.push(value); got += value.length; msg.textContent = `Loading the CAD model, ${(got / 1e6).toFixed(1)} of ${(TOTAL / 1e6).toFixed(1)} MB`; }
  build(nodes, JSON.parse(await new Blob(ch).text())); buildAct(); setAct(0); ready = true; msg.hidden = true; const s = cur; V.a = !!s.act; apply(s); snap(); dirty = 1;
}
const sizer = new ResizeObserver(size); sizer.observe(box); size(); requestAnimationFrame(frame);
load().catch(e => { msg.textContent = 'The 3D model could not load here. The text and figures below still work.'; console.error(e); });
return Object.assign(api, {apply, play, stopMove, setJoint, pose, draw, snap, calm, now: () => cur, aim: v => { W.az = v[0]; W.el = v[1]; dirty = 1; }, isReady: () => ready});
})();
