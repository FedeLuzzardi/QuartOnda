// Disegni su canvas: pianta quotata, mappa di livello, direttività per frequenza.
import { level, polar } from './engine.js';
import { num } from './advice.js';
export const RAMP = ['#FFDA2B', '#E6C243', '#C5A953', '#A2915E', '#80796A', '#5F6473', '#404E72', '#213565', '#0C1A45'];
export const TAPE = ['#FFD21F', '#5B8DEF', '#FF6B5E', '#3DBB78', '#FF9F3D', '#B58AF2', '#2FC0CC', '#D8DBE8', '#E67FB8', '#A9C24A', '#8FA3C7', '#D6A57A'];
export const tape = i => TAPE[(i - 1) % TAPE.length];
export const THEMES = {
  sole: { ink: '#0E1B4D', soft: '#48547F', line: '#AEB7D0', bg: '#FFFFFF', stage: '#E3E8F3', edge: '#0E1B4D' },
  buio: { ink: '#DDE3F7', soft: '#9AA6CC', line: '#3A4778', bg: '#0A1130', stage: '#141E48', edge: '#DDE3F7' }
};
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), RGB = RAMP.map(hex);
const step = db => Math.max(0, Math.min(RAMP.length - 1, Math.floor(-db / 3)));
const font = (px, w = 400) => `${w} ${px}px B612, sans-serif`;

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
  g.strokeStyle = T.edge; g.lineWidth = 3 * u; g.beginPath(); g.moveTo(sx0, Y(0)); g.lineTo(sx1, Y(0)); g.stroke();
  g.fillStyle = T.soft; g.font = font(12 * u); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText('Palco', sx0 + 8 * u, 18 * u);
  // asse
  g.setLineDash([9 * u, 4 * u, 2 * u, 4 * u]); g.lineWidth = u; g.strokeStyle = T.soft; g.beginPath(); g.moveTo(X(0), 8 * u); g.lineTo(X(0), Y(b.bot) + 34 * u); g.stroke(); g.setLineDash([]);
  // cabinet
  for (const s of k.boxes) {
    const w = m.w * S, d = m.d * S; g.save(); g.translate(X(s.x), Y(s.y)); g.rotate(-s.ang * Math.PI / 180 + (s.rev ? Math.PI : 0));
    g.fillStyle = tape(s.proc); g.strokeStyle = T.ink; g.lineWidth = 1.5 * u; g.beginPath(); g.rect(-w / 2, -d, w, d); g.fill(); g.stroke();
    g.lineWidth = 4 * u; g.beginPath(); g.moveTo(-w / 2, -2 * u); g.lineTo(w / 2, -2 * u); g.stroke(); g.restore();
    const a = s.ang * Math.PI / 180, dir = s.rev ? 1 : -1, cx = X(s.x) + dir * Math.sin(a) * d / 2, cy = Y(s.y) + dir * Math.cos(a) * d / 2, fs = Math.max(9 * u, Math.min(16 * u, w * .42, d * .62));
    g.fillStyle = '#0A1130'; g.font = font(fs, 700); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${s.id}${s.pol < 0 ? '−' : ''}`, cx, cy);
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
  const { p, c } = ctx, v = mapView(W, ctx), nx = 220, ny = Math.round(nx * v.H / W), im = new ImageData(nx, ny);
  let mx = -1e9; const at = (x, y) => level(k.boxes, x, y, f, c);
  for (let i = 0; i <= 24; i++) for (let j = 0; j <= 10; j++) mx = Math.max(mx, at(-p.audW / 2 + p.audW * i / 24, p.first + p.audD * j / 10));
  for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o += 4) { const q = RGB[step(at(-v.hw + (i + .5) / nx * 2 * v.hw, v.y0 + (j + .5) / ny * (v.y1 - v.y0)) - mx)]; im.data[o] = q[0]; im.data[o + 1] = q[1]; im.data[o + 2] = q[2]; im.data[o + 3] = 255; }
  const t = document.createElement('canvas'); t.width = nx; t.height = ny; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(t, 0, 0, W, v.H);
  const X = x => (x + v.hw) * v.S, Y = y => (y - v.y0) * v.S;
  const box = (x, y, w, h, t, dash) => { for (const [col, lw] of [['#0A1130', 4], ['#FFFFFF', 1.8]]) { g.strokeStyle = col; g.lineWidth = lw; g.setLineDash(dash); g.strokeRect(X(x), Y(y), w * v.S, h * v.S); } g.setLineDash([]); tag(t, X(x) + 5, Y(y) + 5); };
  const tag = (t, x, y) => { g.font = font(12, 700); const w = g.measureText(t).width; g.fillStyle = '#0A1130'; g.fillRect(x, y, w + 10, 20); g.fillStyle = '#FFFFFF'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, x + 5, y + 10.5); };
  box(-p.stageW / 2, -p.stageD, p.stageW, p.stageD, 'Palco', []); box(-p.audW / 2, p.first, p.audW, p.audD, 'Pubblico', [7, 5]);
  for (const s of k.boxes) { const w = Math.max(ctx.m.w * v.S, 5), d = Math.max(ctx.m.d * v.S, 4); g.save(); g.translate(X(s.x), Y(s.y)); g.rotate(-s.ang * Math.PI / 180 + (s.rev ? Math.PI : 0)); g.fillStyle = s.pol < 0 ? '#0A1130' : '#FFFFFF'; g.strokeStyle = s.pol < 0 ? '#FFFFFF' : '#0A1130'; g.lineWidth = 1.2; g.fillRect(-w / 2, -d, w, d); g.strokeRect(-w / 2, -d, w, d); g.restore(); }
  if (pick) { const x = X(pick.x), y = Y(pick.y); g.strokeStyle = '#0A1130'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); tag(`${num(at(pick.x, pick.y) - mx)} dB`, Math.min(x + 12, W - 76), Math.max(y - 24, 2)); }
  return mx;
}
export const SONO = { f0: 25, f1: 160 };
export function drawSono(g, W, H, k, ctx, f, T) {
  const L = 38, B = 42, w = W - L - 8, h = H - B - 8, { f0, f1 } = SONO, ny = 48; g.fillStyle = T.bg; g.fillRect(0, 0, W, H);
  const im = new ImageData(73, ny), dist = Math.max(40, 3 * ctx.p.stageW);
  for (let j = 0; j < ny; j++) { const q = polar(k.boxes, f1 * (f0 / f1) ** ((j + .5) / ny), ctx.c, dist), mx = Math.max(...q.map(a => a.db)); q.forEach((a, i) => { const r = RGB[step(a.db - mx)], o = (j * 73 + i) * 4; im.data.set([...r, 255], o); }); }
  const t = document.createElement('canvas'); t.width = 73; t.height = ny; t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(t, L, 8, w, h);
  const Y = q => 8 + h * Math.log(f1 / q) / Math.log(f1 / f0); g.font = font(12); g.fillStyle = T.ink; g.textBaseline = 'middle'; g.textAlign = 'right';
  [31.5, 40, 50, 63, 80, 100, 125].forEach(q => { g.fillText(String(q).replace('.', ','), L - 5, Y(q)); });
  g.textAlign = 'center'; [-180, -90, 0, 90, 180].forEach(a => { const x = L + w * (a + 180) / 360; g.fillText(`${num(a, 0)}°`, Math.min(Math.max(x, L + 14), W - 22), H - B + 8); });
  g.fillStyle = T.soft; g.fillText('0° pubblico, ±180° palco', L + w / 2, H - 10);
  const ln = (q, c1, d) => { g.setLineDash(d); g.strokeStyle = '#0A1130'; g.lineWidth = 4; g.beginPath(); g.moveTo(L, Y(q)); g.lineTo(L + w, Y(q)); g.stroke(); g.strokeStyle = c1; g.lineWidth = 2; g.stroke(); g.setLineDash([]); };
  ln(ctx.p.fc, '#FFFFFF', [6, 5]); ln(f, '#FFFFFF', []);
}
