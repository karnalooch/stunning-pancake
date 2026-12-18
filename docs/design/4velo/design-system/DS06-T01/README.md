# DS06-T01 · spis stanów, animacji i haptyki

18 grudnia 2026 · design/423-first-run · #423

Status: **spis wykonany i sprawdzony technicznie; bez odbioru wizualnego.** Zakres T01 z [karty DS-06+DS-07](../DS-06-07_KARTA.md): gdzie istnieją stany pusty, ładowanie, błąd, brak uprawnień i wyłączony, jaki mają tekst i rolę ARIA, jakie są animacje i czasy, gdzie jest haptyka. Decyzje: [DS-06-07_DECYZJE.md](../DS-06-07_DECYZJE.md). T01 nie zmienia prototypów.

## Metoda i powtarzalność

- [scripts/states_inventory.py](scripts/states_inventory.py) generuje [states-inventory.json](states-inventory.json): część `static` (skan CSS/JS/HTML, bez przeglądarki, deterministyczna, bez dat) i część `catalog` (21 ręcznie opisanych stanów; każdy ma fragment tekstu, który musi występować w wymienionym pliku).
- CI (workflow `4VELO DS-01`, krok `states-inventory`) uruchamia `--check`: JSON musi odpowiadać prototypom (numery linii pominięte, żeby niezwiązane edycje nie czerwieniły kontroli), a fragmenty katalogu muszą istnieć w plikach. Zmiana stanu bez odświeżenia spisu zatrzymuje CI.
- Dane wyłącznie syntetyczne z prototypów.

## Katalog stanów (stan bazowy `2dc5625e`)

| Ekran | Stan | Tekst (fragment) | ARIA dziś | Odzyskanie dziś |
|---|---|---|---|---|
| R1 B–F Rejestracja | ładowanie | „Sprawdzam dane w próbie…” | `role=status`, `fieldset disabled` | brak (wynik zastępuje tekst) |
| R1 B–F Rejestracja | błąd | „Ta nazwa jest niedostępna…”, „Nie udało się potwierdzić, czy konto zostało utworzone” | pole `aria-invalid` + `.field-error`, status `role=status` | poprawa pola; przejście do logowania |
| R1 C–F Dostęp | ładowanie | „Sprawdzam w symulacji…” | `role=status`, `fieldset disabled` | brak |
| R1 C–F Dostęp | błąd (odmowa, brak połączenia, profil) | „Nie udało się potwierdzić logowania…” | `role=status` (nie `alert`) | ponowne wysłanie ręcznie, **brak „Spróbuj ponownie”** |
| R1 C–F Dostęp | błąd (link nieważny) | „Link jest nieważny lub wygasł” | `h1` z fokusem | „Poproś o nowy link” |
| R1 D–F Warunki | wyłączony | „Potwierdź warunki” do czasu zaznaczenia | `button disabled`, **bez powodu w tekście** | zaznaczenie pola |
| R1 D–F Warunki | ładowanie | „Sprawdzam potwierdzenie w symulacji…” | `role=status`, przyciski `disabled` | „Wróć później” (scenariusz przerwania) |
| R1 D–F Warunki | błąd | „Nie wiadomo jeszcze, czy akceptacja została zapisana” | `h1`, `role=status` | „Sprawdź status” |
| Aktywności | pusty | „Brak aktywności w tej próbce.” | `.tile` bez role | „Dodaj aktywność” |
| Most programu | pusty | „Brak dostępnych programów” | `.notice role=status` | **brak akcji** |
| Most programu | wyłączony | przycisk „Potwierdź” do czasu zaznaczenia | `button disabled` | zaznaczenie pola |
| OPERATIONS | pusty | „Brak programów w tym zakresie” | karta bez role | **brak akcji** |
| OPERATIONS | brak uprawnień | „Uprawnienie do działania nie jest już potwierdzone” | `role=status` | **brak akcji** |
| OPERATIONS | błąd (konflikt) | „Konflikt wersji” | karta | „Wróć do programów” |
| RIDE | brak pomiaru, start niepotwierdzony | „Brak sygnału GPS”, „Nie udało się potwierdzić rozpoczęcia” | `role=status` | „Sprawdź stan”; **RIDE poza P0x** |

Pełna lista, w tym plik i dokładny fragment: `catalog` w JSON.

## Wyłączony przycisk (DS03-D01)

Trzy wyglądy dziś (`components.css`): (1) `#registration button:disabled` (przezroczystość 0,8 na twarzy przycisku, rejestracja i dostęp po wysłaniu), (2) `#registration .conditions-actions button:disabled` (płaski kamień: tło `--av-disabled-face`, tekst `--av-disabled-ink`, bez cienia), (3) `.athlete button:disabled` w moście (też kamień). To jest L08; wzorzec docelowy wdraża DS06-P01.

## Ruch

W prototypach istnieje **jedna** animacja: `appear` w `e5-10/first.css` (`.screen`, 240 ms, `ease-out`, tylko `opacity .55 → 1`), włączana wyłącznie w `prefers-reduced-motion: no-preference`. Brak `transition:` w CSS prototypów. `demo.js` czyta `prefers-reduced-motion` (strona demonstracyjna intro). RIDE nie ma żadnej animacji. Czas 240 ms przekracza zatwierdzony limit DS07-P06 (≤ 200 ms); poprawka w DS07-T01.

## Haptyka

`navigator.vibrate` występuje tylko na stronie demonstracyjnej intro (`demo.js`: test wibracji z przełącznikiem, `first.js`: tekst o krótkim impulsie przy zmianie zakładki). Ekrany robocze (R1, RIDE, aktywności, most, OPERATIONS) nie mają haptyki. Zgodnie z DS07-P07 haptyka zostaje **zapisem zasad**, bez wdrożenia w prototypach; **brak pomiaru na urządzeniu**.

## Luki wobec kryteriów odbioru (wejście dla T02 i P0x)

1. Brak powodu przy wyłączonym przycisku (kryterium 1, P01).
2. Ślepe zaułki: stan pusty w moście i OPERATIONS, brak uprawnień w OPERATIONS (kryterium 1, P02, P05).
3. Błąd logowania bez przycisku ponowienia i bez ramki (P04).
4. Ładowanie bez wskaźnika, tylko tekst (P03).
5. Wszystkie komunikaty to `role=status`; żaden nie jest `alert` (kryterium 2).
6. Animacja `appear` 240 ms > 200 ms (P06).

## Odniesienia

[Karta](../DS-06-07_KARTA.md) · [Decyzje](../DS-06-07_DECYZJE.md) · [DS03-D01](../DS-03_DECYZJE.md)
