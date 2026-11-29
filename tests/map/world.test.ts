import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  isWorldMapLoaded,
  loadWorldMap,
  resetWorldMapForTests,
  setWorldMapLoader,
} from '../../src/map/world';

const topology = {
  type: 'Topology',
  objects: {
    countries: {
      type: 'GeometryCollection',
      geometries: [
        { type: 'Polygon', id: 'ITA', arcs: [[0]] },
        { type: 'Polygon', id: 'FRA', arcs: [[1]] },
      ],
    },
    neutral: {
      type: 'GeometryCollection',
      geometries: [{ type: 'Polygon', id: 'SAH', arcs: [[2]] }],
    },
  },
  arcs: [
    [
      [10, 40],
      [10, 46],
      [14, 46],
      [14, 40],
      [10, 40],
    ],
    [
      [-2, 43],
      [-2, 49],
      [6, 49],
      [6, 43],
      [-2, 43],
    ],
    [
      [-17, 21],
      [-17, 27],
      [-9, 27],
      [-9, 21],
      [-17, 21],
    ],
  ],
};
const ok = () => new Response(JSON.stringify(topology), { status: 200 });

beforeEach(() => {
  resetWorldMapForTests();
  setWorldMapLoader(null);
});
afterEach(() => vi.unstubAllGlobals());

describe('loadWorldMap', () => {
  test('fetches the topology from the map folder and parses countries and neutral areas', async () => {
    const fetchMock = vi.fn(async (url: unknown) => (String(url) ? ok() : ok()));
    vi.stubGlobal('fetch', fetchMock);
    const world = await loadWorldMap();
    expect([...world.countries.keys()].sort()).toEqual(['FRA', 'ITA']);
    expect(world.neutral.map((f) => f.properties.id)).toEqual(['SAH']);
    expect(String(fetchMock.mock.calls[0][0])).toContain('map/world-50m.topo.json');
    expect(isWorldMapLoaded()).toBe(true);
  });
  test('a second call does not fetch again, and concurrent calls share one request', async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal('fetch', fetchMock);
    await Promise.all([loadWorldMap(), loadWorldMap()]);
    await loadWorldMap();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  test('a failure rejects and is not cached: the next call retries', async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async () => ok());
    vi.stubGlobal('fetch', fetchMock);
    await expect(loadWorldMap()).rejects.toThrow('offline');
    expect(isWorldMapLoaded()).toBe(false);
    const world = await loadWorldMap();
    expect(world.countries.has('ITA')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  test('an HTTP error rejects with a readable message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('nope', { status: 404 })),
    );
    await expect(loadWorldMap()).rejects.toThrow(/404/);
  });
  test('a request that never answers is aborted after 20 seconds and can be retried', async () => {
    vi.useFakeTimers();
    try {
      const hang = vi.fn(
        (_url: unknown, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError')),
            );
          }),
      );
      vi.stubGlobal('fetch', hang);
      const failing = loadWorldMap();
      const assertion = expect(failing).rejects.toThrow(/timed out/i);
      await vi.advanceTimersByTimeAsync(20_000);
      await assertion;
      expect(isWorldMapLoaded()).toBe(false);
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ok()),
      );
      const world = await loadWorldMap();
      expect(world.countries.has('ITA')).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
  test('a custom loader replaces the network (tests)', async () => {
    const custom = { countries: new Map(), neutral: [] };
    setWorldMapLoader(async () => custom);
    expect(await loadWorldMap()).toBe(custom);
  });
});
