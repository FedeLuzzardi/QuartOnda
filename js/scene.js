// Scena della creazione guidata: un solo disegno dall'alto che si completa passo dopo passo.
import { modelById } from './models.js';
import { soundSpeed } from './engine.js';
import { num } from './advice.js';
const NS = 'http://www.w3.org/2000/svg', W = 360, H = 250;
export function scene(host) {
  host.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="scene" aria-hidden="true"><rect class="aud"/><g class="rings"></g><rect class="stage"/><rect class="zone"/><rect class="zone b"/><rect class="edge"/><g class="boxes"></g><g class="lab"></g></svg>`;
  const $ = q => host.querySelector(q), box = (e, x, y, w, h, o = 1) => { const s = e.style; s.x = x + 'px'; s.y = y + 'px'; s.width = Math.max(0, w) + 'px'; s.height = Math.max(0, h) + 'px'; s.opacity = o; }, pool = [];
  return (step, p) => {
    const m0 = modelById(p.model || 'dbs182'), m = m0.generic ? { w: p.gw, d: p.gd } : m0, n = step === 'model' ? 1 : p.n, lab = [], sd = p.place === 'sotto' ? -1 : 1;
    // inquadratura: quanto mondo serve a questo passo
    const row = Math.min(n, 12), rows = Math.ceil(n / 12), gap = m.w + .12; let hw, top, bot;
    if (step === 'model') { hw = 1.5; top = -m.d - .55; bot = .55; } else if (step === 'n') { hw = Math.max(1.8, row * gap / 2 + .35); top = -rows * (m.d + .15) - .4; bot = .4; }
    else if (step === 'palco') { hw = p.stageW / 2 + .6; top = -p.stageD - .5; bot = 1.6; } else if (step === 'posto') { hw = p.stageW / 2 + (p.place === 'lati' ? p.n / 2 * gap + .8 : .8); top = -Math.min(p.stageD, Math.max(4, p.depth + 1)); bot = Math.max(1.5, p.place === 'davanti' ? p.depth + .8 : 1.5); }
    else { hw = Math.max(p.audW, p.stageW) / 2 + 1; top = -p.stageD - .5; bot = p.audD + 3.5; }
    const S = Math.min((W - 84) / (2 * hw), (H - 56) / (bot - top)), X = x => W / 2 + x * S, oy = 28 - top * S + ((H - 56) - (bot - top) * S) / 2, Y = y => oy + y * S, site = !['model', 'n'].includes(step), aud = ['pubblico', 'taglio'].includes(step);
    box($('.stage'), X(-p.stageW / 2), Y(-p.stageD), p.stageW * S, p.stageD * S, site ? 1 : 0); box($('.edge'), X(-p.stageW / 2), Y(0) - 1.25, p.stageW * S, 2.5, site ? 1 : 0);
    const f = p.place === 'davanti' ? p.depth + 1 : 1.5; box($('.aud'), X(-p.audW / 2), Y(f), p.audW * S, p.audD * S, aud ? 1 : 0);
    const z = step === 'posto' ? 1 : 0, lat = p.place === 'lati', zw = lat ? Math.max(1.2, p.n / 2 * gap) : p.stageW, zy = p.place === 'davanti' ? 0 : -p.depth; box($('.zone'), lat ? X(p.stageW / 2) : X(-p.stageW / 2), Y(zy), zw * S, p.depth * S, z); box($('.zone.b'), X(-p.stageW / 2 - zw), Y(zy), zw * S, p.depth * S, z && lat ? 1 : 0);
    // sub: una fila finché non si conosce la disposizione
    const G = $('.boxes'); while (pool.length < 24) { const e = document.createElementNS(NS, 'rect'); e.setAttribute('rx', 2.5); G.append(e); box(e, W / 2, oy, 0, 0, 0); pool.push(e); }
    const fit = site && !lat ? Math.min(1, p.stageW / (row * gap)) : 1, front = !site ? 0 : p.place === 'davanti' ? m.d + .1 : p.place === 'sotto' ? -.1 : 0;
    pool.forEach((e, i) => { if (i >= n) return box(e, +e.style.x.replace('px', ''), oy, 0, 0, 0); const r = Math.floor(i / 12), c = i % 12, inRow = Math.min(12, n - r * 12); let x = (c - (inRow - 1) / 2) * gap * fit, y = front - m.d - r * (m.d + .15) * (p.place === 'davanti' && site ? -1 : 1); if (site && lat) { const half = Math.ceil(n / 2), L = i < half, k = L ? half - 1 - i : i - half; x = (L ? -1 : 1) * (p.stageW / 2 + m.w / 2 + k * gap); y = -m.d; } box(e, X(x - m.w * fit / 2), Y(y), m.w * fit * S, m.d * S, step === 'palco' ? .35 : 1); });
    const t = (s, x, y, a = 'middle', c = '') => lab.push(`<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${s}</text>`), hl = (x1, x2, y) => lab.push(`<path d="M${x1} ${y}H${x2}M${x1} ${y - 5}v10M${x2} ${y - 5}v10"/>`), vl = (y1, y2, x) => lab.push(`<path d="M${x} ${y1}V${y2}M${x - 5} ${y1}h10M${x - 5} ${y2}h10"/>`);
    if (step === 'model' && p.model) { hl(X(-m.w / 2), X(m.w / 2), Y(0) + 18); t(`${num(m.w * 100, 0)} cm`, W / 2, Y(0) + 39, 'middle', 'k'); vl(Y(-m.d), Y(0), X(m.w / 2) + 18); t(`${num(m.d * 100, 0)} cm`, X(m.w / 2) + 30, Y(-m.d / 2) + 5, 'start', 'k'); }
    if (step === 'palco') { hl(X(-p.stageW / 2), X(p.stageW / 2), Y(-p.stageD) - 13); t(`${num(p.stageW, p.stageW % 1 ? 1 : 0)} m`, W / 2, Y(-p.stageD / 2) + 5, 'middle', 'h'); vl(Y(-p.stageD), Y(0), X(-p.stageW / 2) - 14); t(`${num(p.stageD, p.stageD % 1 ? 1 : 0)} m`, X(-p.stageW / 2) - 22, Y(-p.stageD / 2) + 5, 'end', 'k'); }
    if (step === 'posto') { t('Palco', W / 2, Math.max(22, Y(top) + 18)); const zx = X(p.stageW / 2 + (lat ? zw : 0)) + 11; vl(Y(zy), Y(zy + p.depth), zx); t(`${num(p.depth, 1)} m`, Math.min(zx + 10, W - 40), Y(zy + p.depth / 2) + 5, 'start', 'k'); }
    if (aud) { t('Palco', W / 2, Y(-p.stageD / 2) + 5); if (step === 'pubblico') { t(`${p.audW} × ${p.audD} m`, W / 2, Y(f + p.audD / 2) + 6, 'middle', 'h'); } else { const l = soundSpeed(20) / p.fc, q = []; for (let r = l; r < p.audD + f; r += l) q.push(`<path d="M${X(-r * .86)} ${Y(r * .5)}A${r * S} ${r * S} 0 0 0 ${X(r * .86)} ${Y(r * .5)}"/>`); $('.rings').innerHTML = q.join(''); t(`A ${p.fc} Hz un'onda è lunga ${num(l, 1)} m`, W / 2, H - 8, 'middle', 'k'); } }
    if (step !== 'taglio') $('.rings').innerHTML = ''; $('.lab').innerHTML = lab.join('');
  };
}
