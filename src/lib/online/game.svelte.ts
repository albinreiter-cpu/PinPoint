import { Game, measureGuess, type GameConfig } from '../game.svelte';
import type { LatLon, Target } from '../types';
import type { OnlineView } from './room';

export interface OnlineActions {
  guess(round: number, point: LatLon | null): void;
  ready(roundsSeen: number): void;
}

/** Spiel über mehrere Geräte: Der eigene Spieler rät lokal, alles Weitere kommt über apply() aus dem Raum. */
export class OnlineGame extends Game {
  /** Alle anderen haben vor dem Ende aufgegeben; dieser Spieler gewinnt kampflos. */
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

  /** expected: Spieler, die in dieser Runde gesetzt haben. Aufgedeckt wird erst, wenn ihre Pins angekommen sind. */
  apply(view: OnlineView, expected: number[]) {
    const complete = expected.every((i) => this.rounds[view.round].guesses[i]);
    this.roundIndex = view.round;
    this.phase = view.phase === 'reveal' && !complete ? 'waiting' : view.phase;
  }

  override winner(): number | null {
    // In einer Party gilt auch dann der Punktestand.
    return this.forfeit && !this.isParty ? this.playerIndex : super.winner();
  }
}
