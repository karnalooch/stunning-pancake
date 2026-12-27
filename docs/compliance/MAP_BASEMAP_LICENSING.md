# Map basemap licensing (admin + mobile)


| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-09-30 |
| **Audience** | See canonical document |
| **lang** | en |
| **translation** | [Polski](../pl/compliance/MAP_BASEMAP_LICENSING.md) |
| **canonical_path** | docs/compliance/MAP_BASEMAP_LICENSING.md |

---

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Product / Legal |
| **Last reviewed** | 2026-09-30 |
| **Audience** | Product, Legal |
| **Index** | [COMPLIANCE_INDEX.md](./COMPLIANCE_INDEX.md) |

## Provider in use

| Surface | Default style | Style URL |
|--------|----------------|-----------|
| Admin live map (`LiveMap.tsx`) | Positron (light) | `https://tiles.openfreemap.org/styles/positron` |
| Admin global heatmap (`GlobalHeatmap.tsx`) | Dark | `https://tiles.openfreemap.org/styles/dark` |
| Mobile Ride / Explore | **4VELO Ride v1** (repo-owned Liberty fork) | `mobile/assets/map/4velo-ride-v1.json` (night colours, same layers: `4velo-ride-night-v1.json`) → OpenFreeMap sources |

**Host:** [OpenFreeMap](https://openfreemap.org/) public tile instance (`tiles.openfreemap.org`).

**Mobile maps are off until the rider turns them on** (#719): one switch, "Maps" in Settings, covers every map in the app. While it is off, MapLibre is not mounted and nothing is requested from OpenFreeMap; a saved route is drawn as a line without a map. While it is on, a map exists only on the visible screen with the app in front. OpenFreeMap then sees the phone's IP address and the area looked at. MapLibre keeps its own cache of tiles on the phone; turning the maps off asks it to clear that cache (a failure is only logged, the maps still go off). If "off" cannot be stored, the stored choice is removed (no value means off); if that fails too, Settings says the maps stay off only until the app is closed.

**Why not CARTO basemaps:** CARTO’s hosted basemaps at `basemaps.cartocdn.com` are not licensed for unrestricted commercial production use in third-party apps without a CARTO agreement. We removed them from the admin panel.

## Commercial use

- **OpenFreeMap project:** MIT license; the site explicitly states [commercial usage is allowed](https://openfreemap.org/).
- **Map data:** OpenStreetMap under the [Open Database License (ODbL)](https://www.openstreetmap.org/copyright). ODbL permits commercial use with required attribution.
- **Style forks:** Derived from OpenMapTiles community styles (BSD-3-Clause code, CC BY 4.0 design where applicable). See [openfreemap-styles LICENSE.md](https://github.com/hyperknot/openfreemap-styles/blob/main/LICENSE.md).

No API key or paid plan is required for typical admin dashboard traffic on the public instance. There are no hard per-view caps documented; treat the service as best-effort community infrastructure and consider [GitHub Sponsors](https://github.com/sponsors/hyperknot) or self-hosting for heavy production load.

## Attribution (required)

MapLibre attribution is enabled on admin maps with:

- OpenFreeMap (recommended credit)
- © OpenStreetMap (link to https://www.openstreetmap.org/copyright)

Style JSON from OpenFreeMap may add further credits (OpenMapTiles, etc.) automatically.

The mobile app does not use MapLibre's own button, because it shows no names until it is pressed. Every map has "© OpenMapTiles © OpenStreetMap" in its corner instead (`MapSourcesButton`); a tap opens "Map sources and licence", which is also in Settings. That screen has the links and the full text of `mobile/assets/map/NOTICE.md`, with the licences of the style, data and fonts, also without a connection.

### Images for the store, advertisements and films

- Every image that shows a map has a legible "© OpenMapTiles © OpenStreetMap" on it or right next to it.
- The description also says: "Map data © OpenStreetMap contributors, openstreetmap.org/copyright. Map design © OpenMapTiles, openmaptiles.org". For a film it is in the credits or the description as well.
- Nothing may suggest that these projects recommend 4VELO.

## Configuration overrides

Configuration overrides:

| Variable | Surface | Purpose |
|----------|---------|---------|
| `VITE_MAP_STYLE_URL` | Admin | Override all admin basemaps |
| `VITE_MAP_STYLE_URL_LIGHT` | Admin | Override live map only |
| `VITE_MAP_STYLE_URL_DARK` | Admin | Override heatmap only |
| `EXPO_PUBLIC_MAP_STYLE_URL` | Mobile | Override the repo-owned mobile style with another compliant MapLibre Style URL |

Example (self-hosted or alternate compliant style):

```bash
VITE_MAP_STYLE_URL=https://tiles.example.com/styles/positron
```

Implementation: `admin/src/core/map/mapBasemap.ts`.

## Alternatives considered

| Provider | Commercial | MapLibre style URL | Notes |
|----------|------------|-------------------|--------|
| **OpenFreeMap** (chosen) | Yes (MIT + OSM) | Yes | Free, no API key |
| OSM France tiles | Check [usage policy](https://tile.openstreetmap.fr/) | Raster, not full vector style JSON | Better for tile layers than full admin basemap |
| MapLibre demo tiles | Demo only | Yes | Not for production |
| Protomaps | PMTiles / paid hosting options | Yes (custom) | API key / hosting for scale; document in env if adopted |
| `tile.openstreetmap.org` | OSM data yes; **tile CDN not for heavy commercial** | Raster | Use a proper tile provider instead |

## Review checklist (release)

- [ ] Admin and mobile maps load with attribution visible
- [ ] No `cartocdn.com`, `demotiles.maplibre.org`, or direct `tile.openstreetmap.org` production basemap URLs in active map code
- [ ] `VITE_MAP_STYLE_*` documented in `.env.example` if overrides used in staging/prod
- [ ] DPA / subprocessors list mentions OpenFreeMap if personal data could appear on map UI (usually none beyond public basemap)

## References

- https://openfreemap.org/
- https://github.com/hyperknot/openfreemap
- https://www.openstreetmap.org/copyright
- https://wiki.openstreetmap.org/wiki/Tile_usage_policy
