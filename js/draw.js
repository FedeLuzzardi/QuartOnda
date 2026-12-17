// Disegni su canvas: pianta quotata, mappa di livello, direttività per frequenza.
import { level, polar } from './engine.js';
import { num } from './advice.js';
import { groupColor, bands } from './styles.js';
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const step = db => Math.max(0, Math.min(7, Math.floor(-db / 3)));
let FAM = 'sans-serif'; export const setFont = f => { FAM = f; };
const font = (px, w = 400) => `${w} ${px}px ${FAM}`;

export function planBounds(k, ctx) {
  const { m, p } = ctx, hw = Math.max(...k.boxes.map(b => Math.abs(b.x))) + m.w / 2;
  const top = Math.min(0, ...k.boxes.map(b => b.y - (b.rev ? 0 : m.d))), bot = Math.max(0, ...k.boxes.map(b => b.y + (b.rev ? m.d : 0)));
  return { hw: Math.max(hw, p.place === 'lati' ? hw : Math.min(p.stageW / 2, hw + 1)), top, bot };
}
/** Altezza consigliata per una larghezza W. */
export function planHeight(W, k, ctx, u = 1) { const b = planBounds(k, ctx), S = (W - 92 * u) / (2 * b.hw); return Math.round((b.bot - b.top) * S + 158 * u); }

export function drawPlan(g, W, H, k, ctx, T, u = 1) {
  const { m } = ctx, b = planBounds(k, ctx), S = (W - 92 * u) / (2 * b.hw);
  const ox = W / 2 + 14 * u, oy = 44 * u - b.top * S, X = x => ox + x * S, Y = y => oy + y * S;
  g.fillStyle = T.bg; g.fillRect(0, 0, W, H); g.lineJoin = 'round';
  // palco
  const pw = Math.min(ctx.p.stageW / 2, b.hw + 5); const sx0 = Math.max(0, X(-pw)), sx1 = Math.min(W, X(pw));
  g.fillStyle = T.stage; g.fillRect(sx0, 0, sx1 - sx0, Y(0));
  g.strokeStyle = T.ink; g.lineWidth = 3 * u; g.beginPath(); g.moveTo(sx0, Y(0)); g.lineTo(sx1, Y(0)); g.stroke();
  g.fillStyle = T.soft; g.font = font(12 * u); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText('Palco', sx0 + 8 * u, 18 * u);
  // asse
  g.setLineDash([9 * u, 4 * u, 2 * u, 4 * u]); g.lineWidth = u; g.strokeStyle = T.soft; g.beginPath(); g.moveTo(X(0), 8 * u); g.lineTo(X(0), Y(b.bot) + 34 * u); g.stroke(); g.setLineDash([]);
  // cabinet
  for (const s of k.boxes) {
    const w = m.w * S, d = m.d * S; g.save(); g.translate(X(s.x), Y(s.y)); g.rotate(-s.ang * Math.PI / 180 + (s.rev ? Math.PI : 0));
    const col = groupColor(k.groups[s.grp], k.groups, T); g.fillStyle = col.fill; g.strokeStyle = T.ink; g.lineWidth = 1.5 * u; g.beginPath(); g.rect(-w / 2, -d, w, d); g.fill(); g.stroke();
    g.lineWidth = 4 * u; g.beginPath(); g.moveTo(-w / 2, -2 * u); g.lineTo(w / 2, -2 * u); g.stroke(); g.restore();
    const a = s.ang * Math.PI / 180, dir = s.rev ? 1 : -1, cx = X(s.x) + dir * Math.sin(a) * d / 2, cy = Y(s.y) + dir * Math.cos(a) * d / 2, fs = Math.max(9 * u, Math.min(16 * u, w * .42, d * .62));
    g.fillStyle = groupColor(k.groups[s.grp], k.groups, T).text; g.font = font(fs, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${s.id}${k.groups[s.grp].name}`, cx, cy);
  }
  // quote
  const tick = (x, y, v) => { g.beginPath(); g.moveTo(x - 4 * u, y + 4 * u); g.lineTo(x + 4 * u, y - 4 * u); g.stroke(); };
  const label = (t, x, y, rot, size = 12) => { g.save(); g.translate(x, y); if (rot) g.rotate(-Math.PI / 2); g.font = font(size * u, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width; g.fillStyle = T.bg; g.fillRect(-w / 2 - 3 * u, -8 * u, w + 6 * u, 16 * u); g.fillStyle = T.ink; g.fillText(t, 0, 0); g.restore(); return g.measureText(t).width; };
  g.strokeStyle = T.ink; g.lineWidth = u;
  const row = k.boxes.filter(s => s.y > Math.max(...k.boxes.map(q => q.y)) - Math.max(k.sag, k.type === 'rev21' ? m.d : 0) - .01).map(s => s.x).sort((a, z) => a - z);
  const y1 = Y(b.bot) + 48 * u, y2 = y1 + 30 * u;
  if (row.length > 1) {
    const ds = row.slice(1).map((x, i) => x - row[i]); g.beginPath(); g.moveTo(X(row[0]), y1); g.lineTo(X(row.at(-1)), y1); g.stroke();
    row.forEach(x => { g.save(); g.strokeStyle = T.line; g.beginPath(); g.moveTo(X(x), Y(b.bot) + 8 * u); g.lineTo(X(x), y1 + 6 * u); g.stroke(); g.restore(); tick(X(x), y1); });
    let last = -1e9, prev = null; const tight = k.type === 'arcPhys' && Math.min(...ds) * S < 44 * u; if (tight) label(`passo ${num(k.s, 2)} tra i centri`, X(0), y1); else ds.forEach((d, i) => { const t = num(d, 2), x = X(row[i] + d / 2); g.font = font(12 * u, 700); const w = g.measureText(t).width + 8 * u; if (x - w / 2 < last || (w > d * S && t === prev)) return; label(t, x, y1); last = x + w / 2; prev = t; });
    const l = row[0] - m.w / 2, r = row.at(-1) + m.w / 2; g.beginPath(); g.moveTo(X(l), y2); g.lineTo(X(r), y2); g.stroke(); tick(X(l), y2); tick(X(r), y2); label(`${num(r - l, 2)} m in tutto`, X(0), y2);
  }
  const xs = X(-Math.max(...k.boxes.map(s => Math.abs(s.x))) - m.w / 2);
  const ys = [...new Set(k.boxes.filter(s => Math.abs(s.x) >= Math.max(...k.boxes.map(q => Math.abs(q.x))) - (k.type === 'rev21' ? 1.6 * m.w : .01)).map(s => +s.y.toFixed(3)))];
  if (k.sag) { ys.length = 0; ys.push(+k.y0.toFixed(3), +(k.y0 - k.sag).toFixed(3)); }
  const marks = [...new Set([0, ...ys])].sort((a, z) => a - z); let vx = xs - 22 * u;
  if (marks.length > 1) { g.beginPath(); g.moveTo(vx, Y(marks[0])); g.lineTo(vx, Y(marks.at(-1))); g.stroke();
    marks.forEach(y => { g.save(); g.strokeStyle = T.line; g.beginPath(); g.moveTo(vx - 6 * u, Y(y)); g.lineTo(xs - 3 * u, Y(y)); g.stroke(); g.restore(); tick(vx, Y(y)); });
    marks.slice(1).forEach((y, i) => { const d = y - marks[i]; if (d * S > 34 * u) label(num(d, 2), vx, Y(marks[i] + d / 2), true); else { g.font = font(11 * u, 700); g.textAlign = 'right'; g.textBaseline = 'middle'; const t = num(d, 2), tw = g.measureText(t).width, ty = Y(marks[i] + d / 2); g.fillStyle = T.bg; g.fillRect(vx - 11 * u - tw, ty - 7 * u, tw + 4 * u, 14 * u); g.fillStyle = T.ink; g.fillText(t, vx - 9 * u, ty); } }); }
  g.fillStyle = T.soft; g.font = font(12 * u); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('Pubblico. Quote in metri, ai centri delle griglie', W / 2, H - 12 * u);
}

export function mapView(W, ctx) { const { p } = ctx, hw = Math.max(p.stageW, p.audW) / 2 + 1.5, y0 = -p.stageD - 1, y1 = p.first + p.audD + 1, S = W / (2 * hw); return { hw, y0, y1, S, H: Math.round((y1 - y0) * S) }; }
export function drawMap(g, W, k, ctx, f, T, dpr = 1, pick = null) {
  const { p, c } = ctx, RGB = bands(T).map(hex), v = mapView(W, ctx), nx = 220, ny = Math.round(nx * v.H / W), im = new ImageData(nx, ny);
  let mx = -1e9; const at = (x, y) => level(k.boxes, x, y, f, c);
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 10; j++) mx = Math.max(mx, at(-p.audW / 2 + p.audW * i / 24, p.first + p.audD * j / 10));
  for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o += 4) { const q = RGB[step(at(-v.hw + (i + .5) / nx * 2 * v.hw, v.y0 + (j + .5) / ny * (v.y1 - v.y0)) - mx)]; im.data[o] = q[0]; im.data[o + 1] = q[1]; im.data[o + 2] = q[2]; im.data[o + 3] = 255; }
  const t = document.createElement('canvas'); t.width = nx; t.height = ny; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, W, v.H);
  const X = x => (x + v.hw) * v.S, Y = y => (y - v.y0) * v.S;
  const tag = (t, x, y) => { g.font = font(13, 600); const w = g.measureText(t).width; g.fillStyle = T.bg; g.beginPath(); g.roundRect(x, y, w + 14, 23, 6); g.fill(); g.fillStyle = T.ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, x + 7, y + 12); };
  const box = (x, y, w, h, t, dash) => { g.strokeStyle = T.bg; g.lineWidth = 4; g.strokeRect(X(x), Y(y), w * v.S, h * v.S); g.strokeStyle = T.ink; g.lineWidth = 1.5; g.setLineDash(dash); g.strokeRect(X(x), Y(y), w * v.S, h * v.S); g.setLineDash([]); tag(t, X(x) + 7, Y(y) + 7); };
  box(-p.stageW / 2, -p.stageD, p.stageW, p.stageD, 'Palco', []); box(-p.audW / 2, p.first, p.audW, p.audD, 'Pubblico', [6, 5]);
  for (const s of k.boxes) { const w = Math.max(ctx.m.w * v.S, 5), d = Math.max(ctx.m.d * v.S, 4); g.save(); g.translate(X(s.x), Y(s.y)); g.rotate(-s.ang * Math.PI / 180 + (s.rev ? Math.PI : 0)); g.fillStyle = s.pol < 0 ? T.ink : T.bg; g.strokeStyle = s.pol < 0 ? T.bg : T.ink; g.lineWidth = 1.3; g.fillRect(-w / 2, -d, w, d); g.strokeRect(-w / 2, -d, w, d); g.restore(); }
  if (pick) { const x = X(pick.x), y = Y(pick.y); g.strokeStyle = T.bg; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke(); g.strokeStyle = T.ink; g.lineWidth = 2.5; g.stroke(); tag(`${num(at(pick.x, pick.y) - mx)} dB`, Math.min(x + 13, W - 84), Math.max(y - 28, 2)); }
  return mx;
}
export const SONO = { f0: 25, f1: 160 };
export function drawSono(g, W, H, k, ctx, f, T) {
  const RGB = bands(T).map(hex), L = 40, B = 44, w = W - L - 8, h = H - B - 8, { f0, f1 } = SONO, ny = 48; g.fillStyle = T.bg; g.fillRect(0, 0, W, H);
  const im = new ImageData(73, ny), dist = Math.max(40, 3 * ctx.p.stageW);
  for (let j = 0; j < ny; j++) { const q = polar(k.boxes, f1 * (f0 / f1) ** ((j + .5) / ny), ctx.c, dist), mx = Math.max(...q.map(a => a.db)); q.forEach((a, i) => { const r = RGB[step(a.db - mx)], o = (j * 73 + i) * 4; im.data.set([...r, 255], o); }); }
  const t = document.createElement('canvas'); t.width = 73; t.height = ny; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(t, L, 8, w, h);
  const Y = q => 8 + h * Math.log(f1 / q) / Math.log(f1 / f0); g.font = font(12); g.fillStyle = T.ink; g.textBaseline = 'middle'; g.textAlign = 'right';
  [31.5, 40, 50, 63, 80, 100, 125].forEach(q => { g.fillText(String(q).replace('.', ','), L - 5, Y(q)); });
  g.textAlign = 'center'; [-180, -90, 0, 90, 180].forEach(a => { const x = L + w * (a + 180) / 360; g.fillText(`${num(a, 0)}°`, Math.min(Math.max(x, L + 14), W - 22), H - B + 8); });
  g.fillStyle = T.soft; g.fillText('0° pubblico, ±180° palco', L + w / 2, H - 10);
  const ln = (q, c1, d) => { g.setLineDash(d); g.strokeStyle = T.bg; g.lineWidth = 5; g.beginPath(); g.moveTo(L, Y(q)); g.lineTo(L + w, Y(q)); g.stroke(); g.strokeStyle = c1; g.lineWidth = 2; g.stroke(); g.setLineDash([]); };
  ln(ctx.p.fc, T.ink, [6, 5]); ln(f, T.ink, []);
}

/* ---------- disposizione animata in SVG ---------- */
const NS = 'http://www.w3.org/2000/svg', el = (t, a = {}, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e; };
/** Inquadratura: abbastanza stretta da leggere i sub, abbastanza larga da capire dove sono. */
export function frame(W, H, k, ctx) {
  const b = planBounds(k, ctx), { m, p } = ctx, half = Math.max(...k.boxes.map(s => Math.abs(s.x))) + m.w / 2, top = Math.min(b.top, 0), bot = Math.max(b.bot, 0);
  const S = Math.min((W - 128) / (2 * half), (H - 178) / Math.max(bot - top, .8), 92); return { S, half, X: x => W / 2 + x * S, Y: y => 52 + ((H - 178) - (bot - top) * S) / 2 + (y - top) * S, top, bot };
}
/** Disegna o aggiorna l'SVG. I sub già presenti si spostano, così si vede cosa cambia tra due proposte. */
export function drawHero(svg, W, H, k, ctx, T) {
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.style.height = H + 'px'; const { m, p } = ctx, f = frame(W, H, k, ctx), { X, Y, S } = f;
  let L = svg._l; if (!L) { L = svg._l = { bg: el('g', {}, svg), dim: el('g', { class: 'dim' }, svg), subs: el('g', { class: 'subs' }, svg), list: [] }; }
  const sx = Math.max(-2, X(-p.stageW / 2)), ex = Math.min(W + 2, X(p.stageW / 2)), y0 = Y(0); L.bg.replaceChildren(); L.dim.replaceChildren();
  el('rect', { x: sx, y: -2, width: ex - sx, height: y0 + 2, class: 'stage' }, L.bg); el('line', { x1: sx, x2: ex, y1: y0, y2: y0, class: 'edge' }, L.bg);
  const txt = (t, x, y, c = '', a = 'middle', p2 = L.dim) => { const e = el('text', { x, y, 'text-anchor': a, class: c }, p2); e.textContent = t; return e; };
  txt('Palco', W / 2, 26, 'place', 'middle', L.bg); txt('Pubblico', W / 2, H - 16, 'place', 'middle', L.bg);
  while (L.list.length < k.boxes.length) { const g = el('g', { class: 'sub' }, L.subs), r = el('g', {}, g), q = el('g', {}, r); L.list.push({ g, r, box: el('rect', { class: 'cab' }, q), gr: el('rect', { class: 'grille' }, q), t: el('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g) }); }
  while (L.list.length > k.boxes.length) L.list.pop().g.remove();
  const w = m.w * S, d = m.d * S;
  k.boxes.forEach((s, i) => { const n = L.list[i], a = -s.ang + (s.rev ? 180 : 0), dir = s.rev ? 1 : -1, rad = s.ang * Math.PI / 180, c = groupColor(k.groups[s.grp], k.groups, T);
    n.g.style.transform = `translate(${X(s.x)}px,${Y(s.y)}px)`; n.r.style.transform = `rotate(${a}deg)`; const set = (e, o) => { for (const z in o) e.setAttribute(z, o[z]); };
    set(n.box, { x: -w / 2 + .75, y: -d + .75, width: w - 1.5, height: d - 1.5, fill: c.fill }); set(n.gr, { x: -w / 2 + .75, y: -Math.max(3, d * .1), width: w - 1.5, height: Math.max(3, d * .1) });
    n.t.textContent = k.groups[s.grp].name; n.t.style.transform = `translate(${dir * Math.sin(rad) * d * .55}px,${dir * Math.cos(rad) * d * .55}px)`; set(n.t, { fill: c.text, 'font-size': Math.max(11, Math.min(22, w * .42, d * .62)) }); });
  // quote essenziali: passo, distanza tra le file, ingombro, distanza dal palco
  const dim = (x1, y1, x2, y2) => { el('line', { x1, y1, x2, y2 }, L.dim); const v = x1 === x2; for (const [x, y] of [[x1, y1], [x2, y2]]) el('line', v ? { x1: x - 5, x2: x + 5, y1: y, y2: y } : { x1: x, x2: x, y1: y - 5, y2: y + 5 }, L.dim); };
  const row = k.boxes.filter(s => s.row === 0 || k.type === 'rev21').sort((a, b) => a.x - b.x), yb = Y(f.bot) + 24;
  if (row.length > 1) { const a = row[0], b = row.at(-1); let i = Math.floor((row.length - 1) / 2); if (k.type.startsWith('lr')) i = row.length / 2 - 1; const q = row[i], z = row[i + 1];
    dim(X(q.x), yb, X(z.x), yb); txt(`${num(k.type === 'arcPhys' ? k.s : z.x - q.x, 2)} m`, (X(q.x) + X(z.x)) / 2, yb + 20, 'num');
    if (row.length > 2 && !k.type.startsWith('lr')) { const yt = yb + 44; dim(X(a.x) - w / 2, yt, X(b.x) + w / 2, yt); txt(`${num(b.x - a.x + m.w, 2)} m in tutto`, W / 2, yt + 20, 'num'); } }
  const xl = X(-f.half) - 16, marks = [...new Set((k.sag ? [0, k.y0 - k.sag, k.y0] : [0, ...k.boxes.map(s => s.y)]).map(v => +v.toFixed(3)))].sort((a, b) => a - b).filter((v, i, A) => !i || v - A[i - 1] > .12);
  marks.slice(1).forEach((y, i) => { const a = Y(marks[i]), b = Y(y); dim(xl, a, xl, b); txt(num(y - marks[i], 2), xl - 9, (a + b) / 2 + 5, 'num', 'end'); });
}
/** Miniatura di una proposta. */
export function thumb(k, ctx, T, W = 104, H = 58) {
  const { m, p } = ctx, half = Math.max(2.6, 1.25 * Math.max(...k.boxes.map(s => Math.abs(s.x) + m.w / 2))), top = Math.min(0, ...k.boxes.map(s => s.y - m.d)), bot = Math.max(.1, ...k.boxes.map(s => s.y + (s.rev ? m.d : 0))), S = Math.min((W - 6) / (2 * half), (H - 14) / Math.max(1.2, bot - top)), y0 = 8 + ((H - 14) - (bot - top) * S) / 2 - top * S;
  return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><line x1="${Math.max(0, W / 2 - p.stageW / 2 * S)}" x2="${Math.min(W, W / 2 + p.stageW / 2 * S)}" y1="${y0}" y2="${y0}" class="edge"/>${k.boxes.map(s => `<rect x="${-m.w * S / 2 + .4}" y="${-m.d * S + .4}" width="${Math.max(2, m.w * S - .8)}" height="${Math.max(2, m.d * S - .8)}" rx=".8" fill="${s.pol < 0 ? T.ink : T.accent}" transform="translate(${W / 2 + s.x * S} ${y0 + s.y * S}) rotate(${-s.ang + (s.rev ? 180 : 0)})"/>`).join('')}</svg>`;
}
