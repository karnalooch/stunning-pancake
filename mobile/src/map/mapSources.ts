/** Who the map comes from. Both names have to stay visible on every map (`MAP_NOTICE`). */
export const MAP_SOURCES = [
  { name: 'OpenMapTiles', url: 'https://openmaptiles.org/' },
  { name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' },
] as const;

/**
 * `assets/map/NOTICE.md`, line by line, for "Map sources and licence" in Settings; it has to be
 * there without a connection. Not translated. `mapNotice.test.ts` compares it with the file.
 */
export const MAP_NOTICE: readonly string[] = [
  '# 4VELO mobile map style — third-party notice',
  'The repository-owned `4velo-ride-v1.json` style is a modified derivative of **OSM Liberty** from OpenFreeMap:',
  '- upstream repository: https://github.com/hyperknot/openfreemap-styles',
  '- upstream file: `styles/liberty/style.json`',
  '- upstream blob used for this fork: `959df4602c8dc957cbd89c75464dda335e5b01db`',
  '- editor/workflow: Maputnik-compatible MapLibre Style JSON',
  'The night style `4velo-ride-night-v1.json` is the same derivative in 4VELO night colours; everything below applies to it too.',
  '## Required visible attribution',
  'Browsable maps using this style/data must retain visible attribution for:',
  '- **OpenMapTiles** — https://openmaptiles.org/',
  '- **OpenStreetMap contributors** — https://www.openstreetmap.org/copyright',
  'OpenFreeMap credit is welcome and the public instance is the default data/style infrastructure for this fork.',
  '## Upstream style code license',
  'The OSM Liberty style JSON is originally derived from OSM Bright from Mapbox Open Styles and retains the same BSD license: https://github.com/mapbox/mapbox-gl-styles/blob/master/LICENSE.md',
  'Mapbox Open Styles are copyright (c) 2014, Mapbox, all rights reserved.',
  'Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:',
  '- Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.',
  '- Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.',
  '- Neither the name of Mapbox nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.',
  'THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.',
  '## Design/data/icon/font notes',
  'Additional attribution and licensing:',
  '- Map design derived from OSM Bright, Mapbox Open Styles, (c) 2014 Mapbox, CC BY 3.0, https://creativecommons.org/licenses/by/3.0/. Modified by OSM Liberty, OpenFreeMap and 4VELO.',
  '- OpenMapTiles schema and design, (c) MapTiler.com and OpenMapTiles contributors, CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Modified by 4VELO.',
  '- OpenStreetMap data: ODbL, https://opendatacommons.org/licenses/odbl/1-0/',
  '- Natural Earth relief shading: public domain.',
  '- Maki POI icons: CC0.',
  '- Noto Sans fonts: Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic), SIL Open Font License 1.1, https://openfontlicense.org/',
  'Canonical upstream notice:',
  'https://github.com/hyperknot/openfreemap-styles/blob/main/styles/liberty/LICENSE.md',
  'OpenFreeMap public-service terms/licensing:',
  'https://openfreemap.org/',
];
