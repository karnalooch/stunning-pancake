import sys
from pathlib import Path
from PIL import Image, ImageChops
a,b=Path(sys.argv[1]),Path(sys.argv[2])
for f in sorted(a.glob('*.png')):
    g=b/f.name
    if not g.exists(): print('MISSING',f.name); continue
    x,y=Image.open(f).convert('RGB'),Image.open(g).convert('RGB')
    if x.size!=y.size: print('SIZE',f.name,x.size,y.size); continue
    d=ImageChops.difference(x,y); bb=d.getbbox()
    n=sum(1 for p in d.getdata() if p!=(0,0,0)) if bb else 0
    print('SAME' if not bb else 'DIFF', f.name, n, bb)
