# PIERWSZA-JAZDA-01 · rejestracja i pierwsze uruchomienie

21 grudnia 2026 · projekt, bez kodu aplikacji i serwera · Refs #423, #578

**Status: zatwierdzone przez Adama 2026-12-21**, SHA `090c862d22d9dcb83056b91694d25e16ec614f77`: dołączanie do wydarzenia tylko przez „Dołączam” z możliwością wypisania się, wygląd i teksty nowych ekranów; noc na ekranach wejścia i Start później. Napisy „do decyzji” i „propozycja” na ekranach pochodzą sprzed zatwierdzenia. Wdrożenie: #713.

Droga nowej osoby od instalacji do ekranu „Start”.

## Warunki wdrożenia

- Kod po dwóch czystych jazdach na 0.3.16.
- Świadome dołączanie razem w aplikacji i na serwerze.
- Ekrany `02` i `16` trafiają do innych osób dopiero z gotową polityką prywatności i regulaminem, bez napisów „Tekst roboczy”.
- Tekst o lokalizacji zostanie skrócony razem z polityką.
- Na start konta zakłada właściciel, a rejestracja pozostaje zamknięta.

Ekrany to osobne pliki w [`ekrany/`](ekrany/) (szerokość 360 dp, 3×). Dane są zmyślone. Ekrany „jest” odtworzono w HTML z kodu na `main` (`9efc4f74`), nie z telefonu.

**Oznaczenia:** napis na górze mówi, czy ekran jest, czy jest nowy. Przerywana ramka to element, którego nie ma dziś w aplikacji. Ekran dłuższy niż 800 dp zapisano w całości; kreski przy bokach pokazują koniec pierwszego widoku. Ekrany lokalizacji mają przyciski przypięte na dole; `19` to pierwszy widok, a `19-…-calosc` cała treść.

## Droga

Powitanie → rejestracja → (pytanie o powiadomienia, jest) → miasto → ekipa → **wydarzenie** → gotowe → **wyjaśnienie o lokalizacji** → pytania telefonu → Start.

| Pliki | Co pokazują | Stan |
|---|---|---|
| `01` | powitanie | jest |
| `02`, `03` | rejestracja, dzień i noc | pola są; nowe: zdanie o nazwie, zasady hasła, miejsce na Regulamin i Politykę prywatności (robocze), noc |
| `04`–`07` | adres zajęty, słabe hasło, za dużo prób, brak sieci | brak sieci i tekst o próbach są; nowe: błąd przy polu i tytuł |
| `08` | słabe hasło, tekst 200% | |
| `09` | miasto | jest; nowe: zdanie o rankingu |
| `10`, `11` | ekipa („dział”), dzień i noc | jest; nowe: zdanie o rankingu, noc |
| `12`–`14` | dołączenie do wydarzenia: dzień, noc, 200% | **nowy ekran** |
| `14b` | wypisanie z wydarzenia | **nowy ekran** |
| `15` | gotowe | jest; nowe: wiersz „Wydarzenie”, 4 kroki zamiast 3 |
| `16`–`19` | lokalizacja w tle: PL, EN, noc, 200% | **nowy ekran** |
| `20` | „Zezwalaj zawsze” przed otwarciem ustawień | nowy |
| `21`–`23` | tylko przy używaniu, przybliżona, odmowa | nowe (dziś jest tylko komunikat po całkowitej odmowie) |
| `24`, `25` | Start: dzień oraz noc z brakiem lokalizacji w tle | jest; noc jest nowa |
| `26` | powrót po przerwaniu w połowie | nowe |

## Zachowanie

### Rejestracja

- Pola jak dziś: nazwa zawodnika (co najmniej 3 znaki), e-mail, hasło, potwierdzenie.
- Pod nazwą zawodnika: „Tę nazwę zobaczą inni w rankingach. Nie musi to być imię i nazwisko, nie wpisuj e-maila.”
- Zasady hasła jak na serwerze: co najmniej 8 znaków, nie same cyfry, nie popularne, niepodobne do nazwy ani e-maila.
- Błąd serwera o nazwie, adresie albo haśle stoi przy swoim polu i po polsku. Wpisane dane zostają.
- Odmowa adresu ma jeden tekst i nie mówi, dlaczego (tak odpowiada serwer).

### Wydarzenie

- Nic nie jest zaznaczone z góry. „Dołączam” i „Nie teraz” wyglądają tak samo.
- **Zmiana decyzji z 2026-12-21** (tekst zgody jak w [KLUB-01](../KLUB-01/README.md), sprawdzony przez Cerbera; dotyczy ekranów `12`–`14`, zastępuje wersję zatwierdzoną pod SHA `090c862d`): ranking wydarzenia zobaczą tylko uczestnicy (Twoja nazwa, kilometry, liczba jazd, miejsce), a nie, jak wcześniej, zalogowane osoby ze wszystkich miast.
- Ekran mówi też, że ranking miasta jest osobny (nazwę i kilometry mogą w nim zobaczyć zalogowani z tego miasta, także jeśli aplikacja jeszcze go nie pokazuje) oraz że organizator i administrator 4VELO widzą trasy, także z jazd poza wydarzeniem, i mogą usunąć błędną jazdę z rankingu. Jest odnośnik „Więcej o prywatności”.
- Z wydarzenia można się później wypisać.
- Gdy nie ma trwającego wydarzenia, krok się nie pokazuje (kroków jest wtedy 3).
- Gdy jest kilka wydarzeń, pokazują się jedno pod drugim z tymi samymi dwoma przyciskami (nie rysowano).
- Ekran wymaga zmian na serwerze (niżej).

### Wypisanie z wydarzenia (`14b`)

Po „Wypisz się” aplikacja pyta o potwierdzenie. Skutek: zawodnik znika z rankingu wydarzenia, jego kilometry przestają się w nim liczyć, jazdy i rankingi miasta i ekipy zostają, a po ponownym dołączeniu liczenie zaczyna się od zera. Miejsce, z którego otwiera się ten ekran, jest do ustalenia.

### Rankingi miasta i ekipy

Wystarcza zdanie na ekranach `09` i `10`, bez osobnej zgody.

### Lokalizacja

- Część „Dokąd trafia” ma trzy krótkie bloki: „W czasie jazdy”, „Po jeździe” i „Inni uczestnicy”. Nie obiecuje terminu usunięcia danych.
- Przyciski są przypięte na dole i widać je bez przewijania, także przy tekście 200% (napis na nich rośnie najwyżej 1,3 raza).
- Wyjaśnienie pokazuje się **przed** pytaniem telefonu. Język ekranu to język aplikacji (polski albo angielski).
- Zgodą jest tylko przycisk „Zgadzam się, dalej”. „Wróć”, Wstecz i „Nie zgadzam się” nie pytają telefonu i prowadzą do ekranu `23`.
- To samo wyjaśnienie musi pokazać się przy „Rozpocznij zapis” i w „Sprawdź GPS”, jeśli zgody jeszcze nie ma. Dziś zapis pyta o lokalizację od razu.
- Kolejność: pytanie o lokalizację przy używaniu (dokładna), potem ekran `20` i ustawienia telefonu. Po powrocie aplikacja sprawdza, co wybrano: wszystko → Start; tylko przy używaniu → `21`; przybliżona → `22`; odmowa → `23`.
- Z każdego z tych ekranów można wejść do aplikacji bez lokalizacji.
- Nazwy opcji w ustawieniach zależą od telefonu i wersji Androida; `20` to przykład.

### Powrót po przerwaniu

Po zamknięciu aplikacji w połowie otwiera się pierwszy niedokończony krok. Zapisane już miasto jest wybrane i można je zmienić. Wybór wydarzenia i zgoda na lokalizację nigdy nie są uznawane za udzielone z góry.

### Noc i duży tekst

- Noc na ekranach wejścia i na „Start” wejdzie **później**, nie w pierwszym wdrożeniu: dziś nocne kolory ma tylko ekran jazdy.
- Przy 200% ekrany przewijają się, nic nie jest ucięte w bok. Tytuły na planszy rosną najwyżej 1,3 raza, jak na „Start” w kodzie; na ekranach wejścia dziś takiego limitu nie ma.

## Wymagania Google (sprawdzone 21.12.2026)

- [Lokalizacja w tle, Play Console](https://support.google.com/googleplay/android-developer/answer/9799150?hl=en): wyjaśnienie w aplikacji, przed pytaniem o uprawnienie, ze słowem „location” oraz „background” (albo „closed” / „not in use”), z listą funkcji korzystających z lokalizacji w tle; także w opisie w sklepie i na stronie. Sama polityka prywatności nie wystarcza. Potrzebny formularz deklaracji i krótki film (zalecane do 30 s).
- [Dobre praktyki wyjaśnienia i zgody](https://support.google.com/googleplay/android-developer/answer/11150561?hl=en): zawsze możliwość odmowy, wyraźna zgoda, wygląd inny niż okno systemu.
- [Prośba o lokalizację w tle, Android](https://developer.android.com/develop/sensors-and-location/location/permissions/background): od Androida 11 „Zezwalaj zawsze” włącza się w ustawieniach, nie w oknie z pytaniem.
- [Uprawnienia lokalizacji, Android](https://developer.android.com/develop/sensors-and-location/location/permissions): można przyznać tylko przybliżoną; aplikacja ma wtedy dalej działać.

Teksty wyjaśnienia są robocze. Przed wysłaniem do Google trzeba sprawdzić na telefonie, że zdanie „także gdy aplikacja jest zamknięta” jest prawdziwe.

## Czego brakuje

**Na serwerze**

- Na serwerze domowym nie działają jeszcze: rejestracja, lista i wybór ekipy, lista wydarzeń i dołączenie, rejestracja powiadomień (#578).
- Udział w wydarzeniu tylko po świadomym dołączeniu.
- Wypisanie z wydarzenia.

**Poza serwerem**

- Regulamin i polityka prywatności (treści nie powstały; na planszy tylko miejsca na odnośniki).
- Wejście „dołącz później”: dziś aplikacja dołącza do wydarzenia tylko przy pierwszym uruchomieniu.
- Deklaracja i film w Play Console, opis lokalizacji w sklepie i na stronie.

## Różnice względem dzisiejszej aplikacji

1. „Dział” w serwerze to w aplikacji „Ekipa”; przed nim jest jeszcze wybór miasta.
2. Dziś do wydarzenia nie ma osobnego kroku ani pytania.
3. Dziś o lokalizację w tle aplikacja pyta bez osobnego ekranu z wyjaśnieniem.
4. Błędy rejestracji nie stoją dziś przy polach.
5. Po przerwaniu pierwsze uruchomienie zaczyna się od miasta.

## Nie sprawdzono

Telefonu i renderowania w React Native, TalkBack, kontrastu pomiarem, klawiatury, ekranów innych niż 360 dp, orientacji poziomej, prawdziwych okien i ustawień Androida, iOS, angielskiej wersji poza ekranem `17`, zachowania zapisu po zamknięciu aplikacji.

## Nowe ikony

`ikony/`: znacznik lokalizacji i oko. PNG 24/48/72 px, styl B z DS-04 (obrys 1,5 px). Reszta z `mobile/assets/ui/alpine`.

## Odtworzenie

```sh
python skrypty/ikony.py     # Pillow
python skrypty/plansza.py   # playwright i zainstalowany Edge
```
