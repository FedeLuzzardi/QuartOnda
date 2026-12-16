"""Simulazione indipendente, scritta senza usare il motore dell'app.
Lavora nel dominio del tempo: ogni sub emette un impulso, gli impulsi si sommano nel punto
con il loro ritardo, poi una FFT dà la risposta. Il motore usa invece numeri complessi per frequenza."""
import json, math, os, subprocess, sys
import numpy as np
here = os.path.dirname(os.path.abspath(__file__))
D = json.loads(subprocess.check_output(['node', os.path.join(here, 'dump.js')]))
FS, N = 2000.0, 8192; t = np.arange(N) / FS; SIG = 0.0012; T0 = 0.05
fr = np.fft.rfftfreq(N, 1 / FS)
g = lambda tt: np.exp(-tt ** 2 / (2 * SIG ** 2))
G = np.fft.rfft(g(t - T0))
bad = 0; n = 0; worst = 0
def check(ok, msg):
    global bad, n
    n += 1
    if not ok: bad += 1; print('ERRORE', msg)
def response(src, x, y, c):
    """src: (x, y, ritardo s, ampiezza con segno). Risposta in frequenza nel punto."""
    p = np.zeros(N)
    for sx, sy, tau, a in src:
        r = math.dist((x, y), (sx, sy)); p += a / max(r, 1.0) * g(t - T0 - r / c - tau)
    return np.fft.rfft(p) / G
def at(H, f): return np.interp(f, fr, H.real) + 1j * np.interp(f, fr, H.imag)
def acoustic(b, off):
    s = -1 if b['rev'] else 1; a = math.radians(b['ang'])
    return (b['x'] + s * off * math.sin(a), b['y'] + s * off * math.cos(a), b['ms'] / 1000, b['pol'] * 10 ** (b['gain'] / 20))

for k in D['configs']:
    src = [acoustic(b, k['off']) for b in k['src']]; cache = {}
    for x, y, f, db in k['pts']:
        if (x, y) not in cache: cache[x, y] = response(src, x, y, k['c'])
        # confronto sull'ampiezza, riferita alla somma massima possibile: regge anche nei buchi
        mx = sum(abs(a) / max(math.dist((x, y), (sx, sy)), 1) for sx, sy, _, a in src)
        # fase lineare tra due punti FFT: si interpola togliendo il ritardo medio
        d = np.mean([math.dist((x, y), (s[0], s[1])) / k['c'] + s[2] for s in src])
        H = cache[x, y] * np.exp(2j * np.pi * fr * d)
        e = abs(abs(at(H, f)) - 10 ** (db / 20)) / mx; worst = max(worst, e)
        check(e < 2e-3, f"{k['name']} ({x},{y}) {f} Hz scarto {e:.4f}")

FAR = 4000.0
def pair(r, a):
    """livello in campo lontano di due file rispetto a una sola, davanti (a=+1) e dietro (a=-1)"""
    c = r['c']; dl = r['delayMs'] / 1000
    front = (0.0, r['off'], dl if r['delayed'] == 'front' else 0.0, 1)
    rear = (0.0, -r['g'] - r['off'], dl if r['delayed'] == 'rear' else 0.0, -1 if r['invert'] else 1)
    tt = [(y * -a) / c + tau for _, y, tau, _ in (front, rear)]; m = min(tt)
    p = front[3] * g(t - T0 - tt[0] + m) + rear[3] * g(t - T0 - tt[1] + m)
    return np.abs(np.fft.rfft(p) / G)
band = (fr > 20) & (fr < 200)
for r in D['rows']:
    F, B = pair(r, 1), pair(r, -1)
    for f, df, dr in r['at']:
        check(abs(np.interp(f, fr, F) - 10 ** (df / 20)) < 5e-3, f"{r['mode']} davanti {f}")
        check(abs(np.interp(f, fr, B) - (0 if dr < -200 else 10 ** (dr / 20))) < 5e-3, f"{r['mode']} dietro {f}")
    if r['invert']:
        b1 = (fr > 20) & (fr < r['frontNull']); check(abs(fr[b1][np.argmax(F[b1])] - r['frontPeak']) < 1.0, 'massimo davanti')
        b2 = (fr > r['frontPeak']) & (fr < 250); check(abs(fr[b2][np.argmin(F[b2])] - r['frontNull']) < 1.0, 'buco davanti')
        check(B[band].max() < 1e-6, 'dietro cancella a tutte le frequenze')
        for lo in r['band']: check(abs(np.interp(lo, fr, F) - 1) < 5e-3, 'limite banda a 0 dB')
        for lo in r['band3']: check(abs(np.interp(lo, fr, F) - 2 ** .5) < 5e-3, 'limite banda a -3 dB')
    else:
        b2 = (fr > 20) & (fr < 1.5 * r['rearNull']); check(abs(fr[b2][np.argmin(B[b2])] - r['rearNull']) < 1.0, 'buco dietro')
        for lo in r['rearBand']: check(abs(np.interp(lo, fr, B) - 1) < 5e-3, 'limite banda dietro')

for a in D['arcs']:
    P = a['phys']['pts']; R = a['phys']['R']
    for i, q in enumerate(P): check(abs(math.dist((q['x'], q['y']), (0, -R)) - R) < 1e-9, 'sub sulla circonferenza')
    for p, q in zip(P, P[1:]): check(abs(math.dist((p['x'], p['y']), (q['x'], q['y'])) - a['s']) < 1e-9, 'passo tra i sub')
    v1 = math.atan2(P[-1]['x'], P[-1]['y'] + R) - math.atan2(P[0]['x'], P[0]['y'] + R); check(abs(math.degrees(v1) - a['a']) < 1e-6, 'angolo')
    # arco elettronico: l'onda deve avere la stessa fase di una sorgente a distanza R dietro la linea
    e = [m / 1000 - math.dist((x, 0), (0, -a['el']['R'])) / a['c'] for x, m in zip(a['xs'], a['el']['ms'])]
    check(max(e) - min(e) < 1e-9, 'sorgente virtuale')
    L = max(a['xs']); check(abs(2 * math.degrees(math.atan(L / a['el']['R'])) - a['a']) < 1e-6, 'angolo elettronico')

# spaziatura: oltre il passo massimo compare un lobo di ripetizione pieno, al passo massimo non ancora nel campo visibile
for f, c, s, st in D['spacing']:
    th = np.radians(np.arange(-90, 90.01, .25)); x = np.arange(40) * 1.0
    def lobes(sp):
        k = 2 * math.pi * f / c; A = np.abs(np.exp(1j * k * sp * np.outer(np.sin(th) - math.sin(math.radians(st)), x)).sum(1)) / 40
        return A[np.degrees(th) < st - 25].max()
    check(lobes(s * 1.03) > .98, 'lobo oltre il limite'); check(lobes(s * 0.94) < .3, 'nessun lobo sotto il limite')
print(f"Simulazione nel tempo: {n} confronti, {bad} errori, scarto massimo {worst:.2e} della somma piena, {len(D['configs'])} configurazioni")
sys.exit(1 if bad else 0)
