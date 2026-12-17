// Apertura dell'app: il campo di pressione di un cardioide a gradiente, calcolato dal motore e animato.
// Due file da quattro sub a un quarto d'onda (63 Hz). Verso il palco, in alto, le onde si annullano davvero.
import { pressure, soundSpeed } from './engine.js';
const C = soundSpeed(20), FQ = 63, G = C / (4 * FQ), XS = [-2.4, -.8, .8, 2.4];
const SRC = XS.flatMap(x => [{ ax: x, ay: 0, ms: 0, pol: 1, gain: 0 }, { ax: x, ay: -G, ms: G / C * 1000, pol: -1, gain: 0 }]);
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function wave(canvas, theme) {
  const g = canvas.getContext('2d'), low = document.createElement('canvas'), lg = low.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let W, H, S, oy, re, im, img, raf = 0, last = 0, on = false, out = 0, clock = 0, prev = 0, bare = false, born = 0, ds;
  function size() {
    const r = canvas.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); if (!r.width || !r.height) return false; W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
    S = Math.max(W / 13, H / 24); oy = Math.max(H * .36, 205); const nx = low.width = 110, ny = low.height = Math.round(110 * H / W); img = lg.createImageData(nx, ny); re = new Float32Array(nx * ny); im = new Float32Array(nx * ny); ds = new Float32Array(nx * ny);
    for (let j = 0, i = 0; j < ny; j++) for (let k = 0; k < nx; k++, i++) { const x = ((k + .5) / nx * W - W / 2) / S, y = ((j + .5) / ny * H - oy) / S, [a, b] = pressure(SRC, x, y, FQ, C), n = Math.sqrt(Math.max(1.5, Math.hypot(x, y))) / 2.3; re[i] = a * n; im[i] = b * n; ds[i] = Math.hypot(x, y); } return true;
  }
  function draw(ms) {
    const t = theme(), A = rgb(t.accent), B = rgb(t.bg), k = out ? Math.min(1, (ms - out) / 300) : 0, fade = 1 - k * k, w = -(clock += (ms - prev) * (1 + 7 * k), prev = ms, clock) / 1000 * 1.9, age = born ? ms - born : 1e6, front = (age - 260) / 1000 * 15, c = Math.cos(w), s = Math.sin(w), px = img.data;
    for (let i = 0, o = 0; i < re.length; i++, o += 4) { const v = re[i] * c + im[i] * s, q = v > 0 ? Math.min(1, v) ** 1.35 * .92 * fade * Math.max(0, Math.min(1, (front - ds[i]) / 4)) : 0; px[o] = B[0] + (A[0] - B[0]) * q; px[o + 1] = B[1] + (A[1] - B[1]) * q; px[o + 2] = B[2] + (A[2] - B[2]) * q; px[o + 3] = 255; }
    lg.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(low, 0, 0, W, H);
    const bw = 1.12 * S, bd = .65 * S; if (!bare) for (const [i, q] of SRC.entries()) { const p = Math.max(0, Math.min(1, (age - (i >> 1) * 60 - (i % 2) * 90) / 420)), z = 1 - (1 - p) ** 3; if (!z) continue; g.globalAlpha = z; g.fillStyle = q.pol > 0 ? t.bg : t.ink; g.strokeStyle = t.ink; g.lineWidth = 1.5; g.beginPath(); g.roundRect(W / 2 + q.ax * S - bw / 2, oy + q.ay * S - bd - (1 - z) * 26, bw, bd, 3); g.fill(); g.stroke(); } g.globalAlpha = 1;
  }
  const loop = ms => { if (!on) return; raf = requestAnimationFrame(loop); if ((!out && ms - last < 32) || document.hidden) return; last = ms; draw(ms); };
  return { /** Con `enter` i sub entrano uno dopo l'altro e le onde partono da loro. */
    start(enter) { cancelAnimationFrame(raf); if (!size()) return; on = true; out = 0; bare = false; prev = performance.now(); born = enter ? prev : 0; if (still) draw(400); else { draw(performance.now()); raf = requestAnimationFrame(loop); } }, stop() { on = false; cancelAnimationFrame(raf); },
    /** Le onde accelerano e si spengono. Restituisce i riquadri dei sub sullo schermo, che passano alla schermata dopo. */
    release() { const r = canvas.getBoundingClientRect(); born = 0; out = performance.now(); bare = true; return SRC.map(q => ({ x: r.left + W / 2 + (q.ax - .56) * S, y: r.top + oy + (q.ay - .65) * S, w: 1.12 * S, h: .65 * S, full: q.pol < 0 })); } };
}
