# KLUB-01 · jedno wydarzenie w zakładce Klub

21 grudnia 2026 · projekt, bez kodu aplikacji i serwera · Refs #613

**Status: zatwierdzone przez Doradcę 21.12.2026 w ramach stałego upoważnienia.** Zakres z komentarza w #613 (Klub, etap 2). Każdy ekran to osobny plik w [`ekrany/`](ekrany/) (360 × 800 dp, 3×). **Nazwa i daty wydarzenia są przykładowe**; miasto, nazwy i liczby są zmyślone. Plik „-calosc” pokazuje całą treść ekranu, który się przewija.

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

- **Kto widzi:** ranking wydarzenia (Twoja nazwa, kilometry, liczba jazd, miejsce) widzą tylko uczestnicy. Osoba spoza wydarzenia nie dostaje rankingu ani liczby uczestników. Ranking miasta jest osobny (zalogowani z tego miasta mogą zobaczyć nazwę i kilometry, także jeśli aplikacja jeszcze go nie pokazuje), a organizator i administrator 4VELO widzą trasy, także z jazd poza wydarzeniem. Zgoda mówi to wszystko i ma „Więcej o prywatności”.
- **Dołączenie:** dobrowolne; „Dołączam” i „Nie teraz” wyglądają tak samo, oba są zawsze widoczne. Liczą się tylko jazdy po dołączeniu.
- **Ranking:** kilometry, z podpisem „Ranking testowy, bez nagród”. Bez prędkości, nagród i zachęt do szybkiej jazdy.
- **Własny wiersz:** ramka, tło i napis „Ty”, więc nie tylko kolor.
- **Wypisanie:** kilometry przestają się liczyć, osoba znika z rankingu wydarzenia, jazdy zostają zapisane na serwerze, ranking miasta się nie zmienia; po ponownym dołączeniu liczenie od zera.

## Ustalone

1. **Kolejność w zakładce.** Wydarzenie stoi nad miastem i wynikami. Gdy nie ma jeszcze żadnej jazdy, pod wynikami zostaje dzisiejszy przycisk startu (nie rysowano).
2. **Przycisk na karcie** „Zobacz i dołącz” prowadzi do informacji; samo dotknięcie nie zapisuje.
3. **Bez sieci** nie pokazujemy zapamiętanego rankingu.
4. **Zgoda przy tekście 200%:** „Dołączam” i „Nie teraz” są widoczne, zanim cały tekst zostanie przewinięty, jak w zatwierdzonym wyjaśnieniu o lokalizacji.
5. **Nocne kolory** Klubu i Dzisiaj są odłożone.
6. **Wydarzenie testowe:** prawdziwą nazwę i daty podaje właściciel przed wdrożeniem wydarzenia; „Zimowe kilometry” to przykład.

## Generator

`python skrypty/plansza.py` (playwright i Edge, bez sieci); korzysta z generatora UKLAD-JAZDY-01 i ikony oka z PIERWSZA-JAZDA-01.
