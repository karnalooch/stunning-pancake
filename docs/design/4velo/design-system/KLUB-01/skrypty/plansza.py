"""Plansza KLUB-01: wydarzenie w zakładce Klub i ekran Dzisiaj (360 x 800 dp, 3x).

Uruchomienie: python plansza.py [początek-nazwy ...]  (playwright i zainstalowany Edge, jedna
przeglądarka, zamykana po pracy, bez sieci). Kolory, font, przyciski i kafelki pochodzą z
generatora UKLAD-JAZDY-01, pasek zakładek i Dzisiaj z mobile/ na main. Nazwy, daty i liczby są
zmyślone. Ekran, którego treść się przewija, ma drugi plik „-calosc” z całą treścią.
"""
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BOARD = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOARD.parent / "UKLAD-JAZDY-01" / "skrypty"))
import plansza as base  # noqa: E402

OUT = BOARD / "ekrany"
EVENT, DATES = "Zimowe kilometry", "4 stycznia – 28 lutego"
# miejsce, nazwa, kilometry, liczba jazd, czy to ja
RANKING = [(1, "Kasia z Górki", 214, "14 jazd", False), (2, "szprycha_7", 187, "11 jazd", False),
           (3, "ola_na_kole", 124, "9 jazd", True), (4, "Testowy Tadek", 96, "8 jazd", False),
           (5, "mokry_rower", 41, "3 jazdy", False)]


# Oko z zatwierdzonej planszy PIERWSZA-JAZDA-01 (ekran dołączenia do wydarzenia).
base.ICONS["ui-eye"] = base.uri(BOARD.parent / "PIERWSZA-JAZDA-01" / "ikony" / "ui-eye@3x.png")
_find = base.icon_path
base.icon_path = lambda name: (BOARD.parent / "PIERWSZA-JAZDA-01" / "ikony" / "ui-eye@3x.png") if name == "ui-eye" else _find(name)


class Screen(base.Screen):
    def t(self, text, size=16, cap=None, tag="p", cls=""):
        cls = f' class="{cls}"' if cls else ""
        return f'<{tag}{cls} style="font-size:{self.px(size, cap)}">{text}</{tag}>'

    def head(self, text):
        return self.t(text, 20, 1.4, "h2")

    def page(self, body, tab=None, footer="", overlay=""):
        foot = f'<div class="footer">{footer}</div>' if footer else ""
        bar = self.tabs(tab) if tab else ""
        return f'<div class="scroll"><div class="content">{body}</div></div>{foot}{bar}{overlay}'

    def tabs(self, active):
        items = (("today", "nav-today", "Dzisiaj"), ("discover", "nav-map", "Odkrywaj"), ("start", "ui-play", "Start"),
                 ("club", "nav-teams", "Klub"), ("you", "nav-account", "Ty"))
        cells = []
        for key, name, label in items:
            cls = "tab" + (" start" if key == "start" else "") + (" on" if key == active else "")
            color = "#3e5425" if key == "start" else None
            cells.append(f'<div class="{cls}">{base.icon(name, 24, color)}'
                         f'<span style="font-size:{self.px(11.5)}">{label}</span></div>')
        return f'<div class="tabband{" two" if self.s > 1 else ""}"><div class="navrail">{"".join(cells)}</div></div>'

    def top(self, text):
        return (f'<div class="top">{self.t(text, 36, 1.3, "h1")}'
                f'<span class="round face">{base.icon("ui-koronka", 28)}</span></div>')

    def event_tile(self, *extra):
        return (f'<div class="tile block">{self.t(EVENT, 20, 1.5, "b")}{self.t(DATES, 15)}{"".join(extra)}</div>')

    def city(self):
        return (self.head("Twoje miasto")
                + f'<div class="tile block">{self.t("Przykładów", 18, None, "b")}</div>')

    def club(self, content, overlay=""):
        return self.page(self.top("Klub") + self.head("Wydarzenie") + content, "club", overlay=overlay)

    # --- stany wydarzenia ------------------------------------------------------------
    def card(self):
        return self.club(self.event_tile(self.t("Liczą się kilometry z jazd po dołączeniu."),
                                         self.t("Ranking testowy, bez nagród", 15, None, "p", "mark-line"),
                                         self.button("Zobacz i dołącz", "primary")) + self.city())

    def consent(self):
        body = (self.back() + self.t("Dołączyć do wydarzenia?", 30, 1.3, "h1")
                + self.t(f"<b>{EVENT}</b><br>{DATES}", 16, None, "p", "gap")
                + f'<div class="tile block seen">{base.icon("ui-eye", 28)}'
                + self.t("Ranking wydarzenia zobaczą tylko uczestnicy:", 16, None, "b")
                + self.t("<li>Twoja nazwa</li><li>kilometry</li><li>liczba jazd</li><li>miejsce</li>", 16, None, "ul")
                + self.t("W rankingu nie ma e-maila, trasy ani mapy.", 15) + "</div>"
                + self.t("Liczą się tylko jazdy po dołączeniu. Możesz się wypisać.", 15, None, "p", "gap")
                + self.t("Ranking miasta jest osobny: Twoją nazwę i kilometry mogą w nim zobaczyć zalogowani z Twojego miasta, także jeśli aplikacja jeszcze go nie pokazuje.", 15)
                + self.t("Organizator i administrator 4VELO widzą Twoje trasy, także z jazd poza wydarzeniem, "
                         "i mogą usunąć błędną jazdę z rankingu.", 15)
                + self.t("Więcej o prywatności", 16, None, "span", "more"))
        buttons = self.button("Dołączam", "secondary") + self.button("Nie teraz", "secondary")
        return self.page(body, footer=buttons)

    def rows(self):
        out = []
        for place, name, km, rides, me in RANKING:
            pill = self.t("Ty", 13, 1.5, "span", "pill") if me else ""
            out.append(f'<div class="tile rank{" me" if me else ""}{" big" if self.s > 1 else ""}">'
                       f'{self.t(f"{place}.", 18, 1.5, "b", "place")}'
                       f'<div class="grow">{self.t(name, 16, None, "b")}{pill}{self.t(rides, 14, 1.5)}</div>'
                       f'{self.t(f"{km} km", 20, 1.5, "b", "km")}</div>')
        return "".join(out)

    def joined(self, empty=False, overlay="", rest=""):
        caption = self.t("Ranking testowy, bez nagród", 15, None, "p", "mark-line")
        if empty:
            ranking = (f'<div class="tile block">{self.t("Ranking jest jeszcze pusty", 18, 1.5, "b")}'
                       f'{self.t("Kilometry pojawią się po pierwszej jeździe od dołączenia.")}</div>')
        else:
            ranking = f'<div class="list">{self.rows()}</div>'
        return self.club(self.event_tile(self.t("Bierzesz udział.")) + caption + ranking
                         + self.button("Wypisz się", "secondary") + rest, overlay)

    def whole_tab(self):
        """Zakładka z tym, co jest w niej dziś (ClubAlpine): miasto, wyniki i napis o rankingu miasta."""
        figure = lambda value, label: f'<div>{self.t(value, 20, None, "b")}{self.t(label, 14)}</div>'
        today = (self.city() + self.head("Twoje wyniki")
                 + f'<div class="tile figures">{figure("86,8 km", "dystans")}{figure("6", "aktywności")}</div>'
                 + self.t("Ranking miasta jeszcze nie działa.", 16, None, "p", "notice-line"))
        return self.joined(rest=today)

    def leave(self):
        sheet = (f'<div class="scrim"></div><div class="sheet face">{self.t("Wypisać się z wydarzenia?", 22, 1.4, "h2")}'
                 + self.t("Twoje kilometry przestaną się liczyć i znikniesz z rankingu wydarzenia. "
                          "Jazdy zostają zapisane na serwerze. Ranking miasta się nie zmienia. "
                          "Po ponownym dołączeniu liczysz od zera.")
                 + self.button("Wypisz się", "secondary") + self.button("Zostaję", "secondary") + "</div>")
        return self.joined(overlay=sheet)

    def offline(self):
        return self.club(f'<div class="tile block">{base.icon("ui-offline", 32)}{self.t("Brak sieci", 18, 1.5, "b")}'
                         f'{self.t("Nie udało się pobrać wydarzenia. Zapis jazdy działa bez sieci.")}'
                         f'{self.button("Spróbuj ponownie", "secondary")}</div>' + self.city())

    def no_event(self):
        return self.club(f'<div class="tile block">{self.t("Teraz nie ma wydarzenia", 18, 1.5, "b")}'
                         f'{self.t("Nowe wydarzenie pojawi się tutaj.")}</div>' + self.city())

    def today(self):
        hero = base.uri(base.UI / "hero.png")
        body = (f'<div class="top"><img class="logo" src="{base.uri(base.UI / "logo.png")}" alt="4VELO">'
                f'<span class="round face">{base.icon("ui-koronka", 28)}</span></div>'
                f'<div class="hero"><img src="{hero}"><i></i><div class="words">'
                f'{self.t("Gotowy na jazdę?", 31, 1.3, "h1")}<hr>'
                f'{self.t("Odkrywaj i jedź razem z innymi.", 16, None, "p", "slogan")}</div></div>'
                f'<div class="go">{self.button(base.icon("ui-play", 24, "currentColor") + "Rozpocznij jazdę", "start")}</div>'
                + self.head("Twoja aktywność")
                + f'<div class="tile block">{self.t("Wczoraj", 15)}{self.t("18,6 km · 52 min", 20, 1.5, "b")}</div>')
        return self.page(body, "today")


CSS = base.CSS + """
.phone{padding:28px 0 0}
.scroll{flex:1;min-height:0;overflow:hidden}
.content{padding:8px 16.2px 14px;display:flex;flex-direction:column;gap:10px}
.content>*{flex:none}
.content h2{margin:6px 0 0;line-height:1.2}
.top{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:56px}
.top h1{margin:0}
.round{width:48px;height:48px;border-radius:24px;display:flex;align-items:center;justify-content:center;flex:none}
.block{flex-direction:column;align-items:flex-start;gap:8px;padding:14px 16px}
.block>.btn{align-self:stretch}
.backrow{min-height:48px}
.content>h1{margin:0}
.mark-line{border-left:3px solid var(--mark);padding:2px 10px;font-weight:700}
.seen ul{padding-left:1.3em;align-self:stretch;columns:2 130px}
.seen{position:relative;gap:6px;padding:12px 16px}
.seen>.ic{position:absolute;right:12px;bottom:40px}
.content:has(.seen){gap:6px;padding-bottom:4px}
.btn{flex:none;gap:10px;overflow-wrap:anywhere}
.btn.primary{background:linear-gradient(#fff9ee,#edd8bd 47%,#d1af84);color:#362514;box-shadow:0 2px 1px #b98550,0 6px 7px #54371744;border-radius:48px}
.btn.start{background:linear-gradient(#e6ecd8,#bccb94);color:#3e5425;box-shadow:0 2px 1px #576f34,0 6px 7px #54371744;border-radius:48px;width:100%}
.night .btn.primary,.night .btn.secondary{background:#6a4f37!important;color:#fff5e6!important;border-color:#857459!important}
.night .btn.start{background:#30412b;color:#def1bd;border-color:#857459}
.more{display:flex;align-items:center;min-height:48px;font-weight:700;text-decoration:underline}
.figures{justify-content:flex-start;gap:16px;flex-wrap:wrap;padding:12px 16px}
.figures>div{flex:1 1 40%}
.notice-line{border-left:3px solid var(--mark);padding:6px 12px}
.list{display:flex;flex-direction:column;gap:8px}
.rank{gap:10px}
.rank .place{width:1.6em;flex:none}
.rank .km{white-space:nowrap;font-variant-numeric:tabular-nums}
.rank .grow{overflow-wrap:anywhere}
.rank.big{flex-wrap:wrap}.rank.big .grow{flex-basis:60%}.rank.big .km{flex-basis:100%;text-align:right}
.rank.me{border:3px solid var(--mark)!important;background:var(--mine)!important}
body{--mine:#f4e3c9}body.night{--mine:#4b3521}
.pill{display:inline-block;margin-left:8px;background:var(--mark);color:var(--face);border-radius:10px;padding:0 8px;font-weight:700}
.night .pill{color:#272e33}
.footer{flex:none;display:flex;flex-direction:column;gap:8px;padding:8px 16.2px 12px;border-top:1px solid var(--line)}
.sheet p{margin:0}.sheet h2{margin:0;line-height:1.2}
.scrim{top:0}
.tabband{flex:none;padding:8px 3px 10px;background:#f7ecdd;border-top:1px solid var(--line)}
.navrail{display:flex;flex-wrap:wrap;gap:2px;padding:2px;margin:0 auto;width:98%;border:1px solid #fffdf9;border-radius:20px;background:linear-gradient(#fffaf3,#e9daca);box-shadow:0 4px 3px #5534164d}
.tab{flex:1 1 0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-height:54px;padding:4px 0;border:2px solid transparent;border-radius:16px;line-height:1.2}
.two .tab{flex:1 1 30%}
.tab.on{font-weight:700;background:linear-gradient(#f1e2ce,#fffaf3)}
.tab.start{background:linear-gradient(#e6ecd8,#bccb94);color:#3e5425;font-weight:700}
.night .tabband{background:#14181b}.night .navrail{background:#272e33;border-color:#4b514e}
.night .tab.on{background:#4b3521}.night .tab.start{background:#30412b;color:#def1bd}
.night .tab.start .ic{background:#def1bd!important}
.logo{width:150px;height:34px;object-fit:contain}.night .logo{filter:brightness(0) invert(.95)}
.hero{position:relative;height:238px;margin:0 -16.2px;overflow:hidden}
.hero img{position:absolute;width:100%;height:100%;object-fit:cover;object-position:68% 45%}
.hero i{position:absolute;inset:0;background:linear-gradient(90deg,#fffbf6 8%,#fffaf3f3 27%,#fffaf394 49%,#fffaf300 73%)}
.night .hero img{filter:brightness(.55)}
.night .hero i{background:linear-gradient(90deg,#22272c 8%,#22272cf3 27%,#22272c94 49%,#22272c00 73%)}
.words{position:absolute;left:16.2px;top:22px;width:46%}
.words h1{margin:0}.words hr{width:48px;border:0;border-top:3px solid var(--mark);margin:10px 0}
.go{margin-top:-26px;position:relative}
"""

# Nic nie wystaje w bok, żaden napis nie jest ucięty, okno mieści się na ekranie.
CHECK = """() => {
  const out = [...document.querySelectorAll('.phone *:not(.hero):not(.hero img)')]
    .filter(e => e.getBoundingClientRect().right > 360.5 || e.getBoundingClientRect().left < -0.5
                 || (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline'))
    .map(e => 'w bok: ' + (e.className || e.tagName) + ' ' + e.textContent.slice(0, 30));
  const sheet = document.querySelector('.sheet');
  if (sheet && sheet.getBoundingClientRect().top < 28) out.push('okno wyższe niż ekran');
  return out;
}"""


def screens():
    D, N, BIG = Screen(), Screen(night=True), Screen(scale=2)
    out = {}
    states = (("karta-wydarzenia", lambda s: s.card()), ("przed-dolaczeniem", lambda s: s.consent()),
              ("ranking", lambda s: s.joined()), ("ranking-pusty", lambda s: s.joined(empty=True)),
              ("wypisz-sie", lambda s: s.leave()), ("brak-sieci", lambda s: s.offline()),
              ("brak-wydarzenia", lambda s: s.no_event()), ("dzisiaj", lambda s: s.today()))
    number = 1
    for name, make in states:
        for suffix, screen in (("dzien", D), ("noc", N)):
            out[f"{number:02}-{name}-{suffix}"] = (screen, make(screen))
            number += 1
    for name, make in (("przed-dolaczeniem", states[1][1]), ("ranking", states[2][1]), ("wypisz-sie", states[4][1])):
        out[f"{number:02}-tekst200-{name}"] = (BIG, make(BIG))
        number += 1
    out[f"{number:02}-cala-zakladka-klub"] = (D, D.whole_tab())
    return out


def main():
    OUT.mkdir(exist_ok=True)
    only = sys.argv[1:]
    pages = screens()
    fonts = "".join(
        f'@font-face{{font-family:IS;font-weight:{w};src:url({base.uri(base.ASSETS / "fonts" / f"InstrumentSans-{n}.ttf", "font/ttf")})}}'
        for n, w in (("Regular", 400), ("Bold", 700)))
    masks = "".join(f".i-{n}{{-webkit-mask-image:url({u});mask-image:url({u})}}" for n, u in base.ICONS.items())
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge")
        try:
            page = browser.new_page(viewport={"width": base.WIDTH, "height": base.HEIGHT}, device_scale_factor=3)
            page.route("**/*", lambda route: route.abort())  # plansza nie sięga do sieci
            for name, (screen, body) in pages.items():
                if only and not any(name.startswith(o) for o in only):
                    continue
                page.set_viewport_size({"width": base.WIDTH, "height": base.HEIGHT})
                page.set_content(
                    f'<!doctype html><meta charset="utf-8"><style>{fonts}{CSS}{masks}</style>'
                    f'<body class="{"night" if screen.night else ""}"><div class="phone">{body}</div>', wait_until="load")
                page.evaluate("document.fonts.ready")
                problems = page.evaluate(CHECK)
                page.screenshot(path=OUT / f"{name}.png")
                hidden = page.evaluate("(e => e.scrollHeight - e.clientHeight)(document.querySelector('.scroll'))")
                # Pod oknem „Wypisz się” treść się nie przewija.
                if hidden > 0 and "wypisz" not in name:
                    page.add_style_tag(content="html,body{height:auto;overflow:visible}.phone{height:auto;min-height:800px}.scroll{flex:none;overflow:visible}")
                    page.screenshot(path=OUT / f"{name}-calosc.png", full_page=True)
                print(name, hidden, json.dumps(problems, ensure_ascii=False))
        finally:
            browser.close()


if __name__ == "__main__":
    main()
