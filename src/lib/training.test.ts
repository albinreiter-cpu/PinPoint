import { geoAlbersUsa, geoNaturalEarth1, type GeoProjection } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { getLayer } from './areas';
import { describeArea, pickArea } from './training';

// 1000 Einheiten breite Weltkarte; pxPerUnit entspricht dem Zoom.
const world = geoNaturalEarth1().rotate([-11, 0]).fitWidth(1000, { type: 'Sphere' });
const pick = (lat: number, lon: number, pxPerUnit: number) => pickArea('countries', { lat, lon }, world, pxPerUnit)?.id;

describe('Training', () => {
  it('erkennt das angetippte Land', () => {
    expect(pick(47.07, 15.44, 5)).toBe('AUT');
    expect(pick(-14, -52, 0.4)).toBe('BRA');
  });
  it('erkennt den angetippten Bundesstaat', () => {
    const usa = geoAlbersUsa() as unknown as GeoProjection;
    expect(pickArea('states', { lat: 39, lon: -105.5 }, usa, 1)?.id).toBe('CO');
    expect(pickArea('states', { lat: 65, lon: -151 }, usa, 1)?.id).toBe('AK');
  });
  it('fängt Tipper knapp neben kleinen Inseln, aber nicht mitten im Meer', () => {
    expect(pick(36.2, 14.9, 10)).toBe('MLT');
    expect(pick(-35, -20, 0.4)).toBeUndefined();
  });
  it('trifft Kleinstaaten in großen Ländern erst, wenn hineingezoomt ist', () => {
    expect(pick(41.95, 12.5, 1)).toBe('ITA');
    expect(pick(41.95, 12.5, 20)).toBe('VAT');
    expect(pick(43.5, 11.5, 20)).toBe('ITA');
  });
  it('lässt ein gesuchtes kleines Gebiet auch knapp daneben gelten', () => {
    const near = (prefer?: string) => pickArea('countries', { lat: 47.15, lon: 9.35 }, world, 10, prefer)?.id;
    expect(near()).toBe('CHE');
    expect(near('LIE')).toBe('LIE');
    expect(near('DEU')).toBe('CHE');
  });
  it('hat für jedes Gebiet einen Namen', () => {
    for (const layer of ['countries', 'states'] as const)
      for (const id of getLayer(layer).byId.keys()) expect(describeArea(layer, id).name, id).toBeTruthy();
    expect(describeArea('countries', 'AUT')).toEqual({ name: 'Österreich', hint: 'Land in Europa' });
    expect(describeArea('states', 'DC').name).toBe('Washington, D.C.');
  });
});
