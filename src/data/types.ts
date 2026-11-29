export type Locale = 'it' | 'en';
export type LocalizedName = Record<Locale, string>;
export type Continent =
  'africa' | 'asia' | 'europe' | 'north-america' | 'south-america' | 'oceania';
export type Status = 'un_member' | 'observer' | 'partially_recognized' | 'dependency' | 'de_facto';

export interface Capital {
  names: LocalizedName;
  primary: boolean;
}

export interface Country {
  /** ISO 3166-1 alpha-3 (Kosovo: XKX). Stable forever. */
  id: string;
  iso2: string;
  status: Status;
  continent: Continent;
  region: string;
  subregion: string;
  names: LocalizedName;
  capitals: Capital[];
  aliases: Record<Locale, string[]>;
  population: number;
  area: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  /** Set iff status === 'dependency': id of the sovereign state. */
  sovereignId?: string;
  /** Visual identity of the flag (rendered-image hash); equal keys = indistinguishable flags. */
  flagKey: string;
  /** True when the world topology has a polygon for this entity (false e.g. for Gibraltar at 50m). */
  hasShape: boolean;
  /** Ids of bordering entries (sorted, symmetric). Islands have none. */
  borders: string[];
  /** [latitude, longitude] of the country (source: mledoze). */
  latlng: [number, number];
}

export interface Dataset {
  version: string;
  countries: Country[];
}
