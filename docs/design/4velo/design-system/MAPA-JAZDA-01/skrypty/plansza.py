"""Plansza MAPA-JAZDA-01: uzupełnienie UKLAD-JAZDY-02 o stany mapy (360 x 800 dp, 3x).

Uruchomienie: python plansza.py [początek-nazwy ...]  (playwright i zainstalowany Edge, jedna
przeglądarka, zamykana po pracy, bez sieci). Siatka, pola, przyciski i rysunek zmyślonej mapy
pochodzą z generatora UKLAD-JAZDY-02.
"""
import importlib.util
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BOARD = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("uklad02", BOARD.parent / "UKLAD-JAZDY-02" / "skrypty" / "plansza.py")
prev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(prev)
base = prev.base
OUT = BOARD / "ekrany"
MAP = prev.MAP


class Screen(prev.Screen):
    state, zoom = "live", "near"

    def map(self, edit=False, mode="live"):
        if self.state in ("off", "crash"):
            return self.placeholder()
        pen = f'<span class="pen">{base.icon("ui-pencil", 16, "var(--face)")}</span>' if edit else ""
        note = toggle = ""
        marker = f'<img class="marker" src="{prev.MARKER}">'
        if self.state == "restart":
            note = (f'<span class="mapnote low" style="font-size:{self.px(15, 1.5)}">'
                    'Ślad rysuje się od tej chwili. Jazda jest zapisana.</span>')
        if self.state == "wait":
            marker = ""
            note = (f'<span class="waiting" style="font-size:{self.px(20, 1.5)}">'
                    f'{base.icon("gps-searching", 48)}Czekam na GPS</span>')
        elif not edit:
            # Dwa poziomy przybliżenia widać naraz; wybrany jest wypełniony.
            levels = "".join(f'<b class="{"on" if key == self.zoom else ""}">{label}</b>'
                             for key, label in (("near", "Blisko"), ("far", "Daleko")))
            toggle = f'<span class="levels face" style="font-size:{self.px(14, 1.3)}">{levels}</span>'
        credit = f'<span class="credit" style="font-size:{self.px(11, 1.3)}">© OpenMapTiles © OpenStreetMap</span>'
        cls = "mapbox face" + (" editing" if edit else "")
        zoom = 0.55 if self.zoom == "far" else 1
        draw = "wait" if self.state == "wait" else "restart" if self.state == "restart" else "live"
        return (f'<div class="{cls}"><canvas data-draw="{draw}" data-zoom="{zoom}"></canvas>'
                f'{marker}{note}{toggle}{credit}{pen}</div>')

    def placeholder(self):
        if self.state == "off":
            title, text, action = ("Mapa jest wyłączona",
                                   "Po włączeniu dostawca OpenFreeMap zobaczy adres IP telefonu i oglądany obszar.",
                                   "Włącz mapę")
        else:
            title, text, action = ("Mapa wyłączyła się po błędzie", "Zapis jazdy trwa dalej.", "Włącz mapę ponownie")
        icon = base.icon("ui-alert" if self.state == "crash" else "nav-map", 40)
        head = f'{icon}<b style="font-size:{self.px(20, 1.5)}">{title}</b>'
        # Przy dużym tekście zdanie i przycisk muszą się zmieścić: bez ikony, a przy wyłączonej także bez tytułu.
        if self.s > 1:
            head = "" if self.state == "off" else f'<b style="font-size:{self.px(20, 1.5)}">{title}</b>'
        return (f'<div class="mapbox face mapoff">{head}'
                f'<p style="font-size:{self.px(16)}">{text}</p>{self.button(action)}</div>')

    def grid(self, fields, edit=False, states=None, mode="live"):
        html = super().grid(fields, edit, states)
        if self.state in ("off", "crash") and self.s > 1:
            # Zdanie i przycisk są ważniejsze niż dwa pola: pola schodzą niżej, obszar się przewija.
            html = html.replace('class="lay-new big-text', 'class="lay-new big-text scrolls off200', 1)
        return html

    def show(self, state="live", zoom="near"):
        self.state, self.zoom = state, zoom
        html = self.page(MAP, 1)
        if state == "wait":
            base.icon("gps-searching")
            html = html.replace("i-gps-good", "i-gps-searching").replace(">27,5<span", ">—<span").replace(">32,4<span", ">0,0<span")
        self.state, self.zoom = "live", "near"
        return html

    def pager(self, active=0, count=2, can_add=True, can_remove=True, pressed=None):
        def key(icon, enabled):
            return f'<span class="key face{"" if enabled else " off"}">{base.icon(icon, 24)}</span>'

        def word(icon, label, enabled):
            cls = "face" + ("" if enabled else " off")
            return f'<span class="{cls}">{base.icon(icon, 20)}{label}</span>'

        return (f'<div class="pager">{key("ui-arrow-left", active > 0)}'
                f'<b style="font-size:{self.px(15, 1.3)}">Ekran {active + 1} z {count}</b>'
                f'{key("ui-arrow-right", active < count - 1)}</div>'
                f'<div class="pole-actions screens" style="font-size:{self.px(15, 1.3)}">'
                f'{word("ui-plus", "Dodaj ekran", can_add)}{word("ui-minus", "Usuń ekran", can_remove)}</div>')

    def settings(self):
        def row(label, detail="", value=""):
            detail_html = f'<small style="font-size:{self.px(15.04)}">{detail}</small>' if detail else ""
            side = f'<span class="now" style="font-size:{self.px(16, 1.5)}">{value}</span>' if value else base.icon("ui-arrow-right", 24)
            stack = " stack" if self.s > 1 else ""
            return (f'<div class="tile{stack}"><span class="grow"><b style="font-size:{self.px(16)}">{label}</b>'
                    f'{detail_html}</span>{side}</div>')

        head = lambda text: f'<h2 style="font-size:{self.px(20, 1.4)}">{text}</h2>'
        new = (head("Mapa") + '<div class="rows">'
               + row("Mapa w czasie jazdy", "Dostawca OpenFreeMap widzi adres IP telefonu i oglądany obszar.", "Wł.")
               + row("Nie wygaszaj ekranu przy mapie", "Tylko na ekranie mapy. Zużywa więcej baterii.", "Wł.")
               + "</div>")
        rides = (head("Jazdy") + '<div class="rows">' + row("Historia jazd", "Zapisane jazdy i ich trasy")
                 + row("GPS i uprawnienia", "Sprawdź, czy telefon zapisze jazdę")
                 + row("Ekran jazdy", "Dane w polach, układ i belka stanu") + "</div>")
        # Przy dużym tekście pokazany jest ten fragment listy, który ma nowe wiersze.
        body = new if self.s > 1 else rides + new
        return f'<div class="panel">{self.back()}{self.title("Ustawienia")}{body}</div>'


CSS = prev.CSS + """
.levels{position:absolute;right:8px;top:8px;border-radius:20px;display:flex;flex-direction:column;padding:2px;gap:2px}
.levels b{min-width:76px;min-height:44px;border-radius:17px;display:flex;align-items:center;justify-content:center;padding:0 8px}
.levels b.on{background:var(--ink);color:var(--face)}
.night .levels b.on{color:#272e33}
.mapnote.low{top:auto;bottom:30px;right:8px;max-width:none;text-align:center}
.waiting{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font-weight:700;text-align:center}
.mapoff{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:14px;text-align:center}
.mapoff>*{flex:none}
.big-text .mapoff{padding:10px;gap:8px}
.big-text .mapoff p{line-height:1.25}
.mapoff .btn{width:100%}
.scrolls.off200 .row.tall{height:auto}
.screens{margin-top:8px;flex:none}
.screens span{gap:8px;flex-direction:row}
.screens span.off{opacity:.38}
"""


def draw_script():
    """Rysunek z UKLAD-JAZDY-02 z dwoma dodatkami: przybliżenie oraz brak śladu i pozycji."""
    changes = (
        ("offline = c.dataset.mode === 'offline';", "offline = c.dataset.draw === 'wait';"),
        ("const X = (x) => w / 2 + x, Y = (y) => h / 2 + y;",
         "const z = +c.dataset.zoom; const X = (x) => w / 2 + x * z, Y = (y) => h / 2 + y * z;"
         " if (offline) continue;"),
        ("const track = [[-130,230],[-118,170],[-62,128],[-58,82],[-10,66],[0,0]];",
         "const track = c.dataset.draw === 'restart' ? [[-14,34],[-9,14],[0,0]]"
         " : [[-130,230],[-118,170],[-62,128],[-58,82],[-10,66],[0,0]];"),
        # Szerszy rysunek, żeby oddalona mapa sięgała brzegów pola.
        ("for (const y of [-200,-130,-20,40,115,190]) line([[-190,y+18],[190,y-22]], 6, col.road);",
         "for (const y of [-360,-280,-200,-130,-20,40,115,190,270,350]) line([[-380,y+38],[380,y-42]], 6, col.road);"),
        ("for (const x of [-150,-85,45,110,165]) line([[x-20,-280],[x+25,280]], 6, col.road);",
         "for (const x of [-320,-240,-150,-85,45,110,165,250,330]) line([[x-45,-560],[x+50,560]], 6, col.road);"),
        ("line([[-200,150],[-60,80],[0,0],[40,-90],[190,-150]], 11, col.big);",
         "line([[-380,240],[-200,150],[-60,80],[0,0],[40,-90],[190,-150],[380,-226]], 11, col.big);"),
        ("line([[-200,-60],[-110,-95],[-30,-160],[20,-260]], 24, col.water);",
         "line([[-380,10],[-200,-60],[-110,-95],[-30,-160],[20,-260],[90,-480]], 24, col.water);"),
    )
    script = prev.DRAW
    for old, new in changes:
        assert old in script, old
        script = script.replace(old, new)
    return script


def screens():
    D, N, BIG = Screen(), Screen(night=True), Screen(scale=2)
    both = lambda make: (make(D), make(N))
    out = {}

    def add(number, name, screen, body):
        out[f"{number}-{name}"] = (screen, body)

    for number, name, state in ((1, "po-ponownym-uruchomieniu", "restart"), (3, "mapa-wylaczona", "off"),
                                (5, "mapa-po-awarii", "crash"), (7, "czekam-na-gps", "wait")):
        add(f"{number:02}", f"{name}-dzien", D, D.show(state))
        add(f"{number + 1:02}", f"{name}-noc", N, N.show(state))
    add("09", "ustawienia-dzien", D, D.settings())
    add("10", "ustawienia-noc", N, N.settings())
    hint = "Przytrzymaj pole i przeciągnij je."
    add("11", "przyciski-ekranu-dzien", D, D.editing(MAP, 1, 2, hint=hint))
    add("12", "przyciski-ekranu-noc", N, N.editing(MAP, 1, 2, hint=hint))
    add("13", "przyblizenie-blisko", D, D.show())
    add("14", "przyblizenie-daleko", D, D.show(zoom="far"))
    add("15", "przyblizenie-daleko-noc", N, N.show(zoom="far"))
    add("16", "tekst200-po-ponownym-uruchomieniu", BIG, BIG.show("restart"))
    add("17", "tekst200-mapa-wylaczona", BIG, BIG.show("off"))
    add("18", "tekst200-ustawienia", BIG, BIG.settings())
    add("19", "tekst200-przyciski-ekranu", BIG, BIG.editing(MAP, 1, 2, hint="Przytrzymaj i przeciągnij."))
    add("20", "tekst200-mapa-po-awarii", BIG, BIG.show("crash"))
    return out


def main():
    OUT.mkdir(exist_ok=True)
    only = sys.argv[1:]
    for name in ("ui-alert", "nav-map", "gps-searching"):
        base.icon(name)
    pages = screens()
    fonts = "".join(
        f'@font-face{{font-family:IS;font-weight:{w};src:url({base.uri(base.ASSETS / "fonts" / f"InstrumentSans-{n}.ttf", "font/ttf")})}}'
        for n, w in (("Regular", 400), ("Bold", 700)))
    masks = "".join(f".i-{n}{{-webkit-mask-image:url({u});mask-image:url({u})}}" for n, u in base.ICONS.items())
    draw = draw_script()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge")
        try:
            page = browser.new_page(viewport={"width": base.WIDTH, "height": base.HEIGHT}, device_scale_factor=3)
            page.route("**/*", lambda route: route.abort())  # plansza nie sięga do sieci
            for name, (screen, body) in pages.items():
                if only and not any(name.startswith(o) for o in only):
                    continue
                page.set_content(
                    f'<!doctype html><meta charset="utf-8"><style>{fonts}{CSS}{masks}</style>'
                    f'<body class="{"night" if screen.night else ""}"><div class="phone">{body}</div>', wait_until="load")
                page.evaluate("document.fonts.ready")
                result = page.evaluate(base.FIT)
                page.evaluate(draw)
                page.screenshot(path=OUT / f"{name}.png")
                print(name, json.dumps(result["problems"], ensure_ascii=False))
        finally:
            browser.close()


if __name__ == "__main__":
    main()
