/* One persistent two-robot diagram. A state lists boxes, wires and stage captions; boxes glide between states. */
const Stage = (() => {
const $ = i => document.getElementById(i), box = $('view'), W = $('wires'), S = $('scene'), NS = 'http://www.w3.org/2000/svg', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mk = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p && p.append(e); return e; };
/* home slots: x as a fraction of width, row 0-4 above the robots, w as a fraction of width */
const HOME = {goal: [.5, 0, .34], eyeA: [.19, 1, .3], eyeB: [.81, 1, .3], planA: [.19, 2, .3], planB: [.81, 2, .3], bodyA: [.19, 3, .3], bodyB: [.81, 3, .3], partA: [.19, 2.5, .3], partB: [.81, 2.5, .3], m1: [.5, 1, .26], m2: [.5, 2, .26], m3: [.5, 3, .26]};
const COL = {go: 'var(--acc)', force: 'var(--red)', share: 'var(--amb)', train: 'var(--blu)'};
/* sprite: 12 lifting poses, hand position in each cell as fractions of a 1.0 x 1.4 m cell */
const HAND = [[.6681,.5408],[.6666,.5188],[.665,.498],[.6634,.4785],[.6618,.4604],[.6602,.4436],[.6586,.4284],[.657,.4147],[.6554,.4026],[.6537,.3922],[.6521,.3834],[.6505,.3764]], TRAVEL = .23, LEN = 1.2;
const nodes = {}; let st = null, stage = 0, clock = 0, playing = !calm, training = false, wires = [], lift = {A: 0, B: 0}, sceneFn = null, geo = {};
for (const id in HOME) { const e = document.createElement('button'); e.className = 'n gone'; e.innerHTML = '<b></b><small></small>'; e.tabIndex = -1; $('nodes').append(e); nodes[id] = {e, id, c: null, to: null}; e.onclick = () => { const d = nodes[id].d; if (d && d[2]) { hold = id; say(d[0], d[2]); } }; }
let hold = null;
const g = mk('g', {}, S), floor = mk('line', {stroke: 'var(--mute)', 'stroke-opacity': .5}, g), rob = {}, board = mk('g', {}, S), plank = mk('rect', {rx: 5, fill: '#b98a5a'}, board), edge = mk('rect', {rx: 3, fill: '#8f6638'}, board), tag = {};
for (const k of ['A', 'B']) { const o = mk('g', {}, S), s = mk('svg', {viewBox: '0 0 300 420', overflow: 'hidden'}, o), i = mk('image', {href: '/assets/g1/g1-lift.webp', width: 3600, height: 420}, s); rob[k] = {o, s, i, a: 1}; tag[k] = mk('text', {'text-anchor': 'middle', 'font-size': 14, 'font-weight': 600, fill: 'var(--mute)'}, S); tag[k].textContent = 'Robot ' + k; }
const tilt = mk('text', {'text-anchor': 'middle', 'font-size': 15, 'font-weight': 600}, S);
function layout() {
  const w = box.clientWidth, h = box.clientHeight, small = h < 560, top = small ? 54 : 84, sh = Math.min(h * (small ? .36 : .36), w * .62), foot = small ? 16 : 52, area = h - sh - foot - top, bh = small ? Math.min(36, area / 4 - 8) : Math.min(64, area / 4 - 16);
  geo = {w, h, small, top, sh, foot, area, bh, px: sh / 1.46, fy: h - foot};
  W.setAttribute('viewBox', `0 0 ${w} ${h}`); S.setAttribute('viewBox', `0 0 ${w} ${h}`); if (st) aim(true);
}
const row = r => geo.top + geo.bh / 2 + 4 + r * (geo.area - geo.bh - 16) / 3;
function aim(now) { for (const id in nodes) { const n = nodes[id], d = n.d; if (!d) continue; const p = d[3] || {}, H = HOME[id]; n.to = [(p.x ?? H[0]) * geo.w, row(p.r ?? H[1]), (p.w ?? H[2]) * geo.w]; if (now || !n.c) n.c = [...n.to]; } dirty = 1; }
function say(t, s) { $('ct').textContent = t; $('cs').textContent = s || ''; }
function show(s, keep) {
  st = s; hold = null; const v = training && s.train ? {...s, ...s.train} : s; if (!keep) { stage = 0; clock = 0; }
  for (const id in nodes) { const n = nodes[id], d = v.n[id]; const was = n.d; n.d = d || n.d; n.e.classList.toggle('gone', !d); n.on = !!d; n.e.tabIndex = d ? 0 : -1; if (d) { n.e.firstChild.textContent = d[0]; n.e.lastChild.textContent = d[1] || ''; n.e.classList.toggle('new', !!(d[3] || {}).hi); n.e.classList.toggle('dim', !!(d[3] || {}).dim); if (!was) n.c = null; } }
  aim(); W.textContent = ''; wires = v.w.map(([a, b, k, kind = 'go', o = {}]) => { const p = mk('path', {class: kind === 'train' ? 'tr' : '', style: `--k:${COL[kind]}`}, W), dots = [0, 1, 2].map(() => mk('circle', {r: 4.5, style: `--k:${COL[kind]}`}, W)); return {a, b, k, p, dots, o}; });
  caps = v.c; for (const k of ['A', 'B']) rob[k].to = (v.bots || 'AB').includes(k) ? 1 : 0; load = v.load || 'table'; sceneFn = v.scene || null; $('tt').hidden = !s.train; $('tt').setAttribute('aria-pressed', training && !!s.train); cap(); if (calm) snap(); dirty = 1;
}
let caps = [], load = 'table', dirty = 1;
function cap() { if (hold) return; const c = caps[stage] || ['']; say((caps.length > 1 ? `${stage + 1}. ` : '') + c[0], c[1]); }
function port(id, other) { // edge point of a box, or a hand / the table for scene ids
  if (geo.pt[id]) return {x: geo.pt[id][0], y: geo.pt[id][1], s: 1}; const n = nodes[id], o = geo.pt[other] ? {c: geo.pt[other]} : nodes[other], [x, y, w] = n.c, dx = o.c[0] - x, dy = o.c[1] - y, h = geo.bh / 2;
  if (Math.abs(dy) < geo.bh * .8) return {x: x + Math.sign(dx) * w / 2, y, hz: 1}; const lim = w * .32; return {x: x + Math.max(-lim, Math.min(lim, dx * (geo.pt[other] ? 1 : .35))), y: y + Math.sign(dy) * h};
}
function draw(dt) {
  const k = calm ? 1 : 1 - Math.exp(-dt * 7);
  for (const id in nodes) { const n = nodes[id]; if (!n.to) continue; if (!n.c) n.c = [...n.to]; for (let i = 0; i < 3; i++) n.c[i] += (n.to[i] - n.c[i]) * k; const [x, y, w] = n.c; n.e.style.width = w + 'px'; n.e.style.height = geo.bh + 'px'; n.e.style.transform = `translate(${x - w / 2}px,${y - geo.bh / 2}px)`; }
  /* robots and table */
  const t = clock, pulse = (1 - Math.cos(Math.min(1, (t % 6) / 6) * 2 * Math.PI)) / 2, L = sceneFn ? sceneFn(t) : {A: .35 + .5 * pulse, B: .35 + .5 * pulse}; if (calm && !sceneFn) L.A = L.B = .7;
  const px = geo.px, cx = geo.w / 2, half = (LEN / 2 + .27) * px, hs = {};
  for (const s of ['A', 'B']) { const r = rob[s]; r.a += ((r.to ?? 1) - r.a) * k; const f = Math.max(0, Math.min(1, L[s])) * 11, i = Math.round(f), j = Math.floor(f), q = f - j, a = HAND[j], b = HAND[Math.min(11, j + 1)], hx = a[0] + (b[0] - a[0]) * q, hy = a[1] + (b[1] - a[1]) * q, sx = s === 'A' ? cx - half : cx + half, m = s === 'A' ? 1 : -1;
    r.i.setAttribute('x', -300 * i); r.s.setAttribute('width', px); r.s.setAttribute('height', 1.4 * px); r.s.setAttribute('x', -.4 * px); r.o.setAttribute('transform', `translate(${sx},${geo.fy - 1.37 * px}) scale(${m},1)`); r.o.setAttribute('opacity', r.a); hs[s] = [sx + m * (hx - .4) * px, geo.fy - 1.37 * px + hy * 1.4 * px]; tag[s].setAttribute('x', sx - m * .02 * px); tag[s].setAttribute('y', geo.fy + 15); tag[s].setAttribute('opacity', geo.small ? 0 : r.a); }
  floor.setAttribute('x1', 14); floor.setAttribute('x2', geo.w - 14); floor.setAttribute('y1', geo.fy); floor.setAttribute('y2', geo.fy);
  let A = hs.A, B = load === 'box' ? [A[0] + .34 * px, A[1]] : hs.B; const len = Math.hypot(B[0] - A[0], B[1] - A[1]), ang = Math.atan2(B[1] - A[1], B[0] - A[0]), th = (load === 'box' ? .2 : .055) * px; board.setAttribute('transform', `translate(${A[0]},${A[1]}) rotate(${ang * 57.2958})`); board.setAttribute('opacity', load === 'none' ? 0 : 1);
  for (const [e, y, h] of [[plank, -th * .7, th], [edge, th * .3 - 3, 3]]) { e.setAttribute('x', -6); e.setAttribute('width', len + 12); e.setAttribute('y', y); e.setAttribute('height', h); }
  const deg = Math.abs(ang * 57.2958); tilt.setAttribute('x', cx); tilt.setAttribute('y', Math.min(A[1], B[1]) - (geo.small ? 12 : 24)); tilt.textContent = sceneFn ? deg.toFixed(0) + '° tilt' : ''; tilt.setAttribute('fill', deg > 5 ? 'var(--red)' : 'var(--mute)');
  geo.pt = {handA: A, handB: hs.B, obj: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - th], botA: [cx - half - .08 * px, geo.fy - (.62 + .5 * L.A * .3 + .32) * px], botB: [cx + half + .08 * px, geo.fy - (.62 + .5 * L.B * .3 + .32) * px], boardL: [A[0] + len * .1, A[1] + 12], boardR: [B[0] - len * .1, B[1] + 12]};
  /* wires */
  const hot = new Set();
  for (const w of wires) { const a = port(w.a, w.b), b = port(w.b, w.a), on = w.k === stage || caps.length < 2; let c1, c2; const bend = w.o.bend || 0;
    if (bend) { const mx = (a.x + b.x) / 2, my = Math.max(a.y, b.y) + bend * geo.px; c1 = [a.x + (mx - a.x) * .3, my]; c2 = [b.x + (mx - b.x) * .3, my]; }
    else if (a.hz || b.hz) { const mx = (a.x + b.x) / 2; c1 = [mx, a.y]; c2 = [mx, b.y]; } else { const my = (a.y + b.y) / 2; c1 = [a.x, my]; c2 = [b.x, my]; }
    w.p.setAttribute('d', `M${a.x},${a.y}C${c1},${c2},${b.x},${b.y}`); w.p.classList.toggle('off', !on); if (on) { hot.add(w.b); hot.add(w.a); }
    w.dots.forEach((d, i) => { const u = calm ? (i + 1) / 4 : (clock * .55 + i / 3) % 1, v = 1 - u; d.setAttribute('cx', v * v * v * a.x + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u * u * u * b.x); d.setAttribute('cy', v * v * v * a.y + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u * u * u * b.y); d.setAttribute('opacity', on ? 1 : 0); }); }
  for (const id in nodes) nodes[id].e.classList.toggle('hot', caps.length > 1 && hot.has(id));
}
let last = 0, dwell = 0;
function step(n) { stage = (n + caps.length) % caps.length; dwell = 0; hold = null; cap(); }
function tick(dt) { if (playing) { clock += dt; dwell += dt; if (caps.length > 1 && dwell > 3.2 && !hold) step(stage + 1); } draw(dt); }
function frame(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; if (st && !document.hidden) tick(dt); requestAnimationFrame(frame); }
function snap() { if (st) { for (const id in nodes) if (nodes[id].to) nodes[id].c = [...nodes[id].to]; for (const s of ['A', 'B']) rob[s].a = rob[s].to; draw(.05); } }
const label = () => $('pp').textContent = playing ? 'Pause' : 'Play'; label();
$('pp').onclick = () => { playing = !playing; label(); }; $('nx').onclick = () => { playing = false; label(); step(stage + 1); if (calm) snap(); };
$('tt').onclick = () => { training = !training; show(st); };
geo.pt = {handA: [0, 0]}; const ro = new ResizeObserver(() => { layout(); if (st) draw(.05); }); ro.observe(box); layout(); requestAnimationFrame(frame);
return {show: s => { training = false; dwell = 0; show(s); }, redraw: () => { clock = 0; if (calm) snap(); }, snap, step, TRAVEL, LEN, calm};
})();
