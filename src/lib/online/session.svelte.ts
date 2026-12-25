import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  signInAnonymously,
  browserLocalPersistence,
} from 'firebase/auth';
import {
  connectDatabaseEmulator,
  get,
  getDatabase,
  onDisconnect,
  onValue,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
  type Database,
} from 'firebase/database';
import { PLAYER_COLORS } from '../game.svelte';
import { pickTargets, targetPool } from '../modes';
import { clearActiveRoom, forgetOwnRoom, ownRoomsOlderThan, rememberOwnRoom, saveActiveRoom } from '../storage';
import type { LatLon, Target } from '../types';
import { activeConfig, useEmulator } from './config';
import { OnlineGame } from './game.svelte';
import { deriveView, isWatching, lastGame, randomCode, ROOM_SIZE, seatList, type RoomConfig, type RoomData } from './room';

/** Fehler mit einem Text, der direkt angezeigt werden kann. */
export class OnlineError extends Error {}

const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 12_000;
/** So lange wartet eine Party auf jemanden, der offline ist. */
export const OFFLINE_GRACE_MS = 20_000;

let connection: Promise<{ db: Database; uid: string }> | null = null;

function connect() {
  connection ??= (async () => {
    if (!activeConfig) throw new OnlineError('Der Online-Modus ist noch nicht eingerichtet.');
    const app = initializeApp(activeConfig);
    const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
    const db = getDatabase(app);
    if (useEmulator) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectDatabaseEmulator(db, '127.0.0.1', 9000);
    }
    await auth.authStateReady();
    const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
    return { db, uid: user.uid };
  })();
  // Nach einem Fehlschlag (z. B. offline) darf der nächste Versuch neu anmelden.
  connection.catch(() => (connection = null));
  return connection;
}

/** Firebase wartet ohne Internet endlos; für Aktionen mit Rückmeldung brechen wir nach einer Weile ab. */
function withTimeout<T>(p: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(
      () => reject(new OnlineError('Keine Verbindung zum Server. Bist du online?')),
      TIMEOUT_MS,
    );
    p.then(resolve, reject).finally(() => clearTimeout(t));
  });
}

const isDenied = (e: unknown) => /permission[_ ]denied/i.test(String((e as { code?: string })?.code ?? e));

export function errorText(e: unknown): string {
  if (e instanceof OnlineError) return e.message;
  console.error(e);
  if (/network-request-failed/.test(String(e))) return 'Keine Verbindung zum Server. Bist du online?';
  return 'Das hat leider nicht geklappt. Bitte versuche es noch einmal.';
}

export class OnlineSession {
  readonly code: string;
  readonly uid: string;
  room = $state.raw<RoomData | null>(null);
  game = $state.raw<OnlineGame | null>(null);
  connected = $state(true);
  /** Grund, warum die Sitzung zu Ende ist (Raum geschlossen, Platz verloren). */
  closed = $state<string | null>(null);

  readonly seats = $derived(this.room ? seatList(this.room) : []);
  readonly isHost = $derived.by(() => this.room?.host === this.uid);
  readonly hostName = $derived.by(() => this.seats.find((s) => s.uid === this.room?.host)?.name ?? '');
  readonly others = $derived.by(() => this.seats.filter((s) => s.uid !== this.uid));
  /** Alle, die den Raum nicht verlassen haben, samt Info, ob sie noch beim Ergebnis der letzten Partie sind. */
  readonly present = $derived(
    this.seats.filter((s) => !s.left).map((s) => ({ ...s, watching: isWatching(this.room!, s.uid) })),
  );
  readonly hasPlayed = $derived(!!this.room && lastGame(this.room) >= 0);
  /** Fortschritt der Partie, die dieses Gerät zeigt; bleibt auch, wenn der Ersteller schon in der Lobby ist. */
  private readonly progress = $derived.by(() => this.room?.progress?.[this.gameNo] ?? {});
  /** Zurück in der Lobby (bzw. noch nie aus ihr heraus). */
  readonly inLobby = $derived.by(() => !this.game || !!this.progress[this.uid]?.again);
  readonly rematchOffers = $derived(this.others.filter((s) => this.progress[s.uid]?.again));
  /** Mitspieler der laufenden Partie, die noch dabei sind. */
  readonly opponents = $derived.by(() => this.others.filter((s) => !s.left && this.players.includes(s.uid)));
  /** Mitspieler der laufenden Partie, die gegangen sind. */
  readonly departed = $derived.by(() => this.others.filter((s) => s.left && this.players.includes(s.uid)));
  /** Mitspieler, die in der aktuellen Runde schon gesetzt haben. */
  readonly othersDone = $derived.by(() => this.opponents.filter((s) => this.doneRounds(s.uid) > this.roundNo));
  /** Auf wen gerade gewartet wird: auf den Pin bzw. aufs Weitertippen. */
  readonly pendingGuess = $derived.by(() => this.awaited.filter((s) => this.doneRounds(s.uid) <= this.roundNo));
  readonly pendingNext = $derived.by(() =>
    this.awaited.filter((s) => (this.progress[s.uid]?.ready ?? 0) <= this.roundNo),
  );
  readonly waitingForNext = $derived.by(() => (this.progress[this.uid]?.ready ?? 0) > (this.game?.roundIndex ?? 0));

  /** Teilnehmer der laufenden Partie, Reihenfolge wie in game.players. */
  private players = $state.raw<string[]>([]);
  /** Länger offline: Eine Party spielt ohne sie weiter, bis sie zurück sind. */
  private absent = $state.raw<string[]>([]);
  private readonly awaited = $derived.by(() => this.opponents.filter((s) => !this.absent.includes(s.uid)));
  private offlineSince = new Map<string, number>();
  private absentTimer: ReturnType<typeof setTimeout> | undefined;

  private db: Database;
  private gameNo = $state(-1);
  private starting = false;
  private announced = false;
  private returned = false;
  private stops: (() => void)[] = [];
  private guessStops = new Map<string, () => void>();

  private constructor(db: Database, uid: string, code: string) {
    this.db = db;
    this.uid = uid;
    this.code = code;
  }

  static async create(name: string, config: RoomConfig): Promise<OnlineSession> {
    const { db, uid } = await withTimeout(connect());
    for (const old of ownRoomsOlderThan(ROOM_TTL_MS)) {
      forgetOwnRoom(old);
      remove(ref(db, `rooms/${old}`)).catch(() => {});
    }
    for (let attempt = 0; ; attempt++) {
      const code = randomCode();
      try {
        await withTimeout(
          set(ref(db, `rooms/${code}`), {
            pub: {
              host: uid,
              created: serverTimestamp(),
              size: String(ROOM_SIZE),
              config,
              seats: { 0: { uid, name, online: true } },
            },
          }),
        );
        rememberOwnRoom(code);
        return new OnlineSession(db, uid, code).attach();
      } catch (e) {
        // Abgelehnt heißt meist: Code ist schon vergeben.
        if (!isDenied(e) || attempt >= 4) throw e;
      }
    }
  }

  /** Tritt einem Raum bei; wer schon einen Platz hat, kehrt ins laufende Spiel zurück. */
  static async join(code: string, name: string): Promise<OnlineSession> {
    const { db, uid } = await withTimeout(connect());
    const room = (await withTimeout(get(ref(db, `rooms/${code}/pub`)))).val() as RoomData | null;
    if (!room || room.created < Date.now() - ROOM_TTL_MS) {
      throw new OnlineError(`Den Raum ${code} gibt es nicht (mehr). Stimmt der Code?`);
    }
    const session = new OnlineSession(db, uid, code);
    const mine = seatList(room).find((s) => s.uid === uid);
    if (mine?.left && room.current !== undefined) {
      throw new OnlineError('Du hast diese Partie verlassen. Sobald alle wieder in der Lobby sind, kannst du zurück.');
    }
    if (mine?.left) await withTimeout(session.setSeat(mine.index, name));
    if (!mine) {
      if (seatList(room).some((s) => s.uid === room.host && s.left)) {
        throw new OnlineError(`Der Raum ${code} wurde geschlossen.`);
      }
      if (room.current !== undefined) {
        throw new OnlineError('Hier läuft gerade eine Partie. Danach kannst du in der Lobby einsteigen.');
      }
      if (!(await session.takeSeat(room, name))) throw new OnlineError('Dieser Raum ist schon voll.');
    }
    return session.attach();
  }

  private setSeat(index: number, name: string) {
    return set(this.path(`pub/seats/${index}`), { uid: this.uid, name, online: true });
  }

  private async takeSeat(room: RoomData, name: string): Promise<boolean> {
    const taken = new Map(seatList(room).map((s) => [s.index, s]));
    for (let i = 1; i < Number(room.size); i++) {
      if (taken.get(i)?.online) continue;
      try {
        await withTimeout(this.setSeat(i, name));
        return true;
      } catch (e) {
        if (!isDenied(e)) throw e;
      }
    }
    return false;
  }

  private get roundNo() {
    return this.game?.roundIndex ?? 0;
  }

  private doneRounds(uid: string) {
    return this.progress[uid]?.done ?? 0;
  }

  private path(p: string) {
    return ref(this.db, `rooms/${this.code}/${p}`);
  }

  private get mySeat() {
    return this.seats.find((s) => s.uid === this.uid);
  }

  private attach(): this {
    saveActiveRoom(this.code);
    this.stops.push(
      onValue(
        this.path('pub'),
        (snap) => {
          this.room = snap.val() as RoomData | null;
          this.sync();
        },
        () => this.end('Die Verbindung zum Raum wurde beendet.'),
      ),
      onValue(ref(this.db, '.info/connected'), (snap) => {
        this.connected = snap.val() === true;
        if (this.connected) this.announce();
      }),
    );
    return this;
  }

  /** Meldet diesen Spieler als online und hinterlegt am Server, was bei Verbindungsabbruch passieren soll. */
  private announce() {
    const seat = this.mySeat;
    if (!seat || seat.left) return;
    const online = this.path(`pub/seats/${seat.index}/online`);
    onDisconnect(online)
      .set(false)
      .then(() => set(online, true))
      .catch(() => {});
  }

  private sync() {
    const room = this.room;
    if (this.closed) return;
    if (!room) return this.end('Der Raum wurde geschlossen.');
    const seat = this.mySeat;
    if (!seat) return this.end('Dein Platz wurde inzwischen vergeben.');
    // Der erste Stand kann nach dem Verbindungsereignis kommen; außerdem kann eine alte, abgerissene
    // Verbindung uns nachträglich auf offline setzen.
    if (this.connected && !seat.left && (!this.announced || !seat.online)) {
      this.announced = true;
      this.announce();
    }
    if (room.current !== undefined && room.current !== this.gameNo && !this.openGame(room, room.current)) return;
    if (this.inLobby) {
      // Ohne den Ersteller kann niemand mehr starten. Wer noch beim Ergebnis ist, darf es zu Ende ansehen.
      if (!this.hostPresent()) return this.end(`${this.hostName} hat den Raum verlassen.`);
      // App nach der Partie neu geöffnet: Wir landen direkt in der Lobby, die anderen sollen das sehen.
      if (!this.game && !this.returned && isWatching(room, this.uid)) {
        this.returned = true;
        void this.send({ [`pub/progress/${lastGame(room)}/${this.uid}/again`]: true });
      }
      return;
    }
    this.updateGame();
  }

  private openGame(room: RoomData, no: number): boolean {
    const { region, category, difficulty } = room.config;
    let targets: (Target | undefined)[] = [];
    try {
      // „Mittel“ enthält alle Ziele.
      const byId = new Map(targetPool(region, category, 'medium').map((t) => [t.id, t]));
      targets = (room.games?.[no]?.targets ?? '').split('|').map((id) => byId.get(id));
    } catch {
      /* unbekannter Modus: gleiche Behandlung wie unbekannte Ziele */
    }
    if (!targets.length || targets.some((t) => !t)) {
      this.end('Ihr verwendet unterschiedliche Versionen. Bitte beide die App neu laden.');
      return false;
    }
    this.gameNo = no;
    this.stopGuesses();
    // Wer den Raum vor dieser Partie verlassen hat, spielt nicht mehr mit.
    const seats = seatList(room).filter((s) => !s.left || room.progress?.[no]?.[s.uid]);
    this.players = seats.map((s) => s.uid);
    this.game = new OnlineGame(
      {
        region,
        category,
        difficulty,
        rounds: targets.length,
        players: seats.map((s) => ({ name: s.name, color: PLAYER_COLORS[s.index % PLAYER_COLORS.length] })),
      },
      targets as Target[],
      seats.findIndex((s) => s.uid === this.uid),
      {
        guess: (round, point) => this.sendGuess(no, round, point),
        ready: (n) => this.send({ [`pub/progress/${no}/${this.uid}/ready`]: n }),
      },
    );
    return true;
  }

  private updateGame() {
    const game = this.game;
    if (!game || game.forfeit || this.inLobby) return;
    const mine = this.doneRounds(this.uid);
    for (let r = 0; r < Math.min(mine, game.rounds.length); r++) this.watchGuesses(this.gameNo, r);
    const total = game.rounds.length;
    if (!this.opponents.length && this.players.some((u) => this.doneRounds(u) < total)) {
      game.forfeit = true;
      game.phase = 'finished';
      return;
    }
    this.updateAbsent();
    const present = [this.uid, ...this.awaited.map((s) => s.uid)];
    const view = deriveView(this.progress, present, this.uid, total, game.roundIndex);
    if (view.missed.length) this.skipRounds(this.gameNo, view.missed);
    game.apply(
      view,
      this.players.flatMap((u, i) => (this.doneRounds(u) > view.round ? [i] : [])),
    );
  }

  /** Bestimmt, wer länger offline ist. Zu zweit (oder wenn sonst niemand da wäre) wird weiter gewartet. */
  private updateAbsent() {
    clearTimeout(this.absentTimer);
    const now = Date.now();
    const offline = this.opponents.filter((s) => !s.online).map((s) => s.uid);
    for (const uid of this.offlineSince.keys()) if (!offline.includes(uid)) this.offlineSince.delete(uid);
    for (const uid of offline) if (!this.offlineSince.has(uid)) this.offlineSince.set(uid, now);
    const until = offline.map((uid) => this.offlineSince.get(uid)! + OFFLINE_GRACE_MS);
    const absent = offline.filter((_, i) => until[i] <= now);
    const next = absent.length < this.opponents.length ? absent : [];
    if (next.join() !== this.absent.join()) this.absent = next;
    const upcoming = until.filter((t) => t > now);
    if (upcoming.length) this.absentTimer = setTimeout(() => this.updateGame(), Math.min(...upcoming) - now + 50);
  }

  private skipRounds(no: number, rounds: number[]) {
    const values: Record<string, unknown> = { [`pub/progress/${no}/${this.uid}/done`]: rounds.at(-1)! + 1 };
    for (const r of rounds) values[`guesses/${no}/${r}/${this.uid}`] = { none: true };
    void this.send(values);
  }

  private watchGuesses(no: number, round: number) {
    const key = `${no}/${round}`;
    if (this.guessStops.has(key)) return;
    const stop = onValue(
      this.path(`guesses/${key}`),
      (snap) => {
        const guesses = (snap.val() ?? {}) as Record<string, { lat: number; lon: number; none?: true }>;
        this.players.forEach((uid, i) => {
          const g = guesses[uid];
          if (g) this.game?.setGuess(round, i, g.none ? null : { lat: g.lat, lon: g.lon });
        });
        this.updateGame();
      },
      () => {
        // Kann direkt nach einer Unterbrechung passieren, wenn der eigene Pin noch nicht am Server ist.
        setTimeout(() => {
          if (this.closed || this.gameNo !== no) return;
          this.guessStops.delete(key);
          this.updateGame();
        }, 1000);
      },
    );
    this.guessStops.set(key, stop);
  }

  private stopGuesses() {
    for (const stop of this.guessStops.values()) stop();
    this.guessStops.clear();
  }

  private send(values: Record<string, unknown>): Promise<boolean> {
    return update(this.path(''), values).then(
      () => true,
      (e) => {
        console.error('Aktion abgelehnt', e);
        return false;
      },
    );
  }

  private sendGuess(no: number, round: number, point: LatLon | null) {
    void this.send({
      [`guesses/${no}/${round}/${this.uid}`]: point ? { lat: point.lat, lon: point.lon } : { none: true },
      [`pub/progress/${no}/${this.uid}/done`]: round + 1,
    });
  }

  private hostPresent(): boolean {
    return this.seats.some((s) => s.uid === this.room?.host && !s.left);
  }

  /** Gestartet wird erst, wenn mindestens ein Mitspieler (wieder) in der Lobby ist. */
  canStart(): boolean {
    return this.isHost && this.present.some((s) => s.uid !== this.uid && s.online && !s.watching);
  }

  async start() {
    if (!this.room || this.starting || !this.canStart()) return;
    this.starting = true;
    const { region, category, difficulty, rounds } = this.room.config;
    const targets = pickTargets(targetPool(region, category, difficulty), rounds);
    const no = lastGame(this.room) + 1;
    await this.send({ [`pub/games/${no}`]: { targets: targets.map((t) => t.id).join('|') }, 'pub/current': no });
    this.starting = false;
  }

  /** Ändert die Einstellungen der nächsten Partie; false, wenn der Server sie nicht annimmt. */
  setConfig(config: RoomConfig): Promise<boolean> {
    return this.send({ 'pub/config': config });
  }

  canReturn(): boolean {
    return this.game?.phase === 'finished' && this.hostPresent();
  }

  /**
   * Vom Ergebnis zurück in die Lobby. Mit dem Ersteller ist der Raum wieder offen: Einstellungen lassen sich ändern
   * und neue Mitspieler können beitreten. Die anderen sehen ihr Ergebnis, bis sie selbst zurückkehren.
   */
  returnToLobby() {
    if (!this.canReturn()) return;
    const values: Record<string, unknown> = { [`pub/progress/${this.gameNo}/${this.uid}/again`]: true };
    if (this.isHost) values['pub/current'] = null;
    void this.send(values);
  }

  /** Verlässt den Raum endgültig. */
  leave() {
    if (this.closed) return;
    const seat = this.mySeat;
    const { room } = this;
    this.end('');
    if (!seat || !room) return;
    const seatRef = this.path(`pub/seats/${seat.index}`);
    void onDisconnect(this.path(`pub/seats/${seat.index}/online`)).cancel();
    const alone = this.others.every((s) => s.left);
    if (this.isHost && (lastGame(room) < 0 || alone)) {
      forgetOwnRoom(this.code);
      remove(this.path('')).catch(() => {});
    } else if (!this.isHost && room.current === undefined) {
      remove(seatRef).catch(() => {});
    } else {
      update(seatRef, { left: true, online: false }).catch(() => {});
    }
  }

  private end(reason: string) {
    this.closed = reason;
    clearActiveRoom();
    this.stopGuesses();
    clearTimeout(this.absentTimer);
    for (const stop of this.stops) stop();
    this.stops = [];
  }
}
