import capitals from '../data/capitals.json';
import type { GameMode, Target } from './types';

export interface CapitalRecord {
  id: string;
  name: string;
  country: string;
  countryId: string;
  continent: string;
  lat: number;
  lon: number;
}

const CAPITALS = capitals as CapitalRecord[];

function capitalTargets(filter: (c: CapitalRecord) => boolean = () => true): Target[] {
  return CAPITALS.filter(filter).map((c) => ({
    id: c.id,
    name: c.name,
    hint: `Hauptstadt von ${c.country}`,
    lat: c.lat,
    lon: c.lon,
  }));
}

/**
 * Alle Spielmodi. Neue Modi brauchen nur Ziele (targets) und eine Kartenansicht (view);
 * Gebiets-Ziele (Länder, Bundesstaaten) setzen areaId und werden mit 0 km gewertet,
 * wenn der Pin im Gebiet liegt.
 */
export const MODES: GameMode[] = [
  {
    id: 'capitals-world',
    title: 'Hauptstädte international',
    description: `${CAPITALS.length} Hauptstädte der ganzen Welt`,
    available: true,
    view: 'world',
    targets: () => capitalTargets(),
  },
  { id: 'countries-world', title: 'Länder international', description: 'Alle Länder der Welt', available: false, view: 'world', targets: () => [] },
  { id: 'usa', title: 'USA: Bundesstaaten & Hauptstädte', description: '50 Bundesstaaten', available: false, view: 'world', targets: () => [] },
  { id: 'europe', title: 'Europa', description: 'Länder & Hauptstädte', available: false, view: 'world', targets: () => [] },
  { id: 'africa', title: 'Afrika', description: 'Länder & Hauptstädte', available: false, view: 'world', targets: () => [] },
  { id: 'asia', title: 'Asien', description: 'Länder & Hauptstädte', available: false, view: 'world', targets: () => [] },
  { id: 'oceania', title: 'Australien & Ozeanien', description: 'Länder & Hauptstädte', available: false, view: 'world', targets: () => [] },
];

export function getMode(id: string): GameMode {
  const mode = MODES.find((m) => m.id === id);
  if (!mode) throw new Error(`Unbekannter Modus: ${id}`);
  return mode;
}

/** Zieht n zufällige, verschiedene Ziele (Fisher-Yates). */
export function pickTargets(all: Target[], n: number, random: () => number = Math.random): Target[] {
  const pool = [...all];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(n, pool.length));
}
