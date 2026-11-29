import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';

export type CountryFeature = Feature<Polygon | MultiPolygon, { id: string }>;

export interface WorldMap {
  /** One feature per entity with a polygon, keyed by our country id. */
  countries: Map<string, CountryFeature>;
  /** Areas that are drawn but never an answer (Western Sahara). */
  neutral: CountryFeature[];
}

/** Turns the generated TopoJSON into GeoJSON features keyed by id. */
export function parseTopology(topo: Topology): WorldMap {
  const toFeatures = (object: GeometryCollection | undefined): CountryFeature[] => {
    if (!object) return [];
    const collection = feature(topo, object) as unknown as FeatureCollection<
      Polygon | MultiPolygon
    >;
    return collection.features
      .filter((f) => f.geometry)
      .map((f) => ({
        type: 'Feature' as const,
        id: String(f.id),
        properties: { id: String(f.id) },
        geometry: f.geometry,
      }));
  };
  const countries = new Map<string, CountryFeature>();
  for (const f of toFeatures(topo.objects.countries as GeometryCollection)) {
    countries.set(f.properties.id, f);
  }
  return { countries, neutral: toFeatures(topo.objects.neutral as GeometryCollection | undefined) };
}

async function fetchWorldMap(): Promise<WorldMap> {
  const res = await fetch(`${import.meta.env.BASE_URL}map/world-50m.topo.json`);
  if (!res.ok) throw new Error(`Could not load the map (HTTP ${res.status})`);
  return parseTopology((await res.json()) as Topology);
}

let loaded: WorldMap | null = null;
let inflight: Promise<WorldMap> | null = null;
let loaderOverride: (() => Promise<WorldMap>) | null = null;

/**
 * Loads the world topology once (the file is fetched only when a quiz or card needs it).
 * Concurrent calls share one request; a failure is not cached, so the next call retries.
 */
export function loadWorldMap(): Promise<WorldMap> {
  if (loaded) return Promise.resolve(loaded);
  if (!inflight) {
    inflight = (loaderOverride ? loaderOverride() : fetchWorldMap())
      .then((world) => {
        loaded = world;
        return world;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function isWorldMapLoaded(): boolean {
  return loaded !== null;
}

/** Tests only: replace the network loader (null restores it) and drop any cached map. */
export function setWorldMapLoader(loader: (() => Promise<WorldMap>) | null): void {
  loaderOverride = loader;
  resetWorldMapForTests();
}

export function resetWorldMapForTests(): void {
  loaded = null;
  inflight = null;
}
