<script lang="ts">
  import Start from './components/Start.svelte';
  import GameScreen from './components/GameScreen.svelte';
  import { Game, type GameConfig } from './lib/game.svelte';

  let game = $state<Game | null>(null);
  let lastConfig: GameConfig | null = null;

  function start(config: GameConfig) {
    lastConfig = config;
    game = new Game(config);
  }
</script>

{#if game}
  {#key game}
    <GameScreen {game} onrestart={() => lastConfig && start(lastConfig)} onquit={() => (game = null)} />
  {/key}
{:else}
  <Start onstart={start} />
{/if}
