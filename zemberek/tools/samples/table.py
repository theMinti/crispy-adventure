# Hangi VSCO-2 CE dosyaları hangi bankaya girer. Dosya adlarında C3 = orta do (60): tüm bölümlerde perde ölçümüyle doğrulandı (analyze.py).
import os, re
ROOT = os.environ.get('VSCO', '/home/user/sgossner/vsco-2-ce')
PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def midi(n, c0):
    m = re.match(r'([A-G])(#?)(\d)$', n); return PC[m[1]] + (1 if m[2] else 0) + 12 * (int(m[3])) + c0
# (banka, artikülasyon, klasör, desen; gruplar: nota, katman, rr), katman adı -> 0..2, c0 = "C0" midi numarası
N = r'([A-G]#?\d)'
SRC = [
 ('vln','sus','Strings/Violin Section/susVib', N+r'_v(\d)()', {'1':0,'2':1}, 24),
 ('vln','stac','Strings/Violin Section/Spic', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('vln','pizz','Strings/Violin Section/Pizz', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('vln','trem','Strings/Violin Section/Trem', N+r'_v(\d)()', {'1':0,'2':1}, 24),
 ('svl','sus','Strings/Solo Violin/Arco Vib', N+r'_([fp])()', {'p':0,'f':1}, 12),
 ('svl','stac','Strings/Solo Violin/spic', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('svl','trem','Strings/Solo Violin/Trem', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('vla','sus','Strings/Viola Section/susvib', N+r'_v(\d)()_1', {'1':0,'2':1}, 24),
 ('vla','stac','Strings/Viola Section/spic', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('vla','pizz','Strings/Viola Section/pizz', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('vla','trem','Strings/Viola Section/trem', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('vc','sus','Strings/Cello Section/susvib', N+r'_v(\d)()_1', {'1':0,'3':1}, 24),
 ('vc','stac','Strings/Cello Section/spic', N+r'_v(\d)_RR(\d)', {'1':0,'2':1}, 24),
 ('vc','pizz','Strings/Cello Section/pizzT', N+r'_v(\d)_RR(\d)', {'1':0,'2':1}, 24),
 ('vc','trem','Strings/Cello Section/trem', N+r'_v(\d)()_1', {'1':0,'2':1}, 24),
 ('cb','sus','Strings/Solo Contrabass/SusNV', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('cb','stac','Strings/Solo Contrabass/Spic', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('cb','pizz','Strings/Solo Contrabass/Pizz', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('cb','trem','Strings/Solo Contrabass/Trem', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('fl','sus','Woodwinds/Flute/susNV', N+r'_v(\d)()_1', {'1':0,'3':1,'2':1}, 24),
 ('fl','vib','Woodwinds/Flute/susvib', N+r'_v(\d)()_1', {'1':0}, 24),
 ('fl','stac','Woodwinds/Flute/stac', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('picc','sus','Woodwinds/Piccolo/Sus', N+r'_()()sustain1', {'':0}, 24),
 ('picc','stac','Woodwinds/Piccolo/Stac', N+r'_()()staccato1', {'':0}, 24),
 ('ob','sus','Woodwinds/Oboe/Vib', N+r'_v(\d)()', {'1':0,'3':1}, 24),
 ('ob','stac','Woodwinds/Oboe/Stacc', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('cl','sus','Woodwinds/Clarinet/susLong', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('cl','stac','Woodwinds/Clarinet/stac', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('bn','sus','Woodwinds/Bassoon/sus', N+r'_v(\d)()_1', {'1':0,'2':1}, 24),
 ('bn','stac','Woodwinds/Bassoon/stac', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('hn','sus','Brass/F Horn/sus', N+r'_v(\d)()_1', {'1':0,'2':1,'3':2}, 24),
 ('hn','stac','Brass/F Horn/stac', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('tp','sus','Brass/Trumpet/sus', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('tp','stac','Brass/Trumpet/stac', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('tb','sus','Brass/Tenor Trombone/sus', N+r'_v(\d)()_1', {'1':0,'2':1,'3':2}, 24),
 ('tb','stac','Brass/Tenor Trombone/stac', N+r'_v(\d)_rr(\d)', {'1':0,'4':1}, 24),
 ('tu','sus','Brass/Tuba/sus', N+r'_v(\d)_rr(\d)', {'1':0,'3':1}, 24),
 ('tu','stac','Brass/Tuba/stac', N+r'_v(\d)_rr(\d)', {'1':0,'2':1}, 24),
 ('harp','pizz','Strings/Harp', N+r'_(mf|f|mp)()', {'mf':0,'f':0,'mp':0}, 12),
 ('glock','pizz','Percussion/Glock', r'medium_'+N+r'()()', {'':0}, 24),
 ('timp','stac','Percussion/Timpani', r'(Timpani\d)_Hit_v(\d)_rr(\d)', {'1':0,'3':1,'4':2}, 0),
 ('timp','trem','Percussion/Timpani/Rolls', r'(Timpani\d)_Roll_v(\d)_rr(\d)', {'3':0,'5':1,'4':1}, 0),
]
def files():
    for bank, art, d, pat, lay, c0 in SRC:
        for f in sorted(os.listdir(os.path.join(ROOT, d))):
            m = re.search(pat, f)
            if not f.endswith('.wav') or not m or m[2] not in lay: continue
            yield dict(bank=bank, art=art, path=os.path.join(d, f), nominal=None if m[1].startswith('T') else midi(m[1], c0), tag=m[1], layer=lay[m[2]], rr=int(m[3] or 1) - 1)
