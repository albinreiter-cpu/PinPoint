/** Höchstpunktzahl pro Runde. */
export const MAX_ROUND_SCORE = 1000;
/** Bis zu dieser Distanz gibt es die volle Punktzahl. */
export const PERFECT_KM = 20;
/** Abklingkonstante: bei dieser Zusatzdistanz bleiben ~37 % der Punkte. */
export const DECAY_KM = 1500;

export function scoreForDistance(km: number): number {
  if (km <= PERFECT_KM) return MAX_ROUND_SCORE;
  return Math.round(MAX_ROUND_SCORE * Math.exp(-(km - PERFECT_KM) / DECAY_KM));
}

export function formatKm(km: number): string {
  if (km < 1) return '0 km';
  if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(km).toLocaleString('de-AT')} km`;
}
