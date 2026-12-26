<script lang="ts">
  import { untrack } from 'svelte';
  import TrainingShell from './TrainingShell.svelte';
  import { getRegion, targetPool } from '../lib/modes';
  import { answerOptions, recordAnswer, requeue, shuffle } from '../lib/practice';
  import { areaMarker, type TrainingProps } from '../lib/training';
  import type { Target } from '../lib/types';

  let { regionId, onregion, onquit }: TrainingProps = $props();

  // Der Bildschirm wird pro Region neu aufgebaut, die Region ändert sich hier also nicht.
  const region = untrack(() => getRegion(regionId));
  const areas = targetPool(region.id, 'areas', 'medium');
  const capitals = targetPool(region.id, 'capitals', 'medium');

  let asked = $state<'areas' | 'capitals'>('areas');
  let queue = $state.raw(shuffle(areas));
  let choice = $state.raw<Target | null>(null);
  let right = $state(0);
  let total = $state(0);

  const area = $derived(queue[0]);
  /** Richtige Antwort: das Gebiet selbst oder seine Hauptstadt. */
  const answer = $derived(asked === 'areas' ? area : capitals.find((c) => c.bonusArea!.id === area.area!.id)!);
  const options = $derived(answerOptions(answer, asked === 'areas' ? areas : capitals));
  const singular = region.id === 'usa' ? 'Bundesstaat' : 'Land';

  function choose(option: Target) {
    if (choice) return;
    choice = option;
    total += 1;
    if (option.id === answer.id) right += 1;
    // Aus vier Antworten zu wählen ist leichter als selbst zu suchen: Gemerkt werden hier nur Fehler.
    else recordAnswer(answer.id, false);
  }

  function next() {
    const known = choice?.id === answer.id;
    if (!known) queue = requeue(queue, 4);
    else queue = queue.length > 1 ? queue.slice(1) : shuffle(areas);
    choice = null;
  }

  function ask(what: 'areas' | 'capitals') {
    if (asked === what) return;
    asked = what;
    queue = shuffle(areas);
    choice = null;
    right = 0;
    total = 0;
  }
</script>

<TrainingShell
  title="Umgekehrt raten"
  {regionId}
  {onregion}
  {onquit}
  highlight={area.area}
  markers={[areaMarker(area, choice !== null)].flatMap((m) => m ?? [])}
  fitKey="{asked}-{total - (choice ? 1 : 0)}"
  bottomShare={0.42}
>
  <div class="name">
    {asked === 'areas' ? `Welch${singular === 'Land' ? 'es' : 'er'} ${singular} ist das?` : 'Welche Hauptstadt?'}
  </div>
  <div class="hint">{total ? `${right} von ${total} richtig` : `Das gelb markierte Gebiet ist gesucht.`}</div>

  {#snippet bottom()}
    <div class="row">
      <button class={['small', { selected: asked === 'areas' }]} onclick={() => ask('areas')}>{region.areaLabel}</button>
      <button class={['small', { selected: asked === 'capitals' }]} onclick={() => ask('capitals')}>Hauptstädte</button>
    </div>
    <div class="options">
      {#each options as o (o.id)}
        <button
          class={{ right: choice && o.id === answer.id, wrong: choice?.id === o.id && o.id !== answer.id }}
          disabled={!!choice}
          onclick={() => choose(o)}>{o.name}</button
        >
      {/each}
    </div>
    <button class="primary" disabled={!choice} onclick={next}>
      {!choice ? 'Wähle eine Antwort' : choice.id === answer.id ? 'Richtig! Weiter' : 'Weiter'}
    </button>
  {/snippet}
</TrainingShell>

<style>
  .row,
  .options {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.45rem;
  }
  .options button {
    min-height: 3.4rem;
    padding: 0.4rem 0.6rem;
    line-height: 1.2;
    overflow-wrap: anywhere;
    border: 2px solid transparent;
  }
  .small {
    padding: 0.4rem;
    font-size: 0.85rem;
    border: 2px solid transparent;
  }
  .selected {
    border-color: var(--accent);
    background: rgba(255, 90, 78, 0.18);
  }
  .options .right {
    opacity: 1;
    border-color: var(--ok);
    background: rgba(76, 195, 138, 0.3);
  }
  .options .wrong {
    opacity: 1;
    border-color: var(--accent);
    background: rgba(255, 90, 78, 0.3);
  }
</style>
