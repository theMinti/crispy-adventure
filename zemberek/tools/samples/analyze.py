# Tüm aday dosyaların atak/perde/gürlük ölçümü → analysis.json (geçici klasör). Kullanım: python analyze.py <çıktı.json>
import sys, json, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from multiprocessing import Pool; import numpy as np; from table import files, ROOT; from dsp import *
def one(f):
    x = load(os.path.join(ROOT, f['path'])); b, a = attack(x); i = int(a * SR); e = env(x, .05, .01); pk = e.max()
    tail = len(e) - np.argmax(e[::-1] > pk * 0.03); s = x[i + int(.12 * SR):] if f['art'] in ('sus', 'vib', 'trem') else x[i + int(.02 * SR):]
    if f['nominal'] is None: g = yin(s, 60, 260); f['yin'] = g and float(mid(g)); f['cents'] = 0
    else:
        g = yin(s, max(25, hz(f['nominal'] - 13)), hz(f['nominal'] + 13)); f['yin'] = g and float(mid(g)); f['cents'] = tune(s, hz(f['nominal']))
    k = kweight(x[i:i + int((1.5 if f['art'] in ('sus', 'vib', 'trem') else .25) * SR)])
    f.update(on=b, atk=a, dur=len(x) / SR, end=tail / 100, rms=float(20 * np.log10(np.sqrt(np.mean(k ** 2)) + 1e-9)), peak=float(np.abs(x).max()), noise=float(20*np.log10(np.sqrt(np.mean(x[:max(200, int(b * SR) - 400)] ** 2)) + 1e-9))); return f
if __name__ == '__main__':
    with Pool(3) as p: r = p.map(one, list(files()), 8)
    json.dump(r, open(sys.argv[1], 'w')); print(len(r))
