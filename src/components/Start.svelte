<script lang="ts">
  import { categoriesFor, CATEGORIES, DIFFICULTIES, getRegion, modeKey, REGIONS, targetPool } from '../lib/modes';
  import { PLAYER_COLORS, type GameConfig } from '../lib/game.svelte';
  import { getHighscores, loadPlayerNames, loadSettings, savePlayerNames, saveSettings } from '../lib/storage';
  import { onlineAvailable } from '../lib/online/config';
  import type { RoomConfig } from '../lib/online/room';
  import type { Category, DifficultyId, RegionId } from '../lib/types';

  interface Props {
    onstart: (c: GameConfig) => void;
    /** Online-Spiel mit den gewählten Einstellungen anlegen. */
    oncreate: (name: string, config: RoomConfig) => void;
    /** Bildschirm zum Beitreten öffnen. */
    onjoin: () => void;
    /** Code eines unterbrochenen Spiels. */
    resumeCode: string | null;
    onresume: () => void;
  }
  let { onstart, oncreate, onjoin, resumeCode, onresume }: Props = $props();

  const saved = loadPlayerNames();
  const settings = loadSettings();
  const initialRegion: RegionId = REGIONS.some((r) => r.id === settings.region) ? settings.region! : 'world';
  let region = $state<RegionId>(initialRegion);
  let category = $state<Category>(
    settings.category && categoriesFor(initialRegion).some((c) => c.id === settings.category) ? settings.category : 'capitals',
  );
  let difficulty = $state<DifficultyId>(
    DIFFICULTIES.some((d) => d.id === settings.difficulty) ? settings.difficulty! : 'medium',
  );
  let playerCount = $state<1 | 2>(settings.players ?? 1);
  let online = $state(onlineAvailable && !!settings.online);
  let rounds = $state(settings.rounds ?? 10);
  let names = $state([saved[0] ?? 'Spieler 1', saved[1] ?? 'Spieler 2']);

  const regionObj = $derived(getRegion(region));
  const categories = $derived(categoriesFor(region));

  function selectRegion(id: RegionId) {
    region = id;
    if (!categoriesFor(id).some((c) => c.id === category)) category = 'capitals';
  }
  const poolSize = $derived(targetPool(region, category, difficulty).length);
  const difficultyObj = $derived(DIFFICULTIES.find((d) => d.id === difficulty)!);
  const highscores = $derived(getHighscores(modeKey(region, category, difficulty)).slice(0, 5));

  function setPlayers(count: 1 | 2, isOnline = false) {
    playerCount = count;
    online = isOnline;
  }

  function go() {
    const players = names.slice(0, playerCount).map((n, i) => ({
      name: n.trim() || `Spieler ${i + 1}`,
      color: PLAYER_COLORS[i],
    }));
    savePlayerNames(names);
    saveSettings({ region, category, difficulty, players: playerCount, online, rounds });
    if (online) return oncreate(players[0].name, { region, category, difficulty, rounds });
    onstart({ region, category, difficulty, players, rounds });
  }
</script>

<main>
  <header>
    <img src="./icon.svg" alt="" width="56" height="56" />
    <div>
      <h1>PinPoint</h1>
      <p>Setz deinen Pin. Wer näher dran ist, gewinnt.</p>
    </div>
  </header>

  {#if resumeCode}
    <button class="primary" onclick={onresume}>Zurück ins Spiel {resumeCode}</button>
  {/if}
  {#if onlineAvailable}
    <button onclick={onjoin}>Online-Spiel beitreten</button>
  {/if}

  <section>
    <h2>Region</h2>
    <div class="chips">
      {#each REGIONS as r (r.id)}
        <button class={{ selected: region === r.id }} onclick={() => selectRegion(r.id)}>{r.title}</button>
      {/each}
    </div>
  </section>

  <section>
    <h2>Was wird gesucht?</h2>
    <div class="chips">
      {#each categories as c (c.id)}
        <button class={{ selected: category === c.id }} onclick={() => (category = c.id)}>{c.title(regionObj)}</button>
      {/each}
    </div>
  </section>

  <section>
    <h2>Schwierigkeit</h2>
    <div class="seg">
      {#each DIFFICULTIES as d (d.id)}
        <button class={{ selected: difficulty === d.id }} onclick={() => (difficulty = d.id)}>{d.title}</button>
      {/each}
    </div>
    <p class="note">{difficultyObj.description} · {poolSize} Ziele</p>
  </section>

  <section>
    <h2>Spieler</h2>
    <div class="seg">
      <button class={{ selected: !online && playerCount === 1 }} onclick={() => setPlayers(1)}>1 Spieler</button>
      <button class={{ selected: !online && playerCount === 2 }} onclick={() => setPlayers(2)}>2 Spieler (ein Gerät)</button>
      {#if onlineAvailable}
        <button class={{ selected: online }} onclick={() => setPlayers(1, true)}>2–8 Spieler (online)</button>
      {/if}
    </div>
    <div class="names">
      {#each { length: playerCount } as _, i (i)}
        <label style="--c: {PLAYER_COLORS[i]}">
          <span class="dot"></span>
          <input bind:value={names[i]} maxlength="16" aria-label="Name Spieler {i + 1}" />
        </label>
      {/each}
    </div>
  </section>

  <section>
    <h2>Runden</h2>
    <div class="seg">
      {#each [5, 10, 15] as n (n)}
        <button class={{ selected: rounds === n }} onclick={() => (rounds = n)}>{n}</button>
      {/each}
    </div>
  </section>

  <button class="primary start" onclick={go}>{online ? 'Online-Spiel erstellen' : 'Spiel starten'}</button>

  <section>
    <h2>Highscores · {regionObj.title}, {CATEGORIES.find((c) => c.id === category)!.title(regionObj)}, {difficultyObj.title}</h2>
    {#if highscores.length}
      <ol class="scores">
        {#each highscores as h, i (i)}
          <li><span>{h.name}</span><span>{h.score.toLocaleString('de-AT')}</span></li>
        {/each}
      </ol>
    {:else}
      <p class="note">Noch keine Einträge. Highscores zählen im Einzelspieler-Modus.</p>
    {/if}
  </section>
</main>

<style>
  main {
    height: 100%;
    overflow-y: auto;
    padding: max(1.2rem, env(safe-area-inset-top)) 1.2rem max(1.5rem, env(safe-area-inset-bottom));
    max-width: 560px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 1.2rem;
  }
  header {
    display: flex;
    gap: 0.9rem;
    align-items: center;
  }
  h1 {
    margin: 0;
    font-size: 2rem;
    letter-spacing: -0.02em;
  }
  header p {
    margin: 0.1rem 0 0;
    color: var(--muted);
  }
  h2 {
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
    margin: 0 0 0.55rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  .chips button {
    padding: 0.6rem 0.9rem;
    border: 2px solid transparent;
  }
  .selected {
    border-color: var(--accent) !important;
    background: rgba(255, 90, 78, 0.18);
  }
  .seg {
    display: flex;
    gap: 0.45rem;
  }
  .seg button {
    flex: 1;
    border: 2px solid transparent;
    padding: 0.75rem 0.5rem;
  }
  .note {
    margin: 0.5rem 0 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .names {
    display: grid;
    gap: 0.5rem;
    margin-top: 0.6rem;
  }
  label {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    background: var(--c);
    flex: none;
  }
  .start {
    font-size: 1.15rem;
    padding: 1rem;
  }
  .scores {
    margin: 0;
    padding-left: 1.4rem;
  }
  .scores li {
    padding: 0.2rem 0;
  }
  .scores li span:first-child {
    display: inline-block;
    min-width: 60%;
  }
</style>
