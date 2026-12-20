/** Höchstpunktzahl pro Runde (ohne Bonus). */
export const MAX_ROUND_SCORE = 1000;
/** Bonus, wenn bei einer Stadt das richtige Land bzw. der richtige Bundesstaat getroffen wurde. */
export const AREA_BONUS = 200;
/** So nah am Ziel gibt es den Bonus immer (Grenzen/Küsten der Karte sind vereinfacht). */
export const BONUS_NEAR_KM = 25;
/** Bis zu dieser Distanz gibt es die volle Punktzahl. */
export const PERFECT_KM = 20;
/** Distanz bei abgelaufener Zeit ohne Pin (halber Erdumfang). */
export const TIMEOUT_KM = 20015;

/** decayKm: bei dieser Zusatzdistanz bleiben ~37 % der Punkte. */
export function scoreForDistance(km: number, decayKm = 1500): number {
  if (km <= PERFECT_KM) return MAX_ROUND_SCORE;
  return Math.round(MAX_ROUND_SCORE * Math.exp(-(km - PERFECT_KM) / decayKm));
}

export function formatKm(km: number): string {
  if (km < 1) return '0 km';
  if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`;
  return `${Math.round(km).toLocaleString('de-AT')} km`;
}
