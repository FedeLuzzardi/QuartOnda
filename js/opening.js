// Apertura: gli archi dell'icona partono dall'angolo in basso a sinistra, attraversano lo schermo e scoprono l'ingresso.
const RINGS = { scuro: ['#0F2A37', '#176083', '#2A9BCB', '#5CCFFA', '#E3F7FF'], chiaro: ['#BCD3DD', '#7FB4CB', '#2F8DB5', '#00628C', '#0A2A3A'] };
const GAP = 85, RUN = 980, ease = p => p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
/** Disegna sopra la pagina e chiama `reveal` quando l'ingresso comincia a vedersi. Un tocco la conclude subito. */
export function opening(mode, bg, reveal) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio || 1, 2), R = Math.hypot(W, H) + 4, list = RINGS[mode] || RINGS.scuro;
  c.className = 'opening'; c.setAttribute('aria-hidden', 'true'); c.width = W * d; c.height = H * d; g.scale(d, d);
  const disc = r => { g.beginPath(); g.arc(0, H, r, 0, 7); g.fill(); };
  let t0 = 0, shown = false, skip = false;
  const frame = ms => {
    t0 ||= ms; const t = ms - t0, at = i => R * ease(Math.max(0, Math.min(1, (t - i * GAP) / RUN)));
    g.globalCompositeOperation = 'source-over'; g.fillStyle = bg; g.fillRect(0, 0, W, H);
    list.forEach((k, i) => { g.fillStyle = k; disc(at(i)); });
    g.globalCompositeOperation = 'destination-out'; const hole = at(list.length - .62); disc(hole);
    if (!shown && (hole > R * .12 || skip)) { shown = true; reveal(); }
    if (hole >= R || skip) { c.remove(); removeEventListener('pointerdown', end); return; } requestAnimationFrame(frame);
  };
  const end = () => { skip = true; }; addEventListener('pointerdown', end);
  g.fillStyle = bg; g.fillRect(0, 0, W, H); document.body.append(c); requestAnimationFrame(frame);
}
