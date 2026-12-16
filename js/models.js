// Archivio sub. Solo dati letti sulle schede dei costruttori (dicembre 2026), con la fonte.
// Misure in metri. cps = canali di finale per sub. maxLink = sub in parallelo per linea.
// linkSrc dice da dove viene maxLink. cardioid = direttività cardioide già nel cabinet.
export const MODELS = [
  { id: 'generico', brand: 'Generico', name: 'Sub generico', generic: true, w: 1.1, h: 0.6, d: 0.7, cps: 1, maxLink: 4,
    linkSrc: 'Da impostare in base a impedenza e finale', band: null, note: 'Misure e canali si inseriscono a mano.' },
  { id: 'dbs182', brand: 'Outline', name: 'DBS 18-2', w: 1.124, h: 0.605, d: 0.65, kg: 93.5, cps: 2, maxLink: 1,
    linkSrc: 'Regola di lavoro: uno Speakon per sub, nessun link', band: '28-160 Hz (-10 dB), 34-107 Hz (±3 dB)',
    spl: '147 dB di picco, semispazio', z: '2 × 8 Ω', pins: 'NL4: 1± primo cono, 2± secondo cono', low: 34,
    url: 'https://outline.it/products/dbs-18-2/' },
  { id: 'gtosub', brand: 'Outline', name: 'GTO-SUB', w: 1.126, h: 0.6, d: 0.655, kg: 102, cps: 2, maxLink: 1,
    linkSrc: 'Regola di lavoro: uno Speakon per sub, nessun link', band: '28-160 Hz (-10 dB)',
    spl: '147 dB di picco, semispazio', z: '2 × 8 Ω', low: 34,
    url: 'https://www.avecorp.com.au/?p=37612', src2: 'Scheda del distributore AVE Corp' },
  { id: 'flysub15', brand: 'Outline', name: 'FLYSUB 15', w: 0.55, h: 0.733, d: 0.546, kg: 40, cps: 1, maxLink: 2,
    linkSrc: 'Scheda Outline: fino a 2 per canale', band: '35-550 Hz (-10 dB)', xo: 200,
    spl: '140,5 dB di picco, semispazio', z: '8 Ω', low: 40, url: 'https://outline.it/products/flysub15/' },
  { id: 'c15ls', brand: 'Audiofocus', name: 'CARYS C15LS', w: 0.41, h: 0.912, d: 0.5, kg: 35, cps: 1, maxLink: 2,
    linkSrc: 'Limite non dichiarato nella scheda: 2 per canale fanno 4 Ω', band: '40-90 Hz (-6 dB)', xo: 90,
    spl: '137 dB di picco, dato preliminare del costruttore', z: '8 Ω', low: 40, cardioid: true,
    url: 'https://www.audiofocus.eu/product/carys-c15ls/' },
  { id: 'ks28', brand: 'L-Acoustics', name: 'KS28', w: 1.34, h: 0.55, d: 0.719, kg: 79, cps: 1, maxLink: 1,
    linkSrc: 'Per il link si segue la tabella del finale L-Acoustics', band: 'da 25 Hz (-10 dB, preset KS28_100)',
    spl: '143 dB di picco, semispazio', z: '4 Ω', low: 32, url: 'https://www.l-acoustics.com/products/KS28' },
  { id: 'sb18', brand: 'L-Acoustics', name: 'SB18', w: 0.75, h: 0.553, d: 0.707, kg: 52, cps: 1, maxLink: 2,
    linkSrc: 'Limite non dichiarato nella scheda: 2 per canale fanno 4 Ω', band: 'da 32 Hz (-10 dB, preset SB18_100)',
    spl: '138 dB di picco, semispazio', z: '8 Ω', low: 36, url: 'https://l-acoustics.com/products/sb18' },
  { id: 'vsub', brand: 'd&b', name: 'V-SUB', w: 0.7, h: 0.606, d: 0.728, kg: 64, cps: 1, maxLink: 2,
    linkSrc: 'Scheda d&b: 2 per canale', band: '37-115 Hz (-5 dB)', spl: '137 dB di picco, campo libero', z: '8 Ω',
    low: 37, cardioid: true, url: 'https://www.dbaudio.com/global/en/products/series/v-series/v-sub/' },
  { id: 'ysub', brand: 'd&b', name: 'Y-SUB', w: 0.63, h: 0.5, d: 0.7, kg: 52, cps: 1, maxLink: 2,
    linkSrc: 'Scheda d&b: 2 per canale', band: '39-140 Hz (-5 dB)', spl: '134 dB di picco, campo libero', z: '8 Ω',
    low: 39, cardioid: true, url: 'https://www.dbaudio.com/global/en/products/series/y-series/y-sub/' },
  { id: 'jsub', brand: 'd&b', name: 'J-SUB', w: 1.1, h: 0.54, d: 0.945, kg: 106, cps: 2, maxLink: 1,
    linkSrc: 'Scheda d&b: 2 cabinet per D80, con fronte e retro su canali separati', band: '32-100 Hz (-5 dB)',
    spl: '139 dB di picco', z: '4 Ω fronte, 8 Ω retro', low: 32, cardioid: true,
    url: 'https://www.dbaudio.com/global/en/products/series/j-series/j-sub/' }
];
export const modelById = id => MODELS.find(m => m.id === id) || MODELS[0];
