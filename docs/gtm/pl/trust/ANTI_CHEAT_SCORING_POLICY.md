# Polityka Anti-Cheat i Scoring — 4VELO

| | |
|--|--|
| **Status** | Active — public |
| **Wersja** | 1.2 |
| **Data** | 2026-12-27 |
| **Ostatnia aktualizacja** | 2026-12-27 |
| **Owner** | Product / Trust |
| **Audience** | Uczestnicy lig, organizatorzy, decydenci |
| **lang** | pl |
| **translation** | [English](../../en/trust/ANTI_CHEAT_SCORING_POLICY.md) |
| **canonical_path** | docs/gtm/pl/trust/ANTI_CHEAT_SCORING_POLICY.md |
| **Publiczny URL** | `{admin-domain}/#/trust/anti-cheat` |

---

## 1. Zakres

Platforma 4VELO obsługuje wyłącznie trzy dyscypliny:

| Dyscyplina | Typ w systemie | Opis |
|------------|----------------|------|
| Rower | BIKE | Jazda rowerem |
| Bieg | RUN | Bieganie, jogging |
| Nordic walking | WALK | Nordic walking |

---

## 2. Normalizacja wyniku (scoring)

- Do wydarzeń i rankingów liczą się tylko aktywności ze statusem **Zweryfikowano**.
- W wydarzeniu wynikiem uczestnika są zweryfikowane kilometry.
- W rozgrywkach między organizacjami suma kilometrów grupy jest mnożona przez współczynnik dyscypliny i dzielona przez liczbę uczestników z tej grupy.

---

## 3. Automatyczna weryfikacja

Po zakończeniu aktywność jest sprawdzana automatycznie:

| Co sprawdzamy | Przykłady |
|---------------|-----------|
| Fizyczna możliwość ruchu | Skok pozycji o ponad 500 m, gwałtowne przyspieszenia, nienaturalnie stała prędkość |
| Prędkość dla dyscypliny | Dłuższe przekroczenie: RUN 12 m/s · BIKE 25 m/s · WALK 3,5 m/s (z marginesem 10%) |
| Zgodność z siecią dróg | Trasa, której nie da się dopasować do dróg i ścieżek |
| Spójność danych | Dystans niezgodny z zapisanymi punktami |

---

## 4. Kiedy aktywność nie jest zaliczana automatycznie

Automat zalicza aktywność albo zostawia ją bez zaliczenia. Niezaliczona aktywność nie liczy się do wyników, dopóki moderator jej nie zaakceptuje. Tak dzieje się między innymi, gdy:

- aktywność nie przechodzi któregoś ze sprawdzeń z punktu 3,
- trasa jest prawie prostą linią,
- identyczna trasa została zapisana na innym koncie,
- w tym samym czasie (ponad minutę) masz już inną zaliczoną aktywność; moderator widzi, którą,
- aktywność pochodzi z importu z zewnętrznego źródła,
- jest oznaczona jako symulacja lub test.

### Zabronione zachowania

- Jazda pojazdem silnikowym z włączonym GPS.
- Fałszowanie lokalizacji.
- Cudzy plik GPX lub nagranie trasy innej osoby.
- Udostępnianie konta w celu nabijania kilometrów.
- Zgłaszanie aktywności niezgodnych z dyscypliną.

Zakazy obowiązują także wtedy, gdy automat nie wykryje ich naruszenia.

---

## 5. Status aktywności w aplikacji

| Status | Znaczenie |
|--------|-----------|
| Zweryfikowano | Liczy się do wyników |
| Oczekuje na weryfikację | Jeszcze nie sprawdzona albo niezaliczona automatycznie |
| Odrzucono | Odrzucona przez moderatora; nie liczy się, powód widać w szczegółach |

---

## 6. Rola moderatora

Moderator może zaakceptować albo odrzucić aktywność i zmienić wcześniejszy wynik weryfikacji. Odrzucenie wymaga powodu i cofa naliczone kilometry.

---

**Wersja:** 1.2 · **Data:** 2026-12-27

---

*Powiązane: [ONE_PAGER.md](../ONE_PAGER.md) · [REGULAMIN_KAMPANII_TEMPLATE.md](../campaign-start/REGULAMIN_KAMPANII_TEMPLATE.md) · [SPORT_CHEATING_ATHLETES_REPORT](../../../reports/SPORT_CHEATING_ATHLETES_REPORT_2026-06-11.pl.md) (analiza wewnętrzna).*
