# 4VELO · PERSONAL · Aktywności

Próbka połączona z „Dzisiaj” i RIDE. Wspólna historia odróżnia zapis z licznika, przykładowy plik FIT lub GPX i wpis ręczny L0. Brak odczytu pliku, zapisu i API.

Z checkoutu repo: `python -m http.server 8240 --directory docs/design/prototypes/e5-10`. Pod `http://localhost:8240/activity-flow/?sesja=wazna&osoba=wraca` wybierz „Mam już konto”, „Przejdź do Dzisiaj”, „Aktywności”, „Dodaj aktywność”. `&przyklad=format` daje odrzucenie formatu, `&przyklad=duplikat` daje istniejący przykład FIT. Ponowienie tego samego scenariusza w jednej karcie nie dodaje drugiego wpisu. „Sprawdź przetworzenie” zmienia przykładowy status bez kwalifikacji.

[Import](previews/390-import.png) · [Przyjęto, nie przetworzono](previews/390-accepted.png) · [Wpis ręczny](previews/390-manual.png) · [Plan i zakres próbki](../../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-10/activity-flow/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).
