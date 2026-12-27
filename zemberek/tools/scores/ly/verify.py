#!/usr/bin/env python3
"""Hızlı müzikal doğrulama: aynı anda çalan partilerde yarım ton/büyük yedili çakışması, parti sonları, çalan nota sayısı. Özgün."""
import json, sys
from collections import Counter, defaultdict
from lylib import ROOT, nm
for pid in sys.argv[1:]:
    D = json.load(open(ROOT / f'public/pieces/{pid}.json')); ev = []
    ends = {}
    for p in D['parts']:
        if p['section'] == 'perc': continue
        n = p['n']; ends[p['section']] = max(n[i] + n[i + 1] for i in range(0, len(n), 5))
        for i in range(0, len(n), 5): ev.append((n[i], n[i] + n[i + 1], n[i + 2], p['section'], n[i + 4]))
    print(pid, 'uzunluk', D['length'], 'son:', {k: round(v, 1) for k, v in ends.items()}, 'nota', len(ev))
    clash = Counter(); tot = 0; q = 0; bars = defaultdict(float); bl = D['meters'][0][1] * D['meters'][0][2]
    while q < D['length']:
        on = {(e[2], e[3]) for e in ev if e[0] <= q + .06 < e[1]}
        pcs = defaultdict(set)
        for m, s in on: pcs[m % 12].add(s)
        if on:
            tot += 1
            c = [(a, (a + 1) % 12) for a in pcs if (a + 1) % 12 in pcs]
            if c:
                clash['m2'] += 1; bars[int(q // bl) + 1] += .25
        q += .25
    worst = sorted(((v, b) for b, v in bars.items() if v >= bl * .7), reverse=True)[:16]
    print('  çakışmalı an oranı', round(clash['m2'] / tot, 3), 'en yoğun ölçüler', [(b, v) for v, b in worst])
    for p in D['parts']:
        n = p['n']; v = n[3::5]; print('  ', p['section'], p.get('inst', ''), len(v), 'nota', 'ses', nm(min(n[2::5])), nm(max(n[2::5])), 'hız', min(v), max(v), 'art', dict(Counter(n[4::5])))
