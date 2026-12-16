// Scheda di montaggio A4: immagine e PDF, generati sul dispositivo.
import { drawPlan, planHeight, THEMES, tape } from './draw.js';
import { num, measureSteps, warnings } from './advice.js';
export async function sheetCanvas(k, ctx) {
  await Promise.all(['400 20px B612', '700 20px B612', '800 40px Anybody'].map(f => document.fonts.load(f)));
  const W = 1240, H = 1754, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), T = THEMES.sole, M = 70, { p, m } = ctx;
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); const tx = (t, x, y, f, col = T.ink, al = 'left') => { g.font = f; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };
  const B = (s, w = 400) => `${w} ${s}px B612, sans-serif`;
  const wrap = (t, x, y, w, f, lh, col) => { g.font = f; let l = ''; for (const q of t.split(' ')) { if (g.measureText(l + q).width > w && l) { tx(l.trim(), x, y, f, col); y += lh; l = ''; } l += q + ' '; } tx(l.trim(), x, y, f, col); return y + lh; };
  g.fillStyle = T.ink; g.fillRect(0, 0, W, 150); g.font = '800 46px Anybody, sans-serif'; let name = k.name; tx(name, M, 70, '800 46px Anybody, sans-serif', '#fff');
  tx((p.name || 'Progetto sub').slice(0, 60), M, 118, B(26), '#FFD21F'); tx(new Date().toLocaleDateString('it-IT'), W - M, 118, B(24), '#fff', 'right');
  let y = 200; tx(`${p.n} × ${m.brand} ${m.name}`, M, y, B(30, 700));
  const facts = [`Taglio ${p.fc} Hz`, `${num(p.temp, 0)} °C`, `${k.ampUsed} canali di finale`, `${k.procUsed} di processore`]; tx(facts.join(', '), W - M, y, B(24), T.soft, 'right');
  y += 30; const bh = k.boxes.length; const rh = Math.max(24, Math.min(40, 620 / (bh + 1))), maxPlan = H - y - (bh + 1) * rh - 420;
  let u = 1.9, ph = planHeight(W - 2 * M, k, ctx, u), pw = W - 2 * M; if (ph > maxPlan) { pw = Math.max(500, pw * maxPlan / ph); ph = planHeight(pw, k, ctx, u); while (ph > maxPlan && u > 1.1) { u -= .1; ph = planHeight(pw, k, ctx, u); } }
  g.save(); g.translate((W - pw) / 2, y); g.beginPath(); g.rect(0, 0, pw, ph); g.clip(); drawPlan(g, pw, ph, k, ctx, T, u); g.restore(); y += ph + 44;
  const cols = [['Sub', M + 8, 'left'], ['Proc.', 190, 'left'], ['Finale', 290, 'left'], ['Delay', 520, 'right'], ['Polarità', 560, 'left'], ['Guadagno', 830, 'right'], ['Da asse', 985, 'right'], ['Da filo palco', W - M - 8, 'right']];
  cols.forEach(([t, x, a]) => tx(t, x, y, B(20), T.soft, a)); y += 10; const fs = Math.min(24, rh * .68);
  k.boxes.forEach((b, i) => { const ty = y + rh * .7; if (i % 2 === 0) { g.fillStyle = '#EEF1F8'; g.fillRect(M, y, W - 2 * M, rh); } g.fillStyle = tape(b.proc); g.fillRect(150, y + 4, 26, rh - 8);
    const v = [`${b.id}${b.rev ? ' girato' : ''}`, b.proc, b.amp.join('+'), `${num(b.ms, 2)} ms`, b.pol < 0 ? 'INVERSA' : 'normale', `${num(b.gain, 1)} dB`, `${num(Math.abs(b.x), 2)} m ${b.x < -.005 ? 'sx' : b.x > .005 ? 'dx' : ''}`, `${num(b.y, 2)} m${Math.abs(b.ang) > .1 ? `, ${num(Math.abs(b.ang), 1)}°` : ''}`];
    v.forEach((t, j) => tx(String(t), j === 0 && b.rev ? cols[j][1] - 4 : cols[j][1], ty, B(j === 0 && b.rev ? fs * .62 : fs, j === 3 || (j === 4 && b.pol < 0) ? 700 : 400), T.ink, cols[j][2])); y += rh; });
  y += 34; y = wrap('Sub numerati da sinistra vista dalla regia, prima la fila davanti. Le distanze si prendono al centro della griglia. Il segno − nel disegno indica la polarità inversa.', M, y, W - 2 * M, B(19), 27, T.soft);
  y += 14; tx('Da verificare con la misura', M, y, B(22, 700)); y += 32;
  for (const [i, s] of measureSteps(k).entries()) { if (y > H - 80) break; y = wrap(`${i + 1}. ${s}`, M, y, W - 2 * M, B(19), 27); }
  tx('Delay, polarità e livelli sono calcoli teorici in campo libero. Quartonda', M, H - 34, B(17), T.soft); return c;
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
