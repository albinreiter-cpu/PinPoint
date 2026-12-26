import type { Category, DifficultyId, RegionId } from './types';

export interface HighscoreEntry {
  name: string;
  score: number;
  /** ISO-Datum */
  date: string;
}

const KEY = 'pinpoint.highscores.v1';
const MAX_ENTRIES = 10;

type Store = Record<string, HighscoreEntry[]>;

function read(): Store {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

export function getHighscores(modeId: string): HighscoreEntry[] {
  return read()[modeId] ?? [];
}

/** Speichert einen Eintrag und liefert dessen Platz (1-basiert) oder null, wenn nicht in den Top 10. */
export function addHighscore(modeId: string, entry: HighscoreEntry): number | null {
  const store = read();
  const list = [...(store[modeId] ?? []), entry].sort((a, b) => b.score - a.score).slice(0, MAX_ENTRIES);
  store[modeId] = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* Speicher voll oder gesperrt: Highscore geht verloren, Spiel läuft weiter. */
  }
  const idx = list.indexOf(entry);
  return idx === -1 ? null : idx + 1;
}

const NAMES_KEY = 'pinpoint.playerNames.v1';

export function loadPlayerNames(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(NAMES_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function savePlayerNames(names: string[]) {
  try {
    localStorage.setItem(NAMES_KEY, JSON.stringify(names));
  } catch {
    /* egal */
  }
}

const SETTINGS_KEY = 'pinpoint.settings.v1';

export interface Settings {
  region?: RegionId;
  category?: Category;
  difficulty?: DifficultyId;
  players?: 1 | 2;
  online?: boolean;
  rounds?: number;
}

export function loadSettings(): Settings {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Settings;
  } catch {
    return {};
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* egal */
  }
}

const ACTIVE_ROOM_KEY = 'pinpoint.activeRoom.v1';
const OWN_ROOMS_KEY = 'pinpoint.ownRooms.v1';
/** So lange wird angeboten, in ein unterbrochenes Online-Spiel zurückzukehren. */
const RESUME_MS = 3 * 60 * 60 * 1000;

function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* egal */
  }
}

export function saveActiveRoom(code: string) {
  writeJson(ACTIVE_ROOM_KEY, { code, at: Date.now() });
}

export function loadActiveRoom(): string | null {
  const v = readJson<{ code: string; at: number } | null>(ACTIVE_ROOM_KEY, null);
  return v && v.at > Date.now() - RESUME_MS ? v.code : null;
}

export function clearActiveRoom() {
  try {
    localStorage.removeItem(ACTIVE_ROOM_KEY);
  } catch {
    /* egal */
  }
}

/** Selbst angelegte Räume merken, damit sie später aufgeräumt werden können. */
export function rememberOwnRoom(code: string) {
  writeJson(OWN_ROOMS_KEY, { ...readJson<Record<string, number>>(OWN_ROOMS_KEY, {}), [code]: Date.now() });
}

export function forgetOwnRoom(code: string) {
  const rooms = readJson<Record<string, number>>(OWN_ROOMS_KEY, {});
  delete rooms[code];
  writeJson(OWN_ROOMS_KEY, rooms);
}

export function ownRoomsOlderThan(ms: number): string[] {
  return Object.entries(readJson<Record<string, number>>(OWN_ROOMS_KEY, {}))
    .filter(([, at]) => at < Date.now() - ms)
    .map(([code]) => code);
}

const MISTAKES_KEY = 'pinpoint.mistakes.v1';
const FILL_KEY = 'pinpoint.fill.v1';

export interface Mistake {
  misses: number;
  /** Richtige Antworten in Folge seit dem letzten Fehler. */
  streak: number;
}

/** Gemerkte Fehler, Schlüssel = Ziel-ID. */
export const loadMistakes = () => readJson<Record<string, Mistake>>(MISTAKES_KEY, {});
export const saveMistakes = (m: Record<string, Mistake>) => writeJson(MISTAKES_KEY, m);

/** Zwischenstand von „Karte füllen“ in einer Region (Ziel-IDs). */
export interface FillProgress {
  found: string[];
  /** Nicht auf Anhieb gewusst. */
  missed: string[];
}

const loadAllFills = () => readJson<Partial<Record<RegionId, FillProgress>>>(FILL_KEY, {});
export const loadFill = (region: RegionId): FillProgress => loadAllFills()[region] ?? { found: [], missed: [] };
export const saveFill = (region: RegionId, progress: FillProgress) =>
  writeJson(FILL_KEY, { ...loadAllFills(), [region]: progress });
