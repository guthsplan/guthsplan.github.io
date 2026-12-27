/* One persistent single-robot diagram. A state lists boxes, wires and stage captions; boxes glide between states. */
const Stage = (() => {
const $ = i => document.getElementById(i), box = $('view'), W = $('wires'), S = $('scene'), NS = 'http://www.w3.org/2000/svg', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mk = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p && p.append(e); return e; };
/* home slots: x as a fraction of width, row 0-4 above the robots, w as a fraction of width */
const X0 = .62, HOME = {inp: [X0, 0, .42], wri: [X0, 1, .42], msg: [X0, 2, .46], bod: [X0, 3, .42], mA: [.45, 2, .3], mB: [.81, 2, .3], up: [.45, 3, .3], low: [.81, 3, .3], aux: [.86, 1, .24], aux2: [.86, 3, .24]};
const COL = {go: 'var(--acc)', force: 'var(--red)', share: 'var(--amb)', train: 'var(--blu)'};
/* sprite: 12 lifting poses, hand position in each cell as fractions of a 1.0 x 1.4 m cell */
const WALKN = 20, HAND = [[.6681,.5408],[.6666,.5188],[.665,.498],[.6634,.4785],[.6618,.4604],[.6602,.4436],[.6586,.4284],[.657,.4147],[.6554,.4026],[.6537,.3922],[.6521,.3834],[.6505,.3764]];
const nodes = {}; let st = null, stage = 0, clock = 0, playing = !calm, training = false, wires = [], geo = {};
for (const id in HOME) { const e = document.createElement('button'); e.className = 'n gone'; e.innerHTML = '<b></b><small></small>'; e.tabIndex = -1; $('nodes').append(e); nodes[id] = {e, id, c: null, to: null}; e.onclick = () => { const d = nodes[id].d; if (d && d[2]) { hold = id; say(d[0], d[2]); } }; }
let hold = null;
const g = mk('g', {}, S), prop = mk('g', {}, S), floor = mk('line', {stroke: 'var(--mute)', 'stroke-opacity': .6, 'stroke-width': 2, 'stroke-dasharray': '14 8'}, g), dotsG = mk('g', {}, S), spr = {};
for (const [k, f, n] of [['lift', '/assets/g1/g1-lift.webp', 12], ['walk', '/assets/g1/g1-walk.webp', WALKN]]) { const v = mk('svg', {viewBox: '0 0 300 420', overflow: 'hidden'}, S), i = mk('image', {href: f, width: 300 * n, height: 420}, v); spr[k] = {v, i, a: 0}; }
const boxR = mk('rect', {rx: 5, fill: '#b98a5a'}, S), note = mk('text', {'text-anchor': 'middle', 'font-size': 14, 'font-weight': 600, fill: 'var(--red)'}, S);
function layout() {
  const w = box.clientWidth, h = box.clientHeight, small = h < 560, top = small ? 54 : 84, sh = Math.min(h * (small ? .36 : .36), w * .62), foot = small ? 16 : 52, area = h - sh - foot - top, bh = small ? Math.min(36, area / 4 - 8) : Math.min(64, area / 4 - 16);
  geo = {w, h, small, top, sh, foot, area, bh, px: sh / 1.46, fy: h - foot, rx: w * (small ? .42 : .52)};
  W.setAttribute('viewBox', `0 0 ${w} ${h}`); S.setAttribute('viewBox', `0 0 ${w} ${h}`); if (st) { aim(true); drawProp(); }
}
const row = r => geo.top + geo.bh / 2 + 4 + r * (geo.area - geo.bh - 16) / 3;
function aim(now) { for (const id in nodes) { const n = nodes[id], d = n.d; if (!d) continue; const p = d[3] || {}, H = HOME[id]; n.to = [((geo.small ? ((p.x ?? H[0]) - X0) * 1.32 + .5 : p.x ?? H[0])) * geo.w, row(p.r ?? H[1]), (p.w ?? H[2]) * geo.w * (geo.small ? 1.15 : 1)]; if (now || !n.c) n.c = [...n.to]; } dirty = 1; }
function say(t, s) { $('ct').textContent = t; $('cs').textContent = s || ''; }
function show(s, keep) {
  st = s; hold = null; const v = training && s.train ? {...s, ...s.train} : s; if (!keep) { stage = 0; clock = 0; }
  for (const id in nodes) { const n = nodes[id], d = v.n[id]; const was = n.d; n.d = d || n.d; n.e.classList.toggle('gone', !d); n.on = !!d; n.e.tabIndex = d ? 0 : -1; if (d) { n.e.firstChild.textContent = d[0]; n.e.lastChild.textContent = d[1] || ''; n.e.classList.toggle('new', !!(d[3] || {}).hi); n.e.classList.toggle('dim', !!(d[3] || {}).dim); if (!was) n.c = null; } }
  aim(); W.textContent = ''; wires = v.w.map(([a, b, k, kind = 'go', o = {}]) => { const p = mk('path', {class: kind === 'train' ? 'tr' : '', style: `--k:${COL[kind]}`}, W), dots = Array.from({length: o.d || 3}).map(() => mk('circle', {r: 4.5, style: `--k:${COL[kind]}`}, W)); return {a, b, k, p, dots, o}; });
  caps = v.c; mode = v.scene || 'walk'; drawProp(); $('tt').hidden = !s.train; $('tt').setAttribute('aria-pressed', training && !!s.train); cap(); if (calm) snap(); dirty = 1;
}
let caps = [], mode = 'walk', dirty = 1;
function drawProp() { prop.textContent = ''; dotsG.textContent = ''; const p = geo.px, x = geo.rx, y = geo.fy, R = (a, b, w, h) => mk('rect', {x: x + a * p, y: y - b * p, width: w * p, height: h * p, fill: 'color-mix(in srgb, var(--mute) 34%, var(--pane))'}, prop);
  if (mode === 'stairs') { [.12, .24, .36].forEach((h, i) => R(.3 + i * .24, h, i === 2 ? .5 : .24, h)); [[.42, .15], [.66, .27], [.9, .39]].forEach(d => mk('circle', {cx: x + d[0] * p, cy: y - d[1] * p, r: 6, fill: 'var(--acc)'}, dotsG)); }
  if (mode === 'wall') R(.36, 1.25, .07, 1.25); if (mode === 'table') { R(.36, .62, .6, .05); R(.42, .57, .05, .57); R(.86, .57, .05, .57); } if (mode === 'box') mk('path', {d: `M${x + .33 * p},${y - .72 * p}q${.32 * p},${-.42 * p} ${.62 * p},${.02 * p}`, fill: 'none', stroke: 'var(--acc)', 'stroke-width': 2.5, 'stroke-dasharray': '5 6'}, dotsG); }
function cap() { if (hold) return; const c = caps[stage] || ['']; say((caps.length > 1 ? `${stage + 1}. ` : '') + c[0], c[1]); }
function port(id, other, side) { // edge point of a box, or a hand / the table for scene ids
  if (geo.pt[id]) return {x: geo.pt[id][0], y: geo.pt[id][1], s: 1}; const n = nodes[id], o = geo.pt[other] ? {c: geo.pt[other]} : nodes[other], [x, y, w] = n.c; if (side) return {x: x + w / 2, y}; const dx = o.c[0] - x, dy = o.c[1] - y, h = geo.bh / 2;
  if (Math.abs(dy) < geo.bh * .8) return {x: x + Math.sign(dx) * w / 2, y, hz: 1}; const lim = w * .32; return {x: x + Math.max(-lim, Math.min(lim, dx * (geo.pt[other] ? 1 : .35))), y: y + Math.sign(dy) * h};
}
function draw(dt) {
  const k = calm ? 1 : 1 - Math.exp(-dt * 7);
  for (const id in nodes) { const n = nodes[id]; if (!n.to) continue; if (!n.c) n.c = [...n.to]; for (let i = 0; i < 3; i++) n.c[i] += (n.to[i] - n.c[i]) * k; const [x, y, w] = n.c; n.e.style.width = w + 'px'; n.e.style.height = geo.bh + 'px'; n.e.style.transform = `translate(${x - w / 2}px,${y - geo.bh / 2}px)`; }
  /* robot: walking cycle, or lifting poses for tasks done standing */
  const p = geo.px, x = geo.rx, y0 = geo.fy, wk = mode === 'walk' || mode === 'ball', pl = (1 - Math.cos(clock / 5 * 2 * Math.PI)) / 2, lf = {box: .15 + .85 * pl, table: .9, wall: 1, stairs: 1}[mode] ?? 1, fr = wk ? Math.floor(clock / 1.7 * WALKN) % WALKN : Math.round((calm ? 1 : lf) * 11);
  for (const q of ['lift', 'walk']) { const r = spr[q], on = (q === 'walk') === wk, off = q === 'walk' ? .48 : .38; r.a += ((on ? 1 : 0) - r.a) * k; r.v.setAttribute('x', x - off * p); r.v.setAttribute('y', y0 - 1.37 * p); r.v.setAttribute('width', p); r.v.setAttribute('height', 1.4 * p); r.v.setAttribute('opacity', r.a); if (on) r.i.setAttribute('x', -300 * fr); }
  floor.setAttribute('x1', geo.small ? 14 : 150); floor.setAttribute('x2', geo.w - 14); floor.setAttribute('y1', y0); floor.setAttribute('y2', y0); floor.setAttribute('stroke-dashoffset', wk ? clock * p * .5 : 0);
  const hd = HAND[wk ? 11 : fr], hx = x + (hd[0] - .38) * p, hy = y0 - 1.37 * p + hd[1] * 1.4 * p; for (const [t, v] of Object.entries({x: hx + .02 * p, y: hy - .16 * p, width: .26 * p, height: .22 * p, opacity: mode === 'box' ? 1 : 0})) boxR.setAttribute(t, v);
  note.textContent = mode === 'wall' ? 'how hard?' : ''; note.setAttribute('x', x + (geo.small ? .74 : .62) * p); note.setAttribute('y', hy + 5);
  geo.pt = {bot: [x + .1 * p, y0 - 1.0 * p], hand: [x + (wk ? .2 : .26) * p, wk ? y0 - .72 * p : hy], leg: [x + .1 * p, y0 - .42 * p], wall: [x + .36 * p, hy], eye: [x + .08 * p, y0 - 1.24 * p]};
  /* wires */
  const hot = new Set();
  for (const w of wires) { const a = port(w.a, w.b, w.o.bend), b = port(w.b, w.a, w.o.bend), on = w.k === stage || caps.length < 2; let c1, c2; const bend = w.o.bend || 0;
    if (bend) { const ox = Math.max(a.x, b.x) + bend * geo.w; c1 = [ox, a.y]; c2 = [ox, b.y]; }
    else if (a.hz || b.hz) { const mx = (a.x + b.x) / 2; c1 = [mx, a.y]; c2 = [mx, b.y]; } else { const my = (a.y + b.y) / 2; c1 = [a.x, my]; c2 = [b.x, my]; }
    w.p.setAttribute('d', `M${a.x},${a.y}C${c1},${c2},${b.x},${b.y}`); w.p.classList.toggle('off', !on); if (on) { hot.add(w.b); hot.add(w.a); }
    w.dots.forEach((d, i) => { const u = calm ? (i + 1) / (w.dots.length + 1) : (clock * .55 + i / w.dots.length) % 1, v = 1 - u; d.setAttribute('cx', v * v * v * a.x + 3 * v * v * u * c1[0] + 3 * v * u * u * c2[0] + u * u * u * b.x); d.setAttribute('cy', v * v * v * a.y + 3 * v * v * u * c1[1] + 3 * v * u * u * c2[1] + u * u * u * b.y); d.setAttribute('opacity', on ? 1 : 0); }); }
  for (const id in nodes) nodes[id].e.classList.toggle('hot', caps.length > 1 && hot.has(id));
}
let last = 0, dwell = 0;
function step(n) { stage = (n + caps.length) % caps.length; dwell = 0; hold = null; cap(); }
function tick(dt) { if (playing) { clock += dt; dwell += dt; if (caps.length > 1 && dwell > 3.2 && !hold) step(stage + 1); } draw(dt); }
function frame(now) { const dt = Math.min(.05, (now - last) / 1000); last = now; if (st && !document.hidden) tick(dt); requestAnimationFrame(frame); }
function snap() { if (st) { for (const id in nodes) if (nodes[id].to) nodes[id].c = [...nodes[id].to]; for (const q in spr) spr[q].a = (q === 'walk') === (mode === 'walk') ? 1 : 0; draw(.05); } }
const label = () => $('pp').textContent = playing ? 'Pause' : 'Play'; label();
$('pp').onclick = () => { playing = !playing; label(); }; $('nx').onclick = () => { playing = false; label(); step(stage + 1); if (calm) snap(); };
$('tt').onclick = () => { training = !training; show(st); };
geo.pt = {bot: [0, 0]}; const ro = new ResizeObserver(() => { layout(); if (st) draw(.05); }); ro.observe(box); layout(); requestAnimationFrame(frame);
return {show: s => { training = false; dwell = 0; show(s); }, redraw: () => { clock = 0; if (calm) snap(); }, snap, step, calm};
})();
