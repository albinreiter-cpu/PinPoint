<script lang="ts">
  import ModeSettings from './ModeSettings.svelte';
  import { getDifficulty, getRegion, modeKey, modeTitle, validConfig } from '../lib/modes';
  import { PLAYER_COLORS, type GameConfig } from '../lib/game.svelte';
  import { getHighscores, loadPlayerNames, loadSettings, savePlayerNames, saveSettings } from '../lib/storage';
  import { onlineAvailable } from '../lib/online/config';
  import type { RoomConfig } from '../lib/online/room';
  import type { RegionId } from '../lib/types';

  interface Props {
    onstart: (c: GameConfig) => void;
    /** Training in der gewählten Region: Gebiete antippen und Namen lernen. */
    ontrain: (region: RegionId) => void;
    /** Online-Spiel mit den gewählten Einstellungen anlegen. */
    oncreate: (name: string, config: RoomConfig) => void;
    /** Bildschirm zum Beitreten öffnen. */
    onjoin: () => void;
    /** Code eines unterbrochenen Spiels. */
    resumeCode: string | null;
    onresume: () => void;
  }
  let { onstart, ontrain, oncreate, onjoin, resumeCode, onresume }: Props = $props();

  const saved = loadPlayerNames();
  const settings = loadSettings();
  let config = $state.raw<RoomConfig>(validConfig(settings));
  let playerCount = $state<1 | 2>(settings.players ?? 1);
  let online = $state(onlineAvailable && !!settings.online);
  let names = $state([saved[0] ?? 'Spieler 1', saved[1] ?? 'Spieler 2']);

  const highscores = $derived(getHighscores(modeKey(config.region, config.category, config.difficulty)).slice(0, 5));

  function setPlayers(count: 1 | 2, isOnline = false) {
    playerCount = count;
    online = isOnline;
  }

  function train() {
    saveSettings({ ...config, players: playerCount, online });
    ontrain(config.region);
  }

  function go() {
    const players = names.slice(0, playerCount).map((n, i) => ({
      name: n.trim() || `Spieler ${i + 1}`,
      color: PLAYER_COLORS[i],
    }));
    savePlayerNames(names);
    saveSettings({ ...config, players: playerCount, online });
    if (online) return oncreate(players[0].name, config);
    onstart({ ...config, players });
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

  <ModeSettings {config} onchange={(c) => (config = c)}>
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
  </ModeSettings>

  <button class="primary start" onclick={go}>{online ? 'Online-Spiel erstellen' : 'Spiel starten'}</button>
  <button onclick={train}>Training: {getRegion(config.region).areaLabel} antippen und lernen</button>

  <section>
    <h2>Highscores · {modeTitle(config.region, config.category)}, {getDifficulty(config.difficulty).title}</h2>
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
