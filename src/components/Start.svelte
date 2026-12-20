<script lang="ts">
  import { MODES } from '../lib/modes';
  import { PLAYER_COLORS, type GameConfig } from '../lib/game.svelte';
  import { getHighscores, loadPlayerNames, savePlayerNames } from '../lib/storage';

  let { onstart }: { onstart: (c: GameConfig) => void } = $props();

  const saved = loadPlayerNames();
  let modeId = $state(MODES.find((m) => m.available)!.id);
  let playerCount = $state<1 | 2>(1);
  let names = $state([saved[0] ?? 'Spieler 1', saved[1] ?? 'Spieler 2']);
  let rounds = $state(10);

  const highscores = $derived(getHighscores(modeId).slice(0, 5));

  function go() {
    const players = names.slice(0, playerCount).map((n, i) => ({
      name: n.trim() || `Spieler ${i + 1}`,
      color: PLAYER_COLORS[i],
    }));
    savePlayerNames(names);
    onstart({ modeId, players, rounds });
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

  <section>
    <h2>Spielmodus</h2>
    <div class="modes">
      {#each MODES.filter((m) => m.available) as m (m.id)}
        <button class={['mode', { selected: modeId === m.id }]} onclick={() => (modeId = m.id)}>
          <strong>{m.title}</strong>
          <span>{m.description}</span>
        </button>
      {/each}
    </div>
    <p class="soon">
      Bald: {MODES.filter((m) => !m.available)
        .map((m) => m.title)
        .join(' · ')}
    </p>
  </section>

  <section>
    <h2>Spieler</h2>
    <div class="seg">
      <button class={{ selected: playerCount === 1 }} onclick={() => (playerCount = 1)}>1 Spieler</button>
      <button class={{ selected: playerCount === 2 }} onclick={() => (playerCount = 2)}>2 Spieler (ein Gerät)</button>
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

  <button class="primary start" onclick={go}>Spiel starten</button>

  {#if highscores.length}
    <section>
      <h2>Highscores (Einzelspieler)</h2>
      <ol class="scores">
        {#each highscores as h, i (i)}
          <li><span>{h.name}</span><span>{h.score.toLocaleString('de-AT')}</span></li>
        {/each}
      </ol>
    </section>
  {/if}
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
    gap: 1.3rem;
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
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
    margin: 0 0 0.6rem;
  }
  .modes {
    display: grid;
    gap: 0.5rem;
  }
  .mode {
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    border: 2px solid transparent;
  }
  .mode span {
    font-weight: 400;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .soon {
    margin: 0.5rem 0 0;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .selected {
    border-color: var(--accent) !important;
    background: rgba(255, 90, 78, 0.18);
  }
  .seg {
    display: flex;
    gap: 0.5rem;
  }
  .seg button {
    flex: 1;
    border: 2px solid transparent;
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
