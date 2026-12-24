import { describe, expect, it, vi } from 'vitest';
import { pickTargets, REGIONS, CATEGORIES, targetPool } from '../modes';
import { OnlineGame } from './game.svelte';
import { deriveView, normalizeCode, randomCode, seatList, type RoomData } from './room';

describe('Raumcode', () => {
  it('ist nach dem Vereinheitlichen unverändert', () => {
    for (let i = 0; i < 50; i++) {
      const code = randomCode();
      expect(code).toHaveLength(5);
      expect(normalizeCode(code.toLowerCase())).toBe(code);
    }
    expect(normalizeCode(' k7-xq 2zz')).toBe('K7XQ2');
  });
});

describe('Ziel-IDs', () => {
  it('sind je Modus eindeutig, ohne Trennzeichen und passen in die Datenbank-Regel', () => {
    for (const r of REGIONS)
      for (const c of CATEGORIES) {
        const ids = targetPool(r.id, c.id, 'medium').map((t) => t.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.some((id) => id.includes('|'))).toBe(false);
        expect(Math.max(0, ...ids.map((id) => id.length)) * 21).toBeLessThan(2000);
      }
  });
});

it('seatList kommt mit Array, Objekt und Lücken zurecht', () => {
  const s = (uid: string) => ({ uid, name: uid, online: true });
  const room = (seats: unknown) => ({ seats }) as RoomData;
  expect(seatList(room([s('a'), null, s('c')])).map((x) => x.index)).toEqual([0, 2]);
  expect(seatList(room({ 1: s('b'), 0: s('a') })).map((x) => x.uid)).toEqual(['a', 'b']);
});

describe('deriveView', () => {
  const view = (a: object, b: object) => deriveView({ a, b }, ['a', 'b'], 'a', 3);
  it('führt durch eine Runde', () => {
    expect(view({}, {})).toEqual({ phase: 'guess', round: 0 });
    expect(view({}, { done: 1 })).toEqual({ phase: 'guess', round: 0 });
    expect(view({ done: 1 }, {})).toEqual({ phase: 'waiting', round: 0 });
    expect(view({ done: 1 }, { done: 1 })).toEqual({ phase: 'reveal', round: 0 });
  });
  it('startet die nächste Runde erst, wenn beide weitergetippt haben', () => {
    expect(view({ done: 1, ready: 1 }, { done: 1 })).toEqual({ phase: 'reveal', round: 0 });
    expect(view({ done: 1, ready: 1 }, { done: 1, ready: 1 })).toEqual({ phase: 'guess', round: 1 });
  });
  it('zeigt das Endergebnis, ohne auf den anderen zu warten', () => {
    expect(view({ done: 3, ready: 3 }, { done: 3, ready: 2 }).phase).toBe('finished');
    expect(view({ done: 3, ready: 2 }, { done: 3, ready: 3 })).toEqual({ phase: 'reveal', round: 2 });
  });
});

describe('OnlineGame', () => {
  const config = {
    region: 'world' as const,
    category: 'capitals' as const,
    difficulty: 'medium' as const,
    rounds: 2,
    players: [
      { name: 'A', color: '#000' },
      { name: 'B', color: '#fff' },
    ],
  };
  const make = () => {
    const actions = { guess: vi.fn(), ready: vi.fn() };
    const targets = pickTargets(targetPool('world', 'capitals', 'medium'), 2);
    return { game: new OnlineGame(config, targets, 1, actions), actions, targets };
  };
  it('deckt erst auf, wenn der Pin des Gegners da ist', () => {
    const { game, actions, targets } = make();
    game.place(targets[0]);
    game.confirm();
    expect(actions.guess).toHaveBeenCalledWith(0, expect.objectContaining({ lat: targets[0].lat }));
    expect(game.phase).toBe('waiting');
    game.apply({ phase: 'reveal', round: 0 });
    expect(game.phase).toBe('waiting');
    game.setGuess(0, 0, null);
    game.apply({ phase: 'reveal', round: 0 });
    expect(game.phase).toBe('reveal');
    expect(game.totals()[1].wins).toBe(1);
    game.next();
    expect(actions.ready).toHaveBeenCalledWith(1);
    expect(game.phase).toBe('reveal');
  });
  it('wertet eine Aufgabe des Gegners als Sieg', () => {
    const { game } = make();
    game.forfeit = true;
    expect(game.winner()).toBe(1);
  });
});
