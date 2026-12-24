import type { Category, DifficultyId, RegionId } from '../types';

/** Zeichen für Raumcodes, ohne leicht verwechselbare (0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
export const DUEL_SIZE = 2;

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
  /** Möchte eine Revanche. */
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

export interface OnlineView {
  phase: 'guess' | 'waiting' | 'reveal' | 'finished';
  round: number;
}

/**
 * Leitet aus dem Fortschritt aller Spieler ab, was dieses Gerät zeigt. Es gibt keinen zentralen Spielleiter:
 * Eine Runde beginnt, sobald alle die vorige Auflösung weggetippt haben.
 */
export function deriveView(progress: Record<string, Progress>, uids: string[], me: string, rounds: number): OnlineView {
  const ready = (uid: string) => progress[uid]?.ready ?? 0;
  const done = (uid: string) => progress[uid]?.done ?? 0;
  if (ready(me) >= rounds) return { phase: 'finished', round: rounds - 1 };
  const round = Math.min(rounds - 1, ...uids.map(ready));
  if (done(me) <= round) return { phase: 'guess', round };
  return { phase: uids.every((u) => done(u) > round) ? 'reveal' : 'waiting', round };
}
