# 4VELO · E5.10 R1 B

Próbka rejestracji w stylu ALPINE IVORY, bez prawdziwych kont, API i zapisu formularza. Zaczyna się od powitania A, a kończy na wyniku próby albo wejściu do granicy logowania (C). Warunki/zgody (D) są poza zakresem. Nie wpisuj prawdziwych danych.

Z checkoutu repozytorium: `python -m http.server 8240 --directory docs/design/prototypes/e5-10`. Otwórz `http://localhost:8240/r1-b/`, wybierz „Utwórz konto” i wypełnij pola wymyślonymi danymi. Parametr `wynik` przyjmuje `login` (B-01), `profile` (B-02), `timeout` (B-03), `rejected` (B-05) lub `ok` (domyślnie). Po odrzuceniu w tym scenariuszu możesz poprawić dane i wykonać drugą próbę. Dwuklik B-04 sprawdzają testy.

[Formularz](previews/390-form.png) · [Konto bez logowania](previews/390-login.png) · [Nieznany wynik](previews/390-timeout.png) · [Plan i odbiór](../../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie z katalogu repo: `node --test docs/design/prototypes/e5-10/r1-b/tests/test-registration.cjs` oraz `python docs/design/prototypes/e5-10/r1-b/tests/check.py` (wymaga Playwright i Chromium; zmienna `CHROMIUM` pozwala wskazać binarkę).
