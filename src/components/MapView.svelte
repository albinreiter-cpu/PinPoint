<script lang="ts">
  import { geoAlbersUsa, geoNaturalEarth1, geoPath, geoGraticule10, type GeoProjection } from 'd3-geo';
  import { select } from 'd3-selection';
  import { zoom as d3zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
  import 'd3-transition';
  import { onMount } from 'svelte';
  import type { MultiPoint } from 'geojson';
  import { getLayer } from '../lib/areas';
  import { pickArea, type AreaHit } from '../lib/training';
  import type { AreaLayer, LatLon, MapView } from '../lib/types';

  export interface Marker {
    point: LatLon;
    color: string;
    label?: string;
    kind: 'pin' | 'target' | 'label';
    /** Anfangsbuchstabe im Pin, wenn viele Spieler auf der Karte sind. */
    initial?: string;
  }

  interface Props {
    view: MapView;
    showBorders?: boolean;
    /** Klick auf die Karte setzt einen Punkt (nur wenn interactive). */
    interactive?: boolean;
    onplace?: (p: LatLon) => void;
    /** Klick auf die Karte wählt das Gebiet an dieser Stelle aus (Training); null = keines getroffen. */
    onpick?: (hit: AreaHit | null, point: LatLon) => void;
    /** Gesuchtes Gebiet: sehr kleine lassen sich dann leichter treffen. */
    prefer?: string;
    /** Bereits gefundene Gebiete (grün). */
    filled?: string[];
    /** Pins und Beschriftung in echten Pixeln statt in Karten-Einheiten, damit sie am schmalen Handy lesbar sind. */
    pixelMarkers?: boolean;
    markers?: Marker[];
    /** Linien vom Pin zum Ziel. */
    lines?: { from: LatLon; to: LatLon; color: string }[];
    /** Hervorgehobenes Gebiet (Auflösung bei Ländern/Bundesstaaten). */
    highlight?: { layer: AreaLayer; id: string } | null;
    /** Ändert sich der Schlüssel, zoomt die Karte auf alle Marker. */
    fitKey?: string | null;
    /** Ändert sich der Schlüssel, wird auf die Ausgangsansicht zurückgezoomt. */
    resetKey?: string | null;
    /** Vorübergehender Mittelmeridian (nur Weltkarte), z. B. damit Pin und Ziel über die Datumsgrenze zusammen sichtbar sind. */
    centerLon?: number | null;
    /** Anteil der Höhe, den die Auflösung unten verdeckt. */
    bottomShare?: number;
  }

  let {
    view,
    showBorders = true,
    interactive = false,
    onplace,
    onpick,
    prefer,
    filled = [],
    pixelMarkers = false,
    markers = [],
    lines = [],
    highlight = null,
    fitKey = null,
    resetKey = null,
    centerLon = null,
    bottomShare = 0.32,
  }: Props = $props();

  const WIDTH = 1000;
  const sphere = { type: 'Sphere' } as const;

  // Projektion einmal pro Karte aufbauen (Region ändert sich während eines Spiels nicht).
  function setup(v: MapView, center: number | null) {
    const layer = getLayer(v.layer);
    let projection: GeoProjection;
    let fitObject: Parameters<GeoProjection['fitWidth']>[1];
    if (v.projection === 'albersUsa') {
      projection = geoAlbersUsa() as unknown as GeoProjection;
      fitObject = { type: 'FeatureCollection', features: layer.features };
    } else {
      const rotate = center !== null && !v.bounds ? -center : (v.rotate ?? 0);
      projection = geoNaturalEarth1().rotate([rotate, 0]);
      if (v.bounds) {
        const [[w, s], [e0, n]] = v.bounds;
        const e = e0 < w ? e0 + 360 : e0;
        const coordinates: [number, number][] = [];
        for (let i = 0; i <= 12; i++)
          for (let j = 0; j <= 12; j++) coordinates.push([w + ((e - w) * i) / 12, s + ((n - s) * j) / 12]);
        fitObject = { type: 'MultiPoint', coordinates } satisfies MultiPoint;
      } else {
        fitObject = sphere;
      }
    }
    projection.fitWidth(WIDTH, fitObject);
    const path = geoPath(projection);
    const [[, y0], [, y1]] = path.bounds(fitObject);
    const height = Math.ceil(y1 - y0);
    const [tx, ty] = projection.translate();
    projection.translate([tx, ty - y0]);
    const isWorld = v.projection === 'naturalEarth' && !v.bounds;
    return {
      projection,
      path,
      height,
      isWorld,
      spherePath: v.projection === 'naturalEarth' ? (path(sphere) ?? '') : '',
      graticulePath: v.projection === 'naturalEarth' ? (path(geoGraticule10()) ?? '') : '',
      areaPaths: layer.features.map((f) => ({ id: f.properties.id, d: path(f) ?? '' })),
      borderPath: path(layer.borders) ?? '',
      coastPath: path(layer.coast) ?? '',
    };
  }

  const map = $derived(setup(view, centerLon));
  const projection = $derived(map.projection);
  const path = $derived(map.path);
  const HEIGHT = $derived(map.height);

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

  const markerScale = $derived(pixelMarkers && clientWidth > 0 ? vb.w / clientWidth : 1);

  let svg: SVGSVGElement;
  let layer: SVGGElement;
  let transform = $state<ZoomTransform>(zoomIdentity);
  let zoomBehavior: ZoomBehavior<SVGSVGElement, unknown>;

  const project = (p: LatLon): [number, number] => projection([p.lon, p.lat]) ?? [NaN, NaN];
  const projectedMarkers = $derived(
    markers
      .map((m) => {
        const [x, y] = project(m.point);
        return { m, x, y };
      })
      .filter((p) => isFinite(p.x) && isFinite(p.y)),
  );
  const highlightPath = $derived.by(() => {
    if (!highlight) return '';
    const f = getLayer(highlight.layer).byId.get(highlight.id);
    return f ? (path(f) ?? '') : '';
  });
  const linePaths = $derived(
    lines.map((l) => ({
      color: l.color,
      d: path({ type: 'LineString', coordinates: [[l.from.lon, l.from.lat], [l.to.lon, l.to.lat]] }) ?? '',
    })),
  );

  onMount(() => {
    zoomBehavior = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 60])
      .clickDistance(8)
      .tapDistance(12)
      .on('zoom', (e) => (transform = e.transform));
    select(svg).call(zoomBehavior).on('dblclick.zoom', null);
  });

  // Zoom-Grenzen an das aktuelle Sichtfenster anpassen.
  $effect(() => {
    const { x, y, w, h } = vb;
    if (!zoomBehavior) return;
    const mx = map.isWorld ? 0 : WIDTH * 0.25;
    const my = map.isWorld ? 0 : HEIGHT * 0.25;
    zoomBehavior
      .extent([
        [x, y],
        [x + w, y + h],
      ])
      .translateExtent([
        [Math.min(-mx, x), Math.min(-my, y)],
        [Math.max(WIDTH + mx, x + w), Math.max(HEIGHT + my, y + h)],
      ]);
    select(svg).call(zoomBehavior.translateBy, 0, 0);
  });

  function handleClick(e: MouseEvent) {
    if (!onpick && !(interactive && onplace)) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const ctm = layer.getScreenCTM();
    if (!ctm) return;
    const local = pt.matrixTransform(ctm.inverse());
    const ll = projection.invert?.([local.x, local.y]);
    if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) return;
    if (Math.abs(ll[0]) > 180 || Math.abs(ll[1]) > 90) return;
    // Nur Punkte, die wirklich auf der Karte liegen (Rückprojektion muss passen).
    const back = projection(ll);
    if (!back || Math.hypot(back[0] - local.x, back[1] - local.y) > 1) return;
    const point = { lon: ll[0], lat: ll[1] };
    if (onpick) onpick(pickArea(view.layer, point, projection, ctm.a, prefer), point);
    else onplace?.(point);
  }

  function zoomTo() {
    if (!zoomBehavior) return;
    const xy = projectedMarkers.map((p) => [p.x, p.y]);
    if (highlight) {
      const f = getLayer(highlight.layer).byId.get(highlight.id);
      if (f) {
        const [[a, b], [c, d]] = path.bounds(f);
        // Sehr große Gebiete (z. B. Russland) nicht zu stark gewichten
        if (isFinite(a) && c - a < WIDTH * 0.6) xy.push([a, b], [c, d]);
      }
    }
    if (xy.length === 0) return;
    const xs = xy.map((p) => p[0]);
    const ys = xy.map((p) => p[1]);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // Oben (Frage) und unten (Ergebnis) liegen Bedienelemente über der Karte.
    const v = vb;
    const top = v.h * 0.2;
    const bottom = v.h * bottomShare;
    const side = v.w * 0.1;
    const w = Math.max(maxX - minX, 1);
    const h = Math.max(maxY - minY, 1);
    const k = Math.max(1, Math.min(12, Math.min((v.w - side * 2) / w, (v.h - top - bottom) / h)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const sx = v.x + v.w / 2;
    const sy = v.y + top + (v.h - top - bottom) / 2;
    const t = zoomIdentity.translate(sx - k * cx, sy - k * cy).scale(k);
    select(svg).transition().duration(900).call(zoomBehavior.transform, t);
  }

  function resetZoom() {
    if (zoomBehavior) select(svg).transition().duration(600).call(zoomBehavior.transform, zoomIdentity);
  }

  export function zoomBy(factor: number) {
    if (zoomBehavior) select(svg).transition().duration(250).call(zoomBehavior.scaleBy, factor);
  }

  $effect(() => {
    if (fitKey) zoomTo();
  });
  $effect(() => {
    if (resetKey) resetZoom();
  });
</script>

<div class="wrap" bind:clientWidth bind:clientHeight>
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <svg
    bind:this={svg}
    viewBox="{vb.x} {vb.y} {vb.w} {vb.h}"
    preserveAspectRatio="xMidYMid meet"
    class={{ interactive, pick: !!onpick }}
    onclick={handleClick}
    role="img"
    aria-label="Karte"
  >
    <g bind:this={layer} transform={transform.toString()}>
      {#if map.spherePath}
        <path d={map.spherePath} class="ocean" />
        <path d={map.graticulePath} class="graticule" />
      {/if}
      {#each map.areaPaths as a (a.id)}
        <path d={a.d} class={['area', { filled: filled.includes(a.id) }]} />
      {/each}
      {#if highlightPath}
        <path d={highlightPath} class="highlight" />
      {/if}
      {#if showBorders}
        <path d={map.borderPath} class="borders" />
      {/if}
      <path d={map.coastPath} class="coast" />
      {#each linePaths as l, i (i)}
        <path d={l.d} class="line" stroke={l.color} />
      {/each}
      {#each projectedMarkers as { m, x, y }, i (i)}
        <g transform="translate({x},{y}) scale({markerScale / transform.k})" class="marker">
          {#if m.kind === 'target'}
            <circle r="9" fill="#ffd23f" stroke="#1b1b1b" stroke-width="2.5" />
            <circle r="3" fill="#1b1b1b" />
          {:else if m.kind === 'pin'}
            <path
              d="M0 0 C -4 -10 -12 -14 -12 -22 A 12 12 0 1 1 12 -22 C 12 -14 4 -10 0 0 Z"
              fill={m.color}
              stroke="#fff"
              stroke-width="2"
            />
            {#if m.initial}
              <text class="initial" y="-17.5" text-anchor="middle">{m.initial}</text>
            {:else}
              <circle cy="-22" r="4.5" fill="#fff" />
            {/if}
          {/if}
          {#if m.label}
            <text y={m.kind === 'target' ? 26 : m.kind === 'label' ? 5 : 16} text-anchor="middle">{m.label}</text>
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
    background: var(--ocean);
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
  svg.pick {
    cursor: pointer;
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
  .area {
    fill: var(--land);
    /* gleiche Farbe als Kontur, damit zwischen Nachbargebieten keine Haarlinien entstehen */
    stroke: var(--land);
    stroke-width: 0.8;
    vector-effect: non-scaling-stroke;
  }
  .area.filled {
    fill: var(--ok);
    stroke: var(--ok);
  }
  .highlight {
    fill: #ffd23f;
    stroke: #1b1b1b;
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
  .borders {
    fill: none;
    stroke: var(--border);
    stroke-width: 0.6;
    vector-effect: non-scaling-stroke;
    stroke-linejoin: round;
  }
  .coast {
    fill: none;
    stroke: var(--border);
    stroke-width: 0.8;
    vector-effect: non-scaling-stroke;
    stroke-linejoin: round;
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
  .marker text.initial {
    stroke-width: 2.5px;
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
