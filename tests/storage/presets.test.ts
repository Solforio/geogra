// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { defaultSettings } from '../../src/core/quiz/settings';
import { deletePreset, loadSavedPresets, savePreset } from '../../src/storage/presets';

const KEY = 'geogra.presets';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('saved presets', () => {
  test('save then load round-trips name and settings', () => {
    savePreset('Europa', { ...defaultSettings, count: 15 });
    const loaded = loadSavedPresets();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe('Europa');
    expect(loaded[0].builtIn).toBe(false);
    expect(loaded[0].settings.count).toBe(15);
  });
  test('names are trimmed and an empty name is ignored', () => {
    expect(savePreset('  Mio  ', defaultSettings)[0].name).toBe('Mio');
    expect(savePreset('   ', defaultSettings)).toHaveLength(1);
    expect(loadSavedPresets()).toHaveLength(1);
  });
  test('delete removes only the given id', () => {
    savePreset('A', defaultSettings);
    const list = savePreset('B', defaultSettings);
    const after = deletePreset(list[0].id);
    expect(after.map((p) => p.name)).toEqual(['B']);
    expect(loadSavedPresets().map((p) => p.name)).toEqual(['B']);
  });
  test('ids are unique even for quick successive saves', () => {
    savePreset('A', defaultSettings);
    savePreset('B', defaultSettings);
    const ids = loadSavedPresets().map((p) => p.id);
    expect(new Set(ids).size).toBe(2);
  });
  test('corrupt JSON gives []', () => {
    localStorage.setItem(KEY, '{not json');
    expect(loadSavedPresets()).toEqual([]);
  });
  test('an unknown future schemaVersion is ignored and not overwritten by a load', () => {
    const raw = JSON.stringify({
      schemaVersion: 99,
      presets: [{ id: 'x', name: 'x', settings: {} }],
    });
    localStorage.setItem(KEY, raw);
    expect(loadSavedPresets()).toEqual([]);
    expect(localStorage.getItem(KEY)).toBe(raw);
  });
  test('blocked storage: load gives [], save and delete do not throw and return the in-memory list', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadSavedPresets()).toEqual([]);
    const saved = savePreset('A', defaultSettings);
    expect(saved.map((p) => p.name)).toEqual(['A']);
    expect(() => deletePreset(saved[0].id)).not.toThrow();
  });
});
