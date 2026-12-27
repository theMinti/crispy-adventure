#!/usr/bin/env python3
"""Senfoni No. 9 / IV: ölçü 1-91 + koda 325-348 (91'in dominantından mi minöre). Orkestra partileri Keith OHara dizgisinden. Özgün betik."""
from lylib import *

S = parse('dvorak'); CUT, CODA = 364, 1296
q = lambda bar, x=0: (bar - 1) * 4 + x if bar <= 91 else CUT + (bar - 325) * 4 + x
swells = [(q(4, 2), q(6), .70, .95), (q(61), q(64), .88, .14), (q(70), q(72), .24, .42), (q(76), q(78), .36, .20), (q(85), q(89), .32, .74), (q(325), q(327), .20, .92)]
dyn = [(0, .86), (q(4, 2), .70), (q(6), .95), (q(9), .72), (q(10), .92), (q(26), .88), (q(34), .94), (q(44), .88), (q(61), .88), (q(64), .14), (q(66), .10), (q(68), .24), (q(70), .24), (q(72), .42), (q(72, 2), .28), (q(76), .36), (q(78), .20),
       (q(82), .26), (q(85), .32), (q(89), .74), (q(91), .76), (q(91, 4), .90), (q(325), .20), (q(327), .92), (q(331), 1.0), (q(347), 1.0), (q(348), .9), (q(348, 4), .3)]
dyn = [d for i, d in enumerate(dyn) if i == 0 or d[0] >= dyn[i - 1][0]]
tempos = [(0, 146), (q(5), 150), (q(10), 158), (q(17, 3), 156), (q(26), 157), (q(33, 3), 154), (q(34), 159), (q(44), 160), (q(60), 158), (q(64), 150), (q(66), 144), (q(68), 142), (q(83), 142), (q(88), 152), (q(91), 154), (q(91, 4), 150),
          (q(325), 154), (q(326, 2), 148), (q(327), 122), (q(330), 118), (q(330, 4), 114), (q(331), 154), (q(340), 158), (q(344), 158), (q(347), 146), (q(348), 126), (q(348, 4), 120)]
TR = {('vln1', 9): 1, ('fl.1', 9): 1, ('fl.2', 9): 1, ('fl.1', 91): 2, ('fl.2', 91): 2, ('cl.1', 91): 2}

o = Out(bar=4, beat=1, swells=[], dyn=dyn)
for st, s in S.items():
    sec = {'cym': 'perc'}.get(st, st.split('.')[0]); curve, acc = dyn_curve(s.dyn, init=.92); out = []
    for n in s.notes:
        if n.t < CUT: t = n.t; n = replace(n, d=min(n.d, CUT - n.t))
        elif n.t >= CODA: t = n.t - CODA + CUT
        else: continue
        v = interp(curve, n.t); n = replace(n, t=t, v=v, acc=.7 * acc.get(n.t, 0))
        if sec == 'tp': n.m += 12                       # kaynak MIDI'si trompeti bir oktav pes aktarıyor (mi trompet: büyük üçlü yukarı)
        if st == 'cl.1' and q(66) <= t < q(84): n.v = min(.56, max(n.v, .30) + .14)          # klarnet solosu önde, ama yıldızlı pp içinde
        if st == 'vc' and q(70) <= t < q(84): n.v += .06
        out.append(n)
    out = grace_before(out, .14); ex = []
    for n in out:
        bar = int(n.t // 4) + 1; k = TR.get((st, bar)) if n.t < CUT else None
        if k and n.d >= 2 and any(a <= n.t < b for a, b in (s.trills or [(q(bar), q(bar + 1))])): ex += [replace(x, v=n.v) for x in trill_notes(n, k, .167)]; continue
        thr = 9 if sec == 'timp' and any(m in ('trem16', 'trem32') for m in n.marks) else .24 if sec not in ('vln1', 'vln2', 'vla', 'vc', 'cb') or n.d <= F(1, 2) else .3
        ex += expand_trem(n, thr)
    for n in ex:
        for a, b, v0, v1 in swells:                      # nüans cümlelerinde herkes ortak eğriye yaklaşır
            if a <= n.t < b: g = v0 + (v1 - v0) * (float(n.t) - a) / (b - a); n.v = .7 * g + .3 * n.v
        if sec in ('tb', 'timp', 'tp', 'hn') and n.v > .85: n.v -= .04
        if sec == 'perc': n.m = 49; n.v = .62; n.fixed = True; n.art = 0
        n = finish(n, stac=.55, det=.92)
        lo, hi = RANGE.get(sec, (0, 127))
        while n.m < lo: n.m += 12
        while n.m > hi: n.m -= 12
    o.add(sec, ex, 'cymbal' if sec == 'perc' else None)

entries = [(q(8, 1), 'fl', 2), (q(9), 'timp', 2), (q(10), 'tp', 3), (q(10), 'hn', 3), (q(18), 'tp', 2), (q(18), 'hn', 2), (q(26), 'vln1', 3), (q(33, 3), 'fl', 2), (q(34), 'tb', 1), (q(44), 'vln1', 2), (q(50), 'fl', 2), (q(54), 'vln1', 2),
           (q(60), 'tb', 1), (q(64, 2), 'perc', 3), (q(65, .5), 'vc', 1), (q(66), 'cl', 3), (q(70, 3), 'vc', 2), (q(74, 3), 'vc', 2), (q(78, 1), 'vc', 1), (q(84), 'ob', 2), (q(84), 'vln1', 2), (q(88), 'bn', 1),
           (q(89), 'hn', 1), (q(91), 'timp', 2), (q(325), 'vln1', 2), (q(327), 'fl', 2), (q(327), 'vln1', 1), (q(329), 'hn', 3), (q(329), 'tp', 3), (q(329), 'tb', 2), (q(333), 'hn', 2), (q(333), 'tb', 2), (q(335), 'hn', 1), (q(340), 'vc', 2), (q(340), 'vla', 1)]
D = o.build(dict(id='dvorak', title='Yeni Dünyadan', composer='Antonín Dvořák', work='Senfoni No. 9, Op. 95, IV. Allegro con fuoco', year=1893, license='CC-BY-SA-4.0', source='https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1793',
                 credit='Mutopia Project 2011/10/03-1793 (dizgi: Keith OHara), CC BY-SA. Kısaltıldı: ölçü 1-91 ve 325-348; bu veri de CC BY-SA 4.0.'),
            CUT + 96, tempos, entries, swells, [(q(348, 2), 1.5, 5)], [q(344, 1), q(347, 1)],
            [(0, 'Raylar titriyor'), (q(10), 'Buharlı tren'), (q(44), 'Bozkırda dörtnala'), (q(64), 'Yıldızların altında'), (q(84), 'Tan ağarırken'), (q(325), 'Son istasyon')], dyn, [[0, 4, 1]])
if __name__ == '__main__':
    for s, a, b in (('tp', 36, 48), ('cl', 264, 276), ('perc', 0, 400)): print(s, [(x[0], x[1], nm(x[2]), x[3], x[4]) for x in at(D, s, a, b)][:14])
