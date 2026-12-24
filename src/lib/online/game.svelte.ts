import { Game, measureGuess, type GameConfig } from '../game.svelte';
import type { LatLon, Target } from '../types';
import type { OnlineView } from './room';

export interface OnlineActions {
  guess(round: number, point: LatLon | null): void;
  ready(roundsSeen: number): void;
}

/** Spiel über zwei Geräte: Der eigene Spieler rät lokal, alles Weitere kommt über apply() aus dem Raum. */
export class OnlineGame extends Game {
  /** Ein Gegner hat vor dem Ende aufgegeben; dieser Spieler gewinnt kampflos. */
  forfeit = $state(false);
  private actions: OnlineActions;

  constructor(config: GameConfig, targets: Target[], me: number, actions: OnlineActions) {
    super(config, Math.random, targets);
    this.playerIndex = me;
    this.actions = actions;
  }

  protected override commit(point: LatLon | null) {
    this.setGuess(this.roundIndex, this.playerIndex, point);
    this.pending = null;
    this.phase = 'waiting';
    this.actions.guess(this.roundIndex, point);
  }

  override next() {
    if (this.phase === 'reveal') this.actions.ready(this.roundIndex + 1);
  }

  setGuess(round: number, player: number, point: LatLon | null) {
    const r = this.rounds[round];
    if (r && !r.guesses[player]) r.guesses[player] = measureGuess(point, r.target, this.region.decayKm);
  }

  apply(view: OnlineView) {
    // Aufdecken erst, wenn auch die Pins der anderen angekommen sind.
    const complete = this.rounds[view.round].guesses.every((g) => g);
    this.roundIndex = view.round;
    this.phase = view.phase === 'reveal' && !complete ? 'waiting' : view.phase;
  }

  override winner(): number | null {
    return this.forfeit ? this.playerIndex : super.winner();
  }
}
