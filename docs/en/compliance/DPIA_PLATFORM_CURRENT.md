# 4VELO platform DPIA — pre-pilot state

| | |
|--|--|
| **Status** | PRE-PRODUCTION — working assessment |
| **Assessment date** | 2026-09-28 |
| **Owner role** | DPO / Legal / Product |
| **lang** | en |
| **translation** | [Polski](../../compliance/DPIA_PLATFORM_CURRENT.md) |
| **canonical_path** | docs/en/compliance/DPIA_PLATFORM_CURRENT.md |

This document mirrors the Polish canonical pre-pilot assessment.

4VELO has not passed the current pilot release gate. Before a pilot involving real
users, the project must finalize the responsible legal entity, controller/processor
roles, lawful bases, subprocessors, retention, user-facing notices and safeguards for
automated anti-cheat outcomes that can materially affect a participant.

The platform design includes precise location data, activity telemetry, optional
heart-rate data, anomaly scoring and tenant campaigns. These features require a
documented data-protection impact assessment before production use.

Raw GPS points (as of 2026-12-23, [T72](../../security/T72_DATA_LIFECYCLE_CONTRACT.md))
are kept for 30 days, and those of an unfinished ride for 90 days from the last batch the
server accepted, so more than 90 days may pass since a point was recorded. The longer
period serves only to finish a ride whose points the phone no longer holds. Backups keep
points longer, until the backup itself is deleted. The notice for testers must say 90 days.

The current assessment is **NO-GO** until the unresolved items listed in the Polish
canonical document are closed.

GDPR reference: https://eur-lex.europa.eu/eli/reg/2016/679/oj
