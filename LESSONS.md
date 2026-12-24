# Lekcje z pracy nad 4VELO

**Zasada:** przy pierwszym błędzie naprawiamy go i zapisujemy przyczynę (w Issue lub PR). Gdy ten sam błąd wystąpi drugi raz, dopisujemy tu regułę, a jeśli da się go wykryć automatycznie, zamiast wpisu dodajemy test. Gdy tę samą czynność wykonujemy trzeci raz, proponujemy skill.

Limit to 20 lekcji, każda w dwóch zdaniach: co się stało i jaka jest reguła. Lekcja, która dostała test, znika z tego pliku.

## Lekcje

1. Po cofnięciu zegara telefonu STOP zapisywał ujemny czas jazdy (#772), zastępczy `performance.now()` nie liczył uśpienia telefonu (#773), a pauza wysyłki zapisana w czasie telefonu może się przez to wydłużyć (#776). Upływ czasu liczymy zegarem monotonicznym, który liczy także sen, a nie różnicą wskazań zegara telefonu.
2. Aplikacja liczy średnią z samej jazdy, a serwer średnią z postojami, więc ta sama jazda ma dwie różne średnie (#779, #782). Każdą pokazywaną średnią podpisujemy tak, żeby było wiadomo, która to jest; pokrewna reguła o odejmowaniu czasu i dystansu postoju razem ma już test (#807, #808).
3. Wynik testów zależał od chwili uruchomienia (#678), szybkości maszyny (#750) i dzisiejszej daty (#770). Test ustala własny zegar i dane zależne od czasu, a wydajność sprawdza porównaniem wzrostu kosztu, nie czasem bezwzględnym.
4. Kontrakt workflow nie był uruchamiany w CI (#765), a po wyłączeniu porównania w kodzie żaden test nie padał (#787). Nową kontrolę podłączamy do CI i sprawdzamy, że pada po zepsuciu tego, czego pilnuje.
5. Instrukcja wdrożenia pozwalała skasować wolumen, który mógł być jedyną kopią jazd zapisanych po wdrożeniu (#768). Kroku kasującego dane nie opisujemy jako rutynowego: wymaga osobnej decyzji i sprawdzenia, że dane istnieją gdzie indziej.
6. Bieżące dokumenty przypisywały otwarte prace do zamkniętych Issues (#730). Zamykając Issue, przenosimy niedokończone prace do otwartego Issue i poprawiamy odsyłacze w dokumentach.
