import { geoContains } from 'd3-geo';
import { getLayer } from './areas';
import { haversineKm } from './geo';
import { targetPool } from './modes';
import { BONUS_NEAR_KM } from './scoring';
import { loadMistakes, saveMistakes } from './storage';
import type { Guess, RegionId, Target } from './types';

/** So oft hintereinander muss ein Fehler richtig beantwortet werden, bis er als gelernt gilt. */
export const LEARNED_STREAK = 2;
/** Städte, Skigebiete und Sehenswürdigkeiten gelten bis zu dieser Distanz als gewusst. */
export const KNOWN_KM = 300;

/** Zählt ein Pin als gewusst? Länder: im Land, sonst höchstens KNOWN_KM entfernt. */
export function isKnown(guess: Guess, target: Target): boolean {
  if (!guess.point) return false;
  if (!target.area) return guess.distanceKm <= KNOWN_KM;
  if (guess.distanceKm === 0) return true;
  // Knapp neben der Küste zählt noch, im Nachbarland nicht.
  const p: [number, number] = [guess.point.lon, guess.point.lat];
  return guess.distanceKm <= BONUS_NEAR_KM && !getLayer(target.area.layer).features.some((f) => geoContains(f, p));
}

/** Merkt sich eine Antwort. Richtige zählen nur bei Zielen, die schon einmal falsch waren. */
export function recordAnswer(targetId: string, known: boolean) {
  const all = loadMistakes();
  const entry = all[targetId];
  if (!known) all[targetId] = { misses: (entry?.misses ?? 0) + 1, streak: 0 };
  else if (!entry) return;
  else if (entry.streak + 1 >= LEARNED_STREAK) delete all[targetId];
  else all[targetId] = { ...entry, streak: entry.streak + 1 };
  saveMistakes(all);
}

/** Alle gemerkten Fehler einer Region, die häufigsten zuerst. */
export function mistakesIn(regionId: RegionId): Target[] {
  const all = loadMistakes();
  const found = new Map<string, Target>();
  for (const category of ['mixed', 'ski', 'sights'] as const)
    for (const t of targetPool(regionId, category, 'medium')) if (all[t.id]) found.set(t.id, t);
  return [...found.values()].sort((a, b) => all[b.id].misses - all[a.id].misses);
}

/** Nimmt das erste Element und reiht es gap Plätze weiter hinten wieder ein (ohne Angabe: ganz hinten). */
export function requeue<T>(queue: T[], gap = Infinity): T[] {
  const [first, ...rest] = queue;
  return [...rest.slice(0, gap), first, ...rest.slice(gap)];
}

export function shuffle<T>(list: T[], random: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Vier Antworten: die richtige und drei aus der Nachbarschaft, damit die Wahl nicht zu leicht ist. */
export function answerOptions(target: Target, pool: Target[], random: () => number = Math.random): Target[] {
  const near = pool
    .filter((t) => t.id !== target.id && t.name !== target.name)
    .sort((a, b) => haversineKm(a, target) - haversineKm(b, target))
    .slice(0, 8);
  return shuffle([target, ...shuffle(near, random).slice(0, 3)], random);
}
