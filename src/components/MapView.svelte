<script lang="ts">
  import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'd3-geo';
  import { select } from 'd3-selection';
  import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
  import 'd3-transition';
  import { onMount } from 'svelte';
  import { countries } from '../lib/world';
  import type { LatLon } from '../lib/types';

  export interface Marker {
    point: LatLon;
    color: string;
    label?: string;
    kind: 'pin' | 'target';
  }

  interface Props {
    /** Klick auf die Karte setzt einen Punkt (nur wenn interactive). */
    interactive?: boolean;
    onplace?: (p: LatLon) => void;
    markers?: Marker[];
    /** Linien vom Pin zum Ziel. */
    lines?: { from: LatLon; to: LatLon; color: string }[];
    /** Ändert sich der Schlüssel, zoomt die Karte auf alle Marker. */
    fitKey?: string | null;
    /** Ändert sich der Schlüssel, wird auf die ganze Welt zurückgezoomt. */
    resetKey?: string | null;
  }

  let { interactive = false, onplace, markers = [], lines = [], fitKey = null, resetKey = null }: Props = $props();

  const WIDTH = 1000;
  const sphere = { type: 'Sphere' } as const;
  const projection = geoNaturalEarth1().fitWidth(WIDTH, sphere);
  const path = geoPath(projection);
  const [[, y0], [, y1]] = path.bounds(sphere);
  const HEIGHT = Math.ceil(y1 - y0);
  projection.translate([projection.translate()[0], projection.translate()[1] - y0]);

  const spherePath = path(sphere) ?? '';
  const graticulePath = path(geoGraticule10()) ?? '';
  const countryPaths = countries.features.map((f) => ({ id: f.properties.id, d: path(f) ?? '' }));

  // Sichtfenster in Karten-Einheiten, passend zum Seitenverhältnis des Containers.
  let clientWidth = $state(0);
  let clientHeight = $state(0);
  const vb = $derived.by(() => {
    const aspect = clientWidth > 0 && clientHeight > 0 ? clientHeight / clientWidth : HEIGHT / WIDTH;
    let w = WIDTH;
    let h = WIDTH * aspect;
    if (h < HEIGHT) {
      h = HEIGHT;
      w = HEIGHT / aspect;
    }
    return { x: (WIDTH - w) / 2, y: (HEIGHT - h) / 2, w, h };
  });

  let svg: SVGSVGElement;
  let layer: SVGGElement;
  let transform = $state<ZoomTransform>(zoomIdentity);
  let zoomBehavior: ZoomBehavior<SVGSVGElement, unknown>;

  const project = (p: LatLon) => projection([p.lon, p.lat]) ?? [0, 0];
  const projectedMarkers = $derived(
    markers.map((m) => {
      const [x, y] = project(m.point);
      return { m, x, y };
    }),
  );

  onMount(() => {
    zoomBehavior = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 60])
      .clickDistance(8)
      .tapDistance(12)
      .on('zoom', (e) => (transform = e.transform));
    select(svg).call(zoomBehavior).on('dblclick.zoom', null);
  });

  function handleClick(e: MouseEvent) {
    if (!interactive || !onplace) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = layer.getScreenCTM();
    if (!ctm) return;
    const local = pt.matrixTransform(ctm.inverse());
    const ll = projection.invert?.([local.x, local.y]);
    if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) return;
    if (Math.abs(ll[0]) > 180 || Math.abs(ll[1]) > 90) return;
    onplace({ lon: ll[0], lat: ll[1] });
  }

  function zoomTo(points: LatLon[]) {
    if (!zoomBehavior || points.length === 0) return;
    const xy = points.map(project);
    const xs = xy.map((p) => p[0]);
    const ys = xy.map((p) => p[1]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // Oben (Frage) und unten (Ergebnis) liegen Bedienelemente über der Karte.
    const view = vb;
    const top = view.h * 0.2;
    const bottom = view.h * 0.32;
    const side = view.w * 0.1;
    const w = Math.max(maxX - minX, 1);
    const h = Math.max(maxY - minY, 1);
    const k = Math.max(1, Math.min(12, Math.min((view.w - side * 2) / w, (view.h - top - bottom) / h)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const sx = view.x + view.w / 2;
    const sy = view.y + top + (view.h - top - bottom) / 2;
    const t = zoomIdentity.translate(sx - k * cx, sy - k * cy).scale(k);
    select(svg).transition().duration(900).call(zoomBehavior.transform, t);
  }

  function resetZoom() {
    if (zoomBehavior) select(svg).transition().duration(600).call(zoomBehavior.transform, zoomIdentity);
  }

  export function zoomBy(factor: number) {
    if (zoomBehavior) select(svg).transition().duration(250).call(zoomBehavior.scaleBy, factor);
  }

  // Zoom-Grenzen an das aktuelle Sichtfenster anpassen.
  $effect(() => {
    const { x, y, w, h } = vb;
    if (!zoomBehavior) return;
    zoomBehavior
      .extent([
        [x, y],
        [x + w, y + h],
      ])
      .translateExtent([
        [Math.min(0, x), Math.min(0, y)],
        [Math.max(WIDTH, x + w), Math.max(HEIGHT, y + h)],
      ]);
    select(svg).call(zoomBehavior.translateBy, 0, 0);
  });

  $effect(() => {
    if (fitKey) zoomTo(markers.map((m) => m.point));
  });
  $effect(() => {
    if (resetKey) resetZoom();
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="wrap" bind:clientWidth bind:clientHeight>
<svg
  bind:this={svg}
  viewBox="{vb.x} {vb.y} {vb.w} {vb.h}"
  preserveAspectRatio="xMidYMid meet"
  class={{ interactive }}
  onclick={handleClick}
  role="img"
  aria-label="Weltkarte"
>
  <g bind:this={layer} transform={transform.toString()}>
    <path d={spherePath} class="ocean" />
    <path d={graticulePath} class="graticule" />
    {#each countryPaths as c (c.id)}
      <path d={c.d} class="country" />
    {/each}
    <path d={spherePath} class="outline" />
    {#each lines as l, i (i)}
      <path d={path({ type: 'LineString', coordinates: [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]] })} class="line" stroke={l.color} />
    {/each}
    {#each projectedMarkers as { m, x, y }, i (i)}
      <g transform="translate({x},{y}) scale({1 / transform.k})" class="marker">
        {#if m.kind === 'target'}
          <circle r="9" fill="#ffd23f" stroke="#1b1b1b" stroke-width="2.5" />
          <circle r="3" fill="#1b1b1b" />
        {:else}
          <path d="M0 0 C -4 -10 -12 -14 -12 -22 A 12 12 0 1 1 12 -22 C 12 -14 4 -10 0 0 Z" fill={m.color} stroke="#fff" stroke-width="2" />
          <circle cy="-22" r="4.5" fill="#fff" />
        {/if}
        {#if m.label}
          <text y={m.kind === 'target' ? 26 : 16} text-anchor="middle">{m.label}</text>
        {/if}
      </g>
    {/each}
  </g>
</svg>
</div>

<style>
  .wrap {
    width: 100%;
    height: 100%;
  }
  svg {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  svg.interactive {
    cursor: crosshair;
  }
  .ocean {
    fill: var(--ocean);
  }
  .graticule {
    fill: none;
    stroke: rgba(255, 255, 255, 0.08);
    stroke-width: 0.6;
    vector-effect: non-scaling-stroke;
  }
  .country {
    fill: var(--land);
    stroke: var(--border);
    stroke-width: 0.6;
    vector-effect: non-scaling-stroke;
    stroke-linejoin: round;
  }
  .outline {
    fill: none;
    stroke: rgba(255, 255, 255, 0.25);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .line {
    fill: none;
    stroke-width: 2.5;
    stroke-dasharray: 6 5;
    vector-effect: non-scaling-stroke;
  }
  .marker {
    pointer-events: none;
  }
  .marker text {
    font-size: 13px;
    font-weight: 700;
    fill: #fff;
    paint-order: stroke;
    stroke: rgba(0, 0, 0, 0.75);
    stroke-width: 3.5px;
  }
</style>
