# Data sources and licenses

| Data | Source | License | Notes |
| --- | --- | --- | --- |
| Country names (en/it), ISO codes, regions, areas, fallback capitals | [mledoze/countries](https://github.com/mledoze/countries) | ODbL 1.0 (confirmed from the repo `LICENSE`) | Snapshot in `data/sources/mledoze-countries.json`. Attribution required; derived database (`src/data/world.json`) is shared under the same terms. |
| Capitals (it/en), population, sitelink counts (difficulty) | [Wikidata](https://www.wikidata.org) via SPARQL | CC0 1.0 | Snapshot in `data/sources/wikidata-countries.json` (normalized rows). |
| Flags (SVG, 4x3) | [flag-icons](https://github.com/lipis/flag-icons) | MIT | Copied to `public/flags/{id}.svg` by `npm run data:build`. |
| Country boundaries | Natural Earth | Public domain | Not used yet (arrives in milestone M3). |

Attribution (also to be shown on an in-app Credits page): country data © mledoze/countries contributors (ODbL),
Wikidata (CC0), flags © flag-icons contributors (MIT).

## Map data (M3)

| Data | Source | License | Notes |
| --- | --- | --- | --- |
| Country boundaries | [Natural Earth](https://www.naturalearthdata.com) 1:50m `admin_0_map_units` (via nvkelso/natural-earth-vector) | Public domain | Snapshot `data/sources/ne_50m_admin_0_map_units.geojson`; `npm run data:fetch:map` refreshes it by hand. Output: `public/map/world-50m.topo.json`. |
