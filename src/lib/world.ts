import { feature } from 'topojson-client';
import type { FeatureCollection, Feature } from 'geojson';
import type { Topology, GeometryCollection } from 'topojson-specification';
import worldTopo from '../data/world.json';

export interface CountryProps {
  id: string;
  name: string;
  continent: string;
}

const topo = worldTopo as unknown as Topology<{ countries: GeometryCollection<CountryProps> }>;

export const countries = feature(topo, topo.objects.countries) as FeatureCollection<
  GeoJSON.Geometry,
  CountryProps
>;

const byId = new Map<string, Feature<GeoJSON.Geometry, CountryProps>>(
  countries.features.map((f) => [f.properties.id, f]),
);

export function countryById(id: string) {
  return byId.get(id);
}
