"""Build a standalone offline copy from the repository prototypes."""
from pathlib import Path
import base64, json, re
root=Path(__file__).resolve().parents[3]/'prototypes'
assets={}
for name in ['Regular.ttf','InstrumentSans.ttf','logo.png','guide.png','hero.png']:
    mime='font/ttf' if name.endswith('.ttf') else 'image/png'
    assets[name]='data:'+mime+';base64,'+base64.b64encode((root/'e5-10/assets'/name).read_bytes()).decode()
def bundle(path):
    p=root/path
    def read(m):
        return (p.parent/m[2]).read_text()
    html=re.sub(r'<link ([^>]*?)href="([^"]+)">',lambda m:'<style '+m[1]+'>'+read(m)+'</style>',p.read_text())
    html=re.sub(r'<script ()src="([^"]+)"></script>',lambda m:'<script>'+read(m)+'</script>',html)
    return re.sub(r'\.\./(?:e5-10/)?assets/([\w.]+)',r'@@\1@@',html)
def js(value):
    return json.dumps(value,ensure_ascii=False).replace('</','<\\/')
page="""<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>4VELO · Test nawigacji</title>
<style>body{margin:0 auto;padding:10vh 6%;max-width:440px;background:#fff9ef;color:#30251d;font:18px/1.5 system-ui}a{display:block;color:inherit;background:#f8e5c4;padding:16px;border:1px solid #aa875b;border-radius:16px;margin:12px 0;font-weight:650;text-decoration:none}small{color:#77542d}h1{line-height:1.1}</style>
<small>4VELO　/　DS-01　·　ALPINE IVORY</small><h1>Test nawigacji</h1>
<p>Wybierz ekran. W pierwszej próbie wybierz „Mam już konto”, potem „Przejdź do Dzisiaj” i „Filary”.</p>
<a href="#0">01　Dzisiaj i Filary</a><a href="#1">02　COMPETE</a><a href="#2">03　COOPERATE</a>
<p>Otwórz Mapę, wróć przyciskiem na ekranie i sprawdź, czy trafiasz we właściwe miejsce. Obróć telefon i powtórz próbę.</p>
<small>Wstecz w przeglądarce przywraca ten wybór. Dane są fikcyjne. Nie wpisuj własnego hasła.</small>
<script>
const assets=ASSETS, sources=SOURCES
function show(){
 const i=['#0','#1','#2'].indexOf(location.hash)
 if(i<0)return
 const q=['?osoba=wraca&sesja=wazna','?compete&wynik=tymczasowy','?cooperate'][i]
 const html=sources[i?1:0].replaceAll('location.search',JSON.stringify(q)).replace(/@@([\\w.]+)@@/g,(_,name)=>assets[name])
 document.open();document.write(html);document.close()
 window.onhashchange=()=>location.reload()
}
window.onhashchange=show
window.addEventListener('load',show,{once:true})
</script></html>"""
Path('4VELO_DS01.html').write_text(page.replace('SOURCES',js([bundle('e5-10/r1-f/index.html'),bundle('e5-program-bridge/index.html')])).replace('ASSETS',js(assets)))
