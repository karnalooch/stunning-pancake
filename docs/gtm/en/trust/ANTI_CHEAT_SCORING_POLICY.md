# Anti-Cheat and Scoring Policy — 4VELO

| | |
|--|--|
| **Status** | Active — public |
| **Version** | 1.2 |
| **Date** | 2026-12-27 |
| **Last updated** | 2026-12-27 |
| **Owner** | Product / Trust |
| **Audience** | League participants, organizers, decision-makers |
| **lang** | en |
| **translation** | [Polski](../../pl/trust/ANTI_CHEAT_SCORING_POLICY.md) |
| **canonical_path** | docs/gtm/en/trust/ANTI_CHEAT_SCORING_POLICY.md |
| **Public URL** | `{admin-domain}/#/trust/anti-cheat` |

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

**Version:** 1.2 · **Date:** 2026-12-27

---

*Related: [ONE_PAGER.md](../ONE_PAGER.md) · [CAMPAIGN_RULES_TEMPLATE.md](../campaign-start/CAMPAIGN_RULES_TEMPLATE.md) · [SPORT_CHEATING_ATHLETES_REPORT](../../../en/reports/SPORT_CHEATING_ATHLETES_REPORT_2026-06-11.en.md) (internal analysis).*
