"""DS02-T03: tokenise typography, spacing and radii 1:1 (plus colours in the e5-10/index.html <style>)."""
import re, sys, colorsys
from pathlib import Path
root=Path(sys.argv[1]); tok=root/'e5-10/shared/tokens.css'
css=sorted(p for d in ('e5-10','e5-operations','e5-program-bridge') for p in (root/d).rglob('*.css') if p!=tok and 'tests' not in p.parts)
inline=root/'e5-10/index.html'
base={}  # name -> value
def slug(v):
    s=v.strip().lower().replace('-','n').replace('.','p')
    s=re.sub(r'[^a-z0-9%]+','-',s).replace('%','pc').strip('-')
    return s
def bvar(prefix,v):
    n=f'--av-{prefix}-{slug(v)}'
    if n in base and base[n]!=v:
        i=2
        while f'{n}-{i}' in base and base[f'{n}-{i}']!=v: i+=1
        n=f'{n}-{i}'
    base[n]=v; return f'var({n})'
LEN=re.compile(r'(?<![\w.#-])(-?(?:\d+\.?\d*|\.\d+)(?:rem|px|em))(?![\w%])')
def lengths(prefix,v): return LEN.sub(lambda m:bvar(prefix,m.group(1)),v)
FAM=re.compile(r'IS(?:,sans-serif)?(?=\s*$)')
def whole(prefix):
    def f(v):
        imp=''
        m=re.match(r'(.*?)(\s*!important)\s*$',v,flags=re.S)
        if m: v,imp=m.group(1),m.group(2)
        lead=v[:len(v)-len(v.lstrip())]; trail=v[len(v.rstrip()):]
        core=v.strip()
        if not core or core.startswith('var(') or core in('inherit','normal','0','none'): return v+imp
        return lead+bvar(prefix,core)+trail+imp
    return f
def font_short(v):
    m=re.match(r'^(\s*)((?:bold|normal)\s+)?(\S+?)(?:/(\S+))?(\s+)(IS(?:,sans-serif)?)(\s*)$',v)
    if not m or v.strip()=='inherit': return v
    sp,w,size,lh,gap,fam,tr=m.groups()
    out=sp+(w or '')+(size if size.startswith('var(') else bvar('fs',size))
    if lh: out+='/'+bvar('lh',lh)
    return out+gap+bvar('family',fam)+tr
H={'font-size':whole('fs'),'line-height':whole('lh'),'letter-spacing':whole('ls'),
   'font-family':lambda v: v if v.strip().startswith('var(') else bvar('family',v.strip()) if v==v.strip() else v[:len(v)-len(v.lstrip())]+bvar('family',v.strip()),
   'border-radius':whole('radius'),'font':font_short}
SPACE=re.compile(r'^(margin|padding)(-(top|bottom|left|right|inline|block)(-(start|end))?)?$|^(row-|column-)?gap$')
DECL=re.compile(r'(?<=[{;])(\s*)([a-z-]+)(\s*:)([^;{}]+?)(?=\s*[;}])')
def process(t):
    masks=[]
    def mask(m): masks.append(m.group(0)); return f'\0{len(masks)-1}\0'
    t=re.sub(r'@font-face\s*\{[^}]*\}',mask,t)
    def decl(m):
        sp,prop,colon,val=m.groups()
        if prop in H: val=H[prop](val)
        elif SPACE.match(prop): val=lengths('space',val)
        elif prop.startswith('--nav-'): pass
        return sp+prop+colon+val
    t=DECL.sub(decl,t)
    return re.sub(r'\0(\d+)\0',lambda m:masks[int(m.group(1))],t)
for p in css:
    t=p.read_text(encoding='utf-8'); n=process(t)
    if n!=t: p.write_text(n,encoding='utf-8'); print('css',p.relative_to(root))
# inline <style> in e5-10/index.html: same plus colours
HEX=re.compile(r'(?<![\w-])#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])')
existing=dict(re.findall(r'(--av-[\w-]+):([^;]+);',tok.read_text(encoding='utf-8')))
bycolor={v.strip().lower():k for k,v in existing.items() if re.fullmatch(r'#[0-9a-fA-F]+',v.strip())}
def full(h):
    h=h.lower(); return ''.join(c*2 for c in h) if len(h) in(3,4) else h
def family(h):
    f=full(h); r,g,b=(int(f[i:i+2],16)/255 for i in (0,2,4))
    if len(f)==8 and f[6:]!='ff': return 'shade'
    hh,l,s=colorsys.rgb_to_hls(r,g,b); hue=hh*360
    if l>=.93: return 'ivory'
    if l>=.72: return 'sand' if s>.15 else 'stone'
    if s<.12 or l<.2: return 'graphite'
    if 180<=hue<=250: return 'blue'
    if 60<=hue<180: return 'olive'
    if hue<20 or hue>=340: return 'terra'
    return 'brown' if l<.5 else 'ochre'
newcol={}
def col(m):
    h='#'+m.group(1)
    k=bycolor.get(h.lower())
    if not k:
        k=f'--av-{family(m.group(1))}-{m.group(1).lower()}'; newcol[k]=h; bycolor[h.lower()]=k
    return f'var({k})'
html=inline.read_text(encoding='utf-8')
s,e=html.index('<style>')+7, html.index('</style>')
block=HEX.sub(col,process(html[s:e]))
inline.write_text(html[:s]+block+html[e:],encoding='utf-8')
# write BASE additions into tokens.css before "/* SEMANTIC */"
text=tok.read_text(encoding='utf-8')
groups=[('colours (inline intro style)',sorted(newcol.items(),key=lambda kv:kv[0]))]
for pre,label in [('family','font families'),('fs','font sizes'),('lh','line heights'),('ls','letter spacing'),('space','spacing'),('radius','radii')]:
    groups.append((label,sorted(((k,v) for k,v in base.items() if k.startswith(f'--av-{pre}-')),key=lambda kv:kv[0])))
add=''.join(f"  /* BASE · {label} */\n"+''.join(f"  {k}:{v};\n" for k,v in items) for label,items in groups if items)
text=text.replace("  /* SEMANTIC */",add+"  /* SEMANTIC */",1)
tok.write_text(text,encoding='utf-8')
print('base added',len(base)+len(newcol),{l:len(i) for l,i in groups})
