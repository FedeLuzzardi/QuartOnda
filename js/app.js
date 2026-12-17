import * as E from './engine.js';
import { MODELS, modelById } from './models.js';
import { num, sign, why, headline, highlights, prosCons, warnings, measureSteps, textSheet, where, rating } from './advice.js';
import { drawHero, thumb, drawMap, mapView, drawSono, setFont } from './draw.js';
import { HOW } from './advice.js';
import { THEMES, groupColor, bands } from './styles.js';
import { wave } from './wave.js';
import { scene } from './scene.js';
import { sheetCanvas, toBlob, toPdf } from './sheet.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('quartonda.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('quartonda.' + k, JSON.stringify(v)); return true; } catch { return false; } } };

// EMBED: versione di prova dentro claude.ai, senza service worker, condivisione di sistema e link.
const EMBED = globalThis.QO_EMBED === true; let saver = null;
if (EMBED && globalThis.claude?.use) claude.use('downloads').then(x => { saver = x; }).catch(() => {});

/* ---------- colori: scuro in partenza, chiaro a richiesta ---------- */
const root = document.documentElement; let mode = store.get('mode', 'scuro'); if (!Object.hasOwn(THEMES, mode)) mode = 'scuro';
const T = () => THEMES[mode], fontsOf = () => { const b = getComputedStyle(root).getPropertyValue('--body').trim(); return { body: b, head: b }; };
function applyLook() {
  const t = T(); root.dataset.mode = mode; for (const k of ['bg', 'surface', 'raised', 'ink', 'soft', 'line', 'accent', 'on', 'stage']) root.style.setProperty('--' + k, t[k]);
  root.style.colorScheme = mode === 'scuro' ? 'dark' : 'light'; $('meta[name=theme-color]').content = t.bg; const f = fontsOf(); setFont(f.body); document.fonts.load(`600 13px ${f.body}`).then(() => paintCover()).catch(() => {});
}

/* ---------- campi: nome, min, max, passo, decimali, unità ---------- */
const F = {
  n: ['Quanti sub', 1, 24, 1, 0, ''], gw: ['Larghezza del cabinet', .3, 2, .01, 2, 'm'], gh: ['Altezza del cabinet', .3, 2, .01, 2, 'm'], gd: ['Profondità del cabinet', .3, 2, .01, 2, 'm'],
  stageW: ['Larghezza del palco', 3, 40, .5, 1, 'm'], stageD: ['Profondità del palco', 2, 24, .5, 1, 'm'], depth: ['Spazio libero', .5, 8, .1, 1, 'm'], audW: ['Larghezza del pubblico', 4, 80, 1, 0, 'm'], audD: ['Profondità del pubblico', 4, 100, 1, 0, 'm'],
  fc: ['Frequenza di taglio', 50, 160, 5, 0, 'Hz']
};
const clean = (k, v, d) => { const [, lo, hi, , dec] = F[k]; v = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v; return Number.isFinite(v) ? +Math.min(hi, Math.max(lo, v)).toFixed(dec) : d; };
function sanitize(o = {}) {
  const p = { ...E.DEFAULTS }; for (const k in F) p[k] = clean(k, o[k] ?? p[k], p[k]); p.name = String(o.name || '').slice(0, 60); p.model = MODELS.some(m => m.id === o.model) ? o.model : p.model;
  p.place = ['davanti', 'sotto', 'lati'].includes(o.place) ? o.place : 'davanti'; return p;
}
const cleanSel = s => s && Object.hasOwn(E.TYPES, s.type) ? { type: s.type, params: s.params && typeof s.params === 'object' ? { s: +s.params.s || 1.5, g: +s.params.g || 1.5, ang: Math.max(0, Math.min(150, +s.params.ang || 0)), rows: [2, 3, 4].includes(s.params.rows) ? s.params.rows : 2 } : null } : null;

/* ---------- stato ---------- */
const snapOk = s => s && Array.isArray(s.b) && s.b.length < 40 && s.b.every(x => Array.isArray(x) && x.every(Number.isFinite)) ? { n: String(s.n).slice(0, 60), w: +s.w || 1, d: +s.d || .7, b: s.b } : null;
const load = a => (Array.isArray(a) ? a : []).filter(x => x && x.id).map(x => ({ id: String(x.id), p: sanitize(x.p), sel: cleanSel(x.sel), t: +x.t || 0, snap: snapOk(x.snap) }));
// i progetti senza nome e con i soli valori di partenza li creava la versione precedente: non contengono lavoro
const blank = x => !x.p.name && !x.sel && JSON.stringify(x.p) === JSON.stringify(sanitize());
let projects = load(store.get('projects', [])).filter(x => !blank(x)); const fresh = p => ({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), p: sanitize(p), sel: null, t: Date.now(), snap: null });
let cur = projects.find(x => x.id === store.get('current', '')) || null;
const label = x => x.p.name || `${x.p.n} × ${modelById(x.p.model).generic ? 'sub generici' : modelById(x.p.model).name}`;
let res = null, shown = null, ctx = null, freq = 63, view = 'posa', cov = 'map', pick = null, all = false, openMore = new Set();
const save = () => { if (cur) cur.t = Date.now(); store.set('projects', projects); store.set('current', cur?.id || ''); $('#projName').textContent = cur ? label(cur) : ''; document.body.classList.toggle('noproj', !cur); };
let tt; function toast(msg, act, fn) { const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button type="button">${esc(act)}</button>` : ''}`; t.classList.add('on'); if (act) $('button', t).onclick = () => { t.classList.remove('on'); fn(); }; clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 7000 : 3200); }

/* ---------- valore con cursore e passi ---------- */
function field(scope, k, spec, v, hint = '', label) {
  const [l, lo, hi, st, dec, u] = spec, id = `${scope}-${k}`; label = label || l;
  return `<div class="num" data-k="${k}"><div class="nt"><label for="${id}">${label}${hint ? `<small>${hint}</small>` : ''}</label><div class="nb"><button type="button" data-d="-1" aria-label="Meno, ${esc(label)}">−</button><span class="nv"><input id="${id}" inputmode="decimal" autocomplete="off" value="${num(v, dec)}" style="width:${Math.max(2, num(v, dec).length) + .6}ch">${u ? `<i>${u}</i>` : ''}</span><button type="button" data-d="1" aria-label="Più, ${esc(label)}">+</button></div></div><input type="range" min="${lo}" max="${hi}" step="${st}" value="${v}" aria-label="${esc(label)}" tabindex="-1" style="--f:${(v - lo) / (hi - lo) * 100}%"></div>`;
}
function bindFields(el, spec, get, set) {
  $$('.num', el).forEach(box => { const k = box.dataset.k, inp = $('.nv input', box), rg = $('input[type=range]', box), [, lo, hi, st, dec] = spec[k];
    const show = v => { inp.value = num(v, dec); inp.style.width = Math.max(2, inp.value.length) + .6 + 'ch'; rg.value = v; rg.style.setProperty('--f', (v - lo) / (hi - lo) * 100 + '%'); };
    const put = v => { v = +Math.min(hi, Math.max(lo, v)).toFixed(dec); show(v); if (v !== get(k)) set(k, v); const now = get(k); if (now !== v) show(now); }; box.show = () => show(get(k));
    const move = d => { const q = get(k) / st; put((d > 0 ? Math.floor(q + 1e-6) + 1 : Math.ceil(q - 1e-6) - 1) * st); };
    inp.onfocus = () => { $('#dlg')?.dispatchEvent(new CustomEvent('measure', { detail: k })); inp.select(); }; inp.onchange = () => { const v = parseFloat(inp.value.replace(',', '.').replace('−', '-')); Number.isFinite(v) ? put(v) : show(get(k)); }; inp.onkeydown = e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); move(e.key === 'ArrowUp' ? 1 : -1); } if (e.key === 'Enter') inp.blur(); };
    rg.oninput = () => { $('#dlg')?.dispatchEvent(new CustomEvent('measure', { detail: k })); put(+rg.value); };
    $$('button', box).forEach(b => { let t, held; const stop = () => clearTimeout(t); b.onpointerdown = () => { held = false; $('#dlg')?.dispatchEvent(new CustomEvent('measure', { detail: k })); const rep = w => { t = setTimeout(() => { held = true; move(+b.dataset.d); rep(80); }, w); }; rep(420); }; b.onpointerup = b.onpointerleave = b.onpointercancel = stop; b.onclick = () => { stop(); if (!held) move(+b.dataset.d); held = false; }; b.oncontextmenu = e => e.preventDefault(); }); });
}
const seg = (k, v, opts, label) => `<div class="seg" role="group" aria-label="${label}" data-seg="${k}">${opts.map(([id, t]) => `<button type="button" data-v="${id}" aria-pressed="${v === id}">${t}</button>`).join('')}</div>`;

/* ---------- pannelli ---------- */
const D = $('#dlg'); let onClose = null;
function dialog(title, body, done) { onClose = null; D.innerHTML = `<div class="dh"><h2>${title}</h2><button class="done" type="button" data-close>${done || 'Chiudi'}</button></div><div class="db">${body}</div>`; $('[data-close]', D).onclick = () => D.close(); if (!D.open) D.showModal(); D.scrollTop = 0; return D; }
D.addEventListener('close', () => { onClose?.(); onClose = null; }); D.onclick = e => { if (e.target === D) D.close(); };

/* ---------- dati richiesti ---------- */
const PLACE = { davanti: 'Davanti al palco', sotto: 'Sotto il palco', lati: 'Ai lati, sotto il PA' };
const DEPTH = { davanti: ['Spazio davanti al palco', 'Dal bordo del palco alle transenne'], sotto: ['Spazio sotto il palco', 'Quanto puoi entrare in profondità'], lati: ['Spazio ai lati del palco', 'Quanto puoi andare indietro dal filo palco'] };
function renderAsk() {
  const p = cur.p, m = modelById(p.model), w = v => num(v, v % 1 ? 1 : 0);
  $('#ask').innerHTML = [['sub', 'Subwoofer', `${p.n} × ${m.generic ? 'generico' : m.name}`], ['palco', 'Palco', `${w(p.stageW)} × ${w(p.stageD)} m`], ['posto', 'Posizione', { davanti: 'Davanti', sotto: 'Sotto', lati: 'Ai lati' }[p.place]], ['pubblico', 'Pubblico', `${w(p.audW)} × ${w(p.audD)} m`], ['taglio', 'Taglio', `${p.fc} Hz`]].map(([id, l, v]) => `<button type="button" data-ask="${id}"><span>${l}</span><b>${esc(v)}</b></button>`).join('');
  $$('[data-ask]').forEach(b => b.onclick = () => ASK[b.dataset.ask]());
}
const set = (k, v) => { cur.p[k] = v; cur.sel = null; all = false; changed(); renderAsk(); };
/** Disegno che mostra quale misura si sta cambiando. */
function siteSvg(hi) {
  const p = cur.p, W = 320, H = 196, S = Math.min(150 / p.stageW, 70 / p.stageD, 60 / Math.max(p.depth, 2)), sw = p.stageW * S, sd = p.stageD * S, dp = Math.max(p.depth * S, 9), x = (W - sw) / 2, y = 22, yb = y + sd;
  const spot = p.place === 'davanti' ? [x, yb, sw, dp] : p.place === 'sotto' ? [x, yb - Math.min(dp, sd), sw, Math.min(dp, sd)] : null, side = Math.min(44, x - 20), on = k => hi === k ? 'on' : '';
  const line = (k, x1, y1, x2, y2, t, tx, ty, a = 'middle') => `<g class="m ${on(k)}"><path d="M${x1} ${y1}L${x2} ${y2}"/>${x1 === x2 ? `<path d="M${x1 - 5} ${y1}h10M${x1 - 5} ${y2}h10"/>` : `<path d="M${x1} ${y1 - 5}v10M${x2} ${y1 - 5}v10"/>`}<text x="${tx}" y="${ty}" text-anchor="${a}">${t}</text></g>`;
  const zone = spot ? `<rect class="zone ${on('depth')}" x="${spot[0]}" y="${spot[1]}" width="${spot[2]}" height="${spot[3]}"/>` : [x - side - 2, x + sw + 2].map(q => `<rect class="zone ${on('depth')}" x="${q}" y="${yb - Math.min(dp, sd)}" width="${side}" height="${Math.min(dp, sd)}"/>`).join('');
  const zy = spot ? spot[1] : yb - Math.min(dp, sd), zh = spot ? spot[3] : Math.min(dp, sd), zx = spot ? x + sw + 14 : x + sw + side + 12;
  return `<svg class="site" viewBox="0 0 ${W} ${H}" aria-hidden="true"><rect class="stage" x="${x}" y="${y}" width="${sw}" height="${sd}"/>${zone}<path class="edge" d="M${x} ${yb}h${sw}"/><text x="${W / 2}" y="${y + Math.min(sd / 2, sd - (p.place === 'sotto' ? zh : 0)) / 1 * .6 + 8}" text-anchor="middle">Palco</text><text x="${W / 2}" y="${H - 8}" text-anchor="middle">Pubblico</text>${line('stageW', x, 12, x + sw, 12, '', 0, 0)}${line('stageD', x - (spot ? 12 : side + 12), y, x - (spot ? 12 : side + 12), yb, '', 0, 0)}${line('depth', zx, zy, zx, zy + zh, `${num(p.depth, 1)} m`, zx + 9, zy + zh / 2 + 5, 'start')}</svg>`;
}
function audSvg(hi) { const p = cur.p, S = Math.min(200 / Math.max(p.audW, p.stageW), 130 / p.audD), w = p.audW * S, d = p.audD * S, sw = p.stageW * S, x = (320 - w) / 2, on = k => hi === k ? 'on' : ''; return `<svg class="site" viewBox="0 0 320 196" aria-hidden="true"><rect class="stage" x="${(320 - sw) / 2}" y="8" width="${sw}" height="20"/><path class="edge" d="M${(320 - sw) / 2} 28h${sw}"/><rect class="aud" x="${x}" y="40" width="${w}" height="${d}" rx="3"/><text x="160" y="${40 + d / 2 + 5}" text-anchor="middle">Pubblico</text><g class="m ${on('audW')}"><path d="M${x} ${50 + d}h${w}M${x} ${45 + d}v10M${x + w} ${45 + d}v10"/></g><g class="m ${on('audD')}"><path d="M${x - 12} 40v${d}M${x - 17} 40h10M${x - 17} ${40 + d}h10"/></g></svg>`; }
const ASK = {
  sub() {
    const p = cur.p, m = modelById(p.model), brands = [...new Set(MODELS.map(x => x.brand))].filter(b => b !== 'Generico').concat('Generico');
    dialog('Subwoofer', `${field('a', 'n', F.n, p.n)}<h3>Modello</h3><div class="models">${brands.map(b => `<p class="br">${b === 'Generico' ? 'Altro' : b}</p>${MODELS.filter(x => x.brand === b).map(x => `<button type="button" data-m="${x.id}" aria-pressed="${x.id === p.model}"><svg viewBox="0 0 46 34" aria-hidden="true"><rect x="${23 - x.w * 15}" y="${32 - x.h * 30}" width="${x.w * 30}" height="${x.h * 30}" rx="1.500"/></svg><span><b>${x.name}</b><small>${x.generic ? 'Inserisci tu le misure' : `${num(x.w * 100, 0)} × ${num(x.h * 100, 0)} × ${num(x.d * 100, 0)} cm, ${num(x.kg, 0)} kg`}</small></span></button>`).join('')}`).join('')}</div>${m.generic ? `<h3>Misure del cabinet</h3>${['gw', 'gh', 'gd'].map(k => field('a', k, F[k], p[k])).join('')}` : ''}<p class="note">Le misure dei cabinet sono quelle delle schede dei costruttori, quindi non devi inserirle.</p>`, 'Fatto');
    bindFields(D, F, k => p[k], set); $$('[data-m]', D).forEach(b => b.onclick = () => { p.model = b.dataset.m; cur.sel = null; changed(); renderAsk(); const y = D.scrollTop; if (modelById(p.model).generic || m.generic) ASK.sub(); else $$('[data-m]', D).forEach(x => x.setAttribute('aria-pressed', x === b)); D.scrollTop = y; });
  },
  site(title, keys) {
    const p = cur.p, draw = k => { $('#site').innerHTML = siteSvg(k); }; dialog(title, `<div id="site"></div>${keys.map(k => k === 'place' ? `<h3>Dove vanno i sub</h3><div class="places" role="group">${Object.entries(PLACE).map(([v, t]) => `<button type="button" data-p="${v}" aria-pressed="${v === p.place}">${t}</button>`).join('')}</div>` : k === 'depth' ? field('a', k, F[k], p[k], DEPTH[p.place][1], DEPTH[p.place][0]) : field('a', k, F[k], p[k])).join('')}`, 'Fatto'); draw(keys.includes('depth') ? 'depth' : 'stageW');
    let hi; const f = e => { hi = e.detail; draw(hi); }; D.addEventListener('measure', f); onClose = () => D.removeEventListener('measure', f); bindFields(D, F, k => p[k], (k, v) => { set(k, v); draw(k); });
    $$('[data-p]', D).forEach(b => b.onclick = () => { const v = b.dataset.p; D.removeEventListener('measure', f); p.place = v; cur.sel = null; changed(); renderAsk(); ASK.site(title, keys); $(`[data-p=${v}]`, D).focus(); });
  },
  palco() { ASK.site('Palco', ['stageW', 'stageD']); }, posto() { ASK.site('Posizione dei sub', ['place', 'depth']); },
  pubblico() { const p = cur.p, draw = k => { $('#site').innerHTML = audSvg(k); }; dialog('Pubblico', `<div id="site"></div>${field('a', 'audW', F.audW, p.audW)}${field('a', 'audD', F.audD, p.audD)}`, 'Fatto'); draw('audW'); const f = e => draw(e.detail); D.addEventListener('measure', f); onClose = () => D.removeEventListener('measure', f); bindFields(D, F, k => p[k], (k, v) => { set(k, v); draw(k); }); },
  taglio() { const p = cur.p; dialog('Frequenza di taglio', `<div class="quick">${[80, 90, 100, 120].map(f => `<button type="button" data-f="${f}" aria-pressed="${f === p.fc}">${f} Hz</button>`).join('')}</div>${field('a', 'fc', F.fc, p.fc)}<p class="note">È la frequenza più alta che mandi ai sub. Più è alta, più i sub e le file vanno tenuti vicini.</p>`, 'Fatto'); const s = (k, v) => { set(k, v); $$('[data-f]', D).forEach(b => b.setAttribute('aria-pressed', +b.dataset.f === v)); }; bindFields(D, F, k => p[k], s); $$('[data-f]', D).forEach(b => b.onclick = () => { s('fc', +b.dataset.f); $('.num', D).show(); }); }
};

/* ---------- calcolo in secondo piano ---------- */
let worker = null, job = 0, deb; try { worker = EMBED ? new Worker(URL.createObjectURL(new Blob([globalThis.QO_WORKER], { type: 'text/javascript' }))) : new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); worker.onmessage = e => { if (e.data.id === job && e.data.r) got(e.data.r); else if (e.data.err) { worker = null; compute(); } }; worker.onerror = () => { worker = null; compute(); }; } catch { worker = null; }
function changed() { save(); document.body.classList.add('busy'); clearTimeout(deb); deb = setTimeout(compute, 140); }
function compute() { if (!cur) return; job++; if (worker) worker.postMessage({ id: job, p: cur.p }); else got(E.advise(cur.p, modelById(cur.p.model))); }
function got(r) { if (!cur) return; res = r; ctx = r.ctx; document.body.classList.remove('busy'); select(); }

/* ---------- proposta mostrata ---------- */
function select() {
  if (!res) return; const ok = res.ok; document.body.classList.toggle('none', !ok.length);
  if (!ok.length) { shown = null; $('#badge').textContent = 'Nessuna configurazione'; $('#title').textContent = 'Non ci sta'; $('#alts').innerHTML = ''; $('#more').innerHTML = `<div class="empty"><p>Con questi spazi nessuna disposizione è possibile. Il motivo più comune:</p><p><b>${esc(res.out[0]?.why || '')}</b></p><p>Riduci i sub o aumenta lo spazio.</p></div>`; $('#vt').innerHTML = ''; $('#cover').hidden = true; return; }
  const base = ok.find(k => k.type === cur.sel?.type) || ok[0]; shown = base; tops = highlights(ok, ctx); if (!tops.some(([k]) => k.type === base.type)) all = true; if (cur.sel?.params && base.type === cur.sel.type) { const r = E.rebuild(base.type, cur.sel.params, cur.p, modelById(cur.p.model)); if (r.boxes) shown = r; }
  snapshot(); paintAll();
}
let tops = []; const visible = () => all ? [...tops, ...res.ok.filter(k => !tops.some(([x]) => x === k)).map(k => [k, `Uniformità ${rating('uni', k.metrics.spread).toLowerCase()}`])] : tops;
function snapshot() { cur.snap = { n: shown.name, w: ctx.m.w, d: ctx.m.d, b: shown.boxes.map(b => [+b.x.toFixed(2), +b.y.toFixed(2), +b.ang.toFixed(1), b.rev ? 1 : 0, b.pol]) }; store.set('projects', projects); }
const idx = () => visible().findIndex(([k]) => k.type === shown.type);
function choose(t) { cur.sel = { type: t, params: null }; pick = null; save(); select(); }
function step(d) { if (!shown) return; const v = visible(), n = v.length; choose(v[(idx() + d + n) % n][0].type); const s = $('#alts'), b = $('#alts [aria-pressed=true]'); if (b) s.scrollTo({ left: b.offsetLeft - s.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }
$('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1);
function paintAll() { if (shown) { renderHead(); renderAlts(); renderMore(); paintVisual(); } renderCalc(); }
/** Il nome sta sempre su una riga, così le frecce non si spostano sotto il dito. */
function fitTitle() { const t = $('#title'); t.style.fontSize = ''; const max = t.parentNode.clientWidth; if (max && t.scrollWidth > max) t.style.fontSize = Math.max(17, Math.floor(parseFloat(getComputedStyle(t).fontSize) * max / t.scrollWidth * 10) / 10) + 'px'; }
function renderHead() { const i = idx(); const v = visible(); $('#badge').textContent = v[i][1]; $('#line').textContent = headline(shown, res.ok, ctx); for (const b of ['#prev', '#next']) $(b).hidden = v.length < 2; $('#badge').classList.toggle('first', i === 0); $('#title').textContent = shown.name; fitTitle(); $('#vt').innerHTML = seg('view', view, [['posa', 'Disposizione'], ['cover', 'Copertura']], 'Vista'); $$('#vt button').forEach(b => b.onclick = () => { view = b.dataset.v; renderHead(); paintVisual(); $(`#vt [data-v=${view}]`).focus({ preventScroll: true }); }); }
function renderAlts() {
  const t = T(), x = $('#alts').scrollLeft; $('#alts').innerHTML = visible().map(([k, l]) => `<button type="button" data-t="${k.type}" aria-pressed="${k.type === shown.type}">${thumb(k, ctx, t)}<span><b>${k.name}</b><small>${l}</small></span></button>`).join('') + (all || tops.length < res.ok.length ? `<button type="button" class="no" id="allb"><span><b>${all ? 'Mostra meno' : 'Vedi tutte'}</b><small>${all ? 'Solo le principali' : `Altre ${res.ok.length - tops.length} possibili`}</small></span></button>` : '') + (all && res.out.length ? `<button type="button" class="no" id="outs"><span><b>${res.out.length} non possibili</b><small>Vedi perché</small></span></button>` : '');
  if ($('#allb')) $('#allb').onclick = () => { all = !all; if (!all && !tops.some(([k]) => k.type === shown.type)) return choose(res.ok[0].type); renderHead(); renderAlts(); $('#allb')?.focus({ preventScroll: true }); };
  $('#alts').scrollLeft = x; $$('#alts [data-t]').forEach(b => b.onclick = () => { const t = b.dataset.t; choose(t); $(`#alts [data-t=${t}]`).focus({ preventScroll: true }); }); if ($('#outs')) $('#outs').onclick = () => dialog('Non possibili qui', `<ul class="plain">${res.out.map(k => `<li><b>${k.name}</b>${esc(k.why)}</li>`).join('')}</ul>`);
}
function paintVisual() {
  if (!shown) return; const W = Math.floor($('#visual').clientWidth); if (!W) return; const posa = view === 'posa', H = Math.round(innerWidth >= 1000 ? Math.min(440, W * .5) : Math.min(340, Math.max(270, W * .8)));
  $('#plan').style.display = posa ? 'block' : 'none'; $('#map').hidden = posa; $('#cover').hidden = posa; drawHero($('#plan'), W, H, shown, ctx, T()); $('#plan').setAttribute('aria-label', `${shown.name} vista dall'alto, ${shown.boxes.length} sub. Misure e delay sono elencati sotto.`); if (!posa) renderCover();
}
function renderCover() {
  const t = T(); $('#cover').innerHTML = `<div class="fq"><label for="fq"><b id="hz"></b><small id="lam"></small></label><input type="range" id="fq" min="25" max="160" value="${freq}"></div><div class="ramp" aria-hidden="true">${bands(t).map((c, i) => `<i style="background:${c}"></i>`).join('')}</div><div class="rl"><span>Più forte</span><span>3 dB per fascia</span><span>Più debole</span></div><p class="note" id="mapkey"></p><button type="button" class="link" id="covt"></button>`;
  $('#fq').oninput = e => { freq = +e.target.value; lab(); cancelAnimationFrame(raf); raf = requestAnimationFrame(paintCover); }; $('#covt').onclick = () => { cov = cov === 'map' ? 'sono' : 'map'; lab(); paintCover(); }; $('#map').onclick = e => { if (cov !== 'map') return; const r = e.target.getBoundingClientRect(), v = mapView(r.width, ctx); pick = { x: (e.clientX - r.left) / v.S - v.hw, y: (e.clientY - r.top) / v.S + v.y0 }; paintCover(); }; lab(); paintCover();
}
let raf; const lab = () => { $('#hz').textContent = `${freq} Hz`; $('#lam').textContent = `Lunghezza d'onda ${num(ctx.c / freq, 2)} m${freq > cur.p.fc ? ', oltre il taglio' : ''}`; $('#fq').style.setProperty('--f', (freq - 25) / 1.35 + '%'); $('#mapkey').textContent = cov === 'map' ? 'Livello teorico visto dall\'alto. Tocca un punto per leggere i dB.' : 'Direzione in orizzontale, frequenza in verticale. La linea continua è la frequenza scelta, quella tratteggiata il taglio.'; $('#covt').textContent = cov === 'map' ? 'Vedi tutte le frequenze insieme' : 'Torna alla mappa'; };
function paintCover() { if (!shown || view !== 'cover') return; const c = $('#map'), W = Math.floor($('#visual').clientWidth); if (!W) return; const H = cov === 'map' ? mapView(W, ctx).H : Math.min(440, Math.max(300, W * .7)), d = Math.min(devicePixelRatio || 1, 2.5); c.width = Math.round(W * d); c.height = Math.round(H * d); c.style.width = W + 'px'; c.style.height = H + 'px'; const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); cov === 'map' ? drawMap(g, W, shown, ctx, freq, T(), 1, pick) : drawSono(g, W, H, shown, ctx, freq, T()); c.setAttribute('aria-label', `Copertura teorica a ${freq} Hz`); }

/* ---------- impostazioni e dettagli ---------- */
const DF = { s: ['Passo tra i sub', .4, 4, .05, 2, 'm'], g: ['Distanza tra le griglie', .4, 4, .05, 2, 'm'], ang: ['Angolo dell\'arco', 0, 150, 5, 0, '°'] };
const more = (id, t, body) => `<details data-more="${id}" ${openMore.has(id) ? 'open' : ''}><summary>${t}</summary><div>${body}</div></details>`;
const side = b => `${num(Math.abs(b.x), 2)} m${b.x < -.005 ? ' a sinistra' : b.x > .005 ? ' a destra' : ''}`;
function moreHtml() {
  const k = shown, t = T(), pc = prosCons(k, ctx), w = warnings(k, ctx), M = k.metrics, plain = k.groups.length === 1, ctl = []; if (E.usesSpacing(k.type) && k.cols > 1) ctl.push('s'); if (E.usesGap(k.type)) ctl.push('g'); if (E.usesArc(k.type)) ctl.push('ang');
  const gcard = g => { const c = groupColor(g, k.groups, t); return `<li><span class="let" style="background:${c.fill};color:${c.text}">${g.name}</span><div class="gw"><b>${where(k, g)}</b><small>${g.ids.length} sub${g.rev ? ', girati verso il palco' : ''}</small></div><div class="gv"><b>${num(g.ms, 2)}<i> ms</i></b><small class="${g.pol < 0 ? 'inv' : ''}">Polarità ${g.pol < 0 ? 'inversa' : 'normale'}</small></div></li>`; };
  const rate = [['uni', 'Uniformità', rating('uni', M.spread), k.u.uni, `Scarto medio di ±${num(M.spread)} dB lungo la larghezza del pubblico`], ['push', 'Spinta davanti', rating('push', k.u.push), k.u.push, `${sign(M.push)} dB rispetto a un sub solo`], ['stage', 'Silenzio sul palco', ctx.m.cardioid ? 'Dal preset' : rating('stage', M.stage), ctx.m.cardioid ? 0 : k.u.stage, ctx.m.cardioid ? 'Dipende dal preset cardioide del costruttore' : M.stage > .5 ? `${num(M.stage)} dB in meno rispetto a un sub solo` : 'Come un sub solo']];
  return `<div class="set"><h2>Cosa impostare</h2><ul class="groups">${k.groups.map(gcard).join('')}</ul><p class="note">${plain ? 'Nessun delay tra i sub e stessa polarità per tutti. ' : ''}Valori di partenza, da confermare con la misura.</p></div>
  <div class="rates"><h2>Come rende</h2>${rate.map(([, n, r, u, d]) => `<div class="rate"><span>${n}</span><b>${r}</b><i><u style="width:${Math.max(3, u * 100)}%"></u></i><small>${d}</small></div>`).join('')}</div>
  <div class="warn" ${w.length ? '' : 'hidden'}><h2>Attenzione</h2><ul>${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
  <div class="det">${more('why', k.type === res.ok[0].type ? 'Perché questa' : 'Cosa cambia rispetto alla consigliata', `<p>${esc(why(k, res.ok, ctx))}</p><p class="how"><b>Come funziona.</b> ${esc(HOW[k.type.replace(/^lr(?=[A-Z])/, '').replace(/^./, c => c.toLowerCase())] || HOW[k.type])}</p><ul class="pc"><li class="h">A favore</li>${pc.pro.map(x => `<li>${esc(x)}</li>`).join('')}<li class="h">Contro</li>${pc.con.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`)}
  ${ctl.length ? more('adj', 'Ritocca le misure', `${ctl.map(c => field('d', c, DF[c], k[c])).join('')}<p class="err" id="dmsg" hidden></p>${cur.sel?.params ? '<button type="button" class="link" id="reset">Torna ai valori consigliati</button>' : ''}`) : ''}
  ${more('pos', 'Posizione di ogni sub', `<table><thead><tr><th>Sub</th><th>Dal centro</th><th>Dal filo palco</th></tr></thead><tbody>${k.boxes.map(b => `<tr><td><b>${b.id}</b> ${k.groups[b.grp].name}</td><td>${side(b)}</td><td>${num(Math.abs(b.y), 2)} m${b.y < -.005 ? ' dentro' : b.y > .005 ? ' fuori' : ''}${Math.abs(b.ang) > .05 ? `<small>ruotato di ${num(Math.abs(b.ang), 1)}°</small>` : b.rev ? '<small>girato</small>' : ''}</td></tr>`).join('')}</tbody></table><p class="note">Al centro della griglia. Sinistra e destra viste dalla regia, numeri da sinistra partendo dalla fila davanti.</p>`)}
  ${more('mis', 'Come confermare con la misura', `<ol>${measureSteps(k).map(x => `<li>${esc(x)}</li>`).join('')}</ol>`)}</div>`;
}
$('#more').addEventListener('toggle', e => { const d = e.target; d.open ? openMore.add(d.dataset.more) : openMore.delete(d.dataset.more); }, true);
function renderMore() {
  $('#more').innerHTML = moreHtml(); if ($('#reset')) $('#reset').onclick = () => { cur.sel.params = null; save(); select(); };
  bindFields($('#more'), DF, c => shown[c], (c, v) => { const params = { s: shown.s, g: shown.g, ang: shown.ang, rows: shown.rows, ...(cur.sel?.params || {}), [c]: v }, r = E.rebuild(shown.type, params, cur.p, modelById(cur.p.model)), msg = $('#dmsg'); if (r.why) { msg.hidden = false; msg.textContent = r.why; return; } msg.hidden = true; cur.sel = { type: shown.type, params }; save(); shown = r; snapshot(); paintVisual(); refreshNumbers(); });
}
/** Durante un ritocco aggiorna i numeri e lascia al loro posto i comandi sotto il dito. */
function refreshNumbers() { const n = document.createElement('div'); n.innerHTML = moreHtml(); for (const q of ['.set', '.rates', '.warn', '[data-more=why]', '[data-more=pos]', '[data-more=mis]']) $(q, $('#more')).replaceWith($(q, n)); if (!$('#reset')) { const b = $('#reset', n); $('[data-more=adj] > div').append(b); b.onclick = () => { cur.sel.params = null; save(); select(); }; } }

/* ---------- condivisione ---------- */
const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
function projectLink() { const d = {}; for (const k in cur.p) if (JSON.stringify(cur.p[k]) !== JSON.stringify(E.DEFAULTS[k])) d[k] = cur.p[k]; return `${location.origin}${location.pathname}#apri-${b64(JSON.stringify({ p: d, s: { type: shown.type, params: cur.sel?.params || null } }))}`; }
async function copy(t, ok) { try { await navigator.clipboard.writeText(t); toast(ok); } catch { dialog('Copia manuale', `<textarea readonly>${esc(t)}</textarea>`); const a = $('textarea', D); a.focus(); a.select(); } }
const fname = () => `Scheda sub ${(cur.p.name || 'progetto').normalize('NFD').replace(/[^\w -]/g, '').trim() || 'progetto'} ${E.TYPES[shown.type].replace(/[^\w -]/g, ' ')}`;
async function give(blob, name) {
  if (EMBED) {
    if (saver) { try { await saver.save({ filename: name, data: blob }); toast('Scheda salvata'); } catch { toast('Salvataggio annullato o non consentito qui.'); } return; }
    if (blob.type.startsWith('image/')) { const u = URL.createObjectURL(blob); dialog('Scheda di montaggio', `<img src="${u}" alt="Scheda di montaggio"><p class="note">Tieni premuta l'immagine per salvarla.</p>`); } else toast('Qui il PDF non si può salvare. Usa Immagine.'); return;
  }
  const f = new File([blob], name, { type: blob.type }); if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Scheda salvata nei download');
}

$('#share').onclick = () => {
  if (!shown) return; dialog('Condividi la scheda', `<label class="name">Nome dell'evento<input id="pname" maxlength="60" autocomplete="off" placeholder="Facoltativo" value="${esc(cur.p.name)}"></label><div class="opts"><button class="go" data-a="pdf">PDF</button><button data-a="png">Immagine</button><button data-a="txt">Copia testo per WhatsApp</button>${EMBED ? '' : '<button data-a="url">Link al progetto</button>'}</div>`);
  $('#pname').oninput = e => { cur.p.name = e.target.value.slice(0, 60); save(); }; const sheet = () => sheetCanvas(shown, ctx, THEMES.chiaro, fontsOf());
  $$('[data-a]', D).forEach(b => b.onclick = async () => { const a = b.dataset.a; if (a === 'txt') { D.close(); return copy(textSheet(shown, ctx), 'Testo copiato'); } if (a === 'url') { const u = projectLink(); D.close(); if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: cur.p.name || 'Progetto sub', url: u }); return; } catch (e) { if (e.name === 'AbortError') return; } } return copy(u, 'Link copiato'); } b.disabled = true; const c = await sheet(); await give(a === 'png' ? await toBlob(c) : await toPdf(c), `${fname()}.${a}`); b.disabled = false; });
};

/* ---------- progetti, metodo ---------- */
const opened = () => { pick = null; all = false; view = 'posa'; res = null; shown = null; save(); if (D.open) D.close(); $('#badge').textContent = 'Un momento'; $('#title').textContent = 'Calcolo la disposizione'; $('#line').textContent = ''; renderAsk(); compute(); location.hash = '#disposizione'; };
function projectDialog(x) {
  dialog('Progetto', `<label class="name">Nome<input id="pname" maxlength="60" autocomplete="off" placeholder="${esc(label({ p: { ...x.p, name: '' } }))}" value="${esc(x.p.name)}"></label><div class="two"><button id="pdup">Duplica</button><button id="pdel" class="del">Elimina</button></div>`, 'Fatto'); onClose = renderHome;
  $('#pname').oninput = e => { x.p.name = e.target.value.slice(0, 60); const t = x.t; save(); x.t = x === cur ? x.t : t; };
  $('#pdup').onclick = () => { const y = { ...structuredClone(x), id: fresh().id, t: Date.now() }; y.p.name = `${label(x)} copia`.slice(0, 60); projects.push(y); cur = y; opened(); toast('Progetto duplicato'); };
  $('#pdel').onclick = () => { const was = x === cur; projects = projects.filter(y => y !== x); if (was) { cur = null; res = shown = null; } save(); D.close(); if (was) location.hash = '#home'; renderHome(); toast('Progetto eliminato', 'Annulla', () => { projects.push(x); save(); renderHome(); }); };
}
$('#proj').onclick = () => cur && projectDialog(cur);

/* ---------- ingresso ---------- */
const sea = wave($('#sea'), T), day = t => { const d = new Date(t), n = new Date(), k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return k <= 0 ? 'Oggi' : k === 1 ? 'Ieri' : d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', ...(d.getFullYear() !== n.getFullYear() && { year: 'numeric' }) }); };
function renderHome() {
  const list = [...projects].sort((a, b) => b.t - a.t), t = T();
  document.body.classList.toggle('empty', !list.length); $('#recent').innerHTML = list.length ? `<h2>I tuoi progetti</h2><ul>${list.map(x => { const s = x.snap, pic = s ? thumb({ boxes: s.b.map(([px, y, ang, rev, pol]) => ({ x: px, y, ang, rev, pol })) }, { m: { w: s.w, d: s.d }, p: x.p }, t, 92, 60) : ''; return `<li><button type="button" class="pj" data-o="${esc(x.id)}"><span class="pic">${pic}</span><span class="tx"><b>${esc(label(x))}</b><small>${s ? esc(s.n) : 'Apri per calcolare'}</small><small>${x.p.name ? `${x.p.n} × ${esc(modelById(x.p.model).name)}, ` : ''}${day(x.t)}</small></span></button><button type="button" class="dots" data-e="${esc(x.id)}" aria-label="Opzioni di ${esc(label(x))}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.500" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="12" cy="18.500" r="1.600"/></svg></button></li>`; }).join('')}</ul>` : '';
  $$('[data-o]').forEach(b => b.onclick = () => { cur = projects.find(x => x.id === b.dataset.o); const t = cur.t; opened(); cur.t = t; store.set('projects', projects); }); $$('[data-e]').forEach(b => b.onclick = () => projectDialog(projects.find(x => x.id === b.dataset.e)));
}

/* ---------- progetto nuovo, un passo alla volta ---------- */
const STEPS = ['model', 'n', 'palco', 'posto', 'pubblico', 'taglio'], WF = { ...F };
let draft = null, show = null;
const blankDraft = () => ({ ...sanitize({ n: 4, stageW: 10, stageD: 8, depth: 2.5, audW: 20, audD: 25 }), model: null, done: 0 });
function renderStep(i) {
  if (!draft) draft = store.get('draft', null); draft = draft && typeof draft === 'object' ? { ...sanitize(draft), model: MODELS.some(m => m.id === draft.model) ? draft.model : null, done: +draft.done || 0 } : blankDraft();
  i = Math.max(0, Math.min(i, draft.done, STEPS.length - 1)); const st = STEPS[i], p = draft, keep = () => { store.set('draft', draft); show(st, draft); }, go = () => { draft.done = Math.max(draft.done, i + 1); store.set('draft', draft); location.hash = `#nuovo-${i + 2}`; };
  const fin = () => { const x = fresh({ ...draft, name: '' }); projects.push(x); cur = x; store.set('recent', [p.model, ...store.get('recent', []).filter(m => m !== p.model)].slice(0, 3)); draft = null; store.set('draft', null); history.replaceState(null, '', '#home'); opened(); };
  const q = (k, l, h) => field('w', k, WF[k], p[k], h, l), m = modelById(p.model || 'dbs182'); let title, body, next = 'Avanti';
  if (st === 'model') { const rec = store.get('recent', []), ids = [...MODELS].filter(x => !x.generic), used = (Array.isArray(rec) ? rec : []).map(id => ids.find(x => x.id === id)).filter(Boolean), card = x => `<button type="button" data-m="${x.id}" aria-pressed="${x.id === p.model}"><b>${x.name}</b><small>${x.generic ? 'Inserisci le misure' : x.brand}</small></button>`; title = 'Che sub usi?'; body = `${used.length ? `<p class="br">Usati di recente</p><div class="cards">${used.map(card).join('')}</div><p class="br">Tutti</p>` : ''}<div class="cards">${ids.filter(x => !used.includes(x)).map(card).join('')}${card({ id: 'generico', name: 'Altro modello', generic: true })}</div>${p.model === 'generico' ? ['gw', 'gh', 'gd'].map(k => q(k)).join('') : ''}`; }
  if (st === 'n') { title = 'Quanti ne hai?'; body = `<div class="quick six">${[2, 4, 6, 8, 12, 16].map(v => `<button type="button" data-n="${v}" aria-pressed="${v === p.n}">${v}</button>`).join('')}</div>${q('n', 'Numero di sub')}`; }
  if (st === 'palco') { title = 'Quanto è grande il palco?'; body = q('stageW', 'Larghezza') + q('stageD', 'Profondità'); }
  if (st === 'posto') { title = 'Dove vanno i sub?'; body = `${seg('wplace', p.place, [['davanti', 'Davanti'], ['sotto', 'Sotto il palco'], ['lati', 'Ai lati']], 'Posizione')}${q('depth', DEPTH[p.place][0], DEPTH[p.place][1])}`; }
  if (st === 'pubblico') { title = 'Quanto è grande l\'area del pubblico?'; body = q('audW', 'Larghezza') + q('audD', 'Profondità'); }
  if (st === 'taglio') { title = 'A che frequenza tagli i sub?'; next = 'Mostra la disposizione'; body = `<div class="quick">${[80, 90, 100, 120].map(v => `<button type="button" data-f="${v}" aria-pressed="${v === p.fc}">${v} Hz</button>`).join('')}</div>${q('fc', 'Altro valore')}`; }
  $('#wz').innerHTML = `<div class="wtop"><button type="button" class="ic" id="wback" aria-label="Indietro"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 5.500 8 12l6.500 6.500"/></svg></button><div class="prog" role="progressbar" aria-valuemin="1" aria-valuemax="${STEPS.length}" aria-valuenow="${i + 1}" aria-label="Passo ${i + 1} di ${STEPS.length}">${STEPS.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div><button type="button" class="ic" id="wx" aria-label="Esci"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.500 6.500 11 11M17.500 6.500l-11 11"/></svg></button></div><h1 tabindex="-1">${title}</h1><div class="wb">${body}</div><div class="wn"><button type="button" class="go" id="wnext" ${st === 'model' && !p.model ? 'disabled' : ''}>${next}</button></div>`;
  if (!show) show = scene($('#scene')); show(st, p); const el = $('#wz');
  const sync = () => { $$('[data-n]', el).forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === p.n)); $$('[data-f]', el).forEach(b => b.setAttribute('aria-pressed', +b.dataset.f === p.fc)); };
  bindFields(el, WF, k => p[k], (k, v) => { p[k] = v; sync(); keep(); }); $('#wnext').onclick = st === 'taglio' ? fin : go; $('#wback').onclick = () => { location.hash = i ? `#nuovo-${i}` : '#home'; }; $('#wx').onclick = () => { draft = null; store.set('draft', null); location.hash = '#home'; }; el.parentNode.dataset.step = st;
  $$('[data-m]', el).forEach(b => b.onclick = () => { p.model = b.dataset.m; keep(); if (p.model === 'generico') { renderStep(i); $('.num', el).scrollIntoView({ block: 'center' }); return; } $$('[data-m]', el).forEach(x => x.setAttribute('aria-pressed', x === b)); $('#wnext').disabled = false; setTimeout(go, 480); });
  $$('[data-n]', el).forEach(b => b.onclick = () => { p.n = +b.dataset.n; $('.num', el).show(); sync(); keep(); }); $$('[data-f]', el).forEach(b => b.onclick = () => { p.fc = +b.dataset.f; $('.num', el).show(); sync(); keep(); });
  $$('[data-seg=wplace] button', el).forEach(b => b.onclick = () => { p.place = b.dataset.v; keep(); renderStep(i); $(`[data-seg=wplace] [data-v=${p.place}]`, el).focus({ preventScroll: true }); });
}
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, EASE = 'cubic-bezier(.3,.8,.25,1)', wait = ms => new Promise(f => setTimeout(f, ms));
let moving = false, stepNow = -1;
/** Dall'ingresso al progetto nuovo: le onde partono, gli otto sub si uniscono e diventano quello del primo passo. */
$('#new').onclick = async () => {
  if (moving) return; draft = blankDraft(); store.set('draft', draft); if (calm()) { location.hash = '#nuovo-1'; return; }
  moving = true; const t = T(), subs = sea.release().map(b => { const e = document.createElement('i'); e.className = 'fly'; Object.assign(e.style, { left: b.x + 'px', top: b.y + 'px', width: b.w + 'px', height: b.h + 'px', background: b.full ? t.ink : t.bg }); document.body.append(e); return { e, b }; });
  try {
    [['.intro', -26], ['.acts', 34], ['#recent', 46], ['.top', -12]].forEach(([q, y]) => $(q)?.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateY(${y}px)` }], { duration: 210, easing: 'ease-in', fill: 'forwards' })); await wait(215);
    $('#scene').classList.add('still'); document.body.classList.add('arrive'); location.hash = '#nuovo-1'; for (let i = 0; i < 20 && document.body.dataset.view !== 'nuovo'; i++) await wait(16);
    const to = $('#scene .boxes rect').getBoundingClientRect(); await Promise.all(subs.map(({ e, b }, i) => e.animate([{ transform: 'none', background: e.style.background, borderColor: t.ink }, { transform: `translate(${to.left - b.x}px,${to.top - b.y}px) scale(${to.width / b.w},${to.height / b.h})`, background: t.accent, borderColor: t.accent }], { duration: 520, delay: (i % 4) * 28, easing: EASE, fill: 'both' }).finished));
  } finally { document.body.classList.remove('arrive'); subs.forEach(s => s.e.remove()); $$('.intro,.acts,#recent,.top').forEach(e => e.getAnimations().forEach(x => x.cancel())); requestAnimationFrame(() => $('#scene').classList.remove('still')); moving = false; }
};
$('#info').onclick = () => dialog('Guida e metodo', `<h3>Disposizione</h3><p>Inserisci sub, palco, posizione, pubblico e taglio. L'app disegna la disposizione consigliata.</p><ul class="plain"><li><b>Copertura</b>Mappa di dove il suono è più forte o più debole, una frequenza alla volta.</li><li><b>Alternative</b>Altre disposizioni possibili, ognuna con il motivo per cui potresti preferirla.</li><li><b>Cosa impostare</b>Delay e polarità. I sub con la stessa lettera hanno la stessa impostazione.</li><li><b>Come rende</b>Uniformità lungo il pubblico, livello in platea e livello sul palco.</li><li><b>Ritocca le misure</b>Cambi passo, distanza o angolo e i valori si aggiornano.</li><li><b>Condividi</b>Scheda con disegno e misure per chi monta.</li></ul><h3>Calcoli</h3><ul class="plain">${Object.entries(TOOLS).map(([k, t]) => `<li><b>${t}</b>${HELP[k]}</li>`).join('')}</ul><h3>Come calcola</h3><p>Ogni sub è trattato come una sorgente puntiforme che emette in tutte le direzioni, all'aperto e senza ostacoli. Il livello in un punto è la somma delle onde di tutti i sub. La velocità del suono è quella a 20 °C.</p><h3>Cosa va misurato</h3><p>Le distanze sono geometria. Delay, livelli e frequenze di cancellazione sono teorici e vanno confermati sul posto. Pareti, palco, fase del preset e allineamento con il main non sono nel modello.</p><h3>Come sceglie la consigliata</h3><p>Pesa insieme quattro cose: uniformità, spinta in platea, silenzio sul palco e semplicità di montaggio (delay diversi, spazio occupato, posa in curva). I pesi cambiano con la situazione: un pubblico largo rispetto al palco alza l'uniformità, uno profondo o pochi sub la spinta, i sub sotto il palco il silenzio.</p><p>Un punto debole pesa più di un punto forte. Se due proposte si equivalgono vince la più semplice. Con le file a meno di 1 m una proposta non viene consigliata, se ce n'è un'altra possibile. I pesi sono una scelta di progetto, non una misura.</p><h3>Verifica delle formule</h3><p>Ogni versione viene confrontata con due simulazioni separate, la somma degli impulsi nel tempo e l'equazione delle onde in tre dimensioni.</p><h3>Schede tecniche</h3><ul class="plain">${MODELS.filter(m => !m.generic).map(m => `<li><a href="${m.url}" target="_blank" rel="noopener">${m.brand} ${m.name}</a>${m.band}. ${m.spl}.</li>`).join('')}</ul><p class="note">Quartonda non è affiliata ai marchi citati. Carattere Host Grotesk, licenza SIL OFL.</p>`);
$('#theme').onclick = () => { mode = mode === 'scuro' ? 'chiaro' : 'scuro'; store.set('mode', mode); applyLook(); if (cur && shown) paintAll(); else renderCalc(); renderHome(); };

/* ---------- calcoli rapidi ---------- */
const C20 = E.soundSpeed(20), QD = { tool: 'righe', mode: 'grad', from: 'd', d: 1.4, ms: 4.08, f: 61, fc: 90, n: 6, s: 1.5, arc: 'el', by: 'ang', ang: 60, R: 6, sf: 100, wl: 80, dist: 10, tms: 29, temp: 20 }, Q = { ...QD, ...store.get('calc', {}) };
const QF = { d: ['Distanza tra le griglie', .3, 4, .05, 2, 'm'], ms: ['Delay', .8, 12, .1, 2, 'ms'], f: ['Frequenza', 20, 160, 1, 0, 'Hz'], fc: F.fc, n: ['Sub', 2, 24, 1, 0, ''], s: DF.s, ang: ['Angolo tra gli estremi', 0, 150, 5, 0, '°'], R: ['Raggio', 1, 60, .5, 1, 'm'], sf: ['Frequenza più alta', 40, 200, 5, 0, 'Hz'], wl: ['Frequenza', 20, 200, 1, 0, 'Hz'], dist: ['Distanza', .1, 100, .1, 1, 'm'], tms: ['Tempo', .1, 300, .1, 1, 'ms'], temp: ['Temperatura dell\'aria', -10, 45, 1, 0, '°C'] };
for (const k in QF) Q[k] = Number.isFinite(Q[k]) ? Math.min(QF[k][2], Math.max(QF[k][1], Q[k])) : QD[k];
const TOOLS = { righe: 'Due file di sub', arco: 'Arco di sub', passo: 'Spazio tra i sub', onda: 'Lunghezza d\'onda', tempo: 'Distanza e tempo', suono: 'Velocità del suono' };
const HELP = {
  righe: 'Hai due file di sub, una dietro l\'altra. Ti dice che delay e che polarità dare, e a quali frequenze quella distanza funziona.',
  arco: 'Vuoi allargare la copertura. Ti dà il delay di ogni sub in linea, oppure di quanto arretrarlo e ruotarlo se li metti in curva.',
  passo: 'Quanto puoi distanziare i sub di una linea prima che il suono si divida in più direzioni.',
  onda: 'Quanto è lunga un\'onda a una certa frequenza. Un quarto d\'onda è la distanza su cui si ragiona per cardioidi ed end-fire.',
  tempo: 'Trasforma metri in millisecondi e viceversa, per esempio per il delay di un front fill o di una torre.',
  suono: 'Quanto cambia la velocità del suono con la temperatura, e di quanto sbaglia un delay calcolato a 20 °C.'
}, MODE = {
  grad: 'Tutti i sub guardano il pubblico. La fila dietro va invertita e ritardata: cancella verso il palco.',
  rev: 'La fila dietro è girata verso il palco, invertita e ritardata. Cancella verso il palco in meno spazio.',
  endfire: 'Stessa polarità ovunque, si ritarda la fila davanti. Spinge di più in platea, ma sul palco cancella solo attorno a una frequenza.'
};
const big = (l, v, u = '') => `<div class="big"><span>${l}</span><b>${v}${u ? `<i> ${u}</i>` : ''}</b></div>`, sm = (l, v, u = '') => `<div><span>${l}</span><b>${v}${u ? `<i> ${u}</i>` : ''}</b></div>`;
function calcOut() {
  const c = C20; let out = '', extra = '';
  if (Q.tool === 'righe') { const g = Math.max(.05, Q.from === 'd' ? Q.d : Q.from === 'ms' ? E.msToDist(Q.ms, c) : c / (4 * Q.f)), r = E.twoRows(Q.mode, g, c), ef = Q.mode === 'endfire';
    out = (Q.from === 'd' ? '' : big('Distanza tra le griglie', num(g, 2), 'm')) + big(`Delay sulla fila ${ef ? 'davanti' : 'dietro'}`, num(r.delayMs, 2), 'ms') + `<div class="say">${ef ? 'Polarità normale su tutte e due le file' : 'Polarità inversa sulla fila dietro'}</div>` + (ef ? sm('Sul palco cancella di più a', num(r.rearNull, 0), 'Hz') + sm('Sul palco cancella da', `${num(r.rearBand[0], 0)} a ${num(r.rearBand[1], 0)}`, 'Hz') : sm('In platea spinge di più a', num(r.frontPeak, 0), 'Hz') + sm('In platea si annulla a', num(r.frontNull, 0), 'Hz') + sm('In platea conviene da', `${num(r.band[0], 0)} a ${num(r.band[1], 0)}`, 'Hz') + sm(`In platea a ${Q.fc} Hz, rispetto a una fila`, Math.max(-40, r.front(Q.fc)) <= -40 ? '−40' : sign(r.front(Q.fc)), 'dB'));
    extra = chart(r, ef) + `<p class="note">${ef ? 'Davanti le file sommano sempre. Il grafico mostra quanto arriva dietro rispetto a una fila sola.' : `Con taglio a ${Q.fc} Hz conviene non superare ${num(E.maxRowGap(Q.fc, c), 2)} m.`}${Q.mode === 'rev' ? ' Sub affiancati con i retri allineati: la distanza è la profondità del cabinet. Schiena contro schiena: due profondità più lo spazio dei cavi.' : ''}</p>`; }
  if (Q.tool === 'arco') { const el = Q.arc === 'el', xs = E.centers(Q.n, Q.s), raw = Q.by === 'R' ? (el ? E.electronicArcAngle(xs, Q.R) : E.physicalArcAngle(Q.n, Q.s, Q.R)) : Q.ang, bad = !el && raw > 180, a = Math.min(raw, 180), e = el ? E.electronicArc(xs, a, c) : E.physicalArc(Q.n, Q.s, a), inf = !Number.isFinite(e.R);
    if (bad) return '<p class="err">Con questo raggio l\'arco supera il semicerchio. Aumenta il raggio o riduci i sub.</p>';
    out = (Q.by === 'ang' ? big('Raggio', inf ? 'Linea retta' : num(e.R, 2), inf ? '' : 'm') : big('Angolo tra gli estremi', num(a, 0) + '°')) + (el ? sm('Delay agli estremi', num(e.ms[0], 2), 'ms') + sm('Lunghezza della linea', num((Q.n - 1) * Q.s, 2), 'm') : sm('Estremi più indietro di', num(e.sag, 2), 'm') + sm('Angolo tra due sub', num(a / (Q.n - 1), 1) + '°'));
    extra = `<table><thead><tr><th>Sub</th><th>Dal centro</th><th>${el ? 'Delay' : 'Indietro di'}</th>${el ? '' : '<th>Ruota di</th>'}</tr></thead><tbody>${xs.map((x, i) => { const P = el ? { x } : e.pts[i]; return `<tr><td><b>${i + 1}</b></td><td>${side(P)}</td><td><b>${el ? `${num(e.ms[i], 2)} ms` : `${num(-P.y, 2)} m`}</b></td>${el ? '' : `<td>${num(Math.abs(P.ang), 1)}°</td>`}</tr>`; }).join('')}</tbody></table>`; }
  if (Q.tool === 'passo') { out = big('Distanza massima tra i centri', num(E.maxSpacing(Q.sf, c), 2), 'm') + sm('Con 1,50 m arrivi a', num(E.maxSpacingFreq(1.5, c), 0), 'Hz'); extra = '<p class="note">È mezza lunghezza d\'onda. Oltre questa distanza nascono lobi laterali.</p>'; }
  if (Q.tool === 'onda') { const l = c / Q.wl; out = big('Lunghezza d\'onda', num(l, 2), 'm') + sm('Metà', num(l / 2, 2), 'm') + sm('Un quarto', num(l / 4, 2), 'm') + sm('Periodo', num(1000 / Q.wl, 2), 'ms') + sm('Mezzo periodo, 180°', num(500 / Q.wl, 2), 'ms'); }
  if (Q.tool === 'tempo') out = big(`${num(Q.dist, 1)} m sono`, num(E.distToMs(Q.dist, c), 2), 'ms') + big(`${num(Q.tms, 1)} ms sono`, num(E.msToDist(Q.tms, c), 2), 'm');
  if (Q.tool === 'suono') { const v = E.soundSpeed(Q.temp); out = big('Velocità del suono', num(v, 1), 'm/s') + sm('Tempo per un metro', num(1000 / v, 3), 'ms') + sm('Su 30 m, rispetto a 20 °C', sign(30000 / v - 30000 / C20, 2), 'ms'); }
  return `<div class="outs">${out}</div>${extra}`;
}
function renderCalc(refocus) {
  const el = $('#v-calcoli'); if (!Object.hasOwn(TOOLS, Q.tool)) Q.tool = 'righe'; const f = (k, l, h) => field('q', k, QF[k], Q[k], h, l); let inp = '';
  if (Q.tool === 'righe') inp = `<h3>Configurazione</h3>${seg('mode', Q.mode, [['grad', 'Gradiente'], ['rev', 'Sub girati'], ['endfire', 'End-fire']], 'Configurazione')}<p class="note">${MODE[Q.mode]}</p><h3>Cosa conosci</h3>${seg('from', Q.from, [['d', 'Distanza'], ['ms', 'Delay'], ['f', 'Frequenza']], 'Cosa conosci')}${Q.from === 'f' ? f('f', Q.mode === 'endfire' ? 'Frequenza da cancellare dietro' : 'Frequenza da spingere davanti') : f(Q.from)}${Q.mode === 'endfire' ? '' : f('fc')}`;
  if (Q.tool === 'arco') inp = `<h3>Tipo di arco</h3>${seg('arc', Q.arc, [['el', 'Con i delay'], ['ph', 'Con i sub in curva']], 'Tipo di arco')}${f('n')}${f('s')}<h3>Cosa conosci</h3>${seg('by', Q.by, [['ang', 'Angolo'], ['R', 'Raggio']], 'Cosa conosci')}${f(Q.by)}`;
  if (Q.tool === 'passo') inp = f('sf', 'Frequenza più alta', 'Di solito il taglio'); if (Q.tool === 'onda') inp = f('wl'); if (Q.tool === 'tempo') inp = f('dist') + f('tms'); if (Q.tool === 'suono') inp = f('temp');
  el.innerHTML = `<h1>Calcoli</h1><div class="tools" role="group" aria-label="Calcolo">${Object.entries(TOOLS).map(([id, t]) => `<button type="button" data-tool="${id}" aria-pressed="${id === Q.tool}">${t}</button>`).join('')}</div><p class="help">${HELP[Q.tool]}</p><div class="cg"><div class="res" id="cout">${calcOut()}</div><div class="inp">${inp}</div></div>${Q.tool === 'suono' ? '' : '<p class="note">Calcoli teorici a 20 °C.</p>'}`;
  bindFields(el, QF, k => Q[k], (k, v) => { Q[k] = v; store.set('calc', Q); $('#cout').innerHTML = calcOut(); }); $$('[data-tool]', el).forEach(b => b.onclick = () => { Q.tool = b.dataset.tool; store.set('calc', Q); renderCalc(`[data-tool=${Q.tool}]`); }); $$('[data-seg] button', el).forEach(b => b.onclick = () => { const k = b.parentNode.dataset.seg; Q[k] = b.dataset.v; store.set('calc', Q); renderCalc(`[data-seg=${k}] [data-v=${b.dataset.v}]`); }); if (refocus) $(refocus, el)?.focus({ preventScroll: true }); const tb = $('.tools', el), on = $('[aria-pressed=true]', tb); tb.scrollLeft = on.offsetLeft - tb.offsetLeft - (tb.clientWidth - on.offsetWidth) / 2;
}
function chart(r, ef) {
  const W = 360, H = 200, L = 34, B = 26, x = f => L + (W - L - 8) * Math.log(f / 20) / Math.log(10), y = d => 10 + (H - B - 10) * (9 - d) / 33, fn = ef ? r.rear : r.front, P = []; for (let i = 0; i <= 160; i++) { const f = 20 * 10 ** (i / 160); P.push(`${x(f).toFixed(1)} ${y(Math.max(-24, fn(f))).toFixed(1)}`); }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Livello ${ef ? 'dietro' : 'davanti'} delle due file rispetto a una sola, da 20 a 200 Hz"><text class="t" x="${L}" y="${H - B - 8}" dx="6">${ef ? 'Dietro' : 'Davanti'}, dB rispetto a una fila</text>${[6, 0, -6, -12, -18].map(d => `<path d="M${L} ${y(d)}H${W - 8}" stroke="var(--${d ? 'line' : 'ink'})" stroke-width="${d ? 1 : 1.5}"/><text x="${L - 5}" y="${y(d) + 4}" text-anchor="end">${num(d, 0)}</text>`).join('')}${[20, 40, 60, 80, 100, 150, 200].map(f => `<text x="${Math.min(x(f), W - 14)}" y="${H - 8}" text-anchor="middle">${f}</text>`).join('')}<path d="M${x(Q.fc)} 10V${H - B}" stroke="var(--ink)" stroke-dasharray="5 4" stroke-width="1.5"/><text class="t" x="${x(Q.fc) + (Q.fc > 115 ? -5 : 5)}" y="20" text-anchor="${Q.fc > 115 ? 'end' : 'start'}">taglio</text><path d="M${P.join('L')}" fill="none" stroke="var(--accent)" stroke-width="3.5" stroke-linejoin="round"/></svg>`;
}


/* ---------- navigazione ---------- */
function save0() { const t = cur?.t; save(); if (cur) cur.t = t; store.set('projects', projects); }
function route() {
  const m = location.hash.match(/^#([a-z]+)(?:-(.+))?$/); let v = m?.[1] || 'home';
  if (v === 'apri') { history.replaceState(null, '', '#home'); try { const o = JSON.parse(unb64(m[2])), x = fresh(o.p); x.sel = cleanSel(o.s); projects.push(x); cur = x; opened(); toast('Progetto aperto e salvato'); return; } catch { toast('Il link del progetto non è leggibile. Fattelo rimandare.'); v = 'home'; } }
  if (!['home', 'nuovo', 'disposizione', 'calcoli'].includes(v) || (v === 'disposizione' && !cur)) v = 'home';
  if (D.open) D.close(); const was = document.body.dataset.view; document.body.dataset.view = v; $$('.tabs a').forEach(a => a.dataset.tab === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); if (was !== v || v === 'nuovo') scrollTo(0, 0);
  if (v === 'home') { renderHome(); sea.start(); } else sea.stop(); if (v === 'nuovo') { renderStep((parseInt(m?.[2]) || 1) - 1); const i = (parseInt(m?.[2]) || 1) - 1; if (!calm() && was === 'nuovo' && i !== stepNow) $$('#wz h1,.wb').forEach((e, k) => e.animate([{ opacity: 0, transform: `translateX(${i > stepNow ? 34 : -34}px)` }, { opacity: 1, transform: 'none' }], { duration: 340, delay: k * 45, easing: EASE, fill: 'backwards' })); stepNow = i; $('#wz h1').focus({ preventScroll: true }); } else stepNow = -1; if (v === 'disposizione') { if (!res) compute(); if (shown) fitTitle(); paintVisual(); } if (was !== v && !calm() && v !== 'nuovo') $(`#v-${v}`).animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE });
}
/** Installazione: finestra di Chrome quando è disponibile, altrimenti i passaggi da fare a mano. */
const PAGE = 'https://fedeluzzardi.github.io/QuartOnda/', installed = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true;
const instShow = () => { $('#inst').hidden = installed(); };
function instHelp() {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), and = /Android/.test(ua);
  if (EMBED) { dialog('Installa l\'app', `<p>Questa è un'anteprima e non si può installare. Apri questo indirizzo in ${ios ? 'Safari' : 'Chrome'}.</p><p class="addr">${PAGE}</p><button class="go" type="button" id="cpa">Copia l'indirizzo</button>`); $('#cpa', D).onclick = () => copy(PAGE, 'Indirizzo copiato'); return; }
  const li = ios ? ['Apri questa pagina in Safari.', 'Tocca il pulsante Condividi.', 'Scegli "Aggiungi alla schermata Home".'] : and ? ['Apri questa pagina in Chrome. Da WhatsApp, Instagram o altre app non si può installare.', 'Tocca i tre puntini in alto a destra.', 'Scegli "Aggiungi a schermata Home" o "Installa app".', 'Se la voce non c\'è, controlla che Quartonda non sia già installata.'] : ['Apri questa pagina in Chrome o Edge.', 'Premi l\'icona di installazione a destra nella barra dell\'indirizzo.'];
  dialog('Installa l\'app', `<ol class="steps">${li.map(x => `<li>${x}</li>`).join('')}</ol><p class="addr">${PAGE}</p><button class="go" type="button" id="cpa">Copia l'indirizzo</button>`); $('#cpa', D).onclick = () => copy(PAGE, 'Indirizzo copiato');
}
$('#instb').onclick = async () => { const e = window.QO_INSTALL; if (!e) return instHelp(); window.QO_INSTALL = null; e.prompt(); const { outcome } = await e.userChoice; if (outcome === 'accepted') $('#inst').hidden = true; };
addEventListener('qo-install', instShow); addEventListener('appinstalled', () => { $('#inst').hidden = true; toast('Quartonda è installata'); }); instShow();
// È un'app, non una pagina: niente menu e niente trascinamenti tenendo premuto, tranne dove si scrive.
for (const t of ['contextmenu', 'dragstart']) document.addEventListener(t, e => { if (!e.target.closest?.('input,textarea')) e.preventDefault(); });
addEventListener('hashchange', route); let rs, rw = innerWidth; addEventListener('resize', () => { if (innerWidth === rw) return; rw = innerWidth; clearTimeout(rs); rs = setTimeout(() => { if (shown) fitTitle(); paintVisual(); if (document.body.dataset.view === 'home') sea.start(); }, 120); });
let tx = null; $('#plan').addEventListener('touchstart', e => { tx = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true }); $('#plan').addEventListener('touchend', e => { if (!tx) return; const dx = e.changedTouches[0].clientX - tx[0], dy = e.changedTouches[0].clientY - tx[1]; tx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1); }, { passive: true });
applyLook(); if (cur) renderAsk(); renderCalc(); save0(); route();

// Nella versione di prova un aggiornamento ricarica la pagina: i dati inseriti vengono ripresi.
const hot = EMBED && globalThis.claude?.hot;
if (hot) { hot.snapshot?.(() => ({ projects, current: cur?.id, draft, mode, calc: Q, hash: location.hash })); hot.ready?.(d => { if (!d) return; const l = load(d.projects); if (l.length) projects = l; cur = projects.find(x => x.id === d.current) || cur; if (d.draft) store.set('draft', draft = d.draft); if (Object.hasOwn(THEMES, d.mode || '')) mode = d.mode; for (const k in Q) if (typeof d.calc?.[k] === typeof Q[k]) Q[k] = d.calc[k]; applyLook(); if (cur) renderAsk(); renderCalc(); save0(); if (/^#[a-z]+(-\d)?$/.test(d.hash || '') && d.hash !== location.hash) location.hash = d.hash; else route(); }); }

/* ---------- offline e aggiornamenti ---------- */
if (!EMBED && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) { let reload = false; navigator.serviceWorker.register('sw.js').then(r => { const ask = w => toast('Nuova versione pronta', 'Aggiorna', () => { reload = true; w.postMessage('skip'); }); if (r.waiting && navigator.serviceWorker.controller) ask(r.waiting); r.onupdatefound = () => { const w = r.installing; w.onstatechange = () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); }; }; }).catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (reload) location.reload(); }); }
