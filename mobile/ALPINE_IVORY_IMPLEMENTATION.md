# ALPINE IVORY: mobile implementation and acceptance

Tracking: [issue #424](https://github.com/karnalooch/stunning-pancake/issues/424).
Baseline: verified MASTER STATE v2.19, PRODUCT-07D, frozen ALPINE IVORY and
Assembly 01. See the [product definition archive](https://github.com/karnalooch/stunning-pancake/tree/docs/product-definition-archive-2026-12-15/docs/product/archive/2026-12-15).
Product UX v2 still defines the existing shell, and its contract checks remain enabled.

| Requirement / reference | This change | Evidence needed before accepting |
| --- | --- | --- |
| NAV-07D-01 → NAV-07D-03: neutral Today and direct access to ride preparation | Ivory daylight chrome and the same Today and Start callbacks; existing tab IDs and deep links remain | Verify Today → Start from the primary control and the tab on Android; check labels at a large system font size |
| E3 Assembly 01: raised beige button and selected navigation tile | Editable native controls, using the reference's Ivory, beige and dark ink; not a runtime image overlay | Compare actual Android screenshots with the freeze; verify pressed/disabled state and that text remains readable in daylight |
| NAV-07D-04/05/06 and 10: recording, recovery, durable finish and processing state | Existing HUD, telemetry, recovery and finish code untouched; not accepted as ALPINE IVORY yet | Record an outdoor activity on Android; pause/resume, check unavailable readings, finish and confirm durable save before summary |
| Approved PERSONAL destinations | No semantic relabeling of Discover or Club; existing routes stay functional | Map all actual screens and permissions to the 07D targets before replacing the shell |
| Night mode and RIDE presentation | Existing night and RIDE styling preserved during this slice; neither is a second approved design direction | Complete the matching night styling and functional, decoration-free RIDE treatment before retiring existing styles |

This is a transition checkpoint, not a rollout, product acceptance, new MVP
capability or a change to the design authority. No old runtime surfaces are
removed until their replacement has a matching verification result.
