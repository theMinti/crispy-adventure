#!/usr/bin/env python3
"""K. 525/I: sergi (ölçü 1-55) + yeniden sergideki son V ölçüsü ve koda (toplam 62 ölçü). Özgün betik."""
from lylib import *

S = parse('mozart')
END = max(n.t + n.d for n in S['vln1'].notes); END = F(-(-END // 4) * 4)
CODA = END - 28                       # koda (6 ölçü) + öncesindeki V ölçüsü
B = lambda n: (n - 1) * 4             # 1'den sayılan ölçü → q
def tmap(t):
    if t < 220: return t
    if t >= CODA: return t - CODA + 220
    return None

swells = [(62, 68, .36, .22), (76, 84, .30, .80), (118, 124, .34, .20), (145, 152, .26, .48), (177, 184, .26, .48), (200, 210, .58, .90), (219, 224, .30, .82)]
dyn = [(0, .76), (39, .76), (40, .30), (62, .36), (68, .22), (68, .42), (76, .30), (84, .80), (107, .80), (108, .30), (118, .34), (124, .20), (126, .28), (145, .26), (152, .48),
       (152, .72), (169, .70), (169.5, .30), (177, .26), (184, .48), (184, .72), (200, .58), (210, .90), (211, .85), (212, .32), (219, .30), (224, .82), (242, .86), (248, .92)]
tempos = [(0, 134), (38, 134), (40, 130), (66, 129), (76, 132), (84, 136), (104, 136), (107, 130), (108, 126), (122, 125), (126, 128), (136, 130), (152, 133), (168, 133), (170, 129),
          (184, 133), (200, 135), (210, 135), (212, 128), (217, 124), (220, 124), (224, 135), (241, 136), (245, 126), (247, 116), (248, 116)]

o = Out(bar=4, beat=1, swells=swells, dyn=dyn)
off = dict(vln1=.05, vln2=-.04, vla=-.05, vc=0)
for st, s in S.items():
    ns = []
    for n in s.notes:
        t = tmap(n.t)
        if t is None: continue
        # kaynaktaki relative oktav kayması: kodada 1. keman bir oktav tiz yazılmış (çalınamaz üç sesli akorlar, D7); alta alınır
        if st == 'vln1' and t >= 220: n = replace(n, m=n.m - 12)
        n = replace(n, t=t); ns.append(n)
    out = []
    for n in ns:
        if len(n.grace) == 1 and n.d == F(1, 2):            # klasik appoggiatura: vuruşta, onaltılık eşit
            out.append(replace(n, d=F(1, 4), m=n.grace[0], grace=(), slur=True, acc=.25)); out.append(replace(n, t=n.t + F(1, 4), d=F(1, 4), grace=()))
        else: out.append(n)
    out = grace_before(out, .17)
    ex = []
    for n in out: ex += expand_trem(n, .24)
    for n in ex:
        lv = interp(dyn, n.t) + off[st]
        if st in ('vln2', 'vla', 'vc') and 16 <= n.t < 32: lv -= .13       # roket eşliği temanın altında kalsın
        n.v = max(.08, lv)
        if n.d <= F(1, 2) and not n.slur and n.art == 0 and not n.marks: n.art = 1 if n.d == F(1, 2) else 0
        for a in (68, 72):                                  # sf-p: ölçü 18 ve 19
            if n.t == a: n.acc = .9
        # tema: kısa ve canlı
        finish(n, stac=.55, det=.88)
        if n.t < 16 and n.d >= F(4, 5): n.acc = max(n.acc, .3)
    if st in ('vln1', 'vln2'):
        ex = [n for n in ex if n.m >= 55]
    o.add(st, ex)
    if st == 'vc':
        o.add('cb', [replace(n, m=n.m - 12 if n.m - 12 >= 28 else n.m, v=max(.08, n.v - .05)) for n in ex])

entries = [(16, 'vln1', 2), (32, 'vc', 1), (40, 'vln1', 3), (44, 'vc', 2), (44, 'vla', 2), (56, 'vln1', 2), (60, 'vc', 2), (60, 'vla', 1), (68, 'vc', 2), (68, 'vla', 1), (84, 'vln1', 2), (92, 'vla', 2),
           (92, 'vc', 1), (108, 'vln1', 3), (111, 'vc', 2), (111, 'vla', 1), (124, 'vln2', 2), (137.5, 'vln1', 2), (152.5, 'vc', 3), (152.5, 'vla', 2), (154, 'vln1', 1), (169.5, 'vln1', 2), (184.5, 'vc', 3),
           (184.5, 'vla', 2), (200, 'vln1', 2), (200, 'vln2', 2), (200, 'vc', 1), (212, 'vln1', 2), (212, 'vc', 1), (224, 'vln1', 3), (224, 'vc', 2)]
D = o.build(dict(id='mozart', title='Küçük Bir Gece Müziği', composer='Wolfgang Amadeus Mozart', work='Eine kleine Nachtmusik, K. 525, I. Allegro', year=1787,
                 license='CC0-1.0', source='https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=900', credit='Mutopia Project 2007/01/01-900 (LilyPond dizgisi: anonim). Sergi + koda olarak kısaltıldı.'),
            248, tempos, entries, swells, [], [107, 211, 247], [(0, 'Bahçeden çağrı'), (40, 'Fısıltı'), (76, 'Yükselen roket'), (108, 'Zarif ikinci tema'), (200, 'Fenerler yanıyor'), (224, 'İyi geceler')], dyn, [[0, 4, 1]])
if __name__ == '__main__':
    print('toplam kaynak ölçü', END / 4)
    print([nm(x[2]) for x in at(D, 'vln1', 0, 16)][:22])
    for b in (9, 13, 18, 24, 26, 28, 43, 54, 55, 56, 57, 62): print(b, [(x[0], x[1], nm(x[2]), x[3], x[4]) for x in at(D, 'vln1', B(b), B(b + 1))][:14])
