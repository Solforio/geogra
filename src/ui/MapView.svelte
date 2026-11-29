<script lang="ts">
  import { geoNaturalEarth1, geoPath } from 'd3-geo';
  import type { Country } from '../data/types';
  import { t } from '../i18n/locale.svelte';
  import { moveCursor, type CursorTarget, type Direction } from '../map/cursor';
  import { largestPart, mainParts, sphericalCentroid } from '../map/geometry';
  import { needsRing, nearestRing, resolvePick, ringRadius } from '../map/hit';
  import { clientToMap, fitBounds, identityView, panBy, zoomAt, type View } from '../map/view';
  import type { WorldMap } from '../map/world';

  type State = 'subject' | 'correct' | 'wrong';
  let {
    world,
    pool,
    highlights = {},
    onpick,
    focusId = null,
    interactive = true,
  }: {
    world: WorldMap;
    pool: readonly Country[];
    highlights?: Record<string, State>;
    onpick?: (id: string) => void;
    focusId?: string | null;
    interactive?: boolean;
  } = $props();

  const W = 800;
  const H = 420;
  const size = { w: W, h: H };
  const DRAG_THRESHOLD = 5;
  /** Share of a ring radius that wins over the large country underneath. */
  const RING_CORE = 0.5;
  const uid = Math.random().toString(36).slice(2, 8); // DOM ids only (not quiz logic)

  const projection = geoNaturalEarth1().fitExtent(
    [
      [4, 4],
      [W - 4, H - 4],
    ],
    { type: 'Sphere' },
  );
  const path = geoPath(projection);

  interface Info {
    d: string;
    area: number;
    cx: number;
    cy: number;
    bounds: [[number, number], [number, number]];
  }
  const infos = $derived.by(() => {
    const out: Record<string, Info> = {};
    for (const [id, f] of world.countries) {
      // Spherical centroid and bounds of the main parts: a flat average is wrong across the antimeridian
      // (Kiribati) and far-flung islands would stretch the bounds (New Zealand, Fiji).
      const main = mainParts(f);
      const c = projection(sphericalCentroid(main));
      let bounds = path.bounds(main);
      if (bounds[1][0] - bounds[0][0] > 0.6 * W) bounds = path.bounds(largestPart(main));
      out[id] = {
        d: path(f) ?? '',
        area: path.area(f),
        cx: c ? c[0] : NaN,
        cy: c ? c[1] : NaN,
        bounds,
      };
    }
    return out;
  });
  const neutralPaths = $derived(world.neutral.map((f) => path(f) ?? ''));

  /** Position and projected size of every entity of the pool (entities without a polygon use their coordinates). */
  const spots = $derived(
    pool.flatMap((c) => {
      const info = infos[c.id];
      if (info && Number.isFinite(info.cx))
        return [{ id: c.id, x: info.cx, y: info.cy, area: info.area, ring: needsRing(c) }];
      const p = projection([c.latlng[1], c.latlng[0]]);
      return p ? [{ id: c.id, x: p[0], y: p[1], area: 0, ring: needsRing(c) }] : [];
    }),
  );

  let view = $state<View>(identityView);
  const rings = $derived(
    spots
      .filter((s) => s.ring) // only genuine micro-states: mid-size countries must stay clickable all over
      .map((s) => ({ id: s.id, x: s.x, y: s.y, r: ringRadius(s.area, view.k, pxScale) }))
      .filter((r) => r.r > 0),
  );
  const ringIds = $derived(new Set(rings.map((r) => r.id)));

  let cursor = $state<string | null>(null);
  let moves = $state(0);
  let wrapperEl: HTMLDivElement | undefined = $state();
  let svgEl: SVGSVGElement | undefined = $state();

  // Rendered size over viewBox size, so rings are about 8 real pixels on any device.
  let pxScale = $state(1);
  $effect(() => {
    const el = svgEl;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      pxScale = w > 0 ? w / W : 1;
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  });

  const fmt = (n: number) => String(Math.round(n * 1000) / 1000 + 0);
  const transform = $derived(`translate(${fmt(view.x)} ${fmt(view.y)}) scale(${fmt(view.k)})`);

  function svgPoint(cx: number, cy: number): [number, number] {
    const rect = svgEl!.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0
      ? [((cx - rect.left) * W) / rect.width, ((cy - rect.top) * H) / rect.height]
      : [cx - rect.left, cy - rect.top];
  }
  const scaleDelta = (dx: number, dy: number): [number, number] => {
    const rect = svgEl!.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0
      ? [(dx * W) / rect.width, (dy * H) / rect.height]
      : [dx, dy];
  };

  /** The answer for a click: the ring with the nearest centroid if the pointer is inside rings, else the country under it. */
  function pickAt(e: MouseEvent): string | null {
    const point = clientToMap(view, svgEl!.getBoundingClientRect(), size, e.clientX, e.clientY);
    const underId =
      (e.target as Element | null)
        ?.closest?.('[data-country-id]')
        ?.getAttribute('data-country-id') ?? null;
    // Over a country without a ring only the inner half of a micro-state ring counts: clicking Italy
    // near San Marino must not become San Marino. Over the sea or another ringed entity the full ring counts.
    const bigUnder = underId !== null && !ringIds.has(underId);
    const candidates = bigUnder ? rings.map((r) => ({ ...r, r: r.r * RING_CORE })) : rings;
    const id = nearestRing(point, candidates) ?? underId;
    return id ? resolvePick(id, pool) : null;
  }

  // ----- pointer: click, drag to pan, two-pointer pinch -----
  let pointers: { id: number; x: number; y: number }[] = [];
  let dragStart: { x: number; y: number } | null = null;
  let dragging = false;
  let suppressClick = false;

  function onpointerdown(e: PointerEvent) {
    if (!interactive) return;
    pointers = [
      ...pointers.filter((q) => q.id !== e.pointerId),
      { id: e.pointerId, x: e.clientX, y: e.clientY },
    ];
    if (pointers.length === 1) {
      dragStart = { x: e.clientX, y: e.clientY };
      dragging = false;
      suppressClick = false;
    } else {
      dragging = true;
    }
  }
  function onpointermove(e: PointerEvent) {
    const prev = pointers.find((q) => q.id === e.pointerId);
    if (!prev || !interactive) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (pointers.length === 1) {
      if (
        !dragging &&
        dragStart &&
        Math.hypot(cur.x - dragStart.x, cur.y - dragStart.y) > DRAG_THRESHOLD
      ) {
        dragging = true;
        try {
          svgEl?.setPointerCapture?.(e.pointerId); // only once it is a drag, so plain clicks keep their target
        } catch {
          /* not supported */
        }
      }
      if (dragging) {
        const [dx, dy] = scaleDelta(cur.x - prev.x, cur.y - prev.y);
        view = panBy(view, dx, dy, size);
      }
    } else if (pointers.length === 2) {
      const other = pointers.find((q) => q.id !== e.pointerId)!;
      const before = Math.hypot(prev.x - other.x, prev.y - other.y);
      const after = Math.hypot(cur.x - other.x, cur.y - other.y);
      if (before > 0 && after > 0) {
        const [mx, my] = svgPoint((cur.x + other.x) / 2, (cur.y + other.y) / 2);
        view = zoomAt(view, after / before, mx, my, size);
      }
    }
    pointers = pointers.map((q) => (q.id === e.pointerId ? { id: q.id, ...cur } : q));
  }
  function onpointerup(e: PointerEvent) {
    pointers = pointers.filter((q) => q.id !== e.pointerId);
    if (dragging) suppressClick = true;
    if (pointers.length === 0) {
      dragging = false;
      dragStart = null;
    }
  }
  function onclick(e: MouseEvent) {
    if (suppressClick) {
      suppressClick = false;
      return; // the end of a drag or pinch is never an answer
    }
    if (!interactive) return;
    const id = pickAt(e);
    if (id) onpick?.(id);
  }

  // ----- wheel (needs a non-passive listener to prevent page scroll) -----
  $effect(() => {
    const el = wrapperEl;
    if (!el || !interactive) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      const [px, py] = svgPoint(e.clientX, e.clientY);
      view = zoomAt(view, Math.exp(-e.deltaY * 0.002), px, py, size);
    };
    el.addEventListener('wheel', handler, { passive: false });
    return () => el.removeEventListener('wheel', handler);
  });

  // ----- keyboard -----
  const cursorTargets = $derived<CursorTarget[]>(spots.map((s) => ({ id: s.id, x: s.x, y: s.y })));
  const DIRS: Record<string, Direction> = {
    ArrowRight: 'right',
    ArrowLeft: 'left',
    ArrowUp: 'up',
    ArrowDown: 'down',
  };
  const zoomCenter = (factor: number) => (view = zoomAt(view, factor, W / 2, H / 2, size));

  function ensureCursorVisible() {
    const spot = spots.find((s) => s.id === cursor);
    if (!spot) return;
    const sx = view.x + view.k * spot.x;
    const sy = view.y + view.k * spot.y;
    if (sx < 10 || sx > W - 10 || sy < 10 || sy > H - 10) {
      view = panBy(view, W / 2 - sx, H / 2 - sy, size);
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (!interactive) return;
    const dir = DIRS[e.key];
    if (dir) {
      e.preventDefault();
      if (e.shiftKey) {
        const step = 40;
        const dx = dir === 'right' ? -step : dir === 'left' ? step : 0;
        const dy = dir === 'down' ? -step : dir === 'up' ? step : 0;
        view = panBy(view, dx, dy, size);
      } else {
        cursor = moveCursor(cursor, dir, cursorTargets, {
          x: (W / 2 - view.x) / view.k,
          y: (H / 2 - view.y) / view.k,
        });
        moves += 1;
        ensureCursorVisible();
      }
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomCenter(1.5);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomCenter(1 / 1.5);
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor) {
      e.preventDefault();
      onpick?.(resolvePick(cursor, pool));
    } else if (e.key === 'Escape') {
      cursor = null;
    }
  }

  // ----- initial view: a regional pool opens zoomed on its region, a world-wide one shows everything -----
  const poolKey = $derived(pool.map((c) => c.id).join(','));
  $effect(() => {
    void poolKey; // only a different pool resets the view (never pan or zoom by the player)
    if (focusId || spots.length === 0) return;
    const xs = spots.map((p) => p.x);
    const ys = spots.map((p) => p.y);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    if (x1 - x0 > 0.6 * W && y1 - y0 > 0.6 * H) {
      view = identityView;
      return;
    }
    const mx = 0.04 * W;
    const my = 0.04 * H;
    view = fitBounds(
      [
        [x0 - mx, y0 - my],
        [x1 + mx, y1 + my],
      ],
      size,
      16,
      { min: 1, max: 12 },
    );
  });

  // ----- show an entity (feedback) -----
  $effect(() => {
    const id = focusId;
    if (!id) return;
    const info = infos[id];
    if (info && info.bounds.flat().every(Number.isFinite)) {
      view = fitBounds(info.bounds, size, 40, { min: 1, max: 12 });
      return;
    }
    const spot = spots.find((s) => s.id === id);
    if (spot) {
      view = fitBounds(
        [
          [spot.x - 6, spot.y - 6],
          [spot.x + 6, spot.y + 6],
        ],
        size,
        40,
        { min: 1, max: 8 },
      );
    }
  });
</script>

<div class="map-wrap">
  {#if interactive}
    <div class="map-toolbar">
      <button type="button" onclick={() => zoomCenter(1.5)}>{t('map.zoomIn')}</button>
      <button type="button" onclick={() => zoomCenter(1 / 1.5)}>{t('map.zoomOut')}</button>
      <button type="button" onclick={() => (view = identityView)}>{t('map.reset')}</button>
    </div>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="map"
    class:interactive
    role={interactive ? 'application' : 'img'}
    aria-label={t('map.label')}
    aria-describedby={interactive ? `map-help-${uid}` : undefined}
    tabindex={interactive ? 0 : -1}
    bind:this={wrapperEl}
    {onkeydown}
    {onclick}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
  >
    <svg viewBox="0 0 {W} {H}" bind:this={svgEl} role="presentation">
      <defs>
        <pattern
          id="hatch-{uid}"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="6" class="hatch-line" />
        </pattern>
      </defs>
      <rect class="sea" width={W} height={H} />
      <g class="view" {transform}>
        {#each Object.entries(infos) as [id, info] (id)}
          <path
            class="country"
            class:subject={highlights[id] === 'subject'}
            data-country-id={id}
            data-state={highlights[id]}
            data-cursor={cursor === id && !ringIds.has(id) ? '' : undefined}
            d={info.d}
          />
        {/each}
        {#each neutralPaths as d, i (i)}
          <path class="neutral" fill="url(#hatch-{uid})" {d} />
        {/each}
        {#each rings as r (r.id)}
          <circle
            class="ring"
            data-hit-id={r.id}
            data-state={highlights[r.id]}
            data-cursor={cursor === r.id ? '' : undefined}
            cx={r.x}
            cy={r.y}
            r={r.r}
          />
        {/each}
      </g>
    </svg>
  </div>
  {#if interactive}
    <p id="map-help-{uid}" class="map-help">{t('map.instructions')}</p>
  {/if}
  <!-- Announces only that a region is selected, never its name (that would give the answer away). -->
  <div class="sr-only" aria-live="polite">
    {cursor ? t('map.regionSelected') : ''}{moves % 2 ? '​' : ''}
  </div>
</div>
