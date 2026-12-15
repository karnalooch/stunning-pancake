# 4VELO · E5.10 R1 E

Próbka rozdziela powrót do opcjonalnego przewodnika od sprawdzenia przerwanej operacji. W tej samej karcie trzymany jest tylko temat przewodnika lub fikcyjny znacznik rozpoczętej operacji (bez danych konta, akceptacji ani wyniku).

Z checkoutu repozytorium: `python -m http.server 8240 --directory docs/design/prototypes/e5-10`. Pod `http://localhost:8240/r1-e/` otwórz przewodnik, wybierz temat, przerwij i odśwież. Aby sprawdzić operację, wejdź na `http://localhost:8240/r1-e/?sesja=wazna&powrot=oczekuje`, wybierz „Mam już konto”, przejdź do warunków, rozpocznij potwierdzanie i wybierz „Wróć później” lub odśwież stronę. Po powrocie sprawdź status. W tej samej karcie parametry `powrot=oczekuje`, `powrot=potwierdzony` albo `powrot=zmiana` zmieniają wyłącznie symulowaną odpowiedź. To nie jest rejestr zgód ani dowód działania po zamknięciu karty.

[Powrót do przewodnika](previews/390-guide.png) · [Przerwana próba](previews/390-recovery.png) · [Aktualny dokument](previews/390-current.png) · [Plan i odbiór](../../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-10/r1-e/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).
