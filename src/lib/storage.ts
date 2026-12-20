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
