#!/usr/bin/env python3
"""Op. 46/4: Grieg'in piyano metninden (Mutopia, CC0) orkestraya özgün düzenleme; tutti planı suitin bilinen çizgisini izler."""
from lylib import *

S = parse('grieg'); R1, R2, L = S['r1'].notes, S['r2'].notes, S['l'].notes
B = lambda n: (n - 1) * 4
# --- kaynaktaki dizgi yanlışları (paralel ölçülerle karşılaştırılarak)
def fix(ns, bar, beat, old, new):
    c = [n for n in ns if n.t == B(bar) + F(beat) and n.m == old]
    assert c, (bar, beat, nm(old)); c[0].m = new
fix(R1, 43, 3, 65, 64); fix(L, 31, 3, 50, 48); fix(L, 47, 1, 50, 49); fix(L, 47, 3, 50, 48); fix(R1, 45, 1, 64, 62); fix(R2, 45, 3, 64, 62)
for b in (0, 1): 
    for m in (86, 98): fix(R1, 65, b, m, m + 1)
fix(R1, 65, F(1, 2), 86, 87)
L = [n for n in L if not B(57) <= n.t < B(58)] + [replace(n, t=n.t + 16) for n in L if B(53) <= n.t < B(54)]

def bars(ns, a, b): return [replace(n, v=0) for n in ns if B(a) <= n.t < B(b + 1)]
def theme(a, b, tr=0):
    """ölçü a..b ezgisi (sağ elin en tiz sesi), tr yarım ton aktarılmış"""
    by = {}
    for n in bars(R1, a, b):
        if n.t not in by or n.m > by[n.t].m: by[n.t] = n
    return [replace(n, m=n.m + tr, grace=()) for n in by.values()]
def bass(a, b, tr=0, beats=None, hi=False):
    by = {}
    for n in bars(L, a, b):
        if beats is not None and float(n.t) % 4 not in beats: continue
        if n.t not in by or (n.m > by[n.t].m) == hi: by[n.t] = n
    return [replace(n, m=n.m + tr) for n in by.values()]
def pizz(ns): return [replace(n, pizz=True) for n in ns]
def lift(ns, dv): return [replace(n, v=dv) for n in ns]           # v burada göreli kayma; sonda eğriye eklenir
def dbl16(ns):
    """arşe tremolosu: sekizlik → iki onaltılık, dörtlük → dört onaltılık (Grieg'in çift vuruşları)"""
    out = []
    for n in ns:
        k = max(1, round(float(n.d) / .25))
        if n.d > 1: out.append(replace(n, art=3)); continue
        out += [replace(n, t=n.t + i * n.d / k, d=n.d / k, art=1, marks=n.marks if i == 0 else frozenset(['art:staccato']), acc=n.acc if i == 0 else 0, v=n.v - (.05 if i else 0)) for i in range(k)]
    return out
def chord(t, d, ms, v=0, art=4, mk=()): return [N(F(t), F(d), m, art=art, v=v, marks=frozenset(mk), fixed=True) for m in ms]
def fold(m, lo, hi):
    while m < lo: m += 12
    while m > hi: m -= 12
    return m

P = defaultdict(list)
def add(sec, ns, dv=0, inst=None): P[(sec, inst)] += [replace(n, v=n.v if n.v != -1 else 0) if dv == 0 else replace(n, v=(0 if n.v == -1 else n.v) + dv) for n in ns]
def hits(sec, a, b, beats, m, d=.5, dv=0, inst=None, art=0):
    add(sec, [N(F(t + x).limit_denominator(24), F(d).limit_denominator(24), m, art=art, v=0, fixed=True) for t in range(B(a), B(b + 1), 4) for x in beats], dv, inst)

# 1: kornoların fa diyezi
for m in (54, 66): add('hn', [N(F(0), F(37, 10), m, v=.06, fixed=True, art=0)])
# 2-5 çello+bas pizzicato | 6-9 fagot | 10-13 | 14-17 | 18-21 | 22-25
for a, tr in ((2, 12), (18, 12)): add('vc', pizz(theme(a, a + 3, tr)), .05); add('cb', pizz(theme(a, a + 3)), .03)
add('vc', pizz(theme(10, 13)), .05); add('cb', pizz(theme(10, 13, -12)), .02)
for a in (6, 14, 22):
    add('bn', theme(a, a + 3), .08)
    if a == 6: add('bn', theme(a, a + 3, 12), .0)
    add('cb', pizz(bass(a, a + 3, 12 if a != 14 else 0, (0, 2))), -.02); add('vc', pizz(bass(a, a + 3, 12, (1, 3))), -.03)
    if a == 22: add('vla', pizz([N(F(B(b) + x), F(1), 54 if b < 24 else 59, v=0) for b in (22, 23) for x in (1, 3)]), -.04)
# 26-33 keman pizz ↔ obua+klarnet
def lh(a, b):
    add('cb', pizz(bass(a, b, 0, (0, 2)))); add('vc', pizz(bass(a, b, 12 if a < 34 else 0, (0, 2))), -.02)
    fg = [replace(n, m=n.m + (12 if a < 34 else 0)) for n in bars(L, a, b) if float(n.t) % 2 >= 1]
    add('vla', [replace(n, art=1) for n in fg if n.m >= 48], -.05)
def off(sec, a, b, ms, dv=-.06, pz=True, beats=(1, 3), art=1):
    ns = [N(F(B(x) + y), F(1, 2), m, v=0, art=art) for x in range(a, b + 1) for y in beats for m in ms(x, y)]
    add(sec, pizz(ns) if pz else ns, dv)
lh(26, 33); lh(34, 41)
add('vln1', pizz(theme(26, 29)), .1)
off('vln2', 26, 29, lambda b, y: (57, 62) if b == 29 else (59,) if b == 27 else (59, 62))
add('ob', theme(30, 33), .09); add('cl', theme(30, 33, -12), .04)
off('vln2', 30, 33, lambda b, y: (66, 69) if b == 33 else (61, 66) if (b, y) == (31, 1) else (60, 66) if b == 31 else (62, 66))
# 34-41 kreşendo başlar
add('vln1', pizz(theme(34, 37)), .1); off('vln2', 34, 37, lambda b, y: (62, 66, 70) if (b in (35, 37) and y == 1) else (61, 66, 70))
add('ob', theme(38, 41), .08); add('fl', theme(38, 41), .06); add('cl', theme(38, 41, -12), .06)
off('vln2', 38, 41, lambda b, y: (62, 66, 70) if (b in (39, 41) and y == 1) else (61, 66, 70)); off('vln1', 38, 41, lambda b, y: (78,), -.08)
off('bn', 34, 41, lambda b, y: (50,) if (b % 2 and y == 0) else (54,), -.02, False, (0, 2))
# 42-49 arşe
add('vln1', dbl16(theme(42, 45, 12)), .06); add('vln2', dbl16(theme(42, 45)), .02)
add('vln1', dbl16(theme(46, 49)), .08); add('vln2', dbl16(theme(46, 49, -12)), .02)
add('fl', theme(46, 49, 12), .02); add('ob', theme(46, 49), .04); add('cl', theme(42, 45), .02); add('cl', theme(46, 49, -12), .03)
tl = [replace(n, m=n.m) for n in bars(L, 42, 48) if n.t < B(48) + 1]
add('vc', [replace(n, m=n.m + 12, art=1) for n in tl], -.03)
add('cb', pizz([n for n in bass(42, 48, 0, (0, 2)) if n.t < B(48) + 1])); add('bn', [replace(n, art=1) for n in bass(42, 48, 12, (0, 2)) if n.t < B(48) + 1])
off('hn', 42, 47, lambda b, y: ((57, 62) if b == 45 else (54, 61) if (b in (43, 47) and y == 1) else (54, 60) if b in (43, 47) else (54, 62)), -.05, False)
off('vla', 42, 47, lambda b, y: ((57, 66) if b == 45 else (54, 61) if (b in (43, 47) and y == 1) else (54, 60) if b in (43, 47) else (54, 62)), -.04, False)
hits('timp', 46, 47, (0, 2), 47, 1, -.12)
desc = [n for n in bars(L, 48, 49) if n.t >= B(48) + 1]                 # inen bas: bakırlar
lo = bass(48, 49); lo = [n for n in lo if n.t >= B(48) + 1]
dm = lambda ns, tr: [replace(n, m=n.m + tr, marks=frozenset(['art:accent'])) for n in ns]
add('vc', dm(lo, 0), .06); add('cb', dm(lo, -12), .04); add('tb', dm(lo, 12), .06); add('tb', dm(lo, 0), .04); add('tu', dm(lo, 0), .02); add('bn', dm(lo, 0), .05); add('vla', dm(lo, 12), .0)
add('timp', [N(F(B(49) + 2), F(2), 42, art=3, v=0, fixed=True)], -.05)
# 50-73 tutti kovalamaca
def tutti(a, b, hi):
    """hi: ezgi 1. kemanda yazılı oktavda mı"""
    if hi: add('vln1', dbl16(theme(a, b)), .06); add('vln2', dbl16(theme(a, b, -12)), .02); add('fl', theme(a, b), .02); add('ob', theme(a, b, -12), .02); add('cl', theme(a, b, -12), .02)
    else: add('vln1', dbl16(theme(a, b, -12)), .06); add('vln2', dbl16(theme(a, b, -24)), .02); add('fl', theme(a, a + 3), .02); add('fl', theme(a + 4, b, -12), .02);        add('ob', theme(a, b, -12), .02); add('cl', theme(a, b, -12), .02)
    for n in bars(L, a, b):
        e = float(n.t) % 4
        if n.t in [x.t for x in bass(a, b) if x.m == n.m]:
            add('cb', [replace(n, m=fold(n.m - 12, 28, 45), art=1)], .02); add('tu' if e in (0, 2) else 'bn', [replace(n, d=F(1, 2))], 0 if e in (0, 2) else -.02)
            if e in (0, 2): add('bn', [n], .0); add('tb', [replace(n, m=fold(n.m, 40, 60), d=F(1, 2))], .04)
        if n.m >= 36 and (e not in (0, 2) or n.m >= 47): add('vc', [replace(n, art=1)], .02)
    H = {}
    for bar in range(a, b + 1):
        for h in (0, 2):
            t = B(bar) + h; th = [n for n in theme(bar, bar) if t <= n.t < t + 2]
            m = {n.m % 12 for n in th if float(n.t) % 1 == 0}; root = min(n.m for n in bars(L, bar, bar) if n.t == t) % 12
            H[t] = ({2, 6, 11} if root == 11 else {2, 6, 9} if root == 2 and not {10} & {n.m % 12 for n in th} else {2, 6, 10} if root == 2 else {3, 6, 10} if root == 3 else {1, 6, 10})
            if root == 11 and 5 in m: H[t] = {5, 1, 11}                    # ikinci ölçü: mi diyez / mi renkleri
            elif root == 11 and 4 in m and 6 not in m: H[t] = {4, 0, 11}
    for t, pc in H.items():
        v = [x for x in range(54, 75) if x % 12 in pc]
        add('hn', [N(F(t + 1), F(1, 2), x, art=1, v=0) for x in v[:4]], -.03)
        add('tp', [N(F(t + 1), F(1, 2), x, art=1, v=0) for x in [x for x in range(62, 80) if x % 12 in pc][:2]], -.03)
        add('vla', [N(F(t) + F(k, 2), F(1, 2), x, art=1, v=0) for k in (1, 2, 3) for x in v[1:3]], -.05)
        pc0 = min(n.m for n in bars(L, t // 4 + 1, t // 4 + 1) if n.t == t) % 12
        if pc0 in (11, 6): add('timp', [N(F(t), F(1), 47 if pc0 == 11 else 42, v=0, fixed=True)], .0)
tutti(50, 57, True); tutti(58, 65, False); tutti(66, 73, True)
hits('perc', 50, 73, (0, 2), 36, 1, -.05, 'bassdrum'); hits('perc', 50, 73, (1, 3), 49, .5, -.22, 'cymbal')
for b in (50, 58, 66): hits('perc', b, b, (0,), 49, 3, .05, 'cymbal')
for t, d in ((B(57) + 2, 2), (B(65) + 2, 2), (B(73) + 2, 2)): add('timp', [N(F(t), F(d), 47 if t > B(73) else 42, art=3, v=0, fixed=True)], -.05)
# 74-85 kesik akorlar
def crash(b, beats=(1,), loud=0, bassnote=True):
    if bassnote:
        t = B(b); add('cb', chord(t, .8, (35,), .04)); add('vc', chord(t, .8, (47, 35 + 12), .02)[:1]); add('bn', chord(t, .8, (35, 47), .0)); add('tu', chord(t, .8, (35,), 0)); add('tb', chord(t, .8, (47,), .02))
        add('timp', [N(F(t), F(1), 47, v=0, fixed=True)], .0); add('perc', [N(F(t), F(1), 36, v=0, fixed=True)], .0, 'bassdrum')
    for x in beats:
        t = B(b) + x; g = [N(F(t), F(8, 10), 0, art=4, fixed=True)]
        for sec, ms, gl in (('vln1', (86, 95), (92, 93, 94)), ('vln2', (74, 83), (80, 81, 82)), ('fl', (86, 95), (92, 93, 94)), ('ob', (74, 83), ()), ('cl', (77, 80), ())):
            add(sec, chord(t, .8, ms, loud)); add(sec, [N(F(t) - F(3 - i, 9), F(1, 9), m, v=loud - .1, slur=True, fixed=True) for i, m in enumerate(gl)])
        add('vla', chord(t, .8, (62, 65), loud)); add('vc', chord(t, .8, (50, 56), loud - .03)); add('bn', chord(t, .8, (50, 53), loud - .03))
        if loud > -.02: add('hn', chord(t, .8, (59, 62, 65, 68), loud - .02)); add('tp', chord(t, .8, (74, 77), loud - .04)); add('tb', chord(t, .8, (53, 56, 59), loud - .04)); add('perc', [N(F(t), F(1), 49, v=loud, fixed=True)], 0, 'cymbal')
for b in (74, 75, 78, 79, 82, 83): crash(b)
def run(b):
    add('vln1', dbl16(theme(b, b + 1)) if b == 76 else dbl16(theme(b, b + 1)), .04); add('vln2', dbl16(theme(b, b + 1, -12 if b == 76 else -12)), .02)
    add('fl', theme(b, b + 1, 12 if b == 76 else 0), .0); add('ob', theme(b, b + 1, 0 if b == 76 else -12), .02); add('cl', theme(b, b + 1, 0 if b == 76 else -12), .02)
    for bb in (b, b + 1):
        for n in bars(L, bb, bb):
            e = float(n.t) % 4
            if e in (0, 2):
                if n.m <= 43: add('cb', [replace(n, m=fold(n.m, 28, 45))], .02); add('tu', [replace(n, m=fold(n.m, 29, 45))], .0)
                else: add('vc', [n], .02); add('bn', [n], .0); add('tb', [replace(n, m=fold(n.m, 42, 59))], .02)
            else: add('hn', [replace(n, m=fold(n.m, 54, 72), art=1)], -.03); add('vla', [replace(n, m=fold(n.m, 54, 72), art=1)], -.03)
    add('timp', [N(F(B(b + 1)), F(1), 42, v=0, fixed=True), N(F(B(b + 1) + 2), F(2), 47, v=0, art=3, fixed=True)], .0)
    hits('perc', b, b + 1, (0, 2), 36, 1, -.05, 'bassdrum')
run(76); run(80)
for i in range(7):                                                     # 84-85: pp'den kreşendo, giderek dolar
    t = B(84) + 1 + i; ms = dict(vln1=(86, 95), vln2=(74, 83), vla=(62, 65), vc=(50, 56), fl=(86, 95), ob=(74, 83), cl=(77, 80), bn=(50, 53))
    if i >= 3: ms.update(hn=(59, 62, 65, 68))
    if i >= 5: ms.update(tp=(74, 77), tb=(53, 56, 59))
    for s, m in ms.items(): add(s, chord(t, .6, m, -.02, 1))
    add('vln1', [N(F(t) - F(3 - k, 9), F(1, 9), m, v=-.1, slur=True, fixed=True) for k, m in enumerate((92, 93, 94))])
add('timp', [N(F(B(86) + 2), F(6), 47, art=3, v=0, fixed=True)], .0); add('perc', [N(F(B(86) + 2), F(6), 36, art=3, v=0, fixed=True)], -.08, 'bassdrum')
add('cb', [N(F(B(86) + 2), F(6), 35, art=3, v=0, fixed=True)], -.02); add('vc', [N(F(B(86) + 2), F(6), 47, art=3, v=0, fixed=True)], -.02)
t = B(88)                                                              # son vuruş: si, si minör
for s, m in dict(cb=(35,), vc=(35 + 12,), bn=(35, 47), tu=(35,), tb=(47,)).items(): add(s, chord(t, .8, m, .04))
t += 1
for s, m in dict(vln1=(74, 83, 90), vln2=(66, 71, 74), vla=(59, 66), vc=(47, 54), cb=(35,), fl=(86, 90), ob=(74, 83), cl=(74, 78), bn=(47, 50), hn=(54, 59, 62, 66), tp=(74, 78), tb=(47, 54, 62), tu=(35,)).items(): add(s, chord(t, .95, m, .05))
add('timp', [N(F(t - 1), F(1), 47, v=.0, fixed=True), N(F(t), F(1), 47, v=.05, fixed=True)]); add('perc', [N(F(t), F(1), 49, v=.05, fixed=True)], 0, 'cymbal'); add('perc', [N(F(t - 1), F(1), 36, v=0, fixed=True), N(F(t), F(1), 36, v=.05, fixed=True)], 0, 'bassdrum')

swells = [(56, 68, .24, .13), (84, 99, .15, .26), (148, 163, .30, .50), (180, 195, .55, .90), (252, 260, .84, .97), (332.6, 340, .20, .80)]
dyn = [(0, .22), (4, .16), (36, .20), (56, .24), (68, .13), (84, .15), (99, .26), (100, .24), (132, .26), (148, .30), (163, .50), (164, .50), (180, .55), (195, .90), (196, .94), (252, .84), (260, .97), (292, 1.0), (331, 1.0),
       (331, .20), (333, .20), (340, .80), (340, .40), (342, .40), (348, .98), (352, 1.0)]
tempos = [(0, 118), (4, 118), (4, 136), (68, 138), (100, 141), (132, 145), (164, 151), (194, 156), (196, 164), (228, 174), (260, 188), (292, 204), (330.5, 219), (332, 198), (340, 226), (348, 232), (352, 232)]
entries = [(20, 'bn', 3), (36, 'vc', 2), (36, 'cb', 1), (52, 'bn', 2), (68, 'vc', 2), (68, 'cb', 1), (84, 'bn', 2), (100, 'vln1', 3), (116, 'ob', 3), (116, 'cl', 2), (132, 'vln1', 2), (148, 'ob', 2), (148, 'fl', 2),
           (165, 'hn', 2), (164, 'vln1', 3), (180, 'fl', 2), (180, 'ob', 1), (189, 'tb', 3), (189, 'tu', 2), (196, 'timp', 2), (197, 'tp', 2), (196, 'vln1', 2), (212, 'vln1', 1), (228, 'fl', 2), (228, 'vln1', 2), (244, 'vc', 1), (244, 'bn', 1),
           (260, 'vln1', 2), (260, 'perc', 2), (276, 'vc', 2), (292, 'tb', 2), (300, 'vln1', 2), (316, 'vln1', 2), (333, 'fl', 2), (342, 'timp', 3)]
o = Out(bar=4, beat=1, swells=swells, dyn=dyn)
for (sec, inst), ns in P.items():
    for n in ns:
        if sec != 'perc':
            while n.m < RANGE[sec][0]: n.m += 12
            while n.m > RANGE[sec][1]: n.m -= 12
        n.v = max(.05, interp(dyn, n.t) + n.v); finish(n, stac=.55, det=.88)
    o.add(sec, ns, inst)
D = o.build(dict(id='grieg', title='Dağ Kralının Salonunda', composer='Edvard Grieg', work='Peer Gynt, 1. Süit, Op. 46, No. 4', year=1875,
                 license='CC0-1.0', source='https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1888', credit='Mutopia Project 2013/12/07-1888 (piyano metninin dizgisi: Coyau). Orkestra düzeni ZEMBEREK için yapıldı.'),
            352, tempos, entries, swells, [], [294, 298, 310, 314, 326, 330, 340, 350], [(0, 'Mağaranın ağzı'), (100, 'Parmak uçlarında'), (164, 'Uyanıyorlar'), (196, 'Kovalamaca'), (292, 'Tavan çöküyor')], dyn, [[0, 4, 1]])
if __name__ == '__main__':
    for s, a, b in (('vc', 4, 8), ('bn', 20, 24), ('vln1', 100, 104), ('vln1', 164, 166), ('ob', 116, 120)): print(s, [(x[0], x[1], nm(x[2]), x[3], x[4]) for x in at(D, s, a, b)])
