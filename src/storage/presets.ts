import { migratePresets, type Preset } from '../core/presets';
import { normalizeSettings, type QuizSettings } from '../core/quiz/settings';

const KEY = 'geogra.presets';

/** Saved presets from localStorage; never throws (blocked/corrupt/unknown-version storage gives []). */
export function loadSavedPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw === null ? [] : migratePresets(JSON.parse(raw));
  } catch {
    return [];
  }
}

function persist(presets: Preset[]): void {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schemaVersion: 1,
        presets: presets.map((p) => ({ id: p.id, name: p.name, settings: p.settings })),
      }),
    );
  } catch {
    /* storage blocked: the list stays in memory only */
  }
}

let counter = 0;
function newId(existing: Preset[]): string {
  let id: string;
  do {
    id = `user-${Date.now().toString(36)}-${(counter++).toString(36)}`;
  } while (existing.some((p) => p.id === id));
  return id;
}

/** Adds a preset (name trimmed; empty names are ignored) and returns the new saved list. */
export function savePreset(name: string, settings: QuizSettings): Preset[] {
  const current = loadSavedPresets();
  const trimmed = name.trim();
  if (!trimmed) return current;
  const next = [
    ...current,
    { id: newId(current), name: trimmed, builtIn: false, settings: normalizeSettings(settings) },
  ];
  persist(next);
  return next;
}

export function deletePreset(id: string): Preset[] {
  const next = loadSavedPresets().filter((p) => p.id !== id);
  persist(next);
  return next;
}
