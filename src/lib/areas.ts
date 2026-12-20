import { feature, mesh } from 'topojson-client';
import type { Feature, FeatureCollection, MultiLineString } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import worldTopo from '../data/world.json';
import usaTopo from '../data/usa.json';
import type { AreaLayer } from './types';

export interface AreaProps {
  id: string;
  name: string;
  /** Nur bei Ländern. */
  continent?: string;
}

type AreaFeature = Feature<GeoJSON.Geometry, AreaProps>;

export interface Layer {
  features: AreaFeature[];
  /** Grenzen zwischen zwei Gebieten. */
  borders: MultiLineString;
  /** Außengrenzen (Küsten). */
  coast: MultiLineString;
  byId: Map<string, AreaFeature>;
}

function build(topoJson: unknown, key: string): Layer {
  const topo = topoJson as Topology<Record<string, GeometryCollection<AreaProps>>>;
  const obj = topo.objects[key];
  const fc = feature(topo, obj) as FeatureCollection<GeoJSON.Geometry, AreaProps>;
  return {
    features: fc.features,
    borders: mesh(topo, obj, (a, b) => a !== b),
    coast: mesh(topo, obj, (a, b) => a === b),
    byId: new Map(fc.features.map((f) => [f.properties.id, f])),
  };
}

const cache = new Map<AreaLayer, Layer>();

export function getLayer(layer: AreaLayer): Layer {
  let l = cache.get(layer);
  if (!l) {
    l = layer === 'countries' ? build(worldTopo, 'countries') : build(usaTopo, 'states');
    cache.set(layer, l);
  }
  return l;
}

export function areaById(layer: AreaLayer, id: string) {
  return getLayer(layer).byId.get(id);
}
