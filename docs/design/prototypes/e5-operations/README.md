# 4VELO · OPERATIONS · Programy

Desktopowa próbka dla jednego testowego TPL-01. Pokazuje zakres, listę, szkic i kontrolę skutku. Nie tworzy katalogu parametrów, nie daje praw i niczego nie publikuje.

Z repo: `python -m http.server 8240 --directory docs/design/prototypes`, następnie `http://localhost:8240/e5-operations/`. „Otwórz wersję roboczą” → „Sprawdź publikację” → „Potwierdź w symulacji”. Parametr `?przyklad=utrata` odbiera prawo przed skutkiem; `?przyklad=konflikt` pozostawia poprzednią skuteczną wersję. Przełącznik organizacji pokazuje drugi, dozwolony i pusty zakres bez starej listy.

[Kontrola publikacji](previews/1280-review.png) · [Brak dostępu](previews/1280-denied.png) · [Konflikt wersji](previews/1280-conflict.png) · [Plan i zakres próbki](../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-operations/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).
