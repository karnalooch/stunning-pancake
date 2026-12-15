# 4VELO · E5.10 R1 D

Próbka warunków konta w ALPINE IVORY, z fikcyjnym dokumentem i przykładową zgodą. Bez API, prawdziwego zapisu wersji, treści prawnej ani przejścia do ekranu głównego. A–C zachowane w poprzednich katalogach.

Z checkoutu repozytorium: `python -m http.server 8240 --directory docs/design/prototypes/e5-10`. Otwórz `http://localhost:8240/r1-d/?sesja=wazna`. Wybierz „Mam już konto”, a następnie „Przejdź do warunków”. Dodanie `&warunki=zmiana` symuluje nową wersję po wysłaniu, a `&warunki=nieznany` niepotwierdzony zapis. „Sprawdź status” w tej symulacji odczytuje późniejsze potwierdzenie; nie wysyła akceptacji po raz drugi.

[Warunki wymagane](previews/390-required.png) · [Dobrowolna zgoda](previews/390-optional.png) · [Zmiana wersji](previews/390-version.png) · [Plan i odbiór](../../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-10/r1-d/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).
