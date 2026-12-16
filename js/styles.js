// Colori dell'app, scuro e chiaro. Forme, caratteri e spazi stanno nel CSS.
// ramp: dal livello più alto al più basso nella mappa di copertura.
export const THEMES = {
  scuro: { bg: '#0A0B0D', surface: '#15181B', raised: '#20252A', ink: '#EAF0F3', soft: '#9AA7AF', line: '#2E363C', accent: '#46C4F5', on: '#03202C', stage: '#1B2024', ramp: ['#DDF6FF', '#7AD8FA', '#2C9FD0', '#14597A', '#0D2C3D', '#0A1218'] },
  chiaro: { bg: '#DCDEDF', surface: '#ECEDEE', raised: '#FAFAFA', ink: '#14181B', soft: '#4C565D', line: '#BCC2C6', accent: '#00628C', on: '#FFFFFF', stage: '#CED2D5', ramp: ['#003B55', '#00628C', '#3F93B8', '#93C0D5', '#CFDEE5', '#E9EDEF'] }
};
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** Colore di un gruppo: accento per la polarità normale, inchiostro per quella inversa, più chiaro al crescere del delay. */
export function groupColor(g, groups, T) {
  const same = groups.filter(x => x.pol === g.pol).sort((a, b) => a.ms - b.ms), i = same.indexOf(g), t = same.length > 1 ? i / (same.length - 1) * .58 : 0;
  const fill = mix(g.pol < 0 ? T.ink : T.accent, T.surface, t); return { fill, text: [T.bg, T.ink, '#FFFFFF', '#101010'].reduce((a, b) => contrast(b, fill) > contrast(a, fill) + .3 ? b : a) };
}
/** Otto fasce da 3 dB ricavate dalla scala di colore. */
export const bands = T => Array.from({ length: 8 }, (_, i) => { const q = i / 7 * (T.ramp.length - 1), k = Math.min(T.ramp.length - 2, Math.floor(q)); return mix(T.ramp[k], T.ramp[k + 1], q - k); });
