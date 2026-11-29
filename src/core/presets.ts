import { defaultFilter } from './quiz/filter';
import { defaultSettings, normalizeSettings, type QuizSettings } from './quiz/settings';

export interface Preset {
  id: string;
  builtIn: boolean;
  /** i18n key (built-in presets). */
  nameKey?: string;
  /** User-chosen name (saved presets). */
  name?: string;
  settings: QuizSettings;
}

export const builtInPresets: Preset[] = [
  {
    id: 'europe-capitals',
    builtIn: true,
    nameKey: 'preset.europeCapitals',
    settings: {
      ...defaultSettings,
      typeIds: ['capital-of', 'country-of-capital'],
      filter: { ...defaultFilter, continents: ['europe'] },
      count: 10,
    },
  },
  {
    id: 'africa-flags',
    builtIn: true,
    nameKey: 'preset.africaFlags',
    settings: {
      ...defaultSettings,
      typeIds: ['flag-to-country', 'country-to-flag'],
      filter: { ...defaultFilter, continents: ['africa'] },
      count: 10,
    },
  },
  {
    id: 'world-challenge',
    builtIn: true,
    nameKey: 'preset.worldChallenge',
    settings: {
      ...defaultSettings,
      answerModes: ['mcq', 'typed'],
      count: 20,
      timer: { mode: 'perQuestion', seconds: 20 },
    },
  },
  {
    id: 'europe-map',
    builtIn: true,
    nameKey: 'preset.europeMap',
    settings: {
      ...defaultSettings,
      typeIds: ['locate-on-map'],
      answerModes: ['map'],
      filter: { ...defaultFilter, continents: ['europe'] },
      count: 10,
    },
  },
  {
    id: 'world-shapes',
    builtIn: true,
    nameKey: 'preset.worldShapes',
    settings: {
      ...defaultSettings,
      typeIds: ['shape-to-country'],
      answerModes: ['mcq'],
      count: 10,
    },
  },
];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/**
 * Pure reader for the stored payload `{ schemaVersion: 1, presets: [{ id, name, settings }] }`.
 * Anything else (corrupt, unknown version) gives []; invalid entries are dropped; settings missing
 * fields (e.g. written before a field existed) get defaults.
 */
export function migratePresets(raw: unknown): Preset[] {
  if (!isObject(raw) || raw.schemaVersion !== 1 || !Array.isArray(raw.presets)) return [];
  const out: Preset[] = [];
  for (const entry of raw.presets) {
    if (!isObject(entry)) continue;
    if (typeof entry.id !== 'string' || !entry.id) continue;
    if (typeof entry.name !== 'string' || !entry.name.trim()) continue;
    out.push({
      id: entry.id,
      name: entry.name,
      builtIn: false,
      settings: normalizeSettings(entry.settings),
    });
  }
  return out;
}
