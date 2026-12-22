# 4VELO ALPINE IVORY — pochodzenie grafik

22 grudnia 2026 • Rejestr materiałów do oceny prawnej

Prywatne archiwum `4VELO_ALPINE_IVORY_2026-12-22.zip` zawiera sześć plików PNG pobranych z Biblioteki ChatGPT bez ponownego kodowania. Rekordy pochodzą z jednej rozmowy z 14 grudnia 2026 r. Cztery pliki mają różną treść. Dwie dodatkowe kopie wzorca FROZEN_REFERENCE są identyczne bajt po bajcie z „Alpejską jazdą z 4VELO”.

## Weryfikacja archiwum

Rozmiar wynosi 11 218 298 bajtów. Oczekiwana suma SHA-256 całego ZIP to

```text
6a7577ea7e7a684f27c587a35c81380b0a522491f320f6b844ccb6be0a727ddb
```

W PowerShell uruchom w katalogu z otrzymanym archiwum

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\4VELO_ALPINE_IVORY_2026-12-22.zip'
```

Porównaj wynik przed rozpakowaniem. Po rozpakowaniu porównaj sumy plików z `SHA256SUMS.txt`. Oryginał ZIP zachowaj bez zmian.

## Rejestr PNG

Godziny oznaczają zapis w Bibliotece 14 grudnia 2026 r. według czasu polskiego (CET).

| Godzina | Plik | SHA-256 |
|---|---|---|
| 12:04:56 | 4VELO Alpine Edition – Rywalizacja górska.png | `8833d968ac07f2a76df2e284ddd41575dbba2064460038ee4955f6a45f5c0ed0` |
| 12:05:00 | Aplikacja rowerowa 4VELO w alpejskim stylu.png | `f259013e7a72a720a16669d43145536f24f1e2d9a94b8768644ed46589ba22f4` |
| 12:25:41 | Alpejska jazda z 4VELO.png | `635f2c05fd2d7a9359cdd827457e88e6eb14eebdc6cda2a50374b251f5e1ca93` |
| 12:34:18 | 4VELO_ALPINE_IVORY_FROZEN_REFERENCE.png | `635f2c05fd2d7a9359cdd827457e88e6eb14eebdc6cda2a50374b251f5e1ca93` |
| 12:39:32 | 4VELO_IVORY_E3_ASSEMBLY_01.png | `ced0b287b1998af0185a6e2895ea80f79f799b1829cc843fdb1551464a4d2609` |
| 13:04:34 | 4VELO_ALPINE_IVORY_FROZEN_REFERENCE(1).png | `635f2c05fd2d7a9359cdd827457e88e6eb14eebdc6cda2a50374b251f5e1ca93` |

## Zakres ustaleń

W pięciu PNG odczytano identyfikatory C2PA. Podpisy pozostają niezweryfikowane. Archiwum zawiera fragmenty wskazówek projektowych odtworzone z historii. Pełne prompty i przypisanie wiadomości do obrazów wymagają potwierdzenia w eksporcie źródłowej rozmowy.

Do sprawdzenia pozostaje powiązanie konkretnej ilustracji powitalnej w aplikacji z planszą źródłową (wstępne porównanie opisano niżej). Rejestr służy do porównania plików. Nie przesądza o prawach do grafik, nie stanowi kwalifikowanego znacznika czasu i nie zmienia specyfikacji UI.

## Ustalenia o pochodzeniu — wstępna ocena

Poniższe ustalenia z 22 grudnia 2026 r. są wstępną oceną, nie opinią radcy prawnego.

### Dawna grafika powitalna

Dawna grafika powitalna (SHA-256 `55259711649db344b92ede7bb33c5a1b7ddb1207aa5891fe65f7704eb503ff05`, 908x606) nie jest wycinkiem żadnej z plansz w archiwum. Porównanie wzrokowe wskazuje, że to osobne opracowanie na wzór „Alpejskiej jazdy z 4VELO” (SHA-256 `635f2c05fd2d7a9359cdd827457e88e6eb14eebdc6cda2a50374b251f5e1ca93`). Ta sama ilustracja widnieje na planszy przeglądowej E3 03.6 z 14.12.2026. Narzędzie, polecenie i plik źródłowy: nieustalone. Plik nie zawiera metadanych C2PA. Status: wycofana z aplikacji 21.12.2026, zastąpiona wariantem B; nie używać ponownie bez uzupełnienia pochodzenia.

Wcześniejszy wpis rejestru zasobów mówił o grafice wygenerowanej przez AI na prośbę właściciela, potwierdzonej 19.12.2026; nowe ustalenia tego nie zmieniają ani nie potwierdzają narzędzia.

### Plansze 01–03

Dopasowanie jest wnioskiem z tego dokumentu: C2PA odczytano w pięciu z sześciu plików, a E3 ASSEMBLY_01 go nie ma, więc plansze to trzy różne obrazy z tabeli PNG:

- „4VELO Alpine Edition – Rywalizacja górska.png” (12:04:56),
- „Aplikacja rowerowa 4VELO w alpejskim stylu.png” (12:05:00),
- „Alpejska jazda z 4VELO.png” (12:25:41) oraz jej identyczne kopie „4VELO_ALPINE_IVORY_FROZEN_REFERENCE.png” (12:34:18) i „4VELO_ALPINE_IVORY_FROZEN_REFERENCE(1).png” (13:04:34).

Przypisanie numerów 01, 02 i 03 do poszczególnych obrazów pozostaje nieustalone.

Metadane wskazują na ChatGPT i obraz wygenerowany przez AI, podpisy niezweryfikowane. Właściciel projektu oświadczył, że nie wgrywał zdjęć ani cudzych wzorów; do potwierdzenia w źródle. Warunki: OpenAI Terms of Use (Europa), wersja z 16.01.2026. Status: materiał projektowy; przed publikacją usunąć przypadkowe znaki i sprawdzić podobieństwo.

### E3 ASSEMBLY_01

Podgląd zestawu SVG, bez C2PA; źródło ikon i czcionki do ustalenia.

Archiwum, identyfikatory rozmowy, treść wypowiedzi i materiały dla prawnika pozostają poza publicznym repozytorium.
