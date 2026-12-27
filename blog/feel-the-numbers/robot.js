/* G1 lab engine. World frame: x forward, y left, z up, metres, floor at z = 0. */
const Rob = (() => {
const T = THREE, box = document.getElementById('view'), cv = document.getElementById('cv'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ren = new T.WebGLRenderer({canvas: cv, antialias: true, alpha: true}); ren.outputEncoding = T.sRGBEncoding;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .02, 60), W = new T.Group(); W.rotation.x = -Math.PI / 2; scene.add(W);
scene.add(new T.HemisphereLight(0xffffff, 0x9a94a8, .8)); const key = new T.DirectionalLight(0xffffff, .7); key.position.set(3, 5, 3); scene.add(key);
/* 29 joints in MuJoCo / Unitree motor order */
const leg = s => ['hip_pitch', 'hip_roll', 'hip_yaw', 'knee', 'ankle_pitch', 'ankle_roll'].map(j => s + '_' + j), arm = s => ['shoulder_pitch', 'shoulder_roll', 'shoulder_yaw', 'elbow', 'wrist_roll', 'wrist_pitch', 'wrist_yaw'].map(j => s + '_' + j);
const J = [...leg('left'), ...leg('right'), 'waist_yaw', 'waist_roll', 'torso', ...arm('left'), ...arm('right')], IX = Object.fromEntries(J.map((j, i) => [j, i]));
const COL = {LL: '#12a08a', RL: '#e0568f', WA: '#8b5cd6', LA: '#ef7d32', RA: '#2c7be0', GR: '#e3ab12', BA: '#5f7285', TK: '#c04bd0'};
const part = i => i < 6 ? 'LL' : i < 12 ? 'RL' : i < 15 ? 'WA' : i < 22 ? 'LA' : 'RA';
const DEF = [-.312, 0, 0, .669, -.363, 0, -.312, 0, 0, .669, -.363, 0, 0, 0, 0, .2, .2, 0, .6, 0, 0, 0, .2, -.2, 0, .6, 0, 0, 0];
const TCP = .185, FOOT = .035; let D = {}, R = {}, ready = false;
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function geo(r) { const q = new Uint16Array(b64(r.v).buffer), p = new Float32Array(q.length), i = b64(r.i).buffer, g = new T.BufferGeometry(); for (let k = 0; k < q.length; k++) p[k] = r.lo[k % 3] + q[k] / 65535 * r.s[k % 3];
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(b64(r.o).buffer), 3, true)); g.setIndex(new T.BufferAttribute(r.w === 2 ? new Uint16Array(i) : new Uint32Array(i), 1)); return g; }
const id = n => n.replace('_link', ''), limb = n => /left_(hip|knee|ankle)/.test(n) ? 'LL' : /right_(hip|knee|ankle)/.test(n) ? 'RL' : /left_/.test(n) ? 'LA' : /right_/.test(n) ? 'RA' : /waist|torso|logo|head/.test(n) ? 'WA' : 'BA';
function make(nodes, G, ghost) {
  const N = {}, ms = [], top = new T.Group(); W.add(top);
  for (const d of nodes) { const g = new T.Group(), q = new T.Quaternion(d.q[1], d.q[2], d.q[3], d.q[0]), k = id(d.n); g.quaternion.copy(q); g.position.set(...d.pos); (d.p ? N[id(d.p)].g : top).add(g); N[k] = {g, q, d};
    for (const x of d.g) { if (/right_hand|right_rubber/.test(x.m)) continue; const l = limb(k), c = new T.Color(COL[l]), m = ghost ? new T.MeshStandardMaterial({color: COL[l], transparent: true, opacity: .26, depthWrite: false}) : new T.MeshStandardMaterial({color: x.k ? c.clone().multiplyScalar(.45) : c.clone().lerp(new T.Color('#f3f3ee'), .52), roughness: .55, metalness: .1, transparent: true});
      const o = new T.Mesh(G[x.m], m); o.position.set(...x.pos); o.quaternion.set(x.q[1], x.q[2], x.q[3], x.q[0]); o.userData = {l, k, base: m.color.clone()}; g.add(o); ms.push(o); } }
  const gr = new T.Group(), gm = c => new T.MeshStandardMaterial({color: c, roughness: .5, transparent: true, opacity: ghost ? .4 : 1, depthWrite: !ghost}), bx = (a, b, c, col) => new T.Mesh(new T.BoxGeometry(a, b, c), gm(col));
  const palm = bx(.05, .115, .05, '#3c4450'); palm.position.x = .075; const f = [1, -1].map(s => { const o = bx(.105, .009, .024, COL.GR); o.position.x = .148; gr.add(o); return o; }); gr.add(palm); N.right_wrist_yaw.g.add(gr);
  const r = {N, ms, top, gr, grip(w) { f[0].position.y = w / 2 + .0045; f[1].position.y = -w / 2 - .0045; }, set(q, pz, tilt = 0) { for (let i = 0; i < 29; i++) { const n = N[J[i]]; n.g.quaternion.copy(n.q).multiply(tq.setFromAxisAngle(tv.set(...n.d.ax), q[i])); } N.pelvis.g.position.z = pz; top.rotation.set(0, tilt, 0); top.position.set(0, 0, 0); }};
  r.grip(.08); return r;
}
const tq = new T.Quaternion(), tv = new T.Vector3();
/* ---- kinematics, plain matrices ---- */
const m4 = () => new T.Matrix4(), tmp = m4();
function chain(leaf) { const c = []; for (let k = leaf; k; k = D[k].p) c.unshift(k); return c; }
let CH = {};
function fk(q, leaf, pz, out) { const M = m4(); for (const k of CH[leaf] || (CH[leaf] = chain(leaf))) { const d = D[k]; if (k === 'pelvis') { M.makeTranslation(0, 0, pz); continue; } M.multiply(d.B); if (out && k in IX) out.push([IX[k], new T.Vector3().setFromMatrixPosition(M), new T.Vector3(...d.ax).transformDirection(M)]); M.multiply(tmp.makeRotationAxis(tv.set(...d.ax), q[IX[k]])); } return M; }
const pelvisZ = q => Math.max(...['left', 'right'].map(s => FOOT - new T.Vector3().setFromMatrixPosition(fk(q, s + '_ankle_roll', 0)).z));
const tcp = (q, pz) => new T.Vector3(TCP, 0, 0).applyMatrix4(fk(q, 'right_wrist_yaw', pz));
/* Damped least squares on the seven right-arm joints. P: target point. X: approach axis. Y: closing axis. */
function ik(P, X, Y, seed, pz, it = 40) {
  const q = seed.slice(), Z = new T.Vector3().crossVectors(X, Y); let ep = 9, er = 9;
  for (let n = 0; n < it; n++) { const js = [], M = fk(q, 'right_wrist_yaw', pz, js), p = new T.Vector3(TCP, 0, 0).applyMatrix4(M), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(); M.extractBasis(a, b, c);
    const dp = P.clone().sub(p), w = new T.Vector3().crossVectors(a, X).add(new T.Vector3().crossVectors(b, Y)).add(new T.Vector3().crossVectors(c, Z)).multiplyScalar(.5); ep = dp.length(); er = Math.acos(Math.max(-1, Math.min(1, (a.dot(X) + b.dot(Y) + c.dot(Z) - 1) / 2))); if (ep < .001 && er < .01) break;
    if (ep > .12) dp.multiplyScalar(.12 / ep); const k = .22, e = [dp.x, dp.y, dp.z, w.x * k, w.y * k, w.z * k], Ja = js.filter(j => j[0] >= 22).map(([i, o, ax]) => { const v = new T.Vector3().crossVectors(ax, p.clone().sub(o)); return [i, v.x, v.y, v.z, ax.x * k, ax.y * k, ax.z * k]; });
    const A = []; for (let r = 0; r < 6; r++) { A.push([]); for (let s = 0; s < 6; s++) A[r].push(Ja.reduce((t, j) => t + j[r + 1] * j[s + 1], r === s ? .0012 : 0)); A[r].push(e[r]); }
    for (let r = 0; r < 6; r++) { for (let s = r + 1; s < 6; s++) { const f = A[s][r] / A[r][r]; for (let c2 = r; c2 < 7; c2++) A[s][c2] -= f * A[r][c2]; } } const y = Array(6); for (let r = 5; r >= 0; r--) { y[r] = A[r][6]; for (let s = r + 1; s < 6; s++) y[r] -= A[r][s] * y[s]; y[r] /= A[r][r]; }
    for (const j of Ja) { const lim = D[J[j[0]]].r; q[j[0]] = Math.max(lim[0], Math.min(lim[1], q[j[0]] + Math.max(-.4, Math.min(.4, y.reduce((t, v, r) => t + v * j[r + 1], 0))))); } }
  return {q, ep, er};
}
/* ---- props ---- */
const mat = (c, o) => new T.MeshStandardMaterial({color: c, roughness: .7, ...o}), TZ = .76, table = new T.Group(); W.add(table);
{ const t = new T.Mesh(new T.BoxGeometry(.5, .95, .03), mat('#c9b08e')); t.position.set(.52, 0, TZ - .015); table.add(t); for (const [x, y] of [[.31, .43], [.31, -.43], [.73, .43], [.73, -.43]]) { const l = new T.Mesh(new T.BoxGeometry(.035, .035, TZ - .03), mat('#8f7a5d')); l.position.set(x, y, (TZ - .03) / 2); table.add(l); } }
const floor = new T.Group(); W.add(floor); { const g = new T.GridHelper(12, 48, 0x8a93a5, 0x8a93a5); g.rotation.x = Math.PI / 2; g.material.transparent = true; g.material.opacity = .28; floor.add(g); }
const axes = s => { const g = new T.Group(); ['#e23b3b', '#27a84a', '#2f6df0'].forEach((c, i) => { const v = [0, 0, 0]; v[i] = 1; const o = new T.ArrowHelper(new T.Vector3(...v), new T.Vector3(), s, c, s * .28, s * .16); o.traverse(m => { if (m.material) { m.material.depthTest = false; m.material.transparent = true; m.renderOrder = 8; } }); g.add(o); }); return g; };
const line = (n, c, w) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); const l = new T.Line(g, new T.LineBasicMaterial({color: c, transparent: true, opacity: .95, depthTest: false})); l.renderOrder = 7; l.frustumCulled = false; W.add(l); l.visible = false; return Object.assign(l, {pts(a) { const p = g.attributes.position; a.slice(0, n).forEach((v, i) => p.setXYZ(i, v.x, v.y, v.z)); g.setDrawRange(0, Math.min(n, a.length)); p.needsUpdate = true; l.visible = a.length > 1; }}); };
const dots = (n, c, s) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3)); const l = new T.Points(g, new T.PointsMaterial({color: c, size: s, transparent: true, opacity: .8, depthTest: false})); l.renderOrder = 7; l.frustumCulled = false; l.visible = false; W.add(l); return Object.assign(l, {pts(a) { const p = g.attributes.position; a.forEach((v, i) => p.setXYZ(i, v.x, v.y, v.z)); g.setDrawRange(0, a.length); p.needsUpdate = true; l.visible = a.length > 0; }}); };
/* ---- camera and loop ---- */
let V = {az: .6, el: .12, s: 1.7, x: 0, y: 0, z: .7}, G2 = {...V}, dirty = 1, inset = 0; const hooks = [];
const aim = (v, now) => { G2 = {az: v[0], el: v[1], s: v[2], x: v[3] || 0, y: v[4] || 0, z: v[5] ?? .7}; if (now || calm) V = {...G2}; };
function size() { const w = box.clientWidth, h = box.clientHeight; ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.setSize(w, h, false); cam.aspect = w / h; const top = document.getElementById('chain').offsetHeight + 8, bot = document.getElementById('hud').offsetHeight + 8; inset = (top + bot) / h; cam.setViewOffset(w, h, 0, (bot - top) / 2, w, h); }
function render() { const d = V.s / 2 / Math.tan(Math.PI / 12) * Math.max(1, .8 / cam.aspect) / Math.max(.35, 1 - inset); cam.position.set(V.x + d * Math.cos(V.el) * Math.cos(V.az), V.z + d * Math.sin(V.el), -V.y - d * Math.cos(V.el) * Math.sin(V.az)); cam.lookAt(V.x, V.z, -V.y); ren.render(scene, cam); }
let last = 0; function step(dt, quiet) { const k = 1 - Math.exp(-dt * 5); for (const p in G2) V[p] += (G2[p] - V[p]) * k; hooks.forEach(h => h(dt)); if (!quiet) render(); }
function frame(t) { requestAnimationFrame(frame); const dt = Math.min(.05, (t - last) / 1000); last = t; if (ready && !document.hidden && !api.hold) step(dt); }
let dn = null; cv.addEventListener('pointerdown', e => { dn = {x: e.clientX, y: e.clientY, az: G2.az, el: G2.el, m: 0}; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (!dn) return; const dx = e.clientX - dn.x, dy = e.clientY - dn.y; if (Math.abs(dx) + Math.abs(dy) > 5) dn.m = 1; if (dn.m) { G2.az = V.az = dn.az - dx * .008; if (e.pointerType === 'mouse') G2.el = V.el = Math.max(-.2, Math.min(1.4, dn.el + dy * .006)); } });
cv.addEventListener('pointerup', e => { if (dn && !dn.m && api.onTap) { const b = cv.getBoundingClientRect(), r = new T.Raycaster(); r.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam); api.onTap(r); } dn = null; }); cv.addEventListener('pointercancel', () => dn = null);
const api = {T, W, J, IX, COL, part, DEF, TCP, TZ, R, D, fk, ik, tcp, pelvisZ, table, floor, axes, line, dots, aim, hooks, calm, step, size, limb, mat, get ready() { return ready; }, onTap: null, hold: false};
api.load = async msg => { const [n, r] = await Promise.all([fetch('/assets/g1/g1-nodes.json').then(r => r.json()), fetch('/assets/g1/g1-mesh.json')]), rd = r.body.getReader(), ch = []; let got = 0; for (;;) { const {done, value} = await rd.read(); if (done) break; ch.push(value); got += value.length; msg.textContent = `Loading the CAD model, ${(got / 1e6).toFixed(1)} of 2.8 MB`; }
  for (const d of n) { const q = new T.Quaternion(d.q[1], d.q[2], d.q[3], d.q[0]); D[id(d.n)] = {...d, p: d.p && id(d.p), B: m4().compose(new T.Vector3(...d.pos), q, new T.Vector3(1, 1, 1))}; }
  const G = {}; JSON.parse(await new Blob(ch).text()).forEach(r => G[r.n] = geo(r)); R.solid = make(n, G, false); R.ghost = make(n, G, true); R.ghost.top.visible = false; ready = true; msg.hidden = true; size(); };
new ResizeObserver(size).observe(box); size(); requestAnimationFrame(frame); return api;
})();
