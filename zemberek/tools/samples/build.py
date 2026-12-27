# VSCO-2 CE (CC0) -> public/samples: banka başına tek MP3 + manifest.json.   Kullanım: python build.py [banka ...]
# Her bankanın başında 0.100 sn'de bir işaret darbesi vardır; motor çözdükten sonra onu bulur ve kodlayıcı/çözücü gecikmesini tam düşer.
import sys, json, os, subprocess, collections; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, scipy.io.wavfile as wf, scipy.signal as ss
from table import SRC, files, ROOT, N; from dsp import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/samples'); TMP = os.environ.get('TMPD', '/tmp/claude-0/s/449904809500/scratchpad/audio'); MARK = 0.1
STR = {'vln', 'vla', 'vc', 'cb', 'svl'}
# banka -> (örnekleme hızı, lame VBR kalitesi)
RATE = collections.defaultdict(lambda: (44100, 4.5), cb=(32000, 5), tu=(32000, 5), timp=(32000, 4), bn=(32000, 4), vc=(32000, 3.5), tb=(32000, 3.5), hn=(32000, 4), harp=(32000, 4), perc=(44100, 4))
# (sn) kısa sesler için azami uzunluk
CAP = {('vln','stac'):.42, ('svl','stac'):.35, ('vla','stac'):.45, ('vc','stac'):.6, ('cb','stac'):.8, ('vln','pizz'):.6, ('vla','pizz'):.65, ('vc','pizz'):1.1, ('cb','pizz'):1.5, ('harp','pizz'):2.4, ('glock','pizz'):1.8, ('timp','stac'):2.2}
TIMP = {'Timpani1': (41.46, 41.95), 'Timpani2': (46.80, 47.55), 'Timpani3': (49.51, 49.41), 'Timpani4': (52.44, 52.0), 'Timpani5': (54.57, 55.2)}   # asal mod (1,1): vuruş, tremolo
# kök seyreltme (yarım ton)
MINGAP = {('tb','stac'):3, ('harp','pizz'):3, ('fl','stac'):3, ('vla','sus'):3, ('vc','sus'):3, ('vln','trem'):4, ('vla','trem'):4, ('vc','trem'):4, ('cb','sus'):3}
SKIP = {('vln','A2'), ('vla','D2'), ('hn','A0'), ('tu','F0'), ('cb','F#0'), ('cb','G#1'), ('cb','D1'), ('cb','B2')}
PERC = [ # (alt çalgı, tür, katman, yollar, azami sn)
 ('snare','stac',0,['Percussion/Snare2-HitSN_v3_rr%d_Sum'%i for i in (1,2)],.5), ('snare','stac',1,['Percussion/Snare2-HitSN_v5_rr%d_Sum'%i for i in (1,2)],.45), ('snare','stac',2,['Percussion/Snare2-HitSN_v9_rr%d_Sum'%i for i in (1,2)],.5),
 ('snare','trem',0,['Percussion/Snare2-rollSN_v3_rr1_Sum'],0), ('snare','trem',1,['Percussion/Snare2-rollSN_v5_rr1_Sum'],0),
 ('bassdrum','stac',0,['Percussion/BDrumNewhit_v3_rr1_Sum'],1.2), ('bassdrum','stac',1,['Percussion/BDrumNewhit_v5_rr%d_Sum'%i for i in (1,2)],1.5), ('bassdrum','stac',2,['Percussion/BDrumNewhit_v7_rr1_Sum'],1.8), ('bassdrum','trem',0,['VSCO 1 Percussion/drums/bass/bdrum_roll_quieter'],0),
 ('cymbal','stac',0,['VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_mp_loose'],3.), ('cymbal','stac',1,['VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_ff_loose'],3.2), ('cymbal','stac',2,['VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_fff_loose','VSCO 1 Percussion/varMetal/Cymbals/clash/crash_hit_fff_loose_2'],3.4),
 ('suscymbal','stac',0,['Percussion/susCymb1-hit_mp_rr1'],3.), ('suscymbal','stac',1,['Percussion/susCymb1-hit_f_rr1'],3.5), ('suscymbal','trem',0,['VSCO 1 Percussion/varMetal/Cymbals/susp/susp_hit_softmall_roll5_long_p'],0),
 ('triangle','stac',0,['Percussion/Triangle6-Hit_v1_rr1_Sum'],1.4), ('triangle','stac',1,['Percussion/Triangle6-Hit_v2_rr%d_Sum'%i for i in (1,2)],1.8), ('triangle','trem',0,['Percussion/Triangle6-Roll_v2_rr1_Sum'],0),
 ('tambourine','stac',0,['Percussion/Tamb1-Hit_v1_rr%d_Sum'%i for i in (1,2)],.45), ('tambourine','stac',1,['Percussion/Tamb1-Hit_v2_rr%d_Sum'%i for i in (1,2)],.5), ('tambourine','trem',0,['Percussion/Tamb1-Roll_v3_rr1_Sum'],0),
]
def hp(x, f): return ss.sosfiltfilt(ss.butter(2, min(f, 400) / (SR / 2), 'high', output='sos'), x) if f > 18 else x
def loopify(x, a, solo, trem=False):
    """a: atak (örnek). Dikişsiz döngü: en benzer iki yeri bul, sonunu başına çapraz geçir. -> (y, ls, le)"""
    e = env(x, .1, .01); n = int(len(x) / SR * 100); pk = np.median(e[int(a / SR * 100) + 30:max(int(a / SR * 100) + 60, int(n * .7))]); last = n - 1
    while last > 0 and e[min(last, len(e) - 1)] < pk * .45: last -= 1
    end = int(min(last / 100 - .12, a / SR + 5.2) * SR); X = int((.22 if solo else .45) * SR); first = a + int(.55 * SR); Lmin, Lmax = (1.0, 1.9) if solo else (1.2, 1.8) if trem else (1.7, 2.5)
    avail = (end - first - X) / SR
    if avail < Lmin: X = int(.15 * SR); first = a + int(.3 * SR); avail = (end - first - X) / SR; Lmin = max(.35, min(Lmin, avail * .8))
    Lmax = max(Lmin + .02, min(Lmax, avail)); best = (-9,)
    # gürlük dalgasını düzleştir (döngü pompalamasın)
    t = np.arange(len(x)); g = np.interp(t, np.arange(len(e)) * .01 * SR, np.convolve(np.pad(e, 20, 'edge'), np.hanning(41) / np.hanning(41).sum(), 'valid')[:len(e)]); ref = np.median(g[first:end]); f = np.clip((t - a - .15 * SR) / (.4 * SR), 0, 1); x = x * (1 - f + f * np.clip(ref / (g + 1e-9), .35, 2.8) ** .85)
    # yavaş konuşan atakları çabuklaştır: 60 ms içinde sürdürüm düzeyine yaklaş (en çok +7 dB)
    e = env(x, .03, .002); k = np.convolve(np.pad(e, 12, 'edge'), np.hanning(25) / np.hanning(25).sum(), 'valid')[:len(e)]; te = np.arange(len(e)) * .002 - a / SR; want = ref * np.clip(.5 + te / .06 * .4, 0, .9); gg = np.where(te > -.03, np.clip(want / (k + 1e-9), 1, 2.3), 1) ; gg = np.convolve(np.pad(gg, 8, 'edge'), np.hanning(17) / np.hanning(17).sum(), 'valid')[:len(e)]; x = x * np.interp(t, np.arange(len(e)) * .002 * SR, gg)
    for s in np.arange(first + X, max(first + X + 1, end - int(Lmin * SR)), int(.09 * SR)):
        r = x[s - X:s]; hi = min(end, s + int(Lmax * SR)); seg = x[s + int(Lmin * SR) - X:hi]
        if len(seg) <= X + 10: continue
        c = ss.fftconvolve(seg, r[::-1], 'valid'); q = np.cumsum(np.concatenate([[0], seg ** 2])); p = q[X:] - q[:-X]; rr = c / (np.sqrt(p[:len(c)] * np.sum(r * r)) + 1e-12); j = int(np.argmax(rr)); sc = rr[j] - (s - first) / SR * .02
        if sc > best[0]: best = (sc, s, s + int(Lmin * SR) + j, float(rr[j]))
    _, s, le, rho = best; th = np.linspace(0, np.pi / 2, X); nrm = 1 / np.sqrt(1 + max(0, rho) * np.sin(2 * th)); y = x[:le].copy(); y[le - X:le] = (np.cos(th) * x[le - X:le] + np.sin(th) * x[s - X:s]) * nrm
    return np.concatenate([y, x[s:s + int(.05 * SR)]]), s, le, rho
def process(f, x, cap):
    art = f['art']; lng = art in ('sus', 'vib', 'trem'); nom = f['nominal']
    if nom is not None: x = hp(x, hz(nom) * .62)
    elif f['bank'] == 'timp': x = hp(x, 45)
    else: x = hp(x, {'bassdrum': 28, 'snare': 90}.get(f.get('inst'), 220))
    b, a = attack(x, .35 if lng else .15 if f['bank'] != 'perc' else .12)
    if lng and f['bank'] in STR: a = min(a, b + .16)
    if f.get('inst') == 'suscymbal' and lng: b, a = 2., 2.05
    pre = min(a - b + .004, .07 if lng else .055); s0 = max(0, int((a - pre) * SR)); a0 = int(a * SR) - s0; x = x[s0:].copy()
    k = min(len(x), max(int(.003 * SR), int(a0 * (.8 if a - b > pre else .35)))); x[:k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    r = dict(a=a0 / SR)
    if nom is not None:
        rng = 135 if (art in ('sus', 'vib') or f['bank'] in ('cl', 'tu', 'cb')) and art != 'pizz' else 60; seg = x[a0 + int((.15 if lng else .02) * SR):a0 + int((3 if lng else .5) * SR)]; c = tune(seg, hz(nom), rng); r['n'] = round(nom + c / 100, 3)
    if lng:
        x, ls, le, rho = loopify(x, a0, f['bank'] not in STR and art != 'trem', art == 'trem'); r.update(ls=ls / SR, le=le / SR); f['rho'] = rho; ref = kweight(x)[a0 + int(.1 * SR):]
        lev = np.sqrt(np.mean(ref ** 2))
    else:
        e = env(x, .05, .01); m = e.max(); last = len(e) - np.argmax(e[::-1] > m * 10 ** (-38 / 20)); n = min(len(x), int(min(cap or .7, last / 100 + .03) * SR)); x = x[:n].copy(); q = min(n // 2, int(.35 * n)); x[-q:] *= np.cos(np.linspace(0, np.pi / 2, q)) ** 2
        lev = env(kweight(x), .06, .005).max() * .8
    g = min(.12 / (lev + 1e-9), .85 / np.abs(x).max()); r['g'] = round(.12 / (lev * g), 4); return x * g, r   # g: aynı algısal düzeye getiren çarpan
def pack(name, items):
    sr, vbr = RATE[name.split('-')[0]]; buf = [np.zeros(int(.2 * SR))]; w = int(.0005 * SR) * 2 + 1; c = int(MARK * SR); buf[0][c - w // 2:c + w // 2 + 1] = .8 * np.hanning(w + 2)[1:-1]; t = len(buf[0]); out = []
    for x, r in items:
        for k in ('ls', 'le'):
            if k in r: r[k] = round(r[k] + t / SR, 5)
        r['t'] = round(t / SR, 5); r['d'] = round(len(x) / SR, 4); r['a'] = round(r['a'], 4); out.append(r); buf += [x, np.zeros(int(.045 * SR))]; t += len(x) + len(buf[-1])
    y = np.concatenate(buf); wav = f'{TMP}/{name}.wav'; wf.write(wav, SR, (np.clip(y, -1, 1) * 32767).astype(np.int16)); mp3 = f'{OUT}/{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ac', '1', '-ar', str(sr), '-c:a', 'libmp3lame', '-q:a', str(vbr), '-map_metadata', '-1', mp3], check=True); os.remove(wav); print(name, len(out), 'örnek', round(t / SR), 'sn', os.path.getsize(mp3) // 1024, 'KB', flush=True)
    return dict(file=name + '.mp3', rate=sr, bytes=os.path.getsize(mp3), s=out)
def main():
    only = sys.argv[1:]; mf = f'{OUT}/manifest.json'; man = json.load(open(mf)) if os.path.exists(mf) else dict(mark=MARK, banks={}); groups = collections.defaultdict(list)
    for f in files():
        if (f['bank'], f['tag']) in SKIP or (f['bank'] == 'fl' and f['art'] == 'sus') or f['bank'] == 'svl' and (f['art'] == 'trem' or f['nominal'] < 76): continue
        if f['bank'] == 'cl' and f['tag'] == 'F#5': f['nominal'] -= 1
        if f['bank'] == 'timp': f['pitch'] = TIMP[f['tag']][f['art'] == 'trem']
        if f['art'] == 'stac' and f['rr'] > 1: continue
        groups[f['bank'] + ('-' + f['art'] if f['bank'] in STR else '')].append(f)
    for i in PERC:
        for k, p in enumerate(i[3]): groups['perc'].append(dict(bank='perc', inst=i[0], art=i[1], layer=i[2], rr=k, path=p + '.wav', cap=i[4], nominal=None))
    for name, fs in groups.items():
        if only and name not in only: continue
        kept = {}; items = []
        for f in sorted(fs, key=lambda f: (f['art'], f['layer'], f['nominal'] or 0, f['rr'])):
            k = (f['art'], f['layer']); gap = MINGAP.get((f['bank'], f['art']), 2)
            if f['nominal'] is not None and f['rr'] == 0 and kept.get(k, -99) != f['nominal']:
                if f['nominal'] - kept.get(k, -99) < gap: continue
                kept[k] = f['nominal']
            elif f['nominal'] is not None and kept.get(k) != f['nominal']: continue
            x, r = process(f, load(os.path.join(ROOT, f['path'])), f.get('cap') or CAP.get((f['bank'], f['art']))); r['k'] = 'sus' if f['art'] == 'vib' else f['art']; r['l'] = f['layer']
            if 'pitch' in f: r['n'] = f['pitch']
            if 'inst' in f: r['i'] = f['inst']
            if f.get('rho', 1) < .3: print('  zayıf döngü', f['path'], round(f['rho'], 2))
            items.append((x, r))
        man['banks'][name] = pack(name, items)
    json.dump(man, open(mf, 'w'), separators=(',', ':')); print('TOPLAM', round(sum(b['bytes'] for b in man['banks'].values()) / 1048576, 2), 'MB', len(man['banks']), 'banka', os.path.getsize(mf) // 1024, 'KB manifest')
main()
