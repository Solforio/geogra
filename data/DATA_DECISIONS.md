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
