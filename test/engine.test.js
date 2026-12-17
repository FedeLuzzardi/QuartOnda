import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../js/engine.js'; import { MODELS, modelById } from '../js/models.js';
const near = (a, b, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} atteso ${b}`);
const go = o => { const p = { ...E.DEFAULTS, ...o }; return { p, ...E.advise(p, modelById(p.model)) }; };

test('velocità del suono e conversioni', () => {
  near(E.soundSpeed(0), 331.3); near(E.soundSpeed(20), 343.2, .1); near(E.soundSpeed(35), 351.9, .1);
  near(E.distToMs(1.4, 343), 4.082); near(E.msToDist(E.distToMs(7.3, 340), 340), 7.3, 1e-9); near(E.wavelength(80, 343), 4.2875);
});
test('due file: valori a mano per 1,40 m', () => {
  const r = E.twoRows('grad', 1.4, 343); near(r.delayMs, 4.082); near(r.frontPeak, 61.25); near(r.frontNull, 122.5);
  near(r.front(61.25), 6.02, .01); near(r.front(r.band[0]), 0, 1e-6); near(r.front(r.band[1]), 0, 1e-6);
  const e = E.twoRows('endfire', 1.4, 343); near(e.rearNull, 61.25); assert.ok(e.rear(61.25) < -60); near(e.front(90), 6.02, .01);
  near(E.maxRowGap(100, 343), 1.286); near(E.twoRows('grad', E.maxRowGap(90, 343), 343).front(90), 3.01, .01);
});
test('spaziatura', () => { near(E.maxSpacing(100, 343), 1.715); near(E.maxSpacingFreq(1.5, 343), 114.33, .01); near(E.maxSpacing(100, 343, 0), 3.43); });
test('arco fisico e raggio inverso', () => { const a = E.physicalArc(8, 1.5, 70); near(E.physicalArcAngle(8, 1.5, a.R), 70, 1e-9); near(a.pts[0].ang, -35, 1e-9); assert.equal(E.physicalArc(5, 1, 0).sag, 0); });
test('arco elettronico: simmetrico, zero al centro, raggio inverso', () => { const x = E.centers(7, 1.4), a = E.electronicArc(x, 80, 343); near(a.ms[3], 0); near(a.ms[0], a.ms[6], 1e-9); near(E.electronicArcAngle(x, a.R), 80, 1e-9); });

test('gruppi: ogni sub sta in un gruppo con la sua stessa impostazione', () => {
  for (const k of go({ n: 8, stageW: 16, depth: 4 }).ok) { assert.equal(k.groups.flatMap(g => g.ids).length, 8); k.boxes.forEach(b => { const g = k.groups[b.grp]; assert.ok(g.ids.includes(b.id) && g.ms === b.ms && g.pol === b.pol && g.rev === b.rev); }); }
});
test('ogni proposta rispetta spazio, palco, canali e cabinet che non si sovrappongono', () => {
  for (const model of MODELS.map(m => m.id)) for (const n of [1, 2, 3, 4, 6, 8, 12]) for (const place of ['davanti', 'sotto', 'lati']) for (const depth of [1, 2.2, 4]) {
    const r = go({ model, n, place, depth, stageW: 14 });
    for (const k of r.ok) { const m = r.ctx.m; assert.ok(k.need <= depth + 1e-6); assert.equal(k.boxes.length, n);
      assert.equal(Math.min(...k.boxes.map(b => b.ms)), 0); assert.ok(k.boxes.every(b => Number.isFinite(b.ms) && b.ms < 40)); assert.ok(Number.isFinite(k.score));
      if (place !== 'lati') assert.ok(Math.max(...k.boxes.map(b => Math.abs(b.x))) + m.w / 2 <= 7 + 1e-6, k.name);
      const rect = b => { const a = b.ang * Math.PI / 180, s = b.rev ? 1 : -1; return [b.x + s * Math.sin(a) * m.d / 2, b.y + s * Math.cos(a) * m.d / 2, a]; };
      if (!k.type.includes('Phys')) for (const a of k.boxes) for (const b of k.boxes) if (a.id < b.id) { const [x, y] = rect(a), [u, v] = rect(b);
        assert.ok(Math.abs(x - u) >= m.w - 1e-6 || Math.abs(y - v) >= m.d - 1e-6, `${model} ${k.name} sovrapposti`); }
      if (m.cardioid) assert.ok(!/grad|rev|ef/i.test(k.type)); } }
});
test('cardioide: dietro cancella, davanti somma', () => {
  const r = go({ n: 6 }), k = r.ok.find(x => x.type === 'grad'); const P = E.polar(k.boxes, 60, r.ctx.c, 400);
  const f = P.find(q => q.a === 0).db, b = P.find(q => q.a === 180).db; assert.ok(f - b > 35, `${f - b}`);
  assert.ok(k.boxes.filter(b => b.row === 1).every(b => b.pol === -1 && b.ms > 0)); assert.ok(k.metrics.stage > 8);
});
test('la consigliata: nessuna alternativa migliore in tutto, mai file sotto 1 m se evitabile, a parità vince la più semplice', () => {
  for (const model of ['dbs182', 'sb18', 'flysub15', 'vsub']) for (const n of [2, 4, 6, 8, 12]) for (const place of ['davanti', 'sotto', 'lati']) for (const depth of [1, 1.5, 2.5, 4]) for (const [audW, audD] of [[12, 40], [20, 25], [40, 20]]) {
    const r = go({ model, n, place, depth, audW, audD, stageW: 14 }); if (!r.ok.length) continue; const b = r.ok[0], w = E.weights(r.ctx);
    near(Object.values(w).reduce((x, y) => x + y), 1, 1e-9); if (r.ok.some(k => !E.tightRows(k))) assert.ok(!E.tightRows(b), `${b.name} ${b.g}`);
    for (const k of r.ok.slice(1)) { assert.ok(!(k.metrics.spread < b.metrics.spread - .05 && k.metrics.push > b.metrics.push + .05 && k.metrics.stage > b.metrics.stage + .05 && k.u.ease > b.u.ease + .01 && !E.tightRows(k)), `${k.name} batte ${b.name} in tutto`);
      if (!E.tightRows(k) && k.score > b.score) { assert.ok(k.score - b.score <= 2); assert.ok(b.u.ease >= k.u.ease - 1e-9); } } }
});
test('i pesi seguono la situazione', () => { const w = o => E.weights(E.context({ ...E.DEFAULTS, ...o }, modelById('dbs182'))); assert.ok(w({ audW: 40 }).uni > w({ audW: 12 }).uni); assert.ok(w({ audD: 50 }).push > w({ audD: 15 }).push); assert.ok(w({ place: 'sotto' }).stage > w({}).stage); });
test('modifica manuale', () => { const p = { ...E.DEFAULTS }, m = modelById('dbs182'); const k = E.rebuild('grad', { s: 1.5, g: 1.2 }, p, m); near(k.boxes[5].ms, 3.5, .01); assert.ok(E.rebuild('grad', { s: 1.5, g: .5 }, p, m).why); });
test('archivio: ogni modello reale ha fonte e misure', () => MODELS.filter(m => !m.generic).forEach(m => { assert.ok(m.url && m.w && m.h && m.d && m.kg, m.id); }));
