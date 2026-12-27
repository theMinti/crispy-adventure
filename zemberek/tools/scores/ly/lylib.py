"""LilyPond olay dökümünden (dump.ily) PieceData üretimi için ortak kitaplık. Özgün."""
import json, os, re
from collections import defaultdict
from dataclasses import dataclass, field, replace
from fractions import Fraction as F
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
WORK = Path(os.environ.get('LYWORK', '/tmp/claude-0/s/449904809500/scratchpad/ly/build'))
LEVEL = dict(ppp=.06, pp=.13, p=.28, mp=.42, mf=.55, f=.75, puf=.84, ff=.92, fff=1.0, dim=.2)
RANGE = dict(vln1=(55, 103), vln2=(55, 100), vla=(48, 91), vc=(36, 84), cb=(28, 60), fl=(60, 98), ob=(58, 91), cl=(50, 94), bn=(34, 74),
             hn=(41, 77), tp=(54, 84), tb=(40, 72), tu=(28, 58), timp=(40, 57), piccolo=(74, 108))


@dataclass
class N:
    t: float; d: float; m: int
    art: int = 0            # sözleşme artikülasyonu
    v: float = -1           # düzey 0..1 (dyn ölçeği); -1: bölüm eğrisinden
    acc: float = 0          # ek vurgu (0..1)
    marks: frozenset = frozenset()
    slur: bool = False      # sonraki notaya bağlı (legato)
    staff: str = ''; voice: int = 0
    nom: float = 0          # yazılı nota değeri (üçleme çarpanı yok)
    grace: tuple = ()       # bu notadan önceki süs notaları
    pizz: bool = False
    fixed: bool = False     # süresine dokunma


class Staff:
    def __init__(s, name): s.name = name; s.notes = []; s.dyn = []; s.trills = []


def q(x): return F(x) * 4


def parse(name):
    """-> {staff: Staff}; zaman q (dörtlük), bağlar birleşik"""
    staves = {}
    rows = [l.rstrip('\n').split('\t') for l in open(WORK / f'{name}.tsv')]
    arts = defaultdict(set); slur_ev = defaultdict(list); text = defaultdict(list)
    for r in rows:
        st, v, t, g, k = r[:5]; key = (st, v, q(t), q(g))
        if k == 'art':
            arts[key].add(r[5])
            if r[5].startswith('txt:'): text[st].append((q(t), r[5][4:].strip().lower()))
        elif k == 'span':
            if r[5] == 'slur' or r[5] == 'phrase': slur_ev[(st, v)].append((q(t), q(g), int(r[6]), r[5]))
    graces = defaultdict(list); hair = defaultdict(list); trill = defaultdict(list)
    for r in rows:
        st, v, t, g, k = r[:5]; S = staves.setdefault(st, Staff(st)); T, G = q(t), q(g)
        if k == 'dyn': S.dyn.append((T, 'dyn', r[5]))
        elif k == 'span' and r[5] in ('cresc', 'decresc'): S.dyn.append((T, r[5], int(r[6])))
        elif k == 'span' and r[5] == 'trill': trill[st].append((T, int(r[6])))
        elif k == 'note':
            m = int(round(float(F(r[5])))) if '/' in r[5] else int(float(r[5]))
            mk = frozenset(a for a in (r[8].split('|') if len(r) > 8 else []) if a) | frozenset(arts[(st, v, T, G)])
            if G < 0: graces[(st, v, T)].append((G, m)); continue
            S.notes.append(N(T, q(r[6]), m, marks=mk, staff=st, voice=int(v), nom=q(r[7])))
    for (st, v, T), gs in graces.items():
        c = [n for n in staves[st].notes if n.voice == int(v) and n.t == T] or [n for n in staves[st].notes if n.t == T]
        if c:
            top = max(c, key=lambda n: n.m); top.grace = tuple(m for _, m in sorted(gs, key=lambda x: x[0]))
    # legato: slur içinde (bitiş notası hariç)
    for (st, v), ev in slur_ev.items():
        for kind in ('slur', 'phrase'):
            e2 = sorted({(t, d) for t, g, d, k in ev if k == kind}, key=lambda x: (x[0], -x[1]))
            on = None
            for t, d in e2:
                if d == -1: on = t if on is None else on
                elif on is not None:
                    for n in staves[st].notes:
                        if n.voice == int(v) and on <= n.t < t: n.slur = True
                    on = None
    for st, tx in text.items():
        pz = [(t, x.startswith('pizz')) for t, x in sorted(tx) if x.startswith(('pizz', 'arco'))]
        for n in staves[st].notes:                     # pizz./arco bütün dizek için geçerli
            for t, p in pz:
                if n.t >= t: n.pizz = p
    for st, S in staves.items():
        S.dyn.sort(key=lambda x: (x[0], x[1] != 'dyn'))
        ev = sorted(set(trill[st])); on = None
        for t, d in ev:
            if d == -1: on = t
            elif on is not None: S.trills.append((on, t)); on = None
        S.notes = merge_ties(S.notes)
    return staves


def merge_ties(ns):
    ns = sorted(ns, key=lambda n: (n.t, n.m)); idx = defaultdict(list); out = []; dead = set()
    for n in ns: idx[(n.t, n.m)].append(n)
    for n in ns:
        if id(n) in dead: continue
        cur = n
        while 'tie' in cur.marks:
            nx = [x for x in idx.get((cur.t + cur.d, n.m), []) if id(x) not in dead and x is not n]
            if not nx: break
            cur = nx[0]; dead.add(id(cur))
            if cur.slur: n.slur = True
        if cur is not n: n.d = cur.t + cur.d - n.t; n.slur = cur.slur
        out.append(n)
    return out


def dyn_curve(ev, init=.75, step=.2):
    """dinamik olayları → [(q, düzey)] kırık doğru ve vurgu listesi"""
    pts = [(F(0), init)]; acc = {}; lv = init; i = 0; op = None
    def close(t, target=None):
        nonlocal lv, op
        t0, v0, sg = op; op = None
        lv = target if target is not None else max(.06, min(1, v0 + sg * step))
        pts.append((t0, v0)); pts.append((max(t, t0 + F(1, 8)), lv))
    for t, k, x in ev:
        if k == 'dyn':
            if x in ('sf', 'fz', 'sfz', 'ffz', 'fp', 'fpp', 'fzp'):
                acc[t] = 1.0 if x in ('ffz', 'sfz') else .8
                if x in ('fp', 'fzp', 'fpp'):
                    lv = LEVEL['pp' if x == 'fpp' else 'p']; pts.append((t, lv))
                continue
            L = LEVEL.get(x)
            if L is None: continue
            if op:
                close(t, L)
            else: pts.append((t, lv)); lv = L; pts.append((t, lv))
        elif x == -1:
            if op: close(t)
            op = (t, lv, 1 if k == 'cresc' else -1)
        elif op:
            nxt = next((LEVEL[y] for u, kk, y in ev if kk == 'dyn' and t <= u <= t + 1 and y in LEVEL), None)
            if nxt is not None and (nxt - op[1]) * op[2] > 0: close(t, nxt)
            else: close(t)
    if op: close(op[0] + 4)
    return pts, acc


def interp(pts, t):
    v = pts[0][1]
    for i in range(len(pts) - 1):
        (a, x), (b, y) = pts[i], pts[i + 1]
        if t >= b: v = y; continue
        if t >= a: return float(x + (y - x) * (t - a) / (b - a)) if b > a else y
        break
    return float(v)


def expand_trem(n, thr):
    """:16 vb. kısaltmaları ya tek tek notalara açar ya da art 3 yapar. thr: açılacak en küçük vuruş süresi (q)"""
    tr = [m for m in n.marks if m.startswith('trem')]
    if not tr: return [n]
    k = int(tr[0][4:] or 0)
    if k <= 4: return [n]
    cnt = max(1, round(float(n.nom) / (4 / k))); sd = n.d / cnt
    if cnt > 1 and sd >= thr:
        mk = n.marks - {tr[0]}
        return [replace(n, t=n.t + i * sd, d=sd, marks=mk if i == 0 else mk - {'art:accent', 'art:marcato'}, art=1, grace=n.grace if i == 0 else ()) for i in range(cnt)]
    return [replace(n, art=3)]


def trill_notes(n, up, sub, end_turn=None, q0=None):
    """tril → almaşık notalar (sub: her notanın q süresi)"""
    k = max(3, int(round(float(n.d) / sub)))
    if k % 2 == 0: k += 1
    s = n.d / k if isinstance(n.d, F) else n.d / k
    return [replace(n, t=n.t + i * s, d=s, m=n.m if i % 2 == 0 else n.m + up, marks=frozenset(), slur=i < k - 1 or n.slur, acc=n.acc if i == 0 else 0, grace=n.grace if i == 0 else (), art=0) for i in range(k)]


class Out:
    """bölüm bazlı nota toplayıcı + PieceData yazıcı"""
    def __init__(s, bar=4, beat=1, swells=(), dyn=None):
        s.parts = defaultdict(list); s.bar = bar; s.beat = beat; s.swells = list(swells); s.dyn = dyn

    def add(s, section, notes, inst=None): s.parts[(section, inst)].extend(notes)

    def velocity(s, n, mus):
        lv = n.v if n.v >= 0 else interp(s.dyn, n.t)
        for a, b, v0, v1 in s.swells:
            if a <= n.t < b:
                base = v0 + (v1 - v0) * (float(n.t) - a) / (b - a); g = interp(s.dyn, n.t) if s.dyn else base
                lv = base + (lv - g) * .5
        pos = float(n.t - s.q0) % s.bar
        a = 0
        if abs(pos) < .01: a = 5
        elif abs(pos - s.bar / 2) < .01: a = 3
        elif abs(pos / s.beat - round(pos / s.beat)) < .01: a = 1
        elif abs(pos / s.beat * 2 - round(pos / s.beat * 2)) < .01: a = -2
        else: a = -5
        h = (int(float(n.t) * 96) * 7919 + n.m * 131) % 5 - 2     # belirlenimci küçük insan payı
        return int(max(8, min(127, round(26 + 88 * max(0, min(1.05, lv)) + a * (.6 + lv * .5) + 14 * n.acc + h * .6))))

    q0 = 0

    def build(s, meta, length, tempos, entries, swells, holds, cuts, marks, dyn, meters, path=None):
        order = 'vln1 vln2 vla vc cb fl ob cl bn hn tp tb tu timp perc harp'.split()
        parts = []; warn = []
        for (sec, inst) in sorted(s.parts, key=lambda k: (order.index(k[0]), k[1] or '')):
            ns = sorted(s.parts[(sec, inst)], key=lambda n: (n.t, n.m, -n.d)); seen = {}; keep = []
            for n in ns:
                if n.t < 0 or n.t >= length or n.d <= 0: continue
                k = (round(float(n.t), 3), n.m)
                if k in seen:                          # ünison: tek nota
                    o = seen[k]; o.d = max(o.d, n.d); o.v = max(o.v, n.v); o.acc = max(o.acc, n.acc); continue
                n = replace(n); seen[k] = n; keep.append(n)
            # aynı ses perdesi üst üste binmesin
            last = {}
            for n in keep:
                o = last.get(n.m)
                if o and o.t + o.d > n.t - F(1, 100): o.d = max(F(1, 25), n.t - o.t - F(1, 50))
                last[n.m] = n
            lo, hi = RANGE.get(inst or sec, (0, 127)); arr = []
            for n in keep:
                if sec != 'perc' and not lo <= n.m <= hi: warn.append((sec, float(n.t), n.m))
                arr += [r3(n.t), r3(min(float(n.d), length - float(n.t))), int(n.m), s.velocity(n, None), int(n.art)]
            p = {'section': sec}
            if inst: p['inst'] = inst
            p['n'] = arr
            if arr: parts.append(p)
        if warn: print('ARALIK DIŞI', len(warn), warn[:12])
        D = dict(**meta, length=length, meters=meters, tempos=[[r3(a), round(b, 2)] for a, b in tempos], dyn=[[r3(a), round(b, 3)] for a, b in dyn],
                 entries=sorted([dict(q=r3(e[0]), section=e[1], w=e[2]) for e in entries], key=lambda e: e['q']),
                 swells=[dict(q0=r3(a), q1=r3(b), v0=round(c, 3), v1=round(d, 3)) for a, b, c, d in swells],
                 holds=[dict(q=r3(a), min=b, max=c) for a, b, c in holds], cuts=[r3(c) for c in cuts], marks=[dict(q=r3(a), name=b) for a, b in marks], parts=parts)
        path = path or ROOT / 'public/pieces' / f"{meta['id']}.json"
        path.write_text(json.dumps(D, ensure_ascii=False, separators=(',', ':')))
        report(D, path)
        return D


def r3(x):
    x = round(float(x), 3); return int(x) if x == int(x) else x


def tsec(tempos, a, b, step=.05):
    s = 0; x = a
    while x < b: s += 60 * step / interp(tempos, x + step / 2); x += step
    return s


def finish(n, stac=.5, leg=1.02, det=.9, min_slur=0):
    """yazılı değer → çalınan süre ve artikülasyon"""
    mk = n.marks
    if n.fixed: return n
    acc = 'art:accent' in mk or 'art:marcato' in mk
    if n.pizz: n.art = 2; n.d = min(n.d, F(1)); n.acc = max(n.acc, .5 if acc else 0); return n
    if n.art == 3: n.acc = max(n.acc, .5 if acc else 0); return n
    if 'art:staccatissimo' in mk: n.art = 1; n.d = n.d * F(4, 10)
    elif 'art:staccato' in mk: n.art = 4 if acc else 1; n.d = n.d * F(stac).limit_denominator(100)
    elif acc: n.art = 4; n.d = n.d * F(det).limit_denominator(100) if not n.slur else n.d
    elif n.slur: n.d = n.d * F(leg).limit_denominator(100)
    elif n.art == 1: n.d = n.d * F(7, 10)
    elif 'art:tenuto' in mk: n.d = n.d * F(97, 100)
    else: n.d = n.d * F(det).limit_denominator(100)
    if acc: n.acc = max(n.acc, .6)
    return n


def grace_before(ns, gd):
    """kısa çarpmaları vuruştan önce yerleştirir, önceki notayı kısaltır"""
    out = []; 
    for n in ns:
        if n.grace:
            k = len(n.grace)
            for i, m in enumerate(n.grace):
                t = n.t - (k - i) * F(gd).limit_denominator(1000)
                if t < 0: t = n.t
                out.append(replace(n, t=t, d=F(gd).limit_denominator(1000), m=m, grace=(), marks=frozenset(), slur=True, art=0, acc=0, fixed=True))
            t0 = n.t - k * F(gd).limit_denominator(1000)
            for o in ns:
                if o.voice == n.voice and o.t < t0 < o.t + o.d and o.t + o.d <= n.t: o.d = t0 - o.t
        out.append(replace(n, grace=()))
    return out


def report(D, path):
    L = D['length']; T = D['tempos']; dur = tsec(T, 0, L)
    print(f"{D['id']}: {path.stat().st_size / 1024:.0f} KB, {L} q, {dur:.1f} sn, giriş {len(D['entries'])} ({dur / max(1, len(D['entries'])):.1f} sn'de bir), nüans {len(D['swells'])}, kesiş {len(D['cuts'])}")
    for s in D['swells']:
        d = tsec(T, s['q0'], s['q1'])
        if not 2 <= d <= 8.05: print('  nüans süresi', s, round(d, 2))
    on = defaultdict(list)
    for p in D['parts']:
        if p['section'] == 'perc': continue
        for i in range(0, len(p['n']), 5): on[p['section']].append((p['n'][i], p['n'][i] + p['n'][i + 1], p['n'][i + 2], p['n'][i + 3]))
    for e in D['entries']:       # girişte gerçekten nota var mı, öncesinde ne kadar sus var
        ns = [p['n'][i] for p in D['parts'] if p['section'] == e['section'] for i in range(0, len(p['n']), 5)]
        if not any(abs(x - e['q']) < .02 for x in ns): print('  GİRİŞTE NOTA YOK', e, min(ns, key=lambda x: abs(x - e['q'])))


def at(D, sec, a, b):
    P = next(p for p in D['parts'] if p['section'] == sec)['n']
    return [tuple(P[i:i + 5]) for i in range(0, len(P), 5) if a <= P[i] < b]


NAMES = 'C C# D Eb E F F# G G# A Bb B'.split()
def nm(m): return f'{NAMES[m % 12]}{m // 12 - 1}'
