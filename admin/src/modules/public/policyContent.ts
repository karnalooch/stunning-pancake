/**
 * Public trust policy content — keep in sync with docs/gtm/{pl,en}/trust/ANTI_CHEAT_SCORING_POLICY.md
 */

export const POLICY_PL = `# Polityka Anti-Cheat i Scoring — 4VELO

**Wersja:** 1.2 · **Ostatnia aktualizacja:** 2026-12-27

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

*Pełna wersja dokumentu: docs/gtm/pl/trust/ANTI_CHEAT_SCORING_POLICY.md*
`;

export const POLICY_EN = `# Anti-Cheat and Scoring Policy — 4VELO

**Version:** 1.2 · **Last updated:** 2026-12-27

---

## 1. Scope

The 4VELO platform supports only three disciplines:

| Discipline | System type | Description |
|------------|-------------|-------------|
| Cycling | BIKE | Bicycle |
| Running | RUN | Running, jogging |
| Nordic walking | WALK | Nordic walking |

---

## 2. Score normalization (scoring)

- Only activities with the **Verified** status count toward events and leaderboards.
- In an event a participant's score is their verified kilometres.
- In competitions between organizations the group's kilometres are multiplied by a discipline factor and divided by the number of participants from that group.

---

## 3. Automatic verification

A finished activity is checked automatically:

| What we check | Examples |
|---------------|----------|
| Physically possible movement | Position jump of more than 500 m, sudden accelerations, unnaturally constant speed |
| Speed for the discipline | Sustained excess: RUN 12 m/s · BIKE 25 m/s · WALK 3.5 m/s (with a 10% margin) |
| Match with the road network | A track that cannot be matched to roads and paths |
| Data consistency | Distance that does not agree with the recorded points |

---

## 4. When an activity is not confirmed automatically

The automatic check either confirms an activity or leaves it unconfirmed. An unconfirmed activity does not count until a moderator accepts it. This happens among others when:

- the activity fails one of the checks in section 3,
- the track is almost a straight line,
- an identical route was recorded on another account,
- you already have another counted activity at the same time (for more than a minute); the moderator sees which one,
- the activity was imported from an external source,
- it is marked as a simulation or test.

### Prohibited behaviour

- Motor vehicle travel with GPS enabled.
- Location spoofing.
- Someone else's GPX file or recording.
- Account sharing to inflate kilometres.
- Submitting activities that do not match the discipline.

These rules apply also when the automatic check does not detect a breach.

---

## 5. Activity status in the app

| Status | Meaning |
|--------|---------|
| Verified | Counts toward results |
| Waiting for verification | Not checked yet, or not confirmed automatically |
| Rejected | Rejected by a moderator; does not count, the reason is shown in the details |

---

## 6. Role of the moderator

A moderator can accept or reject an activity and change an earlier verification result. A rejection needs a reason and takes back the credited kilometres.

---

*Full document: docs/gtm/en/trust/ANTI_CHEAT_SCORING_POLICY.md*
`;
