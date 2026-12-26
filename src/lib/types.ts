export interface LatLon {
  lat: number;
  lon: number;
}

/** Geometrie-Ebenen der Karte. */
export type AreaLayer = 'countries' | 'states';

export type RegionId = 'world' | 'europe' | 'africa' | 'asia' | 'oceania' | 'latin-america' | 'usa';
export type Category = 'areas' | 'capitals' | 'mixed' | 'ski' | 'sights';
export type DifficultyId = 'easy' | 'medium' | 'hard';

/** Ein Ziel, das gesucht wird: ein Ort (Stadt) oder ein Gebiet (Land, Bundesstaat). */
export interface Target {
  id: string;
  /** Was gesucht wird, z. B. „Wien“. */
  name: string;
  /** Zusatz zur Frage, z. B. „Hauptstadt von Österreich“. */
  hint?: string;
  /** Referenzpunkt: die Stadt selbst bzw. ein Beschriftungspunkt im Gebiet. */
  lat: number;
  lon: number;
  /** Gebiets-Ziel: Pin im Gebiet = 0 km, sonst Distanz zur Grenze. */
  area?: { layer: AreaLayer; id: string };
  /** Bei Städten: Bonuspunkte, wenn der Pin in diesem Gebiet liegt (z. B. richtiges Land). */
  bonusArea?: { layer: AreaLayer; id: string; label: string };
  /** Bekanntheit: 1 = am bekanntesten. Bestimmt den Pool für „Leicht“. */
  rank: number;
}

export interface MapView {
  /** Welche Gebiete gezeichnet werden. */
  layer: AreaLayer;
  projection: 'naturalEarth' | 'albersUsa';
  /** Drehung der Projektion (Mittelmeridian), z. B. für Ozeanien über die Datumsgrenze. */
  rotate?: number;
  /** Ausschnitt [[West, Süd], [Ost, Nord]]; ohne Angabe: ganze Welt bzw. alle Gebiete. */
  bounds?: [[number, number], [number, number]];
}

export interface Region {
  id: RegionId;
  title: string;
  view: MapView;
  /** Bezeichnung der Gebiete in diesem Modus, z. B. „Länder“ oder „Bundesstaaten“. */
  areaLabel: string;
  /** Distanz, bei der ~37 % der Punkte übrig bleiben; kleiner bei kleineren Regionen. */
  decayKm: number;
}

export interface Difficulty {
  id: DifficultyId;
  title: string;
  description: string;
  /** Nur die bekanntesten Ziele (Anteil des Pools, mindestens minPool). */
  poolShare: number;
  showBorders: boolean;
  /** Sekunden pro Zug, null = ohne Zeitlimit. */
  timeLimit: number | null;
}

export interface Player {
  name: string;
  color: string;
}

export interface Guess {
  /** null = Zeit abgelaufen ohne Pin. */
  point: LatLon | null;
  distanceKm: number;
  /** Punkte inkl. Bonus. */
  score: number;
  bonus: number;
}

export interface Round {
  target: Target;
  /** Index = Spieler. */
  guesses: (Guess | null)[];
}
