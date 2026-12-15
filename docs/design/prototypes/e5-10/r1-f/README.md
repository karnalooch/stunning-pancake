# 4VELO · E5.10 R1 F

Zintegrowana próbka pierwszego uruchomienia A–F. Bez API, prawdziwego konta i zapisu jazdy. „Rozpocznij jazdę” dochodzi do granicy jej przygotowania. Historia nowej osoby jest pusta; scenariusz powrotu pokazuje fikcyjny wpis.

Z checkoutu repozytorium: `python -m http.server 8240 --directory docs/design/prototypes/e5-10`. Nowa osoba: `http://localhost:8240/r1-f/`, „Utwórz konto”, przykładowe dane, potwierdzone testowe warunki, „Dalej bez zgody”. Powrót: `http://localhost:8240/r1-f/?osoba=wraca&sesja=wazna`, „Mam już konto”, „Przejdź do Dzisiaj”. Parametry B–E zachowują scenariusze błędów; nie używaj prawdziwych danych.

[Nowa osoba](previews/390-new.png) · [Powracająca osoba](previews/390-returning.png) · [Granica jazdy](previews/390-ride-boundary.png) · [Plan i odbiór](../../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-10/r1-f/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).
