# DS08-P03 (A) · R1-C: test poprawiony, „Spróbuj ponownie” dodane

18 grudnia 2026 · #423 · zatwierdzone przez Adama na rekomendację Doradcy · [rejestr](../../DS-08_DECYZJE.md)

Status: **wdrożone i sprawdzone technicznie; bez odbioru wizualnego.** Zamyka wyjątek R1-C z [DS06-P04](../../DS06-P0x/P04/README.md).

## Zmiana

- `e5-10/r1-c/access.js`: błąd logowania (odmowa, brak połączenia, niepotwierdzony profil) ma `data-state="error"` (ramka w kolorze błędu, tekst przyczyny bez zmian) i przycisk **„Spróbuj ponownie”** w komunikacie; przycisk zamyka komunikat i ustawia fokus w polu hasła (hasło nadal czyszczone po błędzie). Ta sama logika co R1 D–F.
- `e5-10/r1-c/tests/check.py`: test wymagał dokładnego tekstu regionu `status` (`to_have_text`), co wykluczało przycisk w komunikacie. Teraz: `to_contain_text` (przyczyna nadal sprawdzana dokładnie jako fragment), dokładnie jeden przycisk „Spróbuj ponownie”, jego użycie zamyka komunikat, fokus trafia w hasło, identyfikator zostaje, a po ponownym błędzie komunikat wraca. Pozostałe asercje (brak dostępu przy błędzie, brak ruchu zewnętrznego, hasło puste) bez zmian; test nie został osłabiony.

## Zrzuty przed/po ([evidence-ds08-p03.json](evidence-ds08-p03.json))

12 zrzutów (3 błędy × 4 konfiguracje: 320, 390, 390 z tekstem 200 %, 1280): **12 zmienionych, wszystkie DS08-P03**, 0 niespodziewanych. Montaże: [brak połączenia](ds08-p03-r1c-error-brak.png), [odmowa](ds08-p03-r1c-error-odmowa.png), [profil](ds08-p03-r1c-error-profil.png). Narzędzia: [r1c_shots.py](scripts/r1c_shots.py), `shots_compare.py` (DS06-T02).

## Kontrole

`e5-10/r1-c/tests/check.py`: PASS 320, 390, 454 px (lokalnie, Chromium). `states_check.py` 0 naruszeń; `states_inventory.py --check` aktualny. R1-C nie należy do kroków CI `4VELO DS-01` (CI uruchamia `r1` i `r1-f`).
