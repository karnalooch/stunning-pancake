# 4VELO · E5.01 · Fundamenty ALPINE IVORY
Pierwszy zestaw roboczy po odbiorze E4 R10. E5.01 jest oznaczeniem tej dostawy. Status i granice decyzji opisuje Stan.md.

## Otwieranie
W OpenPencil otwórz 4VELO_E5_01.fig i wybierz ostatnią stronę E5.01. Dwie plansze zawierają 16 instancji z biblioteki E4, edytowalne teksty, próbki i przykłady zestawień. Instrument Sans z licencją OFL jest w katalogu Fonty. Ilustracje i materiał paska zachowują rastry źródłowe. Ruch pozostaje w zatwierdzonym pakiecie E4 R10.

## Zakres
- Tokens.json dokumentuje 77 zmiennych FIG, ich wartości i źródła. Nazwy to propozycja E5.01. Kolory zapisano w sRGB. Wymiary są w pikselach układu 454 × 964. Wagi fontów to liczby bez jednostki. Wybrane próbki oraz napisy plansz korzystają z powiązań. Wartości liczbowe w opisach są statyczne. Oryginały E4 nie zostały przepięte na nowe zmienne.
- Komponenty.csv identyfikuje 86 wzorców i ich użycia. Typografia.csv zawiera 402 wystąpienia tekstów, w tym powtórzenia w instancjach. Gradienty.json opisuje 55 wypełnień, włącznie z powtórzeniami. Klucz zawiera numer komponentu, indeks warstwy w przejściu drzewa od zera oraz indeks wypełnienia.
- Rozmiar komponentu obejmuje też obszar efektów. Przykładowo C01 ma ramkę 428 × 87,5 i powierzchnię 405 × 65. Wymiary wizualne nie określają samodzielnie pola dotykowego. C03 zachowuje 13,25 px. Nie ujednolicać go do 15 px bez sprawdzenia całego napisu.
- H-X1 zachowuje pięć miejsc PERSONAL i brak nadawania praw przez UI. H-X2 wiąże pomiar z jednostką i rozróżnia brak danych od zera. H-X3 rozdziela pauzę, wznowienie i zakończenie. H-X4 zachowuje ograniczenie ruchu oraz tekst i symbol obok koloru. H-X5 zachowuje granice CORE/CONNECT i minimalizację danych. OPERATIONS wymaga osobnego sprawdzenia zastosowania tych zasad w dalszym E5.

## Weryfikacja
OpenPencil Core po eksporcie i ponownym odczycie zwrócił 77 zmiennych. W Porownanie.txt wartość true oznacza identyczność bajtową renderu z PNG w E4 R10 dla V01–V17 przy 1× i P1–P5 przy 2×. Kontrast.csv podaje kontrast sRGB dla czterech par statusów i sześciu zestawień tekstu licznika z punktami gradientu tła strony. To próbki kolorów, bez pełnej walidacji dostępności i testów terenowych.

## Następny krok
E5.02 jako roboczy zestaw wariantów kontrolek i nawigacji. Rozdzielić stany istniejące od projektowanych, sprawdzić fokus, wciśnięcie, niedostępność, pola dotyku i redukcję ruchu. Zachować zatwierdzone ograniczenia RIDE i zakres MVP.
