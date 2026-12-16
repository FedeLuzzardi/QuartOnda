// Esporta configurazioni e livelli calcolati dal motore, per il confronto con le simulazioni esterne.
import { advise, DEFAULTS, level, twoRows, physicalArc, electronicArc, centers, maxSpacing } from '../js/engine.js';
import { modelById } from '../js/models.js';
const cases = [{}, { prio: ['stage', 'uni', 'push'], off: 0.12 }, { n: 4, ampCh: 8, place: 'sotto', depth: 3 }, { n: 8, ampCh: 16, place: 'lati', fc: 110, temp: 5, depth: 4 },
  { n: 8, model: 'sb18', ampCh: 8, dsp: 'esterno', procCh: 4, fc: 100, temp: 33 }, { n: 12, model: 'ks28', ampCh: 12, stageW: 20, depth: 4, audW: 40 }, { n: 6, model: 'vsub' }];
const out = { configs: [], rows: [], arcs: [] };
for (const o of cases) { const p = { ...DEFAULTS, ...o }, r = advise(p, modelById(p.model));
  for (const k of r.ok) { const pts = [];
    for (const [x, y] of [[0, 20], [9, 12], [-7, 25], [3, -5], [-4, -7.5], [15, 1]]) for (const f of [31.5, 50, 63, 80, 100]) pts.push([x, y, f, level(k.boxes, x, y, f, r.ctx.c)]);
    out.configs.push({ name: k.name, c: r.ctx.c, off: p.off, src: k.boxes.map(b => ({ x: b.x, y: b.y, ang: b.ang, rev: b.rev, ms: b.ms, pol: b.pol, gain: b.gain })), pts }); } }
for (const [mode, g, t] of [['grad', 1.4, 343], ['grad', 1, 343], ['grad', 1.5, 331], ['endfire', 1.36, 343], ['endfire', 1, 349], ['rev', 1.4, 343]]) {
  const r = twoRows(mode, g, t, mode === 'rev' ? 0.1 : 0); out.rows.push({ mode, g, c: t, off: mode === 'rev' ? 0.1 : 0, ...r, at: [40, 63, 80, 100].map(f => [f, r.front(f), r.rear(f)]) }); }
for (const [n, s, a] of [[6, 1.5, 60], [8, 1.5, 90], [8, 1.2, 40]]) out.arcs.push({ n, s, a, c: 343, phys: physicalArc(n, s, a), el: electronicArc(centers(n, s), a, 343), xs: centers(n, s) });
out.spacing = [[100, 343, maxSpacing(100, 343), 90], [80, 343, maxSpacing(80, 343, 45), 45]];
console.log(JSON.stringify(out, (k, v) => v === -Infinity ? -999 : v));
