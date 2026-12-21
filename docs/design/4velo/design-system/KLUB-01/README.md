# KLUB-01 · jedno wydarzenie w zakładce Klub

21 grudnia 2026 · projekt, bez kodu aplikacji i serwera · Refs #613

**Status: do oceny.** Zakres z komentarza w #613 (Klub, etap 2). Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). Wydarzenie, miasto, nazwy i liczby są zmyślone. Plik „-calosc” pokazuje całą treść ekranu, który się przewija.

## Ekrany

| Pliki | Co pokazują |
|---|---|
| `01`, `02` | karta wydarzenia przed dołączeniem |
| `03`, `04` | informacja przed dołączeniem |
| `05`, `06` | ranking po dołączeniu, własny wiersz wyróżniony |
| `07`, `08` | pusty ranking |
| `09`, `10` | „Wypisz się” |
| `11`, `12` | brak sieci |
| `13`, `14` | brak wydarzenia |
| `15`, `16` | Dzisiaj z hasłem „Odkrywaj i jedź razem z innymi.” |
| `17`–`19` | tekst 200% |

## Zasady

- **Kto widzi:** nazwę zawodnika, kilometry, liczbę jazd i miejsce widzą tylko uczestnicy wydarzenia. Osoba spoza wydarzenia nie dostaje rankingu ani liczby uczestników.
- **Dołączenie:** dobrowolne; „Dołączam” i „Nie teraz” wyglądają tak samo, oba są zawsze widoczne. Liczą się tylko jazdy po dołączeniu.
- **Ranking:** kilometry, z podpisem „Ranking testowy, bez nagród”. Bez prędkości, nagród i zachęt do szybkiej jazdy.
- **Własny wiersz:** ramka, tło i napis „Ty”, więc nie tylko kolor.
- **Wypisanie:** kilometry przestają się liczyć, osoba znika z rankingu, jazdy zostają; po ponownym dołączeniu liczenie od zera (jak w [PIERWSZA-JAZDA-01](../PIERWSZA-JAZDA-01/README.md)).

## Do decyzji

1. **Kto widzi ranking.** [PIERWSZA-JAZDA-01](../PIERWSZA-JAZDA-01/README.md) (ekrany `12`–`14`) mówi, że ranking wydarzenia ogólnego widzą zalogowane osoby ze wszystkich miast. Tu jest nowsze ustalenie: tylko uczestnicy. Ekrany pierwszego uruchomienia trzeba wtedy poprawić.
2. **Organizator.** Dopisane zdanie „Organizator może usunąć błędną jazdę z rankingu.”, bo „tylko uczestnicy” go nie obejmuje.
3. **Układ zakładki Klub.** Wydarzenie stoi nad miastem; dzisiejsze „Twoje wyniki”, przycisk startu i napis o rankingu miasta nie są tu rysowane.
4. **Przycisk na karcie** „Zobacz i dołącz” prowadzi do informacji; samo dotknięcie nie zapisuje.
5. **Noc.** Aplikacja ma dziś nocne kolory tylko na ekranie jazdy; nocne wersje Klubu i Dzisiaj to propozycja.
6. **Bez sieci** nie pokazujemy zapamiętanego rankingu.

## Generator

`python skrypty/plansza.py` (playwright i Edge, bez sieci); korzysta z generatora UKLAD-JAZDY-01 i ikony oka z PIERWSZA-JAZDA-01.
