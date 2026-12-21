"""Plansza UKLAD-JAZDY-02: przesuwane ekrany, mapa i przeciąganie pól (360 x 800 dp, 3x).

Uruchomienie: python plansza.py [początek-nazwy ...]  (playwright i zainstalowany Edge, jedna
przeglądarka, zamykana po pracy, bez sieci). Wygląd, ikony i rozmiary liczb pochodzą z
generatora UKLAD-JAZDY-01. Mapa to rysunek zmyślonego miejsca i zmyślonej trasy.
"""
import json
import sys
from pathlib import Path

BOARD = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BOARD.parent / "UKLAD-JAZDY-01" / "skrypty"))
import plansza as base  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = BOARD / "ekrany"
MARKER = base.uri(base.ASSETS / "approved" / "v1" / "ride_marker_rider_v1.png")

# Układ to lista pól w kolejności: (dane, rozmiar); s = małe, w = szerokie, l = duże.
NUMBERS = [("speed", "l"), ("distance", "s"), ("time", "s"), ("avg", "s"), ("climb", "s")]
MAP = [("map", "l"), ("speed", "s"), ("distance", "s")]
SIX = [(k, "s") for k in ("speed", "distance", "time", "avg", "climb", "clock")]
SPAN = {"s": 1, "w": 2, "l": 2}


def rows_of(fields):
    """Rzędy siatki: małe po dwa, szerokie i duże same. Kolejność się nie zmienia."""
    rows = []
    for field in fields:
        if field[1] == "s" and rows and len(rows[-1]) == 1 and rows[-1][0][1] == "s":
            rows[-1].append(field)
        else:
            rows.append([field])
    return rows


class Screen(base.Screen):
    def cell(self, key, size, rows, edit=False, state=None):
        if state == "gap":
            return f'<div class="slot s-{size}"></div>'
        cls = f" s-{size}" + (f" {state}" if state else "")
        pen = f'<span class="pen">{base.icon("ui-pencil", 16, "var(--face)")}</span>' if edit else ""
        finger = '<span class="finger" style="left:58%;top:56%"></span>' if state in ("lift", "tap") else ""
        if key == "map":
            html = self.map(edit)
        else:
            if size == "l":
                kind = "main"
            elif len(rows) <= 3 and size == "s" and all(s == "s" for r in rows for _, s in r):
                kind = "six"
            else:
                kind = "a-small"
            html = self.field(key, kind, edit)
        return html.replace('class="', f'data-cell="1" class="{cls.strip()} ', 1)[:-6] + finger + "</div>"

    def map(self, edit=False, mode="live"):
        pen = f'<span class="pen">{base.icon("ui-pencil", 16, "var(--face)")}</span>' if edit else ""
        note = ""
        if mode == "offline":
            note = f'<span class="mapnote" style="font-size:{self.px(14, 1.4)}">Brak zasięgu: sam ślad</span>'
        zoom = "" if edit else f'<span class="zoom face">{base.icon("ui-plus", 24)}</span>'
        credit = f'<span class="credit" style="font-size:{self.px(11, 1.3)}">© OpenMapTiles © OpenStreetMap</span>'
        cls = "mapbox face" + (" editing" if edit else "")
        return (f'<div class="{cls}"><canvas data-mode="{mode}"></canvas><img class="marker" src="{MARKER}">'
                f'{note}{zoom}{credit}{pen}</div>')

    def grid(self, fields, edit=False, states=None, mode="live"):
        states = states or {}
        rows = rows_of(fields)
        out = []
        for row in rows:
            tall = any(size == "l" for _, size in row)
            cells = "".join(self.cell(k, s, rows, edit, states.get(k)) for k, s in row)
            out.append(f'<div class="row{" tall" if tall else ""}">{cells}</div>')
        big = " big-text" if self.s > 1 else ""
        html = f'<div class="lay-new{big}{" scrolls" if edit and self.s > 1 else ""}">{"".join(out)}</div>'
        return html.replace('data-mode="live"', f'data-mode="{mode}"')

    def dots(self, active=0, count=2):
        marks = "".join('<i class="on"></i>' if i == active else "<i></i>" for i in range(count))
        return f'<div class="dots">{marks}</div>'

    def pager(self, active=0, count=2, can_add=True, can_remove=True, pressed=None):
        """W edycji zamiast kropek: zmiana ekranu dotknięciem, dodawanie i usuwanie."""
        def key(name, icon, enabled=True):
            cls = "key face" + ("" if enabled else " off")
            finger = '<span class="finger" style="left:50%;top:50%"></span>' if pressed == name else ""
            return f'<span class="{cls}">{base.icon(icon, 24)}{finger}</span>'
        return (f'<div class="pager">{key("prev", "ui-arrow-left", active > 0)}'
                f'<b style="font-size:{self.px(15, 1.3)}">Ekran {active + 1} z {count}</b>'
                f'{key("next", "ui-arrow-right", active < count - 1)}{key("add", "ui-plus", can_add)}'
                f'{key("remove", "ui-minus", can_remove)}</div>')

    def page(self, fields=NUMBERS, active=0, count=2, mode="live", paused=False, hint=None):
        actions = self.actions(hint, strong=bool(hint), paused=paused)
        return f'<div class="ride">{self.status()}{self.grid(fields, mode=mode)}{self.dots(active, count)}{actions}</div>'

    def editing(self, fields=NUMBERS, active=0, count=2, states=None, hint="Przytrzymaj pole i przeciągnij je.",
                overlay="", **keys):
        big = " edit200" if self.s > 1 else ""
        return (f'<div class="ride{big}">{self.status(edit=True)}{self.grid(fields, True, states)}'
                f'{self.pager(active, count, **keys)}{self.edit_actions(hint)}</div>{overlay}')

    def swiping(self):
        pages = "".join(f'<div class="swipe" style="left:{left}">{self.grid(f)}</div>'
                        for left, f in (("-58%", NUMBERS), ("46%", MAP)))
        finger = '<span class="finger" style="left:34%;top:42%"></span>'
        return (f'<div class="ride">{self.status()}<div class="viewport">{pages}{finger}</div>'
                f'{self.dots(0, 2)}{self.actions()}</div>')

    def field_sheet(self, key, chosen="s", blocked=(), note=""):
        """Lista danych z planszy 01, a nad nią wybór rozmiaru."""
        names = {"s": "Małe", "w": "Szerokie", "l": "Duże"}
        options = []
        for size, name in names.items():
            cls = "seg" + (" picked" if size == chosen else "") + (" off" if size in blocked else "")
            options.append(f'<span class="{cls}" style="font-size:{self.px(15, 1.3)}">{name}</span>')
        note_html = f'<p class="why" style="font-size:{self.px(14, 1.4)}">{note}</p>' if note else ""
        rows = []
        for data in ("distance", "speed", "time", "avg", "climb", "map"):
            label = "Mapa" if data == "map" else base.VALUES[data][0]
            value = "tylko duże" if data == "map" else f"{base.VALUES[data][1]} {base.VALUES[data][2]}".strip()
            mark = base.icon("ui-check", 24) if data == key else ""
            stack = " stack" if self.s > 1 else ""
            rows.append(f'<div class="tile{stack}{" picked" if data == key else ""}"><span class="grow">'
                        f'<b style="font-size:{self.px(16)}">{label}</b></span>'
                        f'<span class="now" style="font-size:{self.px(16, 1.5)}">{value}</span>'
                        f'<span class="mark">{mark}</span></div>')
        return (f'<div class="panel">{self.back()}{self.title("Pole")}<h2 style="font-size:{self.px(20, 1.4)}">Rozmiar</h2>'
                f'<div class="segs">{"".join(options)}</div>{note_html}'
                f'<div class="pole-actions" style="font-size:{self.px(14, 1.3)}"><span class="face">Dodaj pole</span><span class="face">Usuń pole</span></div>'
                f'<h2 style="font-size:{self.px(20, 1.4)}">Dane w polu</h2><div class="rows">{"".join(rows)}</div></div>')

    def sheet(self, title, text, *buttons):
        body = "".join(self.button(label, tone) for label, tone in buttons)
        return (f'<div class="scrim"></div><div class="sheet face"><h2 style="font-size:{self.px(22, 1.4)}">{title}</h2>'
                f'<p style="font-size:{self.px(16)}">{text}</p>{body}</div>')


CSS = base.CSS + """
.lay-new{flex:1;min-height:0;display:flex;flex-direction:column;gap:9.6px;margin:9.6px 0 0}
.row{flex:1 1 0;min-height:96px;display:grid;grid-template-columns:1fr 1fr;gap:9.6px}
.row.tall{flex-grow:3;min-height:172px}
.row>.s-w,.row>.s-l{grid-column:span 2}
.row>*{min-height:0;min-width:0}
.field.s-l{padding-top:8px}
.big-text .row.tall{flex-grow:1.5}
.scrolls{overflow:hidden}
.scrolls .row{flex:none;height:112px}
.scrolls .row.tall{height:184px;min-height:0}
.edit200 .pair.stack{flex-direction:row;flex-wrap:wrap}
.edit200 .pair.stack .btn{flex:1 1 40%}
.pole-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.pole-actions span{min-height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center;font-weight:700;text-align:center;padding:4px 8px}
.slot{border:2px dashed var(--mark);border-radius:26px;background:var(--line);opacity:.45}
.lift{transform:translate(14px,-18px) rotate(-2deg);box-shadow:0 14px 26px #0008!important;z-index:6;border:3px solid var(--mark)!important}
.tap{border:3px solid var(--mark)!important}
.dots{height:20px;flex:none;display:flex;gap:8px;align-items:center;justify-content:center}
.dots i{width:9px;height:9px;border-radius:5px;border:2px solid var(--ink)}
.dots i.on{width:22px;background:var(--ink)}
.pager{display:flex;align-items:center;gap:6px;flex:none;margin-top:8px}
.pager b{flex:1;text-align:center;white-space:nowrap}
.key{position:relative;width:48px;height:48px;border-radius:16px;display:flex;align-items:center;justify-content:center;flex:none}
.key.off{opacity:.38}
.viewport{position:relative;flex:1;min-height:0;margin:0 -16.2px;overflow:hidden}
.swipe{position:absolute;top:0;bottom:0;width:100%;padding:0 16.2px;display:flex;flex-direction:column}
.mapbox{position:relative;border-radius:26px;overflow:hidden}
.mapbox.editing{overflow:visible}
.mapbox canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:24px}
.marker{position:absolute;left:50%;top:50%;width:44px;height:44px;margin:-34px 0 0 -22px}
.zoom{position:absolute;right:8px;top:8px;width:52px;height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center}
.credit{position:absolute;right:0;bottom:0;background:var(--face);padding:3px 8px;border-radius:10px 0 24px 0;white-space:nowrap}
.mapnote{position:absolute;left:8px;top:8px;max-width:calc(100% - 76px);background:var(--face);border:1px solid var(--line);border-radius:12px;padding:6px 10px;font-weight:700}
.segs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.seg{min-height:56px;border-radius:16px;border:2px solid var(--line);display:flex;align-items:center;justify-content:center;font-weight:700;text-align:center}
.seg.picked{background:var(--mark);border-color:var(--mark);color:var(--face)}
.seg.off{border-style:dashed;opacity:.5}
.panel p.why{margin-top:8px}
.panel .tile{min-height:52px}
"""

# Rysunek mapy: zmyślone ulice, rzeka i park; trasa prowadzi do znacznika na środku.
DRAW = """() => {
  for (const c of document.querySelectorAll('canvas')) {
    const night = document.body.className === 'night', offline = c.dataset.mode === 'offline';
    const w = c.clientWidth, h = c.clientHeight, k = 3;
    c.width = w * k; c.height = h * k;
    const g = c.getContext('2d'); g.scale(k, k);
    const col = night
      ? {land:'#1d2327', park:'#22332a', water:'#1c3242', road:'#3a4247', big:'#565044', route:'#ffe0a6', edge:'#14181b', empty:'#1d2327'}
      : {land:'#f4efe4', park:'#d8e6c4', water:'#b9d6e6', road:'#ffffff', big:'#f6d99a', route:'#1F4E5F', edge:'#FBF3E2', empty:'#efe8da'};
    g.fillStyle = offline ? col.empty : col.land; g.fillRect(0, 0, w, h);
    const X = (x) => w / 2 + x, Y = (y) => h / 2 + y;
    const line = (pts, width, color) => {
      g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1]));
      for (const p of pts.slice(1)) g.lineTo(X(p[0]), Y(p[1]));
      g.lineWidth = width; g.strokeStyle = color; g.lineCap = g.lineJoin = 'round'; g.stroke();
    };
    if (!offline) {
      g.fillStyle = col.park; g.beginPath(); g.roundRect(X(24), Y(-190), 150, 120, 30); g.fill();
      g.beginPath(); g.roundRect(X(-180), Y(60), 110, 140, 26); g.fill();
      line([[-200,-60],[-110,-95],[-30,-160],[20,-260]], 24, col.water);
      for (const y of [-200,-130,-20,40,115,190]) line([[-190,y+18],[190,y-22]], 6, col.road);
      for (const x of [-150,-85,45,110,165]) line([[x-20,-280],[x+25,280]], 6, col.road);
      line([[-200,150],[-60,80],[0,0],[40,-90],[190,-150]], 11, col.big);
    }
    const track = [[-130,230],[-118,170],[-62,128],[-58,82],[-10,66],[0,0]];
    line(track, 9, col.edge); line(track, 5, col.route);
    g.fillStyle = col.route; g.beginPath(); g.arc(X(0), Y(0), 6, 0, 7); g.fill();
  }
}"""


def screens():
    D, N, BIG = Screen(), Screen(night=True), Screen(scale=2)
    moved = [NUMBERS[0], NUMBERS[2], NUMBERS[3], NUMBERS[1], NUMBERS[4]]
    half = [NUMBERS[0], NUMBERS[2], NUMBERS[1], NUMBERS[3], NUMBERS[4]]
    wide = [("speed", "l"), ("distance", "w"), ("time", "s"), ("avg", "s")]
    large = [("speed", "l"), ("distance", "l")]
    three = [("speed", "w"), ("time", "w"), ("climb", "w")]
    edit_hint = "Przytrzymaj pole i przeciągnij je."
    return {
        "01-liczby-dzien": (D, D.page()), "02-liczby-noc": (N, N.page()),
        "03-mapa-dzien": (D, D.page(MAP, 1)), "04-mapa-noc": (N, N.page(MAP, 1)),
        "05-mapa-bez-zasiegu-dzien": (D, D.page(MAP, 1, mode="offline")),
        "06-mapa-bez-zasiegu-noc": (N, N.page(MAP, 1, mode="offline")),
        "07-przesuwanie": (D, D.swiping()),
        "08-trzeci-ekran": (D, D.page(SIX, 2, 3)),
        "09-przeciaganie-1-tryb-edycji": (D, D.editing(hint=edit_hint)),
        "10-przeciaganie-2-podniesione": (D, D.editing(states={"distance": "lift"}, hint="Przeciągnij pole na nowe miejsce.")),
        "11-przeciaganie-3-inne-robia-miejsce": (D, D.editing(half, states={"distance": "lift"}, hint="Przeciągnij pole na nowe miejsce.")),
        "12-przeciaganie-4-upuszczone": (D, D.editing(moved, states={"distance": "tap"}, hint="Zapisane. Kolejność się zmieniła.")),
        "13-rozmiar-1-wybor": (D, D.field_sheet("distance", "s")),
        "14-rozmiar-2-szerokie": (D, D.editing(wide, states={"distance": "tap"}, hint="Zapisane. Reszta ułożyła się sama.")),
        "15-rozmiar-3-duze": (D, D.editing(large, states={"distance": "tap"}, hint="Dwa duże: po usunięciu reszty pól.")),
        "16-rozmiar-nie-miesci-sie": (D, D.field_sheet("time", "s", blocked=("l",), note="Duże się nie zmieści. Najpierw usuń inne pole.")),
        "17-ekran-dodaj-1": (D, D.editing(MAP, 1, 2, hint="Dotknij plusa, aby dodać ekran.", pressed="add")),
        "18-ekran-dodaj-2-wybor": (D, D.editing(MAP, 1, 2, overlay=D.sheet("Nowy ekran", "Będzie trzeci. Najwięcej są trzy.", ("Liczby", "ride"), ("Mapa", "ride"), ("Anuluj", "secondary")))),
        "19-ekran-dodaj-3-gotowe": (D, D.editing(three, 2, 3, can_add=False, hint="Nowy ekran. Dotknij pole, aby zmienić.")),
        "20-ekran-usun-1-pytanie": (D, D.editing(three, 2, 3, can_add=False, overlay=D.sheet("Usunąć ekran 3?", "Znikną jego pola. Zapis jazdy trwa bez zmian.", ("Usuń", "rideEnd"), ("Anuluj", "secondary")))),
        "21-ekran-usun-2-gotowe": (D, D.editing(MAP, 1, 2, hint="Ekran usunięty.")),
        "22-edycja-noc": (N, N.editing(states={"distance": "lift"}, hint="Przeciągnij pole na nowe miejsce.")),
        "23-tekst200-liczby": (BIG, BIG.page()), "24-tekst200-mapa": (BIG, BIG.page(MAP, 1)),
        "25-tekst200-edycja": (BIG, BIG.editing(hint="Przytrzymaj i przeciągnij.")),
        "26-tekst200-rozmiar": (BIG, BIG.field_sheet("distance", "s")),
    }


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
            page.evaluate(DRAW)
            page.screenshot(path=OUT / f"{name}.png")
            print(name, json.dumps(result, ensure_ascii=False))
        browser.close()


if __name__ == "__main__":
    main()
