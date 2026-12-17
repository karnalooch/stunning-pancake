# DS02-P03 · RIDE noc: fokus i wypełnienie przycisków

17 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · baza e758981, kod a1e2eed

Status: **wdrożone, sprawdzone technicznie, czeka na odbiór.** Decyzja DS02-D04 (wariant D).

## Zmiana

- Nowe tokeny SEMANTIC nocy: `--av-night-focus` (#8ec5ec), `--av-night-action-face` (#6a4f37), `--av-night-action-edge`, `--av-night-action-ink`, `--av-night-end-face`, `--av-night-end-edge`, `--av-night-end-ink` (trzy ostatnie 1:1 z dotychczasowych wartości).
- `ride.css`: przyciski akcji nocą (Pauza, Wznów, Wróć do jazdy, Potwierdź zakończenie) mają wypełnienie #6a4f37. Zakończ zachowuje terakotę #653224. Fokus z klawiatury w `.ride-shell[data-night]` ma kolor #8ec5ec. Szerokość 3 px i odstęp 2 px bez zmian.
- Test `ride-flow/tests/check.py` sprawdza teraz wypełnienie nocne, odrębne wypełnienie Zakończ i kolor fokusu. Na CSS sprzed P03 kończy się FAIL, po P03 PASS.

[P03-noc-przed-po.png](P03-noc-przed-po.png): 5 przycisków × default, pressed, focus-visible.

## Kontrast · 9 stanów nocnych (zapis, pauza, potwierdzenie × GPS, indoor, brak GPS), 190 tekstów

| Para | Przed | Po | Próg |
|---|---|---|---|
| Fokus do bezpośrednio przylegającego tła ekranu (#22272c–#14181b). Przy odstępie 2 px po obu stronach obrysu jest tło | 1,34:1 🔴 | **8,14:1** 🟢 | 3:1 |
| Fokus do wypełnienia przycisku (informacyjnie, nie przylega przy odstępie 2 px) | 1,02:1 | 4,07:1 (Zakończ 5,58:1) | — |
| Fokus do krawędzi przycisku (informacyjnie) | 2,48:1 | 2,45:1 | — |
| Granica przycisku: krawędź #857459 do tła | 3,33:1 | 3,33:1 🟢 | 3:1 |
| Granica Zakończ: krawędź #986953 do tła | 3,21:1 | 3,21:1 🟢 | 3:1 |
| Wypełnienie Pauzy do tła | 1,37:1 | **2,00:1** | informacyjnie |
| Najniższy tekst | 8,25:1 (Zakończ) | **6,98:1** (Pauza #fff5e6 na #6a4f37) 🟢 | 4,5:1 |
| Pressed (brightness .91): tekst Pauza / Zakończ | — | 6,44:1 / 7,38:1 🟢 (szacunek z mnożenia kolorów przez .91, [pressed-calc.txt](../DS02-EVIDENCE/tester-r2/pressed-calc.txt)) | 4,5:1 |
| Odrębność Zakończ od Pauzy | — | barwa 13° wobec 28°, jasność 1,37:1, inny kolor tekstu (#ffe0cc) i krawędzi (#986953) | wizualnie |

Pozostałe komponenty RIDE nocą (przegląd analogicznych problemów): chip stanu 9,00–9,09:1, prędkość i wartości ≥ 12,76:1, notatki „Brak sygnału GPS” i „Brak pomiaru” ≥ 4,5:1, komunikat potwierdzenia ma ramkę w kolorze tekstu. Nagłówek `h1` z `tabindex=-1` celowo bez obrysu (fokus programowy). Ramka panelu prędkości 1,85:1, linie siatki 2,19:1, kreska pod tytułem 3,85:1: to elementy dekoracyjne lub grupujące, nie kontrolki, więc bez progu WCAG 1.4.11. Bez zmian. [Audyt przed](evidence/night-audit-before.txt), [po](evidence/night-audit-after.txt), [JSON](evidence/night-audit-after.json).

## Regresja

| Kontrola | Wynik |
|---|---|
| 39 zrzutów stanów | Zmieniają się tylko przyciski nocne (15 zrzutów; Zakończ default i pressed tylko krawędzią sąsiedniej Pauzy). Dzień, most, R1-D i wzorzec A identyczne (24) · log `states.log` niedostępny (nie zachowano w git ani CI) |
| 16 ekranów | 15 identycznych, `ride-night` różni się tylko obszarem Pauzy · log `screens-16.log` niedostępny (nie zachowano w git ani CI) |
| DS01 Chromium, 72 obrazy | 72/72 identyczne · log `ds01-72.log` niedostępny (nie zachowano w git ani CI) |
| 9 × `tests/check.py`, `shared/check.py`, `tokens_check.py`, DS01 Chromium | exit 0 · log `regressions-tail.log` niedostępny (nie zachowano w git ani CI) |
| CI: Chromium, Firefox, zoom, tokens, trzy check.py | [50100795523](https://github.com/karnalooch/stunning-pancake/actions/runs/50100795523) SUCCESS dla a1e2eed |
