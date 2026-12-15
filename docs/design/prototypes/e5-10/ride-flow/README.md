# 4VELO · RIDE → historia

Próbka projektowa połączona z „Dzisiaj”. Punktem odniesienia licznika są widoki V07 i V13 z E5.03: duży pomiar, jednostka, tekstowy status, te same miejsca pól i duże akcje. Główna część RIDE nie pokazuje zadań PERSONAL ani klasyfikacji. Próbka nie uruchamia jazdy, czujników, przyjęcia danych, systemowego zapisu ani prawdziwej synchronizacji. Nie jest APK.

Uruchom z checkoutu repo: `python -m http.server 8240 --directory docs/design/prototypes/e5-10`. Pod `http://localhost:8240/ride-flow/?sesja=wazna&osoba=wraca` wybierz „Mam już konto”, „Przejdź do Dzisiaj”, „Rozpocznij jazdę”, a potem „Rozpocznij zapis”. Warianty: `&start=brak` (niepotwierdzony start), `&pomiar=brak&tryb=noc&zapis=offline` (brak GPS, noc, brak przyjęcia). Indoor jest wyborem w przygotowaniu. „Sprawdź status” odczytuje kolejne odpowiedzi symulacji, nie wysyła ponownie aktywności.

[Licznik](previews/390-ride-active.png) · [Pauza nocą bez GPS](previews/390-ride-offline.png) · [Zapis lokalny](previews/390-ride-summary.png) · [Plan i zakres próbki](../../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-10/ride-flow/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).
