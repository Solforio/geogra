# Data decisions

All of these are editable in `data/overrides/` (never edit `src/data/world.json` by hand); then run `npm run data:build`.

## Scope (M1)

197 entries: 193 UN member states + Vatican City (`VAT`, observer) + State of Palestine (`PSE`, observer)
+ Taiwan (`TWN`, `partially_recognized`) + Kosovo (`XKX`, `partially_recognized`).
mledoze flags the Vatican as a UN member; we override it to `observer`. Kosovo is `UNK` in mledoze and is remapped to `XKX`.
Dependencies (Guam, Puerto Rico, Aruba, …) and de-facto entities (Western Sahara, Somaliland, Northern Cyprus) are
not in the M1 dataset; the include-dependencies toggle arrives in M2. Antarctica is excluded.

## Continents

Six continents (Antarctica excluded). Americas are split by subregion (South America vs. the rest = North America,
including Central America and the Caribbean). Transcontinental states: Russia, Cyprus -> Europe;
Turkey, Kazakhstan, Azerbaijan, Georgia, Armenia -> Asia; Egypt -> Africa.

## Difficulty

1 (easiest) to 5, from the rank of the Wikidata sitelink count across the 197 entries (quintiles). Can be overridden per country.

## Primary capitals (editable calls)

Multi-capital countries (first = primary, used in questions): Bolivia (Sucre, La Paz), Sri Lanka (Colombo, Sri Jayawardenepura Kotte),
South Africa (Pretoria, Cape Town, Bloemfontein), Benin (Porto-Novo, Cotonou), Malaysia (Kuala Lumpur, Putrajaya),
Eswatini (Mbabane, Lobamba), Yemen (Sanaa, Aden), Palestine (Ramallah, East Jerusalem). Israel: Jerusalem.
Nauru has no de jure capital: Yaren is used. Norway and Monaco capitals are set by override (missing/odd source labels).
Presenting a capital for contested cases is a presentation choice, not a political statement.

## Italian names

Taken from mledoze translations, with overrides where the source form is non-standard (e.g. Sudafrica, Sudan del Sud, Eswatini, Monaco).

## Flag assets

`public/flags/` = 197 SVGs, about 1.6 MB uncompressed (measured at M1). Needed for the M7 precache vs. runtime-cache decision.

## Dependencies (M2)

45 dependencies are in the dataset (status `dependency`, `sovereignId` set), whitelisted with their sovereign in
`data/overrides/dependencies.json`. They are only used when the quiz filter says "include dependencies".
Excluded: Antarctica and uninhabited or sub-Antarctic territories (ATA, BVT, HMD, SGS, UMI, ATF, IOT) and
Western Sahara (ESH, disputed: it will join the "de facto" group later). Hong Kong and Macao have the capital set by
override (the source lists none). `data/sources/wikidata-dependencies.json` is a separate snapshot
(`npm run data:fetch:deps`), so the 197 sovereign entries are unaffected. Difficulty is ranked separately inside the
dependency group. mledoze reports area -1 for unknown (Svalbard): stored as 0.

## Look-alike flags (`flagKey`)

`flagKey` is a hash of the *rendered* flag (coarse color grid), not of the SVG source, because several SVGs differ in
source but are visually identical. Groups found: France with BLM, GLP, GUF, MAF, MYT, REU, SPM, WLF; United Kingdom
with SHN; Netherlands with BES; Norway with SJM. Rule (`isFlagUnique` in `src/data/index.ts`): a dependency that
shares its look with any entity is excluded from flag questions; a sovereign entity is compared only with other
sovereign entities (no sovereign pair collides), so France, the UK, the Netherlands and Norway keep their flag
questions. Near-identical pairs that differ in a few pixels (e.g. Chad/Romania) are not detected: that is the
"similar flags" feature planned for later.

Flag assets: 242 SVGs after M2 (size measured with `du`, see the commit message of the M2 data task).

### Manual look-alike groups

`data/overrides/lookalike-flags.json` lists flags that look identical but fall on opposite sides of a color
quantization bucket in the automatic key: Monaco and Indonesia (the same red-over-white halves). Members share one
`flagKey`, so both are excluded from flag questions (sovereign pairs that look alike are ambiguous) and never offered
together. Other near-identical pairs (e.g. Chad/Romania) are still undetected: the "similar flags" feature (M7).

## Borders and coordinates (M3)

`borders` comes from mledoze `borders` as the union of both directions, restricted to dataset entries (so edges to
Western Sahara are dropped) and minus the bogus edge LKA-IND (`data/overrides/borders.json`). Result: symmetric lists,
islands have none; dependencies keep their land borders (GIB-ESP, GUF-BRA/SUR, HKG/MAC-CHN, MAF-SXM). Questions only
use neighbors that are in the current pool. `latlng` is [lat, lng] from mledoze. Svalbard has an explicit area override
(62422 km2) because the source reports it as unknown.

## World map (M3)

Source: Natural Earth 50m *map units*, joined to our ids by `ISO_A3_EH`. Units sharing an id are dissolved
(England/Scotland/Wales/N. Ireland -> GBR; Madeira and Azores -> PRT; Zanzibar -> TZA; Gaza + West Bank -> PSE;
Vojvodina -> SRB; Republika Srpska + Federation -> BIH; the Belgian regions; Antigua + Barbuda; Bougainville -> PNG).
Kosovo has no ISO code in the source: unit `KOS` -> `XKX`.

- **Somaliland and Northern Cyprus** are part of Somalia and Cyprus (UN-based scope): units `SOL` and `CYN` are dissolved
  into `SOM` and `CYP`, so silhouettes are complete and clicks count.
- **Western Sahara** (`SAH`) is the only neutral area: drawn with a hatch, not an answer, attributed to no country.
- **Crimea** follows the internationally recognized borders (user decision): the Russian polygons that contain Crimea
  or Sevastopol are moved to Ukraine (`moveCrimea` in `scripts/data/map-ids.ts`; the source already has them as separate
  polygons, so the split follows its own border). A test pins that lon 34.1, lat 45.0 lies in Ukraine.
- **Excluded units:** Jan Mayen (`NJM`, part of our Svalbard unit), Ashmore and Cartier (`ATC`), Siachen (`KAS`), Antarctica
  and uninhabited territories (`ATA`, `SGS`, `IOT`, `ATF`, `HMD`).
- **Gibraltar** has no polygon at 50m: `hasShape` is false; it can still be answered on the map through its ring marker.
- **Simplification:** polygons are exploded so that `keep-shapes` protects every island, simplified with Visvalingam
  keeping 35 % of the vertices, quantized at 1e5 and re-assembled per country. Result: 241 geometries, 111,907 bytes
  gzipped (budget pinned in `tests/data/map.test.ts` at 125,000). Natural Earth's own subregions and tiny islands are kept
  (Kiribati 19 polygons, Indonesia 133).
