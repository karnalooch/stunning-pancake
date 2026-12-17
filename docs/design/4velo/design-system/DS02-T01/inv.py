import re,sys,os,json,collections
root=sys.argv[1]
files=[]
for d,_,fs in os.walk(root):
    for f in fs:
        if f.endswith(('.css','.html','.js')) and 'tests' not in d and 'node_modules' not in d: files.append(os.path.join(d,f))
hexre=re.compile(r'#[0-9a-fA-F]{3,8}\b')
def norm(h):
    h=h.lower()[1:]
    if len(h) in(3,4): h=''.join(c*2 for c in h)
    return '#'+h
cols=collections.defaultdict(collections.Counter)
props=collections.defaultdict(collections.Counter)
for p in sorted(files):
    rel=os.path.relpath(p,root)
    t=open(p,encoding='utf-8',errors='ignore').read()
    for m in hexre.finditer(t):
        # skip id selectors like #dashboard
        if not re.fullmatch(r'#[0-9a-fA-F]+',m.group()): continue
        prev=t[max(0,m.start()-1):m.start()]
        cols[norm(m.group())][rel]+=1
    if p.endswith('.css') or p.endswith('.html'):
        for k in ['font-size','border-radius','box-shadow','letter-spacing','line-height','gap','font-weight']:
            for m in re.finditer(k+r'\s*:\s*([^;}]+)',t): props[k][m.group(1).strip()]+=1
        for m in re.finditer(r'(?:repeating-)?linear-gradient\([^;}]*?\)(?=[;},\s])',t): props['gradient'][m.group(0)]+=1
base=collections.Counter({c:sum(v.values()) for c,v in cols.items()})
rgb=lambda h:tuple(int(h[i:i+2],16) for i in (1,3,5))
out={'files':len(files),'colors':{c:{'total':base[c],'files':dict(cols[c])} for c,_ in base.most_common()},'props':{k:dict(v.most_common()) for k,v in props.items()}}
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
print(len(files),'files',len(base),'distinct colors')
for c,n in base.most_common(): 
    six=c[:7]; print(c,n,len(cols[c]))
for k,v in props.items(): print(k,len(v),'distinct')
