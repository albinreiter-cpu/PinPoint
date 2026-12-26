import { beforeEach, describe, expect, it, vi } from 'vitest';
import { measureGuess } from './game.svelte';
import { REGIONS, targetPool } from './modes';
import { answerOptions, isKnown, mistakesIn, recordAnswer, requeue } from './practice';
import { loadFill, saveFill } from './storage';

const GRAZ = { lat: 47.0707, lon: 15.4395 };
const find = (category: 'areas' | 'capitals', name: string) =>
  targetPool('world', category, 'medium').find((t) => t.name === name)!;

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
});

describe('Fehler merken', () => {
  it('erkennt, was gewusst war', () => {
    const known = (p: typeof GRAZ | null, t = find('areas', 'Österreich')) => isKnown(measureGuess(p, t), t);
    expect(known(GRAZ)).toBe(true);
    expect(known({ lat: 48.1486, lon: 17.1077 })).toBe(false); // Bratislava: nah, aber falsches Land
    expect(known(null)).toBe(false);
    expect(known(GRAZ, find('capitals', 'Wien'))).toBe(true);
    expect(known({ lat: 52.52, lon: 13.4 }, find('capitals', 'Wien'))).toBe(false);
  });
  it('vergisst einen Fehler erst nach zwei richtigen Antworten in Folge', () => {
    const { id } = find('areas', 'Österreich');
    const open = () => mistakesIn('europe').some((t) => t.id === id);
    recordAnswer(id, true);
    expect(open()).toBe(false);
    recordAnswer(id, false);
    recordAnswer(id, true);
    recordAnswer(id, false);
    recordAnswer(id, true);
    expect(open()).toBe(true);
    recordAnswer(id, true);
    expect(open()).toBe(false);
  });
  it('ordnet Fehler den Regionen zu, die häufigsten zuerst', () => {
    recordAnswer(find('capitals', 'Wien').id, false);
    recordAnswer(find('areas', 'Österreich').id, false);
    recordAnswer(find('areas', 'Österreich').id, false);
    expect(mistakesIn('europe').map((t) => t.name)).toEqual(['Österreich', 'Wien']);
    expect(mistakesIn('world')).toHaveLength(2);
    expect(mistakesIn('africa')).toHaveLength(0);
  });
});

describe('Abfrage', () => {
  it('reiht wieder ein', () => {
    expect(requeue([1, 2, 3, 4, 5], 3)).toEqual([2, 3, 4, 1, 5]);
    expect(requeue([1, 2, 3])).toEqual([2, 3, 1]);
    expect(requeue([1], 3)).toEqual([1]);
  });
  it('bietet vier verschiedene Antworten inklusive der richtigen', () => {
    for (const r of REGIONS)
      for (const category of ['areas', 'capitals'] as const) {
        const pool = targetPool(r.id, category, 'medium');
        for (const t of pool) {
          const options = answerOptions(t, pool);
          expect(options).toContain(t);
          expect(new Set(options.map((o) => o.name)).size, t.name).toBe(4);
        }
      }
  });
  it('kennt zu jedem Gebiet die Hauptstadt', () => {
    for (const r of REGIONS) {
      const capitals = targetPool(r.id, 'capitals', 'medium');
      for (const t of targetPool(r.id, 'areas', 'medium'))
        expect(capitals.filter((c) => c.bonusArea!.id === t.area!.id), t.name).toHaveLength(1);
    }
  });
  it('speichert den Zwischenstand pro Region', () => {
    saveFill('europe', { found: ['a'], missed: [] });
    expect(loadFill('europe').found).toEqual(['a']);
    expect(loadFill('asia').found).toEqual([]);
  });
});
