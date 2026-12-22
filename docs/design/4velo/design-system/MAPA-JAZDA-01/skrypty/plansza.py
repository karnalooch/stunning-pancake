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
    state, zoom, paused = "live", "near", False

    def map(self, edit=False, mode="live"):
        if self.state in ("off", "crash"):
            return self.placeholder()
        pen = f'<span class="pen">{base.icon("ui-pencil", 16, "var(--face)")}</span>' if edit else ""
        note = toggle = ""
        marker = f'<img class="marker" src="{prev.MARKER}">'
        notes = {"restart": "Ślad rysuje się od tej chwili. Zapis jazdy trwa dalej.",
                 "offline": "Brak sieci. Widać sam ślad."}
        if self.state in notes:
            note = f'<span class="mapnote low" style="font-size:{self.px(15, 1.5)}">{notes[self.state]}</span>'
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
        draw = self.state
        return (f'<div class="{cls}"><canvas data-draw="{draw}" data-zoom="{zoom}"></canvas>'
                f'{marker}{note}{toggle}{credit}{pen}</div>')

    def link(self):
        return f'<span class="more" style="font-size:{self.px(16)}">Więcej o prywatności</span>'

    def placeholder(self):
        text = lambda words: f'<p style="font-size:{self.px(16)}">{words}</p>'
        title = lambda words: f'<b style="font-size:{self.px(20, 1.5)}">{words}</b>'
        icon = lambda name: "" if self.s > 1 else base.icon(name, 32)
        if self.state == "off":
            body = (title("Mapy są wyłączone")
                    + text("Po włączeniu dostawca map OpenFreeMap zobaczy adres IP telefonu i oglądany obszar, "
                           "czyli w przybliżeniu okolicę, w której jedziesz.")
                    + self.link() + self.button("Włącz mapy"))
        elif self.paused:
            body = icon("ui-alert") + title("Mapa wyłączyła się po błędzie") + self.button("Włącz mapę ponownie")
        else:
            body = (icon("ui-alert") + title("Mapa wyłączyła się po błędzie") + text("Zapis jazdy trwa dalej.")
                    + text("Włączysz ją na pauzie."))
        return f'<div class="mapbox face mapoff">{body}</div>'

    def grid(self, fields, edit=False, states=None, mode="live"):
        html = super().grid(fields, edit, states)
        if self.state in ("off", "crash") and self.s > 1:
            # Zdanie i przycisk są ważniejsze niż dwa pola: pola schodzą niżej, obszar się przewija.
            html = html.replace('class="lay-new big-text', 'class="lay-new big-text scrolls off200', 1)
        return html

    def show(self, state="live", zoom="near", paused=False):
        self.state, self.zoom, self.paused = state, zoom, paused
        html = self.page(MAP, 1, paused=paused)
        if paused:
            base.icon("ride-paused")
            html = html.replace("i-ride-recording", "i-ride-paused")
        if state == "wait":
            base.icon("gps-searching")
            html = html.replace("i-gps-good", "i-gps-searching").replace(">27,5<span", ">—<span").replace(">32,4<span", ">0,0<span")
        self.state, self.zoom, self.paused = "live", "near", False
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

    def settings(self, map_on=True):
        def row(label, detail="", value=""):
            detail_html = f'<small style="font-size:{self.px(15.04)}">{detail}</small>' if detail else ""
            side = f'<span class="now" style="font-size:{self.px(16, 1.5)}">{value}</span>' if value else base.icon("ui-arrow-right", 24)
            stack = " stack" if self.s > 1 else ""
            return (f'<div class="tile{stack}"><span class="grow"><b style="font-size:{self.px(16)}">{label}</b>'
                    f'{detail_html}</span>{side}</div>')

        head = lambda text: f'<h2 style="font-size:{self.px(20, 1.4)}">{text}</h2>'
        about = ("Dostawca map OpenFreeMap zobaczy adres IP telefonu i oglądany obszar, czyli w przybliżeniu "
                 "okolicę, w której jedziesz.")
        # Lista przewinięta do nowej sekcji; wyżej są „Historia jazd” i „GPS i uprawnienia”.
        rides = ("" if self.s > 1 else head("Jazdy") + '<div class="rows">'
                 + row("Ekran jazdy", "Dane w polach, układ i belka stanu") + "</div>")
        new = (head("Mapy") + '<div class="rows">' + row("Mapy", about, "Wł." if map_on else "Wył.")
               + self.link()
               + row("Nie wygaszaj ekranu przy mapie", "Tylko na ekranie mapy. Zużywa więcej baterii.", "Wł.")
               + "</div>")
        return f'<div class="panel">{self.back()}{self.title("Ustawienia")}{rides}{new}</div>'


    def saved_ride(self):
        """Szczegóły jazdy (układ jak ActivityAlpine) przy wyłączonych mapach: sama linia trasy."""
        def row(label, value):
            stack = " stack" if self.s > 1 else ""
            return (f'<div class="tile{stack}"><span class="grow"><b style="font-size:{self.px(16)}">{label}</b></span>'
                    f'<span class="now" style="font-size:{self.px(16, 1.5)}">{value}</span></div>')

        rows = (row("Dystans", "18,60 km") + row("Czas", "00:52:10") + row("Śr. prędkość", "21,4 km/h")
                + row("Przewyższenie", "96 m"))
        return (f'<div class="panel saved">{self.back()}{self.title("Jazda")}'
                f'<p style="font-size:{self.px(15)}">Wczoraj, 17:05</p><div class="rows">{rows}</div>'
                f'<h2 style="font-size:{self.px(20, 1.4)}">Trasa</h2>'
                f'<div class="mapbox face line"><canvas data-draw="saved" data-zoom="1"></canvas></div>'
                f'<p style="font-size:{self.px(16)}">Mapy są wyłączone. Po włączeniu dostawca map OpenFreeMap zobaczy '
                f'adres IP telefonu i oglądany obszar.</p>{self.link()}'
                f'<div class="ride sheet-like">{self.button("Włącz mapy")}</div></div>')


CSS = prev.CSS + """
.levels{position:absolute;right:8px;top:8px;border-radius:20px;display:flex;flex-direction:column;padding:2px;gap:2px}
.levels b{min-width:76px;min-height:44px;border-radius:17px;display:flex;align-items:center;justify-content:center;padding:0 8px}
.levels b.on{background:var(--ink);color:var(--face)}
.night .levels b.on{color:#272e33}
.mapnote.low{top:auto;bottom:30px;right:8px;max-width:none;text-align:center}
.waiting{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font-weight:700;text-align:center}
.mapoff{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px 14px;text-align:center}
.mapoff>*{flex:none}
.big-text .mapoff{padding:10px;gap:8px}
.big-text .mapoff p{line-height:1.25}
.mapoff .btn{width:100%}
.scrolls.off200 .row.tall{height:auto}
.more{font-weight:700;text-decoration:underline;min-height:48px;display:flex;align-items:center;justify-content:center;text-align:center}
.panel .more{justify-content:flex-start;padding:0 13.6px}
.mapoff p{line-height:1.3}
.saved>*{flex:none}
.saved .tile{min-height:44px;padding:4px 13.6px}
.saved .rows{gap:6px;margin-top:6px}
.saved h2{margin:8px 0 6px}
.saved .line{height:150px;margin-bottom:8px}
.saved .sheet-like{flex:none;padding:0}
.saved .sheet-like .btn{flex:none;width:100%}
.screens{margin-top:8px;flex:none}
.screens span{gap:8px;flex-direction:row}
.screens span.off{opacity:.38}
"""


def draw_script():
    """Rysunek z UKLAD-JAZDY-02 z dwoma dodatkami: przybliżenie oraz brak śladu i pozycji."""
    changes = (
        ("offline = c.dataset.mode === 'offline';", "offline = c.dataset.draw === 'wait' || c.dataset.draw === 'offline' || c.dataset.draw === 'saved';"),
        ("const X = (x) => w / 2 + x, Y = (y) => h / 2 + y;",
         "const z = +c.dataset.zoom; const X = (x) => w / 2 + x * z, Y = (y) => h / 2 + y * z;"
         " if (c.dataset.draw === 'wait') continue;"),
        ("const track = [[-130,230],[-118,170],[-62,128],[-58,82],[-10,66],[0,0]];",
         "const track = c.dataset.draw === 'restart' ? [[-14,34],[-9,14],[0,0]]"
         " : c.dataset.draw === 'saved' ? [[-135,45],[-96,8],[-44,24],[-6,-14],[52,-6],[78,-42],[135,-46]]"
         " : [[-130,230],[-118,170],[-62,128],[-58,82],[-10,66],[0,0]];"),
        ("g.fillStyle = col.route; g.beginPath(); g.arc(X(0), Y(0), 6, 0, 7); g.fill();",
         "if (c.dataset.draw !== 'saved') { g.fillStyle = col.route; g.beginPath(); g.arc(X(0), Y(0), 6, 0, 7); g.fill(); }"),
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
    add("21", "pauza-mapa-po-awarii-dzien", D, D.show("crash", paused=True))
    add("22", "pauza-mapa-po-awarii-noc", N, N.show("crash", paused=True))
    add("23", "brak-sieci-dzien", D, D.show("offline"))
    add("24", "brak-sieci-noc", N, N.show("offline"))
    add("25", "ustawienia-mapa-wylaczona-dzien", D, D.settings(False))
    add("26", "ustawienia-mapa-wylaczona-noc", N, N.settings(False))
    add("27", "tekst200-brak-sieci", BIG, BIG.show("offline"))
    add("28", "tekst200-pauza-po-awarii", BIG, BIG.show("crash", paused=True))
    add("29", "zapisana-trasa-mapy-wylaczone-dzien", D, D.saved_ride())
    add("30", "tekst200-zapisana-trasa-mapy-wylaczone", BIG, BIG.saved_ride())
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
                # Drugi obraz, gdy przy dużym tekście coś jest dopiero po przewinięciu.
                hidden = page.evaluate("""() => {
                    const box = document.querySelector('.off200, .panel');
                    if (!box || !document.querySelector('.phone').textContent) return 0;
                    const end = box.classList.contains('off200') ? box.querySelector('.mapoff') : box.lastElementChild;
                    const over = Math.ceil(end.getBoundingClientRect().bottom - Math.min(box.getBoundingClientRect().bottom, 794));
                    if (over > 4) { box.style.overflow = 'hidden'; box.scrollTop = over; }
                    return over > 4 ? over : 0; }""")
                if hidden:
                    page.screenshot(path=OUT / f"{name}-przewiniete.png")
                print(name, hidden, json.dumps(result["problems"], ensure_ascii=False))
        finally:
            browser.close()


if __name__ == "__main__":
    main()
