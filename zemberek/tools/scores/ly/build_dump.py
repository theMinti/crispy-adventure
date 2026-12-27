#!/usr/bin/env python3
"""LilyPond kaynaklarını hazırlar ve olay dökümü (TSV) üretir. Özgün betik.
Kullanım: python build_dump.py <parça> [iş klasörü]
Kaynak: mutopiaproject deposu (MUTOPIA ortam değişkeni ya da varsayılan yol).
"""
import os, re, subprocess, sys
from pathlib import Path
import lilypond

HERE = Path(__file__).resolve().parent
MUT = Path(os.environ.get('MUTOPIA', '/home/user/mutopiaproject/mutopiaproject/ftp'))
WORK = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/claude-0/s/449904809500/scratchpad/ly/build')
LP = Path(lilypond.executable())


def strip_blocks(s, names=('book', 'score')):
    """üst düzey \\book{...} / \\score{...} bloklarını at"""
    for n in names:
        while True:
            m = re.search(r'\\' + n + r'\s*\{', s)
            if not m:
                break
            i, d = m.end(), 1
            while d:
                c = s[i]
                if c == '%':
                    i = s.index('\n', i)
                elif c == '"':
                    i = s.index('"', i + 1)
                elif c == '{':
                    d += 1
                elif c == '}':
                    d -= 1
                i += 1
            s = s[:m.start()] + s[i:]
    return s


def staff(i, v):
    return f'\\new Staff = "{i}" \\{v}\n'


def mozart():
    d = MUT / 'MozartWA/KV525/eine-kleine-nachtmusik-mvt1/eine-kleine-nachtmusik-mvt1-lys'
    out = r'''
ifemidi = #(define-music-function (a b) (ly:music? ly:music?) b)
'''
    for f in ('violin1', 'violin2', 'viola', 'cello'):
        s = strip_blocks((d / f'{f}.ly').read_text())
        s = re.sub(r'\\version.*|\\include.*|.*(markFormatter|expand-limit).*', '', s)
        out += s.replace(r'\endcresc', r'\!')
    return out, ''.join([staff('vln1', 'violinOne'), staff('vln2', 'violinTwo'), staff('vla', 'viola'), staff('vc', 'cello')])


def dvorak():
    d = MUT / 'DvorakA/O95/Sym9/Sym9-lys'
    out = r'''
\include "english.ly"
nothing = \tag #'x {}
cueWhile = #(define-music-function (a b c m) (string? string? ly:dir? ly:music?) m)
trCueWhile = #(define-music-function (a b c p m) (string? string? ly:dir? ly:music? ly:music?) m)
ub = \upbow
db = \downbow
arco = -\markup "arco"
pizz = -\markup "pizz"
div = -\markup "div"
stopSlurSpan = {}
scoreDynamicsOff = {}
partPageBreak = {}
scoreBreak = {}
inE = {} inC = {} inF = {} inB = {} inA = {} inEf = {}
''' + '\n'.join(f'{n} = #(make-dynamic-script "{n}")' for n in ('ffz', 'fpp', 'fzp', 'puf')) + '\n'
    hdr = (d / 'header.ily').read_text()
    out += '\n'.join(re.findall(r'^\w+ = \d+$', hdr, re.M)) + '\n'
    for f in ('woods', 'brass', 'strings', 'percussion'):
        s = (d / f'{f}.notesF.ily').read_text()
        s = re.sub(r'\\version.*', '', s)
        if f == 'brass':
            s = re.sub(r'\ninE = <<.*?>>\n', '\n', s, flags=re.S)
        s = re.sub(r'conductormF = \\relative c \{.*?\n\}\n', '', s, flags=re.S)
        out += s
    st = [('fl.1', 'fluteImF'), ('fl.2', 'fluteIImF'), ('ob.1', 'oboeImF'), ('ob.2', 'oboeIImF'), ('cl.1', 'clarinetImF'),
          ('cl.2', 'clarinetIImF'), ('bn.1', 'bassoonImF'), ('bn.2', 'bassoonIImF'), ('hn.1', 'hornImF'), ('hn.2', 'hornIImF'),
          ('hn.3', 'hornIIImF'), ('hn.4', 'hornIVmF'), ('tp.1', 'trumpetImF'), ('tp.2', 'trumpetIImF'), ('tb.1', 'tromboneImF'),
          ('tb.2', 'tromboneIImF'), ('tb.3', 'bassTrombonemF'), ('timp', 'timpanimF'), ('vln1', 'violinImF'), ('vln2', 'violinIImF'),
          ('vla', 'violamF'), ('vc', 'cellomF'), ('cb', 'bassmF')]
    return out, "\\removeWithTag #'part << " + ''.join(staff(a, b) for a, b in st) + '\\new DrumStaff = "cym" \\cymbalmF >>'


def grieg():
    s = strip_blocks((MUT / 'GriegE/O46/Dans_l_antre_du_roi_de_la_montagne/Dans_l_antre_du_roi_de_la_montagne.ly').read_text(), ('score', 'header'))
    s = re.sub(r'\\version.*|\\include.*', '', s)
    return s, staff('r1', 'rightOne') + staff('r2', 'rightTwo') + staff('l', 'left')


def carmen():
    p = MUT / 'BizetG/prelude/prelude.ly'
    s = strip_blocks(p.read_text(errors='replace'), ('score', 'header'))
    s = re.sub(r'\\version.*', '', s)
    s = re.sub(r'\\tuplet(Down|Up|Neutral)|\\phrasingSlurUp|\\slur(Up|Down|Neutral)|\\dynamic(Up|Neutral)|\\stem(Up|Down|Neutral)', '', s)
    s = re.sub(r'[_^]\\markup\s*\{(?:[^{}]|\{[^{}]*\})*\}', '', s)
    s = re.sub(r'\\repeat "tremolo"', r'\\repeat tremolo', s)
    s = re.sub(r'pedal = \{.*?\n\}\n', '', s, flags=re.S)
    return s, staff('up', 'upper') + staff('lo', 'lower') + '\\new Staff = "dyn" \\new Voice \\dynamics\n'


def main(name):
    WORK.mkdir(parents=True, exist_ok=True)
    defs, staves = globals()[name]()
    ly = '\\version "2.25.12"\n\\include "dump.ily"\n' + defs + '\n\\score {\n\\foldTremolo \\unfoldRepeats #\'(percent) <<\n' + staves + '>>\n\\dumpMidi\n}\n'
    f = WORK / f'{name}.ly'
    f.write_text(ly)
    # eski sözdizimi: yalnız gerekli kurallar için convert-ly
    src_v = {'mozart': '2.10.0', 'dvorak': '2.14.0', 'grieg': '2.16.1', 'carmen': '2.4.6'}[name]
    r = subprocess.run([str(LP.parent / 'convert-ly'), '-f', src_v, '-t', '2.24.0', '-e', '-n', str(f)], capture_output=True, text=True)
    if r.returncode:
        print(r.stderr[-1500:])
    env = dict(os.environ, ZDUMP=str(WORK / f'{name}.tsv'))
    r = subprocess.run([str(LP), '-I', str(HERE), '-o', str(WORK / name), str(f)], capture_output=True, text=True, env=env, cwd=WORK)
    print(r.stderr[-6000:])


main(sys.argv[1])
