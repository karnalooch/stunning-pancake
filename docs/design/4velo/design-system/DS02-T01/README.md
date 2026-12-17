# DS02-T01 · audyt statyczny kolorów, typografii, odstępów, gradientów i cieni

17 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · baza 9313a59dda5dcdc3979370404643b8f17394fd0b

Status: **AUDYT · sprawdzone technicznie, bez odbioru właściciela.** Bez zmian prototypów, aplikacji i zatwierdzonego wyglądu. Wynik to inwentarz, pomiary i propozycje do decyzji (DS-00: audyt → wymagania → decyzje).

## Zakres i metoda

- Źródła wyglądu: [plansza FROZEN](../../history/source/Zrodla/4VELO_ALPINE_IVORY_FROZEN_REFERENCE.png) (SHA-256 w E3), [zapis E3](../../history/source/Zrodla/4VELO_PRODUCT-07E_E3_VISUAL_FREEZE_2026-12-14.md). E3 jawnie mówi, że tokeny, fonty, cienie i kontrasty **nie zostały zamrożone**. DS-02 je inwentaryzuje.
- Badane wykonanie: 50 plików CSS/HTML/JS w `docs/design/prototypes/` (bez `tests/`). Skrypt [inv.py](inv.py) → [inventory.json](inventory.json). Kontrast WCAG 2.x: [contrast.py](contrast.py) → [contrast.md](contrast.md). Próbki kolorów z PNG punktowe, orientacyjne (obraz generowany, antyaliasing).
- Nie badano: aplikacji mobilnej (`feat/424-alpine-ivory-mobile`), trybu ciemnego poza RIDE noc, renderu na urządzeniu. Pomiary statyczne, nie zastępują próby wizualnej.

## Wyniki · 🟢 zgodne

| Obszar | Wynik |
|---|---|
| Kontrast tekstu | 29/29 par tekstowych PASS ≥ 4,5:1 (najniższa: COOPERATE #4d622c na kaflu 5,33:1, filar EXPLORE #80501e 5,35:1). RIDE noc 8,25–16,54:1 |
| Fokus | #073e61 9,62:1 na tle. Fokus nawigacji #174c73 na aktywnej kontrolce 3,42:1 PASS (próg 3:1) |
| Krawędzie pól | #876e55 4,71:1, OPERATIONS #92714d 4,27:1 PASS (próg 3:1) |
| Charakter | Powierzchnie kość słoniowa/beż, ciemny grafit tekstu, wypukłe przyciski z gradientem i miękkim cieniem zgodne z E3. Aktywna pozycja nawigacji #bd996a ≈ PNG #bd9669 |
| Cyfry | RIDE: `tabular-nums`, duża prędkość clamp(3rem…6rem). Zgodne z DS-07E-03 |
| Krój | Jeden krój „IS” (Instrument Sans, Regular + Bold), bez dekoracyjnego kroju w danych |
| Filary | Prototyp przyciemnił akcenty PNG do poziomu tekstowego. Słusznie: ochra z PNG #cc9a4f ma 2,49:1 na #fffdf8, nie spełnia nawet 3:1 |

## Wyniki · 🟡 rozbieżności (bez zmian, do decyzji)

| ID | Ustalenie | Dowód | Ryzyko |
|---|---|---|---|
| DS02-F01 | Brak tokenów. 167 różnych wartości kolorów (145 nieprzezroczystych, 22 z alfą), w tym ponad 20 odcieni jasnego tła (złamana biel, kość słoniowa #f7…–#fff…). Jedyne zmienne CSS: `--nav-*` w navigation.css | inventory.json | Dryf przy kolejnych ekranach, trudny odbiór DS-07E-28 |
| DS02-F02 | Cztery różne przyciski główne: A R1/intro/Dzisiaj, B RIDE, C bridge, D OPERATIONS (gradient, promień, krawędź, cień) | DS02-warianty.png, sekcja 1 | Niespójna „materiałowość” między PERSONAL, RIDE i OPERATIONS |
| DS02-F03 | 22 różne `box-shadow`, kolor cienia brązowy #553416 z sześcioma alfami (20–40%) i #0008 w nocy | inventory.json `props.box-shadow` | Jak F01 |
| DS02-F04 | 26 gradientów, w tym 3 warianty tła ekranu (#fffaf4 40% → #f7ecdd, #fffaf4 → #f7ecdd, #fffefa → #f7eddf) | inventory.json `props.gradient` | Niski, wizualnie prawie nieodróżnialne |
| DS02-F05 | Typografia: 45 różnych `font-size`, mieszanka rem, px, vw, cqw. Wartości w px w intro (13–30px) nie skalują się z rozmiarem tekstu użytkownika | first.css, index.html | Dostępność przy 200% tekstu w intro (DS01 badało nawigację, nie intro) |
| DS02-F06 | 23 promienie zaokrągleń (2px–60px, rem i px) dla podobnych ról (karty 18/19/1.125rem, pola 12px/.65rem) | inventory.json | Niski |
| DS02-F07 | Odstępy bez skali: 19 wartości `gap`, marginesy i paddingi w %, rem, cqh, px | inventory.json | Niski, układ responsywny działa (DS-01) |
| DS02-F08 | bridge.css powiela reguły ops.css (body, header, card, button…) | bridge.css vs ops.css | Rozjazd przy edycji jednej kopii |
| DS02-F09 | Aktywna kontrolka nawigacji względem szyny 1,94:1 (dół) i 1,17:1 (góra). Wyróżnienie wspiera pogrubienie i kształt, nie tylko kolor | contrast.md | Informacyjnie. DS-01 odebrany przez właściciela na Redmi, **nie otwieramy**. Przekazać do DS-08 |
| DS02-F10 | Tekst na zdjęciu w Dzisiaj (`.today-hero`) czytelny dzięki gradientowi do 49%. Brak pomiaru pikselowego przy wąskim ekranie i 200% tekstu | today.css | Do sprawdzenia przy walidacji DS-02 |

## Propozycja tokenów (projekt, nie wdrożenie)

Do przyjęcia po decyzjach właściciela, z zachowaniem wyglądu FROZEN:

- **Kolory** ~24 tokeny: powierzchnie 5 (`bg-top` #fffaf4, `bg-bottom` #f7ecdd, `card-top` #fffdf8, `card-bottom` #f1e2ce, `field` #fffdfa), tekst 4 (`ink` #171d21, `ink-button` #28221c, `muted` #594635, `label` #854811), linie 2 (#d5c2ab, #876e55), filary 4 (#194d73, #456127, #80501e, #8d3e2f), stany 5 (fokus #073e61, błąd #8e2921, jazda, pauza, zakończ), RIDE noc osobno.
- **Cienie** 4 poziomy e1–e4 (sekcja 2 obrazu). **Promienie** 4: 12px pole, 18px karta, 26px panel, pigułka. **Typografia** 7 stopni w rem (0.75, 0.875, 1, 1.25, 1.75, 2.5, licznik clamp). **Odstępy** skala 4/8/12/16/24/32.
- Kolejność wdrożenia (osobna transza po odbiorze): zmienne CSS w jednym pliku `shared/tokens.css`, podmiana wartości 1:1 bez zmiany wyglądu, porównanie zrzutów pikselowe przed/po, regresje check.py i CI DS-01.

## Decyzje właściciela

1. **Przycisk główny** — który wariant z [DS02-warianty.png](DS02-warianty.png) jest kanoniczny: A (rekomendacja: najbliższy PNG, już zaakceptowany w Dzisiaj), B, C czy D. OPERATIONS może zachować wariant D jako desktopowy.
2. **Konsolidacja tokenów** — zgoda na transzę DS02-T02: tokeny + podmiana 1:1 z dowodem braku zmian wizualnych.

## Ograniczenia

Zachowane: DS-00 i DS-01 CLOSED, SOURCE VERIFICATION INCOMPLETE, GAP-05F-12, BL-06 i pozostałe bramki. Bez zmian MVP, produkcji, migracji, PR, merge i hostingu. Kopia w Bibliotece 4VELO niezsynchronizowana z tej sesji (brak dostępu). Motion & Haptics poza zakresem.
