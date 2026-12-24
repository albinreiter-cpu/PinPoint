import { geoContains } from 'd3-geo';
import { areaById } from './areas';
import { distanceToAreaKm, haversineKm } from './geo';
import { getDifficulty, getRegion, modeKey, modeTitle, pickTargets, targetPool } from './modes';
import { AREA_BONUS, BONUS_NEAR_KM, scoreForDistance, TIMEOUT_KM } from './scoring';
import type { Category, Difficulty, DifficultyId, Guess, LatLon, Player, Region, RegionId, Round, Target } from './types';

/**
 * guess:    aktueller Spieler setzt seinen Pin
 * handover: Gerät an nächsten Spieler weitergeben (Hot-Seat, Pins verdeckt)
 * waiting:  eigener Pin ist gesetzt, warten auf die anderen (Online-Duell)
 * reveal:   Auflösung der Runde
 * finished: Spielende
 */
export type Phase = 'guess' | 'handover' | 'waiting' | 'reveal' | 'finished';

export interface GameConfig {
  region: RegionId;
  category: Category;
  difficulty: DifficultyId;
  players: Player[];
  rounds: number;
}

export const PLAYER_COLORS = ['#ff5a4e', '#3fa7ff', '#2fbf71', '#b07cff', '#ff8c1a', '#ff6fc3', '#12b5b0', '#c08457'];

function inArea(point: LatLon, area: { layer: 'countries' | 'states'; id: string }): boolean {
  const f = areaById(area.layer, area.id);
  return !!f && geoContains(f, [point.lon, point.lat]);
}

export function measureGuess(point: LatLon | null, target: Target, decayKm = 1500): Guess {
  if (!point) return { point: null, distanceKm: TIMEOUT_KM, score: 0, bonus: 0 };
  const area = target.area ? areaById(target.area.layer, target.area.id) : undefined;
  const distanceKm = area ? distanceToAreaKm(point, area) : haversineKm(point, target);
  // Bonus: Pin im richtigen Gebiet – oder so nah am Ziel, dass vereinfachte Küsten/Grenzen keine Rolle spielen.
  const bonus = target.bonusArea && (inArea(point, target.bonusArea) || distanceKm <= BONUS_NEAR_KM) ? AREA_BONUS : 0;
  return { point, distanceKm, score: scoreForDistance(distanceKm, decayKm) + bonus, bonus };
}

/** Spieler mit Pin, der nächste zuerst. Wer in dieser Runde (noch) nichts gesetzt hat, fehlt. */
export function roundRanking(round: Round): number[] {
  return round.guesses
    .flatMap((g, i) => (g ? [{ i, km: g.distanceKm }] : []))
    .sort((a, b) => a.km - b.km)
    .map((x) => x.i);
}

/** Index des Rundensiegers, oder null bei Gleichstand bzw. weniger als zwei Pins. */
export function roundWinner(round: Round): number | null {
  const [first, second] = roundRanking(round);
  if (second === undefined) return null;
  return round.guesses[second]!.distanceKm - round.guesses[first]!.distanceKm < 0.5 ? null : first;
}

export class Game {
  readonly config: GameConfig;
  readonly region: Region;
  readonly difficulty: Difficulty;
  readonly players: Player[];
  readonly key: string;
  readonly title: string;
  rounds = $state<Round[]>([]);
  roundIndex = $state(0);
  playerIndex = $state(0);
  phase = $state<Phase>('guess');
  /** Noch nicht bestätigter Pin des aktuellen Spielers. */
  pending = $state<LatLon | null>(null);

  constructor(config: GameConfig, random: () => number = Math.random, fixedTargets?: Target[]) {
    this.config = config;
    this.region = getRegion(config.region);
    this.difficulty = getDifficulty(config.difficulty);
    this.players = config.players;
    this.key = modeKey(config.region, config.category, config.difficulty);
    this.title = modeTitle(config.region, config.category);
    const targets = fixedTargets ?? pickTargets(targetPool(config.region, config.category, config.difficulty), config.rounds, random);
    this.rounds = targets.map((target) => ({ target, guesses: config.players.map(() => null) }));
  }

  get round(): Round {
    return this.rounds[this.roundIndex];
  }
  get isMultiplayer() {
    return this.players.length > 1;
  }
  /** Ab drei Spielern zählen die Punkte statt der Rundensiege. */
  get isParty() {
    return this.players.length > 2;
  }
  get isLastRound() {
    return this.roundIndex === this.rounds.length - 1;
  }

  place(point: LatLon) {
    if (this.phase === 'guess') this.pending = point;
  }

  confirm() {
    if (this.phase !== 'guess' || !this.pending) return;
    this.commit(this.pending);
  }

  /** Zeit abgelaufen: ein bereits gesetzter Pin zählt, sonst 0 Punkte. */
  timeout() {
    if (this.phase !== 'guess') return;
    this.commit(this.pending);
  }

  protected commit(point: LatLon | null) {
    this.round.guesses[this.playerIndex] = measureGuess(point, this.round.target, this.region.decayKm);
    this.pending = null;
    if (this.playerIndex < this.players.length - 1) {
      this.playerIndex += 1;
      this.phase = 'handover';
    } else {
      this.phase = 'reveal';
    }
  }

  /** Nach der Übergabe: nächster Spieler darf raten. */
  ready() {
    if (this.phase === 'handover') this.phase = 'guess';
  }

  next() {
    if (this.phase !== 'reveal') return;
    if (this.isLastRound) {
      this.phase = 'finished';
      return;
    }
    this.roundIndex += 1;
    this.playerIndex = 0;
    this.phase = this.isMultiplayer ? 'handover' : 'guess';
  }

  totals() {
    return this.players.map((_, i) => {
      let score = 0;
      let km = 0;
      let wins = 0;
      for (const r of this.rounds) {
        const g = r.guesses[i];
        if (g) {
          score += g.score;
          km += g.distanceKm;
        }
        if (roundWinner(r) === i) wins += 1;
      }
      return { score, km, wins };
    });
  }

  /** Spieler nach Gesamtpunkten, bei Gleichstand nach Rundensiegen (Party-Modus). */
  standings(): number[] {
    const t = this.totals();
    return t.map((_, i) => i).sort((a, b) => t[b].score - t[a].score || t[b].wins - t[a].wins);
  }

  /** Gesamtsieger. Zu zweit: meiste Rundensiege, bei Gleichstand weniger Gesamt-km. Party: meiste Punkte. */
  winner(): number | null {
    if (!this.isMultiplayer) return null;
    const totals = this.totals();
    if (this.isParty) {
      const [first, second] = this.standings();
      const tie = totals[first].score === totals[second].score && totals[first].wins === totals[second].wins;
      return tie ? null : first;
    }
    const [a, b] = totals;
    if (a.wins !== b.wins) return a.wins > b.wins ? 0 : 1;
    if (Math.abs(a.km - b.km) < 0.5) return null;
    return a.km < b.km ? 0 : 1;
  }
}
