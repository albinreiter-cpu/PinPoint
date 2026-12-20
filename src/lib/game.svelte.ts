import { distanceToAreaKm, haversineKm } from './geo';
import { getMode, pickTargets } from './modes';
import { scoreForDistance } from './scoring';
import type { GameMode, Guess, LatLon, Player, Round, Target } from './types';
import { countryById } from './world';

/**
 * guess:    aktueller Spieler setzt seinen Pin
 * handover: Gerät an nächsten Spieler weitergeben (Hot-Seat, Pins verdeckt)
 * reveal:   Auflösung der Runde
 * finished: Spielende
 */
export type Phase = 'guess' | 'handover' | 'reveal' | 'finished';

export interface GameConfig {
  modeId: string;
  players: Player[];
  rounds: number;
}

export const PLAYER_COLORS = ['#ff5a4e', '#3fa7ff'];

export function measureGuess(point: LatLon, target: Target): Guess {
  let distanceKm: number;
  const area = target.areaId ? countryById(target.areaId) : undefined;
  distanceKm = area ? distanceToAreaKm(point, area) : haversineKm(point, target);
  return { point, distanceKm, score: scoreForDistance(distanceKm) };
}

/** Index des Rundensiegers, oder null bei Gleichstand bzw. Einzelspieler. */
export function roundWinner(round: Round): number | null {
  const guesses = round.guesses;
  if (guesses.length < 2 || guesses.some((g) => !g)) return null;
  const [a, b] = guesses as Guess[];
  if (Math.abs(a.distanceKm - b.distanceKm) < 0.5) return null;
  return a.distanceKm < b.distanceKm ? 0 : 1;
}

export class Game {
  readonly mode: GameMode;
  readonly players: Player[];
  rounds = $state<Round[]>([]);
  roundIndex = $state(0);
  playerIndex = $state(0);
  phase = $state<Phase>('guess');
  /** Noch nicht bestätigter Pin des aktuellen Spielers. */
  pending = $state<LatLon | null>(null);

  constructor(config: GameConfig, random: () => number = Math.random) {
    this.mode = getMode(config.modeId);
    this.players = config.players;
    const targets = pickTargets(this.mode.targets(), config.rounds, random);
    this.rounds = targets.map((target) => ({ target, guesses: config.players.map(() => null) }));
  }

  get round(): Round {
    return this.rounds[this.roundIndex];
  }
  get isMultiplayer() {
    return this.players.length > 1;
  }
  get isLastRound() {
    return this.roundIndex === this.rounds.length - 1;
  }

  place(point: LatLon) {
    if (this.phase === 'guess') this.pending = point;
  }

  confirm() {
    if (this.phase !== 'guess' || !this.pending) return;
    this.round.guesses[this.playerIndex] = measureGuess(this.pending, this.round.target);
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

  /** Gesamtsieger im 2-Spieler-Modus: meiste Rundensiege, bei Gleichstand weniger Gesamt-km. */
  winner(): number | null {
    if (!this.isMultiplayer) return null;
    const [a, b] = this.totals();
    if (a.wins !== b.wins) return a.wins > b.wins ? 0 : 1;
    if (Math.abs(a.km - b.km) < 0.5) return null;
    return a.km < b.km ? 0 : 1;
  }
}
