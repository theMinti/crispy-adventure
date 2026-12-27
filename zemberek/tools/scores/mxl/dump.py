"""İnceleme: ölçü ölçü, parti parti nota dökümü.  python dump.py <mxl> <ölçü0> <ölçü1> [parti süzgeci]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mxl import parse
NN = ['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B']
nm = lambda m: f"{NN[m%12]}{m//12-1}"
s = parse(sys.argv[1]); a, b = int(sys.argv[2]), int(sys.argv[3]); flt = sys.argv[4].split(',') if len(sys.argv) > 4 else None
for p in s.parts:
    if flt and not any(p.name.startswith(f) for f in flt): continue
    rows = []
    for i in range(a, b + 1):
        q0 = s.bars[i-1][0]
        c = [f"{float(n.q-q0):g}:{nm(n.m)}/{float(n.d):.3g}" + ''.join(x for x, c in (("'", n.stac), ('>', n.accent), ('~', n.trem or n.trill), ('_', n.tie_out), ('^', n.fermata), ('p', n.pizz), ('g'+str(len(n.grace)), n.grace)) if c) for n in p.notes if n.bar == i]
        if c: rows.append(f"[{i}] " + ' '.join(c))
    if rows: print(p.name, '|', ' '.join(rows))
