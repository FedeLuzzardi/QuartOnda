// Testi tecnici ricavati dai numeri del motore. Nessun accesso all'interfaccia.
import { twoRows, usesArc, ROW_MIN, TYPES } from './engine.js';
export const num = (v, n = 1) => (Math.abs(v) < 0.5 * 10 ** -n ? 0 : v).toFixed(n).replace('.', ',').replace('-', '−');
export const sign = (v, n = 1) => (v > 0.5 * 10 ** -n ? '+' : '') + num(v, n);
const kind = t => t.replace(/^lr/, '').replace(/Arc|Phys|El$/g, '').toLowerCase();

export function why(k, list, ctx) {
  const p = ctx.p, out = [], lr = list.find(x => x.type === 'lr'), mt = k.metrics, first = p.prio[0];
  const best = { uni: Math.min(...list.map(x => x.metrics.spread)), push: Math.max(...list.map(x => x.metrics.push)), stage: Math.max(...list.map(x => x.metrics.stage)) };
  const isBest = { uni: mt.spread - best.uni < .06, push: best.push - mt.push < .06, stage: best.stage - mt.stage < .06 && !ctx.m.cardioid };
  const say = { uni: `lungo la larghezza del pubblico il livello varia in media di ±${num(mt.spread)} dB`, push: `in platea dà ${sign(mt.push)} dB rispetto a un solo sub`, stage: mt.stage > .5 ? `a pari livello in platea il palco riceve ${num(mt.stage)} dB in meno rispetto a un solo sub` : 'sul palco non toglie nulla rispetto a un solo sub' };
  const label = { uni: 'uniformità', push: 'spinta davanti', stage: 'silenzio sul palco' };
  if (first === 'stage' && ctx.m.cardioid) out.push('La direttività verso il palco dipende dal preset del costruttore e qui non è simulata.');
  else out.push(isBest[first] ? `È la migliore per ${label[first]}: ${say[first]}.` : `Per ${label[first]}, la tua prima priorità, ${say[first]}. La migliore arriva a ${first === 'uni' ? '±' + num(best.uni) : sign(best[first])} dB.`);
  if (k === list[0] && !isBest[first] && !(first === 'stage' && ctx.m.cardioid)) out.push('Sta al primo posto perché recupera sulle altre due priorità.');
  const other = p.prio.slice(1).filter(x => isBest[x]); if (other.length) out.push(`È anche la prima per ${other.map(x => label[x]).join(' e ')}.`);
  if (lr && k !== lr && first !== 'stage') { const d = lr.metrics.spread - mt.spread; if (Math.abs(d) > .3) out.push(d > 0 ? `Il classico L/R, con gli stessi sub, varia di ±${num(lr.metrics.spread)} dB.` : `È meno uniforme del L/R, che varia di ±${num(lr.metrics.spread)} dB.`); }
  if (first !== 'stage' && !ctx.m.cardioid && mt.stage > 6) out.push(`In più, a pari livello in platea, toglie ${num(mt.stage)} dB dal palco.`);
  return out.join(' ');
}

export function prosCons(k, ctx) {
  const { p, c, m } = ctx, pro = [], con = [], K = kind(k.type), lr = k.type.startsWith('lr');
  if (lr) { pro.push('Lascia libero il centro del palco.'); con.push('Tra i due lati si formano corridoi di somma e di cancellazione che cambiano con la frequenza.'); }
  if (k.type === 'lr') pro.push('Un solo delay per tutti i sub.');
  if (k.type === 'center') { pro.push('Una sola sorgente compatta: nessun corridoio di cancellazione.', 'Accoppiamento pieno tra i cabinet.'); con.push('Occupa il centro, dove di solito stanno i front fill.', 'Il palco riceve quanto il pubblico.'); }
  if (k.type === 'line') { pro.push('Nessun delay tra i sub, montaggio immediato.'); con.push('Più la linea è lunga e più stringe verso il centro al salire della frequenza.'); }
  if (k.type === 'arcPhys') { pro.push('Allarga la copertura senza usare delay.'); con.push(`Servono ${num(k.need, 2)} m di profondità e una posa precisa con angoli e arretramenti.`); }
  if (usesArc(k.type) && k.type !== 'arcPhys') { pro.push('Allarga la copertura con i sub in linea retta, e l\'angolo si corregge anche a montaggio finito.'); con.push(`Richiede ${new Set(k.groups.map(g => g.ms)).size} delay diversi.`); }
  if (K === 'grad') { const r = twoRows('grad', k.g, c); pro.push('In teoria dietro cancella a tutte le frequenze, se le due file hanno lo stesso livello.'); con.push(`Davanti la somma è massima a ${num(r.frontPeak, 0)} Hz e si annulla a ${num(r.frontNull, 0)} Hz.`, `Sotto ${num(r.band[0], 0)} Hz le due file rendono meno di una sola.`); }
  if (K === 'rev') { const r = twoRows('rev', k.g, c, ctx.off); pro.push('Meno profondità del gradiente con la stessa distanza tra le griglie.'); con.push(`Davanti la somma è massima a ${num(r.frontPeak, 0)} Hz e si annulla a ${num(r.frontNull, 0)} Hz.`, 'Il ritardo dipende dal centro acustico del cabinet, che la scheda tecnica non riporta: va trovato con la misura.'); }
  if (k.type === 'rev21') { pro.push('Occupa la profondità di un solo cabinet.', 'Due sub su tre spingono verso il pubblico.'); con.push('Con sub uguali e omnidirezionali dietro resta un sub su tre non cancellato: in teoria il calo si ferma a circa 10 dB rispetto ai tre sommati.', 'Il livello del sub girato va pareggiato con la misura.'); }
  if (K === 'ef') { pro.push('Davanti tutte le file sommano in fase a ogni frequenza.'); con.push(`Dietro cancella a fondo solo intorno a ${k.rows === 2 ? num(c / (4 * k.g), 0) + ' Hz' : k.rows === 3 ? `${num(c / (6 * k.g), 0)} e ${num(c / (3 * k.g), 0)} Hz` : `${num(c / (8 * k.g), 0)}, ${num(c / (4 * k.g), 0)} e ${num(3 * c / (8 * k.g), 0)} Hz`}.`, `Servono ${num(k.need, 2)} m di profondità.`); }
  if (!['grad', 'rev', 'ef', 'rev21'].includes(K) && !m.cardioid && k.type !== 'center') con.push('Sul palco arriva circa quanto davanti.');
  return { pro, con };
}

export function warnings(k, ctx) {
  const { p, c, m } = ctx, w = [];
  if (k.cols > 1 && !k.type.startsWith('lr') && k.s > c / (2 * p.fc) + .005) w.push(`Il passo di ${num(k.s, 2)} m supera mezza lunghezza d'onda a ${p.fc} Hz (${num(c / (2 * p.fc), 2)} m): possono nascere lobi laterali.`);
  if (['grad', 'ef'].includes(kind(k.type))) {
    if (k.g < ROW_MIN) w.push(`${num(k.g, 2)} m tra le griglie: la regola pratica chiede almeno 1 m. Qui ${k.g >= p.depth - m.d - .06 || k.rows > 2 ? 'lo impone lo spazio' : 'lo impone il taglio'}.`);
    else if (kind(k.type) === 'grad' && k.g < p.g - .04) w.push(`Distanza tra le file scesa da ${num(p.g, 2)} a ${num(k.g, 2)} m: ${k.g + m.d >= p.depth - .06 ? 'di più non entra nella profondità disponibile' : `oltre, a ${p.fc} Hz la somma davanti cala di più di 3 dB dal massimo`}.`);
  }
  if (kind(k.type) === 'rev' || kind(k.type) === 'grad') { const r = twoRows(kind(k.type), k.g, c, ctx.off), l = r.front(p.fc); if (l < 3 - .05) w.push(`A ${p.fc} Hz le due file davanti danno ${sign(l)} dB rispetto a una sola, contro +6 dB a ${num(r.frontPeak, 0)} Hz.`); }
  if (m.xo && p.fc > m.xo) w.push(`Taglio a ${p.fc} Hz oltre il limite di ${m.xo} Hz indicato per ${m.name}.`);
  if (m.cardioid) w.push(`${m.name} è già cardioide. L'app lo simula come omnidirezionale: il livello dietro sarà più basso di quello disegnato.`);
  if (p.place === 'davanti' && k.boxes.some(b => b.rev && b.y < .3)) w.push('La griglia dei sub girati guarda il palco da vicino: lascia aria davanti e togli i teli, altrimenti la cancellazione peggiora.');
  if (p.place === 'sotto') w.push(`Verifica la luce sotto il palco: il cabinet è alto ${num(m.h, 2)} m.`);
  return w;
}

export const MEASURE = {
  cardio: ['Microfono sul palco, in asse con i sub, a qualche metro dietro.', 'Accendi solo i sub non invertiti, trova il delay e salva la traccia.', 'Spegnili e accendi solo quelli invertiti, con delay e polarità della tabella. Le due fasi devono stare a 180°.', 'Pareggia i livelli: più sono uguali e più la cancellazione è profonda. Ritocca il delay a decimi di millisecondo.', 'Accendi tutto e controlla la somma davanti, in almeno tre posizioni.'],
  ef: ['Microfono davanti, in asse, oltre la prima fila.', 'Accendi una fila alla volta: le fasi devono sovrapporsi nella banda dei sub. Ritocca i delay finché coincidono.', 'Accendi tutto e verifica dietro, sul palco, la frequenza di cancellazione.', 'Controlla la somma davanti in almeno tre posizioni.'],
  plain: ['Verifica la polarità di ogni sub prima di accendere il gruppo.', 'Misura al centro, a un quarto e al bordo del pubblico, con il microfono a terra.', 'Se il bordo scende troppo, allarga l\'angolo o rivedi il passo.'],
  end: 'Per ultimo allinea il gruppo al main: microfono a terra, poco davanti alla regia.'
};
export const measureSteps = k => [...(/grad|rev/i.test(k.type) ? MEASURE.cardio : /ef/i.test(k.type) ? MEASURE.ef : MEASURE.plain), MEASURE.end];

/** Dove si trova un gruppo, in parole. */
export function where(k, g) {
  const rows = k.rows > 1 ? (k.rows === 2 ? ['Fila davanti', 'Fila dietro'] : Array.from({ length: k.rows }, (_, i) => i === 0 ? 'Fila 1, verso il pubblico' : i === k.rows - 1 ? `Fila ${i + 1}, verso il palco` : `Fila ${i + 1}`))[g.row] : k.type === 'rev21' ? (g.row ? 'Sub girati' : 'Sub dritti') : '';
  const same = k.groups.filter(x => x.row === g.row), i = same.indexOf(g); if (same.length < 2) return rows || 'Tutti i sub';
  const pos = i === 0 ? (g.ids.length === 1 ? 'al centro' : 'coppia centrale') : i === same.length - 1 ? 'alle estremità' : same.length === 3 ? 'intermedi' : `${i + 1}ª coppia dal centro`; return rows ? `${rows}, ${pos}` : pos[0].toUpperCase() + pos.slice(1);
}
export const rating = (key, v) => key === 'uni' ? (v <= 1.6 ? 'Ottima' : v <= 2.6 ? 'Buona' : v <= 3.6 ? 'Discreta' : 'Scarsa') : key === 'push' ? (v >= .8 ? 'Ottima' : v >= .65 ? 'Buona' : v >= .5 ? 'Discreta' : 'Scarsa') : (v >= 12 ? 'Ottimo' : v >= 7 ? 'Buono' : v >= 3 ? 'Discreto' : 'Scarso');

export function textSheet(k, ctx) {
  const { p, m } = ctx, L = [`${p.name || 'Progetto sub'}, ${TYPES[k.type]}`, `${p.n} × ${m.brand} ${m.name}, taglio ${p.fc} Hz`], g = [];
  if (!k.type.startsWith('lr') && k.cols > 1) g.push(`passo ${num(k.s, 2)} m tra i centri`); if (k.rows > 1 || k.type === 'rev21') g.push(`${num(k.g, 2)} m tra le griglie`); if (k.sag) g.push(`arretramento ${num(k.sag, 2)} m agli estremi`); if (g.length) L.push(g.join(', ')); L.push('');
  k.groups.forEach(q => L.push(`${q.name}, sub ${q.ids.join(', ')} (${where(k, q).toLowerCase()}${q.rev ? ', girati verso il palco' : ''}): ${num(q.ms, 2)} ms, polarità ${q.pol < 0 ? 'INVERSA' : 'normale'}`));
  L.push('', 'Numerazione da sinistra vista dalla regia, prima la fila davanti.', 'Delay teorici a 20 °C, da verificare con la misura.'); return L.join('\n');
}
