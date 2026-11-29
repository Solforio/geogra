import { describe, expect, test } from 'vitest';
import { builtInPresets, migratePresets } from '../../src/core/presets';
import { buildQuiz } from '../../src/core/quiz/engine';
import { defaultSettings, normalizeSettings } from '../../src/core/quiz/settings';
import { getCountry } from '../../src/data';

const preset = (id: string) => builtInPresets.find((p) => p.id === id)!;

describe('built-in presets', () => {
  test('ids and name keys', () => {
    expect(builtInPresets.map((p) => [p.id, p.nameKey, p.builtIn])).toEqual([
      ['europe-capitals', 'preset.europeCapitals', true],
      ['africa-flags', 'preset.africaFlags', true],
      ['world-challenge', 'preset.worldChallenge', true],
      ['europe-map', 'preset.europeMap', true],
      ['world-shapes', 'preset.worldShapes', true],
    ]);
  });
  test('every built-in is already normalized (idempotent)', () => {
    for (const p of builtInPresets) expect(normalizeSettings(p.settings)).toEqual(p.settings);
  });
  test('europe-capitals yields 10 European capital questions', () => {
    const qs = buildQuiz({ ...preset('europe-capitals').settings, seed: 'p1' });
    expect(qs).toHaveLength(10);
    for (const q of qs) {
      expect(['capital-of', 'country-of-capital']).toContain(q.typeId);
      expect(getCountry(q.subjectId).continent).toBe('europe');
    }
  });
  test('africa-flags yields 10 African flag questions', () => {
    const qs = buildQuiz({ ...preset('africa-flags').settings, seed: 'p2' });
    expect(qs).toHaveLength(10);
    for (const q of qs) {
      expect(['flag-to-country', 'country-to-flag']).toContain(q.typeId);
      expect(getCountry(q.subjectId).continent).toBe('africa');
    }
  });
  test('europe-map is a map-click quiz of European countries', () => {
    const s = preset('europe-map').settings;
    expect(s.typeIds).toEqual(['locate-on-map']);
    expect(s.answerModes).toEqual(['map']);
    const qs = buildQuiz({ ...s, seed: 'p4' });
    expect(qs).toHaveLength(10);
    for (const q of qs) {
      expect(q.mode).toBe('map');
      expect(getCountry(q.subjectId).continent).toBe('europe');
    }
  });
  test('world-shapes is a silhouette quiz', () => {
    const s = preset('world-shapes').settings;
    expect(s.typeIds).toEqual(['shape-to-country']);
    expect(s.answerModes).toEqual(['mcq']);
    const qs = buildQuiz({ ...s, seed: 'p5' });
    expect(qs).toHaveLength(10);
    for (const q of qs) expect(getCountry(q.subjectId).hasShape).toBe(true);
  });
  test('world-challenge yields 20 questions with a per-question timer of 20 seconds', () => {
    const s = preset('world-challenge').settings;
    expect(s.timer).toEqual({ mode: 'perQuestion', seconds: 20 });
    expect(s.answerModes).toEqual(['mcq', 'typed']);
    expect(buildQuiz({ ...s, seed: 'p3' })).toHaveLength(20);
  });
});

describe('migratePresets', () => {
  test.each([
    null,
    undefined,
    'x',
    42,
    [],
    { schemaVersion: 99, presets: [] },
    { schemaVersion: 1, presets: 'oops' },
  ])('unusable input %j gives []', (raw) => {
    expect(migratePresets(raw)).toEqual([]);
  });
  test('a valid v1 payload is read; missing settings fields get defaults', () => {
    const out = migratePresets({
      schemaVersion: 1,
      presets: [{ id: 'a', name: 'Mine', settings: { count: 5 } }],
    });
    expect(out).toEqual([
      { id: 'a', name: 'Mine', builtIn: false, settings: { ...defaultSettings, count: 5 } },
    ]);
  });
  test('entries without a usable id or name are dropped', () => {
    const out = migratePresets({
      schemaVersion: 1,
      presets: [
        { id: 'a', name: 'ok', settings: {} },
        { name: 'no id', settings: {} },
        { id: 'b', settings: {} },
        'junk',
        null,
      ],
    });
    expect(out.map((p) => p.id)).toEqual(['a']);
  });
});
