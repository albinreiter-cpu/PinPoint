import { describe, expect, it } from 'vitest';
import { distanceToAreaKm, haversineKm } from './geo';
import { scoreForDistance } from './scoring';
import { Game, measureGuess } from './game.svelte';
import { MODES, pickTargets } from './modes';
import { countryById } from './world';

const VIENNA = { lat: 48.2082, lon: 16.3738 };
const GRAZ = { lat: 47.0707, lon: 15.4395 };

describe('geo', () => {
  it('berechnet Wien–Graz ungefähr richtig', () => {
    expect(haversineKm(VIENNA, GRAZ)).toBeGreaterThan(140);
    expect(haversineKm(VIENNA, GRAZ)).toBeLessThan(150);
  });
  it('gibt 0 km, wenn der Pin im Land liegt', () => {
    const austria = countryById('AUT')!;
    expect(distanceToAreaKm(GRAZ, austria)).toBe(0);
    const munich = { lat: 48.137, lon: 11.575 };
    expect(distanceToAreaKm(munich, austria)).toBeGreaterThan(20);
    expect(distanceToAreaKm(munich, austria)).toBeLessThan(120);
  });
});

describe('scoring', () => {
  it('gibt volle Punkte nahe am Ziel und weniger weiter weg', () => {
    expect(scoreForDistance(5)).toBe(1000);
    expect(scoreForDistance(500)).toBeLessThan(1000);
    expect(scoreForDistance(5000)).toBeLessThan(scoreForDistance(500));
  });
});

describe('modes', () => {
  it('hat Hauptstädte mit Koordinaten', () => {
    const t = MODES[0].targets();
    expect(t.length).toBeGreaterThan(180);
    const wien = t.find((x) => x.name === 'Wien')!;
    expect(haversineKm(wien, VIENNA)).toBeLessThan(10);
    for (const x of t) {
      expect(Math.abs(x.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(x.lon)).toBeLessThanOrEqual(180);
    }
  });
  it('zieht verschiedene Ziele', () => {
    const picked = pickTargets(MODES[0].targets(), 10);
    expect(new Set(picked.map((p) => p.id)).size).toBe(10);
  });
});

describe('Game', () => {
  it('spielt eine Hot-Seat-Runde durch', () => {
    const game = new Game({
      modeId: 'capitals-world',
      rounds: 2,
      players: [
        { name: 'A', color: 'red' },
        { name: 'B', color: 'blue' },
      ],
    });
    const target = game.round.target;
    game.place({ lat: target.lat, lon: target.lon });
    game.confirm();
    expect(game.phase).toBe('handover');
    game.ready();
    game.place({ lat: target.lat + 10, lon: target.lon });
    game.confirm();
    expect(game.phase).toBe('reveal');
    expect(game.totals()[0].wins).toBe(1);
    game.next();
    expect(game.phase).toBe('handover');
    expect(game.roundIndex).toBe(1);
    game.ready();
    game.place({ lat: 0, lon: 0 });
    game.confirm();
    game.ready();
    game.place({ lat: 0, lon: 0 });
    game.confirm();
    game.next();
    expect(game.phase).toBe('finished');
    expect(game.winner()).toBe(0);
  });
  it('misst einen perfekten Treffer mit voller Punktzahl', () => {
    const g = measureGuess(VIENNA, { id: 'x', name: 'Wien', lat: VIENNA.lat, lon: VIENNA.lon });
    expect(g.score).toBe(1000);
  });
});
