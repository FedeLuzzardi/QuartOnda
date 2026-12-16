// Le quattro estetiche. Colori per chiaro e scuro, il resto (forme, caratteri, spazi) sta nel CSS.
// ramp: dal livello più alto al più basso nella mappa di copertura.
export const STYLES = {
  linea: { name: 'Linea', mode: 'chiaro',
    chiaro: { bg: '#FFFFFF', surface: '#F1F2F0', raised: '#FFFFFF', ink: '#15191A', soft: '#586062', line: '#DADEDC', accent: '#0B6B6A', on: '#FFFFFF', stage: '#E6E9E7', ramp: ['#074B4B', '#0B6B6A', '#4E9C98', '#A5CBC7', '#E1ECEA', '#F7F9F8'] },
    scuro: { bg: '#0F1313', surface: '#1B2121', raised: '#262E2E', ink: '#EDF1F0', soft: '#A0ACAB', line: '#333D3D', accent: '#6FD3CB', on: '#062524', stage: '#232B2B', ramp: ['#B6F2EB', '#6FD3CB', '#3C9690', '#235D5A', '#173837', '#111919'] } },
  notte: { name: 'Pannello', mode: 'scuro',
    scuro: { bg: '#0A0B0D', surface: '#15181B', raised: '#20252A', ink: '#EAF0F3', soft: '#9AA7AF', line: '#2E363C', accent: '#46C4F5', on: '#03202C', stage: '#1B2024', ramp: ['#DDF6FF', '#7AD8FA', '#2C9FD0', '#14597A', '#0D2C3D', '#0A1218'] },
    chiaro: { bg: '#DCDEDF', surface: '#ECEDEE', raised: '#FAFAFA', ink: '#14181B', soft: '#4C565D', line: '#BCC2C6', accent: '#00628C', on: '#FFFFFF', stage: '#CED2D5', ramp: ['#003B55', '#00628C', '#3F93B8', '#93C0D5', '#CFDEE5', '#E9EDEF'] } },
  tavola: { name: 'Tavola', mode: 'chiaro',
    chiaro: { bg: '#F2F4EE', surface: '#FAFBF8', raised: '#FFFFFF', ink: '#1A2B25', soft: '#52625B', line: '#C3CBC1', accent: '#A8232C', on: '#FFFFFF', stage: '#E3E8DF', ramp: ['#7A141C', '#A8232C', '#CB6A66', '#E3AFA8', '#EFDDD6', '#F5F4EE'] },
    scuro: { bg: '#10201B', surface: '#172B24', raised: '#20382F', ink: '#EDF2EA', soft: '#A9B9AF', line: '#375146', accent: '#FF9C92', on: '#3A0B0B', stage: '#1C332B', ramp: ['#FFD9D3', '#FF9C92', '#C4655F', '#7B4643', '#3C352F', '#162720'] } },
  festival: { name: 'Festival', mode: 'chiaro',
    chiaro: { bg: '#E4DCFB', surface: '#FFFFFF', raised: '#F3EFFE', ink: '#26103F', soft: '#62507A', line: '#D5C9EF', accent: '#B52B14', on: '#FFFFFF', stage: '#E9E2FA', ramp: ['#A3200B', '#E5482C', '#FF8E6B', '#FFC6AC', '#F0DDEB', '#E9E2FA'] },
    scuro: { bg: '#1A0C2E', surface: '#2A1745', raised: '#3A235C', ink: '#F6F0FF', soft: '#BDACD8', line: '#4A3270', accent: '#FF9A73', on: '#3A1004', stage: '#351F55', ramp: ['#FFE3C9', '#FF9A73', '#D65F5C', '#8A3A66', '#4F2861', '#2A1745'] } }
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
