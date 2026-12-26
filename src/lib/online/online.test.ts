import { describe, expect, it, vi } from 'vitest';
import { pickTargets, REGIONS, CATEGORIES, targetPool, validConfig } from '../modes';
import { OnlineGame } from './game.svelte';
import { roundRanking, roundWinner } from '../game.svelte';
import { deriveView, isWatching, lastGame, listNames, normalizeCode, randomCode, seatList, type RoomData } from './room';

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

it('erkennt, wer nach der letzten Partie noch beim Ergebnis ist', () => {
  const room = (r: object) => r as RoomData;
  expect(lastGame(room({}))).toBe(-1);
  expect(isWatching(room({}), 'a')).toBe(false);
  // Firebase liefert Partien ab Nummer 0 als Array.
  const r = room({ games: [{ targets: 'x' }, { targets: 'y' }], progress: [{ c: { done: 1 } }, { a: { done: 1, again: true }, b: { done: 1 } }] });
  expect(lastGame(r)).toBe(1);
  expect(['a', 'b', 'c'].map((u) => isWatching(r, u))).toEqual([false, true, false]);
});

it('validConfig ersetzt eine Kategorie, die es in der Region nicht gibt', () => {
  for (const r of REGIONS)
    for (const c of CATEGORIES) {
      const v = validConfig({ region: r.id, category: c.id, difficulty: 'hard', rounds: 5 });
      expect(v).toMatchObject({ region: r.id, difficulty: 'hard', rounds: 5 });
      expect(targetPool(v.region, v.category, 'medium').length).toBeGreaterThan(0);
    }
  expect(validConfig({})).toEqual({ region: 'world', category: 'capitals', difficulty: 'medium', rounds: 10 });
});

describe('deriveView', () => {
  const view = (a: object, b: object) => deriveView({ a, b }, ['a', 'b'], 'a', 3);
  it('führt durch eine Runde', () => {
    expect(view({}, {})).toMatchObject({ phase: 'guess', round: 0, missed: [] });
    expect(view({}, { done: 1 })).toMatchObject({ phase: 'guess', round: 0, missed: [] });
    expect(view({ done: 1 }, {})).toMatchObject({ phase: 'waiting', round: 0, missed: [] });
    expect(view({ done: 1 }, { done: 1 })).toMatchObject({ phase: 'reveal', round: 0, missed: [] });
  });
  it('startet die nächste Runde erst, wenn beide weitergetippt haben', () => {
    expect(view({ done: 1, ready: 1 }, { done: 1 })).toMatchObject({ phase: 'reveal', round: 0, missed: [] });
    expect(view({ done: 1, ready: 1 }, { done: 1, ready: 1 })).toMatchObject({ phase: 'guess', round: 1, missed: [] });
  });
  it('zeigt das Endergebnis, ohne auf den anderen zu warten', () => {
    expect(view({ done: 3, ready: 3 }, { done: 3, ready: 2 }).phase).toBe('finished');
    expect(view({ done: 3, ready: 2 }, { done: 3, ready: 3 })).toMatchObject({ phase: 'reveal', round: 2, missed: [] });
  });
});

describe('deriveView in der Party', () => {
  const a = { done: 2, ready: 2 };
  const b = { done: 2, ready: 2 };
  const c = { done: 1, ready: 1 };
  it('wartet nicht auf Abwesende', () => {
    expect(deriveView({ a, b, c }, ['a', 'b', 'c'], 'a', 5)).toMatchObject({ phase: 'waiting', round: 1 });
    expect(deriveView({ a, b, c }, ['a', 'b'], 'a', 5)).toMatchObject({ phase: 'guess', round: 2 });
    expect(deriveView({ a: { done: 3, ready: 2 }, b: { done: 3, ready: 2 }, c }, ['a', 'b'], 'a', 5).phase).toBe('reveal');
  });
  it('springt nicht zurück, wenn ein Nachzügler wieder da ist', () => {
    expect(deriveView({ a, b, c }, ['a', 'b', 'c'], 'a', 5, 2)).toMatchObject({ phase: 'guess', round: 2 });
  });
  it('bringt den Nachzügler zur laufenden Runde und meldet versäumte', () => {
    const p = { a: { done: 4, ready: 3 }, b: { done: 3, ready: 3 }, c };
    expect(deriveView(p, ['a', 'b', 'c'], 'c', 5)).toEqual({ phase: 'guess', round: 3, missed: [1, 2] });
  });
});

it('listNames fasst lange Listen zusammen', () => {
  const l = (...n: string[]) => listNames(n.map((name) => ({ name })));
  expect(l('Anna')).toBe('Anna');
  expect(l('Anna', 'Ben', 'Cleo')).toBe('Anna, Ben und Cleo');
  expect(l('A', 'B', 'C', 'D')).toBe('4 Spieler');
});

describe('Party-Wertung', () => {
  it('reiht nach Punkten, auch wenn jemand Runden versäumt', () => {
    const players = ['A', 'B', 'C'].map((name) => ({ name, color: '#000' }));
    const targets = pickTargets(targetPool('world', 'capitals', 'medium'), 2);
    const config = { region: 'world', category: 'capitals', difficulty: 'medium', rounds: 2, players } as const;
    const game = new OnlineGame({ ...config, players }, targets, 0, { guess: vi.fn(), ready: vi.fn() });
    const near = { lat: targets[0].lat, lon: targets[0].lon };
    const far = { lat: -targets[0].lat, lon: targets[0].lon > 0 ? targets[0].lon - 180 : targets[0].lon + 180 };
    game.setGuess(0, 2, near);
    game.setGuess(0, 0, far);
    expect(roundRanking(game.rounds[0])).toEqual([2, 0]);
    expect(roundWinner(game.rounds[0])).toBe(2);
    expect(game.standings()[0]).toBe(2);
    expect(game.winner()).toBe(2);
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
    game.apply({ phase: 'reveal', round: 0, missed: [] }, [0, 1]);
    expect(game.phase).toBe('waiting');
    game.setGuess(0, 0, null);
    game.apply({ phase: 'reveal', round: 0, missed: [] }, [0, 1]);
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
