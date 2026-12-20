import { geoContains, geoDistance } from 'd3-geo';
import type { Feature, Geometry, Position } from 'geojson';
import type { LatLon } from './types';

export const EARTH_RADIUS_KM = 6371.0088;

/** Großkreis-Distanz (Haversine) in Kilometern. */
export function haversineKm(a: LatLon, b: LatLon): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLon = (b.lon - a.lon) * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function* positions(geometry: Geometry): Generator<Position> {
  switch (geometry.type) {
    case 'Point':
      yield geometry.coordinates;
      break;
    case 'MultiPoint':
    case 'LineString':
      yield* geometry.coordinates;
      break;
    case 'MultiLineString':
    case 'Polygon':
      for (const ring of geometry.coordinates) yield* ring;
      break;
    case 'MultiPolygon':
      for (const poly of geometry.coordinates) for (const ring of poly) yield* ring;
      break;
    case 'GeometryCollection':
      for (const g of geometry.geometries) yield* positions(g);
      break;
  }
}

/**
 * Distanz zu einem Gebiet: 0 km, wenn der Punkt drinnen liegt,
 * sonst Distanz zum nächsten Grenzpunkt (Näherung über die Stützpunkte).
 */
export function distanceToAreaKm(point: LatLon, area: Feature): number {
  const p: [number, number] = [point.lon, point.lat];
  if (geoContains(area, p)) return 0;
  let min = Infinity;
  for (const [lon, lat] of positions(area.geometry)) {
    const d = geoDistance(p, [lon, lat]);
    if (d < min) min = d;
  }
  return min * EARTH_RADIUS_KM;
}
