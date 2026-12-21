# Jazdy i połączenia ze Stravy
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-12-21 |
| **Audience** | Developers and operators |
| **lang** | pl |
| **translation** | [English](../../en/operations/STRAVA_DATA.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-12-21 |
| **canonical_path** | docs/pl/operations/STRAVA_DATA.md |

## Zasada

Strava jest wyłączona w kodzie (#702): nie da się połączyć konta ani zaimportować jazd. Jazdy z `external_source = 'STRAVA'` zostają w bazie i są widoczne dla właściciela, ale nie wchodzą do rankingów, wyników wydarzeń, punktów nagród, statystyk, mapy ciepła, widoku `city_rankings_mv` ani do uczenia modelu. Reguła jest w `backend/activities/ride_sources.py`, a widok powtarza ją w SQL (migracja `0043`).

Jazda nadal jest widoczna pojedynczo tam, gdzie operator ogląda jazdy (listy w panelu, moderacja, eksport jazd).

## Ograniczenie: bazy starsze niż pole `external_source`

Import ze Stravy działał od 2026-04-30, a pole `external_source` istnieje od 2026-06-01. Jazdy zaimportowane w tym czasie nie mają źródła i reguła ich nie rozpozna. **Przed użyciem bazy starszej niż to pole** (np. kopii ze starego serwera) sprawdź kontem właściciela bazy (omija RLS):

```sql
SELECT count(*) FROM activities_wearableintegration WHERE service = 'STRAVA';
SELECT count(*) FROM activities_activity
WHERE external_source IS NULL
  AND created_at >= '2026-04-30' AND created_at < '2026-06-02';
```

Jeśli oba wyniki są większe od zera, nie włączaj rankingów ani uczenia modelu na tej bazie, dopóki właściciel nie zdecyduje o tych jazdach.

## Już zapisane sumy

Wyłączenie nie zmienia zapisanych wyników wydarzeń (`Participation`) ani punktów nagród. Baza serwera domowego sprawdzona 2026-12-21 nie miała połączeń ani jazd ze Stravy. Dla innej bazy trzeba to sprawdzić osobno. Rankingi w Redis poprawia przeliczenie rankingów, a widok `city_rankings_mv` przebudowuje migracja.
