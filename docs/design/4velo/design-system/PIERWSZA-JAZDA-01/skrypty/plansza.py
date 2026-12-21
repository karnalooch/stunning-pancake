"""Plansza PIERWSZA-JAZDA-01: osobny PNG na każdy ekran (szerokość 360 dp, 3x).

Uruchomienie: python plansza.py [początki nazw]  (wymaga playwright; używa zainstalowanego
Edge, jednej przeglądarki, i ją zamyka). Kolory, fonty, grafiki i wymiary pochodzą z mobile/
na main (theme/alpineIvory*.ts, presentation/entry, AlpineButton, AlpineTabBar).
Dane na ekranach są zmyślone. HTML powstaje tylko w pamięci, bez sieci.
Ekran dłuższy niż 800 dp jest zapisany w całości; kreski przy bokach pokazują koniec
pierwszego widoku. Ekran z przyciskami przypiętymi na dole pokazuje pierwszy widok, a gdy treść
się przewija, drugi plik „-calosc” pokazuje ją całą.
"""
import base64
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BOARD = Path(__file__).resolve().parents[1]
REPO = BOARD.parents[4]
ASSETS = REPO / "mobile" / "assets"
UI = ASSETS / "ui" / "alpine"
OUT = BOARD / "ekrany"
WIDTH, HEIGHT = 360, 800


def uri(path, mime="image/png"):
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


ICONS = {}


def icon(name, size=24, color="var(--ink)"):
    if name not in ICONS:
        for folder in (BOARD / "ikony", UI / "status", UI / "day"):
            path = folder / f"{name}@3x.png"
            if path.exists():
                ICONS[name] = uri(path)
                break
        else:
            raise FileNotFoundError(name)
    return f'<i class="ic i-{name}" style="width:{size}px;height:{size}px;background:{color}"></i>'


# --- klocki ---------------------------------------------------------------------------

def new(html, label="nowe"):
    """Ramka wokół tego, czego nie ma dziś w aplikacji."""
    return f'<div class="new"><span class="pill">{label}</span>{html}</div>'


def logo():
    return f'<img class="logo" src="{uri(UI / "logo.png")}" alt="4VELO">'


def back(label="Wróć"):
    return f'<div class="top"><span class="back">{icon("ui-arrow-left")}<b>{label}</b></span>{logo()}</div>'


def steps(number, name, total=4, word=("Krok", "z")):
    return (f'<div class="top">{logo()}</div><div class="steprow"><b>{name}</b><b>{word[0]} {number} {word[1]} {total}</b></div>'
            f'<div class="track"><i style="width:{number / total * 100:.0f}%"></i></div>')


def heading(title, body="", eyebrow=""):
    eyebrow = f'<div class="eyebrow">{eyebrow}</div>' if eyebrow else ""
    body = f'<p>{body}</p>' if body else ""
    return f'<div class="heading">{eyebrow}<h1>{title}</h1>{body}</div>'


def field(label, value="", trailing="", error="", hint="", focus=False):
    cls = "field" + (" invalid" if error else "") + (" focus" if focus else "")
    trailing = f'<span class="trail">{trailing}</span>' if trailing else ""
    out = f'<div class="fw"><b class="flabel">{label}</b><div class="{cls}"><span class="val">{value}</span>{trailing}</div>'
    if error:
        out += f'<b class="ferror">{error}</b>'
    if hint:
        out += hint
    return out + "</div>"


def button(label, tone="primary", arrow=True, extra=""):
    arrow = f'<span class="arrow">{icon("ui-arrow-right", color="currentColor")}</span>' if arrow else ""
    return f'<div class="btn {tone}" {extra}><span>{label}</span>{arrow}</div>'


def link(label):
    return f'<div class="link">{label}</div>'


def notice(body, error=False):
    return f'<div class="notice{" error" if error else ""}">{body}</div>'


def message(title, body, name="ui-alert", dismiss="OK"):
    return (f'<div class="notice error msg">{icon(name)}<div class="grow"><b>{title}</b><p>{body}</p></div>'
            f'<b class="ok">{dismiss}</b></div>')


def choice(label, selected=False):
    mark = icon("ui-check", color="#784718") if selected else ""
    return f'<div class="tile choice{" picked" if selected else ""}"><b>{label}</b>{mark}</div>'


def rows(pairs):
    return '<div class="tile sum">' + "".join(
        f'<div class="srow"><span>{a}</span><b>{b}</b></div>' for a, b in pairs) + "</div>"


def bullets(items):
    return '<ul>' + "".join(f"<li>{i}</li>" for i in items) + "</ul>"


def row_icon(name, title, body):
    return f'<div class="irow">{icon(name)}<div class="grow"><b>{title}</b><p>{body}</p></div></div>'


def hero(height, alt=False):
    return f'<div class="hero" style="height:{height}px"><img src="{uri(UI / "hero.png")}"><i></i></div>'


# --- ekrany ---------------------------------------------------------------------------

def welcome():
    return (f'<div class="center">{logo()}</div>{hero(241)}'
            + '<div class="centered">' + heading("Więcej niż jazda.", "Twoje miasto. Twoi ludzie. Wspólna droga.",
                                                 "Twoja kolarska społeczność") + "</div>"
            + '<div class="stack push">' + button("Utwórz konto") + button("Mam już konto", "secondary") + "</div>")


RULES = ("Co najmniej 8 znaków. Hasło nie może składać się z samych cyfr, być popularne "
         "ani podobne do nazwy lub e-maila.")


def register(name="ola_na_kole", email="ola@example.com", password="••••••••••", confirm=None,
             top="", errors=None, rules=True, submit_note=""):
    errors = errors or {}
    confirm = password if confirm is None else confirm
    hint = new(f'<p class="hint">{RULES}</p>', "nowe: zasady") if rules and "password" not in errors else ""

    def err(key):
        return errors.get(key, "")

    def f(key, label, value, **kw):
        html = field(label, value, error=err(key), **kw)
        return new(html, "nowe: błąd przy polu") if err(key) else html

    return (back() + top + heading("Dołącz do 4VELO", "Załóż konto. Miasto wybierzesz za chwilę.",
                                   "Jedź. Rywalizuj. Bądź częścią.")
            + '<div class="stack">'
            + f("name", "Nazwa zawodnika", name, hint=new('<p class="hint">Tę nazwę zobaczą inni w rankingach. '
                                                  'Nie musi to być imię i nazwisko, nie wpisuj e-maila.</p>', "nowe: nazwa"))
            + f("email", "E-mail", email)
            + f("password", "Hasło", password, trailing="Pokaż", hint=hint)
            + f("confirm", "Potwierdź hasło", confirm)
            + submit_note + button("Utwórz konto") + link("Masz już konto? Zaloguj się")
            + new('<p class="legal">Zakładając konto, akceptujesz <u>Regulamin</u>. Jak używamy danych: '
                  '<u>Polityka prywatności</u>.<br><em>Tekst roboczy, do zastąpienia po przygotowaniu dokumentów.</em></p>',
                  "nowe: tekst roboczy")
            + "</div>")


def city():
    return (steps(1, "Miasto") + heading("Wybierz swoje miasto",
                                          "Reprezentuj swoje miasto i dołącz do lokalnej społeczności.")
            + field("Szukaj miasta") + '<div class="grid2">' + choice("Przykładów", True) + choice("Podgórki") + "</div>"
            + new('<p class="hint">Twoja nazwa i kilometry z zaliczonych jazd mogą się pojawić w rankingu miasta.</p>')
            + button("Dalej"))


def team():
    return (steps(2, "Ekipa") + heading("Wybierz ekipę", "Możesz dołączyć do istniejącej ekipy albo zrobić to później.")
            + '<div class="stack">' + choice("Ekipa Zmyślona") + choice("Poranne Szprychy", True)
            + choice("Biblioteka na kołach") + "</div>"
            + new('<p class="hint">W rankingu ekipy inni z Twojego miasta zobaczą Twoją nazwę i kilometry.</p>')
            + '<div class="stack">' + button("Dalej") + button("Pomiń na razie", "secondary") + "</div>")


def event():
    card = ('<div class="tile ev"><b class="evname">Wiosna na dwóch kołach</b>'
            '<span>1 marca – 31 maja · wydarzenie ogólne</span></div>')
    seen = ('<div class="tile see">'
            + row_icon("ui-eye", "Ranking wydarzenia zobaczą tylko uczestnicy:",
                       "Twoja nazwa, kilometry, liczba jazd, miejsce")
            + '<p class="small">W rankingu nie ma e-maila, trasy ani mapy.</p></div>')
    body = (card + seen
            + '<p class="hint">Liczą się tylko jazdy po dołączeniu. Możesz się wypisać. „Nie teraz” niczego nie blokuje.</p>'
            + '<p class="small">Ranking miasta jest osobny: Twoją nazwę i kilometry mogą w nim zobaczyć zalogowani z Twojego miasta, także jeśli aplikacja jeszcze go nie pokazuje.</p>'
            + '<p class="small">Organizator i administrator 4VELO widzą Twoje trasy, także z jazd poza wydarzeniem, '
            'i mogą usunąć błędną jazdę z rankingu.</p>' + link("<b>Więcej o prywatności</b>")
            + '<div class="stack">' + button("Dołączam", "secondary", False) + button("Nie teraz", "secondary", False) + "</div>")
    return (steps(3, "Wydarzenie") + new(heading("Dołączyć do wydarzenia?", "Wybór należy do Ciebie.")
                                         + body, "nowy ekran"))


def leave():
    page = (back() + '<div class="tile ev"><b class="evname">Wiosna na dwóch kołach</b>'
            '<span>1 marca – 31 maja · wydarzenie ogólne</span></div>'
            + rows([("Twój udział", "od 3 marca"), ("Kilometry w wydarzeniu", "124 km")])
            + button("Wypisz się", "secondary", False))
    sheet = ('<div class="scrim"></div><div class="sheet">'
             + new('<h2>Wypisać się z wydarzenia?</h2>'
                   '<p>Znikniesz z rankingu tego wydarzenia, a <b>124 km</b> przestanie się w nim liczyć.</p>'
                   '<p>Twoje jazdy zostają. Rankingi miasta i ekipy się nie zmieniają.</p>'
                   '<p>Po ponownym dołączeniu kilometry w wydarzeniu liczą się od zera.</p>'
                   '<div class="stack">' + button("Wypisz się", "primary", False)
                   + button("Zostaję", "secondary", False) + "</div>", "propozycja")
             + "</div>")
    return page + sheet


def ready():
    return (steps(4, "Gotowe") + '<div class="bleed">' + hero(144) + "</div>"
            + heading("Gotowy do jazdy", "Sprawdź wybór, włącz GPS i rozpocznij swoją historię w 4VELO.")
            + rows([("Zawodnik", "ola_na_kole"), ("Miasto", "Przykładów"), ("Ekipa", "Poranne Szprychy")])
            + new(rows([("Wydarzenie", "Nie teraz")]), "nowe: wiersz")
            + button("Wchodzę do 4VELO"))


def disclosure(lang="pl"):
    t = {
        "pl": dict(back="Wróć", title="Lokalizacja w tle",
                   lead="<b>4VELO zbiera dane o lokalizacji, aby zapisywać trasę, dystans i prędkość Twojej jazdy, "
                        "także gdy aplikacja działa w tle, jest zamknięta lub ekran jest wygaszony.</b>",
                   when="<b>Kiedy:</b> tylko od „Rozpocznij zapis” do „Zakończ”.",
                   who="Dokąd trafia",
                   parts=[("W czasie jazdy", ["Na serwer 4VELO, już w czasie jazdy.",
                                              "Obsługa organizatora może wtedy widzieć Twoją pozycję."]),
                          ("Po jeździe", ["Administratorzy i moderatorzy organizatora z Twojego miasta oraz "
                                          "administrator 4VELO widzą Twoją nazwę, całą trasę (także początek "
                                          "i koniec, np. przy domu), czas i dystans.",
                                          "Mogą trasę pobrać.", "Trasa zostaje na serwerze."]),
                          ("Inni uczestnicy", ["Nie widzą Twojej trasy.",
                                               "Może ona zasilać zbiorczą mapę popularnych dróg, bez nazw."])],
                   next="Telefon zapyta teraz o lokalizację, a potem o ustawienie „Zezwalaj zawsze”.",
                   yes="Zgadzam się, dalej", no="Nie zgadzam się",
                   legal="Tekst roboczy. <u>Polityka prywatności</u> (w przygotowaniu)."),
        "en": dict(back="Back", title="Location in the background",
                   lead="<b>4VELO collects location data to record the route, distance and speed of your ride, "
                        "even when the app is in the background, closed or the screen is off.</b>",
                   when="<b>When:</b> only from “Start recording” until you finish the ride.",
                   who="Where it goes",
                   parts=[("During the ride", ["To the 4VELO server, already during the ride.",
                                               "The organiser’s staff may see your position then."]),
                          ("After the ride", ["The organiser’s administrators and moderators for your city and "
                                              "the 4VELO administrator can see your name, the whole route "
                                              "(including where it starts and ends, e.g. at home), time and distance.",
                                              "They can download the route.", "The route stays on the server."]),
                          ("Other riders", ["They cannot see your route.",
                                            "It may feed a combined map of popular roads, without names."])],
                   next="Your phone will now ask about location, then about the “Allow all the time” setting.",
                   yes="I agree, continue", no="I don’t agree",
                   legal="Draft text. <u>Privacy policy</u> (in preparation)."),
    }[lang]
    parts = "".join(f'<h3>{head}</h3>{bullets(items)}' for head, items in t["parts"])
    scroll = (heading(t["title"]) + f'<p class="lead">{t["lead"]}</p><p class="when">{t["when"]}</p>'
              + f'<h2>{t["who"]}</h2>' + parts + f'<p class="hint">{t["next"]}</p>'
              + f'<p class="legal"><em>{t["legal"]}</em></p>')
    buttons = button(t["yes"], "primary", False) + button(t["no"], "secondary", False)
    label = "nowy ekran" if lang == "pl" else "new · English"
    # Treść się przewija, przyciski stoją zawsze na dole.
    return (back(t["back"]) + f'<div class="scroll">{new(scroll, label)}</div>'
            + f'<div class="footer">{buttons}</div>')


def always():
    mock = ('<div class="sys"><small>Przykład ustawień telefonu</small><b>Lokalizacja · 4VELO</b>'
            '<div class="radio on"><i></i>Zezwalaj zawsze</div><div class="radio"><i></i>Tylko podczas używania</div>'
            '<div class="radio"><i></i>Zawsze pytaj</div><div class="radio"><i></i>Nie zezwalaj</div></div>')
    return back() + new(heading("Jeszcze jeden krok", "Otworzą się ustawienia telefonu. Wybierz <b>„Zezwalaj zawsze”</b> "
                                                      "i wróć do 4VELO przyciskiem Wstecz.")
                        + mock + '<p class="hint">Bez tego jazda może się urwać po zgaszeniu ekranu.</p>'
                        + '<div class="stack">' + button("Otwórz ustawienia") + button("Nie teraz", "secondary", False) + "</div>",
                        "nowy ekran")


def state(title, body, have, primary, secondary, note):
    return (back() + new(f'<div class="bigicon">{icon("gps-weak", 40, "var(--mark)")}</div>' + heading(title, body)
                         + rows(have) + f'<p class="hint">{note}</p>'
                         + '<div class="stack">' + button(primary) + button(secondary, "secondary", False) + "</div>",
                         "nowy ekran"))


def partial():
    return state("Zapis może się przerwać",
                 "4VELO ma lokalizację tylko wtedy, gdy jest na ekranie.",
                 [("Przy otwartej aplikacji", "Włączona"), ("W tle", "Wyłączona"), ("Dokładna", "Włączona")],
                 "Otwórz ustawienia", "Wejdź bez tego",
                 "W ustawieniach: Uprawnienia → Lokalizacja → „Zezwalaj zawsze”. Po powrocie sprawdzimy jeszcze raz.")


def coarse():
    return state("Dokładna lokalizacja jest wyłączona",
                 "Trasa będzie niedokładna albo w ogóle się nie zapisze.",
                 [("Przy otwartej aplikacji", "Włączona"), ("W tle", "Włączona"), ("Dokładna", "Wyłączona")],
                 "Otwórz ustawienia", "Wejdź bez tego",
                 "W ustawieniach aplikacji, w zgodzie na lokalizację, włącz dokładną lokalizację.")


def denied():
    return state("Bez lokalizacji nie zapiszemy jazdy",
                 "Możesz wejść i rozejrzeć się po 4VELO. Zapytamy ponownie, gdy wybierzesz „Rozpocznij zapis”.",
                 [("Przy otwartej aplikacji", "Wyłączona"), ("W tle", "Wyłączona")],
                 "Otwórz ustawienia", "Kontynuuj bez GPS",
                 "Gdy telefon nie pokazuje już pytania, włączysz lokalizację tylko w ustawieniach. "
                 "Później także przez „Sprawdź GPS” na ekranie Start.")


def tabs():
    items = [("nav-today", "Dzisiaj", ""), ("nav-explore", "Odkrywaj", ""), ("start", "Start", "start"),
             ("nav-teams", "Klub", ""), ("nav-account", "Ty", "")]
    names = {"nav-explore": "nav-map", "start": "ui-play"}
    cells = "".join(
        f'<div class="tab {cls}">{icon(names.get(n, n), color="#3e5425" if cls else "var(--soft)")}<span>{l}</span></div>'
        for n, l, cls in items)
    return f'<div class="tabband"><div class="rail">{cells}</div></div>'


def start(risk=False):
    note = ""
    if risk:
        note = notice("<b>Zapis jazdy może się przerwać</b><p>Telefon nie pozwala 4VELO na stałą lokalizację. "
                      "Zobacz „Sprawdź GPS” poniżej.</p>")
    return (f'<div class="startlogo">{logo()}</div><h1 class="title">Przygotowanie jazdy</h1>' + note
            + notice("Pomiar GPS włączy się po starcie. Telefon zapyta o zgodę na lokalizację.")
            + '<div class="stack">' + button(f'<span class="lead-ic">{icon("ui-play", color="currentColor")}</span>Rozpocznij zapis', "start", False)
            + button("Sprawdź GPS", "secondary")
            + button(f'<span class="lead-ic">{icon("ui-arrow-left", color="currentColor")}</span>Wróć do Dzisiaj', "secondary", False)
            + "</div>")


def resume():
    return (steps(2, "Ekipa") + new(notice("<b>Kończymy zakładanie konta</b><p>Miasto już wybrane: Przykładów. "
                                           "<u>Zmień miasto</u></p>"), "nowe: powrót po przerwaniu")
            + heading("Wybierz ekipę", "Możesz dołączyć do istniejącej ekipy albo zrobić to później.")
            + '<div class="stack">' + choice("Ekipa Zmyślona") + choice("Poranne Szprychy")
            + choice("Biblioteka na kołach") + "</div>"
            + '<div class="stack">' + button("Dalej", "disabled") + button("Pomiń na razie", "secondary") + "</div>")


JEST = "JEST · bez zmian"
MIX = "JEST · w ramce: NOWE"
NOWY = "NOWY EKRAN"
NOC = "NOC · NOWE (dziś tylko dzień)"
BIG_TEXT = "TEKST 200% · "


def screens():
    """nazwa -> (treść, etykieta, noc, skala tekstu, pasek zakładek)"""
    s = {}

    def add(name, body, tag, night=False, scale=1, tab=False):
        s[name] = (body, tag, night, scale, tab)

    add("01-powitanie", welcome(), JEST)
    add("02-rejestracja", register(), MIX)
    add("03-rejestracja-noc", register(), NOC + " · w ramce: NOWE", night=True)
    add("04-adres-zajety", register(errors={"email": "Tego adresu nie można użyć. Jeśli to Twoje konto, zaloguj się."}), MIX)
    add("05-slabe-haslo", register(password="••••••••", errors={
        "password": "To hasło jest zbyt popularne. Wybierz inne."}), MIX)
    add("06-za-duzo-prob", register(top=new(message("Nie można teraz założyć konta",
                                                    "Za dużo prób. Spróbuj ponownie za 12 minut."), "nowe: tytuł")), MIX)
    add("07-brak-sieci", register(top=message("Brak połączenia z serwerem", "Sprawdź internet i spróbuj ponownie.",
                                              "ui-offline")), MIX)
    add("08-tekst200-slabe-haslo", register(password="••••••••", errors={
        "password": "To hasło jest zbyt popularne. Wybierz inne."}), BIG_TEXT + "w ramce: NOWE", scale=2)
    add("09-miasto", city(), MIX)
    add("10-ekipa", team(), MIX)
    add("11-ekipa-noc", team(), NOC, night=True)
    add("12-wydarzenie", event(), NOWY + " · do decyzji")
    add("13-wydarzenie-noc", event(), NOWY + " · NOC", night=True)
    add("14-wydarzenie-tekst200", event(), BIG_TEXT + NOWY, scale=2)
    add("14b-wypisz-sie", leave(), NOWY + " · PROPOZYCJA")
    add("15-gotowe", ready(), MIX)
    add("16-lokalizacja-pl", disclosure(), NOWY + " · przed pytaniem telefonu")
    add("17-lokalizacja-en", disclosure("en"), "NEW SCREEN · English")
    add("18-lokalizacja-noc", disclosure(), NOWY + " · NOC", night=True)
    add("19-lokalizacja-tekst200", disclosure(), BIG_TEXT + NOWY, scale=2)
    add("20-zezwalaj-zawsze", always(), NOWY)
    add("21-zgoda-czesciowa", partial(), NOWY + " · tylko przy używaniu")
    add("22-przyblizona", coarse(), NOWY + " · przybliżona")
    add("23-odmowa", denied(), NOWY + " · odmowa i powrót")
    add("24-start", start(), JEST, tab=True)
    add("25-start-noc-bez-tla", start(risk=True), NOC, night=True, tab=True)
    add("26-powrot-po-przerwaniu", resume(), MIX)
    return s


CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:360px}
body{font-family:IS;font-size:calc(16px*var(--s));line-height:1.35;color:var(--ink);-webkit-font-smoothing:antialiased;
--s:1;--ink:#171d21;--soft:#28221c;--bg:linear-gradient(#fffaf4,#fffaf4 40%,#f7ecdd);--paper:#fffaf4;--line:#d5c2ab;
--field:#fffdfa;--fb:#876e55;--mark:#854811;--err:#8e2921;--tile:linear-gradient(#fffdf8,#f1e2ce);--edge:#fffdf9;--new:#1b5f8f}
body.night{--ink:#fff5e6;--soft:#fff5e6;--bg:linear-gradient(#22272c,#14181b);--paper:#1c2125;--line:#555c56;
--field:#272e33;--fb:#857459;--mark:#ffe0a6;--err:#ffb4a6;--tile:linear-gradient(#272e33,#272e33);--edge:#4b514e;--new:#8ec5ec}
.phone{position:relative;width:360px;min-height:800px;background:var(--bg);padding:52px 21.6px 20px;display:flex;flex-direction:column}
.phone.tabbed{padding-left:19.8px;padding-right:19.8px;padding-bottom:96px}
.tag{position:absolute;left:0;right:0;top:0;height:28px;background:#28221c;color:#fff5e6;font-size:12px;font-weight:700;text-align:center;line-height:28px}
.sbar{position:absolute;left:12px;right:12px;top:30px;display:flex;justify-content:space-between;font-size:12px}
b,h1,strong{font-weight:700}
h1{font-size:calc(30.96px*var(--s));line-height:1.2;letter-spacing:-.04em}
body[style] h1{font-size:calc(30.96px*min(var(--s),1.3))}
h1.title{font-size:calc(32px*min(var(--s),1.3));margin-bottom:11px}
p{margin:0}
.logo{width:150px;height:34.4px;object-fit:contain}
.night .logo{filter:brightness(0) invert(.95)}
.center{display:flex;justify-content:center;margin:12px 0 24px}
.startlogo{padding:12px 0}.startlogo .logo{width:191px;height:44px;object-fit:contain;object-position:left}
.top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;column-gap:16px;min-height:56px;margin-bottom:8px}
.back{display:flex;align-items:center;gap:4px;min-height:48px;margin-left:-6px}
.steprow{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:16px;font-size:calc(15px*var(--s))}
.track{height:6px;border-radius:3px;background:var(--line);margin:6px 0 22px;overflow:hidden}
.track i{display:block;height:100%;background:var(--mark)}
.heading{margin-bottom:12px}.heading p{margin-top:12px}
.eyebrow{font-weight:700;font-size:calc(12.8px*var(--s));letter-spacing:1.8px;text-transform:uppercase;color:var(--mark);margin-bottom:10px}
.centered{text-align:center;margin:20px 0}
.stack{display:flex;flex-direction:column;gap:12px}
.push{margin-top:auto;width:90%;align-self:center}
.flabel{display:block;margin-bottom:5px}
.field{display:flex;align-items:center;min-height:48px;border:1px solid var(--fb);border-radius:12px;background:var(--field);padding:10px 13px}
.val{flex:1;min-width:0;overflow-wrap:anywhere}
.trail{font-weight:700;text-decoration:underline;padding-left:10px}
.invalid{border:2px solid var(--err)}
.ferror{display:block;color:var(--err);font-size:calc(12.8px*var(--s));margin-top:6px}
.hint{font-size:calc(14px*var(--s));margin:8px 0 12px;border-left:3px solid var(--mark);padding:2px 10px}
.fw .new{margin-top:12px}.fw .hint{margin:0}
.legal{font-size:calc(13px*var(--s));text-align:center;margin-top:8px}
.small{font-size:calc(14px*var(--s));margin-top:8px}
.btn{position:relative;display:flex;align-items:center;justify-content:center;text-align:center;min-height:52px;border-radius:48px;
border:2px solid var(--edge);padding:10px 32px;font-weight:700;font-size:calc(18.4px*var(--s));line-height:1.2;width:100%}
.lead-ic{position:absolute;left:8%;top:0;bottom:0;display:flex;align-items:center}
.arrow{position:absolute;right:7%;top:0;bottom:0;display:flex;align-items:center}
.btn.primary{background:linear-gradient(#fff9ee,#edd8bd 47%,#d1af84);color:#28221c;box-shadow:0 2px 1px #b98550,0 6px 7px #54371744}
.btn.secondary{background:linear-gradient(#fffefa,#f8ebd9);color:#28221c;box-shadow:0 2px 1px #b69770,0 4px 6px #54371733}
.btn.start{background:linear-gradient(#e6ecd8,#bccb94);color:#3e5425;box-shadow:0 2px 1px #576f34,0 6px 7px #54371744}
.btn.disabled{background:#e9e1d8;color:#5e5550;border-color:#ede6dd}
.night .btn.primary,.night .btn.secondary{background:#6a4f37;border-color:#857459;color:#fff5e6;box-shadow:0 3px 4px #0008}
.night .btn.start{background:#30412b;border-color:#857459;color:#def1bd}
.night .btn.disabled{background:#272e33;color:#b9b2a8;border-color:#4b514e}
.btn+.link,.link{display:block;text-align:center;text-decoration:underline;min-height:48px;line-height:48px}
body[style] .link{line-height:1.35;padding:8px 0}
.notice{border-left:3px solid var(--mark);background:var(--paper);padding:8px 12px;margin:0 0 12px}
.notice.error{border:1px solid var(--err);border-left-width:3px}
.msg{display:flex;gap:12px;align-items:flex-start;margin-bottom:16px}.msg .ic{margin-top:4px}
.grow{flex:1;min-width:0}.ok{text-decoration:underline}
.tile{border:1px solid var(--edge);border-radius:18px;background:var(--tile);box-shadow:0 2px 3px #55341655}
.choice{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:56px;padding:8px 13.6px}
.picked{box-shadow:inset 0 0 0 2px #784718,0 2px 3px #55341655}
.night .picked{box-shadow:inset 0 0 0 2px #ffe0a6}.night .picked .ic{background:#ffe0a6!important}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}
.stack+.stack,.stack+.new,.new+.stack{margin-top:14px}
.fw{display:block}
.ev{padding:9px 14px;margin-bottom:6px}.ev span{display:block}.evname{font-size:calc(18px*var(--s))}
.see{padding:10px 14px}
.irow{display:flex;gap:12px;align-items:flex-start;margin-bottom:10px}.irow .ic{margin-top:2px}
.sum{padding:0 16px;margin:4px 0 12px}
.srow{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:16px;padding:12px 0;border-bottom:1px solid var(--line)}
.srow:last-child{border-bottom:0}
.hero{position:relative;overflow:hidden;width:360px;margin-left:-21.6px}
.hero img{position:absolute;width:auto;height:100%;min-width:100%;object-fit:cover;object-position:68% 45%}
.hero i{position:absolute;inset:0;background:linear-gradient(var(--paper),transparent 10%,transparent 85%,var(--paper))}
.bleed{margin:-10px 0 8px}
.bigicon{margin:4px 0 10px}
h2{font-size:calc(17px*min(var(--s),1.5));line-height:1.25;margin:0 0 4px}
h3{font-size:calc(14px*var(--s));margin:4px 0 0;color:var(--mark)}
ul{padding-left:1.25em;font-size:calc(14px*var(--s));line-height:1.3}
.when{font-size:calc(14px*var(--s));margin-bottom:8px}
.phone.pinned{height:800px;padding-bottom:10px}
.pinned .top{flex:none;margin-bottom:0;min-height:48px}
.scroll{flex:1;min-height:0;overflow:hidden;margin:0 -10px;padding:0 10px}
.scroll .heading{margin-bottom:6px}.scroll .heading h1{font-size:calc(26px*min(var(--s),1.3))}
.scroll .lead{margin-bottom:6px;font-size:calc(15px*var(--s));line-height:1.3}
.scroll .hint{margin:8px 0 4px}
.scroll .new{margin-top:8px;margin-bottom:0;padding-top:6px}
body:not([style]) .scroll ul{line-height:1.25}body:not([style]) .scroll h3{margin-top:2px}body:not([style]) .scroll .hint{margin-top:5px;font-size:13px}
.footer{flex:none;display:flex;flex-direction:column;gap:8px;padding-top:8px;border-top:1px solid var(--line)}
.footer .btn{min-height:48px;padding:6px 16px;font-size:calc(18.4px*min(var(--s),1.3))}
.scrim{position:absolute;left:0;right:0;top:28px;bottom:0;background:#0008}
.sheet{position:absolute;left:8px;right:8px;bottom:8px;border-radius:24px;background:var(--paper);padding:8px 14px 10px}
.sheet h2{font-size:calc(20px*var(--s));margin:4px 0 10px}.sheet p{margin-bottom:10px}
.lead{margin-bottom:14px}
.sys{border:1px solid var(--line);border-radius:14px;background:#f1f1f4;color:#1b1b1f;padding:12px 14px;margin:4px 0 6px;font-family:system-ui}
.sys small{display:block;font-size:11px;color:#555;margin-bottom:4px}
.radio{display:flex;align-items:center;gap:10px;min-height:36px}
.radio i{width:18px;height:18px;border-radius:9px;border:2px solid #555;flex:none}
.radio.on{font-weight:700}.radio.on i{border:6px solid #2f4ea0}
.ic{display:inline-block;flex:none;-webkit-mask-size:contain;-webkit-mask-repeat:no-repeat;mask-size:contain;mask-repeat:no-repeat}
.new{position:relative;border:2px dashed var(--new);border-radius:10px;padding:12px 4px 4px;margin:12px -6px 12px}
.pill{position:absolute;top:-10px;right:8px;background:var(--new);color:var(--paper);font-size:11px;font-weight:700;line-height:18px;padding:0 8px;border-radius:9px;text-transform:uppercase}
.tabband{position:absolute;left:0;right:0;bottom:0;padding:8px 3px 10px;background:#f7ecdd;border-top:1px solid var(--line)}
.rail{display:flex;gap:2px;padding:2px;border:1px solid #fffdf9;border-radius:20px;background:linear-gradient(#fffaf3,#e9daca);box-shadow:0 4px 3px #5534164d}
.tab{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:54px;font-size:11.5px;color:#28221c;border:2px solid transparent;border-radius:16px}
.tab.start{background:linear-gradient(#e6ecd8,#bccb94);color:#3e5425;font-weight:700;border-color:#3e5425}
.night .tabband{background:#14181b;border-color:#555c56}
.night .rail{background:#272e33;border-color:#4b514e}.night .tab{color:#fff5e6}.night .tab.start{color:#3e5425}
.fold{position:absolute;left:0;right:0;top:800px}
.fold:before,.fold:after{content:"";position:absolute;top:-1px;width:14px;border-top:3px solid var(--new)}
.fold:before{left:0}.fold:after{right:0}
"""

# Sprawdzenie układu: nic nie wystaje w bok i żaden napis nie jest ucięty.
FIT = """() => [...document.querySelectorAll('.phone *:not(.hero):not(.hero *):not(.tabband):not(.fold):not(.fold *)')]
  .filter(e => e.getBoundingClientRect().right > 360.5 || e.getBoundingClientRect().left < -0.5
               || (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline'))
  .map(e => (e.className || e.tagName) + ': ' + e.textContent.slice(0, 40))"""


def main():
    OUT.mkdir(exist_ok=True)
    only = sys.argv[1:]
    pages = screens()
    fonts = "".join(
        f'@font-face{{font-family:IS;font-weight:{w};src:url({uri(ASSETS / "fonts" / f"InstrumentSans-{n}.ttf", "font/ttf")})}}'
        for n, w in (("Regular", 400), ("Bold", 700)))
    masks = "".join(f".i-{n}{{-webkit-mask-image:url({u});mask-image:url({u})}}" for n, u in ICONS.items())
    report = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge")
        try:
            page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT}, device_scale_factor=3)
            page.route("**/*", lambda route: route.abort())  # plansza nie sięga do sieci
            for name, (body, tag, night, scale, tab) in pages.items():
                if only and not any(name.startswith(o) for o in only):
                    continue
                style = f' style="--s:{scale}"' if scale != 1 else ""
                page.set_content(
                    f'<!doctype html><meta charset="utf-8"><style>{fonts}{CSS}{masks}</style>'
                    f'<body class="{"night" if night else ""}"{style}><div class="phone{" tabbed" if tab else ""}'
                    f'{" pinned" if "class=\"scroll\"" in body else ""}">'
                    f'<div class="tag">{tag}</div><div class="sbar"><span>9:41</span><span>LTE 84%</span></div>'
                    f'{body}{tabs() if tab else ""}</div>', wait_until="load")
                page.evaluate("document.fonts.ready")
                height = page.evaluate("document.querySelector('.phone').offsetHeight")
                if height > HEIGHT:
                    page.evaluate("document.querySelector('.phone').insertAdjacentHTML('beforeend',"
                                  "'<div class=\"fold\"></div>')")
                report[name] = {"height": height, "outside": page.evaluate(FIT)}
                page.screenshot(path=OUT / f"{name}.png", full_page=True)
                hidden = page.evaluate("(e => e ? e.scrollHeight - e.clientHeight : 0)(document.querySelector('.scroll'))")
                report[name]["scroll"] = hidden
                if hidden > 0:  # drugi obraz: cała treść rozwinięta, przyciski pod nią
                    page.add_style_tag(content=".phone.pinned{height:auto}.scroll{flex:none;overflow:visible}")
                    page.screenshot(path=OUT / f"{name}-calosc.png", full_page=True)
        finally:
            browser.close()
    for name, result in report.items():
        print(name, json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    # Ikony zakładek muszą być znane przed zbudowaniem masek CSS.
    tabs()
    main()
