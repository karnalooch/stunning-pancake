"""ZAKLADKI-01: sklada plansze przed/po do jednego pliku HTML (wszystko w srodku) i PNG. Uzycie: python plansza.py  (po zrzuty.py)"""
import base64, html, io, tempfile
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
D = Path(__file__).resolve().parent.parent; ROOT = D.parents[4]; OUT = D/"ZAKLADKI-01_plansza"
AS = ROOT/"docs/design/prototypes/e5-10/assets"
def uri(p, w):
    im = Image.open(p).convert("RGB")
    if im.width > w: im = im.resize((w, round(im.height*w/im.width)), Image.LANCZOS)
    b = io.BytesIO(); im.quantize(128, dither=Image.Dither.NONE).save(b, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
raw = lambda p, m: f"data:{m};base64," + base64.b64encode(p.read_bytes()).decode()
used = set()
def fig(k, cap, note=""):
    used.add(k)
    return f'<figure><button class="z" aria-label="Powiększ: {html.escape(cap)}"><img src="{uri(D/f"ekrany/{k}.png", 600)}" alt="{html.escape(cap)}"></button><figcaption><b>{cap}</b>{"<span>"+note+"</span>" if note else ""}</figcaption></figure>'
pr = lambda k, c, n="": fig("przed-"+k, c, n)
po = lambda k, c, n="": fig("po-"+k, c, n)
std = lambda k, n="": [po(k, "Zwykły stan", n), po(k+"-pusto", "Pusto"), po(k+"-laduje", "Ładowanie"), po(k+"-blad", "Błąd"), po(k+"-siec", "Brak internetu")]
def row(n, title, text, before, after):
    return f'<section class="row"><h2>{n}. {title}</h2><p>{text}</p><div class="pair"><div class="side old"><h3>Przed</h3><div class="fs">{"".join(before)}</div></div><div class="side new"><h3>Po</h3><div class="fs">{"".join(after)}</div></div></div></section>'
KL = std("klub"); KL.insert(1, po("klub-wydarzenie", "Trwa wydarzenie", "te części widać tylko wtedy"))
SZ = std("szczegoly"); SZ.insert(1, po("szczegoly-odrzucona", "Odrzucona", "z powodem po polsku")); SZ[2] = po("szczegoly-pusto", "Brak trasy")
NA = std("nagrody"); NA[1:1] = [po("nagrody-odebrana", "Nagroda odebrana", "kod przychodzi z serwera, dziś aplikacja go nie pokazuje"), po("nagrody-nieudana", "Nie udało się odebrać", "dziś nic się nie dzieje")]
US = std("ustawienia"); US[1] = po("ustawienia-pusto", "Nic niepołączone")
GP = [po("gps", "Wszystko działa"), po("gps-zgoda", "Brak zgody"), po("gps-laduje", "Sprawdzanie"), po("gps-blad", "Błąd"), po("gps-siec", "Brak internetu", "punkty czekają w telefonie")]
rows = "".join([
 row(1, "Odkrywaj", "Mapa, lista miejsc i wejście do nagród zostają. Rodzaj miejsca jest po polsku. Znika „w pobliżu”, bo aplikacja pokazuje miejsca z całego miasta i nie sprawdza, gdzie jesteś.", [pr("odkrywaj", "Zwykły stan"), pr("odkrywaj-blad", "Błąd lub brak sieci")], std("odkrywaj")),
 row(2, "Nagrody", "Wejście z zakładki Odkrywaj. Dziś nazywa się „Marketplace”. Gdy brakuje punktów, przycisk mówi ile.", [pr("nagrody", "Zwykły stan"), pr("nagrody-siec", "Błąd lub brak sieci")], NA),
 row(3, "Klub", "Na górze Twoje miejsce i ranking. Znikają questy, bo to te same miejsca co w Odkrywaj. „Miasto tygodnia” dostaje prawdziwą nazwę: serwer liczy wszystkie kilometry od początku, nie z tygodnia.", [pr("klub", "Zwykły stan"), pr("klub-blad", "Błąd")], KL),
 '<section class="row"><h2>Znika z zakładki Klub</h2><p>Trzy ekrany, do których dziś prowadzą przyciski na dole. Pierwsze pytanie na końcu dotyczy właśnie ich.</p><div class="fs gone">' + pr("ranking", "Ranking globalny", "to ta sama dziesiątka co w rankingu miasta") + pr("kluby", "Kluby", "zawsze pusty, aplikacja nie pyta serwera o kluby") + pr("segmenty", "Segmenty", "sam napis „Wkrótce”, bez danych") + '</div></section>',
 row(4, "Ty", "Ustawienia są na samej górze, zawsze w tym samym miejscu. „Wyloguj” przechodzi do Ustawień. Seria dni liczy otwarcia aplikacji, nie jazdy, więc teraz tak się nazywa.", [pr("ty", "Zwykły stan", "Ustawienia na samym dole"), pr("ty-blad", "Błąd")], std("ty")),
 row(5, "Historia", "Dziennik i trendy to te same jazdy, więc są na jednym ekranie. Stan każdej jazdy mówi, czy się liczy.", [pr("historia", "Dziennik treningów"), pr("trendy", "Trendy wydolności")], std("historia")),
 row(6, "Szczegóły aktywności", "Najpierw trasa, potem trzy liczby. Znika „Weryfikacja 96%”, bo powtarza stan jazdy, i techniczna karta „Źródło danych”.", [pr("szczegoly", "Zwykły stan")], SZ),
 row(7, "Ustawienia", "Jedna lista zamiast czterech zakładek u góry. Wejście: zakładka Ty, przycisk u góry. Znikają masa, tętno i Garaż: nic ich nie używa albo są puste. Znika też przełącznik „Nowy wygląd (test)”, bo starego wyglądu nie będzie.", [pr("ustawienia-ogolne", "Ogólne"), pr("ustawienia-sensory", "Sensory"), pr("ustawienia-prywatnosc", "Prywatność", "przy błędzie „Ładowanie…” nie znika"), pr("ustawienia-garaz", "Garaż")], US),
 row(8, "Sprawdź GPS", "Dziś „Kreator GPS” jest po angielsku. Zostaje tych samych pięć kontroli. Wejście ze Startu zostaje, dochodzi drugie z Ustawień.", [pr("gps", "Zwykły stan")], GP),
])
T2 = "".join(po(k+"-tekst200", n) for k, n in dict(odkrywaj="Odkrywaj", nagrody="Nagrody", klub="Klub", ty="Ty", historia="Historia", szczegoly="Szczegóły", ustawienia="Ustawienia", gps="Sprawdź GPS").items())
page = f"""<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>4VELO: zakładki, przed i po</title><style>
@font-face{{font-family:IS;src:url({raw(AS/"Regular.ttf","font/ttf")})}}@font-face{{font-family:IS;font-weight:bold;src:url({raw(AS/"InstrumentSans.ttf","font/ttf")})}}
*{{box-sizing:border-box}}body{{margin:0;background:#f7ecdd;color:#171d21;font:18px/1.45 IS,sans-serif}}
.wrap{{max-width:1960px;margin:auto;padding:40px clamp(16px,3vw,56px) 64px}}h1{{font-size:clamp(34px,4vw,56px);line-height:1.04;letter-spacing:-.04em;margin:18px 0 12px}}h2{{font-size:clamp(26px,2.2vw,34px);letter-spacing:-.03em;line-height:1.1;margin:0 0 8px}}h3{{margin:0 0 12px;font-size:20px}}
p{{margin:0 0 16px;max-width:78ch}}figure{{margin:0}}figcaption{{font-size:15px;line-height:1.3;margin-top:8px}}figcaption span{{display:block;color:#594a39}}
.row{{margin-top:64px}}.pair{{display:grid;grid-template-columns:auto 1fr;gap:28px 48px;align-items:start}}.fs{{display:flex;flex-wrap:wrap;gap:24px 20px;align-items:flex-start}}.fs figure{{width:232px}}.new{{border-left:3px solid #854811;padding-left:28px}}.old .fs{{max-width:484px}}
.z{{display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in;border-radius:18px;overflow:hidden;box-shadow:0 2px 10px #43331f40}}.z img{{display:block;width:100%}}.z:focus-visible{{outline:3px solid #073e61;outline-offset:2px}}
@media(max-width:1100px){{.pair{{grid-template-columns:minmax(0,1fr)}}.new{{border-left:0;padding-left:0;border-top:3px solid #854811;padding-top:16px}}}}@media(max-width:560px){{.fs figure{{width:calc(50% - 10px)}}}}
dialog{{border:0;padding:0;background:none;max-width:100vw;max-height:100vh;overflow:auto}}dialog::backdrop{{background:#171d21e6}}dialog img{{display:block;width:min(400px,96vw);cursor:zoom-out}}
.ask{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:32px;margin-top:20px}}.ask>div{{background:#fffdf8;border-radius:18px;padding:26px 28px;box-shadow:0 3px 4px #58361850}}.ask b{{display:block;font-size:24px;line-height:1.25;margin-bottom:10px;letter-spacing:-.02em}}.ask p:last-child{{margin:0;font-weight:bold}}
ul{{max-width:80ch;margin:0;padding-left:1.2em}}li{{margin:6px 0}}</style><body><div class="wrap">
<img src="{raw(AS/'logo.png','image/png')}" alt="4VELO" width="262">
<h1>Odkrywaj, Klub, Ty i Ustawienia: przed i po</h1><p>Pięć zakładek zostaje. Zmienia się wygląd tych, które go jeszcze nie miały, razem z ekranami, do których prowadzą. Dotknij ekranu, żeby go powiększyć. Na końcu są dwa pytania.</p>
<p>Nazwy, wyniki i mapy są zmyślone. „Przed” jest odtworzone z kodu, nie z telefonu. Wysokie obrazy pokazują cały ekran po przewinięciu.</p>{rows}
<section class="row"><h2>Tekst powiększony do 200%</h2><p>Nic się nie ucina, ekran się przewija.</p><div class="fs">{T2}</div></section>
<section class="row"><h2>Pomysły na później</h2><p>Tych rzeczy nie ma na ekranach powyżej.</p><ul><li>Prawdziwe kluby: lista, dołączanie i ranking. Serwer już to umie, aplikacja jeszcze nie.</li><li>Lista odebranych nagród z kodami.</li><li>Dodawanie stref prywatności w aplikacji. Serwer już to umie.</li><li>Wykres ostatnich jazd w Historii.</li><li>Osiągnięcia. Serwer ma na nie miejsce, aplikacja nie.</li><li>Udostępnianie i pobieranie trasy ze szczegółów.</li></ul></section>
<section class="row"><h2>Dwa pytania do Adama</h2><div class="ask"><div><b>1. Czy usuwamy z pierwszej wersji rzeczy, które są puste albo się powtarzają?</b><p>Kluby, Segmenty, Ranking globalny, Garaż oraz masa i tętno. Wrócą, gdy będą działać.</p><p>Polecam: tak.</p></div>
<div><b>2. Czy pokazujemy Nagrody, zanim będzie pierwsza prawdziwa nagroda?</b><p>Bez nagród ekran jest pusty. Odebrany kod widać tylko raz, dopóki nie ma listy odebranych.</p><p>Polecam: nie, ukryć do pierwszej nagrody.</p></div></div></section>
</div><dialog aria-label="Powiększony ekran"><img alt=""></dialog><script>const d=document.querySelector('dialog'),i=d.querySelector('img');document.addEventListener('click',e=>{{const b=e.target.closest('.z');if(b){{const s=b.querySelector('img');i.src=s.src;i.alt=s.alt;d.showModal();d.scrollTop=0}}else if(d.open)d.close()}})</script></body></html>"""
assert "<svg" not in page and "image/svg" not in page
left = {p.stem for p in (D/"ekrany").glob("*.png")} - used; assert not left, left   # kazdy zrzut jest na planszy
OUT.with_suffix(".html").write_text(page, encoding="utf-8", newline="\n")
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for w, name in ((1920, str(OUT)+".png"), (390, str(Path(tempfile.gettempdir())/"zakladki-390.png"))):
        c = b.new_context(viewport=dict(width=w, height=1000), device_scale_factor=1, offline=True); p = c.new_page(); req = []
        p.on("request", lambda r: r.url.startswith("http") and req.append(r.url)); p.goto(OUT.with_suffix(".html").as_uri()); p.evaluate("document.fonts.ready.then(()=>1)")
        over = p.evaluate("document.documentElement.scrollWidth-innerWidth"); broken = p.evaluate("[...document.images].filter(i=>i.src&&!i.naturalWidth).length")
        p.screenshot(path=name, full_page=True); print(w, "nadmiar", over, "zepsute obrazy", broken, "zadania sieciowe", len(req), name); assert over <= 0 and not broken and not req
        p.locator(".z").first.click(); assert p.evaluate("document.querySelector('dialog').open"); c.close()
    b.close()
im = Image.open(str(OUT)+".png").convert("RGB"); im.quantize(256, dither=Image.Dither.NONE).save(str(OUT)+".png", optimize=True)
print(im.size, OUT.with_suffix(".html").stat().st_size//1024, "KB html", OUT.with_suffix(".png").stat().st_size//1024, "KB png")
