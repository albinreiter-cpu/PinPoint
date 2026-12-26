<script lang="ts">
  import { onDestroy } from 'svelte';
  import MapView, { type Marker } from './MapView.svelte';
  import { roundRanking, roundWinner, type Game } from '../lib/game.svelte';
  import type { Round } from '../lib/types';
  import { formatKm, MAX_ROUND_SCORE, AREA_BONUS } from '../lib/scoring';
  import { addHighscore } from '../lib/storage';
  import { isKnown, recordAnswer } from '../lib/practice';
  import { recenterAcrossSeam } from '../lib/geo';
  import { listNames } from '../lib/online/room';
  import type { OnlineSession } from '../lib/online/session.svelte';

  interface Props {
    game: Game;
    onrestart: () => void;
    onquit: () => void;
    /** Nur beim Online-Spiel. */
    session?: OnlineSession | null;
  }
  let { game, onrestart, onquit, session = null }: Props = $props();

  let map: MapView;
  let highscoreRank = $state<number | null>(null);
  let savedHighscore = false;
  let confirmQuit = $state(false);

  const player = $derived(game.players[game.playerIndex]);
  /** Wer beim Online-Spiel gerade fehlt bzw. worauf gewartet wird. */
  const has = (list: unknown[]) => (list.length > 1 ? 'haben' : 'hat');
  const offline = $derived(session?.opponents.filter((s) => !s.online) ?? []);
  const gone = $derived(session?.departed ?? []);
  const notice = $derived.by(() => {
    if (!session || game.phase === 'finished') return null;
    if (!session.connected) return 'Verbindung unterbrochen, wird wiederhergestellt …';
    if (offline.length) return `Gerade offline: ${listNames(offline)}`;
    if (game.phase === 'guess' && session.othersDone.length) {
      return `${listNames(session.othersDone)} ${has(session.othersDone)} schon gesetzt.`;
    }
    return null;
  });

  function quit() {
    if (session && game.phase !== 'finished') confirmQuit = true;
    else onquit();
  }

  const target = $derived(game.round.target);
  const timeLimit = $derived(game.difficulty.timeLimit);

  const markers = $derived.by<Marker[]>(() => {
    if (game.phase === 'guess') {
      return game.pending ? [{ point: game.pending, color: player.color, kind: 'pin' }] : [];
    }
    if (game.phase === 'waiting') {
      const own = game.round.guesses[game.playerIndex]?.point;
      return own ? [{ point: own, color: player.color, kind: 'pin' }] : [];
    }
    if (game.phase === 'reveal') {
      const list: Marker[] = [];
      list.push({ point: target, color: '#ffd23f', kind: target.area ? 'label' : 'target', label: target.name });
      game.round.guesses.forEach((g, i) => {
        if (g?.point) list.push({ point: g.point, color: game.players[i].color, kind: 'pin', initial: game.isParty ? [...game.players[i].name][0]?.toUpperCase() : undefined });
      });
      return list;
    }
    return [];
  });

  const lines = $derived(
    game.phase === 'reveal' && !target.area
      ? game.round.guesses.flatMap((g, i) =>
          g?.point && g.distanceKm > 0 ? [{ from: g.point, to: target, color: game.players[i].color }] : [],
        )
      : [],
  );

  // Weltkarte: liegen Pins und Ziel auf beiden Seiten des Kartenrands, wird die Karte für die Auflösung gedreht.
  const centerLon = $derived.by(() => {
    const view = game.region.view;
    if (game.phase !== 'reveal' || view.bounds || view.projection !== 'naturalEarth') return null;
    const lons = [target.lon, ...game.round.guesses.flatMap((g) => (g?.point ? [g.point.lon] : []))];
    return recenterAcrossSeam(lons, -(view.rotate ?? 0));
  });

  const highlight = $derived(game.phase === 'reveal' ? (target.area ?? null) : null);
  const fitKey = $derived(game.phase === 'reveal' ? `reveal-${game.roundIndex}` : null);
  const resetKey = $derived(
    game.phase === 'handover' || game.phase === 'guess' ? `${game.roundIndex}-${game.playerIndex}-${game.phase}` : null,
  );

  const inOrder = (r: Round) => r.guesses.map((g, i) => ({ i, g }));
  const ranked = (r: Round) => roundRanking(r).map((i) => ({ i, g: r.guesses[i] }));
  const shown = $derived(game.isParty ? ranked(game.round) : inOrder(game.round));
  const winner = $derived(game.phase === 'reveal' ? roundWinner(game.round) : null);
  const totals = $derived(game.totals());
  const overall = $derived(game.phase === 'finished' ? game.winner() : null);
  const maxScore = $derived(
    game.rounds.reduce((sum, r) => sum + MAX_ROUND_SCORE + (r.target.bonusArea ? AREA_BONUS : 0), 0),
  );

  // Zeitlimit (Schwer): läuft, solange der aktuelle Spieler rät.
  let remaining = $state<number | null>(null);
  let timer: ReturnType<typeof setInterval> | undefined;
  $effect(() => {
    const key = `${game.roundIndex}-${game.playerIndex}`;
    void key;
    clearInterval(timer);
    remaining = null;
    if (!timeLimit || game.phase !== 'guess') return;
    const deadline = performance.now() + timeLimit * 1000;
    remaining = timeLimit;
    timer = setInterval(() => {
      remaining = Math.max(0, (deadline - performance.now()) / 1000);
      if (remaining <= 0) {
        clearInterval(timer);
        game.timeout();
      }
    }, 100);
  });
  onDestroy(() => clearInterval(timer));

  // Eigene Fehler fürs Training merken. Zu zweit auf einem Gerät nicht, da gehören sie nicht zu einer Person.
  // Nur Runden, die hier gespielt wurden: Nach einem Neuladen zählt dieselbe Auflösung nicht noch einmal.
  let openRound = -1;
  $effect(() => {
    if (game.isMultiplayer && !session) return;
    if (game.phase === 'guess') openRound = game.roundIndex;
    if (game.phase !== 'reveal' || openRound !== game.roundIndex) return;
    openRound = -1;
    const guess = game.round.guesses[game.playerIndex];
    if (guess) recordAnswer(target.id, isKnown(guess, target));
  });

  $effect(() => {
    if (game.phase === 'finished' && !game.isMultiplayer && !savedHighscore) {
      savedHighscore = true;
      highscoreRank = addHighscore(game.key, {
        name: game.players[0].name,
        score: game.totals()[0].score,
        date: new Date().toISOString(),
      });
    }
  });

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || confirmQuit) return;
    if (game.phase === 'guess') game.confirm();
    else if (game.phase === 'handover') game.ready();
    else if (game.phase === 'reveal') game.next();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="screen">
  <div class="map">
    <MapView
      bind:this={map}
      view={game.region.view}
      showBorders={game.difficulty.showBorders}
      {highlight}
      {centerLon}
      bottomShare={Math.min(0.5, 0.26 + 0.03 * game.players.length)}
      interactive={game.phase === 'guess'}
      onplace={(p) => game.place(p)}
      {markers}
      {lines}
      {fitKey}
      {resetKey}
    />
  </div>

  <div class="top">
    <button class="icon" onclick={quit} aria-label="Spiel beenden">✕</button>
    {#if game.phase !== 'finished'}
      <div class="prompt">
        <div class="meta">
          <span>Runde {game.roundIndex + 1}/{game.rounds.length}</span>
          {#if game.isMultiplayer}
            <span class="who" style="--c: {player.color}">
              {game.phase === 'reveal' ? 'Auflösung' : player.name}
            </span>
          {:else}
            <span>{totals[0].score.toLocaleString('de-AT')} Punkte</span>
          {/if}
        </div>
        {#if game.phase !== 'handover'}
          <div class="target">{target.name}</div>
          {#if target.hint}<div class="hint">{target.hint}</div>{/if}
        {/if}
        {#if notice}<div class="notice">{notice}</div>{/if}
        {#if remaining !== null}
          <div class={['timer', { low: remaining < 5 }]}>
            <div class="bar" style="width: {(remaining / (timeLimit ?? 1)) * 100}%"></div>
          </div>
        {/if}
      </div>
    {/if}
  </div>

  <div class="zoom">
    <button class="icon" onclick={() => map.zoomBy(2)} aria-label="Hineinzoomen">+</button>
    <button class="icon" onclick={() => map.zoomBy(0.5)} aria-label="Herauszoomen">−</button>
  </div>

  {#if game.phase === 'guess'}
    <div class="bottom">
      {#if !game.pending}
        <p class="help">Tippe auf die Karte, um deinen Pin zu setzen.</p>
      {/if}
      <button class="primary wide" disabled={!game.pending} onclick={() => game.confirm()}>
        {game.pending ? 'Pin bestätigen' : 'Noch kein Pin gesetzt'}
      </button>
    </div>
  {:else if game.phase === 'waiting'}
    <div class="bottom">
      <p class="help">Dein Pin sitzt. Warte auf {listNames(session?.pendingGuess ?? [])} …</p>
    </div>
  {:else if game.phase === 'handover'}
    <div class="overlay">
      <div class="card center">
        <p class="small">Runde {game.roundIndex + 1}/{game.rounds.length}</p>
        <h2 style="color: {player.color}">{player.name} ist dran</h2>
        <p>Gib das Gerät an {player.name} weiter. Die anderen schauen bitte weg.</p>
        <button class="primary wide" style="background: {player.color}" onclick={() => game.ready()}>Bereit</button>
      </div>
    </div>
  {:else if game.phase === 'reveal'}
    <div class="bottom sheet">
      {#if game.isMultiplayer}
        <p class="headline">
          {winner === null ? 'Unentschieden!' : `${game.players[winner].name} gewinnt die Runde!`}
        </p>
      {/if}
      <ul class="results">
        {#each shown as { i, g } (i)}
          {#if g}
            <li style="--c: {game.players[i].color}">
              <span class="dot"></span>
              <span class="name">{game.players[i].name}</span>
              <span class="km">
                {#if !g.point}Zeit abgelaufen{:else if target.area && g.distanceKm === 0}Getroffen!{:else}{formatKm(g.distanceKm)}{/if}
                {#if g.bonus && !game.isParty}<span class="bonus">+{g.bonus} {target.bonusArea?.label}</span>{/if}
              </span>
              <span class="pts">+{g.score}</span>
              {#if game.isParty}
                <span class="wins total">{totals[i].score.toLocaleString('de-AT')}</span>
              {:else if game.isMultiplayer}
                <span class="wins">{totals[i].wins} 🏆</span>
              {/if}
            </li>
          {/if}
        {/each}
      </ul>
      <button class="primary wide" disabled={session?.waitingForNext} onclick={() => game.next()}>
        {#if session?.waitingForNext}
          Warte auf {listNames(session.pendingNext)} …
        {:else}
          {game.isLastRound ? 'Ergebnis anzeigen' : 'Nächste Runde'}
        {/if}
      </button>
    </div>
  {:else if game.phase === 'finished'}
    <div class="overlay">
      <div class="card">
        <p class="center small">{game.title} · {game.difficulty.title}</p>
        <h2 class="center">
          {#if game.isMultiplayer}
            {overall === null ? 'Unentschieden!' : `${game.players[overall].name} gewinnt!`}
          {:else}
            {totals[0].score.toLocaleString('de-AT')} Punkte
          {/if}
        </h2>
        {#if gone.length}
          <p class="center small">{listNames(gone)} {has(gone)} das Spiel verlassen.</p>
        {/if}
        {#if !game.isMultiplayer}
          <p class="center small">
            von {maxScore.toLocaleString('de-AT')} möglichen
            {#if highscoreRank}· Platz {highscoreRank} in deinen Highscores{/if}
          </p>
        {:else}
          <ul class="results">
            {#each game.isParty ? game.standings() : game.players.map((_, i) => i) as i, place (i)}
              <li style="--c: {game.players[i].color}">
                {#if game.isParty}<span class="place">{['🥇', '🥈', '🥉'][place] ?? `${place + 1}.`}</span>{/if}
                <span class="dot"></span>
                <span class="name">{game.players[i].name}</span>
                <span class="km">{totals[i].wins} {totals[i].wins === 1 ? 'Sieg' : 'Siege'}</span>
                <span class="pts">
                  {game.isParty ? totals[i].score.toLocaleString('de-AT') : formatKm(totals[i].km)}
                </span>
              </li>
            {/each}
          </ul>
        {/if}
        <ol class="rounds">
          {#each game.rounds as r, ri (ri)}
            <li>
              <div class="rline">
                <span class="rname">{r.target.name}</span>
                {#each game.isParty ? ranked(r).slice(0, 1) : inOrder(r) as { i, g } (i)}
                  {#if game.isParty}<span class="best" style="color: {game.players[i].color}">{game.players[i].name}</span>{/if}
                  {#if g}<span class="rkm" style="color: {game.players[i].color}">{g.point ? formatKm(g.distanceKm) : '–'}</span>{/if}
                {/each}
              </div>
            </li>
          {/each}
        </ol>
        {#if session?.rematchOffers.length}
          <p class="center">
            {listNames(session.rematchOffers)} {session.rematchOffers.length > 1 ? 'warten' : 'wartet'} in der Lobby auf eine Revanche!
          </p>
        {/if}
        <div class="row">
          <button onclick={onquit}>Menü</button>
          {#if !session}
            <button class="primary" onclick={onrestart}>Nochmal</button>
          {:else if session.canReturn()}
            <button class="primary" onclick={() => session.returnToLobby()}>
              {session.opponents.length ? 'Revanche' : 'Zur Lobby'}
            </button>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  {#if confirmQuit}
    <div class="overlay">
      <div class="card center">
        <h2>Spiel verlassen?</h2>
        <p>Du gibst damit auf und kannst nicht mehr zurück.</p>
        <div class="row">
          <button onclick={onquit}>Verlassen</button>
          <button class="primary" onclick={() => (confirmQuit = false)}>Weiterspielen</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .screen {
    position: relative;
    height: 100%;
    background: var(--bg);
  }
  .map {
    position: absolute;
    inset: 0;
  }
  .top {
    position: absolute;
    top: max(0.6rem, env(safe-area-inset-top));
    left: 0.6rem;
    right: 0.6rem;
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    pointer-events: none;
  }
  .top > * {
    pointer-events: auto;
  }
  .prompt {
    flex: 1;
    background: var(--panel);
    border-radius: 16px;
    padding: 0.6rem 0.9rem 0.7rem;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
    max-width: 520px;
    margin: 0 auto;
  }
  .meta {
    display: flex;
    justify-content: space-between;
    font-size: 0.8rem;
    color: var(--muted);
  }
  .who {
    color: var(--c);
    font-weight: 700;
  }
  .target {
    font-size: 1.6rem;
    font-weight: 800;
    letter-spacing: -0.01em;
    line-height: 1.2;
    margin-top: 0.15rem;
  }
  .hint {
    color: var(--muted);
  }
  .notice {
    margin-top: 0.3rem;
    font-size: 0.85rem;
    color: #ffd23f;
  }
  .timer {
    margin-top: 0.45rem;
    height: 6px;
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.12);
    overflow: hidden;
  }
  .timer .bar {
    height: 100%;
    background: var(--ok);
    transition: width 0.1s linear;
  }
  .timer.low .bar {
    background: var(--accent);
  }
  .bonus {
    display: block;
    font-size: 0.75rem;
    color: var(--ok);
    font-weight: 700;
  }
  .icon {
    width: 44px;
    height: 44px;
    padding: 0;
    background: var(--panel);
    font-size: 1.2rem;
    flex: none;
  }
  .zoom {
    position: absolute;
    right: 0.6rem;
    top: 50%;
    transform: translateY(-50%);
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .bottom {
    position: absolute;
    left: 0.6rem;
    right: 0.6rem;
    bottom: max(0.8rem, env(safe-area-inset-bottom));
    max-width: 520px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .sheet {
    background: var(--panel);
    border-radius: 18px;
    padding: 0.9rem;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  }
  .help {
    margin: 0;
    text-align: center;
    background: var(--panel);
    border-radius: 12px;
    padding: 0.5rem;
    font-size: 0.9rem;
  }
  .wide {
    width: 100%;
    font-size: 1.05rem;
    padding: 0.95rem;
  }
  .headline {
    margin: 0;
    font-weight: 800;
    font-size: 1.15rem;
    text-align: center;
  }
  .results {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }
  .results li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .total {
    color: var(--text);
    font-weight: 700;
  }
  .place {
    width: 1.6rem;
    text-align: center;
  }
  .best {
    max-width: 6rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--c);
    flex: none;
  }
  .name {
    flex: 1;
    font-weight: 600;
  }
  .km {
    font-variant-numeric: tabular-nums;
  }
  .pts,
  .wins {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    min-width: 3.5rem;
    text-align: right;
  }
  .overlay {
    position: absolute;
    inset: 0;
    background: rgba(8, 20, 30, 0.82);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }
  .card {
    background: var(--panel);
    border-radius: 20px;
    padding: 1.3rem;
    width: 100%;
    max-width: 440px;
    max-height: 100%;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  .card h2 {
    margin: 0;
    font-size: 1.6rem;
  }
  .card p {
    margin: 0;
  }
  .center {
    text-align: center;
  }
  .small {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .rounds {
    margin: 0;
    padding-left: 1.5rem;
    font-size: 0.9rem;
  }
  .rounds li {
    padding: 0.15rem 0;
  }
  .rounds li::marker {
    color: var(--muted);
  }
  .rline {
    display: flex;
    gap: 0.5rem;
  }
  .rname {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rkm {
    flex: none;
    width: 5.2rem;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .row {
    display: flex;
    gap: 0.5rem;
  }
  .row button {
    flex: 1;
  }
</style>
