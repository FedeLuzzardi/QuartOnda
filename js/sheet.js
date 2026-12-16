// Scheda di montaggio A4: immagine e PDF, generati sul dispositivo.
import { drawPlan, planHeight } from './draw.js';
import { num, measureSteps, where } from './advice.js';
import { groupColor } from './styles.js';
/** T: colori chiari dell'estetica in uso, fonts: { body, head } famiglie di testo e titoli. */
export async function sheetCanvas(k, ctx, T, fonts) {
  await Promise.all([`400 20px ${fonts.body}`, `700 20px ${fonts.body}`, `700 40px ${fonts.head}`].map(f => document.fonts.load(f).catch(() => {}))); T = { ...T, bg: '#FFFFFF', surface: '#FFFFFF' };
  const W = 1240, H = 1754, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), M = 70, { p, m } = ctx;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); const tx = (t, x, y, f, col = T.ink, al = 'left') => { g.font = f; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };
  const B = (s, w = 400) => `${w} ${s}px ${fonts.body}`;
  const wrap = (t, x, y, w, f, lh, col) => { g.font = f; let l = ''; for (const q of t.split(' ')) { if (g.measureText(l + q).width > w && l) { tx(l.trim(), x, y, f, col); y += lh; l = ''; } l += q + ' '; } tx(l.trim(), x, y, f, col); return y + lh; };
  let ts = 54; do { ts -= 2; g.font = `700 ${ts}px ${fonts.head}`; } while (g.measureText(k.name).width > W - 2 * M - 190); tx(k.name, M, 104, g.font); tx(new Date().toLocaleDateString('it-IT'), W - M, 104, B(24), T.soft, 'right');
  tx((p.name || 'Progetto sub').slice(0, 60), M, 148, B(26), T.accent); tx(`${p.n} × ${m.brand} ${m.name}, taglio ${p.fc} Hz`, W - M, 148, B(24), T.ink, 'right'); let y = 160;
  y += 30; const bh = k.boxes.length; const G = k.groups.length, gh = Math.min(58, 330 / G), rh = Math.max(20, Math.min(34, 470 / (bh + 1))), maxPlan = H - y - (bh + 1) * rh - G * gh - 470;
  let u = 1.9, ph = planHeight(W - 2 * M, k, ctx, u), pw = W - 2 * M; if (ph > maxPlan) { pw = Math.max(500, pw * maxPlan / ph); ph = planHeight(pw, k, ctx, u); while (ph > maxPlan && u > 1.1) { u -= .1; ph = planHeight(pw, k, ctx, u); } }
  g.save(); g.translate((W - pw) / 2, y); g.beginPath(); g.rect(0, 0, pw, ph); g.clip(); drawPlan(g, pw, ph, k, ctx, T, u); g.restore(); y += ph + 44;
  tx('Impostazioni', M, y, B(22, 700)); y += 14;
  k.groups.forEach(q => { const c = groupColor(q, k.groups, T), h = gh - 8; g.fillStyle = c.fill; g.fillRect(M, y, h, h); g.strokeStyle = T.ink; g.lineWidth = 1.5; g.strokeRect(M, y, h, h); tx(q.name, M + h / 2, y + h * .7, B(h * .56, 700), c.text, 'center'); const ty = y + h * .68, fs = Math.min(25, h * .62);
    tx(`Sub ${q.ids.join(', ')}`, M + 70, ty, B(fs, 700)); tx(`${where(k, q)}${q.rev ? ', girati verso il palco' : ''}`, M + 70 + Math.max(230, g.measureText(`Sub ${q.ids.join(', ')}`).width + 24), ty, B(fs * .86), T.soft); tx(`${num(q.ms, 2)} ms`, W - M - 250, ty, B(fs, 700), T.ink, 'right'); tx(q.pol < 0 ? 'Polarità INVERSA' : 'Polarità normale', W - M, ty, B(fs * .9, q.pol < 0 ? 700 : 400), T.ink, 'right'); y += gh; });
  y += 40; const cols = [['Posizione del sub', M, 'left'], ['Dal centro', 620, 'right'], ['Dal filo palco', 860, 'right'], ['Rotazione', W - M, 'right']]; cols.forEach(([t, x, a]) => tx(t, x, y, B(19, t[0] === 'P' ? 700 : 400), t[0] === 'P' ? T.ink : T.soft, a)); y += 10; const fs = Math.min(21, rh * .66);
  k.boxes.forEach(b => { g.fillStyle = T.line; g.fillRect(M, y, W - 2 * M, 1); const ty = y + rh * .7; [`${b.id}${k.groups[b.grp].name}`, `${num(Math.abs(b.x), 2)} m${b.x < -.005 ? ' a sinistra' : b.x > .005 ? ' a destra' : ''}`, `${num(Math.abs(b.y), 2)} m${b.y < -.005 ? ' verso il palco' : b.y > .005 ? ' verso il pubblico' : ''}`, b.rev ? 'girato verso il palco' : Math.abs(b.ang) > .05 ? `${num(Math.abs(b.ang), 1)}° verso ${b.ang < 0 ? 'sinistra' : 'destra'}` : 'dritto'].forEach((t, j) => tx(t, cols[j][1], ty, B(fs, j ? 400 : 700), T.ink, cols[j][2])); y += rh; });
  y += 34; y = wrap('Sub numerati da sinistra vista dalla regia, prima la fila davanti. La lettera è il gruppo con la stessa impostazione. Le distanze si prendono al centro della griglia.', M, y, W - 2 * M, B(19), 27, T.soft);
  y += 14; tx('Da verificare con la misura', M, y, B(22, 700)); y += 32;
  for (const [i, s] of measureSteps(k).entries()) { if (y > H - 80) break; y = wrap(`${i + 1}. ${s}`, M, y, W - 2 * M, B(19), 27); }
  tx('Delay e polarità sono calcoli teorici a 20 °C in campo libero. Quartonda', M, H - 34, B(17), T.soft); return c;
}
export const toBlob = (c, t = 'image/png', q) => new Promise(r => c.toBlob(r, t, q));
/** PDF A4 a una pagina con l'immagine della scheda. */
export async function toPdf(c) {
  const jpg = new Uint8Array(await (await toBlob(c, 'image/jpeg', .93)).arrayBuffer()), enc = new TextEncoder(), parts = [], off = []; let len = 0;
  const add = d => { const u = typeof d === 'string' ? enc.encode(d) : d; parts.push(u); len += u.length; }, obj = s => { off.push(len); add(`${off.length} 0 obj\n${s}`); };
  add('%PDF-1.4\n'); obj('<</Type/Catalog/Pages 2 0 R>>\nendobj\n'); obj('<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n'); obj('<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>\nendobj\n');
  obj(`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); add(jpg); add('\nendstream\nendobj\n');
  const s = 'q 595 0 0 842 0 0 cm /I Do Q'; obj(`<</Length ${s.length}>>\nstream\n${s}\nendstream\nendobj\n`);
  const x = len; add(`xref\n0 6\n0000000000 65535 f \n${off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`); return new Blob(parts, { type: 'application/pdf' });
}
