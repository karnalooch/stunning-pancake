# DS-03 · Karta etapu · ZATWIERDZONA T01–T02

> Status: **ZATWIERDZONA T01–T02, 2026-12-17, P0x wymagają osobnej decyzji**. Adam zatwierdził start T01 (katalog) i T02 (refaktor 1:1). Zmiany wyglądu P0x nie są zatwierdzone. L15 zamknięte w [checkpoincie DS-03](4VELO_DS-03_CHECKPOINT_2026-12-18.md#l15-zamknięte). Wykonanie: [DS03-T01](DS03-T01/README.md), [DS03-T02](DS03-T02/README.md).
> Data: 2026-12-17 · Podstawa: inwentarz tylko do odczytu na `design/423-first-run`, DS-00 v0.1, MASTER STATE DS-02 CLOSED.

## Co dostaniesz

Każdy przycisk, pole, karta i kontrolka wygląda i działa tak samo na każdym ekranie: ta sama nazwa dla czytnika ekranu, te same stany, ten sam fokus i rozmiar dotyku.
Zamiast lokalnych wariantów w każdym prototypie powstaje **jeden katalog komponentów**, gotowy do przeniesienia do aplikacji mobilnej. Zamyka to ograniczenie L15.

## Co obejmuje

Prototypy w `docs/design/prototypes` (e5-10, most, operacje):

- **Przyciski:** główny, drugorzędny/link, przyciski RIDE, przyciski filarów, przyciski wyboru.
- **Pola:** tekstowe, listy wyboru, checkboxy, rozwijane sekcje.
- **Karty i kafle.**
- **Chip stanu RIDE.**

## Czego nie obejmuje

Nawigacja (DS-01 zamknięte), ikony (DS-04), układy ekranów (DS-05), stany błędów poza samym komponentem (DS-06), animacje (DS-07), aplikacja mobilna, MVP, wdrożenia.

## Jak jest dziś

| Rodzaj | Ile różnych wersji |
|---|---|
| Przycisk główny | 4 |
| Przycisk drugorzędny / link | ok. 6 |
| Przyciski RIDE | 4 (dzień i noc) |
| Wyłączony przycisk | 3 różne sposoby |
| Pola tekstowe / listy wyboru | 3 / 3 |
| Karty i kafle | 7 |
| Zaokrąglenia rogów | 11 różnych wartości |
| Wysokość pola dotyku | 44 px albo 48 px |

## Jak to zrobimy

1. **T01 – spis i katalog.** Bez zmian w prototypach.
2. **T02 – porządki bez zmiany wyglądu.** Wspólne klasy i tokeny. Zrzuty ekranu przed i po muszą być identyczne.
3. **P0x – zmiany wyglądu.** Tylko te, które sam wybierzesz (lista niżej).
4. **Zamknięcie.** Jeden raport, rejestr odstępstw, suma SHA-256.

## Kiedy uznajemy etap za gotowy

- Żaden komponent nie jest zdefiniowany lokalnie poza katalogiem (pilnuje tego nowa kontrola w CI).
- Zrzuty z T02 identyczne przed i po.
- Wszystkie 12 kontroli CI zielone, w tym fokus i Tab.
- Każde odstępstwo zapisane w rejestrze.

## Ile to kosztuje

- 1 wykonawca.
- 1 runda weryfikacji (Milord).
- Tester tylko, gdy CI nie wystarczy.
- Archiwista i Cerber tylko przy zamknięciu, bez kolejnych rund.

## Twoje decyzje wyglądu (później, w P0x, każda osobno)

1. **Wyłączony przycisk:** jeden wspólny wygląd zamiast 3. (Formalnie przypisane do DS-06 – do przeniesienia, jeśli chcesz.)
2. **Wysokość pola dotyku:** 44 czy 48 px wszędzie.
3. **Zaokrąglenia rogów:** ograniczyć 11 wartości do kilku.
4. **Przyciski w ekranach operacji:** płaskie czy wypukłe jak w aplikacji.

Prostokątne przyciski RIDE zostają (decyzja DS02-D03).

## Do zatwierdzenia teraz

**Czy zatwierdzasz tę kartę i start T01–T02?** Odpowiedź: tak (2026-12-17). Zmiany wyglądu (P0x) wracają do Ciebie osobno.
