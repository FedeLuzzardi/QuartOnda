// QUARTONDA, motore di calcolo. Nessuna dipendenza dall'interfaccia.
// Unità: metri, secondi, hertz, gradi. I delay escono in millisecondi dove il nome finisce in Ms.
// Assi: x verso destra vista dalla regia, y verso il pubblico, origine al centro del filo palco.
// Modello acustico: sorgenti puntiformi omnidirezionali su un piano, campo libero.

const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const R_MIN = 1; // sotto 1 m il modello puntiforme non ha senso: la distanza si ferma qui
const round = (v, n = 2) => { const k = 10 ** n; return Math.round((v + Number.EPSILON) * k) / k; };

/* ---------- formule di base ---------- */
export const soundSpeed = t => 331.3 * Math.sqrt(1 + t / 273.15);
export const wavelength = (f, c) => c / f;
export const distToMs = (d, c) => d / c * 1000;
export const msToDist = (ms, c) => ms / 1000 * c;

/** Passo massimo tra sorgenti senza lobi di ripetizione, con fascio orientato di `steer` gradi. */
export const maxSpacing = (f, c, steer = 90) => c / f / (1 + Math.sin(Math.abs(steer) * RAD));
/** Frequenza massima per un dato passo. */
export const maxSpacingFreq = (s, c, steer = 90) => c / s / (1 + Math.sin(Math.abs(steer) * RAD));

/**
 * Due file a distanza g tra le griglie.
 * mode 'grad' (fila dietro invertita e ritardata), 'endfire' (fila davanti ritardata),
 * 'rev' (fila dietro girata, invertita e ritardata; off = centro acustico davanti alla griglia).
 * I livelli sono riferiti a una sola fila: 0 dB = una fila, +6 dB = somma piena.
 */
export function twoRows(mode, g, c, off = 0) {
  const d = mode === 'rev' ? g + 2 * off : g, t = d / c;
  const dB = a => 20 * Math.log10(Math.max(a, 1e-6));
  if (mode === 'endfire') return {
    delayMs: t * 1000, delayed: 'front', invert: false,
    rearNull: c / (4 * d), rearBand: [c / (6 * d), c / (3 * d)],
    front: () => dB(2), rear: f => dB(2 * Math.abs(Math.cos(TAU * f * t)))
  };
  return {
    delayMs: t * 1000, delayed: 'rear', invert: true,
    frontPeak: c / (4 * d), frontNull: c / (2 * d),
    band: [c / (12 * d), 5 * c / (12 * d)], band3: [c / (8 * d), 3 * c / (8 * d)],
    front: f => dB(2 * Math.abs(Math.sin(TAU * f * t))), rear: () => -Infinity
  };
}
/** Distanza massima tra le file perché al taglio la somma davanti resti entro 3 dB dal massimo. */
export const maxRowGap = (fc, c) => 3 * c / (8 * fc);

/** Arco fisico: n sub, passo s tra i centri delle griglie, angolo totale in gradi tra i due estremi. */
export function physicalArc(n, s, angle) {
  if (n < 2 || angle <= 0) return { R: Infinity, pts: centers(n, s).map(x => ({ x, y: 0, ang: 0 })), sag: 0, width: (n - 1) * s };
  const dth = angle * RAD / (n - 1), R = s / (2 * Math.sin(dth / 2));
  const pts = Array.from({ length: n }, (_, i) => {
    const th = (i - (n - 1) / 2) * dth;
    return { x: R * Math.sin(th), y: R * Math.cos(th) - R, ang: th / RAD };
  });
  return { R, pts, sag: -pts[0].y, width: pts[n - 1].x - pts[0].x };
}
/** Angolo totale di un arco fisico dato il raggio. */
export const physicalArcAngle = (n, s, R) => 2 * Math.asin(Math.min(1, s / (2 * R))) / RAD * (n - 1);

/** Arco elettronico: il fronte d'onda di una sorgente virtuale a distanza R dietro la linea. */
export function electronicArc(xs, angle, c) {
  const L = Math.max(...xs.map(Math.abs));
  if (angle <= 0 || L === 0) return { R: Infinity, ms: xs.map(() => 0) };
  const R = L / Math.tan(angle * RAD / 2);
  return { R, ms: electronicArcR(xs, R, c) };
}
export function electronicArcR(xs, R, c) {
  const t = xs.map(x => Math.hypot(R, x) / c * 1000), m = Math.min(...t);
  return t.map(v => v - m);
}
export const electronicArcAngle = (xs, R) => 2 * Math.atan(Math.max(...xs.map(Math.abs)) / R) / RAD;
export function centers(n, s) { return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * s); }

/* ---------- somma delle sorgenti ---------- */
/** Pressione complessa in (x,y) alla frequenza f. Ampiezza 1 = un sub a 1 m. */
export function pressure(src, x, y, f, c) {
  let re = 0, im = 0; const w = TAU * f;
  for (const s of src) {
    const r = Math.hypot(x - s.ax, y - s.ay);
    const a = s.pol * 10 ** (s.gain / 20) / Math.max(r, R_MIN), ph = -w * (r / c + s.ms / 1000);
    re += a * Math.cos(ph); im += a * Math.sin(ph);
  }
  return [re, im];
}
export const level = (src, x, y, f, c) => { const [a, b] = pressure(src, x, y, f, c); return 10 * Math.log10(a * a + b * b + 1e-12); };
/** Direttività a distanza dist dal centro del gruppo. 0° = pubblico, ±180° = palco. dB riferiti all'asse. */
export function polar(src, f, c, dist = 50, step = 5) {
  const cx = src.reduce((a, s) => a + s.ax, 0) / src.length, cy = src.reduce((a, s) => a + s.ay, 0) / src.length;
  const at = a => level(src, cx + dist * Math.sin(a * RAD), cy + dist * Math.cos(a * RAD), f, c);
  const out = []; for (let a = -180; a <= 180; a += step) out.push({ a, db: at(a) }); return out;
}

/* ---------- geometria delle configurazioni ---------- */
export const TYPES = {
  lr: 'L/R', center: 'Centrale', line: 'Linea', arcPhys: 'Arco fisico', arcEl: 'Arco elettronico',
  grad: 'Cardioide a gradiente', gradArc: 'Gradiente con arco elettronico',
  rev: 'Cardioide con sub girati', revArc: 'Sub girati con arco elettronico', rev21: 'Cardioide 2+1, un sub girato ogni tre',
  ef: 'End-fire', efArc: 'End-fire con arco elettronico',
  lrGrad: 'L/R cardioide a gradiente', lrRev: 'L/R cardioide con sub girati', lrEf: 'L/R end-fire'
};
export const usesArc = t => ['arcPhys', 'arcEl', 'gradArc', 'revArc', 'efArc'].includes(t);
export const usesGap = t => ['grad', 'gradArc', 'ef', 'efArc', 'lrGrad', 'lrEf'].includes(t);
export const usesSpacing = t => ['line', 'arcPhys', 'arcEl', 'grad', 'gradArc', 'rev', 'revArc', 'ef', 'efArc'].includes(t);
const isLR = t => t.startsWith('lr');
export const ROW_MIN = 1;
const SIDE_GAP = 0.05, BACK_GAP = 0.10, LEG_GAP = 0.10;
class No extends Error {}
const no = m => { throw new No(m); };
const it = (v, n = 2) => v.toFixed(n).replace('.', ',');

export function context(p, model) {
  const m = model.generic ? { ...model, w: p.gw, h: p.gh, d: p.gd, cps: p.gcps } : model;
  const c = soundSpeed(p.temp), link = Math.max(1, Math.min(p.link || 1, m.maxLink));
  const lines = Math.floor(p.ampCh / m.cps);
  return { p, m, c, link, lines, maxSubs: lines * link, proc: p.dsp === 'finale' ? lines : p.procCh,
    off: p.off || 0, pitch: m.w + SIDE_GAP };
}

/** Passo laterale di partenza: 1,50 m, ridotto se lo chiedono il taglio o la larghezza del palco. */
export function startSpacing(ctx, cols) {
  const { p, c, pitch, m } = ctx;
  const bySpace = cols > 1 ? (p.stageW - m.w) / (cols - 1) : Infinity;
  if (bySpace < pitch) no(`${cols} sub affiancati occupano ${it(cols * pitch)} m, il palco ne misura ${it(p.stageW)}.`);
  return Math.max(pitch, Math.min(p.s, c / (2 * p.fc), bySpace));
}

/** Costruisce una configurazione. params: s passo, g distanza file, ang arco, rows file end-fire. */
export function build(type, params, ctx) {
  const { p, m, c, pitch, off } = ctx, N = p.n, boxes = [];
  const add = (x, y, o = {}) => boxes.push({ x, y, ang: 0, rev: false, row: 0, ms: 0, pol: 1, gain: 0, ...o });
  let rows = 1, need = m.d, g = 0, s = pitch, R = null, sag = 0, ang = 0;

  const kind = type.replace(/^lr/, '').replace('Arc', '').toLowerCase();
  if (m.cardioid && /grad|rev|ef/i.test(type)) no(`${m.name} è già cardioide: la direttività si gestisce con il preset del costruttore.`);
  if (['grad', 'rev'].includes(kind)) rows = 2;
  if (kind === 'ef') rows = params.rows || 2;
  if (N % (rows * (isLR(type) ? 2 : 1))) no(`Con ${N} sub non si formano ${isLR(type) ? 'due lati uguali' : 'file uguali'}${rows > 1 ? ` da ${rows} file` : ''}.`);
  const cols = N / rows / (isLR(type) ? 2 : 1);

  if (rows > 1) {
    if (kind === 'rev') g = 2 * m.d + BACK_GAP;
    else {
      g = params.g;
      if (g < m.d + SIDE_GAP - 1e-9) no(`Con ${it(g)} m tra le griglie i cabinet si toccano: sono profondi ${it(m.d)} m.`);
    }
    need = kind === 'rev' ? g : (rows - 1) * g + m.d;
  }
  let xs;
  if (isLR(type)) {
    const inner = p.place === 'lati' ? p.stageW / 2 + m.w / 2 : p.stageW / 2 - m.w / 2 - (cols - 1) * pitch;
    if (inner < m.w / 2) no(`I due lati si toccano al centro: servono ${it(2 * cols * pitch)} m di larghezza.`);
    const side = Array.from({ length: cols }, (_, i) => inner + i * pitch);
    xs = [...side.map(v => -v).reverse(), ...side];
  } else if (type === 'center') {
    if (N * pitch > 5) no(`Senza impilare, ${N} sub affiancati fanno ${it(N * pitch, 1)} m: diventa una linea.`);
    xs = centers(N, pitch);
  } else if (type === 'rev21') {
    if (N % 3) no(`Servono gruppi da tre sub, ${N} non è divisibile.`);
    startSpacing(ctx, N); xs = centers(N, pitch);
  } else {
    if (cols < 2 && type !== 'ef') no(`Con ${cols === 1 ? 'un solo sub' : 'nessun sub'} per fila non si forma una linea.`);
    if (cols < 3 && usesArc(type)) no(`Con ${cols} sub per fila un arco non ha effetto utile.`);
    s = cols > 1 ? params.s : pitch; xs = centers(cols, s);
    if (type !== 'arcPhys' && (cols - 1) * s + m.w > p.stageW + 1e-6) no(`La linea misura ${it((cols - 1) * s + m.w)} m e supera il palco.`);
  }

  if (type === 'arcPhys') {
    ang = params.ang; const a = physicalArc(N, s, ang); R = a.R; sag = a.sag; need = sag + m.d;
    if (s * (R - m.d) / R < m.w) no(`Con ${it(ang, 0)}° i retri dei cabinet si toccano.`);
    if (a.width + m.w > p.stageW + 1e-6) no('L\'arco supera la larghezza del palco.');
    a.pts.forEach(q => add(q.x, q.y, { ang: q.ang }));
  } else {
    const arc = usesArc(type) ? electronicArc(xs, params.ang, c) : null;
    if (arc) { R = arc.R; ang = params.ang; }
    const tRow = (kind === 'rev' ? g + 2 * off : g) / c * 1000;
    for (let r = 0; r < rows; r++) xs.forEach((x, i) => {
      const a = arc ? arc.ms[i] : 0;
      if (kind === 'ef') add(x, -r * g, { row: r, ms: a + (rows - 1 - r) * tRow });
      else if (r === 0) {
        const turned = type === 'rev21' && i % 3 === 1;
        add(x, turned ? -m.d : 0, turned ? { rev: true, row: 1, pol: -1, ms: (m.d + 2 * off) / c * 1000 } : { ms: a });
      } else add(x, -g, { row: 1, rev: kind === 'rev', pol: -1, ms: a + tRow });
    });
    if (type === 'rev21') g = m.d;
  }
  if (need > p.depth + 1e-6) no(`Servono ${it(need)} m di profondità, ne hai ${it(p.depth)}.`);

  // riferimento della griglia davanti
  const y0 = p.place === 'sotto' ? -LEG_GAP : p.place === 'lati' ? 0 : need;
  boxes.forEach(b => { b.y += y0; });

  // gruppi di elaborazione: se i canali non bastano, l'arco si approssima a gradini
  let stepped = false;
  if (usesArc(type) && type !== 'arcPhys') {
    const per = Math.floor(ctx.proc / rows);
    const uniq = new Set(boxes.filter(b => b.row === 0).map(b => b.ms.toFixed(3))).size;
    if (per < uniq) {
      if (per < 2) no(`Servono almeno ${2 * rows} canali di processore, ne hai ${ctx.proc}.`);
      stepDelays(boxes, rows, per); stepped = true;
    }
  }
  const m0 = Math.min(...boxes.map(b => b.ms));
  boxes.forEach(b => { b.ms = round(b.ms - m0); });
  boxes.sort((a, b) => a.row - b.row || a.x - b.x);
  const patch = assign(boxes, ctx);
  boxes.forEach(b => {
    const dir = b.rev ? -1 : 1;
    b.ax = b.x + off * Math.sin(b.ang * RAD) * dir; b.ay = b.y + off * Math.cos(b.ang * RAD) * dir;
  });
  return { type, name: TYPES[type], params: { ...params, g: round(g, 3), s: round(s, 3) }, rows, cols, boxes, need, g, s, R, sag, ang, y0, stepped, ...patch };
}

function stepDelays(boxes, rows, k) {
  for (let r = 0; r < rows; r++) {
    const row = boxes.filter(b => b.row === r), v = [...new Set(row.map(b => +b.ms.toFixed(3)))].sort((a, b) => a - b);
    const w = v.map(x => row.filter(b => Math.abs(b.ms - x) < 5e-4).length);
    // partizione ottima in k gradini consecutivi (programmazione dinamica sugli scarti quadratici)
    const cost = (i, j) => { let n = 0, sm = 0, q = 0; for (let t = i; t < j; t++) { n += w[t]; sm += w[t] * v[t]; q += w[t] * v[t] ** 2; } return { e: q - sm * sm / n, m: sm / n }; };
    const D = [[0]], B = [[0]]; const n = v.length;
    for (let a = 0; a <= k; a++) { D[a] = D[a] || []; B[a] = []; for (let j = 0; j <= n; j++) {
      if (a === 0) { D[a][j] = j ? Infinity : 0; continue; }
      D[a][j] = Infinity; for (let i = 0; i < j; i++) { const e = D[a - 1][i] + cost(i, j).e; if (e < D[a][j]) { D[a][j] = e; B[a][j] = i; } } if (!j) D[a][j] = Infinity;
    } }
    let j = n; for (let a = k; a > 0; a--) { const i = B[a][j], mean = cost(i, j).m; for (let t = i; t < j; t++) row.forEach(b => { if (Math.abs(b.ms - v[t]) < 5e-4) b.to = mean; }); j = i; }
    row.forEach(b => { b.ms = b.to; delete b.to; });
  }
}

/** Assegna canale di processore, linea e canali di finale. */
function assign(boxes, ctx) {
  const groups = new Map();
  boxes.forEach(b => { const k = `${b.row}|${b.pol}|${b.gain}|${b.ms.toFixed(2)}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(b); });
  let line = 0, proc = 0;
  for (const list of groups.values()) {
    proc++;
    list.forEach((b, i) => {
      if (i % ctx.link === 0) line++;
      b.proc = proc; b.line = line;
      b.amp = Array.from({ length: ctx.m.cps }, (_, k) => (line - 1) * ctx.m.cps + k + 1);
    });
  }
  boxes.forEach((b, i) => { b.id = i + 1; });
  if (proc > ctx.proc) no(`Servono ${proc} canali di processore, ne hai ${ctx.proc}.`);
  if (line * ctx.m.cps > ctx.p.ampCh) no(`Servono ${line * ctx.m.cps} canali di finale, ne hai ${ctx.p.ampCh}.`);
  return { procUsed: proc, linesUsed: line, ampUsed: line * ctx.m.cps };
}

/* ---------- valutazione ---------- */
export function bandFreqs(p, m) {
  const lo = Math.max(30, m.low || 35), hi = Math.max(p.fc, lo * 1.26), out = [], n = Math.max(4, Math.round(6 * Math.log2(hi / lo)));
  for (let i = 0; i <= n; i++) out.push(lo * (hi / lo) ** (i / n)); return out;
}
const span = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));

/**
 * spread: scarto quadratico medio del livello lungo la larghezza, fila per fila (dB)
 * push: livello medio sul pubblico rispetto a un solo sub al centro (dB)
 * stage: quanto scende il palco rispetto a un solo sub al centro, a pari livello sul pubblico (dB)
 */
export function evaluate(cfg, ctx, fine = false) {
  const { p, m, c } = ctx, F = bandFreqs(p, m), nx = fine ? 41 : 21, ny = fine ? 14 : 7;
  const X = span(-p.audW / 2, p.audW / 2, nx), Y = span(p.first, p.first + p.audD, ny);
  const SX = span(-p.stageW / 2, p.stageW / 2, 11), SY = span(-p.stageD, -0.5, 7);
  const ref = [{ ax: 0, ay: cfg.y0, ms: 0, pol: 1, gain: 0 }];
  const pw = (s, x, y, f) => { const [a, b] = pressure(s, x, y, f, c); return a * a + b * b; };
  let spread = 0, aud = 0, st = 0, rf = 0, rs = 0;
  for (const f of F) {
    let A = 0, Rr = 0, S = 0, RS = 0;
    for (const y of Y) {
      const L = X.map(x => { const e = pw(cfg.boxes, x, y, f); A += e; Rr += pw(ref, x, y, f); return 10 * Math.log10(e + 1e-12); });
      const mean = L.reduce((a, b) => a + b) / nx; spread += Math.sqrt(L.reduce((a, b) => a + (b - mean) ** 2, 0) / nx);
    }
    for (const y of SY) for (const x of SX) { S += pw(cfg.boxes, x, y, f); RS += pw(ref, x, y, f); }
    aud += 10 * Math.log10(A / (nx * ny)); rf += 10 * Math.log10(Rr / (nx * ny)); st += 10 * Math.log10(S / 77 + 1e-12); rs += 10 * Math.log10(RS / 77);
  }
  const n = F.length; return { spread: spread / (n * ny), push: (aud - rf) / n, stage: (aud - st - rf + rs) / n };
}
const clamp = v => Math.max(0, Math.min(1, v));
export const WEIGHTS = [0.6, 0.27, 0.13];
/** Punteggio 0-100. Le scale sono scelte di progetto dichiarate, non grandezze fisiche. */
export function score(mt, ctx) {
  const u = { uni: clamp(1 - mt.spread / 6), push: clamp(1 - (20 * Math.log10(ctx.p.n) - mt.push) / 12), stage: ctx.m.cardioid ? 0.5 : clamp(mt.stage / 20) };
  return { u, total: 100 * ctx.p.prio.reduce((a, k, i) => a + WEIGHTS[i] * u[k], 0) };
}

const tryBuild = (t, pr, ctx) => { try { return { cfg: build(t, pr, ctx) }; } catch (e) { if (e instanceof No) return { why: e.message }; throw e; } };

/** Cerca i parametri migliori per un tipo. */
export function optimise(type, ctx) {
  const { p, m, c } = ctx; let best = null, why = null;
  const test = pr => { const r = tryBuild(type, pr, ctx); if (!r.cfg) { why = why || r.why; return; }
    const metrics = evaluate(r.cfg, ctx), sc = score(metrics, ctx); if (!best || sc.total > best.score + 1e-9) best = { ...r.cfg, metrics, u: sc.u, score: sc.total }; };
  const kind = type.replace(/^lr/, '').replace('Arc', '').toLowerCase();
  const rowsOpt = kind === 'ef' ? [2, 3, 4] : [['grad', 'rev'].includes(kind) ? 2 : 1];
  for (const rows of rowsOpt) {
    const cols = p.n / rows / (isLR(type) ? 2 : 1); if (cols % 1 || cols < 1) { why = why || `Con ${p.n} sub non si formano file uguali.`; continue; }
    let s = ctx.pitch; if (usesSpacing(type) && cols > 1) try { s = startSpacing(ctx, cols); } catch (e) { if (!(e instanceof No)) throw e; why = why || e.message; continue; }
    // 1 m tra le griglie come minimo di partenza, meno solo se lo impongono taglio o spazio
    const minG = m.d + SIDE_GAP, prefG = Math.max(minG, ROW_MIN); let gs = [0];
    if (kind === 'grad') gs = [Math.max(minG, Math.min(p.g, Math.floor(maxRowGap(p.fc, c) * 20) / 20, Math.floor((p.depth - m.d) * 20 + 1e-9) / 20))];
    if (kind === 'ef') { const hi = Math.min(p.g, (p.depth - m.d) / (rows - 1)); gs = []; for (let g = Math.ceil(prefG * 20) / 20; g <= hi + 1e-9; g += 0.05) gs.push(round(g)); if (!gs.length) gs = [Math.max(minG, Math.floor(hi * 20 + 1e-9) / 20)]; }
    const angs = usesArc(type) ? Array.from({ length: 13 }, (_, i) => 30 + i * 10) : [0];
    for (const g of gs) for (const ang of angs) test({ s, g, ang, rows });
  }
  return best || { type, name: TYPES[type], why: why || 'Non realizzabile con questi dati.' };
}

export function advise(p, model) {
  const ctx = context(p, model);
  if (p.n > ctx.maxSubs) return { ctx, error: { need: Math.ceil(p.n / ctx.link) * ctx.m.cps, max: ctx.maxSubs }, ok: [], out: [] };
  const list = (p.place === 'lati' ? ['lr', 'lrGrad', 'lrRev', 'lrEf'] : Object.keys(TYPES)).map(t => optimise(t, ctx));
  const ok = list.filter(x => x.boxes).sort((a, b) => b.score - a.score), out = list.filter(x => !x.boxes);
  return { ctx, ok, out };
}
/** Ricalcola una configurazione con parametri scelti a mano. */
export function rebuild(type, params, p, model) {
  const ctx = context(p, model), r = tryBuild(type, params, ctx); if (!r.cfg) return { why: r.why };
  const metrics = evaluate(r.cfg, ctx), sc = score(metrics, ctx); return { ...r.cfg, metrics, u: sc.u, score: sc.total };
}
export const DEFAULTS = {
  name: '', model: 'dbs182', gw: 1.1, gh: 0.6, gd: 0.7, gcps: 1, n: 6, link: 1, ampCh: 12, dsp: 'finale', procCh: 4,
  place: 'davanti', stageW: 12, stageD: 8, depth: 2.5, audW: 20, audD: 25, first: 4, fc: 90, temp: 20, s: 1.5, g: 1.5, off: 0,
  prio: ['uni', 'push', 'stage']
};
