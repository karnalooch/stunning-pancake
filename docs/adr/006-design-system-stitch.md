# ADR 006: Hybrid Design System (Stitch Theme)

> **VISUAL_AUTHORITY: SUPERSEDED_BY_TAKEOVER_UI_FREEZE_V1_2**  
> **Historical / non-normative for mobile visual decisions.** This document predates takeover T00 / PR #60. Current UI authority (since 2026-09-28) is `docs/design/PRODUCT_UX_V2.md`; the Frozen UI v1.2 baseline is itself superseded. Only the appearance part of this ADR is superseded; all other findings remain in force (see Status).



| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-06-04 |
| **Audience** | See canonical document |
| **lang** | en |
| **translation** | [Polski](../pl/adr/006-design-system-stitch.md) |
| **canonical_path** | docs/adr/006-design-system-stitch.md |

---

| | |
|--|--|
| **Status** | Accepted |
| **Owner role** | Tech Lead |
| **Last reviewed** | 2026-06-03 |
| **Language** | English |
| **Index** | [docs/README.md](../README.md) |


## Status
Accepted (2026-05-13). **Partially superseded:** only the part about appearance is superseded by [Product UX v2](../design/PRODUCT_UX_V2.md) (owner decision [D-007](../product/DECISIONS.md), 2026-12-23). All other findings, including React Native Unistyles as the theme engine, remain in force.

## Context
The project aims for a unique "STITCH" aesthetic: a blend of high-end Solar White/Forest Green modern design with retro pixel-art elements (Arcade buttons, pixel borders).

## Decision
We utilize **React Native Unistyles** as our theme engine.

### Design Principles
- **The "Stitch" Palette**: A base of Solar White (`#f8faf0`) with Forest Green (`#3b6a24`) as the primary action color. 
- **Typography**: 
    - **Space Grotesk**: Used for all UI elements, labels, and titles to provide a modern, high-performance look.
    - **VT323 (Pixel Font)**: Used strictly for real-time metrics on the HUD to reinforce the retro/arcade game aesthetic.
- **HUD Specifics**: A dedicated high-contrast sub-palette (`hudBackground`, `hudMetric`) is used during active tracking. Backgrounds shift to deep greens/blacks (`#0d1b0f`) to maximize readability in outdoor conditions.

### Pixel-Perfect Components
Components like `ArcadeButton` implement a "Pixel Border" logic:
- Double border approach: Inner border for the 3D effect, outer border for the arcade feel.
- Hard shadows: We avoid Gaussian blurs in favor of offset solid color blocks (`#191d17`) to maintain the "Stitch" character.

## Consequences
- **Positive**: Unique brand identity that stands out from generic fitness apps.
- **Positive**: High performace styling engine with support for dynamic theme switching.
- **Constraint**: The "Pixel" aesthetic requires careful testing on high-DPI screens to ensure lines don't look blurry (solved by using pixel-ratio-aware Unistyles scaling).
