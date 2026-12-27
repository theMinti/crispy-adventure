#!/usr/bin/env python3
"""Carmen, Prelüd: hızlı bölüm + Toreador + dönüş (kader motifi öncesi, 119 ölçü). Mutopia piyano metninden (CC BY-SA 4.0) özgün orkestra düzeni."""
from lylib import *

S = parse('carmen'); UP, LO = S['up'].notes, S['lo'].notes
B = lambda n: (n - 1) * 2
P = defaultdict(list)
def add(sec, ns, dv=0, inst=None): P[(sec, inst)] += [replace(n, v=n.v + dv) for n in ns]
def bars(ns, a, b): return [replace(n, v=0) for n in ns if B(a) <= n.t < B(b + 1)]
def groups(ns):
    g = defaultdict(list)
    for n in ns: g[n.t].append(n)
    return {t: sorted(x, key=lambda n: n.m) for t, x in sorted(g.items())}
def tr(ns, k): return [replace(n, m=n.m + k) for n in ns]
def top(ns):
    out = []
    for x in groups(ns).values():                       # süren tiz ezgi notasının altındaki eşlik ezgi sayılmaz
        if out and x[-1].m < out[-1].m and out[-1].t + out[-1].d > x[-1].t: continue
        out.append(x[-1])
    return out
def low(ns): return [x[0] for x in groups(ns).values()]
def inner(ns, k=1): return [n for x in groups(ns).values() for n in (x[k:] if len(x) > k else [])]
def nog(ns): return [replace(n, grace=()) for n in ns]
def fit(ns, lo, hi):
    out = []
    for n in ns:
        m = n.m
        while m < lo: m += 12
        while m > hi: m -= 12
        out.append(replace(n, m=m))
    return out
def pz(ns): return [replace(n, pizz=True) for n in ns]
def note(t, d, m, art=1, v=0, acc=0): return N(F(t).limit_denominator(24), F(d).limit_denominator(24), m, art=art, v=v, acc=acc, fixed=True)
def hits(a, b, beats, inst, m, dv, art=0, d=.5): add('perc', [note(B(x) + y, d, m, art) for x in range(a, b + 1) for y in beats], dv, inst)

TRILL = {4: 2, 12: 2, 8: 1, 38: 2, 46: 2, 42: 1, 104: 2, 112: 2, 108: 1}
def melody(a, b):
    """boğa temasının ezgisi; ölçü 4/8/12 trilleri yazılı onaltılıklara + kapanış dönüşüne açılır"""
    out = []
    for n in nog(top(bars(UP, a, b))):
        bar = int(n.t // 2) + 1
        if bar in TRILL and n.d == 2:
            u = TRILL[bar]; seq = [n.m, n.m + u] * 6 + [n.m, n.m + u, n.m - (1 if u == 2 else 2), n.m]       # 32'lik üçleme hızında 16 nota
            out += [replace(n, t=n.t + F(i, 8), d=F(1, 8), m=m, marks=frozenset(), slur=True, acc=.5 if i == 0 else 0, v=0 if i < 1 else -.04) for i, m in enumerate(seq)]
        else: out.append(n)
    return out

def n0(t): return int(t // 2) + 1
def bull(a, b, snare):
    """tutti: a..b (16'lık şema)"""
    m = melody(a, b); add('vln1', m, .05); add('vln2', tr(m, -12), .02); add('fl', m, .03); add('cl', tr(m, -12), .02); add('ob', [n for n in m if n.m <= 90], .02)
    lo = bars(LO, a, b); g = groups(lo); bassn = []
    for t, x in g.items():
        e = float(t) % 1
        if e == 0:
            bassn.append(x[0]); r = x[0]
            if len(x) > 2: add('tb', fit(x[1:], 45, 64), .02)
            if n0(t) in (a + 12, a + 13): add('tb', [note(t, .4, m) for m in (55, 60, 64)], .0)
        if e == .5 or len(x) >= 3:
            up3 = x[-3:] if len(x) >= 3 else x
            add('vla', fit(up3[-2:], 52, 69), -.05)
            add('hn', fit(up3, 54, 70), -.03)
    bassn += [n for t, x in g.items() if float(t) % 1 and len(x) == 1 for n in x]
    add('vc', fit(bassn, 38, 60), .02); add('bn', fit(bassn, 38, 58), 0); add('cb', fit(tr(bassn, -12), 28, 47), .0)
    add('tu', [n for n in fit(tr(bassn, -12), 33, 47) if float(n.t) % 1 == 0], -.06)
    add('timp', [note(n.t, .5, fit([n], 40, 52)[0].m, 0) for n in bassn if float(n.t) % 1 == 0 and n.m % 12 in (9, 4, 2, 0, 7)], -.05)
    for bar in range(a, b + 1):                                            # trompet: ölçünün armonisinde fanfar ritmi
        for h in (0, 1):
            ch = [n for t, x in g.items() if B(bar) + h <= t < B(bar) + h + 1 for n in x]
            pcs = {n.m % 12 for n in ch}; mel = [n for n in m if n.t == B(bar) + h]
            c = [x for x in range(69, 80) if x % 12 in pcs][:2]
            if bar in (a + 14, a + 15) or (a == 1 and bar in (2, 3, 4)): continue       # ilk girişte trompetler 5. ölçüyü bekler
            for e, d in ((0, .4), (.5, .2), (.75, .2)) if h == 0 else ((0, .4),): add('tp', [note(B(bar) + h + e, d, x, 4 if h == 0 and e == 0 else 1) for x in c], -.03)
    for bar in (a + 14, a + 15):                                          # V-I kapanışı
        x = nog(bars(UP, bar, bar)); add('tp', fit([n for n in low([n for n in x if n.d >= F(1, 2)])], 62, 76), .0)
        g2 = [n for t, y in groups(bars(LO, bar, bar)).items() if len(y) > 2 for n in y]
        add('tb', fit(g2, 47, 62), -.02)
    hits(a, b, (0, 1), 'bassdrum', 36, -.06); hits(a, b, (0, 1), 'cymbal', 49, -.2)
    hits(a, b, (0, .5, .75, 1, 1.5) if not snare else (0,), 'triangle', 81, -.18, d=.25)
    if snare: hits(a, b, (0, .5, .75, 1, 1.25, 1.5), 'snare', 38, -.24, d=.2)
    add('perc', [note(B(a), 2, 49, 4, acc=.6)], .02, 'cymbal')

# --- A (1-16) B (17-34) A' (35-50)
bull(1, 16, False)
u, l = bars(UP, 17, 24), bars(LO, 17, 24)
add('vln1', nog(top(u)), .08); add('vln2', [n for n in inner(u, 0) if n not in top(u) and n.m >= 55], .02)
add('fl', fit(nog(top([n for n in u if n.t >= B(21)])), 68, 90), .0); add('cl', nog(top(u)), -.02)
add('vc', top(l), .02); add('bn', top([n for n in l if n.t >= B(21)]), -.02); add('cb', pz(fit(tr([n for n in low(l) if float(n.t) % 1 == 0], -12), 28, 47)), .02)
add('vla', [note(B(b) + x, .4, m) for b in range(17, 24) for x in (0, 1) for m in ((57, 61) if b in (17, 21) and x == 0 else (54, 57) if b in (18, 19, 21, 22, 23) and x == 0 else (56, 59))], -.06)
hits(17, 24, (0, 1), 'triangle', 81, -.08)
for a in (25, 29):                                                          # bakır fanfarları ve cevaplar
    u, l = bars(UP, a, a + 1), bars(LO, a, a + 1)
    add('tp', fit(inner(u, 0), 62, 78), .05); add('tb', [n for n in l if n.m >= 40], .05); add('hn', fit(inner(u, 0), 57, 72), .0); add('tu', [n for n in low(l) if n.m >= 28], .0)
    add('bn', low(l), .0); add('timp', [note(n.t, .3, 50, 1) for n in low(l) if n.m % 12 == 2], .0)
    hits(a, a + 1, (0, .25, .5, 1, 1.25, 1.5), 'snare', 38, -.2, d=.2)
    add('vc', low(l), -.03); add('cb', fit(tr(low(l), -12), 28, 47), -.03); add('vla', fit(inner(u, 0), 50, 66), -.05)
u, l = bars(UP, 27, 28), bars(LO, 27, 28)
add('vln1', top(u), .06); add('vln2', low(u), .04); add('fl', top(u), .03); add('ob', low(u), .04); add('cl', low(u), .03); add('vla', tr(low(u), -12), .0)
add('vc', top(l), .03); add('cb', fit(tr(top(l), -12), 28, 47), .02); add('bn', top(l), .02)
u, l = bars(UP, 31, 34), bars(LO, 31, 34)                                    # sol diyez pedalı: pp → ff
add('vln1', [replace(n, art=3) for n in top(u) if n.d > F(1, 2)], .02); add('vln2', [replace(n, art=3) for n in low(u) if n.d > F(1, 2)], .0)
for s, ns, k in (('vc', top(l), .03), ('cb', fit(tr(top(l), -12), 28, 47), .0), ('bn', low(l), .0)): add(s, fit(ns, *RANGE[s]), k)
add('tb', [n for n in fit(low(l), 40, 60) if n.t >= B(33)], .0); add('vla', [note(B(b), 2, 56, 3) for b in (31, 32, 33)] + [note(B(34), 1, 56, 3)], -.03)
add('hn', [note(B(31), 7, m, 0) for m in (56, 68)], -.06); add('perc', [note(B(31), 7, 38, 3)], -.1, 'snare')
E7 = B(34) + 1.5
for s, ms in dict(vln1=(80, 76), vln2=(74, 71), vla=(62, 59), fl=(83, 86), ob=(80, 74), cl=(76, 71), hn=(56, 59, 62, 64), tp=(74, 71), tb=(52, 56, 59)).items(): add(s, [note(E7, .4, m, 4) for m in ms], .02)
add('timp', [note(E7, .5, 52, 0)]); add('perc', [note(E7, .5, 49)], 0, 'cymbal')
bull(35, 50, True)

# --- Fa majör: Toreador p (51-76), ff (77-86), p → ff (87-100)
def march(a, b, full=False):
    g = groups(bars(LO, a, b))
    for t, x in g.items():
        if float(t) % 1: continue
        r = x[0]; up2 = [n for n in x[1:] if n.m >= 48] or x
        add('cb', fit([replace(r, m=r.m - 12)] if full else pz([replace(r, m=r.m - 12)]), 28, 47), .02)
        add('vla', fit(up2, 52, 67), -.04); add('bn', [replace(r)] if r.m <= 60 else [], -.04)
        if full: add('vc', [replace(r)], .02); add('tb', fit(x[-3:], 45, 65), -.02); add('tu', fit([replace(r, m=r.m - 12)], 29, 45), -.04); add('hn', fit(up2, 53, 70), -.03)
        else: add('hn', fit(up2[-2:], 53, 67), -.1)
        if r.m % 12 in (5, 0, 7, 2, 9): add('timp', [note(t, .4, fit([r], 40, 53)[0].m, 1)], -.06 if full else -.12) if (full or a < 56) else None
march(51, 76)
add('vln2', [n for n in bars(UP, 51, 54)], -.03)
sop = [n for n in bars(UP, 55, 76)]; acc = [n for n in sop if 'art:staccato' in n.marks and n.t < B(74) and n.d == F(1, 2)]
mel = [n for n in sop if n not in acc and not (n.t in (B(76) + 1,) and n.m < 64)]
mel = [n for n in top(mel)]
add('vln2', [n for n in acc if n.m >= 55], -.06)
add('vln1', [replace(n, slur=True) if n.d >= F(1, 2) else n for n in mel if n.t < B(77)], .08)
add('vc', [n for n in fit(tr([replace(n, grace=(), slur=True) for n in mel if n.t < B(71)], -12), 48, 66)], .02)
add('tp', [replace(n, slur=True) for n in mel if B(63) <= n.t < B(71)], .0)                      # trompet ikinci cümlede katılır
add('cl', [replace(n) for n in mel if B(71) <= n.t < B(77)], .02); add('fl', [n for n in tr(nog(mel), 12) if B(71) <= n.t < B(77)], .0)
tri = [n for n in bars(LO, 74, 74) if n.t >= B(74) + F(1, 2)]
add('vc', [replace(n) for n in top(tri)], .04); add('bn', top(tri), .04)
hits(51, 76, (0, 1), 'triangle', 81, -.1)
# yürüyen gam: tahtalar + yaylılar
sc, sl = bars(UP, 77, 78), bars(LO, 77, 78)
run = [n for n in top(sc) if n.t >= B(77) + F(1, 2)]; runl = [n for n in top(sl) if n.t >= B(77) + F(1, 2)]
for s, ns in (('vln1', run), ('vln2', run), ('fl', tr(run, 12)), ('ob', run), ('cl', run), ('vla', runl), ('vc', [n for n in runl if n.m <= 72]), ('bn', [n for n in runl if n.m <= 70])): add(s, [replace(n, slur=True) for n in ns], .02)
add('hn', [note(B(77), .5, m) for m in (60, 65)], 0); add('cb', pz([note(B(77), .5, 41)])); add('perc', [note(B(77) + .5, 3.5, 38, 3)], -.15, 'snare')
march(79, 86, True)
def grand(a, b, brass=True):
    u = [n for n in bars(UP, a, b)]; t = top(u); t = [n for n in t]
    add('vln1', [replace(n, slur=n.d > F(1, 2)) for n in t], .06); add('fl', t, .03); ob = tr(t, -12); add('ob', [n for n in ob if n.m >= 58], .02); add('cl', ob, .02); add('vln2', ob, .04)
    if brass: add('tp', [n for n in nog(ob) if 57 <= n.m <= 84], .04)
    return t
grand(79, 86)
hits(79, 86, (0, 1), 'bassdrum', 36, -.08); hits(79, 86, (0, 1), 'cymbal', 49, -.2); hits(79, 86, (0, .5, 1, 1.5), 'snare', 38, -.25, d=.2); add('perc', [note(B(79), 2, 49, 4, acc=.5)], .0, 'cymbal')
march(87, 92); t = grand(87, 92, False); add('hn', [n for n in fit(tr(nog(t), -12), 57, 74) if n.d >= F(1, 2)], .0)
u, l = bars(UP, 93, 94), bars(LO, 93, 96)
add('vln1', [replace(n, art=3) for n in top(u)], .04); add('vln2', [replace(n, art=3) for n in low(u)], .02)
march(93, 96, True); hits(93, 94, (0, 1), 'bassdrum', 36, -.2); add('perc', [note(B(93), 4, 38, 3)], -.18, 'snare')
add('fl', [n for n in top(u)], .0); add('ob', [n for n in low(u)], .0); add('cl', low(u), .0)
grand(95, 96)
u, l = bars(UP, 97, 100), bars(LO, 97, 100)
upm = [n for n in top(u)]; lom = [n for n in l]
sel = lambda ns, a, b: [n for n in ns if a <= n.t < b]
q1 = sel(upm, B(97) + .4, B(98) + .4); q1l = sel(top(lom), B(97) + .4, B(98) + .4)
add('fl', q1, .04); add('vln1', q1, .04); add('cl', q1l, .03); add('vln2', q1l, .03); add('ob', q1l, .02)
q2 = [n for n in u if B(98) + .4 <= n.t < B(99) + .4]; q2l = [n for n in lom if B(98) + .4 <= n.t < B(99) + .4]
add('tp', fit(inner(q2, 0), 62, 78), .04); add('hn', fit(q2, 54, 70), .02); add('tb', fit(q2l, 45, 63), .03); add('vla', fit(q2l, 50, 66), -.02)
add('perc', [note(B(98) + x, .2, 38) for x in (.5, .75, 1, 1.5, 2)], -.1, 'snare'); add('perc', [note(B(98) + .5, .5, 49), note(B(99), .5, 49)], -.1, 'cymbal')
q3 = sel(upm, B(99) + .4, B(100) + .4); q3l = sel(top(lom), B(99) + .4, B(100) + .4)
add('vln1', q3, .05); add('fl', q3, .02); add('cl', q3, .03); add('vc', q3l, .04); add('bn', q3l, .04); add('vla', tr(q3l, 0), .0)
g = [n for n in u + lom if n.t == B(97)]; add('cb', [note(B(97), .5, 40)], .02); add('vc', [note(B(97), .5, 52)], .02); add('hn', [note(B(97), .5, m) for m in (57, 62, 66)], 0); add('timp', [note(B(97), .5, 52)]); add('vln2', [note(B(97), .25, 74)])
c = B(100) + 1
for s, ms in dict(vln1=(83, 74), vln2=(76, 68), vla=(62, 56), vc=(40, 47), cb=(28,), fl=(83, 80), ob=(76, 74), cl=(71, 68), bn=(40, 52), hn=(56, 59, 62, 64), tp=(71, 76), tb=(47, 52, 56), tu=(40,)).items(): add(s, [note(c, .45, m, 4) for m in ms], .03)
add('timp', [note(c, .5, 40)]); add('perc', [note(c, .5, 49)], 0, 'cymbal')

# --- dönüş (101-119)
bull(101, 114, True)
u, l = bars(UP, 115, 116), bars(LO, 115, 116)
for s, ns in (('vln1', top(u)), ('vln2', tr(top(u), -12)), ('fl', top(u)), ('ob', low(u)), ('cl', tr(top(u), -12))): add(s, ns, .04)
bl = low(l); add('vc', fit(bl, 36, 60), .03); add('bn', fit(bl, 36, 60), .02); add('cb', fit(tr(bl, -12), 28, 47), .02); add('tu', fit(tr(bl, -12), 31, 47), 0); add('timp', [note(n.t, .4, 48 if n.m % 12 == 0 else 43) for n in bl], -.05)
for i in range(4): add('tp', [note(B(115) + i, .4, m, 4) for m in (72, 76)], .02); add('hn', [note(B(115) + i + e, .4, m) for e in (0, .5) for m in (60, 64, 67)], -.02); add('tb', [note(B(115) + i, .4, m) for m in (48, 55, 60)], .0)
hits(115, 116, (0, .5, 1, 1.5), 'bassdrum', 36, -.1); hits(115, 116, (0, 1), 'cymbal', 49, -.15); hits(115, 116, (0, .25, .5, .75, 1, 1.25, 1.5, 1.75), 'snare', 38, -.2, d=.15)
l = bars(LO, 117, 118); u = bars(UP, 117, 118)
add('vln1', [note(B(117), 3, 88, 3)], .04); add('vln2', [note(B(117), 3, 76, 3)], .04); add('fl', [note(B(117), 3, 88, 0), note(B(117), 3, 80, 0)], 0); add('ob', [note(B(117), 3, 76, 0), note(B(117), 3, 83, 0)]); add('cl', [note(B(117), 3, 74, 0), note(B(117), 3, 68, 0)])
r = [n for n in top(l) if n.t < B(118) + 1.4]
add('tp', fit(r, 64, 76), .04); add('tp', [replace(n, m=68) for n in r if n.t > B(117)], .0); add('hn', [replace(n, m=m) for n in r for m in (52, 56, 62)], .0); add('tb', [replace(n, m=m) for n in r for m in (52, 56)], .02)
for s, m in (('vc', 40), ('bn', 40), ('cb', 28), ('tu', 40)): add(s, [replace(n, m=m) for n in r], .02)
add('vla', [note(B(117), 3, 64, 3)], .0); add('timp', [note(B(117), 3.3, 40, 3)], .0); add('perc', [note(B(117), 3.3, 38, 3)], -.12, 'snare')
E7 = B(118) + 1.5
for s, ms in dict(vln1=(88, 83), vln2=(74, 80), vla=(59, 68), vc=(40, 52), cb=(28,), fl=(88, 86), ob=(83, 80), cl=(74, 71), bn=(40, 52), hn=(56, 59, 62, 64), tp=(76, 80), tb=(47, 52, 56), tu=(40,)).items(): add(s, [note(E7, .4, m, 4) for m in ms], .04)
add('timp', [note(E7, .4, 40)]); add('perc', [note(E7, .4, 49)], 0, 'cymbal')
for t, d in ((B(119), .5), (B(119) + 1, .7)):
    for s, ms in dict(vln1=(73, 81, 85, 88) if t == B(119) else (69, 81), vln2=(69, 73, 76) if t == B(119) else (57, 69), vla=(57, 64), vc=(45, 52) if t == B(119) else (45,), cb=(33,), fl=(88, 93), ob=(81, 85), cl=(76, 81), bn=(45, 57), hn=(57, 61, 64, 69), tp=(73, 76), tb=(52, 57, 61), tu=(33,)).items(): add(s, [note(t, d, m, 4) for m in ms], .05)
    add('timp', [note(t, .8, 45)], .03); add('perc', [note(t, 1, 49, 4)], .03, 'cymbal'); add('perc', [note(t, .8, 36)], .0, 'bassdrum')

q = lambda bar, x=0: B(bar) + x
swells = [(q(31), q(34, 1.5), .14, .92), (q(69), q(73), .30, .50), (q(73, 1), q(76, 1), .50, .30), (q(85), q(87.5), .92, .38), (q(93), q(98), .40, .88), (q(115), q(118, 1.5), .78, 1.0)]
dyn = [(0, .92), (q(16, 1.5), .92), (q(17), .32), (q(24, 1.5), .32), (q(25), .74), (q(30, 2), .76), (q(31), .14), (q(34, 1.5), .92), (q(50, 1.5), .94), (q(51), .20), (q(55), .30), (q(69), .30), (q(73), .50), (q(76, 1), .30),
       (q(77, .5), .60), (q(79), .92), (q(85), .92), (q(87.5), .38), (q(93), .40), (q(98), .88), (q(101), .94), (q(114, 1.9), .94), (q(115), .78), (q(118, 1.5), 1.0), (238, 1.0)]
tempos = [(0, 120), (q(15), 120), (q(17), 117), (q(25), 119), (q(34, 1), 117), (q(35), 121), (q(49), 121), (q(50, 1.5), 116), (q(51), 112), (q(55), 110), (q(61), 111), (q(62, 1.5), 107), (q(63), 110), (q(74), 110), (q(76, 1), 105), (q(77), 109),
          (q(79), 113), (q(86, 1), 111), (q(87), 108), (q(93), 112), (q(100, .5), 116), (q(100, 1.5), 108), (q(101), 121), (q(114), 122), (q(115), 126), (q(117), 124), (q(118, 1), 114), (q(119), 112), (238, 108)]
entries = [(q(5), 'tp', 2), (q(9), 'vln1', 1), (q(13), 'tb', 2), (q(17), 'vln1', 3), (q(17), 'cl', 1), (q(21), 'fl', 2), (q(21), 'bn', 1), (q(25), 'tp', 3), (q(25), 'tb', 2), (q(27, .25), 'vln1', 2), (q(27, .25), 'fl', 2), (q(29), 'tp', 2), (q(31), 'vc', 2),
           (q(35), 'tp', 3), (q(35), 'timp', 2), (q(43), 'vln1', 1), (q(47), 'tb', 2), (q(51), 'vla', 2), (q(51), 'cb', 2), (q(55), 'vln1', 3), (q(55), 'vc', 2), (q(63), 'tp', 3), (q(71, .5), 'cl', 2), (q(71, .5), 'fl', 2), (q(74, .5), 'vc', 1), (q(74, .5), 'bn', 1),
           (q(77, .5), 'fl', 1), (q(79), 'tp', 3), (q(79), 'tb', 2), (q(87), 'vln1', 2), (q(87), 'fl', 1), (q(91), 'hn', 1), (q(95), 'tb', 1), (q(97, .5), 'fl', 2), (q(98, .5), 'tp', 2), (q(101), 'tp', 3), (q(101), 'timp', 2), (q(105), 'vln1', 1), 
           (q(113), 'tb', 2), (q(115), 'vc', 1), (q(117), 'tp', 2), (q(117), 'timp', 2)]
o = Out(bar=2, beat=1, swells=swells, dyn=dyn)
for (sec, inst), ns in P.items():
    ns = grace_before(ns, .09)
    for n in ns:
        n.v = max(.06, interp(dyn, n.t) + n.v); finish(n, stac=.55, det=.88)
    if sec != 'perc': ns = fit(ns, *RANGE[sec])
    o.add(sec, ns, inst)
D = o.build(dict(id='carmen', title='Carmen Prelüdü', composer='Georges Bizet', work='Carmen, 1. perde prelüdü (Allegro giocoso)', year=1875, license='CC-BY-SA-4.0', source='https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=635',
                 credit="Mutopia Project 2005/11/22-635 (piyano metninin dizgisi: Alex O'S), CC BY-SA. Orkestra düzeni ZEMBEREK için yapıldı; bu veri de CC BY-SA 4.0."),
            238, tempos, entries, swells, [], [q(50, 1.5), q(119, 1.7)], [(0, 'Meydana giriş'), (q(17), 'Fısıldaşan kalabalık'), (q(35), 'Boğalar geliyor'), (q(51), 'Toreador'), (q(79), 'Bütün meydan söylüyor'), (q(101), 'Taç yaprakları')], dyn, [[0, 2, 1]])
if __name__ == '__main__':
    for s, a, b in (('vln1', 0, 4), ('vln1', 108, 120), ('tp', 124, 132), ('vln1', 156, 164)): print(s, [(x[0], x[1], nm(x[2]), x[3], x[4]) for x in at(D, s, a, b)])
