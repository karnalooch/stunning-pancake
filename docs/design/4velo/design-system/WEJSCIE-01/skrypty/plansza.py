"""WEJSCIE-01: sklada plansze przed/po do jednego pliku HTML (wszystko w srodku) i PNG. Uzycie: python plansza.py"""
import base64, html, io
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
D = Path(__file__).resolve().parent.parent; ROOT = D.parents[4]; OUT = D/"WEJSCIE-01_plansza"
AS = ROOT/"docs/design/prototypes/e5-10/assets"
def uri(p, w=None):
    if w is None: return "data:image/png;base64," + base64.b64encode(Path(p).read_bytes()).decode()
    im = Image.open(p).convert("RGB")
    if im.width > w: im = im.resize((w, round(im.height*w/im.width)), Image.LANCZOS)
    b = io.BytesIO(); im.quantize(256, dither=Image.Dither.FLOYDSTEINBERG).save(b, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
font = lambda f: "data:font/ttf;base64," + base64.b64encode((AS/f).read_bytes()).decode()
def ph(src, cap, note=""):
    return f'<figure><button class="z" aria-label="Powiększ: {html.escape(cap)}"><img src="{uri(src, 720)}" alt="{html.escape(cap)}"></button><figcaption><b>{cap}</b>{"<span>"+note+"</span>" if note else ""}</figcaption></figure>'
FOT, KOD = "zrzut z telefonu Adama", "odtworzone z kodu"
def row(n, title, text, before, after):
    return f'<section class="row"><h3>{n}. {title}</h3><p>{text}</p><div class="pair"><div class="side old"><h4>Przed</h4><div class="fs">{"".join(before)}</div></div><div class="side new"><h4>Po</h4><div class="fs">{"".join(after)}</div></div></div></section>'
pr = lambda k, c, n=KOD: ph(D/f"ekrany/przed-{k}.png", c, n)
po = lambda k, c, n="": ph(D/f"ekrany/po-{k}.png", c, n)
foto = lambda k, c: ph(D/f"przed/{k}.png", c, FOT)

OLD = uri(ROOT/"mobile/assets/adaptive-icon.png")
def icon(src, name, text, old=False):
    s = OLD if old else uri(D/f"ikony/{src}.png")
    t = lambda cls, px: f'<i class="ic {cls}" style="--s:{px}px"><img src="{s}" alt=""></i>'
    wall = lambda c: f'<div class="wall {c}">' + "".join(f'<span>{t(m, 48)}<small>4VELO</small></span>' for m in ("kolo", "kwadrat")) + '</div>'
    return f'<article class="icon{" isold" if old else ""}"><h3>{name}</h3><p>{text}</p><div class="big"><figure>{t("kolo", 132)}<figcaption>Koło</figcaption></figure><figure>{t("kwadrat", 132)}<figcaption>Zaokrąglony kwadrat</figcaption></figure></div><div class="walls"><figure>{wall("jasna")}<figcaption>48 dp, jasna tapeta</figcaption></figure><figure>{wall("ciemna")}<figcaption>48 dp, ciemna tapeta</figcaption></figure></div><figure class="safe{"" if src == "ikona-a" else " jasny"}"><i><img src="{s}" alt=""></i><figcaption>Cały rysunek. Kreskowane koło to strefa, której telefon nigdy nie obetnie.</figcaption></figure></article>'

rows = "".join([
 row(1, "Ładowanie", "Dziś po kolei widać dwa różne ekrany. „Cyklo-Quest” to drugi ekran ładowania: zasłania czas, gdy aplikacja wczytuje czcionki i sprawdza, czy ktoś jest zalogowany. Nie ma na nim nic do zrobienia, więc znika. Zamiast niego logo zostaje w tym samym miejscu i pojawia się napis „Ładowanie…”.",
   [foto("1-ladowanie", "Start aplikacji"), foto("1b-ladowanie-przyciemnione", "Start, przyciemniony"), foto("2-cyklo-quest", "Drugi ekran ładowania")],
   [po("ladowanie-start", "Start aplikacji", "pierwsza chwila"), po("ladowanie", "Ten sam ekran, dalej", "zastępuje „Cyklo-Quest”"), po("ladowanie-aktualizacja", "Pobieranie aktualizacji", "dziś: „DEPLOY IN PROGRESS”")]),
 row(2, "Powitanie", "Te same słowa i te same dwa przyciski. Znikają: ciemne tło ucięte w pasy, brązowe koło i pusty środek.",
   [foto("3-powitanie", "Powitanie")], [po("powitanie", "Powitanie"), po("powitanie-tekst200", "Tekst powiększony 200%", "ekran się przewija")]),
 row(3, "Logowanie", "Te same pola i przyciski. Przy braku internetu komunikat mówi to od razu w tytule.",
   [pr("logowanie", "Zwykły stan"), pr("logowanie-klawiatura", "Z klawiaturą"), pr("logowanie-blad", "Złe dane"), pr("logowanie-siec", "Brak sieci")],
   [po("logowanie", "Zwykły stan"), po("logowanie-klawiatura", "Z klawiaturą"), po("logowanie-blad", "Złe dane"), po("logowanie-siec", "Brak sieci"), po("logowanie-laczenie", "Trwa łączenie"), po("logowanie-blad-tekst200", "Tekst powiększony 200%", "złe dane, ekran się przewija")]),
 row(4, "Rejestracja", "Te same cztery pola. Błąd hasła pojawia się przy polu, którego dotyczy.",
   [pr("rejestracja", "Zwykły stan"), pr("rejestracja-klawiatura", "Z klawiaturą")],
   [po("rejestracja", "Zwykły stan"), po("rejestracja-klawiatura", "Z klawiaturą"), po("rejestracja-blad", "Hasła się różnią")]),
 row(5, "Zgoda na powiadomienia", "Aplikacja nie ma własnego ekranu tej zgody. Telefon pyta sam, zaraz po zalogowaniu, gdy w tle widać już wybór miasta. Okno należy do telefonu i nie da się zmienić jego wyglądu. Zmienia się to, co za nim.",
   [pr("zgoda-powiadomienia", "Pytanie telefonu", KOD + ", okno orientacyjne")], [po("zgoda-powiadomienia", "Pytanie telefonu", "okno orientacyjne")]),
 row(6, "Wprowadzenie 1 z 3: miasto", "Wybór miasta zostaje. Pikselowe tarcze z literami znikają, a wybrane miasto ma ramkę i znak wyboru. Nazwy miast są przykładowe.",
   [pr("miasto", "Zwykły stan"), pr("miasto-klawiatura", "Szukanie z klawiaturą"), pr("miasto-blad", "Brak sieci")],
   [po("miasto", "Zwykły stan"), po("miasto-klawiatura", "Szukanie z klawiaturą"), po("miasto-blad", "Brak sieci")]),
 row(7, "Wprowadzenie 2 z 3: ekipa", "Ekipę nadal można pominąć. Nazwy ekip są przykładowe.",
   [pr("ekipa", "Zwykły stan")], [po("ekipa", "Zwykły stan"), po("ekipa-pusta", "Brak ekip w mieście")]),
 row(8, "Wprowadzenie 3 z 3 i zgoda na lokalizację", "Po „Wchodzę do 4VELO” telefon pyta o lokalizację. Po zgodzie może otworzyć ustawienia z wyborem „Zawsze zezwalaj”. Okna telefonu zostają bez zmian. Gdy ktoś odmówi, dostaje ten sam wybór co dziś, ale w naszym stylu.",
   [pr("gotowe", "Zwykły stan"), pr("zgoda-lokalizacja", "Pytanie telefonu", KOD + ", okno orientacyjne"), pr("gotowe-odmowa", "Po odmowie")],
   [po("gotowe", "Zwykły stan"), po("zgoda-lokalizacja", "Pytanie telefonu", "okno orientacyjne"), po("zgoda-lokalizacja-tlo", "Ustawienia telefonu", "orientacyjnie, tak samo dziś"), po("gotowe-odmowa", "Po odmowie"), po("gotowe-tekst200", "Tekst powiększony 200%", "ekran się przewija")]),
 row(9, "Awaria aplikacji", "Rzadki ekran, ale dziś jest po angielsku. Nie ma na nim przycisku, więc mówi, co zrobić.",
   [pr("awaria", "Awaria")], [po("awaria", "Awaria")]),
])
page = f"""<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>4VELO: wejście do aplikacji, przed i po</title><style>
@font-face{{font-family:IS;src:url({font("Regular.ttf")})}}@font-face{{font-family:IS;font-weight:bold;src:url({font("InstrumentSans.ttf")})}}
*{{box-sizing:border-box}}body{{margin:0;background:#f7ecdd;color:#171d21;font:18px/1.45 IS,sans-serif}}
.wrap{{max-width:1960px;margin:auto;padding:40px clamp(16px,3vw,56px) 64px}}h1{{font-size:clamp(34px,4vw,56px);line-height:1.04;letter-spacing:-.04em;margin:18px 0 12px}}h2{{font-size:clamp(28px,2.6vw,38px);letter-spacing:-.03em;line-height:1.1;margin:64px 0 8px}}h3{{font-size:24px;letter-spacing:-.02em;line-height:1.2;margin:0 0 6px}}h4{{margin:0 0 12px;font-size:18px}}
p{{margin:0 0 16px;max-width:78ch}}figure{{margin:0}}figcaption{{font-size:15px;line-height:1.3;margin-top:8px}}figcaption span{{display:block;color:#594a39}}
.icons{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:40px;margin-top:24px}}.icon{{border-top:3px solid #854811;padding-top:16px}}.isold{{border-color:#5e5550}}.icon>p{{min-height:5.8em}}
.ic{{display:block;width:var(--s);height:var(--s);overflow:hidden;position:relative;background:#f8faf0}}.ic img{{position:absolute;width:150%;left:-25%;top:-25%}}.kolo{{border-radius:50%}}.kwadrat{{border-radius:25%}}
.big{{display:flex;gap:24px;margin-bottom:20px}}.big .ic{{box-shadow:0 2px 6px #55341640}}.walls{{display:flex;flex-wrap:wrap;gap:16px;margin-bottom:20px}}.wall{{display:flex;gap:26px;padding:22px 26px 14px;border-radius:14px}}.wall span{{display:grid;justify-items:center;gap:6px}}.wall small{{font:500 12px/1.2 "Segoe UI",Roboto,sans-serif}}
.jasna{{background:linear-gradient(150deg,#eef4f8,#c9dbe6);color:#1b1b1f}}.ciemna{{background:linear-gradient(150deg,#1d2733,#0a0d12);color:#fff}}
.safe{{display:flex;gap:14px;align-items:center}}.safe i{{flex:none;display:block;position:relative;width:132px;height:132px}}.safe img{{width:100%;display:block}}.safe i:after{{content:'';position:absolute;inset:19.45%;border:2px dashed #c22;border-radius:50%}}.safe.jasny i:after{{border-color:#fff}}.safe figcaption{{margin:0}}
.row{{margin-top:56px}}.pair{{display:grid;grid-template-columns:auto 1fr;gap:28px 48px;align-items:start}}.fs{{display:flex;flex-wrap:wrap;gap:24px 20px}}.fs figure{{width:232px}}.new{{border-left:3px solid #854811;padding-left:28px}}.old .fs{{max-width:736px}}
.old .fs:has(figure:nth-child(4)){{max-width:484px}}
.z{{display:block;width:100%;padding:0;border:0;background:none;cursor:zoom-in;border-radius:18px;overflow:hidden;box-shadow:0 2px 10px #43331f40}}.z img{{display:block;width:100%}}.z:focus-visible{{outline:3px solid #073e61;outline-offset:2px}}
@media(max-width:1100px){{.pair{{grid-template-columns:minmax(0,1fr)}}.new{{border-left:0;padding-left:0;border-top:3px solid #854811;padding-top:16px}}.icon>p{{min-height:0}}}}@media(max-width:560px){{.fs figure{{width:calc(50% - 10px)}}.big .ic{{--s:112px!important}}}}
dialog{{border:0;padding:0;background:none;max-width:100vw;max-height:100vh;overflow:auto}}dialog::backdrop{{background:#171d21e6}}dialog img{{display:block;width:min(400px,96vw);cursor:zoom-out}}
.ask{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:32px;margin-top:20px}}.ask>div{{background:#fffdf8;border-radius:18px;padding:26px 28px;box-shadow:0 3px 4px #58361850}}.ask b{{display:block;font-size:24px;line-height:1.25;margin-bottom:10px;letter-spacing:-.02em}}.ask ul{{margin:0;padding-left:1.2em}}.pics{{display:flex;gap:18px;margin:14px 0 0}}.pics span{{display:grid;justify-items:center;gap:6px;font-weight:bold}}
ul{{max-width:80ch}}li{{margin:6px 0}}</style><body><div class="wrap">
<img src="{uri(AS/'logo.png')}" alt="4VELO" width="262">
<h1>Wejście do aplikacji: przed i po</h1><p>Wszystko, co widać od ikony na pulpicie do wejścia do aplikacji. Najpierw obecny wygląd, potem propozycja. Dotknij ekranu, żeby go powiększyć. Na końcu są dwa pytania.</p>
<h2>Ikona na pulpicie</h2><p>Telefon sam przycina ikonę do koła albo zaokrąglonego kwadratu, dlatego każda jest pokazana w obu kształtach.</p>
<div class="icons">{icon('', 'Obecna', 'Szara szachownica jest częścią pliku. To pozostałość po źle zapisanym przezroczystym tle.', True)}{icon('ikona-a', 'A. Czwórka', 'Czwórka z logo nad górską granią. Najmocniej kojarzy się z nazwą i z jasnym powitaniem.')}{icon('ikona-b', 'B. Szczyt i droga', 'Góra i droga jak na obrazie powitalnym. Ciemne tło odcina się od jasnej tapety, słabiej od ciemnej.')}{icon('ikona-c', 'C. Rower', 'Od razu mówi, że to aplikacja na rower. Nie nawiązuje do nazwy 4VELO.')}</div>
<h2>Ekrany</h2><p>Propozycja ma szerokość 360, czyli małego telefonu. Wyższe obrazy pokazują cały ekran po przewinięciu.</p>{rows}
<section class="row"><h2>Pomysły na później</h2><p>Tych rzeczy nie ma dziś w aplikacji i nie ma ich na ekranach powyżej.</p><ul><li>Pytać o powiadomienia później, z krótkim wyjaśnieniem, a nie w trakcie wyboru miasta.</li><li>Dodać przycisk „Uruchom ponownie” na ekranie awarii.</li><li>Dodać „Nie pamiętam hasła” na ekranie logowania.</li><li>Pokazać „To trwa dłużej niż zwykle”, gdy ładowanie się przeciąga.</li><li>Przygotować jednokolorową ikonę dla telefonów, które barwią ikony pod tapetę.</li></ul></section>
<h2>Dwa pytania do Adama</h2><div class="ask"><div><b>1. Którą ikonę wybierasz: A, B czy C?</b><div class="pics">{''.join(f'<span><i class="ic kwadrat" style="--s:88px"><img src="{uri(D/f"ikony/ikona-{k}.png", 432)}" alt=""></i>{k.upper()}</span>' for k in 'abc')}</div></div>
<div><b>2. Czy nowy wygląd ma być domyślny w następnej wersji?</b><ul><li>Tak: każdy po aktualizacji zobaczy nowe ekrany.</li><li>Nie: zostaje stary wygląd, a nowy włącza się tylko do prób.</li></ul></div></div>
</div><dialog aria-label="Powiększony ekran"><img alt=""></dialog><script>const d=document.querySelector('dialog'),i=d.querySelector('img');document.addEventListener('click',e=>{{const b=e.target.closest('.z');if(b){{const s=b.querySelector('img');i.src=s.src;i.alt=s.alt;d.showModal();d.scrollTop=0}}else if(d.open)d.close()}})</script></body></html>"""
OUT.with_suffix(".html").write_text(page, encoding="utf-8", newline="\n")
with sync_playwright() as pw:
    b = pw.chromium.launch()
    for w, dpr, name in ((1920, 1.5, str(OUT)+".png"), (390, 1, "D:/orca/tmp/plansza-390.png")):
        c = b.new_context(viewport=dict(width=w, height=1000), device_scale_factor=dpr, offline=True); p = c.new_page(); req = []
        p.on("request", lambda r: r.url.startswith("http") and req.append(r.url)); p.goto(OUT.with_suffix(".html").as_uri()); p.evaluate("document.fonts.ready")
        over = p.evaluate("document.documentElement.scrollWidth-innerWidth"); broken = p.evaluate("[...document.images].filter(i=>i.src&&!i.naturalWidth).length")
        p.screenshot(path=name, full_page=True); print(w, "nadmiar", over, "zepsute obrazy", broken, "zadania sieciowe", len(req)); assert over <= 0 and not broken and not req
        p.locator(".z").first.click(); assert p.evaluate("document.querySelector('dialog').open"); c.close()
    b.close()
print(OUT.with_suffix(".html").stat().st_size//1024, "KB html", OUT.with_suffix(".png").stat().st_size//1024, "KB png")
