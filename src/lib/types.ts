export interface LatLon {
  lat: number;
  lon: number;
}

/** Ein Ziel, das gesucht wird: ein Ort (Stadt) oder ein Gebiet (Land, Bundesstaat). */
export interface Target {
  id: string;
  /** Was gesucht wird, z. B. „Wien“. */
  name: string;
  /** Zusatz zur Frage, z. B. „Hauptstadt von Österreich“. */
  hint?: string;
  /** Referenzpunkt: die Stadt selbst bzw. ein Punkt im Gebiet. */
  lat: number;
  lon: number;
  /** Bei Gebieten: Feature-ID in der Kartengeometrie. Pin innerhalb = 0 km. */
  areaId?: string;
}

export type MapViewId = 'world';

export interface GameMode {
  id: string;
  title: string;
  description: string;
  /** Noch nicht spielbare Modi werden auf dem Startbildschirm als „bald“ gezeigt. */
  available: boolean;
  view: MapViewId;
  targets: () => Target[];
}

export interface Player {
  name: string;
  color: string;
}

export interface Guess {
  point: LatLon;
  distanceKm: number;
  score: number;
}

export interface Round {
  target: Target;
  /** Index = Spieler. */
  guesses: (Guess | null)[];
}
