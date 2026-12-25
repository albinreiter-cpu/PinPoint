import type { Category, DifficultyId, RegionId } from '../types';

/** Zeichen für Raumcodes, ohne leicht verwechselbare (0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
/** Plätze pro Raum; mehr als 8 lassen die Datenbank-Regeln nicht zu. */
export const ROOM_SIZE = 8;

export interface RoomConfig {
  region: RegionId;
  category: Category;
  difficulty: DifficultyId;
  rounds: number;
}

export interface Seat {
  uid: string;
  name: string;
  online: boolean;
  left?: boolean;
}

export interface Progress {
  /** Anzahl der Runden, in denen der Spieler seinen Pin fix gesetzt hat. */
  done?: number;
  /** Anzahl der Runden, deren Auflösung der Spieler weggetippt hat. */
  ready?: number;
  /** Ist nach dieser Partie in die Lobby zurückgekehrt. */
  again?: boolean;
}

/** Für alle im Raum sichtbarer Teil (rooms/{code}/pub). Firebase liefert Listen mit Zahlen-Schlüsseln teils als Array. */
export interface RoomData {
  host: string;
  created: number;
  size: string;
  config: RoomConfig;
  seats: Record<string, Seat | null>;
  /** Nummer des laufenden Spiels; fehlt in der Lobby. */
  current?: number;
  games?: Record<string, { targets: string } | null>;
  progress?: Record<string, Record<string, Progress> | null>;
}

export function randomCode(random: () => number = Math.random): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join('');
}

/** Eingaben wie „k7 xq2“ vereinheitlichen; ungültige Zeichen fallen weg. */
export function normalizeCode(input: string): string {
  return [...input.toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join('').slice(0, CODE_LENGTH);
}

export interface SeatEntry extends Seat {
  index: number;
}

export function seatList(room: RoomData): SeatEntry[] {
  return Object.entries(room.seats ?? {})
    .flatMap(([i, s]) => (s ? [{ ...s, index: Number(i) }] : []))
    .sort((a, b) => a.index - b.index);
}

/** Nummer der zuletzt gestarteten Partie, -1 vor der ersten. */
export function lastGame(room: RoomData): number {
  return Math.max(-1, ...Object.entries(room.games ?? {}).flatMap(([no, g]) => (g ? [Number(no)] : [])));
}

/** Hat bei der letzten Partie mitgespielt und ist noch nicht in die Lobby zurückgekehrt. */
export function isWatching(room: RoomData, uid: string): boolean {
  const p = room.progress?.[lastGame(room)]?.[uid];
  return !!p && !p.again;
}

export interface OnlineView {
  phase: 'guess' | 'waiting' | 'reveal' | 'finished';
  round: number;
  /** Runden, die die anderen ohne diesen Spieler gespielt haben; sie zählen für ihn als leer. */
  missed: number[];
}

/**
 * Leitet aus dem Fortschritt aller Spieler ab, was dieses Gerät zeigt. Es gibt keinen zentralen Spielleiter:
 * Eine Runde beginnt, sobald alle Anwesenden die vorige Auflösung weggetippt haben.
 *
 * present: Spieler, auf die gewartet wird (ohne jene, die weg oder länger offline sind).
 * minRound: Runde, die dieses Gerät schon erreicht hat; zurück geht es nie, auch wenn ein Nachzügler wiederkommt.
 */
export function deriveView(
  progress: Record<string, Progress>,
  present: string[],
  me: string,
  rounds: number,
  minRound = 0,
): OnlineView {
  const ready = (uid: string) => progress[uid]?.ready ?? 0;
  const done = (uid: string) => progress[uid]?.done ?? 0;
  if (ready(me) >= rounds) return { phase: 'finished', round: rounds - 1, missed: [] };
  const everyoneReady = Math.min(ready(me), ...present.map(ready));
  // Hat jemand in einer Runde schon gesetzt, ist sie für alle eröffnet.
  const opened = Math.max(0, ...Object.keys(progress).map(done)) - 1;
  const round = Math.min(rounds - 1, Math.max(minRound, everyoneReady, opened));
  const missed = Array.from({ length: Math.max(0, round - done(me)) }, (_, i) => done(me) + i);
  if (done(me) <= round) return { phase: 'guess', round, missed };
  return { phase: present.every((u) => done(u) > round) ? 'reveal' : 'waiting', round, missed };
}

/** Kurze Aufzählung: „Anna“, „Anna und Ben“, ab vier Namen „5 Spieler“. */
export function listNames(list: { name: string }[]): string {
  if (list.length > 3) return `${list.length} Spieler`;
  const names = list.map((s) => s.name);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
}
