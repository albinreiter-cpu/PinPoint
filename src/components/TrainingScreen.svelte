<script lang="ts">
  import TrainingExplore from './TrainingExplore.svelte';
  import TrainingFill from './TrainingFill.svelte';
  import TrainingQuiz from './TrainingQuiz.svelte';
  import TrainingRepeat from './TrainingRepeat.svelte';
  import { getRegion, REGIONS, targetPool } from '../lib/modes';
  import { mistakesIn } from '../lib/practice';
  import { loadFill } from '../lib/storage';
  import type { TrainingProps } from '../lib/training';

  let { regionId, onregion, onquit }: TrainingProps = $props();

  const MODES = { explore: TrainingExplore, fill: TrainingFill, quiz: TrainingQuiz, repeat: TrainingRepeat };
  let mode = $state<keyof typeof MODES | null>(null);
  const Mode = $derived(mode && MODES[mode]);

  const usa = $derived(regionId === 'usa');
  const areas = $derived(getRegion(regionId).areaLabel);

  // Die Zähler werden neu gelesen, sobald das Menü wieder erscheint.
  const mistakes = $derived(mode ? 0 : mistakesIn(regionId).length);
  const found = $derived(mode ? 0 : loadFill(regionId).found.length);
  const size = $derived(targetPool(regionId, 'areas', 'medium').length);
</script>

{#if Mode}
  {#key regionId}
    <Mode {regionId} {onregion} onquit={() => (mode = null)} />
  {/key}
{:else}
  <main>
    <header>
      <button class="back" onclick={onquit} aria-label="Zurück zur Startseite">✕</button>
      <div>
        <h1>Training</h1>
        <p>Ohne Punkte und ohne Zeitdruck.</p>
      </div>
    </header>

    <div class="chips">
      {#each REGIONS as r (r.id)}
        <button class={{ selected: regionId === r.id }} onclick={() => onregion(r.id)}>{r.title}</button>
      {/each}
    </div>

    <button class="mode" onclick={() => (mode = 'explore')}>
      <strong>Entdecken</strong>
      <span>Tippe auf {usa ? 'einen Bundesstaat' : 'ein Land'} und sieh den Namen.</span>
    </button>
    <button class="mode" onclick={() => (mode = 'fill')}>
      <strong>Karte füllen</strong>
      <span>Finde alle {size} {areas}. Richtige werden grün.</span>
      {#if found > 0}<em>{found === size ? 'Karte voll' : `${found} von ${size} gefunden`}</em>{/if}
    </button>
    <button class="mode" onclick={() => (mode = 'quiz')}>
      <strong>Umgekehrt raten</strong>
      <span>{usa ? 'Ein Bundesstaat' : 'Ein Land'} leuchtet auf: Wähle den Namen oder die Hauptstadt.</span>
    </button>
    <button class="mode" onclick={() => (mode = 'repeat')}>
      <strong>Fehler wiederholen</strong>
      <span>Übe, was du im Spiel oder Training nicht gewusst hast, bis es sitzt.</span>
      <em>{mistakes === 0 ? 'Keine offenen Fehler' : `${mistakes} ${mistakes === 1 ? 'Ort' : 'Orte'} offen`}</em>
    </button>
  </main>
{/if}

<style>
  main {
    height: 100%;
    overflow-y: auto;
    max-width: 560px;
    margin: 0 auto;
    padding: max(1.2rem, env(safe-area-inset-top)) 1.2rem max(1.5rem, env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  header {
    display: flex;
    gap: 0.9rem;
    align-items: center;
  }
  h1,
  p {
    margin: 0;
  }
  p,
  .mode span {
    color: var(--muted);
  }
  .back {
    width: 44px;
    height: 44px;
    padding: 0;
    flex: none;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin-bottom: 0.4rem;
  }
  .chips button {
    padding: 0.6rem 0.9rem;
    border: 2px solid transparent;
  }
  .chips .selected {
    border-color: var(--accent);
    background: rgba(255, 90, 78, 0.18);
  }
  .mode {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    flex: none;
    text-align: left;
    font-weight: 400;
  }
  .mode strong {
    font-size: 1.15rem;
  }
  .mode em {
    font-style: normal;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--ok);
  }
</style>
