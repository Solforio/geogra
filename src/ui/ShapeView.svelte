<script lang="ts">
  import { geoPath } from 'd3-geo';
  import { mainParts, silhouetteProjection } from '../map/geometry';
  import type { WorldMap } from '../map/world';

  /** A country silhouette: never shows a name; `label` is the text alternative (it must not reveal the country). */
  let {
    world,
    id,
    label,
    size = 240,
  }: { world: WorldMap; id: string; label: string; size?: number } = $props();

  const d = $derived.by(() => {
    const feature = world.countries.get(id);
    if (!feature) return '';
    const main = mainParts(feature);
    return geoPath(silhouetteProjection(main, size))(main) ?? '';
  });
</script>

<svg class="shape" viewBox="0 0 {size} {size}" role="img" aria-label={label}>
  <path {d} />
</svg>
