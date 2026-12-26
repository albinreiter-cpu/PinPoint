import { describe, expect, it } from 'vitest';
import { distanceToAreaKm, haversineKm, recenterAcrossSeam } from './geo';
import { AREA_BONUS, scoreForDistance } from './scoring';
import { Game, measureGuess } from './game.svelte';
import places from '../data/places.json';
import { categoriesFor, DIFFICULTIES, pickTargets, REGIONS, targetPool } from './modes';
import { areaById } from './areas';
import type { Target } from './types';

const VIENNA = { lat: 48.2082, lon: 16.3738 };
const GRAZ = { lat: 47.0707, lon: 15.4395 };
const BRATISLAVA = { lat: 48.1486, lon: 17.1077 };

describe('geo', () => {
  it('berechnet Wien–Graz ungefähr richtig', () => {
    expect(haversineKm(VIENNA, GRAZ)).toBeGreaterThan(140);
    expect(haversineKm(VIENNA, GRAZ)).toBeLessThan(150);
  });
  it('gibt 0 km, wenn der Pin im Land liegt', () => {
    const austria = areaById('countries', 'AUT')!;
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
  it('ist in kleinen Regionen strenger', () => {
    expect(scoreForDistance(300, 400)).toBeLessThan(scoreForDistance(300, 1500));
  });
});

describe('Bonus', () => {
  const wien = targetPool('world', 'capitals', 'medium').find((t) => t.name === 'Wien')!;
  it('gibt Bonus, wenn der Pin im richtigen Land liegt', () => {
    const g = measureGuess(GRAZ, wien);
    expect(g.bonus).toBe(AREA_BONUS);
    expect(g.score).toBe(scoreForDistance(g.distanceKm) + AREA_BONUS);
  });
  it('gibt keinen Bonus im Nachbarland, auch wenn es näher ist', () => {
    const g = measureGuess(BRATISLAVA, wien);
    expect(g.bonus).toBe(0);
  });
  it('gibt Bonus für den richtigen US-Bundesstaat', () => {
    const sac = targetPool('usa', 'capitals', 'medium').find((t) => t.name === 'Sacramento')!;
    const la = { lat: 34.05, lon: -118.24 };
    expect(measureGuess(la, sac).bonus).toBe(AREA_BONUS);
  });
  it('wertet abgelaufene Zeit mit 0 Punkten', () => {
    expect(measureGuess(null, wien).score).toBe(0);
  });
});

describe('modes', () => {
  it('liefert für jede Kombination Ziele mit gültigen Koordinaten und Gebieten', () => {
    for (const r of REGIONS)
      for (const c of categoriesFor(r.id))
        for (const d of DIFFICULTIES) {
          const pool = targetPool(r.id, c.id, d.id);
          expect(pool.length, `${r.id}/${c.id}/${d.id}`).toBeGreaterThanOrEqual(8);
          expect(new Set(pool.map((t) => t.id)).size).toBe(pool.length);
          for (const t of pool) {
            expect(Math.abs(t.lat)).toBeLessThanOrEqual(90);
            expect(Math.abs(t.lon)).toBeLessThanOrEqual(180);
            if (t.area) expect(areaById(t.area.layer, t.area.id), t.name).toBeTruthy();
            if (t.bonusArea) expect(areaById(t.bonusArea.layer, t.bonusArea.id), t.name).toBeTruthy();
          }
        }
  });
  it('hat bei Leicht nur bekannte Ziele', () => {
    const easy = targetPool('europe', 'areas', 'easy').map((t) => t.name);
    const all = targetPool('europe', 'areas', 'medium');
    expect(easy.length).toBeLessThan(all.length);
    expect(easy).toContain('Deutschland');
    expect(easy).not.toContain('Liechtenstein');
  });
  it('bietet Skigebiete nur in Regionen mit genug Zielen an', () => {
    expect(categoriesFor('europe').map((c) => c.id)).toContain('ski');
    expect(categoriesFor('usa').map((c) => c.id)).toContain('ski');
    expect(categoriesFor('africa').map((c) => c.id)).not.toContain('ski');
    expect(categoriesFor('africa').map((c) => c.id)).toContain('sights');
  });
  it('hat jede Sehenswürdigkeit und jedes Skigebiet im richtigen Land bzw. Bundesstaat', () => {
    for (const p of places as { name: string; countryId: string; stateId?: string; lat: number; lon: number }[]) {
      const country = areaById('countries', p.countryId);
      expect(country, p.name).toBeTruthy();
      // Toleranz wegen vereinfachter Küsten (kleine Inseln, Hafenstädte)
      expect(distanceToAreaKm(p, country!), p.name).toBeLessThan(40);
      if (p.stateId) expect(distanceToAreaKm(p, areaById('states', p.stateId)!), p.name).toBeLessThan(10);
    }
  });
  it('gibt den Bonus auch direkt am Ziel auf einer Insel, die die Karte nicht zeigt', () => {
    const bora = targetPool('oceania', 'sights', 'medium').find((t) => t.name === 'Bora Bora')!;
    expect(measureGuess({ lat: -16.5, lon: -151.74 }, bora).bonus).toBe(AREA_BONUS);
  });
  it('umfasst in Mittel- & Südamerika auch Mexiko und die Karibik, aber nicht USA und Kanada', () => {
    const areas = targetPool('latin-america', 'areas', 'medium').map((t) => t.name);
    expect(areas).toHaveLength(33);
    for (const name of ['Mexiko', 'Kuba', 'Panama', 'Brasilien', 'Chile']) expect(areas).toContain(name);
    for (const name of ['Vereinigte Staaten', 'Kanada']) expect(areas).not.toContain(name);
    expect(targetPool('latin-america', 'capitals', 'medium')).toHaveLength(33);
    expect(targetPool('latin-america', 'sights', 'medium').map((t) => t.name)).toContain('Machu Picchu');
  });
  it('hat 50 Bundesstaaten und 50 Hauptstädte', () => {
    expect(targetPool('usa', 'areas', 'medium')).toHaveLength(50);
    expect(targetPool('usa', 'capitals', 'medium')).toHaveLength(50);
  });
  it('zieht verschiedene Ziele', () => {
    const picked = pickTargets(targetPool('world', 'capitals', 'medium'), 10);
    expect(new Set(picked.map((p) => p.id)).size).toBe(10);
  });
  it('liegt der Referenzpunkt eines Landes im Land', () => {
    const t = targetPool('world', 'areas', 'medium').find((x) => x.name === 'Österreich')!;
    expect(measureGuess({ lat: t.lat, lon: t.lon }, t).distanceKm).toBe(0);
  });
});

describe('Game', () => {
  it('spielt eine Hot-Seat-Runde durch', () => {
    const game = new Game({
      region: 'world',
      category: 'capitals',
      difficulty: 'medium',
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
    game.timeout();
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
  it('begrenzt die Runden auf die Anzahl der Ziele', () => {
    const game = new Game({
      region: 'oceania',
      category: 'areas',
      difficulty: 'easy',
      rounds: 50,
      players: [{ name: 'A', color: 'red' }],
    });
    expect(game.rounds.length).toBe(13);
  });
  it('wertet Gebiets-Ziele mit 0 km, wenn der Pin drin ist', () => {
    const t: Target = { id: 'x', name: 'Österreich', lat: 47.5, lon: 14.5, rank: 1, area: { layer: 'countries', id: 'AUT' } };
    expect(measureGuess(GRAZ, t).score).toBe(1000);
  });
});

describe('Datumsgrenze', () => {
  it('misst über die Datumsgrenze den kurzen Weg', () => {
    const apia = targetPool('world', 'capitals', 'medium').find((t) => t.name === 'Apia')!;
    const suva = { lat: -18.14, lon: 178.44 };
    expect(measureGuess(suva, apia).distanceKm).toBeGreaterThan(1100);
    expect(measureGuess(suva, apia).distanceKm).toBeLessThan(1200);
  });
  it('dreht die Karte nur, wenn Punkte auf beiden Seiten der Naht liegen', () => {
    // Mitte 11° O → Naht bei 169° W
    expect(recenterAcrossSeam([16, 48], 11)).toBeNull();
    expect(recenterAcrossSeam([178, -175], 11)).toBeNull(); // Fidschi + Tonga: beide rechts der Naht
    const c = recenterAcrossSeam([-157, 178], 11)!; // Hawaii + Fidschi: über die Naht
    expect(c).toBeCloseTo(-169.5, 1); // Mitte zwischen 178° O und 157° W
  });
});
