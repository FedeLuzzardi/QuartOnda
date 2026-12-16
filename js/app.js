import * as E from './engine.js';
import { MODELS, modelById } from './models.js';
import { num, sign, why, prosCons, warnings, measureSteps, textSheet } from './advice.js';
import { drawPlan, planHeight, drawMap, mapView, drawSono, THEMES, RAMP, tape } from './draw.js';
import { sheetCanvas, toBlob, toPdf } from './sheet.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('quartonda.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('quartonda.' + k, JSON.stringify(v)); return true; } catch { return false; } } };
const theme = () => THEMES[document.documentElement.dataset.mode] || THEMES.sole;

// EMBED: versione di prova dentro claude.ai, senza service worker, condivisione di sistema e link.
const EMBED = globalThis.QO_EMBED === true; let saver = null;
if (EMBED && globalThis.claude?.use) claude.use('downloads').then(x => { saver = x; }).catch(() => {});

/* ---------- campi: min, max, passo, decimali, unità ---------- */
const F = {
  n: ['Quantità', 1, 24, 1, 0, ''], link: ['Sub in link per linea', 1, 4, 1, 0, ''], gw: ['Larghezza cabinet', .3, 2, .01, 2, 'm'], gh: ['Altezza cabinet', .3, 2, .01, 2, 'm'], gd: ['Profondità cabinet', .3, 2, .01, 2, 'm'], gcps: ['Canali di finale per sub', 1, 4, 1, 0, ''],
  ampCh: ['Canali di finale', 1, 64, 1, 0, ''], procCh: ['Canali di processore', 1, 32, 1, 0, ''],
  stageW: ['Larghezza del palco', 3, 60, .5, 1, 'm'], stageD: ['Profondità del palco', 2, 40, .5, 1, 'm'], depth: ['Profondità per i sub', .4, 12, .1, 2, 'm'], first: ['Dal filo palco alla prima fila', 1, 30, .5, 1, 'm'], audW: ['Larghezza del pubblico', 4, 120, 1, 1, 'm'], audD: ['Profondità del pubblico', 4, 150, 1, 1, 'm'],
  fc: ['Frequenza di taglio', 50, 160, 5, 0, 'Hz'], temp: ['Temperatura dell\'aria', -20, 50, 1, 0, '°C'], s: ['Passo tra i sub', .6, 4, .05, 2, 'm'], g: ['Distanza tra le file', .6, 4, .05, 2, 'm'], off: ['Centro acustico davanti alla griglia', 0, 1, .01, 2, 'm']
};
const HINT = { depth: 'Cabinet compreso', s: 'Tra i centri, valore di partenza', g: 'Da griglia a griglia, valore di partenza', off: 'Solo per i sub girati. 0 se non l\'hai misurato' };
const clean = (k, v, d) => { const [, lo, hi, , dec] = F[k]; v = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v; return Number.isFinite(v) ? +Math.min(hi, Math.max(lo, v)).toFixed(dec) : d; };
function sanitize(o = {}) {
  const p = { ...E.DEFAULTS }; for (const k in F) p[k] = clean(k, o[k] ?? p[k], p[k]);
  p.name = String(o.name || '').slice(0, 60); p.model = MODELS.some(m => m.id === o.model) ? o.model : p.model;
  p.dsp = o.dsp === 'esterno' ? 'esterno' : 'finale'; p.place = ['davanti', 'sotto', 'lati'].includes(o.place) ? o.place : 'davanti';
  p.prio = Array.isArray(o.prio) && [...o.prio].sort().join() === 'push,stage,uni' ? o.prio : [...E.DEFAULTS.prio]; return p;
}
const cleanSel = s => s && Object.hasOwn(E.TYPES, s.type) ? { type: s.type, params: s.params && typeof s.params === 'object' ? { s: +s.params.s || 1.5, g: +s.params.g || 1.5, ang: Math.max(0, Math.min(150, +s.params.ang || 0)), rows: [2, 3, 4].includes(s.params.rows) ? s.params.rows : 2 } : null } : null;

/* ---------- stato ---------- */
let projects = store.get('projects', []); if (!Array.isArray(projects)) projects = [];
projects = projects.filter(x => x && x.id).map(x => ({ id: String(x.id), p: sanitize(x.p), sel: cleanSel(x.sel), t: +x.t || 0 }));
const fresh = () => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), p: sanitize(), sel: null, t: Date.now() });
let cur = projects.find(x => x.id === store.get('current', '')) || projects[0]; if (!cur) { cur = fresh(); projects.push(cur); }
let res = null, shown = null, ctx = null, freq = 63, view = 'map', pick = null, saveFail = false;
const save = () => { cur.t = Date.now(); const ok = store.set('projects', projects) && store.set('current', cur.id); if (!ok && !saveFail) { saveFail = true; toast('Salvataggio non riuscito: memoria del browser non disponibile.'); } };

/* ---------- avvisi ---------- */
let tt; function toast(msg, act, fn) { const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button type="button">${esc(act)}</button>` : ''}`; t.classList.add('on'); if (act) $('button', t).onclick = () => { t.classList.remove('on'); fn(); }; clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 7000 : 3500); }

/* ---------- componenti ---------- */
const stepper = (k, v, label, hint, scope = 'p') => { const [l, , , , dec, u] = F[k]; label = label || l; const id = `${scope}-${k}`;
  return `<div class="f"><label for="${id}">${label}${hint || HINT[k] ? `<small>${hint || HINT[k]}</small>` : ''}</label>${stepBox(id, k, v, dec, u, label)}</div>`; };
const stepBox = (id, k, v, dec, u, label) => `<div class="st" data-k="${k}"><button type="button" data-d="-1" aria-label="Diminuisci ${esc(label)}">−</button><span class="v ${u ? 'u' : ''}"><input id="${id}" inputmode="decimal" autocomplete="off" value="${num(v, dec)}">${u}</span><button type="button" data-d="1" aria-label="Aumenta ${esc(label)}">+</button></div>`;
/** Collega i selettori numerici: tocco, pressione prolungata, scrittura. */
function bindSteppers(root, spec, get, set) {
  $$('.st', root).forEach(box => { const k = box.dataset.k, inp = $('input', box), [, lo, hi, stp, dec] = spec[k];
    const put = v => { v = +Math.min(hi, Math.max(lo, v)).toFixed(dec); inp.value = num(v, dec); set(k, v); };
    inp.onfocus = () => inp.select(); inp.onchange = () => { const v = parseFloat(inp.value.replace(',', '.').replace('−', '-')); Number.isFinite(v) ? put(v) : inp.value = num(get(k), dec); }; inp.onkeydown = e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); move(e.key === 'ArrowUp' ? 1 : -1); } if (e.key === 'Enter') inp.blur(); };
    const move = d => { const v = get(k) / stp; put((d > 0 ? Math.floor(v + 1e-6) + 1 : Math.ceil(v - 1e-6) - 1) * stp); };
    $$('button', box).forEach(b => { let t, held; const stop = () => clearTimeout(t); b.onpointerdown = () => { held = false; const rep = w => { t = setTimeout(() => { held = true; move(+b.dataset.d); rep(90); }, w); }; rep(450); }; b.onpointerup = b.onpointerleave = b.onpointercancel = stop; b.onclick = () => { stop(); if (!held) move(+b.dataset.d); held = false; }; b.oncontextmenu = e => e.preventDefault(); });
  });
}
const seg = (k, v, opts, label) => `<div class="seg" role="group" aria-label="${label}" data-seg="${k}">${opts.map(([id, t]) => `<button type="button" data-v="${id}" aria-pressed="${v === id}">${t}</button>`).join('')}</div>`;

/* ---------- progetto ---------- */
const PRIO = { uni: ['Uniformità', 'Stesso livello lungo la larghezza'], push: ['Spinta davanti', 'Più livello in platea a parità di sub'], stage: ['Silenzio sul palco', 'Meno basse verso i microfoni'] };
function renderForm() {
  const p = cur.p, m = modelById(p.model), open = $('#v-progetto details')?.open; const brands = [...new Set(MODELS.map(x => x.brand))];
  $('#v-progetto').innerHTML = `<h1>Progetto</h1>
  <div class="f wide" style="margin-top:10px"><label for="pname">Nome dell'evento</label><input class="txt" id="pname" maxlength="60" autocomplete="off" value="${esc(p.name)}"></div>
  <fieldset><legend>Subwoofer</legend><div class="f wide"><label for="model">Modello</label><select id="model">${brands.map(b => `<optgroup label="${b}">${MODELS.filter(x => x.brand === b).map(x => `<option value="${x.id}" ${x.id === p.model ? 'selected' : ''}>${x.name}</option>`).join('')}</optgroup>`).join('')}</select></div>
  <p class="data">${m.generic ? m.note : `${num(m.w * 1000, 0)} × ${num(m.h * 1000, 0)} × ${num(m.d * 1000, 0)} mm (L × A × P), ${num(m.kg, 1).replace(',0', '')} kg, ${m.z}. ${m.band}. ${m.cps} ${m.cps > 1 ? 'canali' : 'canale'} di finale per sub. <a href="${m.url}" target="_blank" rel="noopener">${m.src2 || 'Scheda del costruttore'}</a>`}</p>
  ${stepper('n', p.n)}${m.generic ? ['gw', 'gh', 'gd', 'gcps'].map(k => stepper(k, p[k])).join('') : ''}${m.maxLink > 1 ? stepper('link', Math.min(p.link, m.maxLink), null, m.linkSrc) : `<p class="data">Un sub per linea. ${m.linkSrc}.</p>`}</fieldset>
  <fieldset><legend>Finali ed elaborazione</legend>${stepper('ampCh', p.ampCh)}<div class="f wide"><span class="lb">Delay e polarità</span>${seg('dsp', p.dsp, [['finale', 'DSP del finale'], ['esterno', 'Processore esterno']], 'Delay e polarità')}</div>${p.dsp === 'esterno' ? stepper('procCh', p.procCh) : ''}<div id="cap"></div></fieldset>
  <fieldset><legend>Palco e pubblico</legend><div class="f wide"><span class="lb">Posizione dei sub</span>${seg('place', p.place, [['davanti', 'Davanti al palco'], ['sotto', 'Sotto il palco'], ['lati', 'Ai lati, sotto il PA']], 'Posizione dei sub')}</div>${['depth', 'stageW', 'stageD', 'first', 'audW', 'audD'].map(k => stepper(k, p[k])).join('')}</fieldset>
  <fieldset><legend>Banda e aria</legend>${stepper('fc', p.fc)}${stepper('temp', p.temp, null, `<span id="cs"></span>`)}<details class="more"${open ? ' open' : ''}><summary>Valori di partenza</summary>${['s', 'g', 'off'].map(k => stepper(k, p[k])).join('')}<p class="note">Passo e distanza partono da 1,50 m. Il calcolo li riduce se lo chiedono il taglio o lo spazio, e lo segnala.</p></details></fieldset>
  <fieldset><legend>Priorità</legend><p class="lead">Tocca una voce per portarla al primo posto.</p><ol class="prio">${p.prio.map((k, i) => `<li><button type="button" data-prio="${k}"><b>${i + 1}</b><span>${PRIO[k][0]}<small>${PRIO[k][1]}</small></span></button></li>`).join('')}</ol></fieldset>
  <div class="stick"><a class="go" href="#proposte">Vedi le proposte</a></div>`;
  const root = $('#v-progetto'); bindSteppers(root, F, k => k === 'link' ? Math.min(p.link, m.maxLink) : p[k], (k, v) => { p[k] = v; changed(); });
  $('#pname').oninput = e => { p.name = e.target.value.slice(0, 60); save(); head(); }; $('#model').onchange = e => { p.model = e.target.value; p.link = 1; cur.sel = null; changed(); renderForm(); $('#model').focus(); };
  $$('[data-seg] button', root).forEach(b => b.onclick = () => { const k = b.parentNode.dataset.seg; p[k] = b.dataset.v; changed(); renderForm(); $(`[data-seg=${k}] [data-v=${b.dataset.v}]`).focus({ preventScroll: true }); });
  $$('[data-prio]', root).forEach(b => b.onclick = () => { const k = b.dataset.prio; p.prio = [k, ...p.prio.filter(x => x !== k)]; cur.sel = null; changed(); renderForm(); $(`[data-prio=${k}]`).focus({ preventScroll: true }); }); capacity();
}
function capacity() {
  const p = cur.p, c = E.context(p, modelById(p.model)), bad = p.n > c.maxSubs, el = $('#cap'); if (!el) return; const name = c.m.generic ? 'sub' : c.m.name;
  el.innerHTML = `<p class="state ${bad ? 'bad' : ''}">${p.ampCh} canali pilotano fino a ${c.maxSubs} ${esc(name)}${c.link > 1 ? ` con ${c.link} sub per linea` : ''}.${bad ? ` Per ${p.n} ne servono ${Math.ceil(p.n / c.link) * c.m.cps}.` : ''}</p>`; $('#cs').textContent = `Velocità del suono ${num(c.c, 1)} m/s`;
}
function head() { $('#projName').textContent = cur.p.name || 'Senza nome'; }

/* ---------- calcolo in un worker, con ripiego ---------- */
let worker = null, job = 0, deb; try { worker = EMBED ? new Worker(URL.createObjectURL(new Blob([globalThis.QO_WORKER], { type: 'text/javascript' }))) : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); worker.onmessage = e => { if (e.data.id === job && e.data.r) got(e.data.r); else if (e.data.err) { worker = null; compute(); } }; worker.onerror = () => { worker = null; compute(); }; } catch { worker = null; }
function changed() { if (cur.sel) cur.sel.params = null; save(); capacity(); head(); $('#v-proposte').classList.add('busy'); clearTimeout(deb); deb = setTimeout(compute, 180); }
function compute() { job++; if (worker) worker.postMessage({ id: job, p: cur.p }); else got(E.advise(cur.p, modelById(cur.p.model))); }
function got(r) { res = r; ctx = r.ctx; $('#v-proposte').classList.remove('busy'); renderList(); select(); }

/* ---------- proposte ---------- */
const metrics = k => `<dl class="mt"><div><dt>Scarto laterale</dt><dd>±${num(k.metrics.spread)} dB</dd><i><b style="width:${k.u.uni * 100}%"></b></i></div><div><dt>In platea</dt><dd>${sign(k.metrics.push)} dB</dd><i><b style="width:${k.u.push * 100}%"></b></i></div><div><dt>Sul palco</dt>${ctx.m.cardioid ? '<dd>preset</dd>' : `<dd>${sign(-k.metrics.stage)} dB</dd><i><b style="width:${k.u.stage * 100}%"></b></i>`}</div></dl>`;
function renderList() {
  const el = $('#v-proposte'), p = cur.p;
  if (res.error) { el.innerHTML = `<h1>Proposte</h1><p class="state bad">Per ${p.n} sub servono ${res.error.need} canali di finale, ne hai ${p.ampCh}.${res.error.max ? ` Con questi ne piloti ${res.error.max}.` : ''}</p><p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">${res.error.max ? `<button class="btn" id="fixN">Usa ${res.error.max} sub</button>` : ''}<button class="btn" id="fixC">Porta i canali a ${res.error.need}</button></p>`;
    if ($('#fixN')) $('#fixN').onclick = () => { p.n = res.error.max; changed(); renderForm(); }; $('#fixC').onclick = () => { p.ampCh = Math.min(64, res.error.need); changed(); renderForm(); }; return; }
  el.innerHTML = `<h1>Proposte</h1><p class="lead">${p.n} × ${esc(ctx.m.name)}, taglio a ${p.fc} Hz. In ordine di ${p.prio.map(k => PRIO[k][0].toLowerCase()).join(', ')}.</p>
  ${res.ok.length ? `<ol class="list">${res.ok.map((k, i) => `<li><a href="#config-${k.type}" data-t="${k.type}"><span class="hd"><span class="rank">${i + 1}</span><h2>${k.name}</h2></span>${i < 3 ? `<canvas class="thumb" data-i="${i}" aria-hidden="true"></canvas>` : ''}${metrics(k)}${i < 3 ? `<p>${esc(why(k, res.ok, ctx))}</p>` : ''}</a></li>`).join('')}</ol><p class="key">Valori teorici medi da ${num(E.bandFreqs(p, ctx.m)[0], 0)} a ${p.fc} Hz, in campo libero. Platea e palco sono riferiti a un solo sub al centro, il palco a pari livello in platea.</p>` : '<p class="state bad">Con questi dati nessuna configurazione è realizzabile. Qui sotto trovi il motivo per ognuna.</p>'}
  ${res.out.length ? `<details class="more" ${res.ok.length ? '' : 'open'}><summary>Non realizzabili (${res.out.length})</summary><ul class="out">${res.out.map(k => `<li>${k.name}<span>${esc(k.why)}</span></li>`).join('')}</ul></details>` : ''}`; thumbs();
}
function setup(c, W, H) { const d = Math.min(devicePixelRatio || 1, 2.5); c.width = Math.round(W * d); c.height = Math.round(H * d); c.style.width = W + 'px'; c.style.height = H + 'px'; const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); return g; }
function thumbs() {
  if (!res?.ok.length) return; const cs = $$('.thumb'); if (!cs[0]?.parentNode.clientWidth) return; const T = theme(), W = Math.floor($('.list').clientWidth) - ($('.list a').offsetWidth > $('.list').clientWidth ? 6 : 0);
  cs.forEach(c => { const k = res.ok[+c.dataset.i], m = ctx.m, hw = Math.max(cur.p.stageW / 2, ...k.boxes.map(b => Math.abs(b.x) + m.w)) + .4, S = Math.min(W / (2 * hw), 46), ys = k.boxes.flatMap(b => [b.y, b.y + (b.rev ? m.d : -m.d)]), y0 = Math.min(-.5, ...ys) - .3, y1 = Math.max(.2, ...ys) + .4, H = (y1 - y0) * S, g = setup(c, W, H);
    g.fillStyle = T.stage; g.fillRect(0, 0, W, H); g.fillStyle = T.bg; g.fillRect(0, -y0 * S, W, H); const sw = cur.p.stageW * S; g.fillStyle = T.bg; g.fillRect(0, 0, (W - sw) / 2, H); g.fillRect((W + sw) / 2, 0, W, H); g.fillStyle = T.ink; g.fillRect((W - sw) / 2, -y0 * S - 1, sw, 2);
    k.boxes.forEach(b => { g.save(); g.translate(W / 2 + b.x * S, (b.y - y0) * S); g.rotate(-b.ang * Math.PI / 180 + (b.rev ? Math.PI : 0)); g.fillStyle = tape(b.proc); g.strokeStyle = T.ink; g.lineWidth = 1.2; const w = m.w * S, d = m.d * S; g.fillRect(-w / 2, -d, w, d); g.strokeRect(-w / 2, -d, w, d); g.fillStyle = T.ink; g.fillRect(-w / 2, -3, w, 3); g.restore(); }); });
}

/* ---------- dettaglio ---------- */
function select() {
  if (!res || res.error || !res.ok.length) { shown = null; $('#v-dettaglio').innerHTML = `<a class="back" href="#proposte">Torna alle proposte</a><h1>Nessuna configurazione</h1><p class="lead">Completa il progetto per vedere disegno, delay e direttività.</p>`; return; }
  const t = cur.sel?.type, base = res.ok.find(k => k.type === t) || res.ok[0]; shown = base;
  if (cur.sel?.params && base.type === t) { const r = E.rebuild(t, cur.sel.params, cur.p, modelById(cur.p.model)); if (r.boxes) shown = r; }
  $$('.list a').forEach(a => a.toggleAttribute('aria-current', a.dataset.t === shown.type)); renderDetail();
}
const DF = { s: ['Passo', .4, 6, .05, 2, 'm'], g: ['Distanza', .4, 4, .05, 2, 'm'], ang: ['Angolo', 0, 150, 5, 0, '°'] };
const rowsTable = k => `<div class="tw"><table><thead><tr><th>Sub</th><th>Proc.</th><th>Finale</th><th class="r">Delay ms</th><th>Pol.</th><th class="r">dB</th></tr></thead><tbody>${k.boxes.map(b => `<tr><td><span class="id" style="background:${tape(b.proc)}">${b.id}${b.rev ? ' G' : ''}</span></td><td>${b.proc}</td><td>${b.amp.join('+')}</td><td class="r big"><span class="ver">${num(b.ms, 2)}</span></td><td>${b.pol < 0 ? '<span class="inv">Inv</span>' : 'Norm'}</td><td class="r"><span class="ver">${num(b.gain, 1)}</span></td></tr>`).join('')}</tbody></table></div>`;
const posTable = k => `<div class="tw"><table><thead><tr><th>Sub</th><th class="r">Dall'asse</th><th class="r">Dal filo palco</th><th class="r">Rotazione</th></tr></thead><tbody>${k.boxes.map(b => `<tr><td><span class="id" style="background:${tape(b.proc)}">${b.id}</span></td><td class="r">${num(Math.abs(b.x), 2)} m ${b.x < -.005 ? 'sx' : b.x > .005 ? 'dx' : ''}</td><td class="r">${num(Math.abs(b.y), 2)} m ${b.y < -.005 ? 'dentro' : b.y > .005 ? 'fuori' : ''}</td><td class="r">${b.rev ? 'girato 180°' : Math.abs(b.ang) > .05 ? num(Math.abs(b.ang), 1) + '° ' + (b.ang < 0 ? 'sx' : 'dx') : '0°'}</td></tr>`).join('')}</tbody></table></div>`;
function renderDetail() {
  const k = shown, pc = prosCons(k, ctx), w = warnings(k, ctx), ctl = [];
  if (E.usesSpacing(k.type) && k.cols > 1) ctl.push(['s', 'Passo tra i sub']); if (E.usesGap(k.type)) ctl.push(['g', 'Distanza tra le griglie']); if (E.usesArc(k.type)) ctl.push(['ang', 'Angolo dell\'arco']);
  $('#v-dettaglio').innerHTML = `<a class="back" href="#proposte">Torna alle proposte</a><h1>${k.name}</h1><p class="why">${esc(why(k, res.ok, ctx))}</p>${metrics(k)}${w.length ? `<ul class="warn">${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  <div class="sub"><h2>Pianta quotata</h2><div class="plate"><canvas id="plan" role="img" aria-label="Pianta dall'alto con ${k.boxes.length} sub. Le quote sono nella tabella Quote di posa."></canvas></div><p class="key">Il colore indica il canale di processore, il bordo spesso la griglia, il segno − la polarità inversa.</p></div>
  ${ctl.length ? `<div class="sub"><h2>Regolazione</h2>${ctl.map(([c, l]) => `<div class="f"><label for="d-${c}">${l}</label>${stepBox('d-' + c, c, c === 'ang' ? k.ang : k[c], DF[c][4], DF[c][5], l)}</div>`).join('')}<p class="state bad" id="dmsg" hidden></p>${cur.sel?.params ? '<p style="margin-top:12px"><button class="btn" id="reset" type="button">Torna al valore proposto</button></p>' : ''}${k.R && Number.isFinite(k.R) ? `<p class="note">Raggio ${num(k.R, 2)} m${k.sag ? `, arretramento agli estremi ${num(k.sag, 2)} m` : ', misurato dalla sorgente virtuale dietro la linea'}.</p>` : ''}</div>` : ''}
  <div class="sub"><h2>Canali</h2>${rowsTable(k)}<p class="key"><span class="ver">Tratteggio</span>: calcolo teorico, da verificare con la misura. ${k.boxes.some(b => b.rev) ? 'G indica un sub girato verso il palco. ' : ''}In uso ${k.ampUsed} canali di finale su ${cur.p.ampCh}, ${k.procUsed} di elaborazione.</p></div>
  <div class="sub"><h2>Direttività</h2>${seg('view', view, [['map', 'Livello in pianta'], ['sono', 'Angolo e frequenza']], 'Vista della direttività')}<div class="fr"><output class="hz" id="hz"></output><svg class="wave" id="wave" aria-hidden="true"><path/></svg><input type="range" id="fq" min="25" max="160" step="1" value="${freq}" aria-label="Frequenza"><p id="lam"></p></div><div class="plate"><canvas id="map" role="img" aria-label="Mappa del livello teorico"></canvas></div><div class="ramp" aria-hidden="true">${RAMP.map((c, i) => `<i style="background:${c}"></i>`).join('')}${RAMP.map((_, i) => `<span>${i ? '−' + i * 3 : 0}</span>`).join('')}</div><p class="key" id="mapkey"></p></div>
  <div class="sub"><h2>Quote di posa</h2>${posTable(k)}<p class="key">Al centro della griglia, sinistra e destra viste dalla regia.</p></div>
  <div class="sub two"><div><h2>A favore</h2><ul class="pc">${pc.pro.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><div><h2>Contro</h2><ul class="pc con">${pc.con.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
  <div class="sub"><h2>Verifica con la misura</h2><ol class="ms">${measureSteps(k).map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>
  <div class="stick share"><button class="go" id="share" type="button">Condividi la scheda</button><button class="btn" id="copy" type="button">Copia testo</button></div>`;
  const root = $('#v-dettaglio'); bindSteppers(root, DF, c => c === 'ang' ? shown.ang : shown[c], (c, v) => { const params = { s: shown.s, g: shown.g, ang: shown.ang, rows: shown.rows, ...(cur.sel?.params || {}), [c]: v }, r = E.rebuild(shown.type, params, cur.p, modelById(cur.p.model));
    if (r.why) { const m = $('#dmsg'); m.hidden = false; m.textContent = r.why; $(`#d-${c}`).value = num(c === 'ang' ? shown.ang : shown[c], DF[c][4]); return; } cur.sel = { type: shown.type, params }; save(); shown = r; const y = scrollY, yy = root.scrollTop, id = document.activeElement?.closest('.st')?.dataset.k, d = document.activeElement?.dataset?.d; renderDetail(); scrollTo(0, y); root.scrollTop = yy; if (id) $(`.st[data-k=${id}] ${d ? `[data-d="${d}"]` : 'input'}`, root)?.focus({ preventScroll: true }); });
  if ($('#reset')) $('#reset').onclick = () => { cur.sel.params = null; save(); select(); };
  $$('[data-seg=view] button', root).forEach(b => b.onclick = () => { view = b.dataset.v; $$('[data-seg=view] button', root).forEach(x => x.setAttribute('aria-pressed', x === b)); paintMap(); });
  $('#fq').oninput = e => { freq = +e.target.value; paintFreq(); cancelAnimationFrame(raf); raf = requestAnimationFrame(paintMap); };
  $('#map').onclick = e => { if (view !== 'map') return; const r = e.target.getBoundingClientRect(), v = mapView(r.width, ctx); pick = { x: (e.clientX - r.left) / v.S - v.hw, y: (e.clientY - r.top) / v.S + v.y0 }; paintMap(); };
  $('#share').onclick = shareDialog; $('#copy').onclick = () => copy(textSheet(k, ctx), 'Testo copiato'); paint();
}
let raf; function paint() { if (!shown || !$('#plan')) return; const W = $('.plate').clientWidth; if (!W) return; const H = planHeight(W, shown, ctx); document.fonts.ready.then(() => { const c = $('#plan'); if (c) drawPlan(setup(c, W, H), W, H, shown, ctx, theme()); }); paintFreq(); paintMap(); }
function paintFreq() {
  const q = $('#hz'), lam = ctx.c / freq; q.innerHTML = `${freq}<small> Hz</small>`; q.style.fontStretch = Math.round(Math.max(50, Math.min(150, 50 + 100 * (lam - 2.1) / 8))) + '%';
  const s = $('#wave'), W = s.clientWidth || 180, S = 22, L = lam * S; let d = ''; for (let x = 0; x <= W; x += 2) d += `${x ? 'L' : 'M'}${x} ${(17 - 13 * Math.sin(2 * Math.PI * x / L)).toFixed(1)}`; $('path', s).setAttribute('d', d);
  $('#lam').textContent = `Lunghezza d'onda ${num(lam, 2)} m, un quarto ${num(lam / 4, 2)} m.${freq > cur.p.fc ? ' Oltre il taglio impostato.' : ''}`;
}
function paintMap() {
  const c = $('#map'); if (!c) return; const W = c.parentNode.clientWidth; if (!W) return;
  if (view === 'map') { const v = mapView(W, ctx); drawMap(setup(c, W, v.H), W, shown, ctx, freq, theme(), 1, pick); $('#mapkey').textContent = `Livello in dB rispetto al punto più forte del pubblico a ${freq} Hz. Ogni colore copre 3 dB. Tocca la mappa per leggere un punto.`; }
  else { const H = Math.min(420, Math.max(300, W * .62)); drawSono(setup(c, W, H), W, H, shown, ctx, freq, theme()); $('#mapkey').textContent = 'Livello in dB rispetto alla direzione più forte, frequenza per frequenza, a grande distanza. Linea continua: frequenza scelta. Tratteggio: taglio.'; }
}

/* ---------- condivisione ---------- */
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
function projectLink() { const d = {}; for (const k in cur.p) if (JSON.stringify(cur.p[k]) !== JSON.stringify(E.DEFAULTS[k])) d[k] = cur.p[k]; return `${location.origin}${location.pathname}#apri-${b64(JSON.stringify({ p: d, s: { type: shown.type, params: cur.sel?.params || null } }))}`; }
async function copy(t, ok) { try { await navigator.clipboard.writeText(t); toast(ok); } catch { dialog('Copia manuale', `<textarea class="txt" style="height:220px;padding:10px;font-weight:400" readonly>${esc(t)}</textarea>`); const a = $('#dlg textarea'); a.focus(); a.select(); } }
const fname = () => `Scheda sub ${(cur.p.name || 'progetto').normalize('NFD').replace(/[^\w -]/g, '').trim() || 'progetto'} ${E.TYPES[shown.type].replace(/[^\w -]/g, ' ')}`;
async function give(blob, name) {
  if (EMBED) {
    if (saver) { try { await saver.save({ filename: name, data: blob }); toast('Scheda salvata'); } catch { toast('Salvataggio annullato o non consentito qui.'); } return; }
    if (blob.type.startsWith('image/')) { const u = URL.createObjectURL(blob); dialog('Scheda di montaggio', `<img src="${u}" alt="Scheda di montaggio" style="width:100%;display:block"><p class="note">Tieni premuta l'immagine per salvarla.</p>`); } else toast('Qui il PDF non si può salvare. Usa Immagine.'); return;
  }
  const f = new File([blob], name, { type: blob.type }); if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Scheda salvata nei download');
}
function dialog(title, body) { const d = $('#dlg'); d.innerHTML = `<div class="dh"><h2>${title}</h2><button class="btn" style="border-color:transparent" type="button" data-close>Chiudi</button></div><div class="db">${body}</div>`; $('[data-close]', d).onclick = () => d.close(); if (!d.open) d.showModal(); return d; }
$('#dlg').onclick = e => { if (e.target.id === 'dlg') e.target.close(); };
async function shareDialog() {
  const d = dialog('Condividi la scheda', `<div class="opts"><button class="go" data-a="pdf">PDF per chi monta</button><button class="btn" data-a="png">Immagine</button><button class="btn" data-a="txt">Testo per WhatsApp</button>${EMBED ? '' : '<button class="btn" data-a="url">Link al progetto</button>'}</div><p class="note">${EMBED ? 'Il link al progetto è disponibile nella versione su GitHub.' : 'Il link contiene tutto il progetto e si apre in Quartonda su qualsiasi dispositivo. Nessun dato passa da un server.'}</p>`);
  const sheet = sheetCanvas(shown, ctx); let png, pdf; sheet.then(async c => { png = await toBlob(c); pdf = await toPdf(c); });
  $$('[data-a]', d).forEach(b => b.onclick = async () => { const a = b.dataset.a; if (a === 'txt') { d.close(); return copy(textSheet(shown, ctx), 'Testo copiato'); } if (a === 'url') { const u = projectLink(); d.close(); if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: cur.p.name || 'Progetto sub', url: u }); return; } catch (e) { if (e.name === 'AbortError') return; } } return copy(u, 'Link copiato'); }
    const c = await sheet; if (a === 'png') await give(png || await toBlob(c), fname() + '.png'); else await give(pdf || await toPdf(c), fname() + '.pdf'); });
}

/* ---------- progetti ---------- */
function projectsDialog() {
  const list = [...projects].sort((a, b) => b.t - a.t); const d = dialog('Progetti', `<div class="opts" style="grid-template-columns:1fr 1fr"><button class="go" id="pnew">Nuovo</button><button class="btn" id="pdup">Duplica</button></div><ul class="pl" style="margin-top:10px">${list.map(x => `<li><button class="o" data-o="${esc(x.id)}" ${x === cur ? 'aria-current="true"' : ''}>${esc(x.p.name || 'Progetto senza nome')}<small>${x.p.n} × ${esc(modelById(x.p.model).name)}, ${new Date(x.t).toLocaleDateString('it-IT')}</small></button><button class="x" data-x="${esc(x.id)}" aria-label="Elimina ${esc(x.p.name || 'progetto senza nome')}">Elimina</button></li>`).join('')}</ul><p class="note">I progetti restano su questo dispositivo. ${EMBED ? '' : 'Per portarli altrove usa il link dalla scheda.'}</p>`);
  const open = x => { cur = x; pick = null; save(); d.close(); renderForm(); head(); compute(); };
  $('#pnew').onclick = () => { const x = fresh(); projects.push(x); open(x); location.hash = '#progetto'; }; $('#pdup').onclick = () => { const x = { ...structuredClone(cur), id: fresh().id }; x.p.name = (`${cur.p.name || 'Progetto'} copia`).slice(0, 60); projects.push(x); open(x); };
  $$('[data-o]', d).forEach(b => b.onclick = () => open(projects.find(x => x.id === b.dataset.o)));
  $$('[data-x]', d).forEach(b => b.onclick = () => { const i = projects.findIndex(x => x.id === b.dataset.x), [x] = projects.splice(i, 1); if (x === cur) { cur = projects[0] || fresh(); if (!projects.length) projects.push(cur); renderForm(); head(); compute(); } store.set('projects', projects); store.set('current', cur.id); d.close(); toast('Progetto eliminato', 'Annulla', () => { projects.push(x); cur = x; save(); renderForm(); head(); compute(); }); });
}
function infoDialog() {
  dialog('Metodo, limiti e fonti', `<p>Ogni sub è trattato come una sorgente puntiforme omnidirezionale su un piano, in campo libero. Il livello in un punto è la somma delle onde di tutti i sub, con distanza, delay, polarità e guadagno.</p>
  <h3>Cosa è calcolo e cosa va misurato</h3><p>Distanze, angoli e canali sono geometria e conteggio. Delay, livelli e frequenze di cancellazione sono teorici: vanno confermati con la misura sul posto.</p>
  <h3>Cosa non c'è nel modello</h3><p>Pareti, palco, riflessioni, vento, differenze tra i cabinet, direttività propria del sub, fase e filtri del preset, allineamento con il main. Vicino ai sub, sotto 1 m, il livello non è attendibile.</p>
  <h3>Come nasce l'ordine</h3><p>Tre valutazioni da 0 a 100: scarto laterale (0 dB vale 100, 6 dB vale 0), livello in platea (somma piena vale 100, 12 dB in meno vale 0), palco (20 dB in meno vale 100). Pesano 60, 27 e 13 per cento secondo le tue priorità. Le scale sono una scelta di progetto.</p>
  <h3>Come sono verificate le formule</h3><p>Ogni versione passa due confronti esterni al motore: la somma di impulsi nel tempo e l'equazione delle onde risolta su una griglia in tre dimensioni.</p>
  <h3>Schede tecniche</h3><ul class="src">${MODELS.filter(m => !m.generic).map(m => `<li><a href="${m.url}" target="_blank" rel="noopener">${m.brand} ${m.name}</a><br>${m.band}. ${m.spl}. ${m.linkSrc}.</li>`).join('')}</ul><p class="note">Le condizioni di misura cambiano da un costruttore all'altro, quindi gli SPL non sono confrontabili tra marchi. Quartonda non è affiliata ai marchi citati. Caratteri Anybody e B612, licenza SIL OFL.</p>`);
}

/* ---------- calcoli rapidi ---------- */
const Q = { tool: 'righe', temp: 20, mode: 'grad', from: 'd', d: 1.4, ms: 4.08, f: 61, fc: 90, off: 0, n: 6, s: 1.5, arc: 'el', by: 'ang', ang: 60, R: 6, sf: 100, steer: 90, wl: 80, dist: 10, tms: 29.1, ...store.get('calc', {}) };
const QF = { temp: F.temp, d: ['', .3, 6, .01, 2, 'm'], ms: ['', .8, 18, .01, 2, 'ms'], f: ['', 15, 280, 1, 0, 'Hz'], fc: F.fc, off: F.off, n: ['', 2, 24, 1, 0, ''], s: ['', .4, 6, .05, 2, 'm'], ang: ['', 0, 150, 5, 0, '°'], R: ['', 1, 200, .5, 2, 'm'], sf: ['', 20, 300, 5, 0, 'Hz'], steer: ['', 0, 90, 5, 0, '°'], wl: ['', 20, 300, 1, 0, 'Hz'], dist: ['', .01, 300, .1, 2, 'm'], tms: ['', .01, 900, .1, 2, 'ms'] };
for (const k in QF) if (!Number.isFinite(Q[k])) Q[k] = QF[k][1];
const TOOLS = [['righe', 'Distanza tra le file'], ['arco', 'Archi'], ['passo', 'Spaziatura massima'], ['onda', 'Lunghezza d\'onda'], ['tempo', 'Tempo e distanza'], ['suono', 'Velocità del suono']];
const q = (k, l, h) => `<div class="f"><label for="q-${k}">${l}${h ? `<small>${h}</small>` : ''}</label>${stepBox('q-' + k, k, Q[k], QF[k][4], QF[k][5], l)}</div>`;
const R = (l, v, u = '', cls = '', ver = false) => `<div class="${cls}"><dt>${l}</dt><dd>${ver ? `<span class="ver">${v}</span>` : v}${u ? ` <small>${u}</small>` : ''}</dd></div>`;
function renderCalc(refocus) {
  const c = E.soundSpeed(Q.temp), el = $('#v-calcoli'); let inp = '', out = '', extra = '';
  if (!TOOLS.some(t => t[0] === Q.tool)) Q.tool = 'righe';
  if (Q.tool === 'righe') {
    const k = Q.mode === 'rev' ? 2 * Q.off : 0; let g = Q.from === 'd' ? Q.d : Q.from === 'ms' ? E.msToDist(Q.ms, c) - k : c / (4 * Q.f) - k; g = Math.max(g, .05); const r = E.twoRows(Q.mode, g, c, Q.off), ef = Q.mode === 'endfire';
    inp = `<div class="f wide"><span class="lb">Configurazione</span>${seg('mode', Q.mode, [['grad', 'Gradiente'], ['rev', 'Sub girati'], ['endfire', 'End-fire']], 'Configurazione')}</div><div class="f wide"><span class="lb">Parti da</span>${seg('from', Q.from, [['d', 'Distanza'], ['ms', 'Delay'], ['f', 'Frequenza']], 'Parti da')}</div>${Q.from === 'd' ? q('d', 'Distanza tra le griglie', 'Dalla fila davanti a quella dietro') : Q.from === 'ms' ? q('ms', `Delay sulla fila ${ef ? 'davanti' : 'dietro'}`) : q('f', ef ? 'Massima cancellazione dietro' : 'Massima somma davanti')}${Q.mode === 'rev' ? q('off', 'Centro acustico davanti alla griglia', '0 se non l\'hai misurato') : ''}${q('fc', 'Frequenza di taglio')}${q('temp', 'Temperatura')}`;
    out = (Q.from === 'd' ? '' : R('Distanza tra le griglie', num(g, 2), 'm', 'full')) + R(`Delay sulla fila ${ef ? 'davanti, verso il pubblico' : 'dietro, verso il palco'}`, num(r.delayMs, 2), 'ms', 'full', true) + R('Polarità', ef ? 'Normale su tutte' : 'Inversa dietro', '', 'full') + (ef ? R('Massima cancellazione dietro', num(r.rearNull, 0), 'Hz') + R('Banda utile dietro', `${num(r.rearBand[0], 0)}-${num(r.rearBand[1], 0)}`, 'Hz') + R(`Dietro a ${Q.fc} Hz`, sign(r.rear(Q.fc)), 'dB') + R('Davanti', '+6,0', 'dB') : R('Massima somma davanti', num(r.frontPeak, 0), 'Hz') + R('Buco davanti', num(r.frontNull, 0), 'Hz') + R('Banda utile davanti', `${num(r.band[0], 0)}-${num(r.band[1], 0)}`, 'Hz') + R(`Davanti a ${Q.fc} Hz`, Math.max(-40, r.front(Q.fc)) <= -40 ? '−40' : sign(r.front(Q.fc)), 'dB'));
    extra = chart(r, ef) + `<p class="note">${ef ? 'Nella banda utile dietro arriva meno di una fila sola. Davanti le file sommano sempre.' : `Nella banda utile davanti le due file rendono più di una sola. Con taglio a ${Q.fc} Hz la distanza massima consigliata è ${num(E.maxRowGap(Q.fc, c), 2)} m: oltre, al taglio la somma cala di più di 3 dB dal massimo.`}${Q.mode === 'rev' ? ' Sub affiancati, con i retri allineati: la distanza è la profondità del cabinet. Schiena contro schiena: due profondità più lo spazio dei cavi.' : ''} Livelli riferiti a una fila sola, a grande distanza e con file di pari livello.</p>`;
  }
  if (Q.tool === 'arco') {
    const el2 = Q.arc === 'el', xs = E.centers(Q.n, Q.s); let ang = Q.ang; if (Q.by === 'R') ang = el2 ? E.electronicArcAngle(xs, Q.R) : E.physicalArcAngle(Q.n, Q.s, Q.R); const bad = !el2 && ang > 180; ang = Math.min(ang, 180);
    const e = el2 ? E.electronicArc(xs, ang, c) : E.physicalArc(Q.n, Q.s, ang);
    inp = `<div class="f wide"><span class="lb">Tipo di arco</span>${seg('arc', Q.arc, [['el', 'Elettronico'], ['ph', 'Fisico']], 'Tipo di arco')}</div>${q('n', 'Sub')}${q('s', 'Passo', 'Tra i centri delle griglie')}<div class="f wide"><span class="lb">Parti da</span>${seg('by', Q.by, [['ang', 'Angolo'], ['R', 'Raggio']], 'Parti da')}</div>${Q.by === 'ang' ? q('ang', 'Angolo tra gli estremi') : q('R', 'Raggio')}${el2 ? q('temp', 'Temperatura') : ''}`;
    const inf = !Number.isFinite(e.R); out = bad ? '' : (Q.by === 'ang' ? R('Raggio', inf ? 'Linea retta' : num(e.R, 2), inf ? '' : 'm', 'full') : R('Angolo tra gli estremi', num(ang, 1), '°', 'full')) + (el2 ? R('Lunghezza della linea', num((Q.n - 1) * Q.s, 2), 'm') + R('Delay agli estremi', num(e.ms[0], 2), 'ms', '', true) : R('Corda', num(e.width, 2), 'm') + R('Arretramento estremi', num(e.sag, 2), 'm') + R('Angolo tra due sub', num(ang / (Q.n - 1), 1), '°'));
    extra = bad ? '<p class="state bad">Con questo raggio l\'arco supera il semicerchio. Aumenta il raggio o riduci i sub.</p>' : `<div class="tw" style="margin-top:16px"><table><thead><tr><th>Sub</th><th class="r">Dall'asse</th>${el2 ? '<th class="r">Delay</th>' : '<th class="r">Arretramento</th><th class="r">Rotazione</th>'}</tr></thead><tbody>${xs.map((x, i) => { const P = el2 ? null : e.pts[i], X = el2 ? x : P.x; return `<tr><td>${i + 1}</td><td class="r">${num(Math.abs(X), 2)} m ${X < -.005 ? 'sx' : X > .005 ? 'dx' : ''}</td>${el2 ? `<td class="r big"><span class="ver">${num(e.ms[i], 2)}</span> ms</td>` : `<td class="r big">${num(-P.y, 2)} m</td><td class="r">${num(Math.abs(P.ang), 1)}°</td>`}</tr>`; }).join('')}</tbody></table></div><p class="note">${el2 ? 'Ogni sub parte quando passerebbe l\'onda di una sorgente posta dietro la linea, alla distanza del raggio.' : 'Il passo è la distanza in linea retta tra i centri di due griglie vicine.'} L'angolo è geometrico: la copertura reale cambia con la frequenza e si legge nella mappa di una proposta.</p>`;
  }
  if (Q.tool === 'passo') { inp = q('sf', 'Frequenza massima', 'La più alta riprodotta dai sub') + q('steer', 'Orientamento massimo del fascio', '0° per una linea senza delay, 90° per il caso peggiore') + q('temp', 'Temperatura'); out = R('Passo massimo', num(E.maxSpacing(Q.sf, c, Q.steer), 2), 'm', 'full') + R('Mezza lunghezza d\'onda', num(c / Q.sf / 2, 2), 'm') + R('Con 1,50 m arrivi a', num(E.maxSpacingFreq(1.5, c, Q.steer), 0), 'Hz'); extra = '<p class="note">Oltre questo passo compare un secondo lobo con lo stesso livello del principale. Mezza lunghezza d\'onda lo esclude in ogni direzione.</p>'; }
  if (Q.tool === 'onda') { const l = c / Q.wl; inp = q('wl', 'Frequenza') + q('temp', 'Temperatura'); out = R('Lunghezza d\'onda', num(l, 2), 'm', 'full') + R('Metà', num(l / 2, 2), 'm') + R('Un quarto', num(l / 4, 2), 'm') + R('Periodo', num(1000 / Q.wl, 2), 'ms') + R('180° di fase', num(500 / Q.wl, 2), 'ms'); }
  if (Q.tool === 'tempo') { inp = q('dist', 'Distanza') + q('tms', 'Tempo') + q('temp', 'Temperatura'); out = R(`${num(Q.dist, 2)} m corrispondono a`, num(E.distToMs(Q.dist, c), 2), 'ms', 'full') + R(`${num(Q.tms, 2)} ms corrispondono a`, num(E.msToDist(Q.tms, c), 2), 'm', 'full'); }
  if (Q.tool === 'suono') { inp = q('temp', 'Temperatura'); out = R('Velocità del suono', num(c, 1), 'm/s', 'full') + R('Tempo per un metro', num(1000 / c, 3), 'ms') + R('Differenza da 20 °C', sign(100 * (c / E.soundSpeed(20) - 1), 1), '%') + R('Errore su 30 m', sign(30000 / c - 30000 / E.soundSpeed(20), 2), 'ms', 'full'); extra = '<p class="note">Aria secca. L\'umidità alza la velocità di meno dell\'1 per cento fino a 30 °C. L\'errore è quello che si commette su 30 m usando il valore a 20 °C.</p>'; }
  el.innerHTML = `<h1>Calcoli</h1><div class="pick" role="group" aria-label="Calcolo">${TOOLS.map(([id, t]) => `<button type="button" data-tool="${id}" aria-pressed="${id === Q.tool}">${t}</button>`).join('')}</div><div class="calcg"><div>${inp}</div><div><dl class="res">${out}</dl>${extra}${out.includes('class="ver"') || extra.includes('class="ver"') ? '<p class="key"><span class="ver">Tratteggio</span>: calcolo teorico, da verificare con la misura.</p>' : ''}</div></div>`;
  bindSteppers(el, QF, k => Q[k], (k, v) => { Q[k] = v; store.set('calc', Q); const a = document.activeElement, st = a?.closest('.st'); renderCalc(st ? `.st[data-k=${st.dataset.k}] ${a.dataset.d ? `[data-d="${a.dataset.d}"]` : 'input'}` : null); });
  $$('[data-tool]', el).forEach(b => b.onclick = () => { Q.tool = b.dataset.tool; store.set('calc', Q); renderCalc(`[data-tool=${Q.tool}]`); }); $$('[data-seg] button', el).forEach(b => b.onclick = () => { const k = b.parentNode.dataset.seg; Q[k] = b.dataset.v; store.set('calc', Q); renderCalc(`[data-seg=${k}] [data-v=${b.dataset.v}]`); });
  if (refocus) $(refocus, el)?.focus({ preventScroll: true });
}
function chart(r, ef) {
  const W = 360, H = 200, L = 34, B = 26, x = f => L + (W - L - 8) * Math.log(f / 20) / Math.log(10), y = d => 10 + (H - B - 10) * (9 - d) / 33, fn = ef ? r.rear : r.front, P = []; for (let i = 0; i <= 160; i++) { const f = 20 * 10 ** (i / 160); P.push(`${x(f).toFixed(1)} ${y(Math.max(-24, fn(f))).toFixed(1)}`); }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Livello ${ef ? 'dietro' : 'davanti'} delle due file rispetto a una sola, da 20 a 200 Hz"><text class="t" x="${L}" y="${H - B - 8}" dx="6">${ef ? 'Dietro' : 'Davanti'}, dB rispetto a una fila</text>${[6, 0, -6, -12, -18].map(d => `<path d="M${L} ${y(d)}H${W - 8}" stroke="var(--${d ? 'line' : 'ink'})" stroke-width="${d ? 1 : 1.5}"/><text x="${L - 5}" y="${y(d) + 4}" text-anchor="end">${num(d, 0)}</text>`).join('')}${[20, 40, 60, 80, 100, 150, 200].map(f => `<text x="${Math.min(x(f), W - 14)}" y="${H - 8}" text-anchor="middle">${f}</text>`).join('')}<path d="M${x(Q.fc)} 10V${H - B}" stroke="var(--ink)" stroke-dasharray="5 4" stroke-width="1.5"/><text class="t" x="${x(Q.fc) + (Q.fc > 115 ? -5 : 5)}" y="20" text-anchor="${Q.fc > 115 ? 'end' : 'start'}">taglio</text><path d="M${P.join('L')}" fill="none" stroke="var(--focus)" stroke-width="3.5" stroke-linejoin="round"/></svg>`;
}

/* ---------- navigazione ---------- */
const pos = {}; let last = null;
function route() {
  const h = location.hash, m = h.match(/^#([a-z]+)(?:-(.+))?$/); let v = m?.[1] || 'progetto';
  if (v === 'apri') { try { const o = JSON.parse(unb64(m[2])), x = fresh(); x.p = sanitize(o.p); x.sel = cleanSel(o.s); projects.push(x); cur = x; save(); renderForm(); head(); compute(); toast('Progetto aperto e aggiunto ai tuoi'); history.replaceState(null, '', '#config-' + (x.sel?.type || 'lr')); v = 'dettaglio'; if (!x.sel) { history.replaceState(null, '', '#proposte'); v = 'proposte'; } } catch { toast('Il link del progetto non è leggibile. Fattelo rimandare.'); history.replaceState(null, '', '#progetto'); v = 'progetto'; } }
  else if (v === 'config') { v = 'dettaglio'; if (Object.hasOwn(E.TYPES, m[2] || '') && cur.sel?.type !== m[2]) { cur.sel = { type: m[2], params: null }; pick = null; save(); } if (res) { document.body.dataset.view = v; select(); } }
  if (!['progetto', 'proposte', 'dettaglio', 'calcoli'].includes(v)) v = 'progetto';
  if (last && last !== v) pos[last] = scrollY; document.body.dataset.view = v; const tab = v === 'dettaglio' ? 'proposte' : v; $$('.tabs a').forEach(a => { const on = a.dataset.tab === tab || (innerWidth >= 1080 && tab === 'proposte' && a.dataset.tab === 'progetto'); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  if (last !== v) { scrollTo(0, v === 'dettaglio' ? 0 : pos[v] || 0); } last = v; if (v === 'proposte') thumbs(); if (v === 'dettaglio' || innerWidth >= 1080) { $('#v-dettaglio').scrollTop = 0; thumbs(); paint(); }
}
addEventListener('hashchange', route); let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { thumbs(); paint(); }, 120); });
$('#theme').onclick = () => { const t = document.documentElement.dataset.mode === 'buio' ? 'sole' : 'buio'; document.documentElement.dataset.mode = t; try { localStorage.setItem('quartonda.theme', t); } catch {} thumbs(); paint(); };
$('#openProjects').onclick = projectsDialog; $('#info').onclick = infoDialog;
renderForm(); renderCalc(); head(); route(); compute();
// Nella versione di prova una nuova pubblicazione ricarica la pagina: i dati inseriti vengono ripresi.
const hot = EMBED && globalThis.claude?.hot;
if (hot) {
  hot.snapshot?.(() => ({ projects, current: cur.id, calc: Q, hash: location.hash }));
  hot.ready?.(d => { if (!Array.isArray(d?.projects) || !d.projects.length) return; projects = d.projects.filter(x => x?.id).map(x => ({ id: String(x.id), p: sanitize(x.p), sel: cleanSel(x.sel), t: +x.t || 0 })); cur = projects.find(x => x.id === d.current) || projects[0]; for (const k in Q) if (typeof d.calc?.[k] === typeof Q[k]) Q[k] = d.calc[k]; renderForm(); renderCalc(); head(); if (/^#[a-z]+(-\w+)?$/.test(d.hash || '') && d.hash !== location.hash) location.hash = d.hash; route(); compute(); });
}

/* ---------- offline e aggiornamenti ---------- */
if (!EMBED && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) { let reload = false; navigator.serviceWorker.register('sw.js').then(r => { const ask = w => toast('Nuova versione pronta', 'Aggiorna', () => { reload = true; w.postMessage('skip'); }); if (r.waiting && navigator.serviceWorker.controller) ask(r.waiting); r.onupdatefound = () => { const w = r.installing; w.onstatechange = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }; }; }).catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (reload) location.reload(); }); }
