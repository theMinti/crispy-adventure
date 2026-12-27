"""OpenScore/Hauptstimme .mxl -> PieceData JSON (A grubu: bes, yedi, nese). Özgün.
  python convert.py [bes yedi nese]     HAUPT=<hauptstimme deposu>
Eser verisi (kesit, tempo, girişler...) pieces.py içinde, ölçü numarasıyla yazılıdır."""
import sys, os, json, csv, glob, math, re, bisect
from fractions import Fraction as F
from dataclasses import replace
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from mxl import parse, merge_ties
from pieces import PIECES
ROOT = os.path.abspath(os.path.join(HERE, '../../..'))
HAUPT = os.environ.get('HAUPT', '/home/user/markgotham/hauptstimme')

LV = {'ppp': .06, 'pp': .12, 'p': .28, 'mp': .42, 'mf': .55, 'f': .75, 'ff': .95, 'fff': 1., 'più f': .85, 'sempre p': .26,
      'sempre f': .78, 'sempre ff': .95, 'dolce': None, 'fp': .28}
SF = {'sf', 'sfz', 'fz', 'sfp', 'fp', 'rf', 'rfz'}
SEC = [('Piccolo', 'fl', 'piccolo'), ('Contrabassoon', 'bn', 'contrabassoon'), ('Flute', 'fl', None), ('Oboe', 'ob', None), ('Clarinet', 'cl', None),
       ('Bassoon', 'bn', None), ('Horn', 'hn', None), ('Trumpet', 'tp', None), ('Trombone', 'tb', None), ('Timpani', 'timp', None),
       ('Triangle', 'perc', 'triangle'), ('Cymbals', 'perc', 'cymbal'), ('Bass Drum', 'perc', 'bassdrum'),
       ('Violin 1', 'vln1', None), ('Violin 2', 'vln2', None), ('Violoncello', 'vc', None), ('Contrabass', 'cb', None), ('Viola', 'vla', None)]
PERC = {'triangle': 81, 'cymbal': 49, 'bassdrum': 35}
ORDER = 'vln1 vln2 vla vc cb fl ob cl bn hn tp tb tu timp perc harp'.split()
STR = {'vln1', 'vln2', 'vla', 'vc', 'cb'}
r3 = lambda x: (lambda y: int(y) if y == int(y) else y)(round(float(x), 3))

def section(name):
    if 'solo' in name: return None
    for k, s, i in SEC:
        if k in name: return s, i
    return None

def interp(pts, q):
    """doğrusal; aynı q'da iki nokta = ani değişim (sonraki geçerli)"""
    i = bisect.bisect_right([p[0] for p in pts], q) - 1
    if i < 0: return pts[0][1]
    if i + 1 >= len(pts): return pts[-1][1]
    (a, x), (b, y) = pts[i], pts[i + 1]
    return y if b <= a else x + (y - x) * (q - a) / (b - a)

def level_curve(marks):
    """parti işaretlerinden düzey noktaları (kaynak q) + sf anları"""
    dyn, hair, sf = [], [], []
    for q, k, v in sorted(marks, key=lambda m: m[0]):
        q = float(q)
        if k == 'dyn':
            v = v.replace(' ,', ' ').strip()
            if v in SF: sf.append(q)
            if LV.get(v) is not None: dyn.append((q, LV[v]))
        elif k == 'word' and v.startswith('cresc'): hair.append((q, 1))
        elif k == 'word' and v.startswith(('dim', 'decresc')): hair.append((q, -1))
        elif k == 'wedge' and v == 'crescendo': hair.append((q, 1))
        elif k == 'wedge' and v == 'diminuendo': hair.append((q, -1))
    pts = [(0., dyn[0][1] if dyn else .5)]; cur = pts[0][1]
    ev = sorted([(q, 0, v) for q, v in dyn] + [(q, 1, s) for q, s in hair])
    for i, (q, k, v) in enumerate(ev):
        if k == 0: pts += [(q, cur), (q, v)]; cur = v
        else:
            nx = next(((a, c) for a, b, c in ev[i + 1:] if b == 0 and a > q), None)
            end, tgt = nx if nx and nx[0] - q <= 40 else (q + 8, None)
            if tgt is None or (tgt - cur) * v <= 0: tgt = min(.95, max(.08, cur + .24 * v))
            stop = next((a for a, b, c in ev[i + 1:] if b == 1 and a > q), None)
            if stop and stop < end: end = stop
            pts += [(q, cur), (end, tgt)]; cur = tgt
    return pts, sf

def build(pid):
    C = PIECES[pid]
    path = glob.glob(f'{HAUPT}/data/Beethoven,_Ludwig_van/{glob.escape(C["file"])}.mxl')[0]
    S = parse(path); bars = S.bars
    # --- kesit eşlemesi: kaynak ölçü -> hedef q
    dst, q = {}, F(0); segs = []
    for a, b in C['segments']:
        segs.append((bars[a - 1][0], bars[b - 1][0] + bars[b - 1][1], q))
        for i in range(a, b + 1): dst[i] = q; q += bars[i - 1][1]
    length = q
    def Q(x):
        """(ölçü, dörtlük ofseti) ya da ölçü -> hedef q"""
        b, o = x if isinstance(x, tuple) else (x, 0)
        if b not in dst and b - 1 in dst: return float(dst[b - 1] + bars[b - 2][1]) + o   # kesit sonunun hemen ardı
        return float(dst[b]) + o
    def mapq(sq):
        for a, b, d in segs:
            if a <= sq < b: return d + sq - a
    tempos = [(Q(b), t) for b, t in C['tempos']]
    dyn = [(Q(b), LV.get(v, v)) for b, v in C['dyn']]
    tm = lambda q: 60 / interp(tempos, q)      # sn / dörtlük
    # --- tema taşıyan bölümler (annotations): bölümün hızı biraz öne
    names = [p.name for p in S.parts]
    lead = []
    if C.get('annot', True):
        rows = list(csv.DictReader(open(path[:-4] + '_annotations.csv')))
        for i, r in enumerate(rows):
            b = int(r['measure']); sec = section({'Fl': 'Flute', 'Ob': 'Oboe', 'Cl': 'Clarinet', 'Bsn': 'Bassoon', 'Hn': 'Horn', 'Tpt': 'Trumpet', 'Vc': 'Violoncello', 'Vla': 'Viola'}.get(r['instrument'], 'Violin ' + r['part'][-1]))
            if b in dst and sec:
                nx = next((int(x['measure']) for x in rows[i + 1:] if int(x['measure']) > b), b + 8)
                lead.append((Q(b), Q(b) + float(sum(bars[k - 1][1] for k in range(b, min(nx, b + 12, len(bars) + 1)))), sec[0]))
    out = {}; trills = 0
    for p in S.parts:
        si = section(p.name)
        if not si: continue
        sec, inst = si
        lv, sfs = level_curve(p.marks)
        sfs += [float(bars[b - 1][0]) + o for b, o in C.get('sf', {}).get(sec, [])]
        ns = []
        for n in merge_ties([replace(n) for n in p.notes]):
            if any(a <= n.bar <= b and sec in ss for a, b, ss in C.get('pizz', [])): n.pizz = True
            if any(b == n.bar and float(n.q - bars[b - 1][0]) > o for b, o in C.get('drop_after', [])): continue
            q = mapq(n.q)
            if q is None: continue
            # kesit sınırını aşan bağ
            end = next(b for a, b, d in segs if a <= n.q < b); n.d = min(n.d, end - n.q)
            for (b, o), d in C.get('extend', {}).items():
                if n.bar == b and abs(float(n.q - bars[b - 1][0]) - o) < 1e-6: n.d = F(d).limit_denominator(48); n.trem = 0
            ns.append((float(q), n))
        for i, (q, n) in enumerate(ns):
            s = tm(q); d = float(n.d); g = interp(dyn, q)
            L = max(g - .2, min(g + .14, interp(lv, float(n.q))))
            L = .55 * L + .45 * g
            sf = any(abs(float(n.q) - x) < .02 for x in sfs) or n.accent
            v = 20 + 92 * L
            # ölçü vurgusu
            bq = float(n.q - bars[n.bar - 1][0]); bl = float(bars[n.bar - 1][1])
            acc = 5 if bq == 0 else 2.5 if bq == bl / 2 else 0 if bq == int(bq) else -3
            v += acc * (.5 + .6 * L)
            if any(a <= q < b and s_ == sec for a, b, s_ in lead): v += 5
            elif lead and any(a <= q < b for a, b, s_ in lead) and g < .6: v -= 2
            if sf: v += 11
            v += ((int(q * 24) * 37 + n.m * 11) % 5 - 2) * .7      # belirlenimci küçük doğallık
            art = 0; long = d * s
            midi = PERC[inst] if sec == 'perc' else n.m
            # tremolo
            step = 2.0 ** -n.trem if n.trem else 0       # q: tremolo1 = sekizlik (.5)
            if sec == 'timp' and n.trill: step = .125
            if step and step * s >= .085:
                k = max(1, round(d / step))
                for j in range(k):
                    o = q + j * step
                    vv = v if j == 0 else v - 4 - (1.5 if j % 2 else 0) + 92 * .55 * (interp(dyn, o) - g)
                    add(out, sec, inst, o, step * (.8 if sec in STR else .95), midi, vv, 1 if sec in STR else 0)
                continue
            if n.pizz: art, dd = 2, min(d, .6 / s)
            elif step: art, dd = 3, d
            elif sec in ('timp', 'perc'): art, dd = (4 if sf else 0), max(d, .4 / s)
            elif n.stac:
                if long <= .36: art, dd = 1, d * .6
                else: art, dd = 0, d * (.72 if long > .6 else .66)
            elif n.slur and not (n.slur_end and not n.slur_start): dd = d + .012 / s
            elif n.slur_end: dd = d * .92
            elif long <= .21 and (sec in STR or L > .5): art, dd = 1, d * .8
            else: dd = d * (.96 if d >= 2 else .92 if L < .5 else .88)
            if sf and art == 0: art = 4
            if (n.bar, bq) in C.get('extend', {}): dd = d; art = 4
            if n.fermata: dd = d; art = 4 if L > .7 else 0
            if n.trill and sec != 'timp':               # tril: üst komşu ile
                trills += 1; k = max(2, int(long / .075)); k += k % 2
                for j in range(k): add(out, sec, inst, q + j * d / k, d / k * 1.05, midi + (C.get('trill', 2) if j % 2 else 0), v - (3 if j % 2 else 0), 0)
                continue
            if n.grace:                                  # süsleme: vuruştan hemen önce
                gd = .085 / s; g0 = q - gd * len(n.grace)
                for (q2, a) in list(out.get((sec, inst), {}).items()):
                    if q2[0] < g0 < q2[0] + a[0] <= q + .05: a[0] = g0 - q2[0]
                for j, gm in enumerate(n.grace): add(out, sec, inst, g0 + j * gd, gd, gm, v - 10, 0)
            add(out, sec, inst, q, dd, midi, v, art)
    parts = []
    for (sec, inst) in sorted(out, key=lambda k: (ORDER.index(k[0]), k[1] or '')):
        rows = sorted([q, a[0], m, a[1], a[2]] for (q, m), a in out[(sec, inst)].items())
        # aynı perde yeniden vurulurken üst üste binmesin
        last = {}
        for r in rows:
            p0 = last.get(r[2])
            if p0 and p0[0] + p0[1] > r[0] - .01: p0[1] = max(.05, r[0] - p0[0] - .02)
            last[r[2]] = r
        n = []
        for q_, d, m, v, a in rows: n += [r3(q_), r3(max(d, .04)), m, int(max(12, min(127, round(v)))), a]
        parts.append({'section': sec, **({'inst': inst} if inst else {}), 'n': n})
    # --- oyun verisi
    on = {}
    for p in parts: on.setdefault(p['section'], []).extend(p['n'][::5])
    entries = []
    for b, sec, w in C['entries']:
        x = Q(b); o = min(on[sec], key=lambda t: abs(t - x))
        if abs(o - x) > .02: print(f'  ! giriş {b} {sec}: en yakın nota {o - x:+.2f} q')
        entries.append({'q': r3(o), 'section': sec, 'w': w})
    entries.sort(key=lambda e: e['q'])
    D = {'id': pid, **C['meta'], 'length': r3(length), 'meters': C['meters'],
         'tempos': [[r3(q), t] for q, t in tempos], 'dyn': [[r3(q), v] for q, v in dyn], 'entries': entries,
         'swells': [{'q0': r3(Q(a)), 'q1': r3(Q(b)), 'v0': LV.get(x, x), 'v1': LV.get(y, y)} for a, b, x, y in sorted(C['swells'], key=lambda s: Q(s[0]))],
         'holds': [{'q': r3(Q(b)), 'min': a, 'max': m} for b, a, m in C['holds']],
         'cuts': [r3(Q(b)) for b in C['cuts']], 'marks': [{'q': r3(Q(b)), 'name': n} for b, n in C['marks']], 'parts': parts}
    fn = f'{ROOT}/public/pieces/{pid}.json'; os.makedirs(os.path.dirname(fn), exist_ok=True)
    with open(fn, 'w') as f: json.dump(D, f, ensure_ascii=False, separators=(',', ':'))
    print(pid, 'yazıldı', os.path.getsize(fn) // 1024, 'KB', sum(len(p['n']) // 5 for p in parts), 'nota; tril', trills)

def add(out, sec, inst, q, d, m, v, art):
    """aynı bölümde ünison (a2) tek notada birleşir, biraz güçlenir; ayrı sesler ayrı kalır"""
    P = out.setdefault((sec, inst), {}); k = (round(max(q, 0), 4), m); a = P.get(k)
    if a: a[0] = max(a[0], d); a[1] = max(a[1], v) + 3; a[2] = max(a[2], art)
    else: P[k] = [d, v, art]

if __name__ == '__main__':
    for p in sys.argv[1:] or PIECES: build(p)
