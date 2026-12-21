# KLUB-01 · jedno wydarzenie w zakładce Klub

21 grudnia 2026 · projekt, bez kodu aplikacji i serwera · Refs #613

**Status: do oceny.** Zakres z komentarza w #613 (Klub, etap 2). Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). **Nazwa i daty wydarzenia są przykładowe**; miasto, nazwy i liczby są zmyślone. Plik „-calosc” pokazuje całą treść ekranu, który się przewija.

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
| `20` | cała zakładka Klub: wydarzenie, a pod nim to, co jest w niej dziś |

**Nocne ekrany Klubu i Dzisiaj (parzyste `02`–`16`) są odłożone**, poza pierwszym wdrożeniem.

## Zasady

- **Kto widzi:** ranking wydarzenia (Twoja nazwa, kilometry, liczba jazd, miejsce) widzą tylko uczestnicy. Osoba spoza wydarzenia nie dostaje rankingu ani liczby uczestników. Ranking miasta działa osobno, a organizator i administrator 4VELO widzą trasy, także z jazd poza wydarzeniem. Zgoda mówi to wszystko i ma „Więcej o prywatności”.
- **Dołączenie:** dobrowolne; „Dołączam” i „Nie teraz” wyglądają tak samo, oba są zawsze widoczne. Liczą się tylko jazdy po dołączeniu.
- **Ranking:** kilometry, z podpisem „Ranking testowy, bez nagród”. Bez prędkości, nagród i zachęt do szybkiej jazdy.
- **Własny wiersz:** ramka, tło i napis „Ty”, więc nie tylko kolor.
- **Wypisanie:** kilometry przestają się liczyć, osoba znika z rankingu wydarzenia, jazdy zostają zapisane na serwerze, ranking miasta się nie zmienia; po ponownym dołączeniu liczenie od zera.

## Do decyzji

1. **Ranking miasta.** Zgoda mówi „Ranking miasta działa osobno”, a zakładka Klub pokazuje dziś „Ranking miasta jeszcze nie działa.” (`20`). Przed wdrożeniem jedno z tych zdań trzeba zmienić.
2. **Kolejność w zakładce.** Wydarzenie stoi nad miastem i wynikami. Gdy nie ma jeszcze żadnej jazdy, pod wynikami zostaje dzisiejszy przycisk startu (nie rysowano).
3. **Przycisk na karcie** „Zobacz i dołącz” prowadzi do informacji; samo dotknięcie nie zapisuje.
4. **Bez sieci** nie pokazujemy zapamiętanego rankingu.
5. **Zgoda przy tekście 200%:** „Dołączam” i „Nie teraz” są widoczne, zanim cały tekst zostanie przewinięty, jak w zatwierdzonym wyjaśnieniu o lokalizacji.

## Generator

`python skrypty/plansza.py` (playwright i Edge, bez sieci); korzysta z generatora UKLAD-JAZDY-01 i ikony oka z PIERWSZA-JAZDA-01.
