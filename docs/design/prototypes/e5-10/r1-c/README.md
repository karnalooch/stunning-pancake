# 4VELO · E5.10 R1 C

Próbka logowania i odzyskania dostępu w ALPINE IVORY, bez API, zapisu sesji, dostarczenia e-maila, zewnętrznego logowania ani otwierania Dzisiaj. Przechodzi do ekranu C również po częściowym wyniku B. Nie używaj prawdziwych danych.

Z checkoutu repozytorium: `python -m http.server 8240 --directory docs/design/prototypes/e5-10`. Otwórz `http://localhost:8240/r1-c/`. Wybierz „Mam już konto” i użyj przykładowego identyfikatora oraz hasła. Pierwsze wysłanie można zasymulować przez `?logowanie=odmowa`, `?logowanie=brak` albo `?logowanie=profil`; po tym pierwszym błędzie kolejne poprawne wysłanie symuluje powodzenie. `?sesja=wazna` i `?sesja=wygasla` pokazują różne wejścia do C. `?link=wygasly` oznacza, że pierwszy testowy link wygasł; żądanie nowego prowadzi dalej. Żądanie resetu nie sprawdza realnego adresu.

[Logowanie](previews/390-login.png) · [Brak potwierdzenia](previews/390-no-response.png) · [Reset](previews/390-reset.png) · [Plan i odbiór](../../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-10/r1-c/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).
