# Rides and connections from Strava
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-12-21 |
| **Audience** | Developers and operators |
| **lang** | en |
| **translation** | [Polski](../../pl/operations/STRAVA_DATA.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-12-21 |
| **canonical_path** | docs/en/operations/STRAVA_DATA.md |

## Rule

Strava is switched off in code (#702): an account cannot be connected and rides cannot be imported. Rides with `external_source = 'STRAVA'` stay in the database and visible to their owner, but they do not enter leaderboards, event scores, reward points, statistics, the heatmap, the `city_rankings_mv` view or model training. The rule is in `backend/activities/ride_sources.py`; the view repeats it in SQL (migration `0043`).

A ride is still visible on its own where an operator looks at rides (panel lists, moderation, ride export).

## Limit: databases older than the `external_source` field

The Strava import worked from 2026-04-30 and the `external_source` field exists from 2026-06-01. Rides imported in between carry no source and the rule cannot tell them. **Before using a database older than the field** (for example a copy from the old server), check with the database owner account (it bypasses RLS):

```sql
SELECT count(*) FROM activities_wearableintegration WHERE service = 'STRAVA';
SELECT count(*) FROM activities_activity
WHERE external_source IS NULL
  AND created_at >= '2026-04-30' AND created_at < '2026-06-02';
```

If both counts are above zero, do not turn on leaderboards or model training on that database until the owner has decided about those rides.

## Sums already stored

The switch-off does not change stored event scores (`Participation`) or reward points. The home server database, checked on 2026-12-21, had no Strava connections or rides. Another database has to be checked on its own. A leaderboard recalculation corrects the Redis rankings, and the migration rebuilds the `city_rankings_mv` view.
