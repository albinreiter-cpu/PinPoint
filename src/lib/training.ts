import { geoArea, geoContains, type GeoProjection } from 'd3-geo';
import { getLayer } from './areas';
import { positions } from './geo';
import { targetPool } from './modes';
import type { Marker } from '../components/MapView.svelte';
import type { AreaLayer, LatLon, RegionId, Target } from './types';

/** Alle Trainingsarten haben dieselben Eigenschaften. */
export interface TrainingProps {
  regionId: RegionId;
  onregion: (id: RegionId) => void;
  onquit: () => void;
}

export interface AreaHit {
  layer: AreaLayer;
  id: string;
  /** Punkt für die Beschriftung: die getippte Stelle oder, knapp daneben, der nächste Punkt des Gebiets. */
  point: LatLon;
  /** Am Bildschirm so klein, dass die Hervorhebung allein kaum auffällt. */
  small: boolean;
}

interface Candidate {
  id: string;
  size: number;
  distance: number;
  point: LatLon;
}

/** So weit (in Bildschirm-Pixeln) darf man neben eine Insel oder Küste tippen. */
const NEAR_PX = 22;
/** Kleinstaaten im Inneren großer Länder (z. B. Vatikanstadt) werden innerhalb dieses Abstands bevorzugt … */
const ENCLAVE_PX = 12;
/** … aber nur, wenn das umgebende Land groß genug zu sehen ist, um es selbst gut zu treffen. */
const ENCLAVE_HOST_PX = 200;
const SMALL_PX = 16;

/**
 * Findet das Gebiet an der getippten Stelle. pxPerUnit = Bildschirm-Pixel pro Einheit der Projektion,
 * also abhängig vom Zoom: Je weiter hineingezoomt, desto genauer.
 * prefer = gesuchtes Gebiet: Ist es sehr klein, gilt auch ein Tipper knapp daneben im Nachbarland.
 */
export function pickArea(
  layer: AreaLayer,
  tap: LatLon,
  projection: GeoProjection,
  pxPerUnit: number,
  prefer?: string,
): AreaHit | null {
  const t = projection([tap.lon, tap.lat]);
  if (!t) return null;
  let host: { id: string; size: number } | null = null;
  let nearest: Candidate | null = null;
  let nearestSmall: Candidate | null = null;

  for (const f of getLayer(layer).features) {
    const id = f.properties.id;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    let distance = Infinity;
    let point = tap;
    for (const [lon, lat] of positions(f.geometry)) {
      const p = projection([lon, lat]);
      if (!p) continue;
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
      const d = Math.hypot(p[0] - t[0], p[1] - t[1]) * pxPerUnit;
      if (d < distance) {
        distance = d;
        point = { lon, lat };
      }
    }
    const size = Math.max(x1 - x0, y1 - y0) * pxPerUnit;
    if (id === prefer && size < SMALL_PX && distance <= ENCLAVE_PX) return { layer, id, point, small: true };
    if (geoContains(f, [tap.lon, tap.lat])) host = { id, size };
    if (!nearest || distance < nearest.distance) nearest = { id, size, distance, point };
    if (size < SMALL_PX && (!nearestSmall || distance < nearestSmall.distance)) nearestSmall = { id, size, distance, point };
  }

  if (host && !(host.size > ENCLAVE_HOST_PX && nearestSmall && nearestSmall.distance <= ENCLAVE_PX))
    return { layer, id: host.id, point: tap, small: host.size < SMALL_PX };
  const hit = host ? nearestSmall : nearest;
  if (!hit || hit.distance > NEAR_PX) return null;
  return { layer, id: hit.id, point: hit.point, small: hit.size < SMALL_PX };
}

/** Unter dieser Fläche (Steradiant, ca. 5000 km²) ist die Hervorhebung allein zu leicht zu übersehen. */
const TINY_AREA = 1.2e-4;

/** Markierung für ein Gebiets-Ziel: Punkt nur bei sehr kleinen Gebieten, Name nur auf Wunsch. */
export function areaMarker(target: Target, showName = true): Marker | null {
  const f = target.area && getLayer(target.area.layer).byId.get(target.area.id);
  const tiny = !!f && geoArea(f) < TINY_AREA;
  if (!tiny && !showName) return null;
  return { point: target, color: '#ffd23f', kind: tiny ? 'target' : 'label', label: showName ? target.name : undefined };
}

/** Name und Zusatz zu einem Gebiet, z. B. „Österreich“ und „Land in Europa“. */
export function describeArea(layer: AreaLayer, id: string): { name: string; hint: string } {
  const target = targetPool(layer === 'states' ? 'usa' : 'world', 'areas', 'medium').find((t) => t.area?.id === id);
  if (target) return { name: target.name, hint: target.hint ?? '' };
  if (layer === 'states' && id === 'DC') return { name: 'Washington, D.C.', hint: 'Bundesdistrikt, kein Bundesstaat' };
  return { name: getLayer(layer).byId.get(id)?.properties.name ?? '', hint: 'Wird im Spiel nicht als Land gesucht' };
}
