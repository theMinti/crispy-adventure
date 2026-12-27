import json,sys,collections,glob
for f in sys.argv[1:] or sorted(glob.glob('public/pieces/*.json')):
    p=json.load(open(f)); print('==',f.split('/')[-1],p['length'],'q tempos',p['tempos'][:6],'meters',p['meters'][:3],'holds',p['holds'],'cuts',p['cuts'][:6]); print('  dyn',p['dyn'][:14]); print('  marks',[(m['q'],m['name']) for m in p['marks']])
    for a in p['parts']:
        n=a['n']; V=n[3::5]; M=n[2::5]; D=n[1::5]; print('  %-5s %-10s %4d nota midi %d-%d hız %d/%d/%d süre %.2f/%.2f art %s'%(a['section'],a.get('inst',''),len(V),min(M),max(M),min(V),sorted(V)[len(V)//2],max(V),min(D),max(D),dict(collections.Counter(n[4::5]))))
