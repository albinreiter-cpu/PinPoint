import capitals from '../data/capitals.json';
import countries from '../data/countries.json';
import states from '../data/states.json';
import usCapitals from '../data/us-capitals.json';
import places from '../data/places.json';
import { areaById } from './areas';
import type { RoomConfig } from './online/room';
import type { Category, Difficulty, DifficultyId, Region, RegionId, Target } from './types';

interface CountryRecord {
  id: string;
  name: string;
  continent: string;
  pop: number;
  lat: number;
  lon: number;
}
interface CapitalRecord extends CountryRecord {
  country: string;
  countryId: string;
}
interface StateRecord {
  id: string;
  name: string;
  rank: number;
  lat: number;
  lon: number;
}
interface UsCapitalRecord {
  id: string;
  name: string;
  state: string;
  stateId: string;
  lat: number;
  lon: number;
}

const COUNTRIES = countries as CountryRecord[];
const CAPITALS = capitals as CapitalRecord[];
const STATES = states as StateRecord[];
const US_CAPITALS = usCapitals as UsCapitalRecord[];

interface PlaceRecord {
  id: string;
  type: 'ski' | 'sight';
  /** Bei Sehenswürdigkeiten: „Sehenswürdigkeit“, „Historischer Ort“ oder „Naturwunder“. */
  kind?: string;
  name: string;
  countryId: string;
  stateId?: string;
  lat: number;
  lon: number;
  /** 1 = sehr bekannt, 3 = eher für Kenner. */
  tier: number;
}
const PLACES = places as PlaceRecord[];

export const REGIONS: Region[] = [
  // Weltkarte mit Mitte bei 11° Ost: die Naht liegt dann bei 169° West, also östlich von Samoa und Tonga,
  // sodass Ozeanien zusammenhängend am rechten Rand liegt.
  { id: 'world', title: 'Welt', areaLabel: 'Länder', decayKm: 1500, view: { layer: 'countries', projection: 'naturalEarth', rotate: -11 } },
  {
    id: 'europe',
    title: 'Europa',
    areaLabel: 'Länder',
    decayKm: 400,
    view: { layer: 'countries', projection: 'naturalEarth', rotate: -15, bounds: [[-25, 34], [45, 71]] },
  },
  {
    id: 'africa',
    title: 'Afrika',
    areaLabel: 'Länder',
    decayKm: 700,
    view: { layer: 'countries', projection: 'naturalEarth', rotate: -20, bounds: [[-26, -36], [58, 38]] },
  },
  {
    id: 'asia',
    title: 'Asien',
    areaLabel: 'Länder',
    decayKm: 900,
    view: { layer: 'countries', projection: 'naturalEarth', rotate: -90, bounds: [[25, -11], [150, 56]] },
  },
  {
    id: 'oceania',
    title: 'Australien & Ozeanien',
    areaLabel: 'Länder',
    decayKm: 900,
    view: { layer: 'countries', projection: 'naturalEarth', rotate: -165, bounds: [[110, -48], [-168, 12]] },
  },
  {
    // Mit Mexiko und der Karibik. Der Ausschnitt reicht im Westen bis zur Osterinsel und lässt oben und unten Platz,
    // damit die Frage am breiten Bildschirm nicht Mexiko und Kuba verdeckt.
    id: 'latin-america',
    title: 'Mittel- & Südamerika',
    areaLabel: 'Länder',
    decayKm: 700,
    view: { layer: 'countries', projection: 'naturalEarth', rotate: 75, bounds: [[-118, -66], [-34, 48]] },
  },
  { id: 'usa', title: 'USA', areaLabel: 'Bundesstaaten', decayKm: 350, view: { layer: 'states', projection: 'albersUsa' } },
];

export const CATEGORIES: { id: Category; title: (r: Region) => string }[] = [
  { id: 'capitals', title: () => 'Hauptstädte' },
  { id: 'areas', title: (r) => r.areaLabel },
  { id: 'mixed', title: () => 'Länder & Hauptstädte' },
  { id: 'ski', title: () => 'Skigebiete' },
  { id: 'sights', title: () => 'Sehenswürdigkeiten' },
];

/** Kategorien mit zu wenigen Zielen in einer Region werden nicht angeboten. */
const MIN_CATEGORY_POOL = 8;

export function categoriesFor(regionId: RegionId) {
  return CATEGORIES.filter((c) => targetPool(regionId, c.id, 'medium').length >= MIN_CATEGORY_POOL);
}

export const DIFFICULTIES: Difficulty[] = [
  {
    id: 'easy',
    title: 'Leicht',
    description: 'Nur bekannte Ziele, Grenzen sichtbar, ohne Zeitlimit',
    poolShare: 0.4,
    showBorders: true,
    timeLimit: null,
  },
  {
    id: 'medium',
    title: 'Mittel',
    description: 'Alle Ziele, Grenzen sichtbar, ohne Zeitlimit',
    poolShare: 1,
    showBorders: true,
    timeLimit: null,
  },
  {
    id: 'hard',
    title: 'Schwer',
    description: 'Alle Ziele, keine Grenzen, 15 Sekunden pro Zug',
    poolShare: 1,
    showBorders: false,
    timeLimit: 15,
  },
];

/** „Leicht“ enthält mindestens so viele Ziele (sofern vorhanden). */
const MIN_POOL = 15;

const CONTINENTS: Partial<Record<RegionId, string[]>> = {
  europe: ['Europe'],
  africa: ['Africa'],
  asia: ['Asia'],
  oceania: ['Oceania'],
  'latin-america': ['North America', 'South America'],
};

/** Länder, die trotz passendem Kontinent nicht zur Region gehören. */
const EXCLUDED: Partial<Record<RegionId, string[]>> = {
  'latin-america': ['USA', 'CAN'],
};

function inRegion(region: Region, countryId: string, continent?: string): boolean {
  const continents = CONTINENTS[region.id];
  if (!continents) return true;
  return continent !== undefined && continents.includes(continent) && !EXCLUDED[region.id]?.includes(countryId);
}

const continentHint: Record<string, string> = {
  Europe: 'Land in Europa',
  Africa: 'Land in Afrika',
  Asia: 'Land in Asien',
  Oceania: 'Land in Ozeanien',
  'North America': 'Land in Nord- und Mittelamerika',
  'South America': 'Land in Südamerika',
};

function rankBy<T>(list: T[], value: (t: T) => number): Map<T, number> {
  const sorted = [...list].sort((a, b) => value(b) - value(a));
  return new Map(sorted.map((t, i) => [t, i + 1]));
}

function areaTargets(region: Region): Target[] {
  if (region.id === 'usa') {
    return STATES.map((s) => ({
      id: `state-${s.id}`,
      name: s.name,
      hint: 'US-Bundesstaat',
      lat: s.lat,
      lon: s.lon,
      area: { layer: 'states', id: s.id },
      rank: s.rank,
    }));
  }
  const list = COUNTRIES.filter((c) => inRegion(region, c.id, c.continent));
  const ranks = rankBy(list, (c) => c.pop);
  return list.map((c) => ({
    id: `country-${c.id}`,
    name: c.name,
    hint: continentHint[c.continent] ?? 'Land',
    lat: c.lat,
    lon: c.lon,
    area: { layer: 'countries', id: c.id },
    rank: ranks.get(c)!,
  }));
}

function capitalTargets(region: Region): Target[] {
  if (region.id === 'usa') {
    const stateRank = new Map(STATES.map((s) => [s.id, s.rank]));
    return US_CAPITALS.map((c) => ({
      id: c.id,
      name: c.name,
      hint: `Hauptstadt von ${c.state}`,
      lat: c.lat,
      lon: c.lon,
      bonusArea: { layer: 'states', id: c.stateId, label: 'Bundesstaat getroffen' },
      rank: stateRank.get(c.stateId) ?? 99,
    }));
  }
  const list = CAPITALS.filter((c) => inRegion(region, c.countryId, c.continent));
  const ranks = rankBy(list, (c) => c.pop);
  return list.map((c) => ({
    id: c.id,
    name: c.name,
    hint: `Hauptstadt von ${c.country}`,
    lat: c.lat,
    lon: c.lon,
    bonusArea: { layer: 'countries', id: c.countryId, label: 'Land getroffen' },
    rank: ranks.get(c)!,
  }));
}

function placeTargets(region: Region, type: PlaceRecord['type']): Target[] {
  return PLACES.filter((p) => p.type === type)
    .filter((p) => {
      if (region.id === 'usa') return p.countryId === 'USA';
      return inRegion(region, p.countryId, areaById('countries', p.countryId)?.properties.continent);
    })
    .map((p, i) => {
      const label = p.type === 'ski' ? 'Skigebiet' : (p.kind ?? 'Sehenswürdigkeit');
      const country = areaById('countries', p.countryId)?.properties.name ?? '';
      const inUsa = region.id === 'usa' && p.stateId;
      const stateName = p.stateId === 'DC' ? 'Washington, D.C.' : areaById('states', p.stateId ?? '')?.properties.name;
      return {
        id: p.id,
        name: p.name,
        hint: `${label} · ${inUsa ? stateName : country}`,
        lat: p.lat,
        lon: p.lon,
        bonusArea: inUsa
          ? { layer: 'states' as const, id: p.stateId!, label: 'Bundesstaat getroffen' }
          : { layer: 'countries' as const, id: p.countryId, label: 'Land getroffen' },
        rank: p.tier * 1000 + i,
      };
    });
}

export function getRegion(id: RegionId): Region {
  const r = REGIONS.find((x) => x.id === id);
  if (!r) throw new Error(`Unbekannte Region: ${id}`);
  return r;
}

export function getDifficulty(id: DifficultyId): Difficulty {
  const d = DIFFICULTIES.find((x) => x.id === id);
  if (!d) throw new Error(`Unbekannte Schwierigkeit: ${id}`);
  return d;
}

function limitPool(list: Target[], share: number): Target[] {
  if (share >= 1) return list;
  const n = Math.min(list.length, Math.max(MIN_POOL, Math.ceil(list.length * share)));
  return [...list].sort((a, b) => a.rank - b.rank).slice(0, n);
}

/** Alle möglichen Ziele für eine Kombination aus Region, Kategorie und Schwierigkeit. */
export function targetPool(regionId: RegionId, category: Category, difficultyId: DifficultyId): Target[] {
  const region = getRegion(regionId);
  const { poolShare } = getDifficulty(difficultyId);
  if (category === 'areas') return limitPool(areaTargets(region), poolShare);
  if (category === 'capitals') return limitPool(capitalTargets(region), poolShare);
  if (category === 'ski') return limitPool(placeTargets(region, 'ski'), poolShare);
  if (category === 'sights') return limitPool(placeTargets(region, 'sight'), poolShare);
  return [...limitPool(areaTargets(region), poolShare), ...limitPool(capitalTargets(region), poolShare)];
}

/** Schlüssel für Highscores. Welt/Hauptstädte/Mittel behält den Schlüssel aus Version 1. */
export function modeKey(regionId: RegionId, category: Category, difficultyId: DifficultyId): string {
  if (regionId === 'world' && category === 'capitals' && difficultyId === 'medium') return 'capitals-world';
  return `${regionId}-${category}-${difficultyId}`;
}

export function modeTitle(regionId: RegionId, category: Category): string {
  const region = getRegion(regionId);
  const cat = CATEGORIES.find((c) => c.id === category)!;
  return `${region.title}: ${cat.title(region)}`;
}

/** Ergänzt fehlende und ersetzt unbekannte oder nicht zusammenpassende Einstellungen. */
export function validConfig(c: Partial<RoomConfig>): RoomConfig {
  const region = REGIONS.find((r) => r.id === c.region)?.id ?? 'world';
  return {
    region,
    category: categoriesFor(region).find((x) => x.id === c.category)?.id ?? 'capitals',
    difficulty: DIFFICULTIES.find((d) => d.id === c.difficulty)?.id ?? 'medium',
    rounds: c.rounds ?? 10,
  };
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
