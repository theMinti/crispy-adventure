"""PieceData doğrulayıcı (her iki grup). Özgün.
  python tools/scores/check.py [--wav KLASÖR] [bes yedi ...|dosya.json]
Hata varsa çıkış kodu 1. --wav: üçgen dalga sentezle dinleme/ölçüm dosyası üretir (numpy gerekir)."""
import sys, os, json, math, bisect
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
SECS = 'vln1 vln2 vla vc cb fl ob cl bn hn tp tb tu timp perc harp'.split()
RANGE = dict(vln1=(55, 103), vln2=(55, 100), vla=(48, 93), vc=(36, 84), cb=(24, 62), fl=(59, 98), ob=(58, 92), cl=(50, 96), bn=(34, 76), hn=(34, 78),
             tp=(52, 86), tb=(36, 77), tu=(26, 60), timp=(38, 58), harp=(23, 104), piccolo=(74, 109), contrabassoon=(22, 50), perc=(27, 90))
NN = 'C C# D Eb E F F# G G# A Bb B'.split(); nm = lambda m: f'{NN[m % 12]}{m // 12 - 1}'
# açılış ezgisi: (bölüm, [midi...], [q...])  — en üst ses
OPEN = {
    'bes': [('vln1', [67, 67, 67, 63, 65, 65, 65, 62], [.5, 1, 1.5, 2, 4.5, 5, 5.5, 6]), ('cb', [43, 43, 43, 39], [.5, 1, 1.5, 2])],
    'yedi': [('cl', [69], [0]), ('vla', [52] * 10, [4, 5, 5.5, 6, 7, 8, 9, 9.5, 10, 11])],
    'nese': [('vc', [54, 55, 57, 57, 55, 54, 52, 50, 52, 54, 54, 52, 52], [0, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13.5, 14]), ('cb', [42, 43, 45], [0, 2, 3])],
    'mozart': [('vln1', [79, 74, 79, 74, 79, 74, 79, 83, 86], None)],
}

class Tempo:
    def __init__(s, T):
        s.T = T; s.t = [0.]
        for (a, x), (b, y) in zip(T, T[1:]): s.t.append(s.t[-1] + s.seg(b - a, x, y))
        s.q = [p[0] for p in T]
    @staticmethod
    def seg(d, x, y): return 0 if d <= 0 else 60 * d / x if abs(x - y) < 1e-9 else 60 * d * math.log(y / x) / (y - x)
    def qpm(s, q):
        i = bisect.bisect_right(s.q, q) - 1
        if i < 0: return s.T[0][1]
        if i + 1 >= len(s.T): return s.T[-1][1]
        (a, x), (b, y) = s.T[i], s.T[i + 1]; return x + (y - x) * (q - a) / (b - a)
    def sec(s, q):
        i = max(0, bisect.bisect_right(s.q, q) - 1); return s.t[i] + s.seg(q - s.q[i], s.T[i][1], s.qpm(q))

def rows(p): n = p['n']; return [n[i:i + 5] for i in range(0, len(n), 5)]

def check(fn, wav=None):
    D = json.load(open(fn)); E = []; W = []; err = E.append; L = D['length']; T = Tempo(D['tempos']); pid = D['id']
    for k in 'id title composer work year license source credit length meters tempos dyn entries swells holds cuts marks parts'.split():
        if k not in D: err(f'alan yok: {k}')
    kb = os.path.getsize(fn) / 1024
    if kb > 400: err(f'dosya {kb:.0f} KB > 400')
    total = 0; on = {}
    print(f"\n== {pid}: {D['title']} | {D['work']} | {kb:.0f} KB")
    for p in D['parts']:
        s = p['section']; R = rows(p); total += len(R); inst = p.get('inst')
        if s not in SECS: err(f'bilinmeyen bölüm {s}'); continue
        if len(p['n']) % 5: err(f'{s}: dizi 5 katı değil')
        lo, hi = RANGE['perc'] if s == 'perc' else RANGE.get(inst, RANGE[s]); pq = 0; busy = {}
        for q, d, m, v, a in R:
            if q < pq - 1e-6: err(f'{s}: sırasız q={q}')
            pq = q
            if q < 0 or d <= 0 or q >= L or q + d > L + 2.01: err(f'{s}: zaman q={q} d={d}')
            if not lo <= m <= hi: err(f'{s}/{inst}: ses aralığı dışı {nm(m)} q={q}')
            if not (isinstance(v, int) and 1 <= v <= 127 and a in range(5) and isinstance(m, int)): err(f'{s}: hız/art/midi q={q} {v} {a}')
            if busy.get(m, -1) > q + 1e-3: W.append(f'{s}: {nm(m)} üst üste q={q}')
            busy[m] = q + d
        on.setdefault(s, []).extend(r[0] for r in R)
        ms = [r[2] for r in R]; vs = [r[3] for r in R]
        print(f"  {s:5}{(inst or ''):13} {len(R):5} nota  {nm(min(ms)):>4}..{nm(max(ms)):4} hız {min(vs):3}..{max(vs):3}  art " + ' '.join(f'{a}:{sum(r[4] == a for r in R)}' for a in range(5) if any(r[4] == a for r in R)))
    # ölçü ızgarası: tutti başlangıçlar vuruşa düşüyor mu
    M = D['meters']; g = {}
    for i, (q0, n, bl) in enumerate(M):
        q1 = M[i + 1][0] if i + 1 < len(M) else L; b = (q1 - q0) / (n * bl)
        if abs(b - round(b)) > .01: W.append(f'ölçü sayısı kesirli: {q0}-{q1} -> {b:.2f}')
    allq = [q for v in on.values() for q in v]
    def onbeat(q, sub=1):
        i = max(0, bisect.bisect_right([m[0] for m in M], q + 1e-6) - 1); x = (q - M[i][0]) / (M[i][2] * sub); return abs(x - round(x)) < .02
    ob = sum(map(onbeat, allq)) / len(allq); fine = sum(any(abs(q * k - round(q * k)) < .01 * k for k in (4, 6)) for q in allq) / len(allq)
    if fine < .97: W.append(f'onaltılık/üçleme ızgarası dışı nota oranı {1 - fine:.1%}')
    dur = T.sec(L); hold = sum(h['min'] for h in D['holds'])
    print(f'  {total} nota, {L} q, {dur:.1f} sn + tutuş ≥{hold:.1f} sn; vuruşta başlayan {ob:.0%}; dörtlük/dk {min(t[1] for t in D["tempos"])}..{max(t[1] for t in D["tempos"])}')
    for k, pts in (('tempos', D['tempos']), ('dyn', D['dyn'])):
        if any(b[0] < a[0] for a, b in zip(pts, pts[1:])): err(f'{k} sırasız')
        if pts[0][0] > 0: W.append(f'{k} 0\'dan başlamıyor')
    if any(not 0 <= v <= 1 for q, v in D['dyn']): err('dyn 0..1 dışı')
    es = sorted(D['entries'], key=lambda e: e['q'])
    for e in es:
        s = e['section']
        if e['w'] not in (1, 2, 3): err(f'giriş w {e}')
        if s not in on or min(abs(q - e['q']) for q in on[s]) > .05: err(f'girişte nota yok: {e}')
    te = [T.sec(e['q']) for e in es]; gaps = [b - a for a, b in zip([0] + te, te + [dur])]
    print(f"  giriş {len(es)} (w3:{sum(e['w'] == 3 for e in es)} w2:{sum(e['w'] == 2 for e in es)}), ort. {dur / max(1, len(es)):.1f} sn, en uzun boşluk {max(gaps):.1f} sn")
    tw = []
    for s in D['swells']:
        a, b = T.sec(s['q0']), T.sec(s['q1']); tw.append(f'{b - a:.1f}')
        if not 1.3 <= b - a <= 9: W.append(f'nüans süresi {b - a:.1f} sn q={s["q0"]}')
        if not 0 <= s['q0'] < s['q1'] <= L: err(f'nüans {s}')
    print(f"  nüans {len(tw)} [{' '.join(tw)}] sn; tutuş {[h['q'] for h in D['holds']]}; kesiş {D['cuts']}")
    for h in D['holds']:
        snd = [p['section'] for p in D['parts'] for r in rows(p) if r[0] <= h['q'] < r[0] + r[1]]
        if not snd: err(f'tutuşta ses yok q={h["q"]}')
        if not 0 < h['min'] < h['max']: err(f'tutuş {h}')
    for c in D['cuts']:
        late = [(p['section'], r[0]) for p in D['parts'] for r in rows(p) if r[0] < c - .05 and r[0] + r[1] > c + .35]
        if not 0 < c <= L: err(f'kesiş {c}')
        if late: W.append(f'kesişten sonra süren ses q={c}: {late[:4]}')
    for x in D['marks']:
        if not 0 <= x['q'] < L: err(f'bölüm adı {x}')
    print('  bölümler:', ' · '.join(f"{x['name']} ({T.sec(x['q']):.0f} sn)" for x in D['marks']))
    for sec, ms, qs in OPEN.get(pid, []):
        R = [r for p in D['parts'] if p['section'] == sec and not p.get('inst') for r in rows(p)]; top = {}
        for r in R: top[r[0]] = max(top.get(r[0], 0), r[2])
        k = sorted(top)[:len(ms)]; got = [top[q] for q in k]; ok = got == ms and (qs is None or all(abs(a - b) < .02 for a, b in zip(k, qs)))
        print(f"  açılış {sec}: {' '.join(map(nm, got))} {'✓' if ok else 'beklenen ' + ' '.join(map(nm, ms))}")
        if not ok: err(f'açılış ezgisi uyuşmuyor ({sec})')
    for w in W[:12]: print('  uyarı:', w)
    if len(W) > 12: print(f'  … {len(W) - 12} uyarı daha')
    for e in E[:20]: print('  HATA:', e)
    print('  SONUÇ:', 'TAMAM' if not E else f'{len(E)} hata')
    if wav: synth(D, T, f'{wav}/{pid}.wav')
    return not E

def synth(D, T, fn, sr=22050):
    import numpy as np, wave
    H = sorted((h['q'], h['min']) for h in D['holds'])
    sec = lambda q: T.sec(q) + sum(m for x, m in H if x < q)
    out = np.zeros(int((sec(D['length']) + 2) * sr))
    for p in D['parts']:
        for q, d, m, v, a in rows(p):
            t0, t1 = sec(q), sec(q + d); n = int((t1 - t0 + .06) * sr); t = np.arange(n) / sr; i = int(t0 * sr)
            if p['section'] == 'perc': x = np.random.default_rng(1).standard_normal(n) * np.exp(-t * 14)
            else:
                f = 440 * 2 ** ((m - 69) / 12); ph = f * t % 1; x = 2 * abs(2 * ph - 1) - 1
                x = x * (np.exp(-t * 7) if a in (1, 2) or p['section'] == 'timp' else 1)
            env = np.minimum(1, t / .008) * np.clip((t1 - t0 + .06 - t) / .06, 0, 1); e = min(len(out), i + n)
            out[i:e] += (x * env * (v / 127) ** 2 * .1)[:e - i]
    out = np.tanh(out / max(1e-9, np.percentile(abs(out), 99.9)) * .9)
    with wave.open(fn, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((out * 32000).astype('<i2').tobytes())
    print('  wav:', fn, f'{len(out) / sr:.1f} sn')

if __name__ == '__main__':
    A = sys.argv[1:]; wav = None
    if '--wav' in A: i = A.index('--wav'); wav = A[i + 1]; del A[i:i + 2]; os.makedirs(wav, exist_ok=True)
    d = f'{ROOT}/public/pieces'; A = A or sorted(f[:-5] for f in os.listdir(d) if f.endswith('.json'))
    ok = [check(a if a.endswith('.json') else f'{d}/{a}.json', wav) for a in A]
    sys.exit(0 if all(ok) else 1)
