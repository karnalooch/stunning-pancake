"""Plansza UKLAD-JAZDY-01: osobny PNG na każdy ekran (360 x 800 dp, 3x).

Uruchomienie: python plansza.py  (wymaga playwright; używa zainstalowanego Edge, jednej
przeglądarki, i ją zamyka). Kolory, fonty, ikony i wymiary pochodzą z mobile/ na main
(theme/alpineIvory*.ts, RideAlpine, RideField, RideStatus, AlpineButton, AppParts).
Dane na ekranach są zmyślone. HTML powstaje tylko w pamięci.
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


def icon_path(name):
    for folder in (BOARD / "ikony", UI / "status", UI / "day"):
        path = folder / f"{name}@3x.png"
        if path.exists():
            return path
    if name == "ui-koronka":
        return UI / "ui-koronka@3x.png"
    raise FileNotFoundError(name)


ICONS = {}


def icon(name, size=24, color=None, extra=""):
    ICONS.setdefault(name, uri(icon_path(name)))
    tint = f"background:{color};" if color else "background:var(--ink);"
    return f'<i class="ic i-{name}" style="width:{size}px;height:{size}px;{tint}{extra}"></i>'


VALUES = {
    "speed": ("Prędkość", "27,5", "km/h", "Prędkość"),
    "distance": ("Dystans", "32,4", "km", "Dystans"),
    "time": ("Czas jazdy", "01:24:36", "", "Czas"),
    "avg": ("Śr. prędkość", "23,1", "km/h", "Średnia"),
    "climb": ("Przewyższenie", "184", "m", "Przewyższ."),
    "clock": ("Godzina", "14:32", "", "Godzina"),
    "battery": ("Bateria", "76", "%", "Bateria"),
}
DEFAULTS = {"A": ["speed", "distance", "time", "avg", "climb"], "B": ["speed", "distance"],
            "C": ["speed", "distance", "time", "avg", "climb", "clock"]}
LAYOUT_NAMES = {"A": "Duże i cztery małe", "B": "Dwa duże", "C": "Sześć małych"}


class Screen:
    def __init__(self, night=False, scale=1.0):
        self.night, self.s, self.as_main = night, scale, False

    def px(self, size, cap=None):
        return f"{size * (min(self.s, cap) if cap else self.s):.2f}px"

    # --- pasek stanu -----------------------------------------------------------------
    def status(self, bluetooth=True, edit=False, hidden=()):
        size = 22 * min(self.s, 1.4)
        item = lambda n, extra="": f'<span class="it" style="height:{26 * min(self.s, 1.4):.1f}px">{icon(n, size, extra=extra)}</span>'
        text = f"font-size:{self.px(15.04, 1.4)}"
        left = [item("ride-recording")]
        if "gps" not in hidden:
            left.append(item("gps-good"))
        if "send" not in hidden:
            left.append(item("send-ok"))
        if bluetooth:
            left.append(item("bluetooth-none", "opacity:.5;"))
        right = f'<span class="it">{icon("battery-full", size)}<span style="{text}">76%</span></span>' \
                f'<span class="it" style="{text}">14:32</span>'
        pen = f'<span class="pen">{icon("ui-pencil", 16, "var(--face)")}</span>' if edit else ""
        return f'<div class="status face{" editing" if edit else ""}">{"".join(left)}<span class="right">{right}</span>{pen}</div>'

    # --- pola ------------------------------------------------------------------------
    def field(self, key, kind, edit=False, held=None):
        label, value, unit, short = VALUES[key]
        if kind == "main":
            size, label_size, unit_size, lh = 99.4, self.px(16), self.px(17.12, 1.5), 1.05
            number_scale = min(self.s, 1.15)
        elif kind == "big":
            size, label_size, unit_size, lh = 99.4, self.px(16), self.px(17.12, 1.5), 1.1
            number_scale = min(self.s, 1.15)
        else:
            size = 33.7 if self.as_main else 40
            # Małe pola: podpis rośnie najwyżej 1,5 raza, żeby nie łamał słów.
            label_size, unit_size, lh = self.px(16, 1.5), self.px(14, 1.5), 1.2
            number_scale = min(self.s, 1.5)
            if self.s > 1:
                label = short
        size *= number_scale
        unit_html = f'<span class="unit" style="font-size:{unit_size}"> {unit}</span>' if unit else ""
        pen = f'<span class="pen">{icon("ui-pencil", 16, "var(--face)")}</span>' if edit else ""
        hold = ""
        cls = f"field face k-{kind}" + (" editing" if edit else "")
        if held is not None:
            cls += " held"
            hold = f'<span class="holdfill" style="width:{held}%"></span><span class="finger" style="left:62%;top:58%"></span>'
        # Liczba w polu pełnej szerokości albo małym zmniejsza się tylko, gdy się nie mieści (min. 40).
        floor = 28 if self.as_main else 40
        if self.as_main:
            cls += " main-look"
        if kind == "six":
            # Jednostka pod liczbą; pusta linia w czasie i godzinie wyrównuje kafelki.
            return (f'<div class="{cls}">{hold}<span class="label" style="font-size:{label_size}">{label}</span>'
                    f'<span class="value" data-key="{key}" style="font-size:96px;line-height:1.05;letter-spacing:-.06em">{value}</span>'
                    f'<span class="under" style="font-size:{unit_size}">{unit or "&nbsp;"}</span>{pen}</div>')
        return (f'<div class="{cls}">{hold}<span class="label" style="font-size:{label_size}">{label}</span>'
                f'<span class="value" data-min="{floor}" style="font-size:{size:.1f}px;line-height:{lh};letter-spacing:-.06em">'
                f'{value}{unit_html}</span>{pen}</div>')

    def fields(self, layout="A", edit=False, held=None, data=None):
        data = data or DEFAULTS[layout]
        h = lambda i: held[1] if held and held[0] == i else None
        if layout == "A":
            top = self.field(data[0], "main", edit, h(0))
            cells = "".join(self.field(k, "a-small", edit, h(i)) for i, k in enumerate(data[1:], 1))
            return f'<div class="lay-a">{top}<div class="grid">{cells}</div></div>'
        kind = "big" if layout == "B" else "six"
        cells = "".join(self.field(k, kind, edit, h(i)) for i, k in enumerate(data))
        return f'<div class="lay-{layout.lower()}">{cells}</div>'

    # --- przyciski -------------------------------------------------------------------
    def button(self, label, tone="ride", extra=""):
        size = {"ride": 16.92, "rideEnd": 16.92}.get(tone, 18.4)
        return f'<div class="btn {tone}" style="font-size:{self.px(size)};{extra}">{label}</div>'

    def actions(self, hint=None, strong=False, paused=False):
        hint = hint or "Przytrzymaj, aby zakończyć jazdę"
        first = "Wznów" if paused else "Pauza"
        buttons = f'{self.button(first)}{self.button("Zakończ", "rideEnd")}'
        if self.as_main:  # ekrany "dziś": tak jak na main, bez słońca
            return f'<div class="actions">{buttons}{self.hint(hint, strong)}</div>'
        return self.sun_row(buttons, hint, strong)

    def sun_row(self, buttons, hint, strong=False, progress=None, stack=True):
        """Jeden rząd: słońce i przyciski. Przy dużym tekście przyciski jeden nad drugim."""
        ring = finger = ""
        face = "sunbtn face"
        if progress is not None:
            ring = f"background:conic-gradient(var(--ink) {progress}%, var(--line) 0);"
            face += " inring"
            finger = '<span class="finger" style="left:50%;top:50%"></span>'
        pair = "pair stack" if stack and self.s > 1 else "pair"
        return (f'<div class="actions sun"><div class="sunring" style="{ring}"><div class="{face}">{icon("ui-sun", 30)}</div>{finger}</div>'
                f'<div class="{pair}">{buttons}</div>{self.hint(hint, strong)}</div>')

    def hint(self, text, strong=False):
        cls = "hint strong" if strong else "hint"
        return f'<div class="{cls}" style="font-size:{self.px(16)}">{text}</div>'

    def edit_actions(self, hint="Dotknij pole albo belkę, aby zmienić."):
        return self.sun_row(f'{self.button("Układ")}{self.button("Belka")}{self.button("Gotowe")}', hint)

    def ride(self, layout="A", bluetooth=True, edit=False, held=None, footer=None, data=None, overlay=""):
        footer = footer or (self.edit_actions() if edit else self.actions())
        return (f'<div class="ride">{self.status(bluetooth, edit)}{self.fields(layout, edit, held, data)}'
                f'{footer}</div>{overlay}')

    # --- panele edycji ---------------------------------------------------------------
    def back(self, label="Wróć"):
        return (f'<div class="backrow">{icon("ui-arrow-left", 24)}<b style="font-size:{self.px(16)}">{label}</b></div>')

    def title(self, text):
        return f'<h1 style="font-size:{self.px(36, 1.3)}">{text}</h1>'

    def data_list(self, current="climb"):
        rows = []
        for key in ["speed", "avg", "distance", "time", "climb", "clock", "battery"]:
            label, value, unit, _ = VALUES[key]
            note = ""
            if key == current:
                note = "W tym polu"
            elif key in DEFAULTS["A"]:
                note = "Jest na ekranie: pola zamienią się miejscami"
            mark = icon("ui-check", 24) if key == current else ""
            note_html = f'<small style="font-size:{self.px(13)}">{note}</small>' if note else ""
            stack = " stack" if self.s > 1 else ""
            rows.append(f'<div class="tile{stack}{" picked" if key == current else ""}"><span class="grow">'
                        f'<b style="font-size:{self.px(16)}">{label}</b>{note_html}</span>'
                        f'<span class="now" style="font-size:{self.px(16, 1.5)}">{value}{"" if unit == "%" else " "}{unit}</span>'
                        f'<span class="mark">{mark}</span></div>')
        return (f'<div class="panel">{self.back()}{self.title("Dane w polu")}'
                f'<div class="rows">{"".join(rows)}</div></div>')

    def thumb(self, layout):
        boxes = {"A": '<i class="w2 h3"></i>' + "<i></i>" * 4, "B": '<i class="w2 h3"></i>' * 2, "C": "<i></i>" * 6}
        return f'<span class="thumb t{layout}">{boxes[layout]}</span>'

    def layouts(self, chosen="A"):
        notes = {"A": "Domyślny", "B": "Największe liczby", "C": "Najwięcej danych"}
        cards = []
        for key in "ABC":
            mark = icon("ui-check", 24) if key == chosen else ""
            cards.append(f'<div class="tile choice{" picked" if key == chosen else ""}">{self.thumb(key)}'
                         f'<span class="grow"><b style="font-size:{self.px(16)}">{LAYOUT_NAMES[key]}</b>'
                         f'<small style="font-size:{self.px(13)}">{notes[key]}</small></span>'
                         f'<span class="mark">{mark}</span></div>')
        return (f'<div class="panel">{self.back()}{self.title("Układ")}<div class="rows">{"".join(cards)}</div>'
                f'<div class="bottom">{self.button("Przywróć domyślny", "secondary")}</div></div>')

    def belt(self):
        names = {"ride-recording": "Zapis jazdy", "gps-good": "GPS", "send-ok": "Wysyłka",
                 "battery-full": "Bateria", "clock": "Godzina", "bluetooth-none": "Bluetooth"}

        def tile(key, badge=None, locked=False):
            picture = f'<b class="clockicon">14:32</b>' if key == "clock" else icon(key, 26 * min(self.s, 1.4))
            corner = f'<span class="badge">{icon(badge, 16, "var(--face)")}</span>' if badge else ""
            sub = f'<small style="font-size:{self.px(12, 1.5)}">zawsze</small>' if locked else ""
            return (f'<div class="qs{" locked" if locked else ""}{" off" if badge == "ui-plus" else ""}">{picture}'
                    f'<span style="font-size:{self.px(14, 1.5)}">{names[key]}</span>{sub}{corner}</div>')

        on = tile("ride-recording", locked=True) + "".join(
            tile(k, "ui-minus") for k in ["gps-good", "send-ok", "battery-full", "clock"])
        return (f'<div class="panel">{self.back()}{self.title("Belka stanu")}{self.status(bluetooth=False)}'
                f'<h2 style="font-size:{self.px(20, 1.4)}">Na belce</h2><div class="qsgrid">{on}</div>'
                f'<h2 style="font-size:{self.px(20, 1.4)}">Do dodania</h2><div class="qsgrid">{tile("bluetooth-none", "ui-plus")}</div>'
                f'<p style="font-size:{self.px(15.04)}">Ostrzeżenia pokazują się zawsze, także po zdjęciu ikony.</p></div>')

    def settings(self):
        def row(label, detail="", value="", mark=False):
            detail_html = f'<small style="font-size:{self.px(15.04)}">{detail}</small>' if detail else ""
            side = f"<span>{value}</span>" if value else icon("ui-arrow-right", 24)
            finger = '<span class="finger" style="left:84%;top:50%"></span>' if mark else ""
            return (f'<div class="tile{" picked" if mark else ""}"><span class="grow"><b style="font-size:{self.px(16)}">{label}</b>'
                    f'{detail_html}</span>{side}{finger}</div>')

        return (f'<div class="panel">{self.back()}{self.title("Ustawienia")}<h2>Jazdy</h2><div class="rows">'
                + row("Historia jazd", "Zapisane jazdy i ich trasy")
                + row("GPS i uprawnienia", "Sprawdź, czy telefon zapisze jazdę")
                + row("Ekran jazdy", "Dane w polach, układ i belka stanu", mark=True)
                + f'</div><div class="rows">{self.button("Wyślij niewysłane jazdy", "secondary")}</div>'
                + '<h2>Aplikacja</h2><div class="rows">' + row("Komendy głosowe", value="Wył.")
                + row("Wibracje", value="Wł.") + "</div></div>")

    def settings_editor(self):
        """Edycja otwarta z Ustawień, przed startem: liczby to kreski."""
        fields = self.fields("A", edit=True)
        for _, value, _, _ in VALUES.values():
            fields = fields.replace(f">{value}<span", ">—<span").replace(f">{value}</span>", ">—</span>")
        return (f'<div class="ride sub">{self.back()}{self.title("Ekran jazdy")}{self.status(True, True)}{fields}'
                f'<div class="actions">{self.button("Układ")}{self.button("Belka")}'
                f'{self.hint("Zmiany zapisują się od razu.")}</div></div>')

    def confirm(self):
        sheet = (f'<div class="scrim"></div><div class="sheet face"><h2 style="font-size:{self.px(22, 1.4)}">Przywrócić układ domyślny?</h2>'
                 f'<p style="font-size:{self.px(16)}">Wróci jedno duże pole i cztery małe, domyślne dane i pełna belka stanu.</p>'
                 f'{self.button("Przywróć")}{self.button("Anuluj", "secondary")}</div>')
        return self.layouts("C") + sheet

    # --- jasność (MVP, osobna sekcja) -----------------------------------------------------
    def sun_actions(self, progress=None):
        buttons = f'{self.button("Pauza")}{self.button("Zakończ", "rideEnd")}'
        return self.sun_row(buttons, "Przytrzymaj, aby zakończyć jazdę", progress=progress)

    def slider(self, level, auto=False, half=False):
        """Belka wyrasta z przycisku ze słońcem; pozycję ustawia FIT na tym przycisku."""
        floor = 10 if self.night else 25
        fill = (level - floor) / (100 - floor)
        at = f"(100% - 56px) * {fill:.3f}"
        return (f'<div class="bright face{" half" if half else ""}">'
                f'<div class="auto{" on" if auto else ""}" style="font-size:{self.px(16, 1.25)}">Auto</div>'
                f'<b class="pct" style="font-size:{self.px(18, 1.25)}">{level}%</b>'
                f'<div class="track"><span class="rail"><span class="fill" style="height:calc({at} + 28px)"></span></span>'
                f'<span class="knob" style="bottom:calc({at})"></span></div>'
                f'<div class="foot">{icon("ui-sun", 30)}</div></div>')


CSS = """
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:360px;height:800px;overflow:hidden}
body{font-family:IS;line-height:1.35;color:var(--ink);-webkit-font-smoothing:antialiased}
body{--ink:#171d21;--bg:linear-gradient(#fffaf4,#f7ecdd);--line:#d5c2ab;--face:#fffbf6;--mark:#854811;--alarm:#763f09;--alarmbg:#f4e3c9}
body.night{--ink:#fff5e6;--bg:linear-gradient(#22272c,#14181b);--line:#555c56;--face:#272e33;--mark:#ffe0a6;--alarm:#ffe0a6;--alarmbg:#4b3521}
.phone{position:relative;width:360px;height:800px;background:var(--bg);padding:28px 16.2px 12px;display:flex;flex-direction:column;overflow:hidden}
.tag{position:absolute;left:0;right:0;top:0;height:28px;background:#28221c;color:#fff5e6;font-size:13px;font-weight:700;text-align:center;line-height:28px;z-index:9}
b,h1,h2,.value{font-weight:700}
h1{letter-spacing:-.04em;line-height:1.2;margin-bottom:12px}
h2{font-size:20px;line-height:24px;margin:14px 0 8px}
small{display:block}
.ic{display:inline-block;flex:none;-webkit-mask-size:contain;-webkit-mask-repeat:no-repeat;mask-size:contain;mask-repeat:no-repeat}
.face{background:linear-gradient(#fffbf6,#efe2cf);border:2px solid #fffdf9;box-shadow:0 3px 4px #50391b65}
.night .face{background:#272e33;border-color:#4b514e;box-shadow:0 3px 4px #0008}
.ride{flex:1;display:flex;flex-direction:column;min-height:0;padding-top:18.4px}
.ride.sub{padding-top:0}
.status{position:relative;display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:18px;flex:none}
.it{display:flex;align-items:center;gap:4px;white-space:nowrap}
.right{flex:1;display:flex;justify-content:flex-end;gap:10px}
.lay-a,.lay-b,.lay-c{flex:1;min-height:0;display:flex;flex-direction:column;margin:9.6px 0}
.lay-a .k-main{flex:3;min-height:172px;padding-top:18.4px;margin-bottom:9.6px}
.grid{flex:2;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:9.6px}
.lay-b{gap:9.6px}.lay-b .field{flex:1}
.lay-c{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:9.6px}
.field{position:relative;border-radius:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px 4px;min-width:0;min-height:96px;text-align:center}
.value{font-variant-numeric:tabular-nums;white-space:nowrap}
.label{white-space:nowrap}
.under{line-height:1.2}
.unit{font-weight:400;letter-spacing:0}
.status .pen{right:50%;margin-right:-14px;top:-14px}
.tile.stack{flex-wrap:wrap}.stack .grow{flex-basis:100%}.stack .now{flex:1}
.editing{border:2px dashed var(--mark)!important}
.pen{position:absolute;right:-4px;top:-6px;width:28px;height:28px;border-radius:14px;background:var(--mark);display:flex;align-items:center;justify-content:center}
.held{border-color:var(--mark)!important;overflow:hidden}
.holdfill{position:absolute;left:0;top:0;bottom:0;background:var(--ink);opacity:.14}
.finger{position:absolute;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:26px;background:#85481140;border:3px solid #854811;z-index:5}
.night .finger{background:#ffe0a640;border-color:#ffe0a6}
.actions{display:flex;flex-wrap:wrap;gap:8.8px;padding:8px 0;flex:none}
.btn{flex:1 1 112px;min-height:54px;border-radius:16px;border:2px solid #fffdf9;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:700;line-height:1.2;padding:8px 12px}
.three .btn{flex-basis:96px;padding:8px 6px}
.ride .btn,.sheet .btn{background:linear-gradient(#fff9ee,#edd8bd 47%,#d1af84);color:#362514;box-shadow:0 2px 1px #b98550,0 6px 7px #54371744}
.btn.rideEnd{background:linear-gradient(#fff9f3,#e5b496)!important;color:#6f270f!important}
.night .ride .btn,.night .sheet .btn{background:#6a4f37;border-color:#857459;color:#fff5e6;box-shadow:0 3px 4px #55341655}
.night .btn.rideEnd{background:#653224!important;border-color:#986953;color:#ffe0cc!important}
.btn.secondary{flex:none;width:100%;border-radius:48px;background:linear-gradient(#fffefa,#f8ebd9)!important;color:#28221c!important;border-color:#fffdf9!important;box-shadow:0 2px 1px #b69770,0 4px 6px #54371733!important}
.hint{flex-basis:100%;border-left:3px solid transparent;padding:0 9.6px;line-height:1.35}
.hint.strong{font-weight:700;border-left-color:var(--ink)}
.panel{flex:1;display:flex;flex-direction:column;min-height:0}
.backrow{display:flex;align-items:center;gap:8px;min-height:64px;flex:none}
.rows{display:flex;flex-direction:column;gap:10px;margin-bottom:2px}
.tile{position:relative;min-height:56px;border-radius:18px;border:1px solid #fffdf9;background:linear-gradient(#fffdf8,#f1e2ce);box-shadow:0 2px 3px #55341655;padding:8px 13.6px;display:flex;align-items:center;gap:10px}
.night .tile{background:#272e33;border-color:#4b514e;box-shadow:0 3px 4px #0008}
.picked{border:2px solid var(--mark)!important}
.grow{flex:1;min-width:0}
.now{white-space:nowrap;font-variant-numeric:tabular-nums}
.mark{width:24px;flex:none}
.choice{min-height:128px}
.thumb{width:72px;height:108px;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:1fr;gap:4px;flex:none}
.thumb i{border-radius:5px;background:var(--mark);opacity:.75}
.thumb .w2{grid-column:span 2}
.thumb.tA{grid-template-rows:2.4fr 1fr 1fr}
.bottom{margin-top:auto;padding-bottom:8px}
.qsgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.qs{position:relative;min-height:88px;border-radius:18px;background:linear-gradient(#e6ecd8,#dbe3c6);color:#3e5425;--ink:#3e5425;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:8px 2px;text-align:center}
.night .qs{background:#30412b;color:#def1bd;--ink:#def1bd}
.qs.off{background:transparent!important;border:2px dashed var(--line);color:var(--ink)}
.night .qs.off{color:#fff5e6;--ink:#fff5e6}
.badge{position:absolute;right:-5px;top:-6px;width:26px;height:26px;border-radius:13px;background:var(--mark);display:flex;align-items:center;justify-content:center}
.night .badge,.night .pen{--face:#272e33}
.clockicon{font-size:17px;line-height:26px}
.panel p{margin-top:14px}
.scrim{position:absolute;inset:0;background:#0007;z-index:6}
.sheet{position:absolute;left:8px;right:8px;bottom:8px;border-radius:26px;padding:20px 16px;display:flex;flex-direction:column;gap:12px;z-index:7}
.sheet .btn{flex:none;width:100%}
.actions.sun{column-gap:16px;align-items:flex-end}
.sunring{position:relative;width:64px;height:64px;border-radius:32px;flex:none}
.sunbtn{width:64px;height:64px;border-radius:32px;display:flex;align-items:center;justify-content:center}
.sunbtn.inring{position:absolute;left:4px;top:4px;width:56px;height:56px}
.pair{flex:1;min-width:0;display:flex;gap:8.8px}
.pair .btn{flex:1 1 0;min-width:0;min-height:64px;padding:8px 4px}
.pair.stack{flex-direction:column}
.pair.stack .btn{flex:none;min-height:56px}
.bright{position:absolute;top:0;left:0;width:64px;height:372px;border-radius:32px;border:2px solid var(--mark)!important;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-top:2px;gap:4px;z-index:6;overflow:hidden;box-shadow:0 8px 22px #0007!important}
.bright>*{flex:none}
.bright.half{height:212px}
.bright.half .auto,.bright.half .pct,.bright.half .track{opacity:.55}
.foot{width:60px;height:60px;display:flex;align-items:center;justify-content:center}
.auto{width:56px;height:56px;border-radius:28px;border:2px solid var(--line);display:flex;align-items:center;justify-content:center;font-weight:700}
.auto.on{background:var(--mark);color:var(--face);border-color:var(--mark)}
.track{position:relative;width:56px;height:200px}
.rail{position:absolute;left:0;width:56px;top:0;bottom:0;border-radius:28px;background:var(--line);overflow:hidden}
.fill{position:absolute;left:0;right:0;bottom:0;background:var(--mark)}
.knob{position:absolute;left:0;width:56px;height:56px;border-radius:28px;background:linear-gradient(#fff9ee,#edd8bd);border:3px solid #362514;box-shadow:inset 0 0 0 2px #fffdf9,0 2px 4px #0006}
.night .knob{background:#6a4f37;border-color:#fff5e6;box-shadow:inset 0 0 0 2px #857459,0 2px 4px #000a}
"""

# Zmniejsza liczbę tylko, gdy nie mieści się w polu; zgłasza to, co i tak wystaje.
FIT = """() => {
  const problems = [], sizes = {};
  // Boczny margines liczby w małym polu; ekrany "dziś" zostają jak na main.
  const SIDE = 16;
  const fields = [...document.querySelectorAll('.field')];
  const width = (e) => e.getBoundingClientRect().width;
  const six = [];
  for (const field of fields) {
    const value = field.querySelector('.value'), label = field.querySelector('.label');
    const kind = field.className.match(/k-([a-z-]+)/)[1];
    const small = (kind === 'a-small' || kind === 'six') && !field.classList.contains('main-look');
    // Czas (8 znaków) i sześć pól trzymają boczny margines; reszta jak dotąd.
    const wide = small && (kind === 'six' || value.firstChild.textContent.trim().length >= 8);
    const room = field.clientWidth - (wide ? 2 * SIDE : 8);
    let size = parseFloat(value.style.fontSize);
    const floor = wide ? 24 : +value.dataset.min;
    while (width(value) > room && size > floor) value.style.fontSize = (--size) + 'px';
    if (kind === 'six') {
      const used = () => label.offsetHeight + value.offsetHeight + field.querySelector('.under').offsetHeight;
      while (used() > field.clientHeight - 12 && size > floor) value.style.fontSize = (--size) + 'px';
      six.push({field, value, size, short: value.textContent.trim().length <= 4});
    }
  }
  // Wszystkie liczby w sześciu polach są najwyżej tak duże jak czteroznakowe; linia liczby ma jedną wysokość.
  const cap = Math.min(...six.filter(f => f.short).map(f => f.size), 999);
  for (const f of six) {
    f.value.style.fontSize = Math.min(f.size, cap) + 'px';
    f.value.style.lineHeight = Math.round(Math.min(cap, 96) * 1.05) + 'px';
  }
  for (const field of fields) {
    const value = field.querySelector('.value'), label = field.querySelector('.label');
    let size = parseFloat(value.style.fontSize);
    // Duża liczba zmniejsza się też wtedy, gdy nie mieści się na wysokość (tekst 200%).
    while (field.classList.contains('k-main') && size > 60 && value.getBoundingClientRect().bottom > field.getBoundingClientRect().bottom - 6)
      value.style.fontSize = (--size) + 'px';
    const kind = field.className.match(/k-([a-z-]+)/)[1];
    const box = field.getBoundingClientRect();
    const now = sizes[kind] || {w: 999, h: 999, font: {}};
    now.w = Math.min(now.w, Math.round(box.width));
    now.h = Math.min(now.h, Math.round(box.height));
    const chars = (value.firstChild.textContent || '').trim().length;
    now.font[chars] = Math.round(size);
    sizes[kind] = now;
    for (const text of [value, label])
      if (text.getBoundingClientRect().width > field.clientWidth - 4) problems.push('za szerokie: ' + text.textContent);
    if (field.scrollHeight > field.clientHeight + 1 && !field.classList.contains('held') && !field.querySelector('.pen'))
      problems.push('za wysokie: ' + label.textContent);
  }
  const phone = document.querySelector('.phone').getBoundingClientRect();
  const sun = document.querySelector('.sunring');
  if (sun) {
    const at = sun.getBoundingClientRect();
    const buttons = [...document.querySelectorAll('.actions .btn')];
    const boxes = buttons.map(b => b.getBoundingClientRect());
    sizes.buttons = boxes.map(b => [Math.round(b.width), Math.round(b.height)]);
    sizes.gap = Math.round(Math.min(...boxes.map(b => b.left)) - at.right);
    if (buttons.some(b => b.scrollWidth > b.clientWidth + 1)) problems.push('napis nie mieści się w przycisku');
    const belt = document.querySelector('.bright');
    if (belt) {
      belt.style.left = (at.left - phone.left) + 'px';
      belt.style.top = (at.bottom - belt.offsetHeight - phone.top) + 'px';
      const r = belt.getBoundingClientRect(), bar = document.querySelector('.status').getBoundingClientRect();
      if (boxes.some(b => b.left < r.right + 8 && b.top < r.bottom && b.bottom > r.top)) problems.push('belka zakrywa przycisk');
      if (r.top < bar.bottom + 4) problems.push('belka zakrywa belkę stanu');
      if (belt.firstElementChild.getBoundingClientRect().top < r.top + 2 && !belt.classList.contains('half')) problems.push('belka za niska');
      sizes.belt = [Math.round(r.width), Math.round(r.height), Math.round(r.top)];
      const main = document.querySelector('.field .value').getBoundingClientRect();
      sizes.firstNumber = [Math.round(main.left), Math.round(main.bottom)];
    }
  }
  for (const e of document.querySelectorAll('.actions,.bottom,.rows,.panel p,.qsgrid,.sheet'))
    if (e.getBoundingClientRect().bottom > phone.bottom + 1) problems.push('poza ekranem: ' + e.className);
  return {problems, sizes};
}"""


def screens():
    D, N, BIG, BIGN = Screen(), Screen(night=True), Screen(scale=2), Screen(night=True, scale=2)
    idea = "JASNOŚĆ EKRANU · MVP, osobne zatwierdzenie"
    moving_hint = lambda s: s.actions("Układ zmienisz na postoju albo na pauzie.", strong=True)
    started = lambda s: s.actions("Ruszasz. Edycja zamknięta, zmiany są zapisane.", strong=True)
    held = '<span class="finger" style="left:50%;top:34%"></span>'
    out = {
        "01-teraz-dzien": (D, today(D)), "02-teraz-noc": (N, today(N)),
        "03-przytrzymanie-pola": (D, D.ride(held=(4, 65))),
        "04-tryb-edycji-dzien": (D, D.ride(edit=True)), "05-tryb-edycji-noc": (N, N.ride(edit=True)),
        "06-ustawienia-pozycja": (D, D.settings()), "07-ustawienia-ekran-jazdy": (D, D.settings_editor()),
        "08-lista-danych-dzien": (D, D.data_list()), "09-lista-danych-noc": (N, N.data_list()),
        "10-wybor-ukladu-dzien": (D, D.layouts()), "11-wybor-ukladu-noc": (N, N.layouts("C")),
        "12-dwa-duze-dzien": (D, D.ride("B")), "13-dwa-duze-noc": (N, N.ride("B")),
        "14-szesc-dzien": (D, D.ride("C")), "15-szesc-noc": (N, N.ride("C")),
        "16-belka-edycja-dzien": (D, D.belt()), "17-belka-edycja-noc": (N, N.belt()),
        "18-belka-po-zmianie": (D, D.ride(bluetooth=False)),
        "19-jazda-proba-edycji-dzien": (D, D.ride(footer=moving_hint(D), overlay=held)),
        "20-jazda-proba-edycji-noc": (N, N.ride(footer=moving_hint(N), overlay=held)),
        "21-ruszasz-w-trakcie-edycji": (D, D.ride("C", footer=started(D))),
        "22-domyslny-pytanie": (D, D.confirm()),
        "23-domyslny-przywrocony": (D, D.ride(footer=D.actions("Przywrócono układ domyślny.", strong=True, paused=True))),
        "24-tekst200-szesc-dzien": (BIG, BIG.ride("C")), "25-tekst200-szesc-noc": (BIGN, BIGN.ride("C")),
        "26-tekst200-piec": (BIG, BIG.ride("A")), "27-tekst200-dwa": (BIG, BIG.ride("B")),
        "28-tekst200-lista-danych": (BIG, BIG.data_list()), "29-tekst200-belka": (BIG, BIG.belt()),
    }
    b = lambda s, layout="A", **kw: s.ride(layout, footer=s.sun_actions(kw.pop("progress", None)), **kw)
    today_data = ["speed", "distance", "time", "avg"]
    D.as_main = True
    on_main = today_like(b(D, data=today_data))
    D.as_main = False
    brightness = {
        "j01-spoczynek-dzisiejszy-uklad": (D, on_main),
        "j02-spoczynek-piec-dzien": (D, b(D)), "j03-spoczynek-piec-noc": (N, b(N)),
        "j04-spoczynek-dwa-dzien": (D, b(D, "B")), "j05-spoczynek-szesc-noc": (N, b(N, "C")),
        "j06-przytrzymanie-dzien": (D, b(D, progress=65)), "j07-przytrzymanie-noc": (N, b(N, progress=65)),
        "j08-wysuwanie-polowa": (D, b(D, overlay=D.slider(70, half=True))),
        "j09-belka-piec-dzien": (D, b(D, overlay=D.slider(70))),
        "j10-belka-piec-noc": (N, b(N, overlay=N.slider(35))),
        "j11-belka-auto-szesc": (D, b(D, "C", overlay=D.slider(55, auto=True))),
        "j12-belka-dwa-dzien": (D, b(D, "B", overlay=D.slider(70))),
        "j13-tekst200-spoczynek": (BIG, b(BIG, "C")),
        "j14-tekst200-belka-szesc": (BIG, b(BIG, "C", overlay=BIG.slider(70))),
        "j15-tekst200-belka-piec": (BIG, b(BIG, "A", overlay=BIG.slider(70))),
        "j16-tekst200-belka-dwa": (BIG, b(BIG, "B", overlay=BIG.slider(70))),
    }
    out.update({name: (screen, body, idea) for name, (screen, body) in brightness.items()})
    return out


def today_like(html):
    """Siatka jak na main: trzecie małe pole na całą szerokość."""
    return html.replace('<div class="grid">', '<div class="grid today">')


def today(s):
    """Ekran z main: prędkość i trzy pola (średnia na całą szerokość)."""
    s.as_main = True
    html = today_like(s.ride(data=["speed", "distance", "time", "avg"]))
    s.as_main = False
    return html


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
        page = browser.new_page(viewport={"width": WIDTH, "height": HEIGHT}, device_scale_factor=3)
        page.route("**/*", lambda route: route.abort())  # plansza nie sięga do sieci
        for name, (screen, body, *tag) in pages.items():
            if only and not any(name.startswith(o) for o in only):
                continue
            tag_html = f'<div class="tag">{tag[0]}</div>' if tag else ""
            page.set_content(
                f'<!doctype html><meta charset="utf-8"><style>{fonts}{CSS}{masks}.today>.field:last-child{{grid-column:span 2}}</style>'
                f'<body class="{"night" if screen.night else ""}"><div class="phone">{tag_html}{body}</div>', wait_until="load")
            page.evaluate("document.fonts.ready")
            report[name] = page.evaluate(FIT)
            page.screenshot(path=OUT / f"{name}.png")
        browser.close()
    for name, result in report.items():
        print(name, json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
