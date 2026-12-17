def L(h):
    h=h.lstrip('#')[:6]; c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    c=[x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4 for x in c]
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]
def cr(a,b):
    la,lb=sorted([L(a),L(b)],reverse=True); return (la+0.05)/(lb+0.05)
pairs=[
# (opis, fg, bg, próg)
("Tekst główny / tło main góra","#171d21","#fffaf4",4.5),
("Tekst główny / tło main dół","#171d21","#f7ecdd",4.5),
("Przycisk primary tekst / dół gradientu","#28221c","#d1af84",4.5),
("Intro primary tekst / dół gradientu","#41321d","#d1af84",4.5),
("Nav tekst / aktywna dół #bd996a","#28221c","#bd996a",4.5),
("Mapa tekst / dół #d69d54","#28221c","#d69d54",4.5),
("RIDE akcja tekst / dół #d4b68f","#362514","#d4b68f",4.5),
("RIDE Zakończ / dół #e5b496","#6f270f","#e5b496",4.5),
("Etykieta small #854811 / #fffaf4","#854811","#fffaf4",4.5),
("Etykieta small #854811 / #f7ecdd","#854811","#f7ecdd",4.5),
("Intro tag #8a501b / #fffaf4","#8a501b","#fffaf4",4.5),
("Filar 1 błękit #194d73 / kafel dół #f1e2ce","#194d73","#f1e2ce",4.5),
("Filar 2 oliwka #456127 / #f1e2ce","#456127","#f1e2ce",4.5),
("Filar 3 ochra #80501e / #f1e2ce","#80501e","#f1e2ce",4.5),
("Filar 4 terakota #8d3e2f / #f1e2ce","#8d3e2f","#f1e2ce",4.5),
("Opis lead #594635 / #f7ecdd","#594635","#f7ecdd",4.5),
("Notatka #634a37 / #fffaf4","#634a37","#fffaf4",4.5),
("Okres #605547 / kafel #f1e2ce","#605547","#f1e2ce",4.5),
("Błąd #8e2921 / #fffaf4","#8e2921","#fffaf4",4.5),
("Disabled #5e5550 / #e9e1d8","#5e5550","#e9e1d8",4.5),
("Chip Jazda #3e5425 / #e6ecd8","#3e5425","#e6ecd8",4.5),
("Chip Pauza #763f09 / #f4e3c9","#763f09","#f4e3c9",4.5),
("Noc tekst #fff5e6 / #14181b","#fff5e6","#14181b",4.5),
("Noc chip #def1bd / #30412b","#def1bd","#30412b",4.5),
("Noc chip pauza #ffe0a6 / #4b3521","#ffe0a6","#4b3521",4.5),
("Noc akcja #fff5e6 / #4e3825","#fff5e6","#4e3825",4.5),
("Noc Zakończ #ffe0cc / #653224","#ffe0cc","#653224",4.5),
("Moja pozycja #164465 / #dcebf5","#164465","#dcebf5",4.5),
("COOPERATE #4d622c / kafel #f1e2ce","#4d622c","#f1e2ce",4.5),
("Fokus #073e61 / #f7ecdd (3:1 nietekst.)","#073e61","#f7ecdd",3),
("Fokus nav #174c73 / aktywna #bd996a","#174c73","#bd996a",3),
("Obrys Mapy aktywnej #694019 / #d69d54","#694019","#d69d54",3),
("Krawędź pola #876e55 / #fffdfa","#876e55","#fffdfa",3),
("Krawędź OPS #92714d / #fff9ee","#92714d","#fff9ee",3),
("Aktywna nav dół #bd996a / szyna dół #e9daca","#bd996a","#e9daca",3),
("Aktywna nav góra #f9e7c4 / szyna góra #fffaf3","#f9e7c4","#fffaf3",3),
("Postęp #576f34 / tor #e6dfcf","#576f34","#e6dfcf",3),
("Linie list #d5c2ab / #f7ecdd (dekoracyjne)","#d5c2ab","#f7ecdd",None),
]
print("| Para | Kontrast | Próg | Wynik |\n|---|---|---|---|")
for d,f,b,t in pairs:
    c=cr(f,b); w="—" if t is None else ("PASS" if c>=t else "FAIL")
    print(f"| {d} | {c:.2f}:1 | {t or 'info'} | {w} |")
