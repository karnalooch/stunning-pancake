# DS06-T02 · porządki bez zmiany wyglądu

18 grudnia 2026 · design/423-first-run · #423

Status: **wykonane i sprawdzone technicznie; bez odbioru wizualnego i bez pomiaru na urządzeniu.** Zakres T02 z [karty DS-06+DS-07](../DS-06-07_KARTA.md): wspólny arkusz stanów, `prefers-reduced-motion`, nazwy dla czytnika. **Zrzuty przed/po identyczne.**

## Zmiany

| Element | Zmiana | Wpływ na wygląd |
|---|---|---|
| `e5-10/shared/states.css` (nowy, wyłączny plik DS-06/07) | jedna reguła: przy `prefers-reduced-motion: reduce` brak animacji, przejść i płynnego przewijania; kontrakt haków stanów (`data-state`, role, `aria-busy`) w komentarzu | brak |
| 11 stron HTML (intro, R1, R1 B–F, RIDE, aktywności, most, OPERATIONS) | link `states.css` zaraz po `layout.css` | brak |
| `r1-b/registration.js`, `r1-f/registration.js`, `r1-c…f/access.js` | formularz w trakcie wysyłki ma `fieldset[aria-busy=true]` (nigdy region `status`), zdejmowane po wyniku | brak (atrybut) |
| `e5-operations/ops.js` | odmowa „Uprawnienie do działania nie jest już potwierdzone” ma `role=alert` (było `status`) | brak |

RIDE (`ride-flow`, `activity-flow`): bez zmian w skryptach; stany RIDE poza P0x bez osobnej zgody.

## Dowody

- **Zrzuty przed/po: 48 stanów, 48 identycznych, 0 zmienionych, 0 niespodziewanych** ([evidence-t02.json](evidence-t02.json), SHA-256 przed i po). Sceny: wyłączony przycisk, wysyłka (logowanie, rejestracja, warunki), błąd logowania (brak połączenia, odmowa), pusty (OPERATIONS, most), brak uprawnień (OPERATIONS), RIDE przygotowanie (dzień), RIDE jazda (noc), RIDE start niepotwierdzony; konfiguracje: 320, 390, 390 z tekstem 200 %, 1280. Noc istnieje tylko w RIDE (kontrola bez zmian). Różnice ≤ 2 poziomy kanału na kilku pikselach rogów pól to szum rasteryzacji (ten sam stan dwa razy daje różne SHA; zapisane jako `noise_pixels`), nie zmiana.
- Nowa kontrola CI **`states_check.py`** (krok `states` w `4VELO DS-01`): przy `reduce` brak ruchu na 11 stronach i 12 scenach; RIDE statyczny także przy `no-preference` (przygotowanie, noc, potwierdzenie zakończenia, start niepotwierdzony); odmowa w OPERATIONS to `role=alert`; wysyłka ma `fieldset[aria-busy]` i tekst `status`; żaden region `status`/`alert` nie leży w poddrzewie `aria-busy`. **Po zmianie 27 stanów, 0 naruszeń; na bazie T01 (HEAD przed zmianą) 3 naruszenia** (brak `aria-busy` w logowaniu i rejestracji, odmowa nie jest `alert`), więc kontrola zatrzymuje stan sprzed zmiany.
- Narzędzia powtarzalne: [state_shots.py](scripts/state_shots.py) (zrzuty, zegar zatrzymany, `reduce`), [shots_compare.py](scripts/shots_compare.py) (przed/po, przypisanie zmian do decyzji, JSON). Pillow i NumPy tylko lokalnie.
- Lokalnie po zmianie (Windows, Chromium): `check.py`, `tokens_check.py`, `components_check.py`, `svg_freeze_check.py --post-migration`, `decisions_check.py`, `r1`, `r1-f`, `bridge`, `ride-flow` (z `PYTHONUTF8=1`), `nav_edge_check.py`, `inventory.py --check`, `states_inventory.py --check`, `layout_inventory.py --check` (po regeneracji), `routing_check.py` PASS. `icons_check.py`: jeden bieg lokalny zgłosił niezaładowaną ikonę (przejściowo), ponowny bieg PASS, ten sam wynik na bazie.

## Zrzuty i tryby

Wzorce CI (DS05-T03) nie zmieniają się w T02 (zrzuty identyczne). Brak pomiaru na urządzeniu.

## axe-core na scenach stanów (DS06-T02, narzędzie QA)

[axe_states.py](scripts/axe_states.py), axe-core 4.14.1, 14 scen × (390 px; 320 px z tekstem 200 %) = 28 par, zegar zatrzymany, `reduce`. Wynik **przed (baza `2dc5625e`) i po (koniec DS-06/07) identyczny: 8 par z naruszeniami, 0 nowych, 0 naprawionych**: `region` (umiarkowane, 1 węzeł) w widokach mostu programu (`bridge-empty`, `bridge-denied`, `bridge-join-disabled`) i `definition-list` (poważne, 1 węzeł) w RIDE noc. Oba istniały przed etapem i są poza zakresem (most i RIDE: układ i dostępność = DS-05/DS-08; RIDE poza P0x). Stany pusty, ładowanie, błąd, brak uprawnień w OPERATIONS i logowaniu: 0 naruszeń. Pliki: [axe-before-2dc5625e.json](axe/axe-before-2dc5625e.json), [axe-after-final.json](axe/axe-after-final.json). Kontrast i TalkBack: DS-08; wynik axe nie jest deklaracją zgodności.
