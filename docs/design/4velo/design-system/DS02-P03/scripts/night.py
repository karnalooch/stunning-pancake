import sys,os,json
from functools import partial
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright
class Q(SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
root=Path(sys.argv[1]); out=Path(sys.argv[2]); out.mkdir(parents=True,exist_ok=True)
srv=ThreadingHTTPServer(("127.0.0.1",0),partial(Q,directory=root)); Thread(target=srv.serve_forever,daemon=True).start()
U=f"http://127.0.0.1:{srv.server_port}/"
AUDIT=r"""() => {
 const P=s=>{const m=s.match(/rgba?\(([^)]+)\)/g)||[];return m.map(x=>x.match(/[\d.]+/g).map(Number))};
 const L=c=>{const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
 const CR=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 const bgs=el=>{for(let e=el;e;e=e.parentElement){const s=getComputedStyle(e);
    if(s.backgroundImage.includes('gradient')){const c=P(s.backgroundImage).filter(c=>(c[3]??1)>.5);if(c.length)return c}
    const b=P(s.backgroundColor)[0]; if(b && (b[3]??1)>.5) return [b]} return [[255,255,255]]};
 const parentBgs=el=>bgs(el.parentElement);
 const out=[]; const seen=new Set();
 for(const el of document.querySelectorAll('.ride-shell *, .ride-shell')){
   const r=el.getBoundingClientRect(); if(!r.width||!r.height) continue;
   const own=[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());
   const s=getComputedStyle(el);
   if(own){const fg=P(s.color)[0];const bg=bgs(el);const c=Math.min(...bg.map(b=>CR(fg,b)));
     const t=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join(' ').slice(0,40);
     out.push({kind:'text',el:el.tagName+(el.dataset.ride?'['+el.dataset.ride+']':'')+(el.className?'.'+el.className:''),text:t,fg:s.color,bg:JSON.stringify(bg),ratio:+c.toFixed(2),size:s.fontSize,weight:s.fontWeight})}
   if(el.tagName==='BUTTON'){const pb=parentBgs(el);const own=bgs(el);const border=P(s.borderTopColor)[0];
     out.push({kind:'button-boundary',el:'BUTTON '+el.innerText.trim(),ratio_bg:+Math.min(...own.flatMap(o=>pb.map(p=>CR(o,p)))).toFixed(2),ratio_border:+Math.min(...pb.map(p=>CR(border,p))).toFixed(2),border:s.borderTopColor,bg:JSON.stringify(own),page:JSON.stringify(pb)})}
 }
 const f=document.activeElement; if(f&&f.matches(':focus-visible')){const s=getComputedStyle(f);const oc=P(s.outlineColor)[0];
   const bc=P(s.borderTopColor)[0];
   out.push({kind:'focus',el:'BUTTON '+f.innerText.trim(),outline:s.outlineColor,offset:s.outlineOffset,width:s.outlineWidth,ratio_vs_page:+Math.min(...parentBgs(f).map(p=>CR(oc,p))).toFixed(2),ratio_vs_button:+Math.min(...bgs(f).map(p=>CR(oc,p))).toFixed(2),ratio_vs_edge:+CR(oc,bc).toFixed(2)})}
 return out}"""
def ride(p,q):
    p.goto(U+"e5-10/ride-flow/?sesja=wazna&osoba=wraca"+q)
    for n in ("Mam już konto","Przejdź do Dzisiaj","Rozpocznij jazdę"): p.get_by_role("button",name=n).click()
    if "indoor" in q: p.select_option("#ride-kind","indoor")
res={}
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
    for mode,q in (("noc","&tryb=noc"),("noc-indoor","&tryb=noc&rodzaj=indoor"),("noc-bez-gps","&tryb=noc&pomiar=brak"),("dzien","")):
        steps=[("zapis",["Rozpocznij zapis"]),("pauza",["Rozpocznij zapis","Pauza"]),("potwierdzenie",["Rozpocznij zapis","Zakończ"])]
        for name,clicks in steps:
            p=b.new_page(viewport={"width":390,"height":844},device_scale_factor=2); ride(p,q)
            for c in clicks: p.get_by_role("button",name=c,exact=True).click()
            res[f"{mode}-{name}"]=p.evaluate(AUDIT)
            p.screenshot(path=str(out/f"{mode}-{name}.png"),full_page=True)
            # focus each button by keyboard; a button Tab cannot reach, or one without :focus-visible, is an error (never skipped)
            btns=p.locator(".ride-shell button")
            for i in range(btns.count()):
                el=btns.nth(i); label=el.evaluate("e=>e.innerText.trim()"); el.evaluate("e=>e.blur()")
                for _ in range(40):
                    p.keyboard.press("Tab")
                    if el.evaluate("e=>e===document.activeElement"): break
                if not el.evaluate("e=>e===document.activeElement"):
                    res[f"{mode}-{name}"].append({'kind':'focus-error','el':'BUTTON '+label,'reason':'not reached by Tab within 40 presses'})
                elif not el.evaluate("e=>e.matches(':focus-visible')"):
                    res[f"{mode}-{name}"].append({'kind':'focus-error','el':'BUTTON '+label,'reason':'focused by Tab but not :focus-visible'})
                else:
                    res[f"{mode}-{name}"]+= [x for x in p.evaluate(AUDIT) if x['kind']=='focus']
            p.close()
    b.close()
json.dump(res,open(out/"night-audit.json","w"),ensure_ascii=False,indent=1)
# Night is the DS02-P03 scope: any violation or focus error fails the run (exit 1).
# Day buttons are separated by gradient fills, not by an edge; the heuristic boundary ratio there is a known
# visual property (unchanged, Adam's decision) and is reported as KNOWN without failing.
fail=0
for k,v in res.items():
    bad=[x for x in v if x['kind']=='focus-error' or (x['kind']=='text' and x['ratio']<4.5) or (x['kind']=='button-boundary' and max(x['ratio_bg'],x['ratio_border'])<3) or (x['kind']=='focus' and x['ratio_vs_page']<3)]
    known=k.startswith('dzien-') and all(x['kind']=='button-boundary' for x in bad)
    print(k,len(v),'items, below threshold:',len(bad),'(KNOWN, day, not failing)' if known and bad else '')
    for x in bad: print('   ',x)
    if bad and not known: fail+=len(bad)
if fail:
    print(f'FAIL: {fail} violation(s) in night states',file=sys.stderr)
    sys.exit(1)
