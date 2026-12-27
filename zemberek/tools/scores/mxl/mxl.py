"""MusicXML (.mxl) okuyucu: orkestra partisyonunu gerçek (concert) sesli, bağları birleşmiş nota listesine çevirir. Özgün.

parse(path) -> Score(parts=[Part], bars=[(q0, len_q, ts)])
Bar dizini (idx) 1'den başlar ve dosyadaki <measure> sırasıdır.
"""
import zipfile, xml.etree.ElementTree as E
from dataclasses import dataclass, field
from fractions import Fraction as F

STEP = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)

@dataclass
class Note:
    q: F; d: F; m: int; bar: int
    voice: str = '1'
    stac: bool = False; accent: bool = False; tenuto: bool = False; slur: bool = False
    slur_end: bool = False; slur_start: bool = False
    trem: int = 0; trill: bool = False; pizz: bool = False; fermata: bool = False
    grace: list = field(default_factory=list)   # [midi,...] bu notadan önce
    tie_in: bool = False; tie_out: bool = False

@dataclass
class Part:
    id: str; name: str
    notes: list = field(default_factory=list)
    marks: list = field(default_factory=list)   # (q, tür, değer)

@dataclass
class Score:
    parts: list; bars: list

def _root(path):
    with zipfile.ZipFile(path) as z:
        n = next(n for n in z.namelist() if n.endswith('.xml') and not n.startswith('META'))
        return E.fromstring(z.read(n))

def parse(path):
    r = _root(path)
    names = {s.get('id'): (s.findtext('part-name') or '').strip() for s in r.iter('score-part')}
    parts, bars = [], []
    for p in r.findall('part'):
        P = Part(p.get('id'), names[p.get('id')])
        div, trans, pizz, ts = 1, 0, False, (4, 4)
        q0 = F(0); slurs = set(); trill_on = set()
        for i, m in enumerate(p.findall('measure'), 1):
            cur = F(0); mx = F(0); last = F(0); grace = []
            for e in m:
                t = e.tag
                if t == 'attributes':
                    if e.findtext('divisions'): div = int(e.findtext('divisions'))
                    if e.find('time') is not None: ts = (int(e.findtext('time/beats')), int(e.findtext('time/beat-type')))
                    if e.find('transpose') is not None:
                        trans = int(e.findtext('transpose/chromatic') or 0) + 12 * int(e.findtext('transpose/octave-change') or 0)
                elif t == 'backup': cur -= F(int(e.findtext('duration')), div)
                elif t == 'forward': cur += F(int(e.findtext('duration')), div); mx = max(mx, cur)
                elif t in ('direction', 'sound'):
                    off = F(int(e.findtext('offset') or 0), div)
                    q = q0 + cur + off
                    for dt in e.iter('direction-type'):
                        for x in dt:
                            if x.tag == 'dynamics':
                                for y in x: P.marks.append((q, 'dyn', y.tag if y.tag != 'other-dynamics' else (y.text or '').strip()))
                            elif x.tag == 'words':
                                w = (x.text or '').strip().lower()
                                if 'pizz' in w: pizz = True
                                elif 'arco' in w: pizz = False
                                if len(w) > 1: P.marks.append((q, 'word', w))
                            elif x.tag == 'wedge': P.marks.append((q, 'wedge', x.get('type')))
                            elif x.tag == 'dashes': P.marks.append((q, 'dashes', x.get('type')))
                elif t == 'note':
                    d = F(int(e.findtext('duration') or 0), div)
                    ch = e.find('chord') is not None
                    midi = None
                    if e.find('pitch') is not None:
                        midi = int(round(STEP[e.findtext('pitch/step')] + float(e.findtext('pitch/alter') or 0))) + 12 * (int(e.findtext('pitch/octave')) + 1) + trans
                    if e.find('unpitched') is not None: midi = 0
                    if e.find('grace') is not None:
                        if midi is not None: grace.append(midi)
                        continue
                    if e.find('cue') is not None:
                        if not ch: last = cur; cur += d
                        continue
                    st = last if ch else cur
                    if not ch: last = cur; cur += d; mx = max(mx, cur)
                    ferm = any(True for _ in e.iter('fermata'))
                    if ferm: P.marks.append((q0 + st, 'fermata', d))
                    if midi is None: continue
                    n = Note(q0 + st, d, midi, i, voice=e.findtext('voice') or '1', pizz=pizz, fermata=ferm)
                    n.grace, grace = grace, ([] if not ch else grace)
                    for no in e.findall('notations'):
                        for x in no:
                            if x.tag == 'slur':
                                k = x.get('number')
                                if x.get('type') == 'start': slurs.add(k); n.slur_start = True
                                elif x.get('type') == 'stop': slurs.discard(k); n.slur_end = True
                            elif x.tag == 'articulations':
                                for y in x:
                                    if y.tag in ('staccato', 'staccatissimo', 'spiccato'): n.stac = True
                                    elif y.tag in ('accent', 'strong-accent'): n.accent = True
                                    elif y.tag == 'tenuto': n.tenuto = True
                            elif x.tag == 'ornaments':
                                for y in x:
                                    if y.tag == 'tremolo': n.trem = int(y.text or 3)
                                    elif y.tag == 'trill-mark': n.trill = True
                                    elif y.tag == 'wavy-line' and y.get('type') in ('start', 'continue', 'stop'): n.trill = True
                            elif x.tag == 'tied':
                                if x.get('type') == 'start': n.tie_out = True
                                elif x.get('type') == 'stop': n.tie_in = True
                    n.slur = bool(slurs) or n.slur_end or n.slur_start
                    for x in e.findall('tie'):
                        if x.get('type') == 'start': n.tie_out = True
                        else: n.tie_in = True
                    P.notes.append(n)
            blen = mx if mx > 0 else F(ts[0] * 4, ts[1])
            if len(bars) < i: bars.append((q0, blen, ts))
            else: blen = bars[i - 1][1]
            q0 += blen
        parts.append(P)
    return Score(parts, bars)

def merge_ties(notes):
    """aynı perdeli bağlı notaları tek notada birleştirir"""
    out, open_ = [], {}
    for n in sorted(notes, key=lambda n: (n.q, n.m)):
        k = open_.get(n.m)
        if n.tie_in and k and k.q + k.d == n.q:
            k.d += n.d; k.fermata |= n.fermata; k.trem = max(k.trem, n.trem); k.trill |= n.trill
            k.slur_end |= n.slur_end
            if not n.tie_out: del open_[n.m]
            continue
        out.append(n)
        if n.tie_out: open_[n.m] = n
        else: open_.pop(n.m, None)
    return out
