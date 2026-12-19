"""DZWIEKI-01: trzy zestawy dzwiekow 4VELO. Uzycie: python skrypty/dzwieki.py [--sprawdz]   (Python 3 + numpy, bez sieci i bez probek)
Zapisuje wav/**.wav, pomiary.json i odsluch.html. Z --sprawdz niczego nie zapisuje, tylko porownuje wynik z plikami w repo.
Wszystko powstaje z sinusow i szumu o stalym ziarnie, wiec kazde uruchomienie daje te same pliki. Kod 1 = cos nie przechodzi."""
import base64, io, json, sys, wave
from pathlib import Path
import numpy as np
D = Path(__file__).resolve().parent.parent; FS = 48000
ZDARZENIA = [("start", "Start jazdy"), ("pauza", "Pauza"), ("wznow", "Wznów"), ("koniec", "Koniec, zapisano"), ("gps-brak", "Utrata GPS"), ("gps-wrocil", "GPS wrócił"), ("blad", "Błąd"), ("zakladka", "Zmiana zakładki")]
CEL, SZCZYT, CISZEJ = -20.5, -1.5, 18   # LUFS (najglosniejsze 400 ms), dBTP, o ile dB ciszej zakladka

# ---------- synteza ----------
def szum(n, ziarno, lo, hi):
    X = np.fft.rfft(np.random.Generator(np.random.PCG64(ziarno)).standard_normal(n)); f = np.fft.rfftfreq(n, 1/FS)
    return np.fft.irfft(X/(1+(lo/np.maximum(f, 1))**4)/(1+(f/hi)**4), n)
def uderz(f, tony, atak=.002, kontakt=0, ziarno=1, dl=1.6):
    """Jedno uderzenie: tony wlasne [(krotnosc, sila, zanik w s)] i krotki szum dotkniecia."""
    n = int(dl*FS); t = np.arange(n)/FS
    y = sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t/z) for k, a, z in tony)
    if kontakt: s = szum(n, ziarno, 700, 3500); y += kontakt*s/np.abs(s[:480]).max()*np.exp(-t/.004)
    m = int(atak*FS); y[:m] *= .5-.5*np.cos(np.pi*np.arange(m)/m); return y
def uloz(dl, *co):
    """co = (czas, glosnosc, uderzenie); lagodne wyciszenie ostatnich 30% i zero na koncu."""
    y = np.zeros(int(dl*FS))
    for t, g, u in co: i = int(t*FS); m = min(len(u), len(y)-i); y[i:i+m] += g*u[:m]
    m = int(.3*len(y)); y[-m:] *= .5+.5*np.cos(np.pi*np.arange(m)/(m-1)); return y
def drewno(f, z=.06, g=.35): return uderz(f, [(1, 1, z), (2.76, .28, z*.35), (5.4, .08, z*.15)], .002, g, int(f))
def kamien(f, z=.13): return uderz(f, [(1, 1, z), (2.32, .35, z*.5), (4.25, .12, z*.25)], .0015, .2, int(f))
def dzwonek(f, z=.2): return uderz(f, [(1, 1, z), (1.003, .35, z), (2.01, .3, z*.5), (3.02, .08, z*.25)], .008)
def zapadka(f): return uderz(f, [(1, 1, .014), (1.63, .6, .010), (2.45, .3, .006)], .0012, .45, int(f))
def lancuch(f, z=.035): return uderz(f, [(1, 1, z), (1.58, .6, z*.7), (2.47, .3, z*.4)], .002, .5, int(f))
def szprycha(f, z=.16): return uderz(f, [(1, 1, z), (2.0, .25, z*.4), (3.01, .12, z*.2)], .002, .1, int(f))

def drewno_i_kamien():
    d, k = drewno, kamien
    return {"start": uloz(.48, (0, .8, d(620)), (.11, .9, d(830)), (.22, 1, k(1240))),
        "pauza": uloz(.48, (0, 1, d(1110)), (.23, 1, d(620, .08))),
        "wznow": uloz(.34, (0, .9, d(740)), (.09, 1, k(1110, .1))),
        "koniec": uloz(1.35, (0, .8, d(1110)), (.2, .85, d(930)), (.42, .9, d(740)), (.7, 1, k(620, .24)), (.7, .55, k(930, .2))),
        "gps-brak": uloz(.5, (0, 1, d(700, .05)), (.16, .5, d(700, .05)), (.32, .25, d(700, .05))),
        "gps-wrocil": uloz(.5, (0, .3, d(700, .05)), (.13, .55, d(700, .05)), (.26, 1, k(1050, .09))),
        "blad": uloz(.34, *((t, g, d(f, .045, .5)) for t in (0, .13) for f, g in ((540, 1), (578, .8)))),
        "zakladka": uloz(.06, (0, 1, d(1110, .012, .2)))}
def miekki_dzwonek():
    b = dzwonek
    return {"start": uloz(.5, (0, .7, b(698, .1)), (.12, .8, b(932, .1)), (.24, 1, b(1245, .16))),
        "pauza": uloz(.5, (0, .9, b(1047, .09)), (.22, 1, b(622, .2))),
        "wznow": uloz(.42, (0, .8, b(784, .07)), (.1, 1, b(1175, .16))),
        "koniec": uloz(1.5, (0, .7, b(1175, .2)), (.24, .75, b(932, .2)), (.5, .8, b(784, .22)), (.82, 1, b(622, .36)), (.82, .5, b(932, .32))),
        "gps-brak": uloz(.5, (0, 1, b(740, .07)), (.16, .5, b(740, .07)), (.32, .25, b(740, .07))),
        "gps-wrocil": uloz(.5, (0, .3, b(740, .06)), (.13, .55, b(740, .06)), (.26, 1, b(1109, .12))),
        "blad": uloz(.42, *((t, g, b(f, .075)) for t in (0, .17) for f, g in ((554, 1), (593, .8)))),
        "zakladka": uloz(.08, (0, 1, b(1175, .016)))}
def mechanizm_roweru():
    z, l, s = zapadka, lancuch, szprycha
    zw = [0, .22, .4, .54, .65, .73]   # wolne kolo zwalnia: coraz wieksze odstepy liczone od konca
    return {"start": uloz(.48, *((t, .75, z(f)) for t, f in ((0, 900), (.08, 980), (.145, 1080), (.195, 1200), (.235, 1330))), (.28, 1, l(1000, .05)), (.28, .7, s(1500, .08))),
        "pauza": uloz(.5, *((t, .8, z(f)) for t, f in ((0, 1330), (.045, 1180), (.105, 1040), (.19, 920))), (.31, 1, l(600, .06))),
        "wznow": uloz(.32, (0, 1, l(680, .03)), (.085, 1, l(1150, .03)), (.085, .7, s(1500, .07))),
        "koniec": uloz(1.4, *((.73-t, .6, z(1200-400*(.73-t))) for t in zw), (.95, 1, l(640, .05)), (.95, .8, s(960, .2)), (.95, .4, s(1440, .16))),
        "gps-brak": uloz(.5, *((t+d, g, z(950)) for t, g in ((0, 1), (.17, .5), (.34, .25)) for d in (0, .035))),
        "gps-wrocil": uloz(.5, *((t+d, g, z(950)) for t, g in ((0, .35), (.14, .6)) for d in (0, .035)), (.29, 1, l(950, .04)), (.29, .7, s(1425, .08))),
        "blad": uloz(.34, *((t, g, l(f, .045)) for t in (0, .14) for f, g in ((540, 1), (580, .8)))),
        "zakladka": uloz(.05, (0, 1, z(1330)))}
ZESTAWY = [("A-drewno-i-kamien", "A", "Drewno i kamień", "Krótkie, suche stuknięcia.", drewno_i_kamien),
    ("B-miekki-dzwonek", "B", "Miękki dzwonek", "Okrągłe tony, które chwilę wybrzmiewają.", miekki_dzwonek),
    ("C-mechanizm-roweru", "C", "Mechanizm roweru", "Zapadki wolnego koła i skok łańcucha.", mechanizm_roweru)]

def obecne():
    """Te same wzory co generateWavBase64 w mobile/src/services/SoundService.ts (origin/main), razem z volume = 0.7."""
    def g(fr, ms, kszt, f2=None):
        n = int(44100*ms/1000); t = np.arange(n)/44100; p = np.arange(n)/n
        w = (lambda f: np.sin(2*np.pi*f*t)) if kszt == "sine" else (lambda f: 1-4*np.abs(np.floor((f*t) % 1+.5)-(f*t) % 1))
        y = w(fr)+(w(f2)*.4 if f2 else 0); return y*np.minimum(1, p/.025)*np.minimum(1, (1-p)/.12)*.24*.7
    return {"ui_click": g(760, 45, "sine"), "ui_confirm": g(520, 130, "triangle", 660)}

# ---------- pomiary ----------
db = lambda x: 20*np.log10(max(float(x), 1e-9))
def filtr(y, fs, H): n = 1 << int(np.ceil(np.log2(len(y)+fs//2))); return np.fft.irfft(np.fft.rfft(y, n)*H(np.maximum(np.fft.rfftfreq(n, 1/fs), 1)), n)
def wagaK(f):
    """ITU-R BS.1770: polka wysokich tonow i filtr RLB, wspolczynniki dla 48 kHz."""
    z = np.exp(-2j*np.pi*f/48000); q = lambda b, a: (b[0]+b[1]*z+b[2]*z*z)/(1+a[0]*z+a[1]*z*z)
    return q((1.53512485958697, -2.69169618940638, 1.19839281085285), (-1.69065929318241, .73248077421585))*q((1, -2, 1), (-1.99004745483398, .99007225036621))
def lufs(y, fs):   # najglosniejsze okno 400 ms (momentary max); krotszy dzwiek dopelnia cisza
    e = np.concatenate([[0], np.cumsum(filtr(y, fs, wagaK)**2)]); w = int(.4*fs); e = np.pad(e, (0, w), mode="edge"); return -.691+10*np.log10((e[w:]-e[:-w]).max()/w+1e-12)
def prawdziwy_szczyt(y): n = 1 << int(np.ceil(np.log2(len(y)+64))); return np.abs(np.fft.irfft(np.fft.rfft(y, n), 4*n)*4).max()
glosnik = lambda f: 1/np.sqrt(1+(500/f)**8)                  # maly glosnik: przyjete odciecie 500 Hz, 24 dB/okt.
kieszen = lambda f: glosnik(f)/np.sqrt(1+(f/1500)**4)        # material tlumi gore: przyjete 1500 Hz, 12 dB/okt.
def pomiar(y, fs):
    X = np.abs(np.fft.rfft(y, 2*len(y)))**2; f = np.fft.rfftfreq(2*len(y), 1/fs); L = lufs(y, fs); i = int(.005*fs)
    return dict(ms=round(1000*len(y)/fs), szczyt_dBTP=round(db(prawdziwy_szczyt(y)), 1), glosnosc_LUFS=round(L, 1), ponizej_500Hz_proc=round(100*X[f < 500].sum()/X.sum(), 1), pasmo_glowne_Hz=int(round(f[X.argmax()], -1)),
        glosnik_strata_dB=round(L-lufs(filtr(y, fs, glosnik), fs), 1), kieszen_strata_dB=round(L-lufs(filtr(y, fs, kieszen), fs), 1), pierwsza_probka=float(y[0]), ostatnia_probka=float(y[-1]), ostatnie_5ms_dBFS=round(db(np.abs(y[-i:]).max()), 1), skladowa_stala=round(float(y.mean()), 5))
def wav(y, fs):
    b = io.BytesIO()
    with wave.open(b, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(fs); w.writeframes(np.round(y*32767).astype("<i2").tobytes())
    return b.getvalue()
def wczytaj(b):
    with wave.open(io.BytesIO(b)) as w: return np.frombuffer(w.readframes(w.getnframes()), "<i2")/32767, w.getframerate()
def obraz(y):   # energia w 10 pasmach 450-3500 Hz co 20 ms
    n = 960; y = y[:len(y)//n*n].reshape(-1, n)*np.hanning(n); X = np.abs(np.fft.rfft(y))**2; f = np.fft.rfftfreq(n, 1/FS); g = np.geomspace(450, 3500, 11)
    return np.stack([X[:, (f >= a) & (f < b)].sum(1) for a, b in zip(g, g[1:])])
def rozpoznanie(zest, snr, prob=50):
    """Czy komputer odroznia dzwieki przez 'kieszen' w szumie ulicy (widmo 1/f). Nie zastepuje ucha."""
    T = int(1.6*FS); kl = [k for k in zest if k != "zakladka"]; norm = lambda a: (a-a.mean())/np.linalg.norm(a-a.mean()); cz = {}
    for k in kl: y = np.zeros(T+FS//5); s = filtr(zest[k], FS, kieszen)[:len(zest[k])]; y[4800:4800+len(s)] = s; cz[k] = y
    wz = {k: np.sqrt(obraz(v)) for k, v in cz.items()}; wyn = {}
    f = np.maximum(np.fft.rfftfreq(T+FS//5, 1/FS), 20)
    for k in ("start", "pauza", "wznow"):
        ok = 0
        for p in range(prob):
            r = np.random.Generator(np.random.PCG64(1000+p)); sz = np.fft.irfft(np.fft.rfft(r.standard_normal(T+FS//5))/np.sqrt(f), T+FS//5); sz *= 10**((lufs(cz[k], FS)-snr-lufs(sz, FS))/20)
            prz = 960*int(r.integers(0, 5)); m = np.sqrt(np.maximum(obraz(np.roll(cz[k], prz)+sz)-obraz(sz).mean(1, keepdims=True), 0))
            pkt = {c: max(float((norm(m)*norm(np.roll(w, i, 1))).sum()) for i in range(5)) for c, w in wz.items()}; ok += max(pkt, key=pkt.get) == k
        wyn[k] = round(100*ok/prob)
    return wyn

# ---------- calosc ----------
pliki, P, bledy, html = {}, {}, [], {}
for kat, lit, nazwa, opis, fn in ZESTAWY:
    P[kat] = {}; gotowe = {}
    for k, y in fn().items():
        y = y*10**((CEL-(CISZEJ if k == "zakladka" else 0)-lufs(y, FS))/20); b = wav(y, FS); y, _ = wczytaj(b); m = pomiar(y, FS); P[kat][k] = m; gotowe[k] = y
        pliki[f"wav/{kat}/{k}.wav"] = b; html[lit+k] = b
        for zle, co in ((m["szczyt_dBTP"] > SZCZYT, "szczyt"), (k != "zakladka" and abs(m["glosnosc_LUFS"]-CEL) > .2, "glosnosc"), (m["ms"] > (1500 if k == "koniec" else 500), "dlugosc"), (m["pierwsza_probka"] or m["ostatnia_probka"] or m["ostatnie_5ms_dBFS"] > -50, "trzask na brzegu"), (m["ponizej_500Hz_proc"] > 10, "niskie tony"), (abs(m["skladowa_stala"]) > .002, "skladowa stala")):
            if zle: bledy.append(f"{kat} {k}: {co} {m}")
    P[kat]["rozpoznanie_w_kieszeni_proc"] = {f"dzwiek {s:+} dB wzgledem szumu": rozpoznanie(gotowe, s) for s in (0, -6, -12, -18)}
P["obecne"] = {}
for k, y in obecne().items(): b = wav(y, 44100); pliki[f"wav/obecne/{k}.wav"] = b; html[k] = b; P["obecne"][k] = pomiar(wczytaj(b)[0], 44100)
P["zasady"] = dict(cel_LUFS=CEL, najwyzszy_szczyt_dBTP=SZCZYT, zakladka_ciszej_dB=CISZEJ)
pliki["pomiary.json"] = (json.dumps(P, ensure_ascii=False, indent=1)+"\n").encode()
przyc = lambda id, n, kl="": f'<button data-g="{id}" class="{kl}">{n}</button>'
sekcje = "".join(f'<section><h2><b>{lit}</b> {nazwa}</h2><p>{opis}</p><button class="cala" data-j="{lit}start,{lit}pauza,{lit}wznow,{lit}koniec">Cała jazda</button><div>'+"".join(przyc(lit+k, n) for k, n in ZDARZENIA[:-1])+przyc(lit+"zakladka", "Zakładka, bardzo cicho", "cicho")+"</div></section>" for _, lit, nazwa, opis, _ in ZESTAWY)
pliki["odsluch.html"] = (D/"skrypty/odsluch.szablon.html").read_text(encoding="utf-8").replace("{{SEKCJE}}", sekcje).replace("{{DZWIEKI}}", json.dumps({k: base64.b64encode(b).decode() for k, b in html.items()})).encode()
for kat, m in P.items():
    if kat == "zasady": continue
    print(f"\n{kat}")
    for k, v in m.items(): print(f"  {k:12}", f"{v['ms']:5} ms {v['szczyt_dBTP']:6} dBTP {v['glosnosc_LUFS']:6} LUFS  <500Hz {v['ponizej_500Hz_proc']:4}%  glowne {v['pasmo_glowne_Hz']:5} Hz  glosnik -{v['glosnik_strata_dB']}  kieszen -{v['kieszen_strata_dB']}  koniec {v['ostatnie_5ms_dBFS']}" if "ms" in v else v)
for n, b in pliki.items():
    q = D/n
    if "--sprawdz" in sys.argv:
        if not q.exists() or q.read_bytes().replace(b"\r\n", b"\n") != b.replace(b"\r\n", b"\n"): bledy.append("inny niz w repo: "+n)
    else: q.parent.mkdir(parents=True, exist_ok=True); q.write_bytes(b)
print("\nodsluch.html", len(pliki["odsluch.html"])//1024, "KB; plikow", len(pliki), "\nbledy:", *(bledy or ["brak"]), sep="\n  "); sys.exit(bool(bledy))
