import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const NOW = { '.sv': 'timestamp' };
const DAY = 24 * 60 * 60 * 1000;
const ROOM = 'rooms/K7XQ2';
let env: RulesTestEnvironment;

const as = (uid: string) => env.authenticatedContext(uid).database();
const seat = (uid: string, online = true) => ({ uid, name: uid, online });
const newRoom = (uid: string) => ({
  pub: {
    host: uid,
    created: NOW,
    size: '2',
    config: { region: 'world', category: 'capitals', difficulty: 'medium', rounds: 5 },
    seats: { 0: seat(uid) },
  },
});
const create = () => as('host').ref(ROOM).set(newRoom('host'));
const join = (uid: string, i = 1) => as(uid).ref(`${ROOM}/pub/seats/${i}`).set(seat(uid));
const start = () => as('host').ref(ROOM).update({ 'pub/games/0': { targets: 'a|b' }, 'pub/current': 0 });
const guess = (uid: string, round = 0, point: object = { lat: 48, lon: 16 }) =>
  as(uid)
    .ref(ROOM)
    .update({ [`guesses/0/${round}/${uid}`]: point, [`pub/progress/0/${uid}/done`]: round + 1 });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-pinpoint',
    database: { host: '127.0.0.1', port: 9000, rules: readFileSync('database.rules.json', 'utf8') },
  });
});
beforeEach(() => env.clearDatabase());
afterAll(() => env.cleanup());

describe('Räume', () => {
  it('legt Räume nur angemeldet und im eigenen Namen an', async () => {
    await assertFails(env.unauthenticatedContext().database().ref(ROOM).set(newRoom('host')));
    await assertFails(as('eve').ref(ROOM).set(newRoom('host')));
    await assertFails(as('host').ref('rooms/kurz').set(newRoom('host')));
    await assertSucceeds(create());
  });
  it('überschreibt keinen aktiven, aber einen abgelaufenen Raum', async () => {
    await create();
    await assertFails(as('eve').ref(ROOM).set(newRoom('eve')));
    await env.withSecurityRulesDisabled((c) => c.database().ref(`${ROOM}/pub/created`).set(Date.now() - 2 * DAY));
    await assertSucceeds(as('eve').ref(ROOM).set(newRoom('eve')));
  });
  it('löscht nur der Ersteller', async () => {
    await create();
    await join('guest');
    await assertFails(as('guest').ref(ROOM).remove());
    await assertSucceeds(as('host').ref(ROOM).remove());
  });
  it('lässt Räume nicht auflisten und nichts daneben schreiben', async () => {
    await assertFails(as('eve').ref('rooms').get());
    await assertFails(as('eve').ref('sonstwas').set(1));
    await create();
    await assertFails(as('host').ref(`${ROOM}/pub/extra`).set(1));
    await assertFails(as('eve').ref(`${ROOM}/pub/config/rounds`).set(1));
  });
});

describe('Plätze', () => {
  beforeEach(create);
  it('erlaubt genau so viele Spieler wie vorgesehen', async () => {
    await assertSucceeds(join('guest'));
    await assertFails(join('eve'));
    await assertFails(join('eve', 2));
    await assertFails(join('eve', 0));
  });
  it('gibt in der Lobby den Platz eines Spielers frei, der offline ist, aber nie den des Erstellers', async () => {
    await join('guest');
    await as('guest').ref(`${ROOM}/pub/seats/1/online`).set(false);
    await assertSucceeds(join('eve'));
    await as('host').ref(`${ROOM}/pub/seats/0/online`).set(false);
    await assertFails(join('mallory', 0));
  });
  it('sperrt den Beitritt nach dem Start, auch wenn jemand offline ist', async () => {
    await join('guest');
    await start();
    await as('guest').ref(`${ROOM}/pub/seats/1/online`).set(false);
    await assertFails(join('eve'));
    await assertSucceeds(as('guest').ref(`${ROOM}/pub/seats/1/online`).set(true));
    await assertSucceeds(as('guest').ref(`${ROOM}/pub/seats/1`).update({ left: true, online: false }));
  });
  it('weist zu lange Namen ab', async () => {
    await assertFails(as('guest').ref(`${ROOM}/pub/seats/1`).set({ uid: 'guest', name: 'x'.repeat(17), online: true }));
  });
});

describe('Spiel', () => {
  beforeEach(async () => {
    await create();
    await join('guest');
  });
  it('startet nur der Ersteller, und Ziele bleiben fix', async () => {
    await assertFails(as('guest').ref(ROOM).update({ 'pub/games/0': { targets: 'a' }, 'pub/current': 0 }));
    await assertSucceeds(start());
    await assertFails(as('host').ref(`${ROOM}/pub/games/0`).set({ targets: 'x' }));
  });
  it('lässt die Einstellungen nur den Ersteller und nur in der Lobby ändern', async () => {
    const config = { region: 'europe', category: 'areas', difficulty: 'hard', rounds: 10 };
    const change = (uid: string, c: object | null = config) => as(uid).ref(`${ROOM}/pub/config`).set(c);
    await assertSucceeds(change('host'));
    await assertFails(change('guest'));
    await assertFails(change('host', { ...config, rounds: 99 }));
    await assertFails(change('host', null));
    await start();
    await assertFails(change('host'));
  });
  it('öffnet den Raum nach der Partie wieder', async () => {
    await start();
    const back = (uid: string) => ({ [`pub/progress/0/${uid}/again`]: true, 'pub/current': null });
    await assertFails(as('guest').ref(ROOM).update(back('guest')));
    await assertSucceeds(as('host').ref(ROOM).update(back('host')));
    await assertSucceeds(as('guest').ref(`${ROOM}/pub/progress/0/guest/again`).set(true));
    await assertSucceeds(as('host').ref(`${ROOM}/pub/config/rounds`).set(10));
    await as('guest').ref(`${ROOM}/pub/seats/1`).update({ left: true, online: false });
    await assertSucceeds(join('eve'));
    await assertSucceeds(as('host').ref(ROOM).update({ 'pub/games/1': { targets: 'c' }, 'pub/current': 1 }));
  });
  it('zeigt den Pin des Gegners erst nach dem eigenen', async () => {
    await start();
    await assertSucceeds(guess('host'));
    await assertFails(as('guest').ref(`${ROOM}/guesses/0/0`).get());
    await assertFails(as('guest').ref(`${ROOM}/guesses/0/0/host`).get());
    await assertSucceeds(guess('guest', 0, { none: true }));
    await assertSucceeds(as('guest').ref(`${ROOM}/guesses/0/0`).get());
  });
  it('lässt gesetzte Pins nicht ändern und keine fremden setzen', async () => {
    await start();
    await guess('host');
    await assertFails(guess('host', 0, { lat: 1, lon: 1 }));
    await assertFails(as('host').ref(`${ROOM}/guesses/0/0/host`).remove());
    await assertFails(as('host').ref(`${ROOM}/guesses/0/0/guest`).set({ lat: 1, lon: 1 }));
    await assertFails(as('host').ref(`${ROOM}/pub/progress/0/guest/done`).set(1));
    await assertFails(guess('guest', 0, { lat: 91, lon: 0 }));
    await assertFails(guess('guest', 0, { lat: 'x', lon: 0 }));
  });
  it('nimmt vor dem Start keine Pins an', async () => {
    await assertFails(guess('host'));
  });
});
